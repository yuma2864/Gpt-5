/* Tetris - HTML5 Canvas implementation
   Features: 7-bag randomizer, next queue, hold, soft/hard drop, scoring, levels,
   gravity curve, DAS/ARR, lock delay, pause/restart. */

'use strict';

// --- Constants ---
const COLS = 10;
const ROWS = 20;
const VISIBLE_ROWS = 20; // playfield visible height
const CELL_SIZE = 30; // pixels per block on main canvas

const GAME_CANVAS = document.getElementById('game-canvas');
const NEXT_CANVAS = document.getElementById('next-canvas');
const HOLD_CANVAS = document.getElementById('hold-canvas');

const overlay = document.getElementById('overlay');
const startOverlay = document.getElementById('start-overlay');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');

const ctx = GAME_CANVAS.getContext('2d');
const nextCtx = NEXT_CANVAS.getContext('2d');
const holdCtx = HOLD_CANVAS.getContext('2d');

// Key settings (approx. Guideline-like)
const DAS_MS = 130; // Delayed Auto Shift
const ARR_MS = 20;  // Auto Repeat Rate (ms per cell) - 0 would be instant
const SOFT_DROP_FACTOR = 20; // multiplier vs gravity
const LOCK_DELAY_MS = 500; // lock delay after touching ground

// Level curve (arecibo-ish): frames per row at 60fps, we will convert to ms
// Using NES-like gravity conversions; simplified to ms per row.
const LEVEL_GRAVITY_MS = [
  1000, 793, 618, 473, 355, 262, 190, 135, 94, 64, // 0-9
  43, 28, 18, 11, 7, 5, 3, 2, 1, 1 // 10-19 (fast)
];

// Scoring values
const SCORE_SINGLE = 100;
const SCORE_DOUBLE = 300;
const SCORE_TRIPLE = 500;
const SCORE_TETRIS = 800;
const SCORE_SOFT_DROP = 1; // per cell
const SCORE_HARD_DROP = 2; // per cell

// Tetromino definitions: 4 rotation states (0, R, 2, L)
// Using matrices (row-major). Colors via CSS variables.
const TETROMINOES = {
  I: {
    color: getComputedStyle(document.documentElement).getPropertyValue('--c-i').trim(),
    shapes: [
      [
        [0,0,0,0],
        [1,1,1,1],
        [0,0,0,0],
        [0,0,0,0]
      ],
      [
        [0,0,1,0],
        [0,0,1,0],
        [0,0,1,0],
        [0,0,1,0]
      ],
      [
        [0,0,0,0],
        [0,0,0,0],
        [1,1,1,1],
        [0,0,0,0]
      ],
      [
        [0,1,0,0],
        [0,1,0,0],
        [0,1,0,0],
        [0,1,0,0]
      ]
    ]
  },
  J: {
    color: getComputedStyle(document.documentElement).getPropertyValue('--c-j').trim(),
    shapes: [
      [
        [1,0,0],
        [1,1,1],
        [0,0,0]
      ],
      [
        [0,1,1],
        [0,1,0],
        [0,1,0]
      ],
      [
        [0,0,0],
        [1,1,1],
        [0,0,1]
      ],
      [
        [0,1,0],
        [0,1,0],
        [1,1,0]
      ]
    ]
  },
  L: {
    color: getComputedStyle(document.documentElement).getPropertyValue('--c-l').trim(),
    shapes: [
      [
        [0,0,1],
        [1,1,1],
        [0,0,0]
      ],
      [
        [0,1,0],
        [0,1,0],
        [0,1,1]
      ],
      [
        [0,0,0],
        [1,1,1],
        [1,0,0]
      ],
      [
        [1,1,0],
        [0,1,0],
        [0,1,0]
      ]
    ]
  },
  O: {
    color: getComputedStyle(document.documentElement).getPropertyValue('--c-o').trim(),
    shapes: [
      [
        [1,1],
        [1,1]
      ],
      [
        [1,1],
        [1,1]
      ],
      [
        [1,1],
        [1,1]
      ],
      [
        [1,1],
        [1,1]
      ]
    ]
  },
  S: {
    color: getComputedStyle(document.documentElement).getPropertyValue('--c-s').trim(),
    shapes: [
      [
        [0,1,1],
        [1,1,0],
        [0,0,0]
      ],
      [
        [0,1,0],
        [0,1,1],
        [0,0,1]
      ],
      [
        [0,0,0],
        [0,1,1],
        [1,1,0]
      ],
      [
        [1,0,0],
        [1,1,0],
        [0,1,0]
      ]
    ]
  },
  T: {
    color: getComputedStyle(document.documentElement).getPropertyValue('--c-t').trim(),
    shapes: [
      [
        [0,1,0],
        [1,1,1],
        [0,0,0]
      ],
      [
        [0,1,0],
        [0,1,1],
        [0,1,0]
      ],
      [
        [0,0,0],
        [1,1,1],
        [0,1,0]
      ],
      [
        [0,1,0],
        [1,1,0],
        [0,1,0]
      ]
    ]
  },
  Z: {
    color: getComputedStyle(document.documentElement).getPropertyValue('--c-z').trim(),
    shapes: [
      [
        [1,1,0],
        [0,1,1],
        [0,0,0]
      ],
      [
        [0,0,1],
        [0,1,1],
        [0,1,0]
      ],
      [
        [0,0,0],
        [1,1,0],
        [0,1,1]
      ],
      [
        [0,1,0],
        [1,1,0],
        [1,0,0]
      ]
    ]
  }
};

