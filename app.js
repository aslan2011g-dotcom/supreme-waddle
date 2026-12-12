**Часть 2 из 3**

```javascript
teTrack">${tiles}</div></div><div class="roulette-glass"></div></div><div class="roulette-status" id="rouletteStatus">УДАЧИ!</div><div id="rouletteResult" class="roulette-result" hidden></div><button class="primary-btn wide" id="rouletteClaim" disabled>Открываем…</button>`);
 const track=document.getElementById('rouletteTrack'),windowEl=document.querySelector('.roulette-window');
 const tileWidth=116,gap=9,step=tileWidth+gap;
 track.style.width=(strip.length*step-gap)+'px';
 const targetOffset=winIndex*step-(windowEl.clientWidth/2)+(tileWidth/2);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
   track.classList.add('spinning');track.style.transform=`translate3d(${-targetOffset}px,0,0)`;
 }));
 let finished=false;
 const finish=()=>{
   if(finished)return;finished=true;
   const won=instance(winner.id);state.inventory.push(won);save();
   document.getElementById('rouletteHint').textContent='Твой подарок определён!';
   document.getElementById('rouletteStatus').textContent='✦ ВЫПАЛО ✦';
   document.getElementById('rouletteResult').hidden=false;
   document.getElementById('rouletteResult').innerHTML=`${art(winner,won)}<div class="modal-result">${winner.name}</div><div class="attribute-chips"><span>${rarities[winner.rarity]}</span><span>${backdropOf(won.back)[0]}</span><span>${won.pattern}</span><span>${won.mod}</span></div><div class="serial-number">#${won.serial}</div>`;
   document.getElementById('rouletteClaim').disabled=false;document.getElementById('rouletteClaim').textContent='Забрать в коллекцию';
   document.getElementById('rouletteClaim').onclick=closeModal;
   const selected=track.children[winIndex];if(selected)selected.classList.add('winner-tile');
 };
 track.addEventListener('transitionend',finish,{once:true});
 setTimeout(finish,6800);
}
function selectSource(i){sourceIndex=i;targetId=null;renderInventory()}
function selectTarget(id){targetId=id;renderTargets();updateUpgrade()}
function updateUpgrade(){const src=document.getElementById('upgradeSource'),dst=document.getElementById('upgradeTarget'),chance=document.getElementById('upgradeChance'),bar=document.getElementById('chanceBar'),btn=document.getElementById('upgradeButton');if(!src)return;const valid=sourceIndex!==null&&state.inventory[sourceIndex];if(!valid){src.innerHTML='<span class="slot-plus">＋</span><small>ТВОЙ ПРЕДМЕТ</small><b>Выбери ниже</b>';dst.innerHTML='<span class="slot-gift">🎁</span><small>ЦЕЛЬ</small><b>Выбери подарок</b>';chance.textContent='—';bar.style.width='0';btn.disabled=true;btn.textContent='Выбери исходный подарок и цель';return}const it=state.inventory[sourceIndex],g=getGift(it.id);src.innerHTML=`${art(g,it)}<small>ТВОЙ ПРЕДМЕТ</small><b>${g.name}</b>`;if(!targetId){dst.innerHTML='<span class="slot-gift">🎁</span><small>ЦЕЛЬ</small><b>Выбери подарок справа</b>';chance.textContent='—';bar.style.width='0';btn.disabled=true;btn.textContent='Выбери целевой подарок';return}const tg=getGift(targetId),pct=Math.max(2,Math.min(85,Math.round(valueOf(it)/tg.price*82)));dst.innerHTML=`${art(tg,{back:tg.price%8})}<small>ЦЕЛЕВОЙ ПОДАРОК</small><b>${tg.name}</b>`;chance.textContent=pct+'%';bar.style.width=pct+'%';btn.disabled=false;btn.textContent=`Прокачать · ${Math.max(10,Math.round(tg.price*.08))} ★`}
function runUpgrade(){if(sourceIndex===null||!targetId)return;const it=state.inventory[sourceIndex],target=getGift(targetId),fee=Math.max(10,Math.round(target.price*.08)),pct=Math.max(2,Math.min(85,Math.round(valueOf(it)/target.price*82)));if(state.balance<fee){toast('Не хватает демо-звёзд на попытку');return}state.balance-=fee;const success=Math.random()*100<pct;const source=getGift(it.id);const animation=`<div class="upgrade-animation ${success?'upgrade-success':'upgrade-fail'}"><div class="upgrade-orbit"><div class="upgrade-item">${art(source,it)}</div><span class="upgrade-bolt">⚡</span><div class="upgrade-item">${art(target,{back:target.price%8})}</div></div><div class="upgrade-scan"></div><div class="upgrade-burst">✦</div></div><h2 class="modal-title">${success?'Апгрейд успешен!':'Неудачная попытка'}</h2><p class="modal-desc">${success?'Подарок улучшен и добавлен в коллекцию.':'Исходный подарок сгорел. Попробуй ещё раз.'}</p>`;if(success){state.inventory[sourceIndex]=instance(targetId)}else state.inventory.splice(sourceIndex,1);sourceIndex=null;targetId=null;save();openModal(`${animation}<div class="modal-result">${success?target.name:'Шанс был '+pct+'%'}</div><button class="primary-btn wide" id="upgradeDone">Продолжить</button>`);document.getElementById('upgradeDone').onclick=closeModal}
function openGame(type){if(type==='mines')gameMines();if(type==='rocket')gameRocket();if(type==='cow')gameCow()}
function betInput(){return `<div class="modal-controls"><input id="bet" type="number" min="10" max="500" value="50"><button class="primary-btn" id="startGame">Начать · 50 ★</button></div>`}
function chargeBet(n){if(!Number.isFinite(n)||n<10||n>500||n>state.balance){toast('Ставка: от 10 до 500 демо-звёзд');return false}state.balance-=n;save();return true}

