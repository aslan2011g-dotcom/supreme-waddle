let currentUser = null;
let gameInterval = null;
let isProcessing = false;
let currentGameType = null;
let currentMult = 1.00;
let targetCrashPoint = 0;

async function initApp() {
    const res = await fetch('/api/auth', { method: 'POST' });
    currentUser = await res.json();
    updateUI();
}

function updateUI() {
    document.getElementById('bal-stars').innerText = currentUser.balance_stars;
    document.getElementById('bal-rub').innerText = currentUser.balance_rub;
}

async function refreshBalance() {
    const res = await fetch('/api/auth', { method: 'POST' });
    currentUser = await res.json();
    updateUI();
}

function openGame(gameName) {
    if (currentGameType) return alert('Завершите текущую игру!');
    const modal = document.getElementById('game-modal');
    const body = document.getElementById('modal-body');
    document.getElementById('modal-title').innerText = gameName === 'mines' ? 'Мины' : gameName === 'rocket' ? 'Ракетка' : 'Коровка';
    body.innerHTML = '';
    if (gameInterval) clearInterval(gameInterval);

    if (gameName === 'mines') renderMines(body);
    else if (gameName === 'rocket') renderRocket(body);
    else if (gameName === 'cow') renderCow(body);

    modal.classList.add('active');
}

function closeGame() {
    if (gameInterval) clearInterval(gameInterval);
    if (currentGameType && !confirm('Вы уверены? Ставка сгорит!')) return;
    document.getElementById('game-modal').classList.remove('active');
    currentGameType = null;
    refreshBalance();
}

// === МИНЫ ===
function renderMines(body) {
    body.innerHTML = `
        <div class="game-controls">
            <input type="number" id="m-bet" value="100" min="10">
            <button class="btn-primary" id="m-start-btn" onclick="startMines()">Начать</button>
            <button class="btn-primary btn-green" id="m-cashout" style="display:none;" onclick="cashoutMines()">Забрать</button>
        </div>
        <div class="mines-grid" id="m-grid"></div>
        <div id="m-status" style="text-align:center; margin-top:15px; font-weight:bold; color:var(--gold); font-size: 20px;"></div>
    `;
}
// ... (Функции startMines и cashoutMines остаются без изменений, как в прошлом ответе) ...
async function startMines() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('m-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    isProcessing = true; document.getElementById('m-start-btn').disabled = true;
    const res = await fetch('/api/game/mines/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet, minesCount: 3 }) });
    const data = await res.json();
    if (data.error) { alert(data.error); isProcessing = false; document.getElementById('m-start-btn').disabled = false; return; }
    currentGameType = 'mines'; document.getElementById('m-bet').disabled = true; document.getElementById('m-cashout').style.display = 'block';
    const grid = document.getElementById('m-grid'); grid.innerHTML = '';
    for (let i = 0; i < 25; i++) {
        const cell = document.createElement('div'); cell.className = 'mine-cell'; cell.dataset.locked = "false";
        cell.onclick = async () => {
            if (cell.classList.contains('safe') || cell.classList.contains('mine') || isProcessing || cell.dataset.locked === "true") return;
            isProcessing = true; cell.dataset.locked = "true";
            const clickRes = await fetch('/api/game/mines/click', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ cellIndex: i }) });
            const clickData = await clickRes.json();
            if (clickData.status === 'lose') {
                document.querySelectorAll('.mine-cell').forEach(c => c.dataset.locked = "true");
                cell.classList.add('mine'); cell.innerText = '💣';
                document.querySelectorAll('.mine-cell').forEach((c, idx) => { if(clickData.mines.includes(idx)) { c.classList.add('mine'); c.innerText = '💣'; } });
                document.getElementById('m-status').innerText = 'Вы проиграли!'; document.getElementById('m-cashout').style.display = 'none';
                document.getElementById('m-bet').disabled = false; currentGameType = null; refreshBalance();
            } else {
                cell.classList.add('safe'); cell.innerText = '💎'; document.getElementById('m-status').innerText = `Множитель: x${clickData.multiplier}`; cell.dataset.locked = "false";
            }
            isProcessing = false;
        };
        grid.appendChild(cell);
    }
    isProcessing = false;
}
async function cashoutMines() {
    if (isProcessing) return;
    isProcessing = true;
    const res = await fetch('/api/game/mines/cashout', { method: 'POST' });
    const data = await res.json();
    if (data.error) { alert(data.error); isProcessing = false; return; }
    alert(`Вы забрали ${data.win} ★`); document.querySelectorAll('.mine-cell').forEach(c => c.dataset.locked = "true");
    currentGameType = null; closeGame(); isProcessing = false;
}