// Kick data (basic SRS-like)
const KICKS_STANDARD = [
  [ {x:0,y:0}, {x:-1,y:0}, {x:-1,y:-1}, {x:0,y:2}, {x:-1,y:2} ], // 0->R
  [ {x:0,y:0}, {x:1,y:0}, {x:1,y:1}, {x:0,y:-2}, {x:1,y:-2} ], // R->0
  [ {x:0,y:0}, {x:1,y:0}, {x:1,y:-1}, {x:0,y:2}, {x:1,y:2} ], // R->2
  [ {x:0,y:0}, {x:-1,y:0}, {x:-1,y:1}, {x:0,y:-2}, {x:-1,y:-2} ], // 2->R
  [ {x:0,y:0}, {x:1,y:0}, {x:1,y:-1}, {x:0,y:2}, {x:1,y:2} ], // 2->L
  [ {x:0,y:0}, {x:-1,y:0}, {x:-1,y:1}, {x:0,y:-2}, {x:-1,y:-2} ], // L->2
  [ {x:0,y:0}, {x:-1,y:0}, {x:-1,y:-1}, {x:0,y:2}, {x:-1,y:2} ], // L->0
  [ {x:0,y:0}, {x:1,y:0}, {x:1,y:1}, {x:0,y:-2}, {x:1,y:-2} ], // 0->L
];

const KICKS_I = [
  [ {x:0,y:0}, {x:-2,y:0}, {x:1,y:0}, {x:-2,y:1}, {x:1,y:-2} ],
  [ {x:0,y:0}, {x:2,y:0}, {x:-1,y:0}, {x:2,y:-1}, {x:-1,y:2} ],
  [ {x:0,y:0}, {x:-1,y:0}, {x:2,y:0}, {x:-1,y:-2}, {x:2,y:1} ],
  [ {x:0,y:0}, {x:1,y:0}, {x:-2,y:0}, {x:1,y:2}, {x:-2,y:-1} ],
  [ {x:0,y:0}, {x:2,y:0}, {x:-1,y:0}, {x:2,y:-1}, {x:-1,y:2} ],
  [ {x:0,y:0}, {x:-2,y:0}, {x:1,y:0}, {x:-2,y:1}, {x:1,y:-2} ],
  [ {x:0,y:0}, {x:1,y:0}, {x:-2,y:0}, {x:1,y:2}, {x:-2,y:-1} ],
  [ {x:0,y:0}, {x:-1,y:0}, {x:2,y:0}, {x:-1,y:-2}, {x:2,y:1} ],
];

function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function createMatrix(width, height, fill = 0) {
  const m = new Array(height);
  for (let y = 0; y < height; y++) m[y] = new Array(width).fill(fill);
  return m;
}

// --- Game state ---
let playfield = createMatrix(COLS, ROWS, 0);
let bag = [];
let nextQueue = [];
let holdPiece = null;
let canHold = true;

let current = null; // {type, x, y, r}
let shadowY = 0; // ghost piece y

let score = 0;
let lines = 0;
let level = 1;

let running = false;
let paused = false;
let gameOver = false;

let lastFallAt = 0;
let lastMoveAt = 0;
let lockStartAt = null;

let dasState = { left: false, right: false, leftStart: 0, rightStart: 0, acc: 0 };

// --- RNG and bag ---
const TYPES = ['I','J','L','O','S','T','Z'];

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

function refillBag() {
  const b = TYPES.slice();
  shuffle(b);
  bag.push(...b);
}

