const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

const initData = tg.initData || '';
const headers = { 'Content-Type': 'application/json', 'x-telegram-init-data': initData };

// Загрузка баланса
async function loadBalance() {
    try {
        const res = await fetch('/api/auth', { method: 'POST', headers });
        const user = await res.json();
        document.querySelectorAll('#bal-stars').forEach(el => el.innerText = user.balance_stars);
    } catch (e) { console.error('Ошибка баланса', e); }
}

// Открытие игры (Модалка)
function openGame(gameName) {
    const modal = document.getElementById('game-modal');
    const title = document.getElementById('modal-title');
    const body = document.getElementById('modal-body');

    if (!modal) return; // Если мы не на странице игр

    modal.classList.add('active');
    title.innerText = gameName;
    body.innerHTML = `
        <p style="margin: 20px 0; color: #8b8e9d;">Интерфейс игры <b>${gameName}</b> в разработке.</p>
        <button class="btn primary" onclick="closeGame()">Закрыть</button>
    `;
}

function closeGame() {
    const modal = document.getElementById('game-modal');
    if (modal) modal.classList.remove('active');
}

// Открытие кейса
async function openCase(price) {
    try {
        const res = await fetch('/api/cases/open', {
            method: 'POST', headers, body: JSON.stringify({ casePrice: price })
        });
        const data = await res.json();
        if (data.error) return alert(data.error);
        alert(`Вы выиграли предмет стоимостью ${data.winPrice} ★!`);
        loadBalance();
    } catch (e) { alert('Ошибка сервера'); }
}

// Старт
loadBalance();
