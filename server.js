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

const CASE_PRICE = 50;

const CASE_ITEMS = [
    { id: 'heart', name: 'Сердце', emoji: '❤️', price: 15, weight: 38, rarity: 'common' },
    { id: 'bear', name: 'Мишка', emoji: '🧸', price: 18, weight: 34, rarity: 'common' },
    { id: 'rose', name: 'Роза', emoji: '🌹', price: 22, weight: 30, rarity: 'common' },
    { id: 'cake', name: 'Торт', emoji: '🎂', price: 28, weight: 26, rarity: 'common' },
    { id: 'bouquet', name: 'Букет', emoji: '💐', price: 35, weight: 22, rarity: 'uncommon' },
    { id: 'gift', name: 'Подарок', emoji: '🎁', price: 40, weight: 20, rarity: 'uncommon' },
    { id: 'cookie', name: 'Печенье-сердечко', emoji: '🍪', price: 45, weight: 18, rarity: 'uncommon' },
    { id: 'sparkler', name: 'Праздничный фонтан', emoji: '🎇', price: 55, weight: 16, rarity: 'uncommon' },
    { id: 'bunny', name: 'Желейный зайчик', emoji: '🐰', price: 65, weight: 14, rarity: 'rare' },
    { id: 'homemade-cake', name: 'Домашний торт', emoji: '🍰', price: 75, weight: 12, rarity: 'rare' },
    { id: 'wine', name: 'Пряное вино', emoji: '🍷', price: 85, weight: 10, rarity: 'rare' },
    { id: 'santa-hat', name: 'Шапка Санты', emoji: '🎅', price: 95, weight: 8, rarity: 'rare' },
    { id: 'sakura', name: 'Цветок сакуры', emoji: '🌸', price: 110, weight: 6, rarity: 'epic' },
    { id: 'calendar', name: 'Календарь', emoji: '📅', price: 125, weight: 5, rarity: 'epic' },
    { id: 'snow-globe', name: 'Снежный шар', emoji: '❄️', price: 140, weight: 4, rarity: 'epic' }
];

const DEMO_USER = { id: 1, username: 'Гость', balance_stars: 5000, inventory: [] };
let currentGame = null;

app.post('/api/auth', (req, res) => res.json(DEMO_USER));
app.get('/api/inventory', (req, res) => res.json(DEMO_USER.inventory));

app.post('/api/inventory/sell', (req, res) => {
    const { itemIndex } = req.body;
    if (itemIndex === undefined || !DEMO_USER.inventory[itemIndex]) return res.status(400).json({ error: 'Не найдено' });
    DEMO_USER.balance_stars += DEMO_USER.inventory[itemIndex].price;
    DEMO_USER.inventory.splice(itemIndex, 1);
    res.json({ success: true, newBalance: DEMO_USER.balance_stars });
});

app.get('/api/case/info', (req, res) => res.json({ price: CASE_PRICE, items: CASE_ITEMS }));

app.post('/api/case/open', async (req, res) => {
    if (DEMO_USER.balance_stars < CASE_PRICE) return res.status(400).json({ error: 'Мало звезд' });
    DEMO_USER.balance_stars -= CASE_PRICE;
    
    const totalWeight = CASE_ITEMS.reduce((sum, item) => sum + item.weight, 0);
    let random = Math.random() * totalWeight;
    let selectedItem = CASE_ITEMS[0];
    for (const item of CASE_ITEMS) {
        if (random < item.weight) { selectedItem = item; break; }
        random -= item.weight;
    }
    DEMO_USER.inventory.push({ ...selectedItem, obtainedAt: new Date() });
    res.json({ success: true, item: selectedItem, newBalance: DEMO_USER.balance_stars });
});

app.post('/api/game/cancel', (req, res) => { currentGame = null; res.json({ success: true }); });

// --- МИНЫ ---
app.post('/api/game/mines/start', async (req, res) => {
    const { bet, minesCount } = req.body;
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    currentGame = null; DEMO_USER.balance_stars -= bet;
    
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
    DEMO_USER.balance_stars += win; currentGame = null;
    res.json({ success: true, win });
});

// --- РАКЕТКА ---
app.post('/api/game/rocket/start', async (req, res) => {
    const { bet } = req.body;
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    currentGame = null; DEMO_USER.balance_stars -= bet;
    const crashPoint = (1.2 + Math.pow(Math.random(), 2) * 8.8).toFixed(2);
    currentGame = { type: 'rocket', crashPoint: parseFloat(crashPoint), bet };
    res.json({ success: true, crashPoint: currentGame.crashPoint });
});
app.post('/api/game/rocket/cashout', async (req, res) => {
    const { currentMultiplier } = req.body;
    if (!currentGame || currentGame.type !== 'rocket') return res.status(400).json({ error: 'Нет игры' });
    if (currentMultiplier >= currentGame.crashPoint) { currentGame = null; return res.json({ success: false }); }
    const win = Math.floor(currentGame.bet * currentMultiplier);
    DEMO_USER.balance_stars += win; currentGame = null;
    res.json({ success: true, win });
});

// --- КОРОВКА ---
app.post('/api/game/cow/start', async (req, res) => {
    const { bet } = req.body;
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    currentGame = null; DEMO_USER.balance_stars -= bet;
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
    if (currentGame.steps[currentGame.currentStep] === 'dead') { currentGame = null; return res.json({ status: 'dead' }); }
    currentGame.currentStep++;
    res.json({ status: 'safe', step: currentGame.currentStep, multiplier: (1 + currentGame.currentStep * 0.3).toFixed(2) });
});
app.post('/api/game/cow/cashout', async (req, res) => {
    if (!currentGame || currentGame.type !== 'cow') return res.status(400).json({ error: 'Нет игры' });
    const win = Math.floor(currentGame.bet * (1 + currentGame.currentStep * 0.3));
    DEMO_USER.balance_stars += win; currentGame = null;
    res.json({ success: true, win });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Сервер DoDEP на порту ${PORT}`));
