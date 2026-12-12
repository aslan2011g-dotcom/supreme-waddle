let currentUser = null;
let gameInterval = null;
let isProcessing = false;
let currentGameType = null;
let currentMult = 1.00;
let targetCrashPoint = 0;
let caseItems = [];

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
    
    document.getElementById('case-price').innerText = data.price + ' ★';
    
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

// --- НАВИГАЦИЯ ---
function switchTab(tabId) {
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.container > div').forEach(tab => tab.style.display = 'none');
    document.querySelector(`.nav-btn[onclick="switchTab('${tabId}')"]`).classList.add('active');
    document.getElementById(`tab-${tabId}`).style.display = 'block';
    if (tabId === 'inventory') loadInventory();
}

// --- ИНВЕНТАРЬ И ПРОДАЖА ---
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
    loadInventory(); // Обновляем сетку
}

// --- КЕЙСЫ ---
function openCase() {
    const modal = document.getElementById('game-modal');
    const body = document.getElementById('modal-body');
    document.getElementById('modal-title').innerText = 'Открытие кейса';
    body.innerHTML = `
        <div class="case-opening-anim" id="case-anim">
            <div class="case-opening-icon">🎁</div>
            <p style="margin-top: 20px; font-size: 18px; font-weight: bold; color: var(--gold);">Крутим...</p>
        </div>
    `;
    modal.classList.add('active');

    setTimeout(async () => {
        const res = await fetch('/api/case/open', { method: 'POST' });
        const data = await res.json();
        
        if (data.error) {
            body.innerHTML = `<p style="text-align:center; color:var(--red); font-size: 18px; font-weight: bold;">${data.error}</p>`;
            return;
        }

        document.getElementById('bal-stars').innerText = data.newBalance;
        
        body.innerHTML = `
            <div style="text-align: center; padding: 20px 0;">
                <div style="font-size: 100px; margin-bottom: 20px; animation: pop 0.5s;">${data.item.emoji}</div>
                <h3 style="color: var(--gold); font-size: 24px;">${data.item.name}</h3>
                <p style="color: var(--muted); margin-top: 10px;">Стоимость: ${data.item.price} ★</p>
                <div style="display: flex; gap: 10px; margin-top: 25px;">
                    <button class="btn-primary" onclick="closeModal()">Забрать</button>
                    <button class="btn-primary btn-green" onclick="openCase()">Ещё раз</button>
                </div>
            </div>
        `;
    }, 1500);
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

// ИСПРАВЛЕНИЕ БАГА "Активная игра"
async function closeModal() {
    if (gameInterval) clearInterval(gameInterval);
    
    // Если игра была активна - предупреждаем и отменяем на сервере
    if (currentGameType) {
        if (!confirm('Вы уверены? Ставка сгорит!')) return;
        // Отправляем запрос на сервер, чтобы он сбросил игру
        await fetch('/api/game/cancel', { method: 'POST' });
    }
    
    document.getElementById('game-modal').classList.remove('active');
    currentGameType = null;
    fetchBalance();
}
// Остальные функции игр (renderMines, startMines, renderRocket, renderCow и т.д.) 
// остаются ТОЧНО ТАКИМИ ЖЕ, как в предыдущем сообщении.

// === МИНЫ ===
function renderMines(body) { /* ... код из прошлого сообщения ... */ }
async function startMines() { /* ... код из прошлого сообщения ... */ }
async function cashoutMines() { /* ... код из прошлого сообщения ... */ }

// === РАКЕТКА ===
function renderRocket(body) { /* ... код из прошлого сообщения ... */ }
async function startRocket() { /* ... код из прошлого сообщения ... */ }
async function cashoutRocket() { /* ... код из прошлого сообщения ... */ }

// === КОРОВКА ===
function renderCow(body) { /* ... код из прошлого сообщения ... */ }
async function startCow() { /* ... код из прошлого сообщения ... */ }
async function nextStepCow() { /* ... код из прошлого сообщения ... */ }
async function cashoutCow() { /* ... код из прошлого сообщения ... */ }

document.addEventListener('DOMContentLoaded', initApp);
