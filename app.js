/* DoDEP Collectibles DEMO. 25 demo-подарков. Обычные — без фона; NFT-экземпляры — с фоном. Апгрейд в демо помечает предмет как NFT, это не реальный статус Telegram/блокчейна. */
'use strict';
const STORE_KEY='dodep_collectibles_v4';
const names=['Розовое сердце', 'Мишка', 'Золотой подарок', 'Кристальное яблоко', 'Лунный серп', 'Алая роза', 'Праздничный торт', 'Букет мечты', 'Бабочка', 'Золотая рыбка', 'Космическая ракета', 'Игристое настроение', 'Сапфировое кольцо', 'Жемчужина моря', 'Феникс', 'Голубой алмаз', 'Виниловая легенда', 'Книга заклинаний', 'Звезда желаний', 'Волшебный замок', 'Кубок чемпиона', 'Кактус', 'Облачко', 'Радужная планета', 'Счастливый кот'];
const emojis=['💗', '🧸', '🎁', '🍏', '🌙', '🌹', '🎂', '💐', '🦋', '🐠', '🚀', '🥂', '💍', '🦪', '🔥', '💎', '🎵', '📕', '⭐', '🏰', '🏆', '🌵', '☁️', '🪐', '🐱'];
const palettes=[['#ff7eb6','#7137a8'],['#ffb86b','#a63f61'],['#70d6ff','#3e4cb4'],['#8df0c0','#287c78'],['#ffe28a','#a65a25'],['#a9a7ff','#513c94'],['#ffb6df','#a23f86'],['#c8f6ff','#397a9b']];
const rarities=['Обычный','Необычный','Редкий','Эпический','Легендарный'];
const rarityClass=['common','uncommon','rare','epic','legendary'];
const patterns=['Звёзды','Ромбы','Волны','Руны','Лепестки','Геометрия','Искры','Орбиты'];
const modifiers=['Оригинал','Золотой','Призрачный','Ледяной','Неоновый','Радужный','Голографический'];
const prices=[15, 15, 25, 25, 50, 50, 50, 75, 75, 90, 100, 100, 120, 140, 160, 180, 200, 220, 250, 280, 300, 320, 350, 380, 420];
const gifts=names.map((name,i)=>({id:'gift-'+(i+1),name,price:prices[i],rarity:i<5?0:i<10?1:i<16?2:i<22?3:4,emoji:emojis[i],image:makeGiftImage(i)}));

