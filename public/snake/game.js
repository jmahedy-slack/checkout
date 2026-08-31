(() => {
  const COLS = 20;
  const ROWS = 20;
  const START_TICK_MS = 140;
  const MIN_TICK_MS = 70;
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
  const dirs = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  let snake;
  let direction;
  let queuedDirection;
  let berry;
  let score;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  let running = false;
  let paused = false;
  let lastTick = 0;
  let tickMs = START_TICK_MS;
  let rafId = 0;

  bestEl.textContent = String(best);

  function reset() {
    snake = [
      { x: 8, y: 10 },
      { x: 7, y: 10 },
      { x: 6, y: 10 },
    ];
    direction = dirs.right;
    queuedDirection = dirs.right;
    score = 0;
    tickMs = START_TICK_MS;
    placeBerry();
    updateHud();
  }

  function placeBerry() {
    const taken = new Set(snake.map((part) => `${part.x},${part.y}`));
    let x;
    let y;
    do {
      x = Math.floor(Math.random() * COLS);
      y = Math.floor(Math.random() * ROWS);
    } while (taken.has(`${x},${y}`));
    berry = { x, y };
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    lengthEl.textContent = String(snake.length);
  }

  function opposite(a, b) {
    return a.x + b.x === 0 && a.y + b.y === 0;
  }

  function queueDir(next) {
    if (!opposite(next, direction)) {
      queuedDirection = next;
    }
  }

  function step() {
    direction = queuedDirection;
    const head = snake[0];
    const next = {
      x: head.x + direction.x,
      y: head.y + direction.y,
    };

    const hitWall = next.x < 0 || next.x >= COLS || next.y < 0 || next.y >= ROWS;
    const hitSelf = snake.some((part) => part.x === next.x && part.y === next.y);
    if (hitWall || hitSelf) {
      endGame();
      return;
    }

    snake.unshift(next);
    if (next.x === berry.x && next.y === berry.y) {
      score += 10;
      tickMs = Math.max(MIN_TICK_MS, START_TICK_MS - Math.floor(score / 40) * 8);
      if (score > best) {
        best = score;
        localStorage.setItem(BEST_KEY, String(best));
      }
      placeBerry();
    } else {
      snake.pop();
    }
    updateHud();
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

  function drawBerry() {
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

  function drawSnake() {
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
    if (berry) {
      drawBerry();
    }
    if (snake) {
      drawSnake();
    }
  }

  function loop(now) {
    if (!running) {
      return;
    }
    if (!paused && now - lastTick >= tickMs) {
      step();
      lastTick = now;
    }
    render();
    rafId = requestAnimationFrame(loop);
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
  }

  function startGame() {
    reset();
    running = true;
    paused = false;
    lastTick = performance.now();
    hideOverlay();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function pauseGame() {
    if (!running) {
      return;
    }
    paused = !paused;
    if (paused) {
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
  }

  function endGame() {
    running = false;
    paused = false;
    render();
    showOverlay({
      kicker: "The wild claimed you",
      title: `Score ${score}`,
      copy: score >= best && score > 0
        ? "New best forage. Try another run."
        : "Hit a wall or your own tail. Eat berries to grow — carefully.",
      button: "Play again",
    });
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
    const mapped = keyMap[event.key];
    if (mapped) {
      event.preventDefault();
      if (!running) {
        startGame();
      }
      queueDir(dirs[mapped]);
      return;
    }
    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      if (!running) {
        startGame();
      } else {
        pauseGame();
      }
      return;
    }
    if (event.key === "Enter" && !running) {
      startGame();
    }
  });

  playBtn.addEventListener("click", () => {
    if (running && paused) {
      pauseGame();
      return;
    }
    startGame();
  });

  document.querySelectorAll(".pad-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const dir = button.getAttribute("data-dir");
      if (!running) {
        startGame();
      }
      queueDir(dirs[dir]);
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
    if (!running) {
      startGame();
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      queueDir(dx > 0 ? dirs.right : dirs.left);
    } else {
      queueDir(dy > 0 ? dirs.down : dirs.up);
    }
  }, { passive: true });

  reset();
  render();
})();
