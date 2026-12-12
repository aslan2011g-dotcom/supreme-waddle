let currentUser = null;
let gameInterval = null;
let isProcessing = false;
let currentGameType = null;
let currentMult = 1.00;
let targetCrashPoint = 0;
let caseItems = [];
let casePrice = 50;
let lastWonItem = null; // Храним предмет, который выпал в кейсе

async function initApp() {
    await fetchBalance();
    await fetchCaseInfo();
    switchTab('games');
}

async function fetchBalance() {
    const res = await fetch('/api/auth', { method: 'POST' });
    currentUser = await res.json();
    document.getElementById('bal-stars').innerText = currentUser.balance_stars;
}

async function fetchCaseInfo() {
    const res = await fetch('/api/case/info');
    const data = await res.json();
    caseItems = data.items;
    casePrice = data.price;
    
    document.getElementById('case-price').innerText = casePrice + ' ★';
    
    const previewGrid = document.getElementById('case-preview-grid');
    if (previewGrid) {
        previewGrid.innerHTML = '';
        const sortedItems = [...caseItems].sort((a, b) => a.price - b.price);
        sortedItems.forEach(item => {
            const el = document.createElement('div');
            el.className = `preview-item rarity-${item.rarity}`;
            el.innerHTML = `<div class="icon">${item.emoji}</div><div class="price">${item.price} ★</div>`;
            previewGrid.appendChild(el);
        });
    }
}

function switchTab(tabId) {
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.container > div').forEach(tab => tab.style.display = 'none');
    document.querySelector(`.nav-btn[onclick="switchTab('${tabId}')"]`).classList.add('active');
    document.getElementById(`tab-${tabId}`).style.display = 'block';
    if (tabId === 'inventory') loadInventory();
}

// --- ИНВЕНТАРЬ ---
async function loadInventory() {
    const res = await fetch('/api/inventory');
    const items = await res.json();
    const list = document.getElementById('inventory-list');
    list.innerHTML = '';

    if (items.length === 0) {
        list.innerHTML = '<p style="color: var(--muted); grid-column: 1/-1; text-align: center;">Инвентарь пуст</p>';
        return;
    }

    items.forEach((item, index) => {
        const el = document.createElement('div');
        el.className = `inventory-item rarity-${item.rarity}`;
        el.innerHTML = `
            <button class="sell-btn" onclick="sellItem(${index})">Продать</button>
            <div class="icon">${item.emoji}</div>
            <div class="name">${item.name}</div>
            <div class="price">${item.price} ★</div>
        `;
        list.appendChild(el);
    });
}

async function sellItem(index) {
    if (!confirm('Вы уверены, что хотите продать этот предмет?')) return;
    const res = await fetch('/api/inventory/sell', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ itemIndex: index })
    });
    const data = await res.json();
    if (data.error) return alert(data.error);
    document.getElementById('bal-stars').innerText = data.newBalance;
    loadInventory();
}

// --- КЕЙСЫ (С РУЛЕТКОЙ И ПРОДАЖЕЙ) ---
async function openCase() {
    if (currentUser.balance_stars < casePrice) return alert('Мало звезд!');
    
    const modal = document.getElementById('game-modal');
    const body = document.getElementById('modal-body');
    document.getElementById('modal-title').innerText = 'Открытие кейса';
    lastWonItem = null; // Сбрасываем предыдущий выигрыш
    
    // Генерируем 50 элементов
    let trackHtml = '';
    for (let i = 0; i < 50; i++) {
        const randomItem = caseItems[Math.floor(Math.random() * caseItems.length)];
        trackHtml += `<div class="case-item-slot rarity-${randomItem.rarity}"><div class="icon">${randomItem.emoji}</div><div class="price">${randomItem.price} ★</div></div>`;
    }

    body.innerHTML = `
        <div class="case-roulette-container">
            <div class="case-arrow-center"></div>
            <div class="case-track" id="case-track">${trackHtml}</div>
        </div>
        <div id="case-result" style="text-align: center; height: 40px; font-size: 20px; font-weight: bold; color: var(--gold);"></div>
        <div id="case-btn-box" style="display: none; margin-top: 20px; gap: 10px;">
            <button class="btn-primary" onclick="closeModal()">Забрать</button>
            <button class="btn-primary" style="background: var(--red);" onclick="sellWonItem()">Продать</button>
        </div>
    `;
    
    modal.classList.add('active');

    // Отправляем запрос на сервер
    const res = await fetch('/api/case/open', { method: 'POST' });
    const data = await res.json();
    
    if (data.error) {
        body.innerHTML = `<p style="text-align:center; color:var(--red);">${data.error}</p>`;
        return;
    }

    lastWonItem = data.item; // Запоминаем выигрыш
    document.getElementById('bal-stars').innerText = data.newBalance;
    const track = document.getElementById('case-track');
    
    // Ставим выигрыш на 45-ю позицию
    const winIndex = 45;
    const winElement = track.children[winIndex];
    winElement.className = `case-item-slot rarity-${data.item.rarity}`;
    winElement.innerHTML = `<div class="icon">${data.item.emoji}</div><div class="price">${data.item.price} ★</div>`;

    // Математика для остановки ровно под стрелкой
    const itemWidth = 100; 
    const containerWidth = document.querySelector('.case-roulette-container').offsetWidth;
    const scrollPosition = (winIndex * itemWidth) - (containerWidth / 2) + 45;

    // Запускаем анимацию
    setTimeout(() => {
        track.style.transform = `translateX(-${scrollPosition}px)`;
    }, 50);

    // Показываем кнопки после остановки
    setTimeout(() => {
        document.getElementById('case-result').innerText = `Выпало: ${data.item.name}`;
        document.getElementById('case-btn-box').style.display = 'flex'; // Используем flex для кнопок в ряд
    }, 4100);
}

