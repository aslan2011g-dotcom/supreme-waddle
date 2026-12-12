let currentUser = null;
let gameInterval = null;
let authHeaders = {};

// --- АВТОРИЗАЦИЯ ---
function initAuth() {
    const savedUser = localStorage.getItem('dodep_user');
    const savedPass = localStorage.getItem('dodep_pass');
    if (savedUser && savedPass) {
        document.getElementById('auth-username').value = savedUser;
        document.getElementById('auth-password').value = savedPass;
        login(); 
    }
}

async function login() {
    const username = document.getElementById('auth-username').value.trim();
    const password = document.getElementById('auth-password').value.trim();
    if (!username || !password) return alert('Заполните все поля');

    localStorage.setItem('dodep_user', username);
    localStorage.setItem('dodep_pass', password);
    
    authHeaders = { 'Content-Type': 'application/json', 'username': username, 'password': password };
    
    const res = await fetch('/api/auth', { method: 'POST', headers: authHeaders });
    if (!res.ok) return alert('Ошибка авторизации');
    
    currentUser = await res.json();
    updateUI();
}

function updateUI() {
    document.getElementById('auth-modal').classList.remove('active');
    document.getElementById('bal-stars').innerText = currentUser.balance_stars;
    document.getElementById('bal-rub').innerText = currentUser.balance_rub;

    if (!currentUser.bonus_claimed) {
        document.getElementById('bonus-modal').classList.add('active');
    }
}

async function refreshBalance() {
    const res = await fetch('/api/auth', { method: 'POST', headers: authHeaders });
    currentUser = await res.json();
    document.getElementById('bal-stars').innerText = currentUser.balance_stars;
    document.getElementById('bal-rub').innerText = currentUser.balance_rub;
}

// --- БОНУС ---
async function claimBonus(type) {
    const res = await fetch('/api/bonus/claim', { method: 'POST', headers: authHeaders, body: JSON.stringify({ type }) });
    if (res.ok) {
        document.getElementById('bonus-modal').classList.remove('active');
        refreshBalance();
        alert('Бонус получен!');
    }
}

// --- УПРАВЛЕНИЕ ИГРАМИ ---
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
    refreshBalance();
}

// === ИГРА: МИНЫ ===
function renderMines(body) {
    body.innerHTML = `
        <div class="game-controls">
            <input type="number" id="m-bet" value="100" min="10">
            <button class="btn-primary" onclick="startMines()">Начать</button>
            <button class="btn-primary btn-green" id="m-cashout" style="display:none;" onclick="cashoutMines()">Забрать</button>
        </div>
        <div class="mines-grid" id="m-grid"></div>
        <div id="m-status" style="text-align:center; margin-top:15px; font-weight:bold; color:var(--gold); font-size: 20px;"></div>
    `;
}