function ensureNext(n = 5) {
  while (nextQueue.length < n) {
    if (bag.length === 0) refillBag();
    nextQueue.push(bag.shift());
  }
}

function spawnPiece() {
  const type = nextQueue.shift();
  ensureNext();
  const piece = { type, x: 3, y: -2, r: 0 };
  if (type === 'I') piece.x = 3;
  if (type === 'O') piece.x = 4; // O spawns centered
  current = piece;
  canHold = true;
  lockStartAt = null;
  updateShadow();
  if (collides(current, 0, 0, current.r)) {
    gameOver = true;
    paused = false;
    running = false;
    showOverlay('Game Over', 'Press Enter to restart');
  }
}

// --- Collision and movement ---
function collides(piece, dx, dy, r) {
  const shape = TETROMINOES[piece.type].shapes[r];
  for (let y = 0; y < shape.length; y++) {
    for (let x = 0; x < shape[y].length; x++) {
      if (!shape[y][x]) continue;
      const px = piece.x + dx + x;
      const py = piece.y + dy + y;
      if (px < 0 || px >= COLS || py >= ROWS) return true;
      if (py >= 0 && playfield[py][px]) return true;
    }
  }
  return false;
}

function hardDropLandingY(piece) {
  let y = piece.y;
  while (!collides(piece, 0, (y + 1) - piece.y, piece.r)) y++;
  return y;
}

function mergePiece() {
  const { type, x, y, r } = current;
  const shape = TETROMINOES[type].shapes[r];
  for (let sy = 0; sy < shape.length; sy++) {
    for (let sx = 0; sx < shape[sy].length; sx++) {
      if (!shape[sy][sx]) continue;
      const px = x + sx;
      const py = y + sy;
      if (py >= 0 && py < ROWS && px >= 0 && px < COLS) {
        playfield[py][px] = type;
      }
    }
  }
}

function clearLines() {
  let cleared = 0;
  outer: for (let y = ROWS - 1; y >= 0; y--) {
    for (let x = 0; x < COLS; x++) {
      if (!playfield[y][x]) continue outer;
    }
    // full line
    playfield.splice(y, 1);
    playfield.unshift(new Array(COLS).fill(0));
    cleared++;
    y++; // re-check this row index after shifting
  }
  return cleared;
}

function scoreForClears(c) {
  switch (c) {
    case 1: return SCORE_SINGLE * level;
    case 2: return SCORE_DOUBLE * level;
    case 3: return SCORE_TRIPLE * level;
    case 4: return SCORE_TETRIS * level;
    default: return 0;
  }
}

function tryMove(dx, dy) {
  if (!collides(current, dx, dy, current.r)) {
    current.x += dx;
    current.y += dy;
    updateShadow();
    if (dy > 0) lockStartAt = Date.now();
    return true;
  }
  return false;
}

function rotate(dir) {
  const prevR = current.r;
  const nextR = (current.r + (dir > 0 ? 1 : 3)) % 4;
  const kicks = current.type === 'I' ? KICKS_I : KICKS_STANDARD;
  // Map state pair to kick index 0..7 in our arrays
  const idxMap = {
    '0>1':0, '1>0':1, '1>2':2, '2>1':3, '2>3':4, '3>2':5, '3>0':6, '0>3':7
  };
  const key = `${prevR}>${nextR}`;
  const tests = kicks[idxMap[key]];
  for (const k of tests) {
    if (!collides(current, k.x, k.y, nextR)) {
      current.x += k.x;
      current.y += k.y;
      current.r = nextR;
      updateShadow();
      lockStartAt = Date.now();
      return true;
    }
  }
  return false;
}

function hold() {
  if (!canHold) return;
  canHold = false;
  if (holdPiece == null) {
    holdPiece = current.type;
    spawnPiece();
  } else {
    const tmp = holdPiece;
    holdPiece = current.type;
    current = { type: tmp, x: 3, y: -2, r: 0 };
    if (current.type === 'O') current.x = 4;
    updateShadow();
    if (collides(current, 0, 0, current.r)) {
      gameOver = true;
      showOverlay('Game Over', 'Press Enter to restart');
    }
  }
}

function updateShadow() {
  const savedY = current.y;
  current.y = hardDropLandingY(current);
  shadowY = current.y;
  current.y = savedY;
}

// --- Rendering ---
function clearCanvas(c) {
  c.clearRect(0, 0, GAME_CANVAS.width, GAME_CANVAS.height);
}

