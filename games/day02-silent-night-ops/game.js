(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.SilentNightSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;
  const Levels = global.SilentNightLevels;

  const GAME_ID = 'silent-night-ops';
  const W = 480;
  const H = 270;
  const HUD_H = 24;
  const SCALE = 3;
  const GRAVITY = 720;
  const MAX_FALL = 310;

  const GADGET_ORDER = ['treat', 'emp', 'smoke'];
  const GADGET_META = {
    treat: { label: 'TREAT', key: '1', color: '#ffd13b' },
    emp:   { label: 'EMP',   key: '2', color: '#6be6ff' },
    smoke: { label: 'SMOKE', key: '3', color: '#cfd7e6' },
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const aabb = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

  function pointToSegDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  class SilentNightGame {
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
        onGamepadChange: () => this.notifyUI(),
        onTouchAction: (name) => {
          if (name === 'cycle' && this.players[0]) this.cyclePlayerGadget(this.players[0]);
          if (this.state === 'houseIntro' && (name === 'jump' || name === 'gadget' || name === 'interact')) {
            this.state = 'playing';
          }
        },
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') e.preventDefault();
        Audio.unlock();
        const rect = this.canvas.getBoundingClientRect();
        this.onCanvasClick(((e.clientX - rect.left) / rect.width) * W, ((e.clientY - rect.top) / rect.height) * H);
      });

      this.state = 'title';
      this.tick = 0;
      this.stateTimer = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      this.numPlayers = 1;
      this.selectedHouseIdx = 0;
      this.highScore = Storage.getHighScore(GAME_ID, 5000);
      this.houseStars = Storage.getJSON('silent_night_house_stars', Levels.HOUSES.map(() => 0));
      this.newHighScore = false;

      this.houseIdx = 0;
      this.house = null;
      this.score = 0;
      this.alert = 0;
      this.alertBeepCd = 0;
      this.bustedCount = 0;
      this.tookDamage = false;
      this.cookiesGrabbed = 0;
      this.totalCookies = 0;
      this.lastStars = 0;

      this.players = [];
      this.doors = [];
      this.trees = [];
      this.fuseBoxes = [];
      this.cameras = [];
      this.lasers = [];
      this.dogs = [];
      this.kids = [];
      this.roombas = [];
      this.cats = [];
      this.pickups = [];
      this.treats = [];
      this.smokes = [];
      this.empWaves = [];
      this.noiseRings = [];
      this.particles = [];
      this.popups = [];
      this.snowflakes = Array.from({ length: 36 }, (_, i) => ({
        x: Math.random() * W,
        y: HUD_H + Math.random() * (H - HUD_H),
        vy: 6 + Math.random() * 11,
        phase: Math.random() * Math.PI * 2,
        big: i % 5 === 0,
      }));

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
        const p0 = this.players[0];
        const key = p0 ? GADGET_ORDER[p0.activeGadget] : 'treat';
        this.onStateChange({
          primaryLabel: GADGET_META[key].label,
          primarySub: 'X' + (p0 ? (p0.gadgets[key] || 0) : 3),
        });
      }
    }

    returnToTitle() {
      Audio.stopBgm();
      this.state = 'title';
      Audio.sfx.select();
      this.notifyUI();
    }

    saveHouseStars(idx, stars) {
      if (stars > (this.houseStars[idx] || 0)) {
        this.houseStars[idx] = stars;
        Storage.setJSON('silent_night_house_stars', this.houseStars);
      }
      const cleared = this.houseStars.filter((s) => s > 0).length;
      Storage.setStars(GAME_ID, cleared >= 5 ? 3 : cleared >= 3 ? 2 : cleared >= 1 ? 1 : 0);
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
        else if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyQ') {
          this.selectedHouseIdx = (this.selectedHouseIdx + Levels.HOUSES.length - 1) % Levels.HOUSES.length; Audio.sfx.select();
        } else if (code === 'KeyD' || code === 'ArrowRight' || code === 'KeyE') {
          this.selectedHouseIdx = (this.selectedHouseIdx + 1) % Levels.HOUSES.length; Audio.sfx.select();
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyF') {
          Audio.sfx.confirm(); this.startMission(this.selectedHouseIdx, true);
        }
        return;
      }

      if (this.state === 'houseIntro') {
        if (code === 'Space' || code === 'Enter' || code === 'KeyF') this.state = 'playing';
        return;
      }

      if (this.state === 'playing') {
        if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
        if (this.players[0]) {
          if (code === 'Digit1') { this.players[0].activeGadget = 0; Audio.sfx.select(); this.notifyUI(); }
          else if (code === 'Digit2') { this.players[0].activeGadget = 1; Audio.sfx.select(); this.notifyUI(); }
          else if (code === 'Digit3') { this.players[0].activeGadget = 2; Audio.sfx.select(); this.notifyUI(); }
          else if (code === 'KeyQ' || code === 'Tab') this.cyclePlayerGadget(this.players[0]);
        }
        if (this.players[1] && code === 'KeyL') this.cyclePlayerGadget(this.players[1]);
        return;
      }

      if (this.state === 'paused') {
        if (code === 'KeyP' || code === 'Escape' || code === 'Space' || code === 'Enter') this.togglePause();
        else if (code === 'KeyR') { Audio.sfx.confirm(); this.startMission(this.houseIdx, false); }
        else if (code === 'KeyT') this.returnToTitle();
        return;
      }

      if (this.state === 'houseClear') {
        if (code === 'Enter' || code === 'Space') this.advanceAfterClear();
        return;
      }

      if (this.state === 'busted') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') { Audio.sfx.confirm(); this.startMission(this.houseIdx, false); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
        return;
      }

      if (this.state === 'victory') {
        if (code === 'Enter' || code === 'Space') { Audio.sfx.confirm(); this.startMission(0, true); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
      }
    }

    onCanvasClick(lx, ly) {
      if (this.state === 'title') {
        if (ly >= 92 && ly <= 118) {
          if (lx >= 110 && lx <= 236) { this.numPlayers = 1; Audio.sfx.select(); return; }
          if (lx >= 244 && lx <= 370) { this.numPlayers = 2; Audio.sfx.select(); return; }
        }
        if (ly >= 122 && ly <= 208 && lx >= 64 && lx <= 416) {
          if (lx < 165) { this.selectedHouseIdx = (this.selectedHouseIdx + Levels.HOUSES.length - 1) % Levels.HOUSES.length; Audio.sfx.select(); return; }
          if (lx > 315) { this.selectedHouseIdx = (this.selectedHouseIdx + 1) % Levels.HOUSES.length; Audio.sfx.select(); return; }
        }
        if (ly >= 212 && ly <= 254 && lx >= 130 && lx <= 350) { Audio.sfx.confirm(); this.startMission(this.selectedHouseIdx, true); }
      } else if (this.state === 'houseIntro') {
        this.state = 'playing';
      } else if (this.state === 'playing') {
        if (ly >= 240 && lx >= 8 && lx <= 228 && this.players[0]) {
          const slot = clamp(Math.floor((lx - 10) / 72), 0, 2);
          if (this.players[0].activeGadget === slot) this.usePlayerGadget(this.players[0]);
          else { this.players[0].activeGadget = slot; Audio.sfx.select(); this.notifyUI(); }
        }
      } else if (this.state === 'paused') {
        if (ly >= 158 && ly <= 180) {
          if (lx < W / 2) { Audio.sfx.confirm(); this.startMission(this.houseIdx, false); }
          else this.returnToTitle();
          return;
        }
        if (ly >= 182 && ly <= 206) {
          if (lx < 200) Audio.toggleMute();
          else if (lx < 280) Audio.toggleBgm();
          else this.cycleKnitMode();
          this.notifyUI();
          return;
        }
        this.togglePause();
      } else if (this.state === 'houseClear') {
        this.advanceAfterClear();
      } else if (this.state === 'busted') {
        if (ly >= 218) this.returnToTitle();
        else { Audio.sfx.confirm(); this.startMission(this.houseIdx, false); }
      } else if (this.state === 'victory') {
        if (ly >= 210) this.returnToTitle();
        else { Audio.sfx.confirm(); this.startMission(0, true); }
      }
    }

    handleGamepadMenus() {
      const [p0, p1] = this.input.padStates;
      if (!p0 && !p1) return;

      if (this.state === 'title') {
        if (p0) {
          if (p0.just.left || p0.just.lb) { this.selectedHouseIdx = (this.selectedHouseIdx + Levels.HOUSES.length - 1) % Levels.HOUSES.length; Audio.sfx.select(); }
          else if (p0.just.right || p0.just.rb) { this.selectedHouseIdx = (this.selectedHouseIdx + 1) % Levels.HOUSES.length; Audio.sfx.select(); }
          if (p0.just.y || p0.just.view) { this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select(); }
          if (p0.just.a || p0.just.start) { Audio.sfx.confirm(); this.startMission(this.selectedHouseIdx, true); return; }
          if (p0.just.b && this.shell) { this.shell.goHome(); return; }
        }
        if (this.input.isPad1Independent('start')) { this.numPlayers = 2; Audio.sfx.select(); }
        return;
      }

      if (this.state === 'houseIntro') {
        if (p0 && (p0.just.a || p0.just.x || p0.just.start)) this.state = 'playing';
        return;
      }

      if (this.state === 'playing') {
        if (p0 && p0.just.start) { this.togglePause(); return; }
        if (p0 && p0.just.view) { this.cycleKnitMode(); this.notifyUI(); }
        if (p0 && p0.just.lb && this.players[0]) this.cyclePlayerGadget(this.players[0]);
        if (p1 && p1.just.lb && this.players[1]) this.cyclePlayerGadget(this.players[1]);
        if (this.numPlayers === 1 && this.input.isPad1Independent('start')) this.dropInPlayer2();
        return;
      }

      if (this.state === 'paused') {
        if (p0 && (p0.just.a || p0.just.start)) this.togglePause();
        else if (p0 && p0.just.x) { Audio.sfx.confirm(); this.startMission(this.houseIdx, false); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
        else if (p0 && p0.just.lb) { Audio.toggleBgm(); this.notifyUI(); }
        else if (p0 && p0.just.rb) { this.cycleKnitMode(); this.notifyUI(); }
        return;
      }

      if (this.state === 'houseClear') {
        if (p0 && (p0.just.a || p0.just.start)) this.advanceAfterClear();
        return;
      }

      if (this.state === 'busted') {
        if (p0 && (p0.just.a || p0.just.start)) { Audio.sfx.confirm(); this.startMission(this.houseIdx, false); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
        return;
      }

      if (this.state === 'victory') {
        if (p0 && (p0.just.a || p0.just.start)) { Audio.sfx.confirm(); this.startMission(0, true); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
      }
    }

    readPlayerInput(pIdx) {
      const down = this.input.keysDown;
      const pressed = this.input.keysPressed;
      const td = this.input.touchDown;
      const tp = this.input.touchPressed;
      const solo = this.players.length === 1;

      let left = false, right = false, up = false, downKey = false;
      let jumpJust = false, jumpHeld = false, crouch = false, gadgetJust = false, interactHeld = false, interactJust = false;

      if (pIdx === 0) {
        left = down.has('KeyA') || (solo && down.has('ArrowLeft')) || !!td.left;
        right = down.has('KeyD') || (solo && down.has('ArrowRight')) || !!td.right;
        up = down.has('KeyW') || (solo && down.has('ArrowUp')) || !!td.up;
        downKey = down.has('KeyS') || (solo && down.has('ArrowDown')) || !!td.down;
        crouch = downKey || down.has('KeyC') || down.has('ShiftLeft') || !!td.sneak;
        jumpHeld = down.has('Space') || (solo && down.has('KeyZ')) || !!td.jump;
        jumpJust = pressed.has('Space') || (solo && pressed.has('KeyZ')) || !!tp.jump;
        gadgetJust = pressed.has('KeyF') || pressed.has('KeyX') || (solo && (pressed.has('Enter') || pressed.has('KeyJ'))) || !!tp.gadget;
        interactHeld = up || down.has('KeyE') || !!td.interact;
        interactJust = pressed.has('KeyW') || pressed.has('KeyE') || (solo && pressed.has('ArrowUp')) || !!tp.interact;
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        left = down.has('ArrowLeft') && kbOk('ArrowLeft');
        right = down.has('ArrowRight') && kbOk('ArrowRight');
        up = down.has('ArrowUp') && kbOk('ArrowUp');
        downKey = down.has('ArrowDown') && kbOk('ArrowDown');
        crouch = downKey || down.has('ShiftRight');
        jumpHeld = down.has('Slash') || down.has('Numpad0');
        jumpJust = pressed.has('Slash') || pressed.has('Numpad0');
        gadgetJust = pressed.has('KeyK') || (pressed.has('Enter') && kbOk('Enter'));
        interactHeld = up || down.has('Period');
        interactJust = (pressed.has('ArrowUp') && kbOk('ArrowUp')) || pressed.has('Period');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) left = true;
        if (pad.curr.right) right = true;
        if (pad.curr.up) up = true;
        if (pad.curr.down) downKey = true;
        if (pad.curr.down || pad.curr.b) crouch = true;
        if (pad.curr.a) jumpHeld = true;
        if (pad.just.a) jumpJust = true;
        if (pad.just.x || pad.just.rb || pad.just.rt) gadgetJust = true;
        if (pad.curr.up || pad.curr.y) interactHeld = true;
        if (pad.just.up || pad.just.y) interactJust = true;
      }
      return { left, right, up, down: downKey, crouch, jumpHeld, jumpJust, gadgetJust, interactHeld, interactJust };
    }

    makePlayer(idx, house) {
      const ch = house.chimney;
      return {
        index: idx, isElf: idx === 1, label: idx === 0 ? 'SANTA' : 'ELF',
        badgeColor: idx === 0 ? '#3dff72' : '#6be6ff',
        x: ch.x - 7 + idx * 14, y: house.floors[ch.floor].y - 16, w: 14, h: 16, vx: 0, vy: 0,
        facing: 1, floor: ch.floor, onGround: true, onStairs: false, activeStair: null,
        crouching: false, hidden: false, stuffedTimer: 0, invuln: 1.5,
        hearts: 3, maxHearts: 3, alive: true, animTime: 0,
        activeGadget: 0, gadgets: Object.assign({}, house.gadgets),
        dropProgress: 0, squeakCd: 0, coyote: 0, jumpBuffer: 0,
      };
    }

    startMission(index, resetScore = false) {
      this.houseIdx = index; this.selectedHouseIdx = index;
      this.house = Levels.getHouse(index);
      if (resetScore) { this.score = 0; this.newHighScore = false; }
      this.alert = 0; this.alertBeepCd = 0; this.bustedCount = 0; this.tookDamage = false; this.cookiesGrabbed = 0;

      this.players = [this.makePlayer(0, this.house)];
      if (this.numPlayers === 2) this.players.push(this.makePlayer(1, this.house));

      this.doors = this.house.doors.map((d) => ({ ...d, pushTimer: 0 }));
      this.trees = this.house.trees.map((t, i) => ({ ...t, id: i, delivered: false }));
      this.fuseBoxes = this.house.fuseBoxes.map((fb) => ({ ...fb, disabledTimer: 0 }));
      this.cameras = this.house.cameras.map((c) => ({ ...c, angle: c.dir < 0 ? 2.45 : 0.7, sweepPhase: Math.random() * Math.PI * 2, disabledTimer: 0, spotting: false }));
      this.lasers = this.house.lasers.map((l) => ({ ...l, timer: l.phase || 0, active: true, disabledTimer: 0 }));
      this.dogs = this.house.dogs.map((d) => ({ ...d, y: this.house.floors[d.floor].y - 11, w: 16, h: 11, state: 'patrol', munchTimer: 0, alertIconTimer: 0, animTime: Math.random() * 4 }));
      this.kids = this.house.kids.map((k) => ({ ...k, y: this.house.floors[k.floor].y - 13, w: 14, h: 13, timer: Math.random() * 2, peeking: true, spotting: false, animTime: 0 }));
      this.roombas = this.house.roombas.map((r) => ({ ...r, y: this.house.floors[r.floor].y - 5, w: 14, h: 5, disabledTimer: 0, animTime: 0 }));
      this.cats = this.house.cats.map((c) => ({ ...c, y: this.house.floors[c.floor].ceilY + 12, cooldown: 0, animTime: Math.random() * 4 }));
      this.pickups = this.house.pickups.map((pk) => ({ ...pk, y: this.house.floors[pk.floor].y - 5, w: 12, h: 5, taken: false }));
      this.totalCookies = this.pickups.filter((pk) => pk.type === 'cookie').length;

      this.treats = []; this.smokes = []; this.empWaves = []; this.noiseRings = []; this.particles = []; this.popups = [];
      this.state = 'houseIntro'; this.stateTimer = 1.45;
      Audio.startBgm('stealthSpy');
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2 || !this.house) return;
      this.numPlayers = 2;
      const p2 = this.makePlayer(1, this.house);
      this.players.push(p2);
      this.spawnBurst(p2.x + 7, p2.y + 8, '#6be6ff', 14);
      this.addPopup(p2.x + 7, p2.y - 8, 'ELF JOINED!', '#6be6ff');
      Audio.sfx.confirm();
    }

    cyclePlayerGadget(p) {
      p.activeGadget = (p.activeGadget + 1) % GADGET_ORDER.length;
      Audio.sfx.select();
      const meta = GADGET_META[GADGET_ORDER[p.activeGadget]];
      this.addPopup(p.x + 7, p.y - 8, meta.label, meta.color);
      this.notifyUI();
    }

    usePlayerGadget(p) {
      const key = GADGET_ORDER[p.activeGadget];
      if ((p.gadgets[key] || 0) <= 0) {
        this.addPopup(p.x + 7, p.y - 8, `NO ${GADGET_META[key].label}!`, '#ff6b6b');
        Audio.sfx.creak();
        return;
      }
      p.gadgets[key]--;
      this.notifyUI();

      if (key === 'treat') {
        Audio.sfx.toss();
        this.treats.push({ x: p.x + (p.facing > 0 ? p.w : -8), y: p.y + 4, vx: p.facing * 125, vy: -115, floor: p.floor, landed: false, life: 8.0 });
        this.addPopup(p.x + 7, p.y - 8, 'TREAT!', '#ffd13b');
      } else if (key === 'emp') {
        Audio.sfx.emp(); this.triggerShake(0.18, 3); this.input.rumble(p.index, 110, 0.55, 0.45);
        const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
        this.empWaves.push({ x: cx, y: cy, r: 8, life: 0.4 });
        let hits = 0;
        this.lasers.forEach((l) => { if (pointToSegDist(cx, cy, l.x1, l.y1, l.x2, l.y2) <= 115) { l.disabledTimer = Math.max(l.disabledTimer, 6.0); hits++; } });
        this.cameras.forEach((c) => { if (Math.hypot(c.x - cx, this.house.floors[c.floor].ceilY + 6 - cy) <= 118) { c.disabledTimer = Math.max(c.disabledTimer, 6.0); hits++; } });
        this.roombas.forEach((rm) => { if (Math.hypot(rm.x + 7 - cx, rm.y - cy) <= 118) { rm.disabledTimer = Math.max(rm.disabledTimer, 6.0); hits++; } });
        this.addPopup(cx, cy - 12, hits > 0 ? `EMP ZAPPED ${hits}!` : 'EMP PULSE!', '#6be6ff');
      } else {
        Audio.sfx.smoke();
        this.smokes.push({ x: p.x + p.w / 2, y: this.house.floors[p.floor].y, floor: p.floor, w: 50, h: 34, life: 6.2 });
        this.spawnBurst(p.x + 7, p.y + 8, '#cfd7e6', 14);
        this.addPopup(p.x + 7, p.y - 10, 'SMOKE COVER!', '#cfd7e6');
      }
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
        sf.y += sf.vy * dt; sf.x += Math.sin(this.tick * 0.02 + sf.phase) * 7 * dt;
        if (sf.y > H + 4) { sf.y = HUD_H; sf.x = Math.random() * W; }
      }
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.state === 'houseIntro') { this.stateTimer -= dt; if (this.stateTimer <= 0) this.state = 'playing'; return; }
      if (this.state === 'houseClear') { this.updateParticles(dt); this.updatePopups(dt); return; }
      if (this.state !== 'playing') return;
      if (this.alertBeepCd > 0) this.alertBeepCd = Math.max(0, this.alertBeepCd - dt);

      for (const p of this.players) this.updatePlayer(p, dt);
      this.updateTreats(dt);
      for (let i = this.smokes.length - 1; i >= 0; i--) { this.smokes[i].life -= dt; if (this.smokes[i].life <= 0) this.smokes.splice(i, 1); }
      for (let i = this.empWaves.length - 1; i >= 0; i--) { this.empWaves[i].life -= dt; this.empWaves[i].r += 270 * dt; if (this.empWaves[i].life <= 0) this.empWaves.splice(i, 1); }
      for (let i = this.noiseRings.length - 1; i >= 0; i--) { this.noiseRings[i].life -= dt; this.noiseRings[i].r += 95 * dt; if (this.noiseRings[i].life <= 0) this.noiseRings.splice(i, 1); }

      let anySpotted = false;
      this.updateFuseBoxes(dt);
      if (this.updateCameras(dt)) anySpotted = true;
      this.updateLasers(dt);
      if (this.updateDogs(dt)) anySpotted = true;
      if (this.updateKids(dt)) anySpotted = true;
      this.updateRoombas(dt);
      this.updateCats(dt);
      this.updatePickups();

      if (!anySpotted && this.alert > 0) this.alert = Math.max(0, this.alert - 24 * dt);
      if (this.alert >= 100) this.triggerBusted();
      this.updateParticles(dt);
      this.updatePopups(dt);
    }

    findFloorForY(feetY) {
      let best = 0, bestDiff = Infinity;
      for (let i = 0; i < this.house.floors.length; i++) {
        const d = Math.abs(this.house.floors[i].y - feetY);
        if (d < bestDiff) { bestDiff = d; best = i; }
      }
      return best;
    }

    isDoorBlocking(floorIdx, x1, x2) {
      const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
      for (const d of this.doors) if (!d.open && d.floor === floorIdx && d.x > minX && d.x < maxX) return d.x;
      return null;
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      const inp = this.readPlayerInput(p.index);
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.stuffedTimer > 0) p.stuffedTimer = Math.max(0, p.stuffedTimer - dt);
      if (p.squeakCd > 0) p.squeakCd = Math.max(0, p.squeakCd - dt);
      if (inp.jumpJust) p.jumpBuffer = 0.1; else if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
      if (p.onGround || p.onStairs) p.coyote = 0.08; else if (p.coyote > 0) p.coyote = Math.max(0, p.coyote - dt);

      const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (moveX !== 0) p.facing = moveX;

      const cx = p.x + p.w / 2, feetY = p.y + p.h;
      if (!p.onStairs) {
        let stairHit = null;
        for (const st of this.house.stairs) {
          const topY = this.house.floors[st.topFloor].y, botY = this.house.floors[st.botFloor].y;
          if (cx >= st.x - 8 && cx <= st.x + st.w + 8 && feetY >= topY - 4 && feetY <= botY + 6) {
            const cand = { st, topY, botY, centerX: st.x + st.w / 2 };
            if (!stairHit) stairHit = cand;
            if ((inp.up && feetY > topY + 4) || (inp.down && feetY < botY - 4)) { stairHit = cand; break; }
          }
        }
        if (stairHit) {
          if (inp.up && feetY > stairHit.topY + 4) {
            p.onStairs = true; p.activeStair = stairHit.st; p.onGround = false; p.crouching = false; p.h = 16; p.vy = 0;
          } else if (inp.down && feetY < stairHit.botY - 4) {
            p.onStairs = true; p.activeStair = stairHit.st; p.onGround = false; p.crouching = false; p.h = 16; p.vy = 0; p.y += 2;
          }
        }
      }

      if (p.onStairs) {
        const st = p.activeStair;
        if (!st) {
          p.onStairs = false;
        } else {
          const topY = this.house.floors[st.topFloor].y, botY = this.house.floors[st.botFloor].y;
          const curFeetY = p.y + p.h;
          if (moveX !== 0 && !inp.down && curFeetY <= topY + 4) {
            p.y = topY - p.h; p.floor = st.topFloor; p.onStairs = false; p.activeStair = null; p.onGround = true; p.vy = 0;
          } else if (moveX !== 0 && !inp.up && curFeetY >= botY - 8) {
            p.y = botY - p.h; p.floor = st.botFloor; p.onStairs = false; p.activeStair = null; p.onGround = true; p.vy = 0;
          }
        }
      }

      p.crouching = !p.onStairs && p.onGround && inp.crouch;
      p.h = p.crouching ? 12 : 16;
      if (!p.onStairs && p.onGround) p.y = this.house.floors[p.floor].y - p.h;

      let baseSpeed = p.isElf ? 106 : 92;
      if (p.crouching) baseSpeed *= 0.56;
      if (p.stuffedTimer > 0) baseSpeed *= 0.65;

      if (p.onStairs) {
        const st = p.activeStair;
        const topY = this.house.floors[st.topFloor].y, botY = this.house.floors[st.botFloor].y;
        const centerX = st.x + st.w / 2;
        const railMinX = Math.min(st.x + 2, centerX - p.w / 2);
        const railMaxX = Math.max(st.x + st.w - p.w - 2, centerX - p.w / 2);
        const climbSpd = p.isElf ? 96 : 82;
        p.vy = inp.up ? -climbSpd : inp.down ? climbSpd : 0;
        p.y = clamp(p.y + p.vy * dt, topY - p.h, botY - p.h);

        const prevX = p.x;
        if (inp.up || inp.down) {
          p.x += (centerX - (p.x + p.w / 2)) * Math.min(1, dt * 12);
        } else if (p.x < railMinX || p.x > railMaxX) {
          p.x += (clamp(p.x, railMinX, railMaxX) - p.x) * Math.min(1, dt * 12);
        } else if (moveX !== 0) {
          p.x = clamp(p.x + moveX * baseSpeed * 0.35 * dt, railMinX, railMaxX);
        }
        p.vx = (p.x - prevX) / dt;

        if (p.y + p.h <= topY + 1 && inp.up) {
          p.y = topY - p.h; p.floor = st.topFloor; p.onStairs = false; p.activeStair = null; p.onGround = true; p.vy = 0;
        } else if (p.y + p.h >= botY && inp.down) {
          p.y = botY - p.h; p.floor = st.botFloor; p.onStairs = false; p.activeStair = null; p.onGround = true; p.vy = 0;
        } else if (inp.jumpJust) {
          p.onStairs = false; p.activeStair = null;
          if (p.y + p.h <= topY + 6) {
            p.floor = st.topFloor; p.y = topY - p.h; p.vy = -210;
          } else {
            p.floor = st.botFloor;
            const botCeil = this.house.floors[st.botFloor].ceilY + 2;
            if (p.y < botCeil) { p.y = botCeil; p.vy = 0; }
            else p.vy = -175;
          }
          p.coyote = 0; p.jumpBuffer = 0;
          Audio.sfx.jump();
        } else {
          p.floor = this.findFloorForY(p.y + p.h);
        }
      } else {
        const nextX = clamp(p.x + moveX * baseSpeed * dt, this.house.bounds.left + 2, this.house.bounds.right - p.w - 2);
        let blocked = false;
        for (const d of this.doors) {
          if (!d.open && d.floor === p.floor && ((p.x + p.w <= d.x && nextX + p.w > d.x - 2) || (p.x >= d.x && nextX < d.x + 2))) {
            d.pushTimer += dt;
            if (d.pushTimer >= 0.14) { d.open = true; d.pushTimer = 0; Audio.sfx.door(); this.addPopup(d.x, this.house.floors[d.floor].y - 24, 'DOOR OPEN', '#cfd7e6'); }
            else blocked = true;
          }
        }
        if (!blocked) p.x = nextX;
        p.vx = blocked ? 0 : moveX * baseSpeed;

        if (p.jumpBuffer > 0 && p.coyote > 0) {
          p.vy = p.crouching ? -175 : -215; p.onGround = false; p.coyote = 0; p.jumpBuffer = 0; Audio.sfx.jump();
        }
        const fl = this.house.floors[p.floor];
        p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
        p.y += p.vy * dt;
        if (p.y < fl.ceilY + 2) { p.y = fl.ceilY + 2; if (p.vy < 0) p.vy = 0; }
        if (p.y + p.h >= fl.y) { p.y = fl.y - p.h; p.vy = 0; p.onGround = true; }
        else p.onGround = false;
      }

      let hidden = false;
      if (p.crouching) {
        for (const cv of this.house.covers) if (cv.floor === p.floor && p.x + p.w > cv.x + 2 && p.x < cv.x + cv.w - 2) { hidden = true; break; }
      }
      if (!hidden) {
        for (const sm of this.smokes) if (sm.floor === p.floor && Math.abs((p.x + p.w / 2) - sm.x) <= sm.w * 0.55) { hidden = true; break; }
      }
      if (hidden && !p.hidden) Audio.sfx.hide();
      p.hidden = hidden;

      if (!p.onStairs && p.onGround && !p.crouching && Math.abs(p.vx) > 20 && p.squeakCd <= 0) {
        for (const sq of this.house.squeaks) {
          if (sq.floor === p.floor && p.x + p.w > sq.x && p.x < sq.x + sq.w) {
            p.squeakCd = 0.85;
            this.emitNoise(p.x + p.w / 2, this.house.floors[p.floor].y - 3, p.floor, 15, 'CREAK!');
            Audio.sfx.creak();
            break;
          }
        }
      }
      if (!p.onStairs && p.onGround && p.invuln <= 0) {
        for (const lg of this.house.legos) {
          if (lg.floor === p.floor && p.x + p.w - 3 > lg.x && p.x + 3 < lg.x + lg.w) {
            this.hurtPlayer(p, 'OUCH! LEGO!', 20); Audio.sfx.lego(); p.vy = -140; p.onGround = false; break;
          }
        }
      }
      if (inp.gadgetJust && !p.onStairs) this.usePlayerGadget(p);
      this.handlePlayerInteractions(p, inp, dt);
    }

    handlePlayerInteractions(p, inp, dt) {
      if (p.onStairs) { p.dropProgress = 0; return; }
      let nearTree = null;
      for (const tr of this.trees) {
        if (!tr.delivered && tr.floor === p.floor && Math.abs((p.x + p.w / 2) - tr.x) <= 22) { nearTree = tr; break; }
      }
      if (nearTree && inp.interactHeld) {
        p.dropProgress += dt / 0.35;
        if (p.dropProgress >= 1) {
          nearTree.delivered = true; p.dropProgress = 0;
          this.score += 500;
          if (Storage.setHighScore(GAME_ID, this.score)) { this.highScore = this.score; this.newHighScore = true; }
          Audio.sfx.giftDrop(); this.input.rumble(p.index, 80, 0.4, 0.3);
          this.spawnBurst(nearTree.x, this.house.floors[nearTree.floor].y - 12, '#ffd13b', 16);
          this.addPopup(nearTree.x, this.house.floors[nearTree.floor].y - 36, 'GIFT +500!', '#ffd13b');
          if (this.allGiftsDelivered()) { Audio.sfx.exfilReady(); this.addPopup(W / 2, 54, 'ALL GIFTS DONE! TO CHIMNEY!', '#3dff72'); }
        }
        return;
      } else p.dropProgress = 0;

      if (inp.interactJust) {
        for (const fb of this.fuseBoxes) {
          if (fb.floor === p.floor && fb.disabledTimer <= 0 && Math.abs((p.x + p.w / 2) - (fb.x + 5)) <= 18) {
            fb.disabledTimer = fb.duration; Audio.sfx.fuse(); this.triggerShake(0.14, 2); this.input.rumble(p.index, 85, 0.45, 0.35);
            this.lasers.forEach((l) => { if (fb.targetFloor === 'all' || l.floor === fb.targetFloor) l.disabledTimer = Math.max(l.disabledTimer, fb.duration); });
            this.cameras.forEach((c) => { if (fb.targetFloor === 'all' || c.floor === fb.targetFloor) c.disabledTimer = Math.max(c.disabledTimer, fb.duration); });
            this.score += 200; Storage.setHighScore(GAME_ID, this.score);
            this.spawnBurst(fb.x + 5, this.house.floors[fb.floor].y - 16, '#6be6ff', 14);
            this.addPopup(fb.x + 5, this.house.floors[fb.floor].y - 28, 'POWER CUT!', '#6be6ff');
            return;
          }
        }
        for (const d of this.doors) {
          if (d.floor === p.floor && Math.abs((p.x + p.w / 2) - d.x) <= 16) {
            d.open = !d.open; Audio.sfx.door();
            this.addPopup(d.x, this.house.floors[d.floor].y - 24, d.open ? 'OPEN' : 'SHUT!', '#cfd7e6');
            return;
          }
        }
      }

      if (this.allGiftsDelivered()) {
        const ch = this.house.chimney;
        if (p.floor === ch.floor && Math.abs((p.x + p.w / 2) - ch.x) <= 18) this.completeHouse();
      }
    }

    allGiftsDelivered() { return this.trees.every((t) => t.delivered); }

    emitNoise(x, y, floor, alertBump, label) {
      this.noiseRings.push({ x, y, r: 4, life: 0.45 });
      this.alert = Math.min(100, this.alert + alertBump);
      this.addPopup(x, y - 12, label, '#ffd13b');
      this.dogs.forEach((d) => { if (d.floor === floor && d.state !== 'munch') { d.dir = x >= d.x + d.w / 2 ? 1 : -1; d.alertIconTimer = 1.4; } });
    }

    updateTreats(dt) {
      for (let i = this.treats.length - 1; i >= 0; i--) {
        const tr = this.treats[i]; tr.life -= dt;
        if (tr.life <= 0) { this.treats.splice(i, 1); continue; }
        if (!tr.landed) {
          tr.vy += 440 * dt; tr.x = clamp(tr.x + tr.vx * dt, this.house.bounds.left + 6, this.house.bounds.right - 14); tr.y += tr.vy * dt;
          const fy = this.house.floors[tr.floor].y;
          if (tr.y + 4 >= fy) { tr.y = fy - 4; tr.vx = 0; tr.vy = 0; tr.landed = true; }
        }
      }
    }

    updateFuseBoxes(dt) { for (const fb of this.fuseBoxes) if (fb.disabledTimer > 0) fb.disabledTimer = Math.max(0, fb.disabledTimer - dt); }

    updateCameras(dt) {
      let spotted = false;
      for (const c of this.cameras) {
        c.spotting = false;
        if (c.disabledTimer > 0) { c.disabledTimer = Math.max(0, c.disabledTimer - dt); continue; }
        const fl = this.house.floors[c.floor], camY = fl.ceilY + 6;
        if (c.sweep) { c.sweepPhase += dt * 1.15; c.angle = (c.dir < 0 ? 2.35 : 0.78) + Math.sin(c.sweepPhase) * 0.48; }
        const hitX = c.x + (Math.cos(c.angle) / Math.max(0.25, Math.sin(c.angle))) * (fl.y - camY);
        const cMin = clamp(Math.min(c.x, hitX) - 18, this.house.bounds.left, this.house.bounds.right);
        const cMax = clamp(Math.max(c.x, hitX) + 18, this.house.bounds.left, this.house.bounds.right);
        for (const p of this.players) {
          if (!p.alive || p.hidden || p.invuln > 0 || p.floor !== c.floor) continue;
          const px = p.x + p.w / 2;
          if (px >= cMin && px <= cMax && !this.isDoorBlocking(c.floor, c.x, px)) { c.spotting = true; spotted = true; this.raiseAlert(64 * dt); }
        }
      }
      return spotted;
    }

    updateLasers(dt) {
      for (const l of this.lasers) {
        if (l.disabledTimer > 0) { l.disabledTimer = Math.max(0, l.disabledTimer - dt); l.active = false; continue; }
        if (l.period > 0) { l.timer += dt; l.active = (l.timer % l.period) < l.period * 0.56; } else l.active = true;
        if (!l.active) continue;
        for (const p of this.players) {
          if (!p.alive || p.invuln > 0 || p.floor !== l.floor) continue;
          if (pointToSegDist(p.x + p.w / 2, p.y + p.h / 2, l.x1, l.y1, l.x2, l.y2) < (p.crouching ? 5 : 7)) {
            this.hurtPlayer(p, 'LASER ALARM!', 42); Audio.sfx.alarm();
          }
        }
      }
    }

    updateDogs(dt) {
      let spotted = false;
      for (const d of this.dogs) {
        d.animTime += dt;
        if (d.alertIconTimer > 0) d.alertIconTimer = Math.max(0, d.alertIconTimer - dt);
        if (d.state === 'munch') { d.munchTimer -= dt; if (d.munchTimer <= 0) d.state = 'patrol'; continue; }
        let treat = null;
        for (const tr of this.treats) if (tr.floor === d.floor && tr.landed && !this.isDoorBlocking(d.floor, d.x + 8, tr.x + 4)) { treat = tr; break; }
        if (treat) {
          const diff = treat.x - d.x; d.dir = diff >= 0 ? 1 : -1;
          if (Math.abs(diff) <= 10) {
            d.state = 'munch'; d.munchTimer = 6.5; treat.life = 0; Audio.sfx.munch();
            this.addPopup(d.x + 8, d.y - 8, 'GOOD BOY!', '#ffd13b');
            this.score += 100; Storage.setHighScore(GAME_ID, this.score);
          } else d.x += d.dir * (d.speed * 1.35) * dt;
          continue;
        }
        let sees = false;
        const headX = d.dir > 0 ? d.x + d.w : d.x;
        for (const p of this.players) {
          if (!p.alive || p.hidden || p.invuln > 0 || p.floor !== d.floor) continue;
          const px = p.x + p.w / 2, delta = (px - headX) * d.dir;
          if (delta >= -4 && delta <= 64 && !this.isDoorBlocking(d.floor, headX, px)) {
            sees = true; spotted = true;
            if (d.state !== 'alert') { Audio.sfx.bark(); this.addPopup(d.x + 8, d.y - 10, 'WOOF!', '#ff5c5c'); }
            d.state = 'alert'; d.alertIconTimer = 0.6; this.raiseAlert(62 * dt);
          }
        }
        if (!sees) {
          d.state = 'patrol';
          const nx = d.x + d.dir * d.speed * dt;
          if (this.isDoorBlocking(d.floor, d.x + 8, nx + 8) !== null || nx < d.minX || nx + d.w > d.maxX) d.dir *= -1;
          else d.x = nx;
        }
      }
      return spotted;
    }

    updateKids(dt) {
      let spotted = false;
      for (const k of this.kids) {
        k.animTime += dt; k.timer += dt; k.spotting = false;
        k.peeking = (k.timer % k.peekPeriod) < k.peekPeriod * 0.58;
        if (!k.peeking) continue;
        const sx = k.dir > 0 ? k.x + k.w : k.x;
        for (const p of this.players) {
          if (!p.alive || p.hidden || p.invuln > 0 || p.floor !== k.floor) continue;
          const px = p.x + p.w / 2, delta = (px - sx) * k.dir;
          if (delta >= 0 && delta <= k.range && !this.isDoorBlocking(k.floor, sx, px)) { k.spotting = true; spotted = true; this.raiseAlert(70 * dt); }
        }
      }
      return spotted;
    }

    updateRoombas(dt) {
      for (const rm of this.roombas) {
        rm.animTime += dt;
        if (rm.disabledTimer > 0) { rm.disabledTimer = Math.max(0, rm.disabledTimer - dt); continue; }
        const nx = rm.x + rm.dir * rm.speed * dt;
        if (nx < rm.minX || nx + rm.w > rm.maxX || this.isDoorBlocking(rm.floor, rm.x + 7, nx + 7) !== null) rm.dir *= -1;
        else rm.x = nx;
        for (const p of this.players) {
          if (p.alive && p.invuln <= 0 && p.floor === rm.floor && !p.onStairs && aabb(p, rm)) {
            this.hurtPlayer(p, 'ROOMBA BUMP!', 18); Audio.sfx.creak(); p.vy = -135; p.onGround = false;
          }
        }
      }
    }

    updateCats(dt) {
      for (const cat of this.cats) {
        cat.animTime += dt;
        if (cat.cooldown > 0) { cat.cooldown = Math.max(0, cat.cooldown - dt); continue; }
        for (const p of this.players) {
          if (p.alive && !p.crouching && p.floor === cat.floor && Math.abs((p.x + p.w / 2) - (cat.x + 6)) <= 16 && Math.abs(p.vx) > 25) {
            cat.cooldown = 3.5;
            this.emitNoise(cat.x + 6, this.house.floors[cat.floor].y - 6, cat.floor, 24, 'CRASH! MEOW!');
            Audio.sfx.alarm();
          }
        }
      }
    }

    updatePickups() {
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        for (const p of this.players) {
          if (!p.alive || p.floor !== pk.floor || !aabb(p, pk)) continue;
          pk.taken = true; Audio.sfx.pickup(); this.spawnBurst(pk.x + 6, pk.y, '#ffd13b', 10);
          if (pk.type === 'cookie') {
            this.cookiesGrabbed++; this.score += 250;
            const lowest = GADGET_ORDER.reduce((a, b) => (p.gadgets[a] <= p.gadgets[b] ? a : b));
            p.gadgets[lowest]++; this.addPopup(pk.x + 6, pk.y - 8, `+1 ${GADGET_META[lowest].label}!`, '#ffd13b');
            this.notifyUI();
          } else {
            this.score += 500; p.stuffedTimer = 3.2; this.addPopup(pk.x + 6, pk.y - 8, 'STUFFED! +500', '#ff9f43');
          }
          if (Storage.setHighScore(GAME_ID, this.score)) { this.highScore = this.score; this.newHighScore = true; }
          break;
        }
      }
    }

    raiseAlert(amount) {
      this.alert = Math.min(100, this.alert + amount);
      if (this.alertBeepCd <= 0 && this.alert > 12) { Audio.sfx.alertBlip(); this.alertBeepCd = this.alert > 65 ? 0.16 : 0.3; }
    }

    hurtPlayer(p, label, alertAdd) {
      if (p.invuln > 0) return;
      p.hearts--; this.tookDamage = true; p.invuln = 1.8;
      this.alert = Math.min(100, this.alert + alertAdd);
      this.triggerShake(0.2, 3); this.input.rumble(p.index, 130, 0.65, 0.6);
      this.spawnBurst(p.x + 7, p.y + 8, '#ff4d5a', 12);
      this.addPopup(p.x + 7, p.y - 10, label, '#ff5c5c');
      if (this.players.every((pl) => pl.hearts <= 0)) {
        this.state = 'busted'; Audio.stopBgm(); Audio.sfx.gameOver(); this.notifyUI();
      } else if (p.hearts <= 0) p.alive = false;
    }

    triggerBusted() {
      this.bustedCount++; this.tookDamage = true; this.alert = 0;
      Audio.sfx.alarm(); this.triggerShake(0.32, 5); this.input.rumble(0, 220, 0.8, 0.8);
      this.players.forEach((p, idx) => {
        if (!p.alive) return;
        p.hearts--;
        if (p.hearts <= 0) p.alive = false;
        else {
          const ch = this.house.chimney;
          p.x = ch.x - 7 + idx * 14; p.y = this.house.floors[ch.floor].y - 16; p.floor = ch.floor; p.onStairs = false; p.activeStair = null; p.invuln = 2.0;
        }
      });
      if (this.players.every((p) => !p.alive)) { this.state = 'busted'; Audio.stopBgm(); Audio.sfx.gameOver(); this.notifyUI(); }
      else this.addPopup(W / 2, 64, 'SPOTTED! BACK TO CHIMNEY!', '#ff5c5c');
    }

    completeHouse() {
      this.state = 'houseClear'; Audio.sfx.stageClear(); this.input.rumble(0, 140, 0.4, 0.4);
      const ghost = this.bustedCount === 0;
      const cookie = !this.tookDamage && (this.totalCookies === 0 || this.cookiesGrabbed >= this.totalCookies);
      this.lastStars = 1 + (ghost ? 1 : 0) + (cookie ? 1 : 0);
      this.lastGhostStar = ghost; this.lastCookieStar = cookie;
      this.score += 500 + (ghost ? 500 : 0) + (cookie ? 300 : 0);
      if (Storage.setHighScore(GAME_ID, this.score)) { this.highScore = this.score; this.newHighScore = true; }
      this.saveHouseStars(this.houseIdx, this.lastStars);
      this.spawnBurst(this.house.chimney.x, this.house.floors[this.house.chimney.floor].y - 16, '#3dff72', 26);
      this.notifyUI();
    }

    advanceAfterClear() {
      Audio.sfx.confirm();
      if (this.houseIdx + 1 >= Levels.HOUSES.length) { this.state = 'victory'; Audio.sfx.stageClear(); this.notifyUI(); }
      else this.startMission(this.houseIdx + 1, false);
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }
    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4, s = 24 + Math.random() * 68;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 16, life: 0.32 + Math.random() * 0.25, size: Math.random() < 0.45 ? 3 : 2, color });
      }
    }
    addPopup(x, y, text, color = '#ffd13b') { this.popups.push({ x: clamp(x, 42, W - 42), y: clamp(y, HUD_H + 10, H - 30), text, color, life: 0.95 }); }
    updateParticles(dt) { for (let i = this.particles.length - 1; i >= 0; i--) { const pt = this.particles[i]; pt.life -= dt; pt.vy += 170 * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; if (pt.life <= 0) this.particles.splice(i, 1); } }
    updatePopups(dt) { for (let i = this.popups.length - 1; i >= 0; i--) { const pop = this.popups[i]; pop.life -= dt; pop.y -= 16 * dt; if (pop.life <= 0) this.popups.splice(i, 1); } }

    // ===== RENDERING =====
    render() {
      const ctx = this.bctx;
      ctx.imageSmoothingEnabled = false;
      if (this.state === 'title') this.renderTitleScreen(ctx);
      else if (this.state === 'busted') this.renderBustedScreen(ctx);
      else {
        this.renderHouseScene(ctx);
        if (this.state === 'houseIntro') this.renderIntroOverlay(ctx);
        if (this.state === 'paused') this.renderPauseOverlay(ctx);
        if (this.state === 'houseClear') this.renderHouseClearOverlay(ctx);
        if (this.state === 'victory') this.renderVictoryOverlay(ctx);
      }
      CoreSprites.present(this.ctx, this.buf, this.knitMode, SCALE);
    }

    renderNightSky(ctx) {
      ctx.fillStyle = '#0c1324'; ctx.fillRect(0, 0, W, H);
      for (let sx = 18; sx < W; sx += 44) CoreSprites.drawSnowflake(ctx, sx, 38, 5, 'rgba(52, 82, 138, 0.28)');
      for (const sf of this.snowflakes) {
        ctx.fillStyle = sf.big ? 'rgba(247, 248, 252, 0.55)' : 'rgba(180, 205, 245, 0.35)';
        ctx.fillRect(Math.round(sf.x), Math.round(sf.y), sf.big ? 2 : 1, sf.big ? 2 : 1);
      }
    }

    renderTitleScreen(ctx) {
      this.renderNightSky(ctx);
      CoreSprites.drawGirder(ctx, 0, 0, W, 6);
      CoreSprites.drawGirder(ctx, 0, H - 6, W, 6);
      const frame = Math.floor(this.tick / 16) % 2;
      CoreSprites.drawSprite(ctx, this.baked.santa[frame], 28, 128, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.dog[frame], 410, 140, false, 2);
      CoreSprites.drawSprite(ctx, this.baked.sleigh, 22, 54, true, 2);
      GameSprites.drawTree(ctx, 434, 96, true, this.tick);

      Font.draw(ctx, 'SILENT NIGHT OPS', W / 2, 18, '#3dff72', 3, 'center', '#0c3b1e');
      Font.draw(ctx, 'TACTICAL SANTA STEALTH DELIVERY', W / 2, 44, '#ffd13b', 1, 'center', '#141926');
      Font.draw(ctx, 'DELIVER GIFTS - DODGE DOGS, LASERS & LEGOS!', W / 2, 58, '#cfd7e6', 1, 'center');

      const drawPill = (x, y, w, label, active) => {
        ctx.fillStyle = active ? '#1fa845' : '#18233d'; ctx.fillRect(x, y, w, 17);
        ctx.strokeStyle = active ? '#ffd13b' : '#465c8a'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 16);
        Font.draw(ctx, label, x + w / 2, y + 5, active ? '#ffd13b' : '#b7c7e6', 1, 'center');
      };
      drawPill(114, 94, 118, '1P SANTA [1]', this.numPlayers === 1);
      drawPill(248, 94, 118, '2P + ELF [2]', this.numPlayers === 2);

      const bx = 82, by = 122, bw = 316, bh = 82;
      ctx.fillStyle = '#090f1d'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#f7f8fc'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

      const h = Levels.HOUSES[this.selectedHouseIdx], stars = this.houseStars[this.selectedHouseIdx] || 0;
      Font.draw(ctx, 'SELECT HOUSE MISSION', W / 2, by + 8, '#6be6ff', 1, 'center');
      Font.draw(ctx, `${this.gamepadActive ? '< [LB]' : '< [A]'}  HOUSE 0${h.number}: ${h.name}  ${this.gamepadActive ? '[RB] >' : '[D] >'}`, W / 2, by + 24, '#ffd13b', 1, 'center');
      Font.draw(ctx, h.subtitle, W / 2, by + 39, '#f7f8fc', 1, 'center');
      Font.draw(ctx, `BEST RATING: ${stars >= 1 ? '*' : '-'} ${stars >= 2 ? '*' : '-'} ${stars >= 3 ? '*' : '-'}  (${h.trees.length} GIFTS)`, W / 2, by + 54, stars === 3 ? '#ffd13b' : '#9cb2db', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? 'LB/RB: HOUSE  Y: 1P/2P  B: CALENDAR' : 'A/D: HOUSE   1/2: MODE   CLICK OR ENTER', W / 2, by + 69, '#738bb8', 1, 'center');

      ctx.fillStyle = Math.floor(this.tick / 18) % 2 === 0 ? '#d92128' : '#a8181d';
      ctx.fillRect(146, 214, 188, 22);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1; ctx.strokeRect(146.5, 214.5, 187, 21);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO PLAY' : 'TAP OR ENTER TO PLAY', W / 2, 222, '#f7f8fc', 1, 'center', '#3b090b');
      Font.draw(ctx, `HI-SCORE ${padScore(this.highScore)}`, W / 2, 245, '#ffd13b', 1, 'center');
    }

    renderHouseScene(ctx) {
      this.renderNightSky(ctx);
      ctx.save();
      if (this.shakeTimer > 0) ctx.translate(Math.round((Math.random() - 0.5) * 2 * this.shakeMag), Math.round((Math.random() - 0.5) * 2 * this.shakeMag));
      const h = this.house, b = h.bounds, theme = h.theme || 'cottage';

      // Unique Exterior Sky & Horizon Scenario per House!
      this.renderHouseExterior(ctx, h, theme);

      CoreSprites.drawSprite(ctx, this.baked.sleigh, h.sleighX, b.roofY - 22, true, 1);
      GameSprites.drawChimney(ctx, h.chimney.roofX, b.roofY - 5, this.allGiftsDelivered(), this.tick);
      ctx.fillStyle = theme === 'smarthome' ? '#2c3d59' : theme === 'mansion' ? '#36233b' : '#5c3824';
      ctx.fillRect(b.left - 8, b.roofY - 5, (b.right - b.left) + 16, 7);
      ctx.fillStyle = '#f7f8fc'; ctx.fillRect(b.left - 10, b.roofY - 8, (b.right - b.left) + 20, 4);
      // Festive Roofline Lights (twinkling!)
      const bulbCols = theme === 'smarthome' ? ['#6be6ff', '#f7f8fc', '#3dff72', '#6be6ff'] : ['#ff4d5a', '#ffd13b', '#3dff72', '#6be6ff'];
      const tw = Math.floor(this.tick / 16);
      for (let lx = b.left - 4; lx <= b.right + 4; lx += 16) {
        ctx.fillStyle = bulbCols[(tw + Math.floor(lx / 16)) % 4];
        ctx.fillRect(lx, b.roofY - 2, 2, 2);
      }

      const houseBottom = h.floors[h.floors.length - 1].y;
      ctx.fillStyle = '#1b141a'; ctx.fillRect(b.left - 3, b.roofY, (b.right - b.left) + 6, houseBottom - b.roofY + 5);

      h.floors.forEach((fl, fIdx) => {
        const roomH = fl.y - fl.ceilY;
        ctx.fillStyle = fl.wallColor; ctx.fillRect(b.left, fl.ceilY, b.right - b.left, roomH);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
        for (let wx = b.left + 8; wx < b.right; wx += 14) ctx.fillRect(wx, fl.ceilY, 2, roomH);
        const winX = fIdx % 2 === 0 ? b.left + 135 : b.right - 125, winY = fl.ceilY + 14;
        ctx.fillStyle = '#101c36'; ctx.fillRect(winX, winY, 22, 22);
        ctx.strokeStyle = theme === 'smarthome' ? '#6be6ff' : '#75492a'; ctx.lineWidth = 2; ctx.strokeRect(winX, winY, 22, 22);
        ctx.fillStyle = theme === 'smarthome' ? '#3c5e8a' : '#75492a'; ctx.fillRect(winX + 10, winY, 2, 22); ctx.fillRect(winX, winY + 10, 22, 2);
        // Themed Interior Furnishings & Decor!
        this.renderRoomDecor(ctx, theme, fl, fIdx, b);
        const lampX = (b.left + b.right) / 2;
        ctx.fillStyle = theme === 'smarthome' ? '#6be6ff' : '#ffd13b'; ctx.fillRect(lampX - 5, fl.ceilY + 1, 10, 3);
        ctx.fillStyle = theme === 'smarthome' ? 'rgba(107, 230, 255, 0.07)' : 'rgba(255, 215, 110, 0.08)';
        ctx.fillRect(lampX - 28, fl.ceilY + 4, 56, roomH - 6);
        ctx.fillStyle = fl.trimColor; ctx.fillRect(b.left, fl.y, b.right - b.left, 5);
        ctx.fillStyle = '#9e683b'; ctx.fillRect(b.left, fl.y, b.right - b.left, 1);
      });

      const chFl = h.floors[h.chimney.floor], exfilReady = this.allGiftsDelivered();
      ctx.fillStyle = '#6e231c'; ctx.fillRect(h.chimney.x - 13, chFl.ceilY, 26, chFl.y - chFl.ceilY);
      ctx.fillStyle = exfilReady ? 'rgba(61, 255, 114, 0.25)' : '#1a1114'; ctx.fillRect(h.chimney.x - 9, chFl.y - 24, 18, 24);
      if (exfilReady && Math.floor(this.tick / 12) % 2 === 0) Font.draw(ctx, 'EXFIL!', h.chimney.x, chFl.y - 34, '#3dff72', 1, 'center', '#0c1324');

      for (const st of h.stairs) {
        const topY = h.floors[st.topFloor].y, botY = h.floors[st.botFloor].y;
        ctx.fillStyle = '#3d2414'; ctx.fillRect(st.x, topY, st.w, botY - topY);
        ctx.fillStyle = '#8a5832'; ctx.fillRect(st.x, topY, 2, botY - topY); ctx.fillRect(st.x + st.w - 2, topY, 2, botY - topY);
        for (let sy = topY + 5; sy < botY; sy += 7) { ctx.fillStyle = '#b57845'; ctx.fillRect(st.x + 2, sy, st.w - 4, 2); }
      }

      for (const sq of h.squeaks) {
        const fy = h.floors[sq.floor].y;
        ctx.fillStyle = '#e0a238'; ctx.fillRect(sq.x, fy, sq.w, 3);
        ctx.fillStyle = '#5e3415'; for (let x = sq.x + 4; x < sq.x + sq.w; x += 6) ctx.fillRect(x, fy, 1, 3);
      }
      for (const lg of h.legos) GameSprites.drawLegoPatch(ctx, lg.x, h.floors[lg.floor].y, lg.w);
      for (const fb of this.fuseBoxes) GameSprites.drawFuseBox(ctx, fb.x, h.floors[fb.floor].y - 24, fb.disabledTimer <= 0, this.tick);
      for (const d of this.doors) {
        const fl = h.floors[d.floor];
        if (d.open) { ctx.fillStyle = 'rgba(138, 88, 50, 0.35)'; ctx.fillRect(d.x - 1, fl.ceilY + 6, 3, fl.y - fl.ceilY - 6); }
        else { ctx.fillStyle = '#754624'; ctx.fillRect(d.x - 2, fl.ceilY + 4, 5, fl.y - fl.ceilY - 4); ctx.fillStyle = '#ffd13b'; ctx.fillRect(d.x - 1, fl.y - 11, 2, 2); }
      }
      for (const tr of this.trees) {
        const fl = h.floors[tr.floor];
        GameSprites.drawTree(ctx, tr.x, fl.y, tr.delivered, this.tick);
        if (!tr.delivered) Font.draw(ctx, 'DROP', tr.x, Math.max(fl.ceilY + 2, fl.y - 51), '#ffd13b', 1, 'center', '#141926');
      }
      for (const cv of h.covers) {
        const occ = this.players.some((p) => p.alive && p.hidden && p.floor === cv.floor && p.x + p.w > cv.x && p.x < cv.x + cv.w);
        GameSprites.drawCover(ctx, cv.x, h.floors[cv.floor].y - cv.h, cv.w, cv.h, occ);
      }
      for (const cat of this.cats) {
        ctx.fillStyle = '#75492a'; ctx.fillRect(cat.x - 4, cat.y + 7, 22, 3);
        CoreSprites.drawSprite(ctx, this.baked.cat[Math.floor(cat.animTime * 3) % 2], cat.x, cat.y, true, 1);
      }
      for (const pk of this.pickups) if (!pk.taken) CoreSprites.drawSprite(ctx, this.baked[pk.type], pk.x, pk.y + Math.sin(this.tick * 0.12 + pk.x), true, 1);
      for (const tr of this.treats) CoreSprites.drawSprite(ctx, this.baked.bone, tr.x, tr.y, true, 1);

      this.renderVisionCones(ctx);

      for (const l of this.lasers) {
        ctx.fillStyle = l.disabledTimer > 0 ? '#6be6ff' : '#d92128';
        ctx.fillRect(l.x1 - 2, l.y1 - 2, 4, 4); ctx.fillRect(l.x2 - 2, l.y2 - 2, 4, 4);
        if (l.active) {
          ctx.strokeStyle = 'rgba(255, 50, 50, 0.35)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
          ctx.strokeStyle = '#ff4242'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
        }
      }
      for (const c of this.cameras) GameSprites.drawCamera(ctx, c.x, h.floors[c.floor].ceilY + 5, Math.cos(c.angle) >= 0, c.disabledTimer > 0, c.spotting);
      for (const rm of this.roombas) {
        CoreSprites.drawSprite(ctx, this.baked.roomba[rm.disabledTimer > 0 ? 0 : Math.floor(rm.animTime * 8) % 2], rm.x, rm.y, rm.dir > 0, 1);
        if (rm.disabledTimer > 0 && Math.floor(this.tick / 4) % 2 === 0) { ctx.fillStyle = '#6be6ff'; ctx.fillRect(rm.x + 5, rm.y - 3, 4, 2); }
      }
      for (const d of this.dogs) {
        if (d.state === 'munch') { CoreSprites.drawSprite(ctx, this.baked.dogMunch, d.x, d.y, d.dir > 0, 1); Font.draw(ctx, 'YUM', d.x + 8, d.y - 9, '#ffd13b', 1, 'center'); }
        else {
          CoreSprites.drawSprite(ctx, this.baked.dog[Math.floor(d.animTime * 7) % 2], d.x, d.y, d.dir > 0, 1);
          if (d.state === 'alert') Font.draw(ctx, '!', d.x + 8, d.y - 10, '#ff4242', 1, 'center');
          else if (d.alertIconTimer > 0) Font.draw(ctx, '?', d.x + 8, d.y - 10, '#ffd13b', 1, 'center');
        }
      }
      for (const k of this.kids) {
        if (!k.peeking) { if (Math.floor(this.tick / 20) % 2 === 0) Font.draw(ctx, 'Z', k.x + 7, k.y - 6, '#9cb2db', 1, 'center'); continue; }
        CoreSprites.drawSprite(ctx, this.baked.kid[Math.floor(k.animTime * 4) % 2], k.x, k.y, k.dir > 0, 1);
        if (k.spotting) Font.draw(ctx, '!', k.x + 7, k.y - 10, '#ff4242', 1, 'center');
      }
      for (const p of this.players) this.renderPlayer(ctx, p);
      for (const sm of this.smokes) {
        ctx.fillStyle = `rgba(210, 222, 240, ${clamp(sm.life / 1.2, 0.2, 0.72)})`;
        ctx.beginPath(); ctx.arc(sm.x - 12, sm.y - 12, 13, 0, Math.PI * 2); ctx.arc(sm.x + 12, sm.y - 12, 13, 0, Math.PI * 2); ctx.arc(sm.x, sm.y - 19, 15, 0, Math.PI * 2); ctx.fill();
      }
      for (const w of this.empWaves) { ctx.strokeStyle = `rgba(107, 230, 255, ${clamp(w.life * 2.5, 0, 1)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.stroke(); }
      for (const nr of this.noiseRings) { ctx.strokeStyle = `rgba(255, 209, 59, ${clamp(nr.life * 2, 0, 1)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(nr.x, nr.y, nr.r, 0, Math.PI * 2); ctx.stroke(); }
      for (const pt of this.particles) { ctx.fillStyle = pt.color; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size); }
      for (const pop of this.popups) Font.draw(ctx, pop.text, pop.x, pop.y, pop.color, 1, 'center', '#0c101b');
      ctx.restore();
      this.renderHUD(ctx);
      this.renderGadgetBar(ctx);
    }

    renderHouseExterior(ctx, h, theme) {
      const b = h.bounds;
      if (theme === 'lodge' || theme === 'mansion') {
        // Shimmering Northern Lights (Aurora Borealis!) across the upper night sky
        const wave = this.tick * 0.035;
        ctx.fillStyle = theme === 'lodge' ? 'rgba(61, 255, 140, 0.12)' : 'rgba(107, 230, 255, 0.1)';
        ctx.beginPath();
        ctx.moveTo(0, HUD_H + 8);
        for (let x = 0; x <= W; x += 24) ctx.lineTo(x, HUD_H + 14 + Math.sin(x * 0.025 + wave) * 6);
        ctx.lineTo(W, HUD_H + 34); ctx.lineTo(0, HUD_H + 34); ctx.closePath(); ctx.fill();
      }

      if (theme === 'cottage') {
        // Crescent moon + snowy pines flanking the cottage
        ctx.fillStyle = '#ffe999'; ctx.beginPath(); ctx.arc(426, 44, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0c1324'; ctx.beginPath(); ctx.arc(431, 41, 9, 0, Math.PI * 2); ctx.fill();
        [10, 468].forEach((tx) => {
          ctx.fillStyle = '#124a24';
          ctx.fillRect(tx - 8, 175, 16, 48); ctx.fillRect(tx - 6, 152, 12, 26); ctx.fillRect(tx - 3, 136, 6, 18);
          ctx.fillStyle = 'rgba(247, 248, 252, 0.55)'; ctx.fillRect(tx - 6, 152, 12, 2); ctx.fillRect(tx - 8, 175, 16, 2);
        });
      } else if (theme === 'suburb') {
        // Neighborhood fence & snowy streetlamp on the sides
        ctx.fillStyle = '#202b47';
        ctx.fillRect(0, 194, 24, 46); ctx.fillRect(456, 194, 24, 46);
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(10, 142, 4, 4);
        ctx.fillStyle = '#505c73'; ctx.fillRect(11, 146, 2, 92);
        ctx.fillStyle = 'rgba(255, 209, 59, 0.14)'; ctx.beginPath(); ctx.arc(12, 144, 12, 0, Math.PI * 2); ctx.fill();
      } else if (theme === 'lodge') {
        // Alpine snow peaks behind the cabin!
        ctx.fillStyle = '#182442';
        ctx.beginPath(); ctx.moveTo(0, b.roofY + 20); ctx.lineTo(140, 30); ctx.lineTo(260, b.roofY + 10); ctx.lineTo(380, 26); ctx.lineTo(W, b.roofY + 20); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(247, 248, 252, 0.25)';
        ctx.beginPath(); ctx.moveTo(124, 42); ctx.lineTo(140, 30); ctx.lineTo(156, 42); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(364, 38); ctx.lineTo(380, 26); ctx.lineTo(396, 38); ctx.closePath(); ctx.fill();
      } else if (theme === 'smarthome') {
        // Blinking rooftop satellite dish & modern blue roofline glow!
        const dx = b.right - 34, dy = b.roofY - 8;
        ctx.fillStyle = '#9aa8c2'; ctx.fillRect(dx, dy - 10, 2, 10);
        ctx.strokeStyle = '#cfd7e6'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(dx + 4, dy - 12, 7, Math.PI * 0.65, Math.PI * 1.45); ctx.stroke();
        ctx.fillStyle = Math.floor(this.tick / 14) % 2 === 0 ? '#ff4242' : '#6be6ff';
        ctx.fillRect(dx + 6, dy - 15, 2, 2);
      } else if (theme === 'mansion') {
        // Grand full moon + twin Gothic mansion turrets!
        ctx.fillStyle = 'rgba(255, 232, 150, 0.25)'; ctx.beginPath(); ctx.arc(412, 42, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe999'; ctx.beginPath(); ctx.arc(412, 42, 11, 0, Math.PI * 2); ctx.fill();
        [b.left - 4, b.right - 14].forEach((tx) => {
          ctx.fillStyle = '#2d1e36'; ctx.fillRect(tx, b.roofY - 22, 18, 20);
          ctx.fillStyle = '#472d54';
          ctx.beginPath(); ctx.moveTo(tx - 2, b.roofY - 22); ctx.lineTo(tx + 9, b.roofY - 34); ctx.lineTo(tx + 20, b.roofY - 22); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(tx + 7, b.roofY - 15, 4, 6);
        });
      }
    }

    renderRoomDecor(ctx, theme, fl, fIdx, b) {
      const fy = fl.y, cy = fl.ceilY;
      const fireFlicker = Math.floor(this.tick / 6) % 2 === 0;

      if (theme === 'cottage') {
        if (fIdx === 0) {
          // Cozy upstairs quilt bed + wall wreath
          ctx.fillStyle = '#5e3415'; ctx.fillRect(284, fy - 12, 34, 12);
          ctx.fillStyle = '#9c1419'; ctx.fillRect(286, fy - 10, 26, 7);
          ctx.fillStyle = '#f7f8fc'; ctx.fillRect(310, fy - 11, 6, 4);
          // Holiday wreath on wall
          ctx.strokeStyle = '#1fa845'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(218, cy + 26, 7, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#d92128'; ctx.fillRect(216, cy + 31, 4, 3);
        } else {
          // Downstairs crackling fireplace with hanging stockings + bookshelf + knit rug!
          ctx.fillStyle = '#6b2a22'; ctx.fillRect(72, fy - 30, 36, 30);
          ctx.fillStyle = '#472818'; ctx.fillRect(68, fy - 32, 44, 4);
          ctx.fillStyle = '#140c10'; ctx.fillRect(80, fy - 18, 20, 18);
          ctx.fillStyle = fireFlicker ? '#f47b20' : '#ffd13b'; ctx.fillRect(84, fy - 10, 12, 10);
          ctx.fillStyle = fireFlicker ? '#ffd13b' : '#ff4d5a'; ctx.fillRect(87, fy - 13, 6, 6);
          // Hanging stockings
          [75, 87, 99].forEach((sx, i) => {
            ctx.fillStyle = i % 2 === 0 ? '#d92128' : '#1fa845'; ctx.fillRect(sx, fy - 28, 4, 7);
            ctx.fillStyle = '#f7f8fc'; ctx.fillRect(sx, fy - 28, 4, 2);
          });
          // Bookshelf + patterned floor rug
          ctx.fillStyle = '#4a2b18'; ctx.fillRect(256, fy - 34, 26, 34);
          ['#d92128', '#3dff72', '#6be6ff', '#ffd13b'].forEach((col, i) => {
            ctx.fillStyle = col; ctx.fillRect(259 + i * 5, fy - 28, 3, 7); ctx.fillRect(260 + i * 5, fy - 17, 3, 7);
          });
          ctx.fillStyle = 'rgba(217, 33, 40, 0.35)'; ctx.fillRect(178, fy - 2, 72, 2);
        }
      } else if (theme === 'suburb') {
        if (fIdx === 0) {
          // Kids' Playroom: colorful pennant bunting + toy shelf + framed rocket poster!
          for (let px = b.left + 12; px < b.right - 20; px += 18) {
            ctx.fillStyle = (px / 18) % 2 === 0 ? 'rgba(255, 209, 59, 0.45)' : 'rgba(107, 230, 255, 0.4)';
            ctx.fillRect(px, cy + 4, 8, 5);
          }
          ctx.fillStyle = '#4f3222'; ctx.fillRect(276, fy - 28, 28, 28);
          ctx.fillStyle = '#ff4d5a'; ctx.fillRect(280, fy - 24, 6, 6);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(289, fy - 23, 6, 5);
          ctx.fillStyle = '#3dff72'; ctx.fillRect(282, fy - 14, 10, 6);
          ctx.fillStyle = '#1b2d52'; ctx.fillRect(344, cy + 16, 18, 22);
          ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1; ctx.strokeRect(344.5, cy + 16.5, 17, 21);
        } else {
          // Rec Room: glowing retro TV + twinkling ceiling garland + checkered floor rug
          ctx.fillStyle = '#382924'; ctx.fillRect(156, fy - 20, 24, 20);
          ctx.fillStyle = fireFlicker ? '#4088c4' : '#56a6e8'; ctx.fillRect(159, fy - 17, 15, 12);
          ctx.fillStyle = '#9aa8c2'; ctx.fillRect(164, fy - 24, 1, 4); ctx.fillRect(171, fy - 24, 1, 4);
          // Festive ceiling garland
          ctx.fillStyle = '#126328'; ctx.fillRect(b.left + 4, cy + 2, b.right - b.left - 8, 3);
          for (let gx = b.left + 14; gx < b.right - 14; gx += 22) {
            ctx.fillStyle = (Math.floor(this.tick / 14) + gx) % 2 === 0 ? '#ffd13b' : '#ff4d5a';
            ctx.fillRect(gx, cy + 4, 2, 2);
          }
        }
      } else if (theme === 'lodge') {
        // Horizontal rustic log-cabin wall beams on both floors!
        ctx.fillStyle = 'rgba(130, 82, 42, 0.16)';
        for (let ly = cy + 10; ly < fy; ly += 12) ctx.fillRect(b.left, ly, b.right - b.left, 2);
        if (fIdx === 0) {
          // Mounted crossed skis on the loft wall!
          ctx.strokeStyle = '#d92128'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(276, cy + 14); ctx.lineTo(302, cy + 40); ctx.moveTo(302, cy + 14); ctx.lineTo(276, cy + 40); ctx.stroke();
        } else {
          // Security cabin glowing monitor wall + plaid rug!
          ctx.fillStyle = '#1b2638'; ctx.fillRect(194, cy + 16, 36, 22);
          ctx.fillStyle = '#123d28'; ctx.fillRect(197, cy + 19, 14, 14); ctx.fillRect(213, cy + 19, 14, 14);
          ctx.fillStyle = fireFlicker ? '#3dff72' : '#6be6ff'; ctx.fillRect(199, cy + 23, 8, 2); ctx.fillRect(215, cy + 27, 8, 2);
        }
      } else if (theme === 'smarthome') {
        // Sleek accent wall stripes & glowing smart-home panels!
        ctx.fillStyle = 'rgba(107, 230, 255, 0.06)';
        ctx.fillRect(b.left + 8, cy + 4, b.right - b.left - 16, 3);
        if (fIdx === 0) {
          // Glowing wall tablet & abstract framed art
          ctx.fillStyle = '#162840'; ctx.fillRect(160, cy + 24, 16, 12);
          ctx.fillStyle = '#6be6ff'; ctx.fillRect(162, cy + 26, 12, 8);
          ctx.fillStyle = '#20263b'; ctx.fillRect(298, cy + 14, 24, 20);
          ctx.fillStyle = '#ff4d5a'; ctx.fillRect(302, cy + 18, 8, 8);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(310, cy + 22, 8, 8);
        } else {
          // Blinking smart-home server rack + wall-mounted digital Yule-log TV!
          ctx.fillStyle = '#182236'; ctx.fillRect(80, fy - 38, 20, 38);
          for (let sy = fy - 34; sy < fy - 6; sy += 6) {
            ctx.fillStyle = '#2a3c5c'; ctx.fillRect(83, sy, 14, 4);
            ctx.fillStyle = (Math.floor(this.tick / 10) + sy) % 3 === 0 ? '#3dff72' : '#6be6ff';
            ctx.fillRect(84, sy + 1, 2, 2);
          }
          // Giant wall-mounted digital fireplace screen
          ctx.fillStyle = '#121826'; ctx.fillRect(240, cy + 16, 44, 26);
          ctx.fillStyle = '#221418'; ctx.fillRect(243, cy + 19, 38, 20);
          ctx.fillStyle = fireFlicker ? '#f47b20' : '#ffd13b'; ctx.fillRect(256, cy + 29, 12, 10);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(259, cy + 25, 6, 6);
        }
      } else if (theme === 'mansion') {
        if (fIdx === 0) {
          // Attic rafters & vintage storage trunks
          ctx.fillStyle = 'rgba(120, 82, 48, 0.25)';
          for (let rx = b.left + 30; rx < b.right - 20; rx += 64) ctx.fillRect(rx, cy, 4, fy - cy);
          ctx.fillStyle = '#5e3415'; ctx.fillRect(156, fy - 14, 24, 14);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(166, fy - 10, 4, 4);
        } else if (fIdx === 1) {
          // Grand Gallery: gold-framed royal portraits + velvet drapes + crystal chandelier!
          [184, 294].forEach((px) => {
            ctx.fillStyle = '#381e2c'; ctx.fillRect(px, cy + 12, 22, 26);
            ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2; ctx.strokeRect(px, cy + 12, 22, 26);
            ctx.fillStyle = '#d92128'; ctx.fillRect(px + 6, cy + 22, 10, 12);
            ctx.fillStyle = '#f8c39b'; ctx.fillRect(px + 8, cy + 16, 6, 6);
          });
          ctx.fillStyle = 'rgba(217, 33, 40, 0.28)'; ctx.fillRect(b.left + 8, fy - 2, b.right - b.left - 16, 2);
        } else {
          // Floor 2: North Pole Vault — riveted steel wall panels & giant Golden Bank-Vault Door!
          ctx.fillStyle = 'rgba(130, 155, 190, 0.1)';
          for (let vx = b.left + 20; vx < b.right - 20; vx += 44) ctx.fillRect(vx, cy, 2, fy - cy);
          const vcx = 266, vcy = fy - 24;
          ctx.fillStyle = '#384661'; ctx.beginPath(); ctx.arc(vcx, vcy, 20, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(vcx, vcy, 18, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#9aa8c2'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(vcx - 9, vcy); ctx.lineTo(vcx + 9, vcy); ctx.moveTo(vcx, vcy - 9); ctx.lineTo(vcx, vcy + 9); ctx.stroke();
          ctx.fillStyle = '#ffd13b'; ctx.beginPath(); ctx.arc(vcx, vcy, 4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    renderVisionCones(ctx) {
      const h = this.house;
      for (const c of this.cameras) {
        if (c.disabledTimer > 0) continue;
        const fl = h.floors[c.floor], camY = fl.ceilY + 8;
        const hitX = c.x + (Math.cos(c.angle) / Math.max(0.25, Math.sin(c.angle))) * (fl.y - camY);
        let xA = clamp(hitX - 18, h.bounds.left, h.bounds.right), xB = clamp(hitX + 18, h.bounds.left, h.bounds.right);
        const doorX = this.isDoorBlocking(c.floor, c.x, hitX);
        if (doorX !== null) { if (hitX < c.x) xA = Math.max(xA, doorX); else xB = Math.min(xB, doorX); }
        ctx.fillStyle = c.spotting ? 'rgba(255, 58, 58, 0.34)' : 'rgba(61, 255, 114, 0.22)';
        ctx.beginPath(); ctx.moveTo(c.x, camY); ctx.lineTo(xA, fl.y); ctx.lineTo(xB, fl.y); ctx.closePath(); ctx.fill();
      }
      for (const k of this.kids) {
        if (!k.peeking) continue;
        const fl = h.floors[k.floor], sx = k.dir > 0 ? k.x + k.w : k.x, sy = k.y + 6;
        let endX = clamp(sx + k.dir * k.range, h.bounds.left, h.bounds.right);
        const doorX = this.isDoorBlocking(k.floor, sx, endX);
        if (doorX !== null) endX = doorX;
        ctx.fillStyle = k.spotting ? 'rgba(255, 70, 50, 0.34)' : 'rgba(255, 224, 96, 0.24)';
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(endX, Math.max(fl.ceilY + 6, sy - 20)); ctx.lineTo(endX, fl.y); ctx.closePath(); ctx.fill();
      }
      for (const d of this.dogs) {
        if (d.state === 'munch') continue;
        const fl = h.floors[d.floor], sx = d.dir > 0 ? d.x + d.w - 1 : d.x + 1, sy = d.y + 4;
        let endX = clamp(sx + d.dir * 64, h.bounds.left, h.bounds.right);
        const doorX = this.isDoorBlocking(d.floor, sx, endX);
        if (doorX !== null) endX = doorX;
        ctx.fillStyle = d.state === 'alert' ? 'rgba(255, 65, 55, 0.34)' : 'rgba(255, 209, 59, 0.22)';
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(endX, sy - 16); ctx.lineTo(endX, fl.y); ctx.closePath(); ctx.fill();
      }
    }

    renderPlayer(ctx, p) {
      if (!p.alive || (p.invuln > 0 && Math.floor(this.tick / 4) % 2 === 0)) return;
      const frame = (Math.abs(p.vx) > 6 || (p.onStairs && Math.abs(p.vy) > 4)) ? Math.floor(p.animTime * 9) % 2 : 0;
      const sp = p.crouching ? (p.isElf ? this.baked.elfCrouch : this.baked.santaCrouch) : (p.isElf ? this.baked.elf[frame] : this.baked.santa[frame]);
      ctx.save();
      if (p.hidden) ctx.globalAlpha = 0.62;
      CoreSprites.drawSprite(ctx, sp, p.x - 1, p.crouching ? p.y - 4 : p.y, p.facing > 0, 1);
      ctx.restore();
      if (p.hidden) Font.draw(ctx, 'HIDDEN', p.x + p.w / 2, p.y - 9, '#3dff72', 1, 'center', '#0c1324');
      else if (p.stuffedTimer > 0) Font.draw(ctx, 'STUFFED!', p.x + p.w / 2, p.y - 9, '#ff9f43', 1, 'center', '#0c1324');
      else if (this.players.length > 1) Font.draw(ctx, p.label, p.x + p.w / 2, p.y - 9, p.badgeColor, 1, 'center', '#0c1324');
      if (p.dropProgress > 0) {
        const bx = Math.round(p.x + p.w / 2 - 10), by = Math.round(p.y - 8);
        ctx.fillStyle = '#090e1a'; ctx.fillRect(bx - 1, by - 1, 22, 5);
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(bx, by, Math.round(20 * clamp(p.dropProgress, 0, 1)), 3);
      }
    }

    renderHUD(ctx) {
      ctx.fillStyle = '#090e1a'; ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = '#334870'; ctx.fillRect(0, HUD_H - 1, W, 1);
      Font.draw(ctx, `SILENT NIGHT - H0${this.house.number}`, 6, 8, '#f7f8fc', 1, 'left');
      const done = this.trees.filter((t) => t.delivered).length;
      Font.draw(ctx, `GIFTS ${done}/${this.trees.length}`, 152, 8, done === this.trees.length ? '#3dff72' : '#ffd13b', 1, 'left');

      const bx = 228, filled = Math.ceil((this.alert / 100) * 10);
      const col = this.alert >= 65 ? '#ff4242' : this.alert >= 25 ? '#ffd13b' : '#3dff72';
      Font.draw(ctx, 'STEALTH', bx, 3, '#9cb2db', 1, 'left');
      for (let i = 0; i < 10; i++) { ctx.fillStyle = i < filled ? col : '#1f2b45'; ctx.fillRect(bx + 46 + i * 6, 3, 5, 7); }
      Font.draw(ctx, this.alert >= 65 ? 'ALERT!' : this.alert >= 25 ? 'SUSPICIOUS' : 'UNDETECTED', bx + 54, 13, col, 1, 'center');

      const p1 = this.players[0];
      if (p1) for (let i = 0; i < p1.maxHearts; i++) CoreSprites.drawSprite(ctx, i < p1.hearts ? this.baked.heart : this.baked.heartEmpty, W - 82 + i * 10, 8, true, 1);
      Font.draw(ctx, padScore(this.score), W - 6, 8, '#f7f8fc', 1, 'right');
    }

    renderGadgetBar(ctx) {
      const barY = 244;
      ctx.fillStyle = '#090e1a'; ctx.fillRect(0, barY, W, H - barY);
      ctx.fillStyle = '#334870'; ctx.fillRect(0, barY, W, 1);
      const p = this.players[0]; if (!p) return;
      GADGET_ORDER.forEach((key, idx) => {
        const meta = GADGET_META[key], sx = 10 + idx * 72, sy = barY + 3, active = p.activeGadget === idx;
        ctx.fillStyle = active ? '#1e3057' : '#10182b'; ctx.fillRect(sx, sy, 68, 20);
        ctx.strokeStyle = active ? meta.color : '#334870'; ctx.lineWidth = active ? 2 : 1; ctx.strokeRect(sx + 0.5, sy + 0.5, 67, 19);
        Font.draw(ctx, `[${meta.key}] ${meta.label}`, sx + 5, sy + 3, meta.color, 1, 'left');
        Font.draw(ctx, `X${p.gadgets[key] || 0}`, sx + 63, sy + 11, (p.gadgets[key] || 0) > 0 ? '#f7f8fc' : '#63718f', 1, 'right');
        if (active) Font.draw(ctx, 'READY', sx + 5, sy + 11, '#3dff72', 1, 'left');
      });
      const tip = this.allGiftsDelivered() ? 'EXFIL! CLIMB BACK TO THE CHIMNEY!'
        : this.gamepadActive ? 'Y/UP: ACT  X: GADGET  B: HIDE  A: JUMP' : 'W/E: ACT   F: GADGET   S: HIDE   SPACE: JUMP';
      Font.draw(ctx, tip, W - 8, barY + 10, this.allGiftsDelivered() ? '#3dff72' : '#9cb2db', 1, 'right');
    }

    renderIntroOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.78)'; ctx.fillRect(0, 90, W, 68);
      ctx.fillStyle = '#3dff72'; ctx.fillRect(0, 90, W, 2); ctx.fillRect(0, 156, W, 2);
      Font.draw(ctx, `HOUSE 0${this.house.number}: ${this.house.name}`, W / 2, 102, '#ffd13b', 2, 'center', '#141926');
      Font.draw(ctx, this.house.subtitle, W / 2, 126, '#f7f8fc', 1, 'center');
      Font.draw(ctx, `DELIVER ${this.trees.length} GIFTS & EXFIL VIA CHIMNEY!`, W / 2, 141, '#3dff72', 1, 'center');
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.84)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const bx = 82, by = 56, bw = 316, bh = 154;
      ctx.fillStyle = '#11192e'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#3dff72'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'MISSION PAUSED', W / 2, by + 14, '#ffd13b', 2, 'center', '#090e1a');
      Font.draw(ctx, `HOUSE 0${this.house.number}: ${this.house.name}`, W / 2, by + 40, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'TIP: CROUCH BEHIND COUCHES TO HIDE FROM', W / 2, by + 60, '#cfd7e6', 1, 'center');
      Font.draw(ctx, 'DOGS, CAMERAS & FLASHLIGHTS!', W / 2, by + 72, '#cfd7e6', 1, 'center');
      if (this.gamepadActive) {
        Font.draw(ctx, '[A / START] RESUME MISSION', W / 2, by + 96, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[X] RESTART HOUSE   [B] HOUSE SELECT', W / 2, by + 114, '#6be6ff', 1, 'center');
        Font.draw(ctx, `[LB] MUSIC   [RB] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 132, '#ffd13b', 1, 'center');
      } else {
        Font.draw(ctx, '[P / SPACE] RESUME MISSION', W / 2, by + 96, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[R] RESTART HOUSE   [T] HOUSE SELECT', W / 2, by + 114, '#6be6ff', 1, 'center');
        Font.draw(ctx, `[M] MUTE  [B] MUSIC  [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 132, '#ffd13b', 1, 'center');
      }
    }

    renderHouseClearOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.84)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const bx = 78, by = 52, bw = 324, bh = 160;
      ctx.fillStyle = '#0e172a'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'HOUSE DELIVERED!', W / 2, by + 14, '#3dff72', 2, 'center', '#090e1a');
      Font.draw(ctx, `${this.lastStars >= 1 ? '*' : '-'}  ${this.lastStars >= 2 ? '*' : '-'}  ${this.lastStars >= 3 ? '*' : '-'}`, W / 2, by + 40, '#ffd13b', 2, 'center');
      Font.draw(ctx, '* DELIVERY COMPLETE          +500', W / 2, by + 68, '#f7f8fc', 1, 'center');
      Font.draw(ctx, `${this.lastGhostStar ? '*' : '-'} GHOST CLAUS (UNDETECTED)  ${this.lastGhostStar ? '+500' : '  +0'}`, W / 2, by + 84, this.lastGhostStar ? '#3dff72' : '#7385a8', 1, 'center');
      Font.draw(ctx, `${this.lastCookieStar ? '*' : '-'} NO-HIT & COOKIES          ${this.lastCookieStar ? '+300' : '  +0'}`, W / 2, by + 100, this.lastCookieStar ? '#6be6ff' : '#7385a8', 1, 'center');
      Font.draw(ctx, `SCORE: ${padScore(this.score)}`, W / 2, by + 120, '#ffd13b', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? 'PRESS A / START FOR NEXT HOUSE' : 'TAP OR PRESS ENTER FOR NEXT HOUSE', W / 2, by + 140, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#f7f8fc', 1, 'center');
    }

    renderBustedScreen(ctx) {
      this.renderNightSky(ctx);
      ctx.fillStyle = 'rgba(217, 33, 40, 0.14)'; ctx.fillRect(0, 0, W, H);
      Font.draw(ctx, 'BUSTED!', W / 2, 42, '#ff4242', 4, 'center', '#3b090b');
      Font.draw(ctx, 'THE WHOLE HOUSE WOKE UP!', W / 2, 86, '#ffd13b', 2, 'center', '#141926');
      const f = Math.floor(this.tick / 14) % 2;
      CoreSprites.drawSprite(ctx, this.baked.kid[f], W / 2 - 58, 126, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.santaCrouch, W / 2 - 16, 122, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.dog[f], W / 2 + 28, 132, false, 2);
      Font.draw(ctx, `SCORE: ${padScore(this.score)}   HI: ${padScore(this.highScore)}`, W / 2, 180, '#f7f8fc', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] RETRY HOUSE' : '[ENTER / TAP] RETRY HOUSE', W / 2, 202, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#f7f8fc', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] HOUSE SELECT' : '[T] HOUSE SELECT', W / 2, 224, '#9cb2db', 1, 'center');
    }

    renderVictoryOverlay(ctx) {
      ctx.fillStyle = 'rgba(9, 14, 26, 0.9)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      Font.draw(ctx, 'SILENT NIGHT COMPLETE!', W / 2, 46, '#3dff72', 2, 'center', '#0c3b1e');
      Font.draw(ctx, 'EVERY HOUSE GOT ITS GIFTS UNDETECTED!', W / 2, 74, '#ffd13b', 1, 'center');
      const f = Math.floor(this.tick / 14) % 2;
      CoreSprites.drawSprite(ctx, this.baked.sleigh, W / 2 - 24, 96, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.santa[f], W / 2 - 64, 124, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.elf[f], W / 2 + 34, 124, false, 2);
      const totalStars = this.houseStars.reduce((a, b) => a + b, 0);
      Font.draw(ctx, `FINAL SCORE: ${padScore(this.score)}`, W / 2, 168, '#f7f8fc', 2, 'center');
      Font.draw(ctx, `STARS EARNED: ${totalStars} / ${Levels.HOUSES.length * 3}`, W / 2, 190, '#ffd13b', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] PLAY AGAIN' : '[ENTER / TAP] PLAY AGAIN', W / 2, 208, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] HOUSE SELECT' : '[T] HOUSE SELECT', W / 2, 224, '#9cb2db', 1, 'center');
    }
  }

  global.SilentNightGame = SilentNightGame;
})(window);