// === РАКЕТКА (НОВАЯ ЛОГИКА) ===
function renderRocket(body) {
    body.innerHTML = `
        <div class="rocket-container" id="rocket-container">
            <div class="rocket-visual" id="rocket-visual">🚀</div>
            <div class="mult-display" id="rocket-mult">1.00x</div>
        </div>
        <div class="game-controls">
            <input type="number" id="r-bet" value="100" min="10">
            <button class="btn-primary" id="r-start" onclick="startRocket()">Взлет</button>
            <button class="btn-primary btn-green" id="r-cashout" style="display:none;" onclick="cashoutRocket()">Забрать</button>
        </div>
        <div id="r-status" style="text-align:center; margin-top:16px; font-size:20px; font-weight:bold;"></div>
    `;
}

async function startRocket() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('r-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    
    isProcessing = true;
    document.getElementById('r-start').disabled = true;
    document.getElementById('r-bet').disabled = true;

    const res = await fetch('/api/game/rocket/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet }) });
    const data = await res.json();
    
    if (data.error) { alert(data.error); isProcessing = false; document.getElementById('r-start').disabled = false; return; }

    currentGameType = 'rocket';
    targetCrashPoint = data.crashPoint; // Получили секретную точку взрыва
    currentMult = 1.00;
    
    document.getElementById('rocket-mult').innerText = '1.00x';
    document.getElementById('r-start').style.display = 'none';
    document.getElementById('r-cashout').style.display = 'block';
    document.getElementById('r-status').innerText = '';

    const rocket = document.getElementById('rocket-visual');
    const container = document.getElementById('rocket-container');
    rocket.className = 'rocket-visual flying'; // Добавляем анимацию огня
    container.classList.remove('exploded'); // Сбрасываем эффект взрыва

    // Запускаем интервал (каждые 50мс увеличиваем множитель)
    gameInterval = setInterval(() => {
        currentMult += 0.05;
        const multText = currentMult.toFixed(2);
        document.getElementById('rocket-mult').innerText = multText + 'x';

        // Двигаем ракету
        const progress = Math.min((currentMult - 1) / 8, 1); // Долетает до верха при x9
        const translateX = progress * 250; // Вправо
        const translateY = -progress * 250; // Вверх
        rocket.style.transform = `translate(${translateX}px, ${translateY}px) rotate(45deg)`;

        // Если множитель достиг точки взрыва - ВЗРЫВ
        if (currentMult >= targetCrashPoint) {
            clearInterval(gameInterval);
            
            // Логика взрыва
            rocket.classList.remove('flying');
            rocket.innerText = '💥';
            rocket.style.transform = `translate(${translateX}px, ${translateY}px) scale(1.5)`;
            container.classList.add('exploded'); // Эффект тряски фона
            
            document.getElementById('r-status').innerText = `КРАШ на ${targetCrashPoint.toFixed(2)}x! Вы проиграли.`;
            document.getElementById('r-status').style.color = 'var(--red)';
            
            document.getElementById('r-cashout').style.display = 'none';
            document.getElementById('r-start').style.display = 'block';
            document.getElementById('r-start').disabled = false;
            document.getElementById('r-bet').disabled = false;
            
            currentGameType = null;
            refreshBalance();
            isProcessing = false;
        }
    }, 50);
}

async function cashoutRocket() {
    if (isProcessing) return;
    isProcessing = true;
    document.getElementById('r-cashout').disabled = true;
    
    // Останавливаем игру
    clearInterval(gameInterval);
    document.getElementById('rocket-visual').classList.remove('flying');

    const res = await fetch('/api/game/rocket/cashout', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ currentMultiplier: currentMult }) });
    const data = await res.json();

    const status = document.getElementById('r-status');
    if (data.success) {
        status.innerText = `Вы забрали ${data.win} ★ (x${currentMult.toFixed(2)})`;
        status.style.color = 'var(--green)';
    } else {
        status.innerText = 'Вы не успели! Взрыв.';
        status.style.color = 'var(--red)';
    }
    
    document.getElementById('r-bet').disabled = false;
    document.getElementById('r-start').style.display = 'block';
    document.getElementById('r-cashout').style.display = 'none';
    document.getElementById('r-cashout').disabled = false;
    currentGameType = null;
    refreshBalance();
    isProcessing = false;
}