async function startMines() {
    const bet = parseInt(document.getElementById('m-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    const res = await fetch('/api/game/mines/start', { method: 'POST', headers: authHeaders, body: JSON.stringify({ bet, minesCount: 3 }) });
    if ((await res.json()).error) return alert('Ошибка');

    document.getElementById('m-bet').disabled = true;
    document.getElementById('m-cashout').style.display = 'block';
    const grid = document.getElementById('m-grid');
    grid.innerHTML = '';
    for (let i = 0; i < 25; i++) {
        const cell = document.createElement('div');
        cell.className = 'mine-cell';
        cell.onclick = async () => {
            if (cell.classList.contains('safe') || cell.classList.contains('mine')) return;
            const clickRes = await fetch('/api/game/mines/click', { method: 'POST', headers: authHeaders, body: JSON.stringify({ cellIndex: i }) });
            const clickData = await clickRes.json();
            if (clickData.status === 'lose') {
                cell.classList.add('mine'); cell.innerText = '💣';
                document.querySelectorAll('.mine-cell').forEach((c, idx) => { if(clickData.mines.includes(idx)) { c.classList.add('mine'); c.innerText = '💣'; } });
                document.getElementById('m-status').innerText = 'Вы проиграли!';
                document.getElementById('m-cashout').style.display = 'none';
                document.getElementById('m-bet').disabled = false;
                refreshBalance();
            } else {
                cell.classList.add('safe'); cell.innerText = '💎';
                document.getElementById('m-status').innerText = `Множитель: x${clickData.multiplier}`;
            }
        };
        grid.appendChild(cell);
    }
}

async function cashoutMines() {
    const res = await fetch('/api/game/mines/cashout', { method: 'POST', headers: authHeaders });
    const data = await res.json();
    if (data.error) return alert(data.error);
    alert(`Вы забрали ${data.win} ★ (x${data.multiplier})`);
    closeGame();
}

// === ИГРА: АПГРЕЙД ===
function renderUpgrade(body) {
    body.innerHTML = `
        <div style="text-align: center; font-size: 60px;">🐸 ➡️ 💎</div>
        <div style="text-align: center; font-size: 24px; font-weight: bold; color: var(--gold); margin-top: 10px;">Шанс: 48.5%</div>
        <div class="game-controls">
            <input type="number" id="up-bet" value="100" min="10">
            <button class="btn-primary" onclick="spinUpgrade()">Крутить</button>
        </div>
        <div id="up-result" style="text-align: center; margin-top: 20px; font-size: 24px; font-weight: bold;"></div>
    `;
}

async function spinUpgrade() {
    const bet = parseInt(document.getElementById('up-bet').value);
    const res = await fetch('/api/game/upgrade/start', { method: 'POST', headers: authHeaders, body: JSON.stringify({ bet, chance: 48.5 }) });
    const data = await res.json();
    if (data.error) return alert('Ошибка');
    const resDiv = document.getElementById('up-result');
    resDiv.innerText = 'Крутим...';
    resDiv.style.color = 'white';
    setTimeout(() => {
        if (data.isWin) { resDiv.innerText = `УСПЕХ! +${data.win} ★`; resDiv.style.color = 'var(--green)'; }
        else { resDiv.innerText = 'ПРОВАЛ! Предмет сгорел.'; resDiv.style.color = 'var(--red)'; }
        refreshBalance();
    }, 800);
}

// === ИГРА: РЕЙС / РАКЕТКА ===
function renderCrash(body, type) {
    body.innerHTML = `
        <div class="plane-anim" id="crash-icon">${type === 'flight' ? '✈️' : '🚀'}</div>
        <div class="mult-display" id="crash-mult">1.00x</div>
        <div class="game-controls">
            <input type="number" id="cr-bet" value="100" min="10">
            <button class="btn-primary" id="cr-start" onclick="startCrash('${type}')">Взлет</button>
            <button class="btn-primary btn-green" id="cr-cashout" style="display:none;" onclick="cashoutCrash('${type}')">Забрать</button>
        </div>
        <div id="cr-status" style="text-align:center; margin-top:15px; font-weight:bold; font-size: 20px;"></div>
    `;
}

let currentMult = 1.00;

async function startCrash(type) {
    const bet = parseInt(document.getElementById('cr-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    const res = await fetch(`/api/game/${type}/start`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ bet }) });
    if ((await res.json()).error) return alert('Ошибка');

    document.getElementById('cr-bet').disabled = true;
    document.getElementById('cr-start').style.display = 'none';
    document.getElementById('cr-cashout').style.display = 'block';
    document.getElementById('cr-status').innerText = '';
    currentMult = 1.00;

    gameInterval = setInterval(() => {
        currentMult += 0.05;
        document.getElementById('crash-mult').innerText = currentMult.toFixed(2) + 'x';
    }, 100);
}

async function cashoutCrash(type) {
    clearInterval(gameInterval);
    const res = await fetch(`/api/game/${type}/cashout`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ currentMultiplier: currentMult }) });
    const data = await res.json();
    const status = document.getElementById('cr-status');
    if (data.success) {
        status.innerText = `Забрано: ${data.win} ★ (x${currentMult.toFixed(2)})`;
        status.style.color = 'var(--green)';
    } else {
        status.innerText = 'Краш! Вы проиграли.';
        status.style.color = 'var(--red)';
    }
    document.getElementById('cr-bet').disabled = false;
    document.getElementById('cr-start').style.display = 'block';
    document.getElementById('cr-cashout').style.display = 'none';
    refreshBalance();
}

// === ИГРА: КОРОВКА / ШТОРМ ===
function renderSteps(body, type) {
    body.innerHTML = `
        <div id="steps-info" style="text-align:center; font-size:22px; font-weight:bold; color:var(--gold); margin-bottom:15px;">Шаг: 0</div>
        <div class="steps-container" id="steps-container"></div>
        <div class="game-controls">
            <input type="number" id="st-bet" value="100" min="10">
            <button class="btn-primary" id="st-start" onclick="startSteps('${type}')">Начать</button>
            <button class="btn-primary" id="st-next" style="display:none;" onclick="nextStep('${type}')">Вперёд</button>
            <button class="btn-primary btn-green" id="st-cashout" style="display:none;" onclick="cashoutSteps('${type}')">Забрать</button>
        </div>
        <div id="st-status" style="text-align:center; margin-top:15px; font-weight:bold; font-size: 20px;"></div>
    `;
    if (type === 'cow') {
        document.getElementById('steps-container').innerHTML = Array(15).fill().map((_, i) => `<div class="step-box" id="step-${i}">${i+1}</div>`).join('');
    } else {
        document.getElementById('steps-container').innerHTML = '<div style="font-size: 60px; text-align: center;">🌪️</div>';
    }
}

async function startSteps(type) {
    const bet = parseInt(document.getElementById('st-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    const res = await fetch(`/api/game/${type}/start`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ bet }) });
    if ((await res.json()).error) return alert('Ошибка');

    document.getElementById('st-bet').disabled = true;
    document.getElementById('st-start').style.display = 'none';
    document.getElementById('st-next').style.display = 'block';
    document.getElementById('st-cashout').style.display = 'block';
    document.getElementById('st-status').innerText = '';
}

async function nextStep(type) {
    const res = await fetch(`/api/game/${type}/step`, { method: 'POST', headers: authHeaders });
    const data = await res.json();
    const status = document.getElementById('st-status');

    if (data.status === 'dead' || data.status === 'crash') {
        status.innerText = 'Вы проиграли!';
        status.style.color = 'var(--red)';
        document.getElementById('st-next').style.display = 'none';
        document.getElementById('st-cashout').style.display = 'none';
        document.getElementById('st-bet').disabled = false;
        if (type === 'cow') {
            document.querySelectorAll('.step-box').forEach(el => el.classList.add('dead'));
        }
        refreshBalance();
    } else {
        status.innerText = `Множитель: x${data.multiplier}`;
        status.style.color = 'var(--gold)';
        if (type === 'cow') {
            const box = document.getElementById(`step-${data.step - 1}`);
            if (box) box.classList.add('active');
        }
    }
}

async function cashoutSteps(type) {
    const res = await fetch(`/api/game/${type}/cashout`, { method: 'POST', headers: authHeaders });
    const data = await res.json();
    if (data.error) return alert(data.error);
    alert(`Вы забрали ${data.win} ★ (x${data.multiplier})`);
    closeGame();
}

// --- ЗАПУСК ---
initAuth();
