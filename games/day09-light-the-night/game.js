(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.LightTheNightSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'light-the-night';
  const W = 480;
  const H = 270;
  const SCALE = 3;
  const HUD_H = 26;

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

  const WIRE_COLORS = [
    { id: 'red',   hex: '#ff4d5a', label: 'RED',  sym: '*' },
    { id: 'gold',  hex: '#ffd13b', label: 'GOLD', sym: '+' },
    { id: 'green', hex: '#3dff72', label: 'GRN',  sym: 'O' },
    { id: 'cyan',  hex: '#6be6ff', label: 'CYAN', sym: '#' },
  ];

  // Pipe bitmasks: N=1, E=2, S=4, W=8
  const rotateMaskCW = (m) => ((m & 1) << 1) | ((m & 2) << 1) | ((m & 4) << 1) | ((m & 8) >> 3);

  const STAGES = [
    {
      name: 'SANTA FRONT YARD',
      boxes: 3, wireCount: 3, gremlins: 1, boos: 1, imps: 1, stalkers: 0,
      floorA: '#1c2c47', floorB: '#223557',
      wallMain: '#1b7a3d', wallTop: '#2db55b', wallSnow: '#f7fbff', wallDark: '#0b2e17',
      winBgm: 'jingleArcade',
    },
    {
      name: 'TOY WORKSHOP FLOOR',
      boxes: 4, wireCount: 3, gremlins: 1, boos: 1, imps: 1, stalkers: 1,
      floorA: '#2a1e18', floorB: '#34251d',
      wallMain: '#8f532a', wallTop: '#bd723e', wallSnow: '#ffd13b', wallDark: '#42210d',
      winBgm: 'rooftopDash',
    },
    {
      name: 'CANDY CANE SQUARE',
      boxes: 4, wireCount: 4, gremlins: 2, boos: 1, imps: 1, stalkers: 1,
      floorA: '#172742', floorB: '#1d3152',
      wallMain: '#a62932', wallTop: '#d6404b', wallSnow: '#fff6e8', wallDark: '#470c11',
      winBgm: 'jingleArcade',
    },
    {
      name: 'NORTH POLE MANOR',
      boxes: 5, wireCount: 4, gremlins: 2, boos: 2, imps: 1, stalkers: 2,
      floorA: '#221933', floorB: '#2b2040',
      wallMain: '#3263a8', wallTop: '#5694e0', wallSnow: '#eef8ff', wallDark: '#122847',
      winBgm: 'rooftopDash',
    },
  ];

  const PUZZLE_KINDS = ['wires', 'pipes', 'sequence'];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');
  const tileCenterX = (tx) => tx * TILE + TILE / 2;
  const tileCenterY = (ty) => ty * TILE + TILE / 2;

  class LightTheNightGame {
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

      // Offscreen darkness mask for full blackout + warm lantern + permanent lit zones!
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
          if ((this.state === 'title' || this.state === 'gameOver') && (name === 'fix' || name === 'dash')) {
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
      this.bestStage = Storage.getJSON('light_night_best_stage', 1) || 1;
      this.newHighScore = false;

      this.stage = 1;
      this.score = 0;
      this.plugs = 0;
      this.plugHintTimer = 0;
      this.allLit = false;
      this.darkAlpha = 0.94;
      this.stageClearTimer = 0;
      this.bannerTimer = 0;
      this.bannerText = '';

      this.grid = [];
      this.spawnTile = { tx: 14, ty: 11 };
      this.centerTreeTile = { tx: 14, ty: 7 };
      this.players = [];
      this.boxes = [];
      this.enemies = [];
      this.enemyBolts = [];
      this.pickups = [];
      this.smokePuffs = [];
      this.particles = [];
      this.popups = [];
      this.puzzle = null;
      this.snowflakes = Array.from({ length: 40 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        spd: 10 + Math.random() * 16,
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
      this.puzzle = null;
      this.generateStage(1, true);
      Audio.sfx.select();
      this.notifyUI();
    }

    // ===== NEIGHBORHOOD GRID & CHRISTMAS LIGHT CABLE GENERATOR =====
    isWall(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
      return this.grid[ty][tx] === 1;
    }

    buildLevelGrid() {
      const g = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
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
        if (choices.length === 0) stack.pop();
        else {
          const [nx, ny, mx, my] = choices[Math.floor(Math.random() * choices.length)];
          g[my][mx] = 0; g[ny][nx] = 0;
          stack.push([nx, ny]);
        }
      }

      // Open Central Village Plaza around the Giant Christmas Tree + Bottom Porch!
      for (let ty = 6; ty <= 8; ty++) {
        for (let tx = 12; tx <= 16; tx++) g[ty][tx] = 0;
      }
      g[9][14] = 0; g[10][14] = 0;
      g[11][13] = 0; g[11][14] = 0; g[11][15] = 0;

      // Braid generously (~80%) so navigating in the dark feels fluid & fun!
      for (let ty = 1; ty < ROWS - 1; ty += 2) {
        for (let tx = 1; tx < COLS - 1; tx += 2) {
          const openDirs = DIRS.filter((d) => g[ty + d.dy][tx + d.dx] === 0);
          if (openDirs.length === 1 && Math.random() < 0.8) {
            const wallDirs = DIRS.filter((d) => {
              const nx = tx + d.dx * 2, ny = ty + d.dy * 2;
              return nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && g[ty + d.dy][tx + d.dx] === 1;
            });
            if (wallDirs.length > 0) {
              const p = wallDirs[Math.floor(Math.random() * wallDirs.length)];
              g[ty + p.dy][tx + p.dx] = 0;
            }
          }
        }
      }
      for (let i = 0; i < 18; i++) {
        const tx = 2 + Math.floor(Math.random() * (COLS - 4));
        const ty = 2 + Math.floor(Math.random() * (ROWS - 4));
        if (g[ty][tx] === 1) g[ty][tx] = 0;
      }
      return g;
    }

    computeBfs(fromTx, fromTy) {
      const dist = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
      const parent = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      const q = [[fromTx, fromTy]];
      dist[fromTy][fromTx] = 0;
      let head = 0;
      while (head < q.length) {
        const [x, y] = q[head++];
        const d0 = dist[y][x];
        for (const d of DIRS) {
          const nx = x + d.dx, ny = y + d.dy;
          if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && this.grid[ny][nx] === 0 && dist[ny][nx] === -1) {
            dist[ny][nx] = d0 + 1;
            parent[ny][nx] = [x, y];
            q.push([nx, ny]);
          }
        }
      }
      return { dist, parent };
    }

    traceCablePath(parent, toTx, toTy) {
      const pts = [];
      let cur = [toTx, toTy];
      let guard = 0;
      while (cur && guard++ < 250) {
        pts.push({ tx: cur[0], ty: cur[1], x: tileCenterX(cur[0]), y: tileCenterY(cur[1]) });
        cur = parent[cur[1]][cur[0]];
      }
      pts.reverse();
      return pts;
    }

    generateStage(stageNum, demoOnly = false) {
      this.stage = stageNum;
      this.stageSpec = STAGES[(stageNum - 1) % STAGES.length];
      this.grid = this.buildLevelGrid();
      this.spawnTile = { tx: 14, ty: 11 };
      this.centerTreeTile = { tx: 14, ty: 7 };
      this.allLit = false;
      this.darkAlpha = demoOnly ? 0.55 : 0.89;
      this.stageClearTimer = 0;
      this.puzzle = null;
      this.plugs = 0;
      this.plugHintTimer = 0;

      const bfsSpawn = this.computeBfs(this.spawnTile.tx, this.spawnTile.ty);
      const bfsCenter = this.computeBfs(this.centerTreeTile.tx, this.centerTreeTile.ty);

      const walkable = [];
      for (let ty = 1; ty < ROWS - 1; ty++) {
        for (let tx = 1; tx < COLS - 1; tx++) {
          if (bfsSpawn.dist[ty][tx] >= 0) walkable.push({ tx, ty, d: bfsSpawn.dist[ty][tx] });
        }
      }
      const shuffle = (arr) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
      };

      const used = new Set(['14,11', '13,11', '15,11', '14,7']);
      const keyOf = (tx, ty) => `${tx},${ty}`;

      // 1. Place Broken Electrical Junction Boxes (rotating across all 3 puzzle types!)
      this.boxes = [];
      const boxCount = Math.min(6, this.stageSpec.boxes + Math.floor((stageNum - 1) / 4));
      const sectors = [
        (c) => c.tx <= 9 && c.ty <= 6,
        (c) => c.tx >= COLS - 10 && c.ty <= 6,
        (c) => c.tx <= 9 && c.ty >= 8,
        (c) => c.tx >= COLS - 10 && c.ty >= 8,
        (c) => c.tx >= 10 && c.tx <= 18 && c.ty <= 4,
        (c) => c.tx >= 5 && c.tx <= 23 && c.ty >= 2,
      ];
      const allCands = shuffle(walkable.filter((c) => c.d >= 6 && !used.has(keyOf(c.tx, c.ty))));
      for (let i = 0; i < boxCount; i++) {
        const secFn = sectors[i % sectors.length];
        const pick = allCands.find((c) => secFn(c) && !used.has(keyOf(c.tx, c.ty)) && this.boxes.every((b) => Math.hypot(b.tx - c.tx, b.ty - c.ty) >= 5))
          || allCands.find((c) => !used.has(keyOf(c.tx, c.ty)) && this.boxes.every((b) => Math.hypot(b.tx - c.tx, b.ty - c.ty) >= 4));
        if (!pick) break;
        used.add(keyOf(pick.tx, pick.ty));
        const cable = this.traceCablePath(bfsCenter.parent, pick.tx, pick.ty);
        this.boxes.push({
          id: i,
          tx: pick.tx,
          ty: pick.ty,
          x: tileCenterX(pick.tx),
          y: tileCenterY(pick.ty),
          fixed: false,
          blownTimer: 0, // 15s smoking lockout when puzzle fails!
          puzzleKind: PUZZLE_KINDS[(i + stageNum - 1) % PUZZLE_KINDS.length],
          lightProg: 0,
          wireCount: Math.min(4, this.stageSpec.wireCount),
          cable,
          sparkPhase: Math.random() * 6,
        });
      }

      // 2. Place Friendly Glowing Green Fuse Plugs (+2 spares!) + Lantern Batteries & Hot Cocoa!
      this.pickups = [];
      const freeCands = shuffle(walkable.filter((c) => c.d >= 2 && !used.has(keyOf(c.tx, c.ty))));
      const addPickup = (type, minDist = 3, maxDist = 999) => {
        const sp = freeCands.find((c) => c.d >= minDist && c.d <= maxDist && !used.has(keyOf(c.tx, c.ty)))
          || freeCands.find((c) => c.d >= minDist && !used.has(keyOf(c.tx, c.ty)));
        if (!sp) return;
        used.add(keyOf(sp.tx, sp.ty));
        this.pickups.push({ type, tx: sp.tx, ty: sp.ty, x: tileCenterX(sp.tx), y: tileCenterY(sp.ty), taken: false });
      };
      // Put 1 welcoming Green Fuse Plug right near spawn (immediately visible in lantern light!)
      addPickup('plug', 2, 4);
      for (let i = 0; i < this.boxes.length + 1; i++) addPickup('plug', 4);
      for (let i = 0; i < 3; i++) addPickup('battery', 4);
      addPickup('cocoa', 4);
      addPickup('cocoa', 6);

      // 3. Spawn Active Dark-Holiday Enemies (balanced curve: ramps gently from 3 to 7!)
      this.enemies = [];
      this.enemyBolts = [];
      this.smokePuffs = [];
      this.particles = [];
      this.popups = [];

      const enSpots = shuffle(walkable.filter((c) => c.d >= 10 && !used.has(keyOf(c.tx, c.ty))));
      const spdMult = 1 + Math.min(0.25, (stageNum - 1) * 0.05);
      let ei = 0;
      const spawnEn = (type, baseSpeed) => {
        const sp = enSpots[ei++ % enSpots.length] || { tx: 3, ty: 1 };
        this.enemies.push({
          type,
          x: tileCenterX(sp.tx), y: tileCenterY(sp.ty),
          dirX: 1, dirY: 0, facing: 1,
          speed: baseSpeed * spdMult,
          stunTimer: 0, shy: false, alive: true,
          shootCd: 2.8 + Math.random() * 1.8,
          alertTimer: 0, alertX: 0, alertY: 0,
          carryingPlug: false,
          animTime: Math.random() * 5,
        });
      };

      for (let i = 0; i < this.stageSpec.gremlins; i++) spawnEn('gremlin', 38);
      for (let i = 0; i < this.stageSpec.boos; i++) spawnEn('boo', 26);
      for (let i = 0; i < this.stageSpec.imps; i++) spawnEn('imp', 42);
      for (let i = 0; i < this.stageSpec.stalkers; i++) spawnEn('stalker', 38);

      // 4. Spawn / Reset Players
      if (demoOnly || this.players.length === 0) {
        this.players = [this.makePlayer(0)];
        if (this.numPlayers === 2) this.players.push(this.makePlayer(1));
      } else {
        this.players.forEach((p, idx) => {
          const sx = this.spawnTile.tx + (this.players.length === 2 ? (idx === 0 ? -1 : 1) : 0);
          p.x = tileCenterX(sx);
          p.y = tileCenterY(this.spawnTile.ty);
          p.facingX = 0; p.facingY = -1;
          p.invuln = 2.0;
          p.dashTimer = 0; p.dashCd = 0;
          p.batteryTimer = 0;
          p.alive = true;
          p.hearts = Math.min(p.maxHearts, p.hearts + 1);
        });
      }

      if (!demoOnly) {
        this.showBanner(`STAGE ${stageNum}: FIND FUSE PLUGS & FIX ${this.boxes.length} LIGHT BOXES!`);
      }
    }

    makePlayer(idx) {
      const sx = this.spawnTile.tx + (this.numPlayers === 2 ? (idx === 0 ? -1 : 1) : 0);
      return {
        index: idx,
        isElf: idx === 1,
        x: tileCenterX(sx),
        y: tileCenterY(this.spawnTile.ty),
        facingX: 0,
        facingY: -1,
        hearts: 4,
        maxHearts: 4,
        alive: true,
        invuln: 2.0,
        dashTimer: 0,
        dashCd: 0,
        batteryTimer: 0,
        animTime: 0,
      };
    }

    startRun() {
      this.state = 'playing';
      this.score = 0;
      this.newHighScore = false;
      this.players = [];
      this.generateStage(1, false);
      // Starts in FULL BLACKOUT with Haunted Minor-Key Christmas Music!
      Audio.startBgm('blackout');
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

    showBanner(text) {
      this.bannerText = text;
      this.bannerTimer = 2.2;
    }

    ensureSparePlugAvailable() {
      const unfixed = this.boxes.filter((b) => !b.fixed).length;
      const onFloor = this.pickups.filter((pk) => !pk.taken && pk.type === 'plug').length;
      const onImps = this.enemies.filter((e) => e.alive && e.carryingPlug).length;
      if (this.plugs + onFloor + onImps >= unfixed) return;
      const cands = [];
      for (let ty = 1; ty < ROWS - 1; ty++) {
        for (let tx = 1; tx < COLS - 1; tx++) {
          if (this.grid[ty][tx] !== 0) continue;
          if (this.boxes.some((b) => b.tx === tx && b.ty === ty)) continue;
          if (this.pickups.some((pk) => !pk.taken && pk.tx === tx && pk.ty === ty)) continue;
          cands.push({ tx, ty });
        }
      }
      if (cands.length > 0) {
        const sp = cands[Math.floor(Math.random() * cands.length)];
        this.pickups.push({ type: 'plug', tx: sp.tx, ty: sp.ty, x: tileCenterX(sp.tx), y: tileCenterY(sp.ty), taken: false });
      }
    }

    alertEnemiesToNoise(nx, ny, radius = 260, duration = 7.5) {
      for (const en of this.enemies) {
        if (!en.alive || en.type === 'boo') continue;
        if (Math.hypot(en.x - nx, en.y - ny) <= radius) {
          en.alertX = nx;
          en.alertY = ny;
          en.alertTimer = Math.max(en.alertTimer, duration);
          if (en.type === 'stalker') this.addPopup('HEARD YOU!', en.x, en.y - 12, '#ffd13b');
        }
      }
    }

    // ===== 3 CREATIVE ELECTRICAL PUZZLES + 15s BLOWN FUSE FAILURE! =====
    getPipeLayout(pz) {
      const cell = pz.rows >= 4 ? 28 : 34;
      const gx0 = Math.round(W / 2 - (pz.cols * cell) / 2);
      const gy0 = Math.round(145 - (pz.rows * cell) / 2);
      return { gx0, gy0, cell };
    }

    buildPipePuzzle() {
      const cols = 4;
      const rows = this.stage >= 3 ? 4 : 3;
      const stepDirs = [
        { dx: 0, dy: -1, bit: 1, opp: 4 },
        { dx: 1, dy: 0, bit: 2, opp: 8 },
        { dx: 0, dy: 1, bit: 4, opp: 1 },
        { dx: -1, dy: 0, bit: 8, opp: 2 },
      ];

      const findRandomPath = (inR, outR) => {
        const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
        const path = [[0, inR]];
        visited[inR][0] = true;
        const dfs = (c, r) => {
          if (c === cols - 1 && r === outR) return true;
          const dirs = stepDirs.slice();
          for (let i = dirs.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t;
          }
          for (const d of dirs) {
            const nc = c + d.dx, nr = r + d.dy;
            if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || visited[nr][nc]) continue;
            visited[nr][nc] = true;
            path.push([nc, nr]);
            if (dfs(nc, nr)) return true;
            path.pop();
            visited[nr][nc] = false;
          }
          return false;
        };
        dfs(0, inR);
        return path;
      };

      const countBends = (path) => {
        let bends = 0;
        let prevDx = 1, prevDy = 0; // enters from W -> moving E
        for (let i = 1; i < path.length; i++) {
          const dx = path[i][0] - path[i - 1][0];
          const dy = path[i][1] - path[i - 1][1];
          if (dx !== prevDx || dy !== prevDy) bends++;
          prevDx = dx; prevDy = dy;
        }
        if (prevDx !== 1 || prevDy !== 0) bends++; // exits E
        return bends;
      };

      // Sample varied procedural paths with randomized IN/OUT rows & genuine winding bends!
      let best = null;
      const minLen = cols + 1;
      const maxLen = Math.min(cols * rows - 1, cols + rows + 3);
      for (let attempt = 0; attempt < 24; attempt++) {
        const inR = Math.floor(Math.random() * rows);
        const outR = Math.floor(Math.random() * rows);
        const path = findRandomPath(inR, outR);
        const bends = countBends(path);
        const sig = `${inR}:${outR}:${path.map((p) => `${p[0]},${p[1]}`).join(';')}`;
        const goodShape = path.length >= minLen && path.length <= maxLen && bends >= 2;
        if (goodShape && sig !== this.lastPipeSig) {
          best = { inR, outR, path, sig };
          break;
        }
        if (!best || (bends >= 2 && sig !== this.lastPipeSig)) {
          best = { inR, outR, path, sig };
        }
      }
      this.lastPipeSig = best.sig;

      // Build exact solved bitmasks along the procedural path
      const solved = Array.from({ length: rows }, () => Array(cols).fill(0));
      const { inR, outR, path } = best;
      solved[inR][0] |= 8; // West IN lead
      solved[outR][cols - 1] |= 2; // East OUT lead
      for (let i = 0; i < path.length - 1; i++) {
        const [c1, r1] = path[i];
        const [c2, r2] = path[i + 1];
        const d = stepDirs.find((s) => s.dx === c2 - c1 && s.dy === r2 - r1);
        if (d) {
          solved[r1][c1] |= d.bit;
          solved[r2][c2] |= d.opp;
        }
      }

      // Fill off-path decoy tiles with a BioShock-style mix of elbows, straights & T-junctions!
      const decoyPool = [3, 6, 9, 12, 3, 6, 9, 12, 5, 10, 7, 11, 13, 14];
      const grid = solved.map((row) => row.slice());
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (grid[r][c] === 0) {
            grid[r][c] = decoyPool[Math.floor(Math.random() * decoyPool.length)];
          }
        }
      }

      // Scramble every tile randomly so the circuit starts broken & fresh!
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isStraight = grid[r][c] === 5 || grid[r][c] === 10;
          const turns = isStraight
            ? (Math.random() < 0.7 ? 1 : 0)
            : (1 + Math.floor(Math.random() * 3));
          for (let t = 0; t < turns; t++) grid[r][c] = rotateMaskCW(grid[r][c]);
        }
      }

      // Guarantee puzzle does not start already solved!
      let guard = 0;
      while (this.evalPipeFlow(grid, inR, outR).solved && guard++ < 8) {
        const [pc, pr] = path[guard % path.length];
        grid[pr][pc] = rotateMaskCW(grid[pr][pc]);
      }

      return { grid, solved, cols, rows, inR, outR, path };
    }

    evalPipeFlow(grid, inR = 1, outR = 1) {
      const rows = grid.length;
      const cols = grid[0].length;
      const lit = Array.from({ length: rows }, () => Array(cols).fill(false));
      if ((grid[inR][0] & 8) === 0) return { lit, solved: false };
      const q = [[0, inR]];
      lit[inR][0] = true;
      let head = 0;
      const stepDirs = [
        { dx: 0, dy: -1, outBit: 1, inBit: 4 },
        { dx: 1, dy: 0, outBit: 2, inBit: 8 },
        { dx: 0, dy: 1, outBit: 4, inBit: 1 },
        { dx: -1, dy: 0, outBit: 8, inBit: 2 },
      ];
      while (head < q.length) {
        const [c, r] = q[head++];
        const m = grid[r][c];
        for (const d of stepDirs) {
          if ((m & d.outBit) === 0) continue;
          const nc = c + d.dx, nr = r + d.dy;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || lit[nr][nc]) continue;
          if ((grid[nr][nc] & d.inBit) !== 0) {
            lit[nr][nc] = true;
            q.push([nc, nr]);
          }
        }
      }
      const solved = lit[outR][cols - 1] && ((grid[outR][cols - 1] & 2) !== 0);
      return { lit, solved };
    }

    openBoxPuzzle(player, box) {
      if (box.fixed || this.puzzle) return;
      if (box.blownTimer > 0) {
        Audio.sfx.creak();
        this.addPopup(`SMOKING! ${Math.ceil(box.blownTimer)}S`, box.x, box.y - 12, '#ff7b3b');
        return;
      }
      if (this.plugs <= 0) {
        Audio.sfx.creak();
        this.plugHintTimer = 3.8;
        this.addPopup('NEED A PLUG!', box.x, box.y - 12, '#3dff72');
        this.showBanner('GRAB A GLOWING GREEN FUSE PLUG FIRST!');
        return;
      }

      const kind = box.puzzleKind;
      if (kind === 'pipes') {
        const built = this.buildPipePuzzle();
        this.puzzle = {
          kind: 'pipes',
          playerIdx: player.index,
          box,
          grid: built.grid,
          solvedGrid: built.solved,
          cols: built.cols,
          rows: built.rows,
          inR: built.inR,
          outR: built.outR,
          flow: this.evalPipeFlow(built.grid, built.inR, built.outR),
          curC: 0, curR: built.inR,
          strikes: 0, maxStrikes: 3,
          timeLeft: 28.0, maxTime: 28.0,
          wrongFlash: 0,
        };
      } else if (kind === 'sequence') {
        const seqLen = this.stage >= 3 ? 4 : 3;
        const seq = [];
        for (let i = 0; i < seqLen; i++) seq.push(Math.floor(Math.random() * 4));
        this.puzzle = {
          kind: 'sequence',
          playerIdx: player.index,
          box,
          seq,
          stepIdx: 0,
          showTimer: seqLen * 0.55 + 0.35,
          showElapsed: 0,
          lastShownIdx: -1,
          curSwitch: 0,
          strikes: 0, maxStrikes: 3,
          timeLeft: 22.0, maxTime: 22.0,
          wrongFlash: 0,
        };
      } else {
        const count = box.wireCount;
        const leftWires = WIRE_COLORS.slice(0, count).map((w) => w.id);
        const rightWires = leftWires.slice();
        for (let i = rightWires.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const t = rightWires[i]; rightWires[i] = rightWires[j]; rightWires[j] = t;
        }
        if (rightWires.every((id, idx) => id === leftWires[idx])) {
          const t = rightWires[0]; rightWires[0] = rightWires[1]; rightWires[1] = t;
        }
        this.puzzle = {
          kind: 'wires',
          playerIdx: player.index,
          box,
          leftWires,
          rightWires,
          connected: new Set(),
          activeLeftIdx: 0,
          cursorRightIdx: 0,
          strikes: 0, maxStrikes: 3,
          timeLeft: 22.0, maxTime: 22.0,
          wrongFlash: 0,
        };
      }
      Audio.sfx.select();
    }

    closePuzzle(grantGrace = true) {
      if (this.puzzle && grantGrace) {
        const p = this.players[this.puzzle.playerIdx];
        if (p && p.alive) p.invuln = Math.max(p.invuln, 1.0);
      }
      this.puzzle = null;
    }

    registerPuzzleStrike() {
      const pz = this.puzzle;
      if (!pz) return;
      pz.strikes++;
      pz.wrongFlash = 0.32;
      Audio.sfx.creak();
      if (pz.strikes >= pz.maxStrikes) {
        this.blowJunctionBox(pz.box);
      }
    }

    blowJunctionBox(box) {
      this.closePuzzle(true);
      box.blownTimer = 15.0; // 15-second smoking lockout!
      this.plugs = Math.max(0, this.plugs - 1);
      this.ensureSparePlugAvailable();
      Audio.sfx.emp();
      Audio.sfx.smoke();
      this.triggerShake(0.32, 4.5);
      this.input.rumble(0, 180, 0.8, 0.75);
      this.spawnBurst(box.x, box.y, '#ff4d5a', 18);
      this.spawnBurst(box.x, box.y, '#ffd13b', 14);
      for (let i = 0; i < 10; i++) {
        this.smokePuffs.push({
          x: box.x + (Math.random() - 0.5) * 10,
          y: box.y + (Math.random() - 0.5) * 6,
          vy: -10 - Math.random() * 14,
          r: 3 + Math.random() * 4,
          life: 1.4 + Math.random() * 0.8,
        });
      }
      this.addPopup('FUSE BLEW! 15S!', box.x, box.y - 12, '#ff4d5a');
      this.showBanner('FUSE BOX BLEW! 15S SMOKE LOCKOUT - MONSTERS ALERTED!');
      // Loud blast lures nearby Gremlins & Frost Stalkers right to the blown box!
      this.alertEnemiesToNoise(box.x, box.y, 340, 10.0);
    }

    attemptWireConnect(leftIdx, rightIdx) {
      const pz = this.puzzle;
      if (!pz || pz.kind !== 'wires') return;
      const lId = pz.leftWires[leftIdx];
      const rId = pz.rightWires[rightIdx];
      if (pz.connected.has(lId)) return;

      if (lId === rId) {
        pz.connected.add(lId);
        Audio.sfx.enemyPop(pz.connected.size);
        const nextIdx = pz.leftWires.findIndex((id) => !pz.connected.has(id));
        if (nextIdx !== -1) pz.activeLeftIdx = nextIdx;
        else {
          this.completeBoxCircuit(pz.box, pz.maxTime - pz.timeLeft);
          this.closePuzzle(true);
        }
      } else {
        this.registerPuzzleStrike();
      }
    }

    rotatePipeTile(c, r) {
      const pz = this.puzzle;
      if (!pz || pz.kind !== 'pipes') return;
      pz.grid[r][c] = rotateMaskCW(pz.grid[r][c]);
      pz.flow = this.evalPipeFlow(pz.grid, pz.inR, pz.outR);
      Audio.sfx.select();
      if (pz.flow.solved) {
        this.completeBoxCircuit(pz.box, pz.maxTime - pz.timeLeft);
        this.closePuzzle(true);
      }
    }

    flipBreakerSwitch(swIdx) {
      const pz = this.puzzle;
      if (!pz || pz.kind !== 'sequence' || pz.showTimer > 0) return;
      if (pz.seq[pz.stepIdx] === swIdx) {
        pz.stepIdx++;
        Audio.sfx.enemyPop(pz.stepIdx);
        if (pz.stepIdx >= pz.seq.length) {
          this.completeBoxCircuit(pz.box, pz.maxTime - pz.timeLeft);
          this.closePuzzle(true);
        }
      } else {
        pz.stepIdx = 0;
        this.registerPuzzleStrike();
      }
    }

    completeBoxCircuit(box, elapsedSec) {
      box.fixed = true;
      box.blownTimer = 0;
      box.lightProg = 0.05;
      this.plugs = Math.max(0, this.plugs - 1);
      const speedBonus = elapsedSec < 6.0 ? 300 : 120;
      const pts = 400 + speedBonus;
      this.score += pts;
      Audio.sfx.unlock();
      this.triggerShake(0.18, 2.5);
      this.spawnBurst(box.x, box.y, '#3dff72', 16);
      this.spawnBurst(box.x, box.y, '#ffd13b', 12);
      this.addPopup(speedBonus >= 300 ? `FAST FIX! +${pts}` : `CIRCUIT FIXED +${pts}`, box.x, box.y - 12, '#3dff72');

      // Permanent Christmas Lights zap & banish dark monsters inside the restored zone!
      for (const en of this.enemies) {
        if (!en.alive) continue;
        if (Math.hypot(en.x - box.x, en.y - box.y) < 92) {
          if (en.carryingPlug) {
            en.carryingPlug = false;
            this.dropPlugAt(en.x, en.y);
          }
          en.alive = false;
          this.score += 150;
          this.spawnBurst(en.x, en.y, '#ffd13b', 12);
          this.addPopup('LIGHT ZAP! +150', en.x, en.y - 10, '#ffd13b');
        }
      }

      if (this.boxes.every((b) => b.fixed)) {
        this.allLit = true;
        this.stageClearTimer = 2.6;
        const clearBonus = 600 + this.stage * 200;
        this.score += clearBonus;
        for (const en of this.enemies) {
          if (en.alive) { en.alive = false; this.spawnBurst(en.x, en.y, '#ffd13b', 10); }
        }
        this.enemyBolts = [];
        Audio.sfx.stageClear();
        Audio.startBgm(this.stageSpec.winBgm);
        this.spawnBurst(tileCenterX(this.centerTreeTile.tx), tileCenterY(this.centerTreeTile.ty), '#ffd13b', 28);
        this.spawnBurst(tileCenterX(this.centerTreeTile.tx), tileCenterY(this.centerTreeTile.ty), '#3dff72', 20);
        this.showBanner(`ALL LIGHTS ON! +${clearBonus} - MERRY CHRISTMAS!`);
      } else {
        const left = this.boxes.filter((b) => !b.fixed).length;
        this.showBanner(`ZONE PERMANENTLY LIT! ${left} BOX${left > 1 ? 'ES' : ''} LEFT!`);
      }
    }

    dropPlugAt(x, y) {
      const tx = clamp(Math.floor(x / TILE), 1, COLS - 2);
      const ty = clamp(Math.floor(y / TILE), 1, ROWS - 2);
      this.pickups.push({ type: 'plug', tx, ty, x, y, taken: false });
    }

    // ===== INPUT HANDLING =====
    handlePuzzleDir(dx, dy) {
      const pz = this.puzzle;
      if (!pz) return;
      if (pz.kind === 'wires' && dy !== 0) {
        pz.cursorRightIdx = (pz.cursorRightIdx + dy + pz.rightWires.length) % pz.rightWires.length;
        Audio.sfx.select();
      } else if (pz.kind === 'pipes') {
        if (dx !== 0) pz.curC = (pz.curC + dx + pz.cols) % pz.cols;
        if (dy !== 0) pz.curR = (pz.curR + dy + pz.rows) % pz.rows;
        Audio.sfx.select();
      } else if (pz.kind === 'sequence' && dx !== 0) {
        pz.curSwitch = (pz.curSwitch + dx + 4) % 4;
        Audio.sfx.select();
      }
    }

    handlePuzzleConfirm() {
      const pz = this.puzzle;
      if (!pz) return;
      if (pz.kind === 'wires') this.attemptWireConnect(pz.activeLeftIdx, pz.cursorRightIdx);
      else if (pz.kind === 'pipes') this.rotatePipeTile(pz.curC, pz.curR);
      else if (pz.kind === 'sequence') this.flipBreakerSwitch(pz.curSwitch);
    }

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
        if (this.puzzle) {
          if (code === 'Escape' || code === 'KeyE') { this.closePuzzle(true); Audio.sfx.select(); return; }
          if (code === 'KeyW' || code === 'ArrowUp') this.handlePuzzleDir(0, -1);
          else if (code === 'KeyS' || code === 'ArrowDown') this.handlePuzzleDir(0, 1);
          else if (code === 'KeyA' || code === 'ArrowLeft') this.handlePuzzleDir(-1, 0);
          else if (code === 'KeyD' || code === 'ArrowRight') this.handlePuzzleDir(1, 0);
          else if (code === 'Space' || code === 'Enter' || code === 'KeyF' || code === 'KeyX' || code === 'KeyK') {
            this.handlePuzzleConfirm();
          }
          return;
        }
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
      if (this.state === 'playing' && this.puzzle) {
        const pz = this.puzzle;
        if (lx >= 340 && lx <= 368 && ly >= 46 && ly <= 74) {
          this.closePuzzle(true); Audio.sfx.select(); return;
        }
        if (pz.kind === 'wires') {
          const count = pz.leftWires.length;
          const startY = count === 4 ? 92 : 102;
          const rowGap = count === 4 ? 28 : 34;
          for (let i = 0; i < count; i++) {
            const ry = startY + i * rowGap;
            if (lx >= 122 && lx <= 198 && ly >= ry - 13 && ly <= ry + 13) {
              if (!pz.connected.has(pz.leftWires[i])) { pz.activeLeftIdx = i; Audio.sfx.select(); }
              return;
            }
            if (lx >= 282 && lx <= 358 && ly >= ry - 13 && ly <= ry + 13) {
              pz.cursorRightIdx = i;
              this.attemptWireConnect(pz.activeLeftIdx, i);
              return;
            }
          }
        } else if (pz.kind === 'pipes') {
          const { gx0, gy0, cell } = this.getPipeLayout(pz);
          for (let r = 0; r < pz.rows; r++) {
            for (let c = 0; c < pz.cols; c++) {
              const x0 = gx0 + c * cell, y0 = gy0 + r * cell;
              if (lx >= x0 && lx <= x0 + cell && ly >= y0 && ly <= y0 + cell) {
                pz.curC = c; pz.curR = r;
                this.rotatePipeTile(c, r);
                return;
              }
            }
          }
        } else if (pz.kind === 'sequence') {
          for (let i = 0; i < 4; i++) {
            const sx = 132 + i * 56, sy = 112;
            if (lx >= sx && lx <= sx + 46 && ly >= sy && ly <= sy + 64) {
              pz.curSwitch = i;
              this.flipBreakerSwitch(i);
              return;
            }
          }
        }
        return;
      }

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
        if (this.puzzle) {
          const pad = this.input.padStates[this.puzzle.playerIdx] || p0;
          if (pad) {
            if (pad.just.up) this.handlePuzzleDir(0, -1);
            else if (pad.just.down) this.handlePuzzleDir(0, 1);
            else if (pad.just.left) this.handlePuzzleDir(-1, 0);
            else if (pad.just.right) this.handlePuzzleDir(1, 0);
            else if (pad.just.a || pad.just.x || pad.just.rt) this.handlePuzzleConfirm();
            else if (pad.just.b) { this.closePuzzle(true); Audio.sfx.select(); }
          }
          return;
        }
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

      let mx = 0, my = 0, fixJust = false, dashJust = false;
      if (pIdx === 0) {
        if (held.has('KeyA') || (solo && held.has('ArrowLeft')) || th.left) mx -= 1;
        if (held.has('KeyD') || (solo && held.has('ArrowRight')) || th.right) mx += 1;
        if (held.has('KeyW') || (solo && held.has('ArrowUp')) || th.up) my -= 1;
        if (held.has('KeyS') || (solo && held.has('ArrowDown')) || th.down) my += 1;
        fixJust = pressed.has('Space') || pressed.has('KeyF') || pressed.has('KeyX') || (solo && (pressed.has('KeyJ') || pressed.has('Enter'))) || !!tp.fix;
        dashJust = pressed.has('ShiftLeft') || pressed.has('KeyE') || pressed.has('KeyC') || !!tp.dash;
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        if (held.has('ArrowLeft') && kbOk('ArrowLeft')) mx -= 1;
        if (held.has('ArrowRight') && kbOk('ArrowRight')) mx += 1;
        if (held.has('ArrowUp') && kbOk('ArrowUp')) my -= 1;
        if (held.has('ArrowDown') && kbOk('ArrowDown')) my += 1;
        fixJust = pressed.has('KeyK') || pressed.has('KeyL') || (pressed.has('Enter') && kbOk('Enter')) || pressed.has('Numpad0');
        dashJust = pressed.has('ShiftRight') || pressed.has('Slash');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) mx = -1;
        else if (pad.curr.right) mx = 1;
        if (pad.curr.up) my = -1;
        else if (pad.curr.down) my = 1;
        if (pad.just.a || pad.just.x || pad.just.rt) fixJust = true;
        if (pad.just.b || pad.just.y || pad.just.rb || pad.just.lb) dashJust = true;
      }
      return { mx, my, fixJust, dashJust };
    }

    // ===== UPDATE LOOP =====
    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.score))) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      if (this.stage > this.bestStage) {
        this.bestStage = this.stage;
        Storage.setJSON('light_night_best_stage', this.bestStage);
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
      if (this.plugHintTimer > 0) this.plugHintTimer = Math.max(0, this.plugHintTimer - dt);

      for (const fl of this.snowflakes) {
        fl.y += fl.spd * dt; fl.x -= 5 * dt;
        if (fl.y > H) { fl.y = HUD_H; fl.x = Math.random() * W; }
        if (fl.x < 0) fl.x = W;
      }

      if (this.state !== 'playing') return;

      // Update Junction Boxes (permanent light cascades + 15s blown-fuse smoke emission!)
      for (const bx of this.boxes) {
        if (bx.fixed && bx.lightProg < 1) bx.lightProg = Math.min(1, bx.lightProg + dt * 1.4);
        if (bx.blownTimer > 0) {
          bx.blownTimer = Math.max(0, bx.blownTimer - dt);
          if (this.tick % 9 === 0) {
            this.smokePuffs.push({
              x: bx.x + (Math.random() - 0.5) * 8,
              y: bx.y - 3,
              vy: -12 - Math.random() * 10,
              r: 3 + Math.random() * 3.5,
              life: 1.1 + Math.random() * 0.6,
            });
          }
          if (bx.blownTimer === 0) {
            this.addPopup('BOX COOLED!', bx.x, bx.y - 12, '#6be6ff');
          }
        }
      }

      if (this.allLit) {
        this.darkAlpha = Math.max(0, this.darkAlpha - dt * 1.6);
        this.stageClearTimer -= dt;
        this.updateParticlesAndPopups(dt);
        if (this.stageClearTimer <= 0) {
          this.generateStage(this.stage + 1, false);
          Audio.startBgm('blackout');
          this.updateRecords();
        }
        return;
      }

      // Active Puzzle Overload Timer & Touch D-pad controls!
      if (this.puzzle) {
        const pz = this.puzzle;
        if (pz.wrongFlash > 0) pz.wrongFlash = Math.max(0, pz.wrongFlash - dt);
        if (pz.kind === 'sequence' && pz.showTimer > 0) {
          pz.showTimer -= dt;
          pz.showElapsed += dt;
          const idx = Math.floor(pz.showElapsed / 0.55);
          if (idx < pz.seq.length && idx !== pz.lastShownIdx) {
            pz.lastShownIdx = idx;
            Audio.tone(360 + pz.seq[idx] * 110, 0.14, 'triangle', 0.22);
          }
        } else {
          pz.timeLeft -= dt;
          if (pz.timeLeft <= 0) {
            this.blowJunctionBox(pz.box);
          }
        }
        if (this.puzzle) {
          const tp = this.input.touchPressed;
          if (tp.up) this.handlePuzzleDir(0, -1);
          else if (tp.down) this.handlePuzzleDir(0, 1);
          else if (tp.left) this.handlePuzzleDir(-1, 0);
          else if (tp.right) this.handlePuzzleDir(1, 0);
          else if (tp.fix) this.handlePuzzleConfirm();
        }
      }

      for (const p of this.players) {
        if (this.puzzle && this.puzzle.playerIdx === p.index) continue;
        this.updatePlayer(p, dt);
      }

      // Enemies hold off completely during 1P puzzles (and never strike the solving player in 2P!)
      if (!this.puzzle || this.players.length > 1) {
        for (const en of this.enemies) this.updateEnemy(en, dt);
        this.updateEnemyBolts(dt);
      }
      this.updateParticlesAndPopups(dt);
      this.updateRecords();

      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        this.puzzle = null;
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    canWalkPixel(px, py) {
      const r = 5.0;
      const pts = [[px - r, py - r], [px + r, py - r], [px - r, py + r], [px + r, py + r]];
      for (const [cx, cy] of pts) {
        if (this.isWall(Math.floor(cx / TILE), Math.floor(cy / TILE))) return false;
      }
      return true;
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.batteryTimer > 0) p.batteryTimer = Math.max(0, p.batteryTimer - dt);

      const inp = this.readPlayerInput(p.index);

      // Rubber-Boot Static Zap Dash (fast recharge! Stuns Gremlins/Stalkers & knocks stolen Plugs off Imps!)
      if (inp.dashJust && p.dashCd <= 0) {
        p.dashTimer = 0.36;
        p.dashCd = 1.8;
        Audio.sfx.jump();
        this.spawnBurst(p.x, p.y, '#6be6ff', 10);
        // Frost Stalkers nearby hear loud Zap-Dashes!
        this.alertEnemiesToNoise(p.x, p.y, 110, 4.0);
        for (const en of this.enemies) {
          if (en.alive && Math.hypot(en.x - p.x, en.y - p.y) < 48) {
            en.stunTimer = 3.8;
            Audio.sfx.emp();
            if (en.carryingPlug) {
              en.carryingPlug = false;
              this.dropPlugAt(en.x, en.y);
              this.score += 150;
              this.addPopup('PLUG SAVED! +150', en.x, en.y - 12, '#3dff72');
            } else {
              this.addPopup('ZAPPED!', en.x, en.y - 10, '#6be6ff');
            }
          }
        }
      }

      if (inp.fixJust) {
        const nearBox = this.boxes.find((b) => !b.fixed && Math.hypot(b.x - p.x, b.y - p.y) < 20);
        if (nearBox) {
          this.openBoxPuzzle(p, nearBox);
          return;
        }
      }

      const speed = p.dashTimer > 0 ? 126 : 78;
      if (inp.mx !== 0 || inp.my !== 0) {
        const mag = Math.hypot(inp.mx, inp.my) || 1;
        p.facingX = inp.mx / mag;
        p.facingY = inp.my / mag;
        const step = speed * dt;
        const ptx = Math.floor(p.x / TILE), pty = Math.floor(p.y / TILE);

        if (inp.mx !== 0) {
          const nx = p.x + inp.mx * step;
          if (this.canWalkPixel(nx, p.y)) p.x = nx;
          else {
            const cy = tileCenterY(pty);
            if (!this.isWall(ptx + Math.sign(inp.mx), pty) && Math.abs(p.y - cy) <= 7.5) {
              p.y += Math.sign(cy - p.y) * Math.min(Math.abs(cy - p.y), step * 1.15);
            }
          }
        }
        if (inp.my !== 0) {
          const ny = p.y + inp.my * step;
          if (this.canWalkPixel(p.x, ny)) p.y = ny;
          else {
            const cx = tileCenterX(ptx);
            if (!this.isWall(ptx, pty + Math.sign(inp.my)) && Math.abs(p.x - cx) <= 7.5) {
              p.x += Math.sign(cx - p.x) * Math.min(Math.abs(cx - p.x), step * 1.15);
            }
          }
        }
      }

      // Collect Fuse Plugs, Lantern Batteries & Hot Cocoa!
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        if (Math.hypot(p.x - pk.x, p.y - pk.y) < 11) {
          pk.taken = true;
          Audio.sfx.pickup();
          if (pk.type === 'plug') {
            this.plugs++;
            this.score += 75;
            this.addPopup('+1 FUSE PLUG!', pk.x, pk.y - 8, '#3dff72');
          } else if (pk.type === 'battery') {
            p.batteryTimer = 12.0;
            this.score += 100;
            this.addPopup('BRIGHT LANTERN!', pk.x, pk.y - 8, '#ffe866');
          } else {
            p.hearts = Math.min(p.maxHearts, p.hearts + 1);
            p.dashCd = 0;
            this.score += 100;
            this.addPopup('COCOA +1 HEART!', pk.x, pk.y - 8, '#ff77a8');
          }
          this.spawnBurst(pk.x, pk.y, pk.type === 'plug' ? '#3dff72' : '#ffd13b', 9);
        }
      }
    }

    isInLanternCone(p, ex, ey) {
      const dx = ex - p.x, dy = ey - p.y;
      const dist = Math.hypot(dx, dy);
      const maxRange = p.batteryTimer > 0 ? 115 : 88;
      if (dist > maxRange || dist < 1) return false;
      const dot = (dx / dist) * p.facingX + (dy / dist) * p.facingY;
      return dot >= 0.62;
    }

    isInsideLitZone(x, y) {
      for (const b of this.boxes) {
        if (b.fixed && Math.hypot(x - b.x, y - b.y) < 62) return true;
      }
      return false;
    }

    chooseCorridorDir(en, goalX, goalY, flee = false) {
      const tx = Math.floor(en.x / TILE), ty = Math.floor(en.y / TILE);
      const valid = DIRS.filter((d) => !this.isWall(tx + d.dx, ty + d.dy) && !this.isInsideLitZone(tileCenterX(tx + d.dx), tileCenterY(ty + d.dy)));
      const basePool = valid.length > 0 ? valid : DIRS.filter((d) => !this.isWall(tx + d.dx, ty + d.dy));
      const noRev = basePool.filter((d) => !(d.dx === -en.dirX && d.dy === -en.dirY));
      const pool = noRev.length > 0 ? noRev : basePool;
      if (pool.length === 0) return { dx: 0, dy: 0 };

      let pick = pool[0];
      let bestScore = flee ? -Infinity : Infinity;
      for (const d of pool) {
        const dist = Math.hypot(goalX - tileCenterX(tx + d.dx), goalY - tileCenterY(ty + d.dy));
        if ((flee && dist > bestScore) || (!flee && dist < bestScore)) {
          bestScore = dist;
          pick = d;
        }
      }
      return pick;
    }

    isSolvingPlayer(p) {
      return !!(this.puzzle && this.puzzle.playerIdx === p.index);
    }

    updateEnemy(en, dt) {
      if (!en.alive) return;
      en.animTime += dt;
      if (en.stunTimer > 0) {
        en.stunTimer = Math.max(0, en.stunTimer - dt);
        return;
      }
      if (en.alertTimer > 0) en.alertTimer = Math.max(0, en.alertTimer - dt);

      const living = this.players.filter((p) => p.alive);
      if (living.length === 0) return;

      // Never target a player currently solving a puzzle!
      const activeTargets = living.filter((p) => !this.isSolvingPlayer(p));
      if (activeTargets.length === 0) return;

      let targetP = activeTargets[0], pDist = Infinity;
      for (const p of activeTargets) {
        const dd = Math.hypot(p.x - en.x, p.y - en.y);
        if (dd < pDist) { pDist = dd; targetP = p; }
      }

      // 1. Purple Shadow Boo — floats through walls, freezes shyly in Lantern beam!
      if (en.type === 'boo') {
        en.shy = living.some((p) => this.isInLanternCone(p, en.x, en.y));
        if (en.shy) return;
        if (pDist > 4) {
          const nx = en.x + ((targetP.x - en.x) / pDist) * en.speed * dt;
          const ny = en.y + ((targetP.y - en.y) / pDist) * en.speed * dt;
          const tooCloseSolver = this.puzzle && Math.hypot(nx - this.players[this.puzzle.playerIdx].x, ny - this.players[this.puzzle.playerIdx].y) < 26;
          if (!this.isInsideLitZone(nx, ny) && !tooCloseSolver) { en.x = nx; en.y = ny; }
          en.facing = targetP.x < en.x ? -1 : 1;
        }
      } else {
        // 2. Blue Spark Gremlin — hunts Santa + fires Spark Bolts!
        // 3. Red Wire-Snapper Imp — snatches loose Fuse Plugs & runs away!
        // 4. Slate Frost Stalker — sprints toward blown-fuse / dash noise!
        let goalX = targetP.x, goalY = targetP.y, flee = false;
        let moveSpd = en.speed;

        if (en.type === 'gremlin') {
          if (en.alertTimer > 0 && pDist > 96) {
            goalX = en.alertX; goalY = en.alertY;
            moveSpd *= 1.12;
          } else if (pDist < 110) {
            moveSpd *= 1.1;
          }
          // Active Spark Bolt shot (never shoots while any puzzle is open!)
          en.shootCd -= dt;
          if (en.shootCd <= 0 && pDist < 118 && !this.puzzle) {
            en.shootCd = Math.max(2.6, 3.8 - this.stage * 0.18);
            const ang = Math.atan2(targetP.y - en.y, targetP.x - en.x);
            this.enemyBolts.push({
              x: en.x, y: en.y,
              vx: Math.cos(ang) * 74,
              vy: Math.sin(ang) * 74,
              life: 2.0,
            });
            Audio.sfx.frost();
          }
        } else if (en.type === 'imp') {
          if (en.carryingPlug) {
            flee = true;
            moveSpd *= 1.08;
          } else {
            // Hunt nearest loose Fuse Plug to snatch it!
            let nearPlug = null, plugD = Infinity;
            for (const pk of this.pickups) {
              if (!pk.taken && pk.type === 'plug') {
                const d = Math.hypot(pk.x - en.x, pk.y - en.y);
                if (d < plugD) { plugD = d; nearPlug = pk; }
              }
            }
            if (nearPlug && plugD < 130) {
              goalX = nearPlug.x; goalY = nearPlug.y;
              if (plugD < 9) {
                nearPlug.taken = true;
                en.carryingPlug = true;
                Audio.sfx.bark();
                this.addPopup('IMP STOLE PLUG!', en.x, en.y - 12, '#ff9f43');
              }
            }
          }
        } else if (en.type === 'stalker') {
          if (en.alertTimer > 0) {
            goalX = en.alertX; goalY = en.alertY;
            moveSpd *= 1.32;
            if (Math.hypot(en.x - en.alertX, en.y - en.alertY) < 18) en.alertTimer = 0;
          } else if (pDist < 90) {
            moveSpd *= 1.16;
          }
        }

        const tx = Math.floor(en.x / TILE), ty = Math.floor(en.y / TILE);
        const cx = tileCenterX(tx), cy = tileCenterY(ty);
        const step = moveSpd * dt;
        const nearC = Math.abs(en.x - cx) < 2.3 && Math.abs(en.y - cy) < 2.3;
        if (nearC || !this.canWalkPixel(en.x + en.dirX * step, en.y + en.dirY * step)) {
          const chosen = this.chooseCorridorDir(en, goalX, goalY, flee);
          if (chosen.dx !== en.dirX || chosen.dy !== en.dirY) {
            en.x = cx; en.y = cy;
            en.dirX = chosen.dx; en.dirY = chosen.dy;
          }
        }
        const nx = en.x + en.dirX * step, ny = en.y + en.dirY * step;
        const tooCloseSolver = this.puzzle && Math.hypot(nx - this.players[this.puzzle.playerIdx].x, ny - this.players[this.puzzle.playerIdx].y) < 26;
        if (this.canWalkPixel(nx, ny) && !tooCloseSolver) { en.x = nx; en.y = ny; }
        else { en.dirX = -en.dirX; en.dirY = -en.dirY; }
        if (en.dirX !== 0) en.facing = en.dirX;
      }

      // Check contact hit against players (NEVER strikes a player solving a puzzle!)
      for (const p of activeTargets) {
        if (p.invuln > 0 || p.dashTimer > 0) continue;
        if (Math.hypot(p.x - en.x, p.y - en.y) < 10) {
          this.hurtPlayer(p);
          en.stunTimer = 2.0;
          break;
        }
      }
    }

    updateEnemyBolts(dt) {
      for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
        const b = this.enemyBolts[i];
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        let dead = b.life <= 0 || this.isWall(Math.floor(b.x / TILE), Math.floor(b.y / TILE));
        if (!dead) {
          for (const p of this.players) {
            if (!p.alive || p.invuln > 0 || p.dashTimer > 0 || this.isSolvingPlayer(p)) continue;
            if (Math.hypot(p.x - b.x, p.y - b.y) < 8) {
              this.hurtPlayer(p);
              dead = true;
              break;
            }
          }
        }
        if (dead) {
          this.spawnBurst(b.x, b.y, '#38d9ff', 4);
          this.enemyBolts.splice(i, 1);
        }
      }
    }

    hurtPlayer(p) {
      if (p.invuln > 0) return;
      p.hearts--;
      p.invuln = 2.3;
      Audio.sfx.hurt();
      this.triggerShake(0.22, 3.5);
      this.input.rumble(p.index, 130, 0.65, 0.55);
      this.spawnBurst(p.x, p.y, '#ff4d5a', 12);
      if (p.hearts <= 0) {
        p.alive = false;
        this.addPopup('SHORT CIRCUITED!', p.x, p.y - 10, '#ff4d5a');
      } else {
        this.addPopup('OUCH! -1 HEART', p.x, p.y - 10, '#ff4d5a');
      }
    }

    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = 18 + Math.random() * 52;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, life: 0.35 + Math.random() * 0.25 });
      }
    }

    addPopup(text, x, y, color = '#ffd13b') {
      this.popups.push({ text, x, y, color, life: 1.05 });
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }

    updateParticlesAndPopups(dt) {
      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const sm = this.smokePuffs[i];
        sm.life -= dt;
        sm.y += sm.vy * dt;
        sm.r += 3.5 * dt;
        if (sm.life <= 0) this.smokePuffs.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= dt; pop.y -= 18 * dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    // ===== RENDERING =====
    drawSprite(spr, cx, cy, flipLeft = false, scale = 1) {
      const img = flipLeft ? spr.left : spr.right;
      const w = spr.w * scale, h = spr.h * scale;
      this.ctx.drawImage(img, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
    }

    render() {
      const ctx = this.ctx;
      ctx.fillStyle = '#09101f';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      if (this.shakeTimer > 0) {
        ctx.translate(Math.round((Math.random() - 0.5) * this.shakeMag), Math.round((Math.random() - 0.5) * this.shakeMag));
      }

      this.renderMapAndCables(ctx);
      this.renderEntities(ctx);
      this.renderBlackoutAndPermanentLights(ctx);
      this.renderAboveDark(ctx);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      for (const fl of this.snowflakes) ctx.fillRect(Math.round(fl.x), Math.round(fl.y), 1, 1);
      ctx.restore();

      this.renderHUD(ctx);
      if (this.puzzle && this.state === 'playing') this.renderPuzzleModal(ctx);
      if (this.state === 'title') this.renderTitle(ctx);
      else if (this.state === 'paused') this.renderPause(ctx);
      else if (this.state === 'gameOver') this.renderGameOver(ctx);

      CoreSprites.present(this.displayCtx, this.buf, this.knitMode, SCALE);
    }

    renderMapAndCables(ctx) {
      const st = this.stageSpec;
      const bulbCols = ['#ff4d5a', '#ffd13b', '#3dff72', '#6be6ff'];

      for (let ty = 0; ty < ROWS; ty++) {
        for (let tx = 0; tx < COLS; tx++) {
          const px = OFF_X + tx * TILE, py = OFF_Y + ty * TILE;
          if (this.grid[ty][tx] === 1) {
            ctx.fillStyle = st.wallDark;
            ctx.fillRect(px, py, TILE, TILE);
            ctx.fillStyle = st.wallMain;
            ctx.fillRect(px + 1, py + 2, TILE - 2, TILE - 3);
            ctx.fillStyle = st.wallTop;
            ctx.fillRect(px + 1, py + 2, TILE - 2, 5);
            ctx.fillStyle = st.wallSnow;
            ctx.fillRect(px, py, TILE, 3);
            if ((this.allLit || this.isInsideLitZone(tileCenterX(tx), tileCenterY(ty))) && (tx + ty) % 3 === 0) {
              ctx.fillStyle = bulbCols[(tx + ty + Math.floor(this.tick / 14)) % 4];
              ctx.fillRect(px + 6, py + 6, 3, 3);
            }
          } else {
            ctx.fillStyle = (tx + ty) % 2 === 0 ? st.floorA : st.floorB;
            ctx.fillRect(px, py, TILE, TILE);
            if (ty > 0 && this.grid[ty - 1][tx] === 1) {
              ctx.fillStyle = 'rgba(5, 10, 22, 0.35)';
              ctx.fillRect(px, py, TILE, 3);
            }
          }
        }
      }

      for (const box of this.boxes) {
        const pts = box.cable;
        if (pts.length < 2) continue;
        ctx.strokeStyle = box.fixed ? '#2c8a48' : box.blownTimer > 0 ? '#5e221d' : '#3a4a6b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(OFF_X + pts[0].x, OFF_Y + pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(OFF_X + pts[i].x, OFF_Y + pts[i].y);
        ctx.stroke();
        ctx.lineWidth = 1;

        if (box.fixed) {
          const litCount = Math.ceil(pts.length * box.lightProg);
          for (let i = 0; i < litCount; i++) {
            const p = pts[i];
            ctx.fillStyle = bulbCols[(i + box.id + Math.floor(this.tick / 14)) % 4];
            ctx.fillRect(Math.round(OFF_X + p.x - 1), Math.round(OFF_Y + p.y - 1), 3, 3);
          }
        }
      }

      const tx = OFF_X + tileCenterX(this.centerTreeTile.tx);
      const ty = OFF_Y + tileCenterY(this.centerTreeTile.ty);
      if (this.allLit) {
        ctx.fillStyle = 'rgba(255, 209, 59, 0.35)';
        ctx.beginPath(); ctx.arc(tx, ty, 18 + Math.sin(this.tick * 0.2) * 3, 0, Math.PI * 2); ctx.fill();
      }
      this.drawSprite(this.allLit ? GameSprites.treeBright : GameSprites.treeDark, tx, ty - 2, false, 1.5);
    }

    renderEntities(ctx) {
      // Junction Boxes (Broken / Blown Smoking / Fixed!)
      for (const bx of this.boxes) {
        const cx = OFF_X + bx.x, cy = OFF_Y + bx.y;
        ctx.fillStyle = bx.fixed ? 'rgba(61, 255, 114, 0.32)' : bx.blownTimer > 0 ? 'rgba(255, 120, 40, 0.25)' : 'rgba(255, 77, 90, 0.25)';
        ctx.beginPath(); ctx.arc(cx, cy, 8.5, 0, Math.PI * 2); ctx.fill();
        const spr = bx.fixed ? GameSprites.boxFixed : bx.blownTimer > 0 ? GameSprites.boxBlown : GameSprites.boxBroken;
        this.drawSprite(spr, cx, cy, false, 1.15);
      }

      // Pickups (Friendly Glowing Green Fuse Plugs, Lantern Batteries & Hot Cocoa!)
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const bob = Math.sin(this.tick * 0.14 + pk.tx) * 1.8;
        const cx = OFF_X + pk.x, cy = OFF_Y + pk.y + bob;
        if (pk.type === 'plug') {
          const pulseR = 7.5 + Math.sin(this.tick * 0.16 + pk.tx) * 1.5;
          ctx.fillStyle = 'rgba(61, 255, 114, 0.34)';
          ctx.beginPath(); ctx.arc(cx, OFF_Y + pk.y, pulseR, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255, 232, 102, 0.85)';
          ctx.beginPath(); ctx.arc(cx, OFF_Y + pk.y, pulseR, 0, Math.PI * 2); ctx.stroke();
          this.drawSprite(GameSprites.plug, cx, cy - 1, false, 1.25);
        } else {
          const glow = pk.type === 'battery' ? 'rgba(255, 232, 102, 0.30)' : 'rgba(255, 119, 168, 0.30)';
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(cx, OFF_Y + pk.y, 6.5, 0, Math.PI * 2); ctx.fill();
          const spr = pk.type === 'battery' ? GameSprites.battery : this.common.cocoa;
          this.drawSprite(spr, cx, cy, false, 1.15);
        }
      }

      // 4 Distinct Dark-Holiday Enemies!
      for (const en of this.enemies) {
        if (!en.alive) continue;
        const cx = OFF_X + en.x, cy = OFF_Y + en.y;
        const f = Math.floor(en.animTime * 8) % 2 === 0;
        let spr = f ? GameSprites.gremlin1 : GameSprites.gremlin2;
        if (en.type === 'boo') spr = en.shy ? GameSprites.booShy : GameSprites.booChase;
        else if (en.type === 'imp') spr = f ? GameSprites.imp1 : GameSprites.imp2;
        else if (en.type === 'stalker') spr = f ? GameSprites.stalker1 : GameSprites.stalker2;
        this.drawSprite(spr, cx, cy, en.facing < 0, 1.15);
        if (en.carryingPlug) this.drawSprite(GameSprites.plug, cx, cy - 10, false, 0.85);
        if (en.stunTimer > 0) Font.draw(ctx, 'ZAP!', cx, cy - 13, '#6be6ff', 1, 'center', '#080e1c');
        else if (en.shy) Font.draw(ctx, 'SHY!', cx, cy - 13, '#ffd13b', 1, 'center', '#080e1c');
      }

      // Players
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.invuln > 0 && Math.floor(this.tick / 4) % 2 === 0) continue;
        const cx = OFF_X + p.x, cy = OFF_Y + p.y;
        const f = Math.floor(p.animTime * 9) % 2 === 0;
        const spr = p.isElf ? (f ? GameSprites.elf1 : GameSprites.elf2) : (f ? GameSprites.santa1 : GameSprites.santa2);
        if (p.dashTimer > 0) {
          ctx.strokeStyle = '#6be6ff';
          ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke();
        }
        this.drawSprite(spr, cx, cy - 1, p.facingX < 0, 1.15);
      }

      for (const pt of this.particles) {
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(OFF_X + pt.x), Math.round(OFF_Y + pt.y), 2, 2);
      }
    }

    renderBlackoutAndPermanentLights(ctx) {
      if (this.darkAlpha <= 0.02 || !this.lctx) return;
      const lctx = this.lctx;
      lctx.clearRect(0, 0, W, H);
      lctx.globalCompositeOperation = 'source-over';
      lctx.fillStyle = `rgba(4, 7, 18, ${this.darkAlpha.toFixed(3)})`;
      lctx.fillRect(0, HUD_H, W, H - HUD_H);

      lctx.globalCompositeOperation = 'destination-out';
      const punch = (cx, cy, r, strength = 1) => {
        if (typeof lctx.createRadialGradient === 'function') {
          const g = lctx.createRadialGradient(cx, cy, r * 0.16, cx, cy, r);
          g.addColorStop(0, `rgba(0,0,0,${strength})`);
          g.addColorStop(0.65, `rgba(0,0,0,${(strength * 0.78).toFixed(2)})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          lctx.fillStyle = g;
        } else {
          lctx.fillStyle = 'rgba(0,0,0,1)';
        }
        lctx.beginPath(); lctx.arc(cx, cy, r, 0, Math.PI * 2); lctx.fill();
      };

      const flicker = Math.sin(this.tick * 0.34) * 2.2 + Math.cos(this.tick * 0.78) * 1.1;

      // 1. PERMANENT ALWAYS-ON LIGHT ZONES around fixed boxes & cables!
      for (const bx of this.boxes) {
        if (!bx.fixed) continue;
        punch(OFF_X + bx.x, OFF_Y + bx.y, 76 * bx.lightProg + 14, 1.0);
        const litN = Math.ceil(bx.cable.length * bx.lightProg);
        for (let i = 0; i < litN; i += 2) punch(OFF_X + bx.cable[i].x, OFF_Y + bx.cable[i].y, 32, 0.92);
      }

      // 2. Santa & Elf Warm Lanterns!
      for (const p of this.players) {
        if (!p.alive) continue;
        const boost = p.batteryTimer > 0 ? 26 : 0;
        punch(OFF_X + p.x, OFF_Y + p.y, 52 + boost * 0.5 + flicker, 1.0);
        punch(OFF_X + p.x + p.facingX * 28, OFF_Y + p.y + p.facingY * 28, 74 + boost + flicker, 0.98);
      }

      // 3. Soft center plaza glow & friendly green-gold shimmer around loose Fuse Plugs!
      punch(OFF_X + tileCenterX(this.centerTreeTile.tx), OFF_Y + tileCenterY(this.centerTreeTile.ty), 30, 0.75);
      for (const pk of this.pickups) {
        if (!pk.taken && pk.type === 'plug') {
          const r = this.plugHintTimer > 0 ? 28 : 16;
          const str = this.plugHintTimer > 0 ? 0.92 : 0.65;
          punch(OFF_X + pk.x, OFF_Y + pk.y, r, str);
        }
      }

      for (const bx of this.boxes) {
        if (bx.fixed) continue;
        if (Math.sin(this.tick * 0.16 + bx.sparkPhase) > 0.35) punch(OFF_X + bx.x, OFF_Y + bx.y, 18, 0.65);
      }

      lctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.lightBuf, 0, 0);

      for (const p of this.players) {
        if (!p.alive) continue;
        const lx = OFF_X + p.x + p.facingX * 18, ly = OFF_Y + p.y + p.facingY * 18;
        ctx.fillStyle = `rgba(255, 210, 90, ${(this.darkAlpha * 0.12).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(lx, ly, 48 + flicker, 0, Math.PI * 2); ctx.fill();
      }
    }

    renderAboveDark(ctx) {
      // Billowing smoke puffs rising from Blown Fuse Boxes!
      for (const sm of this.smokePuffs) {
        ctx.fillStyle = `rgba(175, 188, 210, ${clamp(sm.life * 0.45, 0, 0.55)})`;
        ctx.beginPath(); ctx.arc(OFF_X + sm.x, OFF_Y + sm.y, sm.r, 0, Math.PI * 2); ctx.fill();
      }

      // Glowing Spark Bolts fired by active Blue Spark Gremlins!
      for (const b of this.enemyBolts) {
        const bx = OFF_X + b.x, by = OFF_Y + b.y;
        ctx.fillStyle = '#6be6ff';
        ctx.beginPath(); ctx.arc(bx, by, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(bx - 1), Math.round(by - 1), 2, 2);
      }

      // Sparking dark wires, Blown 15s countdowns & '[FIX!]' prompts!
      for (const bx of this.boxes) {
        if (bx.fixed) continue;
        const cx = OFF_X + bx.x, cy = OFF_Y + bx.y;
        if (bx.blownTimer > 0) {
          Font.draw(ctx, `${Math.ceil(bx.blownTimer)}S`, cx, cy - 13, '#ff4d5a', 1, 'center', '#080e1c');
          continue;
        }
        const pts = bx.cable;
        if (pts.length > 1) {
          const idx = Math.floor((this.tick * 0.18 + bx.id * 5) % pts.length);
          const sp = pts[idx];
          ctx.fillStyle = this.tick % 6 < 3 ? '#6be6ff' : '#ffd13b';
          ctx.fillRect(Math.round(OFF_X + sp.x - 1), Math.round(OFF_Y + sp.y - 1), 2, 2);
        }
        if (Math.sin(this.tick * 0.18 + bx.sparkPhase) > 0.4) {
          ctx.fillStyle = '#ff4d5a';
          ctx.fillRect(cx - 2, cy - 2, 4, 4);
        }
        const near = this.players.some((p) => p.alive && Math.hypot(p.x - bx.x, p.y - bx.y) < 20);
        if (near && !this.puzzle) {
          Font.draw(ctx, this.plugs > 0 ? 'FIX!' : 'NEED PLUG', cx, cy - 14, this.plugs > 0 ? '#ffd13b' : '#ff77a8', 1, 'center', '#080e1c');
        }
      }

      // Clear friendly 'PLUG' item label & radar ring so Fuse Plugs are unmistakably collectibles!
      for (const pk of this.pickups) {
        if (pk.taken || pk.type !== 'plug') continue;
        const cx = OFF_X + pk.x, cy = OFF_Y + pk.y;
        const nearP = this.players.some((p) => p.alive && Math.hypot(p.x - pk.x, p.y - pk.y) < 105);
        if (this.plugHintTimer > 0) {
          ctx.strokeStyle = '#3dff72';
          ctx.beginPath(); ctx.arc(cx, cy, 6 + (this.tick % 12), 0, Math.PI * 2); ctx.stroke();
        }
        if (nearP || this.plugHintTimer > 0 || this.isInsideLitZone(pk.x, pk.y)) {
          const bob = Math.sin(this.tick * 0.14 + pk.tx) * 1.4;
          Font.draw(ctx, 'PLUG', cx, Math.round(cy - 14 + bob), '#3dff72', 1, 'center', '#080e1c');
        }
      }

      // Glowing Monster Eyes peering through the blackout!
      if (this.darkAlpha > 0.35) {
        for (const en of this.enemies) {
          if (!en.alive) continue;
          const cx = OFF_X + en.x, cy = OFF_Y + en.y;
          const ox = en.facing < 0 ? -3 : 1;
          const col = en.stunTimer > 0 ? '#6be6ff'
            : en.type === 'boo' ? (en.shy ? '#f7f8fc' : '#ff4d5a')
              : en.type === 'imp' ? '#ff9f43'
                : en.type === 'stalker' ? '#ffd13b'
                  : '#38d9ff';
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(cx + ox), Math.round(cy - 3), 2, 2);
          ctx.fillRect(Math.round(cx + ox + 3), Math.round(cy - 3), 2, 2);
          if (en.carryingPlug) {
            ctx.fillStyle = '#3dff72';
            ctx.fillRect(Math.round(cx - 2), Math.round(cy - 11), 4, 3);
          }
        }
      }

      for (const pop of this.popups) {
        Font.draw(ctx, pop.text, Math.round(OFF_X + pop.x), Math.round(OFF_Y + pop.y), pop.color, 1, 'center', '#080e1c');
      }
    }

    // ===== 3 CREATIVE PUZZLE PANELS (WIRES / ROTATE PIPES / BREAKER SEQUENCE) =====
    renderPuzzleModal(ctx) {
      const pz = this.puzzle;
      ctx.fillStyle = 'rgba(5, 10, 22, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);

      ctx.fillStyle = '#142038';
      ctx.fillRect(108, 46, 264, 186);
      ctx.strokeStyle = pz.wrongFlash > 0 ? '#ff4d5a' : '#ffd13b';
      ctx.lineWidth = 2;
      ctx.strokeRect(109, 47, 262, 184);
      ctx.lineWidth = 1;

      const title = pz.kind === 'pipes' ? 'CONNECT CIRCUIT PIPES!'
        : pz.kind === 'sequence' ? 'REPEAT BREAKER SEQUENCE!'
          : 'MATCH COLORED WIRES!';
      Font.draw(ctx, title, W / 2, 54, '#ffd13b', 1, 'center', '#080e1c');

      // Overload countdown bar + Strikes counter (failure blows fuse for 15s!)
      const frac = clamp(pz.timeLeft / pz.maxTime, 0, 1);
      ctx.fillStyle = '#253352';
      ctx.fillRect(122, 66, 170, 6);
      ctx.fillStyle = frac < 0.3 ? '#ff4d5a' : '#3dff72';
      ctx.fillRect(122, 66, Math.round(170 * frac), 6);
      const triesLeft = pz.maxStrikes - pz.strikes;
      Font.draw(ctx, `SAFE:${triesLeft}`, 332, 65, triesLeft <= 1 ? '#ff4d5a' : '#6be6ff', 1, 'right');

      // Close X button
      ctx.fillStyle = '#2c3d63';
      ctx.fillRect(346, 52, 16, 14);
      Font.draw(ctx, 'X', 354, 56, '#ff77a8', 1, 'center');

      if (pz.kind === 'wires') {
        const count = pz.leftWires.length;
        const startY = count === 4 ? 92 : 102;
        const rowGap = count === 4 ? 28 : 34;
        const findSpec = (id) => WIRE_COLORS.find((w) => w.id === id) || WIRE_COLORS[0];

        for (let i = 0; i < count; i++) {
          const id = pz.leftWires[i];
          if (!pz.connected.has(id)) continue;
          const rIdx = pz.rightWires.indexOf(id);
          ctx.strokeStyle = findSpec(id).hex;
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(194, startY + i * rowGap); ctx.lineTo(286, startY + rIdx * rowGap); ctx.stroke();
          ctx.lineWidth = 1;
        }

        const actSpec = findSpec(pz.leftWires[pz.activeLeftIdx]);
        ctx.strokeStyle = actSpec.hex;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(194, startY + pz.activeLeftIdx * rowGap); ctx.lineTo(286, startY + pz.cursorRightIdx * rowGap); ctx.stroke();
        ctx.lineWidth = 1;

        for (let i = 0; i < count; i++) {
          const y = startY + i * rowGap;
          const lSpec = findSpec(pz.leftWires[i]);
          const rSpec = findSpec(pz.rightWires[i]);
          const lDone = pz.connected.has(lSpec.id), rDone = pz.connected.has(rSpec.id);
          ctx.fillStyle = lSpec.hex;
          ctx.fillRect(126, y - 9, 68, 18);
          if (i === pz.activeLeftIdx && !lDone && Math.floor(this.tick / 10) % 2 === 0) {
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(124, y - 11, 72, 22); ctx.lineWidth = 1;
          }
          Font.draw(ctx, `${lSpec.sym} ${lSpec.label}`, 160, y - 3, '#0b1324', 1, 'center');

          ctx.fillStyle = rSpec.hex;
          ctx.fillRect(286, y - 9, 68, 18);
          if (i === pz.cursorRightIdx) {
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(284, y - 11, 72, 22); ctx.lineWidth = 1;
          }
          Font.draw(ctx, rDone ? 'OK!' : `${rSpec.sym} ${rSpec.label}`, 320, y - 3, '#0b1324', 1, 'center');
        }
        Font.draw(ctx, 'TAP MATCHING COLOR OR UP/DOWN + A/SPACE!', W / 2, 218, '#cce4ff', 1, 'center');
      } else if (pz.kind === 'pipes') {
        const { gx0, gy0, cell } = this.getPipeLayout(pz);
        const inY = gy0 + pz.inR * cell + Math.floor(cell / 2);
        const outY = gy0 + pz.outR * cell + Math.floor(cell / 2);
        // Dynamic randomized IN / OUT power leads!
        Font.draw(ctx, 'IN', gx0 - 18, inY - 3, '#3dff72', 1, 'center');
        ctx.fillStyle = '#3dff72'; ctx.fillRect(gx0 - 8, inY - 3, 8, 6);
        Font.draw(ctx, 'OUT', gx0 + cell * pz.cols + 18, outY - 3, '#ffd13b', 1, 'center');
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(gx0 + cell * pz.cols, outY - 3, 8, 6);

        for (let r = 0; r < pz.rows; r++) {
          for (let c = 0; c < pz.cols; c++) {
            const x0 = gx0 + c * cell, y0 = gy0 + r * cell;
            const lit = pz.flow.lit[r][c];
            ctx.fillStyle = lit ? '#16382c' : '#1b2b4a';
            ctx.fillRect(x0 + 2, y0 + 2, cell - 4, cell - 4);
            ctx.strokeStyle = (c === pz.curC && r === pz.curR) ? '#ffffff' : '#3a507d';
            ctx.lineWidth = (c === pz.curC && r === pz.curR) ? 2 : 1;
            ctx.strokeRect(x0 + 2, y0 + 2, cell - 4, cell - 4);
            ctx.lineWidth = 1;

            const m = pz.grid[r][c];
            const cx = x0 + cell / 2, cy = y0 + cell / 2;
            const pw = cell <= 28 ? 5 : 6;
            const hp = Math.floor(pw / 2);
            ctx.fillStyle = lit ? '#3dff72' : '#7b95c4';
            ctx.fillRect(cx - hp, cy - hp, pw, pw);
            if (m & 1) ctx.fillRect(cx - hp, y0 + 2, pw, cell / 2 - 2);
            if (m & 2) ctx.fillRect(cx, cy - hp, cell / 2 - 2, pw);
            if (m & 4) ctx.fillRect(cx - hp, cy, pw, cell / 2 - 2);
            if (m & 8) ctx.fillRect(x0 + 2, cy - hp, cell / 2 - 2, pw);
          }
        }
        Font.draw(ctx, 'TAP TILE OR MOVE + A/SPACE TO ROTATE!', W / 2, 218, '#cce4ff', 1, 'center');
      } else {
        // Breaker Flip Sequence!
        const showing = pz.showTimer > 0;
        const flashIdx = showing ? pz.seq[Math.floor(pz.showElapsed / 0.55)] : -1;
        Font.draw(ctx,
          showing ? 'WATCH THE FLASHING BREAKERS...' : `FLIP SWITCH ${pz.stepIdx + 1}/${pz.seq.length}!`,
          W / 2, 88, showing ? '#6be6ff' : '#3dff72', 1, 'center'
        );
        for (let i = 0; i < 4; i++) {
          const sx = 132 + i * 56, sy = 112;
          const spec = WIRE_COLORS[i];
          const lit = showing && flashIdx === i && (pz.showElapsed % 0.55) < 0.36;
          ctx.fillStyle = lit ? '#ffffff' : spec.hex;
          ctx.fillRect(sx, sy, 46, 64);
          if (!showing && i === pz.curSwitch) {
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(sx - 2, sy - 2, 50, 68); ctx.lineWidth = 1;
          }
          Font.draw(ctx, `${i + 1}`, sx + 23, sy + 18, '#0b1324', 2, 'center');
          Font.draw(ctx, spec.label, sx + 23, sy + 46, '#0b1324', 1, 'center');
        }
        Font.draw(ctx, 'TAP SWITCHES OR LEFT/RIGHT + A/SPACE!', W / 2, 218, '#cce4ff', 1, 'center');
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
          ctx.drawImage(spr.right, 6 + h * 10, 9);
        }
        Font.draw(ctx, `PLUGS:${this.plugs}`, 52, 9, this.plugs > 0 ? '#3dff72' : '#9cb2db', 1, 'left');
      }

      const fixedN = this.boxes.filter((b) => b.fixed).length;
      const goalTxt = this.allLit ? 'ALL LIGHTS ON!' : `CIRCUITS ${fixedN}/${this.boxes.length}`;
      Font.draw(ctx, goalTxt, 198, 9, this.allLit ? '#3dff72' : '#6be6ff', 1, 'center');

      Font.draw(ctx, `STAGE ${this.stage}`, 308, 9, '#ffd13b', 1, 'center');

      const p2 = this.players[1];
      if (p2) {
        Font.draw(ctx, 'P2', 354, 9, '#3dff72', 1, 'left');
        for (let h = 0; h < p2.maxHearts; h++) {
          const spr = h < p2.hearts ? this.common.heart : this.common.heartEmpty;
          ctx.drawImage(spr.right, 370 + h * 10, 9);
        }
      }

      Font.draw(ctx, padScore(this.score), W - 8, 9, '#ffffff', 1, 'right');

      if (this.bannerTimer > 0 && this.state === 'playing' && !this.puzzle) {
        const bw = Math.min(W - 32, Math.max(Font.measure(this.bannerText, 1) + 22, 180));
        const bx = Math.round((W - bw) / 2);
        ctx.fillStyle = 'rgba(10, 18, 36, 0.84)';
        ctx.fillRect(bx, HUD_H + 1, bw, 13);
        ctx.strokeStyle = this.allLit ? '#3dff72' : '#ffd13b';
        ctx.strokeRect(bx + 0.5, HUD_H + 1.5, bw - 1, 12);
        Font.draw(ctx, this.bannerText, W / 2, HUD_H + 4, this.allLit ? '#3dff72' : '#ffd13b', 1, 'center', '#080e1c');
      }
    }

    renderTitle(ctx) {
      ctx.fillStyle = 'rgba(6, 11, 24, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38';
      ctx.fillRect(36, 22, W - 72, H - 44);
      ctx.strokeStyle = '#ffd13b';
      ctx.lineWidth = 2;
      ctx.strokeRect(37, 23, W - 74, H - 46);

      Font.draw(ctx, 'LIGHT THE NIGHT', W / 2, 36, '#ffd13b', 2, 'center', '#7a1219');
      Font.draw(ctx, 'FIND FUSE PLUGS BY LANTERN & FIX EVERY XMAS CIRCUIT!', W / 2, 62, '#6be6ff', 1, 'center');

      this.drawSprite(GameSprites.santa1, 110, 98, false, 1.5);
      this.drawSprite(GameSprites.plug, 160, 98, false, 1.4);
      this.drawSprite(GameSprites.boxBroken, 210, 98, false, 1.4);
      this.drawSprite(GameSprites.gremlin1, 262, 98, true, 1.4);
      this.drawSprite(GameSprites.imp1, 314, 98, true, 1.4);
      this.drawSprite(GameSprites.stalker1, 366, 98, true, 1.4);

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
        this.gamepadActive ? 'MOVE/LANTERN: STICK - A/X: FIX BOX - B/RB: ZAP DASH' : 'MOVE/LANTERN: WASD - SPACE/F: FIX BOX - SHIFT: ZAP DASH',
        W / 2, 168, '#dceaff', 1, 'center'
      );

      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#157d32';
      ctx.fillRect(130, 188, 220, 26);
      ctx.strokeStyle = '#ffd13b';
      ctx.strokeRect(130.5, 188.5, 219, 25);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO LIGHT UP!' : 'CLICK OR ENTER TO LIGHT UP!', W / 2, 198, '#ffffff', 1, 'center');

      Font.draw(ctx, `HI-SCORE ${padScore(this.highScore)}  *  BEST STAGE ${this.bestStage}`, W / 2, 225, '#ffd13b', 1, 'center');
    }

    renderPause(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 26, 0.8)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38';
      ctx.fillRect(62, 62, W - 124, 146);
      ctx.strokeStyle = '#ffd13b';
      ctx.strokeRect(62.5, 62.5, W - 125, 145);
      Font.draw(ctx, 'PAUSED', W / 2, 76, '#ffd13b', 2, 'center');
      Font.draw(ctx, 'GRAB GLOWING GREEN FUSE PLUGS TO OPEN BREAKER BOXES!', W / 2, 110, '#3dff72', 1, 'center');
      Font.draw(ctx, 'FAILING BLOWS THE FUSE FOR 15S & ALERTS MONSTERS!', W / 2, 126, '#ff77a8', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] RESUME - [X] RESTART - [B] TITLE' : '[P/SPACE] RESUME - [R] RESTART - [T] TITLE', W / 2, 158, '#ffffff', 1, 'center');
      Font.draw(ctx, `[M] MUTE - [B] MUSIC - [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, 180, '#ffd13b', 1, 'center');
    }

    renderGameOver(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111a33';
      ctx.fillRect(74, 52, W - 148, 166);
      ctx.strokeStyle = '#ff4d5a';
      ctx.strokeRect(74.5, 52.5, W - 149, 165);
      Font.draw(ctx, 'POWER OUT!', W / 2, 68, '#ff4d5a', 2, 'center');
      Font.draw(ctx, `STAGE ${this.stage} - ${this.stageSpec.name}`, W / 2, 104, '#ffd13b', 1, 'center');
      Font.draw(ctx, `SCORE ${padScore(this.score)}   HI ${padScore(this.highScore)}`, W / 2, 128, '#ffffff', 1, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 146, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] TRY AGAIN' : '[ENTER / CLICK] TRY AGAIN', W / 2, 174, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#ffffff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] TITLE SCREEN' : '[T] TITLE SCREEN', W / 2, 198, '#9cb2db', 1, 'center');
    }
  }

  global.LightTheNightGame = LightTheNightGame;
})(window);
