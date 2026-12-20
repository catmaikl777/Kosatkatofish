'use strict';

// Отдельная арена; её координаты привязаны к камере, поэтому работают и после поворота экрана.
const BOSS_INTERVAL = 500;
let nextBossScore = BOSS_INTERVAL;
let boss = null;

function resetBoss() {
  boss = null;
  nextBossScore = BOSS_INTERVAL;
}

function clearBossLevel() {
  platforms = []; saws = []; lasers = []; fishes = [];
  hearts = []; winds = []; bonuses = []; particles = [];
  waves.length = 0;
}

function startBoss() {
  clearBossLevel();
  trial.active = false;
  trial.rowsLeft = 0;
  trial.nextY = Math.max(trial.nextY, (Math.floor(cat.y / 100) + 1) * 100);
  score = nextBossScore;
  bestY = nextBossScore + 1;
  nextBossScore += BOSS_INTERVAL;
  camBottom = bestY - viewH * 0.42;
  camPrev = viewCam = camBottom;
  cat.x = 0; cat.y = camBottom + viewH * 0.38;
  cat.vx = 0; cat.vy = 8; cat.onGround = false;
  catPrevX = cat.x; catPrevY = cat.y;
  initTail();
  boss = { hp: 5, x: 0, y: camBottom + viewH * 0.78,
    t: 0, attackT: 2.4, bombT: 3.2, hitT: 0, shots: [], warning: null };
  invuln = Math.max(invuln, 1.5);
  showBanner('МИНИ-БОСС', 'Коснись синей бомбы — отбей её!');
  sfxTrial();
}

function containBossPlayer() {
  if (!boss) return;
  const low = camBottom + 2.6;
  const high = camBottom + viewH * 0.62;
  // Невидимая нижняя граница отбрасывает вверх: платформ на арене нет.
  if (cat.y < low) {
    cat.y = low;
    cat.vy = Math.max(13, Math.abs(cat.vy) * 0.75);
    bounceFx(5, 0, 1);
  }
  if (cat.y > high) { cat.y = high; cat.vy = Math.min(cat.vy, -3); }
}

function finishBoss() {
  const old = boss;
  boss = null;
  clearBossLevel();
  // Безопасный выход без сброса высоты, жизней и купленных предметов.
  const landingY = Math.min(cat.y - 1.3, bestY - 2);
  platforms.push({ x: -SHAFT_HALF, y: landingY, w: SHAFT_HALF * 2,
    h: 0.8, side: 0, kind: 'normal', born: 1 });
  genY = landingY + 5;
  for (let i = 0; i < 3; i++) {
    platforms.push({ x: i % 2 ? 0.5 : -SHAFT_HALF, y: genY,
      w: 4.5, h: 0.8, side: i % 2 ? 1 : -1, kind: 'normal', born: 1 });
    genY += 5;
  }
  trial.nextY = Math.max(trial.nextY, Math.ceil(genY / 100) * 100);
  generateUpTo(camBottom + viewH + 26);
  invuln = Math.max(invuln, 2);
  cat.vy = Math.max(cat.vy, 10);
  addWave(old.x, old.y, 7, COL.blue, 0.8);
  spawnBurst(old.x, old.y, 30, 'b', 0, 2);
  triggerShake(6, 0.35);
  sfxHeart();
  showBanner('БОСС ПОБЕЖДЁН', 'Путь наверх снова открыт');
}

function updateBoss(dt) {
  if (!boss || state !== 'playing') return;
  const b = boss;
  b.t += dt;
  b.hitT = Math.max(0, b.hitT - dt);
  b.x = Math.sin(b.t * 0.85) * 2.6;
  b.y = camBottom + viewH * 0.78;
  b.attackT -= dt;
  b.bombT -= dt;
  if (b.attackT <= 0) {
    b.attackT = 2.5;
    b.warning = { x: Math.max(-3.4, Math.min(3.4, cat.x)), t: 0.85 };
    sfxAlert();
  }
  if (b.warning) {
    b.warning.t -= dt;
    if (b.warning.t <= 0) {
      for (let i = -1; i <= 1; i++) {
        b.shots.push({ x: b.warning.x + i * 1.05, y: b.y - 1,
          vy: -9, r: 0.28, bomb: false, returned: false });
      }
      b.warning = null;
      sfxLaser();
    }
  }
  if (b.bombT <= 0) {
    b.bombT = 4.5;
    b.shots.push({ x: Math.max(-3.5, Math.min(3.5, cat.x)), y: b.y - 1.4,
      vy: -5, r: 0.48, bomb: true, returned: false });
    sfxBonus();
  }
  for (let i = b.shots.length - 1; i >= 0; i--) {
    const p = b.shots[i];
    if (p.returned) {
      const dx = b.x - p.x, dy = b.y - p.y;
      const distance = Math.hypot(dx, dy);
      const travel = 22 * dt;
      if (distance <= travel + 1.05) {
        b.shots.splice(i, 1);
        b.hp--; b.hitT = 0.3;
        spawnBurst(b.x, b.y, 12, 'b', 0, 1);
        triggerShake(3); sfxHit(8);
        if (b.hp === 0) { finishBoss(); return; }
      } else {
        p.x += dx / distance * travel; p.y += dy / distance * travel;
      }
      continue;
    }
    p.y += p.vy * dt;
    if (Math.hypot(p.x - cat.x, p.y - cat.y) < 1 + p.r) {
      if (p.bomb) {
        p.returned = true;
        addWave(p.x, p.y, 1.8, COL.blue, 0.3);
        sfxBounce();
      } else {
        b.shots.splice(i, 1);
        if (invuln <= 0 && starT <= 0 && rocketT <= 0) hitHazard(cat.x < p.x ? -1 : 1);
        if (state !== 'playing') return;
      }
    } else if (p.y < camBottom - 1) {
      b.shots.splice(i, 1);
    }
  }
}

