(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.PowerTowerSprites;
  const Levels = global.PowerTowerLevels;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'power-tower';
  const W = 480;
  const H = 270;
  const SCALE = 3;
  const HUD_H = 28;
  const VIEW_H = H - HUD_H; // 242

  const WORLD_W = Levels.WORLD_W; // 864
  const WORLD_H = Levels.WORLD_H; // 432
  const ROOM_W = Levels.ROOM_W;   // 432
  const FLOOR_H = Levels.FLOOR_H; // 144

  const GRAVITY = 700;
  const JUMP_VY = -298;
  const MOVE_SPD = 116;

  const WIRE_COLORS = [
    { id: 'red',   hex: '#ff4d5a', label: 'RED',  sym: '*' },
    { id: 'gold',  hex: '#ffd13b', label: 'GOLD', sym: '+' },
    { id: 'green', hex: '#3dff72', label: 'GRN',  sym: 'O' },
    { id: 'cyan',  hex: '#6be6ff', label: 'CYAN', sym: '#' },
  ];

  const rotateMaskCW = (m) => ((m & 1) << 1) | ((m & 2) << 1) | ((m & 4) << 1) | ((m & 8) >> 3);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');
  const rectOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function roomIdAt(x, y) {
    const col = clamp(Math.floor(x / ROOM_W), 0, 1);
    const row = clamp(Math.floor(y / FLOOR_H), 0, 2);
    return row * 2 + col;
  }

  class PowerTowerGame {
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

      this.lightBuf = document.createElement('canvas');
      this.lightBuf.width = W;
      this.lightBuf.height = H;
      this.lctx = this.lightBuf.getContext('2d');

      this.knitMode = Storage.getPrefs().knitMode || 'full';
      this.common = CoreSprites.common();

      this.input = Input.create({
        onKeyDown: (code) => this.onKeyJustPressed(code),
        onGamepadChange: (active, count) => {
          if (active && this.state === 'title' && count === 1) this.numPlayers = 1;
          this.notifyUI();
        },
        onTouchAction: (name) => {
          if ((this.state === 'title' || this.state === 'gameOver') && (name === 'fire' || name === 'jump' || name === 'fix')) {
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
      this.lastTs = 0;
      this.accum = 0;
      this.fixedDt = 1 / 60;

      this.numPlayers = 1;
      this.stage = 1;
      this.score = 0;
      this.highScore = Storage.getHighScore(GAME_ID, 3000);
      this.bestStage = Storage.getJSON('power_tower_best_stage', 1) || 1;
      this.newHighScore = false;

      this.shakeTimer = 0;
      this.shakeMag = 0;
      this.bannerText = '';
      this.bannerTimer = 0;
      this.lastPipeSig = '';

      this.camX = 0;
      this.camY = 0;
      this.surge = null;

      this.players = [];
      this.loadTower(1, true);
      this.notifyUI();

      this.boundLoop = (ts) => this.loop(ts);
      global.requestAnimationFrame(this.boundLoop);
    }

    get gamepadActive() { return this.input.gamepadActive; }
    notifyUI() { if (typeof this.onStateChange === 'function') this.onStateChange(); }

    cycleKnitMode() {
      const order = ['full', 'light', 'off'];
      this.knitMode = order[(order.indexOf(this.knitMode) + 1) % order.length];
      Storage.savePrefs({ knitMode: this.knitMode });
      return this.knitMode;
    }

    togglePause() {
      if (this.state === 'playing' && !this.puzzle) {
        this.state = 'paused';
        Audio.sfx.pause();
        this.notifyUI();
      } else if (this.state === 'paused') {
        this.state = 'playing';
        Audio.sfx.select();
        this.notifyUI();
      }
    }

    returnToTitle() {
      this.state = 'title';
      this.puzzle = null;
      this.surge = null;
      Audio.stopBgm();
      this.loadTower(1, true);
      this.notifyUI();
    }

    // ===== TOWER LEVEL LOADER =====
    loadTower(stageNum, demoOnly = false) {
      this.stage = stageNum;
      const spec = Levels.TOWERS[(stageNum - 1) % Levels.TOWERS.length];
      this.tower = spec;
      const geom = Levels.buildTowerGeometry(spec);
      this.solids = geom.solids;
      this.oneWays = geom.oneWays;
      this.ladders = spec.ladders.map((l) => Object.assign({}, l));

      this.litRooms = new Set(spec.initialLitRooms);
      this.dimmedTrapRooms = new Set();
      this.poweredIds = new Set();
      this.allLit = false;
      this.stageClearTimer = 0;
      this.puzzle = null;
      this.surge = null;

      this.hasFlashlight = false;
      this.battery = 100;
      this.superBeamTimer = 0;
      this.plugs = 0;
      this.plugHintTimer = 0;

      // Dynamic Interactive World Toys!
      this.ghostPlatforms = (spec.ghostPlatforms || []).map((g) => Object.assign({ solidTimer: 0, h: 8 }, g));
      this.solarSensors = (spec.solarSensors || []).map((s) => Object.assign({ charge: 0, fixed: false, litNow: false }, s));
      this.bowlSwitches = (spec.bowlSwitches || []).map((b) => Object.assign({ fixed: false, hits: 0, hitFlash: 0, respawnTimer: 0 }, b));
      this.dynamos = (spec.dynamos || []).map((d) => Object.assign({ charge: 0, angle: 0, idleTimer: 0, fixed: false }, d));
      this.levers = (spec.levers || []).map((l) => Object.assign({ active: false, trapTimer: 0, cd: 0 }, l));
      this.breakers = (spec.breakers || []).map((b) => Object.assign({ fixed: false, blownTimer: 0, sparkPhase: Math.random() * 6 }, b));

      this.doors = spec.doors.map((d) => Object.assign({ open: false, openProg: 0 }, d));
      this.elevators = spec.elevators.map((e) => Object.assign({
        y: e.startY, dir: -1, speed: 58, powered: false, pauseTimer: 0, prevY: e.startY,
      }, e));
      this.springs = spec.springs.map((s) => Object.assign({ powered: false, animTimer: 0 }, s));
      this.conveyors = spec.conveyors.map((c) => Object.assign({ powered: false }, c));
      this.zappers = spec.zappers.map((z) => Object.assign({ powered: false, pulse: 0 }, z));

      this.pickups = [{
        type: 'flashlight', x: spec.flashlightPos.x, y: spec.flashlightPos.y,
        room: roomIdAt(spec.flashlightPos.x, spec.flashlightPos.y), taken: false,
      }];
      for (const pk of spec.pickups) this.pickups.push(Object.assign({ taken: false }, pk));

      const tierScale = 1 + Math.floor((stageNum - 1) / 3) * 0.14;
      this.nextEnemyId = 0;
      this.enemies = spec.enemies.map((e) => this.makeEnemy(e.type, e.x, e.y, tierScale));

      // Interactive Volt-Shield Penthouse Mega Boss!
      const bSpec = spec.boss;
      this.boss = {
        name: bSpec.name,
        x: bSpec.x, y: bSpec.y,
        vx: -bSpec.speed * tierScale, vy: 0,
        facing: -1, onGround: false,
        hp: Math.round(bSpec.hp * tierScale),
        maxHp: Math.round(bSpec.hp * tierScale),
        speed: bSpec.speed * tierScale,
        triggerRoom: bSpec.triggerRoom,
        starPos: bSpec.starPos || { x: 140, y: 72 },
        starSpawned: false,
        awake: false, awakeTimer: 0,
        shielded: true, stunTimer: 0,
        minionCd: 3.4,
        alive: true, hitFlash: 0,
        jumpCd: 1.8, shootCd: 2.3, animTime: 0,
      };
      this.masterTree = Object.assign({ lit: false }, spec.masterTree);

      this.shots = [];
      this.enemyBolts = [];
      this.particles = [];
      this.smokePuffs = [];
      this.popups = [];

      if (demoOnly || this.players.length === 0) {
        this.players = [this.makePlayer(0)];
        if (this.numPlayers === 2) this.players.push(this.makePlayer(1));
      } else {
        this.players.forEach((p, idx) => {
          p.x = spec.spawn.x + idx * 18;
          p.y = spec.spawn.y;
          p.vx = 0; p.vy = 0; p.facing = 1;
          p.onGround = false; p.onLadder = false;
          p.coyote = 0; p.jumpBuf = 0; p.dropTimer = 0;
          p.fireCd = 0; p.dashTimer = 0; p.dashCd = 0;
          p.coilTimer = 0; p.starTimer = 0;
          p.invuln = 2.0; p.alive = true;
          p.hearts = Math.min(p.maxHearts, p.hearts + 1);
        });
      }

      const lead = this.players[0];
      if (lead) {
        this.camX = clamp(lead.x - W / 2, 0, WORLD_W - W);
        this.camY = clamp(lead.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
      }
      if (!demoOnly) {
        this.showBanner(`TOWER ${stageNum}: ${spec.name} - GRAB FLASHLIGHT & POWER UP!`, 3.0);
      }
    }

    makeEnemy(type, x, y, tierScale = 1) {
      const i = this.nextEnemyId++;
      return {
        id: i, type, x, y,
        vx: (i % 2 === 0 ? 1 : -1) * (type === 'crawler' ? 44 : type === 'imp' ? 54 : 42) * tierScale,
        vy: 0, facing: i % 2 === 0 ? 1 : -1, onGround: false,
        hp: type === 'crawler' ? 3 : 2,
        freezeHits: 0, frozenTimer: 0, rolling: false, rollVx: 0, comboHits: 0,
        stunTimer: 0, shy: false, carryingPlug: false,
        jumpCd: 1.2 + Math.random() * 2.0,
        shootCd: 2.6 + Math.random() * 1.8,
        alertTimer: 0, alive: true, animTime: Math.random() * 4,
      };
    }

    makePlayer(idx) {
      return {
        index: idx, isElf: idx === 1,
        x: this.tower.spawn.x + idx * 18, y: this.tower.spawn.y,
        vx: 0, vy: 0, facing: 1,
        onGround: false, onLadder: false,
        coyote: 0, jumpBuf: 0, dropTimer: 0,
        fireCd: 0, dashTimer: 0, dashCd: 0,
        coilTimer: 0, starTimer: 0,
        hearts: 4, maxHearts: 4,
        alive: true, invuln: 2.0, animTime: 0,
      };
    }

    startRun() {
      this.state = 'playing';
      this.score = 0;
      this.newHighScore = false;
      this.players = [];
      this.loadTower(1, false);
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
      this.addPopup('P2 ELF JOINED!', p2.x, p2.y - 16, '#3dff72');
      Audio.sfx.confirm();
    }

    showBanner(text, dur = 2.8) {
      this.bannerText = text;
      this.bannerTimer = dur;
    }

    getAllPowerNodes() {
      return [...this.solarSensors, ...this.bowlSwitches, ...this.dynamos, ...this.breakers];
    }

    // ===== COLLISION HELPERS =====
    getAllSolidBoxes(includeLaserGrates = false) {
      const list = this.solids.slice();
      for (const d of this.doors) {
        if (!d.open) list.push({ x: d.x, y: d.y, w: d.w, h: d.h });
      }
      if (includeLaserGrates) {
        for (const bw of this.bowlSwitches) {
          if (!bw.fixed && bw.grateX) {
            const floorY = bw.y + 16;
            list.push({ x: bw.grateX, y: floorY - 56, w: 6, h: 56 });
          }
        }
      }
      return list;
    }

    findLadderAt(x, y) {
      for (const l of this.ladders) {
        if (Math.abs(x - l.x) <= 10 && y >= l.yTop - 8 && y <= l.yBot + 4) return l;
      }
      return null;
    }

    // ===== UNIFIED CROSS-ROOM POWER SURGE CINEMATIC (FOR SOLAR / BOWL / DYNAMO / BREAKER!) =====
    triggerPowerNode(node, popupText = 'KA-CHUNK! +500') {
      if (node.fixed) return;
      node.fixed = true;
      this.poweredIds.add(node.id);
      this.score += 500;
      Audio.sfx.unlock();
      this.triggerShake(0.24, 3.2);
      this.spawnBurst(node.x, node.y - 6, '#3dff72', 18);
      this.spawnBurst(node.x, node.y - 6, '#ffd13b', 14);
      this.addPopup(popupText, node.x, node.y - 18, '#3dff72');
      this.showBanner(node.powersLabel, 3.4);

      this.surge = {
        node,
        timer: 0,
        duration: 1.55,
        applied: false,
      };
    }

    applyPowerNodeEffects(node) {
      for (const rId of (node.powersRooms || [])) {
        this.litRooms.add(rId);
        for (const en of this.enemies) {
          if (en.alive && en.type === 'boo' && roomIdAt(en.x, en.y) === rId) {
            en.alive = false;
            this.score += 150;
            this.spawnBurst(en.x, en.y, '#ffd13b', 16);
            this.addPopup('LIGHT BANISH! +150', en.x, en.y - 12, '#ffd13b');
          }
        }
      }
      for (const d of this.doors) {
        if (d.poweredBy === node.id && !d.open) {
          d.open = true;
          this.spawnBurst(d.x + 6, d.y + 28, '#3dff72', 14);
          this.addPopup('DOOR OPEN!', d.x + 6, d.y + 10, '#3dff72');
        }
      }
      for (const el of this.elevators) {
        if (el.poweredBy === node.id && !el.powered) {
          el.powered = true;
          this.spawnBurst(el.x + el.w / 2, el.y - 8, '#3dff72', 16);
          this.addPopup('LIFT ONLINE!', el.x + el.w / 2, el.y - 20, '#3dff72');
        }
      }
      for (const sp of this.springs) {
        if (sp.poweredBy === node.id && !sp.powered) {
          sp.powered = true;
          this.spawnBurst(sp.x, sp.y - 6, '#ffd13b', 10);
        }
      }
      for (const cv of this.conveyors) {
        if (cv.poweredBy === node.id) cv.powered = true;
      }
      for (const zp of this.zappers) {
        if (zp.poweredBy === node.id) zp.powered = true;
      }
      Audio.sfx.stageClear();
      this.triggerShake(0.24, 3.2);
    }

    // ===== LIVE WALL TOGGLE LEVERS (LIGHTS <-> SUPER ZAPPER TRAP / REVERSE CONVEYOR!) =====
    toggleLever(lv) {
      if (lv.cd > 0) return;
      lv.cd = 0.55;
      lv.active = !lv.active;
      Audio.sfx.confirm();
      this.triggerShake(0.14, 2.0);
      this.spawnBurst(lv.x, lv.y, '#ffd13b', 10);

      if (lv.flipsConveyor) {
        const cv = this.conveyors.find((c) => c.id === lv.flipsConveyor);
        if (cv) {
          cv.dir = -cv.dir;
          this.addPopup(cv.dir > 0 ? 'BELT ->' : '<- BELT', lv.x, lv.y - 14, '#6be6ff');
        }
      }
      if (lv.zapsRoom !== null && lv.zapsRoom !== undefined) {
        if (lv.active) {
          lv.trapTimer = 6.5;
          this.dimmedTrapRooms.add(lv.zapsRoom);
          for (const zp of this.zappers) {
            if (zp.poweredBy === lv.id) zp.powered = true;
          }
          this.addPopup('TRAP MODE! ZAP ON!', lv.x, lv.y - 16, '#3dff72');
        } else {
          lv.trapTimer = 0;
          this.dimmedTrapRooms.delete(lv.zapsRoom);
          for (const zp of this.zappers) {
            if (zp.poweredBy === lv.id) zp.powered = false;
          }
          this.addPopup('LIGHTS RESTORED!', lv.x, lv.y - 16, '#ffd13b');
        }
      }
    }

    // ===== SPECIAL MASTER CIRCUIT PUZZLE (PROCEDURAL 4x3 / 4x4 BIOSHOCK PIPES) =====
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
        const vis = Array.from({ length: rows }, () => Array(cols).fill(false));
        const path = [[0, inR]];
        vis[inR][0] = true;
        const dfs = (c, r) => {
          if (c === cols - 1 && r === outR) return true;
          const dirs = stepDirs.slice();
          for (let i = dirs.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t;
          }
          for (const d of dirs) {
            const nc = c + d.dx, nr = r + d.dy;
            if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || vis[nr][nc]) continue;
            vis[nr][nc] = true; path.push([nc, nr]);
            if (dfs(nc, nr)) return true;
            path.pop(); vis[nr][nc] = false;
          }
          return false;
        };
        dfs(0, inR);
        return path;
      };
      const countBends = (path) => {
        let b = 0, pdx = 1, pdy = 0;
        for (let i = 1; i < path.length; i++) {
          const dx = path[i][0] - path[i - 1][0], dy = path[i][1] - path[i - 1][1];
          if (dx !== pdx || dy !== pdy) b++;
          pdx = dx; pdy = dy;
        }
        if (pdx !== 1 || pdy !== 0) b++;
        return b;
      };

      let best = null;
      for (let attempt = 0; attempt < 24; attempt++) {
        const inR = Math.floor(Math.random() * rows);
        const outR = Math.floor(Math.random() * rows);
        const path = findRandomPath(inR, outR);
        const bends = countBends(path);
        const sig = `${inR}:${outR}:${path.map((p) => p.join(',')).join(';')}`;
        if (path.length >= cols + 1 && path.length <= cols + rows + 3 && bends >= 2 && sig !== this.lastPipeSig) {
          best = { inR, outR, path, sig }; break;
        }
        if (!best || (bends >= 2 && sig !== this.lastPipeSig)) best = { inR, outR, path, sig };
      }
      this.lastPipeSig = best.sig;

      const solved = Array.from({ length: rows }, () => Array(cols).fill(0));
      const { inR, outR, path } = best;
      solved[inR][0] |= 8;
      solved[outR][cols - 1] |= 2;
      for (let i = 0; i < path.length - 1; i++) {
        const [c1, r1] = path[i], [c2, r2] = path[i + 1];
        const d = stepDirs.find((s) => s.dx === c2 - c1 && s.dy === r2 - r1);
        if (d) { solved[r1][c1] |= d.bit; solved[r2][c2] |= d.opp; }
      }
      const decoyPool = [3, 6, 9, 12, 3, 6, 9, 12, 5, 10, 7, 11, 13, 14];
      const grid = solved.map((row) => row.slice());
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (grid[r][c] === 0) grid[r][c] = decoyPool[Math.floor(Math.random() * decoyPool.length)];
        }
      }
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isStr = grid[r][c] === 5 || grid[r][c] === 10;
          const turns = isStr ? (Math.random() < 0.7 ? 1 : 0) : (1 + Math.floor(Math.random() * 3));
          for (let t = 0; t < turns; t++) grid[r][c] = rotateMaskCW(grid[r][c]);
        }
      }
      let guard = 0;
      while (this.evalPipeFlow(grid, inR, outR).solved && guard++ < 8) {
        const [pc, pr] = path[guard % path.length];
        grid[pr][pc] = rotateMaskCW(grid[pr][pc]);
      }
      return { grid, solved, cols, rows, inR, outR, path };
    }

    evalPipeFlow(grid, inR = 1, outR = 1) {
      const rows = grid.length, cols = grid[0].length;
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
          if ((grid[nr][nc] & d.inBit) !== 0) { lit[nr][nc] = true; q.push([nc, nr]); }
        }
      }
      return { lit, solved: lit[outR][cols - 1] && ((grid[outR][cols - 1] & 2) !== 0) };
    }

    openBreakerPuzzle(player, brk) {
      if (brk.fixed || this.puzzle || this.surge) return;
      if (brk.blownTimer > 0) {
        Audio.sfx.creak();
        this.addPopup(`SMOKING! ${Math.ceil(brk.blownTimer)}S`, brk.x, brk.y - 14, '#ff7b3b');
        return;
      }
      if (this.plugs <= 0) {
        Audio.sfx.creak();
        this.plugHintTimer = 4.0;
        this.addPopup('NEED GREEN PLUG!', brk.x, brk.y - 16, '#3dff72');
        this.showBanner('GRAB A GLOWING GREEN FUSE PLUG FIRST!');
        return;
      }
      const built = this.buildPipePuzzle();
      this.puzzle = {
        kind: 'pipes', playerIdx: player.index, breaker: brk,
        grid: built.grid, solvedGrid: built.solved,
        cols: built.cols, rows: built.rows, inR: built.inR, outR: built.outR,
        flow: this.evalPipeFlow(built.grid, built.inR, built.outR),
        curC: 0, curR: built.inR,
        strikes: 0, maxStrikes: 3, timeLeft: 28.0, maxTime: 28.0, wrongFlash: 0,
      };
      Audio.sfx.select();
    }

    closePuzzle(grantGrace = true) {
      if (this.puzzle && grantGrace) {
        const p = this.players[this.puzzle.playerIdx];
        if (p && p.alive) p.invuln = Math.max(p.invuln, 1.2);
      }
      this.puzzle = null;
    }

    blowBreaker(brk) {
      this.closePuzzle(true);
      brk.blownTimer = 15.0;
      this.plugs = Math.max(0, this.plugs - 1);
      const unfixed = this.breakers.filter((b) => !b.fixed).length;
      const avail = this.plugs + this.pickups.filter((pk) => !pk.taken && pk.type === 'plug').length
        + this.enemies.filter((e) => e.alive && e.carryingPlug).length;
      if (avail < unfixed) {
        this.pickups.push({ type: 'plug', x: brk.x - 42, y: brk.y - 4, room: brk.room, taken: false });
      }
      Audio.sfx.emp();
      Audio.sfx.smoke();
      this.triggerShake(0.32, 4.5);
      this.spawnBurst(brk.x, brk.y - 6, '#ff4d5a', 18);
      for (let i = 0; i < 10; i++) {
        this.smokePuffs.push({ x: brk.x + (Math.random() - 0.5) * 12, y: brk.y - 6, vy: -14 - Math.random() * 14, r: 3 + Math.random() * 4, life: 1.4 + Math.random() * 0.7 });
      }
      this.addPopup('FUSE BLEW! 15S!', brk.x, brk.y - 18, '#ff4d5a');
      this.showBanner('FUSE BOX BLEW! 15S SMOKE LOCKOUT - MONSTERS ALERTED!');
      for (const en of this.enemies) {
        if (en.alive && roomIdAt(en.x, en.y) === brk.room) en.alertTimer = 8.0;
      }
    }

    rotatePipeTile(c, r) {
      const pz = this.puzzle;
      if (!pz || pz.kind !== 'pipes') return;
      pz.grid[r][c] = rotateMaskCW(pz.grid[r][c]);
      pz.flow = this.evalPipeFlow(pz.grid, pz.inR, pz.outR);
      Audio.sfx.select();
      if (pz.flow.solved) {
        const brk = pz.breaker;
        this.plugs = Math.max(0, this.plugs - 1);
        this.closePuzzle(true);
        this.triggerPowerNode(brk, 'CIRCUIT FIXED! +500');
      }
    }

    // ===== INPUT HANDLING =====
    handlePuzzleDir(dx, dy) {
      const pz = this.puzzle;
      if (!pz || pz.kind !== 'pipes') return;
      if (dx !== 0) pz.curC = (pz.curC + dx + pz.cols) % pz.cols;
      if (dy !== 0) pz.curR = (pz.curR + dy + pz.rows) % pz.rows;
      Audio.sfx.select();
    }

    handlePuzzleConfirm() {
      const pz = this.puzzle;
      if (pz && pz.kind === 'pipes') this.rotatePipeTile(pz.curC, pz.curR);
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
          if (code === 'Escape') { this.closePuzzle(true); Audio.sfx.select(); return; }
          if (code === 'KeyW' || code === 'ArrowUp') this.handlePuzzleDir(0, -1);
          else if (code === 'KeyS' || code === 'ArrowDown') this.handlePuzzleDir(0, 1);
          else if (code === 'KeyA' || code === 'ArrowLeft') this.handlePuzzleDir(-1, 0);
          else if (code === 'KeyD' || code === 'ArrowRight') this.handlePuzzleDir(1, 0);
          else if (code === 'Space' || code === 'Enter' || code === 'KeyF' || code === 'KeyE' || code === 'KeyX' || code === 'KeyJ') {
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
        if (lx >= 340 && lx <= 368 && ly >= 46 && ly <= 74) { this.closePuzzle(true); Audio.sfx.select(); return; }
        if (pz.kind === 'pipes') {
          const { gx0, gy0, cell } = this.getPipeLayout(pz);
          for (let r = 0; r < pz.rows; r++) {
            for (let c = 0; c < pz.cols; c++) {
              const x0 = gx0 + c * cell, y0 = gy0 + r * cell;
              if (lx >= x0 && lx <= x0 + cell && ly >= y0 && ly <= y0 + cell) {
                pz.curC = c; pz.curR = r; this.rotatePipeTile(c, r); return;
              }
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
          if (p0.just.left || p0.just.right || p0.just.y || p0.just.view) { this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select(); }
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

      let mx = 0, my = 0, jumpJust = false, fireHeld = false, fireJust = false, fixJust = false, dashJust = false;
      if (pIdx === 0) {
        if (held.has('KeyA') || (solo && held.has('ArrowLeft')) || th.left) mx -= 1;
        if (held.has('KeyD') || (solo && held.has('ArrowRight')) || th.right) mx += 1;
        if (held.has('KeyW') || (solo && held.has('ArrowUp')) || th.up) my -= 1;
        if (held.has('KeyS') || (solo && held.has('ArrowDown')) || th.down) my += 1;
        jumpJust = pressed.has('Space') || pressed.has('KeyZ') || pressed.has('KeyW') || (solo && pressed.has('ArrowUp')) || !!tp.jump;
        fireHeld = held.has('KeyF') || held.has('KeyX') || (solo && held.has('KeyJ')) || !!th.fire;
        fireJust = pressed.has('KeyF') || pressed.has('KeyX') || (solo && pressed.has('KeyJ')) || !!tp.fire;
        fixJust = pressed.has('KeyE') || pressed.has('Enter') || !!tp.fix;
        dashJust = pressed.has('ShiftLeft') || pressed.has('KeyC') || !!tp.dash;
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        if (held.has('ArrowLeft') && kbOk('ArrowLeft')) mx -= 1;
        if (held.has('ArrowRight') && kbOk('ArrowRight')) mx += 1;
        if (held.has('ArrowUp') && kbOk('ArrowUp')) my -= 1;
        if (held.has('ArrowDown') && kbOk('ArrowDown')) my += 1;
        jumpJust = (pressed.has('ArrowUp') && kbOk('ArrowUp')) || pressed.has('Numpad0');
        fireHeld = held.has('KeyK') || held.has('KeyL');
        fireJust = pressed.has('KeyK') || pressed.has('KeyL');
        fixJust = (pressed.has('Enter') && kbOk('Enter')) || pressed.has('KeyO');
        dashJust = pressed.has('ShiftRight') || pressed.has('Slash');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) mx = -1;
        else if (pad.curr.right) mx = 1;
        if (pad.curr.up) my = -1;
        else if (pad.curr.down) my = 1;
        if (pad.just.a) jumpJust = true;
        if (pad.curr.x || pad.curr.rt) fireHeld = true;
        if (pad.just.x || pad.just.rt) fireJust = true;
        if (pad.just.y) fixJust = true;
        if (pad.just.b || pad.just.rb || pad.just.lb) dashJust = true;
      }
      return { mx, my, jumpJust, fireHeld, fireJust, fixJust, dashJust };
    }

    // ===== MAIN UPDATE LOOP =====
    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.score))) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      if (this.stage > this.bestStage) {
        this.bestStage = this.stage;
        Storage.setJSON('power_tower_best_stage', this.bestStage);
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
      if (this.superBeamTimer > 0) this.superBeamTimer = Math.max(0, this.superBeamTimer - dt);

      if (this.state !== 'playing') return;

      for (const d of this.doors) {
        if (d.open && d.openProg < 1) d.openProg = Math.min(1, d.openProg + dt * 2.4);
      }
      for (const brk of this.breakers) {
        if (brk.blownTimer > 0) {
          brk.blownTimer = Math.max(0, brk.blownTimer - dt);
          if (this.tick % 9 === 0) {
            this.smokePuffs.push({ x: brk.x + (Math.random() - 0.5) * 10, y: brk.y - 6, vy: -12 - Math.random() * 10, r: 3 + Math.random() * 3, life: 1.0 + Math.random() * 0.5 });
          }
          if (brk.blownTimer === 0) this.addPopup('BOX COOLED!', brk.x, brk.y - 16, '#6be6ff');
        }
      }

      // Cross-room Power Surge Cinematic Pan!
      if (this.surge) {
        this.surge.timer += dt;
        const frac = clamp(this.surge.timer / this.surge.duration, 0, 1);
        if (frac >= 0.42 && !this.surge.applied) {
          this.surge.applied = true;
          this.applyPowerNodeEffects(this.surge.node);
        }
        const t = this.surge.node.panTarget;
        const wantX = clamp(t.x - W / 2, 0, WORLD_W - W);
        const wantY = clamp(t.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
        this.camX += (wantX - this.camX) * Math.min(1, dt * 6.5);
        this.camY += (wantY - this.camY) * Math.min(1, dt * 6.5);
        this.updateParticlesAndPopups(dt);
        if (this.surge.timer >= this.surge.duration) this.surge = null;
        return;
      }

      if (this.allLit) {
        this.stageClearTimer -= dt;
        this.updateParticlesAndPopups(dt);
        if (this.stageClearTimer <= 0) {
          this.loadTower(this.stage + 1, false);
          Audio.startBgm('blackout');
          this.updateRecords();
        }
        return;
      }

      if (this.puzzle) {
        const pz = this.puzzle;
        if (pz.wrongFlash > 0) pz.wrongFlash = Math.max(0, pz.wrongFlash - dt);
        pz.timeLeft -= dt;
        if (pz.timeLeft <= 0) this.blowBreaker(pz.breaker);
        if (this.puzzle) {
          const tp = this.input.touchPressed;
          if (tp.up) this.handlePuzzleDir(0, -1);
          else if (tp.down) this.handlePuzzleDir(0, 1);
          else if (tp.left) this.handlePuzzleDir(-1, 0);
          else if (tp.right) this.handlePuzzleDir(1, 0);
          else if (tp.fix || tp.fire || tp.jump) this.handlePuzzleConfirm();
        }
      }

      // Update In-World Interactive Toys (Ghost Bridges, Solar Sensors, Bowling Vents, Dynamos, Levers, Elevators!)
      this.updateWorldToys(dt);

      // Update Players
      for (const p of this.players) {
        if (this.puzzle && this.puzzle.playerIdx === p.index) continue;
        this.updatePlayer(p, dt);
      }
      if (this.players.length > 1 && this.players[0].alive && this.players[1].alive) {
        const p1 = this.players[0], p2 = this.players[1];
        if (Math.hypot(p2.x - p1.x, p2.y - p1.y) > 250) {
          p2.x = p1.x - p1.facing * 16; p2.y = p1.y; p2.vx = 0; p2.vy = 0;
          this.spawnBurst(p2.x, p2.y - 8, '#3dff72', 8);
        }
      }

      if (this.hasFlashlight && !this.puzzle) {
        const anyInDark = this.players.some((p) => p.alive && !this.litRooms.has(roomIdAt(p.x, p.y)));
        if (anyInDark && this.superBeamTimer <= 0) {
          this.battery = Math.max(15, this.battery - dt * 1.8);
        }
      }

      this.updateShots(dt);
      if (!this.puzzle || this.players.length > 1) {
        for (const en of this.enemies) this.updateEnemy(en, dt);
        this.updateBoss(dt);
        this.updateEnemyBolts(dt);
      }
      this.updateParticlesAndPopups(dt);

      const living = this.players.filter((p) => p.alive);
      if (living.length > 0) {
        const lead = living[0];
        const targetX = clamp(lead.x + lead.facing * 24 - W / 2, 0, WORLD_W - W);
        const targetY = clamp(lead.y - VIEW_H * 0.56, 0, WORLD_H - VIEW_H);
        this.camX += (targetX - this.camX) * Math.min(1, dt * 8.0);
        this.camY += (targetY - this.camY) * Math.min(1, dt * 7.0);
      }

      this.updateRecords();

      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        this.puzzle = null;
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    updateWorldToys(dt) {
      const living = this.players.filter((p) => p.alive);

      // 1. Invisible Ghost Platforms — shine Flashlight beam (or power room) to materialize solid!
      for (const gp of this.ghostPlatforms) {
        const roomLit = this.litRooms.has(gp.room);
        const beamed = living.some((p) =>
          this.isInFlashlightBeam(p, gp.x + gp.w * 0.25, gp.y) ||
          this.isInFlashlightBeam(p, gp.x + gp.w * 0.75, gp.y) ||
          p.starTimer > 0
        );
        if (roomLit || beamed) gp.solidTimer = 1.35;
        else if (gp.solidTimer > 0) gp.solidTimer = Math.max(0, gp.solidTimer - dt);
      }

      // 2. Solar Photo-Sensors — shine Flashlight beam on dish for 1.3s to surge-charge!
      for (const ss of this.solarSensors) {
        if (ss.fixed) continue;
        ss.litNow = living.some((p) => this.isInFlashlightBeam(p, ss.x, ss.y) || (p.starTimer > 0 && Math.hypot(p.x - ss.x, p.y - ss.y) < 90));
        if (ss.litNow) {
          const prevStep = Math.floor(ss.charge * 5);
          ss.charge = Math.min(1, ss.charge + dt * 0.78);
          const nextStep = Math.floor(ss.charge * 5);
          if (nextStep > prevStep) Audio.tone(420 + nextStep * 95, 0.08, 'triangle', 0.16);
          if (ss.charge >= 1) {
            this.triggerPowerNode(ss, 'SOLAR SURGE! +500');
            return;
          }
        } else if (ss.charge > 0) {
          ss.charge = Math.max(0, ss.charge - dt * 0.22);
        }
      }

      // 3. Bowling Bumper Switch — auto-respawn a cheeky Hopper Gremlin if room empties before strike!
      for (const bw of this.bowlSwitches) {
        if (bw.hitFlash > 0) bw.hitFlash = Math.max(0, bw.hitFlash - dt);
        if (bw.fixed) continue;
        const aliveInRoom = this.enemies.some((e) => e.alive && e.type !== 'boo' && roomIdAt(e.x, e.y) === bw.room);
        if (!aliveInRoom) {
          bw.respawnTimer += dt;
          if (bw.respawnTimer >= 2.2) {
            bw.respawnTimer = 0;
            const rp = bw.respawnPos || { x: bw.x - 140, y: bw.y };
            this.enemies.push(this.makeEnemy('gremlin', rp.x, rp.y, 1));
            this.spawnBurst(rp.x, rp.y - 8, '#38d9ff', 10);
            this.addPopup('FRESH TARGET!', rp.x, rp.y - 18, '#6be6ff');
          }
        } else {
          bw.respawnTimer = 0;
        }
      }

      // 4. Shoot-to-Charge Spinning Dynamos!
      for (const dn of this.dynamos) {
        if (dn.fixed) { dn.angle += dt * 11; continue; }
        dn.angle += dt * (1.2 + dn.charge * 12);
        dn.idleTimer += dt;
        if (dn.idleTimer > 1.8 && dn.charge > 0) {
          dn.charge = Math.max(0, dn.charge - dt * 0.14);
        }
      }

      // 5. Live Wall Toggle Levers (auto-restore floodlights after 6.5s Trap Mode!)
      for (const lv of this.levers) {
        if (lv.cd > 0) lv.cd = Math.max(0, lv.cd - dt);
        if (lv.trapTimer > 0) {
          lv.trapTimer -= dt;
          if (lv.trapTimer <= 0) {
            lv.active = false;
            this.dimmedTrapRooms.delete(lv.zapsRoom);
            for (const zp of this.zappers) {
              if (zp.poweredBy === lv.id) zp.powered = false;
            }
          }
        }
      }

      for (const sp of this.springs) {
        if (sp.animTimer > 0) sp.animTimer = Math.max(0, sp.animTimer - dt);
      }
      for (const zp of this.zappers) {
        if (zp.powered) zp.pulse += dt * 10;
      }

      // 6. Powered Elevators (steerable with Up/Down + gentle idle auto-shuttle!)
      for (const el of this.elevators) {
        el.prevY = el.y;
        if (!el.powered) continue;
        const riders = living.filter((p) => p.onGround && p.x >= el.x - 4 && p.x <= el.x + el.w + 4 && Math.abs(p.y - el.y) <= 5);
        let manualDir = 0;
        for (const r of riders) {
          const inp = this.readPlayerInput(r.index);
          if (inp.my !== 0) { manualDir = inp.my; break; }
        }
        if (manualDir !== 0) { el.dir = manualDir; el.pauseTimer = 0; }
        if (el.pauseTimer > 0) {
          el.pauseTimer -= dt;
        } else {
          el.y += el.dir * el.speed * dt;
          if (el.y <= el.minY) { el.y = el.minY; el.dir = 1; el.pauseTimer = 1.0; }
          else if (el.y >= el.maxY) { el.y = el.maxY; el.dir = -1; el.pauseTimer = 1.0; }
          else if (manualDir === 0 && el.minY < 276 && el.maxY > 276 && Math.abs(el.y - 276) < 1.2) {
            el.y = 276; el.pauseTimer = 0.7;
          }
        }
        const dy = el.y - el.prevY;
        if (dy !== 0) { for (const r of riders) r.y += dy; }
      }
    }

    isSolvingPlayer(p) { return !!(this.puzzle && this.puzzle.playerIdx === p.index); }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);
      if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.coilTimer > 0) p.coilTimer = Math.max(0, p.coilTimer - dt);
      if (p.starTimer > 0) p.starTimer = Math.max(0, p.starTimer - dt);
      if (p.dropTimer > 0) p.dropTimer = Math.max(0, p.dropTimer - dt);
      if (p.coyote > 0) p.coyote = Math.max(0, p.coyote - dt);
      if (p.jumpBuf > 0) p.jumpBuf = Math.max(0, p.jumpBuf - dt);

      const inp = this.readPlayerInput(p.index);
      if (inp.mx !== 0) p.facing = inp.mx;

      // Context Interact [E / Enter / Y]: Flip nearby Live Toggle Lever OR open Master Circuit Box!
      if (inp.fixJust) {
        const nearLever = this.levers.find((l) => Math.abs(l.x - p.x) < 22 && Math.abs(l.y - (p.y - 8)) < 22);
        if (nearLever) { this.toggleLever(nearLever); }
        else {
          const nearBreaker = this.breakers.find((b) => !b.fixed && Math.abs(b.x - p.x) < 22 && Math.abs(b.y - p.y) < 24);
          if (nearBreaker) { this.openBreakerPuzzle(p, nearBreaker); return; }
        }
      }

      // Zap-Dash / Stun Flare!
      if (inp.dashJust && p.dashCd <= 0) {
        p.dashTimer = 0.24;
        p.dashCd = 1.6;
        p.vx = p.facing * 238;
        p.vy = Math.min(p.vy, 0);
        p.onLadder = false;
        Audio.sfx.jump();
        this.spawnBurst(p.x, p.y - 8, '#6be6ff', 10);
        for (const en of this.enemies) {
          if (en.alive && !en.frozenTimer && Math.hypot(en.x - p.x, en.y - p.y) < 48) {
            en.stunTimer = 3.2;
            Audio.sfx.emp();
            if (en.carryingPlug) {
              en.carryingPlug = false;
              this.pickups.push({ type: 'plug', x: en.x, y: en.y, room: roomIdAt(en.x, en.y), taken: false });
              this.score += 150;
              this.addPopup('PLUG SAVED! +150', en.x, en.y - 16, '#3dff72');
            } else {
              this.addPopup('ZAPPED!', en.x, en.y - 14, '#6be6ff');
            }
          }
        }
      }

      // Active Frost-Spark Blaster!
      if ((inp.fireHeld || inp.fireJust) && p.fireCd <= 0) {
        const rapid = p.coilTimer > 0 || p.starTimer > 0;
        p.fireCd = rapid ? 0.12 : 0.26;
        this.shots.push({
          x: p.x + p.facing * 9, y: p.y - 8,
          vx: p.facing * (rapid ? 280 : 230), vy: 0,
          rapid, life: 0.72, owner: p.index,
        });
        Audio.sfx.frost();
      }

      // Ladder Climbing!
      const ladder = this.findLadderAt(p.x, p.y);
      if (ladder && (inp.my < 0 || (inp.my > 0 && p.y < ladder.yBot - 2))) {
        p.onLadder = true;
        p.x += (ladder.x - p.x) * Math.min(1, dt * 14);
        p.vy = inp.my * 96;
        p.vx = inp.mx * 52;
      } else if (p.onLadder) {
        if (!ladder) { p.onLadder = false; }
        else {
          p.vy = inp.my * 96; p.vx = inp.mx * 72;
          if (inp.jumpJust && inp.my === 0) { p.onLadder = false; p.vy = JUMP_VY * 0.92; Audio.sfx.jump(); }
        }
      }

      if (!p.onLadder) {
        const spd = MOVE_SPD * (p.starTimer > 0 ? 1.32 : 1.0);
        if (p.dashTimer <= 0) p.vx = inp.mx * spd;
        if (p.onGround) {
          for (const cv of this.conveyors) {
            if (cv.powered && p.x >= cv.x && p.x <= cv.x + cv.w && Math.abs(p.y - cv.y) <= 4) {
              p.vx += cv.dir * cv.speed;
            }
          }
        }
        if (inp.jumpJust) {
          if (inp.my > 0 && p.onGround) { p.dropTimer = 0.2; p.onGround = false; p.y += 3; }
          else p.jumpBuf = 0.12;
        }
        if (p.onGround) p.coyote = 0.11;
        if (p.jumpBuf > 0 && p.coyote > 0) {
          p.vy = JUMP_VY; p.onGround = false; p.coyote = 0; p.jumpBuf = 0;
          Audio.sfx.jump();
        }
        p.vy = Math.min(390, p.vy + GRAVITY * dt);
      }

      // Move & Collide (includes Laser Grates blocking Santa while snowballs roll under!)
      const solids = this.getAllSolidBoxes(true);
      const hw = 5, hh = 14;
      p.x += p.vx * dt;
      let pBox = { x: p.x - hw, y: p.y - hh, w: hw * 2, h: hh };
      for (const s of solids) {
        if (rectOverlap(pBox, s)) {
          if (p.vx > 0) p.x = s.x - hw;
          else if (p.vx < 0) p.x = s.x + s.w + hw;
          p.vx = 0; pBox.x = p.x - hw;
        }
      }

      const prevY = p.y;
      p.y += p.vy * dt;
      p.onGround = false;
      pBox = { x: p.x - hw, y: p.y - hh, w: hw * 2, h: hh };

      if (!p.onLadder) {
        for (const s of solids) {
          if (rectOverlap(pBox, s)) {
            if (p.vy >= 0) { p.y = s.y; p.vy = 0; p.onGround = true; }
            else { p.y = s.y + s.h + hh; p.vy = 0; }
            pBox.y = p.y - hh;
          }
        }
        if (p.vy >= 0 && p.dropTimer <= 0) {
          for (const ow of this.oneWays) {
            if (p.x + hw > ow.x && p.x - hw < ow.x + ow.w && prevY <= ow.y + 4 && p.y >= ow.y) {
              p.y = ow.y; p.vy = 0; p.onGround = true;
            }
          }
          // Materialized Ghost Platforms act as solid jump-through bridges!
          for (const gp of this.ghostPlatforms) {
            if (gp.solidTimer > 0 && p.x + hw > gp.x && p.x - hw < gp.x + gp.w && prevY <= gp.y + 5 && p.y >= gp.y) {
              p.y = gp.y; p.vy = 0; p.onGround = true;
            }
          }
          for (const el of this.elevators) {
            if (p.x + hw > el.x && p.x - hw < el.x + el.w && prevY <= el.y + 6 && p.y >= el.y - 2) {
              p.y = el.y; p.vy = 0; p.onGround = true;
            }
          }
        }
      }

      // Energized Spring Pads!
      for (const sp of this.springs) {
        if (!sp.powered) continue;
        if (Math.abs(p.x - sp.x) < 14 && Math.abs(p.y - sp.y) < 10 && p.vy >= -20) {
          p.vy = sp.vy; p.onGround = false; sp.animTimer = 0.28;
          Audio.sfx.jump();
          this.spawnBurst(sp.x, sp.y - 4, '#ffd13b', 10);
          this.addPopup('BOING!', sp.x, sp.y - 16, '#ffd13b');
        }
      }

      // Collect Pickups!
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        if (Math.hypot(p.x - pk.x, (p.y - 7) - (pk.y - 6)) < 15) {
          pk.taken = true;
          Audio.sfx.pickup();
          if (pk.type === 'flashlight') {
            this.hasFlashlight = true; this.battery = 100; this.score += 100;
            this.addPopup('FLASHLIGHT GOT!', pk.x, pk.y - 16, '#ffe866');
            this.showBanner('SHINE FLASHLIGHT ON GHOST BRIDGES & SOLAR SENSORS!', 3.2);
          } else if (pk.type === 'plug') {
            this.plugs++; this.score += 75;
            this.addPopup('+1 GREEN PLUG!', pk.x, pk.y - 14, '#3dff72');
          } else if (pk.type === 'battery') {
            this.battery = 100; this.superBeamTimer = 10.0; this.score += 100;
            this.addPopup('SUPER BATTERY!', pk.x, pk.y - 14, '#ffe866');
          } else if (pk.type === 'coil') {
            p.coilTimer = 10.0; this.score += 120;
            this.addPopup('RAPID ARC COIL!', pk.x, pk.y - 16, '#6be6ff');
          } else if (pk.type === 'star') {
            p.starTimer = 8.5; this.score += 150;
            this.addPopup('VOLT OVERDRIVE!', pk.x, pk.y - 16, '#ffd13b');
          } else {
            p.hearts = Math.min(p.maxHearts, p.hearts + 1); p.dashCd = 0; this.score += 100;
            this.addPopup('COCOA +1 HEART!', pk.x, pk.y - 14, '#ff77a8');
          }
          this.spawnBurst(pk.x, pk.y - 6, pk.type === 'plug' ? '#3dff72' : '#ffd13b', 10);
        }
      }

      if (!this.boss.alive && !this.allLit && Math.hypot(p.x - this.masterTree.x, p.y - this.masterTree.y) < 24) {
        this.triggerTowerVictory();
      }

      const rId = roomIdAt(p.x, p.y);
      if (!this.hasFlashlight && !this.litRooms.has(rId) && this.bannerTimer <= 0) {
        this.showBanner('PITCH DARK! GRAB THE FLASHLIGHT IN THE LIT ROOM FIRST!', 2.2);
      }
    }

    triggerTowerVictory() {
      this.allLit = true;
      this.masterTree.lit = true;
      this.dimmedTrapRooms.clear();
      for (let i = 0; i < 6; i++) this.litRooms.add(i);
      this.stageClearTimer = 2.8;
      const bonus = 800 + this.stage * 250;
      this.score += bonus;
      this.enemyBolts = [];
      for (const en of this.enemies) {
        if (en.alive) { en.alive = false; this.spawnBurst(en.x, en.y - 6, '#ffd13b', 10); }
      }
      Audio.sfx.stageClear();
      Audio.startBgm(this.tower.winBgm);
      this.spawnBurst(this.masterTree.x, this.masterTree.y - 12, '#ffd13b', 28);
      this.spawnBurst(this.masterTree.x, this.masterTree.y - 12, '#3dff72', 20);
      this.showBanner(`TOWER ${this.stage} FULLY POWERED! +${bonus} - MERRY CHRISTMAS!`, 3.0);
    }

    // ===== PLAYER SHOTS (FREEZE ENEMIES, CHARGE DYNAMOS, FLIP LEVERS, OVERLOAD BUMPERS, HIT BOSS!) =====
    updateShots(dt) {
      const solids = this.getAllSolidBoxes(false); // Shots pass cleanly through laser grates!
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const s = this.shots[i];
        s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
        let dead = s.life <= 0 || solids.some((b) => s.x >= b.x && s.x <= b.x + b.w && s.y >= b.y && s.y <= b.y + b.h);

        // 1. Shoot Live Wall Toggle Levers from across the room!
        if (!dead) {
          for (const lv of this.levers) {
            if (lv.cd <= 0 && Math.hypot(lv.x - s.x, lv.y - s.y) < 12) {
              dead = true;
              this.toggleLever(lv);
              break;
            }
          }
        }

        // 2. Shoot Spinning Dynamo Wheels to rev them to 100%!
        if (!dead) {
          for (const dn of this.dynamos) {
            if (!dn.fixed && Math.hypot(dn.x - s.x, dn.y - s.y) < 17) {
              dead = true;
              dn.idleTimer = 0;
              dn.charge = Math.min(1, dn.charge + (s.rapid ? 0.14 : 0.2));
              Audio.tone(320 + dn.charge * 420, 0.08, 'square', 0.16);
              this.spawnBurst(dn.x, dn.y, '#ffd13b', 6);
              if (dn.charge >= 1) {
                this.triggerPowerNode(dn, 'DYNAMO 100%! +500');
              }
              break;
            }
          }
        }

        // 3. Emergency fallback on Bowling Bumper (8 direct shots overload it if a kid blasts it directly!)
        if (!dead) {
          for (const bw of this.bowlSwitches) {
            if (!bw.fixed && Math.hypot(bw.x - s.x, bw.y - s.y) < 15) {
              dead = true;
              bw.hits++;
              bw.hitFlash = 0.16;
              Audio.sfx.select();
              this.spawnBurst(bw.x, bw.y, '#ffd13b', 5);
              if (bw.hits >= 8) {
                this.triggerPowerNode(bw, 'BUMPER OVERLOAD! +500');
              } else if (bw.hits === 2) {
                this.addPopup('KICK A SNOWBALL FOR INSTANT SMASH!', bw.x - 45, bw.y - 20, '#6be6ff');
              }
              break;
            }
          }
        }

        // 4. Hit Enemies -> Freeze into kickable Electric Snowballs!
        if (!dead) {
          for (const en of this.enemies) {
            if (!en.alive || en.rolling) continue;
            if (Math.hypot(en.x - s.x, (en.y - 7) - s.y) < 11) {
              dead = true;
              if (en.carryingPlug) {
                en.carryingPlug = false;
                this.pickups.push({ type: 'plug', x: en.x, y: en.y, room: roomIdAt(en.x, en.y), taken: false });
                this.addPopup('PLUG DROPPED!', en.x, en.y - 16, '#3dff72');
              }
              if (s.rapid) {
                en.alive = false; this.score += 120; Audio.sfx.enemyPop(2);
                this.spawnBurst(en.x, en.y - 6, '#6be6ff', 12);
                this.addPopup('ARC ZAP! +120', en.x, en.y - 14, '#6be6ff');
              } else {
                en.freezeHits++; en.stunTimer = 0.45; Audio.sfx.enemyPop(1);
                this.spawnBurst(en.x, en.y - 6, '#6be6ff', 6);
                if (en.freezeHits >= en.hp) {
                  en.frozenTimer = 7.0; en.vx = 0;
                  this.addPopup('FROZEN! KICK IT!', en.x, en.y - 16, '#6be6ff');
                }
              }
              break;
            }
          }
        }

        // 5. Hit Interactive Volt-Shield Penthouse Boss!
        if (!dead && this.boss.alive && this.boss.awake) {
          if (Math.hypot(this.boss.x - s.x, (this.boss.y - 14) - s.y) < 18) {
            dead = true;
            if (this.boss.shielded) {
              Audio.sfx.creak();
              this.spawnBurst(s.x, s.y, '#6be6ff', 5);
              if (this.tick % 18 < 6) this.addPopup('SHIELD! USE ZAPPER OR BOWL!', this.boss.x, this.boss.y - 34, '#6be6ff');
            } else {
              this.damageBoss(1, s.x, s.y);
            }
          }
        }

        if (dead) {
          this.spawnBurst(s.x, s.y, '#6be6ff', 3);
          this.shots.splice(i, 1);
        }
      }
    }

    shatterBossShield(dmg, label) {
      const b = this.boss;
      if (!b.alive) return;
      b.shielded = false;
      b.stunTimer = 5.5;
      b.vy = -195;
      this.triggerShake(0.28, 4.2);
      Audio.sfx.emp();
      this.spawnBurst(b.x, b.y - 14, '#6be6ff', 18);
      this.addPopup(label, b.x, b.y - 36, '#ffd13b');
      this.damageBoss(dmg, b.x, b.y - 14);
    }

    damageBoss(dmg, hx, hy) {
      const b = this.boss;
      if (!b.alive) return;
      b.hp -= dmg; b.hitFlash = 0.16;
      Audio.sfx.enemyPop(3);
      this.spawnBurst(hx, hy, '#ffd13b', 10);
      if (b.hp <= 0) {
        b.alive = false; this.score += 1200;
        Audio.sfx.emp();
        this.triggerShake(0.35, 5.0);
        this.spawnBurst(b.x, b.y - 12, '#ffd13b', 28);
        this.spawnBurst(b.x, b.y - 12, '#6be6ff', 22);
        this.addPopup(`${b.name} K.O.! +1200`, b.x, b.y - 24, '#ffd13b');
        this.showBanner('BOSS DEFEATED! TOUCH THE MASTER CHRISTMAS TREE!');
      }
    }

    // ===== ENEMIES + SLAPSTICK DODGE + SNOWBALL BOWLING SWITCHES =====
    isInFlashlightBeam(p, ex, ey) {
      if (!this.hasFlashlight) return false;
      const dx = ex - p.x, dy = ey - (p.y - 8);
      const dist = Math.hypot(dx, dy);
      const maxR = this.superBeamTimer > 0 ? 165 : 118;
      if (dist > maxR || dist < 1) return false;
      return (dx * p.facing) > 0 && Math.abs(dy) < dist * 0.58 + 18;
    }

    updateEnemy(en, dt) {
      if (!en.alive) return;
      en.animTime += dt;
      const solids = this.getAllSolidBoxes(false); // Snowballs roll straight through laser grates!
      const living = this.players.filter((p) => p.alive);
      const targets = living.filter((p) => !this.isSolvingPlayer(p));

      // 1. ROLLING KICKED ELECTRIC SNOWBALL!
      if (en.rolling) {
        en.vy = Math.min(390, en.vy + GRAVITY * dt);
        en.x += en.rollVx * dt;
        const rBox = { x: en.x - 7, y: en.y - 14, w: 14, h: 14 };
        for (const s of solids) {
          if (rectOverlap(rBox, s)) {
            en.rollVx = -en.rollVx; en.x += Math.sign(en.rollVx) * 3;
            Audio.sfx.select(); break;
          }
        }
        const prevY = en.y;
        en.y += en.vy * dt;
        for (const s of solids) {
          if (rectOverlap({ x: en.x - 7, y: en.y - 14, w: 14, h: 14 }, s) && en.vy >= 0) { en.y = s.y; en.vy = 0; }
        }
        if (en.vy >= 0) {
          for (const ow of this.oneWays) {
            if (en.x + 6 > ow.x && en.x - 6 < ow.x + ow.w && prevY <= ow.y + 4 && en.y >= ow.y) { en.y = ow.y; en.vy = 0; }
          }
        }

        // SMASH SNOWBALL-BOWLING BUMPER SWITCH!!
        for (const bw of this.bowlSwitches) {
          if (!bw.fixed && Math.hypot(bw.x - en.x, bw.y - (en.y - 7)) < 20) {
            en.alive = false;
            this.score += 100;
            this.triggerPowerNode(bw, 'BOWL STRIKE! +600');
            return;
          }
        }

        // Bowl other enemies!
        for (const other of this.enemies) {
          if (other === en || !other.alive || other.rolling) continue;
          if (Math.hypot(other.x - en.x, (other.y - 6) - (en.y - 6)) < 14) {
            other.alive = false; en.comboHits++;
            const pts = 150 * en.comboHits; this.score += pts;
            Audio.sfx.enemyPop(Math.min(4, en.comboHits));
            this.spawnBurst(other.x, other.y - 6, '#ffd13b', 12);
            this.addPopup(`BOWLED! +${pts}`, other.x, other.y - 16, '#ffd13b');
          }
        }

        // Bowl right into Boss -> SHATTERS VOLT SHIELD + 4 DMG!!
        if (this.boss.alive && this.boss.awake && Math.hypot(this.boss.x - en.x, (this.boss.y - 12) - (en.y - 6)) < 22) {
          this.shatterBossShield(4, 'BOWL SHIELD BREAK! -4');
          en.alive = false;
          return;
        }

        en.frozenTimer -= dt;
        if (en.frozenTimer <= 0) {
          en.alive = false; this.score += 100;
          this.spawnBurst(en.x, en.y - 6, '#6be6ff', 14);
        }
        return;
      }

      // 2. STATIONARY FROZEN SNOWBALL — walk into it to KICK IT!
      if (en.frozenTimer > 0) {
        en.frozenTimer -= dt;
        en.vy = Math.min(390, en.vy + GRAVITY * dt);
        en.y += en.vy * dt;
        for (const s of solids) {
          if (rectOverlap({ x: en.x - 7, y: en.y - 14, w: 14, h: 14 }, s) && en.vy >= 0) { en.y = s.y; en.vy = 0; }
        }
        for (const p of targets) {
          if (Math.hypot(p.x - en.x, (p.y - 7) - (en.y - 7)) < 15) {
            en.rolling = true; en.rollVx = (p.facing || 1) * 225; en.frozenTimer = 3.4; en.comboHits = 0;
            Audio.sfx.confirm();
            this.addPopup('KICK!', en.x, en.y - 16, '#ffd13b');
            return;
          }
        }
        if (en.frozenTimer <= 0) en.freezeHits = 0;
        return;
      }

      if (en.stunTimer > 0) {
        en.stunTimer = Math.max(0, en.stunTimer - dt);
        for (const p of targets) {
          if (p.starTimer > 0 && Math.hypot(p.x - en.x, (p.y - 7) - (en.y - 6)) < 14) {
            en.alive = false; this.score += 200; Audio.sfx.enemyPop(3);
            this.spawnBurst(en.x, en.y - 6, '#ffd13b', 14);
            this.addPopup('OVERDRIVE +200!', en.x, en.y - 16, '#ffd13b');
            return;
          }
        }
        return;
      }
      if (en.alertTimer > 0) en.alertTimer = Math.max(0, en.alertTimer - dt);

      // Energized Floor Zapper Trap fries enemies!
      for (const zp of this.zappers) {
        if (zp.powered && en.type !== 'boo' && en.x >= zp.x && en.x <= zp.x + zp.w && Math.abs(en.y - zp.y) <= 4) {
          en.alive = false; this.score += 200; Audio.sfx.emp();
          this.spawnBurst(en.x, en.y - 6, '#3dff72', 14);
          this.addPopup('ZAP TRAP! +200', en.x, en.y - 16, '#3dff72');
          return;
        }
      }

      // 3. SHADOW BOO
      if (en.type === 'boo') {
        if (this.litRooms.has(roomIdAt(en.x, en.y))) {
          en.alive = false; this.spawnBurst(en.x, en.y, '#ffd13b', 12); return;
        }
        en.shy = living.some((p) => this.isInFlashlightBeam(p, en.x, en.y));
        if (en.shy || targets.length === 0) return;
        const p = targets[0];
        const dx = p.x - en.x, dy = (p.y - 8) - en.y, d = Math.hypot(dx, dy);
        if (d > 4 && d < 180) {
          const nx = en.x + (dx / d) * 32 * dt, ny = en.y + (dy / d) * 32 * dt;
          if (!this.litRooms.has(roomIdAt(nx, ny))) { en.x = nx; en.y = ny; }
          en.facing = dx < 0 ? -1 : 1;
        }
      } else {
        const myRoom = roomIdAt(en.x, en.y);
        en.jumpCd -= dt;

        // Cheeky Slapstick Dodge! Hopper Gremlins occasionally hop right over rolling snowballs!
        if (en.type === 'gremlin' && en.onGround && en.jumpCd <= 0) {
          const incomingBall = this.enemies.find((o) =>
            o.alive && o.rolling && Math.abs(o.y - en.y) < 16 && Math.abs(o.x - en.x) < 42 && Math.sign(o.rollVx) === Math.sign(en.x - o.x)
          );
          if (incomingBall && Math.random() < 0.5) {
            en.vy = -215; en.onGround = false; en.jumpCd = 1.8;
            this.addPopup('WHOA!', en.x, en.y - 16, '#ffd13b');
          } else if (Math.random() < 0.35) {
            en.vy = -195; en.onGround = false; en.jumpCd = 2.0 + Math.random() * 1.8;
          } else en.jumpCd = 0.8;
        }

        if (en.type === 'imp' && !en.carryingPlug) {
          const plug = this.pickups.find((pk) => !pk.taken && pk.type === 'plug' && pk.room === myRoom);
          if (plug) {
            en.vx = Math.sign(plug.x - en.x) * 56;
            if (Math.hypot(plug.x - en.x, plug.y - en.y) < 14) {
              plug.taken = true; en.carryingPlug = true; Audio.sfx.bark();
              this.addPopup('IMP STOLE PLUG!', en.x, en.y - 16, '#ff9f43');
            }
          }
        }

        if (en.type === 'gremlin' && !this.puzzle && targets.length > 0) {
          en.shootCd -= dt;
          const p = targets[0];
          if (en.shootCd <= 0 && roomIdAt(p.x, p.y) === myRoom && Math.hypot(p.x - en.x, p.y - en.y) < 140) {
            en.shootCd = 3.4;
            const ang = Math.atan2((p.y - 8) - (en.y - 7), p.x - en.x);
            this.enemyBolts.push({ x: en.x, y: en.y - 7, vx: Math.cos(ang) * 82, vy: Math.sin(ang) * 82, life: 1.8 });
            Audio.sfx.frost();
          }
        }

        // Conveyor pushes enemies too!
        let convPush = 0;
        if (en.onGround) {
          for (const cv of this.conveyors) {
            if (cv.powered && en.x >= cv.x && en.x <= cv.x + cv.w && Math.abs(en.y - cv.y) <= 4) convPush = cv.dir * cv.speed;
          }
        }

        en.vy = Math.min(390, en.vy + GRAVITY * dt);
        const speedMult = en.alertTimer > 0 ? 1.35 : 1.0;
        en.x += (en.vx * speedMult + convPush) * dt;
        const eSolids = this.getAllSolidBoxes(true);
        for (const s of eSolids) {
          if (rectOverlap({ x: en.x - 5, y: en.y - 12, w: 10, h: 12 }, s)) {
            en.vx = -en.vx; en.x += Math.sign(en.vx) * 2; break;
          }
        }
        const rRect = Levels.ROOM_RECTS[myRoom];
        if (en.x < rRect.x + 18) { en.x = rRect.x + 18; en.vx = Math.abs(en.vx); }
        if (en.x > rRect.x + rRect.w - 18) { en.x = rRect.x + rRect.w - 18; en.vx = -Math.abs(en.vx); }
        if (en.vx !== 0) en.facing = Math.sign(en.vx);

        const prevY = en.y;
        en.y += en.vy * dt; en.onGround = false;
        for (const s of eSolids) {
          if (rectOverlap({ x: en.x - 5, y: en.y - 12, w: 10, h: 12 }, s) && en.vy >= 0) { en.y = s.y; en.vy = 0; en.onGround = true; }
        }
        if (en.vy >= 0) {
          for (const ow of this.oneWays) {
            if (en.x + 5 > ow.x && en.x - 5 < ow.x + ow.w && prevY <= ow.y + 4 && en.y >= ow.y) { en.y = ow.y; en.vy = 0; en.onGround = true; }
          }
        }
      }

      for (const p of targets) {
        if (Math.hypot(p.x - en.x, (p.y - 7) - (en.y - 6)) < 12) {
          if (p.starTimer > 0) {
            en.alive = false; this.score += 200; Audio.sfx.enemyPop(3);
            this.spawnBurst(en.x, en.y - 6, '#ffd13b', 14);
            this.addPopup('OVERDRIVE +200!', en.x, en.y - 16, '#ffd13b');
          } else if (p.invuln <= 0 && p.dashTimer <= 0) {
            this.hurtPlayer(p); en.stunTimer = 1.6;
          }
        }
      }
    }

    // ===== INTERACTIVE VOLT-SHIELD PENTHOUSE BOSS! =====
    updateBoss(dt) {
      const b = this.boss;
      if (!b.alive) return;
      b.animTime += dt;
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

      const living = this.players.filter((p) => p.alive && !this.isSolvingPlayer(p));
      if (!b.awake) {
        if (living.some((p) => b.triggerRoom.includes(roomIdAt(p.x, p.y)))) {
          b.awake = true;
          this.showBanner(`${b.name}! BREAK SHIELD VIA ZAPPER LEVER OR BOWLED MINION!`, 3.6);
          Audio.sfx.bark();
        }
        return;
      }
      if (living.length === 0) return;

      b.awakeTimer += dt;
      if (!b.starSpawned && (b.awakeTimer >= 10 || b.hp <= b.maxHp * 0.65)) {
        b.starSpawned = true;
        this.pickups.push({ type: 'star', x: b.starPos.x, y: b.starPos.y, room: roomIdAt(b.starPos.x, b.starPos.y), taken: false });
        this.addPopup('OVERDRIVE STAR SPAWNED!', b.starPos.x, b.starPos.y - 14, '#ffd13b');
      }

      if (b.stunTimer > 0) {
        b.stunTimer -= dt;
        b.vy = Math.min(390, b.vy + GRAVITY * dt);
        b.y += b.vy * dt;
        if (b.y >= 132) { b.y = 132; b.vy = 0; b.onGround = true; }
        if (b.stunTimer <= 0) {
          b.shielded = true;
          this.addPopup('SHIELD RECHARGED!', b.x, b.y - 34, '#6be6ff');
        }
        return;
      }

      const target = living[0];
      b.vy = Math.min(390, b.vy + GRAVITY * dt);
      b.jumpCd -= dt;
      b.shootCd -= dt;
      b.minionCd -= dt;

      // Summon kickable Mini-Gremlins so player ALWAYS has snowball bowling ammo!
      if (b.minionCd <= 0) {
        b.minionCd = 5.5;
        const penthouseMinions = this.enemies.filter((e) => e.alive && b.triggerRoom.includes(roomIdAt(e.x, e.y))).length;
        if (penthouseMinions < 2) {
          const sx = clamp(b.x - b.facing * 42, this.tower.openPenthouse ? 60 : 460, WORLD_W - 60);
          this.enemies.push(this.makeEnemy('gremlin', sx, 128, 1));
          this.spawnBurst(sx, 120, '#38d9ff', 10);
        }
      }

      if (b.onGround && b.jumpCd <= 0) {
        b.vy = -250; b.onGround = false; b.jumpCd = 2.4;
        b.vx = Math.sign(target.x - b.x || 1) * b.speed;
      }
      if (b.shootCd <= 0 && !this.puzzle) {
        b.shootCd = 2.4;
        const ang = Math.atan2((target.y - 8) - (b.y - 14), target.x - b.x);
        this.enemyBolts.push({ x: b.x, y: b.y - 14, vx: Math.cos(ang) * 90, vy: Math.sin(ang) * 90, life: 2.2 });
        Audio.sfx.frost();
      }

      b.x += b.vx * dt;
      const minX = this.tower.openPenthouse ? 28 : 448;
      const maxX = WORLD_W - 28;
      if (b.x < minX) { b.x = minX; b.vx = Math.abs(b.speed); }
      if (b.x > maxX) { b.x = maxX; b.vx = -Math.abs(b.speed); }
      b.facing = Math.sign(b.vx || -1);

      b.y += b.vy * dt; b.onGround = false;
      if (b.y >= 132) { b.y = 132; b.vy = 0; b.onGround = true; }

      // Luring Boss onto active Penthouse Floor Zapper SHATTERS SHIELD + deals 3 DMG!
      for (const zp of this.zappers) {
        if (zp.powered && zp.y === 132 && b.onGround && b.x >= zp.x && b.x <= zp.x + zp.w && b.hitFlash <= 0) {
          this.shatterBossShield(3, 'ZAPPER SHIELD BREAK! -3');
          return;
        }
      }

      for (const p of living) {
        if (Math.hypot(p.x - b.x, (p.y - 8) - (b.y - 14)) < 17) {
          if (p.starTimer > 0 && b.hitFlash <= 0) {
            this.shatterBossShield(4, 'OVERDRIVE SMASH! -4');
          } else if (p.invuln <= 0 && p.dashTimer <= 0) {
            this.hurtPlayer(p);
          }
        }
      }
    }

    updateEnemyBolts(dt) {
      const solids = this.getAllSolidBoxes(false);
      for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
        const b = this.enemyBolts[i];
        b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
        let dead = b.life <= 0 || solids.some((s) => b.x >= s.x && b.x <= s.x + s.w && b.y >= s.y && b.y <= s.y + s.h);
        if (!dead) {
          for (const p of this.players) {
            if (!p.alive || p.invuln > 0 || p.dashTimer > 0 || p.starTimer > 0 || this.isSolvingPlayer(p)) continue;
            if (Math.hypot(p.x - b.x, (p.y - 8) - b.y) < 10) {
              this.hurtPlayer(p); dead = true; break;
            }
          }
        }
        if (dead) { this.spawnBurst(b.x, b.y, '#38d9ff', 4); this.enemyBolts.splice(i, 1); }
      }
    }

    hurtPlayer(p) {
      if (p.invuln > 0) return;
      p.hearts--; p.invuln = 2.2;
      Audio.sfx.hurt();
      this.triggerShake(0.22, 3.5);
      this.input.rumble(p.index, 130, 0.65, 0.55);
      this.spawnBurst(p.x, p.y - 8, '#ff4d5a', 12);
      if (p.hearts <= 0) { p.alive = false; this.addPopup('SHORT CIRCUITED!', p.x, p.y - 16, '#ff4d5a'); }
      else this.addPopup('OUCH! -1 HEART', p.x, p.y - 16, '#ff4d5a');
    }

    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = 20 + Math.random() * 62;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, life: 0.32 + Math.random() * 0.25 });
      }
    }

    addPopup(text, x, y, color = '#ffd13b') { this.popups.push({ text, x, y, color, life: 1.25 }); }
    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }

    updateParticlesAndPopups(dt) {
      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const sm = this.smokePuffs[i]; sm.life -= dt; sm.y += sm.vy * dt; sm.r += 3.5 * dt;
        if (sm.life <= 0) this.smokePuffs.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i]; pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i]; pop.life -= dt; pop.y -= 18 * dt;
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
      ctx.fillStyle = '#070c18';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, HUD_H, W, VIEW_H);
      ctx.clip();

      const sx = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeMag) : 0;
      const sy = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeMag) : 0;
      const ox = -Math.round(this.camX) + sx;
      const oy = HUD_H - Math.round(this.camY) + sy;

      ctx.save();
      ctx.translate(ox, oy);
      this.renderWorld(ctx);
      this.renderEntities(ctx);
      ctx.restore();

      this.renderLightingOverlay(ctx, ox, oy);

      ctx.save();
      ctx.translate(ox, oy);
      this.renderAboveDark(ctx);
      ctx.restore();

      ctx.restore();

      this.renderHUD(ctx);
      if (this.puzzle && this.state === 'playing') this.renderPuzzleModal(ctx);
      if (this.state === 'title') this.renderTitle(ctx);
      else if (this.state === 'paused') this.renderPause(ctx);
      else if (this.state === 'gameOver') this.renderGameOver(ctx);

      CoreSprites.present(this.displayCtx, this.buf, this.knitMode, SCALE);
    }

    renderWorld(ctx) {
      const pal = this.tower.palette;
      const bulbCols = ['#ff4d5a', '#ffd13b', '#3dff72', '#6be6ff'];

      // 1. 6 Room Backgrounds + Floodlights
      for (const r of Levels.ROOM_RECTS) {
        const lit = this.litRooms.has(r.id) && !this.dimmedTrapRooms.has(r.id);
        ctx.fillStyle = lit ? pal.bgLit : pal.bgDark;
        ctx.fillRect(r.x, r.y, r.w, r.h);

        ctx.strokeStyle = lit ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.025)';
        for (let bx = r.x + 36; bx < r.x + r.w; bx += 48) {
          ctx.beginPath(); ctx.moveTo(bx, r.y + 12); ctx.lineTo(bx, r.y + r.h - 12); ctx.stroke();
        }
        Font.draw(ctx, this.tower.roomNames[r.id] || '', r.x + r.w / 2, r.y + 22, lit ? 'rgba(255,232,120,0.45)' : 'rgba(130,160,210,0.22)', 1, 'center');

        for (let lx = r.x + 72; lx < r.x + r.w - 40; lx += 120) {
          ctx.fillStyle = '#2d3b59';
          ctx.fillRect(lx - 8, r.y + 12, 16, 4);
          ctx.fillStyle = lit ? '#fff09c' : '#1b2438';
          ctx.fillRect(lx - 5, r.y + 16, 10, 4);
          if (lit) {
            ctx.fillStyle = 'rgba(255, 232, 130, 0.11)';
            ctx.beginPath();
            ctx.moveTo(lx - 8, r.y + 20); ctx.lineTo(lx + 8, r.y + 20);
            ctx.lineTo(lx + 42, r.y + r.h - 12); ctx.lineTo(lx - 42, r.y + r.h - 12);
            ctx.closePath(); ctx.fill();
          }
        }
        if (lit) {
          for (let bx = r.x + 28; bx < r.x + r.w - 20; bx += 24) {
            ctx.fillStyle = bulbCols[(Math.floor(bx / 24) + Math.floor(this.tick / 14)) % 4];
            ctx.fillRect(bx, r.y + 14, 3, 3);
          }
        }
      }

      // 2. Conduit Power Pipes linking ALL cross-room toys!
      for (const node of this.getAllPowerNodes()) {
        const pts = node.conduit;
        if (!pts || pts.length < 2) continue;
        ctx.strokeStyle = node.fixed ? '#3dff72' : '#2f4066';
        ctx.lineWidth = node.fixed ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
        ctx.lineWidth = 1;
      }

      // 3. Solid Walls & One-Way Shelves
      for (const s of this.solids) {
        ctx.fillStyle = pal.wallMain; ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = pal.wallTop; ctx.fillRect(s.x, s.y, s.w, 3);
      }
      for (const ow of this.oneWays) {
        ctx.fillStyle = '#384c73'; ctx.fillRect(ow.x, ow.y, ow.w, ow.h);
        ctx.fillStyle = pal.floorTrim; ctx.fillRect(ow.x, ow.y, ow.w, 2);
      }

      // 4. Materialized Ghost Platforms!
      for (const gp of this.ghostPlatforms) {
        if (gp.solidTimer > 0) {
          ctx.fillStyle = 'rgba(255, 232, 102, 0.85)';
          ctx.fillRect(gp.x, gp.y, gp.w, gp.h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(gp.x + 2, gp.y + 1, gp.w - 4, 2);
        }
      }

      // 5. Ladders
      for (const l of this.ladders) {
        ctx.fillStyle = '#ffd13b';
        ctx.fillRect(l.x - 6, l.yTop, 2, l.yBot - l.yTop);
        ctx.fillRect(l.x + 4, l.yTop, 2, l.yBot - l.yTop);
        for (let ry = l.yTop + 6; ry < l.yBot - 2; ry += 10) ctx.fillRect(l.x - 5, ry, 10, 2);
      }

      // 6. Conveyors, Springs, Floor Zappers, Doors, Elevators & Live Wall Levers!
      for (const cv of this.conveyors) {
        ctx.fillStyle = cv.powered ? '#254a42' : '#1e283d';
        ctx.fillRect(cv.x, cv.y - 4, cv.w, 5);
        const shift = cv.powered ? Math.floor((this.tick * 0.9 * cv.dir) % 12) : 0;
        ctx.fillStyle = cv.powered ? '#3dff72' : '#4a5a7a';
        for (let cx = cv.x + 4; cx < cv.x + cv.w - 4; cx += 12) {
          ctx.fillRect(cx + ((shift + 12) % 12) - 4, cv.y - 3, 5, 2);
        }
      }
      for (const sp of this.springs) {
        const stretch = sp.animTimer > 0 ? 7 : 0;
        ctx.fillStyle = '#2d3b59'; ctx.fillRect(sp.x - 10, sp.y - 4, 20, 4);
        ctx.fillStyle = sp.powered ? '#ffd13b' : '#4a5a7a'; ctx.fillRect(sp.x - 9, sp.y - 8 - stretch, 18, 4);
        if (sp.powered) { ctx.fillStyle = '#3dff72'; ctx.fillRect(sp.x - 3, sp.y - 7 - stretch, 6, 2); }
      }
      for (const zp of this.zappers) {
        ctx.fillStyle = '#26334d'; ctx.fillRect(zp.x, zp.y - 3, zp.w, 4);
        if (zp.powered) {
          ctx.fillStyle = Math.floor(this.tick / 3) % 2 === 0 ? '#6be6ff' : '#3dff72';
          ctx.fillRect(zp.x + 2, zp.y - 6, zp.w - 4, 4);
        }
      }
      for (const d of this.doors) {
        const closedH = Math.round(d.h * (1 - d.openProg));
        if (closedH > 2) {
          ctx.fillStyle = '#3a496b'; ctx.fillRect(d.x, d.y, d.w, closedH);
          ctx.fillStyle = d.open ? '#3dff72' : '#ff4d5a'; ctx.fillRect(d.x + 3, d.y + 4, 6, Math.min(8, closedH - 4));
        }
      }
      for (const el of this.elevators) {
        ctx.strokeStyle = el.powered ? 'rgba(61,255,114,0.45)' : 'rgba(90,110,150,0.28)';
        ctx.beginPath();
        ctx.moveTo(el.x + 8, el.minY - 12); ctx.lineTo(el.x + 8, el.maxY);
        ctx.moveTo(el.x + el.w - 8, el.minY - 12); ctx.lineTo(el.x + el.w - 8, el.maxY);
        ctx.stroke();
        ctx.fillStyle = '#34476b'; ctx.fillRect(el.x, el.y, el.w, 9);
        ctx.fillStyle = el.powered ? '#3dff72' : '#ff4d5a'; ctx.fillRect(el.x + 4, el.y + 2, el.w - 8, 3);
        Font.draw(ctx, el.powered ? 'LIFT ON' : 'NO PWR', el.x + el.w / 2, el.y - 10, el.powered ? '#3dff72' : '#ff77a8', 1, 'center', '#080e1c');
      }

      // Live Wall Toggle Levers!
      for (const lv of this.levers) {
        ctx.fillStyle = '#2d3b59';
        ctx.fillRect(lv.x - 6, lv.y - 6, 12, 12);
        ctx.strokeStyle = lv.active ? '#3dff72' : '#ffd13b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lv.x, lv.y);
        ctx.lineTo(lv.x + (lv.active ? 7 : -7), lv.y - 8);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.fillStyle = lv.active ? '#3dff72' : '#ff4d5a';
        ctx.beginPath(); ctx.arc(lv.x + (lv.active ? 7 : -7), lv.y - 8, 3, 0, Math.PI * 2); ctx.fill();
      }

      // Solar Photo-Sensors!
      for (const ss of this.solarSensors) {
        ctx.fillStyle = '#2c3d61';
        ctx.fillRect(ss.x - 9, ss.y - 11, 18, 22);
        ctx.fillStyle = ss.fixed ? '#3dff72' : ss.litNow ? '#fff29c' : '#c9931c';
        ctx.beginPath(); ctx.arc(ss.x, ss.y, 7, 0, Math.PI * 2); ctx.fill();
        if (!ss.fixed && ss.charge > 0) {
          ctx.strokeStyle = '#3dff72';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(ss.x, ss.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ss.charge);
          ctx.stroke();
          ctx.lineWidth = 1;
        }
      }

      // Snowball-Bowling Bumper Switches + Laser Grates!
      for (const bw of this.bowlSwitches) {
        const floorY = bw.y + 16;
        if (!bw.fixed && bw.grateX) {
          ctx.fillStyle = 'rgba(255, 77, 90, 0.55)';
          ctx.fillRect(bw.grateX, floorY - 56, 4, 42); // gap at bottom lets snowballs roll right under!
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(bw.grateX - 1, floorY - 56, 6, 4);
        }
        ctx.fillStyle = bw.fixed ? '#3dff72' : bw.hitFlash > 0 ? '#ffffff' : '#ff4d5a';
        ctx.beginPath(); ctx.arc(bw.x, bw.y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bw.x, bw.y, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 1;
      }

      // Shoot-to-Charge Spinning Dynamo Wheels!
      for (const dn of this.dynamos) {
        ctx.fillStyle = '#263452';
        ctx.beginPath(); ctx.arc(dn.x, dn.y, 14, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = dn.fixed ? '#3dff72' : '#ffd13b';
        ctx.lineWidth = 2.5;
        for (let k = 0; k < 4; k++) {
          const a = dn.angle + k * (Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(dn.x, dn.y);
          ctx.lineTo(dn.x + Math.cos(a) * 12, dn.y + Math.sin(a) * 12);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
        ctx.fillStyle = dn.fixed ? '#3dff72' : '#6be6ff';
        ctx.beginPath(); ctx.arc(dn.x, dn.y, 4, 0, Math.PI * 2); ctx.fill();
        if (!dn.fixed) {
          ctx.fillStyle = '#18243d'; ctx.fillRect(dn.x - 16, dn.y - 22, 32, 5);
          ctx.fillStyle = '#3dff72'; ctx.fillRect(dn.x - 15, dn.y - 21, Math.round(30 * dn.charge), 3);
        }
      }

      // Master Tree!
      const mt = this.masterTree;
      if (this.allLit || !this.boss.alive) {
        ctx.fillStyle = this.allLit ? 'rgba(255, 209, 59, 0.35)' : 'rgba(61, 255, 114, 0.28)';
        ctx.beginPath(); ctx.arc(mt.x, mt.y - 14, 18 + Math.sin(this.tick * 0.2) * 3, 0, Math.PI * 2); ctx.fill();
      }
      this.drawSprite(this.allLit ? GameSprites.treeBright : GameSprites.treeDark, mt.x, mt.y - 12, false, 1.8);
    }

    renderEntities(ctx) {
      for (const brk of this.breakers) {
        const spr = brk.fixed ? GameSprites.boxFixed : brk.blownTimer > 0 ? GameSprites.boxBlown : GameSprites.boxBroken;
        this.drawSprite(spr, brk.x, brk.y - 8, false, 1.25);
      }

      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const bob = Math.sin(this.tick * 0.14 + pk.x * 0.1) * 2.0;
        const cy = pk.y - 8 + bob;
        if (pk.type === 'plug') {
          ctx.fillStyle = 'rgba(61, 255, 114, 0.34)';
          ctx.beginPath(); ctx.arc(pk.x, pk.y - 7, 9, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffe866';
          ctx.beginPath(); ctx.arc(pk.x, pk.y - 7, 9, 0, Math.PI * 2); ctx.stroke();
          this.drawSprite(GameSprites.plug, pk.x, cy, false, 1.25);
        } else if (pk.type === 'flashlight') {
          ctx.fillStyle = 'rgba(255, 232, 102, 0.36)';
          ctx.beginPath(); ctx.arc(pk.x, pk.y - 7, 11, 0, Math.PI * 2); ctx.fill();
          this.drawSprite(GameSprites.flashlight, pk.x, cy, false, 1.3);
        } else if (pk.type === 'battery') {
          this.drawSprite(GameSprites.battery, pk.x, cy, false, 1.2);
        } else if (pk.type === 'coil') {
          ctx.fillStyle = 'rgba(107, 230, 255, 0.32)';
          ctx.beginPath(); ctx.arc(pk.x, pk.y - 7, 9, 0, Math.PI * 2); ctx.fill();
          this.drawSprite(GameSprites.coil, pk.x, cy, false, 1.2);
        } else if (pk.type === 'star') {
          ctx.fillStyle = 'rgba(255, 209, 59, 0.35)';
          ctx.beginPath(); ctx.arc(pk.x, pk.y - 7, 10, 0, Math.PI * 2); ctx.fill();
          this.drawSprite(GameSprites.voltStar, pk.x, cy, false, 1.25);
        } else {
          this.drawSprite(this.common.cocoa, pk.x, cy, false, 1.15);
        }
      }

      for (const en of this.enemies) {
        if (!en.alive) continue;
        if (en.frozenTimer > 0 || en.rolling) {
          const sb = Math.floor(this.tick / 4) % 2 === 0 ? GameSprites.snowball1 : GameSprites.snowball2;
          this.drawSprite(sb, en.x, en.y - 7, false, 1.35);
          continue;
        }
        const f = Math.floor(en.animTime * 8) % 2 === 0;
        let spr = f ? GameSprites.gremlin1 : GameSprites.gremlin2;
        if (en.type === 'boo') spr = en.shy ? GameSprites.booShy : GameSprites.booChase;
        else if (en.type === 'imp') spr = f ? GameSprites.imp1 : GameSprites.imp2;
        else if (en.type === 'crawler') spr = f ? GameSprites.crawler1 : GameSprites.crawler2;
        this.drawSprite(spr, en.x, en.y - 7, en.facing < 0, 1.25);
        if (en.carryingPlug) this.drawSprite(GameSprites.plug, en.x, en.y - 19, false, 0.9);
      }

      // Interactive Volt-Shield Penthouse Boss!
      if (this.boss.alive) {
        const b = this.boss;
        const spr = Math.floor(b.animTime * 6) % 2 === 0 ? GameSprites.boss1 : GameSprites.boss2;
        if (b.hitFlash <= 0 || Math.floor(this.tick / 2) % 2 === 0) {
          this.drawSprite(spr, b.x, b.y - 14, b.facing < 0, 2.0);
        }
        if (b.awake) {
          if (b.shielded) {
            ctx.strokeStyle = Math.floor(this.tick / 4) % 2 === 0 ? '#6be6ff' : '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(b.x, b.y - 14, 21, 0, Math.PI * 2); ctx.stroke();
            ctx.lineWidth = 1;
          } else {
            Font.draw(ctx, 'VULNERABLE!', b.x, b.y - 42, '#ffd13b', 1, 'center', '#080e1c');
          }
          ctx.fillStyle = '#18243d'; ctx.fillRect(b.x - 24, b.y - 34, 48, 5);
          ctx.fillStyle = b.shielded ? '#6be6ff' : '#ff4d5a';
          ctx.fillRect(b.x - 23, b.y - 33, Math.round(46 * clamp(b.hp / b.maxHp, 0, 1)), 3);
        }
      }

      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.invuln > 0 && Math.floor(this.tick / 4) % 2 === 0) continue;
        const moving = Math.abs(p.vx) > 10;
        const f = Math.floor(p.animTime * 10) % 2 === 0;
        const spr = p.isElf
          ? (moving && f ? GameSprites.elfRun : GameSprites.elfIdle)
          : (!p.onGround && !p.onLadder ? GameSprites.santaJump : moving && f ? GameSprites.santaRun : GameSprites.santaIdle);
        if (p.starTimer > 0) {
          ctx.fillStyle = Math.floor(this.tick / 3) % 2 === 0 ? 'rgba(255,232,102,0.45)' : 'rgba(107,230,255,0.45)';
          ctx.beginPath(); ctx.arc(p.x, p.y - 8, 14, 0, Math.PI * 2); ctx.fill();
        } else if (p.dashTimer > 0) {
          ctx.strokeStyle = '#6be6ff';
          ctx.beginPath(); ctx.arc(p.x, p.y - 8, 13, 0, Math.PI * 2); ctx.stroke();
        }
        this.drawSprite(spr, p.x, p.y - 8, p.facing < 0, 1.3);
      }

      for (const s of this.shots) {
        ctx.fillStyle = s.rapid ? '#ffd13b' : '#6be6ff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.rapid ? 3.5 : 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(s.x - 1), Math.round(s.y - 1), 2, 2);
      }
      for (const pt of this.particles) {
        ctx.fillStyle = pt.color; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
      }
    }

    renderLightingOverlay(ctx, ox, oy) {
      if (this.allLit || !this.lctx) return;
      const lctx = this.lctx;
      lctx.clearRect(0, 0, W, H);
      lctx.globalCompositeOperation = 'source-over';

      let anyDark = false;
      for (const r of Levels.ROOM_RECTS) {
        const isDark = !this.litRooms.has(r.id);
        const isTrapDim = this.dimmedTrapRooms.has(r.id);
        if (!isDark && !isTrapDim) continue;
        anyDark = true;
        lctx.fillStyle = isDark ? 'rgba(4, 7, 18, 0.89)' : 'rgba(6, 12, 28, 0.52)';
        lctx.fillRect(r.x + ox, r.y + oy, r.w, r.h);
      }
      if (!anyDark) return;

      lctx.globalCompositeOperation = 'destination-out';
      const punch = (cx, cy, r, str = 1) => {
        if (typeof lctx.createRadialGradient === 'function') {
          const g = lctx.createRadialGradient(cx, cy, r * 0.14, cx, cy, r);
          g.addColorStop(0, `rgba(0,0,0,${str})`);
          g.addColorStop(0.68, `rgba(0,0,0,${(str * 0.78).toFixed(2)})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          lctx.fillStyle = g;
        } else {
          lctx.fillStyle = 'rgba(0,0,0,1)';
        }
        lctx.beginPath(); lctx.arc(cx, cy, r, 0, Math.PI * 2); lctx.fill();
      };

      const flicker = Math.sin(this.tick * 0.34) * 2;
      const batScale = this.superBeamTimer > 0 ? 1.42 : (0.58 + 0.42 * (this.battery / 100));

      for (const p of this.players) {
        if (!p.alive) continue;
        const sx = p.x + ox, sy = (p.y - 8) + oy;
        if (p.starTimer > 0) {
          punch(sx, sy, 145, 1.0);
        } else if (this.hasFlashlight) {
          punch(sx, sy, 48 * batScale + flicker, 1.0);
          punch(sx + p.facing * 44 * batScale, sy, 76 * batScale + flicker, 0.98);
          punch(sx + p.facing * 86 * batScale, sy, 54 * batScale, 0.85);
        } else {
          punch(sx, sy, 22, 0.78);
        }
      }

      for (const ss of this.solarSensors) {
        if (!ss.fixed) punch(ss.x + ox, ss.y + oy, 26, 0.76);
      }
      for (const pk of this.pickups) {
        if (!pk.taken && (pk.type === 'plug' || pk.type === 'flashlight' || pk.type === 'battery')) {
          punch(pk.x + ox, (pk.y - 6) + oy, 18, 0.72);
        }
      }

      lctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.lightBuf, 0, 0);

      if (this.hasFlashlight) {
        for (const p of this.players) {
          if (!p.alive || (this.litRooms.has(roomIdAt(p.x, p.y)) && !this.dimmedTrapRooms.has(roomIdAt(p.x, p.y)))) continue;
          const sx = p.x + ox, sy = (p.y - 8) + oy;
          ctx.fillStyle = this.superBeamTimer > 0 ? 'rgba(255, 240, 130, 0.16)' : 'rgba(255, 220, 110, 0.10)';
          ctx.beginPath();
          ctx.moveTo(sx + p.facing * 6, sy - 4);
          ctx.lineTo(sx + p.facing * 102 * batScale, sy - 34 * batScale);
          ctx.lineTo(sx + p.facing * 102 * batScale, sy + 34 * batScale);
          ctx.lineTo(sx + p.facing * 6, sy + 4);
          ctx.closePath(); ctx.fill();
        }
      }
    }

    renderAboveDark(ctx) {
      // Surging Golden Lightning Bolt racing through wall conduits during Power-Surge Cinematic!
      if (this.surge && this.surge.node.conduit && this.surge.node.conduit.length > 1) {
        const pts = this.surge.node.conduit;
        const frac = clamp(this.surge.timer / (this.surge.duration * 0.5), 0, 1);
        ctx.strokeStyle = '#ffe866'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        const segs = pts.length - 1, prog = frac * segs;
        for (let i = 0; i < segs; i++) {
          if (prog >= i + 1) ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
          else if (prog > i) {
            const t = prog - i;
            const ex = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t;
            const ey = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
            ctx.lineTo(ex, ey); ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(ex, ey, 6, 0, Math.PI * 2); ctx.fill();
            break;
          }
        }
        ctx.stroke(); ctx.lineWidth = 1;
      }

      // Faint shimmer outline for invisible Ghost Platforms so players spot where to shine their Flashlight!
      for (const gp of this.ghostPlatforms) {
        if (gp.solidTimer <= 0) {
          ctx.strokeStyle = `rgba(255, 232, 102, ${(0.28 + Math.sin(this.tick * 0.14) * 0.14).toFixed(2)})`;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(gp.x + 0.5, gp.y + 0.5, gp.w - 1, gp.h - 1);
          ctx.setLineDash([]);
          Font.draw(ctx, 'SHINE LIGHT', gp.x + gp.w / 2, gp.y - 10, '#ffe866', 1, 'center', '#080e1c');
        }
      }

      // Crystal-clear in-world diegetic prompts for every unique power toy!
      for (const ss of this.solarSensors) {
        if (!ss.fixed) {
          Font.draw(ctx, ss.litNow ? `${Math.round(ss.charge * 100)}%` : 'SOLAR: SHINE!', ss.x - 14, ss.y - 20, '#ffe866', 1, 'center', '#080e1c');
        }
      }
      for (const bw of this.bowlSwitches) {
        if (!bw.fixed) {
          Font.draw(ctx, 'KICK SNOWBALL!', bw.x - 32, bw.y - 22, '#ffd13b', 1, 'center', '#080e1c');
        }
      }
      for (const dn of this.dynamos) {
        if (!dn.fixed) {
          Font.draw(ctx, 'SHOOT DYNAMO!', dn.x, dn.y - 32, '#6be6ff', 1, 'center', '#080e1c');
        }
      }
      for (const lv of this.levers) {
        Font.draw(ctx, lv.active ? 'ACTIVE!' : lv.label, lv.x, lv.y - 18, lv.active ? '#3dff72' : '#ffd13b', 1, 'center', '#080e1c');
      }

      for (const sm of this.smokePuffs) {
        ctx.fillStyle = `rgba(175, 190, 215, ${clamp(sm.life * 0.45, 0, 0.55)})`;
        ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); ctx.fill();
      }
      for (const b of this.enemyBolts) {
        ctx.fillStyle = '#6be6ff'; ctx.beginPath(); ctx.arc(b.x, b.y, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(b.x - 1), Math.round(b.y - 1), 2, 2);
      }

      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const bob = Math.sin(this.tick * 0.14 + pk.x * 0.1) * 1.6;
        if (pk.type === 'flashlight') Font.draw(ctx, 'FLASHLIGHT!', pk.x, Math.round(pk.y - 22 + bob), '#ffe866', 1, 'center', '#080e1c');
        else if (pk.type === 'plug') {
          Font.draw(ctx, 'PLUG', pk.x, Math.round(pk.y - 20 + bob), '#3dff72', 1, 'center', '#080e1c');
          if (this.plugHintTimer > 0) {
            ctx.strokeStyle = '#3dff72';
            ctx.beginPath(); ctx.arc(pk.x, pk.y - 7, 7 + (this.tick % 12), 0, Math.PI * 2); ctx.stroke();
          }
        }
      }

      for (const brk of this.breakers) {
        if (brk.fixed) continue;
        if (brk.blownTimer > 0) {
          Font.draw(ctx, `${Math.ceil(brk.blownTimer)}S`, brk.x, brk.y - 20, '#ff4d5a', 1, 'center', '#080e1c');
          continue;
        }
        const near = this.players.some((p) => p.alive && Math.abs(p.x - brk.x) < 24 && Math.abs(p.y - brk.y) < 24);
        if (near && !this.puzzle) {
          Font.draw(ctx, this.plugs > 0 ? '[E/Y] CIRCUIT!' : 'NEED PLUG', brk.x, brk.y - 22, this.plugs > 0 ? '#ffd13b' : '#3dff72', 1, 'center', '#080e1c');
        }
      }

      for (const en of this.enemies) {
        if (!en.alive || en.frozenTimer > 0 || en.rolling) continue;
        if (this.litRooms.has(roomIdAt(en.x, en.y))) continue;
        const ox = en.facing < 0 ? -3 : 1;
        ctx.fillStyle = en.type === 'boo' ? '#ff4d5a' : en.type === 'imp' ? '#ff9f43' : '#38d9ff';
        ctx.fillRect(Math.round(en.x + ox), Math.round(en.y - 10), 2, 2);
        ctx.fillRect(Math.round(en.x + ox + 3), Math.round(en.y - 10), 2, 2);
        if (en.carryingPlug) { ctx.fillStyle = '#3dff72'; ctx.fillRect(Math.round(en.x - 2), Math.round(en.y - 18), 4, 3); }
      }

      for (const pop of this.popups) {
        Font.draw(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, 1, 'center', '#080e1c');
      }
    }

    renderPuzzleModal(ctx) {
      const pz = this.puzzle;
      ctx.fillStyle = 'rgba(5, 10, 22, 0.78)';
      ctx.fillRect(0, HUD_H, W, VIEW_H);

      ctx.fillStyle = '#142038'; ctx.fillRect(108, 46, 264, 186);
      ctx.strokeStyle = pz.wrongFlash > 0 ? '#ff4d5a' : '#ffd13b'; ctx.lineWidth = 2;
      ctx.strokeRect(109, 47, 262, 184); ctx.lineWidth = 1;
      Font.draw(ctx, 'MASTER CIRCUIT PIPES!', W / 2, 54, '#ffd13b', 1, 'center', '#080e1c');

      const frac = clamp(pz.timeLeft / pz.maxTime, 0, 1);
      ctx.fillStyle = '#253352'; ctx.fillRect(122, 66, 170, 6);
      ctx.fillStyle = frac < 0.3 ? '#ff4d5a' : '#3dff72'; ctx.fillRect(122, 66, Math.round(170 * frac), 6);
      ctx.fillStyle = '#2c3d63'; ctx.fillRect(346, 52, 16, 14);
      Font.draw(ctx, 'X', 354, 56, '#ff77a8', 1, 'center');

      const { gx0, gy0, cell } = this.getPipeLayout(pz);
      const inY = gy0 + pz.inR * cell + Math.floor(cell / 2);
      const outY = gy0 + pz.outR * cell + Math.floor(cell / 2);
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
          const m = pz.grid[r][c], cx = x0 + cell / 2, cy = y0 + cell / 2;
          const pw = cell <= 28 ? 5 : 6, hp = Math.floor(pw / 2);
          ctx.fillStyle = lit ? '#3dff72' : '#7b95c4';
          ctx.fillRect(cx - hp, cy - hp, pw, pw);
          if (m & 1) ctx.fillRect(cx - hp, y0 + 2, pw, cell / 2 - 2);
          if (m & 2) ctx.fillRect(cx, cy - hp, cell / 2 - 2, pw);
          if (m & 4) ctx.fillRect(cx - hp, cy, pw, cell / 2 - 2);
          if (m & 8) ctx.fillRect(x0 + 2, cy - hp, cell / 2 - 2, pw);
        }
      }
      Font.draw(ctx, 'TAP TILE OR MOVE + SPACE/A TO ROTATE!', W / 2, 218, '#cce4ff', 1, 'center');
    }

    renderHUD(ctx) {
      ctx.fillStyle = '#0d172c'; ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = '#2b3e66'; ctx.fillRect(0, HUD_H - 2, W, 2);

      const p1 = this.players[0];
      if (p1) {
        for (let h = 0; h < p1.maxHearts; h++) {
          const spr = h < p1.hearts ? this.common.heart : this.common.heartEmpty;
          ctx.drawImage(spr.right, 6 + h * 10, 9);
        }
        if (this.breakers.length > 0) {
          Font.draw(ctx, `PLUG:${this.plugs}`, 50, 9, this.plugs > 0 ? '#3dff72' : '#9cb2db', 1, 'left');
        }
        const batX = this.breakers.length > 0 ? 100 : 54;
        Font.draw(ctx, this.hasFlashlight ? 'BAT' : 'NO LIGHT', batX, 9, this.hasFlashlight ? '#ffe866' : '#ff77a8', 1, 'left');
        if (this.hasFlashlight) {
          ctx.fillStyle = '#1e2c4d'; ctx.fillRect(batX + 24, 9, 34, 6);
          ctx.fillStyle = this.superBeamTimer > 0 ? '#6be6ff' : this.battery < 25 ? '#ff4d5a' : '#ffe866';
          ctx.fillRect(batX + 25, 10, Math.round(32 * clamp(this.battery / 100, 0, 1)), 4);
        }
      }

      const nodes = this.getAllPowerNodes();
      const fixedN = nodes.filter((n) => n.fixed).length;
      let statusTxt = `PWR ${fixedN}/${nodes.length}`;
      if (p1 && p1.starTimer > 0) statusTxt = `VOLT STAR ${Math.ceil(p1.starTimer)}S`;
      else if (p1 && p1.coilTimer > 0) statusTxt = `ARC COIL ${Math.ceil(p1.coilTimer)}S`;
      else if (!this.boss.alive && !this.allLit) statusTxt = 'LIGHT THE TREE!';
      Font.draw(ctx, statusTxt, 232, 9, '#6be6ff', 1, 'center');
      Font.draw(ctx, `TWR ${this.stage}`, 322, 9, '#ffd13b', 1, 'center');

      // Live 3x2 Mini-Schematic Power Map showing ALL active power objectives!
      const mx0 = 356, my0 = 4, rw = 16, rh = 6;
      for (const r of Levels.ROOM_RECTS) {
        const rx = mx0 + r.col * (rw + 2), ry = my0 + r.row * (rh + 1);
        ctx.fillStyle = this.litRooms.has(r.id) ? '#3dff72' : '#1a2745';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = '#526ca3'; ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
        if (nodes.some((n) => !n.fixed && n.room === r.id)) {
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(rx + rw - 4, ry + 2, 2, 2);
        }
        if (p1 && p1.alive && roomIdAt(p1.x, p1.y) === r.id) {
          ctx.fillStyle = '#ffffff'; ctx.fillRect(rx + 3, ry + 2, 3, 2);
        }
      }

      Font.draw(ctx, padScore(this.score), W - 8, 9, '#ffffff', 1, 'right');

      if (this.bannerTimer > 0 && this.state === 'playing' && !this.puzzle) {
        const bw = Math.min(W - 24, Math.max(Font.measure(this.bannerText, 1) + 20, 180));
        const bx = Math.round((W - bw) / 2);
        ctx.fillStyle = 'rgba(10, 18, 36, 0.86)'; ctx.fillRect(bx, HUD_H + 2, bw, 13);
        ctx.strokeStyle = this.allLit ? '#3dff72' : '#ffd13b'; ctx.strokeRect(bx + 0.5, HUD_H + 2.5, bw - 1, 12);
        Font.draw(ctx, this.bannerText, W / 2, HUD_H + 5, this.allLit ? '#3dff72' : '#ffd13b', 1, 'center', '#080e1c');
      }
    }

    renderTitle(ctx) {
      ctx.fillStyle = 'rgba(6, 11, 24, 0.84)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38'; ctx.fillRect(36, 22, W - 72, H - 44);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2; ctx.strokeRect(37, 23, W - 74, H - 46);

      Font.draw(ctx, 'POWER TOWER', W / 2, 36, '#ffd13b', 2, 'center', '#7a1219');
      Font.draw(ctx, 'SOLAR BRIDGES, SNOWBALL SWITCHES, DYNAMOS & BOSSES!', W / 2, 62, '#6be6ff', 1, 'center');

      this.drawSprite(GameSprites.santaIdle, 102, 98, false, 1.5);
      this.drawSprite(GameSprites.flashlight, 152, 98, false, 1.5);
      this.drawSprite(GameSprites.snowball1, 202, 98, false, 1.4);
      this.drawSprite(GameSprites.coil, 252, 98, false, 1.4);
      this.drawSprite(GameSprites.voltStar, 302, 98, false, 1.5);
      this.drawSprite(GameSprites.boss1, 368, 96, true, 1.5);

      const drawBtn = (x, y, w, lbl, active) => {
        ctx.fillStyle = active ? '#d92128' : '#1a294d'; ctx.fillRect(x, y, w, 22);
        ctx.strokeStyle = active ? '#ffd13b' : '#4a6496'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 21);
        Font.draw(ctx, lbl, x + w / 2, y + 8, active ? '#ffd13b' : '#b8c9eb', 1, 'center');
      };
      drawBtn(112, 134, 118, '1P SANTA [1]', this.numPlayers === 1);
      drawBtn(250, 134, 118, '2P + ELF [2]', this.numPlayers === 2);

      Font.draw(ctx,
        this.gamepadActive ? 'MOVE: STICK - A: JUMP - X: BLAST - Y: LEVER/BOX - B: DASH' : 'WASD: MOVE/JUMP - F/X: BLAST - E: LEVER/BOX - SHIFT: DASH',
        W / 2, 168, '#dceaff', 1, 'center'
      );

      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#157d32'; ctx.fillRect(130, 188, 220, 26);
      ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(130.5, 188.5, 219, 25);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO POWER UP!' : 'CLICK OR ENTER TO POWER UP!', W / 2, 198, '#ffffff', 1, 'center');
      Font.draw(ctx, `HI-SCORE ${padScore(this.highScore)}  *  BEST TOWER ${this.bestStage}`, W / 2, 225, '#ffd13b', 1, 'center');
    }

    renderPause(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 26, 0.8)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38'; ctx.fillRect(62, 62, W - 124, 146);
      ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(62.5, 62.5, W - 125, 145);
      Font.draw(ctx, 'PAUSED', W / 2, 76, '#ffd13b', 2, 'center');
      Font.draw(ctx, 'SHINE LIGHT ON GHOST BRIDGES & SOLAR DISHES!', W / 2, 110, '#3dff72', 1, 'center');
      Font.draw(ctx, 'KICK SNOWBALLS INTO BUMPERS & SHOOT DYNAMOS!', W / 2, 126, '#6be6ff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] RESUME - [X] RESTART - [B] TITLE' : '[P/SPACE] RESUME - [R] RESTART - [T] TITLE', W / 2, 158, '#ffffff', 1, 'center');
      Font.draw(ctx, `[M] MUTE - [B] MUSIC - [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, 180, '#ffd13b', 1, 'center');
    }

    renderGameOver(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.84)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111a33'; ctx.fillRect(74, 52, W - 148, 166);
      ctx.strokeStyle = '#ff4d5a'; ctx.strokeRect(74.5, 52.5, W - 149, 165);
      Font.draw(ctx, 'BLACKOUT!', W / 2, 68, '#ff4d5a', 2, 'center');
      Font.draw(ctx, `TOWER ${this.stage} - ${this.tower.name}`, W / 2, 104, '#ffd13b', 1, 'center');
      Font.draw(ctx, `SCORE ${padScore(this.score)}   HI ${padScore(this.highScore)}`, W / 2, 128, '#ffffff', 1, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 146, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] TRY AGAIN' : '[ENTER / CLICK] TRY AGAIN', W / 2, 174, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#ffffff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] TITLE SCREEN' : '[T] TITLE SCREEN', W / 2, 198, '#9cb2db', 1, 'center');
    }
  }

  global.PowerTowerGame = PowerTowerGame;
})(window);
