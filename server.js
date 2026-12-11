import express from 'express';
import Database from 'better-sqlite3';
import { validate } from '@tma.js/init-data';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

// ==================== БАЗА ДАННЫХ ====================
const db = new Database('dodep.db');
db.pragma('journal_mode = WAL');

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        telegram_id INTEGER PRIMARY KEY,
        username TEXT,
        balance_rub REAL DEFAULT 1000,
        balance_stars INTEGER DEFAULT 100,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        gift_id TEXT,
        gift_name TEXT,
        is_nft BOOLEAN DEFAULT 0,
        bought_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(telegram_id)
    );

    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL,
        meta TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(telegram_id)
    );

    CREATE TABLE IF NOT EXISTS active_games (
        user_id INTEGER PRIMARY KEY,
        game_type TEXT NOT NULL,
        bet REAL NOT NULL,
        currency TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(telegram_id)
    );
`);

console.log('[DB] База данных инициализирована');

// ==================== TELEGRAM API ====================
const TG_API = `https://api.telegram.org/bot${process.env.BOT_TOKEN}`;

async function tgRequest(method, body = {}) {
    const res = await fetch(`${TG_API}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.description || `Ошибка Telegram API: ${method}`);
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
function getOrCreateUser(userId, username) {
    let user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(userId);
    if (!user) {
        db.prepare('INSERT INTO users (telegram_id, username) VALUES (?, ?)').run(userId, username || 'Player');
        user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(userId);
        console.log(`[DB] Создан новый пользователь: ${userId}`);
    }
    return user;
}

function logTransaction(userId, type, amount, currency, meta = null) {
    db.prepare('INSERT INTO transactions (user_id, type, amount, currency, meta) VALUES (?, ?, ?, ?, ?)')
        .run(userId, type, amount, currency, meta ? JSON.stringify(meta) : null);
}

// ==================== МАРШРУТЫ: АВТОРИЗАЦИЯ ====================
app.post('/api/auth', authMiddleware, (req, res) => {
    const user = getOrCreateUser(req.user.id, req.user.username);
    res.json(user);
});

// ==================== МАРШРУТЫ: ПОЛЬЗОВАТЕЛЬ ====================
app.get('/api/user/me', authMiddleware, (req, res) => {
    const user = getOrCreateUser(req.user.id, req.user.username);
    const inventory = db.prepare('SELECT * FROM inventory WHERE user_id = ? ORDER BY bought_at DESC').all(req.user.id);
    res.json({ ...user, inventory });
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
    const user = getOrCreateUser(userId, req.user.username);

    if (!giftId || !starCost) {
        return res.status(400).json({ error: 'Не указаны giftId или starCost' });
    }

    if (user.balance_stars < starCost) {
        return res.status(400).json({ error: 'Недостаточно звёзд' });
    }

    try {
        await tgRequest('sendGift', {
            user_id: userId,
            gift_id: giftId,
            pay_for_upgrade: true
        });

        db.prepare('UPDATE users SET balance_stars = balance_stars - ? WHERE telegram_id = ?')
            .run(starCost, userId);

        db.prepare('INSERT INTO inventory (user_id, gift_id, gift_name, is_nft) VALUES (?, ?, ?, 1)')
            .run(userId, giftId, `Gift_${giftId}`);

        logTransaction(userId, 'gift_buy', starCost, 'STARS', { giftId });

        res.json({ success: true, message: 'NFT-подарок отправлен!', newBalance: user.balance_stars - starCost });
    } catch (error) {
        console.error('[TG] sendGift error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// ==================== МАРШРУТЫ: ИГРА "САПЕР" ====================
app.post('/api/game/mines/start', authMiddleware, (req, res) => {
    const { bet, currency, mines } = req.body;
    const userId = req.user.id;

    const betAmount = parseFloat(bet);
    const minesCount = parseInt(mines);

    if (!betAmount || betAmount <= 0) return res.status(400).json({ error: 'Некорректная ставка' });
    if (!minesCount || minesCount < 1 || minesCount > 24) return res.status(400).json({ error: 'Некорректное количество мин' });

    const user = getOrCreateUser(userId, req.user.username);

    if (currency === 'RUB' && user.balance_rub < betAmount) {
        return res.status(400).json({ error: 'Недостаточно рублей' });
    }
    if (currency === 'STARS' && user.balance_stars < betAmount) {
        return res.status(400).json({ error: 'Недостаточно звёзд' });
    }

    // Списание ставки
    if (currency === 'RUB') {
        db.prepare('UPDATE users SET balance_rub = balance_rub - ? WHERE telegram_id = ?').run(betAmount, userId);
    } else {
        db.prepare('UPDATE users SET balance_stars = balance_stars - ? WHERE telegram_id = ?').run(betAmount, userId);
    }
    logTransaction(userId, 'game_bet', betAmount, currency, { game: 'mines' });

    // Генерация мин
    const minePositions = [];
    while (minePositions.length < minesCount) {
        const pos = Math.floor(Math.random() * 25);
        if (!minePositions.includes(pos)) minePositions.push(pos);
    }

    // Сохранение активной игры
    db.prepare('INSERT OR REPLACE INTO active_games (user_id, game_type, bet, currency, data) VALUES (?, ?, ?, ?, ?)')
        .run(userId, 'mines', betAmount, currency, JSON.stringify({ mines: minePositions, opened: [] }));

    res.json({ success: true, mines: minePositions });
});

app.post('/api/game/mines/cashout', authMiddleware, (req, res) => {
    const userId = req.user.id;
    const game = db.prepare('SELECT * FROM active_games WHERE user_id = ?').get(userId);

    if (!game) return res.status(400).json({ error: 'Нет активной игры' });

    const data = JSON.parse(game.data);
    const openedCount = data.opened.length;

    if (openedCount === 0) return res.status(400).json({ error: 'Вы не открыли ни одной ячейки' });

    const multiplier = 1 + openedCount * 0.2;
    const win = game.bet * multiplier;

    if (game.currency === 'RUB') {
        db.prepare('UPDATE users SET balance_rub = balance_rub + ? WHERE telegram_id = ?').run(win, userId);
    } else {
        db.prepare('UPDATE users SET balance_stars = balance_stars + ? WHERE telegram_id = ?').run(Math.round(win), userId);
    }
    logTransaction(userId, 'game_win', win, game.currency, { game: 'mines', multiplier });

    db.prepare('DELETE FROM active_games WHERE user_id = ?').run(userId);

    res.json({ success: true, win: win.toFixed(2), multiplier: multiplier.toFixed(2) });
});

// ==================== ЗАПУСК СЕРВЕРА ====================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`\n🚀 DoDEP сервер запущен: http://localhost:${PORT}`);
    console.log(`📦 BOT_TOKEN: ${process.env.BOT_TOKEN ? 'установлен' : 'НЕ УСТАНОВЛЕН (режим разработки)'}`);
    console.log(`🎮 Режим: ${process.env.NODE_ENV || 'production'}\n`);
});