// Функция продажи прямо из кейса
async function sellWonItem() {
    if (!lastWonItem) return;
    if (!confirm(`Вы уверены, что хотите продать ${lastWonItem.name} за ${lastWonItem.price} ★?`)) return;

    // Находим индекс этого предмета в инвентаре (он добавился последним)
    const invRes = await fetch('/api/inventory');
    const inventory = await invRes.json();
    
    // Ищем последний добавленный предмет с таким же id
    let itemIndex = -1;
    for (let i = inventory.length - 1; i >= 0; i--) {
        if (inventory[i].id === lastWonItem.id) {
            itemIndex = i;
            break;
        }
    }

    if (itemIndex === -1) return alert('Предмет не найден в инвентаре');

    // Отправляем запрос на продажу
    const res = await fetch('/api/inventory/sell', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ itemIndex })
    });
    const data = await res.json();
    
    if (data.error) return alert(data.error);
    
    // Обновляем баланс и закрываем окно
    document.getElementById('bal-stars').innerText = data.newBalance;
    alert(`Вы продали ${lastWonItem.name} за ${lastWonItem.price} ★!`);
    closeModal();
}

// --- ИГРЫ ---
function openGame(gameName) {
    if (currentGameType) return alert('Завершите текущую игру!');
    const modal = document.getElementById('game-modal');
    const body = document.getElementById('modal-body');
    document.getElementById('modal-title').innerText = gameName === 'mines' ? 'Мины' : gameName === 'rocket' ? 'Ракетка' : 'Коровка';
    body.innerHTML = '';

    if (gameName === 'mines') renderMines(body);
    else if (gameName === 'rocket') renderRocket(body);
    else if (gameName === 'cow') renderCow(body);

    modal.classList.add('active');
}

