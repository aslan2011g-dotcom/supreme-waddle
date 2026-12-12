let currentUser = null;
let gameInterval = null;
let isProcessing = false;
let currentGameType = null;

async function initApp() {
    try {
        const res = await fetch('/api/auth', { method: 'POST' });
        currentUser = await res.json();
        updateUI();
    } catch (e) { console.error(e); }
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
    if (currentGameType) return alert('Сначала завершите текущую игру!');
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
    if (gameInterval) clearInterval(gameInterval);
    if (currentGameType) {
        if(!confirm('Вы уверены? Текущая ставка сгорит!')) return;
    }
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

async function startMines() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('m-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    
    isProcessing = true;
    document.getElementById('m-start-btn').disabled = true;
    
    const res = await fetch('/api/game/mines/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet, minesCount: 3 }) });
    const data = await res.json();
    
    if (data.error) { 
        alert(data.error); 
        isProcessing = false;
        document.getElementById('m-start-btn').disabled = false;
        return; 
    }

    currentGameType = 'mines';
    document.getElementById('m-bet').disabled = true;
    document.getElementById('m-cashout').style.display = 'block';
    
    const grid = document.getElementById('m-grid');
    grid.innerHTML = '';
    for (let i = 0; i < 25; i++) {
        const cell = document.createElement('div');
        cell.className = 'mine-cell';
        cell.dataset.locked = "false"; // Флаг блокировки
        cell.onclick = async () => {
            if (cell.classList.contains('safe') || cell.classList.contains('mine') || isProcessing || cell.dataset.locked === "true") return;
            isProcessing = true;
            cell.dataset.locked = "true"; // Блокируем клик
            
            const clickRes = await fetch('/api/game/mines/click', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ cellIndex: i }) });
            const clickData = await clickRes.json();
            
            if (clickData.status === 'lose') {
                // Блокируем ВСЕ клетки после проигрыша
                document.querySelectorAll('.mine-cell').forEach(c => c.dataset.locked = "true");
                
                cell.classList.add('mine'); cell.innerText = '💣';
                document.querySelectorAll('.mine-cell').forEach((c, idx) => { if(clickData.mines.includes(idx)) { c.classList.add('mine'); c.innerText = '💣'; } });
                document.getElementById('m-status').innerText = 'Вы проиграли!';
                document.getElementById('m-cashout').style.display = 'none';
                document.getElementById('m-bet').disabled = false;
                currentGameType = null;
                refreshBalance();
            } else {
                cell.classList.add('safe'); cell.innerText = '💎';
                document.getElementById('m-status').innerText = `Множитель: x${clickData.multiplier}`;
                cell.dataset.locked = "false";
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
    
    if (data.error) { 
        alert(data.error); 
        isProcessing = false;
        return;
    }
    
    alert(`Вы забрали ${data.win} ★ (x${data.multiplier})`);
    document.querySelectorAll('.mine-cell').forEach(c => c.dataset.locked = "true");
    currentGameType = null;
    closeGame();
    isProcessing = false;
}

// === АПГРЕЙД ===
function renderUpgrade(body) {
    body.innerHTML = `
        <div style="text-align: center; font-size: 60px;">🐸 ➡️ 💎</div>
        <div style="text-align: center; font-size: 24px; font-weight: bold; color: var(--gold); margin-top: 10px;">Шанс: 48.5%</div>
        <div class="game-controls">
            <input type="number" id="up-bet" value="100" min="10">
            <button class="btn-primary" id="up-spin-btn" onclick="spinUpgrade()">Крутить</button>
        </div>
        <div id="up-result" style="text-align: center; margin-top: 20px; font-size: 24px; font-weight: bold;"></div>
    `;
}

async function spinUpgrade() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('up-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    
    isProcessing = true;
    document.getElementById('up-spin-btn').disabled = true;
    
    const res = await fetch('/api/game/upgrade/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet, chance: 48.5 }) });
    const data = await res.json();
    
    const resDiv = document.getElementById('up-result');
    resDiv.innerText = 'Крутим...';
    resDiv.style.color = 'white';
    
    setTimeout(() => {
        if (data.isWin) { resDiv.innerText = `УСПЕХ! +${data.win} ★`; resDiv.style.color = 'var(--green)'; }
        else { resDiv.innerText = 'ПРОВАЛ! Предмет сгорел.'; resDiv.style.color = 'var(--red)'; }
        refreshBalance();
        document.getElementById('up-spin-btn').disabled = false;
        isProcessing = false;
    }, 800);
}

// === РЕЙС / РАКЕТКА ===
let currentMult = 1.00;
let crashPointCache = 0; 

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

async function startCrash(type) {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('cr-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    
    isProcessing = true;
    document.getElementById('cr-start').disabled = true;
    
    const res = await fetch(`/api/game/${type}/start`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet }) });
    const data = await res.json();
    
    if (data.error) { alert(data.error); isProcessing = false; document.getElementById('cr-start').disabled = false; return; }

    currentGameType = type;
    document.getElementById('cr-bet').disabled = true;
    document.getElementById('cr-start').style.display = 'none';
    document.getElementById('cr-cashout').style.display = 'block';
    document.getElementById('cr-status').innerText = '';
    currentMult = 1.00;

    // Получаем "секретный" краш-поинт от сервера (через API, но клиент не должен знать его напрямую)
    // В реальном приложении сервер должен отправлять его, чтобы клиент мог сам остановиться.
    // Для демо-режима мы эмулируем это здесь:
    crashPointCache = parseFloat((1 + Math.pow(Math.random(), type === 'rocket' ? 2 : 3) * (type === 'rocket' ? 15 : 9)).toFixed(2));
    
    gameInterval = setInterval(() => {
        currentMult += 0.05;
        document.getElementById('crash-mult').innerText = currentMult.toFixed(2) + 'x';
        
        // Если текущий множитель превысил краш-поинт — принудительно останавливаем!
        if (currentMult > crashPointCache) {
            clearInterval(gameInterval);
            document.getElementById('cr-status').innerText = `КРАШ на ${crashPointCache.toFixed(2)}x! Вы проиграли.`;
            document.getElementById('cr-status').style.color = 'var(--red)';
            document.getElementById('cr-cashout').style.display = 'none';
            document.getElementById('cr-start').style.display = 'block';
            document.getElementById('cr-start').disabled = false;
            document.getElementById('cr-bet').disabled = false;
            currentGameType = null;
            refreshBalance();
        }
    }, 100);
    isProcessing = false;
}

async function cashoutCrash(type) {
    if (isProcessing) return;
    isProcessing = true;
    document.getElementById('cr-cashout').disabled = true;
    
    clearInterval(gameInterval);
    const res = await fetch(`/api/game/${type}/cashout`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ currentMultiplier: currentMult }) });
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
    document.getElementById('cr-cashout').disabled = false;
    currentGameType = null;
    refreshBalance();
    isProcessing = false;
}

