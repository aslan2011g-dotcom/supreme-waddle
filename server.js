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

const DEMO_USER = {
    id: 1,
    username: 'Гость',
    balance_stars: 5000,
    balance_rub: 5000,
    bonus_claimed: true
};

let currentGame = null;

app.post('/api/auth', (req, res) => res.json(DEMO_USER));

// ==================== ИГРА 1: МИНЫ ====================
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

app.post('/api/game/mines/click', async (req, res) => {
    const { cellIndex } = req.body;
    
    // Если игры нет (проиграл или забрал) — отказ
    if (!currentGame || currentGame.type !== 'mines') {
        return res.status(400).json({ error: 'Игра уже окончена' });
    }
    
    if (currentGame.opened.includes(cellIndex)) {
        return res.status(400).json({ error: 'Клетка уже открыта' });
    }

    if (currentGame.mines.includes(cellIndex)) {
        const mines = currentGame.mines;
        currentGame = null; // СРАЗУ УДАЛЯЕМ ИГРУ ПРИ ПРОИГРЫШЕ
        return res.json({ status: 'lose', mines });
    } else {
        currentGame.opened.push(cellIndex);
        const multiplier = (1 + currentGame.opened.length * 0.2).toFixed(2);
        return res.json({ status: 'safe', multiplier });
    }
});

app.post('/api/game/mines/cashout', async (req, res) => {
    if (!currentGame || currentGame.type !== 'mines') return res.status(400).json({ error: 'Нет игры' });
    if (currentGame.opened.length === 0) return res.status(400).json({ error: 'Откройте ячейку' });
    
    const multiplier = (1 + currentGame.opened.length * 0.2).toFixed(2);
    const win = Math.floor(currentGame.bet * multiplier);
    DEMO_USER.balance_stars += win;
    currentGame = null;
    
    res.json({ success: true, win, multiplier, newBalance: DEMO_USER.balance_stars });
});

// ==================== ИГРА 2: АПГРЕЙД ====================
app.post('/api/game/upgrade/start', async (req, res) => {
    const { bet, chance } = req.body;
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    
    DEMO_USER.balance_stars -= bet;
    const isWin = (Math.random() * 100) <= chance;
    
    if (isWin) {
        const win = Math.floor(bet * (100 / chance));
        DEMO_USER.balance_stars += win;
        return res.json({ success: true, isWin: true, win, newBalance: DEMO_USER.balance_stars });
    } else {
        return res.json({ success: true, isWin: false, newBalance: DEMO_USER.balance_stars });
    }
});

// ==================== ИГРА 3: РЕЙС ====================
app.post('/api/game/flight/start', async (req, res) => {
    const { bet } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть активная игра' });
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    
    DEMO_USER.balance_stars -= bet;
    const crashPoint = (1 + Math.pow(Math.random(), 3) * 9).toFixed(2);
    currentGame = { type: 'flight', crashPoint, bet };
    res.json({ success: true });
});

app.post('/api/game/flight/cashout', async (req, res) => {
    const { currentMultiplier } = req.body;
    if (!currentGame || currentGame.type !== 'flight') return res.status(400).json({ error: 'Нет игры' });
    
    // Если клиент пытается забрать, когда уже улетел
    if (currentMultiplier > currentGame.crashPoint) {
        currentGame = null;
        return res.json({ success: false, message: 'Самолет улетел', newBalance: DEMO_USER.balance_stars });
    }
    
    const win = Math.floor(currentGame.bet * currentMultiplier);
    DEMO_USER.balance_stars += win;
    currentGame = null;
    
    res.json({ success: true, win, newBalance: DEMO_USER.balance_stars });
});

// ==================== ИГРА 4: КОРОВКА ====================
app.post('/api/game/cow/start', async (req, res) => {
    const { bet } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть активная игра' });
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
        return res.json({ status: 'dead', newBalance: DEMO_USER.balance_stars });
    }
    
    currentGame.currentStep++;
    res.json({ status: 'safe', step: currentGame.currentStep, multiplier: (1 + currentGame.currentStep * 0.3).toFixed(2) });
});

app.post('/api/game/cow/cashout', async (req, res) => {
    if (!currentGame || currentGame.type !== 'cow') return res.status(400).json({ error: 'Нет игры' });
    if (currentGame.currentStep === 0) return res.status(400).json({ error: 'Сделайте шаг' });
    
    const multiplier = (1 + currentGame.currentStep * 0.3).toFixed(2);
    const win = Math.floor(currentGame.bet * multiplier);
    DEMO_USER.balance_stars += win;
    currentGame = null;
    
    res.json({ success: true, win, multiplier, newBalance: DEMO_USER.balance_stars });
});

// ==================== ИГРА 5: ШТОРМ ====================
app.post('/api/game/storm/start', async (req, res) => {
    const { bet } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть активная игра' });
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    
    DEMO_USER.balance_stars -= bet;
    currentGame = { type: 'storm', bet, currentMult: 1.0 };
    res.json({ success: true });
});

app.post('/api/game/storm/step', async (req, res) => {
    if (!currentGame || currentGame.type !== 'storm') return res.status(400).json({ error: 'Нет игры' });
    
    if (Math.random() < 0.15) {
        currentGame = null;
        return res.json({ status: 'crash', newBalance: DEMO_USER.balance_stars });
    }
    
    currentGame.currentMult += 0.2;
    res.json({ status: 'safe', multiplier: currentGame.currentMult.toFixed(2) });
});

app.post('/api/game/storm/cashout', async (req, res) => {
    if (!currentGame || currentGame.type !== 'storm') return res.status(400).json({ error: 'Нет игры' });
    if (currentGame.currentMult <= 1.0) return res.status(400).json({ error: 'Сделайте шаг' });
    
    const win = Math.floor(currentGame.bet * currentGame.currentMult);
    DEMO_USER.balance_stars += win;
    currentGame = null;
    
    res.json({ success: true, win, multiplier: currentGame.currentMult.toFixed(2), newBalance: DEMO_USER.balance_stars });
});

// ==================== ИГРА 6: РАКЕТКА ====================
app.post('/api/game/rocket/start', async (req, res) => {
    const { bet } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть активная игра' });
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    
    DEMO_USER.balance_stars -= bet;
    const crashPoint = (1 + Math.pow(Math.random(), 2) * 15).toFixed(2);
    currentGame = { type: 'rocket', crashPoint, bet };
    res.json({ success: true });
});

app.post('/api/game/rocket/cashout', async (req, res) => {
    const { currentMultiplier } = req.body;
    if (!currentGame || currentGame.type !== 'rocket') return res.status(400).json({ error: 'Нет игры' });
    
    if (currentMultiplier > currentGame.crashPoint) {
        currentGame = null;
        return res.json({ success: false, message: 'Краш', newBalance: DEMO_USER.balance_stars });
    }
    
    const win = Math.floor(currentGame.bet * currentMultiplier);
    DEMO_USER.balance_stars += win;
    currentGame = null;
    
    res.json({ success: true, win, newBalance: DEMO_USER.balance_stars });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Сервер DoDEP (Демо) на порту ${PORT}`));