// ... (Функции для Коровки остаются без изменений) ...
function renderCow(body) {
    body.innerHTML = `
        <div id="steps-info" style="text-align:center; font-size:20px; font-weight:bold; color:var(--gold); margin-bottom:16px;">Шаг: 0</div>
        <div class="steps-container" id="steps-container" style="display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-bottom:20px;"></div>
        <div class="game-controls">
            <input type="number" id="st-bet" value="100" min="10">
            <button class="btn-primary" id="st-start" onclick="startCow()">Начать</button>
            <button class="btn-primary" id="st-next" style="display:none;" onclick="nextStepCow()">Вперёд</button>
            <button class="btn-primary btn-green" id="st-cashout" style="display:none;" onclick="cashoutCow()">Забрать</button>
        </div>
        <div id="st-status" style="text-align:center; margin-top:16px; font-weight:bold; font-size: 18px;"></div>
    `;
    document.getElementById('steps-container').innerHTML = Array(15).fill().map((_, i) => `<div class="step-box" id="step-${i}" style="background: rgba(0,0,0,0.04); border-radius: 12px; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; font-weight: bold; border: 1px solid var(--border);">${i+1}</div>`).join('');
}
async function startCow() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('st-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    isProcessing = true; document.getElementById('st-start').disabled = true;
    const res = await fetch('/api/game/cow/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet }) });
    const data = await res.json();
    if (data.error) { alert(data.error); isProcessing = false; return; }
    currentGameType = 'cow'; document.getElementById('st-bet').disabled = true; document.getElementById('st-start').style.display = 'none';
    document.getElementById('st-next').style.display = 'block'; document.getElementById('st-cashout').style.display = 'block';
    isProcessing = false;
}
async function nextStepCow() {
    if (isProcessing) return;
    isProcessing = true; document.getElementById('st-next').disabled = true;
    const res = await fetch('/api/game/cow/step', { method: 'POST' });
    const data = await res.json();
    const status = document.getElementById('st-status');
    if (data.status === 'dead' || data.status === 'crash') {
        status.innerText = 'Вы проиграли!'; status.style.color = 'var(--red)';
        document.getElementById('st-next').style.display = 'none'; document.getElementById('st-cashout').style.display = 'none';
        document.getElementById('st-bet').disabled = false;
        document.querySelectorAll('.step-box').forEach(el => el.style.background = 'var(--red)');
        currentGameType = null; refreshBalance();
    } else {
        status.innerText = `Множитель: x${data.multiplier}`; status.style.color = 'var(--gold)';
        const box = document.getElementById(`step-${data.step - 1}`); if (box) box.style.background = 'var(--green)';
        document.getElementById('st-next').disabled = false;
    }
    isProcessing = false;
}
async function cashoutCow() {
    if (isProcessing) return;
    isProcessing = true;
    const res = await fetch('/api/game/cow/cashout', { method: 'POST' });
    const data = await res.json();
    if (data.error) { alert(data.error); isProcessing = false; return; }
    alert(`Вы забрали ${data.win} ★`); currentGameType = null; closeGame(); isProcessing = false;
}

document.addEventListener('DOMContentLoaded', initApp);