function drawCell(context, x, y, color) {
  context.fillStyle = color;
  context.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
  // bevel
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, 4);
  context.fillStyle = 'rgba(0,0,0,0.25)';
  context.fillRect(x * CELL_SIZE, y * CELL_SIZE + CELL_SIZE - 4, CELL_SIZE, 4);
}

function draw() {
  ctx.clearRect(0, 0, GAME_CANVAS.width, GAME_CANVAS.height);

  // board
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const v = playfield[y][x];
      if (v) drawCell(ctx, x, y, TETROMINOES[v].color);
    }
  }

  if (current) {
    // ghost
    const ghostColor = getComputedStyle(document.documentElement)
      .getPropertyValue('--c-ghost').trim();
    const shape = TETROMINOES[current.type].shapes[current.r];
    for (let sy = 0; sy < shape.length; sy++) {
      for (let sx = 0; sx < shape[sy].length; sx++) {
        if (!shape[sy][sx]) continue;
        const gx = current.x + sx;
        const gy = shadowY + sy;
        if (gy >= 0) drawCell(ctx, gx, gy, ghostColor);
      }
    }

    // current piece
    for (let sy = 0; sy < shape.length; sy++) {
      for (let sx = 0; sx < shape[sy].length; sx++) {
        if (!shape[sy][sx]) continue;
        const px = current.x + sx;
        const py = current.y + sy;
        if (py >= 0) drawCell(ctx, px, py, TETROMINOES[current.type].color);
      }
    }
  }

  // grid lines (subtle)
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  for (let x = 1; x < COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(x * CELL_SIZE + 0.5, 0);
    ctx.lineTo(x * CELL_SIZE + 0.5, ROWS * CELL_SIZE);
    ctx.stroke();
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL_SIZE + 0.5);
    ctx.lineTo(COLS * CELL_SIZE, y * CELL_SIZE + 0.5);
    ctx.stroke();
  }

  drawHold();
  drawNext();
}

function drawMini(context, type, offsetX, offsetY, scale) {
  if (!type) return;
  const shape = TETROMINOES[type].shapes[0];
  const color = TETROMINOES[type].color;
  const size = shape.length;
  const block = Math.floor(24 * scale);
  const ox = offsetX + Math.floor((120 - size * block) / 2);
  const oy = offsetY + Math.floor((120 - size * block) / 2);
  context.fillStyle = color;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!shape[y][x]) continue;
      context.fillStyle = color;
      context.fillRect(ox + x * block, oy + y * block, block, block);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(ox + x * block, oy + y * block, block, 3);
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.fillRect(ox + x * block, oy + y * block + block - 3, block, 3);
    }
  }
}

function drawHold() {
  holdCtx.clearRect(0, 0, HOLD_CANVAS.width, HOLD_CANVAS.height);
  drawMini(holdCtx, holdPiece, 0, 0, 1);
}

function drawNext() {
  nextCtx.clearRect(0, 0, NEXT_CANVAS.width, NEXT_CANVAS.height);
  for (let i = 0; i < 5; i++) {
    drawMini(nextCtx, nextQueue[i], 0, i * 72, 0.9);
  }
}

function updateHUD() {
  scoreEl.textContent = String(score);
  linesEl.textContent = String(lines);
  levelEl.textContent = String(level);
}

function showOverlay(title, subtitle) {
  const titleEl = document.getElementById('overlay-title');
  const subEl = document.getElementById('overlay-subtitle');
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = subtitle;
  overlay.classList.remove('hidden');
}
function hideOverlay() { overlay.classList.add('hidden'); }

// --- Game Loop ---
function gravityIntervalMs() {
  const idx = Math.min(level - 1, LEVEL_GRAVITY_MS.length - 1);
  return LEVEL_GRAVITY_MS[idx];
}

function softDropIntervalMs() {
  return Math.max(10, Math.floor(gravityIntervalMs() / SOFT_DROP_FACTOR));
}

function maybeLock() {
  if (!collides(current, 0, 1, current.r)) {
    lockStartAt = null;
    return;
  }
  if (lockStartAt == null) lockStartAt = Date.now();
  if (Date.now() - lockStartAt >= LOCK_DELAY_MS) {
    mergePiece();
    const cleared = clearLines();
    if (cleared > 0) {
      score += scoreForClears(cleared);
      lines += cleared;
      level = 1 + Math.floor(lines / 10);
    }
    updateHUD();
    spawnPiece();
  }
}

function dropOnce() {
  if (!tryMove(0, 1)) {
    maybeLock();
  }
}

let lastGravityAt = 0;
let lastSoftDropAt = 0;

