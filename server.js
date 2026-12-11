const express = require('express');
const app = express();
app.use(express.json());
app.use(express.static('public'));

// Имитация базы данных
const users = {};

// Создание или получение пользователя
app.post('/api/auth', (req, res) => {
    const { userId, username } = req.body;
    if (!users[userId]) {
        users[userId] = {
            username: username || 'Player',
            balanceRub: 1000.00, // Баланс в рублях
            balanceStars: 100,   // Баланс в звездах
            activeGame: null
        };
    }
    res.json(users[userId]);
});

// Начало игры "Сапер" (Mines)
app.post('/api/game/mines/start', (req, res) => {
    const { userId, betAmount, currency, minesCount } = req.body;
    const user = users[userId];
    
    // Проверка баланса
    if (currency === 'RUB' && user.balanceRub < betAmount) return res.status(400).json({error: 'Недостаточно рублей'});
    if (currency === 'STARS' && user.balanceStars < betAmount) return res.status(400).json({error: 'Недостаточно звезд'});

    // Списание ставки
    if (currency === 'RUB') user.balanceRub -= betAmount;
    else user.balanceStars -= betAmount;

    // Генерация поля (25 ячеек)
    user.activeGame = {
        betAmount,
        currency,
        minesCount,
        openedCells: [],
        mines: generateMines(minesCount)
    };

    res.json({ success: true, balanceRub: user.balanceRub, balanceStars: user.balanceStars });
});

// Логика клика по ячейке
app.post('/api/game/mines/click', (req, res) => {
    const { userId, cellIndex } = req.body;
    const user = users[userId];
    const game = user.activeGame;

    if (!game) return res.status(400).json({error: 'Игра не найдена'});
    if (game.openedCells.includes(cellIndex)) return res.status(400).json({error: 'Ячейка уже открыта'});

    // Попали на мину?
    if (game.mines.includes(cellIndex)) {
        user.activeGame = null; // Сброс игры
        return res.json({ status: 'lose', mines: game.mines });
    }

    // Открыли безопасную ячейку
    game.openedCells.push(cellIndex);
    // Подсчет коэффициента (упрощенно)
    const multiplier = (1 + (game.openedCells.length * 0.2)).toFixed(2);
    
    res.json({ 
        status: 'safe', 
        cellIndex, 
        multiplier,
        currentWin: (game.betAmount * multiplier).toFixed(2)
    });
});

// Функция генерации мин
function generateMines(count) {
    const mines = new Set();
    while (mines.size < count) {
        mines.add(Math.floor(Math.random() * 25));
    }
    return Array.from(mines);
}

app.listen(3000, () => console.log('DoDEP Server running on port 3000'));
