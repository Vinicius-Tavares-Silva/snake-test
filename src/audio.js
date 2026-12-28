// Efeitos sintetizados com Web Audio, sem arquivos para baixar.

let context;
let muted = false;

function note(frequency, { at = 0, length = 0.12, type = 'triangle', volume = 0.16, slideTo } = {}) {
  if (muted || !context) return;
  const start = context.currentTime + at;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + length);
}

export const audio = {
  /** Os navegadores só liberam áudio depois de um gesto do jogador. */
  unlock() {
    if (!window.AudioContext) return;
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
  },
  setMuted(value) {
    muted = value;
  },
  eat() {
    note(420, { slideTo: 760, length: 0.1 });
  },
  golden() {
    [660, 880, 1320].forEach((f, i) => note(f, { at: i * 0.07, length: 0.16 }));
  },
  die() {
    note(300, { slideTo: 60, length: 0.45, type: 'sawtooth', volume: 0.1 });
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => note(f, { at: i * 0.12, length: 0.3 }));
  },
};