function drawBoss() {
  if (!boss) return;
  const b = boss;
  ctx.save();
  if (b.warning) {
    ctx.globalAlpha = 0.2 + 0.18 * Math.sin(b.t * 24);
    ctx.fillStyle = COL.red;
    ctx.fillRect(X(b.warning.x - 1.4), Y(b.y), 2.8 * S, H);
    ctx.globalAlpha = 1;
  }
  // Страж шахты: единый бронекорпус, боковые двигатели и визор вместо лица.
  ctx.translate(X(b.x), Y(b.y));
  ctx.scale(S, S);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const flash = b.hitT > 0;
  const charge = b.warning ? 1 - b.warning.t / 0.85 : 0;
  function plate(points, fill, stroke) {
    ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = 0.065; ctx.stroke();
  }
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    // Короткие крылья соединяют корпус с тяжёлыми гондолами.
    plate([[0.8,-0.36],[1.65,-0.5],[1.9,-0.12],[1.7,0.38],[0.9,0.32]], COL.black, COL.white);
    plate([[1.45,-0.57],[1.92,-0.57],[2.04,-0.33],[2.04,0.48],[1.38,0.48],[1.38,-0.33]], flash ? COL.white : COL.black, COL.red);
    ctx.fillStyle = COL.white; ctx.fillRect(1.53, -0.35, 0.34, 0.09);
    ctx.fillRect(1.53, -0.16, 0.34, 0.09);
    const flame = 0.24 + 0.1 * Math.sin(b.t * 18 + side);
    plate([[1.48,0.56],[1.92,0.56],[1.7,0.56 + flame]], COL.blue, COL.blue);
    ctx.fillStyle = COL.white; ctx.fillRect(1.61, 0.57, 0.16, flame * 0.6);
    ctx.restore();
  }
  plate([[-1.3,-0.35],[-0.86,-0.96],[0.86,-0.96],[1.3,-0.35],[1.13,0.58],[0.58,0.94],[-0.58,0.94],[-1.13,0.58]], flash ? COL.white : COL.black, COL.white);
  plate([[-0.86,-0.96],[0.86,-0.96],[1.12,-0.56],[-1.12,-0.56]], COL.red, COL.red);
  // Узкий цельный визор смотрит на игрока, без выпученных глаз.
  plate([[-0.93,-0.34],[0.93,-0.34],[0.76,0.04],[-0.76,0.04]], COL.red, COL.red);
  ctx.fillStyle = COL.white;
  const look = Math.max(-0.45, Math.min(0.45, (cat.x - b.x) * 0.13));
  ctx.fillRect(look - 0.18, -0.27, 0.36, 0.15);
  ctx.strokeStyle = flash ? COL.black : COL.white; ctx.lineWidth = 0.05;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 0.9, 0.23);
    ctx.lineTo(side * 0.57, 0.46); ctx.lineTo(side * 0.57, 0.7); ctx.stroke();
  }
  // Центральный ствол раскрывает заряд перед залпом.
  ctx.fillStyle = COL.black; ctx.beginPath(); ctx.arc(0, 0.48, 0.29, 0, TAU); ctx.fill();
  ctx.strokeStyle = COL.red; ctx.lineWidth = 0.09; ctx.stroke();
  ctx.fillStyle = b.warning ? COL.white : COL.red;
  ctx.beginPath(); ctx.arc(0, 0.48, 0.09 + charge * 0.1, 0, TAU); ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < b.hp ? COL.red : '#ffffff33';
    ctx.fillRect(-0.46 + i * 0.2, -0.79, 0.12, 0.09);
  }
  ctx.restore();
  for (const p of b.shots) {
    ctx.save(); ctx.translate(X(p.x), Y(p.y));
    ctx.fillStyle = p.bomb ? COL.blue : COL.red;
    ctx.strokeStyle = COL.white; ctx.lineWidth = Math.max(2, S * 0.06);
    ctx.beginPath(); ctx.arc(0, 0, p.r * S, 0, TAU); ctx.fill(); ctx.stroke();
    if (p.bomb) {
      ctx.beginPath(); ctx.moveTo(-S * 0.18, S * 0.08);
      ctx.lineTo(0, -S * 0.14); ctx.lineTo(S * 0.18, S * 0.08); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, (p.r + 0.18) * S, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBossHUD() {
  if (!boss) return;
  ctx.save();
  const width = Math.min(W - SAFE.left - SAFE.right - 32, 340);
  const x = (W - width) / 2, y = SAFE.top + 83;
  ctx.fillStyle = COL.black; ctx.fillRect(x - 8, y - 5, width + 16, 64);
  ctx.font = '900 15px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = COL.white; ctx.fillText('МИНИ-БОСС · ' + boss.hp + ' / 5', W / 2, y);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < boss.hp ? COL.red : '#ffffff33';
    ctx.fillRect(x + i * (width / 5), y + 22, width / 5 - 4, 7);
  }
  ctx.font = '700 12px ' + FONT; ctx.fillStyle = COL.white;
  ctx.fillText('Красное — избегай. Синюю бомбу — коснись!', W / 2, y + 38);
  ctx.restore();
}
