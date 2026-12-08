(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.RooftopRushSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'rooftop-rush';
  const W = 480;
  const H = 270;
  const HUD_H = 24;
  const SCALE = 3;
  const GRAVITY = 880;
  const MAX_FALL = 360;

  const aabb = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

  class RooftopRushGame {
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
          if (this.state === 'title' && (name === 'jump' || name === 'toss')) {
            Audio.sfx.confirm();
            this.startRun();
          }
        },
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') e.preventDefault();
        Audio.unlock();
        const rect = this.canvas.getBoundingClientRect();
        this.onCanvasClick(((e.clientX - rect.left) / rect.width) * W, ((e.clientY - rect.top) / rect.height) * H);
      });

      this.state = 'title'; // title | playing | paused | gameOver
      this.tick = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      this.numPlayers = 1;
      this.highScore = Storage.getHighScore(GAME_ID, 2500);
      this.bestDist = Storage.getJSON('rooftop_best_dist', 0);
      this.newHighScore = false;

      // Run runtime
      this.scrollSpeed = 132;
      this.distance = 0; // meters
      this.deliveries = 0;
      this.streak = 0;
      this.bestStreak = 0;
      this.score = 0;
      this.worldX = 0;
      this.nextRoofX = 0;

      this.players = [];
      this.roofs = [];
      this.chimneys = [];
      this.hazards = [];
      this.pickups = [];
      this.gifts = [];
      this.particles = [];
      this.popups = [];

      // Parallax background layers
      this.stars = Array.from({ length: 42 }, () => ({
        x: Math.random() * W,
        y: HUD_H + 6 + Math.random() * 110,
        twinkle: Math.random() * 60,
      }));
      this.snowflakes = Array.from({ length: 34 }, (_, i) => ({
        x: Math.random() * W,
        y: HUD_H + Math.random() * (H - HUD_H),
        vx: -18 - Math.random() * 24,
        vy: 14 + Math.random() * 18,
        big: i % 5 === 0,
      }));

      this.seedDemoRoofs();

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
      if (typeof this.onStateChange === 'function') {
        this.onStateChange({ primaryLabel: 'GIFT', primarySub: 'TOSS' });
      }
    }

    returnToTitle() {
      Audio.stopBgm();
      this.state = 'title';
      this.seedDemoRoofs();
      Audio.sfx.select();
      this.notifyUI();
    }

    onKeyJustPressed(code) {
      if (code === 'KeyM') { Audio.toggleMute(); this.notifyUI(); return; }
      if (code === 'KeyB') { Audio.toggleBgm(); this.notifyUI(); return; }
      if (code === 'KeyN') { this.cycleKnitMode(); this.notifyUI(); return; }

      if (this.state === 'title') {
        if (code === 'Escape' && this.shell) { this.shell.goHome(); return; }
        if (code === 'Digit1') { this.numPlayers = 1; Audio.sfx.select(); }
        else if (code === 'Digit2') { this.numPlayers = 2; Audio.sfx.select(); }
        else if (code === 'Tab' || code === 'KeyA' || code === 'KeyD' || code === 'ArrowLeft' || code === 'ArrowRight') {
          this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select();
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyF') {
          Audio.sfx.confirm(); this.startRun();
        }
        return;
      }

      if (this.state === 'playing') {
        if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
        if (this.numPlayers === 1 && (code === 'KeyK' || code === 'KeyL')) this.dropInPlayer2();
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
        if (ly >= 108 && ly <= 136) {
          if (lx >= 110 && lx <= 236) { this.numPlayers = 1; Audio.sfx.select(); return; }
          if (lx >= 244 && lx <= 370) { this.numPlayers = 2; Audio.sfx.select(); return; }
        }
        if (ly >= 190 && ly <= 236 && lx >= 130 && lx <= 350) {
          Audio.sfx.confirm(); this.startRun();
        }
      } else if (this.state === 'paused') {
        if (ly >= 158 && ly <= 182) {
          if (lx < W / 2) { Audio.sfx.confirm(); this.startRun(); }
          else this.returnToTitle();
          return;
        }
        this.togglePause();
      } else if (this.state === 'gameOver') {
        if (ly >= 224) this.returnToTitle();
        else { Audio.sfx.confirm(); this.startRun(); }
      }
    }

    handleGamepadMenus() {
      const [p0] = this.input.padStates;
      if (!p0) return;

      if (this.state === 'title') {
        if (p0.just.left || p0.just.right || p0.just.y || p0.just.view) {
          this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select();
        }
        if (p0.just.a || p0.just.start) { Audio.sfx.confirm(); this.startRun(); return; }
        if (p0.just.b && this.shell) { this.shell.goHome(); return; }
        return;
      }

      if (this.state === 'playing') {
        if (p0.just.start) { this.togglePause(); return; }
        if (p0.just.view) { this.cycleKnitMode(); this.notifyUI(); }
        if (this.numPlayers === 1 && this.input.isPad1Independent('start')) this.dropInPlayer2();
        return;
      }

      if (this.state === 'paused') {
        if (p0.just.a || p0.just.start) this.togglePause();
        else if (p0.just.x) { Audio.sfx.confirm(); this.startRun(); }
        else if (p0.just.b || p0.just.view) this.returnToTitle();
        else if (p0.just.lb) { Audio.toggleBgm(); this.notifyUI(); }
        else if (p0.just.rb) { this.cycleKnitMode(); this.notifyUI(); }
        return;
      }

      if (this.state === 'gameOver') {
        if (p0.just.a || p0.just.start) { Audio.sfx.confirm(); this.startRun(); }
        else if (p0.just.b || p0.just.view) this.returnToTitle();
      }
    }

    readPlayerInput(pIdx) {
      const down = this.input.keysDown;
      const pressed = this.input.keysPressed;
      const td = this.input.touchDown;
      const tp = this.input.touchPressed;
      const solo = this.players.length === 1;

      let jumpHeld = false, jumpJust = false, slideHeld = false, tossJust = false;

      if (pIdx === 0) {
        jumpHeld = down.has('Space') || down.has('KeyW') || !!td.jump || !!td.up || (solo && down.has('ArrowUp'));
        jumpJust = pressed.has('Space') || pressed.has('KeyW') || !!tp.jump || !!tp.up || (solo && pressed.has('ArrowUp'));
        slideHeld = down.has('KeyS') || !!td.slide || !!td.down || (solo && down.has('ArrowDown'));
        tossJust = pressed.has('KeyF') || pressed.has('KeyX') || !!tp.toss || (solo && (pressed.has('Enter') || pressed.has('KeyJ')));
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        jumpHeld = (down.has('ArrowUp') && kbOk('ArrowUp')) || down.has('ShiftRight') || down.has('Slash');
        jumpJust = (pressed.has('ArrowUp') && kbOk('ArrowUp')) || pressed.has('ShiftRight') || pressed.has('Slash');
        slideHeld = down.has('ArrowDown') && kbOk('ArrowDown');
        tossJust = pressed.has('KeyK') || pressed.has('KeyL') || (pressed.has('Enter') && kbOk('Enter')) || pressed.has('Numpad0');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.a || pad.curr.up) jumpHeld = true;
        if (pad.just.a || pad.just.up) jumpJust = true;
        if (pad.curr.b || pad.curr.lb || pad.curr.down) slideHeld = true;
        if (pad.just.x || pad.just.y || pad.just.rb || pad.just.rt) tossJust = true;
      }

      return { jumpHeld, jumpJust, slideHeld, tossJust };
    }

    // ===== PROCEDURAL ROOFTOP GENERATOR =====
    seedDemoRoofs() {
      this.roofs = [
        { x: 0, y: 206, w: 220, color: '#2b2038', roofColor: '#663a28', winStyle: 0 },
        { x: 266, y: 192, w: 240, color: '#242b42', roofColor: '#75412b', winStyle: 1 },
      ];
      this.chimneys = [{ x: 145, roofY: 206, w: 22, h: 18, delivered: false }];
      this.hazards = [];
      this.pickups = [];
    }

    makePlayer(idx) {
      const startY = this.roofs[0] ? this.roofs[0].y - 15 : 190;
      return {
        index: idx,
        isElf: idx === 1,
        label: idx === 0 ? 'P1' : 'P2',
        badgeColor: idx === 0 ? '#ff4d5a' : '#4da6ff',
        x: idx === 0 ? 96 : 62,
        y: startY,
        w: 14,
        h: 15,
        vy: 0,
        onGround: true,
        sliding: false,
        coyote: 0,
        jumpBuffer: 0,
        airJumps: 1,
        tossCd: 0,
        shield: false,
        glideTimer: 0,
        invuln: 1.5,
        hearts: 3,
        maxHearts: 3,
        alive: true,
        animTime: 0,
      };
    }

    startRun() {
      this.state = 'playing';
      this.scrollSpeed = 134;
      this.distance = 0;
      this.deliveries = 0;
      this.streak = 0;
      this.bestStreak = 0;
      this.score = 0;
      this.newHighScore = false;
      this.worldX = 0;

      this.roofs = [
        { x: -20, y: 208, w: 320, color: '#2c2038', roofColor: '#6b3e28', winStyle: 0 },
      ];
      this.chimneys = [
        { x: 220, roofY: 208, w: 22, h: 18, delivered: false },
      ];
      this.hazards = [];
      this.pickups = [
        { type: 'cookie', x: 165, y: 196, w: 8, h: 6, taken: false },
        { type: 'cookie', x: 185, y: 196, w: 8, h: 6, taken: false },
      ];
      this.gifts = [];
      this.particles = [];
      this.popups = [];
      this.nextRoofX = 300;

      while (this.nextRoofX < W + 340) this.spawnNextRoof();

      this.players = [this.makePlayer(0)];
      if (this.numPlayers === 2) this.players.push(this.makePlayer(1));

      Audio.startBgm('jingleArcade');
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2) return;
      this.numPlayers = 2;
      const p2 = this.makePlayer(1);
      p2.y = this.players[0] ? Math.min(180, this.players[0].y - 10) : 170;
      p2.invuln = 2.2;
      this.players.push(p2);
      this.spawnBurst(p2.x + 7, p2.y + 8, '#4da6ff', 14);
      this.addPopup(p2.x + 7, p2.y - 10, 'P2 ELF JOINED!', '#6be6ff');
      Audio.sfx.confirm();
    }

    spawnNextRoof() {
      const difficulty = clamp(this.distance / 750, 0, 1);
      const prev = this.roofs[this.roofs.length - 1];
      const gap = Math.round(44 + Math.random() * (28 + difficulty * 34));
      const x = this.nextRoofX + gap;
      const w = Math.round(150 + Math.random() * 145);
      const deltaY = Math.round((Math.random() - 0.5) * 44);
      const y = clamp(prev.y + deltaY, 152, 226);

      const wallColors = ['#2b2038', '#232c45', '#36232c', '#1e2c3a', '#30253b'];
      const roofColors = ['#6b3e28', '#7d4429', '#573628', '#75382e'];
      const roof = {
        x, y, w,
        color: wallColors[Math.floor(Math.random() * wallColors.length)],
        roofColor: roofColors[Math.floor(Math.random() * roofColors.length)],
        winStyle: Math.floor(Math.random() * 3),
      };
      this.roofs.push(roof);

      // Cookie jump-arc over the gap!
      if (Math.random() < 0.72) {
        const midX = this.nextRoofX + gap / 2;
        const arcY = Math.min(prev.y, y) - 34;
        this.pickups.push(
          { type: 'cookie', x: midX - 16, y: arcY + 7, w: 8, h: 6, taken: false },
          { type: 'cookie', x: midX - 4,  y: arcY,     w: 8, h: 6, taken: false },
          { type: 'cookie', x: midX + 8,  y: arcY + 7, w: 8, h: 6, taken: false }
        );
      }

      // Guaranteed rewarding brick Chimney on almost every house!
      const chimneyX = x + Math.round(w * (0.58 + Math.random() * 0.24));
      this.chimneys.push({ x: chimneyX, roofY: y, w: 22, h: 18, delivered: false });

      // Place readable rooftop hazards cleanly away from roof edge & chimney
      const safeStart = x + 32;
      const safeEnd = chimneyX - 30;
      if (safeEnd - safeStart >= 36) {
        const roll = Math.random();
        if (roll < 0.36) {
          // TV Antenna (hop over!)
          const ax = Math.round(safeStart + Math.random() * (safeEnd - safeStart - 12));
          this.hazards.push({ type: 'antenna', x: ax, y: y - 10, w: 12, h: 10 });
        } else if (roll < 0.68 && safeEnd - safeStart >= 56) {
          // Low Christmas Light Wire (slide under OR jump over!)
          const wx = Math.round(safeStart + Math.random() * (safeEnd - safeStart - 46));
          this.hazards.push({ type: 'wire', x: wx, y: y - 28, w: 42, h: 16 });
        } else if (roll < 0.88 && this.distance > 60) {
          // Flying Holiday Drone (slide under or jump over!)
          const dx = Math.round(safeStart + Math.random() * (safeEnd - safeStart - 12));
          const dy = y - (Math.random() < 0.5 ? 20 : 32);
          this.hazards.push({ type: 'drone', x: dx, y: dy, baseY: dy, w: 12, h: 6, phase: Math.random() * 6 });
        }
      }

      // Special power-ups (Hot Cocoa Shield or Sleigh Glide Bell!)
      const pRoll = Math.random();
      if (pRoll < 0.14) {
        this.pickups.push({ type: 'cocoa', x: x + 28, y: y - 14, w: 12, h: 8, taken: false });
      } else if (pRoll < 0.23 && this.distance > 120) {
        this.pickups.push({ type: 'bell', x: x + Math.round(w * 0.4), y: y - 34, w: 8, h: 7, taken: false });
      }

      this.nextRoofX = x + w;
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
        sf.x += (sf.vx - (this.state === 'playing' ? this.scrollSpeed * 0.25 : 0)) * dt;
        sf.y += sf.vy * dt;
        if (sf.x < -4) sf.x = W + 4;
        if (sf.y > H + 4) { sf.y = HUD_H; sf.x = Math.random() * W; }
      }

      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.state !== 'playing') return;

      // Smooth speed ramp (starts friendly, builds exciting pace!)
      const targetSpeed = Math.min(238, 134 + this.distance * 0.085);
      const anyGlide = this.players.some((p) => p.alive && p.glideTimer > 0);
      this.scrollSpeed = targetSpeed * (anyGlide ? 1.28 : 1);

      const dx = this.scrollSpeed * dt;
      this.worldX += dx;
      this.distance += dx * 0.05;
      this.score += dx * 0.14;
      this.updateBestRecords();

      // Scroll world entities left
      this.nextRoofX -= dx;
      for (const r of this.roofs) r.x -= dx;
      for (const ch of this.chimneys) ch.x -= dx;
      for (const hz of this.hazards) {
        hz.x -= dx;
        if (hz.type === 'drone') {
          hz.phase += dt * 4;
          hz.y = hz.baseY + Math.sin(hz.phase) * 6;
        }
      }
      for (const pk of this.pickups) pk.x -= dx;

      // Keep generating rooftops ahead
      while (this.nextRoofX < W + 340) this.spawnNextRoof();

      // Prune off-screen left entities
      this.roofs = this.roofs.filter((r) => r.x + r.w > -60);
      this.chimneys = this.chimneys.filter((ch) => {
        if (ch.x + ch.w < -20) {
          if (!ch.delivered && this.streak > 0) this.streak = 0; // missed chimney resets streak
          return false;
        }
        return true;
      });
      this.hazards = this.hazards.filter((hz) => hz.x + hz.w > -40);
      this.pickups = this.pickups.filter((pk) => !pk.taken && pk.x + pk.w > -30);

      // Update players
      for (const p of this.players) this.updatePlayer(p, dt);

      // Update tossed presents
      this.updateGifts(dt, dx);

      // Particles & popups
      this.updateParticles(dt);
      this.updatePopups(dt);

      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      const inp = this.readPlayerInput(p.index);
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.tossCd > 0) p.tossCd = Math.max(0, p.tossCd - dt);
      if (p.glideTimer > 0) p.glideTimer = Math.max(0, p.glideTimer - dt);

      if (inp.jumpJust) p.jumpBuffer = 0.12;
      else if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

      if (p.onGround) { p.coyote = 0.1; p.airJumps = 1; }
      else if (p.coyote > 0) p.coyote = Math.max(0, p.coyote - dt);

      // Belly Slide when holding Down/Slide on ground!
      const prevH = p.h;
      p.sliding = p.onGround && inp.slideHeld && p.glideTimer <= 0;
      p.h = p.sliding ? 9 : 15;
      if (p.onGround && prevH !== p.h) p.y += (prevH - p.h);

      if (p.glideTimer > 0) {
        // Sleigh Glide Fever Mode! Float smoothly high over roofs & magnetize cookies!
        const targetY = 122 + Math.sin(this.tick * 0.12) * 8;
        p.y += (targetY - p.y) * Math.min(1, dt * 7);
        p.vy = 0;
        p.onGround = false;
        if (this.tick % 3 === 0) {
          this.particles.push({ x: p.x - 4, y: p.y + 8, vx: -50, vy: (Math.random() - 0.5) * 20, life: 0.35, size: 2, color: '#ffd13b' });
        }
        // Auto-drop bonus gifts if flying right over an undelivered chimney!
        for (const ch of this.chimneys) {
          if (!ch.delivered && Math.abs((p.x + 7) - (ch.x + ch.w / 2)) < 18 && p.tossCd <= 0) {
            this.tossGift(p, true);
          }
        }
      } else {
        // Jump & Double Jump
        if (p.jumpBuffer > 0) {
          if (p.coyote > 0) {
            p.vy = -316;
            p.onGround = false;
            p.coyote = 0;
            p.jumpBuffer = 0;
            Audio.sfx.jump();
            this.spawnBurst(p.x + 7, p.y + p.h, '#f7f8fc', 5);
          } else if (p.airJumps > 0) {
            p.vy = -278;
            p.airJumps--;
            p.jumpBuffer = 0;
            Audio.sfx.doubleJump();
            this.spawnBurst(p.x + 7, p.y + p.h, '#ffd13b', 7);
          }
        }
        if (!inp.jumpHeld && p.vy < -120) p.vy += GRAVITY * 1.1 * dt;

        const prevBot = p.y + p.h;
        p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
        p.y += p.vy * dt;

        // Roof landing
        p.onGround = false;
        if (p.vy >= 0) {
          for (const r of this.roofs) {
            if (p.x + p.w - 2 > r.x && p.x + 2 < r.x + r.w && prevBot <= r.y + 8 && p.y + p.h >= r.y) {
              p.y = r.y - p.h;
              p.vy = 0;
              p.onGround = true;
              break;
            }
          }
        }

        // Fell into rooftop gap!
        if (p.y > H + 12) {
          this.hurtPlayer(p, 'REINDEER RESCUE!', true);
        }
      }

      // Toss Present into Chimney!
      if (inp.tossJust && p.tossCd <= 0) {
        this.tossGift(p, false);
      }

      // Pickups (with magnetic pull during Sleigh Glide!)
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        if (p.glideTimer > 0 && Math.hypot(pk.x - p.x, pk.y - p.y) < 95) {
          pk.x += (p.x - pk.x) * Math.min(1, dt * 10);
          pk.y += (p.y - pk.y) * Math.min(1, dt * 10);
        }
        if (aabb(p, pk)) {
          pk.taken = true;
          Audio.sfx.pickup();
          this.spawnBurst(pk.x + 4, pk.y + 3, '#ffd13b', 7);
          if (pk.type === 'cookie') {
            this.score += 100;
            this.addPopup(pk.x, pk.y - 6, '+100', '#ffd13b');
          } else if (pk.type === 'cocoa') {
            p.shield = true;
            this.score += 200;
            this.addPopup(p.x + 7, p.y - 10, 'COCOA SHIELD!', '#ff9f43');
          } else if (pk.type === 'bell') {
            p.glideTimer = 6.0;
            this.score += 300;
            Audio.sfx.unlock();
            this.input.rumble(p.index, 120, 0.5, 0.45);
            this.addPopup(p.x + 7, p.y - 12, 'SLEIGH GLIDE!', '#6be6ff');
          }
          this.updateBestRecords();
        }
      }

      // Hazard collisions (forgiving trimmed hitboxes!)
      if (p.invuln <= 0 && p.glideTimer <= 0) {
        const pBox = { x: p.x + 2, y: p.y + 2, w: p.w - 4, h: p.h - 3 };
        for (const hz of this.hazards) {
          const hBox = hz.type === 'wire'
            ? { x: hz.x + 4, y: hz.y + 2, w: hz.w - 8, h: 10 }
            : { x: hz.x + 2, y: hz.y + 2, w: hz.w - 4, h: hz.h - 2 };
          if (aabb(pBox, hBox)) {
            this.hurtPlayer(p, hz.type === 'wire' ? 'TANGLED!' : 'OUCH!', false);
            break;
          }
        }
      }
    }

    tossGift(p, autoDrop) {
      p.tossCd = 0.22;
      Audio.sfx.toss();
      this.gifts.push({
        owner: p.index,
        x: p.x + p.w - 2,
        y: p.y + 2,
        vx: autoDrop ? 20 : 120,
        vy: autoDrop ? 40 : -115,
        w: 10,
        h: 6,
        life: 1.8,
      });
    }

    updateGifts(dt, scrollDx) {
      for (let i = this.gifts.length - 1; i >= 0; i--) {
        const g = this.gifts[i];
        g.life -= dt;
        g.vy += 640 * dt;
        g.x += g.vx * dt - scrollDx * 0.2;
        g.y += g.vy * dt;

        // Generous chimney catch zone so tossing feels AWESOME!
        let delivered = false;
        for (const ch of this.chimneys) {
          if (ch.delivered) continue;
          const catchBox = { x: ch.x - 8, y: ch.roofY - ch.h - 10, w: ch.w + 16, h: ch.h + 14 };
          if (aabb(g, catchBox)) {
            ch.delivered = true;
            delivered = true;
            this.deliveries++;
            this.streak++;
            this.bestStreak = Math.max(this.bestStreak, this.streak);
            const mult = Math.min(10, this.streak);
            const pts = 250 * mult;
            this.score += pts;
            this.updateBestRecords();
            Audio.sfx.giftDrop();
            this.input.rumble(g.owner, 65, 0.4, 0.3);
            this.spawnBurst(ch.x + ch.w / 2, ch.roofY - ch.h, '#ffd13b', 14);
            this.addPopup(ch.x + ch.w / 2, ch.roofY - ch.h - 10, mult > 1 ? `${mult}X +${pts}!` : `+${pts} GIFT!`, mult >= 3 ? '#3dff72' : '#ffd13b');
            break;
          }
        }
        if (delivered || g.life <= 0 || g.y > H + 10) this.gifts.splice(i, 1);
      }
    }

    hurtPlayer(p, label, fellInGap) {
      if (p.shield && !fellInGap) {
        p.shield = false;
        p.invuln = 1.6;
        Audio.sfx.ballBounce();
        this.spawnBurst(p.x + 7, p.y + 7, '#ff9f43', 12);
        this.addPopup(p.x + 7, p.y - 10, 'SHIELD SAVED!', '#ff9f43');
        return;
      }
      p.hearts--;
      this.streak = 0;
      Audio.sfx.hurt();
      this.triggerShake(0.24, 4);
      this.input.rumble(p.index, 140, 0.7, 0.65);

      if (p.hearts <= 0) {
        p.alive = false;
        this.spawnBurst(p.x + 7, Math.min(H - 12, p.y), '#ff4d5a', 16);
        this.addPopup(p.x + 7, Math.min(H - 28, p.y - 10), `${p.label} DOWN!`, '#ff4d5a');
      } else {
        p.invuln = 2.0;
        if (fellInGap) {
          // Rudolph airlift safely onto nearest/next roof!
          const nextRoof = this.roofs.find((r) => r.x + r.w > p.x + 24) || this.roofs[0];
          p.y = (nextRoof ? nextRoof.y : 170) - 42;
          p.vy = -120;
        } else {
          p.vy = -180;
        }
        this.addPopup(p.x + 7, Math.min(H - 24, p.y - 10), label, '#ff5c5c');
      }
    }

    updateBestRecords() {
      if (Storage.setHighScore(GAME_ID, this.score)) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      const distInt = Math.floor(this.distance);
      if (distInt > this.bestDist) {
        this.bestDist = distInt;
        Storage.setJSON('rooftop_best_dist', distInt);
      }
      const stars = (this.deliveries >= 30 || distInt >= 1200) ? 3
        : (this.deliveries >= 15 || distInt >= 600) ? 2
        : (this.deliveries >= 5 || distInt >= 250) ? 1 : 0;
      if (stars > 0) Storage.setStars(GAME_ID, stars);
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }
    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4, s = 25 + Math.random() * 75;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 22, life: 0.34 + Math.random() * 0.25, size: Math.random() < 0.4 ? 3 : 2, color });
      }
    }
    addPopup(x, y, text, color = '#ffd13b') { this.popups.push({ x: clamp(x, 42, W - 42), y: clamp(y, HUD_H + 10, H - 14), text, color, life: 0.9 }); }
    updateParticles(dt) { for (let i = this.particles.length - 1; i >= 0; i--) { const pt = this.particles[i]; pt.life -= dt; pt.vy += 190 * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; if (pt.life <= 0) this.particles.splice(i, 1); } }
    updatePopups(dt) { for (let i = this.popups.length - 1; i >= 0; i--) { const pop = this.popups[i]; pop.life -= dt; pop.y -= 18 * dt; if (pop.life <= 0) this.popups.splice(i, 1); } }

    // ===== RENDERING =====
    render() {
      const ctx = this.bctx;
      ctx.imageSmoothingEnabled = false;
      this.renderSkyAndParallax(ctx);
      this.renderWorld(ctx);

      if (this.state === 'title') this.renderTitleOverlay(ctx);
      else if (this.state === 'paused') this.renderPauseOverlay(ctx);
      else if (this.state === 'gameOver') this.renderGameOverOverlay(ctx);
      else this.renderHUD(ctx);

      CoreSprites.present(this.ctx, this.buf, this.knitMode, SCALE);
    }

    renderSkyAndParallax(ctx) {
      ctx.fillStyle = '#0b1326';
      ctx.fillRect(0, 0, W, H);

      // Subtle knitted snowflake band across high sky
      const bandScroll = Math.floor((this.worldX * 0.12) % 48);
      for (let sx = -bandScroll; sx < W + 48; sx += 48) {
        CoreSprites.drawSnowflake(ctx, sx, 44, 6, 'rgba(65, 98, 156, 0.22)');
      }

      // Twinkling pixel stars
      for (const st of this.stars) {
        const bright = Math.sin(this.tick * 0.08 + st.twinkle) > 0.2;
        ctx.fillStyle = bright ? '#f7f8fc' : '#536d9e';
        ctx.fillRect(Math.round(st.x), Math.round(st.y), 1, 1);
      }

      // Cozy full moon
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath(); ctx.arc(414, 58, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0b1326';
      ctx.beginPath(); ctx.arc(421, 54, 13, 0, Math.PI * 2); ctx.fill();

      // Distant snowy pine silhouette parallax
      const hillScroll = Math.floor((this.worldX * 0.22) % 64);
      ctx.fillStyle = '#13203d';
      for (let hx = -hillScroll - 64; hx < W + 64; hx += 64) {
        ctx.beginPath();
        ctx.moveTo(hx, H);
        ctx.lineTo(hx + 32, 168);
        ctx.lineTo(hx + 64, H);
        ctx.closePath();
        ctx.fill();
      }
    }

    renderWorld(ctx) {
      ctx.save();
      if (this.shakeTimer > 0) {
        ctx.translate(Math.round((Math.random() - 0.5) * 2 * this.shakeMag), Math.round((Math.random() - 0.5) * 2 * this.shakeMag));
      }

      // Rooftops & glowing neighborhood houses
      for (const r of this.roofs) {
        const rx = Math.round(r.x), ry = Math.round(r.y), rw = Math.round(r.w);
        ctx.fillStyle = r.color;
        ctx.fillRect(rx, ry + 6, rw, H - ry);

        // Warm lit windows on house facade
        for (let wx = rx + 14; wx < rx + rw - 18; wx += 28) {
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(wx, ry + 18, 12, 14);
          ctx.fillStyle = '#5c3c24';
          ctx.fillRect(wx + 5, ry + 18, 2, 14);
          ctx.fillRect(wx, ry + 24, 12, 2);
        }

        // Wood roof trim + crisp snow blanket along top edge
        ctx.fillStyle = r.roofColor;
        ctx.fillRect(rx - 3, ry + 2, rw + 6, 6);
        ctx.fillStyle = '#f7f8fc';
        ctx.fillRect(rx - 4, ry, rw + 8, 4);
        ctx.fillStyle = '#cfd7e6';
        ctx.fillRect(rx - 3, ry + 3, rw + 6, 1);
      }

      // Brick Chimneys
      for (const ch of this.chimneys) {
        GameSprites.drawChimney(ctx, ch.x, ch.roofY, ch.w, ch.h, ch.delivered, this.tick);
      }

      // Rooftop Hazards
      for (const hz of this.hazards) {
        if (hz.type === 'antenna') CoreSprites.drawSprite(ctx, this.baked.antenna, hz.x, hz.y, true, 1);
        else if (hz.type === 'wire') GameSprites.drawWireHazard(ctx, hz.x, hz.y, hz.w, this.tick);
        else if (hz.type === 'drone') CoreSprites.drawSprite(ctx, this.baked.drone[Math.floor(this.tick / 5) % 2], hz.x, hz.y, true, 1);
      }

      // Pickups
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const bob = Math.sin(this.tick * 0.14 + pk.x * 0.05) * 1.5;
        CoreSprites.drawSprite(ctx, this.baked[pk.type], pk.x, pk.y + bob, true, 1);
      }

      // Tossed Gifts
      for (const g of this.gifts) {
        CoreSprites.drawSprite(ctx, this.baked.gift, g.x, g.y, true, 1);
      }

      // Players
      for (const p of this.players) {
        if (!p.alive || (p.invuln > 0 && Math.floor(this.tick / 4) % 2 === 0)) continue;
        if (p.shield) {
          ctx.strokeStyle = '#ff9f43';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(p.x + 7, p.y + p.h / 2, 11, 0, Math.PI * 2); ctx.stroke();
        }
        if (p.glideTimer > 0) {
          CoreSprites.drawSprite(ctx, this.baked.sleigh, p.x - 6, p.y + 4, true, 1);
          CoreSprites.drawSprite(ctx, p.isElf ? this.baked.elfRun[0] : this.baked.santaRun[0], p.x - 1, p.y - 4, true, 1);
        } else {
          const rf = Math.floor(p.animTime * 12) % 2;
          const sp = p.sliding
            ? (p.isElf ? this.baked.elfSlide : this.baked.santaSlide)
            : (p.isElf ? this.baked.elfRun[rf] : this.baked.santaRun[rf]);
          CoreSprites.drawSprite(ctx, sp, p.x - 1, p.sliding ? p.y - 6 : p.y, true, 1);
        }
        if (this.players.length > 1) {
          Font.draw(ctx, p.label, p.x + 7, p.y - 10, p.badgeColor, 1, 'center', '#0b1326');
        }
      }

      // Particles, popups, snow
      for (const pt of this.particles) { ctx.fillStyle = pt.color; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size); }
      for (const pop of this.popups) Font.draw(ctx, pop.text, pop.x, pop.y, pop.color, 1, 'center', '#0b1326');
      for (const sf of this.snowflakes) {
        ctx.fillStyle = sf.big ? 'rgba(247, 248, 252, 0.55)' : 'rgba(200, 220, 250, 0.35)';
        ctx.fillRect(Math.round(sf.x), Math.round(sf.y), sf.big ? 2 : 1, sf.big ? 2 : 1);
      }

      ctx.restore();
    }

    renderHUD(ctx) {
      ctx.fillStyle = '#090e1a'; ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = '#f7f8fc'; ctx.fillRect(0, HUD_H - 1, W, 1);

      const p1 = this.players[0];
      if (p1) {
        for (let i = 0; i < p1.maxHearts; i++) {
          CoreSprites.drawSprite(ctx, i < p1.hearts ? this.baked.heart : this.baked.heartEmpty, 6 + i * 10, 8, true, 1);
        }
      }
      Font.draw(ctx, `${Math.floor(this.distance)}M`, 46, 8, '#6be6ff', 1, 'left');
      Font.draw(ctx, `GIFTS:${this.deliveries}`, 106, 8, '#ffd13b', 1, 'left');
      if (this.streak >= 2) {
        Font.draw(ctx, `${Math.min(10, this.streak)}X STREAK!`, W / 2, 8, '#3dff72', 1, 'center');
      } else {
        Font.draw(ctx, 'ROOFTOP RUSH', W / 2, 8, '#f7f8fc', 1, 'center');
      }

      const p2 = this.players[1];
      if (p2) {
        for (let i = 0; i < p2.maxHearts; i++) {
          CoreSprites.drawSprite(ctx, i < p2.hearts ? this.baked.heart : this.baked.heartEmpty, W - 96 + i * 10, 8, true, 1);
        }
      }
      Font.draw(ctx, padScore(this.score), W - 6, 8, '#f7f8fc', 1, 'right');
    }

    renderTitleOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 24, 0.72)'; ctx.fillRect(0, 0, W, H);
      CoreSprites.drawGirder(ctx, 0, 0, W, 7);
      CoreSprites.drawGirder(ctx, 0, H - 7, W, 7);

      const f = Math.floor(this.tick / 10) % 2;
      CoreSprites.drawSprite(ctx, this.baked.santaRun[f], 52, 134, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.elfRun[f], W - 84, 134, false, 2);

      Font.draw(ctx, 'ROOFTOP RUSH', W / 2, 24, '#ffd13b', 3, 'center', '#8a1c1c');
      Font.draw(ctx, 'ENDLESS ROOFTOP PRESENT DELIVERY!', W / 2, 54, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'JUMP GAPS - SLIDE UNDER LIGHTS - DROP GIFTS IN CHIMNEYS!', W / 2, 72, '#f7f8fc', 1, 'center');

      const drawPill = (x, y, w, label, active) => {
        ctx.fillStyle = active ? '#d92128' : '#18233d'; ctx.fillRect(x, y, w, 18);
        ctx.strokeStyle = active ? '#ffd13b' : '#465c8a'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 17);
        Font.draw(ctx, label, x + w / 2, y + 5, active ? '#ffd13b' : '#b7c7e6', 1, 'center');
      };
      drawPill(114, 112, 118, '1P SANTA [1]', this.numPlayers === 1);
      drawPill(248, 112, 118, '2P + ELF [2]', this.numPlayers === 2);

      Font.draw(ctx, `BEST: ${this.bestDist}M   HI-SCORE: ${padScore(this.highScore)}`, W / 2, 154, '#ffd13b', 1, 'center');
      Font.draw(ctx, 'STARS: 5 / 15 / 30 CHIMNEY DELIVERIES!', W / 2, 170, '#9cb2db', 1, 'center');

      ctx.fillStyle = Math.floor(this.tick / 18) % 2 === 0 ? '#1fa845' : '#168034';
      ctx.fillRect(148, 196, 184, 22);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1; ctx.strokeRect(148.5, 196.5, 183, 21);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO RUN!' : 'TAP OR ENTER TO RUN!', W / 2, 204, '#f7f8fc', 1, 'center', '#103b1c');

      Font.draw(ctx, this.gamepadActive ? 'Y: 1P/2P   B: BACK TO CALENDAR' : '1/2: MODE   ESC: CALENDAR', W / 2, 236, '#758cb8', 1, 'center');
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.82)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const bx = 90, by = 60, bw = 300, bh = 148;
      ctx.fillStyle = '#11192e'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'PAUSED', W / 2, by + 16, '#ffd13b', 2, 'center');
      Font.draw(ctx, `DISTANCE: ${Math.floor(this.distance)}M   GIFTS: ${this.deliveries}`, W / 2, by + 46, '#6be6ff', 1, 'center');
      if (this.gamepadActive) {
        Font.draw(ctx, '[A / START] RESUME RUN', W / 2, by + 76, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[X] RESTART   [B] TITLE', W / 2, by + 98, '#6be6ff', 1, 'center');
        Font.draw(ctx, `[LB] MUSIC   [RB] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 120, '#ffd13b', 1, 'center');
      } else {
        Font.draw(ctx, '[P / SPACE] RESUME RUN', W / 2, by + 76, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[R] RESTART   [T] TITLE', W / 2, by + 98, '#6be6ff', 1, 'center');
        Font.draw(ctx, `[M] MUTE  [B] MUSIC  [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 120, '#ffd13b', 1, 'center');
      }
    }

    renderGameOverOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.86)'; ctx.fillRect(0, 0, W, H);
      CoreSprites.drawGirder(ctx, 0, 12, W, 8);
      CoreSprites.drawGirder(ctx, 0, H - 20, W, 8);

      Font.draw(ctx, 'RUN COMPLETE!', W / 2, 36, '#ffd13b', 3, 'center', '#8a1c1c');
      Font.draw(ctx, `DISTANCE: ${Math.floor(this.distance)}M   BEST: ${this.bestDist}M`, W / 2, 82, '#6be6ff', 1, 'center');
      Font.draw(ctx, `GIFTS DELIVERED: ${this.deliveries}   MAX STREAK: ${this.bestStreak}X`, W / 2, 100, '#3dff72', 1, 'center');
      Font.draw(ctx, `FINAL SCORE: ${padScore(this.score)}`, W / 2, 124, '#f7f8fc', 2, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 148, '#ffd13b', 1, 'center');

      const stars = Storage.getStars(GAME_ID);
      Font.draw(ctx, `CALENDAR STARS: ${stars >= 1 ? '*' : '-'} ${stars >= 2 ? '*' : '-'} ${stars >= 3 ? '*' : '-'}`, W / 2, 170, '#ffd13b', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] RUN AGAIN!' : '[ENTER / TAP] RUN AGAIN!', W / 2, 198, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#f7f8fc', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] TITLE / MODE' : '[T] TITLE / MODE', W / 2, 222, '#9cb2db', 1, 'center');
    }
  }

  global.RooftopRushGame = RooftopRushGame;
})(window);
