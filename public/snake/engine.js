export const COLS = 20;
export const ROWS = 20;
export const START_TICK_MS = 180;
export const MIN_TICK_MS = 90;
export const SCORE_PER_BERRY = 10;
export const START_HEAD = { x: 10, y: 10 };

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function opposite(a, b) {
  return a.x + b.x === 0 && a.y + b.y === 0;
}

export function sameDir(a, b) {
  return a.x === b.x && a.y === b.y;
}

function keyOf(x, y) {
  return `${x},${y}`;
}

function snakeFromHead(head, dir, length = 3) {
  return Array.from({ length }, (_, i) => ({
    x: head.x - dir.x * i,
    y: head.y - dir.y * i,
  }));
}

export function createGame({ rng = Math.random } = {}) {
  let snake = snakeFromHead(START_HEAD, DIRS.right);
  let direction = DIRS.right;
  let queuedDirection = DIRS.right;
  let berry = { x: 14, y: 10 };
  let score = 0;
  let best = 0;
  let running = false;
  let paused = false;
  let awaitingInput = false;
  let tickMs = START_TICK_MS;

  function occupied() {
    return new Set(snake.map((part) => keyOf(part.x, part.y)));
  }

  function placeBerry() {
    const taken = occupied();
    let x;
    let y;
    do {
      x = Math.floor(rng() * COLS);
      y = Math.floor(rng() * ROWS);
    } while (taken.has(keyOf(x, y)));
    berry = { x, y };
  }

  function reset() {
    snake = snakeFromHead(START_HEAD, DIRS.right);
    direction = DIRS.right;
    queuedDirection = DIRS.right;
    score = 0;
    tickMs = START_TICK_MS;
    placeBerry();
  }

  function face(dir) {
    snake = snakeFromHead(START_HEAD, dir);
    direction = dir;
    queuedDirection = dir;
  }

  function snapshot() {
    return {
      snake: snake.map((part) => ({ ...part })),
      direction: { ...direction },
      berry: { ...berry },
      score,
      best,
      length: snake.length,
      running,
      paused,
      awaitingInput,
      tickMs,
    };
  }

  function start({ initialDir = null, bestScore = best } = {}) {
    reset();
    best = bestScore;
    running = true;
    paused = false;
    if (initialDir) {
      face(initialDir);
      awaitingInput = false;
    } else {
      awaitingInput = true;
    }
    return snapshot();
  }

  function queueDir(next) {
    if (!next) {
      return snapshot();
    }
    if (!running || paused) {
      return snapshot();
    }
    if (awaitingInput) {
      face(next);
      awaitingInput = false;
      return snapshot();
    }
    if (!opposite(next, direction) && sameDir(queuedDirection, direction)) {
      queuedDirection = next;
    }
    return snapshot();
  }

  function togglePause() {
    if (!running || awaitingInput) {
      return snapshot();
    }
    paused = !paused;
    return snapshot();
  }

  function step() {
    if (!running || paused || awaitingInput) {
      return snapshot();
    }

    direction = queuedDirection;
    const head = snake[0];
    const next = {
      x: head.x + direction.x,
      y: head.y + direction.y,
    };

    const hitWall = next.x < 0 || next.x >= COLS || next.y < 0 || next.y >= ROWS;
    const eating = next.x === berry.x && next.y === berry.y;
    const body = eating ? snake : snake.slice(0, -1);
    const hitSelf = body.some((part) => part.x === next.x && part.y === next.y);

    if (hitWall || hitSelf) {
      running = false;
      paused = false;
      awaitingInput = false;
      return snapshot();
    }

    snake = [next, ...snake];
    if (eating) {
      score += SCORE_PER_BERRY;
      tickMs = Math.max(MIN_TICK_MS, START_TICK_MS - Math.floor(score / 40) * 8);
      if (score > best) {
        best = score;
      }
      placeBerry();
    } else {
      snake = snake.slice(0, -1);
    }

    return snapshot();
  }

  return {
    start,
    queueDir,
    togglePause,
    step,
    snapshot,
  };
}
