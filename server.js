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

// --- НАСТРОЙКА КЕЙСА ---
const CASE_PRICE = 50; // Кейс стоит 50 звезд

// weight - шанс выпадения (чем больше, тем чаще). 
// Сумма weight всех предметов = 250. Шанс = weight / 250 * 100%.
const CASE_ITEMS = [
    // Обычные (часто падают, дешевые)
    { id: 'heart', name: 'Сердце', emoji: '💝', price: 15, weight: 45, rarity: 'common' },
    { id: 'bear', name: 'Мишка', emoji: '🧸', price: 15, weight: 45, rarity: 'common' },
    
    // Необычные
    { id: 'gift', name: 'Подарок', emoji: '🎁', price: 25, weight: 25, rarity: 'rare' },
    { id: 'rose', name: 'Роза', emoji: '🌹', price: 25, weight: 25, rarity: 'rare' },
    
    // Редкие (окупают кейс)
    { id: 'cake', name: 'Торт', emoji: '🎂', price: 50, weight: 15, rarity: 'epic' },
    { id: 'bouquet', name: 'Букет', emoji: '💐', price: 50, weight: 15, rarity: 'epic' },
    { id: 'champagne', name: 'Шампанское', emoji: '🍾', price: 50, weight: 15, rarity: 'epic' },
    { id: 'rocket', name: 'Ракета', emoji: '🚀', price: 50, weight: 15, rarity: 'epic' },
    
    // Эпические (x2 от цены)
    { id: 'cup', name: 'Кубок', emoji: '🏆', price: 100, weight: 8, rarity: 'legendary' },
    { id: 'ring', name: 'Кольцо', emoji: '💍', price: 100, weight: 8, rarity: 'legendary' },
    { id: 'diamond', name: 'Алмаз', emoji: '💎', price: 100, weight: 8, rarity: 'legendary' },
    
    // MAKER (Джекпот, очень редкие)
    { id: 'statue', name: 'Статуя', emoji: '🗽', price: 359, weight: 3, rarity: 'maker' },
    { id: 'icecream', name: 'Мороженое', emoji: '🍦', price: 300, weight: 2, rarity: 'maker' },
    { id: 'dog', name: 'Собака', emoji: '🐕', price: 400, weight: 1, rarity: 'maker' },
    { id: 'spaghetti', name: 'Спагетти', emoji: '🍝', price: 450, weight: 0.5, rarity: 'maker' }
];

const DEMO_USER = { 
    id: 1, 
    username: 'Гость', 
    balance_stars: 5000, 
    inventory: [] 
};

let currentGame = null;

app.post('/api/auth', (req, res) => res.json(DEMO_USER));

// --- ИНВЕНТАРЬ ---
app.get('/api/inventory', (req, res) => {
    res.json(DEMO_USER.inventory);
});

// --- КЕЙСЫ ---
app.get('/api/case/info', (req, res) => {
    res.json({ price: CASE_PRICE, items: CASE_ITEMS });
});

app.post('/api/case/open', async (req, res) => {
    if (DEMO_USER.balance_stars < CASE_PRICE) return res.status(400).json({ error: 'Мало звезд' });
    
    DEMO_USER.balance_stars -= CASE_PRICE;
    
    // Логика взвешенного рандома
    const totalWeight = CASE_ITEMS.reduce((sum, item) => sum + item.weight, 0);
    let random = Math.random() * totalWeight;
    let selectedItem = CASE_ITEMS[0];
    
    for (const item of CASE_ITEMS) {
        if (random < item.weight) {
            selectedItem = item;
            break;
        }
        random -= item.weight;
    }
    
    DEMO_USER.inventory.push({ ...selectedItem, obtainedAt: new Date() });
    
    res.json({ success: true, item: selectedItem, newBalance: DEMO_USER.balance_stars });
});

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

// --- РАКЕТКА ---
app.post('/api/game/rocket/start', async (req, res) => {
    const { bet } = req.body;
    if (currentGame) return res.status(400).json({ error: 'У вас уже есть игра' });
    if (DEMO_USER.balance_stars < bet) return res.status(400).json({ error: 'Мало звезд' });
    DEMO_USER.balance_stars -= bet;
    const crashPoint = (1.2 + Math.pow(Math.random(), 2) * 8.8).toFixed(2);
    currentGame = { type: 'rocket', crashPoint: parseFloat(crashPoint), bet };
    res.json({ success: true, crashPoint: currentGame.crashPoint });
});
app.post('/api/game/rocket/cashout', async (req, res) => {
    const { currentMultiplier } = req.body;
    if (!currentGame || currentGame.type !== 'rocket') return res.status(400).json({ error: 'Нет игры' });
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
