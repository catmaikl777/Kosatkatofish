const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('index.html', 'utf8');
const src = fs.readFileSync('boss.js', 'utf8');
const inline = html.match(/<script>\s*('use strict';[\s\S]*?)<\/script>/)[1];
new vm.Script(inline);
new vm.Script(src);
function extract(name) {
  const start = inline.indexOf('function ' + name + '(');
  assert(start >= 0);
  const brace = inline.indexOf('{', start);
  let level = 1, pos = brace + 1;
  while (level && pos < inline.length) {
    if (inline[pos] === '{') level++;
    if (inline[pos] === '}') level--;
    pos++;
  }
  return inline.slice(start, pos);
}
const sandbox = { assert, console, Math };
vm.createContext(sandbox);
vm.runInContext(`
let platforms=[], saws=[], lasers=[], fishes=[], hearts=[], winds=[], bonuses=[], particles=[], waves=[];
let trial={active:true,rowsLeft:2,nextY:500}, score=0,bestY=1,camBottom=480,camPrev=0,viewCam=0;
let viewH=19.5,cat={x:0,y:501,vx:0,vy:0},catPrevX=0,catPrevY=0,invuln=0;
let banner={t:0},genY=0,state='playing',lives=3,starT=0,rocketT=0;
let generated=0,damage=0;
const SHAFT_HALF=5,COL={blue:'blue'},GRAVITY=26;
function initTail(){} function showBanner(){} function sfxTrial(){} function bounceFx(){}
function generateUpTo(){generated++;} function addWave(){} function spawnBurst(){}
function triggerShake(){} function sfxHeart(){} function sfxAlert(){} function sfxLaser(){}
function sfxBonus(){} function sfxHit(){} function sfxBounce(){}
function hitHazard(){damage++;lives--;invuln=1.5;}
`, sandbox);
vm.runInContext(src + '\n' + extract('fixedUpdate'), sandbox);
// Use the actual fixedUpdate gate with unrelated visual/physics effects disabled.
vm.runInContext(`
let gameTime=0,runTime=0,impulseBuf=0,bufPower=0,flashT=0,x2T=0,magnetT=0;
let shakeT=0,edgeFlashT=0,comboPopT=0,skinFxT=0,trailT=0;
const SKINS={},profile={skin:'black'},QUALITY=[{trail:false}],qualityLevel=0;
function simulateCat() { if(boss) containBossPlayer(); }
function updateEntities(){} function updateParticles(){} function updateTail(){}
function updateCamera(){} function cullAndPrune(){} function checkPickups(){}
function checkSawCollision(){} function checkLaserCollision(){} function fallDeath(){}
// Сохраняем текущую игровую настройку интервала; пороги проверяем относительно неё.
const interval = BOSS_INTERVAL;
cat.y=interval+.99; fixedUpdate(1/120); assert.equal(boss,null);
cat.y=interval+1; fixedUpdate(1/120); assert.equal(boss.hp,5); assert.equal(score,interval);
assert.equal(nextBossScore,interval*2);
for(const a of [platforms,saws,lasers,fishes,hearts,winds,bonuses]) assert.equal(a.length,0);
const frozenY=bestY, frozenCam=camBottom;
cat.y=camBottom-10; containBossPlayer(); assert.equal(cat.vy>=13,true);
cat.y=camBottom+viewH; containBossPlayer(); assert.equal(cat.y<=camBottom+viewH*.62,true);
let frozenT=boss.t;state='paused';fixedUpdate(.5);assert.equal(boss.t,frozenT);state='playing';
invuln=0;boss.attackT=999;boss.bombT=999;
boss.shots.push({x:cat.x,y:cat.y,vy:0,r:.28,bomb:false});updateBoss(1/120);
assert.equal(damage,1);assert.equal(lives,2);
boss.shots.push({x:cat.x,y:cat.y,vy:0,r:.28,bomb:false});updateBoss(1/120);assert.equal(damage,1);
boss.attackT=0;updateBoss(1/120);assert(boss.warning);updateBoss(.86);
assert.equal(boss.shots.filter(p=>!p.bomb).length,3);boss.shots=[];
boss.bombT=0;updateBoss(1/120);assert(boss.shots.some(p=>p.bomb));boss.shots=[];
for(let hit=1;hit<=5;hit++) {
  boss.attackT=999;boss.bombT=999;
  boss.shots.push({x:cat.x,y:cat.y,vy:0,r:.48,bomb:true,returned:false});
  updateBoss(1/120);assert(boss.shots.at(-1).returned);
  for(let j=0;j<240&&boss&&boss.hp===6-hit;j++) updateBoss(1/120);
  if(hit<5) assert.equal(boss.hp,5-hit);
}
assert.equal(boss,null);assert(platforms.length>=4);assert.equal(lives,2);
assert.equal(bestY,frozenY);assert.equal(camBottom,frozenCam);
cat.y=interval+2;fixedUpdate(1/120);assert.equal(boss,null);
cat.y=interval*2+1;fixedUpdate(1/120);assert.equal(boss.hp,5);assert.equal(score,interval*2);
resetBoss();assert.equal(boss,null);assert.equal(nextBossScore,interval);
`, sandbox);
assert(html.includes('if (boss) containBossPlayer();'));
assert(html.includes('<script src="boss.js"></script>'));
assert(fs.readFileSync('sw.js','utf8').includes("'./boss.js'"));
console.log('PASS: syntax, configured interval gates, empty arena, boundaries, pause, attacks, damage protection, bomb reflection, 5 HP, safe exit, restart, offline asset');
// Local-only preview: no permanent debug controls in the game.
const controls = `<script>
const testPanel=document.createElement('div');testPanel.style='position:fixed;bottom:70px;left:8px;z-index:100;background:black;padding:8px';
testPanel.innerHTML='<style>#testArena,#testBomb{min-height:44px;padding:8px}</style><button id="testArena">Арена 500 м</button> <button id="testBomb">Отбить бомбу</button><output id="testStatus"></output>';
document.body.appendChild(testPanel);
document.getElementById('testArena').onclick=()=>{state='playing';startBoss();invuln=999;boss.attackT=boss.bombT=999;state='paused';document.getElementById('testStatus').textContent='Босс: '+boss.hp+'/5';};
document.getElementById('testBomb').onclick=()=>{if(!boss)return;state='playing';boss.shots.push({x:cat.x,y:cat.y,vy:0,r:.48,bomb:true,returned:false});updateBoss(STEP);for(let i=0;i<240&&boss&&boss.shots.some(p=>p.returned);i++)updateBoss(STEP);state='paused';document.getElementById('testStatus').textContent=boss?'Босс: '+boss.hp+'/5':'Победа: платформы восстановлены';};
<\/script>`;
fs.writeFileSync('.sharrowkin/boss-preview.html',html.replace('<head>','<head><base href="/">').replace('</body>',controls+'</body>'));
