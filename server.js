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

// ==================== ПОДКЛЮЧЕНИЕ К POSTGRESQL ====================
// Render автоматически передает DATABASE_URL, если вы создали базу данных
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false // Для Render/Neon
});

// Инициализация таблиц при старте
async function initDB() {
    const client = await pool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS users (
                telegram_id BIGINT PRIMARY KEY,
                username TEXT,
                balance_rub DOUBLE PRECISION DEFAULT 1000,
                balance_stars INTEGER DEFAULT 100,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS inventory (
                id SERIAL PRIMARY KEY,
                user_id BIGINT REFERENCES users(telegram_id),
                gift_id TEXT,
                gift_name TEXT,
                is_nft BOOLEAN DEFAULT FALSE,
                bought_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS transactions (
                id SERIAL PRIMARY KEY,
                user_id BIGINT REFERENCES users(telegram_id),
                type TEXT NOT NULL,
                amount DOUBLE PRECISION NOT NULL,
                currency TEXT NOT NULL,
                meta TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS active_games (
                user_id BIGINT PRIMARY KEY REFERENCES users(telegram_id),
                game_type TEXT NOT NULL,
                bet DOUBLE PRECISION NOT NULL,
                currency TEXT NOT NULL,
                data TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('[DB] Таблицы успешно инициализированы');
    } catch (err) {
        console.error('[DB] Ошибка инициализации:', err);
    } finally {
        client.release();
    }
}
initDB();

// ==================== TELEGRAM API ====================
const TG_API = `https://api.telegram.org/bot${process.env.BOT_TOKEN}`;

async function tgRequest(method, body = {}) {
    const res = await fetch(`${TG_API}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.description || `Telegram API Error: ${method}`);
    return data.result;
}

// ==================== MIDDLEWARE АВТОРИЗАЦИИ ====================
const authMiddleware = async (req, res, next) => {
    const initData = req.headers['x-telegram-init-data'];

    // Режим разработки в браузере (без Telegram)
    if (process.env.NODE_ENV === 'development' || !process.env.BOT_TOKEN) {
        req.user = { id: 999999999, username: 'dev_user' };
        return next();
    }

    if (!initData) return res.status(401).json({ error: 'Нет данных авторизации' });

    try {
        const result = await validate(initData, process.env.BOT_TOKEN, { expiresIn: 3600 });
        req.user = result.user;
        next();
    } catch (err) {
        return res.status(403).json({ error: 'Недействительная подпись initData', details: err.message });
    }
};

// ==================== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ====================
async function getOrCreateUser(userId, username) {
    let res = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [userId]);
    if (res.rows.length === 0) {
        await pool.query(
            'INSERT INTO users (telegram_id, username) VALUES ($1, $2)',
            [userId, username || 'Player']
        );
        res = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [userId]);
        console.log(`[DB] Создан новый пользователь: ${userId}`);
    }
    return res.rows[0];
}

async function logTransaction(userId, type, amount, currency, meta = null) {
    await pool.query(
        'INSERT INTO transactions (user_id, type, amount, currency, meta) VALUES ($1, $2, $3, $4, $5)',
        [userId, type, amount, currency, meta ? JSON.stringify(meta) : null]
    );
}

// ==================== МАРШРУТЫ: АВТОРИЗАЦИЯ ====================
app.post('/api/auth', authMiddleware, async (req, res) => {
    try {
        const user = await getOrCreateUser(req.user.id, req.user.username);
        res.json(user);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== МАРШРУТЫ: ПОЛЬЗОВАТЕЛЬ ====================
app.get('/api/user/me', authMiddleware, async (req, res) => {
    try {
        const user = await getOrCreateUser(req.user.id, req.user.username);
        const inv = await pool.query('SELECT * FROM inventory WHERE user_id = $1 ORDER BY bought_at DESC', [req.user.id]);
        res.json({ ...user, inventory: inv.rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== МАРШРУТЫ: ПОДАРКИ ====================
app.get('/api/gifts', authMiddleware, async (req, res) => {
    try {
        const result = await tgRequest('getAvailableGifts');
        res.json(result.gifts || []);
    } catch (error) {
        console.error('[TG] getAvailableGifts error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/gifts/buy', authMiddleware, async (req, res) => {
    const { giftId, starCost } = req.body;
    const userId = req.user.id;

    if (!giftId || !starCost) return res.status(400).json({ error: 'Не указаны giftId или starCost' });

    try {
        const user = await getOrCreateUser(userId, req.user.username);

        if (user.balance_stars < starCost) {
            return res.status(400).json({ error: 'Недостаточно звёзд' });
        }

        await tgRequest('sendGift', {
            user_id: userId,
            gift_id: giftId,
            pay_for_upgrade: true
        });

        // Транзакция для безопасности
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE telegram_id = $2', [starCost, userId]);
            await client.query('INSERT INTO inventory (user_id, gift_id, gift_name, is_nft) VALUES ($1, $2, $3, $4)', [userId, giftId, `Gift_${giftId}`, true]);
            await client.query('COMMIT');
        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        } finally {
            client.release();
        }

        await logTransaction(userId, 'gift_buy', starCost, 'STARS', { giftId });

        res.json({ success: true, message: 'NFT-подарок отправлен!', newBalance: user.balance_stars - starCost });
    } catch (error) {
        console.error('[TG] sendGift error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// ==================== МАРШРУТЫ: ИГРА "САПЕР" ====================
app.post('/api/game/mines/start', authMiddleware, async (req, res) => {
    const { bet, currency, mines } = req.body;
    const userId = req.user.id;

    const betAmount = parseFloat(bet);
    const minesCount = parseInt(mines);

    if (!betAmount || betAmount <= 0) return res.status(400).json({ error: 'Некорректная ставка' });
    if (!minesCount || minesCount < 1 || minesCount > 24) return res.status(400).json({ error: 'Некорректное количество мин' });

    try {
        const user = await getOrCreateUser(userId, req.user.username);

        if (currency === 'RUB' && user.balance_rub < betAmount) return res.status(400).json({ error: 'Недостаточно рублей' });
        if (currency === 'STARS' && user.balance_stars < betAmount) return res.status(400).json({ error: 'Недостаточно звёзд' });

        // Списание ставки
        if (currency === 'RUB') {
            await pool.query('UPDATE users SET balance_rub = balance_rub - $1 WHERE telegram_id = $2', [betAmount, userId]);
        } else {
            await pool.query('UPDATE users SET balance_stars = balance_stars - $1 WHERE telegram_id = $2', [betAmount, userId]);
        }
        await logTransaction(userId, 'game_bet', betAmount, currency, { game: 'mines' });

        // Генерация мин
        const minePositions = [];
        while (minePositions.length < minesCount) {
            const pos = Math.floor(Math.random() * 25);
            if (!minePositions.includes(pos)) minePositions.push(pos);
        }

        // Сохранение активной игры
        await pool.query(
            'INSERT INTO active_games (user_id, game_type, bet, currency, data) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id) DO UPDATE SET bet = $3, currency = $4, data = $5',
            [userId, 'mines', betAmount, currency, JSON.stringify({ mines: minePositions, opened: [] })]
        );

        res.json({ success: true, mines: minePositions });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/game/mines/cashout', authMiddleware, async (req, res) => {
    const userId = req.user.id;

    try {
        const gameRes = await pool.query('SELECT * FROM active_games WHERE user_id = $1', [userId]);
        if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Нет активной игры' });

        const game = gameRes.rows[0];
        const data = JSON.parse(game.data);
        const openedCount = data.opened.length;

        if (openedCount === 0) return res.status(400).json({ error: 'Вы не открыли ни одной ячейки' });

        const multiplier = 1 + openedCount * 0.2;
        const win = game.bet * multiplier;

        if (game.currency === 'RUB') {
            await pool.query('UPDATE users SET balance_rub = balance_rub + $1 WHERE telegram_id = $2', [win, userId]);
        } else {
            await pool.query('UPDATE users SET balance_stars = balance_stars + $1 WHERE telegram_id = $2', [Math.round(win), userId]);
        }
        await logTransaction(userId, 'game_win', win, game.currency, { game: 'mines', multiplier });

        await pool.query('DELETE FROM active_games WHERE user_id = $1', [userId]);

        res.json({ success: true, win: win.toFixed(2), multiplier: multiplier.toFixed(2) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==================== HEALTH CHECK (для Render) ====================
app.get('/health', (req, res) => {
    res.status(200).send('OK');
});

// ==================== ЗАПУСК СЕРВЕРА ====================
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 DoDEP сервер запущен на порту ${PORT}`);
    console.log(`📦 BOT_TOKEN: ${process.env.BOT_TOKEN ? 'установлен' : 'НЕ УСТАНОВЛЕН'}`);
    console.log(`🗄️ DATABASE_URL: ${process.env.DATABASE_URL ? 'установлен' : 'НЕ УСТАНОВЛЕН (будет ошибка при запросах к БД)'}\n`);
});
