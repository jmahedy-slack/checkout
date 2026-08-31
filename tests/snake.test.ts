import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Wild Snake game', () => {
  const app = createApp();

  it('serves the game page at /snake', async () => {
    const response = await request(app).get('/snake');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/html/);
    expect(response.text).toContain('Wild Snake');
    expect(response.text).toContain('game.js');
  });

  it('serves game assets', async () => {
    const [script, styles] = await Promise.all([
      request(app).get('/snake/game.js'),
      request(app).get('/snake/styles.css'),
    ]);

    expect(script.status).toBe(200);
    expect(script.text).toContain('START_TICK_MS');
    expect(styles.status).toBe(200);
    expect(styles.text).toContain('--berry');
  });
});
