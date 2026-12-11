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

  const STAGES = [
    {
      name: 'SANTA FRONT YARD',
      boxes: 3, wireCount: 3, gremlins: 2, boos: 1,
      floorA: '#1c2c47', floorB: '#223557',
      wallMain: '#1b7a3d', wallTop: '#2db55b', wallSnow: '#f7fbff', wallDark: '#0b2e17',
      winBgm: 'jingleArcade',
    },
    {
      name: 'TOY WORKSHOP FLOOR',
      boxes: 4, wireCount: 3, gremlins: 2, boos: 2,
      floorA: '#2a1e18', floorB: '#34251d',
      wallMain: '#8f532a', wallTop: '#bd723e', wallSnow: '#ffd13b', wallDark: '#42210d',
      winBgm: 'rooftopDash',
    },
    {
      name: 'CANDY CANE SQUARE',
      boxes: 5, wireCount: 4, gremlins: 3, boos: 2,
      floorA: '#172742', floorB: '#1d3152',
      wallMain: '#a62932', wallTop: '#d6404b', wallSnow: '#fff6e8', wallDark: '#470c11',
      winBgm: 'jingleArcade',
    },
    {
      name: 'NORTH POLE MANOR',
      boxes: 6, wireCount: 4, gremlins: 3, boos: 3,
      floorA: '#221933', floorB: '#2b2040',
      wallMain: '#3263a8', wallTop: '#5694e0', wallSnow: '#eef8ff', wallDark: '#122847',
      winBgm: 'rooftopDash',
    },
  ];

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
      this.pickups = [];
      this.particles = [];
      this.popups = [];
      this.puzzle = null; // active wire switchboard mini-game!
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

    buildLevelGrid(stageNum) {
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

      // Open Central Village Plaza around the Giant Christmas Tree (12..16, 6..8) + Bottom Porch (13..15, 11)!
      for (let ty = 6; ty <= 8; ty++) {
        for (let tx = 12; tx <= 16; tx++) g[ty][tx] = 0;
      }
      g[9][14] = 0; g[10][14] = 0;
      g[11][13] = 0; g[11][14] = 0; g[11][15] = 0;

      // Braid generously (~80%) so exploring in the dark feels cozy and fluid, never cramped!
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
      // Extra open rooms & cross-corridors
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
      pts.reverse(); // from Center Tree -> Junction Box!
      return pts;
    }

    generateStage(stageNum, demoOnly = false) {
      this.stage = stageNum;
      this.stageSpec = STAGES[(stageNum - 1) % STAGES.length];
      this.grid = this.buildLevelGrid(stageNum);
      this.spawnTile = { tx: 14, ty: 11 };
      this.centerTreeTile = { tx: 14, ty: 7 };
      this.allLit = false;
      this.darkAlpha = demoOnly ? 0.55 : 0.94; // Starts in FULL BLACKOUT!
      this.stageClearTimer = 0;
      this.puzzle = null;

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

      // 1. Place Key Broken Electrical Junction Boxes spread cleanly across map sectors!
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
          lightProg: 0, // animates 0 -> 1 cascading bulbs down the cable when fixed!
          wireCount: Math.min(4, this.stageSpec.wireCount),
          cable,
          sparkPhase: Math.random() * 6,
        });
      }

      // 2. Place Lantern Battery Bulbs & Hot Cocoa pickups in the dark!
      this.pickups = [];
      const freeCands = shuffle(walkable.filter((c) => c.d >= 4 && !used.has(keyOf(c.tx, c.ty))));
      const addPickup = (type) => {
        const sp = freeCands.find((c) => !used.has(keyOf(c.tx, c.ty)));
        if (!sp) return;
        used.add(keyOf(sp.tx, sp.ty));
        this.pickups.push({ type, tx: sp.tx, ty: sp.ty, x: tileCenterX(sp.tx), y: tileCenterY(sp.ty), taken: false });
      };
      for (let i = 0; i < 3; i++) addPickup('battery');
      addPickup('cocoa');
      if (stageNum >= 2) addPickup('cocoa');

      // 3. Spawn Spark Gremlins & Shadow Boos prowling the dark (well away from spawn!)
      this.enemies = [];
      const enSpots = shuffle(walkable.filter((c) => c.d >= 9 && !used.has(keyOf(c.tx, c.ty))));
      const spdMult = 1 + Math.min(0.35, (stageNum - 1) * 0.06);
      const totalGremlins = this.stageSpec.gremlins + Math.floor((stageNum - 1) / 4);
      const totalBoos = this.stageSpec.boos;
      let ei = 0;
      for (let i = 0; i < totalGremlins; i++) {
        const sp = enSpots[ei++ % enSpots.length] || { tx: 3, ty: 1 };
        this.enemies.push({
          type: 'gremlin',
          x: tileCenterX(sp.tx), y: tileCenterY(sp.ty),
          dirX: 1, dirY: 0, facing: 1,
          speed: 44 * spdMult,
          stunTimer: 0, shy: false, alive: true,
          animTime: Math.random() * 5,
        });
      }
      for (let i = 0; i < totalBoos; i++) {
        const sp = enSpots[ei++ % enSpots.length] || { tx: 25, ty: 1 };
        this.enemies.push({
          type: 'boo',
          x: tileCenterX(sp.tx), y: tileCenterY(sp.ty),
          dirX: -1, dirY: 0, facing: -1,
          speed: 32 * spdMult,
          stunTimer: 0, shy: false, alive: true,
          animTime: Math.random() * 5,
        });
      }

      this.particles = [];
      this.popups = [];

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
        this.showBanner(`STAGE ${stageNum}: ${this.stageSpec.name} - FIX ${this.boxes.length} LIGHT BOXES!`);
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
        hearts: 3,
        maxHearts: 3,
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
      // Starts in FULL BLACKOUT with our Mario-Underground cave bass music!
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
      this.bannerTimer = 2.1;
    }

    // ===== COLOR-WIRE SWITCHBOARD MINI-GAME =====
    openWirePuzzle(player, box) {
      if (box.fixed || this.puzzle) return;
      const count = box.wireCount;
      const leftWires = WIRE_COLORS.slice(0, count).map((w) => w.id);
      // Shuffle right side cleanly (guarantee at least 1 wire crosses so it's fun!)
      const rightWires = leftWires.slice();
      for (let i = rightWires.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = rightWires[i]; rightWires[i] = rightWires[j]; rightWires[j] = t;
      }
      if (rightWires.every((id, idx) => id === leftWires[idx])) {
        const t = rightWires[0]; rightWires[0] = rightWires[1]; rightWires[1] = t;
      }

      this.puzzle = {
        playerIdx: player.index,
        box,
        leftWires,
        rightWires,
        connected: new Set(),
        activeLeftIdx: 0,
        cursorRightIdx: 0,
        elapsed: 0,
        wrongFlash: 0,
        navCd: 0,
      };
      Audio.sfx.select();
    }

    attemptWireConnect(leftIdx, rightIdx) {
      const pz = this.puzzle;
      if (!pz) return;
      const lId = pz.leftWires[leftIdx];
      const rId = pz.rightWires[rightIdx];
      if (pz.connected.has(lId)) return;

      if (lId === rId) {
        pz.connected.add(lId);
        Audio.sfx.enemyPop(pz.connected.size);
        // Advance activeLeftIdx to next unfixed wire automatically!
        const nextIdx = pz.leftWires.findIndex((id) => !pz.connected.has(id));
        if (nextIdx !== -1) {
          pz.activeLeftIdx = nextIdx;
        } else {
          // ALL WIRES CONNECTED — LIGHTS PERMANENTLY ON IN THIS ZONE!!
          this.completeBoxCircuit(pz.box, pz.elapsed);
          this.puzzle = null;
        }
      } else {
        pz.wrongFlash = 0.25;
        Audio.sfx.creak();
      }
    }

    completeBoxCircuit(box, elapsedSec) {
      box.fixed = true;
      box.lightProg = 0.05;
      const speedBonus = elapsedSec < 5.5 ? 300 : 100;
      const pts = 350 + speedBonus;
      this.score += pts;
      Audio.sfx.unlock();
      this.triggerShake(0.18, 2.5);
      this.spawnBurst(box.x, box.y, '#3dff72', 16);
      this.spawnBurst(box.x, box.y, '#ffd13b', 12);
      this.addPopup(speedBonus >= 300 ? `FAST FIX! +${pts}` : `CIRCUIT FIXED +${pts}`, box.x, box.y - 12, '#3dff72');

      // Permanent Christmas Lights zap & banish dark monsters near the restored circuit!
      for (const en of this.enemies) {
        if (!en.alive) continue;
        if (Math.hypot(en.x - box.x, en.y - box.y) < 88) {
          en.alive = false;
          this.score += 150;
          this.spawnBurst(en.x, en.y, '#ffd13b', 12);
          this.addPopup('LIGHT ZAP! +150', en.x, en.y - 10, '#ffd13b');
        }
      }

      // Check if ALL Junction Boxes in the level are now fixed -> FULL LIGHTS ALWAYS ON!!
      if (this.boxes.every((b) => b.fixed)) {
        this.allLit = true;
        this.stageClearTimer = 2.6;
        const clearBonus = 600 + this.stage * 200;
        this.score += clearBonus;
        // Banish any remaining shadow monsters!
        for (const en of this.enemies) {
          if (en.alive) {
            en.alive = false;
            this.spawnBurst(en.x, en.y, '#ffd13b', 10);
          }
        }
        Audio.sfx.stageClear();
        Audio.startBgm(this.stageSpec.winBgm);
        this.spawnBurst(tileCenterX(this.centerTreeTile.tx), tileCenterY(this.centerTreeTile.ty), '#ffd13b', 28);
        this.spawnBurst(tileCenterX(this.centerTreeTile.tx), tileCenterY(this.centerTreeTile.ty), '#3dff72', 20);
        this.showBanner(`ALL LIGHTS ON! +${clearBonus} - MERRY CHRISTMAS!`);
      } else {
        const left = this.boxes.filter((b) => !b.fixed).length;
        this.showBanner(`ZONE LIT! ${left} LIGHT BOX${left > 1 ? 'ES' : ''} LEFT!`);
      }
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
        if (this.puzzle) {
          if (code === 'Escape' || code === 'KeyE') { this.puzzle = null; Audio.sfx.select(); return; }
          if (code === 'KeyW' || code === 'ArrowUp') {
            this.puzzle.cursorRightIdx = (this.puzzle.cursorRightIdx - 1 + this.puzzle.rightWires.length) % this.puzzle.rightWires.length;
            Audio.sfx.select();
          } else if (code === 'KeyS' || code === 'ArrowDown') {
            this.puzzle.cursorRightIdx = (this.puzzle.cursorRightIdx + 1) % this.puzzle.rightWires.length;
            Audio.sfx.select();
          } else if (code === 'Space' || code === 'Enter' || code === 'KeyF' || code === 'KeyX' || code === 'KeyK') {
            this.attemptWireConnect(this.puzzle.activeLeftIdx, this.puzzle.cursorRightIdx);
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
        const count = pz.leftWires.length;
        const startY = count === 4 ? 86 : 96;
        const rowGap = count === 4 ? 32 : 38;
        // Close button X at top-right of panel (x: 344..364, y: 52..72)
        if (lx >= 340 && lx <= 368 && ly >= 48 && ly <= 74) {
          this.puzzle = null; Audio.sfx.select(); return;
        }
        // Check Left terminal click (select wire)
        for (let i = 0; i < count; i++) {
          const ry = startY + i * rowGap;
          if (lx >= 122 && lx <= 198 && ly >= ry - 14 && ly <= ry + 14) {
            if (!pz.connected.has(pz.leftWires[i])) {
              pz.activeLeftIdx = i;
              Audio.sfx.select();
            }
            return;
          }
          // Check Right terminal click (snap active wire to clicked color!)
          if (lx >= 282 && lx <= 358 && ly >= ry - 14 && ly <= ry + 14) {
            pz.cursorRightIdx = i;
            this.attemptWireConnect(pz.activeLeftIdx, i);
            return;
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
            if (pad.just.up) {
              this.puzzle.cursorRightIdx = (this.puzzle.cursorRightIdx - 1 + this.puzzle.rightWires.length) % this.puzzle.rightWires.length;
              Audio.sfx.select();
            } else if (pad.just.down) {
              this.puzzle.cursorRightIdx = (this.puzzle.cursorRightIdx + 1) % this.puzzle.rightWires.length;
              Audio.sfx.select();
            } else if (pad.just.a || pad.just.x || pad.just.rt) {
              this.attemptWireConnect(this.puzzle.activeLeftIdx, this.puzzle.cursorRightIdx);
            } else if (pad.just.b) {
              this.puzzle = null; Audio.sfx.select();
            }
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

      for (const fl of this.snowflakes) {
        fl.y += fl.spd * dt; fl.x -= 5 * dt;
        if (fl.y > H) { fl.y = HUD_H; fl.x = Math.random() * W; }
        if (fl.x < 0) fl.x = W;
      }

      if (this.state !== 'playing') return;

      // Animate permanent Christmas Light cascades racing along fixed cables!
      for (const bx of this.boxes) {
        if (bx.fixed && bx.lightProg < 1) {
          bx.lightProg = Math.min(1, bx.lightProg + dt * 1.4);
        }
      }

      // When ALL lights are restored, illuminate the ENTIRE neighborhood permanently!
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

      // Wire Switchboard Puzzle Open (supports Touch D-pad navigation too!)
      if (this.puzzle) {
        this.puzzle.elapsed += dt;
        if (this.puzzle.wrongFlash > 0) this.puzzle.wrongFlash = Math.max(0, this.puzzle.wrongFlash - dt);
        const tp = this.input.touchPressed;
        if (tp.up) {
          this.puzzle.cursorRightIdx = (this.puzzle.cursorRightIdx - 1 + this.puzzle.rightWires.length) % this.puzzle.rightWires.length;
          Audio.sfx.select();
        } else if (tp.down) {
          this.puzzle.cursorRightIdx = (this.puzzle.cursorRightIdx + 1) % this.puzzle.rightWires.length;
          Audio.sfx.select();
        } else if (tp.fix) {
          this.attemptWireConnect(this.puzzle.activeLeftIdx, this.puzzle.cursorRightIdx);
        }
        this.updateParticlesAndPopups(dt);
        // In 1P, enemies wait respectfully while player wires; in 2P, buddy keeps moving!
        if (this.players.length === 1) return;
      }

      for (const p of this.players) {
        if (this.puzzle && this.puzzle.playerIdx === p.index) continue;
        this.updatePlayer(p, dt);
      }
      for (const en of this.enemies) this.updateEnemy(en, dt);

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

      // Rubber-Boot Static Dash (stuns nearby Spark Gremlins!)
      if (inp.dashJust && p.dashCd <= 0) {
        p.dashTimer = 0.34;
        p.dashCd = 2.6;
        Audio.sfx.jump();
        this.spawnBurst(p.x, p.y, '#6be6ff', 10);
        for (const en of this.enemies) {
          if (en.alive && Math.hypot(en.x - p.x, en.y - p.y) < 34) {
            en.stunTimer = 2.8;
            Audio.sfx.emp();
            this.addPopup('ZAPPED!', en.x, en.y - 10, '#6be6ff');
          }
        }
      }

      // Open Broken Junction Box Switchboard when standing near it!
      if (inp.fixJust) {
        const nearBox = this.boxes.find((b) => !b.fixed && Math.hypot(b.x - p.x, b.y - p.y) < 20);
        if (nearBox) {
          this.openWirePuzzle(p, nearBox);
          return;
        }
      }

      // Smooth Corner-Assist Movement!
      const speed = p.dashTimer > 0 ? 116 : 72;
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

      // Collect Lantern Batteries & Hot Cocoa!
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        if (Math.hypot(p.x - pk.x, p.y - pk.y) < 11) {
          pk.taken = true;
          Audio.sfx.pickup();
          if (pk.type === 'battery') {
            p.batteryTimer = 11.0;
            this.score += 100;
            this.addPopup('BRIGHT LANTERN!', pk.x, pk.y - 8, '#ffe866');
          } else {
            p.hearts = Math.min(p.maxHearts, p.hearts + 1);
            p.dashCd = 0;
            this.score += 100;
            this.addPopup('COCOA +1 HEART!', pk.x, pk.y - 8, '#ff77a8');
          }
          this.spawnBurst(pk.x, pk.y, '#ffd13b', 8);
        }
      }
    }

    isInLanternCone(p, ex, ey) {
      const dx = ex - p.x, dy = ey - p.y;
      const dist = Math.hypot(dx, dy);
      const maxRange = p.batteryTimer > 0 ? 115 : 88;
      if (dist > maxRange || dist < 1) return false;
      const dot = (dx / dist) * p.facingX + (dy / dist) * p.facingY;
      return dot >= 0.62; // ~51° half-angle warm lantern beam!
    }

    isInsideLitZone(x, y) {
      for (const b of this.boxes) {
        if (b.fixed && Math.hypot(x - b.x, y - b.y) < 62) return true;
      }
      return false;
    }

    updateEnemy(en, dt) {
      if (!en.alive) return;
      en.animTime += dt;
      if (en.stunTimer > 0) {
        en.stunTimer = Math.max(0, en.stunTimer - dt);
        return;
      }

      const living = this.players.filter((p) => p.alive);
      if (living.length === 0) return;

      // Shadow Boo freezes shyly whenever ANY player's lantern cone shines on it!
      if (en.type === 'boo') {
        en.shy = living.some((p) => this.isInLanternCone(p, en.x, en.y));
        if (en.shy) return;
        // Gently drifts through walls toward nearest dark player (but avoids permanently lit zones!)
        let target = living[0], bestD = Infinity;
        for (const p of living) {
          const dd = Math.hypot(p.x - en.x, p.y - en.y);
          if (dd < bestD) { bestD = dd; target = p; }
        }
        if (bestD > 4) {
          const nx = en.x + ((target.x - en.x) / bestD) * en.speed * dt;
          const ny = en.y + ((target.y - en.y) / bestD) * en.speed * dt;
          if (!this.isInsideLitZone(nx, ny)) {
            en.x = nx; en.y = ny;
          }
          en.facing = target.x < en.x ? -1 : 1;
        }
      } else {
        // Spark Gremlin patrols dark corridors cleanly!
        const tx = Math.floor(en.x / TILE), ty = Math.floor(en.y / TILE);
        const cx = tileCenterX(tx), cy = tileCenterY(ty);
        const step = en.speed * dt;
        const nearC = Math.abs(en.x - cx) < 2.2 && Math.abs(en.y - cy) < 2.2;
        if (nearC || !this.canWalkPixel(en.x + en.dirX * step, en.y + en.dirY * step)) {
          const valid = DIRS.filter((d) => !this.isWall(tx + d.dx, ty + d.dy) && !this.isInsideLitZone(tileCenterX(tx + d.dx), tileCenterY(ty + d.dy)));
          const pool = valid.filter((d) => !(d.dx === -en.dirX && d.dy === -en.dirY));
          const choices = pool.length > 0 ? pool : (valid.length > 0 ? valid : DIRS.filter((d) => !this.isWall(tx + d.dx, ty + d.dy)));
          if (choices.length > 0) {
            const pick = choices[Math.floor(Math.random() * choices.length)];
            en.x = cx; en.y = cy;
            en.dirX = pick.dx; en.dirY = pick.dy;
          }
        }
        const nx = en.x + en.dirX * step, ny = en.y + en.dirY * step;
        if (this.canWalkPixel(nx, ny)) { en.x = nx; en.y = ny; }
        else { en.dirX = -en.dirX; en.dirY = -en.dirY; }
        if (en.dirX !== 0) en.facing = en.dirX;
      }

      // Check damage against players
      for (const p of living) {
        if (p.invuln > 0 || p.dashTimer > 0) continue;
        if (this.puzzle && this.puzzle.playerIdx === p.index) continue;
        if (Math.hypot(p.x - en.x, p.y - en.y) < 10) {
          this.hurtPlayer(p);
          en.stunTimer = 1.6;
          break;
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
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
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
      if (this.puzzle && this.state === 'playing') this.renderWirePuzzle(ctx);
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
            // Hedges twinkle brightly when all lights are restored (or inside a fixed lit zone!)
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

      // Draw Christmas Light Cables connecting Center Tree -> Every Junction Box!
      for (const box of this.boxes) {
        const pts = box.cable;
        if (pts.length < 2) continue;
        ctx.strokeStyle = box.fixed ? '#2c8a48' : '#3a4a6b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(OFF_X + pts[0].x, OFF_Y + pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(OFF_X + pts[i].x, OFF_Y + pts[i].y);
        ctx.stroke();
        ctx.lineWidth = 1;

        // Festive twinkling bulbs along fixed cables!
        if (box.fixed) {
          const litCount = Math.ceil(pts.length * box.lightProg);
          for (let i = 0; i < litCount; i++) {
            const p = pts[i];
            ctx.fillStyle = bulbCols[(i + box.id + Math.floor(this.tick / 14)) % 4];
            ctx.fillRect(Math.round(OFF_X + p.x - 1), Math.round(OFF_Y + p.y - 1), 3, 3);
          }
        }
      }

      // Giant Center Village Christmas Tree (dark until ALL circuits restored -> blazes bright!)
      const tx = OFF_X + tileCenterX(this.centerTreeTile.tx);
      const ty = OFF_Y + tileCenterY(this.centerTreeTile.ty);
      if (this.allLit) {
        ctx.fillStyle = 'rgba(255, 209, 59, 0.35)';
        ctx.beginPath(); ctx.arc(tx, ty, 18 + Math.sin(this.tick * 0.2) * 3, 0, Math.PI * 2); ctx.fill();
      }
      this.drawSprite(this.allLit ? GameSprites.treeBright : GameSprites.treeDark, tx, ty - 2, false, 1.5);
    }

    renderEntities(ctx) {
      // Junction Boxes!
      for (const bx of this.boxes) {
        const cx = OFF_X + bx.x, cy = OFF_Y + bx.y;
        ctx.fillStyle = bx.fixed ? 'rgba(61, 255, 114, 0.32)' : 'rgba(255, 77, 90, 0.25)';
        ctx.beginPath(); ctx.arc(cx, cy, 8.5, 0, Math.PI * 2); ctx.fill();
        this.drawSprite(bx.fixed ? GameSprites.boxFixed : GameSprites.boxBroken, cx, cy, false, 1.15);
      }

      // Pickups (Batteries & Hot Cocoa)
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const cx = OFF_X + pk.x, cy = OFF_Y + pk.y + Math.sin(this.tick * 0.14 + pk.tx) * 1.2;
        ctx.fillStyle = pk.type === 'battery' ? 'rgba(255, 232, 102, 0.28)' : 'rgba(255, 119, 168, 0.28)';
        ctx.beginPath(); ctx.arc(cx, OFF_Y + pk.y, 6.5, 0, Math.PI * 2); ctx.fill();
        this.drawSprite(pk.type === 'battery' ? GameSprites.battery : this.common.cocoa, cx, cy, false, 1.15);
      }

      // Spark Gremlins & Shadow Boos!
      for (const en of this.enemies) {
        if (!en.alive) continue;
        const cx = OFF_X + en.x, cy = OFF_Y + en.y;
        const f = Math.floor(en.animTime * 8) % 2 === 0;
        const spr = en.type === 'boo'
          ? (en.shy ? GameSprites.booShy : GameSprites.booChase)
          : (f ? GameSprites.gremlin1 : GameSprites.gremlin2);
        this.drawSprite(spr, cx, cy, en.facing < 0, 1.15);
        if (en.stunTimer > 0) Font.draw(ctx, 'ZAP!', cx, cy - 12, '#6be6ff', 1, 'center', '#080e1c');
        else if (en.shy) Font.draw(ctx, 'SHY!', cx, cy - 12, '#ffd13b', 1, 'center', '#080e1c');
      }

      // Players (Santa & Elf with Golden Lanterns!)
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

      // 1. PERMANENT ALWAYS-ON LIGHT ZONES around every FIXED Junction Box & its lit Christmas Cable!!
      for (const bx of this.boxes) {
        if (!bx.fixed) continue;
        punch(OFF_X + bx.x, OFF_Y + bx.y, 76 * bx.lightProg + 14, 1.0);
        const litN = Math.ceil(bx.cable.length * bx.lightProg);
        for (let i = 0; i < litN; i += 2) {
          punch(OFF_X + bx.cable[i].x, OFF_Y + bx.cable[i].y, 32, 0.92);
        }
      }

      // 2. Santa & Elf Directional Golden Lanterns!
      for (const p of this.players) {
        if (!p.alive) continue;
        const boost = p.batteryTimer > 0 ? 24 : 0;
        // Cozy aura around Santa
        punch(OFF_X + p.x, OFF_Y + p.y, 44 + boost * 0.5 + flicker, 1.0);
        // Aimable forward lantern beam!
        punch(OFF_X + p.x + p.facingX * 26, OFF_Y + p.y + p.facingY * 26, 62 + boost + flicker, 0.98);
      }

      // 3. Soft center plaza glow so you know where the main Christmas Tree stands!
      punch(OFF_X + tileCenterX(this.centerTreeTile.tx), OFF_Y + tileCenterY(this.centerTreeTile.ty), 28, 0.72);

      // 4. Tiny dim fault sparks on unfixed Junction Boxes so you can track them!
      for (const bx of this.boxes) {
        if (bx.fixed) continue;
        const sp = Math.sin(this.tick * 0.16 + bx.sparkPhase);
        if (sp > 0.35) punch(OFF_X + bx.x, OFF_Y + bx.y, 18, 0.65);
      }

      lctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.lightBuf, 0, 0);

      // Warm cozy golden tint from Santa's lantern + fixed Christmas light zones!
      for (const p of this.players) {
        if (!p.alive) continue;
        const lx = OFF_X + p.x + p.facingX * 18, ly = OFF_Y + p.y + p.facingY * 18;
        ctx.fillStyle = `rgba(255, 210, 90, ${(this.darkAlpha * 0.12).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(lx, ly, 48 + flicker, 0, Math.PI * 2); ctx.fill();
      }
    }

    renderAboveDark(ctx) {
      // Faint sparking pulses traveling along broken dark cables so players can follow wires in the dark!
      for (const bx of this.boxes) {
        if (bx.fixed) continue;
        const pts = bx.cable;
        if (pts.length > 1) {
          const idx = Math.floor((this.tick * 0.18 + bx.id * 5) % pts.length);
          const sp = pts[idx];
          ctx.fillStyle = this.tick % 6 < 3 ? '#6be6ff' : '#ffd13b';
          ctx.fillRect(Math.round(OFF_X + sp.x - 1), Math.round(OFF_Y + sp.y - 1), 2, 2);
        }
        // Fault beacon pulse on the Broken Junction Box!
        if (Math.sin(this.tick * 0.18 + bx.sparkPhase) > 0.4) {
          const cx = OFF_X + bx.x, cy = OFF_Y + bx.y;
          ctx.fillStyle = '#ff4d5a';
          ctx.fillRect(cx - 2, cy - 2, 4, 4);
        }
        // Crisp '[FIX!]' prompt when a player walks up to an unfixed Junction Box!
        const near = this.players.some((p) => p.alive && Math.hypot(p.x - bx.x, p.y - bx.y) < 20);
        if (near && !this.puzzle) {
          Font.draw(ctx, 'FIX!', OFF_X + bx.x, OFF_Y + bx.y - 14, '#ffd13b', 1, 'center', '#080e1c');
        }
      }

      // Glowing Monster Eyes peering through the blackout!
      if (this.darkAlpha > 0.35) {
        for (const en of this.enemies) {
          if (!en.alive) continue;
          const cx = OFF_X + en.x, cy = OFF_Y + en.y;
          const ox = en.facing < 0 ? -3 : 1;
          const col = en.stunTimer > 0 ? '#6be6ff' : en.type === 'boo' ? (en.shy ? '#f7f8fc' : '#ff4d5a') : '#38d9ff';
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(cx + ox), Math.round(cy - 3), 2, 2);
          ctx.fillRect(Math.round(cx + ox + 3), Math.round(cy - 3), 2, 2);
        }
      }

      for (const pop of this.popups) {
        Font.draw(ctx, pop.text, Math.round(OFF_X + pop.x), Math.round(OFF_Y + pop.y), pop.color, 1, 'center', '#080e1c');
      }
    }

    renderWirePuzzle(ctx) {
      const pz = this.puzzle;
      const count = pz.leftWires.length;
      const startY = count === 4 ? 86 : 96;
      const rowGap = count === 4 ? 32 : 38;

      ctx.fillStyle = 'rgba(5, 10, 22, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);

      // Steel Christmas Breaker Box Panel
      ctx.fillStyle = '#142038';
      ctx.fillRect(110, 48, 260, 182);
      ctx.strokeStyle = pz.wrongFlash > 0 ? '#ff4d5a' : '#ffd13b';
      ctx.lineWidth = 2;
      ctx.strokeRect(111, 49, 258, 180);
      ctx.lineWidth = 1;

      Font.draw(ctx, 'FIX THE XMAS WIRES!', W / 2, 57, '#ffd13b', 1, 'center', '#080e1c');
      // Close X button
      ctx.fillStyle = '#2c3d63';
      ctx.fillRect(346, 54, 16, 14);
      Font.draw(ctx, 'X', 354, 58, '#ff77a8', 1, 'center');

      const findSpec = (id) => WIRE_COLORS.find((w) => w.id === id) || WIRE_COLORS[0];

      // Draw already-connected glowing wires across the box!
      for (let i = 0; i < count; i++) {
        const id = pz.leftWires[i];
        if (!pz.connected.has(id)) continue;
        const rIdx = pz.rightWires.indexOf(id);
        const spec = findSpec(id);
        ctx.strokeStyle = spec.hex;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(194, startY + i * rowGap);
        ctx.lineTo(286, startY + rIdx * rowGap);
        ctx.stroke();
        ctx.lineWidth = 1;
      }

      // Draw preview dotted guide from active Left wire -> highlighted Right terminal!
      const actSpec = findSpec(pz.leftWires[pz.activeLeftIdx]);
      ctx.strokeStyle = actSpec.hex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(194, startY + pz.activeLeftIdx * rowGap);
      ctx.lineTo(286, startY + pz.cursorRightIdx * rowGap);
      ctx.stroke();
      ctx.lineWidth = 1;

      // Left & Right Color Terminals
      for (let i = 0; i < count; i++) {
        const y = startY + i * rowGap;
        const lSpec = findSpec(pz.leftWires[i]);
        const rSpec = findSpec(pz.rightWires[i]);
        const lDone = pz.connected.has(lSpec.id);
        const rDone = pz.connected.has(rSpec.id);
        const lSel = i === pz.activeLeftIdx && !lDone;
        const rSel = i === pz.cursorRightIdx;

        // Left terminal
        ctx.fillStyle = lSpec.hex;
        ctx.fillRect(126, y - 10, 68, 20);
        if (lSel && Math.floor(this.tick / 10) % 2 === 0) {
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
          ctx.strokeRect(124, y - 12, 72, 24); ctx.lineWidth = 1;
        }
        Font.draw(ctx, `${lSpec.sym} ${lSpec.label}`, 160, y - 3, '#0b1324', 1, 'center');

        // Right terminal
        ctx.fillStyle = rSpec.hex;
        ctx.fillRect(286, y - 10, 68, 20);
        if (rSel) {
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
          ctx.strokeRect(284, y - 12, 72, 24); ctx.lineWidth = 1;
        }
        Font.draw(ctx, rDone ? 'OK!' : `${rSpec.sym} ${rSpec.label}`, 320, y - 3, '#0b1324', 1, 'center');
      }

      Font.draw(ctx,
        this.gamepadActive ? 'UP/DOWN: PICK COLOR - A/X: CONNECT!' : 'TAP MATCHING COLOR OR UP/DOWN + SPACE!',
        W / 2, 214, '#cce4ff', 1, 'center'
      );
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
        const lantTxt = p1.batteryTimer > 0 ? `SUPER:${Math.ceil(p1.batteryTimer)}S` : 'LANTERN';
        Font.draw(ctx, lantTxt, 48, 9, p1.batteryTimer > 0 ? '#ffe866' : '#ffd13b', 1, 'left');
      }

      const fixedN = this.boxes.filter((b) => b.fixed).length;
      const goalTxt = this.allLit ? 'ALL LIGHTS ON!' : `CIRCUITS ${fixedN}/${this.boxes.length}`;
      Font.draw(ctx, goalTxt, 194, 9, this.allLit ? '#3dff72' : '#6be6ff', 1, 'center');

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

      // Compact non-blocking top ribbon banner!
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
      Font.draw(ctx, 'EXPLORE THE BLACKOUT BY LANTERN & FIX THE XMAS WIRES!', W / 2, 62, '#6be6ff', 1, 'center');

      this.drawSprite(GameSprites.santa1, 128, 98, false, 1.5);
      this.drawSprite(GameSprites.boxBroken, 182, 98, false, 1.4);
      this.drawSprite(GameSprites.boxFixed, 234, 98, false, 1.4);
      this.drawSprite(GameSprites.gremlin1, 286, 98, true, 1.4);
      this.drawSprite(GameSprites.booShy, 336, 98, true, 1.4);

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
        this.gamepadActive ? 'MOVE/AIM LANTERN: STICK - A/X: FIX BOX - B/RB: ZAP DASH' : 'MOVE/AIM: WASD - SPACE/F: FIX BOX - SHIFT: ZAP DASH',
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
      ctx.fillRect(68, 62, W - 136, 146);
      ctx.strokeStyle = '#ffd13b';
      ctx.strokeRect(68.5, 62.5, W - 137, 145);
      Font.draw(ctx, 'PAUSED', W / 2, 76, '#ffd13b', 2, 'center');
      Font.draw(ctx, 'FOLLOW SPARKING CABLES TO BROKEN JUNCTION BOXES!', W / 2, 110, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'SHINE YOUR LANTERN AT SHADOW BOOS TO FREEZE THEM!', W / 2, 126, '#ffe866', 1, 'center');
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
