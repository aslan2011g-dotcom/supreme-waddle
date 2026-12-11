import express from 'express';
import pg from 'pg';
import { validate } from '@tma.js/init-data-node';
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

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

// --- Инициализация БД ---
async function initDB() {
    const client = await pool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS users (
                telegram_id BIGINT PRIMARY KEY,
                username TEXT,
                balance_rub DOUBLE PRECISION DEFAULT 1000,
                balance_stars INTEGER DEFAULT 5000,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS active_games (
                user_id BIGINT PRIMARY KEY,
                game_type TEXT,
                bet INTEGER,
                data TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('[DB] Таблицы готовы');
    } catch (err) {
        console.error('[DB] Ошибка:', err);
    } finally {
        client.release();
    }
}
initDB();

// --- Авторизация ---
const authMiddleware = async (req, res, next) => {
    if (process.env.NODE_ENV === 'development' || !process.env.BOT_TOKEN) {
        req.user = { id: 999999999, username: 'dev_user' };
        return next();
    }
    const initData = req.headers['x-telegram-init-data'];
    if (!initData) return res.status(401).json({ error: 'Нет авторизации' });
    try {
        const result = await validate(initData, process.env.BOT_TOKEN, { expiresIn: 3600 });
        req.user = result.user;
        next();
    } catch (err) { res.status(403).json({ error: 'Ошибка подписи' }); }
};

async function getOrCreateUser(userId, username) {
    let res = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [userId]);
    if (res.rows.length === 0) {
        await pool.query('INSERT INTO users (telegram_id, username) VALUES ($1, $2)', [userId, username || 'Player']);
        res = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [userId]);
    }
    return res.rows[0];
}

// --- API: Авторизация ---
app.post('/api/auth', authMiddleware, async (req, res) => {
    try {
        const user = await getOrCreateUser(req.user.id, req.user.username);
        res.json(user);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ИГРА: МИНЫ ====================
app.post('/api/game/mines/start', authMiddleware, async (req, res) => {
    const { bet, minesCount } = req.body;
    const userId = req.user.id;

    try {
        const user = await getOrCreateUser(userId, req.user.username);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });

        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE telegram_id = $2', [bet, userId]);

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
    } catch (err) { res.status(500).json({ error: err.message }); }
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
    } catch (err) { res.status(500).json({ error: err.message }); }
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

        await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE telegram_id = $2', [win, userId]);
        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);

        res.json({ success: true, win, multiplier });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ИГРА: АПГРЕЙД ====================
app.post('/api/game/upgrade/start', authMiddleware, async (req, res) => {
    const { bet, chance } = req.body;
    const userId = req.user.id;

    try {
        const user = await getOrCreateUser(userId, req.user.username);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });

        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE telegram_id = $2', [bet, userId]);

        const roll = Math.random() * 100;
        const isWin = roll <= chance;

        if (isWin) {
            const win = Math.floor(bet * (100 / chance));
            await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE telegram_id = $2', [win, userId]);
            return res.json({ success: true, isWin: true, win });
        } else {
            return res.json({ success: true, isWin: false });
        }
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ИГРА: РЕЙС ====================
app.post('/api/game/flight/start', authMiddleware, async (req, res) => {
    const { bet } = req.body;
    const userId = req.user.id;

    try {
        const user = await getOrCreateUser(userId, req.user.username);
        if (user.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });

        await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE telegram_id = $2', [bet, userId]);

        const crashPoint = (1 + Math.pow(Math.random(), 3) * 9).toFixed(2);

        const gameData = JSON.stringify({ crashPoint, bet });
        await pool.query(
            'INSERT INTO active_games (user_id, game_type, bet, data) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO UPDATE SET game_type = $2, bet = $3, data = $4',
            [userId, 'flight', bet, gameData]
        );

        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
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
            return res.json({ success: false, message: 'Самолет уже улетел!' });
        }

        const win = Math.floor(data.bet * currentMultiplier);
        await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE telegram_id = $2', [win, userId]);
        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);

        res.json({ success: true, win, crashPoint: data.crashPoint });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Сервер запущен на ${PORT}`));