// === КОРОВКА / ШТОРМ ===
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
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('st-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    
    isProcessing = true;
    document.getElementById('st-start').disabled = true;
    
    const res = await fetch(`/api/game/${type}/start`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet }) });
    const data = await res.json();
    
    if (data.error) { alert(data.error); isProcessing = false; return; }

    currentGameType = type;
    document.getElementById('st-bet').disabled = true;
    document.getElementById('st-start').style.display = 'none';
    document.getElementById('st-next').style.display = 'block';
    document.getElementById('st-cashout').style.display = 'block';
    document.getElementById('st-status').innerText = '';
    isProcessing = false;
}

async function nextStep(type) {
    if (isProcessing) return;
    isProcessing = true;
    document.getElementById('st-next').disabled = true;
    
    const res = await fetch(`/api/game/${type}/step`, { method: 'POST' });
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
        currentGameType = null;
        refreshBalance();
    } else {
        status.innerText = `Множитель: x${data.multiplier}`;
        status.style.color = 'var(--gold)';
        if (type === 'cow') {
            const box = document.getElementById(`step-${data.step - 1}`);
            if (box) box.classList.add('active');
        }
        document.getElementById('st-next').disabled = false;
    }
    isProcessing = false;
}

async function cashoutSteps(type) {
    if (isProcessing) return;
    isProcessing = true;
    const res = await fetch(`/api/game/${type}/cashout`, { method: 'POST' });
    const data = await res.json();
    
    if (data.error) { 
        alert(data.error); 
    } else {
        alert(`Вы забрали ${data.win} ★ (x${data.multiplier})`);
        currentGameType = null;
        closeGame();
    }
    isProcessing = false;
}

document.addEventListener('DOMContentLoaded', () => {
    initApp();
});
