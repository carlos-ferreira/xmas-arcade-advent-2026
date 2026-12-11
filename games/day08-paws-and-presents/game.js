(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.PawsPresentsSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'paws-and-presents';
  const W = 480;
  const H = 270;
  const SCALE = 3;
  const HUD_H = 26;

  // 29 x 15 odd-dimensioned braided maze @ 16px tiles = 464 x 240 centered on 480 x 270!
  const COLS = 29;
  const ROWS = 15;
  const TILE = 16;
  const OFF_X = Math.floor((W - COLS * TILE) / 2); // 8
  const OFF_Y = HUD_H + 2; // 28

  const DIRS = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];

  const BIOMES = [
    {
      name: 'SNOWY SUBURB HEDGES',
      floorA: '#1c2e4d', floorB: '#22375c',
      wallMain: '#1b7a3d', wallTop: '#2db55b', wallSnow: '#f7fbff', wallDark: '#0b2e17',
      bgm: 'jingleArcade', iceCount: 2,
    },
    {
      name: 'FROZEN COURTYARD',
      floorA: '#152847', floorB: '#1b3259',
      wallMain: '#3270b3', wallTop: '#58a0e6', wallSnow: '#eef8ff', wallDark: '#102642',
      bgm: 'rooftopDash', iceCount: 5,
    },
    {
      name: 'GRAND ESTATE MAZE',
      floorA: '#261b33', floorB: '#302240',
      wallMain: '#a62932', wallTop: '#d6404b', wallSnow: '#fff6e8', wallDark: '#470c11',
      bgm: 'stealthSpy', iceCount: 3,
    },
    {
      name: 'TOY SHOP WAREHOUSE',
      floorA: '#2b1e16', floorB: '#36261c',
      wallMain: '#8f532a', wallTop: '#bd723e', wallSnow: '#ffd13b', wallDark: '#42210d',
      bgm: 'survivorBlitz', iceCount: 4,
    },
  ];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');
  const tileCenterX = (tx) => tx * TILE + TILE / 2;
  const tileCenterY = (ty) => ty * TILE + TILE / 2;

  class PawsPresentsGame {
    constructor(canvas, shell) {
      this.canvas = canvas;
      this.shell = shell || null;
      this.canvas.width = W * SCALE;
      this.canvas.height = H * SCALE;
      this.displayCtx = canvas.getContext('2d');
      this.displayCtx.imageSmoothingEnabled = false;

      this.buf = document.createElement('canvas');
      this.buf.width = W;
      this.buf.height = H;
      this.ctx = this.buf.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;

      // Offscreen darkness mask for intermittent power blackouts + Santa's Lantern!
      this.lightBuf = document.createElement('canvas');
      this.lightBuf.width = W;
      this.lightBuf.height = H;
      this.lctx = this.lightBuf.getContext('2d');

      this.knitMode = 'full';
      this.common = CoreSprites.common();

      this.input = Input.create({
        onKeyDown: (code) => this.onKeyJustPressed(code),
        onGamepadChange: (active, count) => {
          if (active && this.state === 'title' && count === 1) this.numPlayers = 1;
          this.notifyUI();
        },
        onTouchAction: (name) => {
          if ((this.state === 'title' || this.state === 'gameOver') && (name === 'drop' || name === 'dash')) {
            Audio.sfx.confirm();
            this.startRun();
          }
        },
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') e.preventDefault();
        Audio.unlock();
        const rect = this.canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * W;
        const ly = ((e.clientY - rect.top) / rect.height) * H;
        this.onCanvasClick(lx, ly);
      });

      this.state = 'title';
      this.tick = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      this.numPlayers = 1;
      this.highScore = Storage.getHighScore(GAME_ID, 2500);
      this.bestStage = Storage.getJSON('paws_presents_best_stage', 1) || 1;
      this.newHighScore = false;

      this.stage = 1;
      this.score = 0;
      this.delivered = 0;
      this.quota = 6;
      this.streak = 0;
      this.streakTimer = 0;
      this.phase = 'deliver'; // 'deliver' | 'getaway' | 'stageClear'
      this.phaseTimer = 0;
      this.bannerTimer = 0;
      this.bannerText = '';
      this.bannerSub = '';
      this.expressTimer = 7.0;
      this.boneRespawnTimer = 4.0;

      // Intermittent Holiday Power Blackout & Santa Lantern state
      this.lightState = 'on'; // 'on' | 'flicker' | 'dark'
      this.lightTimer = 12.0;
      this.darkAlpha = 0;

      this.grid = [];
      this.iceTiles = new Set();
      this.spawnTile = { tx: 14, ty: 11 };
      this.players = [];
      this.dogs = [];
      this.trees = [];
      this.chimneys = [];
      this.gates = [];
      this.pickups = [];
      this.droppedItems = [];
      this.footprints = [];
      this.warpEffects = [];
      this.particles = [];
      this.popups = [];
      this.snowflakes = Array.from({ length: 42 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        spd: 12 + Math.random() * 18,
      }));

      this.generateStage(1, true);

      this.lastTs = 0;
      this.accum = 0;
      this.fixedDt = 1 / 60;
      this.boundLoop = this.loop.bind(this);
      global.requestAnimationFrame(this.boundLoop);
    }

    get gamepadActive() { return this.input.gamepadActive; }

    cycleKnitMode() {
      const order = ['full', 'soft', 'off'];
      this.knitMode = order[(order.indexOf(this.knitMode) + 1) % order.length];
      return this.knitMode;
    }

    togglePause() {
      if (this.state === 'playing') { this.state = 'paused'; Audio.sfx.select(); }
      else if (this.state === 'paused') { this.state = 'playing'; Audio.sfx.select(); }
      this.notifyUI();
    }

    notifyUI() {
      if (typeof this.onStateChange === 'function') this.onStateChange();
    }

    returnToTitle() {
      Audio.stopBgm();
      this.state = 'title';
      this.generateStage(1, true);
      Audio.sfx.select();
      this.notifyUI();
    }

    // ===== RANDOM BRAIDED NEIGHBORHOOD MAZE GENERATOR =====
    isWall(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
      return this.grid[ty][tx] === 1;
    }

    buildRandomBraidedGrid() {
      // 1 = wall, 0 = walkable snow corridor
      const g = Array.from({ length: ROWS }, () => Array(COLS).fill(1));

      // Randomized DFS backtracker on odd coordinates
      const startX = 13, startY = 11;
      g[startY][startX] = 0;
      const stack = [[startX, startY]];
      while (stack.length > 0) {
        const [cx, cy] = stack[stack.length - 1];
        const choices = [];
        for (const d of DIRS) {
          const nx = cx + d.dx * 2, ny = cy + d.dy * 2;
          if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && g[ny][nx] === 1) {
            choices.push([nx, ny, cx + d.dx, cy + d.dy]);
          }
        }
        if (choices.length === 0) {
          stack.pop();
        } else {
          const [nx, ny, mx, my] = choices[Math.floor(Math.random() * choices.length)];
          g[my][mx] = 0;
          g[ny][nx] = 0;
          stack.push([nx, ny]);
        }
      }

      // Open Santa's Sleigh Porch at bottom-center (13..15, 11) + clean north exit!
      g[11][13] = 0; g[11][14] = 0; g[11][15] = 0;
      g[10][14] = 0; g[9][14] = 0;

      // Arcade Braiding: remove ~72% of dead-ends so the maze plays with crisp Pac-Man escape loops!
      for (let ty = 1; ty < ROWS - 1; ty += 2) {
        for (let tx = 1; tx < COLS - 1; tx += 2) {
          const openDirs = DIRS.filter((d) => g[ty + d.dy][tx + d.dx] === 0);
          if (openDirs.length === 1 && Math.random() < 0.72) {
            const wallDirs = DIRS.filter((d) => {
              const wx = tx + d.dx, wy = ty + d.dy;
              const nx = tx + d.dx * 2, ny = ty + d.dy * 2;
              return nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && g[wy][wx] === 1;
            });
            if (wallDirs.length > 0) {
              const pick = wallDirs[Math.floor(Math.random() * wallDirs.length)];
              g[ty + pick.dy][tx + pick.dx] = 0;
            }
          }
        }
      }

      // Add ~14 extra interior doorways for juicy cross-corridor chases & flanking routes!
      for (let i = 0; i < 14; i++) {
        const tx = 2 + Math.floor(Math.random() * (COLS - 4));
        const ty = 2 + Math.floor(Math.random() * (ROWS - 4));
        if (g[ty][tx] === 1) {
          const horiz = g[ty][tx - 1] === 0 && g[ty][tx + 1] === 0 && g[ty - 1][tx] === 1 && g[ty + 1][tx] === 1;
          const vert = g[ty - 1][tx] === 0 && g[ty + 1][tx] === 0 && g[ty][tx - 1] === 1 && g[ty][tx + 1] === 1;
          if (horiz || vert) g[ty][tx] = 0;
        }
      }

      return g;
    }

    computeBfsDist(startTx, startTy) {
      const dist = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
      const q = [[startTx, startTy]];
      dist[startTy][startTx] = 0;
      let head = 0;
      while (head < q.length) {
        const [x, y] = q[head++];
        const d0 = dist[y][x];
        for (const d of DIRS) {
          const nx = x + d.dx, ny = y + d.dy;
          if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && this.grid[ny][nx] === 0 && dist[ny][nx] === -1) {
            dist[ny][nx] = d0 + 1;
            q.push([nx, ny]);
          }
        }
      }
      return dist;
    }

    generateStage(stageNum, demoOnly = false) {
      this.stage = stageNum;
      this.biome = BIOMES[(stageNum - 1) % BIOMES.length];
      this.grid = this.buildRandomBraidedGrid();
      this.spawnTile = { tx: 14, ty: 11 };

      const dist = this.computeBfsDist(this.spawnTile.tx, this.spawnTile.ty);
      const walkable = [];
      for (let ty = 1; ty < ROWS - 1; ty++) {
        for (let tx = 1; tx < COLS - 1; tx++) {
          if (dist[ty][tx] >= 0) walkable.push({ tx, ty, d: dist[ty][tx] });
        }
      }
      const shuffle = (arr) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
      };

      const usedKey = new Set([`${this.spawnTile.tx},${this.spawnTile.ty}`, '13,11', '15,11', '14,10']);
      const keyOf = (tx, ty) => `${tx},${ty}`;

      // 1. Place Matching Glowing Warp Chimneys (Left half <-> Right half!)
      this.chimneys = [];
      const leftCands = shuffle(walkable.filter((c) => c.tx <= 8 && c.d >= 6 && !usedKey.has(keyOf(c.tx, c.ty))));
      const rightCands = shuffle(walkable.filter((c) => c.tx >= COLS - 9 && c.d >= 6 && !usedKey.has(keyOf(c.tx, c.ty))));
      const pairs = stageNum >= 2 ? 2 : 1;
      for (let p = 0; p < pairs; p++) {
        const a = leftCands.find((c) => !usedKey.has(keyOf(c.tx, c.ty)) && (p === 0 ? c.ty <= 7 : c.ty >= 7)) || leftCands[p];
        const b = rightCands.find((c) => !usedKey.has(keyOf(c.tx, c.ty)) && (p === 0 ? c.ty >= 7 : c.ty <= 7)) || rightCands[p];
        if (a && b) {
          const idA = this.chimneys.length;
          const idB = idA + 1;
          this.chimneys.push({ tx: a.tx, ty: a.ty, pairIdx: idB, color: p === 0 ? 'cyan' : 'gold' });
          this.chimneys.push({ tx: b.tx, ty: b.ty, pairIdx: idA, color: p === 0 ? 'cyan' : 'gold' });
          usedKey.add(keyOf(a.tx, a.ty));
          usedKey.add(keyOf(b.tx, b.ty));
        }
      }

      // 2. Place Swinging Yard Gates in 1-tile corridor chokepoints!
      this.gates = [];
      const gateCands = shuffle(walkable.filter((c) => {
        if (c.d < 4 || usedKey.has(keyOf(c.tx, c.ty))) return false;
        const hChoke = this.isWall(c.tx, c.ty - 1) && this.isWall(c.tx, c.ty + 1) && !this.isWall(c.tx - 1, c.ty) && !this.isWall(c.tx + 1, c.ty);
        const vChoke = this.isWall(c.tx - 1, c.ty) && this.isWall(c.tx + 1, c.ty) && !this.isWall(c.tx, c.ty - 1) && !this.isWall(c.tx, c.ty + 1);
        return hChoke || vChoke;
      }));
      for (const gc of gateCands) {
        if (this.gates.length >= 4) break;
        if (this.gates.some((g) => Math.hypot(g.tx - gc.tx, g.ty - gc.ty) < 5)) continue;
        const vertical = this.isWall(gc.tx - 1, gc.ty) && this.isWall(gc.tx + 1, gc.ty);
        this.gates.push({ tx: gc.tx, ty: gc.ty, vertical, closedTimer: 0, passedBy: null });
        usedKey.add(keyOf(gc.tx, gc.ty));
      }

      // 3. Paint Frozen Ice Sidewalk Patches!
      this.iceTiles = new Set();
      const iceCands = shuffle(walkable.filter((c) => c.d >= 3 && !usedKey.has(keyOf(c.tx, c.ty))));
      for (let i = 0; i < this.biome.iceCount && i < iceCands.length; i++) {
        const start = iceCands[i];
        this.iceTiles.add(keyOf(start.tx, start.ty));
        for (const d of DIRS) {
          const nx = start.tx + d.dx, ny = start.ty + d.dy;
          if (!this.isWall(nx, ny) && !usedKey.has(keyOf(nx, ny))) {
            this.iceTiles.add(keyOf(nx, ny));
            const nx2 = nx + d.dx, ny2 = ny + d.dy;
            if (!this.isWall(nx2, ny2) && !usedKey.has(keyOf(nx2, ny2))) this.iceTiles.add(keyOf(nx2, ny2));
            break;
          }
        }
      }

      // 4. Place Candidate Delivery Christmas Trees (well spread across the maze!)
      this.trees = [];
      const treeCands = shuffle(walkable.filter((c) => c.d >= 5 && !usedKey.has(keyOf(c.tx, c.ty))));
      const totalTreeSpots = Math.min(12, 8 + stageNum);
      for (const tc of treeCands) {
        if (this.trees.length >= totalTreeSpots) break;
        if (this.trees.some((t) => Math.hypot(t.tx - tc.tx, t.ty - tc.ty) < 3.6)) continue;
        this.trees.push({
          tx: tc.tx, ty: tc.ty,
          state: 'idle', // 'idle' | 'lit' | 'gold' | 'done'
          goldTimer: 0,
        });
        usedKey.add(keyOf(tc.tx, tc.ty));
      }
      // Light 3 active delivery trees!
      this.quota = Math.min(this.trees.length, 5 + stageNum);
      this.delivered = 0;
      this.phase = 'deliver';
      this.streak = 0;
      this.streakTimer = 0;
      this.expressTimer = 6.5;
      this.lightState = 'on';
      this.darkAlpha = 0;
      this.lightTimer = stageNum === 1 ? 999 : Math.max(8.5, 12.0 - stageNum * 0.6);
      for (let i = 0; i < Math.min(3, this.trees.length); i++) this.trees[i].state = 'lit';

      // 5. Place Pickups (Dog Bones, Squeaky Tennis Balls, Hot Cocoa, + Giant Turkey Leg on Boss Stages!)
      this.pickups = [];
      this.droppedItems = [];
      this.footprints = [];
      this.warpEffects = [];
      this.particles = [];
      this.popups = [];

      const freeSpots = shuffle(walkable.filter((c) => c.d >= 3 && !usedKey.has(keyOf(c.tx, c.ty))));
      const addPickup = (type, minDist = 3) => {
        const spot = freeSpots.find((c) => c.d >= minDist && !usedKey.has(keyOf(c.tx, c.ty)));
        if (!spot) return;
        usedKey.add(keyOf(spot.tx, spot.ty));
        this.pickups.push({ type, tx: spot.tx, ty: spot.ty, x: tileCenterX(spot.tx), y: tileCenterY(spot.ty), taken: false });
      };

      for (let i = 0; i < 4; i++) addPickup('bone', 3);
      addPickup('ball', 6);
      if (stageNum >= 2) addPickup('ball', 8);
      addPickup('cocoa', 5);
      const isBossStage = stageNum % 3 === 0;
      if (isBossStage) {
        addPickup('turkey', 7);
        addPickup('turkey', 11);
      }

      // 6. Spawn Neighborhood Guard Dogs (well away from Santa's spawn!)
      this.dogs = [];
      const dogSpots = shuffle(walkable.filter((c) => c.d >= 10));
      const breedPool = stageNum === 1
        ? ['beagle', 'pug', 'bulldog']
        : stageNum === 2
          ? ['beagle', 'greyhound', 'pug', 'bulldog']
          : ['beagle', 'greyhound', 'pug', 'bulldog', 'greyhound'];

      const dogCount = Math.min(5, 2 + Math.floor((stageNum + 1) / 2));
      for (let i = 0; i < dogCount; i++) {
        const breed = breedPool[i % breedPool.length];
        let spot = dogSpots[i % dogSpots.length] || { tx: 3, ty: 1 };
        // Sleepy Bulldog loves guarding right beside a lit tree!
        if (breed === 'bulldog' && this.trees[i % this.trees.length]) {
          const tr = this.trees[i % this.trees.length];
          spot = { tx: tr.tx, ty: tr.ty };
        }
        this.dogs.push(this.makeDog(breed, spot.tx, spot.ty));
      }

      if (isBossStage) {
        const bossSpot = dogSpots[dogCount % dogSpots.length] || { tx: 14, ty: 1 };
        this.dogs.push(this.makeDog('stBernard', bossSpot.tx, bossSpot.ty));
      }

      // 7. Reset / Position Players on the Spawn Porch!
      if (demoOnly || this.players.length === 0) {
        this.players = [this.makePlayer(0)];
        if (this.numPlayers === 2) this.players.push(this.makePlayer(1));
      } else {
        this.players.forEach((p, idx) => {
          const sx = this.spawnTile.tx + (this.players.length === 2 ? (idx === 0 ? -1 : 1) : 0);
          p.x = tileCenterX(sx);
          p.y = tileCenterY(this.spawnTile.ty);
          p.bones = Math.max(3, p.bones);
          p.invuln = 2.0;
          p.warpCd = 0;
          p.dashTimer = 0;
          p.dashCd = 0;
          p.lanternFlare = 0;
          p.dogpiled = 0;
          p.alive = true;
          p.hearts = Math.min(p.maxHearts, p.hearts + 1);
        });
      }

      if (!demoOnly) {
        this.showBanner(
          isBossStage ? `STAGE ${stageNum} - MEGA ST. BERNARD!` : `STAGE ${stageNum} - ${this.biome.name}`,
          isBossStage ? `DELIVER ${this.quota} PRESENTS - FEED TURKEY LEG TO BOSS!` : `DELIVER ${this.quota} PRESENTS - DROP BONES TO STALL DOGS!`
        );
      }
    }

    makePlayer(idx) {
      const sx = this.spawnTile.tx + (this.numPlayers === 2 ? (idx === 0 ? -1 : 1) : 0);
      return {
        index: idx,
        isElf: idx === 1,
        label: idx === 0 ? 'P1' : 'P2',
        x: tileCenterX(sx),
        y: tileCenterY(this.spawnTile.ty),
        vx: 0, vy: 0,
        facingX: 1, facingY: 0,
        hearts: 3,
        maxHearts: 3,
        alive: true,
        invuln: 2.0,
        bones: 3,
        maxBones: 5,
        specialItem: null, // 'ball' | 'turkey' | null
        dashTimer: 0,
        dashCd: 0,
        warpCd: 0,
        lanternFlare: 0,
        dogpiled: 0,
        footprintCd: 0.2,
        animTime: 0,
      };
    }

    makeDog(breed, tx, ty) {
      const speedBoost = 1 + Math.min(0.35, (this.stage - 1) * 0.06);
      const baseSpeed = breed === 'greyhound' ? 46 : breed === 'bulldog' ? 50 : breed === 'stBernard' ? 44 : breed === 'pug' ? 48 : 45;
      return {
        breed,
        isBoss: breed === 'stBernard',
        x: tileCenterX(tx),
        y: tileCenterY(ty),
        dirX: 1, dirY: 0,
        homeTx: tx, homeTy: ty,
        speed: baseSpeed * speedBoost,
        state: breed === 'bulldog' ? 'sleep' : 'patrol', // 'patrol' | 'sleep' | 'zoomPrep' | 'zoom' | 'munch' | 'stun'
        stateTimer: 0,
        zoomDirX: 0, zoomDirY: 0,
        munchTarget: null,
        bossFed: 0,
        barkCd: 4.5,
        barkWave: 0,
        facing: 1,
        animTime: Math.random() * 5,
      };
    }

    startRun() {
      this.state = 'playing';
      this.score = 0;
      this.newHighScore = false;
      this.players = [];
      this.generateStage(1, false);
      Audio.startBgm(this.biome.bgm);
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2) return;
      this.numPlayers = 2;
      const p1 = this.players[0];
      const p2 = this.makePlayer(1);
      if (p1) { p2.x = p1.x; p2.y = p1.y; }
      p2.invuln = 2.5;
      this.players.push(p2);
      this.spawnBurst(p2.x, p2.y, '#3dff72', 12);
      this.addPopup('P2 ELF JOINED!', p2.x, p2.y - 10, '#3dff72');
      Audio.sfx.confirm();
    }

    showBanner(text, sub) {
      this.bannerText = text;
      this.bannerSub = sub;
      this.bannerTimer = 1.85;
    }

    // ===== INPUT HANDLING =====
    onKeyJustPressed(code) {
      if (code === 'KeyM') { Audio.toggleMute(); this.notifyUI(); return; }
      if (code === 'KeyB') { Audio.toggleBgm(); this.notifyUI(); return; }
      if (code === 'KeyN') { this.cycleKnitMode(); this.notifyUI(); return; }

      if (this.state === 'title') {
        if (code === 'Escape' && this.shell) { this.shell.goHome(); return; }
        if (code === 'Digit1') { this.numPlayers = 1; Audio.sfx.select(); }
        else if (code === 'Digit2') { this.numPlayers = 2; Audio.sfx.select(); }
        else if (code === 'Tab') { this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select(); }
        else if (code === 'Enter' || code === 'Space' || code === 'KeyF') { Audio.sfx.confirm(); this.startRun(); }
        return;
      }

      if (this.state === 'playing') {
        if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
        if (this.numPlayers === 1 && (code === 'KeyK' || code === 'KeyL' || code === 'ShiftRight' || code === 'Numpad0')) {
          this.dropInPlayer2();
        }
        return;
      }

      if (this.state === 'paused') {
        if (code === 'KeyP' || code === 'Escape' || code === 'Space' || code === 'Enter') this.togglePause();
        else if (code === 'KeyR') { Audio.sfx.confirm(); this.startRun(); }
        else if (code === 'KeyT') this.returnToTitle();
        return;
      }

      if (this.state === 'gameOver') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') { Audio.sfx.confirm(); this.startRun(); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
      }
    }

    onCanvasClick(lx, ly) {
      if (this.state === 'title') {
        if (ly >= 132 && ly <= 156) {
          if (lx >= 110 && lx <= 232) { this.numPlayers = 1; Audio.sfx.select(); return; }
          if (lx >= 248 && lx <= 370) { this.numPlayers = 2; Audio.sfx.select(); return; }
        }
        if (ly >= 186 && ly <= 220 && lx >= 120 && lx <= 360) { Audio.sfx.confirm(); this.startRun(); }
      } else if (this.state === 'paused') {
        if (ly >= 164 && ly <= 190) {
          if (lx < W / 2) { Audio.sfx.confirm(); this.startRun(); }
          else this.returnToTitle();
          return;
        }
        this.togglePause();
      } else if (this.state === 'gameOver') {
        if (ly >= 205) this.returnToTitle();
        else { Audio.sfx.confirm(); this.startRun(); }
      }
    }

    handleGamepadMenus() {
      const [p0] = this.input.padStates;
      if (this.state === 'title') {
        if (p0) {
          if (p0.just.left || p0.just.right || p0.just.y || p0.just.view) {
            this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select();
          }
          if (p0.just.a || p0.just.start) { Audio.sfx.confirm(); this.startRun(); return; }
          if (p0.just.b && this.shell) { this.shell.goHome(); return; }
        }
        if (this.input.isPad1Independent('start')) { this.numPlayers = 2; Audio.sfx.select(); }
        return;
      }
      if (this.state === 'playing') {
        if (p0 && p0.just.start) { this.togglePause(); return; }
        if (p0 && p0.just.view) { this.cycleKnitMode(); this.notifyUI(); }
        if (this.numPlayers === 1 && this.input.isPad1Independent('start')) this.dropInPlayer2();
        return;
      }
      if (this.state === 'paused') {
        if (p0 && (p0.just.a || p0.just.start)) this.togglePause();
        else if (p0 && p0.just.x) { Audio.sfx.confirm(); this.startRun(); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
        else if (p0 && p0.just.lb) { Audio.toggleBgm(); this.notifyUI(); }
        else if (p0 && p0.just.rb) { this.cycleKnitMode(); this.notifyUI(); }
        return;
      }
      if (this.state === 'gameOver') {
        if (p0 && (p0.just.a || p0.just.start)) { Audio.sfx.confirm(); this.startRun(); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
      }
    }

    readPlayerInput(pIdx) {
      const held = this.input.keysDown;
      const pressed = this.input.keysPressed;
      const th = this.input.touchDown;
      const tp = this.input.touchPressed;
      const solo = this.players.length === 1;

      let mx = 0, my = 0, dropJust = false, dashJust = false;
      if (pIdx === 0) {
        if (held.has('KeyA') || (solo && held.has('ArrowLeft')) || th.left) mx -= 1;
        if (held.has('KeyD') || (solo && held.has('ArrowRight')) || th.right) mx += 1;
        if (held.has('KeyW') || (solo && held.has('ArrowUp')) || th.up) my -= 1;
        if (held.has('KeyS') || (solo && held.has('ArrowDown')) || th.down) my += 1;
        dropJust = pressed.has('Space') || pressed.has('KeyF') || pressed.has('KeyX') || (solo && (pressed.has('KeyJ') || pressed.has('Enter'))) || !!tp.drop;
        dashJust = pressed.has('ShiftLeft') || pressed.has('KeyE') || pressed.has('KeyC') || !!tp.dash;
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        if (held.has('ArrowLeft') && kbOk('ArrowLeft')) mx -= 1;
        if (held.has('ArrowRight') && kbOk('ArrowRight')) mx += 1;
        if (held.has('ArrowUp') && kbOk('ArrowUp')) my -= 1;
        if (held.has('ArrowDown') && kbOk('ArrowDown')) my += 1;
        dropJust = pressed.has('KeyK') || pressed.has('KeyL') || (pressed.has('Enter') && kbOk('Enter')) || pressed.has('Numpad0');
        dashJust = pressed.has('ShiftRight') || pressed.has('Slash');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) mx = -1;
        else if (pad.curr.right) mx = 1;
        if (pad.curr.up) my = -1;
        else if (pad.curr.down) my = 1;
        if (pad.just.a || pad.just.x || pad.just.rt) dropJust = true;
        if (pad.just.b || pad.just.y || pad.just.rb || pad.just.lb) dashJust = true;
      }
      return { mx, my, dropJust, dashJust };
    }

    // ===== CORE LOOP & SIMULATION =====
    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.score))) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      if (this.stage > this.bestStage) {
        this.bestStage = this.stage;
        Storage.setJSON('paws_presents_best_stage', this.bestStage);
      }
      const stars = this.stage >= 4 ? 3 : this.stage >= 3 ? 2 : this.stage >= 2 ? 1 : 0;
      if (stars > 0) Storage.setStars(GAME_ID, stars);
    }

    loop(ts) {
      if (!this.lastTs) this.lastTs = ts;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.accum += dt;
      while (this.accum >= this.fixedDt) {
        this.input.pollGamepads();
        this.handleGamepadMenus();
        this.update(this.fixedDt);
        this.input.endFrame();
        this.accum -= this.fixedDt;
      }
      this.render();
      global.requestAnimationFrame(this.boundLoop);
    }

    update(dt) {
      this.tick++;
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);

      for (const fl of this.snowflakes) {
        fl.y += fl.spd * dt;
        fl.x -= 6 * dt;
        if (fl.y > H) { fl.y = HUD_H; fl.x = Math.random() * W; }
        if (fl.x < 0) fl.x = W;
      }

      if (this.state !== 'playing') return;

      if (this.phase === 'stageClear') {
        this.phaseTimer -= dt;
        this.updateParticlesAndPopups(dt);
        if (this.phaseTimer <= 0) {
          this.generateStage(this.stage + 1, false);
          Audio.startBgm(this.biome.bgm);
          this.updateRecords();
        }
        return;
      }

      if (this.streakTimer > 0) {
        this.streakTimer -= dt;
        if (this.streakTimer <= 0) this.streak = 0;
      }

      // Periodic Flashing Gold Express Tree (3X Score + Free Squeaky Ball/Bone!)
      if (this.phase === 'deliver') {
        this.expressTimer -= dt;
        if (this.expressTimer <= 0) {
          this.expressTimer = 11.5;
          const lit = this.trees.filter((t) => t.state === 'lit');
          if (lit.length > 0 && !this.trees.some((t) => t.state === 'gold')) {
            const pick = lit[Math.floor(Math.random() * lit.length)];
            pick.state = 'gold';
            pick.goldTimer = 10.0;
            Audio.sfx.alertBlip();
            this.addPopup('GOLD EXPRESS 3X!', tileCenterX(pick.tx), tileCenterY(pick.ty) - 10, '#ffd13b');
          }
        }
        for (const tr of this.trees) {
          if (tr.state === 'gold') {
            tr.goldTimer -= dt;
            if (tr.goldTimer <= 0) tr.state = 'lit';
          }
        }
      }

      // Keep plenty of Bones available in the maze so Santa is never stuck!
      this.boneRespawnTimer -= dt;
      if (this.boneRespawnTimer <= 0) {
        this.boneRespawnTimer = 4.2;
        const activeBones = this.pickups.filter((pk) => !pk.taken && pk.type === 'bone').length;
        const heldBones = this.players.reduce((s, p) => s + (p.alive ? p.bones : 0), 0);
        if (activeBones < 3 && heldBones < 4) {
          this.spawnRandomPickup('bone');
        }
      }

      // Update Intermittent Holiday Power Blackout cycle & Mario-Underground Music Switch!
      this.updateLightingCycle(dt);

      // Update Gates
      for (const gt of this.gates) {
        if (gt.closedTimer > 0) gt.closedTimer = Math.max(0, gt.closedTimer - dt);
      }

      // Update Footprints
      for (let i = this.footprints.length - 1; i >= 0; i--) {
        this.footprints[i].life -= dt;
        if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
      }

      // Update Players
      for (const p of this.players) this.updatePlayer(p, dt);

      // Update Dropped Bones / Bouncing Squeaky Balls / Turkey Legs!
      this.updateDroppedItems(dt);

      // Update Dogs
      for (const d of this.dogs) this.updateDog(d, dt);

      this.updateParticlesAndPopups(dt);
      this.updateRecords();

      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    spawnRandomPickup(type) {
      const cands = [];
      for (let ty = 1; ty < ROWS - 1; ty++) {
        for (let tx = 1; tx < COLS - 1; tx++) {
          if (this.grid[ty][tx] !== 0) continue;
          if (this.pickups.some((pk) => !pk.taken && pk.tx === tx && pk.ty === ty)) continue;
          if (this.trees.some((t) => t.tx === tx && t.ty === ty)) continue;
          cands.push({ tx, ty });
        }
      }
      if (cands.length === 0) return;
      const pick = cands[Math.floor(Math.random() * cands.length)];
      this.pickups.push({ type, tx: pick.tx, ty: pick.ty, x: tileCenterX(pick.tx), y: tileCenterY(pick.ty), taken: false });
    }

    canWalkPixel(px, py, isDog = false) {
      const r = isDog ? 5.2 : 5.0;
      const pts = [
        [px - r, py - r], [px + r, py - r],
        [px - r, py + r], [px + r, py + r],
      ];
      for (const [cx, cy] of pts) {
        const tx = Math.floor(cx / TILE);
        const ty = Math.floor(cy / TILE);
        if (this.isWall(tx, ty)) return false;
        if (isDog) {
          for (const gt of this.gates) {
            if (gt.closedTimer > 0 && gt.tx === tx && gt.ty === ty) return false;
          }
        }
      }
      return true;
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.warpCd > 0) p.warpCd = Math.max(0, p.warpCd - dt);
      if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.lanternFlare > 0) p.lanternFlare = Math.max(0, p.lanternFlare - dt);

      // 2P Friendly "Slobbery Dogpile!" Rescue State
      if (p.dogpiled > 0) {
        p.dogpiled -= dt;
        const buddy = this.players.find((o) => o !== p && o.alive && o.dogpiled <= 0);
        if (buddy && Math.hypot(buddy.x - p.x, buddy.y - p.y) < 16) {
          p.dogpiled = 0;
          p.invuln = 2.2;
          this.score += 250;
          Audio.sfx.unlock();
          this.spawnBurst(p.x, p.y, '#3dff72', 12);
          this.addPopup('RESCUED! +250', p.x, p.y - 10, '#3dff72');
          return;
        }
        if (p.dogpiled <= 0) {
          // Shakes free automatically at the cost of 1 heart
          this.hurtPlayer(p, true);
        }
        return;
      }

      const inp = this.readPlayerInput(p.index);

      // Turbo Cocoa Dash!
      if (inp.dashJust && p.dashCd <= 0) {
        p.dashTimer = 0.38;
        p.dashCd = 3.0;
        Audio.sfx.jump();
        this.spawnBurst(p.x, p.y, '#6be6ff', 8);
      }

      // Drop Bone / Toss Squeaky Ball / Drop Giant Turkey Leg!
      if (inp.dropJust) {
        this.useActionItem(p);
      }

      // Compute speed (Ice boost + Dash boost!)
      const ptx = Math.floor(p.x / TILE);
      const pty = Math.floor(p.y / TILE);
      const onIce = this.iceTiles.has(`${ptx},${pty}`);
      let speed = 72;
      if (onIce) speed *= 1.42;
      if (p.dashTimer > 0) speed *= 1.62;

      // Arcade Corner-Assist Movement (never snags on maze walls!)
      let dx = inp.mx, dy = inp.my;
      if (dx !== 0 || dy !== 0) {
        if (dx !== 0) p.facingX = Math.sign(dx);
        if (dy !== 0) p.facingY = Math.sign(dy);
        if (dx !== 0 && dy === 0) p.facingY = 0;
        if (dy !== 0 && dx === 0) p.facingX = 0;

        const step = speed * dt;
        let movedX = false, movedY = false;

        if (dx !== 0) {
          const nx = p.x + dx * step;
          if (this.canWalkPixel(nx, p.y, false)) {
            p.x = nx; movedX = true;
          } else {
            // Smoothly slide toward corridor center Y to round the corner!
            const cy = tileCenterY(pty);
            if (!this.isWall(ptx + Math.sign(dx), pty) && Math.abs(p.y - cy) <= 7.5) {
              p.y += Math.sign(cy - p.y) * Math.min(Math.abs(cy - p.y), step * 1.15);
            }
          }
        }
        if (dy !== 0) {
          const ny = p.y + dy * step;
          if (this.canWalkPixel(p.x, ny, false)) {
            p.y = ny; movedY = true;
          } else {
            // Smoothly slide toward corridor center X to round the corner!
            const cx = tileCenterX(ptx);
            if (!this.isWall(ptx, pty + Math.sign(dy)) && Math.abs(p.x - cx) <= 7.5) {
              p.x += Math.sign(cx - p.x) * Math.min(Math.abs(cx - p.x), step * 1.15);
            }
          }
        }

        if (movedX || movedY) {
          p.footprintCd -= dt;
          if (p.footprintCd <= 0) {
            p.footprintCd = 0.24;
            this.footprints.push({ x: p.x, y: p.y, life: 5.5, owner: p.index });
            if (this.footprints.length > 48) this.footprints.shift();
          }
          if (onIce && this.tick % 4 === 0) {
            this.spawnBurst(p.x, p.y + 4, '#6be6ff', 1);
          }
        }
      }

      // Check Swinging Yard Gates (pass through -> SLAMS behind Santa!)
      const curTx = Math.floor(p.x / TILE);
      const curTy = Math.floor(p.y / TILE);
      for (const gt of this.gates) {
        if (gt.tx === curTx && gt.ty === curTy) {
          gt.passedBy = p.index;
        } else if (gt.passedBy === p.index && Math.hypot(p.x - tileCenterX(gt.tx), p.y - tileCenterY(gt.ty)) > 11) {
          gt.passedBy = null;
          gt.closedTimer = 3.2;
          Audio.sfx.door();
          this.spawnBurst(tileCenterX(gt.tx), tileCenterY(gt.ty), '#ffd13b', 6);
          // Bonk any pursuing dog right beside the slamming gate!
          for (const d of this.dogs) {
            if (Math.hypot(d.x - tileCenterX(gt.tx), d.y - tileCenterY(gt.ty)) < 20) {
              d.state = 'stun';
              d.stateTimer = 2.8;
              this.score += 100;
              Audio.sfx.bat();
              this.spawnBurst(d.x, d.y, '#ffd13b', 9);
              this.addPopup('GATE BONK! +100', d.x, d.y - 10, '#ffd13b');
            }
          }
        }
      }

      // Check Matching Warp Chimneys!
      if (p.warpCd <= 0) {
        for (const ch of this.chimneys) {
          if (Math.hypot(p.x - tileCenterX(ch.tx), p.y - tileCenterY(ch.ty)) < 7.5) {
            const dest = this.chimneys[ch.pairIdx];
            if (dest) {
              const col = ch.color === 'cyan' ? '#6be6ff' : '#ffd13b';
              const fromX = tileCenterX(ch.tx), fromY = tileCenterY(ch.ty);
              const toX = tileCenterX(dest.tx), toY = tileCenterY(dest.ty);
              this.spawnBurst(fromX, fromY, col, 12);
              p.x = toX;
              p.y = toY;
              p.warpCd = 1.6;
              p.invuln = Math.max(p.invuln, 0.85);
              this.warpEffects.push({ x1: fromX, y1: fromY, x2: toX, y2: toY, color: col, life: 0.95, maxLife: 0.95, playerIdx: p.index });
              Audio.sfx.unlock();
              this.spawnBurst(toX, toY, col, 16);
              this.addPopup('HERE!', toX, toY - 12, col);
              break;
            }
          }
        }
      }

      // Collect Pickups (Bones, Squeaky Tennis Balls, Hot Cocoa, Giant Turkey Leg!)
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        if (Math.hypot(p.x - pk.x, p.y - pk.y) < 11) {
          pk.taken = true;
          Audio.sfx.pickup();
          if (pk.type === 'bone') {
            p.bones = Math.min(p.maxBones, p.bones + 1);
            this.score += 50;
            this.addPopup('+1 BONE!', pk.x, pk.y - 8, '#f7f8fc');
          } else if (pk.type === 'ball') {
            p.specialItem = 'ball';
            this.score += 100;
            this.addPopup('SQUEAKY BALL!', pk.x, pk.y - 8, '#c8ff2e');
          } else if (pk.type === 'turkey') {
            p.specialItem = 'turkey';
            this.score += 150;
            this.addPopup('GIANT TURKEY LEG!', pk.x, pk.y - 8, '#ff9f43');
          } else if (pk.type === 'cocoa') {
            p.dashCd = 0;
            p.dashTimer = 1.2;
            p.lanternFlare = 4.0;
            p.hearts = Math.min(p.maxHearts, p.hearts + 1);
            this.score += 100;
            this.addPopup('TURBO COCOA!', pk.x, pk.y - 8, '#ff77a8');
          }
          this.spawnBurst(pk.x, pk.y, '#ffd13b', 7);
        }
      }

      // Deliver Presents to Lit & Express Gold Christmas Trees!
      if (this.phase === 'deliver') {
        for (const tr of this.trees) {
          if (tr.state !== 'lit' && tr.state !== 'gold') continue;
          const tx = tileCenterX(tr.tx), ty = tileCenterY(tr.ty);
          if (Math.hypot(p.x - tx, p.y - ty) < 12) {
            const wasGold = tr.state === 'gold';
            tr.state = 'done';
            this.delivered++;
            this.streak = this.streakTimer > 0 ? Math.min(5, this.streak + 1) : 1;
            this.streakTimer = 6.5;
            const mult = (wasGold ? 3 : 1) * this.streak;
            const pts = 150 * mult;
            this.score += pts;
            p.lanternFlare = Math.max(p.lanternFlare, 2.5);
            Audio.sfx.giftDrop();
            this.spawnBurst(tx, ty, wasGold ? '#ffd13b' : '#ff4d5a', 14);
            this.addPopup(
              wasGold ? `EXPRESS! +${pts}` : this.streak > 1 ? `${this.streak}X STREAK +${pts}` : `DELIVERED +${pts}`,
              tx, ty - 10, wasGold ? '#ffd13b' : '#3dff72'
            );
            if (wasGold) {
              if (!p.specialItem) p.specialItem = 'ball';
              else p.bones = Math.min(p.maxBones, p.bones + 1);
            }

            // Light another idle tree if quota remains!
            if (this.delivered >= this.quota) {
              this.triggerGetawayPhase();
            } else {
              const idle = this.trees.filter((t) => t.state === 'idle');
              if (idle.length > 0) {
                idle[Math.floor(Math.random() * idle.length)].state = 'lit';
              }
            }
            break;
          }
        }
      } else if (this.phase === 'getaway') {
        // Touch Santa's Getaway Sleigh at the Spawn Porch to escape!
        const sx = tileCenterX(this.spawnTile.tx), sy = tileCenterY(this.spawnTile.ty);
        if (Math.hypot(p.x - sx, p.y - sy) < 14) {
          this.phase = 'stageClear';
          this.phaseTimer = 1.9;
          this.lightState = 'on';
          this.darkAlpha = 0;
          const bonus = 500 + this.stage * 150;
          this.score += bonus;
          Audio.sfx.stageClear();
          this.spawnBurst(sx, sy, '#ffd13b', 22);
          this.spawnBurst(sx, sy, '#3dff72', 16);
          this.showBanner(`NEIGHBORHOOD CLEARED!`, `ESCAPE BONUS +${bonus} - NEXT MAZE INCOMING!`);
        }
      }
    }

    triggerGetawayPhase() {
      this.phase = 'getaway';
      for (const tr of this.trees) {
        if (tr.state === 'lit' || tr.state === 'gold') tr.state = 'idle';
      }
      // Wake up all sleepy bulldogs for the thrilling finale!
      for (const d of this.dogs) {
        if (d.state === 'sleep') d.state = 'patrol';
      }
      Audio.sfx.exfilReady();
      this.showBanner('SLEIGH READY - GETAWAY!', 'FOLLOW YOUR LANTERN BACK TO THE SLEIGH!');
      // Dramatic power outage right as Getaway starts!
      if (this.lightState === 'on') this.triggerPowerFlicker();
    }

    triggerPowerFlicker() {
      this.lightState = 'flicker';
      this.lightTimer = 1.05;
      Audio.sfx.fuse();
      if (this.bannerTimer <= 0) this.showBanner('POWER FLICKERING!', '');
    }

    updateLightingCycle(dt) {
      if (this.lightState === 'on') {
        this.darkAlpha = Math.max(0, this.darkAlpha - dt * 3.8);
        this.lightTimer -= dt;
        if (this.lightTimer <= 0) {
          this.triggerPowerFlicker();
        }
      } else if (this.lightState === 'flicker') {
        // Stutter-flicker warning before darkness drops!
        this.darkAlpha = (Math.floor(this.tick / 4) % 2 === 0) ? 0.65 : 0.1;
        this.lightTimer -= dt;
        if (this.lightTimer <= 0) {
          this.lightState = 'dark';
          const isGetaway = this.phase === 'getaway';
          this.lightTimer = isGetaway ? (this.stage === 1 ? 4.8 : 5.6) : Math.min(9.5, 6.8 + this.stage * 0.6);
          Audio.startBgm('blackout');
          this.showBanner(isGetaway ? 'LIGHTS OUT - GET TO SLEIGH!' : 'LIGHTS OUT - LANTERN ON!', '');
        }
      } else if (this.lightState === 'dark') {
        this.darkAlpha = Math.min(0.9, this.darkAlpha + dt * 3.2);
        this.lightTimer -= dt;
        if (this.lightTimer <= 0) {
          this.lightState = 'on';
          const isGetaway = this.phase === 'getaway';
          this.lightTimer = isGetaway ? 2.6 : Math.max(8.5, 12.0 - this.stage * 0.5);
          Audio.sfx.unlock();
          Audio.startBgm(this.biome.bgm);
          this.showBanner('LIGHTS BACK ON!', '');
        }
      }
    }

    useActionItem(p) {
      if (p.specialItem === 'ball') {
        p.specialItem = null;
        const dx = p.facingX || (p.facingY === 0 ? 1 : 0);
        const dy = p.facingY;
        const mag = Math.hypot(dx, dy) || 1;
        this.droppedItems.push({
          type: 'ball',
          x: p.x, y: p.y,
          vx: (dx / mag) * 145,
          vy: (dy / mag) * 145,
          rollTimer: 0.65,
          life: 6.2,
          lureRadius: 145,
          stallDur: 5.5,
        });
        Audio.sfx.toss();
        this.addPopup('SQUEAKY TOSS!', p.x, p.y - 10, '#c8ff2e');
        this.rescueNearbyDogpiled(p.x, p.y, 58);
      } else if (p.specialItem === 'turkey') {
        p.specialItem = null;
        this.droppedItems.push({
          type: 'turkey',
          x: p.x, y: p.y,
          vx: 0, vy: 0, rollTimer: 0,
          life: 16.0,
          lureRadius: 120,
          stallDur: 8.0,
        });
        Audio.sfx.munch();
        this.addPopup('TURKEY FEAST!', p.x, p.y - 10, '#ff9f43');
        this.rescueNearbyDogpiled(p.x, p.y, 58);
      } else if (p.bones > 0) {
        p.bones--;
        this.droppedItems.push({
          type: 'bone',
          x: p.x, y: p.y,
          vx: 0, vy: 0, rollTimer: 0,
          life: 15.0,
          lureRadius: 46,
          stallDur: 5.0,
        });
        Audio.sfx.hide();
        this.spawnBurst(p.x, p.y, '#f7f8fc', 5);
        this.rescueNearbyDogpiled(p.x, p.y, 44);
      } else {
        Audio.sfx.creak();
        this.addPopup('OUT OF BONES!', p.x, p.y - 10, '#ff77a8');
      }
    }

    rescueNearbyDogpiled(x, y, radius) {
      for (const pl of this.players) {
        if (pl.alive && pl.dogpiled > 0 && Math.hypot(pl.x - x, pl.y - y) <= radius) {
          pl.dogpiled = 0;
          pl.invuln = 2.0;
          this.score += 250;
          Audio.sfx.unlock();
          this.addPopup('BONE RESCUE! +250', pl.x, pl.y - 10, '#3dff72');
        }
      }
    }

    updateDroppedItems(dt) {
      for (let i = this.droppedItems.length - 1; i >= 0; i--) {
        const it = this.droppedItems[i];
        it.life -= dt;
        if (it.rollTimer > 0) {
          it.rollTimer -= dt;
          const nx = it.x + it.vx * dt;
          const ny = it.y + it.vy * dt;
          if (!this.isWall(Math.floor(nx / TILE), Math.floor(it.y / TILE))) it.x = nx;
          else { it.vx = -it.vx * 0.7; Audio.sfx.ballBounce(); }
          if (!this.isWall(Math.floor(it.x / TILE), Math.floor(ny / TILE))) it.y = ny;
          else { it.vy = -it.vy * 0.7; Audio.sfx.ballBounce(); }
        }
        if (it.life <= 0) this.droppedItems.splice(i, 1);
      }
    }

    // ===== 4 DOG BREEDS + MEGA ST. BERNARD AI =====
    hasLineOfSight(ax, ay, bx, by) {
      const tx1 = Math.floor(ax / TILE), ty1 = Math.floor(ay / TILE);
      const tx2 = Math.floor(bx / TILE), ty2 = Math.floor(by / TILE);
      if (tx1 === tx2) {
        const lo = Math.min(ty1, ty2), hi = Math.max(ty1, ty2);
        for (let y = lo; y <= hi; y++) if (this.isWall(tx1, y)) return false;
        return true;
      }
      if (ty1 === ty2) {
        const lo = Math.min(tx1, tx2), hi = Math.max(tx1, tx2);
        for (let x = lo; x <= hi; x++) if (this.isWall(x, ty1)) return false;
        return true;
      }
      return false;
    }

    chooseDogDir(d, targetX, targetY) {
      const tx = Math.floor(d.x / TILE);
      const ty = Math.floor(d.y / TILE);
      const valid = [];
      for (const dir of DIRS) {
        const nx = tx + dir.dx, ny = ty + dir.dy;
        if (this.isWall(nx, ny)) continue;
        if (this.gates.some((g) => g.closedTimer > 0 && g.tx === nx && g.ty === ny)) continue;
        valid.push(dir);
      }
      if (valid.length === 0) return { dx: 0, dy: 0 };
      // Avoid sudden 180° reversals unless it's a dead end
      const nonReverse = valid.filter((dir) => !(dir.dx === -d.dirX && dir.dy === -d.dirY));
      const pool = nonReverse.length > 0 ? nonReverse : valid;

      let best = pool[0], bestDist = Infinity;
      for (const dir of pool) {
        const cx = tileCenterX(tx + dir.dx), cy = tileCenterY(ty + dir.dy);
        const dist = Math.hypot(targetX - cx, targetY - cy);
        if (dist < bestDist) { bestDist = dist; best = dir; }
      }
      return best;
    }

    updateDog(d, dt) {
      d.animTime += dt;
      if (d.barkWave > 0) d.barkWave = Math.max(0, d.barkWave - dt * 2.2);

      // Happy Munching or Gate-Bonk Stun!
      if (d.state === 'munch' || d.state === 'stun') {
        d.stateTimer -= dt;
        if (d.stateTimer <= 0) {
          d.state = 'patrol';
          d.munchTarget = null;
        }
        return;
      }

      // Check Distraction Items (Squeaky Ball, Giant Turkey Leg, Dog Bone!)
      let lure = null;
      let lureDist = Infinity;
      for (const it of this.droppedItems) {
        const dist = Math.hypot(it.x - d.x, it.y - d.y);
        if (dist < it.lureRadius && dist < lureDist) {
          lureDist = dist;
          lure = it;
        }
      }

      // If dog reaches the Bone / Squeaky Ball / Turkey Leg -> HAPPY MUNCH!
      if (lure && lureDist < 12) {
        d.state = 'munch';
        d.munchTarget = lure.type;
        if (d.isBoss) {
          if (lure.type === 'turkey') {
            d.stateTimer = 8.0;
            lure.life = 0;
            this.score += 400;
            this.addPopup('BOSS FEAST! 8s', d.x, d.y - 14, '#ffd13b');
          } else if (lure.type === 'ball') {
            d.stateTimer = 4.5;
            this.addPopup('BIG FETCH!', d.x, d.y - 14, '#c8ff2e');
          } else {
            d.bossFed++;
            lure.life = 0;
            d.stateTimer = d.bossFed >= 3 ? 8.0 : 2.6;
            if (d.bossFed >= 3) { d.bossFed = 0; this.addPopup('BOSS FULL! ZZZ!', d.x, d.y - 14, '#6be6ff'); }
            else this.addPopup('CRUNCH!', d.x, d.y - 14, '#f7f8fc');
          }
        } else {
          d.stateTimer = lure.stallDur;
          if (lure.type === 'bone' || lure.type === 'turkey') lure.life = 0;
          this.score += 75;
          this.addPopup(lure.type === 'ball' ? 'PLAYING!' : 'MUNCH!', d.x, d.y - 10, '#ff77a8');
        }
        Audio.sfx.munch();
        this.spawnBurst(d.x, d.y, '#ff77a8', 6);
        return;
      }

      // Find nearest free living player
      const living = this.players.filter((p) => p.alive && p.dogpiled <= 0);
      if (living.length === 0) return;
      let targetP = living[0], pDist = Infinity;
      for (const p of living) {
        const dd = Math.hypot(p.x - d.x, p.y - d.y);
        if (dd < pDist) { pDist = dd; targetP = p; }
      }

      // Sleepy Bulldog naps until Santa gets close (or gets lured by a Bone/Ball)!
      if (d.state === 'sleep') {
        if (pDist < 58 || lure) {
          d.state = 'patrol';
          Audio.sfx.bark();
          this.addPopup('WOOF!', d.x, d.y - 10, '#ff4d5a');
        }
        return;
      }
      if (d.breed === 'bulldog' && !lure && this.phase === 'deliver' && pDist > 148) {
        d.state = 'sleep';
        return;
      }

      // Mega St. Bernard periodic festive bark shockwave!
      if (d.isBoss) {
        d.barkCd -= dt;
        if (d.barkCd <= 0) {
          d.barkCd = 5.2;
          d.barkWave = 1.0;
          Audio.sfx.bark();
          this.triggerShake(0.14, 2.0);
        }
      }

      // Greyhound Zoomie Sprint Telegraph + Hallway Dash!
      if (d.breed === 'greyhound' && !lure) {
        if (d.state === 'zoomPrep') {
          d.stateTimer -= dt;
          if (d.stateTimer <= 0) { d.state = 'zoom'; d.stateTimer = 1.3; }
          return;
        }
        if (d.state === 'zoom') {
          d.stateTimer -= dt;
          const spd = d.speed * 1.65;
          const nx = d.x + d.zoomDirX * spd * dt;
          const ny = d.y + d.zoomDirY * spd * dt;
          if (this.canWalkPixel(nx, ny, true) && d.stateTimer > 0) {
            d.x = nx; d.y = ny;
          } else {
            d.state = 'patrol';
          }
          this.checkDogCatchPlayer(d, living);
          return;
        }
        if (pDist < 120 && this.hasLineOfSight(d.x, d.y, targetP.x, targetP.y)) {
          d.state = 'zoomPrep';
          d.stateTimer = 0.24;
          const dx = targetP.x - d.x, dy = targetP.y - d.y;
          d.zoomDirX = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
          d.zoomDirY = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
          Audio.sfx.bark();
          this.addPopup('ZOOMIE!', d.x, d.y - 10, '#6be6ff');
          return;
        }
      }

      // Pick breed-specific chase target!
      let goalX = targetP.x, goalY = targetP.y;
      if (lure) {
        goalX = lure.x; goalY = lure.y;
      } else if (d.breed === 'pug') {
        // Pug flanks 3 tiles AHEAD of Santa!
        goalX = targetP.x + targetP.facingX * TILE * 3;
        goalY = targetP.y + targetP.facingY * TILE * 3;
      } else if (d.breed === 'beagle' && this.footprints.length > 0) {
        // Beagle sniffs the freshest snow footprint within 6 tiles!
        let bestFp = null;
        for (let i = this.footprints.length - 1; i >= 0; i--) {
          const fp = this.footprints[i];
          if (Math.hypot(fp.x - d.x, fp.y - d.y) < TILE * 6) { bestFp = fp; break; }
        }
        if (bestFp) { goalX = bestFp.x; goalY = bestFp.y; }
      }

      // Move smoothly along corridors & choose turns cleanly at tile centers!
      const tx = Math.floor(d.x / TILE);
      const ty = Math.floor(d.y / TILE);
      const cx = tileCenterX(tx), cy = tileCenterY(ty);
      const nearCenter = Math.abs(d.x - cx) < 2.2 && Math.abs(d.y - cy) < 2.2;
      const spd = d.speed * (lure ? 1.2 : 1.0);
      const step = spd * dt;

      if (nearCenter || !this.canWalkPixel(d.x + d.dirX * step, d.y + d.dirY * step, true)) {
        const chosen = this.chooseDogDir(d, goalX, goalY);
        if (chosen.dx !== d.dirX || chosen.dy !== d.dirY) {
          d.x = cx; d.y = cy;
          d.dirX = chosen.dx; d.dirY = chosen.dy;
        }
      }

      const nx = d.x + d.dirX * step;
      const ny = d.y + d.dirY * step;
      if (this.canWalkPixel(nx, ny, true)) {
        d.x = nx; d.y = ny;
      } else {
        d.dirX = -d.dirX; d.dirY = -d.dirY;
      }
      if (d.dirX !== 0) d.facing = d.dirX;

      this.checkDogCatchPlayer(d, living);
    }

    checkDogCatchPlayer(d, living) {
      const catchDist = d.isBoss ? 12 : 9.5;
      for (const p of living) {
        if (p.invuln > 0) continue;
        if (Math.hypot(p.x - d.x, p.y - d.y) < catchDist) {
          const hasFreeBuddy = this.players.some((o) => o !== p && o.alive && o.dogpiled <= 0);
          if (hasFreeBuddy) {
            p.dogpiled = 6.0;
            d.state = 'stun';
            d.stateTimer = 1.6;
            Audio.sfx.bark();
            this.addPopup('DOGPILE! SAVE ME!', p.x, p.y - 12, '#ff77a8');
          } else {
            this.hurtPlayer(p, false);
            d.state = 'stun';
            d.stateTimer = 1.6;
          }
          break;
        }
      }
    }

    hurtPlayer(p, fromDogpile) {
      if (p.invuln > 0 && !fromDogpile) return;
      p.hearts--;
      p.invuln = 2.3;
      this.streak = 0;
      Audio.sfx.hurt();
      this.triggerShake(0.22, 3.5);
      this.input.rumble(p.index, 130, 0.65, 0.55);
      this.spawnBurst(p.x, p.y, '#ff4d5a', 12);
      if (p.hearts <= 0) {
        p.alive = false;
        this.addPopup('CAUGHT!', p.x, p.y - 10, '#ff4d5a');
      } else {
        this.addPopup('LICKED! -1 HEART', p.x, p.y - 10, '#ff77a8');
      }
    }

    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 20 + Math.random() * 55;
        this.particles.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, color, life: 0.35 + Math.random() * 0.25 });
      }
    }

    addPopup(text, x, y, color = '#ffd13b') {
      this.popups.push({ text, x, y, color, life: 1.05 });
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }

    updateParticlesAndPopups(dt) {
      for (let i = this.warpEffects.length - 1; i >= 0; i--) {
        this.warpEffects[i].life -= dt;
        if (this.warpEffects[i].life <= 0) this.warpEffects.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= dt;
        pop.y -= 18 * dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    // ===== CRISP KNITTED PIXEL-ART RENDERING =====
    drawSprite(spr, cx, cy, flipLeft = false, scale = 1) {
      const img = flipLeft ? spr.left : spr.right;
      const w = spr.w * scale, h = spr.h * scale;
      this.ctx.drawImage(img, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
    }

    render() {
      const ctx = this.ctx;
      ctx.fillStyle = '#0c1528';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      if (this.shakeTimer > 0) {
        ctx.translate(Math.round((Math.random() - 0.5) * this.shakeMag), Math.round((Math.random() - 0.5) * this.shakeMag));
      }

      this.renderMaze(ctx);
      this.renderEntities(ctx);
      this.renderDarknessAndLantern(ctx);
      this.renderOverlaysAboveDark(ctx);

      // Gentle falling snow overlay
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (const fl of this.snowflakes) ctx.fillRect(Math.round(fl.x), Math.round(fl.y), 1, 1);

      ctx.restore();

      this.renderHUD(ctx);
      if (this.state === 'title') this.renderTitle(ctx);
      else if (this.state === 'paused') this.renderPause(ctx);
      else if (this.state === 'gameOver') this.renderGameOver(ctx);

      // Upscale 3x crisp to 1440x810 display canvas + optional knitted sweater stitch texture!
      CoreSprites.present(this.displayCtx, this.buf, this.knitMode, SCALE);
    }

    renderMaze(ctx) {
      const b = this.biome;
      for (let ty = 0; ty < ROWS; ty++) {
        for (let tx = 0; tx < COLS; tx++) {
          const px = OFF_X + tx * TILE;
          const py = OFF_Y + ty * TILE;
          if (this.grid[ty][tx] === 1) {
            // Cozy snow-topped neighborhood wall / hedge / brick!
            ctx.fillStyle = b.wallDark;
            ctx.fillRect(px, py, TILE, TILE);
            ctx.fillStyle = b.wallMain;
            ctx.fillRect(px + 1, py + 2, TILE - 2, TILE - 3);
            ctx.fillStyle = b.wallTop;
            ctx.fillRect(px + 1, py + 2, TILE - 2, 5);
            ctx.fillStyle = b.wallSnow;
            ctx.fillRect(px, py, TILE, 3);
            // Twinkling holiday fairy lights on alternating hedge corners!
            if ((tx + ty) % 5 === 0) {
              const bulbCols = ['#ff4d5a', '#ffd13b', '#6be6ff', '#3dff72'];
              ctx.fillStyle = bulbCols[(tx + ty + Math.floor(this.tick / 20)) % 4];
              ctx.fillRect(px + 6, py + 6, 3, 2);
            }
          } else {
            // Walkable moonlit cobblestone corridor (high contrast against snow walls, bones & characters!)
            const isIce = this.iceTiles.has(`${tx},${ty}`);
            ctx.fillStyle = isIce ? '#3db5e6' : ((tx + ty) % 2 === 0 ? b.floorA : b.floorB);
            ctx.fillRect(px, py, TILE, TILE);
            // Crisp drop-shadow cast from wall directly above!
            if (ty > 0 && this.grid[ty - 1][tx] === 1) {
              ctx.fillStyle = 'rgba(5, 10, 22, 0.36)';
              ctx.fillRect(px, py, TILE, 3);
            }
            if (isIce) {
              ctx.fillStyle = '#d6f7ff';
              ctx.fillRect(px + 2, py + 3, 6, 2);
              ctx.fillRect(px + 9, py + 10, 5, 2);
            }
          }
        }
      }

      // Highlight Santa's Sleigh Porch at spawn!
      const spx = OFF_X + this.spawnTile.tx * TILE;
      const spy = OFF_Y + this.spawnTile.ty * TILE;
      ctx.fillStyle = this.phase === 'getaway' && Math.floor(this.tick / 10) % 2 === 0 ? 'rgba(61, 255, 114, 0.55)' : 'rgba(255, 209, 59, 0.28)';
      ctx.fillRect(spx - TILE, spy, TILE * 3, TILE);
      ctx.strokeStyle = this.phase === 'getaway' ? '#3dff72' : 'rgba(255, 209, 59, 0.65)';
      ctx.strokeRect(spx - TILE + 0.5, spy + 0.5, TILE * 3 - 1, TILE - 1);

      // Footprints (Beagle scent trail — glowing pale frost dots on dark corridor!)
      for (const fp of this.footprints) {
        ctx.fillStyle = `rgba(170, 220, 255, ${clamp(fp.life / 5.5, 0, 0.65)})`;
        ctx.fillRect(Math.round(OFF_X + fp.x - 1), Math.round(OFF_Y + fp.y + 3), 2, 2);
      }

      // Warp Chimneys
      for (const ch of this.chimneys) {
        const cx = OFF_X + tileCenterX(ch.tx), cy = OFF_Y + tileCenterY(ch.ty);
        const spr = ch.color === 'cyan' ? GameSprites.chimneyCyan : GameSprites.chimneyGold;
        this.drawSprite(spr, cx, cy, false, 1);
      }

      // Swinging Yard Gates
      for (const gt of this.gates) {
        const gx = OFF_X + gt.tx * TILE, gy = OFF_Y + gt.ty * TILE;
        if (gt.closedTimer > 0) {
          ctx.fillStyle = '#d92128';
          if (gt.vertical) ctx.fillRect(gx, gy + 5, TILE, 6);
          else ctx.fillRect(gx + 5, gy, 6, TILE);
          ctx.fillStyle = '#ffd13b';
          if (gt.vertical) ctx.fillRect(gx + 2, gy + 7, TILE - 4, 2);
          else ctx.fillRect(gx + 7, gy + 2, 2, TILE - 4);
        } else {
          // Open gate hinge bars on the edges
          ctx.fillStyle = '#a8642c';
          if (gt.vertical) { ctx.fillRect(gx, gy + 2, 3, 12); ctx.fillRect(gx + TILE - 3, gy + 2, 3, 12); }
          else { ctx.fillRect(gx + 2, gy, 12, 3); ctx.fillRect(gx + 2, gy + TILE - 3, 12, 3); }
        }
      }

      // Delivery Christmas Trees!
      for (const tr of this.trees) {
        if (tr.state === 'idle') continue;
        const cx = OFF_X + tileCenterX(tr.tx), cy = OFF_Y + tileCenterY(tr.ty);
        if (tr.state === 'lit' || tr.state === 'gold') {
          const isGold = tr.state === 'gold';
          const pulse = Math.sin(this.tick * 0.22) * 1.5;
          ctx.fillStyle = isGold ? 'rgba(255, 209, 59, 0.28)' : 'rgba(61, 255, 114, 0.24)';
          ctx.beginPath();
          ctx.arc(cx, cy, 8 + pulse * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isGold ? '#ffd13b' : '#3dff72';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, 8 + pulse * 0.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.lineWidth = 1;
          this.drawSprite(isGold ? GameSprites.treeGold : GameSprites.treeLit, cx, cy - 1, false, 1.12);
          // Bold bobbing arrow marker above lit tree!
          const ay = Math.round(cy - 11 + pulse);
          ctx.fillStyle = isGold ? '#ffd13b' : '#ff4d5a';
          ctx.fillRect(cx - 3, ay - 2, 6, 2);
          ctx.fillRect(cx - 1, ay, 2, 2);
        } else if (tr.state === 'done') {
          this.drawSprite(GameSprites.treeDone, cx, cy, false, 1);
        }
      }

      // Getaway Sleigh when all presents delivered!
      if (this.phase === 'getaway' || this.phase === 'stageClear') {
        const sx = OFF_X + tileCenterX(this.spawnTile.tx);
        const sy = OFF_Y + tileCenterY(this.spawnTile.ty);
        if (this.phase === 'getaway') {
          const ringR = 8 + ((this.tick * 0.7) % 18);
          ctx.strokeStyle = `rgba(61, 255, 114, ${clamp(1 - (ringR - 8) / 18, 0.15, 0.9)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(sx, sy, ringR, 0, Math.PI * 2); ctx.stroke();
          ctx.lineWidth = 1;
        }
        this.drawSprite(GameSprites.sleigh, sx, sy, false, 1.15);
        if (this.phase === 'getaway' && Math.floor(this.tick / 12) % 2 === 0) {
          Font.draw(ctx, 'EXIT!', sx, sy - 13, '#3dff72', 1, 'center', '#0b1426');
        }
      }
    }

    renderEntities(ctx) {
      // Pickups on floor (with glowing high-contrast halo rings!)
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const cx = OFF_X + pk.x, cy = OFF_Y + pk.y + Math.sin(this.tick * 0.14 + pk.tx) * 1.2;
        const glow = pk.type === 'ball' ? 'rgba(200, 255, 46, 0.34)'
          : pk.type === 'turkey' ? 'rgba(255, 159, 67, 0.36)'
            : pk.type === 'cocoa' ? 'rgba(255, 119, 168, 0.34)'
              : 'rgba(255, 255, 255, 0.22)';
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(cx, OFF_Y + pk.y, 6.5, 0, Math.PI * 2); ctx.fill();
        const spr = pk.type === 'ball' ? GameSprites.ball
          : pk.type === 'turkey' ? GameSprites.turkey
            : pk.type === 'cocoa' ? this.common.cocoa
              : GameSprites.bone;
        this.drawSprite(spr, cx, cy, false, 1.15);
      }

      // Dropped Bones, Bouncing Squeaky Balls & Turkey Legs!
      for (const it of this.droppedItems) {
        const cx = OFF_X + it.x, cy = OFF_Y + it.y;
        ctx.fillStyle = it.type === 'ball' ? 'rgba(200, 255, 46, 0.32)' : 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
        if (it.type === 'ball') {
          ctx.strokeStyle = 'rgba(200, 255, 46, 0.65)';
          ctx.beginPath(); ctx.arc(cx, cy, 5 + (this.tick % 12), 0, Math.PI * 2); ctx.stroke();
        }
        const spr = it.type === 'ball' ? GameSprites.ball : it.type === 'turkey' ? GameSprites.turkey : GameSprites.bone;
        this.drawSprite(spr, cx, cy, false, 1.15);
      }

      // Guard Dogs & Mega St. Bernard!
      for (const d of this.dogs) {
        const cx = OFF_X + d.x, cy = OFF_Y + d.y;
        if (d.barkWave > 0) {
          ctx.strokeStyle = `rgba(255, 209, 59, ${d.barkWave})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, (1 - d.barkWave) * 44 + 8, 0, Math.PI * 2); ctx.stroke();
        }
        // Soft ground shadow + subtle danger aura on active chasing dogs!
        ctx.fillStyle = d.state === 'munch' ? 'rgba(255, 119, 168, 0.26)' : d.state === 'sleep' ? 'rgba(0, 0, 0, 0.35)' : 'rgba(255, 77, 90, 0.28)';
        ctx.beginPath(); ctx.arc(cx, cy + 2, d.isBoss ? 10 : 6.8, 0, Math.PI * 2); ctx.fill();

        const f = Math.floor(d.animTime * 8) % 2 === 0;
        let spr = f ? GameSprites.beagle1 : GameSprites.beagle2;
        if (d.breed === 'greyhound') spr = f ? GameSprites.greyhound1 : GameSprites.greyhound2;
        else if (d.breed === 'bulldog') spr = d.state === 'sleep' ? GameSprites.bulldogSleep : GameSprites.bulldog1;
        else if (d.breed === 'pug') spr = f ? GameSprites.pug1 : GameSprites.pug2;
        else if (d.breed === 'stBernard') spr = f ? GameSprites.stBernard1 : GameSprites.stBernard2;

        const scale = d.isBoss ? 1.45 : 1.15;
        this.drawSprite(spr, cx, cy, d.facing < 0, scale);

        // Hilarious Dog Status Bubbles!
        if (d.state === 'munch') {
          Font.draw(ctx, 'YUM!', cx, cy - 13, '#ff77a8', 1, 'center', '#0b1426');
        } else if (d.state === 'stun') {
          Font.draw(ctx, 'BONK!', cx, cy - 13, '#ffd13b', 1, 'center', '#0b1426');
        } else if (d.state === 'sleep' && Math.floor(this.tick / 20) % 2 === 0) {
          Font.draw(ctx, 'ZZZ', cx, cy - 12, '#9cb2db', 1, 'center', '#0b1426');
        } else if (d.state === 'zoomPrep' || d.state === 'zoom') {
          Font.draw(ctx, '!', cx, cy - 13, '#ff4d5a', 1, 'center', '#0b1426');
        }
      }

      // Players (P1 Santa & P2 Elf — crisp bright spotlight ring so you never lose track of Santa!)
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.invuln > 0 && Math.floor(this.tick / 4) % 2 === 0) continue;
        const cx = OFF_X + p.x, cy = OFF_Y + p.y;
        ctx.fillStyle = p.isElf ? 'rgba(61, 255, 114, 0.28)' : 'rgba(255, 209, 59, 0.30)';
        ctx.beginPath(); ctx.arc(cx, cy + 2, 7.5, 0, Math.PI * 2); ctx.fill();
        const f = Math.floor(p.animTime * 9) % 2 === 0;
        const spr = p.isElf
          ? (f ? GameSprites.elf1 : GameSprites.elf2)
          : (f ? GameSprites.santa1 : GameSprites.santa2);
        if (p.dashTimer > 0) {
          ctx.fillStyle = 'rgba(107, 230, 255, 0.45)';
          ctx.fillRect(Math.round(cx - 8), Math.round(cy - 8), 16, 16);
        }
        this.drawSprite(spr, cx, cy - 1, p.facingX < 0, 1.15);
        if (p.dogpiled > 0) {
          ctx.strokeStyle = '#ff77a8';
          ctx.strokeRect(Math.round(cx - 8), Math.round(cy - 8), 16, 16);
          Font.draw(ctx, 'HELP!', cx, cy - 14, '#ff77a8', 1, 'center', '#0b1426');
        }
      }

      // Particles
      for (const pt of this.particles) {
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(OFF_X + pt.x), Math.round(OFF_Y + pt.y), 2, 2);
      }
    }

    renderDarknessAndLantern(ctx) {
      if (this.darkAlpha <= 0.02 || !this.lctx) return;
      const lctx = this.lctx;
      lctx.clearRect(0, 0, W, H);
      lctx.globalCompositeOperation = 'source-over';
      lctx.fillStyle = `rgba(4, 8, 20, ${this.darkAlpha.toFixed(3)})`;
      lctx.fillRect(0, HUD_H, W, H - HUD_H);

      // Carve soft radial light pools with destination-out!
      lctx.globalCompositeOperation = 'destination-out';
      const punchLight = (cx, cy, r, strength = 1) => {
        if (typeof lctx.createRadialGradient === 'function') {
          const g = lctx.createRadialGradient(cx, cy, r * 0.16, cx, cy, r);
          g.addColorStop(0, `rgba(0,0,0,${strength})`);
          g.addColorStop(0.65, `rgba(0,0,0,${(strength * 0.72).toFixed(2)})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          lctx.fillStyle = g;
        } else {
          lctx.fillStyle = 'rgba(0,0,0,1)';
        }
        lctx.beginPath();
        lctx.arc(cx, cy, r, 0, Math.PI * 2);
        lctx.fill();
      };

      const flicker = Math.sin(this.tick * 0.35) * 2.5 + Math.cos(this.tick * 0.8) * 1.2;

      // 1. Santa & P2 Elf Warm Flickering Lanterns!
      for (const p of this.players) {
        if (!p.alive) continue;
        const lx = OFF_X + p.x + p.facingX * 10;
        const ly = OFF_Y + p.y + p.facingY * 10;
        const radius = 58 + (p.lanternFlare > 0 ? 22 : 0) + flicker;
        punchLight(lx, ly, radius, 1.0);
        punchLight(OFF_X + p.x, OFF_Y + p.y, 34, 1.0);
      }

      // 2. Lit / Gold Christmas Trees shine like cozy beacons through the dark!
      for (const tr of this.trees) {
        if (tr.state === 'lit' || tr.state === 'gold') {
          punchLight(OFF_X + tileCenterX(tr.tx), OFF_Y + tileCenterY(tr.ty), tr.state === 'gold' ? 28 : 22, 0.88);
        }
      }

      // 3. Matching Warp Chimneys glow softly
      for (const ch of this.chimneys) {
        punchLight(OFF_X + tileCenterX(ch.tx), OFF_Y + tileCenterY(ch.ty), 19, 0.82);
      }

      // 4. Getaway Sleigh blazes bright during Getaway!
      if (this.phase === 'getaway' || this.phase === 'stageClear') {
        punchLight(OFF_X + tileCenterX(this.spawnTile.tx), OFF_Y + tileCenterY(this.spawnTile.ty), 46 + flicker, 0.96);
      }

      // 5. Active Squeaky Balls & Turkey Legs glow in the dark!
      for (const it of this.droppedItems) {
        if (it.type === 'ball' || it.type === 'turkey') {
          punchLight(OFF_X + it.x, OFF_Y + it.y, 24, 0.85);
        }
      }

      lctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.lightBuf, 0, 0);

      // Cozy warm golden lantern tint right around Santa & Elf!
      for (const p of this.players) {
        if (!p.alive) continue;
        const lx = OFF_X + p.x + p.facingX * 8;
        const ly = OFF_Y + p.y + p.facingY * 8;
        ctx.fillStyle = `rgba(255, 206, 84, ${(this.darkAlpha * 0.14).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 44 + flicker, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderOverlaysAboveDark(ctx) {
      // Glowing Dog Eyes peering out of the shadows when lights are out!
      if (this.darkAlpha > 0.35) {
        for (const d of this.dogs) {
          const cx = OFF_X + d.x, cy = OFF_Y + d.y;
          const eyeOffX = d.facing < 0 ? -3 : 1;
          const eyeCol = d.state === 'munch' ? '#ff77a8'
            : d.state === 'stun' ? '#ffd13b'
              : d.breed === 'greyhound' ? '#6be6ff'
                : d.isBoss ? '#ffd13b'
                  : '#ff4d5a';

          if (d.state === 'sleep') {
            if (Math.floor(this.tick / 20) % 2 === 0) {
              Font.draw(ctx, 'ZZZ', cx, cy - 11, '#9cb2db', 1, 'center', '#050a16');
            }
          } else {
            const ew = d.isBoss ? 3 : 2;
            const gap = d.isBoss ? 5 : 3;
            // Subtle outer glow halo behind the dog's eyes!
            ctx.fillStyle = eyeCol;
            ctx.globalAlpha = clamp(this.darkAlpha * 0.45, 0, 0.45);
            ctx.fillRect(Math.round(cx + eyeOffX - 1), Math.round(cy - 4), ew + gap + 2, 4);
            ctx.globalAlpha = 1;
            // Twin piercing bright eyes!
            ctx.fillRect(Math.round(cx + eyeOffX), Math.round(cy - 3), ew, 2);
            ctx.fillRect(Math.round(cx + eyeOffX + gap), Math.round(cy - 3), ew, 2);
            if (d.state === 'zoomPrep' || d.state === 'zoom') {
              Font.draw(ctx, '!', cx, cy - 13, '#ff4d5a', 1, 'center', '#050a16');
            }
          }
          if (d.barkWave > 0) {
            ctx.strokeStyle = `rgba(255, 209, 59, ${d.barkWave})`;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, cy, (1 - d.barkWave) * 44 + 8, 0, Math.PI * 2); ctx.stroke();
            ctx.lineWidth = 1;
          }
        }
      }

      // Chimney Warp Tracker Beam & Destination Sonar Rings (always bright even during Blackout!)
      for (const wf of this.warpEffects) {
        const t = 1 - wf.life / wf.maxLife;
        const alpha = clamp(wf.life / wf.maxLife, 0, 1);
        const ax = OFF_X + wf.x1, ay = OFF_Y + wf.y1;
        const bx = OFF_X + wf.x2, by = OFF_Y + wf.y2;

        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = wf.color;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();

        const ct = clamp(t * 2.8, 0, 1);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ax + (bx - ax) * ct, ay + (by - ay) * ct, 3.5, 0, Math.PI * 2); ctx.fill();

        const pl = this.players[wf.playerIdx];
        const rx = pl ? OFF_X + pl.x : bx;
        const ry = pl ? OFF_Y + pl.y : by;
        ctx.beginPath(); ctx.arc(rx, ry, 6 + t * 28, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = alpha * 0.65;
        ctx.beginPath(); ctx.arc(rx, ry, 4 + ((t * 2.2) % 1) * 18, 0, Math.PI * 2); ctx.stroke();

        const bob = Math.sin(this.tick * 0.4) * 2;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = wf.color;
        ctx.fillRect(Math.round(rx - 4), Math.round(ry - 16 + bob), 8, 2);
        ctx.fillRect(Math.round(rx - 2), Math.round(ry - 14 + bob), 4, 2);
        ctx.fillRect(Math.round(rx - 1), Math.round(ry - 12 + bob), 2, 2);
        ctx.restore();
      }

      // Floating Popups (always sharp above darkness!)
      for (const pop of this.popups) {
        Font.draw(ctx, pop.text, Math.round(OFF_X + pop.x), Math.round(OFF_Y + pop.y), pop.color, 1, 'center', '#0b1426');
      }
    }

    renderHUD(ctx) {
      ctx.fillStyle = '#0d172c';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = '#2b3e66';
      ctx.fillRect(0, HUD_H - 2, W, 2);

      const p1 = this.players[0];
      if (p1) {
        for (let h = 0; h < p1.maxHearts; h++) {
          const spr = h < p1.hearts ? this.common.heart : this.common.heartEmpty;
          ctx.drawImage(spr.right, 8 + h * 11, 9);
        }
        // Equipped Action Item Badge (Bone / Squeaky Ball / Turkey Leg)
        const itemText = p1.specialItem === 'ball' ? 'BALL!' : p1.specialItem === 'turkey' ? 'TURKEY!' : `BONES:${p1.bones}`;
        const itemCol = p1.specialItem === 'ball' ? '#c8ff2e' : p1.specialItem === 'turkey' ? '#ff9f43' : '#f7f8fc';
        Font.draw(ctx, itemText, 48, 9, itemCol, 1, 'left');
      }

      // Delivery Progress or Getaway Alert!
      const goalTxt = this.phase === 'getaway' ? 'GET TO SLEIGH!' : `GIFTS ${this.delivered}/${this.quota}`;
      const goalCol = this.phase === 'getaway' ? '#3dff72' : '#ffd13b';
      Font.draw(ctx, goalTxt, 178, 9, goalCol, 1, 'center');

      // Stage + Streak
      const midTxt = this.streak > 1 ? `STG ${this.stage} ${this.streak}X!` : `STAGE ${this.stage}`;
      Font.draw(ctx, midTxt, 290, 9, this.streak > 1 ? '#ff77a8' : '#6be6ff', 1, 'center');

      // P2 Hearts if 2P active
      const p2 = this.players[1];
      if (p2) {
        Font.draw(ctx, 'P2', 350, 9, '#3dff72', 1, 'left');
        for (let h = 0; h < p2.maxHearts; h++) {
          const spr = h < p2.hearts ? this.common.heart : this.common.heartEmpty;
          ctx.drawImage(spr.right, 366 + h * 10, 9);
        }
      }

      Font.draw(ctx, padScore(this.score), W - 8, 9, '#ffffff', 1, 'right');

      if (this.bannerTimer > 0 && this.state === 'playing') {
        const bw = Math.min(W - 36, Math.max(Font.measure(this.bannerText, 1) + 24, 180));
        const bx = Math.round((W - bw) / 2);
        ctx.fillStyle = 'rgba(10, 18, 36, 0.80)';
        ctx.fillRect(bx, HUD_H + 1, bw, 13);
        ctx.strokeStyle = this.phase === 'getaway' ? '#3dff72' : '#ffd13b';
        ctx.strokeRect(bx + 0.5, HUD_H + 1.5, bw - 1, 12);
        Font.draw(ctx, this.bannerText, W / 2, HUD_H + 4, this.phase === 'getaway' ? '#3dff72' : '#ffd13b', 1, 'center', '#0b1426');
      }
    }

    renderTitle(ctx) {
      ctx.fillStyle = 'rgba(8, 14, 30, 0.8)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38';
      ctx.fillRect(36, 22, W - 72, H - 44);
      ctx.strokeStyle = '#ffd13b';
      ctx.lineWidth = 2;
      ctx.strokeRect(37, 23, W - 74, H - 46);

      Font.draw(ctx, 'PAWS & PRESENTS', W / 2, 36, '#ffd13b', 2, 'center', '#7a1219');
      Font.draw(ctx, 'RANDOM MAZE DELIVERY - STALL DOGS WITH BONES & BALLS!', W / 2, 62, '#6be6ff', 1, 'center');

      // Cute Cast Showcase
      this.drawSprite(GameSprites.santa1, 130, 98, false, 1.5);
      this.drawSprite(GameSprites.bone, 178, 98, false, 1.4);
      this.drawSprite(GameSprites.beagle1, 224, 98, true, 1.4);
      this.drawSprite(GameSprites.ball, 270, 98, false, 1.4);
      this.drawSprite(GameSprites.greyhound1, 316, 98, true, 1.4);
      this.drawSprite(GameSprites.treeGold, 358, 98, false, 1.4);

      const drawBtn = (x, y, w, lbl, active) => {
        ctx.fillStyle = active ? '#d92128' : '#1a294d';
        ctx.fillRect(x, y, w, 22);
        ctx.strokeStyle = active ? '#ffd13b' : '#4a6496';
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 21);
        Font.draw(ctx, lbl, x + w / 2, y + 8, active ? '#ffd13b' : '#b8c9eb', 1, 'center');
      };
      drawBtn(112, 134, 118, '1P SANTA [1]', this.numPlayers === 1);
      drawBtn(250, 134, 118, '2P + ELF [2]', this.numPlayers === 2);

      Font.draw(ctx,
        this.gamepadActive ? 'MOVE: STICK/D-PAD - A/X: BONE/BALL - B/RB: DASH' : 'MOVE: WASD/ARROWS - SPACE/F: BONE/BALL - SHIFT: DASH',
        W / 2, 168, '#dceaff', 1, 'center'
      );

      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#157d32';
      ctx.fillRect(130, 188, 220, 26);
      ctx.strokeStyle = '#ffd13b';
      ctx.strokeRect(130.5, 188.5, 219, 25);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO DELIVER!' : 'CLICK OR ENTER TO DELIVER!', W / 2, 198, '#ffffff', 1, 'center');

      Font.draw(ctx, `HI-SCORE ${padScore(this.highScore)}  *  BEST STAGE ${this.bestStage}`, W / 2, 225, '#ffd13b', 1, 'center');
    }

    renderPause(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 26, 0.8)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38';
      ctx.fillRect(72, 62, W - 144, 146);
      ctx.strokeStyle = '#ffd13b';
      ctx.strokeRect(72.5, 62.5, W - 145, 145);
      Font.draw(ctx, 'PAUSED', W / 2, 76, '#ffd13b', 2, 'center');
      Font.draw(ctx, 'WARP THROUGH CHIMNEYS & SLAM GATES ON DOGS!', W / 2, 110, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'TOSS SQUEAKY BALLS TO LURE THE WHOLE PACK!', W / 2, 126, '#c8ff2e', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] RESUME - [X] RESTART - [B] TITLE' : '[P/SPACE] RESUME - [R] RESTART - [T] TITLE', W / 2, 158, '#ffffff', 1, 'center');
      Font.draw(ctx, `[M] MUTE - [B] MUSIC - [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, 180, '#ffd13b', 1, 'center');
    }

    renderGameOver(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111a33';
      ctx.fillRect(76, 52, W - 152, 166);
      ctx.strokeStyle = '#ff4d5a';
      ctx.strokeRect(76.5, 52.5, W - 153, 165);
      Font.draw(ctx, 'DOGGY PILED!', W / 2, 68, '#ff4d5a', 2, 'center');
      Font.draw(ctx, `REACHED STAGE ${this.stage} - ${this.biome.name}`, W / 2, 104, '#ffd13b', 1, 'center');
      Font.draw(ctx, `SCORE ${padScore(this.score)}   HI ${padScore(this.highScore)}`, W / 2, 128, '#ffffff', 1, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 146, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] PLAY AGAIN' : '[ENTER / CLICK] PLAY AGAIN', W / 2, 174, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#ffffff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] TITLE SCREEN' : '[T] TITLE SCREEN', W / 2, 198, '#9cb2db', 1, 'center');
    }
  }

  global.PawsPresentsGame = PawsPresentsGame;
})(window);
