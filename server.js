import express from 'express';
import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

// Подключение к базе данных
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

// Инициализация таблиц при старте
async function initDB() {
    const client = await pool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username VARCHAR(50) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                balance_stars INTEGER DEFAULT 0,
                balance_rub INTEGER DEFAULT 0,
                bonus_claimed BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS active_games (
                user_id INTEGER PRIMARY KEY,
                game_type TEXT,
                bet INTEGER,
                data TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('[DB] Таблицы готовы');
    } catch (err) { 
        console.error('[DB] Ошибка инициализации:', err); 
    } finally { 
        client.release(); 
    }
}
initDB();

// --- Middleware для авторизации по логину/паролю ---
const authMiddleware = async (req, res, next) => {
    const username = req.headers['username'];
    const password = req.headers['password'];
    
    if (!username || !password) {
        return res.status(401).json({ error: 'Нет данных для авторизации' });
    }
    
    try {
        let resDb = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
        
        if (resDb.rows.length === 0) {
            // Регистрация нового пользователя
            await pool.query('INSERT INTO users (username, password_hash) VALUES ($1, $2)', [username, password]);
            resDb = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
            console.log(`[AUTH] Зарегистрирован новый игрок: ${username}`);
        } else {
            // Проверка пароля
            if (resDb.rows[0].password_hash !== password) {
                return res.status(403).json({ error: 'Неверный пароль' });
            }
        }
        
        req.user = resDb.rows[0];
        next();
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
};

async function getUser(userId) {
    const res = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
    return res.rows[0];
}

// --- API: Авторизация ---
app.post('/api/auth', authMiddleware, (req, res) => {
    res.json(req.user);
});

// --- API: Бонус ---
app.post('/api/bonus/claim', authMiddleware, async (req, res) => {
    const { type } = req.body;
    const userId = req.user.id;
    try {
        if (req.user.bonus_claimed) return res.status(400).json({ error: 'Бонус уже получен' });
        
        if (type === 'rub') {
            await pool.query('UPDATE users SET balance_rub = balance_rub + 500, bonus_claimed = TRUE WHERE id = $1', [userId]);
        } else {
            await pool.query('UPDATE users SET balance_stars = balance_stars + 300, bonus_claimed = TRUE WHERE id = $1', [userId]);
        }
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// ==================== ИГРА 1: МИНЫ ====================
app.post('/api/game/mines/start', authMiddleware, async (req, res) => {
    const { bet, minesCount } = req.body;
    const userId = req.user.id;
    try {
        const user = await getUser(userId);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
        
        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE id = $2', [bet, userId]);
        
        const minePositions = [];
        while (minePositions.length < minesCount) {
            const pos = Math.floor(Math.random() * 25);
            if (!minePositions.includes(pos)) minePositions.push(pos);
        }
        const gameData = JSON.stringify({ mines: minePositions, opened: [] });
        
        await pool.query(
            'INSERT INTO active_games (user_id, game_type, bet, data) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO UPDATE SET game_type = $2, bet = $3, data = $4',
            [userId, 'mines', bet, gameData]
        );
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/mines/click', authMiddleware, async (req, res) => {
    const { cellIndex } = req.body;
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет активной игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        
        if (data.mines.includes(cellIndex)) {
            await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
            return res.json({ status: 'lose', mines: data.mines });
        } else {
            data.opened.push(cellIndex);
            const multiplier = (1 + data.opened.length * 0.2).toFixed(2);
            await pool.query('UPDATE active_games SET data = $1 WHERE user_id = $2', [JSON.stringify(data), userId]);
            return res.json({ status: 'safe', multiplier });
        }
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/mines/cashout', authMiddleware, async (req, res) => {
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        if (data.opened.length === 0) return res.status(400).json({ error: 'Откройте хотя бы одну ячейку' });
        
        const multiplier = (1 + data.opened.length * 0.2).toFixed(2);
        const win = Math.floor(game.bet * multiplier);
        
        await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE id = $2', [win, userId]);
        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
        
        res.json({ success: true, win, multiplier });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// ==================== ИГРА 2: АПГРЕЙД ====================
app.post('/api/game/upgrade/start', authMiddleware, async (req, res) => {
    const { bet, chance } = req.body;
    const userId = req.user.id;
    try {
        const user = await getUser(userId);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
        
        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE id = $2', [bet, userId]);
        
        const isWin = (Math.random() * 100) <= chance;
        if (isWin) {
            const win = Math.floor(bet * (100 / chance));
            await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE id = $2', [win, userId]);
            return res.json({ success: true, isWin: true, win });
        } else {
            return res.json({ success: true, isWin: false });
        }
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// ==================== ИГРА 3: РЕЙС ====================
app.post('/api/game/flight/start', authMiddleware, async (req, res) => {
    const { bet } = req.body;
    const userId = req.user.id;
    try {
        const user = await getUser(userId);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
        
        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE id = $2', [bet, userId]);
        
        const crashPoint = (1 + Math.pow(Math.random(), 3) * 9).toFixed(2);
        const gameData = JSON.stringify({ crashPoint, bet });
        
        await pool.query(
            'INSERT INTO active_games (user_id, game_type, bet, data) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO UPDATE SET game_type = $2, bet = $3, data = $4',
            [userId, 'flight', bet, gameData]
        );
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/flight/cashout', authMiddleware, async (req, res) => {
    const { currentMultiplier } = req.body;
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        
        if (currentMultiplier > data.crashPoint) {
            await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
            return res.json({ success: false, message: 'Самолет улетел' });
        }
        
        const win = Math.floor(data.bet * currentMultiplier);
        await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE id = $2', [win, userId]);
        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
        
        res.json({ success: true, win, crashPoint: data.crashPoint });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// ==================== ИГРА 4: КОРОВКА ====================
app.post('/api/game/cow/start', authMiddleware, async (req, res) => {
    const { bet } = req.body;
    const userId = req.user.id;
    try {
        const user = await getUser(userId);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
        
        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE id = $2', [bet, userId]);
        
        const steps = Array(15).fill('safe');
        let deaths = 0;
        while (deaths < 3) {
            const idx = Math.floor(Math.random() * 15);
            if (steps[idx] !== 'dead') { steps[idx] = 'dead'; deaths++; }
        }
        
        const gameData = JSON.stringify({ steps, bet, currentStep: 0 });
        await pool.query(
            'INSERT INTO active_games (user_id, game_type, bet, data) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO UPDATE SET game_type = $2, bet = $3, data = $4',
            [userId, 'cow', bet, gameData]
        );
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/cow/step', authMiddleware, async (req, res) => {
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        
        if (data.currentStep >= 15) return res.json({ status: 'win', multiplier: 15 });
        
        if (data.steps[data.currentStep] === 'dead') {
            await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
            return res.json({ status: 'dead' });
        }
        
        data.currentStep++;
        await pool.query('UPDATE active_games SET data = $1 WHERE user_id = $2', [JSON.stringify(data), userId]);
        res.json({ status: 'safe', step: data.currentStep, multiplier: (1 + data.currentStep * 0.3).toFixed(2) });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/cow/cashout', authMiddleware, async (req, res) => {
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        
        if (data.currentStep === 0) return res.status(400).json({ error: 'Сделайте хотя бы 1 шаг' });
        
        const multiplier = (1 + data.currentStep * 0.3).toFixed(2);
        const win = Math.floor(data.bet * multiplier);
        
        await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE id = $2', [win, userId]);
        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
        
        res.json({ success: true, win, multiplier });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// ==================== ИГРА 5: ШТОРМ ====================
app.post('/api/game/storm/start', authMiddleware, async (req, res) => {
    const { bet } = req.body;
    const userId = req.user.id;
    try {
        const user = await getUser(userId);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
        
        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE id = $2', [bet, userId]);
        
        const gameData = JSON.stringify({ bet, currentMult: 1.0, crashed: false });
        await pool.query(
            'INSERT INTO active_games (user_id, game_type, bet, data) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO UPDATE SET game_type = $2, bet = $3, data = $4',
            [userId, 'storm', bet, gameData]
        );
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/storm/step', authMiddleware, async (req, res) => {
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        
        if (Math.random() < 0.15) {
            await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
            return res.json({ status: 'crash' });
        }
        
        data.currentMult += 0.2;
        await pool.query('UPDATE active_games SET data = $1 WHERE user_id = $2', [JSON.stringify(data), userId]);
        res.json({ status: 'safe', multiplier: data.currentMult.toFixed(2) });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/storm/cashout', authMiddleware, async (req, res) => {
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        
        if (data.currentMult <= 1.0) return res.status(400).json({ error: 'Сделайте хотя бы 1 шаг' });
        
        const win = Math.floor(data.bet * data.currentMult);
        await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE id = $2', [win, userId]);
        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
        
        res.json({ success: true, win, multiplier: data.currentMult.toFixed(2) });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// ==================== ИГРА 6: РАКЕТКА ====================
app.post('/api/game/rocket/start', authMiddleware, async (req, res) => {
    const { bet } = req.body;
    const userId = req.user.id;
    try {
        const user = await getUser(userId);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
        
        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE id = $2', [bet, userId]);
        
        const crashPoint = (1 + Math.pow(Math.random(), 2) * 15).toFixed(2);
        const gameData = JSON.stringify({ crashPoint, bet });
        
        await pool.query(
            'INSERT INTO active_games (user_id, game_type, bet, data) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO UPDATE SET game_type = $2, bet = $3, data = $4',
            [userId, 'rocket', bet, gameData]
        );
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

app.post('/api/game/rocket/cashout', authMiddleware, async (req, res) => {
    const { currentMultiplier } = req.body;
    const userId = req.user.id;
    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет игры' });
        
        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        
        if (currentMultiplier > data.crashPoint) {
            await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
            return res.json({ success: false, message: 'Краш' });
        }
        
        const win = Math.floor(data.bet * currentMultiplier);
        await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE id = $2', [win, userId]);
        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);
        
        res.json({ success: true, win, crashPoint: data.crashPoint });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// --- Запуск сервера ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Сервер DoDEP запущен на порту ${PORT}`));
