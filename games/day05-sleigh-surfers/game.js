(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.SleighSurfersSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'sleigh-surfers';
  const W = 480;
  const H = 270;
  const HUD_H = 24;
  const SCALE = 3;

  // Pseudo-3D Perspective Constants (Subway Surfers behind-the-back snow track!)
  const HORIZON_Y = 84;
  const CAM_DEPTH = 26;
  const MAX_Z = 225;
  const PLAYER_Z = 22;
  const MIN_SCALE = CAM_DEPTH / (MAX_Z + CAM_DEPTH);
  const LANE_W_NEAR = 132;
  const TRAIN_ROOF_Y = 24;
  const JETPACK_Y = 62;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

  function project(lanePos, z, elev = 0) {
    const scale = CAM_DEPTH / Math.max(6, z + CAM_DEPTH);
    const t = clamp((scale - MIN_SCALE) / (1 - MIN_SCALE), 0, 1.18);
    const groundY = HORIZON_Y + t * (H - HORIZON_Y);
    const x = W / 2 + lanePos * LANE_W_NEAR * scale;
    const y = groundY - elev * scale * 2.15;
    return { x, y, groundY, scale };
  }

  class SleighSurfersGame {
    constructor(canvas, shell) {
      this.canvas = canvas;
      this.shell = shell || null;
      this.canvas.width = W * SCALE;
      this.canvas.height = H * SCALE;
      this.ctx = canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;

      this.buf = document.createElement('canvas');
      this.buf.width = W;
      this.buf.height = H;
      this.bctx = this.buf.getContext('2d');
      this.bctx.imageSmoothingEnabled = false;

      this.baked = GameSprites.get();
      this.knitMode = Storage.getPrefs().knitMode || 'full';

      this.input = Input.create({
        onKeyDown: (code) => this.onKeyJustPressed(code),
        onGamepadChange: (active, count) => {
          if (active && this.state === 'title' && count === 1) this.numPlayers = 1;
          this.notifyUI();
        },
        onTouchAction: (name) => {
          if (this.state === 'title' && (name === 'jump' || name === 'shield')) {
            Audio.sfx.confirm(); this.startRun();
          } else if (this.state === 'gameOver' && (name === 'jump' || name === 'shield')) {
            Audio.sfx.confirm(); this.startRun();
          }
        },
      });

      // Mobile Subway-Surfers Swipe Support directly on the canvas!
      this.swipeStart = null;
      this.lastTapTs = 0;
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') e.preventDefault();
        Audio.unlock();
        const rect = this.canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * W;
        const ly = ((e.clientY - rect.top) / rect.height) * H;
        if (this.state === 'playing') {
          this.swipeStart = { x: lx, y: ly, handled: false };
          const now = Date.now();
          if (now - this.lastTapTs < 280 && this.players[0]) this.activateSleighShield(this.players[0]);
          this.lastTapTs = now;
        } else {
          this.onCanvasClick(lx, ly);
        }
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.swipeStart || this.swipeStart.handled || this.state !== 'playing') return;
        const rect = this.canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * W;
        const ly = ((e.clientY - rect.top) / rect.height) * H;
        const dx = lx - this.swipeStart.x, dy = ly - this.swipeStart.y;
        if (Math.hypot(dx, dy) > 18 && this.players[0]) {
          this.swipeStart.handled = true;
          if (Math.abs(dx) > Math.abs(dy)) this.shiftLane(this.players[0], dx > 0 ? 1 : -1);
          else if (dy < 0) this.triggerJump(this.players[0]);
          else this.triggerDuckOrSlam(this.players[0]);
        }
      });
      this.canvas.addEventListener('pointerup', () => { this.swipeStart = null; });

      this.state = 'title';
      this.tick = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      this.numPlayers = 1;
      this.highScore = Storage.getHighScore(GAME_ID, 3000);
      this.bestDist = Storage.getJSON('sleigh_surfers_best_dist', 0) || 0;
      this.newHighScore = false;

      this.speed = 92;
      this.distance = 0;
      this.trackScroll = 0;
      this.score = 0;
      this.cookies = 0;
      this.doubleTimer = 0;
      this.yetiClose = 0.6; // 0..1 visual chase proximity behind Santa!

      this.players = [];
      this.obstacles = [];
      this.coins = [];
      this.powerups = [];
      this.scenery = [];
      this.particles = [];
      this.popups = [];
      this.nextWaveZ = 140;
      this.waveCount = 0;

      this.snowflakes = Array.from({ length: 42 }, (_, i) => ({
        x: Math.random() * W,
        y: HUD_H + Math.random() * (H - HUD_H),
        vx: -8 + Math.random() * 16,
        vy: 14 + Math.random() * 18,
        big: i % 5 === 0,
      }));

      this.seedScenery();

      this.lastTs = 0;
      this.accum = 0;
      this.fixedDt = 1 / 60;
      this.boundLoop = this.loop.bind(this);
      global.requestAnimationFrame(this.boundLoop);
    }

    get gamepadActive() { return this.input.gamepadActive; }

    cycleKnitMode() {
      const modes = ['full', 'soft', 'off'];
      this.knitMode = modes[(modes.indexOf(this.knitMode) + 1) % modes.length];
      Storage.savePrefs({ knitMode: this.knitMode });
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
      Audio.sfx.select();
      this.notifyUI();
    }

    seedScenery() {
      this.scenery = [];
      for (let z = 10; z <= MAX_Z; z += 18) {
        this.scenery.push({ side: -1, z, kind: (z / 18) % 3 === 0 ? 'lamp' : (z / 18) % 5 === 0 ? 'cabin' : 'pine', offset: 1.72 + ((z * 7) % 10) * 0.03 });
        this.scenery.push({ side: 1, z: z + 6, kind: ((z / 18) + 1) % 3 === 0 ? 'lamp' : ((z / 18) + 2) % 5 === 0 ? 'cabin' : 'pine', offset: 1.72 + ((z * 11) % 10) * 0.03 });
      }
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
        if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
        if (this.numPlayers === 1 && (code === 'KeyK' || code === 'KeyL' || code === 'Numpad0')) {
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
        if (ly >= 106 && ly <= 134) {
          if (lx >= 108 && lx <= 236) { this.numPlayers = 1; Audio.sfx.select(); return; }
          if (lx >= 244 && lx <= 372) { this.numPlayers = 2; Audio.sfx.select(); return; }
        }
        if (ly >= 186 && ly <= 246 && lx >= 120 && lx <= 360) { Audio.sfx.confirm(); this.startRun(); }
      } else if (this.state === 'paused') {
        if (ly >= 158 && ly <= 182) {
          if (lx < W / 2) { Audio.sfx.confirm(); this.startRun(); }
          else this.returnToTitle();
          return;
        }
        if (ly >= 184 && ly <= 208) {
          if (lx < 195) Audio.toggleMute();
          else if (lx < 275) Audio.toggleBgm();
          else this.cycleKnitMode();
          this.notifyUI();
          return;
        }
        this.togglePause();
      } else if (this.state === 'gameOver') {
        if (ly >= 218) this.returnToTitle();
        else { Audio.sfx.confirm(); this.startRun(); }
      }
    }

    handleGamepadMenus() {
      const [p0, p1] = this.input.padStates;
      if (!p0 && !p1) return;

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
      const pressed = this.input.keysPressed;
      const tp = this.input.touchPressed;
      const solo = this.players.length === 1;

      let leftJust = false, rightJust = false, jumpJust = false, duckJust = false, shieldJust = false;

      if (pIdx === 0) {
        leftJust = pressed.has('KeyA') || (solo && pressed.has('ArrowLeft')) || !!tp.left;
        rightJust = pressed.has('KeyD') || (solo && pressed.has('ArrowRight')) || !!tp.right;
        jumpJust = pressed.has('KeyW') || pressed.has('Space') || (solo && pressed.has('ArrowUp')) || !!tp.jump || !!tp.up;
        duckJust = pressed.has('KeyS') || (solo && pressed.has('ArrowDown')) || !!tp.duck || !!tp.down;
        shieldJust = pressed.has('KeyF') || pressed.has('KeyX') || pressed.has('ShiftLeft') || (solo && (pressed.has('Enter') || pressed.has('KeyJ'))) || !!tp.shield;
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        leftJust = pressed.has('ArrowLeft') && kbOk('ArrowLeft');
        rightJust = pressed.has('ArrowRight') && kbOk('ArrowRight');
        jumpJust = (pressed.has('ArrowUp') && kbOk('ArrowUp')) || pressed.has('ShiftRight') || pressed.has('Slash');
        duckJust = pressed.has('ArrowDown') && kbOk('ArrowDown');
        shieldJust = pressed.has('KeyK') || pressed.has('KeyL') || (pressed.has('Enter') && kbOk('Enter')) || pressed.has('Numpad0');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.just.left) leftJust = true;
        if (pad.just.right) rightJust = true;
        if (pad.just.a || pad.just.up) jumpJust = true;
        if (pad.just.b || pad.just.down || pad.just.lb) duckJust = true;
        if (pad.just.x || pad.just.y || pad.just.rb || pad.just.rt) shieldJust = true;
      }
      return { leftJust, rightJust, jumpJust, duckJust, shieldJust };
    }

    makePlayer(idx) {
      const startLane = this.numPlayers === 2 ? (idx === 0 ? -1 : 1) : 0;
      return {
        index: idx,
        isElf: idx === 1,
        label: idx === 0 ? 'P1' : 'P2',
        badgeColor: idx === 0 ? '#ff4d5a' : '#4da6ff',
        lane: startLane,
        laneX: startLane,
        tilt: 0,
        elev: 0,
        vy: 0,
        onSurface: true,
        jumpBuffer: 0,
        duckTimer: 0,
        invuln: 1.5,
        hearts: 3,
        maxHearts: 3,
        alive: true,
        shieldCharges: 2,
        shieldTimer: 0,
        magnetTimer: 0,
        bootsTimer: 0,
        jetpackTimer: 0,
        animTime: 0,
      };
    }

    startRun() {
      this.state = 'playing';
      this.speed = 92;
      this.distance = 0;
      this.trackScroll = 0;
      this.score = 0;
      this.cookies = 0;
      this.doubleTimer = 0;
      this.newHighScore = false;
      this.yetiClose = 0.72;

      this.obstacles = [];
      this.coins = [];
      this.powerups = [];
      this.particles = [];
      this.popups = [];
      this.waveCount = 0;
      this.nextWaveZ = 145;

      this.players = [this.makePlayer(0)];
      if (this.numPlayers === 2) this.players.push(this.makePlayer(1));

      // Starter inviting trail of cookies straight ahead!
      for (let i = 0; i < 6; i++) {
        this.coins.push({ lane: 0, laneX: 0, z: 68 + i * 11, elev: 4, taken: false });
      }
      while (this.nextWaveZ < MAX_Z + 90) this.spawnWave();

      Audio.startBgm('rooftopDash');
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2) return;
      this.numPlayers = 2;
      const p2 = this.makePlayer(1);
      p2.lane = this.players[0] && this.players[0].lane === 1 ? -1 : 1;
      p2.laneX = p2.lane;
      p2.invuln = 2.4;
      this.players.push(p2);
      const pr = project(p2.laneX, PLAYER_Z, 8);
      this.spawnBurst(pr.x, pr.y, '#4da6ff', 14);
      this.addPopup(pr.x, pr.y - 16, 'P2 ELF SURFING!', '#6be6ff');
      Audio.sfx.confirm();
    }

    shiftLane(p, dir) {
      const next = clamp(p.lane + dir, -1, 1);
      if (next !== p.lane) {
        p.lane = next;
        p.tilt = dir * 1.0;
        Audio.sfx.select();
        const pr = project(p.laneX, PLAYER_Z, p.elev);
        this.spawnBurst(pr.x, pr.y + 4, '#f7f8fc', 4);
      }
    }

    triggerJump(p) {
      p.jumpBuffer = 0.13;
    }

    triggerDuckOrSlam(p) {
      if (p.jetpackTimer > 0) return;
      if (!p.onSurface && p.elev > 3) {
        // Subway Surfers Fast-Slam straight back to the snow!
        p.vy = -245;
        p.duckTimer = 0.42;
        Audio.sfx.toss();
      } else {
        p.duckTimer = 0.58;
        Audio.sfx.hide();
      }
    }

    activateSleighShield(p) {
      if (!p.alive || p.shieldTimer > 0 || p.shieldCharges <= 0) return;
      p.shieldCharges--;
      p.shieldTimer = 10.0;
      Audio.sfx.unlock();
      this.input.rumble(p.index, 95, 0.45, 0.4);
      const pr = project(p.laneX, PLAYER_Z, p.elev);
      this.spawnBurst(pr.x, pr.y, '#6be6ff', 16);
      this.addPopup(pr.x, pr.y - 18, 'MAGIC SLEIGH ON!', '#6be6ff');
    }

    spawnWave() {
      this.waveCount++;
      const z = this.nextWaveZ;
      const lanes = [-1, 0, 1];
      const safeLane = lanes[Math.floor(Math.random() * 3)];
      const otherLanes = lanes.filter((l) => l !== safeLane);
      const roll = Math.random();

      if (roll < 0.34) {
        // Classic Express Train + Ramp combo (climb onto train roof for bonus cookies!)
        const trainLane = otherLanes[0];
        const hasRamp = Math.random() < 0.72;
        const moving = !hasRamp && this.distance > 120 && Math.random() < 0.42;
        const trainLen = 58;
        if (hasRamp) {
          this.obstacles.push({ type: 'ramp', lane: trainLane, z: z - 20, len: 20, height: TRAIN_ROOF_Y, moving: false });
          for (let c = 0; c < 6; c++) {
            this.coins.push({ lane: trainLane, laneX: trainLane, z: z + 6 + c * 9, elev: TRAIN_ROOF_Y + 5, taken: false });
          }
        }
        this.obstacles.push({
          type: 'train', lane: trainLane, z, len: trainLen, height: TRAIN_ROOF_Y,
          moving, color: Math.random() < 0.5 ? '#c41e25' : '#1fa845',
        });
        // Second lane gets a hurdle or garland arch!
        const secLane = otherLanes[1];
        const secType = Math.random() < 0.5 ? 'hurdle' : 'arch';
        this.obstacles.push({ type: secType, lane: secLane, z: z + 10, len: 10, height: secType === 'hurdle' ? 14 : 32 });
        // Cookie line along safe lane
        for (let c = 0; c < 5; c++) {
          this.coins.push({ lane: safeLane, laneX: safeLane, z: z - 6 + c * 10, elev: 4, taken: false });
        }
        this.nextWaveZ += 84;
      } else if (roll < 0.64) {
        // Dual Hurdles & Overhead Garland Arches (Jump & Duck rhythm!)
        otherLanes.forEach((ln, idx) => {
          const isArch = (idx + this.waveCount) % 2 === 0;
          this.obstacles.push({ type: isArch ? 'arch' : 'hurdle', lane: ln, z: z + idx * 14, len: 10, height: isArch ? 32 : 14 });
        });
        // Jump-arc cookies right over a hurdle in the safe lane!
        if (Math.random() < 0.55) {
          this.obstacles.push({ type: 'hurdle', lane: safeLane, z, len: 10, height: 14 });
          [-10, -5, 0, 5, 10].forEach((dz, i) => {
            const arc = [5, 13, 19, 13, 5][i];
            this.coins.push({ lane: safeLane, laneX: safeLane, z: z + dz, elev: arc, taken: false });
          });
        } else {
          for (let c = 0; c < 4; c++) this.coins.push({ lane: safeLane, laneX: safeLane, z: z - 6 + c * 10, elev: 4, taken: false });
        }
        this.nextWaveZ += 62;
      } else if (roll < 0.86) {
        // Double Train Corridor (weave through the open middle or ramp onto either roof!)
        otherLanes.forEach((ln, idx) => {
          const hasRamp = idx === 0;
          if (hasRamp) this.obstacles.push({ type: 'ramp', lane: ln, z: z - 20, len: 20, height: TRAIN_ROOF_Y, moving: false });
          this.obstacles.push({
            type: 'train', lane: ln, z, len: 56, height: TRAIN_ROOF_Y,
            moving: !hasRamp && this.distance > 180 && Math.random() < 0.45,
            color: idx === 0 ? '#c41e25' : '#2587c9',
          });
          if (hasRamp) {
            for (let c = 0; c < 5; c++) this.coins.push({ lane: ln, laneX: ln, z: z + 6 + c * 10, elev: TRAIN_ROOF_Y + 5, taken: false });
          }
        });
        for (let c = 0; c < 5; c++) this.coins.push({ lane: safeLane, laneX: safeLane, z: z + c * 10, elev: 4, taken: false });
        this.nextWaveZ += 86;
      } else {
        // Snowman Slalom + Garland Arch!
        this.obstacles.push({ type: 'snowman', lane: otherLanes[0], z, len: 12, height: 22 });
        this.obstacles.push({ type: 'arch', lane: safeLane, z: z + 8, len: 10, height: 32 });
        this.obstacles.push({ type: 'snowman', lane: otherLanes[1], z: z + 16, len: 12, height: 22 });
        for (let c = 0; c < 4; c++) this.coins.push({ lane: safeLane, laneX: safeLane, z: z - 2 + c * 9, elev: 4, taken: false });
        this.nextWaveZ += 64;
      }

      // Generous Subway Surfers Power-Up Drops every few waves!
      if (this.waveCount % 3 === 0) {
        const types = ['magnet', 'jetpack', 'boots', 'double', 'shield'];
        const pick = types[Math.floor(Math.random() * types.length)];
        this.powerups.push({ type: pick, lane: safeLane, z: z + 26, elev: 8, taken: false });
      }
    }

    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.score))) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      if (Math.floor(this.distance) > this.bestDist) {
        this.bestDist = Math.floor(this.distance);
        Storage.setJSON('sleigh_surfers_best_dist', this.bestDist);
      }
      const stars = this.distance >= 900 ? 3 : this.distance >= 450 ? 2 : this.distance >= 180 ? 1 : 0;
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
      for (const sf of this.snowflakes) {
        sf.x += sf.vx * dt;
        sf.y += sf.vy * dt;
        if (sf.y > H + 4) { sf.y = HUD_H; sf.x = Math.random() * W; }
        if (sf.x < -4) sf.x = W + 4;
        else if (sf.x > W + 4) sf.x = -4;
      }
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

      if (this.state !== 'playing') {
        // Gentle demo scroll on title screen!
        if (this.state === 'title') {
          this.trackScroll = (this.trackScroll + 45 * dt) % 24;
          for (const sc of this.scenery) {
            sc.z -= 45 * dt;
            if (sc.z < -8) sc.z += MAX_Z + 12;
          }
        }
        return;
      }

      if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - dt);
      const anyJetpack = this.players.some((p) => p.alive && p.jetpackTimer > 0);
      const baseSpd = Math.min(182, 92 + this.distance * 0.068);
      this.speed = baseSpd * (anyJetpack ? 1.48 : 1);

      const dz = this.speed * dt;
      this.distance += dz * 0.22;
      this.trackScroll = (this.trackScroll + dz) % 24;
      this.score += dz * 0.35 * (this.doubleTimer > 0 ? 2 : 1);
      this.yetiClose = Math.max(0.08, this.yetiClose - dt * 0.08);
      this.updateRecords();

      // Scroll scenery pines, lampposts & cabins past the sleigh!
      for (const sc of this.scenery) {
        sc.z -= dz;
        if (sc.z < -10) sc.z += MAX_Z + 18;
      }

      // Advance waves, obstacles, coins & powerups
      this.nextWaveZ -= dz;
      while (this.nextWaveZ < MAX_Z + 90) this.spawnWave();

      for (const ob of this.obstacles) {
        ob.z -= dz + (ob.moving ? 26 * dt : 0);
      }
      for (const c of this.coins) c.z -= dz;
      for (const pk of this.powerups) pk.z -= dz;

      // Spawn rainbow sky coin trails during Jetpack Flight!
      if (anyJetpack && this.tick % 5 === 0) {
        const lane = [-1, 0, 1][Math.floor(this.tick / 15) % 3];
        this.coins.push({ lane, laneX: lane, z: 165, elev: JETPACK_Y, taken: false, sky: true });
      }

      for (const p of this.players) this.updatePlayer(p, dt);

      this.obstacles = this.obstacles.filter((ob) => !ob.smashed && ob.z + ob.len > -18);
      this.coins = this.coins.filter((c) => !c.taken && c.z > -12);
      this.powerups = this.powerups.filter((pk) => !pk.taken && pk.z > -12);
      this.updateParticles(dt);
      this.updatePopups(dt);

      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    getSurfaceHeightUnder(lanePos, prevElev) {
      let floorY = 0;
      for (const ob of this.obstacles) {
        if (ob.smashed || Math.abs(ob.lane - lanePos) > 0.45) continue;
        if (ob.type === 'ramp' && PLAYER_Z >= ob.z - 2 && PLAYER_Z <= ob.z + ob.len + 4) {
          const frac = clamp((PLAYER_Z - ob.z) / Math.max(1, ob.len), 0, 1);
          floorY = Math.max(floorY, frac * TRAIN_ROOF_Y);
        } else if (ob.type === 'train' && PLAYER_Z >= ob.z - 3 && PLAYER_Z <= ob.z + ob.len + 3) {
          if (prevElev >= TRAIN_ROOF_Y - 7) {
            floorY = Math.max(floorY, TRAIN_ROOF_Y);
          }
        }
      }
      return floorY;
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.duckTimer > 0) p.duckTimer = Math.max(0, p.duckTimer - dt);
      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
      if (p.bootsTimer > 0) p.bootsTimer = Math.max(0, p.bootsTimer - dt);
      if (p.jetpackTimer > 0) p.jetpackTimer = Math.max(0, p.jetpackTimer - dt);

      const inp = this.readPlayerInput(p.index);
      if (inp.leftJust) this.shiftLane(p, -1);
      if (inp.rightJust) this.shiftLane(p, 1);
      if (inp.jumpJust) this.triggerJump(p);
      if (inp.duckJust) this.triggerDuckOrSlam(p);
      if (inp.shieldJust) this.activateSleighShield(p);

      // Smooth snappy lane sliding + banking tilt
      p.laneX += (p.lane - p.laneX) * Math.min(1, dt * 18);
      p.tilt *= Math.pow(0.01, dt);

      if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

      if (p.jetpackTimer > 0) {
        // RUDOLPH JETPACK SKY FLIGHT!
        p.elev += (JETPACK_Y - p.elev) * Math.min(1, dt * 8);
        p.vy = 0;
        p.onSurface = false;
        p.duckTimer = 0;
        p.invuln = Math.max(p.invuln, 0.35);
        if (this.tick % 2 === 0) {
          const pr = project(p.laneX, PLAYER_Z, p.elev);
          this.particles.push({ x: pr.x - 4, y: pr.y + 8, vx: (Math.random() - 0.5) * 20, vy: 55, life: 0.25, size: 3, color: '#ff7b3b' });
          this.particles.push({ x: pr.x + 4, y: pr.y + 8, vx: (Math.random() - 0.5) * 20, vy: 55, life: 0.25, size: 3, color: '#ffd13b' });
        }
      } else {
        const surfaceY = this.getSurfaceHeightUnder(p.laneX, p.elev);
        if (p.jumpBuffer > 0 && p.onSurface) {
          p.vy = p.bootsTimer > 0 ? 156 : 114;
          p.onSurface = false;
          p.jumpBuffer = 0;
          p.duckTimer = 0;
          if (p.bootsTimer > 0) Audio.sfx.doubleJump();
          else Audio.sfx.jump();
          const pr = project(p.laneX, PLAYER_Z, p.elev);
          this.spawnBurst(pr.x, pr.y + 6, p.bootsTimer > 0 ? '#3dff72' : '#f7f8fc', 6);
        }

        const prevElev = p.elev;
        p.vy -= 310 * dt;
        p.elev += p.vy * dt;

        // Ramp auto-launch up onto train roof!
        const nextSurface = this.getSurfaceHeightUnder(p.laneX, Math.max(prevElev, p.elev));
        if (p.elev <= nextSurface) {
          p.elev = nextSurface;
          if (p.vy < 0) p.vy = 0;
          p.onSurface = true;
        } else {
          p.onSurface = false;
        }
        // Subtle runner snow spray particles!
        if (p.onSurface && this.tick % 4 === 0) {
          const pr = project(p.laneX, PLAYER_Z, p.elev);
          this.particles.push({
            x: pr.x + (Math.random() - 0.5) * 14,
            y: pr.y + 8,
            vx: (Math.random() - 0.5) * 26,
            vy: 18 + Math.random() * 14,
            life: 0.22,
            size: 2,
            color: p.shieldTimer > 0 ? '#6be6ff' : 'rgba(247, 248, 252, 0.7)',
          });
        }
      }

      // Collect Golden Cookies (with Candy Magnet pull across all 3 lanes!)
      const mult = this.doubleTimer > 0 ? 2 : 1;
      for (const c of this.coins) {
        if (c.taken) continue;
        if (p.magnetTimer > 0 && c.z < 92 && c.z > PLAYER_Z - 10) {
          c.laneX += (p.laneX - c.laneX) * Math.min(1, dt * 14);
          c.elev += (p.elev + 5 - c.elev) * Math.min(1, dt * 14);
        }
        if (Math.abs(c.z - PLAYER_Z) < 11 && Math.abs(c.laneX - p.laneX) < 0.45 && Math.abs(c.elev - (p.elev + 5)) < 16) {
          c.taken = true;
          this.cookies++;
          this.score += 25 * mult;
          if (this.cookies % 30 === 0) {
            p.shieldCharges = Math.min(5, p.shieldCharges + 1);
            const pr = project(p.laneX, PLAYER_Z, p.elev);
            this.addPopup(pr.x, pr.y - 20, '+1 MAGIC SLEIGH!', '#6be6ff');
          }
          Audio.sfx.select();
          const pr = project(c.laneX, c.z, c.elev);
          this.spawnBurst(pr.x, pr.y, '#ffd13b', 4);
        }
      }

      // Collect Subway Surfers Power-Ups!
      for (const pk of this.powerups) {
        if (pk.taken) continue;
        if (Math.abs(pk.z - PLAYER_Z) < 12 && Math.abs(pk.lane - p.laneX) < 0.48 && Math.abs(pk.elev - (p.elev + 6)) < 22) {
          pk.taken = true;
          this.applyPowerup(p, pk.type);
        }
      }

      // Obstacle Collisions (checked cleanly in 3D lane + depth + elevation!)
      if (p.jetpackTimer > 0) return;
      for (const ob of this.obstacles) {
        if (ob.smashed || ob.type === 'ramp') continue;
        if (Math.abs(ob.lane - p.laneX) > 0.38) continue;
        if (PLAYER_Z < ob.z - 4 || PLAYER_Z > ob.z + ob.len + 2) continue;

        let hit = false;
        if (ob.type === 'hurdle') {
          if (p.elev < ob.height - 3) hit = true;
        } else if (ob.type === 'arch') {
          // Pass cleanly underneath if ducking/rolling, OR jump high over with boots!
          if (p.duckTimer <= 0 && p.elev < 28) hit = true;
        } else if (ob.type === 'snowman') {
          if (p.elev < ob.height - 3) hit = true;
        } else if (ob.type === 'train') {
          // Safe if riding on top of train roof (elev >= TRAIN_ROOF_Y - 5)!
          if (p.elev < TRAIN_ROOF_Y - 5) hit = true;
        }

        if (hit) {
          if (p.shieldTimer > 0) {
            // MAGIC SLEIGH SHIELD SMASH!! (Subway Surfers Hoverboard crash saver!)
            ob.smashed = true;
            p.shieldTimer = 0;
            p.invuln = 1.6;
            this.yetiClose = 0.08;
            this.score += 200;
            Audio.sfx.emp();
            this.triggerShake(0.24, 5);
            this.input.rumble(p.index, 130, 0.65, 0.55);
            const pr = project(p.laneX, PLAYER_Z, p.elev);
            this.spawnBurst(pr.x, pr.y, '#6be6ff', 20);
            this.spawnBurst(pr.x, pr.y, '#ffd13b', 14);
            this.addPopup(pr.x, pr.y - 20, 'SLEIGH SMASH! +200', '#6be6ff');
          } else if (p.invuln <= 0) {
            ob.smashed = true;
            this.hurtPlayer(p);
          }
          break;
        }
      }
    }

    applyPowerup(p, type) {
      Audio.sfx.pickup();
      const pr = project(p.laneX, PLAYER_Z, p.elev);
      this.input.rumble(p.index, 70, 0.4, 0.35);
      if (type === 'magnet') {
        this.players.forEach((pl) => { if (pl.alive) pl.magnetTimer = 8.5; });
        this.spawnBurst(pr.x, pr.y, '#ff4d5a', 14);
        this.addPopup(pr.x, pr.y - 18, 'CANDY MAGNET!', '#ff4d5a');
      } else if (type === 'jetpack') {
        this.players.forEach((pl) => { if (pl.alive) pl.jetpackTimer = 6.5; });
        Audio.sfx.unlock();
        this.spawnBurst(pr.x, pr.y, '#ff9f43', 18);
        this.addPopup(pr.x, pr.y - 18, 'SLEIGH JETPACK!', '#ffd13b');
      } else if (type === 'boots') {
        p.bootsTimer = 9.5;
        this.spawnBurst(pr.x, pr.y, '#3dff72', 14);
        this.addPopup(pr.x, pr.y - 18, 'SUPER BOOTS!', '#3dff72');
      } else if (type === 'double') {
        this.doubleTimer = 10.0;
        this.spawnBurst(pr.x, pr.y, '#ffd13b', 14);
        this.addPopup(pr.x, pr.y - 18, '2X SCORE STAR!', '#ffd13b');
      } else {
        p.shieldCharges = Math.min(5, p.shieldCharges + 1);
        this.activateSleighShield(p);
      }
    }

    hurtPlayer(p) {
      if (p.invuln > 0 || !p.alive) return;
      p.hearts--;
      p.invuln = 1.9;
      this.yetiClose = Math.min(1, this.yetiClose + 0.55);
      Audio.sfx.hurt();
      this.triggerShake(0.24, 4);
      this.input.rumble(p.index, 140, 0.7, 0.65);
      const pr = project(p.laneX, PLAYER_Z, p.elev);
      this.spawnBurst(pr.x, pr.y, '#ff4d5a', 16);
      if (p.hearts <= 0) {
        p.alive = false;
        this.addPopup(pr.x, pr.y - 18, 'WIPED OUT!', '#ff4d5a');
      } else {
        this.addPopup(pr.x, pr.y - 18, 'YETI GAINING!', '#ff5c6c');
      }
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }
    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const s = 26 + Math.random() * 68;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 16, life: 0.28 + Math.random() * 0.24, size: Math.random() < 0.45 ? 3 : 2, color });
      }
    }
    addPopup(x, y, text, color = '#ffd13b') {
      this.popups.push({ x: clamp(x, 46, W - 46), y: clamp(y, HUD_H + 14, H - 20), text, color, life: 0.9 });
    }
    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i]; pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
    }
    updatePopups(dt) {
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i]; pop.life -= dt; pop.y -= 18 * dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    // ===== RENDERING =====
    render() {
      const ctx = this.bctx;
      ctx.imageSmoothingEnabled = false;
      this.renderWorld(ctx);
      if (this.state === 'title') this.renderTitleOverlay(ctx);
      else {
        this.renderHUD(ctx);
        if (this.state === 'paused') this.renderPauseOverlay(ctx);
        if (this.state === 'gameOver') this.renderGameOverOverlay(ctx);
      }
      CoreSprites.present(this.ctx, this.buf, this.knitMode, SCALE);
    }

    renderWorld(ctx) {
      ctx.save();
      if (this.shakeTimer > 0) {
        ctx.translate(Math.round((Math.random() - 0.5) * 2 * this.shakeMag), Math.round((Math.random() - 0.5) * 2 * this.shakeMag));
      }

      // 1) Festive Night Sky + Aurora + Crescent Moon + Alpine Mountains
      ctx.fillStyle = '#0a1228';
      ctx.fillRect(0, 0, W, HORIZON_Y);
      const wave = this.tick * 0.03;
      ctx.fillStyle = 'rgba(61, 255, 140, 0.13)';
      ctx.beginPath();
      ctx.moveTo(0, 32);
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, 38 + Math.sin(x * 0.02 + wave) * 6);
      ctx.lineTo(W, 56); ctx.lineTo(0, 56); ctx.closePath(); ctx.fill();

      for (let i = 0; i < 20; i++) {
        const sx = (i * 59 + 17) % W, sy = HUD_H + 4 + ((i * 23) % 44);
        ctx.fillStyle = (Math.floor(this.tick / 16) + i) % 3 === 0 ? '#ffd13b' : 'rgba(200, 224, 255, 0.45)';
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.fillStyle = '#ffe999'; ctx.beginPath(); ctx.arc(410, 44, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0a1228'; ctx.beginPath(); ctx.arc(415, 41, 9, 0, Math.PI * 2); ctx.fill();

      // Distant Snow Mountains along horizon
      ctx.fillStyle = '#192a4d';
      ctx.beginPath();
      ctx.moveTo(0, HORIZON_Y); ctx.lineTo(52, 52); ctx.lineTo(118, HORIZON_Y);
      ctx.lineTo(176, 58); ctx.lineTo(234, HORIZON_Y); ctx.lineTo(318, 48);
      ctx.lineTo(392, HORIZON_Y); ctx.lineTo(445, 56); ctx.lineTo(W, HORIZON_Y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#dceeff';
      [[52, 52], [176, 58], [318, 48], [445, 56]].forEach(([mx, my]) => {
        ctx.beginPath(); ctx.moveTo(mx - 12, my + 9); ctx.lineTo(mx, my); ctx.lineTo(mx + 12, my + 9); ctx.closePath(); ctx.fill();
      });

      // 2) Snowy Ground Flanks & Perspective 3-Lane Snow Speedway!
      ctx.fillStyle = '#223a63';
      ctx.fillRect(0, HORIZON_Y, W, H - HORIZON_Y);

      // Alternating depth speed-bands on snow!
      const bandSteps = 14;
      for (let i = 0; i < bandSteps; i++) {
        const zFar = MAX_Z - (i * (MAX_Z / bandSteps)) - (this.trackScroll * 0.7);
        const zNear = zFar - (MAX_Z / bandSteps);
        if (zFar <= 0) continue;
        const pF = project(0, Math.max(0, zFar), 0);
        const pN = project(0, Math.max(-8, zNear), 0);
        if (i % 2 === 0) {
          ctx.fillStyle = '#284473';
          ctx.fillRect(0, Math.round(pF.groundY), W, Math.max(1, Math.ceil(pN.groundY - pF.groundY)));
        }
      }

      // Main 3-Lane Packed Snow Track Trapezoid!
      const farL = project(-1.5, MAX_Z, 0), farR = project(1.5, MAX_Z, 0);
      const nearL = project(-1.5, -8, 0), nearR = project(1.5, -8, 0);
      ctx.fillStyle = '#cde4f7';
      ctx.beginPath();
      ctx.moveTo(farL.x, farL.groundY); ctx.lineTo(farR.x, farR.groundY);
      ctx.lineTo(nearR.x, nearR.groundY); ctx.lineTo(nearL.x, nearL.groundY);
      ctx.closePath(); ctx.fill();

      // Subtle center lane snow shade + crisp Candy-Cane Side Rails & Lane Dividers!
      const farCL = project(-0.5, MAX_Z, 0), farCR = project(0.5, MAX_Z, 0);
      const nearCL = project(-0.5, -8, 0), nearCR = project(0.5, -8, 0);
      ctx.fillStyle = '#ddeefb';
      ctx.beginPath();
      ctx.moveTo(farCL.x, farCL.groundY); ctx.lineTo(farCR.x, farCR.groundY);
      ctx.lineTo(nearCR.x, nearCR.groundY); ctx.lineTo(nearCL.x, nearCL.groundY);
      ctx.closePath(); ctx.fill();

      // Railway sleeper ties scrolling smoothly down all 3 lanes!
      for (let z = MAX_Z - (this.trackScroll % 12); z > -6; z -= 12) {
        const pL = project(-1.46, z, 0), pR = project(1.46, z, 0);
        ctx.fillStyle = 'rgba(135, 175, 215, 0.45)';
        ctx.fillRect(Math.round(pL.x), Math.round(pL.groundY), Math.round(pR.x - pL.x), Math.max(1, Math.round(pL.scale * 2.5)));
      }

      // Lane divider rails (left/center and center/right)
      [-0.5, 0.5].forEach((ln) => {
        const pf = project(ln, MAX_Z, 0), pn = project(ln, -8, 0);
        ctx.strokeStyle = '#7ba6cf'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(pf.x, pf.groundY); ctx.lineTo(pn.x, pn.groundY); ctx.stroke();
      });
      // Outer red-white candy-cane curbs!
      [-1.5, 1.5].forEach((ln) => {
        const pf = project(ln, MAX_Z, 0), pn = project(ln, -8, 0);
        ctx.strokeStyle = '#d92128'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(pf.x, pf.groundY); ctx.lineTo(pn.x, pn.groundY); ctx.stroke();
      });

      // 3) Painter's Algorithm Depth-Sorted Draw List (Far -> Near!)
      const drawList = [];
      for (const sc of this.scenery) {
        if (sc.z >= -4 && sc.z <= MAX_Z) drawList.push({ z: sc.z, kind: 'scenery', item: sc });
      }
      for (const ob of this.obstacles) {
        if (!ob.smashed && ob.z <= MAX_Z && ob.z + ob.len >= -10) drawList.push({ z: ob.z + ob.len * 0.5, kind: 'obstacle', item: ob });
      }
      for (const c of this.coins) {
        if (!c.taken && c.z >= -4 && c.z <= MAX_Z) drawList.push({ z: c.z, kind: 'coin', item: c });
      }
      for (const pk of this.powerups) {
        if (!pk.taken && pk.z >= -4 && pk.z <= MAX_Z) drawList.push({ z: pk.z, kind: 'powerup', item: pk });
      }
      for (const p of this.players) {
        if (p.alive) drawList.push({ z: PLAYER_Z, kind: 'player', item: p });
      }

      drawList.sort((a, b) => b.z - a.z);
      for (const entry of drawList) {
        if (entry.kind === 'scenery') this.drawSceneryProp(ctx, entry.item);
        else if (entry.kind === 'obstacle') this.drawObstacle(ctx, entry.item);
        else if (entry.kind === 'coin') this.drawCoin(ctx, entry.item);
        else if (entry.kind === 'powerup') this.drawPowerup(ctx, entry.item);
        else if (entry.kind === 'player') this.drawPlayer(ctx, entry.item);
      }

      // 4) Grumpy Chasing Yeti behind Santa when close!
      if (this.state === 'playing' && this.yetiClose > 0.25 && this.players[0] && this.players[0].alive) {
        const lead = this.players[0];
        const yz = PLAYER_Z - 11 - (1 - this.yetiClose) * 8;
        const yp = project(lead.laneX, Math.max(2, yz), 0);
        const ysp = this.baked.yeti[Math.floor(this.tick / 7) % 2];
        const ysc = 2.1;
        CoreSprites.drawSprite(ctx, ysp, Math.round(yp.x - (ysp.w * ysc) / 2), Math.round(yp.y - ysp.h * ysc + 14), true, ysc);
      }

      // Particles, Snowfall & Popups
      for (const pt of this.particles) { ctx.fillStyle = pt.color; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size); }
      for (const sf of this.snowflakes) {
        ctx.fillStyle = sf.big ? 'rgba(247, 248, 252, 0.55)' : 'rgba(180, 215, 255, 0.35)';
        ctx.fillRect(Math.round(sf.x), Math.round(sf.y), sf.big ? 2 : 1, sf.big ? 2 : 1);
      }
      for (const pop of this.popups) Font.draw(ctx, pop.text, pop.x, pop.y, pop.color, 1, 'center', '#090e1a');

      ctx.restore();
    }

    drawSceneryProp(ctx, sc) {
      const pr = project(sc.side * sc.offset, sc.z, 0);
      const s = pr.scale;
      if (s < 0.08) return;
      const x = Math.round(pr.x), y = Math.round(pr.groundY);
      if (sc.kind === 'lamp') {
        const h = Math.max(4, Math.round(44 * s));
        ctx.fillStyle = '#d92128'; ctx.fillRect(x - 1, y - h, Math.max(2, Math.round(3 * s)), h);
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(x - Math.round(3 * s), y - h - Math.round(4 * s), Math.max(2, Math.round(6 * s)), Math.max(2, Math.round(5 * s)));
      } else if (sc.kind === 'cabin') {
        const cw = Math.max(6, Math.round(38 * s)), ch = Math.max(5, Math.round(28 * s));
        ctx.fillStyle = '#6b3e22'; ctx.fillRect(x - cw / 2, y - ch, cw, ch);
        ctx.fillStyle = '#c41e25'; ctx.fillRect(x - cw / 2 - 2, y - ch - Math.round(8 * s), cw + 4, Math.max(3, Math.round(9 * s)));
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(x - cw / 2 - 2, y - ch - Math.round(9 * s), cw + 4, Math.max(2, Math.round(3 * s)));
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(x - Math.round(4 * s), y - Math.round(ch * 0.6), Math.max(2, Math.round(8 * s)), Math.max(2, Math.round(8 * s)));
      } else {
        const tw = Math.max(4, Math.round(26 * s)), th = Math.max(6, Math.round(40 * s));
        ctx.fillStyle = '#5e3415'; ctx.fillRect(x - Math.max(1, Math.round(2 * s)), y - Math.round(th * 0.25), Math.max(2, Math.round(4 * s)), Math.round(th * 0.25));
        ctx.fillStyle = '#126328'; ctx.fillRect(x - tw / 2, y - Math.round(th * 0.6), tw, Math.round(th * 0.4));
        ctx.fillStyle = '#1fa845'; ctx.fillRect(x - tw * 0.36, y - Math.round(th * 0.9), tw * 0.72, Math.round(th * 0.38));
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(x - tw * 0.36, y - Math.round(th * 0.9), tw * 0.72, Math.max(1, Math.round(3 * s)));
      }
    }

    drawObstacle(ctx, ob) {
      if (ob.type === 'train') {
        const zFront = Math.max(-4, ob.z);
        const zBack = Math.min(MAX_Z, ob.z + ob.len);
        const pfL = project(ob.lane - 0.42, zFront, 0), pfR = project(ob.lane + 0.42, zFront, 0);
        const pfTop = project(ob.lane, zFront, TRAIN_ROOF_Y);
        const pbL = project(ob.lane - 0.42, zBack, 0), pbR = project(ob.lane + 0.42, zBack, 0);
        const pbTop = project(ob.lane, zBack, TRAIN_ROOF_Y);

        // Snowy Train Roof Polygon (clearly surfable!)
        ctx.fillStyle = '#f7f8fc';
        ctx.beginPath();
        ctx.moveTo(pbL.x, pbTop.y); ctx.lineTo(pbR.x, pbTop.y);
        ctx.lineTo(pfR.x, pfTop.y); ctx.lineTo(pfL.x, pfTop.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#9bbde0'; ctx.lineWidth = 1; ctx.stroke();

        // Train Sides (visible perspective sides!)
        ctx.fillStyle = '#18243d';
        ctx.beginPath();
        ctx.moveTo(pbL.x, pbTop.y); ctx.lineTo(pfL.x, pfTop.y); ctx.lineTo(pfL.x, pfL.groundY); ctx.lineTo(pbL.x, pbL.groundY); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(pbR.x, pbTop.y); ctx.lineTo(pfR.x, pfTop.y); ctx.lineTo(pfR.x, pfR.groundY); ctx.lineTo(pbR.x, pbR.groundY); ctx.closePath(); ctx.fill();

        // Bold Front Face of North Pole Express Train!
        const fx = Math.round(pfL.x), fw = Math.max(4, Math.round(pfR.x - pfL.x));
        const fy = Math.round(pfTop.y), fh = Math.max(4, Math.round(pfL.groundY - pfTop.y));
        ctx.fillStyle = ob.color || '#c41e25';
        ctx.fillRect(fx, fy, fw, fh);
        ctx.fillStyle = '#ffd13b';
        ctx.fillRect(fx, fy + Math.round(fh * 0.55), fw, Math.max(2, Math.round(fh * 0.14)));
        // Glowing cab windshield!
        ctx.fillStyle = '#6be6ff';
        ctx.fillRect(fx + Math.round(fw * 0.14), fy + Math.round(fh * 0.14), Math.round(fw * 0.72), Math.round(fh * 0.3));
        // Flashing headlights on moving oncoming trains!
        const lampCol = ob.moving && Math.floor(this.tick / 6) % 2 === 0 ? '#ffffff' : '#ffd13b';
        ctx.fillStyle = lampCol;
        const ls = Math.max(2, Math.round(fw * 0.14));
        ctx.fillRect(fx + Math.round(fw * 0.14), fy + Math.round(fh * 0.74), ls, ls);
        ctx.fillRect(fx + fw - Math.round(fw * 0.14) - ls, fy + Math.round(fh * 0.74), ls, ls);
      } else if (ob.type === 'ramp') {
        const zFront = Math.max(-4, ob.z);
        const zBack = Math.min(MAX_Z, ob.z + ob.len);
        const pfL = project(ob.lane - 0.4, zFront, 0), pfR = project(ob.lane + 0.4, zFront, 0);
        const pbL = project(ob.lane - 0.4, zBack, TRAIN_ROOF_Y), pbR = project(ob.lane + 0.4, zBack, TRAIN_ROOF_Y);
        ctx.fillStyle = '#ffd13b';
        ctx.beginPath();
        ctx.moveTo(pbL.x, pbL.y); ctx.lineTo(pbR.x, pbR.y);
        ctx.lineTo(pfR.x, pfR.groundY); ctx.lineTo(pfL.x, pfL.groundY);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#d92128'; ctx.lineWidth = 2; ctx.stroke();
      } else if (ob.type === 'hurdle') {
        const pL = project(ob.lane - 0.42, ob.z, 0), pR = project(ob.lane + 0.42, ob.z, 0);
        const pTop = project(ob.lane, ob.z, ob.height);
        const x = Math.round(pL.x), w = Math.max(4, Math.round(pR.x - pL.x));
        const y = Math.round(pTop.y), h = Math.max(3, Math.round(pL.groundY - pTop.y));
        ctx.fillStyle = '#d92128'; ctx.fillRect(x, y, w, Math.max(3, Math.round(h * 0.55)));
        ctx.fillStyle = '#f7f8fc';
        for (let sx = x; sx < x + w - 2; sx += Math.max(4, Math.round(w / 4))) {
          ctx.fillRect(sx, y, Math.max(2, Math.round(w / 8)), Math.max(3, Math.round(h * 0.55)));
        }
        ctx.fillStyle = '#5e3415';
        ctx.fillRect(x + 2, y + Math.round(h * 0.55), Math.max(2, Math.round(w * 0.12)), Math.round(h * 0.45));
        ctx.fillRect(x + w - Math.max(3, Math.round(w * 0.15)), y + Math.round(h * 0.55), Math.max(2, Math.round(w * 0.12)), Math.round(h * 0.45));
      } else if (ob.type === 'arch') {
        // High Hanging Garland Arch — clearly open at the bottom so kids know to DUCK!
        const pL = project(ob.lane - 0.44, ob.z, 0), pR = project(ob.lane + 0.44, ob.z, 0);
        const pMid = project(ob.lane, ob.z, 17), pTop = project(ob.lane, ob.z, ob.height);
        const x = Math.round(pL.x), w = Math.max(6, Math.round(pR.x - pL.x));
        const postW = Math.max(2, Math.round(w * 0.1));
        ctx.fillStyle = '#d92128';
        ctx.fillRect(x, Math.round(pTop.y), postW, Math.round(pL.groundY - pTop.y));
        ctx.fillRect(x + w - postW, Math.round(pTop.y), postW, Math.round(pL.groundY - pTop.y));
        const barH = Math.max(4, Math.round(pMid.y - pTop.y));
        ctx.fillStyle = '#1fa845'; ctx.fillRect(x, Math.round(pTop.y), w, barH);
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(x, Math.round(pTop.y), w, Math.max(1, Math.round(barH * 0.25)));
        const cols = ['#ff4d5a', '#ffd13b', '#6be6ff'];
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = cols[(Math.floor(this.tick / 10) + i) % 3];
          ctx.fillRect(x + Math.round((w * (i + 0.5)) / 4), Math.round(pTop.y + barH * 0.5), Math.max(2, Math.round(w * 0.08)), Math.max(2, Math.round(barH * 0.35)));
        }
      } else if (ob.type === 'snowman') {
        const pr = project(ob.lane, ob.z, 0);
        const s = pr.scale;
        const r1 = Math.max(3, Math.round(18 * s)), r2 = Math.max(2, Math.round(13 * s));
        const x = Math.round(pr.x), y = Math.round(pr.groundY);
        ctx.fillStyle = '#f7f8fc';
        ctx.beginPath(); ctx.arc(x, y - r1, r1, 0, Math.PI * 2); ctx.arc(x, y - r1 * 2 - r2 * 0.5, r2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d92128'; ctx.fillRect(x - r2, y - r1 * 2 + 1, r2 * 2, Math.max(2, Math.round(4 * s)));
        ctx.fillStyle = '#141926'; ctx.fillRect(x - Math.round(r2 * 0.9), y - r1 * 2 - r2 * 1.4, Math.round(r2 * 1.8), Math.max(2, Math.round(4 * s)));
        ctx.fillStyle = '#f47b20'; ctx.fillRect(x, y - r1 * 2 - r2 * 0.6, Math.max(2, Math.round(7 * s)), Math.max(1, Math.round(3 * s)));
      }
    }

    drawCoin(ctx, c) {
      const bob = Math.sin(this.tick * 0.18 + c.z) * 1.5;
      const pr = project(c.laneX, c.z, c.elev + bob);
      const sp = this.baked.cookie;
      const sc = Math.max(0.45, pr.scale * 2.2);
      CoreSprites.drawSprite(ctx, sp, Math.round(pr.x - (sp.w * sc) / 2), Math.round(pr.y - (sp.h * sc) / 2), true, sc);
    }

    drawPowerup(ctx, pk) {
      const bob = Math.sin(this.tick * 0.16 + pk.z) * 2.5;
      const pr = project(pk.lane, pk.z, pk.elev + bob);
      const sc = Math.max(0.55, pr.scale * 2.4);
      const key = pk.type === 'double' ? 'star' : pk.type === 'shield' ? 'shieldBoard' : pk.type;
      const col = pk.type === 'magnet' ? '#ff4d5a' : pk.type === 'jetpack' ? '#ff9f43' : pk.type === 'boots' ? '#3dff72' : pk.type === 'double' ? '#ffd13b' : '#6be6ff';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.3;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(4, 14 * pr.scale), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      const sp = this.baked[key];
      CoreSprites.drawSprite(ctx, sp, Math.round(pr.x - (sp.w * sc) / 2), Math.round(pr.y - (sp.h * sc) / 2), true, sc);
    }

    drawPlayer(ctx, p) {
      if (p.invuln > 0 && p.jetpackTimer <= 0 && Math.floor(this.tick / 4) % 2 === 0) return;
      const pr = project(p.laneX, PLAYER_Z, p.elev);
      const groundPr = project(p.laneX, PLAYER_Z, this.getSurfaceHeightUnder(p.laneX, p.elev));

      // Ground shadow (shrinks nicely as Santa jumps higher!)
      const shW = Math.max(8, Math.round(28 * clamp(1 - p.elev / 90, 0.3, 1)));
      ctx.fillStyle = 'rgba(10, 18, 36, 0.45)';
      ctx.beginPath(); ctx.ellipse(groundPr.x, groundPr.y + 3, shW * 0.55, 4, 0, 0, Math.PI * 2); ctx.fill();

      // Magic Sleigh Hover-Shield glowing ring!
      if (p.shieldTimer > 0 && (p.shieldTimer > 2 || Math.floor(this.tick / 4) % 2 === 0)) {
        ctx.strokeStyle = this.tick % 8 < 4 ? '#6be6ff' : '#ffd13b';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(pr.x, pr.y + 4, 21, 9, 0, 0, Math.PI * 2); ctx.stroke();
      }

      const frame = Math.floor(p.animTime * 10) % 2;
      const sp = p.duckTimer > 0
        ? (p.isElf ? this.baked.elfDuck : this.baked.santaDuck)
        : (p.isElf ? this.baked.elfSleigh[frame] : this.baked.santaSleigh[frame]);
      const sc = 2.0;
      const dw = sp.w * sc, dh = sp.h * sc;
      ctx.save();
      ctx.translate(Math.round(pr.x), Math.round(pr.y - dh * 0.45));
      if (Math.abs(p.tilt) > 0.02) ctx.rotate(p.tilt * 0.22);
      CoreSprites.drawSprite(ctx, sp, Math.round(-dw / 2), Math.round(-dh / 2), true, sc);
      ctx.restore();

      // Spring Boots / Magnet aura accents
      if (p.bootsTimer > 0) {
        ctx.fillStyle = '#3dff72';
        ctx.fillRect(Math.round(pr.x - 10), Math.round(pr.y + 3), 5, 3);
        ctx.fillRect(Math.round(pr.x + 5), Math.round(pr.y + 3), 5, 3);
      }
      if (this.players.length > 1) {
        Font.draw(ctx, p.label, pr.x, pr.y - dh - 4, p.badgeColor, 1, 'center', '#090e1a');
      }
    }

    renderHUD(ctx) {
      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = '#6be6ff';
      ctx.fillRect(0, HUD_H - 1, W, 1);

      const p1 = this.players[0];
      if (p1) {
        for (let h = 0; h < p1.maxHearts; h++) {
          CoreSprites.drawSprite(ctx, h < p1.hearts ? this.baked.heart : this.baked.heartEmpty, 6 + h * 10, 8, true, 1);
        }
        CoreSprites.drawSprite(ctx, this.baked.shieldBoard, 42, 7, true, 1);
        Font.draw(ctx, `X${p1.shieldCharges}`, 55, 8, p1.shieldTimer > 0 ? '#3dff72' : '#6be6ff', 1, 'left');
      }

      Font.draw(ctx, `${Math.floor(this.distance)}M`, 112, 8, '#9ff2ff', 1, 'left');
      CoreSprites.drawSprite(ctx, this.baked.cookie, 158, 7, true, 1);
      Font.draw(ctx, String(this.cookies), 170, 8, '#ffd13b', 1, 'left');

      // Active Power-Up Timers along top center!
      const badges = [];
      if (p1 && p1.shieldTimer > 0) badges.push(['SLEIGH', '#6be6ff']);
      if (p1 && p1.jetpackTimer > 0) badges.push(['JETPACK', '#ff9f43']);
      if (p1 && p1.magnetTimer > 0) badges.push(['MAGNET', '#ff4d5a']);
      if (p1 && p1.bootsTimer > 0) badges.push(['BOOTS', '#3dff72']);
      if (this.doubleTimer > 0) badges.push(['2X!', '#ffd13b']);
      if (badges.length > 0) {
        Font.draw(ctx, badges.map((b) => b[0]).join(' '), W / 2 + 24, 8, badges[0][1], 1, 'center');
      } else {
        Font.draw(ctx, this.gamepadActive ? 'X: MAGIC SLEIGH' : 'F: MAGIC SLEIGH', W / 2 + 24, 8, '#6c82b0', 1, 'center');
      }

      const p2 = this.players[1];
      if (p2) {
        Font.draw(ctx, 'P2', W - 102, 8, '#4da6ff', 1, 'left');
        for (let h = 0; h < p2.maxHearts; h++) {
          CoreSprites.drawSprite(ctx, h < p2.hearts ? this.baked.heart : this.baked.heartEmpty, W - 86 + h * 10, 8, true, 1);
        }
      }
      Font.draw(ctx, padScore(this.score), W - 6, 8, this.doubleTimer > 0 ? '#ffd13b' : '#f7f8fc', 1, 'right');
    }

    renderTitleOverlay(ctx) {
      ctx.fillStyle = 'rgba(7, 13, 28, 0.62)';
      ctx.fillRect(0, 0, W, H);
      CoreSprites.drawGirder(ctx, 0, 0, W, 6);
      CoreSprites.drawGirder(ctx, 0, H - 6, W, 6);

      const frame = Math.floor(this.tick / 12) % 2;
      CoreSprites.drawSprite(ctx, this.baked.santaSleigh[frame], 38, 130 + Math.sin(this.tick * 0.08) * 3, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.elfSleigh[frame], W - 74, 130 + Math.cos(this.tick * 0.08) * 3, true, 2);

      Font.draw(ctx, 'SLEIGH SURFERS', W / 2, 20, '#6be6ff', 3, 'center', '#12294a');
      Font.draw(ctx, 'SNOW EXPRESS 3-LANE SLEIGH RUNNER!', W / 2, 48, '#ffd13b', 1, 'center', '#141926');
      Font.draw(ctx, 'SURF TRAIN ROOFS, DODGE ARCHES & GRAB JETPACKS!', W / 2, 62, '#f7f8fc', 1, 'center');

      // Show iconic power-up lineup
      [['magnet', 'MAGNET', '#ff4d5a'], ['jetpack', 'JETPACK', '#ff9f43'], ['boots', 'BOOTS', '#3dff72'], ['shieldBoard', 'SHIELD', '#6be6ff']].forEach(([ic, lbl, col], idx) => {
        const bx = 114 + idx * 72;
        CoreSprites.drawSprite(ctx, this.baked[ic], bx - 5, 78, true, 1);
        Font.draw(ctx, lbl, bx, 90, col, 1, 'center');
      });

      const drawPill = (x, y, w, label, active) => {
        ctx.fillStyle = active ? '#d92128' : '#182442'; ctx.fillRect(x, y, w, 17);
        ctx.strokeStyle = active ? '#ffd13b' : '#465c8a'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 16);
        Font.draw(ctx, label, x + w / 2, y + 5, active ? '#ffd13b' : '#b7c7e6', 1, 'center');
      };
      drawPill(120, 110, 110, '1P SANTA [1]', this.numPlayers === 1);
      drawPill(250, 110, 110, '2P + ELF [2]', this.numPlayers === 2);

      const ctrl = this.gamepadActive
        ? 'LEFT/RIGHT: LANE   A: JUMP   B: DUCK   X: MAGIC SLEIGH'
        : 'A/D: LANE   W/SPACE: JUMP   S: DUCK   F: MAGIC SLEIGH';
      Font.draw(ctx, ctrl, W / 2, 146, '#cfd7e6', 1, 'center');
      Font.draw(ctx, 'HIT YELLOW RAMPS TO SURF ON TOP OF SNOW TRAINS!', W / 2, 162, '#ffd13b', 1, 'center');

      ctx.fillStyle = Math.floor(this.tick / 18) % 2 === 0 ? '#1fa845' : '#168034';
      ctx.fillRect(146, 188, 188, 22);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1; ctx.strokeRect(146.5, 188.5, 187, 21);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO SURF' : 'TAP OR ENTER TO SURF', W / 2, 196, '#f7f8fc', 1, 'center', '#103b1c');

      Font.draw(ctx, `HI-SCORE ${padScore(this.highScore)}   *   BEST ${this.bestDist}M`, W / 2, 224, '#ffd13b', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? 'Y: 1P/2P   B: ADVENT CALENDAR' : 'SWIPE ON PHONE!   ESC: CALENDAR', W / 2, 240, '#738bb8', 1, 'center');
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.84)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const bx = 82, by = 56, bw = 316, bh = 154;
      ctx.fillStyle = '#11192e'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#6be6ff'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'SLEIGH PAUSED', W / 2, by + 14, '#ffd13b', 2, 'center', '#090e1a');
      Font.draw(ctx, 'PRESS DOWN IN MID-AIR TO FAST-SLAM!', W / 2, by + 48, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'ACTIVATE MAGIC SLEIGH TO SMASH TRAINS!', W / 2, by + 64, '#cfd7e6', 1, 'center');
      if (this.gamepadActive) {
        Font.draw(ctx, '[A / START] RESUME', W / 2, by + 96, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[X] RESTART   [B] TITLE', W / 2, by + 114, '#9ff2ff', 1, 'center');
        Font.draw(ctx, `[LB] MUSIC   [RB] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 132, '#ffd13b', 1, 'center');
      } else {
        Font.draw(ctx, '[P / SPACE] RESUME', W / 2, by + 96, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[R] RESTART   [T] TITLE', W / 2, by + 114, '#9ff2ff', 1, 'center');
        Font.draw(ctx, `[M] MUTE  [B] MUSIC  [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 132, '#ffd13b', 1, 'center');
      }
    }

    renderGameOverOverlay(ctx) {
      ctx.fillStyle = 'rgba(9, 13, 26, 0.86)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      Font.draw(ctx, 'SLEIGH CRASH!', W / 2, 48, '#ff4d5a', 3, 'center', '#3b090b');
      Font.draw(ctx, `SURFED ${Math.floor(this.distance)}M   *   ${this.cookies} COOKIES!`, W / 2, 88, '#ffd13b', 1, 'center');
      Font.draw(ctx, `SCORE: ${padScore(this.score)}   HI: ${padScore(this.highScore)}`, W / 2, 122, '#f7f8fc', 2, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 148, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] SURF AGAIN' : '[ENTER / TAP] SURF AGAIN', W / 2, 186, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#f7f8fc', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] TITLE SCREEN' : '[T] TITLE SCREEN', W / 2, 214, '#9cb2db', 1, 'center');
    }
  }

  global.SleighSurfersGame = SleighSurfersGame;
})(window);
