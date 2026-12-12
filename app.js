const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

const initData = tg.initData || '';
const headers = { 'Content-Type': 'application/json', 'x-telegram-init-data': initData };
let currentUser = null;
let gameInterval = null;

// --- Тема ---
function initTheme() {
    const saved = localStorage.getItem('dodep-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
}
function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('dodep-theme', next);
}

// --- Прелоадер ---
window.addEventListener('load', () => {
    setTimeout(() => {
        document.getElementById('preloader').classList.add('hide');
    }, 1200);
});

// --- Баланс ---
async function loadBalance() {
    const res = await fetch('/api/auth', { method: 'POST', headers });
    currentUser = await res.json();
    document.querySelectorAll('#bal-stars').forEach(el => el.innerText = currentUser.balance_stars);
    document.querySelectorAll('#bal-rub').forEach(el => el.innerText = currentUser.balance_rub);

    // Показываем бонус, если не получен
    if (!currentUser.bonus_claimed) {
        document.getElementById('bonus-banner').style.display = 'block';
    } else {
        document.getElementById('bonus-banner').style.display = 'none';
    }
}

// --- Бонус ---
async function claimBonus(type) {
    const res = await fetch('/api/bonus/claim', { method: 'POST', headers, body: JSON.stringify({ type }) });
    const data = await res.json();
    if (data.error) return alert(data.error);
    alert(type === 'rub' ? 'Вы получили 500 ₽!' : 'Вы получили 300 ★!');
    document.getElementById('bonus-banner').style.display = 'none';
    loadBalance();
}

// --- Игры (без изменений из прошлой версии) ---
function openGame(gameName) {
    const modal = document.getElementById('game-modal');
    document.getElementById('modal-title').innerText = gameName;
    const body = document.getElementById('modal-body');
    body.innerHTML = '';
    if (gameInterval) clearInterval(gameInterval);

    if (gameName === 'Мины') renderMines(body);
    else if (gameName === 'Апгрейд') renderUpgrade(body);
    else if (gameName === 'Рейс') renderCrash(body, 'flight');
    else if (gameName === 'Ракетка') renderCrash(body, 'rocket');
    else if (gameName === 'Коровка') renderSteps(body, 'cow');
    else if (gameName === 'Шторм') renderSteps(body, 'storm');

    modal.classList.add('active');
}

function closeGame() {
    document.getElementById('game-modal').classList.remove('active');
    if (gameInterval) clearInterval(gameInterval);
    loadBalance();
}

// ... (Функции renderMines, startMines, cashoutMines, renderUpgrade, spinUpgrade, renderCrash, startCrash, cashoutCrash, renderSteps, startSteps, nextStep, cashoutSteps — оставь без изменений из предыдущего ответа)
// ВСТАВЬ ИХ СЮДА

// Старт
initTheme();
loadBalance();
