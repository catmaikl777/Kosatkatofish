'use strict';

// Четыре фразы по четыре такта: ответ мелодии, развитие, разрежение и финал.
const MUSIC_PHRASES = [
  [72,0,76,79,0,76,74,0,72,76,0,79,81,0,79,76],
  [74,0,77,81,0,79,77,74,76,0,79,83,84,0,83,79],
  [81,0,0,79,76,0,74,0,72,0,76,0,79,0,0,0],
  [77,81,0,84,83,79,0,76,74,77,79,0,76,74,72,0]
];
const BOSS_PHRASES = [
  [69,0,69,72,0,71,69,0,76,0,75,76,72,0,71,0],
  [65,0,69,72,0,76,72,69,67,0,71,74,76,0,74,71],
  [69,0,81,0,79,76,0,72,71,0,74,0,76,75,76,0],
  [68,71,76,0,80,76,71,0,68,0,71,74,76,0,0,0]
];
const MUSIC_CHORDS = [[48,52,55],[45,48,52],[53,57,60],[55,59,62]];
const BOSS_CHORDS = [[45,48,52],[41,45,48],[43,47,50],[40,44,47]];
let musicMode = '', musicStep = 0, musicNext = 0, musicBus = null;
const musicVoices = new Set();

function musicHz(note) { return 440 * Math.pow(2, (note - 69) / 12); }

// Отдельная шина позволяет останавливать музыку, не обрывая игровые эффекты.
function stopMusic() {
  if (audioCtx && musicBus) {
    const t = audioCtx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setTargetAtTime(0, t, 0.012);
    const oldBus = musicBus;
    setTimeout(function () { oldBus.disconnect(); }, 250);
    for (const voice of musicVoices) {
      try { voice.stop(t + 0.06); } catch (e) { /* уже остановлен */ }
    }
  }
  musicVoices.clear();
  musicBus = null; musicMode = ''; musicStep = 0; musicNext = 0;
}

function musicNote(type, note, time, length, volume, slide) {
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(musicHz(note), time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(musicHz(slide), time + length);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
  osc.connect(gain); gain.connect(musicBus);
  musicVoices.add(osc);
  osc.onended = function () { musicVoices.delete(osc); osc.disconnect(); gain.disconnect(); };
  osc.start(time); osc.stop(time + length + 0.01);
}

function musicArrange(step, time, tick, battle, urgent) {
  const bar = Math.floor(step / 16) % 16, beat = step % 16;
  const phrase = Math.floor(bar / 4), variation = bar % 4;
  const chords = battle ? BOSS_CHORDS : MUSIC_CHORDS;
  const chord = chords[bar % 4];
  const melody = (battle ? BOSS_PHRASES : MUSIC_PHRASES)[phrase];
  // Мелодия чередует вопрос и ответ; не все слои звучат постоянно.
  const note = melody[(beat + (variation % 2 ? 8 : 0)) % 16];
  const sparse = !battle && phrase === 2;
  if (note && (!sparse || beat % 2 === 0)) {
    musicNote(battle ? 'square' : 'triangle', note + (variation === 3 ? 12 : 0), time,
      tick * (beat % 4 === 0 ? 2.5 : 1.3), battle ? 0.027 : 0.041);
  }
  if (beat % 4 === 0 || (battle && beat % 4 === 2)) {
    const bass = chord[beat % 8 === 6 ? 2 : 0] - 12;
    musicNote('triangle', bass, time, tick * 2.8, battle ? 0.074 : 0.062);
  }
  if (!sparse && (beat % 2 === 1) && (battle || phrase !== 0 || variation > 1)) {
    musicNote('triangle', chord[(beat >> 1) % 3] + 12, time, tick * 0.75, 0.018);
  }
  // Синтезированные бочка, малый и хай-хэт, без загружаемых аудиофайлов.
  if (beat === 0 || beat === 8 || (urgent && beat === 10)) {
    musicNote('sine', 48, time, 0.11, battle ? 0.09 : 0.06, 25);
  }
  if (!sparse && (beat === 4 || beat === 12 || (bar % 4 === 3 && beat === 15))) {
    musicNote('triangle', 66, time, 0.055, 0.028, 39);
    musicNote('square', 87, time, 0.025, 0.009, 60);
  }
  if (!sparse && beat % (battle ? 2 : 4) === 2 % (battle ? 2 : 4)) {
    musicNote('square', 110, time, 0.018, 0.004, 100);
  }
  if (urgent && beat % 2 === 0) {
    musicNote('sawtooth', chord[beat % 3] + 12, time, tick * 0.65, 0.009);
  }
}

function musicTick() {
  if (!audioCtx || audioCtx.state !== 'running' || !profile.music || profile.muted ||
      document.hidden || state === 'paused' || state === 'gameover') {
    if (musicBus) stopMusic();
    return;
  }
  const battle = state === 'playing' && !!boss;
  const mode = battle ? 'boss' : 'climb';
  const now = audioCtx.currentTime;
  if (mode !== musicMode || !musicBus) {
    stopMusic();
    musicMode = mode; musicNext = now + 0.025;
    const bus = audioCtx.createGain();
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(1, now + 0.08);
    bus.connect(masterGain); musicBus = bus;
  }
  const urgent = battle && boss.hp <= 2;
  const tick = 60 / (battle ? 144 : 112) / 4;
  // После задержки вкладки не проигрываем накопившиеся ноты залпом.
  if (musicNext < now - 0.15) musicNext = now + 0.025;
  while (musicNext < now + 0.1) {
    musicArrange(musicStep, musicNext, tick, battle, urgent);
    musicNext += tick; musicStep = (musicStep + 1) % 256;
  }
}
setInterval(musicTick, 25);