async function closeModal() {
    if (gameInterval) clearInterval(gameInterval);
    if (currentGameType) {
        if (!confirm('Вы уверены? Ставка сгорит!')) return;
        await fetch('/api/game/cancel', { method: 'POST' });
    }
    document.getElementById('game-modal').classList.remove('active');
    currentGameType = null;
    fetchBalance();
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
        <div id="m-status" style="text-align:center; margin-top:15px; font-weight:bold; color:var(--gold); font-size: 20px; min-height: 30px;"></div>
    `;
}
async function startMines() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('m-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    isProcessing = true; document.getElementById('m-start-btn').disabled = true;

    const res = await fetch('/api/game/mines/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet, minesCount: 3 }) });
    const data = await res.json();
    if (data.error) { alert(data.error); isProcessing = false; document.getElementById('m-start-btn').disabled = false; return; }

    currentGameType = 'mines'; document.getElementById('m-bet').disabled = true; document.getElementById('m-cashout').style.display = 'block';
    document.getElementById('m-start-btn').style.display = 'none';
    document.getElementById('m-status').innerText = '';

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
                document.getElementById('m-status').innerText = 'Вы проиграли!'; document.getElementById('m-status').style.color = 'var(--red)';
                document.getElementById('m-cashout').style.display = 'none'; document.getElementById('m-bet').disabled = false; currentGameType = null; fetchBalance();
                const startBtn = document.getElementById('m-start-btn'); startBtn.style.display = 'block'; startBtn.innerText = 'Переиграть'; startBtn.disabled = false;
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
    document.querySelectorAll('.mine-cell').forEach(c => c.dataset.locked = "true");
    document.getElementById('m-status').innerText = `Вы забрали ${data.win} ★`; document.getElementById('m-status').style.color = 'var(--green)';
    document.getElementById('m-cashout').style.display = 'none'; document.getElementById('m-bet').disabled = false; currentGameType = null; fetchBalance();
    const startBtn = document.getElementById('m-start-btn'); startBtn.style.display = 'block'; startBtn.innerText = 'Переиграть'; startBtn.disabled = false;
    isProcessing = false;
}

// === РАКЕТКА ===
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
        <div id="r-status" style="text-align:center; margin-top:16px; font-size:20px; font-weight:bold; min-height: 30px;"></div>
    `;
}
async function startRocket() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('r-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    
    isProcessing = true; document.getElementById('r-start').disabled = true; document.getElementById('r-bet').disabled = true;

    const res = await fetch('/api/game/rocket/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet }) });
    const data = await res.json();
    if (data.error) { alert(data.error); isProcessing = false; document.getElementById('r-start').disabled = false; return; }

    currentGameType = 'rocket'; targetCrashPoint = data.crashPoint; currentMult = 1.00;
    document.getElementById('rocket-mult').innerText = '1.00x';
    document.getElementById('r-start').style.display = 'none'; document.getElementById('r-cashout').style.display = 'block';
    document.getElementById('r-status').innerText = '';

    const rocket = document.getElementById('rocket-visual');
    const container = document.getElementById('rocket-container');
    rocket.className = 'rocket-visual flying';
    rocket.innerText = '🚀';
    rocket.style.transform = `translate(0px, 0px) rotate(0deg)`;
    container.classList.remove('exploded');

    gameInterval = setInterval(() => {
        currentMult += 0.05;
        document.getElementById('rocket-mult').innerText = currentMult.toFixed(2) + 'x';

        const progress = Math.min((currentMult - 1) / 8, 1);
        rocket.style.transform = `translate(${progress * 250}px, ${-progress * 250}px) rotate(45deg)`;

        if (currentMult >= targetCrashPoint) {
            clearInterval(gameInterval);
            rocket.classList.remove('flying');
            rocket.innerText = '💥'; rocket.style.transform = `translate(${progress * 250}px, ${-progress * 250}px) scale(1.5)`;
            container.classList.add('exploded');
            
            document.getElementById('r-status').innerText = `КРАШ на ${targetCrashPoint.toFixed(2)}x! Вы проиграли.`;
            document.getElementById('r-status').style.color = 'var(--red)';
            document.getElementById('r-cashout').style.display = 'none'; 
            
            const startBtn = document.getElementById('r-start');
            startBtn.style.display = 'block'; startBtn.innerText = 'Переиграть'; startBtn.disabled = false; 
            document.getElementById('r-bet').disabled = false;
            
            currentGameType = null; fetchBalance(); isProcessing = false;
        }
    }, 50);
    isProcessing = false; 
}
async function cashoutRocket() {
    if (isProcessing) return;
    isProcessing = true; document.getElementById('r-cashout').disabled = true;
    
    clearInterval(gameInterval);
    document.getElementById('rocket-visual').classList.remove('flying');

    const res = await fetch('/api/game/rocket/cashout', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ currentMultiplier: currentMult }) });
    const data = await res.json();

    const status = document.getElementById('r-status');
    if (data.success) {
        status.innerText = `Вы забрали ${data.win} ★ (x${currentMult.toFixed(2)})`; status.style.color = 'var(--green)';
    } else {
        status.innerText = 'Вы не успели! Взрыв.'; status.style.color = 'var(--red)';
    }
    
    const startBtn = document.getElementById('r-start');
    startBtn.style.display = 'block'; startBtn.innerText = 'Переиграть'; startBtn.disabled = false; 
    
    document.getElementById('r-bet').disabled = false; 
    document.getElementById('r-cashout').style.display = 'none'; document.getElementById('r-cashout').disabled = false;
    currentGameType = null; fetchBalance(); isProcessing = false;
}