function tick() {
  if (!running || paused) return;
  const now = Date.now();

  // gravity
  const gInt = gravityIntervalMs();
  if (now - lastGravityAt >= gInt) {
    if (!tryMove(0, 1)) {
      maybeLock();
    } else {
      lastGravityAt = now;
    }
  }

  // DAS/ARR movement
  handleAutoShift(now);

  // soft drop timing for score
  if (keys.Down) {
    if (now - lastSoftDropAt >= softDropIntervalMs()) {
      lastSoftDropAt = now;
      if (tryMove(0, 1)) score += SCORE_SOFT_DROP; // score only on successful
      updateHUD();
    }
  }

  draw();
  requestAnimationFrame(tick);
}

function startGame() {
  playfield = createMatrix(COLS, ROWS, 0);
  bag = [];
  nextQueue = [];
  holdPiece = null;
  canHold = true;
  ensureNext();
  ensureNext();
  score = 0; lines = 0; level = 1;
  running = true; paused = false; gameOver = false;
  lastGravityAt = Date.now();
  lastSoftDropAt = Date.now();
  spawnPiece();
  hideOverlay();
  startOverlay.classList.add('hidden');
  updateHUD();
  draw();
  requestAnimationFrame(tick);
}

function restartGame() { startGame(); }

// --- Input ---
const keys = { Left: false, Right: false, Down: false };

function handleKeyDown(e) {
  if (e.repeat) e.preventDefault();
  switch (e.key) {
    case 'Enter':
      if (!running || gameOver) restartGame();
      break;
    case 'p': case 'P':
      if (!running) break;
      paused = !paused;
      if (paused) showOverlay('Paused', 'Press P to resume'); else hideOverlay();
      if (!paused) requestAnimationFrame(tick);
      break;
    case 'ArrowLeft': case 'a': case 'A':
      e.preventDefault();
      keys.Left = true;
      dasState.leftStart = Date.now();
      dasState.left = true; dasState.right = false; // cancel opposite
      moveHoriz(-1);
      break;
    case 'ArrowRight': case 'd': case 'D':
      e.preventDefault();
      keys.Right = true;
      dasState.rightStart = Date.now();
      dasState.right = true; dasState.left = false;
      moveHoriz(1);
      break;
    case 'ArrowDown': case 's': case 'S':
      e.preventDefault();
      keys.Down = true;
      break;
    case ' ': // Hard drop
      e.preventDefault();
      if (!current) break;
      const target = hardDropLandingY(current);
      const dist = target - current.y;
      current.y = target;
      mergePiece();
      score += dist * SCORE_HARD_DROP;
      const cleared = clearLines();
      if (cleared > 0) {
        score += scoreForClears(cleared);
        lines += cleared;
        level = 1 + Math.floor(lines / 10);
      }
      updateHUD();
      spawnPiece();
      break;
    case 'ArrowUp': case 'x': case 'X': // rotate CW
      e.preventDefault();
      rotate(1);
      break;
    case 'z': case 'Z': // rotate CCW
      e.preventDefault();
      rotate(-1);
      break;
    case 'c': case 'C': // hold
    case 'Shift':
      e.preventDefault();
      hold();
      break;
  }
}

function handleKeyUp(e) {
  switch (e.key) {
    case 'ArrowLeft': case 'a': case 'A':
      keys.Left = false; dasState.left = false; break;
    case 'ArrowRight': case 'd': case 'D':
      keys.Right = false; dasState.right = false; break;
    case 'ArrowDown': case 's': case 'S':
      keys.Down = false; break;
  }
}

function moveHoriz(dir) {
  if (tryMove(dir, 0)) {
    lastMoveAt = Date.now();
  }
}

function handleAutoShift(now) {
  // left
  if (dasState.left && !dasState.right) {
    if (now - dasState.leftStart >= DAS_MS) {
      if (now - lastMoveAt >= ARR_MS) {
        if (tryMove(-1, 0)) lastMoveAt = now;
      }
    }
  }
  // right
  if (dasState.right && !dasState.left) {
    if (now - dasState.rightStart >= DAS_MS) {
      if (now - lastMoveAt >= ARR_MS) {
        if (tryMove(1, 0)) lastMoveAt = now;
      }
    }
  }
}

// --- Init ---
window.addEventListener('keydown', handleKeyDown);
window.addEventListener('keyup', handleKeyUp);

// draw initial UI
ensureNext();
updateHUD();
drawHold();
drawNext();
// Show start overlay remains until Enter