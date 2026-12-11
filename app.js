const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

const initData = tg.initData || '';
const headers = { 'Content-Type': 'application/json', 'x-telegram-init-data': initData };
let currentUser = null;
let activeGameInterval = null;

async function loadBalance() {
    try {
        const res = await fetch('/api/auth', { method: 'POST', headers });
        currentUser = await res.json();
        document.querySelectorAll('#bal-stars').forEach(el => el.innerText = currentUser.balance_stars);
    } catch (e) { console.error(e); }
}

function openGame(gameName) {
    const modal = document.getElementById('game-modal');
    if (!modal) return;
    document.getElementById('modal-title').innerText = gameName;
    const body = document.getElementById('modal-body');
    body.innerHTML = '';
    if (activeGameInterval) clearInterval(activeGameInterval);

    if (gameName === 'Мины') renderMines(body);
    else if (gameName === 'Апгрейд') renderUpgrade(body);
    else if (gameName === 'Рейс') renderFlight(body);
    else body.innerHTML = `<div style="text-align:center; padding: 50px; color: #8b8e9d;">Игра "${gameName}" в разработке...</div>`;

    modal.classList.add('active');
}

function closeGame() {
    document.getElementById('game-modal').classList.remove('active');
    if (activeGameInterval) clearInterval(activeGameInterval);
    loadBalance();
}

// === МИНЫ ===
function renderMines(body) {
    body.innerHTML = `
        <div class="game-controls">
            <input type="number" id="m-bet" value="100" min="10">
            <button class="btn-primary" onclick="startMines()">Начать игру</button>
            <button class="btn-primary" id="m-cashout" style="display:none; background: var(--green);" onclick="cashoutMines()">Забрать</button>
        </div>
        <div class="mines-grid" id="m-grid"></div>
        <div id="m-status" style="text-align:center; margin-top:15px; font-weight:bold; color:var(--gold);"></div>
    `;
}

