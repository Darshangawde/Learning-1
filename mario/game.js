(() => {
  'use strict';

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById('game');
  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext('2d');

  const hudScore = document.getElementById('score');
  const hudLives = document.getElementById('lives');
  const hudMsg = document.getElementById('msg');

  const GAME_WIDTH = canvas.width;   // viewport width
  const GAME_HEIGHT = canvas.height; // viewport height

  // World constants (pixels)
  const GRAVITY_Y = 2200;
  const MOVE_ACCEL = 3200;
  const MAX_SPEED_X = 500;
  const JUMP_SPEED = 900;
  const GROUND_FRICTION = 0.88;

  // Player characteristics
  const PLAYER_WIDTH = 28;
  const PLAYER_HEIGHT = 40;

  // Enemy characteristics
  const GOOMBA_WIDTH = 32;
  const GOOMBA_HEIGHT = 26;
  const GOOMBA_SPEED = 90;

  // Coin characteristics
  const COIN_SIZE = 16;

  // Level data
  const level = createLevel();

  // Camera
  let cameraX = 0;

  // Game state
  const state = {
    score: 0,
    lives: 3,
    running: true,
    won: false,
  };

  const input = createInput();

  const player = {
    x: level.spawn.x,
    y: level.spawn.y,
    vx: 0,
    vy: 0,
    w: PLAYER_WIDTH,
    h: PLAYER_HEIGHT,
    onGround: false,
    justJumped: false,
    invincibleTimer: 0,
  };

  // Timing
  let lastTime = performance.now();
  let accumulator = 0;
  const fixedDt = 1 / 120; // fixed step for stable physics

  requestAnimationFrame(loop);

  function loop(nowMs) {
    if (!state.running) {
      draw();
      requestAnimationFrame(loop);
      return;
    }
    const dt = Math.min(0.05, (nowMs - lastTime) / 1000);
    lastTime = nowMs;
    accumulator += dt;
    while (accumulator >= fixedDt) {
      update(fixedDt);
      accumulator -= fixedDt;
    }
    draw();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    // Player input horizontal
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    player.vx += moveDir * MOVE_ACCEL * dt;
    player.vx = clamp(player.vx, -MAX_SPEED_X, MAX_SPEED_X);

    // Jump
    if ((input.jumpPressed || input.jump) && player.onGround) {
      player.vy = -JUMP_SPEED;
      player.onGround = false;
      player.justJumped = true;
    }

    // Apply gravity
    player.vy += GRAVITY_Y * dt;

    // Integrate X then resolve collisions on X
    player.x += player.vx * dt;
    resolveCollisionsX(player, level.platforms);

    // Integrate Y then resolve collisions on Y
    player.y += player.vy * dt;
    resolveCollisionsY(player, level.platforms);

    // Friction on ground
    if (player.onGround && moveDir === 0) {
      player.vx *= GROUND_FRICTION;
      if (Math.abs(player.vx) < 2) player.vx = 0;
    }

    // Bound to world
    if (player.y > level.height + 200) {
      loseLifeAndRespawn();
    }

    // Coins
    for (let i = level.coins.length - 1; i >= 0; i--) {
      const c = level.coins[i];
      if (rectsOverlap(player, c)) {
        level.coins.splice(i, 1);
        state.score += 100;
        updateHud();
      }
    }

    // Enemies
    for (const e of level.enemies) {
      // Simple ground-following movement
      e.vx = e.dir * GOOMBA_SPEED;
      e.x += e.vx * dt;
      // turn around when hitting walls
      if (resolveEntityCollisionsX(e, level.platforms)) {
        e.dir *= -1;
      }
      // gravity
      e.vy += GRAVITY_Y * dt;
      e.y += e.vy * dt;
      resolveEntityCollisionsY(e, level.platforms);

      // Player vs enemy
      if (rectsOverlap(player, e)) {
        const playerBottom = player.y + player.h;
        const enemyTop = e.y;
        // Stomp if falling onto enemy
        if (player.vy > 0 && playerBottom - enemyTop < 18) {
          e.dead = true;
          player.vy = -0.55 * JUMP_SPEED; // bounce
          state.score += 200;
          updateHud();
        } else if (player.invincibleTimer <= 0) {
          playerHit();
        }
      }
    }
    // Remove dead enemies
    level.enemies = level.enemies.filter(e => !e.dead);

    // Win condition
    if (rectsOverlap(player, level.goal)) {
      state.running = false;
      state.won = true;
      hudMsg.textContent = 'You win! Press R to restart';
    }

    // Camera follows player
    const targetCam = player.x + player.w / 2 - GAME_WIDTH / 2;
    cameraX += (targetCam - cameraX) * 0.12;
    cameraX = clamp(cameraX, 0, level.width - GAME_WIDTH);

    // timers
    if (player.invincibleTimer > 0) player.invincibleTimer -= dt;

    // reset one-frame inputs
    input.jumpPressed = false;
  }

  function draw() {
    // Sky
    ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    drawBackground();

    ctx.save();
    ctx.translate(Math.floor(-cameraX), 0);

    // Platforms
    ctx.fillStyle = '#4c8c4a';
    for (const p of level.platforms) {
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.w, p.h);
      // top highlight
      ctx.fillStyle = '#5fa85d';
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.w, 6);
      ctx.fillStyle = '#4c8c4a';
    }

    // Coins
    for (const c of level.coins) {
      drawCoin(c.x + COIN_SIZE/2, c.y + COIN_SIZE/2);
    }

    // Goal flag
    drawFlag(level.goal);

    // Enemies
    for (const e of level.enemies) {
      drawGoomba(e);
    }

    // Player
    drawPlayer(player);

    ctx.restore();
  }

  function drawBackground() {
    // Simple parallax hills
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    skyGrad.addColorStop(0, '#7bd1ff');
    skyGrad.addColorStop(1, '#b5ecff');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const hillColor = '#9be27d';
    ctx.fillStyle = hillColor;
    const baseY = GAME_HEIGHT - 80;
    const parallax = 0.4;
    const start = cameraX * parallax;
    for (let i = -1; i < 8; i++) {
      const cx = ((i * 240) - (start % 240));
      ctx.beginPath();
      ctx.arc(cx + 120, baseY, 120, Math.PI, 0);
      ctx.fill();
    }
  }

  function drawPlayer(p) {
    const flicker = p.invincibleTimer > 0 && Math.floor(performance.now() / 100) % 2 === 0;
    if (flicker) return;
    ctx.fillStyle = '#e53935'; // body
    ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.w, p.h);
    // hat
    ctx.fillStyle = '#b71c1c';
    ctx.fillRect(Math.floor(p.x - 2), Math.floor(p.y - 8), p.w + 4, 12);
    // face
    ctx.fillStyle = '#ffd6a3';
    ctx.fillRect(Math.floor(p.x + 6), Math.floor(p.y + 8), p.w - 12, 12);
  }

  function drawGoomba(e) {
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(Math.floor(e.x), Math.floor(e.y), e.w, e.h);
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(Math.floor(e.x), Math.floor(e.y + e.h - 6), e.w, 6);
    // eyes
    ctx.fillStyle = '#000';
    ctx.fillRect(Math.floor(e.x + 8), Math.floor(e.y + 8), 4, 4);
    ctx.fillRect(Math.floor(e.x + e.w - 12), Math.floor(e.y + 8), 4, 4);
  }

  function drawCoin(cx, cy) {
    ctx.save();
    ctx.translate(Math.floor(cx), Math.floor(cy));
    const t = (performance.now() % 1000) / 1000;
    const scale = 0.9 + 0.2 * Math.sin(t * Math.PI * 2);
    ctx.scale(scale, 1);
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(0, 0, COIN_SIZE / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffecb3';
    ctx.fillRect(-2, -COIN_SIZE / 3, 4, (2 * COIN_SIZE) / 3);
    ctx.restore();
  }

  function drawFlag(goal) {
    // pole
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(Math.floor(goal.x), Math.floor(goal.y - 100), 6, 100);
    // flag
    ctx.fillStyle = '#43a047';
    ctx.beginPath();
    ctx.moveTo(goal.x + 6, goal.y - 90);
    ctx.lineTo(goal.x + 6 + 26, goal.y - 80);
    ctx.lineTo(goal.x + 6, goal.y - 70);
    ctx.closePath();
    ctx.fill();
  }

  function playerHit() {
    player.invincibleTimer = 1.2;
    state.lives -= 1;
    updateHud();
    if (state.lives <= 0) {
      state.running = false;
      hudMsg.textContent = 'Game over! Press R to restart';
    } else {
      respawnPlayer();
    }
  }

  function loseLifeAndRespawn() {
    if (player.invincibleTimer > 0) return;
    state.lives -= 1;
    updateHud();
    if (state.lives <= 0) {
      state.running = false;
      hudMsg.textContent = 'Game over! Press R to restart';
    } else {
      respawnPlayer();
    }
  }

  function respawnPlayer() {
    player.x = level.spawn.x;
    player.y = level.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    cameraX = clamp(player.x - GAME_WIDTH / 2, 0, level.width - GAME_WIDTH);
  }

  function updateHud() {
    hudScore.textContent = `Score: ${state.score}`;
    hudLives.textContent = `Lives: ${state.lives}`;
    if (state.running && !state.won) hudMsg.textContent = '';
  }

  function resolveCollisionsX(entity, platforms) {
    let collided = false;
    for (const p of platforms) {
      if (rectsOverlap(entity, p)) {
        if (entity.vx > 0) {
          entity.x = p.x - entity.w;
        } else if (entity.vx < 0) {
          entity.x = p.x + p.w;
        }
        entity.vx = 0;
        collided = true;
      }
    }
    return collided;
  }

  function resolveCollisionsY(entity, platforms) {
    entity.onGround = false;
    for (const p of platforms) {
      if (rectsOverlap(entity, p)) {
        if (entity.vy > 0) {
          entity.y = p.y - entity.h;
          entity.vy = 0;
          entity.onGround = true;
        } else if (entity.vy < 0) {
          entity.y = p.y + p.h;
          entity.vy = 0;
        }
      }
    }
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  function createInput() {
    const input = {
      left: false,
      right: false,
      jump: false,
      jumpPressed: false,
    };
    const keymap = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      ArrowUp: 'jump',
      KeyW: 'jump',
      Space: 'jump',
    };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code in keymap) {
        const k = keymap[e.code];
        input[k] = true;
        if (k === 'jump') input.jumpPressed = true;
        e.preventDefault();
      }
      if (e.code === 'KeyR') {
        restart();
      }
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      if (e.code in keymap) {
        const k = keymap[e.code];
        input[k] = false;
        e.preventDefault();
      }
    }, { passive: false });
    return input;
  }

  function restart() {
    // reset level
    const newLevel = createLevel();
    level.platforms = newLevel.platforms;
    level.coins = newLevel.coins;
    level.enemies = newLevel.enemies;
    level.goal = newLevel.goal;
    level.width = newLevel.width;
    level.height = newLevel.height;
    level.spawn = newLevel.spawn;

    state.score = 0;
    state.lives = 3;
    state.running = true;
    state.won = false;
    hudMsg.textContent = '';
    updateHud();
    respawnPlayer();
  }

  function createLevel() {
    // world dimensions
    const width = 3600;
    const height = 1200;

    /** @type {{x:number,y:number,w:number,h:number}[]} */
    const platforms = [];

    // Ground segments
    const groundY = 480;
    for (let i = 0; i < width; i += 360) {
      platforms.push({ x: i, y: groundY, w: 360, h: 60 });
    }

    // Some floating platforms
    platforms.push(
      { x: 240, y: groundY - 120, w: 120, h: 20 },
      { x: 420, y: groundY - 200, w: 120, h: 20 },
      { x: 700, y: groundY - 160, w: 120, h: 20 },
      { x: 980, y: groundY - 120, w: 150, h: 20 },
      { x: 1250, y: groundY - 180, w: 150, h: 20 },
      { x: 1600, y: groundY - 140, w: 120, h: 20 },
      { x: 1900, y: groundY - 220, w: 180, h: 20 },
      { x: 2300, y: groundY - 180, w: 160, h: 20 },
      { x: 2650, y: groundY - 140, w: 120, h: 20 },
    );

    // Stairs
    for (let i = 0; i < 5; i++) {
      platforms.push({ x: 3050 + i * 40, y: groundY - i * 26, w: 38, h: 26 });
    }

    // Coins
    /** @type {{x:number,y:number,w:number,h:number}[]} */
    const coins = [];
    const coinY = groundY - 180;
    for (let i = 0; i < 6; i++) {
      coins.push({ x: 450 + i * 70, y: coinY, w: COIN_SIZE, h: COIN_SIZE });
    }
    coins.push({ x: 1000, y: groundY - 160 - 30, w: COIN_SIZE, h: COIN_SIZE });
    coins.push({ x: 1260, y: groundY - 180 - 30, w: COIN_SIZE, h: COIN_SIZE });
    coins.push({ x: 1900, y: groundY - 220 - 30, w: COIN_SIZE, h: COIN_SIZE });

    // Enemies
    /** @type {{x:number,y:number,w:number,h:number,vx:number,vy:number,dir:number,dead?:boolean}[]} */
    const enemies = [];
    enemies.push(
      { x: 800, y: groundY - GOOMBA_HEIGHT, w: GOOMBA_WIDTH, h: GOOMBA_HEIGHT, vx: 0, vy: 0, dir: -1 },
      { x: 1500, y: groundY - GOOMBA_HEIGHT, w: GOOMBA_WIDTH, h: GOOMBA_HEIGHT, vx: 0, vy: 0, dir: 1 },
      { x: 2200, y: groundY - GOOMBA_HEIGHT, w: GOOMBA_WIDTH, h: GOOMBA_HEIGHT, vx: 0, vy: 0, dir: -1 },
    );

    // Goal
    const goal = { x: width - 140, y: groundY, w: 24, h: 60 };

    // Spawn
    const spawn = { x: 60, y: groundY - PLAYER_HEIGHT };

    return { width, height, platforms, coins, enemies, goal, spawn };
  }

  function resolveEntityCollisionsX(e, platforms) {
    let collided = false;
    for (const p of platforms) {
      if (rectsOverlap(e, p)) {
        if (e.vx > 0) e.x = p.x - e.w;
        else if (e.vx < 0) e.x = p.x + p.w;
        e.vx = 0;
        collided = true;
      }
    }
    return collided;
  }

  function resolveEntityCollisionsY(e, platforms) {
    for (const p of platforms) {
      if (rectsOverlap(e, p)) {
        if (e.vy > 0) {
          e.y = p.y - e.h;
          e.vy = 0;
        } else if (e.vy < 0) {
          e.y = p.y + p.h;
          e.vy = 0;
        }
      }
    }
  }
})();

