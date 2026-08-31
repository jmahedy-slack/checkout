import {
  COLS,
  DIRS,
  createGame,
} from "./engine.js";

const BEST_KEY = "wild-snake-best";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const overlay = document.getElementById("overlay");
const overlayKicker = document.getElementById("overlay-kicker");
const overlayTitle = document.getElementById("overlay-title");
const overlayCopy = document.getElementById("overlay-copy");
const playBtn = document.getElementById("play-btn");
const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const lengthEl = document.getElementById("length");

const cell = canvas.width / COLS;
const game = createGame();
let best = Number(localStorage.getItem(BEST_KEY) || 0);
let state = game.snapshot();
let lastTick = 0;
let rafId = 0;

bestEl.textContent = String(best);
render();
showStartOverlay();

function updateHud() {
  scoreEl.textContent = String(state.score);
  bestEl.textContent = String(Math.max(best, state.best));
  lengthEl.textContent = String(state.length);
}

function drawBoard() {
  ctx.fillStyle = "#102016";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(143, 191, 90, 0.08)";
  ctx.lineWidth = 1;
  for (let i = 1; i < COLS; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * cell + 0.5, 0);
    ctx.lineTo(i * cell + 0.5, canvas.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell + 0.5);
    ctx.lineTo(canvas.width, i * cell + 0.5);
    ctx.stroke();
  }
}

function drawBerry(berry) {
  const cx = berry.x * cell + cell / 2;
  const cy = berry.y * cell + cell / 2;
  ctx.fillStyle = "rgba(212, 90, 58, 0.28)";
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d45a3a";
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f3ead4";
  ctx.beginPath();
  ctx.arc(cx - 3, cy - 3, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnake(snake, direction) {
  snake.forEach((part, index) => {
    const x = part.x * cell;
    const y = part.y * cell;
    const inset = index === 0 ? 2 : 4;
    ctx.fillStyle = index === 0 ? "#c6e87a" : index % 2 === 0 ? "#8fbf5a" : "#5e8f3d";
    ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2);
    if (index === 0) {
      ctx.fillStyle = "#152012";
      const eye = 3;
      const offsetX = direction.x !== 0 ? direction.x * 4 : 0;
      const offsetY = direction.y !== 0 ? direction.y * 4 : 0;
      ctx.fillRect(x + cell / 2 - 6 + offsetX, y + cell / 2 - 2 + offsetY, eye, eye);
      ctx.fillRect(x + cell / 2 + 2 + offsetX, y + cell / 2 - 2 + offsetY, eye, eye);
    }
  });
}

function render() {
  drawBoard();
  if (state.berry) {
    drawBerry(state.berry);
  }
  if (state.snake) {
    drawSnake(state.snake, state.direction);
  }
  updateHud();
}

function showOverlay({ kicker, title, copy, button }) {
  overlayKicker.textContent = kicker;
  overlayTitle.textContent = title;
  overlayCopy.textContent = copy;
  playBtn.textContent = button;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
  playBtn.blur();
}

function showStartOverlay() {
  showOverlay({
    kicker: "Ready when you are",
    title: "Enter the thicket",
    copy: "Click start, then press a direction. Arrow keys or WASD to move. Space to pause.",
    button: "Start foraging",
  });
}

function loop(now) {
  if (!state.running) {
    return;
  }
  if (!state.paused && !state.awaitingInput && now - lastTick >= state.tickMs) {
    applyState(game.step());
    lastTick = now;
  }
  render();
  if (state.running) {
    rafId = requestAnimationFrame(loop);
  }
}

function applyState(next) {
  const wasRunning = state.running;
  state = next;
  if (next.best > best) {
    best = next.best;
    localStorage.setItem(BEST_KEY, String(best));
  }
  if (wasRunning && !next.running) {
    render();
    showOverlay({
      kicker: "The wild claimed you",
      title: `Score ${next.score}`,
      copy: next.score >= best && next.score > 0
        ? "New best forage. Try another run."
        : "Hit a wall or your own tail. Eat berries to grow — carefully.",
      button: "Play again",
    });
  }
}

function beginRun() {
  state = game.start({ bestScore: best });
  lastTick = performance.now();
  hideOverlay();
  cancelAnimationFrame(rafId);
  render();
  rafId = requestAnimationFrame(loop);
}

function handleDirection(dir) {
  if (!state.running) {
    beginRun();
  }
  const before = state.awaitingInput;
  applyState(game.queueDir(dir));
  if (before && !state.awaitingInput) {
    lastTick = performance.now();
  }
  render();
}

function handlePause() {
  if (!state.running) {
    beginRun();
    return;
  }
  applyState(game.togglePause());
  if (state.paused) {
    showOverlay({
      kicker: "Held still",
      title: "Paused",
      copy: "The thicket waits. Press Space or tap resume.",
      button: "Resume",
    });
  } else {
    hideOverlay();
    lastTick = performance.now();
  }
  render();
}

const keyMap = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  a: "left",
  s: "down",
  d: "right",
  W: "up",
  A: "left",
  S: "down",
  D: "right",
};

document.addEventListener("keydown", (event) => {
  if (event.repeat) {
    event.preventDefault();
    return;
  }
  const mapped = keyMap[event.key];
  if (mapped) {
    event.preventDefault();
    handleDirection(DIRS[mapped]);
    return;
  }
  if (event.key === " " || event.code === "Space") {
    event.preventDefault();
    handlePause();
    return;
  }
  if (event.key === "Enter" && !state.running) {
    event.preventDefault();
    beginRun();
  }
});

playBtn.addEventListener("click", () => {
  if (state.running && state.paused) {
    handlePause();
    return;
  }
  beginRun();
});

document.querySelectorAll(".pad-btn").forEach((button) => {
  button.addEventListener("click", () => {
    handleDirection(DIRS[button.getAttribute("data-dir")]);
  });
});

let touchStart = null;
canvas.addEventListener("touchstart", (event) => {
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });

canvas.addEventListener("touchend", (event) => {
  if (!touchStart) {
    return;
  }
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;
  if (Math.abs(dx) < 16 && Math.abs(dy) < 16) {
    return;
  }
  if (Math.abs(dx) > Math.abs(dy)) {
    handleDirection(dx > 0 ? DIRS.right : DIRS.left);
  } else {
    handleDirection(dy > 0 ? DIRS.down : DIRS.up);
  }
}, { passive: true });
