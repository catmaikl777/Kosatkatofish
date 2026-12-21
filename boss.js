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
  const useGlow = QUALITY[qualityLevel].glow;
  ctx.save();
  if (b.warning) {
    const wx = X(b.warning.x), wy = Y(b.y);
    const wg = ctx.createLinearGradient(0, wy, 0, H);
    const wa = 0.34 + 0.2 * Math.sin(b.t * 24);
    wg.addColorStop(0, 'rgba(255,34,51,' + wa.toFixed(3) + ')');
    wg.addColorStop(1, 'rgba(255,34,51,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(wx - 1.4 * S, wy, 2.8 * S, H - wy);
    // бегущая пунктирная рамка зоны поражения
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1.5, S * 0.045);
    ctx.setLineDash([0.3 * S, 0.26 * S]);
    ctx.lineDashOffset = -gameTime * 140;
    ctx.beginPath();
    ctx.moveTo(wx - 1.4 * S, wy); ctx.lineTo(wx - 1.4 * S, H);
    ctx.moveTo(wx + 1.4 * S, wy); ctx.lineTo(wx + 1.4 * S, H);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.globalAlpha = 1;
  }
  // Сияние вокруг корпуса
  if (useGlow) {
    const aur = S * 3.0;
    ctx.save();
    ctx.globalAlpha = 0.2 + 0.06 * Math.sin(b.t * 3);
    ctx.drawImage(b.hitT > 0 ? whiteGlowSpr : blueGlowSpr, X(b.x) - aur, Y(b.y) - aur, aur * 2, aur * 2);
    ctx.restore();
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
    if (useGlow) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.drawImage(blueGlowSpr, 1.42, 0.32, 0.56, 0.9);
      ctx.restore();
    }
    plate([[1.48,0.56],[1.92,0.56],[1.7,0.56 + flame]], COL.blue, COL.blue);
    ctx.fillStyle = COL.white; ctx.fillRect(1.61, 0.57, 0.16, flame * 0.6);
    ctx.restore();
  }
  plate([[-1.3,-0.35],[-0.86,-0.96],[0.86,-0.96],[1.3,-0.35],[1.13,0.58],[0.58,0.94],[-0.58,0.94],[-1.13,0.58]], flash ? COL.white : COL.black, COL.white);
  plate([[-0.86,-0.96],[0.86,-0.96],[1.12,-0.56],[-1.12,-0.56]], COL.red, COL.red);
  // Узкий цельный визор смотрит на игрока, без выпученных глаз.
  plate([[-0.93,-0.34],[0.93,-0.34],[0.76,0.04],[-0.76,0.04]], COL.red, COL.red);
  if (useGlow) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.12 * Math.sin(b.t * 5);
    ctx.drawImage(glowSpr, -1.55, -0.95, 3.1, 1.7);
    ctx.restore();
  }
  ctx.fillStyle = COL.white;
  const look = Math.max(-0.45, Math.min(0.45, (cat.x - b.x) * 0.13));
  ctx.fillRect(look - 0.18, -0.27, 0.36, 0.15);
  // блик на визоре
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-0.62, -0.29, 0.26, 0.05);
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
  // Заряды и бомбы: сияние, шлейф и лучшая читаемость
  for (const p of b.shots) {
    const px = X(p.x), py = Y(p.y);
    let ux = 0, uy = 1;
    if (p.returned) {
      const dx = b.x - p.x, dy = b.y - p.y;
      const dd = Math.hypot(dx, dy) || 1;
      ux = dx / dd; uy = -dy / dd; // перевод в экранные координаты (Y вниз)
    } else {
      uy = p.vy >= 0 ? -1 : 1;
    }
    const tail = p.returned ? 1.25 : 0.8;
    if (useGlow) {
      ctx.save();
      ctx.globalAlpha = p.returned ? 0.7 : 0.45;
      const gr = p.r * S * 2.5;
      ctx.drawImage(p.bomb ? blueGlowSpr : glowSpr, px - gr, py - gr, gr * 2, gr * 2);
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = p.bomb ? 'rgba(43,123,255,0.5)' : 'rgba(255,34,51,0.45)';
    ctx.lineWidth = Math.max(2, p.r * S * 0.9);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - ux * tail * S, py - uy * tail * S);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.translate(px, py);
    // Пульсирующее кольцо у синей бомбы
    if (p.bomb && useGlow) {
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(gameTime * 8 + p.x);
      ctx.strokeStyle = COL.white;
      ctx.lineWidth = Math.max(1.5, S * 0.045);
      ctx.beginPath(); ctx.arc(0, 0, (p.r + 0.3 + 0.08 * Math.sin(gameTime * 6)) * S, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = p.bomb ? COL.blue : COL.red;
    ctx.strokeStyle = COL.white; ctx.lineWidth = Math.max(2, S * 0.06);
    ctx.beginPath(); ctx.arc(0, 0, p.r * S, 0, TAU); ctx.fill(); ctx.stroke();
    if (p.bomb) {
      ctx.strokeStyle = COL.white; ctx.lineWidth = Math.max(2, S * 0.055);
      ctx.beginPath(); ctx.moveTo(-S * 0.18, S * 0.08);
      ctx.lineTo(0, -S * 0.14); ctx.lineTo(S * 0.18, S * 0.08); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, (p.r + 0.18) * S, 0, TAU); ctx.stroke();
    } else {
      ctx.fillStyle = COL.white;
      ctx.beginPath(); ctx.arc(0, 0, p.r * S * 0.35, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBossHUD() {
  if (!boss) return;
  const useGlow = QUALITY[qualityLevel].glow;
  ctx.save();
  const width = Math.min(W - SAFE.left - SAFE.right - 32, 350);
  const x = (W - width) / 2, y = SAFE.top + 84;
  // Панель с рамкой
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  rrPx(ctx, x - 10, y - 6, width + 20, 76, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = '900 15px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = COL.white; ctx.fillText('МИНИ-БОСС · ' + boss.hp + ' / 5', W / 2, y + 2);
  // Сегменты здоровья с градиентом и пульсирующим свечением
  const gap = 4;
  const segW = (width - gap * 4) / 5;
  for (let i = 0; i < 5; i++) {
    const sx = x + i * (segW + gap), sy = y + 24;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    rrPx(ctx, sx, sy, segW, 13, 4.5); ctx.fill();
    if (i < boss.hp) {
      if (useGlow && i === boss.hp - 1) {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.22 * Math.sin(boss.t * 7);
        ctx.drawImage(glowSpr, sx + segW / 2 - 26, sy + 6 - 26, 52, 52);
        ctx.restore();
      }
      ctx.fillStyle = COL.red;
      rrPx(ctx, sx, sy, segW, 13, 4.5); ctx.fill();
      const gr = ctx.createLinearGradient(0, sy, 0, sy + 13);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(0.3, 'rgba(255,255,255,0.06)');
      gr.addColorStop(1, 'rgba(0,0,0,0.32)');
      ctx.fillStyle = gr;
      rrPx(ctx, sx, sy, segW, 13, 4.5); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    rrPx(ctx, sx, sy, segW, 13, 4.5); ctx.stroke();
  }
  ctx.font = '700 12px ' + FONT; ctx.fillStyle = COL.white;
  ctx.globalAlpha = 0.85;
  ctx.fillText('Красное — избегай. Синюю бомбу — коснись!', W / 2, y + 48);
  ctx.restore();
}
