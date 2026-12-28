// Regras do jogo, sem nenhuma dependência de renderização.

export const GRID = 15;
export const GOLDEN_EVERY = 5;

export const DIRECTIONS = {
  up: { x: 0, z: -1 },
  down: { x: 0, z: 1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

const MAX_QUEUED_TURNS = 2;
const same = (a, b) => a.x === b.x && a.z === b.z;

export class Game {
  constructor({ size = GRID, random = Math.random } = {}) {
    this.size = size;
    this.random = random;
    this.reset();
  }

  reset() {
    const mid = Math.floor(this.size / 2);
    this.snake = [0, 1, 2, 3].map((i) => ({ x: mid - 2 - i, z: mid }));
    this.previousTail = this.snake.at(-1);
    this.direction = DIRECTIONS.right;
    this.turns = [];
    this.score = 0;
    this.eaten = 0;
    this.food = { x: mid + 3, z: mid, golden: false };
  }

  /** Segundos entre um passo e outro. Diminui conforme a cobra come. */
  get interval() {
    return Math.max(0.085, 0.17 - this.eaten * 0.0025);
  }

  /** Enfileira uma curva, para que duas teclas rápidas não se percam. */
  turn(direction) {
    const last = this.turns.at(-1) ?? this.direction;
    const parallel = last.x === direction.x || last.z === direction.z;
    if (parallel || this.turns.length >= MAX_QUEUED_TURNS) return false;
    this.turns.push(direction);
    return true;
  }

  /** Avança uma casa. Retorna 'move', 'eat', 'win' ou 'die'. */
  step() {
    this.direction = this.turns.shift() ?? this.direction;
    const head = {
      x: this.snake[0].x + this.direction.x,
      z: this.snake[0].z + this.direction.z,
    };
    const eating = this.food !== null && same(head, this.food);

    // A ponta do rabo sai do lugar neste passo, a não ser que a cobra cresça.
    const body = eating ? this.snake : this.snake.slice(0, -1);
    const outside =
      head.x < 0 || head.z < 0 || head.x >= this.size || head.z >= this.size;
    if (outside || body.some((cell) => same(cell, head))) return 'die';

    this.previousTail = this.snake.at(-1);
    this.snake = [head, ...body];
    if (!eating) return 'move';

    this.eaten += 1;
    this.score += this.food.golden ? 3 : 1;
    this.food = this.placeFood();
    return this.food ? 'eat' : 'win';
  }

  placeFood() {
    const free = [];
    for (let x = 0; x < this.size; x++) {
      for (let z = 0; z < this.size; z++) {
        if (!this.snake.some((cell) => same(cell, { x, z }))) free.push({ x, z });
      }
    }
    if (free.length === 0) return null;
    const cell = free[Math.floor(this.random() * free.length)];
    return { ...cell, golden: (this.eaten + 1) % GOLDEN_EVERY === 0 };
  }
}
