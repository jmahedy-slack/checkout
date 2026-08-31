import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { COLS, ROWS, DIRS, createGame } from '../public/snake/engine.js';

describe('Wild Snake game page', () => {
  const app = createApp();

  it.each(['/snake', '/snake/'])('serves the game page at %s', async (path) => {
    const response = await request(app).get(path);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/html/);
    expect(response.text).toContain('Wild Snake');
    expect(response.text).toContain('/snake/game.js');
    expect(response.text).toContain('/snake/styles.css');
  });

  it('serves game assets', async () => {
    const [script, styles, engine] = await Promise.all([
      request(app).get('/snake/game.js'),
      request(app).get('/snake/styles.css'),
      request(app).get('/snake/engine.js'),
    ]);

    expect(script.status).toBe(200);
    expect(script.headers['content-type']).toMatch(/javascript|ecmascript/);
    expect(engine.status).toBe(200);
    expect(engine.text).toContain('createGame');
    expect(styles.status).toBe(200);
    expect(styles.headers['content-type']).toMatch(/css/);
    expect(styles.text).toContain('--berry');
  });
});

describe('Wild Snake engine', () => {
  it('waits for the first direction before moving', () => {
    const game = createGame({ rng: () => 0.9 });
    const started = game.start();

    expect(started.awaitingInput).toBe(true);
    expect(started.running).toBe(true);

    const still = game.step();
    expect(still.snake[0]).toEqual(started.snake[0]);
    expect(still.awaitingInput).toBe(true);
  });

  it('can open by moving left without dying on its own body', () => {
    const game = createGame({ rng: () => 0.9 });
    game.start();
    const faced = game.queueDir(DIRS.left);

    expect(faced.awaitingInput).toBe(false);
    expect(faced.direction).toEqual(DIRS.left);
    expect(faced.snake[1]).toEqual({ x: faced.snake[0].x + 1, y: faced.snake[0].y });

    const moved = game.step();
    expect(moved.running).toBe(true);
    expect(moved.snake[0].x).toBe(faced.snake[0].x - 1);
  });

  it('grows and scores when eating a berry', () => {
    const coords = [11 / COLS, 10 / ROWS, 0.2, 0.2];
    let calls = 0;
    const game = createGame({
      rng: () => coords[Math.min(calls++, coords.length - 1)],
    });
    game.start({ initialDir: DIRS.right });

    const state = game.step();

    expect(state.score).toBe(10);
    expect(state.length).toBe(4);
    expect(state.running).toBe(true);
    expect(state.snake[0]).toEqual({ x: 11, y: 10 });
    expect(state.berry).not.toEqual({ x: 11, y: 10 });
  });

  it('ends the run when the snake hits a wall', () => {
    const game = createGame({ rng: () => 0.9 });
    game.start({ initialDir: DIRS.right });

    let state = game.snapshot();
    while (state.running) {
      state = game.step();
    }

    expect(state.running).toBe(false);
    expect(state.snake[0].x).toBe(COLS - 1);
  });

  it('does not reverse into itself', () => {
    const game = createGame({ rng: () => 0.9 });
    game.start({ initialDir: DIRS.right });
    game.step();
    const ignored = game.queueDir(DIRS.left);
    expect(ignored.direction).toEqual(DIRS.right);

    const moved = game.step();
    expect(moved.snake[0].x).toBeGreaterThan(ignored.snake[0].x);
    expect(moved.running).toBe(true);
  });

  it('ignores a second turn in the same tick so a buffered reverse cannot hit the body', () => {
    const game = createGame({ rng: () => 0.9 });
    game.start({ initialDir: DIRS.right });
    game.step();
    game.queueDir(DIRS.up);
    game.queueDir(DIRS.left);

    const turned = game.step();
    expect(turned.running).toBe(true);
    expect(turned.snake[0].y).toBeLessThan(10);
    expect(turned.snake[0].x).toBe(11);
  });

  it('keeps running after eating a berry', () => {
    const coords = [11 / COLS, 10 / ROWS, 0.2, 0.2];
    let calls = 0;
    const game = createGame({
      rng: () => coords[Math.min(calls++, coords.length - 1)],
    });
    game.start({ initialDir: DIRS.right });
    const ate = game.step();
    expect(ate.score).toBe(10);
    expect(ate.running).toBe(true);

    const after = game.step();
    expect(after.running).toBe(true);
    expect(after.snake[0]).toEqual({ x: 12, y: 10 });
    expect(after.length).toBe(4);
  });
});