function gameMines(){
 openModal(`<div class="eyebrow">MINES / DEMO</div><h2 class="modal-title">Мины</h2><p class="modal-desc">Открывай безопасные клетки, наращивай множитель и забирай выигрыш.</p>${betInput()}<div class="mine-progress"><span id="mineProgress">0 из 22 безопасных</span><b id="mineMult">x1.00</b></div><div class="modal-grid mine-board" id="mineGrid"></div><div class="modal-result" id="gameStatus">Начни раунд</div><button class="primary-btn wide" id="cashout" disabled>Забрать выигрыш</button>`);
 document.getElementById('startGame').onclick=()=>{
  const bet=Number(document.getElementById('bet').value);if(!chargeBet(bet))return;
  const mines=new Set();while(mines.size<3)mines.add(Math.floor(Math.random()*25));
  let safe=0,ended=false;const grid=document.getElementById('mineGrid');grid.classList.remove('board-shake');document.getElementById('mineProgress').textContent='0 из 22 безопасных';document.getElementById('mineMult').textContent='x1.00';document.getElementById('gameStatus').textContent='Раунд начался';grid.innerHTML='';
  document.getElementById('startGame').disabled=true;
  for(let i=0;i<25;i++){const b=document.createElement('button');b.className='modal-cell';b.innerHTML='<span class="cell-cover">✦</span>';b.onclick=()=>{
   if(ended||b.disabled)return;b.disabled=true;
   if(mines.has(i)){ended=true;b.classList.add('mine','reveal');b.innerHTML='<span>💣</span>';document.getElementById('gameStatus').textContent='Мина! Раунд завершён';document.getElementById('cashout').disabled=true;grid.classList.add('board-shake');[...grid.children].forEach((x,j)=>{if(mines.has(j)&&j!==i){x.classList.add('mine','reveal');x.textContent='💣'}x.disabled=true});document.getElementById('startGame').disabled=false}
   else{safe++;b.classList.add('safe','reveal');b.innerHTML='<span>💎</span>';const mult=1+safe*.22;document.getElementById('mineProgress').textContent=`${safe} из 22 безопасных`;document.getElementById('mineMult').textContent='x'+mult.toFixed(2);document.getElementById('gameStatus').textContent=`Потенциально ${Math.floor(bet*mult)} ★`;document.getElementById('cashout').disabled=false}
  };grid.appendChild(b)}
  document.getElementById('cashout').disabled=true;
  document.getElementById('cashout').onclick=()=>{if(ended||!safe)return;ended=true;const win=Math.floor(bet*(1+safe*.22));state.balance+=win;save();document.getElementById('gameStatus').textContent=`Забрано ${win} ★`;document.getElementById('cashout').disabled=true;[...grid.children].forEach(x=>x.disabled=true);document.getElementById('startGame').disabled=false;toast(`Выигрыш +${win} ★`)}
 }
}
function gameRocket(){
 openModal(`<div class="eyebrow">ROCKET / CRASH DEMO</div><h2 class="modal-title">Ракетка</h2><p class="modal-desc">Следи за множителем и успей нажать «Забрать» до краша.</p>${betInput()}<div class="rocket-stage" id="rocketStage"><div class="rocket-stars"></div><div class="rocket-moon">☾</div><div class="rocket-cloud cloud-a"></div><div class="rocket-cloud cloud-b"></div><span class="rocket-ship" id="rocketEmoji">🚀</span><div class="rocket-trail" id="rocketTrail"></div></div><div class="rocket-readout"><div class="modal-result" id="rocketValue">1.00x</div><span id="rocketState">ОЖИДАНИЕ ЗАПУСКА</span></div><button class="primary-btn wide" id="rocketCash" disabled>Забрать выигрыш</button>`);
 document.getElementById('startGame').onclick=()=>{
  const bet=Number(document.getElementById('bet').value);if(!chargeBet(bet))return;
  const crash=1.15+Math.random()*4.2;let done=false,start=performance.now(),mult=1;
  const stage=document.getElementById('rocketStage'),ship=document.getElementById('rocketEmoji'),value=document.getElementById('rocketValue'),cash=document.getElementById('rocketCash'),stateEl=document.getElementById('rocketState');stage.classList.remove('crashed','cashed','launching');ship.textContent='🚀';ship.style.setProperty('--flight-x','0%');ship.style.setProperty('--flight-y','0%');value.classList.remove('crash-text');value.textContent='1.00x';
  document.getElementById('startGame').disabled=true;cash.disabled=false;stage.classList.add('launching');stateEl.textContent='РАКЕТА В ПОЛЁТЕ';
  const tick=()=>{if(done)return;const elapsed=(performance.now()-start)/1000;mult=1+elapsed*.48+elapsed*elapsed*.055;
   value.textContent=mult.toFixed(2)+'x';ship.style.setProperty('--flight-x',Math.min(58,elapsed*10)+'%');ship.style.setProperty('--flight-y',Math.min(54,elapsed*7)+'%');stage.style.setProperty('--flight-progress',Math.min(1,elapsed/5));
   if(mult>=crash){done=true;cancelAnimationFrame(rocketTimer);rocketTimer=null;stage.classList.remove('launching');stage.classList.add('crashed');ship.textContent='💥';value.textContent='КРАШ';value.classList.add('crash-text');stateEl.textContent='РАУНД ЗАВЕРШЁН';cash.disabled=true;document.getElementById('startGame').disabled=false;toast('Ракета не успела — ставка потеряна');return}
   rocketTimer=requestAnimationFrame(tick)
  };
  rocketTimer=requestAnimationFrame(tick);
  cash.onclick=()=>{if(done)return;done=true;cancelAnimationFrame(rocketTimer);rocketTimer=null;const win=Math.floor(bet*mult);state.balance+=win;save();stage.classList.remove('launching');stage.classList.add('cashed');value.textContent=`${mult.toFixed(2)}x · +${win} ★`;stateEl.textContent='ВЫИГРЫШ ЗАБРАН';cash.disabled=true;document.getElementById('startGame').disabled=false;toast(`Забрано ${win} ★`)}
 }
}
function gameCow(){
 openModal(`<div class="eyebrow">COW / STEPS DEMO</div><h2 class="modal-title">Коровка</h2><p class="modal-desc">Каждый безопасный шаг увеличивает множитель. Решай, когда остановиться.</p>${betInput()}<div class="cow-field" id="cowField"><div class="cow-track"><i></i></div><div class="cow-character" id="cowCharacter">🐮</div><div class="cow-finish">🏁</div></div><div class="cow-meter"><b id="cowMult">x1.00</b><span id="cowStatus">Готова к прогулке</span></div><div class="modal-controls"><button class="primary-btn" id="cowStep" disabled>Шаг вперёд</button><button class="secondary-btn" id="cowCash" disabled>Забрать</button></div>`);
 document.getElementById('startGame').onclick=()=>{const bet=Number(document.getElementById('bet').value);if(!chargeBet(bet))return;let step=0,ended=false;document.getElementById('cowCharacter').textContent='🐮';document.getElementById('cowCharacter').style.left='8%';document.getElementById('cowCharacter').classList.remove('cow-hop');document.getElementById('cowField').classList.remove('cow-fail');document.getElementById('cowMult').textContent='x1.00';document.getElementById('cowStatus').textContent='Готова к прогулке';document.getElementById('startGame').disabled=true;document.getElementById('cowStep').disabled=false;document.getElementById('cowCash').disabled=true;
  document.getElementById('cowStep').onclick=()=>{if(ended)return;step++;if(Math.random()<.19){ended=true;document.getElementById('cowCharacter').textContent='💫';document.getElementById('cowField').classList.add('cow-fail');document.getElementById('cowStatus').textContent='Ой! Коровка оступилась';document.getElementById('cowStep').disabled=true;document.getElementById('cowCash').disabled=true;document.getElementById('startGame').disabled=false}
   else{const mult=1+step*.3;document.getElementById('cowCharacter').style.left=Math.min(78,8+step*11)+'%';document.getElementById('cowCharacter').classList.remove('cow-hop');void document.getElementById('cowCharacter').offsetWidth;document.getElementById('cowCharacter').classList.add('cow-hop');document.getElementById('cowMult').textContent='x'+mult.toFixed(2);document.getElementById('cowStatus').textContent=`Шаг ${step} · потенциально ${Math.floor(bet*mult)} ★`;document.getElementById('cowCash').disabled=false}
  };
  document.getElementById('cowCash').onclick=()=>{if(ended||!step)return;ended=true;const win=Math.floor(bet*(1+step*.3));state.balance+=win;save();document.getElementById('cowStatus').textContent=`Выигрыш: ${win} ★`;document.getElementById('cowStep').disabled=true;document.getElementById('cowCash').disabled=true;document.getElementById('startGame').disabled=false;toast(`Забрано ${win} ★`)}
 }
}
document.addEventListener('click',e=>{const p=e.target.closest('[data-page]');if(p){navigate(p.dataset.page);return}const game=e.target.closest('[data-game]');if(game){openGame(game.dataset.game);return}const c=e.target.closest('[data-case]');if(c){openCase(c.dataset.case);return}const inv=e.target.closest('[data-inventory]');if(inv){selectSource(Number(inv.dataset.inventory));return}const target=e.target.closest('[data-target]');if(target){selectTarget(target.dataset.target);return}const preview=e.target.closest('[data-preview]');if(preview){const g=getGift(preview.dataset.preview);openModal(`<h2 class="modal-title">${g.name}</h2>${art(g,{back:g.price%8,pattern:patterns[g.price%8],mod:'Коллекционный'})}<div class="attribute-chips"><span>${rarities[g.rarity]}</span><span>${fmt(g.price)} ★</span><span>${patterns[g.price%8]}</span></div><p class="modal-desc">Демонстрационный коллекционный подарок DoDEP.</p><button class="primary-btn wide" id="previewClose">Закрыть</button>`);document.getElementById('previewClose').onclick=closeModal}});
document.getElementById('modalClose').onclick=closeModal;document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});document.getElementById('dailyBonus').onclick=()=>{if(state.bonus)return toast('Бонус уже получен');state.bonus=true;state.balance+=100;save();toast('+100 демо-звёзд')};document.getElementById('balanceButton').onclick=()=>toast('Это виртуальный демо-баланс');document.getElementById('resetDemo').onclick=()=>{if(!confirm('Сбросить демо-прогресс?'))return;state={balance:1000,inventory:[],opened:0,bonus:false,serial:1000};sourceIndex=null;targetId=null;save();toast('Прогресс сброшен')};document.getElementById('upgradeButton').onclick=runUpgrade;
render();
