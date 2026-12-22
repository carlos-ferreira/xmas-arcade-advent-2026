(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const Sprites = global.TinselClimbSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'tinsel-climb';
  const W = 480;
  const H = 270;
  const SCALE = 3;

  const WALL_L = 36;
  const WALL_R = 444;
  const SHAFT_W = WALL_R - WALL_L;

  const GRAV = 760;
  const JUMP_V = -325;
  const SUPER_JUMP_V = -378;
  const DBL_JUMP_V = -302;
  const WALL_KICK_VX = 220;
  const WALL_KICK_VY = -362;
  const SPRING_V = -505;
  const JETPACK_V = -345;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // 5 seamless vertical altitude biomes!
  const BIOMES = [
    {
      name: 'COZY CHIMNEY',
      minFloor: 0,
      skyTop: '#191326',
      skyBot: '#3b1c26',
      wallBase: '#5c2824',
      wallBrick: '#7d3a32',
      wallEdge: '#c98863',
      ledgeMain: '#8a4b26',
      ledgeTop: '#f5f8ff',
      accent: '#ff9f43',
    },
    {
      name: 'GIANT PINE TREE',
      minFloor: 30,
      skyTop: '#0b1d2e',
      skyBot: '#153b3c',
      wallBase: '#244f2c',
      wallBrick: '#183820',
      wallEdge: '#3dff72',
      ledgeMain: '#1f6e38',
      ledgeTop: '#d7ffe2',
      accent: '#3dff72',
    },
    {
      name: 'TOY CLOCKWORK',
      minFloor: 70,
      skyTop: '#161730',
      skyBot: '#362340',
      wallBase: '#4d3b2b',
      wallBrick: '#75583a',
      wallEdge: '#ffd13b',
      ledgeMain: '#7d4d25',
      ledgeTop: '#ffe394',
      accent: '#ffd13b',
    },
    {
      name: 'AURORA ICE SPIRE',
      minFloor: 120,
      skyTop: '#07152e',
      skyBot: '#123859',
      wallBase: '#1d446e',
      wallBrick: '#2a6399',
      wallEdge: '#6be6ff',
      ledgeMain: '#287cb5',
      ledgeTop: '#d9f7ff',
      accent: '#6be6ff',
    },
    {
      name: 'STARLIGHT ORBIT',
      minFloor: 180,
      skyTop: '#050714',
      skyBot: '#16113b',
      wallBase: '#221c4a',
      wallBrick: '#3a2d75',
      wallEdge: '#ff77a8',
      ledgeMain: '#47318a',
      ledgeTop: '#ffe899',
      accent: '#ff77a8',
    },
  ];

  function getBiomeForFloor(floor) {
    let idx = 0;
    for (let i = BIOMES.length - 1; i >= 0; i--) {
      if (floor >= BIOMES[i].minFloor) { idx = i; break; }
    }
    return { idx, biome: BIOMES[idx] };
  }

  function playSfx(name, ...args) {
    if (Audio && Audio.sfx && typeof Audio.sfx[name] === 'function') {
      Audio.sfx[name](...args);
    }
  }

  class TinselClimbGame {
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

      this.knitMode = Storage.getPrefs().knitMode || 'full';
      this.common = CoreSprites.common();
      this.bank = Sprites.get();

      this.input = Input.create({
        onKeyDown: (code) => this.onKeyJustPressed(code),
        onGamepadChange: (active, count) => {
          if (active && this.state === 'title' && count === 1) this.numPlayers = 1;
          this.notifyUI();
        },
        onTouchAction: (name) => {
          if ((this.state === 'title' || this.state === 'gameOver') && (name === 'jump' || name === 'stomp')) {
            playSfx('confirm');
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
      this.score = 0;
      this.highScore = Storage.getHighScore(GAME_ID, 2500);
      this.bestFloor = Number(Storage.getJSON('tc_best_floor', 0)) || 0;
      this.newHighScore = false;

      this.snowflakes = Array.from({ length: 48 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        spd: 22 + Math.random() * 34,
        sz: Math.random() < 0.35 ? 2 : 1,
      }));
      this.stars = Array.from({ length: 46 }, () => ({
        x: WALL_L + Math.random() * SHAFT_W,
        y: Math.random() * H,
        phase: Math.random() * Math.PI * 2,
      }));

      this.resetWorld(true);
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
      if (this.state === 'playing') {
        this.state = 'paused';
        playSfx('select');
        this.notifyUI();
      } else if (this.state === 'paused') {
        this.state = 'playing';
        playSfx('select');
        this.notifyUI();
      }
    }

    returnToTitle() {
      this.state = 'title';
      Audio.stopBgm();
      this.resetWorld(true);
      this.notifyUI();
    }

    resetWorld(demoOnly = false) {
      this.score = 0;
      this.newHighScore = false;
      this.maxFloor = 0;
      this.currentBiomeIdx = 0;
      this.scrollStarted = false;
      this.combo = 0;
      this.comboTimer = 0;
      this.bestCombo = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;
      this.biomeBanner = null;

      this.platforms = [];
      this.items = [];
      this.enemies = [];
      this.particles = [];
      this.popups = [];

      // Floor 0 solid ground deck
      this.topGenFloor = 0;
      this.topGenY = 0;
      this.lastPlatCx = W / 2;
      this.platforms.push({
        floor: 0,
        x: WALL_L,
        y: 0,
        w: SHAFT_W,
        h: 12,
        kind: 'milestone',
        vx: 0,
        crumbleTimer: 0,
        broken: false,
        spring: false,
        springAnim: 0,
      });

      for (let i = 0; i < 24; i++) this.generateNextFloor();

      this.players = [this.makePlayer(0, W / 2 - (this.numPlayers === 2 && !demoOnly ? 26 : 0), -18)];
      if (!demoOnly && this.numPlayers === 2) {
        this.players.push(this.makePlayer(1, W / 2 + 26, -18));
      }

      // Position camera so Floor 0 sits neatly near bottom of screen
      this.camY = -H + 34;
    }

    makePlayer(idx, x, y) {
      return {
        index: idx,
        isElf: idx === 1,
        x,
        y,
        w: 12,
        h: 15,
        vx: 0,
        vy: 0,
        facingRight: idx === 0,
        grounded: false,
        onPlat: null,
        coyote: 0,
        jumpBuf: 0,
        airJumps: 1,
        wallSide: 0,      // -1 left wall, +1 right wall
        wallCoyote: 0,
        lastWallSide: 0,
        wallKickLock: 0,
        stompActive: false,
        spinTimer: 0,
        spinAngle: 0,
        jetpackTimer: 0,
        bootsTimer: 0,
        magnetTimer: 0,
        shield: false,
        hearts: 3,
        maxHearts: 3,
        invuln: 1.0,
        alive: true,
        bubbled: false,
        bubbleTimer: 0,
        lastFloor: 0,
        highestFloor: 0,
        animTime: 0,
      };
    }

    generateNextFloor() {
      const f = this.topGenFloor + 1;
      // Guaranteed reachable vertical spacing (single jump apex is ~69.5px)
      const gap = Math.round(clamp(38 + f * 0.055, 38, 47));
      const y = this.topGenY - gap;
      this.topGenFloor = f;
      this.topGenY = y;

      const isMilestone = (f % 10 === 0);
      if (isMilestone) {
        this.platforms.push({
          floor: f,
          x: WALL_L,
          y,
          w: SHAFT_W,
          h: 10,
          kind: 'milestone',
          vx: 0,
          crumbleTimer: 0,
          broken: false,
          spring: false,
          springAnim: 0,
        });
        this.lastPlatCx = W / 2;
        // Milestone bonus bells & occasional power-up!
        for (let k = -2; k <= 2; k++) {
          this.items.push({ kind: 'bell', x: W / 2 + k * 28, y: y - 16, taken: false, bob: k * 0.6 });
        }
        if (f % 20 === 0) {
          const pKinds = ['jetpack', 'boots', 'cocoa', 'magnet'];
          const pk = pKinds[(f / 20 - 1) % pKinds.length];
          this.items.push({ kind: pk, x: W / 2, y: y - 34, taken: false, bob: 0 });
        }
        return;
      }

      // Dynamic platform width gently narrows as altitude grows, staying fun & fair
      const baseW = clamp(104 - f * 0.24, 62, 104);
      const w = Math.round(baseW + (Math.random() - 0.5) * 18);

      // Constrain horizontal delta from previous floor center so EVERY jump is 100% reachable
      const maxDx = 148;
      let cx;
      const pushDir = Math.random() < 0.5 ? -1 : 1;
      const step = 46 + Math.random() * (maxDx - 46);
      cx = this.lastPlatCx + pushDir * step;
      if (cx < WALL_L + w / 2 + 8 || cx > WALL_R - w / 2 - 8) {
        cx = this.lastPlatCx - pushDir * step;
      }
      cx = clamp(cx, WALL_L + w / 2 + 6, WALL_R - w / 2 - 6);
      this.lastPlatCx = cx;
      const x = Math.round(cx - w / 2);

      // Biome-progressive platform types
      let kind = 'normal';
      let vx = 0;
      const r = Math.random();
      if (f >= 70 && r < 0.16) {
        kind = 'conveyor';
        vx = Math.random() < 0.5 ? 58 : -58;
      } else if (f >= 120 && r < 0.34) {
        kind = 'ice';
      } else if (f >= 14 && r < 0.30) {
        kind = 'moving';
        vx = (Math.random() < 0.5 ? 1 : -1) * clamp(42 + f * 0.22, 42, 86);
      } else if (f >= 22 && r < 0.44) {
        kind = 'crumble';
      }

      const hasSpring = kind !== 'crumble' && Math.random() < (f < 25 ? 0.16 : 0.13);
      const plat = {
        floor: f,
        x,
        y,
        w,
        h: 8,
        kind,
        vx,
        crumbleTimer: 0,
        broken: false,
        spring: hasSpring,
        springX: Math.round(w * (0.25 + Math.random() * 0.5)),
        springAnim: 0,
      };
      this.platforms.push(plat);

      // Optional companion mini-ledge on opposite side on early floors or wide gaps
      if (Math.random() < 0.22) {
        const oppW = Math.round(48 + Math.random() * 22);
        const oppCx = cx < W / 2
          ? clamp(WALL_R - 36 - Math.random() * 80, WALL_L + oppW / 2 + 10, WALL_R - oppW / 2 - 10)
          : clamp(WALL_L + 36 + Math.random() * 80, WALL_L + oppW / 2 + 10, WALL_R - oppW / 2 - 10);
        if (Math.abs(oppCx - cx) > (w + oppW) / 2 + 22) {
          this.platforms.push({
            floor: f,
            x: Math.round(oppCx - oppW / 2),
            y: y + Math.round((Math.random() - 0.5) * 8),
            w: oppW,
            h: 8,
            kind: f >= 120 && Math.random() < 0.5 ? 'ice' : 'normal',
            vx: 0,
            crumbleTimer: 0,
            broken: false,
            spring: false,
            springAnim: 0,
          });
        }
      }

      // Collectibles & Power-ups!
      const ir = Math.random();
      if (ir < 0.36) {
        const count = Math.random() < 0.45 ? 3 : 1;
        for (let k = 0; k < count; k++) {
          this.items.push({
            kind: Math.random() < 0.3 ? 'cane' : 'bell',
            x: clamp(cx + (k - (count - 1) / 2) * 18, WALL_L + 14, WALL_R - 14),
            y: y - 16 - (count === 3 && k === 1 ? 8 : 0),
            taken: false,
            bob: Math.random() * 6,
          });
        }
      } else if (ir > 0.90 && f >= 6) {
        const pRoll = Math.random();
        const pk = pRoll < 0.30 ? 'jetpack' : pRoll < 0.56 ? 'boots' : pRoll < 0.80 ? 'cocoa' : 'magnet';
        this.items.push({ kind: pk, x: cx, y: y - 18, taken: false, bob: 0 });
      }

      // Enemies (stompable for bounce + double-jump refresh!)
      if (f >= 8 && Math.random() < clamp(0.11 + f * 0.0014, 0.11, 0.27)) {
        if (kind === 'normal' && w >= 72 && Math.random() < 0.45) {
          this.enemies.push({
            kind: 'nutcracker',
            x: cx,
            y: y - 12,
            w: 12,
            h: 12,
            vx: (Math.random() < 0.5 ? 1 : -1) * 34,
            minX: x + 8,
            maxX: x + w - 8,
            baseY: y - 12,
            phase: Math.random() * 6,
            alive: true,
          });
        } else if (f >= 55 && Math.random() < 0.4) {
          this.enemies.push({
            kind: 'gremlin',
            x: clamp(cx + (Math.random() < 0.5 ? -56 : 56), WALL_L + 24, WALL_R - 24),
            y: y - 22,
            w: 12,
            h: 10,
            vx: (Math.random() < 0.5 ? 1 : -1) * 44,
            minX: WALL_L + 18,
            maxX: WALL_R - 18,
            baseY: y - 22,
            phase: Math.random() * 6,
            alive: true,
          });
        } else {
          this.enemies.push({
            kind: 'bat',
            x: WALL_L + 40 + Math.random() * (SHAFT_W - 80),
            y: y - 20,
            w: 14,
            h: 9,
            vx: (Math.random() < 0.5 ? 1 : -1) * clamp(52 + f * 0.25, 52, 102),
            minX: WALL_L + 14,
            maxX: WALL_R - 14,
            baseY: y - 20,
            phase: Math.random() * 6,
            alive: true,
          });
        }
      }
    }

    startRun() {
      this.state = 'playing';
      this.resetWorld(false);
      Audio.startBgm('rooftopDash');
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2) return;
      this.numPlayers = 2;
      const p1 = this.players[0];
      const p2 = this.makePlayer(1, clamp(p1.x + 22, WALL_L + 14, WALL_R - 14), p1.y - 10);
      p2.invuln = 2.0;
      p2.vy = -140;
      this.players.push(p2);
      this.spawnBurst(p2.x, p2.y, '#3dff72', 14);
      this.addPopup('P2 ELF JOINED!', p2.x, p2.y - 16, '#3dff72');
      playSfx('confirm');
    }

    onKeyJustPressed(code) {
      if (code === 'KeyM') { Audio.toggleMute(); this.notifyUI(); return; }
      if (code === 'KeyB') { Audio.toggleBgm(); this.notifyUI(); return; }
      if (code === 'KeyN') { this.cycleKnitMode(); this.notifyUI(); return; }

      if (this.state === 'title') {
        if (code === 'Escape' && this.shell) { this.shell.goHome(); return; }
        if (code === 'Digit1') { this.numPlayers = 1; playSfx('select'); }
        else if (code === 'Digit2') { this.numPlayers = 2; playSfx('select'); }
        else if (code === 'Tab') { this.numPlayers = this.numPlayers === 1 ? 2 : 1; playSfx('select'); }
        else if (code === 'Enter' || code === 'Space') { playSfx('confirm'); this.startRun(); }
        return;
      }
      if (this.state === 'playing') {
        if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
        if (this.numPlayers === 1 && (code === 'KeyK' || code === 'KeyL' || code === 'ShiftRight')) {
          this.dropInPlayer2();
        }
        return;
      }
      if (this.state === 'paused') {
        if (code === 'KeyP' || code === 'Escape' || code === 'Space' || code === 'Enter') this.togglePause();
        else if (code === 'KeyR') { playSfx('confirm'); this.startRun(); }
        else if (code === 'KeyT') this.returnToTitle();
        return;
      }
      if (this.state === 'gameOver') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') { playSfx('confirm'); this.startRun(); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
      }
    }

    onCanvasClick(lx, ly) {
      if (this.state === 'title') {
        if (ly >= 142 && ly <= 168) {
          if (lx >= 110 && lx <= 232) { this.numPlayers = 1; playSfx('select'); return; }
          if (lx >= 248 && lx <= 370) { this.numPlayers = 2; playSfx('select'); return; }
        }
        if (ly >= 192 && ly <= 226 && lx >= 116 && lx <= 364) { playSfx('confirm'); this.startRun(); }
      } else if (this.state === 'paused') {
        if (ly >= 164 && ly <= 194) {
          if (lx < W / 2) { playSfx('confirm'); this.startRun(); }
          else this.returnToTitle();
          return;
        }
        this.togglePause();
      } else if (this.state === 'gameOver') {
        if (ly >= 204) this.returnToTitle();
        else { playSfx('confirm'); this.startRun(); }
      }
    }

    handleGamepadMenus() {
      const [p0] = this.input.padStates;
      if (this.state === 'title') {
        if (p0) {
          if (p0.just.left || p0.just.right || p0.just.y || p0.just.view) {
            this.numPlayers = this.numPlayers === 1 ? 2 : 1;
            playSfx('select');
          }
          if (p0.just.a || p0.just.start) { playSfx('confirm'); this.startRun(); return; }
          if (p0.just.b && this.shell) { this.shell.goHome(); return; }
        }
        if (this.input.isPad1Independent && this.input.isPad1Independent('start')) {
          this.numPlayers = 2;
          playSfx('select');
        }
        return;
      }
      if (this.state === 'playing') {
        if (p0 && p0.just.start) { this.togglePause(); return; }
        if (p0 && p0.just.view) { this.cycleKnitMode(); this.notifyUI(); }
        if (this.numPlayers === 1 && this.input.isPad1Independent && this.input.isPad1Independent('start')) {
          this.dropInPlayer2();
        }
        return;
      }
      if (this.state === 'paused') {
        if (p0 && (p0.just.a || p0.just.start)) this.togglePause();
        else if (p0 && p0.just.x) { playSfx('confirm'); this.startRun(); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
        return;
      }
      if (this.state === 'gameOver') {
        if (p0 && (p0.just.a || p0.just.start)) { playSfx('confirm'); this.startRun(); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
      }
    }

    readPlayerInput(pIdx) {
      const held = this.input.keysDown;
      const pressed = this.input.keysPressed;
      const th = this.input.touchDown;
      const tp = this.input.touchPressed;
      const solo = this.players.length === 1;

      let mx = 0;
      let jumpJust = false;
      let jumpHeld = false;
      let stompHeld = false;

      if (pIdx === 0) {
        if (held.has('KeyA') || (solo && held.has('ArrowLeft')) || th.left) mx -= 1;
        if (held.has('KeyD') || (solo && held.has('ArrowRight')) || th.right) mx += 1;
        jumpJust = pressed.has('Space') || pressed.has('KeyW') || (solo && pressed.has('ArrowUp')) || !!tp.jump || !!tp.up;
        jumpHeld = held.has('Space') || held.has('KeyW') || (solo && held.has('ArrowUp')) || !!th.jump || !!th.up;
        stompHeld = held.has('KeyS') || (solo && held.has('ArrowDown')) || held.has('KeyF') || held.has('KeyX') || !!th.stomp || !!th.down;
      } else {
        const kbOk = (code) => !(this.input.isKeyboardMirroringPad0 && this.input.isKeyboardMirroringPad0(code));
        if (held.has('ArrowLeft') && kbOk('ArrowLeft')) mx -= 1;
        if (held.has('ArrowRight') && kbOk('ArrowRight')) mx += 1;
        jumpJust = (pressed.has('ArrowUp') && kbOk('ArrowUp')) || pressed.has('ShiftRight') || pressed.has('KeyK');
        jumpHeld = (held.has('ArrowUp') && kbOk('ArrowUp')) || held.has('ShiftRight') || held.has('KeyK');
        stompHeld = (held.has('ArrowDown') && kbOk('ArrowDown')) || held.has('KeyL');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) mx = -1;
        else if (pad.curr.right) mx = 1;
        if (pad.just.a || pad.just.y) jumpJust = true;
        if (pad.curr.a || pad.curr.y) jumpHeld = true;
        if (pad.curr.b || pad.curr.x || pad.curr.down || pad.curr.rb) stompHeld = true;
      }

      return { mx, jumpJust, jumpHeld, stompHeld };
    }

    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.score))) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      if (this.maxFloor > this.bestFloor) {
        this.bestFloor = this.maxFloor;
        Storage.setJSON('tc_best_floor', this.bestFloor);
      }
      const stars = (this.score >= 14000 || this.maxFloor >= 120) ? 3
        : (this.score >= 6500 || this.maxFloor >= 70) ? 2
          : (this.score >= 2500 || this.maxFloor >= 30) ? 1 : 0;
      if (stars > 0) Storage.setStars(GAME_ID, stars);
    }

    addScore(pts, x, y, label = null, col = '#ffd13b') {
      this.score += Math.round(pts);
      if (x !== undefined) this.addPopup(label || `+${Math.round(pts)}`, x, y, col);
      this.updateRecords();
    }

    bumpCombo(amount, x, y) {
      this.combo += amount;
      this.comboTimer = 3.0;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      const mult = Math.min(this.combo, 12);
      const bonus = amount * 35 * mult;
      const tag = this.combo >= 15 ? `${this.combo}X LEGEND!`
        : this.combo >= 10 ? `${this.combo}X MEGA!`
          : this.combo >= 5 ? `${this.combo}X SUPER!`
            : `${this.combo}X COMBO!`;
      this.addScore(bonus, x, y - 10, tag, this.combo >= 10 ? '#ff77a8' : '#ffd13b');
      playSfx('enemyPop', Math.min(this.combo, 9));
    }

    spawnBurst(x, y, color, count = 10) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 26 + Math.random() * 88;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - 16,
          color,
          life: 0.3 + Math.random() * 0.28,
          sz: Math.random() < 0.4 ? 3 : 2,
        });
      }
    }

    addPopup(text, x, y, color = '#ffd13b') {
      this.popups.push({ text, x: clamp(x, WALL_L + 36, WALL_R - 36), y, color, life: 1.05 });
    }

    triggerShake(dur, mag) {
      this.shakeTimer = Math.max(this.shakeTimer, dur);
      this.shakeMag = Math.max(this.shakeMag, mag);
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
      if (this.biomeBanner) {
        this.biomeBanner.timer -= dt;
        if (this.biomeBanner.timer <= 0) this.biomeBanner = null;
      }

      for (const fl of this.snowflakes) {
        fl.y += fl.spd * dt;
        fl.x -= 10 * dt;
        if (fl.y > H) { fl.y = -2; fl.x = Math.random() * W; }
        if (fl.x < 0) fl.x = W;
      }

      if (this.state !== 'playing') return;

      if (this.combo > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      this.updatePlatforms(dt);
      this.updateEnemies(dt);
      for (const p of this.players) this.updatePlayer(p, dt);
      this.updateItems(dt);
      this.updateCameraAndGeneration(dt);
      this.updateParticlesAndPopups(dt);

      // Check game over
      const anyAlive = this.players.some((p) => p.alive && !p.bubbled);
      if (!anyAlive) {
        this.state = 'gameOver';
        Audio.stopBgm();
        playSfx('gameOver');
        this.updateRecords();
        this.notifyUI();
      }
    }

    updatePlatforms(dt) {
      for (const pl of this.platforms) {
        if (pl.springAnim > 0) pl.springAnim = Math.max(0, pl.springAnim - dt * 5);
        if (pl.broken) continue;
        if (pl.kind === 'moving') {
          pl.x += pl.vx * dt;
          if (pl.x < WALL_L + 4) { pl.x = WALL_L + 4; pl.vx = Math.abs(pl.vx); }
          if (pl.x + pl.w > WALL_R - 4) { pl.x = WALL_R - 4 - pl.w; pl.vx = -Math.abs(pl.vx); }
        }
        if (pl.kind === 'crumble' && pl.crumbleTimer > 0) {
          pl.crumbleTimer -= dt;
          if (pl.crumbleTimer <= 0) {
            pl.broken = true;
            this.spawnBurst(pl.x + pl.w / 2, pl.y + 4, '#d98a3b', 10);
            playSfx('creak');
          }
        }
      }
    }

    updateEnemies(dt) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        e.phase += dt * 4.5;
        e.x += e.vx * dt;
        if (e.x < e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); }
        if (e.x > e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); }
        if (e.kind === 'bat') {
          e.y = e.baseY + Math.sin(e.phase) * 7;
        } else if (e.kind === 'gremlin') {
          e.y = e.baseY + Math.sin(e.phase * 1.4) * 14;
        }
      }
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.coyote > 0) p.coyote = Math.max(0, p.coyote - dt);
      if (p.jumpBuf > 0) p.jumpBuf = Math.max(0, p.jumpBuf - dt);
      if (p.wallCoyote > 0) p.wallCoyote = Math.max(0, p.wallCoyote - dt);
      if (p.wallKickLock > 0) p.wallKickLock = Math.max(0, p.wallKickLock - dt);
      if (p.spinTimer > 0) {
        p.spinTimer = Math.max(0, p.spinTimer - dt);
        p.spinAngle += dt * 22;
      }
      if (p.bootsTimer > 0) p.bootsTimer = Math.max(0, p.bootsTimer - dt);
      if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);

      const inp = this.readPlayerInput(p.index);

      // Co-op snow-bubble rescue zooms trailing player back to leader!
      if (p.bubbled) {
        const leader = this.players.find((o) => o !== p && o.alive && !o.bubbled);
        if (!leader) { p.alive = false; p.bubbled = false; return; }
        p.bubbleTimer -= dt;
        p.x += (leader.x - p.x) * Math.min(1, dt * 4.5);
        p.y += (leader.y - 26 - p.y) * Math.min(1, dt * 4.5);
        if (p.bubbleTimer <= 0 || (inp.jumpJust && p.bubbleTimer < 1.25)) {
          p.bubbled = false;
          p.vy = -180;
          p.invuln = 1.6;
          p.airJumps = 1;
          this.spawnBurst(p.x, p.y, '#6be6ff', 12);
          playSfx('pickup');
        }
        return;
      }

      if (inp.jumpJust) p.jumpBuf = 0.12;

      // Jetpack soaring mode!
      if (p.jetpackTimer > 0) {
        p.jetpackTimer = Math.max(0, p.jetpackTimer - dt);
        p.vy = JETPACK_V;
        p.grounded = false;
        p.stompActive = false;
        p.airJumps = 1;
        const maxSpd = 185;
        p.vx += (inp.mx * maxSpd - p.vx) * Math.min(1, dt * 10);
        if (inp.mx !== 0) p.facingRight = inp.mx > 0;
        p.x = clamp(p.x + p.vx * dt, WALL_L + p.w / 2, WALL_R - p.w / 2);
        p.y += p.vy * dt;
        if (this.tick % 2 === 0) {
          this.particles.push({
            x: p.x + (Math.random() - 0.5) * 8,
            y: p.y + p.h / 2 + 2,
            vx: (Math.random() - 0.5) * 30,
            vy: 80 + Math.random() * 60,
            color: Math.random() < 0.5 ? '#ff4d5a' : '#ffd13b',
            life: 0.22,
            sz: 3,
          });
        }
        // Rocket right through any enemies in your path!
        for (const e of this.enemies) {
          if (e.alive && Math.abs(p.x - e.x) < 18 && Math.abs(p.y - e.y) < 18) {
            e.alive = false;
            this.spawnBurst(e.x, e.y, '#ffd13b', 14);
            this.bumpCombo(2, e.x, e.y - 8);
          }
        }
        this.trackAltitude(p);
        return;
      }

      if (p.bootsTimer > 0 && this.tick % 3 === 0) {
        this.particles.push({ x: p.x, y: p.y + 7, vx: 0, vy: 18, color: '#ffd13b', life: 0.16, sz: 2 });
      }

      // Horizontal acceleration (slicker on ice ledges, snappy in air)
      const onIce = p.grounded && p.onPlat && p.onPlat.kind === 'ice';
      const maxSpd = onIce ? 215 : 178;
      const accel = p.wallKickLock > 0 ? 420 : (onIce ? 420 : (p.grounded ? 1400 : 1020));
      const friction = onIce ? 140 : (p.grounded ? 1150 : 280);

      if (inp.mx !== 0) {
        p.vx = clamp(p.vx + inp.mx * accel * dt, -maxSpd, maxSpd);
        p.facingRight = inp.mx > 0;
      } else {
        if (Math.abs(p.vx) <= friction * dt) p.vx = 0;
        else p.vx -= Math.sign(p.vx) * friction * dt;
      }

      // Moving platform & conveyor belt carry
      if (p.grounded && p.onPlat && !p.onPlat.broken) {
        if (p.onPlat.kind === 'moving' || p.onPlat.kind === 'conveyor') {
          p.x += p.onPlat.vx * dt;
        }
      }

      // Gravity (slightly lower in Starlight Orbit biome!)
      const gScale = this.currentBiomeIdx === 4 ? 0.88 : 1.0;
      let grav = GRAV * gScale;

      // Fast-fall / Stomp dive
      if (!p.grounded && inp.stompHeld && p.vy > -40) {
        p.stompActive = true;
        p.vy = Math.max(p.vy, 345);
        grav *= 1.35;
      } else if (p.grounded) {
        p.stompActive = false;
      }

      p.vy = Math.min(460, p.vy + grav * dt);

      // Variable jump height cut when player releases jump early
      if (!inp.jumpHeld && p.vy < -150 && p.spinTimer <= 0) {
        p.vy *= Math.pow(0.25, dt * 8);
      }

      // Horizontal movement & wall-slide contact
      p.x += p.vx * dt;
      p.wallSide = 0;
      const halfW = p.w / 2;
      if (p.x - halfW <= WALL_L) {
        p.x = WALL_L + halfW;
        if (!p.grounded) {
          p.wallSide = -1;
          p.wallCoyote = 0.14;
          p.lastWallSide = -1;
          if (p.vy > 82 && !p.stompActive) {
            p.vy = 82;
            if (this.tick % 5 === 0) this.particles.push({ x: WALL_L + 1, y: p.y, vx: 18, vy: -12, color: '#d9f7ff', life: 0.2, sz: 2 });
          }
        }
        p.vx = Math.max(0, p.vx);
      } else if (p.x + halfW >= WALL_R) {
        p.x = WALL_R - halfW;
        if (!p.grounded) {
          p.wallSide = 1;
          p.wallCoyote = 0.14;
          p.lastWallSide = 1;
          if (p.vy > 82 && !p.stompActive) {
            p.vy = 82;
            if (this.tick % 5 === 0) this.particles.push({ x: WALL_R - 2, y: p.y, vx: -18, vy: -12, color: '#d9f7ff', life: 0.2, sz: 2 });
          }
        }
        p.vx = Math.min(0, p.vx);
      }

      // Execute Jump (Ground / Coyote -> Wall-Kick -> Double Jump!)
      if (p.jumpBuf > 0) {
        const bootBoost = p.bootsTimer > 0 ? 1.18 : 1.0;
        if (p.grounded || p.coyote > 0) {
          const superJump = Math.abs(p.vx) > 150;
          p.vy = (superJump ? SUPER_JUMP_V : JUMP_V) * bootBoost;
          p.grounded = false;
          p.onPlat = null;
          p.coyote = 0;
          p.jumpBuf = 0;
          if (superJump) {
            p.spinTimer = 0.42;
            this.spawnBurst(p.x, p.y + p.h / 2, '#ffd13b', 9);
            playSfx('doubleJump');
          } else {
            this.spawnBurst(p.x, p.y + p.h / 2, '#ffffff', 5);
            playSfx('jump');
          }
        } else if (p.wallCoyote > 0) {
          // ICY TOWER / MARIO WALL-KICK!
          const dir = -p.lastWallSide;
          p.vx = dir * WALL_KICK_VX;
          p.vy = WALL_KICK_VY * bootBoost;
          p.facingRight = dir > 0;
          p.wallCoyote = 0;
          p.wallKickLock = 0.14;
          p.jumpBuf = 0;
          p.airJumps = 1; // wall-kick refreshes double jump!
          p.spinTimer = 0.45;
          p.stompActive = false;
          this.spawnBurst(p.x - dir * 5, p.y, '#6be6ff', 11);
          this.addPopup('WALL KICK!', p.x + dir * 10, p.y - 10, '#6be6ff');
          playSfx('doubleJump');
        } else if (p.airJumps > 0) {
          p.vy = DBL_JUMP_V * bootBoost;
          p.airJumps--;
          p.jumpBuf = 0;
          p.spinTimer = 0.34;
          p.stompActive = false;
          this.spawnBurst(p.x, p.y + p.h / 2, '#6be6ff', 8);
          playSfx('doubleJump');
        }
      }

      // Vertical move & one-way platform landing
      const prevBottom = p.y + p.h / 2;
      p.y += p.vy * dt;
      const newBottom = p.y + p.h / 2;
      p.grounded = false;
      p.onPlat = null;

      if (p.vy >= 0) {
        for (const pl of this.platforms) {
          if (pl.broken) continue;
          if (p.x + halfW - 1 > pl.x && p.x - halfW + 1 < pl.x + pl.w) {
            if (prevBottom <= pl.y + 4 && newBottom >= pl.y) {
              p.y = pl.y - p.h / 2;
              p.vy = 0;
              p.grounded = true;
              p.onPlat = pl;
              p.coyote = 0.11;
              p.airJumps = 1;
              p.stompActive = false;

              if (pl.kind === 'crumble' && pl.crumbleTimer <= 0) {
                pl.crumbleTimer = 0.48;
                playSfx('creak');
              }

              // Check floor jump combo (only on new upward progress!)
              const floorDelta = pl.floor - p.lastFloor;
              const isNewHigh = pl.floor > p.highestFloor;
              if (isNewHigh) {
                p.highestFloor = pl.floor;
                this.score += (pl.floor - this.maxFloor > 0 ? (pl.floor - this.maxFloor) * 20 : 0);
                if (pl.floor > this.maxFloor) {
                  this.maxFloor = pl.floor;
                  if (this.maxFloor >= 4) this.scrollStarted = true;
                  this.checkBiomeMilestone(pl.floor);
                  this.updateRecords();
                }
                if (pl.kind === 'milestone' && pl.floor > 0) {
                  this.addScore(250, p.x, pl.y - 16, `FLOOR ${pl.floor}! +250`, '#3dff72');
                  playSfx('giftDrop');
                }
              }
              if (floorDelta >= 2 && isNewHigh) {
                this.bumpCombo(floorDelta, p.x, pl.y - 8);
              }
              p.lastFloor = pl.floor;

              // Bouncy holiday wreath spring!
              if (pl.spring && Math.abs(p.x - (pl.x + pl.springX)) < 14) {
                p.vy = SPRING_V * (p.bootsTimer > 0 ? 1.12 : 1.0);
                p.grounded = false;
                p.onPlat = null;
                p.spinTimer = 0.55;
                pl.springAnim = 1.0;
                this.spawnBurst(pl.x + pl.springX, pl.y - 4, '#3dff72', 14);
                this.addPopup('BOING!!', pl.x + pl.springX, pl.y - 16, '#3dff72');
                this.triggerShake(0.1, 2.0);
                playSfx('unlock');
              }
              break;
            }
          }
        }
      }

      // Enemy collisions (stomp from above = big bounce + combo!)
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = Math.abs(p.x - e.x);
        const dy = Math.abs(p.y - e.y);
        if (dx < (p.w + e.w) * 0.52 && dy < (p.h + e.h) * 0.54) {
          const stomping = p.vy > 0 && (prevBottom <= e.y + 5 || p.stompActive);
          if (stomping || p.jetpackTimer > 0) {
            e.alive = false;
            p.vy = p.stompActive ? -395 : -345;
            p.airJumps = 1;
            p.stompActive = false;
            p.spinTimer = 0.35;
            this.spawnBurst(e.x, e.y, '#ffd13b', 14);
            this.triggerShake(0.12, 2.5);
            this.bumpCombo(2, e.x, e.y - 8);
          } else if (p.invuln <= 0) {
            this.hurtPlayer(p);
          }
        }
      }

      this.trackAltitude(p);

      // Fell below the rising snowstorm bottom edge!
      if (p.y - p.h / 2 > this.camY + H + 10) {
        if (p.shield) {
          // Emergency Hot Cocoa Updraft Save!
          p.shield = false;
          p.y = this.camY + H - 14;
          p.vy = -445;
          p.invuln = 1.8;
          p.airJumps = 1;
          p.spinTimer = 0.5;
          this.spawnBurst(p.x, p.y, '#ff9f43', 18);
          this.addPopup('COCOA SAVE!!', p.x, p.y - 16, '#ff9f43');
          this.triggerShake(0.2, 3.5);
          playSfx('unlock');
        } else {
          const otherAlive = this.players.some((o) => o !== p && o.alive && !o.bubbled);
          if (otherAlive) {
            p.bubbled = true;
            p.bubbleTimer = 1.8;
            p.vx = 0;
            p.vy = 0;
            this.addPopup('SNOW BUBBLE!', p.x, this.camY + H - 28, '#6be6ff');
            playSfx('frost');
          } else {
            p.alive = false;
          }
        }
      }
    }

    hurtPlayer(p) {
      if (p.shield) {
        p.shield = false;
        p.invuln = 1.6;
        p.vy = -250;
        this.spawnBurst(p.x, p.y, '#ff9f43', 12);
        this.addPopup('SHIELD SAVED!', p.x, p.y - 14, '#ff9f43');
        playSfx('frost');
        return;
      }
      p.hearts--;
      p.invuln = 1.6;
      p.vy = -250;
      p.airJumps = 1;
      this.combo = 0;
      this.triggerShake(0.22, 3.5);
      this.spawnBurst(p.x, p.y, '#ff4d5a', 12);
      playSfx('hurt');
      if (p.hearts <= 0) {
        const otherAlive = this.players.some((o) => o !== p && o.alive && !o.bubbled);
        if (otherAlive) {
          p.hearts = p.maxHearts;
          p.bubbled = true;
          p.bubbleTimer = 2.0;
        } else {
          p.alive = false;
        }
      }
    }

    trackAltitude(p) {
      const approxFloor = Math.max(0, Math.floor(-p.y / 41));
      if (approxFloor > this.maxFloor) {
        const diff = approxFloor - this.maxFloor;
        this.maxFloor = approxFloor;
        this.score += diff * 15;
        if (this.maxFloor >= 4) this.scrollStarted = true;
        this.checkBiomeMilestone(this.maxFloor);
        this.updateRecords();
      }
    }

    checkBiomeMilestone(floor) {
      const { idx, biome } = getBiomeForFloor(floor);
      if (idx > this.currentBiomeIdx) {
        this.currentBiomeIdx = idx;
        this.biomeBanner = { title: biome.name, sub: `FLOOR ${floor} REACHED! +500`, color: biome.accent, timer: 2.8 };
        this.score += 500;
        this.triggerShake(0.2, 3.0);
        playSfx('stageClear');
        this.updateRecords();
      }
    }

    updateItems(dt) {
      for (const it of this.items) {
        if (it.taken) continue;
        it.bob += dt * 4.5;
        for (const p of this.players) {
          if (!p.alive || p.bubbled) continue;
          const dx = p.x - it.x;
          const dy = p.y - it.y;
          const d = Math.hypot(dx, dy);
          if (p.magnetTimer > 0 && (it.kind === 'bell' || it.kind === 'cane') && d < 96 && d > 1) {
            it.x += (dx / d) * 240 * dt;
            it.y += (dy / d) * 240 * dt;
          }
          if (d < 16) {
            it.taken = true;
            if (it.kind === 'bell') {
              this.addScore(35 * Math.max(1, Math.min(this.combo, 8)), it.x, it.y, null, '#ffd13b');
              playSfx('pickup');
            } else if (it.kind === 'cane') {
              this.addScore(65 * Math.max(1, Math.min(this.combo, 8)), it.x, it.y, null, '#ff77a8');
              if (this.combo > 0) this.comboTimer = Math.min(3.2, this.comboTimer + 0.7);
              playSfx('pickup');
            } else if (it.kind === 'jetpack') {
              p.jetpackTimer = 2.8;
              this.spawnBurst(p.x, p.y, '#ff4d5a', 16);
              this.addPopup('PEPPERMINT JETPACK!!', p.x, p.y - 16, '#ff4d5a');
              this.triggerShake(0.18, 3.0);
              playSfx('unlock');
            } else if (it.kind === 'boots') {
              p.bootsTimer = 8.5;
              this.spawnBurst(p.x, p.y, '#ffd13b', 14);
              this.addPopup('SPRING BOOTS!', p.x, p.y - 16, '#ffd13b');
              playSfx('unlock');
            } else if (it.kind === 'cocoa') {
              p.shield = true;
              p.hearts = Math.min(p.maxHearts, p.hearts + 1);
              this.spawnBurst(p.x, p.y, '#ff9f43', 14);
              this.addPopup('HOT COCOA SHIELD!', p.x, p.y - 16, '#ff9f43');
              playSfx('giftDrop');
            } else if (it.kind === 'magnet') {
              p.magnetTimer = 9.0;
              this.spawnBurst(p.x, p.y, '#6be6ff', 14);
              this.addPopup('STAR MAGNET!', p.x, p.y - 16, '#6be6ff');
              playSfx('unlock');
            }
            break;
          }
        }
      }
    }

    updateCameraAndGeneration(dt) {
      let minY = Infinity;
      for (const p of this.players) {
        if (p.alive && !p.bubbled && p.y < minY) minY = p.y;
      }
      if (minY < Infinity) {
        const targetCamY = minY - H * 0.44;
        if (targetCamY < this.camY) {
          this.camY += (targetCamY - this.camY) * Math.min(1, dt * 8.5);
        }
      }

      // Gentle escalating rising scroll once the climb begins!
      if (this.scrollStarted) {
        const autoScroll = clamp(14 + this.maxFloor * 0.21, 14, 54);
        this.camY -= autoScroll * dt;
      }

      // Generate new platforms well ahead of the top of the screen
      while (this.topGenY > this.camY - 220) {
        this.generateNextFloor();
      }

      // Cull entities far below camera
      const cullY = this.camY + H + 90;
      if (this.platforms.length > 48) {
        this.platforms = this.platforms.filter((pl) => pl.y < cullY && !pl.broken);
      }
      if (this.items.length > 60) {
        this.items = this.items.filter((it) => !it.taken && it.y < cullY);
      }
      if (this.enemies.length > 30) {
        this.enemies = this.enemies.filter((e) => e.alive && e.y < cullY);
      }
    }

    updateParticlesAndPopups(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 120 * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= dt;
        pop.y -= 24 * dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    render() {
      const ctx = this.ctx;
      const { biome, idx: bIdx } = getBiomeForFloor(this.maxFloor);

      // Vertical sky gradient matching current altitude biome
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, biome.skyTop);
      grad.addColorStop(1, biome.skyBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      this.renderParallaxBackground(ctx, bIdx);

      const sx = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeMag) : 0;
      const sy = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeMag) : 0;

      ctx.save();
      ctx.translate(sx, Math.round(-this.camY) + sy);
      this.renderWalls(ctx, biome, bIdx);
      this.renderPlatforms(ctx, biome);
      this.renderItems(ctx);
      this.renderEnemies(ctx);
      this.renderPlayers(ctx);
      this.renderParticlesAndPopups(ctx);
      ctx.restore();

      // Rising snowy blizzard fog at bottom when scroll is active
      if (this.scrollStarted) {
        this.renderBlizzardDanger(ctx);
      }

      // Snowflakes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (const fl of this.snowflakes) {
        ctx.fillRect(Math.round(fl.x), Math.round(fl.y), fl.sz, fl.sz);
      }

      this.renderHUD(ctx, biome);
      if (this.state === 'title') this.renderTitle(ctx);
      else if (this.state === 'paused') this.renderPause(ctx);
      else if (this.state === 'gameOver') this.renderGameOver(ctx);

      CoreSprites.present(this.displayCtx, this.buf, this.knitMode, SCALE);
    }

    renderParallaxBackground(ctx, bIdx) {
      // Twinkling stars (visible from Pine Tree upward, brightest in Aurora & Orbit!)
      if (bIdx >= 1) {
        const alpha = bIdx >= 3 ? 0.85 : 0.45;
        for (const st of this.stars) {
          const tw = 0.45 + 0.55 * Math.sin(this.tick * 0.06 + st.phase);
          const sy = ((st.y - this.camY * 0.12) % H + H) % H;
          ctx.fillStyle = `rgba(255, 250, 220, ${(alpha * tw).toFixed(2)})`;
          ctx.fillRect(Math.round(st.x), Math.round(sy), 1.5, 1.5);
        }
      }

      if (bIdx === 0) {
        // Cozy Chimney interior hearth glow & parallax brick arches
        const hGrad = ctx.createLinearGradient(0, H - 70, 0, H);
        hGrad.addColorStop(0, 'rgba(255, 110, 40, 0)');
        hGrad.addColorStop(1, 'rgba(255, 110, 40, 0.28)');
        ctx.fillStyle = hGrad;
        ctx.fillRect(WALL_L, H - 70, SHAFT_W, 70);
        ctx.fillStyle = 'rgba(255, 180, 120, 0.06)';
        const off = ((-this.camY * 0.25) % 40 + 40) % 40;
        for (let y = -40 + off; y < H; y += 40) {
          ctx.fillRect(WALL_L + 30, Math.round(y), SHAFT_W - 60, 2);
        }
      } else if (bIdx === 1) {
        // Giant Pine Tree festive silhouette boughs & twinkling garlands
        const off = ((-this.camY * 0.28) % 64 + 64) % 64;
        const bulbs = ['#ff4d5a', '#ffd13b', '#6be6ff', '#3dff72'];
        for (let y = -64 + off; y < H + 40; y += 64) {
          ctx.fillStyle = 'rgba(18, 72, 42, 0.35)';
          ctx.fillRect(WALL_L + 8, Math.round(y), SHAFT_W - 16, 12);
          for (let k = 0; k < 10; k++) {
            const bx = WALL_L + 24 + k * 40;
            const by = Math.round(y + 12 + Math.sin(k * 0.9) * 5);
            ctx.fillStyle = bulbs[(k + Math.floor(this.tick / 14)) % bulbs.length];
            ctx.fillRect(bx, by, 3, 3);
          }
        }
      } else if (bIdx === 2) {
        // Toy Clockwork turning brass parallax gears!
        const drawGear = (gx, gy, r, dir) => {
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(this.tick * 0.015 * dir);
          ctx.strokeStyle = 'rgba(255, 209, 59, 0.16)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          for (let t = 0; t < 8; t++) {
            const a = (t / 8) * Math.PI * 2;
            ctx.fillStyle = 'rgba(255, 209, 59, 0.18)';
            ctx.fillRect(Math.cos(a) * r - 3, Math.sin(a) * r - 3, 6, 6);
          }
          ctx.restore();
        };
        const off = ((-this.camY * 0.2) % 140 + 140) % 140;
        drawGear(130, off + 30, 32, 1);
        drawGear(350, off + 95, 26, -1);
        drawGear(240, off - 40, 22, 1);
      } else if (bIdx === 3) {
        // Shimmering Aurora Borealis ribbons!
        for (let band = 0; band < 3; band++) {
          const cols = ['rgba(61,255,114,0.16)', 'rgba(107,230,255,0.15)', 'rgba(255,119,168,0.12)'];
          ctx.fillStyle = cols[band];
          for (let x = WALL_L; x < WALL_R; x += 12) {
            const wy = 46 + band * 34 + Math.sin(x * 0.02 + this.tick * 0.03 + band) * 16;
            ctx.fillRect(x, Math.round(wy), 12, 24);
          }
        }
      } else {
        // Starlight Orbit: glowing crescent moon & distant snow planet
        ctx.fillStyle = '#ffe899';
        ctx.beginPath(); ctx.arc(370, 56, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0a0a24';
        ctx.beginPath(); ctx.arc(377, 51, 15, 0, Math.PI * 2); ctx.fill();
      }
    }

    renderWalls(ctx, biome, bIdx) {
      const y0 = Math.floor(this.camY / 16) * 16 - 16;
      const y1 = this.camY + H + 32;

      ctx.fillStyle = biome.wallBase;
      ctx.fillRect(0, y0, WALL_L, y1 - y0);
      ctx.fillRect(WALL_R, y0, W - WALL_R, y1 - y0);

      for (let y = y0; y < y1; y += 16) {
        const shift = (Math.abs(Math.floor(y / 16)) % 2) * 8;
        ctx.fillStyle = biome.wallBrick;
        ctx.fillRect(2 + shift, y + 2, 20, 11);
        ctx.fillRect(WALL_R + 6 + (8 - shift), y + 2, 20, 11);
        if (bIdx === 1 && Math.abs(Math.floor(y / 16)) % 3 === 0) {
          ctx.fillStyle = (Math.floor(this.tick / 14 + y) % 2 === 0) ? '#ffd13b' : '#ff4d5a';
          ctx.fillRect(WALL_L - 8, y + 6, 3, 3);
          ctx.fillRect(WALL_R + 5, y + 6, 3, 3);
        }
      }

      // Crisp wall-kick grip trim rails
      ctx.fillStyle = '#0c1120';
      ctx.fillRect(WALL_L - 2, y0, 2, y1 - y0);
      ctx.fillRect(WALL_R, y0, 2, y1 - y0);
      ctx.fillStyle = biome.wallEdge;
      ctx.fillRect(WALL_L - 4, y0, 2, y1 - y0);
      ctx.fillRect(WALL_R + 2, y0, 2, y1 - y0);
    }

    renderPlatforms(ctx, biome) {
      const yMin = this.camY - 24;
      const yMax = this.camY + H + 24;
      for (const pl of this.platforms) {
        if (pl.broken || pl.y < yMin || pl.y > yMax) continue;
        let dx = 0;
        if (pl.kind === 'crumble' && pl.crumbleTimer > 0) {
          dx = Math.round(Math.sin(this.tick * 1.9) * 1.8);
        }
        const x = Math.round(pl.x) + dx;
        const y = Math.round(pl.y);

        // Drop shadow
        ctx.fillStyle = 'rgba(6, 10, 20, 0.45)';
        ctx.fillRect(x + 2, y + 3, pl.w, pl.h);

        if (pl.kind === 'milestone') {
          ctx.fillStyle = '#182442'; ctx.fillRect(x, y, pl.w, pl.h);
          ctx.fillStyle = '#d92128'; ctx.fillRect(x, y, pl.w, 3);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(x, y + 3, pl.w, 2);
          ctx.strokeStyle = '#0c1120'; ctx.strokeRect(x + 0.5, y + 0.5, pl.w - 1, pl.h - 1);
          if (pl.floor > 0) {
            ctx.fillStyle = '#0c1528';
            ctx.fillRect(W / 2 - 34, y - 10, 68, 10);
            ctx.strokeStyle = '#ffd13b';
            ctx.strokeRect(W / 2 - 33.5, y - 9.5, 67, 9);
            Font.draw(ctx, `FLOOR ${pl.floor}`, W / 2, y - 8, '#ffd13b', 1, 'center');
          }
        } else if (pl.kind === 'crumble') {
          ctx.fillStyle = '#b56728'; ctx.fillRect(x, y, pl.w, pl.h);
          ctx.fillStyle = '#f5d4b0'; ctx.fillRect(x, y, pl.w, 3);
          ctx.fillStyle = '#5e3112';
          for (let cx = x + 10; cx < x + pl.w - 8; cx += 14) ctx.fillRect(cx, y + 2, 2, 5);
          ctx.strokeStyle = '#0c1120'; ctx.strokeRect(x + 0.5, y + 0.5, pl.w - 1, pl.h - 1);
        } else if (pl.kind === 'ice') {
          ctx.fillStyle = '#38a9e0'; ctx.fillRect(x, y, pl.w, pl.h);
          ctx.fillStyle = '#d9f7ff'; ctx.fillRect(x, y, pl.w, 3);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 6, y + 1, Math.min(18, pl.w - 12), 1);
          ctx.strokeStyle = '#0d2b45'; ctx.strokeRect(x + 0.5, y + 0.5, pl.w - 1, pl.h - 1);
        } else if (pl.kind === 'conveyor') {
          ctx.fillStyle = '#3b4969'; ctx.fillRect(x, y, pl.w, pl.h);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(x, y, pl.w, 2);
          const dir = pl.vx > 0 ? 1 : -1;
          const step = ((this.tick * 1.4 * dir) % 10 + 10) % 10;
          ctx.fillStyle = '#6be6ff';
          for (let cx = x + 2 + step; cx < x + pl.w - 4; cx += 10) {
            ctx.fillRect(Math.round(cx), y + 3, 4, 3);
          }
          ctx.strokeStyle = '#0c1120'; ctx.strokeRect(x + 0.5, y + 0.5, pl.w - 1, pl.h - 1);
        } else if (pl.kind === 'moving') {
          ctx.fillStyle = '#c41822'; ctx.fillRect(x, y, pl.w, pl.h);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(x, y, pl.w, 3);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 3, y + 4, 4, 2); ctx.fillRect(x + pl.w - 7, y + 4, 4, 2);
          ctx.strokeStyle = '#0c1120'; ctx.strokeRect(x + 0.5, y + 0.5, pl.w - 1, pl.h - 1);
        } else {
          ctx.fillStyle = biome.ledgeMain; ctx.fillRect(x, y, pl.w, pl.h);
          ctx.fillStyle = biome.ledgeTop; ctx.fillRect(x, y, pl.w, 3);
          ctx.strokeStyle = '#0c1120'; ctx.strokeRect(x + 0.5, y + 0.5, pl.w - 1, pl.h - 1);
        }

        // Bouncy Holiday Wreath Spring Pad!
        if (pl.spring) {
          const sxp = x + pl.springX;
          const stretch = Math.round(pl.springAnim * 5);
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(sxp - 6, y - 3 - stretch, 12, 3 + stretch);
          ctx.fillStyle = '#1fa845';
          ctx.fillRect(sxp - 9, y - 6 - stretch, 18, 4);
          ctx.fillStyle = '#ff4d5a';
          ctx.fillRect(sxp - 2, y - 7 - stretch, 4, 3);
          ctx.strokeStyle = '#0c1120';
          ctx.strokeRect(sxp - 8.5, y - 5.5 - stretch, 17, 3);
        }
      }
    }

    renderItems(ctx) {
      const yMin = this.camY - 24;
      const yMax = this.camY + H + 24;
      for (const it of this.items) {
        if (it.taken || it.y < yMin || it.y > yMax) continue;
        const by = Math.round(it.y + Math.sin(it.bob) * 2.5);
        const bx = Math.round(it.x);
        if (it.kind === 'cocoa') {
          CoreSprites.drawSprite(ctx, this.common.cocoa, bx - 6, by - 4, true, 1);
        } else if (this.bank.ent[it.kind]) {
          const sp = this.bank.ent[it.kind];
          if (it.kind === 'jetpack' || it.kind === 'boots' || it.kind === 'magnet') {
            ctx.fillStyle = 'rgba(255, 232, 102, 0.24)';
            ctx.beginPath(); ctx.arc(bx, by, 8 + Math.sin(it.bob * 1.5) * 1.5, 0, Math.PI * 2); ctx.fill();
          }
          CoreSprites.drawSprite(ctx, sp, bx - sp.w / 2, by - sp.h / 2, true, 1);
        }
      }
    }

    renderEnemies(ctx) {
      const yMin = this.camY - 24;
      const yMax = this.camY + H + 24;
      const frame = Math.floor(this.tick / 10) % 2;
      for (const e of this.enemies) {
        if (!e.alive || e.y < yMin || e.y > yMax) continue;
        const frames = this.bank.ent[e.kind];
        if (!frames) continue;
        const sp = frames[frame % frames.length];
        CoreSprites.drawSprite(ctx, sp, e.x - sp.w / 2, e.y - sp.h / 2, e.vx >= 0, 1);
      }
    }

    renderPlayers(ctx) {
      for (const p of this.players) {
        if (!p.alive) continue;
        if (p.invuln > 0 && Math.floor(this.tick / 4) % 2 === 1 && !p.bubbled) continue;
        const set = p.isElf ? this.bank.elf : this.bank.santa;

        if (p.bubbled) {
          ctx.fillStyle = 'rgba(107, 230, 255, 0.28)';
          ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#6be6ff'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
          CoreSprites.drawSprite(ctx, set.jump, p.x - 8, p.y - 8, p.facingRight, 1);
          continue;
        }

        // Active power-up auras!
        if (p.shield) {
          ctx.strokeStyle = '#ff9f43';
          ctx.beginPath(); ctx.arc(p.x, p.y, 10 + Math.sin(this.tick * 0.2) * 1.2, 0, Math.PI * 2); ctx.stroke();
        }
        if (p.magnetTimer > 0) {
          ctx.strokeStyle = 'rgba(107, 230, 255, 0.55)';
          ctx.beginPath(); ctx.arc(p.x, p.y, 13 + (this.tick % 12), 0, Math.PI * 2); ctx.stroke();
        }
        if (p.stompActive) {
          ctx.fillStyle = 'rgba(107, 230, 255, 0.45)';
          ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 12), 10, 6);
        }

        let sp = set.idle;
        let faceRight = p.facingRight;
        if (p.spinTimer > 0) sp = set.spin;
        else if (p.wallSide !== 0 && !p.grounded) { sp = set.wall; faceRight = p.wallSide > 0; }
        else if (!p.grounded) sp = set.jump;
        else if (Math.abs(p.vx) > 16) sp = (Math.floor(p.animTime * 12) % 2 === 0) ? set.run1 : set.run2;

        if (p.spinTimer > 0) {
          ctx.save();
          ctx.translate(Math.round(p.x), Math.round(p.y));
          ctx.rotate(p.spinAngle * (faceRight ? 1 : -1));
          const img = faceRight ? sp.right : sp.left;
          ctx.drawImage(img, -sp.w / 2, -sp.h / 2);
          ctx.restore();
        } else {
          CoreSprites.drawSprite(ctx, sp, p.x - sp.w / 2, p.y - sp.h / 2, faceRight, 1);
        }

        // Jetpack backpack graphic when soaring!
        if (p.jetpackTimer > 0) {
          const jx = p.x + (p.facingRight ? -9 : 3);
          CoreSprites.drawSprite(ctx, this.bank.ent.jetpack, jx, p.y - 4, true, 1);
        }
      }
    }

    renderParticlesAndPopups(ctx) {
      for (const pt of this.particles) {
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.sz, pt.sz);
      }
      for (const pop of this.popups) {
        Font.draw(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, 1, 'center', '#080e1c');
      }
    }

    renderBlizzardDanger(ctx) {
      const g = ctx.createLinearGradient(0, H - 22, 0, H);
      g.addColorStop(0, 'rgba(107, 230, 255, 0)');
      g.addColorStop(1, 'rgba(180, 240, 255, 0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(WALL_L, H - 22, SHAFT_W, 22);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      for (let x = WALL_L; x < WALL_R; x += 14) {
        const wy = H - 5 - Math.abs(Math.sin(x * 0.08 + this.tick * 0.14)) * 6;
        ctx.fillRect(x, Math.round(wy), 8, 5);
      }
    }

    renderHUD(ctx, biome) {
      const p1 = this.players[0];

      // Left vertical Altitude Thermometer inside the left tower wall!
      const nextBiome = BIOMES[Math.min(BIOMES.length - 1, this.currentBiomeIdx + 1)];
      const prevMin = biome.minFloor;
      const nextMin = nextBiome === biome ? prevMin + 60 : nextBiome.minFloor;
      const prog = clamp((this.maxFloor - prevMin) / Math.max(1, nextMin - prevMin), 0, 1);
      ctx.fillStyle = 'rgba(8, 13, 26, 0.85)';
      ctx.fillRect(8, 56, 18, 160);
      ctx.strokeStyle = biome.accent;
      ctx.strokeRect(8.5, 56.5, 17, 159);
      const fillH = Math.round(152 * prog);
      ctx.fillStyle = biome.accent;
      ctx.fillRect(11, 212 - fillH, 12, fillH);
      Font.draw(ctx, 'UP', 17, 46, '#ffffff', 1, 'center', '#080e1c');
      Font.draw(ctx, `${this.maxFloor}F`, 17, 222, '#ffd13b', 1, 'center', '#080e1c');

      // Top-left Score & Hearts panel
      ctx.fillStyle = 'rgba(8, 13, 26, 0.84)'; ctx.fillRect(6, 6, 172, 34);
      ctx.strokeStyle = '#3c5488'; ctx.strokeRect(6.5, 6.5, 171, 33);
      Font.draw(ctx, `SCORE ${String(this.score).padStart(6, '0')}`, 12, 10, '#ffd13b', 1, 'left');
      if (p1) {
        for (let h = 0; h < p1.maxHearts; h++) {
          const spr = h < p1.hearts ? this.common.heart : this.common.heartEmpty;
          const img = spr && (spr.right || spr);
          if (img) ctx.drawImage(img, 12 + h * 11, 23);
        }
        const tags = [];
        if (p1.jetpackTimer > 0) tags.push('JET!');
        if (p1.bootsTimer > 0) tags.push('BOOTS');
        if (p1.shield) tags.push('COCOA');
        if (p1.magnetTimer > 0) tags.push('MAG');
        if (tags.length) Font.draw(ctx, tags.slice(0, 2).join(' '), 50, 24, '#6be6ff', 1, 'left');
        else Font.draw(ctx, `BEST ${this.bestFloor}F`, 50, 24, '#9cb2db', 1, 'left');
      }

      // Top-right Floor & Biome panel
      ctx.fillStyle = 'rgba(8, 13, 26, 0.84)'; ctx.fillRect(W - 154, 6, 148, 34);
      ctx.strokeStyle = biome.accent; ctx.strokeRect(W - 153.5, 6.5, 147, 33);
      Font.draw(ctx, `FLOOR ${this.maxFloor}`, W - 12, 10, '#3dff72', 1, 'right');
      Font.draw(ctx, biome.name, W - 12, 24, biome.accent, 1, 'right');

      // 2P Elf mini hearts pill when P2 is active
      if (this.players.length >= 2) {
        const p2 = this.players[1];
        ctx.fillStyle = 'rgba(8, 13, 26, 0.82)'; ctx.fillRect(W - 64, 43, 58, 13);
        ctx.strokeStyle = '#3dff72'; ctx.strokeRect(W - 63.5, 43.5, 57, 12);
        Font.draw(ctx, 'P2', W - 60, 46, '#3dff72', 1, 'left');
        for (let h = 0; h < p2.maxHearts; h++) {
          const spr = h < p2.hearts ? this.common.heart : this.common.heartEmpty;
          const img = spr && (spr.right || spr);
          if (img) ctx.drawImage(img, W - 44 + h * 11, 46);
        }
      }

      // Center Combo Bar!
      if (this.combo >= 2 && this.state === 'playing') {
        ctx.fillStyle = 'rgba(8, 13, 26, 0.86)'; ctx.fillRect(W / 2 - 48, 6, 96, 22);
        ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(W / 2 - 47.5, 6.5, 95, 21);
        Font.draw(ctx, `${this.combo}X COMBO!`, W / 2, 10, '#ffd13b', 1, 'center');
        ctx.fillStyle = '#1f2d4d'; ctx.fillRect(W / 2 - 42, 21, 84, 4);
        ctx.fillStyle = '#ff77a8'; ctx.fillRect(W / 2 - 42, 21, Math.round(84 * clamp(this.comboTimer / 3.0, 0, 1)), 4);
      }

      // Biome Unlocked celebratory banner
      if (this.biomeBanner && this.state === 'playing') {
        ctx.fillStyle = 'rgba(6, 10, 22, 0.76)'; ctx.fillRect(WALL_L, 96, SHAFT_W, 52);
        Font.draw(ctx, this.biomeBanner.title, W / 2, 106, this.biomeBanner.color, 2, 'center', '#090d1a');
        Font.draw(ctx, this.biomeBanner.sub, W / 2, 132, '#ffffff', 1, 'center', '#090d1a');
      }
    }

    renderTitle(ctx) {
      ctx.fillStyle = 'rgba(6, 11, 24, 0.84)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38'; ctx.fillRect(36, 18, W - 72, H - 36);
      ctx.strokeStyle = '#6be6ff'; ctx.lineWidth = 2; ctx.strokeRect(37, 19, W - 74, H - 38); ctx.lineWidth = 1;

      Font.draw(ctx, 'TINSEL CLIMB', W / 2, 32, '#ffd13b', 2, 'center', '#7a1219');
      Font.draw(ctx, 'ENDLESS VERTICAL HOLIDAY PLATFORMER - WALL-KICK TO THE STARS!', W / 2, 58, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'CHAIN MULTI-FLOOR LEAPS, BOUNCY WREATHS & PEPPERMINT JETPACKS!', W / 2, 74, '#3dff72', 1, 'center');

      // Animated mini climb preview on title!
      ctx.fillStyle = '#0a1428'; ctx.fillRect(110, 90, 260, 42);
      ctx.strokeStyle = '#3c5488'; ctx.strokeRect(110.5, 90.5, 259, 41);
      ctx.fillStyle = '#7d3a32'; ctx.fillRect(112, 91, 14, 40); ctx.fillRect(354, 91, 14, 40);
      ctx.fillStyle = '#f5f8ff'; ctx.fillRect(142, 120, 56, 5); ctx.fillRect(280, 106, 58, 5);
      const bob = Math.abs(Math.sin(this.tick * 0.08)) * 18;
      CoreSprites.drawSprite(ctx, this.bank.santa.jump, 162, 102 - bob, true, 1);
      CoreSprites.drawSprite(ctx, this.bank.elf.jump, 302, 88 - Math.abs(Math.cos(this.tick * 0.08)) * 12, false, 1);
      Font.draw(ctx, 'WALL-KICK!', 240, 108, '#ffd13b', 1, 'center');

      const drawBtn = (x, y, w, lbl, active) => {
        ctx.fillStyle = active ? '#d92128' : '#1a294d'; ctx.fillRect(x, y, w, 24);
        ctx.strokeStyle = active ? '#ffd13b' : '#4a6496'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 23);
        Font.draw(ctx, lbl, x + w / 2, y + 9, active ? '#ffd13b' : '#b8c9eb', 1, 'center');
      };
      drawBtn(112, 144, 118, '1P SANTA [1]', this.numPlayers === 1);
      drawBtn(250, 144, 118, '2P CO-OP [2]', this.numPlayers === 2);

      Font.draw(ctx,
        this.gamepadActive ? 'MOVE: STICK/DPAD - JUMP/WALL-KICK: A - STOMP: B/DOWN' : 'A/D: MOVE - SPACE/W: JUMP, 2X JUMP & WALL-KICK - S: STOMP DIVE',
        W / 2, 176, '#dceaff', 1, 'center'
      );

      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#157d32'; ctx.fillRect(126, 194, 228, 26);
      ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(126.5, 194.5, 227, 25);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO CLIMB!' : 'CLICK OR ENTER TO START CLIMBING!', W / 2, 204, '#ffffff', 1, 'center');
      Font.draw(ctx, `BEST SCORE ${this.highScore}  *  HIGHEST FLOOR ${this.bestFloor}F`, W / 2, 230, '#ffd13b', 1, 'center');
    }

    renderPause(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 26, 0.8)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38'; ctx.fillRect(62, 62, W - 124, 146);
      ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(62.5, 62.5, W - 125, 145);
      Font.draw(ctx, 'PAUSED', W / 2, 76, '#ffd13b', 2, 'center');
      Font.draw(ctx, 'WALL-KICK OFF SIDE WALLS FOR SUPER FLIP COMBOS!', W / 2, 110, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'STOMP BADDIES FROM ABOVE TO REFRESH YOUR DOUBLE JUMP!', W / 2, 126, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] RESUME - [X] RESTART - [B] TITLE' : '[P/SPACE] RESUME - [R] RESTART - [T] TITLE', W / 2, 158, '#ffffff', 1, 'center');
      Font.draw(ctx, `[M] MUTE - [B] MUSIC - [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, 180, '#ffd13b', 1, 'center');
    }

    renderGameOver(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.86)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111a33'; ctx.fillRect(72, 48, W - 144, 174);
      ctx.strokeStyle = '#ff4d5a'; ctx.strokeRect(72.5, 48.5, W - 145, 173);
      Font.draw(ctx, 'SNOWED UNDER!', W / 2, 64, '#ff4d5a', 2, 'center');
      Font.draw(ctx, `FLOOR ${this.maxFloor}F   SCORE ${this.score}`, W / 2, 102, '#ffd13b', 1, 'center');
      Font.draw(ctx, `BEST FLOOR ${this.bestFloor}F   MAX COMBO ${this.bestCombo}X`, W / 2, 120, '#6be6ff', 1, 'center');
      Font.draw(ctx, `BEST SCORE ${this.highScore}`, W / 2, 138, '#ffffff', 1, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW NORTH POLE RECORD!', W / 2, 154, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] CLIMB AGAIN!' : '[ENTER / CLICK] CLIMB AGAIN!', W / 2, 178, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#ffffff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] TITLE SCREEN' : '[T] TITLE SCREEN', W / 2, 200, '#9cb2db', 1, 'center');
    }
  }

  global.TinselClimbGame = TinselClimbGame;
})(window);