// === КОРОВКА ===
function renderCow(body) {
    body.innerHTML = `
        <div class="cow-track-container" id="cow-track">
            <div class="cow-sprite" id="cow-sprite">🐄</div>
            <div class="cow-steps" id="cow-steps"></div>
        </div>
        <div class="game-controls">
            <input type="number" id="st-bet" value="100" min="10">
            <button class="btn-primary" id="st-start" onclick="startCow()">Начать</button>
            <button class="btn-primary" id="st-next" style="display:none;" onclick="nextStepCow()">Вперёд</button>
            <button class="btn-primary btn-green" id="st-cashout" style="display:none;" onclick="cashoutCow()">Забрать</button>
        </div>
        <div id="st-status" style="text-align:center; margin-top:16px; font-weight:bold; font-size: 18px; min-height: 25px;"></div>
    `;
    let stepsHtml = '';
    for (let i = 0; i < 15; i++) {
        const mult = (1 + (i + 1) * 0.3).toFixed(2);
        stepsHtml += `<div class="cow-step" id="step-${i}">x${mult}</div>`;
    }
    document.getElementById('cow-steps').innerHTML = stepsHtml;
}

async function startCow() {
    if (isProcessing) return;
    const bet = parseInt(document.getElementById('st-bet').value);
    if (currentUser.balance_stars < bet) return alert('Мало звезд');
    isProcessing = true; document.getElementById('st-start').disabled = true;

    const res = await fetch('/api/game/cow/start', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ bet }) });
    const data = await res.json();
    if (data.error) { alert(data.error); isProcessing = false; return; }

    currentGameType = 'cow'; 
    document.getElementById('st-bet').disabled = true; 
    document.getElementById('st-start').style.display = 'none';
    document.getElementById('st-next').style.display = 'block'; 
    document.getElementById('st-cashout').style.display = 'block';
    document.getElementById('st-status').innerText = '';

    document.querySelectorAll('.cow-step').forEach(el => el.className = 'cow-step');
    const cow = document.getElementById('cow-sprite');
    cow.className = 'cow-sprite';
    cow.style.left = '20px';
    document.getElementById('cow-track').classList.remove('shake');
    document.getElementById('cow-track').scrollTo({ left: 0, behavior: 'smooth' });
    
    document.getElementById('st-next').disabled = false;
    document.getElementById('st-cashout').disabled = false;

    isProcessing = false;
}

async function nextStepCow() {
    if (isProcessing) return;
    isProcessing = true; document.getElementById('st-next').disabled = true;

    const res = await fetch('/api/game/cow/step', { method: 'POST' });
    const data = await res.json();
    const status = document.getElementById('st-status');
    const cow = document.getElementById('cow-sprite');

    cow.classList.add('jumping');
    setTimeout(() => cow.classList.remove('jumping'), 150);

    if (data.status === 'dead' || data.status === 'crash') {
        cow.classList.add('exploded');
        cow.innerText = '💥';
        document.getElementById('cow-track').classList.add('shake');
        
        status.innerText = 'Корова взорвалась! Вы проиграли.'; 
        status.style.color = 'var(--red)';
        document.getElementById('st-next').style.display = 'none'; 
        document.getElementById('st-cashout').style.display = 'none';
        document.getElementById('st-bet').disabled = false;
        
        document.querySelectorAll('.cow-step').forEach(el => {
            if(el.classList.contains('active')) el.classList.add('dead');
        });
        
        currentGameType = null; fetchBalance();
        
        const startBtn = document.getElementById('st-start');
        startBtn.style.display = 'block'; startBtn.innerText = 'Переиграть'; startBtn.disabled = false;
        
        setTimeout(() => {
            cow.className = 'cow-sprite';
            cow.innerText = '🐄';
            cow.style.left = '20px';
            document.getElementById('cow-track').classList.remove('shake');
        }, 1500);

    } else {
        status.innerText = `Множитель: x${data.multiplier}`; 
        status.style.color = 'var(--gold)';
        
        const stepWidth = 60; 
        const leftPosition = 20 + (data.step - 1) * stepWidth;
        cow.style.left = `${leftPosition}px`;
        
        const box = document.getElementById(`step-${data.step - 1}`); 
        if (box) box.classList.add('active');
        
        const track = document.getElementById('cow-track');
        track.scrollTo({ left: leftPosition - 100, behavior: 'smooth' });
        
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
    
    const status = document.getElementById('st-status');
    status.innerText = `Вы забрали ${data.win} ★`; status.style.color = 'var(--green)';
    
    document.getElementById('st-next').style.display = 'none'; 
    document.getElementById('st-cashout').style.display = 'none';
    document.getElementById('st-bet').disabled = false;
    currentGameType = null; fetchBalance();
    
    const startBtn = document.getElementById('st-start');
    startBtn.style.display = 'block'; startBtn.innerText = 'Переиграть'; startBtn.disabled = false;
    isProcessing = false;
}

document.addEventListener('DOMContentLoaded', initApp);
