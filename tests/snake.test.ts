import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Wild Snake game', () => {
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
    const [script, styles] = await Promise.all([
      request(app).get('/snake/game.js'),
      request(app).get('/snake/styles.css'),
    ]);

    expect(script.status).toBe(200);
    expect(script.headers['content-type']).toMatch(/javascript|ecmascript/);
    expect(script.text).toContain('START_TICK_MS');
    expect(styles.status).toBe(200);
    expect(styles.headers['content-type']).toMatch(/css/);
    expect(styles.text).toContain('--berry');
  });
});
