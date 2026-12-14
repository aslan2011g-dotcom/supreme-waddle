'use strict';
const STORE_KEY='dodep_arcade_v7';
const $=id=>document.getElementById(id);
const money=n=>Math.floor(n).toLocaleString('ru-RU');
let state=loadState(),toastTimer=null,raf=null,gameTimer=null,activeRound=null,blackjackDeck=[];
const games=[
 {id:'mines',name:'Мины',sub:'Открывай клетки и повышай множитель',label:'CLASSIC',tag:'TACTIC',group:'classic',colors:['#33205d','#171d3b','#b46cff']},
 {id:'rocket',name:'Ракетка',sub:'Успей зафиксировать растущий множитель',label:'CRASH',tag:'REACTION',group:'skill',colors:['#173c62','#121c39','#49d8ed']},
 {id:'cow',name:'Коровка',sub:'Игра временно закрыта',label:'STEPS',tag:'RISK',group:'skill',status:'development',colors:['#24564d','#172e42','#61e5b3']},
 {id:'wheel',name:'Колесо',sub:'Испытай удачу на колесе множителей',label:'SPIN',tag:'LUCK',group:'luck',colors:['#67324d','#30204e','#ffbd63']},
 {id:'coin',name:'Монетка',sub:'Выбери сторону и дождись результата',label:'FLIP',tag:'QUICK',group:'classic',colors:['#705022','#352344','#ffd36e']},
 {id:'blackjack',name:'Блэкджек',sub:'Сыграй против дилера и приблизься к 21',label:'21',tag:'CARDS',group:'classic',colors:['#1b6354','#16353e','#6de2b1']}
];
function loadState(){try{const s=JSON.parse(localStorage.getItem(STORE_KEY));if(s&&Number.isFinite(s.balance))return{balance:1000,bonus:false,rounds:0,history:[],...s}}catch(e){}return{balance:1000,bonus:false,rounds:0,history:[]}}
function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(state))}catch(e){}renderStats()}
function renderStats(){
 if($('balance'))$('balance').textContent=money(state.balance);
 if($('profileBalance'))$('profileBalance').textContent=money(state.balance)+' зв.';
 if($('roundCount'))$('roundCount').textContent=state.rounds;
 const history=Array.isArray(state.history)?state.history:[];
 const gameTitles={mines:'Мины',rocket:'Ракетка',cow:'Коровка',wheel:'Колесо',coin:'Монетка',blackjack:'Блэкджек'};
 if($('winCount'))$('winCount').textContent=history.filter(x=>x.result==='win').length;
 if($('lossCount'))$('lossCount').textContent=history.filter(x=>x.result==='loss').length;
 if($('payoutTotal'))$('payoutTotal').textContent=money(history.reduce((n,x)=>n+(x.payout||0),0))+' зв.';
 if($('historyList'))$('historyList').innerHTML=history.length?history.slice(0,12).map(x=>'<div class="history-row"><span class="history-status '+x.result+'"></span><span class="history-copy"><b>'+(gameTitles[x.game]||x.game||'Раунд')+'</b><small>'+new Date(x.at).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'</small></span><strong class="'+(x.result==='win'?'positive':'negative')+'">'+(x.result==='win'?'+':'−')+money(x.payout)+' зв.</strong></div>').join(''):'<div class="history-empty">Здесь появятся результаты твоих демо-раундов.</div>';
}
function toast(message){const el=$('toast');if(!el)return;el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300)}
const gameGlyphs={mines:'💣',rocket:'🚀',cow:'🐮',wheel:'🎡',coin:'🪙',blackjack:'🃏'};
function card(g){const dev=g.status==='development';return '<button class="game-card'+(dev?' is-development':'')+'" data-game="'+g.id+'" '+(dev?'disabled aria-disabled="true"':'')+' style="--card-a:'+g.colors[0]+';--card-b:'+g.colors[1]+';--glow:'+g.colors[2]+'"><span class="game-label">'+(dev?'НА ДОРАБОТКЕ':g.label+' / DEMO')+'</span><span class="game-art game-art-glyph" role="img" aria-label="'+g.name+'">'+(gameGlyphs[g.id]||'🎮')+'</span><span class="game-name">'+g.name+'</span><span class="game-sub">'+(dev?'Игра временно закрыта':g.sub)+'</span><span class="game-tag">'+(dev?'COMING SOON':g.tag)+'</span></button>'}
function renderGames(filter='all'){const list=games.filter(g=>filter==='all'||g.group===filter);if($('allGames'))$('allGames').innerHTML=list.map(card).join('');if($('featuredGames'))$('featuredGames').innerHTML=games.slice(0,4).map(card).join('')}
function navigate(page){document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id==='page-'+page));document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.page===page));window.scrollTo({top:0,behavior:'smooth'});renderStats()}
function openModal(html){$('modalContent').innerHTML=html;$('modal').classList.add('open');$('modal').setAttribute('aria-hidden','false')}
function closeModal(){if(raf){cancelAnimationFrame(raf);raf=null}if(gameTimer){clearTimeout(gameTimer);gameTimer=null}if(activeRound&&Number.isFinite(activeRound.bet)){state.balance+=activeRound.bet;save();toast('Раунд отменён — ставка возвращена')}activeRound=null;$('modal').classList.remove('open');$('modal').setAttribute('aria-hidden','true')}
function betMarkup(){return '<div class="bet-panel"><label for="bet">СТАВКА · ДЕМО-ЗВЁЗДЫ</label><div class="modal-controls"><input class="game-input" id="bet" type="number" min="10" max="500" step="10" value="50" aria-label="Ставка в демо-звёздах"><button class="primary-btn" id="startGame">Играть · 50 зв.</button></div><div class="bet-presets"><button type="button" data-bet="10">10</button><button type="button" data-bet="50">50</button><button type="button" data-bet="100">100</button><button type="button" data-bet="max">MAX</button><span>мин. 10 · макс. 500</span></div></div>'}
function takeBet(){const n=Number($('bet')?.value);if(!Number.isInteger(n)||n<10||n>500){toast('Ставка должна быть от 10 до 500 зв.');return null}if(n>state.balance){toast('Недостаточно демо-звёзд');return null}state.balance-=n;state.rounds++;save();return n}
function outcomeEffect(win,message){
 const root=document.getElementById('dodep-outcome');if(!root)return;
 root.className='outcome-layer '+(win>0?'outcome-win':'outcome-lose');
 root.innerHTML=win>0
 ?'<div class="outcome-burst"></div><div class="outcome-title">ПОБЕДА</div><div class="outcome-sub">'+(message||'Выигрыш зачислен')+'</div><div class="outcome-confetti"></div>'
 :'<div class="outcome-shock"></div><div class="outcome-title">НЕ ПОВЕЗЛО</div><div class="outcome-sub">'+(message||'В следующий раз получится')+'</div><div class="outcome-smoke"></div>';
 root.classList.add('visible');
 if(win>0&&navigator.vibrate)navigator.vibrate([35,35,70,30,110]);
 if(win<=0&&navigator.vibrate)navigator.vibrate([90,45,90]);
 if(win>0){const conf=root.querySelector('.outcome-confetti');for(let i=0;i<54;i++){const p=document.createElement('i');p.style.setProperty('--x',Math.random()*100+'%');p.style.setProperty('--delay',Math.random()*.75+'s');p.style.setProperty('--rot',Math.random()*720+'deg');conf.appendChild(p)}}
 clearTimeout(outcomeEffect.timer);outcomeEffect.timer=setTimeout(()=>{root.classList.remove('visible');root.innerHTML=''},win>0?2300:1500);
}
function settle(win,message){
 const round=activeRound,paid=Math.max(0,Math.floor(win||0));
 state.history=Array.isArray(state.history)?state.history:[];
 state.history.unshift({game:round?.type||'Раунд',result:paid>0?'win':'loss',payout:paid,at:Date.now(),message:message||''});
 state.history=state.history.slice(0,30);
 activeRound=null;
 if(paid>0){state.balance+=paid;save();outcomeEffect(paid,message);toast(message||('Выигрыш +'+money(paid)+' зв.'))}
 else{save();outcomeEffect(0,message);toast(message||'Раунд завершён')}
}
function header(id,title,desc){return '<div class="eyebrow">'+id+' / DEMO ARENA</div><h2 class="modal-title">'+title+'</h2><p class="modal-desc">'+desc+'</p>'}
function startGame(id){
 if(id==='mines')return mines();if(id==='rocket')return rocket();if(id==='cow')return toast('Коровка закрыта на доработку');if(id==='wheel')return wheel();if(id==='coin')return coin();if(id==='blackjack')return blackjack();
}
function mines(){
 openModal(header('01','Мины','Поле 4×4. Открывай безопасные плитки, избегай мин и забирай выигрыш вовремя.')+betMarkup()+
 '<div class="mine-progress"><span id="mineProgress">0 безопасных клеток</span><b id="mineMult">x1.00</b></div>'+
 '<div class="modal-grid mine-grid" id="mineGrid" aria-label="Игровое поле 4 на 4"></div>'+
 '<div class="modal-result" id="gameStatus">Начни раунд</div>'+
 '<button class="primary-btn wide" id="cashout" disabled>Забрать выигрыш</button>');
 $('startGame').onclick=()=>{
  const bet=takeBet();if(!bet)return;
  activeRound={type:'mines',bet,safe:0,ended:false};
  const mines=new Set();while(mines.size<3)mines.add(Math.floor(Math.random()*16));
  const grid=$('mineGrid');grid.innerHTML='';
  $('startGame').disabled=true;$('gameStatus').textContent='Раунд начался';
  $('mineMult').textContent='x1.00';$('mineProgress').textContent='0 безопасных клеток';
  $('cashout').disabled=true;
  for(let i=0;i<16;i++){
   const b=document.createElement('button');b.className='modal-cell';b.type='button';b.textContent='';b.setAttribute('aria-label','Закрытая плитка');
   b.onclick=()=>{
    if(!activeRound||activeRound.type!=='mines'||activeRound.ended||b.disabled)return;
    b.disabled=true;
    if(mines.has(i)){
     activeRound.ended=true;b.classList.add('mine','mine-explode');b.textContent='💥';b.setAttribute('aria-label','Взрыв мины');
     [...grid.children].forEach((el,j)=>{
      if(mines.has(j)){
       el.disabled=true;
       if(j!==i){el.classList.add('mine','mine-reveal');el.textContent='💣';el.setAttribute('aria-label','Мина');}
      }else el.disabled=true;
     });
     $('gameStatus').textContent='БУМ! Ты попал на мину';
     $('cashout').disabled=true;$('startGame').disabled=false;
     settle(0,'Мина! Ставка потеряна');
    }else{
     activeRound.safe++;b.classList.add('safe');b.setAttribute('aria-label','Безопасная плитка');
     const mult=1+activeRound.safe*.22;
     $('mineProgress').textContent=activeRound.safe+' безопасных клеток';
     $('mineMult').textContent='x'+mult.toFixed(2);
     $('gameStatus').textContent='Потенциально '+money(bet*mult)+' зв.';
     $('cashout').disabled=false;
    }
   };
   grid.appendChild(b);
  }
  $('cashout').onclick=()=>{
   if(!activeRound||activeRound.type!=='mines'||!activeRound.safe)return;
   const win=bet*(1+activeRound.safe*.22);activeRound.ended=true;
   [...grid.children].forEach((el,j)=>{el.disabled=true;if(mines.has(j)){el.classList.add('mine','mine-reveal');el.textContent='💣';el.setAttribute('aria-label','Мина');}});
   $('cashout').disabled=true;$('startGame').disabled=false;
   $('gameStatus').textContent='Забрано '+money(win)+' зв.';
   settle(win);
  };
 };
}
function rocket(){
 const curve=t=>Math.exp(.105*t);
 openModal(header('02','Ракетка','Запусти полёт, следи за ростом множителя и фиксируй выплату до краша.')+
 betMarkup()+
 '<div class="rocket-hud"><div><span>ТЕКУЩИЙ МНОЖИТЕЛЬ</span><b id="rocketValue">1.00x</b></div><div class="rocket-payout"><span>ВОЗМОЖНАЯ ВЫПЛАТА</span><b id="rocketPayout">—</b></div></div>'+
 '<div class="rocket-stage" id="rocketStage"><div class="rocket-nebula"></div><div class="rocket-stars"></div><div class="rocket-moon"></div><div class="rocket-chart"><div class="rocket-chart-grid"></div><div class="rocket-chart-line" id="rocketChartLine"></div></div><div class="rocket-ship" id="rocketShip" role="img" aria-label="Ракета">🚀</div><div class="rocket-stage-label" id="rocketStageLabel">ГОТОВ К СТАРТУ</div></div>'+
 '<div class="rocket-readout"><span id="rocketState">ОЖИДАНИЕ</span><span id="rocketElapsed">00:00.0</span></div>'+
 '<button class="primary-btn wide rocket-cash" id="rocketCash" disabled>Забрать выигрыш · —</button>'+
 '<div class="rocket-hint" id="rocketHint">Коэффициент растёт непрерывно. Нажми «Забрать», чтобы зафиксировать текущую выплату.</div>');
 const start=$('startGame'),cash=$('rocketCash'),stage=$('rocketStage');
 start.onclick=()=>{
  const bet=takeBet();if(!bet)return;
  if(raf){cancelAnimationFrame(raf);raf=null}
  const crash=Number((1.05+Math.pow(Math.random(),1.7)*7.5).toFixed(2));
  const started=performance.now();
  activeRound={type:'rocket',bet,done:false,multiplier:1,crash};
  start.disabled=true;cash.disabled=false;
  stage.className='rocket-stage launching';
  $('rocketValue').textContent='1.00x';
  $('rocketPayout').textContent=money(bet)+' зв.';
  $('rocketState').textContent='РАКЕТА В ПОЛЁТЕ';
  $('rocketStageLabel').textContent='НАБИРАЕМ ВЫСОТУ';
  $('rocketElapsed').textContent='00:00.0';
  $('rocketHint').textContent='Не тяни до последнего: краш может произойти в любой момент.';
  $('rocketChartLine').style.clipPath='polygon(0 100%,0 100%,100% 100%)';
  $('rocketShip').style.setProperty('--flight-x','0px');
  $('rocketShip').style.setProperty('--flight-y','0px');
  const tick=now=>{
   if(!activeRound||activeRound.type!=='rocket'||activeRound.done)return;
   const t=Math.max(0,(now-started)/1000),m=curve(t);
   if(m>=crash){
    activeRound.multiplier=crash;activeRound.done=true;
    if(raf){cancelAnimationFrame(raf);raf=null}
    stage.classList.remove('launching');stage.classList.add('crashed');
    $('rocketValue').textContent='КРАШ · '+crash.toFixed(2)+'x';
    $('rocketPayout').textContent='0 зв.';
    $('rocketState').textContent='ПОЛЁТ ЗАВЕРШЁН';
    $('rocketStageLabel').textContent='СИГНАЛ ПОТЕРЯН';
    $('rocketElapsed').textContent=(t).toFixed(1)+' сек.';
    $('rocketShip').style.setProperty('--flight-x',Math.min(245,t*22)+'px');
    $('rocketShip').style.setProperty('--flight-y',Math.min(118,t*10)+'px');
    cash.disabled=true;start.disabled=false;
    $('rocketHint').textContent='В этом раунде ставка потеряна. Можно сразу запустить новый полёт.';
    settle(0,'Краш на '+crash.toFixed(2)+'x — ставка потеряна');
    return;
   }
   activeRound.multiplier=m;
   $('rocketValue').textContent=m.toFixed(2)+'x';
   $('rocketPayout').textContent=money(bet*m)+' зв.';
   cash.textContent='Забрать · '+money(bet*m)+' зв.';
   $('rocketElapsed').textContent=t.toFixed(1)+' сек.';
   $('rocketStageLabel').textContent=m<1.5?'НАБИРАЕМ ВЫСОТУ':m<2.5?'ВЫШЕ ОБЛАКОВ':'КОСМИЧЕСКАЯ ВЫСОТА';
   const progress=Math.min(.94,t/Math.max(1,Math.log(crash)/.105));
   $('rocketShip').style.setProperty('--flight-x',Math.min(245,progress*245)+'px');
   $('rocketShip').style.setProperty('--flight-y',Math.min(118,progress*118)+'px');
   stage.style.setProperty('--flight-progress',progress);
   const points=Array.from({length:9},(_,i)=>{
    const x=i/8,sec=t*x, y=100-Math.min(88,(curve(sec)-1)*30);
    return (x*100).toFixed(1)+'% '+y.toFixed(1)+'%';
   });
   $('rocketChartLine').style.clipPath='polygon(0 100%,'+points.join(',')+',100% 100%)';
   raf=requestAnimationFrame(tick);
  };
  cash.onclick=()=>{
   if(!activeRound||activeRound.type!=='rocket'||activeRound.done)return;
   const current=activeRound.multiplier;
   const payout=Math.floor(bet*current);
   activeRound.done=true;
   if(raf){cancelAnimationFrame(raf);raf=null}
   stage.classList.remove('launching');stage.classList.add('cashed');
   $('rocketState').textContent='ВЫПЛАТА ЗАФИКСИРОВАНА';
   $('rocketStageLabel').textContent='УСПЕШНАЯ ПОСАДКА';
   $('rocketHint').textContent='Ты остановил полёт на '+current.toFixed(2)+'x.';
   cash.disabled=true;start.disabled=false;
   settle(payout,'Зафиксировано '+current.toFixed(2)+'x');
  };
  raf=requestAnimationFrame(tick);
 };
}
function cow(){
 const multipliers=[1.25,1.6,2.1,2.8,3.8,5.2,7,9.5];
 openModal(header('03','Коровка','Прыгай по плиткам. Каждый шаг повышает коэффициент. Одна из плиток может проломиться — тогда Коровка упадёт.')+betMarkup()+
 '<div class="cow-field" id="cowField"><div class="cow-sky"></div><div class="cow-character" id="cowCharacter" role="img" aria-label="Мультяшная коровка"><i class="cow-horn left"></i><i class="cow-horn right"></i><i class="cow-ear left"></i><i class="cow-ear right"></i><i class="cow-eye left"></i><i class="cow-eye right"></i><i class="cow-muzzle"></i><i class="cow-spot"></i><i class="cow-leg one"></i><i class="cow-leg two"></i></div><div class="cow-tiles" id="cowTiles"></div></div>'+
 '<div class="cow-meter"><b id="cowMult">x1.00</b><span id="cowStatus">Готова к прыжку</span></div><div class="game-actions"><button class="primary-btn" id="cowStep" disabled>Прыгнуть</button><button class="secondary-btn" id="cowCash" disabled>Забрать</button></div>');
 $('startGame').onclick=()=>{
  const bet=takeBet();if(!bet)return;
  const tiles=multipliers.map((mult,i)=>({mult,broken:false,done:false,index:i}));
  const breakAt=Math.floor(Math.random()*tiles.length);
  tiles[breakAt].broken=true;
  activeRound={type:'cow',bet,step:0,tiles,breakAt};
  $('startGame').disabled=true;$('cowStep').disabled=false;$('cowCash').disabled=true;
  $('cowMult').textContent='x1.00';$('cowStatus').textContent='Выбери следующую плитку';
  $('cowCharacter').className='cow-character';$('cowCharacter').style.left='9%';
  $('cowTiles').innerHTML=tiles.map((t,i)=>'<div class="cow-tile" data-tile="'+i+'"><span>'+t.mult.toFixed(2)+'x</span><i></i></div>').join('');
  $('cowStep').onclick=()=>{
   if(!activeRound||activeRound.type!=='cow')return;
   const index=activeRound.step,tile=activeRound.tiles[index],el=$('cowTiles').children[index];
   if(!tile||!el)return;
   if(tile.broken){
    el.classList.add('broken');$('cowCharacter').classList.add('cow-fall');
    $('cowStatus').textContent='Плитка сломалась! Коровка упала';$('cowMult').textContent='ПРОВАЛ';
    $('cowStep').disabled=true;$('cowCash').disabled=true;$('startGame').disabled=false;
    settle(0,'Плитка проломилась — ставка потеряна');return;
   }
   tile.done=true;el.classList.add('passed');activeRound.step++;
   $('cowCharacter').style.left='calc(9% + '+(index*11.3)+'%)';
   $('cowCharacter').classList.remove('cow-hop');void $('cowCharacter').offsetWidth;$('cowCharacter').classList.add('cow-hop');
   $('cowMult').textContent='x'+tile.mult.toFixed(2);
   $('cowStatus').textContent='Плитка '+activeRound.step+' · выплата '+money(bet*tile.mult)+' зв.';
   $('cowCash').disabled=false;
   if(activeRound.step>=tiles.length){const win=bet*tile.mult;$('cowStep').disabled=true;$('cowCash').disabled=true;$('startGame').disabled=false;settle(win,'Коровка прошла все плитки!');}
  };
  $('cowCash').onclick=()=>{
   if(!activeRound||!activeRound.step)return;
   const win=bet*activeRound.tiles[activeRound.step-1].mult;
   $('cowStep').disabled=true;$('cowCash').disabled=true;$('startGame').disabled=false;
   $('cowStatus').textContent='Забрано '+money(win)+' зв.';settle(win);
  };
 };
}
function wheel(){openModal(header('05','Колесо','Восемь цветных секторов — каждый соответствует своему множителю.')+betMarkup()+'<div class="wheel-wrap"><div class="wheel-pointer"></div><div class="wheel" id="wheel"><div class="wheel-values">'+['0x','.5x','1x','1.2x','1.5x','2x','3x','5x'].map((v,i)=>'<span style="--i:'+i+'">'+v+'</span>').join('')+'</div></div></div><div class="modal-result" id="wheelResult">Удачи!</div><button class="primary-btn wide" id="spinWheel">Крутить колесо</button>');$('spinWheel').onclick=()=>{const bet=takeBet();if(!bet)return;activeRound={type:'wheel',bet};$('spinWheel').disabled=true;const vals=[0,.5,1,1.2,1.5,2,3,5],idx=Math.floor(Math.random()*vals.length),m=vals[idx],deg=1800+360-(idx*45+22.5)+Math.random()*8;$('wheel').style.transform='rotate('+deg+'deg)';gameTimer=setTimeout(()=>{if(!$('wheel').isConnected||!activeRound)return;$('wheelResult').textContent=m===0?'Пустой сектор':m.toFixed(2)+'x · '+money(bet*m)+' зв.';$('spinWheel').disabled=false;gameTimer=null;settle(bet*m,m===0?'Пустой сектор':'Колесо принесло '+money(bet*m)+' зв.')},3100)}}
function coin(){openModal(header('06','Монетка','Подбрось российскую монету номиналом 1 рубль. Выбери сторону и угадай результат.')+betMarkup()+'<div class="game-actions"><button class="secondary-btn" id="heads">Орёл</button><button class="secondary-btn" id="tails">Решка</button></div><div class="coin-wrap"><div class="coin" id="coin" role="img" aria-label="Российская монета один рубль"><span class="coin-face coin-front"><img alt="Сторона монеты с номиналом один рубль" src="data:image/webp;base64,UklGRnQEAABXRUJQVlA4IGgEAADQGACdASpgAGAAPwF2r1QrJyOjKBVbQWAgCWkA1q3EccPdXLo/pNb60eqBfer/YJosbZKQ5QulPzk5b8K+XqTsX8zITrrSjfGCWy35IV2txUnbTq0ZjUFI2ico86UTimTwB3e4IdfUMeWzgubaSZiSVcrSjG3ojhErgF8nNkd+PV/zUsRBmcuHMfRYbYT08IR2OPdaL7pCxTSCsDMmwEkspn18DuN7nBH7TM7SuCssPox7RyARfSQ73r7cZlyecH7IcDPbmY230RyKJtEKVEAA/vWrhoE2AK3bn7Ve3g6hjjmE6uDeXPOEdeY3x6dph5SDHUfNwxYieMeWCC9V/hUdMxDw3XZzF33EQEeaqMluJQOKSIGffsjMOPMi6zwSaoy3qTkwiPcxdBHe8mZ83sziLxtYHYNzec11dCMTC6eNxtCm/J7FxsQ4A/DjLXFWzjjaK/ezL+fct+Jq7JXKf1M/Gr80OPVywEicf8zuPWAR9isc5E1FlyCntl/Vg2rcaB8Jx2utHNgP5IWO1j2PbKW/kcA3GFlGECuXQehq+saMaJqCA3zSR/mz2NFUSXTCyl92YqK0fyenlilDytnvIUpYs8E00n00rafBJRnpReYltHk0OwJRgABYANtxUS0LExqhEmhva8BoVga53ZA7wQKD9alEeyRs7s5NkKCQT/5egOV+Ft2qfpYitmamYFh+7Ox4d7c1xN5n6dNzoZFrc6WDfw327z+G+J3C+N0HwcjrrdQS6N1e81IPeHFSig6qn9GgmLQ2rAV1d90bMx8YX5MbZft1meARQcMndsmdHjedSGK45owxS2exd7Q9R5+HqhXc03sRJdfzWENGRP43UdeflcN0hA4IDcu6o3jCM9pWe8ORggDvBepRHzKhYH2P5TvUxJ+yIjd2QJv5/OUI561icMBOu7nTo4tGlw/hMMk6xxQTAUV5UxCprnwztzDJBI2uHnUuEFnckxFaSdNI9ApVgjssP5vLCwfyIy/oTIcwPT2TwowO6M1bauNxG0v4rsjnp+A1L6oDtUO7miHGDPCwedAf/gFwI2fPSe7FRKhGOfNNId2wbFJ9V5JssHUl7jMR97EykvCm7IK3Zj5Hnkk7xR4ARqsZg7Vo1zvJ0doi2OZJ9ZB3+Zn/RyF3+8xLpb9/sYrH15QnsF8r4GBMEoAg0YNpTd2IfcchNNH1y+6JKdbY1Mj/0P6L7MKun0iSfcdDURSTJDKseh9Rk1GnkA3dIyuZ5pWn6ImBfPJJApLQeOt5L5JVwABeFjjYPgXQPZEW0j1oDIo6kvjgMO/gqBOwnmGZ7HHipyp9FjNLnkdQXIes0dySKLLRc81o3iUz3fOsP02nqCJJaGS0c4M5b3ocSkZNEohmG8kxagsf82adaiKvAdM/90cIWrg4ZZmUZO7qotxqwAtnvhbIG/DKTX1TAhmgyRVEwutCoPZsqvrgitoqCXaHhGyxnqpqGMPKxbKRxgF8xOSoclRVDP727u5339tT8VIAAAA="></span><span class="coin-face coin-back"><img alt="Сторона монеты с гербом России" src="data:image/webp;base64,UklGRjgFAABXRUJQVlA4ICwFAADQGQCdASpgAGAAPv1op06rJiMiMdc8+WAfiWkA0971thC1oOfuYE1BXk3wag7G0/qff3fACbeRdf6CX3wtoZdD86++NO+cPyHlZ1e1W8u9mJeSUkjBAnHQ+zqZhWQBV6gdxmw6Db+NjH5ZkydsdHTBLl5DF+lRdwvSH2K1GQuSVDoCOvNmyd8gzX36ugXeS5lZOuYoMY6dGM+BAPO/d0VCbKXHq469n56PNOYT11pR1F3/CvlYxmkyABUziS3ss9QpeQOn2636EpikfKbnnaSfb0zHJWUYAAD++jCUqVxox3B5I57zaHM1mkKsDoXMNIPOpYM0k3M4rJEQ3IuO+HskZg9ECcD4W4oPqqi/8lZSiyn5UXppH2UHBp2g17OZj/qB/0w9za32sJfxSxxKEPb0oXk1zPM6kR143uCeJM25SpURmaui7ydz0Lo3TfEKMq+lbsQQr70dGt/m3pey29Gp8X4zXTELMaep80Kw0EhBhELhuQNMbsfUJfX74VHfjAYkkbCTWr0Keu8RtY/LPVZbV2FXdmNvDwrb1c3kjPBRF637W18lBC1iCL3a1sWBuOZ7bybpqSWvteFatIhHDn+OMJ6mpXS2QiJRWnVxcnOgfvTXiXVgX32IJpOp5Vi3j+zsNe8226khe13KT3pM7mipVAh1/XpNc98ViYRBjBQaDMP9CnB5Yf7Hh6Tdw0dbNExYsQti8dg5Szw+Y2dQgLzhcF91Jbm7zXvgdvRI3owjnTqgFQxAkMoKjMkxlHMZJJdVviX2OwZsndyK98+ZpORhoayw2EBaStg/4Kz2FSwN1cFO1fTpUWnpYES2PdUrqiw3jMa2JmdGwmtSZfYzkqAL/XXY1dNMWirRWKS6UZovcSh5ofktrrL8t0pDsTq7Le+1fhpFvoJucuW3DaOCLqHJYTPVc298est2nPDgbCnYzVpZn3xvwd6Hdo9opAjnmtNFGeMEa3bMo5F4lZFkn2ewOlFkHO91AyzXbpSvTj76MdNwTATC6vmFv2PTPtf0p+rXH3WyNS77y4OFd17OlWihCiNZdQ4f5gHp7EgnkKjEJ2wuWi/bH2379SoptHUM3wCCkMXE1MT6LgNNcHs6sevmcn9L+ulkdQss9N8PF6OlGqCs7kjAqXiihql9RlZcxD+PPQZ9YCwi5ZtwnXYYLdUQQLXpxN/v3PLgV+/O+a7eY80hLTup66a2Dnl2sdqoWObVQEyRgXSH4q9Wna2Hvz7g4X4VFQMblGPl9wJXCTQM6u/d+zT6MEk/KuFcFer9Qfpg2MzuMRMtZGgfwra1/CJoTXkpH7VbBmOhVmB2ENuVq1b/XzNld/jZOUjUUG6xnUDF5110mr3dpQhgc3m0EusyjY6W42FkuOpW8SIYJ9vdUfnYCNZD1+Pw/Yk7xiQkceQZwaZc7XQO5Z6HpcBY0R2473yuvBD5ITLchahJNicbj3DImbyh1nJiSrCmfB1d/hT4ocsX2R+T471hzpiTAVJEX2hlUI9OGjHfnoKqlVeWd3au9T9pUBuV7AZ76V1w5IgS0UbaRMU9z6Is0sAduJ73BR46DrK2XKILTIJa3//dAY+6hBazrWAlDXLiVIFodCDjF8LtUMxggg6qSsfmkBsvWcfKzFYG7IaHTl0gB6pGzuy96ry7AME7wmxTyTmygenokUlfKe9kSIld1UoCsCaIvZ1CCUinAOMrj6hlNj9DxFGiETk6cemdlp6V0ZX+fkqaEXx8/tuMb5iUMcScZeUriSKoJAexUaBpAAAA"></span></div></div><div class="modal-result" id="coinResult">Выбери сторону</div>');const play=choice=>{const bet=takeBet();if(!bet)return;activeRound={type:'coin',bet};$('heads').disabled=$('tails').disabled=true;$('coin').classList.remove('flip','is-heads','is-tails');void $('coin').offsetWidth;$('coin').classList.add('flip');const result=Math.random()<.5?'heads':'tails';gameTimer=setTimeout(()=>{if(!$('coin').isConnected||!activeRound)return;const win=result===choice?bet*1.9:0;$('coin').classList.toggle('is-heads',result==='heads');$('coin').classList.toggle('is-tails',result==='tails');$('coin').setAttribute('aria-label',result==='heads'?'Орёл':'Решка');$('coinResult').textContent=(result==='heads'?'ОРЁЛ':'РЕШКА')+(win?' · +'+money(win)+' зв.':' · мимо');$('heads').disabled=$('tails').disabled=false;gameTimer=null;settle(win,win?'Угадал сторону!':'Не совпало — попробуй ещё')},1050)};$('heads').onclick=()=>play('heads');$('tails').onclick=()=>play('tails')}
function blackjack(){
 openModal(header('08','Блэкджек','Классический стол 21: дилер держит закрытую карту, можно добрать, остановиться или удвоить ставку.')+betMarkup()+
 '<div class="bj-status"><span id="bjMessage">СТОЛ ОЖИДАЕТ ИГРОКА</span><b>BLACKJACK PAYS 3:2</b></div>'+
 '<div class="blackjack-table"><div class="table-label">ДИЛЕР</div><div class="cards-row" id="dealerCards"></div><div class="table-score" id="dealerScore">—</div><div class="bj-divider"><span>VS</span></div><div class="table-label">ТВОИ КАРТЫ</div><div class="cards-row" id="playerCards"></div><div class="table-score" id="playerScore">—</div><div class="bj-total" id="bjTotal">ТВОЙ ХОД</div></div>'+
 '<div class="bj-actions"><button class="primary-btn" id="hit" disabled>Ещё карту</button><button class="secondary-btn" id="stand" disabled>Хватит</button><button class="secondary-btn" id="double" disabled>Удвоить</button></div>');
 $('startGame').onclick=()=>{
  const bet=takeBet();if(!bet)return;
  blackjackDeck=[];
  activeRound={type:'blackjack',bet,player:[drawCard(),drawCard()],dealer:[drawCard(),drawCard()],done:false};
  $('startGame').disabled=true;$('hit').disabled=$('stand').disabled=false;$('double').disabled=false;
  $('bjMessage').textContent='РАУНД НАЧАЛСЯ';$('bjTotal').textContent='ТВОЙ ХОД';
  drawHands(false);
  const playerNatural=score(activeRound.player)===21,dealerNatural=score(activeRound.dealer)===21;
  if(playerNatural||dealerNatural){finishBJ(false);return}
  $('hit').onclick=()=>{
   if(!activeRound||activeRound.type!=='blackjack'||activeRound.done)return;
   activeRound.player.push(drawCard());drawHands(false);
   const total=score(activeRound.player);$('bjTotal').textContent='СУММА: '+total;
   if(total>=21)finishBJ(false);
  };
  $('stand').onclick=()=>finishBJ(true);
  $('double').onclick=()=>{
   if(!activeRound||activeRound.type!=='blackjack'||activeRound.done)return;
   if(state.balance<activeRound.bet){toast('Недостаточно звёзд для удвоения');return}
   state.balance-=activeRound.bet;activeRound.bet*=2;save();
   activeRound.player.push(drawCard());drawHands(false);$('double').disabled=true;$('hit').disabled=$('stand').disabled=true;
   finishBJ(true);
  };
 };
}
function drawCard(){if(!blackjackDeck.length){const suits=['S','H','D','C'],ranks=[['2',2],['3',3],['4',4],['5',5],['6',6],['7',7],['8',8],['9',9],['10',10],['J',10],['Q',10],['K',10],['A',11]];blackjackDeck=suits.flatMap(suit=>ranks.map(([rank,value])=>({suit,rank,value})));for(let i=blackjackDeck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[blackjackDeck[i],blackjackDeck[j]]=[blackjackDeck[j],blackjackDeck[i]]}}return blackjackDeck.pop()}
function score(cards){let s=cards.reduce((a,b)=>a+b.value,0),aces=cards.filter(x=>x.value===11).length;while(s>21&&aces){s-=10;aces--}return s}
function cardRow(cards,hideHole=false){return cards.map((c,i)=>hideHole&&i===1?'<div class="playing-card face-down" aria-label="Закрытая карта дилера"><span>DoDEP</span></div>':'<div class="playing-card '+('HD'.includes(c.suit)?'red':'')+'"><b>'+c.rank+'</b><small>'+({S:'♠',H:'♥',D:'♦',C:'♣'}[c.suit]||c.suit)+'</small><i>'+({S:'♠',H:'♥',D:'♦',C:'♣'}[c.suit]||c.suit)+'</i></div>').join('')}
function drawHands(reveal){const r=activeRound;if(!r)return;$('playerCards').innerHTML=cardRow(r.player);$('playerScore').textContent=score(r.player);$('dealerCards').innerHTML=cardRow(r.dealer,!reveal);$('dealerScore').textContent=reveal?score(r.dealer):'Открытая карта: '+r.dealer[0].rank}
function finishBJ(stand){if(!activeRound||activeRound.type!=='blackjack'||activeRound.done)return;const r=activeRound;if(stand&&score(r.player)<=21){while(score(r.dealer)<17)r.dealer.push(drawCard())}const p=score(r.player),d=score(r.dealer),natural=r.player.length===2&&p===21,dealerNatural=r.dealer.length===2&&d===21,win=p>21?0:natural&&dealerNatural?r.bet:natural?Math.floor(r.bet*2.5):dealerNatural?0:d>21||p>d?r.bet*2:p===d?r.bet:0;r.done=true;drawHands(true);$('hit').disabled=$('stand').disabled=$('double').disabled=true;$('startGame').disabled=false;const msg=p>21?'Перебор':natural&&!dealerNatural?'Блэкджек! Выплата 3:2':dealerNatural&&natural?'У дилера тоже блэкджек — ничья':d>21||p>d?'Ты выиграл!':p===d?'Ничья':'Дилер сильнее';$('bjMessage').textContent=msg.toUpperCase();$('bjTotal').textContent='ТВОЯ СУММА: '+p+' · ДИЛЕР: '+d;$('playerScore').textContent=p;settle(win,msg+(win?' · +'+money(win)+' зв.':''))}
function openGame(id){const g=games.find(x=>x.id===id);if(!g)return;if(g.status==='development'){toast('Коровка закрыта на доработку');return}startGame(id)}
document.addEventListener('click',e=>{const preset=e.target.closest('[data-bet]');if(preset){const input=$('bet');if(input)input.value=preset.dataset.bet==='max'?Math.min(500,state.balance):preset.dataset.bet;return}const p=e.target.closest('[data-page]');if(p){navigate(p.dataset.page);return}const g=e.target.closest('[data-game]');if(g){openGame(g.dataset.game);return}const f=e.target.closest('[data-filter]');if(f){document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===f));renderGames(f.dataset.filter);return}});
$('modalClose').onclick=closeModal;$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
$('dailyBonus').onclick=()=>{if(state.bonus)return toast('Бонус уже получен');state.bonus=true;state.balance+=100;save();$('dailyBonus').disabled=true;$('dailyBonus').textContent='Бонус получен ✓';toast('+100 демо-звёзд')};
$('balanceButton').onclick=()=>toast('Это виртуальный демо-баланс');
$('resetDemo').onclick=()=>{if(!confirm('Сбросить демо-прогресс?'))return;state={balance:1000,bonus:false,rounds:0,history:[]};save();$('dailyBonus').disabled=false;$('dailyBonus').textContent='Получить +100';toast('Прогресс сброшен')};
document.body.insertAdjacentHTML('beforeend','<div id="dodep-outcome" aria-live="assertive"></div>');renderGames();renderStats();if(state.bonus){$('dailyBonus').disabled=true;$('dailyBonus').textContent='Бонус получен ✓'}