async function startMines() {
    const bet = parseInt(document.getElementById('m-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    
    const res = await fetch('/api/game/mines/start', { method: 'POST', headers, body: JSON.stringify({ bet, minesCount: 3 }) });
    const data = await res.json();
    if (data.error) return alert(data.error);

    document.getElementById('m-bet').disabled = true;
    document.getElementById('m-cashout').style.display = 'block';
    
    const grid = document.getElementById('m-grid');
    grid.innerHTML = '';
    for (let i = 0; i < 25; i++) {
        const cell = document.createElement('div');
        cell.className = 'mine-cell';
        cell.onclick = async () => {
            if (cell.classList.contains('safe') || cell.classList.contains('mine')) return;
            const clickRes = await fetch('/api/game/mines/click', { method: 'POST', headers, body: JSON.stringify({ cellIndex: i }) });
            const clickData = await clickRes.json();

            if (clickData.status === 'lose') {
                cell.classList.add('mine'); cell.innerText = '💣';
                revealMines(clickData.mines);
                document.getElementById('m-status').innerText = 'Проигрыш!';
                document.getElementById('m-cashout').style.display = 'none';
                document.getElementById('m-bet').disabled = false;
                loadBalance();
            } else {
                cell.classList.add('safe'); cell.innerText = '💎';
                document.getElementById('m-status').innerText = `Множитель: x${clickData.multiplier}`;
            }
        };
        grid.appendChild(cell);
    }
}

function revealMines(mines) {
    document.querySelectorAll('.mine-cell').forEach((c, i) => {
        if (mines.includes(i) && !c.classList.contains('safe')) { c.classList.add('mine'); c.innerText = '💣'; }
    });
}

async function cashoutMines() {
    const res = await fetch('/api/game/mines/cashout', { method: 'POST', headers });
    const data = await res.json();
    if (data.error) return alert(data.error);
    alert(`Вы забрали ${data.win} ★ (x${data.multiplier})`);
    closeGame();
}

// === АПГРЕЙД ===
function renderUpgrade(body) {
    body.innerHTML = `
        <div style="text-align: center; margin-bottom: 20px;">
            <div style="font-size: 50px;">🐸 ➡️ 💎</div>
            <div style="font-size: 24px; font-weight: bold; color: var(--gold); margin-top:10px;">Шанс: 48.5%</div>
        </div>
        <div class="game-controls">
            <input type="number" id="up-bet" value="100" min="10">
            <button class="btn-primary" onclick="spinUpgrade()">Крутить</button>
        </div>
        <div id="up-result" style="text-align: center; margin-top: 20px; font-size: 20px; font-weight: bold;"></div>
    `;
}

async function spinUpgrade() {
    const bet = parseInt(document.getElementById('up-bet').value);
    const res = await fetch('/api/game/upgrade/start', { method: 'POST', headers, body: JSON.stringify({ bet, chance: 48.5 }) });
    const data = await res.json();
    if (data.error) return alert(data.error);

    const resDiv = document.getElementById('up-result');
    resDiv.innerText = 'Крутим...';
    resDiv.style.color = 'white';

    setTimeout(() => {
        if (data.isWin) {
            resDiv.innerText = `УСПЕХ! Выигрыш: +${data.win} ★`;
            resDiv.style.color = 'var(--green)';
        } else {
            resDiv.innerText = 'ПРОВАЛ! Предмет сгорел.';
            resDiv.style.color = 'var(--red)';
        }
        loadBalance();
    }, 800);
}

// === РЕЙС ===
function renderFlight(body) {
    body.innerHTML = `
        <div style="text-align: center; height: 200px; display: flex; flex-direction: column; justify-content: center; align-items: center;">
            <div style="font-size: 80px;" id="fl-plane">✈️</div>
            <div style="font-size: 48px; font-weight: 900; color: var(--primary); margin-top: 15px;" id="fl-mult">1.00x</div>
        </div>
        <div class="game-controls">
            <input type="number" id="fl-bet" value="100" min="10">
            <button class="btn-primary" id="fl-start" onclick="startFlight()">Взлет</button>
            <button class="btn-primary" id="fl-cashout" style="display:none; background: var(--green);" onclick="cashoutFlight()">Забрать</button>
        </div>
        <div id="fl-status" style="text-align:center; margin-top:15px; font-weight:bold;"></div>
    `;
}

let currentMult = 1.00;

async function startFlight() {
    const bet = parseInt(document.getElementById('fl-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');

    const res = await fetch('/api/game/flight/start', { method: 'POST', headers, body: JSON.stringify({ bet }) });
    const data = await res.json();
    if (data.error) return alert(data.error);

    document.getElementById('fl-bet').disabled = true;
    document.getElementById('fl-start').style.display = 'none';
    document.getElementById('fl-cashout').style.display = 'block';
    document.getElementById('fl-status').innerText = '';
    currentMult = 1.00;

    activeGameInterval = setInterval(() => {
        currentMult += 0.05;
        document.getElementById('fl-mult').innerText = currentMult.toFixed(2) + 'x';
        document.getElementById('fl-plane').style.transform = `translateY(-${currentMult * 10}px)`;
    }, 100);
}

async function cashoutFlight() {
    clearInterval(activeGameInterval);
    const res = await fetch('/api/game/flight/cashout', { method: 'POST', headers, body: JSON.stringify({ currentMultiplier: currentMult }) });
    const data = await res.json();
    
    if (data.success) {
        document.getElementById('fl-status').innerText = `Вы забрали: ${data.win} ★ (x${currentMult.toFixed(2)})`;
        document.getElementById('fl-status').style.color = 'var(--green)';
    } else {
        document.getElementById('fl-status').innerText = 'Самолет улетел! Вы проиграли.';
        document.getElementById('fl-status').style.color = 'var(--red)';
    }
    
    document.getElementById('fl-bet').disabled = false;
    document.getElementById('fl-start').style.display = 'block';
    document.getElementById('fl-cashout').style.display = 'none';
    loadBalance();
}

loadBalance();