/* Обычные подарки получают прозрачную иллюстрацию. Фон добавляется только экземплярам, помеченным isNft=true. */
function makeGiftImage(i){
  const e=emojis[i];
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><filter id="shadow"><feGaussianBlur stdDeviation="5"/></filter></defs><ellipse cx="120" cy="194" rx="48" ry="9" fill="#000" opacity=".16" filter="url(#shadow)"/><text x="120" y="164" text-anchor="middle" font-size="132" style="font-family:Apple Color Emoji,Segoe UI Emoji,Noto Color Emoji,sans-serif">${e}</text></svg>`;
  return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);
}

const caseDefs=[
  {id:'mini',name:'Мини-кейс',emoji:'🎁',price:35,desc:'Небольшой сюрприз',min:0,max:8},
  {id:'sweet',name:'Сладкий',emoji:'🍬',price:75,desc:'Яркие и милые подарки',min:5,max:15},
  {id:'royal',name:'Королевский',emoji:'👑',price:180,desc:'Редкие коллекционные вещи',min:12,max:24},
  {id:'legend',name:'Легендарный',emoji:'🌠',price:350,desc:'Шанс на топовую редкость',min:18,max:24}
];

const backdrops=[
  ['Аметист','#5b3e92','#c58cff'],
  ['Рубин','#7d263f','#ff8a9e'],
  ['Сапфир','#174d80','#7bd4ff'],
  ['Изумруд','#185d50','#76edbd'],
  ['Золото','#79521c','#ffe08a'],
  ['Космос','#25264f','#a5a6ff'],
  ['Розовый шёлк','#803e70','#ffc1e8'],
  ['Ледяной','#315a70','#c7f5ff']
];
const backdropOf=n=>backdrops[n%backdrops.length];

let state=load(),sourceIndex=null,targetId=null,rocketTimer=null,toastTimer=null;

function load(){
  try{
    const s=JSON.parse(localStorage.getItem(STORE_KEY));
    if(s&&Array.isArray(s.inventory))return {...{balance:1000,inventory:[],opened:0,bonus:false,serial:1000},...s};
  }catch(e){}
  return{balance:1000,inventory:[],opened:0,bonus:false,serial:1000};
}
function save(){
  try{localStorage.setItem(STORE_KEY,JSON.stringify(state))}catch(e){}
  render();
}
function fmt(n){return Math.floor(n).toLocaleString('ru-RU')}
function getGift(id){return gifts.find(g=>g.id===id)||gifts[0]}
function instance(id,isNft=false){
  const serial=++state.serial;
  return{uid:'d'+serial,id,serial,isNft,mod:modifiers[Math.floor(Math.random()*modifiers.length)],back:Math.floor(Math.random()*8),pattern:patterns[Math.floor(Math.random()*8)]};
}
function valueOf(inst){
  const g=getGift(inst.id),m=inst.mod==='Золотой'?1.5:inst.mod==='Голографический'?1.4:inst.mod==='Радужный'?1.3:inst.mod==='Оригинал'?1:1.2;
  return Math.round(g.price*m);
}
function toast(s){
  const el=document.getElementById('toast');
  if(!el)return;
  el.textContent=s;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'),2300);
}
function art(g,inst,small=false){
  const nft=Boolean(inst?.isNft),back=backdropOf(inst?.back||0);
  const bg=nft?`linear-gradient(145deg,${back[1]},${back[2]})`:'transparent';
  const border=nft?'1px solid rgba(255,255,255,.28)':'0';
  const shadow=nft?`0 10px 30px ${back[1]}66, inset 0 1px 0 #ffffff55`:'none';
  return `<div class="collectible-art ${small?'small':''} rarity-${rarityClass[g.rarity]} ${nft?'telegram-nft':'ordinary-gift'}" style="background:${bg};border:${border};box-shadow:${shadow};--back1:${back[1]};--back2:${back[2]}">${nft?`<span class="pattern-overlay pattern-${(inst?.back||0)%8}"></span>`:''}<img src="${g.image}" alt="${g.name}" loading="lazy" decoding="async">${nft?'<span class="art-shine"></span>':''}${nft?'<span class="nft-label">NFT</span>':''}</div>`;
}
function giftCard(inst,mode='catalog',idx=0){
  const g=getGift(inst.id),v=valueOf(inst);
  return `<article class="gift-card rarity-${rarityClass[g.rarity]} ${mode==='inventory'&&sourceIndex===idx?'chosen':''}" ${mode==='inventory'?`data-inventory="${idx}"`:''} ${mode==='target'?`data-target="${g.id}"`:''} ${mode==='catalog'?`data-preview="${g.id}"`:''}>${art(g,inst)}<div class="gift-info"><b>${g.name}</b><span>${inst.isNft?'Telegram NFT · ':''}${inst.mod} · ${inst.pattern}</span><small>${fmt(v)} ★</small></div><i class="rarity-dot"></i></article>`;
}
function render(){
  const put=(id,t)=>{const e=document.getElementById(id);if(e)e.textContent=t};
  put('balance',fmt(state.balance));
  put('profileBalance',fmt(state.balance)+' ★');
  put('profileItems',state.inventory.length);
  put('profileCases',state.opened);
  const bonus=document.getElementById('dailyBonus');
  if(bonus){bonus.disabled=state.bonus;bonus.textContent=state.bonus?'Бонус получен ✓':'Получить бонус ＋'}
  renderCases();
  renderCatalog();
  renderInventory();
}
function renderCases(){
  const html=caseDefs.map(c=>`<article class="case-card"><div class="case-visual">${c.emoji}</div><h3>${c.name}</h3><p>${c.desc}</p><button class="case-buy" data-case="${c.id}">Открыть <b>${c.price} ★</b></button></article>`).join('');
  ['homeCases','allCases'].forEach(id=>{const e=document.getElementById(id);if(e)e.innerHTML=html});
}
function renderCatalog(){
  const el=document.getElementById('giftCatalog');
  if(el)el.innerHTML=gifts.map((g,i)=>giftCard({id:g.id,back:i%8,mod:'Коллекционный',pattern:patterns[i%8],serial:i+1,isNft:false},'catalog')).join('');
}
function renderInventory(){
  const empty='<div class="empty-inventory">🎁<b>Коллекция пока пуста</b><span>Открой кейс, чтобы получить первый подарок.</span></div>';
  const html=state.inventory.length?state.inventory.map((it,i)=>giftCard(it,'inventory',i)).join(''):empty;
  ['profileInventory','upgradeInventory'].forEach(id=>{const e=document.getElementById(id);if(e)e.innerHTML=html});
  renderTargets();
  updateUpgrade();
}
function renderTargets(){
  const el=document.getElementById('upgradeTargets');
  if(!el)return;
  const min=sourceIndex===null?0:valueOf(state.inventory[sourceIndex]||{id:gifts[0].id});
  const eligible=gifts.filter(g=>g.price>min).slice(0,30);
  el.innerHTML=eligible.map(g=>giftCard({id:g.id,back:g.price%8,mod:'Цель',pattern:patterns[g.price%8],isNft:false},'target')).join()||'<span class="demo-note">Сначала выбери исходный подарок.</span>';
  el.querySelectorAll('[data-target]').forEach(x=>x.classList.toggle('chosen-target',x.dataset.target===targetId));
}
function navigate(p){
  document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id==='page-'+p));
  document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.page===p));
  window.scrollTo({top:0,behavior:'smooth'});
  if(p==='upgrade'||p==='profile')renderInventory();
}
function openModal(html){
  const e=document.getElementById('modalContent'),m=document.getElementById('modal');
  if(e&&m){e.innerHTML=html;m.classList.add('open')}
}
function closeModal(){
  const m=document.getElementById('modal');
  if(m)m.classList.remove('open');
  if(rocketTimer){cancelAnimationFrame(rocketTimer);rocketTimer=null}
}
function openCase(id){
  const c=caseDefs.find(x=>x.id===id);
  if(!c)return;
  if(state.balance<c.price)return toast('Недостаточно демо-звёзд');
  state.balance-=c.price;
  state.opened++;
  save();
  const pool=gifts.slice(c.min,c.max+1),winner=pool[Math.floor(Math.random()*pool.length)],strip=Array.from({length:38},()=>pool[Math.floor(Math.random()*pool.length)]),winIndex=31;
  strip[winIndex]=winner;
  const tiles=strip.map(g=>`<div class="roulette-tile rarity-${rarityClass[g.rarity]}"><div class="roulette-tile-art"><img src="${g.image}" alt="${g.name}" draggable="false"></div><b>${g.name}</b><small>${fmt(g.price)} ★</small></div>`).join('');
  openModal(`<div class="eyebrow">CASE OPENING · DEMO</div><h2 class="modal-title">${c.name}</h2><p class="modal-desc" id="rouletteHint">Рулетка запускается…</p><div class="roulette-shell"><div class="roulette-pointer"><i></i><b></b></div><div class="roulette-window"><div class="roulette-track" id="rouletteTrack">${tiles}</div></div><div class="roulette-glass"></div></div><div class="roulette-status" id="rouletteStatus">УДАЧИ!</div><div id="rouletteResult" class="roulette-result" hidden></div><button class="primary-btn wide" id="rouletteClaim" disabled>Открываем…</button>`);
  const track=document.getElementById('rouletteTrack'),winEl=document.querySelector('.roulette-window'),tileWidth=116,gap=9,step=tileWidth+gap;
  track.style.width=(strip.length*step-gap)+'px';
  const offset=winIndex*step-winEl.clientWidth/2+tileWidth/2;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{track.classList.add('spinning');track.style.transform=`translate3d(${-offset}px,0,0)`}));
  let finished=false;
  const finish=()=>{
    if(finished)return;
    finished=true;
    const won=instance(winner.id);
    state.inventory.push(won);
    save();
    document.getElementById('rouletteHint').textContent='Твой подарок определён!';
    document.getElementById('rouletteStatus').textContent='✦ ВЫПАЛО ✦';
    const result=document.getElementById('rouletteResult');
    result.hidden=false;
    result.innerHTML=`${art(winner,won)}<div class="modal-result">${winner.name}</div><div class="attribute-chips"><span>${rarities[winner.rarity]}</span><span>${backdropOf(won.back)[0]}</span><span>${won.pattern}</span><span>${won.mod}</span></div><div class="serial-number">#${won.serial}</div>`;
    const claim=document.getElementById('rouletteClaim');
    claim.disabled=false;
    claim.textContent='Забрать в коллекцию';
    claim.onclick=closeModal;
    track.children[winIndex]?.classList.add('winner-tile');
  };
  track.addEventListener('transitionend',finish,{once:true});
  setTimeout(finish,6800);
}
function selectSource(i){sourceIndex=i;targetId=null;renderInventory()}
function selectTarget(id){targetId=id;renderTargets();updateUpgrade()}
function updateUpgrade(){
  const src=document.getElementById('upgradeSource'),dst=document.getElementById('upgradeTarget'),chance=document.getElementById('upgradeChance'),bar=document.getElementById('chanceBar'),btn=document.getElementById('upgradeButton');
  if(!src)return;
  const valid=sourceIndex!==null&&state.inventory[sourceIndex];
  if(!valid){
    src.innerHTML='<span class="slot-plus">＋</span><small>ТВОЙ ПРЕДМЕТ</small><b>Выбери ниже</b>';
    dst.innerHTML='<span class="slot-gift">🎁</span><small>ЦЕЛЬ</small><b>Выбери подарок</b>';
    chance.textContent='—';bar.style.width='0';btn.disabled=true;btn.textContent='Выбери исходный подарок и цель';
    return;
  }
  const it=state.inventory[sourceIndex],g=getGift(it.id);
  src.innerHTML=`${art(g,it)}<small>ТВОЙ ПРЕДМЕТ</small><b>${g.name}</b>`;
  if(!targetId){
    dst.innerHTML='<span class="slot-gift">🎁</span><small>ЦЕЛЬ</small><b>Выбери подарок справа</b>';
    chance.textContent='—';bar.style.width='0';btn.disabled=true;btn.textContent='Выбери целевой подарок';
    return;
  }
  const tg=getGift(targetId),pct=Math.max(2,Math.min(85,Math.round(valueOf(it)/tg.price*82)));
  dst.innerHTML=`${art(tg,{back:tg.price%8,isNft:false})}<small>ЦЕЛЕВОЙ ПОДАРОК</small><b>${tg.name}</b>`;
  chance.textContent=pct+'%';
  bar.style.width=pct+'%';
  btn.disabled=false;
  btn.textContent=`Прокачать · ${Math.max(10,Math.round(tg.price*.08))} ★`;
}
function runUpgrade(){
  if(sourceIndex===null||!targetId)return;
  const it=state.inventory[sourceIndex],target=getGift(targetId),fee=Math.max(10,Math.round(target.price*.08)),pct=Math.max(2,Math.min(85,Math.round(valueOf(it)/target.price*82)));
  if(state.balance<fee)return toast('Не хватает демо-звёзд на попытку');
  state.balance-=fee;
  const success=Math.random()*100<pct,source=getGift(it.id);
  if(success)state.inventory[sourceIndex]=instance(targetId,true);
  else state.inventory.splice(sourceIndex,1);
  sourceIndex=null;targetId=null;save();
  openModal(`<div class="upgrade-animation ${success?'upgrade-success':'upgrade-fail'}"><div class="upgrade-orbit"><div class="upgrade-item">${art(source,it)}</div><span class="upgrade-bolt">⚡</span><div class="upgrade-item">${art(target,{back:target.price%8,isNft:success})}</div></div><div class="upgrade-scan"></div><div class="upgrade-burst">✦</div></div><h2 class="modal-title">${success?'Апгрейд успешен!':'Неудачная попытка'}</h2><p class="modal-desc">${success?'Подарок улучшен и добавлен в коллекцию.':'Исходный подарок сгорел. Попробуй ещё раз.'}</p><div class="modal-result">${success?target.name:'Шанс был '+pct+'%'}</div><button class="primary-btn wide" id="upgradeDone">Продолжить</button>`);
  document.getElementById('upgradeDone').onclick=closeModal;
}
function openGame(type){if(type==='mines')gameMines();if(type==='rocket')gameRocket();if(type==='cow')gameCow()}
function betInput(){return '<div class="modal-controls"><input id="bet" type="number" min="10" max="500" value="50"><button class="primary-btn" id="startGame">Начать · 50 ★</button></div>'}
function chargeBet(n){
  if(!Number.isFinite(n)||n<10||n>500||n>state.balance){toast('Ставка: от 10 до 500 демо-звёзд');return false}
  state.balance-=n;save();return true;
}
function gameMines(){
  openModal(`<div class="eyebrow">MINES / DEMO</div><h2 class="modal-title">Мины</h2><p class="modal-desc">Открывай безопасные клетки, наращивай множитель и забирай выигрыш.</p>${betInput()}<div class="mine-progress"><span id="mineProgress">0 из 22 безопасных</span><b id="mineMult">x1.00</b></div><div class="modal-grid mine-board" id="mineGrid"></div><div class="modal-result" id="gameStatus">Начни раунд</div><button class="primary-btn wide" id="cashout" disabled>Забрать выигрыш</button>`);
  document.getElementById('startGame').onclick=()=>{
    const bet=Number(document.getElementById('bet').value);
    if(!chargeBet(bet))return;
    const mines=new Set();
    while(mines.size<3)mines.add(Math.floor(Math.random()*25));
    let safe=0,ended=false;
    const grid=document.getElementById('mineGrid');
    grid.classList.remove('board-shake');
    document.getElementById('mineProgress').textContent='0 из 22 безопасных';
    document.getElementById('mineMult').textContent='x1.00';
    document.getElementById('gameStatus').textContent='Раунд начался';
    grid.innerHTML='';
    document.getElementById('startGame').disabled=true;
    for(let i=0;i<25;i++){
      const b=document.createElement('button');
      b.className='modal-cell';
      b.innerHTML='<span class="cell-cover">✦</span>';
      b.onclick=()=>{
        if(ended||b.disabled)return;
        b.disabled=true;
        if(mines.has(i)){
          ended=true;b.classList.add('mine','reveal');b.innerHTML='<span>💣</span>';
          document.getElementById('gameStatus').textContent='Мина! Раунд завершён';
          document.getElementById('cashout').disabled=true;
          grid.classList.add('board-shake');
          [...grid.children].forEach((x,j)=>{if(mines.has(j)&&j!==i){x.classList.add('mine','reveal');x.textContent='💣'}x.disabled=true});
          document.getElementById('startGame').disabled=false;
        }else{
          safe++;b.classList.add('safe','reveal');b.innerHTML='<span>💎</span>';
          const mult=1+safe*.22;
          document.getElementById('mineProgress').textContent=`${safe} из 22 безопасных`;
          document.getElementById('mineMult').textContent='x'+mult.toFixed(2);
          document.getElementById('gameStatus').textContent=`Потенциально ${Math.floor(bet*mult)} ★`;
          document.getElementById('cashout').disabled=false;
        }
      };
      grid.appendChild(b);
    }
    document.getElementById('cashout').disabled=true;
    document.getElementById('cashout').onclick=()=>{
      if(ended||!safe)return;
      ended=true;
      const win=Math.floor(bet*(1+safe*.22));
      state.balance+=win;save();
      document.getElementById('gameStatus').textContent=`Забрано ${win} ★`;
      document.getElementById('cashout').disabled=true;
      [...grid.children].forEach(x=>x.disabled=true);
      document.getElementById('startGame').disabled=false;
      toast(`Выигрыш +${win} ★`);
    };
  };
}
function gameRocket(){
  openModal(`<div class="eyebrow">ROCKET / CRASH DEMO</div><h2 class="modal-title">Ракетка</h2><p class="modal-desc">Следи за множителем и успей нажать «Забрать» до краша.</p>${betInput()}<div class="rocket-stage" id="rocketStage"><div class="rocket-stars"></div><div class="rocket-moon">☾</div><div class="rocket-cloud cloud-a"></div><div class="rocket-cloud cloud-b"></div><span class="rocket-ship" id="rocketEmoji">🚀</span><div class="rocket-trail" id="rocketTrail"></div></div><div class="rocket-readout"><div class="modal-result" id="rocketValue">1.00x</div><span id="rocketState">ОЖИДАНИЕ ЗАПУСКА</span></div><button class="primary-btn wide" id="rocketCash" disabled>Забрать выигрыш</button>`);
  document.getElementById('startGame').onclick=()=>{
    const bet=Number(document.getElementById('bet').value);
    if(!chargeBet(bet))return;
    const crash=1.15+Math.random()*4.2;
    let done=false,start=performance.now(),mult=1;
    const stage=document.getElementById('rocketStage'),ship=document.getElementById('rocketEmoji'),value=document.getElementById('rocketValue'),cash=document.getElementById('rocketCash'),stateEl=document.getElementById('rocketState');
    stage.classList.remove('crashed','cashed','launching');
    ship.textContent='🚀';
    ship.style.setProperty('--flight-x','0%');
    ship.style.setProperty('--flight-y','0%');
    value.classList.remove('crash-text');
    value.textContent='1.00x';
    document.getElementById('startGame').disabled=true;
    cash.disabled=false;
    stage.classList.add('launching');
    stateEl.textContent='РАКЕТА В ПОЛЁТЕ';
    const tick=()=>{
      if(done)return;
      const elapsed=(performance.now()-start)/1000;
      mult=1+elapsed*.48+elapsed*elapsed*.055;
      value.textContent=mult.toFixed(2)+'x';
      ship.style.setProperty('--flight-x',Math.min(58,elapsed*10)+'%');
      ship.style.setProperty('--flight-y',Math.min(54,elapsed*7)+'%');
      stage.style.setProperty('--flight-progress',Math.min(1,elapsed/5));
      if(mult>=crash){
        done=true;cancelAnimationFrame(rocketTimer);rocketTimer=null;
        stage.classList.remove('launching');stage.classList.add('crashed');
        ship.textContent='💥';value.textContent='КРАШ';value.classList.add('crash-text');
        stateEl.textContent='РАУНД ЗАВЕРШЁН';cash.disabled=true;
        document.getElementById('startGame').disabled=false;
        toast('Ракета не успела — ставка потеряна');
        return;
      }
      rocketTimer=requestAnimationFrame(tick);
    };
    rocketTimer=requestAnimationFrame(tick);
    cash.onclick=()=>{
      if(done)return;
      done=true;cancelAnimationFrame(rocketTimer);rocketTimer=null;
      const win=Math.floor(bet*mult);
      state.balance+=win;save();
      stage.classList.remove('launching');stage.classList.add('cashed');
      value.textContent=`${mult.toFixed(2)}x · +${win} ★`;
      stateEl.textContent='ВЫИГРЫШ ЗАБРАН';cash.disabled=true;
      document.getElementById('startGame').disabled=false;
      toast(`Забрано ${win} ★`);
    };
  };
}
function gameCow(){
  openModal(`<div class="eyebrow">COW / STEPS DEMO</div><h2 class="modal-title">Коровка</h2><p class="modal-desc">Каждый безопасный шаг увеличивает множитель. Решай, когда остановиться.</p>${betInput()}<div class="cow-field" id="cowField"><div class="cow-track"><i></i></div><div class="cow-character" id="cowCharacter">🐮</div><div class="cow-finish">🏁</div></div><div class="cow-meter"><b id="cowMult">x1.00</b><span id="cowStatus">Готова к прогулке</span></div><div class="modal-controls"><button class="primary-btn" id="cowStep" disabled>Шаг вперёд</button><button class="secondary-btn" id="cowCash" disabled>Забрать</button></div>`);
  document.getElementById('startGame').onclick=()=>{
    const bet=Number(document.getElementById('bet').value);
    if(!chargeBet(bet))return;
    let step=0,ended=false;
    const cow=document.getElementById('cowCharacter'),field=document.getElementById('cowField'),stepBtn=document.getElementById('cowStep'),cashBtn=document.getElementById('cowCash'),startBtn=document.getElementById('startGame');
    cow.textContent='🐮';cow.style.left='8%';cow.classList.remove('cow-hop');
    field.classList.remove('cow-fail');
    document.getElementById('cowMult').textContent='x1.00';
    document.getElementById('cowStatus').textContent='Готова к прогулке';
    startBtn.disabled=true;stepBtn.disabled=false;cashBtn.disabled=true;
    stepBtn.onclick=()=>{
      if(ended)return;
      step++;
      if(Math.random()<.19){
        ended=true;cow.textContent='💫';field.classList.add('cow-fail');
        document.getElementById('cowStatus').textContent='Ой! Коровка оступилась';
        stepBtn.disabled=true;cashBtn.disabled=true;startBtn.disabled=false;
      }else{
        const mult=1+step*.3;
        cow.style.left=Math.min(78,8+step*11)+'%';
        cow.classList.remove('cow-hop');void cow.offsetWidth;cow.classList.add('cow-hop');
        document.getElementById('cowMult').textContent='x'+mult.toFixed(2);
        document.getElementById('cowStatus').textContent=`Шаг ${step} · потенциально ${Math.floor(bet*mult)} ★`;
        cashBtn.disabled=false;
      }
    };
    cashBtn.onclick=()=>{
      if(ended||!step)return;
      ended=true;
      const win=Math.floor(bet*(1+step*.3));
      state.balance+=win;save();
      document.getElementById('cowStatus').textContent=`Выигрыш: ${win} ★`;
      stepBtn.disabled=true;cashBtn.disabled=true;startBtn.disabled=false;
      toast(`Забрано ${win} ★`);
    };
  };
}
document.addEventListener('click',e=>{
  const p=e.target.closest('[data-page]');
  if(p){navigate(p.dataset.page);return}
  const game=e.target.closest('[data-game]');
  if(game){openGame(game.dataset.game);return}
  const c=e.target.closest('[data-case]');
  if(c){openCase(c.dataset.case);return}
  const inv=e.target.closest('[data-inventory]');
  if(inv){selectSource(Number(inv.dataset.inventory));return}
  const target=e.target.closest('[data-target]');
  if(target){selectTarget(target.dataset.target);return}
  const preview=e.target.closest('[data-preview]');
  if(preview){
    const g=getGift(preview.dataset.preview);
    openModal(`<h2 class="modal-title">${g.name}</h2>${art(g,{back:g.price%8,pattern:patterns[g.price%8],mod:'Коллекционный',isNft:false})}<div class="attribute-chips"><span>${rarities[g.rarity]}</span><span>${fmt(g.price)} ★</span><span>${patterns[g.price%8]}</span></div><p class="modal-desc">Демонстрационный коллекционный подарок DoDEP.</p><button class="primary-btn wide" id="previewClose">Закрыть</button>`);
    document.getElementById('previewClose').onclick=closeModal;
  }
});
const modalClose=document.getElementById('modalClose');
if(modalClose)modalClose.onclick=closeModal;
const modal=document.getElementById('modal');
if(modal)modal.addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
const bonus=document.getElementById('dailyBonus');
if(bonus)bonus.onclick=()=>{
  if(state.bonus)return toast('Бонус уже получен');
  state.bonus=true;state.balance+=100;save();toast('+100 демо-звёзд');
};
const balanceButton=document.getElementById('balanceButton');
if(balanceButton)balanceButton.onclick=()=>toast('Это виртуальный демо-баланс');
const reset=document.getElementById('resetDemo');
if(reset)reset.onclick=()=>{
  if(!confirm('Сбросить демо-прогресс?'))return;
  state={balance:1000,inventory:[],opened:0,bonus:false,serial:1000};
  sourceIndex=null;targetId=null;save();toast('Прогресс сброшен');
};
const upgrade=document.getElementById('upgradeButton');
if(upgrade)upgrade.onclick=runUpgrade;
render();
