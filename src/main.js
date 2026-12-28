import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/nunito';
import './style.css';
import { audio } from './audio.js';
import { DIRECTIONS, Game } from './game.js';
import { Scene } from './scene.js';

const $ = (id) => document.getElementById(id);
const ui = {
  score: $('score'), best: $('best'), sound: $('sound'), pause: $('pause'),
  overlay: $('overlay'), title: $('title'), message: $('message'), play: $('play'), hint: $('hint'),
};

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};
const SWIPE_DISTANCE = 22;

// O navegador pode bloquear o armazenamento (modo privado, por exemplo).
const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* segue sem salvar */ }
  },
};

const game = new Game();
let state = 'ready'; // ready | playing | paused | over
let elapsed = 0;
let best = Number(storage.get('cobrinha:recorde')) || 0;
let muted = storage.get('cobrinha:mudo') === '1';

function showOverlay({ title, message, action, hint = '' }) {
  ui.title.textContent = title;
  ui.message.textContent = message;
  ui.play.textContent = action;
  ui.hint.textContent = hint;
  ui.hint.hidden = !hint;
  ui.overlay.hidden = false;
  ui.play.focus({ preventScroll: true });
}

function showScore() {
  ui.score.textContent = game.score;
  ui.best.textContent = best;
}

function setMuted(value) {
  muted = value;
  audio.setMuted(muted);
  ui.sound.textContent = muted ? 'Som desligado' : 'Som ligado';
  storage.set('cobrinha:mudo', muted ? '1' : '0');
}

function play() {
  audio.unlock();
  if (state === 'over') {
    game.reset();
    scene.reset();
    showScore();
  }
  if (state !== 'paused') elapsed = game.interval;
  state = 'playing';
  ui.overlay.hidden = true;
  ui.pause.disabled = false;
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused';
  ui.pause.disabled = true;
  showOverlay({ title: 'Pausado', message: 'A cobra espera por você.', action: 'Continuar' });
}

function finish(won) {
  state = 'over';
  ui.pause.disabled = true;
  const record = game.score > best;
  if (record) {
    best = game.score;
    storage.set('cobrinha:recorde', best);
  }
  showScore();
  const points = `${game.score} ${game.score === 1 ? 'ponto' : 'pontos'}`;
  // Deixa a batida aparecer antes de cobrir o tabuleiro.
  setTimeout(() => {
    showOverlay({
      title: won ? 'Você venceu!' : 'Fim de jogo',
      message: record ? `Novo recorde: ${points}!` : `Você fez ${points}. Seu recorde é ${best}.`,
      action: 'Jogar de novo',
    });
  }, 700);
}

function advance() {
  const { food } = game;
  const result = game.step();
  if (result === 'die') {
    scene.onDie();
    audio.die();
    finish(false);
    return;
  }
  if (result === 'move') return;

  scene.onEat(food, food.golden);
  showScore();
  ui.score.classList.remove('bump');
  void ui.score.offsetWidth; // reinicia a animação
  ui.score.classList.add('bump');
  if (result === 'win') {
    audio.win();
    finish(true);
  } else if (food.golden) {
    audio.golden();
  } else {
    audio.eat();
  }
}

function steer(name) {
  if (state === 'ready') play();
  if (state === 'playing') game.turn(DIRECTIONS[name]);
}

let scene;
try {
  scene = new Scene($('scene'), {
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
} catch (error) {
  console.error(error);
}

if (scene) {
  start();
} else {
  showOverlay({
    title: 'Sem 3D aqui',
    message: 'O jogo precisa de WebGL. Ative a aceleração de hardware ou tente outro navegador.',
    action: 'Tentar de novo',
  });
  ui.play.addEventListener('click', () => location.reload());
}

function start() {
  setMuted(muted);
  showScore();
  const touch = matchMedia('(pointer: coarse)').matches;
  showOverlay({
    title: 'Cobrinha',
    message: 'Coma as maçãs, fuja da cerca e não morda o próprio rabo. A dourada vale 3.',
    action: 'Jogar',
    hint: touch
      ? 'Deslize o dedo para virar.'
      : 'Setas ou WASD para virar, espaço para pausar.',
  });

  ui.play.addEventListener('click', play);
  ui.pause.addEventListener('click', pause);
  ui.sound.addEventListener('click', (event) => {
    setMuted(!muted);
    audio.unlock();
    // Depois de um clique de mouse, espaço deve voltar a pausar o jogo.
    if (event.detail > 0) ui.sound.blur();
  });

  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = KEYS[event.code];
    if (direction) {
      event.preventDefault();
      if (!event.repeat) steer(direction);
      return;
    }
    const onButton = event.target instanceof HTMLButtonElement;
    const toggles = event.code === 'KeyP' || event.code === 'Escape' ||
      (event.code === 'Space' && !onButton);
    if (!toggles || event.repeat) return;
    event.preventDefault();
    if (state === 'playing') pause();
    else if (state === 'paused') play();
  });

  let swipe = null;
  addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.target.closest('button')) return;
    swipe = { x: event.clientX, y: event.clientY };
  });
  addEventListener('pointermove', (event) => {
    if (!swipe || !event.isPrimary) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
    if (Math.abs(dx) > Math.abs(dy)) steer(dx > 0 ? 'right' : 'left');
    else steer(dy > 0 ? 'down' : 'up');
    // Recomeça daqui, para virar várias vezes sem tirar o dedo.
    swipe = { x: event.clientX, y: event.clientY };
  });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, () => { swipe = null; });
  }

  addEventListener('resize', () => scene.resize());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });

  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame);
    const delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (state === 'playing') {
      elapsed += delta;
      while (state === 'playing' && elapsed >= game.interval) {
        elapsed -= game.interval;
        advance();
      }
    }
    const moving = state === 'playing' || state === 'paused';
    scene.render(game, {
      progress: moving ? Math.min(1, elapsed / game.interval) : 1,
      dead: state === 'over' && game.food !== null,
      delta,
    });
  });

  if (import.meta.env.DEV) window.__snake = { game, scene };
}
