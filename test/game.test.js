import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIRECTIONS, Game } from '../src/game.js';

const { up, down, left, right } = DIRECTIONS;

test('anda uma casa sem mudar de tamanho', () => {
  const game = new Game();
  const { x, z } = game.snake[0];
  assert.equal(game.step(), 'move');
  assert.deepEqual(game.snake[0], { x: x + 1, z });
  assert.equal(game.snake.length, 4);
});

test('come, cresce, pontua e acelera', () => {
  const game = new Game();
  const before = game.interval;
  game.food = { x: game.snake[0].x + 1, z: game.snake[0].z, golden: false };
  assert.equal(game.step(), 'eat');
  assert.equal(game.snake.length, 5);
  assert.equal(game.score, 1);
  assert.ok(game.interval < before);
});

test('maçã dourada vale 3 e aparece a cada 5', () => {
  const game = new Game();
  game.eaten = 3;
  game.food = { x: game.snake[0].x + 1, z: game.snake[0].z, golden: false };
  game.step();
  assert.equal(game.food.golden, true);
  game.food = { x: game.snake[0].x + 1, z: game.snake[0].z, golden: true };
  game.step();
  assert.equal(game.score, 4);
});

test('não aceita meia-volta e enfileira duas curvas', () => {
  const game = new Game();
  assert.equal(game.turn(left), false);
  assert.equal(game.turn(up), true);
  assert.equal(game.turn(down), false);
  assert.equal(game.turn(left), true);
  assert.equal(game.turn(up), false);
  game.step();
  assert.equal(game.direction, up);
  game.step();
  assert.equal(game.direction, left);
});

test('morre na parede', () => {
  const game = new Game({ size: 9 });
  game.food = { x: 0, z: 0, golden: false };
  let result;
  for (let i = 0; i < 9 && result !== 'die'; i++) result = game.step();
  assert.equal(result, 'die');
  assert.equal(game.snake[0].x, 8);
});

test('morre no próprio corpo, mas pode seguir a ponta do rabo', () => {
  const game = new Game();
  game.food = { x: 0, z: 0, golden: false };
  const loop = [{ x: 5, z: 5 }, { x: 5, z: 6 }, { x: 6, z: 6 }, { x: 6, z: 5 }];
  game.snake = loop;
  game.direction = up;
  game.turn(right);
  assert.equal(game.step(), 'move');

  game.snake = [...loop, { x: 7, z: 5 }];
  game.direction = up;
  game.turn(right);
  assert.equal(game.step(), 'die');
});

test('vence ao preencher o tabuleiro', () => {
  const game = new Game();
  game.size = 2;
  game.snake = [{ x: 0, z: 0 }, { x: 0, z: 1 }, { x: 1, z: 1 }];
  game.direction = right;
  game.food = { x: 1, z: 0, golden: false };
  assert.equal(game.step(), 'win');
});
