import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

const DEMO_USER = { id: 1, username: 'Гость', balance_stars: 5000, balance_rub: 5000 };
let currentGame = null;

app.post('/api/auth', (req, res) => res.json(DEMO_USER));

// --- МИНЫ ---
app.post('/api/game/mines/start', async (req, res) => {
    const { bet, minesCount } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть активная игра' });
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    DEMO_USER.balance_stars -= bet;
    const minePositions = [];
    while (minePositions.length < minesCount) {
        const pos = Math.floor(Math.random() * 25);
        if (!minePositions.includes(pos)) minePositions.push(pos);
    }
    currentGame = { type: 'mines', mines: minePositions, opened: [], bet };
    res.json({ success: true });
});
// ... (логика клика и кэшаута мин остается прежней) ...
app.post('/api/game/mines/click', async (req, res) => {
    const { cellIndex } = req.body;
    if (!currentGame || currentGame.type !== 'mines') return res.status(400).json({ error: 'Игра окончена' });
    if (currentGame.opened.includes(cellIndex)) return res.status(400).json({ error: 'Открыто' });
    if (currentGame.mines.includes(cellIndex)) {
        const mines = currentGame.mines; currentGame = null;
        return res.json({ status: 'lose', mines });
    }
    currentGame.opened.push(cellIndex);
    res.json({ status: 'safe', multiplier: (1 + currentGame.opened.length * 0.2).toFixed(2) });
});
app.post('/api/game/mines/cashout', async (req, res) => {
    if (!currentGame || currentGame.type !== 'mines') return res.status(400).json({ error: 'Нет игры' });
    const win = Math.floor(currentGame.bet * (1 + currentGame.opened.length * 0.2));
    DEMO_USER.balance_stars += win;
    currentGame = null;
    res.json({ success: true, win });
});

// --- РАКЕТКА (ГЛАВНОЕ ОБНОВЛЕНИЕ) ---
app.post('/api/game/rocket/start', async (req, res) => {
    const { bet } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть игра' });
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    
    DEMO_USER.balance_stars -= bet;
    // Генерируем точку взрыва (от 1.2x до 10.0x). Чем выше, тем реже.
    const crashPoint = (1.2 + Math.pow(Math.random(), 2) * 8.8).toFixed(2);
    currentGame = { type: 'rocket', crashPoint: parseFloat(crashPoint), bet };
    
    // Отправляем клиенту точку взрыва для анимации
    res.json({ success: true, crashPoint: currentGame.crashPoint });
});

app.post('/api/game/rocket/cashout', async (req, res) => {
    const { currentMultiplier } = req.body;
    if (!currentGame || currentGame.type !== 'rocket') return res.status(400).json({ error: 'Нет игры' });
    
    // Если клиент пытается забрать, когда уже взорвалось
    if (currentMultiplier >= currentGame.crashPoint) {
        currentGame = null;
        return res.json({ success: false, message: 'Взрыв!' });
    }
    
    const win = Math.floor(currentGame.bet * currentMultiplier);
    DEMO_USER.balance_stars += win;
    currentGame = null;
    res.json({ success: true, win });
});

// --- КОРОВКА ---
app.post('/api/game/cow/start', async (req, res) => {
    const { bet } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть игра' });
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    DEMO_USER.balance_stars -= bet;
    const steps = Array(15).fill('safe');
    let deaths = 0;
    while (deaths < 3) {
        const idx = Math.floor(Math.random() * 15);
        if (steps[idx] !== 'dead') { steps[idx] = 'dead'; deaths++; }
    }
    currentGame = { type: 'cow', steps, bet, currentStep: 0 };
    res.json({ success: true });
});
app.post('/api/game/cow/step', async (req, res) => {
    if (!currentGame || currentGame.type !== 'cow') return res.status(400).json({ error: 'Нет игры' });
    if (currentGame.currentStep >= 15) return res.json({ status: 'win', multiplier: 15 });
    if (currentGame.steps[currentGame.currentStep] === 'dead') {
        currentGame = null;
        return res.json({ status: 'dead' });
    }
    currentGame.currentStep++;
    res.json({ status: 'safe', step: currentGame.currentStep, multiplier: (1 + currentGame.currentStep * 0.3).toFixed(2) });
});
app.post('/api/game/cow/cashout', async (req, res) => {
    if (!currentGame || currentGame.type !== 'cow') return res.status(400).json({ error: 'Нет игры' });
    const win = Math.floor(currentGame.bet * (1 + currentGame.currentStep * 0.3));
    DEMO_USER.balance_stars += win;
    currentGame = null;
    res.json({ success: true, win });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Сервер на ${PORT}`));
