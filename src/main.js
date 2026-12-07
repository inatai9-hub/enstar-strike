import './style.css';
import { defaults, areas, gainExp, rollItem, rollGuaranteedItem } from './game.js';
import { getConnectionStatus, isOnlineConfigured, sendMagicLink } from './backend.js';

const STORAGE_KEY = 'enstar_strike_v03';
let state;
try { state = { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'), stats: { ...defaults.stats, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').stats || {}) } }; }
catch { state = structuredClone(defaults); }
let currentEnemy = null;
let player = { x: 150, y: 220, moving: false };
let keys = new Set();
let touchDir = null;
let battleBusy = false;
const canvas = document.querySelector('#world-canvas');
const ctx = canvas.getContext('2d');
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); render(); }
function toast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2200); }
function showView(name) { $$('.view').forEach(v => v.classList.toggle('active', v.id === `view-${name}`)); $$('.nav-button').forEach(b => b.classList.toggle('active', b.dataset.view === name)); window.scrollTo({ top: 0, behavior: 'smooth' }); }
$$('[data-view]').forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));

function render() {
  $('#home-level').textContent = state.level;
  $('#home-hp').textContent = `${state.hp} / ${state.maxHp}`;
  $('#home-mp').textContent = `${state.mp} / ${state.maxMp}`;
  $('#home-gold').textContent = `${state.gold} G`;
  $('#character-name').textContent = state.name;
  $('#character-job').textContent = state.job;
  $('#character-level').textContent = `LEVEL ${state.level}`;
  $('#name-input').value = state.name;
  $('#job-input').value = state.job;
  $('#quest-progress').style.width = `${Math.min(100, state.kills * 100)}%`;
  $('#quest-count').textContent = `${Math.min(1, state.kills)} / 1`;
  $('#stat-list').innerHTML = Object.entries({ HP: `${state.hp}/${state.maxHp}`, MP: `${state.mp}/${state.maxMp}`, ATK: state.stats.atk, DEF: state.stats.def, '魔攻': state.stats.matk, '魔防': state.stats.mdef, 速度: state.stats.speed, 命中: state.stats.accuracy, 回避: state.stats.evasion }).map(([k,v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join('');
  $('#inventory-count').textContent = `${state.inventory.reduce((a,x)=>a+x.amount,0)} / 100`;
  $('#inventory-list').innerHTML = state.inventory.length ? state.inventory.map(item => `<div class="inventory-item"><span>${item.emoji || '✦'} ${escapeHtml(item.name)}</span><b>${item.amount}</b><small class="rarity-${item.rarity.toLowerCase()}">${item.rarity}</small></div>`).join('') : '<p class="subtle">まだアイテムを持っていません。</p>';
  $('#free-pull').disabled = state.freeGachaUsed;
  $('#free-pull').textContent = state.freeGachaUsed ? '無料10連 使用済み' : '実装記念・無料10連';
  const area = areas[state.currentArea];
  $('#area-label').textContent = area.name; $('#hud-area').textContent = area.name;
  $$('.area-card').forEach(b => b.classList.toggle('selected', b.dataset.area === state.currentArea));
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

$('#save-character').addEventListener('click', () => {
  const name = $('#name-input').value.trim();
  if (!name) return toast('冒険者名を入力してね');
  state.name = name; state.job = $('#job-input').value; save(); toast('キャラクター設定を保存した！');
});

$$('.area-card').forEach(card => card.addEventListener('click', () => {
  state.currentArea = card.dataset.area; player = { x: 110, y: 210, moving: false }; save(); toast(`${areas[state.currentArea].name}へ移動した！`);
}));

window.addEventListener('keydown', e => { if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault(); keys.add(e.key.toLowerCase()); });
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
$$('[data-dir]').forEach(b => {
  const start = e => { e.preventDefault(); touchDir = b.dataset.dir; };
  const stop = () => { if (touchDir === b.dataset.dir) touchDir = null; };
  b.addEventListener('pointerdown', start); b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop); b.addEventListener('pointercancel', stop);
});

function drawWorld() {
  const area = areas[state.currentArea];
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0,0,w,h); ctx.fillStyle = area.ground; ctx.fillRect(0,0,w,h);
  ctx.globalAlpha = .12; ctx.strokeStyle = '#e8f0d8'; ctx.lineWidth = 1;
  for(let x=0;x<w;x+=36){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
  for(let y=0;y<h;y+=36){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  ctx.globalAlpha = 1;
  for(let i=0;i<17;i++){
    const x=(i*137+53)%w, y=(i*83+37)%h;
    ctx.fillStyle = area.accent; ctx.globalAlpha=.55;
    if(area.decor==='forest'){ctx.beginPath();ctx.moveTo(x,y-16);ctx.lineTo(x-13,y+10);ctx.lineTo(x+13,y+10);ctx.closePath();ctx.fill();ctx.fillRect(x-3,y+8,6,10);}
    else if(area.decor==='cave'){ctx.beginPath();ctx.moveTo(x-12,y+10);ctx.lineTo(x-5,y-15);ctx.lineTo(x+4,y-22);ctx.lineTo(x+13,y+10);ctx.closePath();ctx.fill();}
    else if(area.decor==='desert'){ctx.beginPath();ctx.ellipse(x,y,24,8,0,Math.PI,Math.PI*2);ctx.fill();}
    else {ctx.fillRect(x-10,y-10,20,20);ctx.fillRect(x-4,y-22,8,12);}
    ctx.globalAlpha=1;
  }
  const enemyX=510, enemyY=220;
  ctx.font='38px system-ui';ctx.textAlign='center';ctx.fillText(area.enemy.emoji,enemyX,enemyY+12);
  ctx.fillStyle='#fff';ctx.font='12px system-ui';ctx.fillText(area.enemy.name,enemyX,enemyY+34);
  ctx.fillStyle='#142035';ctx.fillRect(enemyX-28,enemyY+40,56,5);ctx.fillStyle='#f07878';ctx.fillRect(enemyX-28,enemyY+40,56,5);
  ctx.font='30px system-ui';ctx.fillText('🧙',player.x,player.y+10);
  ctx.fillStyle='#fff';ctx.font='12px system-ui';ctx.fillText(state.name,player.x,player.y+31);
  const dx=enemyX-player.x,dy=enemyY-player.y;
  if(Math.hypot(dx,dy)<48 && !currentEnemy) startBattle();
}
function updateWorld() {
  const speed=2.8; let dx=0,dy=0;
  if(keys.has('w')||keys.has('arrowup')||touchDir==='up')dy-=1;
  if(keys.has('s')||keys.has('arrowdown')||touchDir==='down')dy+=1;
  if(keys.has('a')||keys.has('arrowleft')||touchDir==='left')dx-=1;
  if(keys.has('d')||keys.has('arrowright')||touchDir==='right')dx+=1;
  if(dx||dy){const len=Math.hypot(dx,dy);player.x=Math.max(24,Math.min(canvas.width-24,player.x+dx/len*speed));player.y=Math.max(35,Math.min(canvas.height-35,player.y+dy/len*speed));}
  drawWorld(); requestAnimationFrame(updateWorld);
}

function startBattle() {
  if(currentEnemy) return;
  currentEnemy = { ...areas[state.currentArea].enemy, maxHp: areas[state.currentArea].enemy.hp };
  $('#enemy-art').textContent=currentEnemy.emoji; $('#enemy-name').textContent=currentEnemy.name;
  $('#battle-log').textContent=`${currentEnemy.name}が立ちはだかった！`;
  updateEnemyBar(); $('#battle-modal').classList.remove('hidden');
}
function updateEnemyBar(){if(!currentEnemy)return;$('#enemy-health-bar').style.width=`${Math.max(0,currentEnemy.hp/currentEnemy.maxHp*100)}%`;$('#enemy-health-text').textContent=`${Math.max(0,currentEnemy.hp)} / ${currentEnemy.maxHp} HP`;}
function enemyTurn(){if(!currentEnemy)return;const damage=Math.max(1,currentEnemy.atk-Math.floor(state.stats.def*.35));state.hp=Math.max(0,state.hp-damage);$('#battle-log').textContent=`${currentEnemy.name}の攻撃！ ${damage}ダメージを受けた。`;if(state.hp<=0){state.hp=1;$('#battle-log').textContent+=' デモ版では町に戻る処理の代わりにHP1で踏みとどまった。';}save();}
function playerAction(kind){if(!currentEnemy||battleBusy)return;battleBusy=true;
  if(kind==='skill'&&state.mp<10){toast('MPが足りない！');battleBusy=false;return;}
  if(kind==='item'){
    const potion=state.inventory.find(x=>x.name==='回復薬'&&x.amount>0);
    if(!potion){toast('回復薬を持っていない！');battleBusy=false;return;}
    potion.amount--;state.hp=Math.min(state.maxHp,state.hp+45);$('#battle-log').textContent='回復薬を使った。HPが回復！';
  } else if(kind==='run'){
    currentEnemy=null;$('#battle-modal').classList.add('hidden');toast('戦闘から離脱した');battleBusy=false;return;
  } else {
    if(kind==='skill')state.mp-=10;
    const damage=kind==='skill'?Math.max(1,state.stats.matk*2+10):Math.max(1,state.stats.atk+Math.floor(Math.random()*7));
    currentEnemy.hp=Math.max(0,currentEnemy.hp-damage);$('#battle-log').textContent=`${state.name}の${kind==='skill'?'スキル':'攻撃'}！ ${damage}ダメージ！`;updateEnemyBar();
  }
  if(currentEnemy&&currentEnemy.hp<=0){const defeated=currentEnemy;currentEnemy=null;state.kills++;state.gold+=defeated.gold;const ups=gainExp(state,defeated.exp);$('#battle-log').textContent=`${defeated.name}を討伐！ ${defeated.gold}G・EXP ${defeated.exp}を獲得。${ups?` LEVEL UP ×${ups}!`:''}`;save();setTimeout(()=>{$('#battle-modal').classList.add('hidden');battleBusy=false;toast('討伐成功！');},850);return;}
  enemyTurn();setTimeout(()=>battleBusy=false,250);
}
$('#battle-attack').addEventListener('click',()=>playerAction('attack'));
$('#battle-skill').addEventListener('click',()=>playerAction('skill'));
$('#battle-item').addEventListener('click',()=>playerAction('item'));
$('#battle-run').addEventListener('click',()=>playerAction('run'));
$('#battle-close').addEventListener('click',()=>{if(currentEnemy){toast('戦闘中は撤退を選んでね');return;}$('#battle-modal').classList.add('hidden');});

function addItem(item){const existing=state.inventory.find(x=>x.name===item.name&&x.rarity===item.rarity);if(existing)existing.amount+=item.amount;else state.inventory.push(item);}
let activeGachaResults = []; let revealIndex = 0;
function showGachaReveal(){const item=activeGachaResults[revealIndex];$('#reveal-index').textContent=`${revealIndex+1} / ${activeGachaResults.length}`;$('#reveal-rarity').textContent=item.rarity;$('#reveal-rarity').className=`rarity-${item.rarity.toLowerCase()}`;$('#reveal-name').textContent=item.name;$('#reveal-kind').textContent=`${item.kind} ×${item.amount}`;$('#reveal-card').className=`reveal-card rarity-border-${item.rarity.toLowerCase()}`;$('#reveal-card').animate([{transform:'scale(.94)',opacity:.55},{transform:'scale(1)',opacity:1}],{duration:280,easing:'ease-out'});$('#reveal-next').textContent=revealIndex===activeGachaResults.length-1?'結果一覧へ':'次へ';}
function showGachaSummary(){ $('#gacha-reveal').classList.add('hidden'); $('#gacha-summary').classList.remove('hidden'); $('#gacha-results').innerHTML=activeGachaResults.map(item=>`<div class="result-item rarity-border-${item.rarity.toLowerCase()}"><b class="rarity-${item.rarity.toLowerCase()}">${item.rarity}</b><span>${escapeHtml(item.name)}</span><small>${item.kind} ×${item.amount}</small></div>`).join(''); }
function openGacha(items){activeGachaResults=items;revealIndex=0;$('#gacha-reveal').classList.remove('hidden');$('#gacha-summary').classList.add('hidden');$('#gacha-modal').classList.remove('hidden');showGachaReveal();}
function drawGacha(isFree){if(isFree&&state.freeGachaUsed)return;if(!isFree&&state.gold<100){toast('ゴールドが足りない！');return;}if(!isFree)state.gold-=100;else state.freeGachaUsed=true;
  const results=[];const count=isFree?10:1;
  for(let i=0;i<count;i++){const item=(isFree&&i===9)?rollGuaranteedItem():rollItem();results.push(item);addItem(item);}
  save();openGacha(results);
}
$('#free-pull').addEventListener('click',()=>drawGacha(true));$('#single-pull').addEventListener('click',()=>drawGacha(false));$('#reveal-next').addEventListener('click',()=>{if(revealIndex<activeGachaResults.length-1){revealIndex++;showGachaReveal();}else showGachaSummary();});$('#reveal-skip').addEventListener('click',showGachaSummary);$('#gacha-result-close').addEventListener('click',()=>$('#gacha-modal').classList.add('hidden'));

$('#auth-button').addEventListener('click',async()=>{
  if(!isOnlineConfigured){toast('オンライン接続にはSupabaseのURLと公開キーが必要です');return;}
  const email=prompt('ログイン用メールアドレスを入力してください');if(!email)return;
  try{await sendMagicLink(email);toast('ログインリンクをメールに送信しました');}catch(e){toast(e.message||'ログインに失敗しました');}
});
async function updateConnection(){const status=await getConnectionStatus();$('#connection-state').textContent=`● ${status.label}`;$('#connection-state').classList.toggle('online',status.online);}
function updateClock(){const now=new Date();$('#world-time').textContent=now.toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'});}
render();updateConnection();updateClock();setInterval(updateClock,30000);requestAnimationFrame(updateWorld);
