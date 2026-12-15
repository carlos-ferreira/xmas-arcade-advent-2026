(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const City = global.GrandTheftSleighCity;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'grand-theft-sleigh';
  const W = 480;
  const H = 270;
  const SCALE = 3;

  const WORLD_W = City.WORLD_W;
  const WORLD_H = City.WORLD_H;
  const ROAD_LINES = City.ROAD_LINES;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const normAngle = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  const fmtCash = (n) => '$' + String(Math.max(0, Math.floor(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const SFX_FALLBACKS = {
    emp: ['emp', 'hurt', 'gameOver'],
    creak: ['creak', 'hurt', 'select'],
    frost: ['frost', 'select'],
    alarm: ['alarm', 'bark', 'hurt', 'select'],
    bark: ['bark', 'hurt', 'select'],
    giftDrop: ['giftDrop', 'pickup', 'confirm'],
    unlock: ['unlock', 'pickup', 'confirm'],
    enemyPop: ['enemyPop', 'pickup', 'confirm'],
    jump: ['jump', 'select'],
    stageClear: ['stageClear', 'confirm'],
  };
  function playSfx(name, ...args) {
    if (!Audio || !Audio.sfx) return;
    const tries = SFX_FALLBACKS[name] || [name];
    for (const k of tries) {
      if (typeof Audio.sfx[k] === 'function') { Audio.sfx[k](...args); return; }
    }
  }
  function loadBestMissions() {
    if (Storage && typeof Storage.getJSON === 'function') return Storage.getJSON('gts_best_missions', 0) || 0;
    try { return Number(global.localStorage && global.localStorage.getItem('xmas_gts_best_missions')) || 0; } catch (_) { return 0; }
  }
  function saveBestMissions(v) {
    if (Storage && typeof Storage.setJSON === 'function') { Storage.setJSON('gts_best_missions', v); return; }
    try { if (global.localStorage) global.localStorage.setItem('xmas_gts_best_missions', String(v)); } catch (_) {}
  }

  class GrandTheftSleighGame {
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

      this.input = Input.create({
        onKeyDown: (code) => this.onKeyJustPressed(code),
        onGamepadChange: (active, count) => {
          if (active && this.state === 'title' && count === 1) this.numPlayers = 1;
          this.notifyUI();
        },
        onTouchAction: (name) => {
          if ((this.state === 'title' || this.state === 'gameOver') && (name === 'fire' || name === 'drift' || name === 'car')) {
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
      this.cash = 0;
      this.highScore = Storage.getHighScore(GAME_ID, 2500);
      this.missionsDone = 0;
      this.bestMissions = loadBestMissions();
      this.newHighScore = false;

      this.radioIdx = 0;
      this.radioToast = '';
      this.radioTimer = 0;
      this.bigBanner = null;
      this.bannerText = '';
      this.bannerTimer = 0;
      this.faceOuchTimer = 0;
      this.faceGrinTimer = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;
      this.faceOuchTimer = 0;
      this.faceGrinTimer = 0;

      this.camX = 1020 - W / 2;
      this.camY = 1020 - H / 2;
      this.snowflakes = Array.from({ length: 58 }, () => ({
        x: Math.random() * W, y: Math.random() * H, spd: 20 + Math.random() * 28,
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

    cycleRadio() {
      this.radioIdx = (this.radioIdx + 1) % City.RADIO_STATIONS.length;
      const st = City.RADIO_STATIONS[this.radioIdx];
      this.radioToast = `RADIO: ${st.name}`;
      this.radioTimer = 2.4;
      if (st.track) Audio.startBgm(st.track);
      else Audio.stopBgm();
      playSfx('select');
    }

    resetWorld(demoOnly = false) {
      this.city = City.buildCity();
      this.cash = 0;
      this.missionsDone = 0;
      this.newHighScore = false;
      this.strikesLeft = 3;

      this.wantedHeat = 0;
      this.wantedStars = 0;
      this.heatDecayDelay = 0;
      this.bustProgress = 0;
      this.sirenTick = 0;

      this.mission = null;
      this.nextMissionIdx = 0;
      this.bigBanner = null;
      this.bannerText = '';
      this.bannerTimer = 0;
      this.faceOuchTimer = 0;
      this.faceGrinTimer = 0;

      this.skids = [];
      this.shots = [];
      this.bombs = [];
      this.particles = [];
      this.popups = [];
      this.pickups = [];

      this.chopper = { active: false, x: 1020, y: 1020, bombCd: 3.0 };

      this.players = [this.makePlayer(0, 1086, 1068)];
      if (!demoOnly && this.numPlayers === 2) this.players.push(this.makePlayer(1, 1110, 1068));

      this.nextCarId = 1;
      this.cars = [];
      this.spawnCar('sleigh', 1054, 1138, -Math.PI / 2, false);
      this.spawnCar('snowmobile', 1136, 1054, 0, false);
      this.spawnCar('plow', 986, 940, Math.PI / 2, false);
      this.spawnCar('cocoa', 1468, 1054, 0, false);
      this.spawnCar('police', 1200, 566, 0, false);

      const trafficTypes = ['sleigh', 'van', 'snowmobile', 'cocoa', 'plow', 'van'];
      for (let i = 0; i < 16; i++) {
        const horiz = i % 2 === 0;
        const laneLine = ROAD_LINES[1 + (i % 4)];
        const dir = (i % 4 < 2) ? 1 : -1;
        const offset = dir > 0 ? 22 : -22;
        const pos = 180 + ((i * 271) % 2000);
        const cx = horiz ? pos : laneLine + offset;
        const cy = horiz ? laneLine + offset : pos;
        const ang = horiz ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        const c = this.spawnCar(trafficTypes[i % trafficTypes.length], cx, cy, ang, true);
        c.aiSpeed = 82 + (i % 4) * 14;
        if (!c.isPolice) {
          const p = City.PAINT_COLORS[i % City.PAINT_COLORS.length];
          c.color = p.color; c.trim = p.trim; c.roof = p.roof;
        }
      }

      this.peds = [];
      for (let i = 0; i < 24; i++) this.spawnPed(i % 6 === 0 ? 'krampus' : 'elf');
      this.cops = [];

      this.camX = clamp(this.players[0].x - W / 2, 0, WORLD_W - W);
      this.camY = clamp(this.players[0].y - H / 2, 0, WORLD_H - H);

      if (!demoOnly) {
        this.showBanner('NORTH POLE CITY! PRESS [E/Y] TO HIJACK A SLEIGH OR ANSWER GREEN PAYPHONES!', 3.8);
      }
    }

    makePlayer(idx, x, y) {
      return {
        index: idx, isElf: idx === 1,
        x, y, vx: 0, vy: 0, angle: -Math.PI / 2,
        car: null, passengerCar: null,
        hearts: 5, maxHearts: 5,
        invuln: 1.5, fireCd: 0, carCd: 0,
        alive: true, animTime: 0,
      };
    }

    spawnCar(type, x, y, angle, hasAiDriver = false, isCopCar = false) {
      const def = City.VEHICLE_DEFS[type] || City.VEHICLE_DEFS.sleigh;
      const car = {
        id: this.nextCarId++,
        type, name: def.name,
        w: def.w, h: def.h,
        maxSpd: def.maxSpd, accel: def.accel, turn: def.turn, grip: def.grip, mass: def.mass,
        hp: def.hp, maxHp: def.hp,
        color: def.color, trim: def.trim, roof: def.roof,
        isPolice: def.isPolice || isCopCar,
        x, y, vx: 0, vy: 0, angle,
        z: 0, vz: 0, stuntAir: false, stuntDist: 0,
        driver: null, passenger: null,
        aiDriver: hasAiDriver, aiCop: isCopCar, aiTarget: false,
        aiSpeed: isCopCar ? def.maxSpd * 0.88 : 90,
        aiTurnCd: 0, sirenOn: isCopCar, drifting: false, boostFlame: 0, alive: true,
      };
      this.cars.push(car);
      return car;
    }

    spawnPed(kind, fx, fy) {
      let x = fx, y = fy;
      if (x === undefined) {
        const line = ROAD_LINES[1 + Math.floor(Math.random() * 4)];
        const side = Math.random() < 0.5 ? -72 : 72;
        if (Math.random() < 0.5) { x = 140 + Math.random() * 2100; y = clamp(line + side, 40, WORLD_H - 40); }
        else { x = clamp(line + side, 40, WORLD_W - 40); y = 140 + Math.random() * 2100; }
      }
      const colors = ['#3dff72', '#ff77a8', '#6be6ff', '#ffd13b', '#ff9f43'];
      const ped = {
        kind, x, y, vx: 0, vy: 0, angle: Math.random() * Math.PI * 2,
        speed: kind === 'cop' ? 88 : kind === 'krampus' ? 68 : 44,
        color: kind === 'cop' ? '#2962ff' : kind === 'krampus' ? '#ff4d5a' : colors[Math.floor(Math.random() * colors.length)],
        hp: kind === 'krampus' ? 2 : 1,
        fleeTimer: 0, shootCd: 1.8, stunTimer: 0, alive: true, animTime: Math.random() * 5,
      };
      if (kind === 'cop') this.cops.push(ped);
      else this.peds.push(ped);
      return ped;
    }

    startRun() {
      this.state = 'playing';
      this.resetWorld(false);
      const st = City.RADIO_STATIONS[this.radioIdx];
      if (st && st.track) Audio.startBgm(st.track);
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2) return;
      this.numPlayers = 2;
      const p1 = this.players[0];
      const p2 = this.makePlayer(1, p1.x + 18, p1.y);
      this.players.push(p2);
      if (p1.car && !p1.car.passenger) { p2.passengerCar = p1.car; p1.car.passenger = p2; }
      this.spawnBurst(p2.x, p2.y, '#3dff72', 12);
      this.addPopup('P2 ELF JOINED!', p2.x, p2.y - 16, '#3dff72');
      playSfx('confirm');
    }

    showBanner(text, dur = 2.8) { this.bannerText = text; this.bannerTimer = dur; }
    showBigBanner(title, sub, color = '#ffd13b', dur = 2.6) { this.bigBanner = { title, sub, color, timer: dur }; }

    addCash(amt, x, y, label = null) {
      this.cash += amt;
      if (amt >= 150) this.faceGrinTimer = Math.max(this.faceGrinTimer, 1.35);
      if (x !== undefined) this.addPopup(label || `+$${amt}`, x, y, '#3dff72');
      this.updateRecords();
    }

    addHeat(amount, reason = null) {
      const prevStars = this.wantedStars;
      this.wantedHeat = clamp(this.wantedHeat + amount, 0, 100);
      this.heatDecayDelay = 11.0;
      this.wantedStars = this.wantedHeat >= 85 ? 5 : this.wantedHeat >= 65 ? 4 : this.wantedHeat >= 45 ? 3 : this.wantedHeat >= 25 ? 2 : this.wantedHeat >= 10 ? 1 : 0;
      if (this.wantedStars > prevStars) {
        playSfx('alarm');
        const lead = this.players[0];
        if (lead) this.addPopup(`NAUGHTY ${this.wantedStars} STAR!`, lead.x, lead.y - 22, '#ff4d5a');
        if (reason) this.showBanner(`${this.wantedStars}-STAR NAUGHTY CHASE! ${reason}`, 2.6);
        this.spawnPoliceResponse();
      }
    }

    clearHeat(msg = 'HEAT CLEARED!') {
      this.wantedHeat = 0; this.wantedStars = 0; this.bustProgress = 0; this.chopper.active = false;
      for (const c of this.cars) { if (c.aiCop) c.aiCop = false; }
      this.cops = [];
      const lead = this.players[0];
      if (lead && msg) this.addPopup(msg, lead.x, lead.y - 20, '#3dff72');
    }

    spawnPoliceResponse() {
      const lead = this.players[0];
      if (!lead) return;
      const activeCopCars = this.cars.filter((c) => c.alive && c.aiCop).length;
      const wantCars = this.wantedStars >= 4 ? 4 : this.wantedStars >= 3 ? 3 : this.wantedStars >= 2 ? 2 : 0;
      for (let i = activeCopCars; i < wantCars; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sx = clamp(lead.x + Math.cos(ang) * 290, 60, WORLD_W - 60);
        const sy = clamp(lead.y + Math.sin(ang) * 290, 60, WORLD_H - 60);
        const nearX = ROAD_LINES.reduce((a, b) => (Math.abs(b - sx) < Math.abs(a - sx) ? b : a));
        const type = (this.wantedStars >= 4 && i % 2 === 1) ? 'swat' : 'police';
        this.spawnCar(type, nearX, sy, Math.atan2(lead.y - sy, lead.x - nearX), true, true);
      }
      if (this.wantedStars >= 1 && this.cops.length < Math.min(4, this.wantedStars + 1)) {
        const ang = Math.random() * Math.PI * 2;
        this.spawnPed('cop', clamp(lead.x + Math.cos(ang) * 180, 60, WORLD_W - 60), clamp(lead.y + Math.sin(ang) * 180, 60, WORLD_H - 60));
      }
      if (this.wantedStars >= 5) {
        this.chopper.active = true; this.chopper.x = lead.x - 160; this.chopper.y = lead.y - 120;
      }
    }

    startNextMission() {
      if (this.mission) return;
      const lead = this.players[0];
      const idx = this.nextMissionIdx++ % 5;
      playSfx('confirm');

      if (idx === 0) {
        const pool = this.city.dropZones.filter((d) => dist2(d.x, d.y, lead.x, lead.y) > 380);
        const targets = [];
        for (let i = 0; i < 3 && pool.length > 0; i++) {
          const pick = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
          targets.push({ x: pick.x, y: pick.y, label: pick.label, done: false });
        }
        this.mission = { kind: 'deliver', title: 'GIFT EXPRESS', targets, done: 0, goal: targets.length, timeLeft: 65, reward: 1500 };
        this.showBigBanner('MISSION: GIFT EXPRESS', 'DELIVER 3 GIFTS TO YELLOW DROP ZONES!', '#3dff72', 2.4);
      } else if (idx === 1) {
        const rx = ROAD_LINES[3], ry = ROAD_LINES[2];
        const grinch = this.spawnCar('snowmobile', rx, ry, 0, true, false);
        grinch.name = 'GRINCH GETAWAY';
        grinch.color = '#3dff72'; grinch.trim = '#ff4d5a'; grinch.roof = '#1a8038';
        grinch.hp = 110; grinch.maxHp = 110; grinch.aiSpeed = 162; grinch.aiTarget = true;
        this.mission = { kind: 'chase', title: 'GRINCH GETAWAY', targetCar: grinch, timeLeft: 65, reward: 2000 };
        this.showBigBanner('MISSION: GRINCH GETAWAY', 'RAM OR BLAST THE GREEN GRINCH SLED!', '#ffd13b', 2.4);
      } else if (idx === 2) {
        this.mission = { kind: 'stunt', title: 'STUNT MANIA', done: 0, goal: 2, timeLeft: 60, reward: 1500 };
        this.showBigBanner('MISSION: STUNT MANIA', 'HIT 2 YELLOW STUNT RAMPS AT SPEED!', '#6be6ff', 2.4);
      } else if (idx === 3) {
        this.addHeat(50, 'LOSE THE COPS AT PAY N WRAP!');
        this.mission = { kind: 'escape', title: 'ELF ESCAPE', timeLeft: 65, reward: 1800 };
        this.showBigBanner('MISSION: ELF ESCAPE', 'LOSE 3-STAR HEAT AT PAY N WRAP!', '#ff4d5a', 2.4);
      } else {
        const park = this.city.parks[0];
        const bots = [];
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const b = this.spawnPed('krampus', park.cx + Math.cos(a) * 85, park.cy + Math.sin(a) * 85);
          b.missionTarget = true; bots.push(b);
        }
        this.mission = { kind: 'rampage', title: 'PARK RAMPAGE', bots, done: 0, goal: 5, timeLeft: 60, reward: 1700 };
        this.showBigBanner('MISSION: PARK RAMPAGE', 'BUST 5 KRAMPUS BOTS IN PINE PARK!', '#ff9f43', 2.4);
      }
    }

    completeMission() {
      if (!this.mission) return;
      const rew = this.mission.reward;
      this.missionsDone++;
      this.cash += rew;
      playSfx('stageClear');
      this.faceGrinTimer = Math.max(this.faceGrinTimer, 2.4);
      this.showBigBanner('MISSION PASSED!', `RESPECT +$${rew}`, '#ffd13b', 2.8);
      this.mission = null;
      this.updateRecords();
    }

    hitsBuilding(x, y, rad) {
      if (x - rad < 8 || y - rad < 8 || x + rad > WORLD_W - 8 || y + rad > WORLD_H - 8) return true;
      for (const b of this.city.buildings) {
        if (x + rad > b.x && x - rad < b.x + b.w && y + rad > b.y && y - rad < b.y + b.h) return true;
      }
      return false;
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
        else if (code === 'Enter' || code === 'Space' || code === 'KeyF') { playSfx('confirm'); this.startRun(); }
        return;
      }
      if (this.state === 'playing') {
        if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
        if (code === 'KeyR') { this.cycleRadio(); return; }
        if (this.numPlayers === 1 && (code === 'KeyK' || code === 'KeyL' || code === 'ShiftRight' || code === 'Numpad0')) {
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
        if (ly >= 132 && ly <= 156) {
          if (lx >= 110 && lx <= 232) { this.numPlayers = 1; playSfx('select'); return; }
          if (lx >= 248 && lx <= 370) { this.numPlayers = 2; playSfx('select'); return; }
        }
        if (ly >= 186 && ly <= 220 && lx >= 120 && lx <= 360) { playSfx('confirm'); this.startRun(); }
      } else if (this.state === 'paused') {
        if (ly >= 164 && ly <= 190) {
          if (lx < W / 2) { playSfx('confirm'); this.startRun(); }
          else this.returnToTitle();
          return;
        }
        this.togglePause();
      } else if (this.state === 'gameOver') {
        if (ly >= 205) this.returnToTitle();
        else { playSfx('confirm'); this.startRun(); }
      }
    }

    handleGamepadMenus() {
      const [p0] = this.input.padStates;
      if (this.state === 'title') {
        if (p0) {
          if (p0.just.left || p0.just.right || p0.just.y || p0.just.view) { this.numPlayers = this.numPlayers === 1 ? 2 : 1; playSfx('select'); }
          if (p0.just.a || p0.just.start) { playSfx('confirm'); this.startRun(); return; }
          if (p0.just.b && this.shell) { this.shell.goHome(); return; }
        }
        if (this.input.isPad1Independent && this.input.isPad1Independent('start')) { this.numPlayers = 2; playSfx('select'); }
        return;
      }
      if (this.state === 'playing') {
        if (p0 && p0.just.start) { this.togglePause(); return; }
        if (p0 && p0.just.view) { this.cycleKnitMode(); this.notifyUI(); }
        if (p0 && p0.just.lb) this.cycleRadio();
        if (this.numPlayers === 1 && this.input.isPad1Independent && this.input.isPad1Independent('start')) this.dropInPlayer2();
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
      const p = this.players[pIdx];
      const inCar = !!(p && p.car);

      let mx = 0, my = 0, gas = false, brake = false, drift = false, fireHeld = false, carJust = false, radioJust = false;
      if (pIdx === 0) {
        if (held.has('KeyA') || (solo && held.has('ArrowLeft')) || th.left) mx -= 1;
        if (held.has('KeyD') || (solo && held.has('ArrowRight')) || th.right) mx += 1;
        if (held.has('KeyW') || (solo && held.has('ArrowUp')) || th.up) { my -= 1; gas = true; }
        if (held.has('KeyS') || (solo && held.has('ArrowDown')) || th.down) { my += 1; brake = true; }
        if (th.fire) gas = true;
        fireHeld = held.has('KeyF') || held.has('KeyX') || (solo && held.has('KeyJ')) || (!inCar && !!th.fire);
        drift = held.has('ShiftLeft') || held.has('Space') || !!th.drift;
        carJust = pressed.has('KeyE') || pressed.has('Enter') || !!tp.car;
        radioJust = !!tp.radio;
      } else {
        const kbOk = (code) => !(this.input.isKeyboardMirroringPad0 && this.input.isKeyboardMirroringPad0(code));
        if (held.has('ArrowLeft') && kbOk('ArrowLeft')) mx -= 1;
        if (held.has('ArrowRight') && kbOk('ArrowRight')) mx += 1;
        if (held.has('ArrowUp') && kbOk('ArrowUp')) { my -= 1; gas = true; }
        if (held.has('ArrowDown') && kbOk('ArrowDown')) { my += 1; brake = true; }
        fireHeld = held.has('KeyK') || held.has('KeyL');
        drift = held.has('ShiftRight');
        carJust = (pressed.has('Enter') && kbOk('Enter')) || pressed.has('KeyO');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) mx = -1;
        else if (pad.curr.right) mx = 1;
        if (pad.curr.up) { my = -1; gas = true; }
        else if (pad.curr.down) { my = 1; brake = true; }
        if (pad.curr.a || pad.curr.rt) gas = true;
        if (pad.curr.x || (!inCar && pad.curr.rt)) fireHeld = true;
        if (pad.curr.b || pad.curr.rb) drift = true;
        if (pad.just.y) carJust = true;
      }
      if (radioJust && pIdx === 0) this.cycleRadio();
      return { mx, my, gas, brake, drift, fireHeld, carJust };
    }

    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.cash))) {
        this.highScore = Math.floor(this.cash);
        this.newHighScore = true;
      }
      if (this.missionsDone > this.bestMissions) {
        this.bestMissions = this.missionsDone;
        saveBestMissions(this.bestMissions);
      }
      const stars = (this.cash >= 9000 || this.missionsDone >= 4) ? 3
        : (this.cash >= 4500 || this.missionsDone >= 2) ? 2
          : (this.cash >= 1500 || this.missionsDone >= 1) ? 1 : 0;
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
      this.sirenTick += dt;
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.faceOuchTimer > 0) this.faceOuchTimer = Math.max(0, this.faceOuchTimer - dt);
      if (this.faceGrinTimer > 0) this.faceGrinTimer = Math.max(0, this.faceGrinTimer - dt);
      if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.radioTimer > 0) this.radioTimer = Math.max(0, this.radioTimer - dt);
      if (this.bigBanner) {
        this.bigBanner.timer -= dt;
        if (this.bigBanner.timer <= 0) this.bigBanner = null;
      }

      for (const fl of this.snowflakes) {
        fl.y += fl.spd * dt; fl.x -= 8 * dt;
        if (fl.y > H) { fl.y = 0; fl.x = Math.random() * W; }
        if (fl.x < 0) fl.x = W;
      }

      if (this.state !== 'playing') return;

      if (this.wantedHeat > 0) {
        if (this.heatDecayDelay > 0) this.heatDecayDelay -= dt;
        else {
          this.wantedHeat = Math.max(0, this.wantedHeat - dt * 2.5);
          this.wantedStars = this.wantedHeat >= 85 ? 5 : this.wantedHeat >= 65 ? 4 : this.wantedHeat >= 45 ? 3 : this.wantedHeat >= 25 ? 2 : this.wantedHeat >= 10 ? 1 : 0;
          if (this.wantedStars < 5) this.chopper.active = false;
        }
      }

      for (const p of this.players) this.updatePlayer(p, dt);
      this.updateCars(dt);
      this.updatePedsAndCops(dt);
      this.updateChopperAndBombs(dt);
      this.updateShots(dt);
      this.updateMission(dt);
      this.updateParticlesAndPopups(dt);

      const p1 = this.players[0];
      if (p1) {
        const focusX = p1.car ? p1.car.x + p1.car.vx * 0.22 : p1.x;
        const focusY = p1.car ? p1.car.y + p1.car.vy * 0.22 : p1.y;
        const tx = clamp(focusX - W / 2, 0, WORLD_W - W);
        const ty = clamp(focusY - H / 2, 0, WORLD_H - H);
        this.camX += (tx - this.camX) * Math.min(1, dt * 8.5);
        this.camY += (ty - this.camY) * Math.min(1, dt * 8.5);
      }

      if (this.tick % 90 === 0 && this.cars.filter((c) => c.alive).length < 18) {
        const types = ['sleigh', 'van', 'snowmobile', 'cocoa', 'plow'];
        const line = ROAD_LINES[1 + Math.floor(Math.random() * 4)];
        const c = this.spawnCar(types[Math.floor(Math.random() * types.length)], line + 22, 120, Math.PI / 2, true);
        c.aiSpeed = 88;
      }
    }

    tryToggleCar(p) {
      if (p.carCd > 0) return;
      p.carCd = 0.35;

      if (p.car) {
        const c = p.car; c.driver = null; p.car = null;
        p.x = c.x - Math.sin(c.angle) * (c.h * 0.8 + 8);
        p.y = c.y + Math.cos(c.angle) * (c.h * 0.8 + 8);
        if (this.hitsBuilding(p.x, p.y, 7)) { p.x = c.x; p.y = c.y; }
        playSfx('select');
        return;
      }
      if (p.passengerCar) {
        const c = p.passengerCar; c.passenger = null; p.passengerCar = null;
        p.x = c.x + 14; p.y = c.y + 14;
        playSfx('select');
        return;
      }

      const nearPhone = this.city.phoneBooths.find((pb) => dist2(p.x, p.y, pb.x, pb.y) < 28);
      let bestCar = null, bestD = 38;
      for (const c of this.cars) {
        if (!c.alive || c.z > 6) continue;
        const d = dist2(p.x, p.y, c.x, c.y);
        if (d < bestD) { bestD = d; bestCar = c; }
      }

      if (bestCar) {
        if (bestCar.driver && bestCar.driver !== p && !bestCar.passenger) {
          bestCar.passenger = p; p.passengerCar = bestCar;
          playSfx('confirm');
          this.addPopup('RIDING SHOTGUN!', bestCar.x, bestCar.y - 16, '#3dff72');
          return;
        }
        if (bestCar.driver) return;

        if (bestCar.aiDriver) {
          bestCar.aiDriver = false; bestCar.aiCop = false;
          const ejected = this.spawnPed('elf', bestCar.x + 16, bestCar.y + 12);
          ejected.fleeTimer = 6.0;
          this.addPopup('HEY! MY SLEIGH!', ejected.x, ejected.y - 14, '#ffd13b');
          this.addHeat(bestCar.isPolice ? 26 : 12, bestCar.isPolice ? 'STOLE AN ELF CRUISER!' : null);
        } else if (bestCar.isPolice) {
          this.addHeat(24, 'STOLE AN ELF CRUISER!');
        }

        bestCar.driver = p; p.car = bestCar;
        if (p.index === 0) this.faceGrinTimer = Math.max(this.faceGrinTimer, 1.35);
        playSfx('confirm');
        this.addPopup(bestCar.name + '!', bestCar.x, bestCar.y - 16, '#ffd13b');
        return;
      }

      if (nearPhone && !this.mission) this.startNextMission();
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);
      if (p.carCd > 0) p.carCd = Math.max(0, p.carCd - dt);

      const inp = this.readPlayerInput(p.index);
      if (inp.carJust) this.tryToggleCar(p);

      if (p.car) {
        const c = p.car;
        p.x = c.x; p.y = c.y; p.angle = c.angle;
        this.driveCarWithInput(c, inp, dt);
        if (inp.fireHeld && p.fireCd <= 0) {
          this.fireSnowball(p, c.x + Math.cos(c.angle) * 18, c.y + Math.sin(c.angle) * 18, c.angle);
        }
        return;
      }
      if (p.passengerCar) {
        const c = p.passengerCar;
        p.x = c.x; p.y = c.y;
        const aim = (inp.mx || inp.my) ? Math.atan2(inp.my, inp.mx) : c.angle;
        if (inp.fireHeld && p.fireCd <= 0) this.fireSnowball(p, c.x, c.y, aim);
        return;
      }

      const spd = 112;
      if (inp.mx !== 0 || inp.my !== 0) {
        const mag = Math.hypot(inp.mx, inp.my) || 1;
        p.vx = (inp.mx / mag) * spd; p.vy = (inp.my / mag) * spd;
        p.angle = Math.atan2(p.vy, p.vx);
      } else { p.vx = 0; p.vy = 0; }

      const nx = p.x + p.vx * dt;
      if (!this.hitsBuilding(nx, p.y, 7)) p.x = nx;
      const ny = p.y + p.vy * dt;
      if (!this.hitsBuilding(p.x, ny, 7)) p.y = ny;

      if (inp.fireHeld && p.fireCd <= 0) {
        this.fireSnowball(p, p.x + Math.cos(p.angle) * 9, p.y + Math.sin(p.angle) * 9, p.angle);
      }
      if (!this.mission) {
        const pb = this.city.phoneBooths.find((b) => dist2(p.x, p.y, b.x, b.y) < 16);
        if (pb) this.startNextMission();
      }
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        if (dist2(p.x, p.y, pk.x, pk.y) < 15) {
          if (pk.type === 'cash') this.addCash(pk.amt, pk.x, pk.y);
          else { p.hearts = Math.min(p.maxHearts, p.hearts + 1); this.addPopup('COCOA +1 HP', pk.x, pk.y - 10, '#ff77a8'); }
          playSfx('pickup'); this.pickups.splice(i, 1);
        }
      }
    }

    fireSnowball(p, x, y, angle) {
      p.fireCd = 0.22;
      this.shots.push({
        x, y, vx: Math.cos(angle) * 320, vy: Math.sin(angle) * 320,
        owner: p.index, fromCop: false, life: 0.72,
      });
      playSfx('frost');
    }

    driveCarWithInput(c, inp, dt) {
      const fwdX = Math.cos(c.angle), fwdY = Math.sin(c.angle);
      let fwdSpd = c.vx * fwdX + c.vy * fwdY;
      let sideSpd = -c.vx * fwdY + c.vy * fwdX;

      if (c.z <= 0.1) {
        const turbo = inp.drift && inp.gas && Math.abs(fwdSpd) > 85;
        if (inp.gas) fwdSpd += c.accel * (turbo ? 1.15 : 1.0) * dt;
        else if (inp.brake) fwdSpd -= c.accel * 0.85 * dt;
        else fwdSpd *= Math.pow(0.28, dt);

        fwdSpd = clamp(fwdSpd, -c.maxSpd * 0.45, c.maxSpd * (turbo ? 1.15 : 1.0));
        const steerFactor = clamp(Math.abs(fwdSpd) / 55, 0, 1) * (fwdSpd >= 0 ? 1 : -1);
        c.angle = normAngle(c.angle + inp.mx * c.turn * (inp.drift ? 1.38 : 1.0) * steerFactor * dt);

        sideSpd *= Math.exp(-(inp.drift ? 1.8 : c.grip) * dt);
        c.drifting = inp.drift && Math.abs(fwdSpd) > 95 && Math.abs(inp.mx) > 0;
        c.boostFlame = turbo ? 0.18 : Math.max(0, c.boostFlame - dt);

        const nfX = Math.cos(c.angle), nfY = Math.sin(c.angle);
        c.vx = nfX * fwdSpd - nfY * sideSpd;
        c.vy = nfY * fwdSpd + nfX * sideSpd;

        if (c.drifting && this.tick % 2 === 0) {
          this.skids.push({ x: c.x - nfX * 9, y: c.y - nfY * 9, life: 4.5 });
          if (this.skids.length > 140) this.skids.shift();
        }
      }
    }

    updateCars(dt) {
      const p1 = this.players[0];

      for (const c of this.cars) {
        if (!c.alive) continue;

        if (!c.driver && c.aiDriver) {
          if (c.aiCop && p1) {
            const tx = p1.car ? p1.car.x : p1.x, ty = p1.car ? p1.car.y : p1.y;
            const diff = normAngle(Math.atan2(ty - c.y, tx - c.x) - c.angle);
            c.angle = normAngle(c.angle + clamp(diff, -c.turn * dt, c.turn * dt));
            c.vx = Math.cos(c.angle) * c.aiSpeed; c.vy = Math.sin(c.angle) * c.aiSpeed;
          } else {
            c.aiTurnCd = Math.max(0, c.aiTurnCd - dt);
            const nearIx = ROAD_LINES.some((rx) => Math.abs(c.x - rx) < 28) && ROAD_LINES.some((ry) => Math.abs(c.y - ry) < 28);
            if (nearIx && c.aiTurnCd <= 0 && Math.random() < (c.aiTarget ? 0.08 : 0.04)) {
              c.angle = normAngle(c.angle + (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2));
              c.aiTurnCd = 2.0;
            }
            c.vx = Math.cos(c.angle) * c.aiSpeed; c.vy = Math.sin(c.angle) * c.aiSpeed;
          }
        } else if (!c.driver) {
          c.vx *= Math.pow(0.08, dt); c.vy *= Math.pow(0.08, dt);
        }

        if (c.z > 0 || c.vz > 0) {
          c.z += c.vz * dt; c.vz -= 290 * dt;
          c.stuntDist += Math.hypot(c.vx, c.vy) * dt;
          if (c.z <= 0) {
            c.z = 0; c.vz = 0;
            if (c.stuntAir && c.driver) {
              c.stuntAir = false;
              const bonus = Math.min(900, Math.round(c.stuntDist * 2.5));
              this.addCash(bonus, c.x, c.y - 16, `STUNT JUMP! +$${bonus}`);
              this.spawnBurst(c.x, c.y, '#ffd13b', 16);
              this.triggerShake(0.2, 3.0); playSfx('unlock');
              if (this.mission && this.mission.kind === 'stunt') {
                this.mission.done++;
                if (this.mission.done >= this.mission.goal) this.completeMission();
              }
            }
          }
        } else if (c.driver) {
          const spd = Math.hypot(c.vx, c.vy);
          if (spd > 130) {
            for (const r of this.city.ramps) {
              if (Math.abs(c.x - r.x) < r.w / 2 && Math.abs(c.y - r.y) < r.h / 2) {
                c.vz = 148 + spd * 0.25; c.z = 1; c.stuntAir = true; c.stuntDist = 0;
                playSfx('jump'); this.addPopup('AIRTIME!!', c.x, c.y - 16, '#6be6ff');
                break;
              }
            }
          }
        }

        const rad = c.h * 0.55;
        const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
        if (c.z < 12 && this.hitsBuilding(nx, c.y, rad)) {
          if (Math.abs(c.vx) > 110 && c.driver) {
            c.hp -= 8; this.triggerShake(0.12, 2.0); playSfx('creak');
            if (c.driver.index === 0) this.faceOuchTimer = Math.max(this.faceOuchTimer, 0.45);
          }
          c.vx = -c.vx * 0.4;
          if (c.aiDriver) c.angle = normAngle(c.angle + Math.PI / 2);
        } else c.x = nx;
        if (c.z < 12 && this.hitsBuilding(c.x, ny, rad)) {
          if (Math.abs(c.vy) > 110 && c.driver) {
            c.hp -= 8; this.triggerShake(0.12, 2.0); playSfx('creak');
            if (c.driver.index === 0) this.faceOuchTimer = Math.max(this.faceOuchTimer, 0.45);
          }
          c.vy = -c.vy * 0.4;
          if (c.aiDriver) c.angle = normAngle(c.angle + Math.PI / 2);
        } else c.y = ny;

        if (c.driver && c.z <= 1) {
          for (const g of this.city.garages) {
            if (Math.abs(c.x - g.x) < g.rx && Math.abs(c.y - g.y) < g.ry && (this.wantedStars > 0 || c.hp < c.maxHp)) {
              const paint = City.PAINT_COLORS[Math.floor(Math.random() * City.PAINT_COLORS.length)];
              c.color = paint.color; c.trim = paint.trim; c.roof = paint.roof; c.hp = c.maxHp;
              playSfx('unlock'); this.spawnBurst(c.x, c.y, '#3dff72', 20);
              this.addPopup(`PAY N WRAP: ${paint.name}!`, c.x, c.y - 20, '#3dff72');
              this.clearHeat('WANTED CLEARED!');
              if (c.driver.index === 0) this.faceGrinTimer = Math.max(this.faceGrinTimer, 1.7);
              if (this.mission && this.mission.kind === 'escape') this.completeMission();
            }
          }
        }

        if (c.driver && Math.hypot(c.vx, c.vy) > 45) {
          for (const sm of this.city.snowmen) {
            if (sm.alive && dist2(c.x, c.y, sm.x, sm.y) < 18) {
              sm.alive = false; this.addCash(100, sm.x, sm.y - 10, 'SMASH +$100!');
              this.spawnBurst(sm.x, sm.y, '#ffffff', 12); playSfx('enemyPop', 1);
            }
          }
        }

        for (const other of this.cars) {
          if (other === c || !other.alive || c.id > other.id || c.z > 10 || other.z > 10) continue;
          const d = dist2(c.x, c.y, other.x, other.y);
          const minD = (c.h + other.h) * 0.65;
          if (d < minD && d > 0.1) {
            const nxC = (other.x - c.x) / d, nyC = (other.y - c.y) / d, push = (minD - d) * 0.55;
            c.x -= nxC * push; c.y -= nyC * push; other.x += nxC * push; other.y += nyC * push;
            const relSpd = Math.hypot(c.vx - other.vx, c.vy - other.vy);
            if (relSpd > 65) {
              const dmg = Math.min(28, relSpd * 0.12);
              c.hp -= dmg / c.mass; other.hp -= dmg / other.mass; playSfx('creak');
              this.spawnBurst((c.x + other.x) / 2, (c.y + other.y) / 2, '#ffd13b', 6);
              if (c.driver && other.isPolice) this.addHeat(14, 'RAMMED AN ELF CRUISER!');
              if (other.driver && c.isPolice) this.addHeat(14, 'RAMMED AN ELF CRUISER!');
              if (c.driver) this.triggerShake(0.12, 2.5);
            }
            const tvx = c.vx * 0.5 + other.vx * 0.5, tvy = c.vy * 0.5 + other.vy * 0.5;
            c.vx = tvx - nxC * 45 / c.mass; c.vy = tvy - nyC * 45 / c.mass;
            other.vx = tvx + nxC * 45 / other.mass; other.vy = tvy + nyC * 45 / other.mass;
          }
        }
        if (c.hp <= 0) this.popCarConfetti(c);
      }
    }

    popCarConfetti(c) {
      c.alive = false; playSfx('emp'); this.triggerShake(0.32, 5.0);
      const cols = ['#ff4d5a', '#ffd13b', '#3dff72', '#6be6ff', '#ffffff'];
      for (let i = 0; i < 26; i++) this.spawnBurst(c.x, c.y, cols[i % cols.length], 1);
      this.addPopup('CONFETTI BOOM!', c.x, c.y - 16, '#ffd13b');
      if (c.driver) { const p = c.driver; c.driver = null; p.car = null; p.x = c.x + 16; p.y = c.y; this.hurtPlayer(p); }
      if (c.passenger) { const p = c.passenger; c.passenger = null; p.passengerCar = null; p.x = c.x - 16; p.y = c.y; }
      if (c.aiTarget && this.mission && this.mission.kind === 'chase') this.completeMission();
      else if (c.aiCop) this.addCash(250, c.x, c.y - 10, 'CRUISER POPPED +$250!');
    }

    updatePedsAndCops(dt) {
      const p1 = this.players[0];
      if (!p1) return;

      for (const ped of this.peds) {
        if (!ped.alive) continue;
        ped.animTime += dt;
        if (ped.stunTimer > 0) { ped.stunTimer -= dt; continue; }
        if (ped.fleeTimer > 0) { ped.fleeTimer -= dt; ped.angle = Math.atan2(ped.y - p1.y, ped.x - p1.x); }
        else if (this.tick % 90 === 0) ped.angle += (Math.random() - 0.5) * 1.4;
        const spd = ped.fleeTimer > 0 ? ped.speed * 1.5 : ped.speed;
        const nx = ped.x + Math.cos(ped.angle) * spd * dt, ny = ped.y + Math.sin(ped.angle) * spd * dt;
        if (!this.hitsBuilding(nx, ny, 5)) { ped.x = nx; ped.y = ny; }
        else ped.angle += Math.PI * 0.75;

        for (const c of this.cars) {
          if (!c.alive || !c.driver || c.z > 8) continue;
          if (Math.hypot(c.vx, c.vy) > 55 && dist2(c.x, c.y, ped.x, ped.y) < 16) {
            if (ped.kind === 'krampus') this.bustKrampus(ped);
            else {
              ped.fleeTimer = 5.0; ped.x += Math.cos(c.angle + 1.5) * 18; ped.y += Math.sin(c.angle + 1.5) * 18;
              this.addHeat(8); this.addPopup('WHOA WATCH IT!', ped.x, ped.y - 12, '#ffd13b');
            }
          }
        }
      }

      let pinnedByCop = false;
      for (const cop of this.cops) {
        if (!cop.alive) continue;
        cop.animTime += dt;
        if (cop.stunTimer > 0) { cop.stunTimer -= dt; continue; }
        const tx = p1.car ? p1.car.x : p1.x, ty = p1.car ? p1.car.y : p1.y;
        const d = dist2(cop.x, cop.y, tx, ty);
        cop.angle = Math.atan2(ty - cop.y, tx - cop.x);
        if (d > 14 && d < 360) {
          const nx = cop.x + Math.cos(cop.angle) * cop.speed * dt, ny = cop.y + Math.sin(cop.angle) * cop.speed * dt;
          if (!this.hitsBuilding(nx, ny, 5)) { cop.x = nx; cop.y = ny; }
        }
        if (d < 22 && (!p1.car || Math.hypot(p1.car.vx, p1.car.vy) < 35)) pinnedByCop = true;
        cop.shootCd -= dt;
        if (cop.shootCd <= 0 && d < 150 && this.wantedStars >= 1) {
          cop.shootCd = 2.4;
          this.shots.push({ x: cop.x, y: cop.y, vx: Math.cos(cop.angle) * 210, vy: Math.sin(cop.angle) * 210, owner: -1, fromCop: true, life: 0.9 });
        }
      }
      if (this.wantedStars >= 2 && p1.car && Math.hypot(p1.car.vx, p1.car.vy) < 30) {
        if (this.cars.some((c) => c.alive && c.aiCop && dist2(c.x, c.y, p1.car.x, p1.car.y) < 32)) pinnedByCop = true;
      }

      if (pinnedByCop && this.wantedStars >= 1) {
        this.bustProgress += dt;
        if (this.bustProgress >= 1.25) this.triggerBustedOrSnowedOut('BUSTED!', 'ELF POLICE FINED YOU -$200!');
      } else this.bustProgress = Math.max(0, this.bustProgress - dt * 1.5);
    }

    bustKrampus(ped) {
      ped.alive = false; playSfx('enemyPop', 2); this.spawnBurst(ped.x, ped.y, '#ff4d5a', 12);
      this.addCash(150, ped.x, ped.y - 12, 'KRAMPUS BUSTED +$150');
      if (this.mission && this.mission.kind === 'rampage' && ped.missionTarget) {
        this.mission.done++;
        if (this.mission.done >= this.mission.goal) this.completeMission();
      }
    }

    updateChopperAndBombs(dt) {
      const p1 = this.players[0];
      if (this.chopper.active && p1) {
        const tx = p1.car ? p1.car.x : p1.x, ty = p1.car ? p1.car.y : p1.y;
        this.chopper.x += (tx - this.chopper.x) * Math.min(1, dt * 1.8);
        this.chopper.y += (ty - this.chopper.y) * Math.min(1, dt * 1.8);
        this.chopper.bombCd -= dt;
        if (this.chopper.bombCd <= 0 && dist2(this.chopper.x, this.chopper.y, tx, ty) < 120) {
          this.chopper.bombCd = 3.2;
          this.bombs.push({ x: tx + (Math.random() - 0.5) * 40, y: ty + (Math.random() - 0.5) * 40, timer: 1.5 });
        }
      }
      for (let i = this.bombs.length - 1; i >= 0; i--) {
        const b = this.bombs[i]; b.timer -= dt;
        if (b.timer <= 0) {
          playSfx('emp'); this.triggerShake(0.25, 4.0);
          this.spawnBurst(b.x, b.y, '#ffffff', 18); this.spawnBurst(b.x, b.y, '#6be6ff', 12);
          for (const p of this.players) {
            if (p.alive && dist2(p.x, p.y, b.x, b.y) < 34) {
              if (p.car) p.car.hp -= 35;
              else this.hurtPlayer(p);
            }
          }
          this.bombs.splice(i, 1);
        }
      }
    }

    updateShots(dt) {
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const s = this.shots[i];
        s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
        let dead = s.life <= 0 || this.hitsBuilding(s.x, s.y, 2);
        if (!dead && s.fromCop) {
          for (const p of this.players) {
            if (p.alive && !p.car && p.invuln <= 0 && dist2(p.x, p.y, s.x, s.y) < 10) { this.hurtPlayer(p); dead = true; break; }
          }
        } else if (!dead) {
          for (const ped of this.peds) {
            if (ped.alive && dist2(ped.x, ped.y, s.x, s.y) < 10) {
              dead = true;
              if (ped.kind === 'krampus') { ped.hp--; if (ped.hp <= 0) this.bustKrampus(ped); }
              else { ped.fleeTimer = 5.0; this.addHeat(10); this.addPopup('BRRR!', ped.x, ped.y - 10, '#6be6ff'); }
              break;
            }
          }
          if (!dead) {
            for (const cop of this.cops) {
              if (cop.alive && dist2(cop.x, cop.y, s.x, s.y) < 10) {
                dead = true; cop.stunTimer = 3.0; this.addHeat(12); this.addPopup('SNOWED!', cop.x, cop.y - 10, '#6be6ff'); break;
              }
            }
          }
          if (!dead) {
            for (const c of this.cars) {
              if (c.alive && !c.driver && dist2(c.x, c.y, s.x, s.y) < 16) {
                dead = true; c.hp -= 16; if (c.isPolice) this.addHeat(12); this.spawnBurst(s.x, s.y, '#6be6ff', 5); break;
              }
            }
          }
        }
        if (dead) this.shots.splice(i, 1);
      }
    }

    updateMission(dt) {
      const m = this.mission;
      if (!m) return;
      m.timeLeft -= dt;
      if (m.timeLeft <= 0) {
        playSfx('hurt');
        this.showBigBanner('MISSION FAILED!', 'OUT OF TIME - HIT ANY GREEN PAYPHONE!', '#ff4d5a', 2.4);
        this.mission = null; return;
      }
      const p1 = this.players[0];
      if (m.kind === 'deliver' && p1) {
        for (const t of m.targets) {
          if (!t.done && dist2(p1.x, p1.y, t.x, t.y) < 34) {
            t.done = true; m.done++; playSfx('giftDrop');
            this.spawnBurst(t.x, t.y, '#3dff72', 16);
            this.addPopup(`DELIVERED ${m.done}/${m.goal}!`, t.x, t.y - 14, '#3dff72');
            if (m.done >= m.goal) this.completeMission();
          }
        }
      } else if (m.kind === 'chase' && (!m.targetCar || !m.targetCar.alive)) this.completeMission();
    }

    hurtPlayer(p) {
      if (p.invuln > 0) return;
      p.hearts--; p.invuln = 1.6; playSfx('hurt');
      if (p.index === 0) this.faceOuchTimer = 0.85;
      this.triggerShake(0.2, 3.0); this.spawnBurst(p.x, p.y, '#ff4d5a', 10);
      if (p.hearts <= 0) this.triggerBustedOrSnowedOut('SNOWED OUT!', 'WARMED UP AT NORTH POLE CLINIC!');
    }

    triggerBustedOrSnowedOut(title, sub) {
      this.strikesLeft--; this.cash = Math.max(0, this.cash - 200);
      this.mission = null; this.clearHeat(''); playSfx('gameOver');
      if (this.strikesLeft <= 0) {
        this.state = 'gameOver'; Audio.stopBgm(); this.updateRecords(); this.notifyUI(); return;
      }
      this.showBigBanner(title, `${sub} (${this.strikesLeft} CHANCES LEFT)`, '#ff4d5a', 2.8);
      for (const p of this.players) {
        if (p.car) { p.car.driver = null; p.car = null; }
        if (p.passengerCar) { p.passengerCar.passenger = null; p.passengerCar = null; }
        p.x = 1220 + p.index * 20; p.y = 512; p.hearts = p.maxHearts; p.invuln = 3.0; p.alive = true;
      }
    }

    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = 22 + Math.random() * 68;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, life: 0.35 + Math.random() * 0.25 });
      }
    }
    addPopup(text, x, y, color = '#ffd13b') { this.popups.push({ text, x, y, color, life: 1.25 }); }
    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }

    updateParticlesAndPopups(dt) {
      for (let i = this.skids.length - 1; i >= 0; i--) { this.skids[i].life -= dt; if (this.skids[i].life <= 0) this.skids.splice(i, 1); }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i]; pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i]; pop.life -= dt; pop.y -= 18 * dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.fillStyle = '#1b263b'; ctx.fillRect(0, 0, W, H);
      const sx = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeMag) : 0;
      const sy = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeMag) : 0;
      const ox = -Math.round(this.camX) + sx, oy = -Math.round(this.camY) + sy;

      ctx.save(); ctx.translate(ox, oy);
      this.renderStreetsAndParks(ctx);
      this.renderVehiclesAndPeds(ctx);
      ctx.restore();

      this.render25DBuildings(ctx, ox, oy);

      ctx.save(); ctx.translate(ox, oy);
      this.renderWorldOverlays(ctx);
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (const fl of this.snowflakes) ctx.fillRect(Math.round(fl.x), Math.round(fl.y), 1.5, 1.5);

      if (this.wantedStars >= 2 && this.state === 'playing') {
        ctx.strokeStyle = Math.floor(this.tick / 10) % 2 === 0 ? 'rgba(255, 45, 70, 0.45)' : 'rgba(56, 180, 255, 0.45)';
        ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4); ctx.lineWidth = 1;
      }

      this.renderHUD(ctx);
      if (this.state === 'title') this.renderTitle(ctx);
      else if (this.state === 'paused') this.renderPause(ctx);
      else if (this.state === 'gameOver') this.renderGameOver(ctx);

      CoreSprites.present(this.displayCtx, this.buf, this.knitMode, SCALE);
    }

    renderStreetsAndParks(ctx) {
      const vx0 = this.camX - 80, vx1 = this.camX + W + 80;
      const vy0 = this.camY - 80, vy1 = this.camY + H + 80;
      ctx.fillStyle = '#d6e6f7';
      ctx.fillRect(Math.max(0, vx0), Math.max(0, vy0), Math.min(WORLD_W, vx1) - Math.max(0, vx0), Math.min(WORLD_H, vy1) - Math.max(0, vy0));
      ctx.fillStyle = '#232d42';
      for (const r of ROAD_LINES) { ctx.fillRect(r - 60, 0, 120, WORLD_H); ctx.fillRect(0, r - 60, WORLD_W, 120); }
      ctx.fillStyle = '#ffd13b';
      for (const r of ROAD_LINES) {
        for (let p = 140; p < WORLD_W - 100; p += 28) {
          if (!ROAD_LINES.some((k) => Math.abs(p - k) < 68)) { ctx.fillRect(r - 1, p, 2, 14); ctx.fillRect(p, r - 1, 14, 2); }
        }
      }
      for (const pk of this.city.parks) {
        if (pk.x + pk.w < vx0 || pk.x > vx1 || pk.y + pk.h < vy0 || pk.y > vy1) continue;
        ctx.fillStyle = '#1b5e36'; ctx.fillRect(pk.x, pk.y, pk.w, pk.h);
        ctx.strokeStyle = '#eef8ff'; ctx.lineWidth = 3; ctx.strokeRect(pk.x + 2, pk.y + 2, pk.w - 4, pk.h - 4); ctx.lineWidth = 1;
        ctx.fillStyle = '#8fa6c9'; ctx.fillRect(pk.cx - 12, pk.y + 4, 24, pk.h - 8); ctx.fillRect(pk.x + 4, pk.cy - 12, pk.w - 8, 24);
      }
      ctx.fillStyle = 'rgba(12, 18, 30, 0.55)';
      for (const sk of this.skids) ctx.fillRect(Math.round(sk.x), Math.round(sk.y), 3, 3);
      for (const g of this.city.garages) {
        ctx.fillStyle = 'rgba(61, 255, 114, 0.25)'; ctx.fillRect(g.x - g.rx, g.y - g.ry, g.rx * 2, g.ry * 2);
        ctx.strokeStyle = '#3dff72'; ctx.lineWidth = 2; ctx.strokeRect(g.x - g.rx, g.y - g.ry, g.rx * 2, g.ry * 2); ctx.lineWidth = 1;
        Font.draw(ctx, "PAY 'N' WRAP", g.x, g.y - 4, '#3dff72', 1, 'center', '#080e1c');
      }
      for (const r of this.city.ramps) {
        if (r.x + 40 < vx0 || r.x - 40 > vx1 || r.y + 40 < vy0 || r.y - 40 > vy1) continue;
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h);
        ctx.fillStyle = '#d92128'; ctx.fillRect(r.x - r.w / 2 + 4, r.y - r.h / 2 + 4, r.w - 8, r.h - 8);
        Font.draw(ctx, 'JUMP', r.x, r.y - 3, '#ffffff', 1, 'center');
      }
      for (const pb of this.city.phoneBooths) {
        if (pb.x < vx0 || pb.x > vx1 || pb.y < vy0 || pb.y > vy1) continue;
        if (!this.mission) {
          ctx.strokeStyle = '#3dff72';
          ctx.beginPath(); ctx.arc(pb.x, pb.y, 10 + Math.sin(this.tick * 0.2) * 3, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = '#1fa845'; ctx.fillRect(pb.x - 6, pb.y - 6, 12, 12);
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(pb.x - 3, pb.y - 3, 6, 6);
      }
      if (this.mission && this.mission.kind === 'deliver') {
        for (const t of this.mission.targets) {
          if (t.done) continue;
          const r = 18 + Math.sin(this.tick * 0.22) * 4;
          ctx.fillStyle = 'rgba(255, 209, 59, 0.28)'; ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
        }
      }
      for (const sm of this.city.snowmen) {
        if (!sm.alive || sm.x < vx0 || sm.x > vx1 || sm.y < vy0 || sm.y > vy1) continue;
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sm.x, sm.y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d92128'; ctx.fillRect(sm.x - 4, sm.y - 3, 8, 2);
        ctx.fillStyle = '#ff7b1c'; ctx.fillRect(sm.x + 2, sm.y - 1, 4, 2);
      }
      for (const tr of this.city.trees) {
        if (tr.x < vx0 || tr.x > vx1 || tr.y < vy0 || tr.y > vy1) continue;
        const rad = tr.giant ? 24 : 11;
        ctx.fillStyle = '#124a26'; ctx.beginPath(); ctx.arc(tr.x + 3, tr.y + 3, rad, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1fa845'; ctx.beginPath(); ctx.arc(tr.x, tr.y, rad, 0, Math.PI * 2); ctx.fill();
        if (tr.giant) {
          const bulbs = ['#ff4d5a', '#ffd13b', '#6be6ff', '#ffffff'];
          for (let k = 0; k < 8; k++) {
            const a = k * (Math.PI / 4) + this.tick * 0.02;
            ctx.fillStyle = bulbs[(k + Math.floor(this.tick / 10)) % 4];
            ctx.fillRect(Math.round(tr.x + Math.cos(a) * 14), Math.round(tr.y + Math.sin(a) * 14), 3, 3);
          }
          ctx.fillStyle = '#ffd13b'; ctx.beginPath(); ctx.arc(tr.x, tr.y, 5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    renderVehiclesAndPeds(ctx) {
      const vx0 = this.camX - 70, vx1 = this.camX + W + 70;
      const vy0 = this.camY - 70, vy1 = this.camY + H + 70;
      const drawPerson = (x, y, angle, animTime, col, role = 'elf', opts = {}) => {
        if (x < vx0 || x > vx1 || y < vy0 || y > vy1) return;
        const moving = !!opts.moving;
        const fleeing = !!opts.fleeing;
        const stunned = !!opts.stunned;
        const aiming = !!opts.aiming;
        const coat = role === 'santa' ? '#d92128' : role === 'elfP2' ? '#1fa845' : role === 'cop' ? '#1b3563' : role === 'krampus' ? '#6b1224' : col;
        const handCol = role === 'santa' ? '#ffffff' : role === 'elfP2' ? '#ffd13b' : role === 'cop' ? '#141e33' : role === 'krampus' ? '#ff9f43' : '#ffe0c2';

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath(); ctx.arc(x + 1.8, y + 2.2, 6.0, 0, Math.PI * 2); ctx.fill();

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);

        const stride = (moving && !stunned) ? Math.sin(animTime * 11) * 3.0 : 0;
        const armSwing = stunned ? 0 : fleeing ? Math.sin(animTime * 18) * 2.6 : (moving ? Math.sin(animTime * 11) * 3.2 : 0);

        // Stepping boots peeking front & back when walking
        if (moving && !stunned) {
          ctx.fillStyle = '#121826';
          ctx.fillRect(stride - 1.6, -3.5, 3.4, 2.2);
          ctx.fillRect(-stride - 1.6, 1.3, 3.4, 2.2);
        }

        // Swinging top-down arms + hands/mittens!
        const hasBlaster = role === 'santa' || role === 'elfP2' || role === 'cop';
        let lx, ly, rx, ry;
        if (fleeing) {
          lx = 6.2 + armSwing * 0.5; ly = -6.4;
          rx = 6.2 - armSwing * 0.5; ry = 6.4;
        } else {
          lx = 2.6 - armSwing; ly = -6.8;
          rx = hasBlaster ? (5.8 + (aiming ? 1.8 : 0)) : (2.6 + armSwing);
          ry = hasBlaster ? 4.8 : 6.8;
        }

        const drawArm = (sx, sy, ex, ey) => {
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#0c1120'; ctx.lineWidth = 3.8;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.strokeStyle = coat; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.fillStyle = handCol;
          ctx.beginPath(); ctx.arc(ex, ey, 1.7, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#0c1120'; ctx.lineWidth = 0.8; ctx.stroke();
        };
        drawArm(0, -4.5, lx, ly);
        drawArm(0, 4.5, rx, ry);

        // Frost blaster / police baton in right hand
        if (hasBlaster && !fleeing) {
          ctx.fillStyle = role === 'cop' ? '#38b6ff' : '#6be6ff';
          ctx.fillRect(rx + 0.6, ry - 1.0, 3.8, 2.0);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(rx + 3.2, ry - 0.7, 1.4, 1.4);
        }

        // Top-down oval shoulders / torso
        ctx.save();
        ctx.scale(0.62, 1.0);
        ctx.fillStyle = coat;
        ctx.beginPath(); ctx.arc(0, 0, 5.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0c1120'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.restore();

        if (role === 'santa') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(1.6, -4.2, 1.5, 8.4);
        } else if (role === 'cop') {
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(-0.8, -4.6, 1.8, 1.6);
          ctx.fillRect(-0.8, 3.0, 1.8, 1.6);
        }

        // Head facing forward (+x)
        ctx.fillStyle = role === 'krampus' ? '#3b1520' : '#ffe0c2';
        ctx.beginPath(); ctx.arc(1.1, 0, 2.7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0c1120'; ctx.lineWidth = 1.0; ctx.stroke();

        // Holiday hats / horns so every role reads at a glance
        if (role === 'santa') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(2.8, 0, 1.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#d92128';
          ctx.beginPath(); ctx.arc(-0.5, 0, 2.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0.6, -2.5, 1.3, 5.0);
          ctx.beginPath(); ctx.arc(-3.6, 0.9, 1.4, 0, Math.PI * 2); ctx.fill();
        } else if (role === 'elfP2') {
          ctx.fillStyle = '#1fa845';
          ctx.beginPath(); ctx.arc(-0.4, 0, 2.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(0.6, -2.3, 1.1, 4.6);
          ctx.beginPath(); ctx.arc(-3.4, 0, 1.3, 0, Math.PI * 2); ctx.fill();
        } else if (role === 'cop') {
          ctx.fillStyle = '#0d1b38';
          ctx.fillRect(2.3, -2.1, 1.9, 4.2);
          ctx.fillStyle = '#1b3563';
          ctx.beginPath(); ctx.arc(0.3, 0, 2.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(1.2, -0.7, 1.3, 1.4);
        } else if (role === 'krampus') {
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(0.8, -4.4, 2.2, 1.6);
          ctx.fillRect(0.8, 2.8, 2.2, 1.6);
          ctx.fillStyle = '#ff4d5a';
          ctx.fillRect(2.5, -1.3, 1.1, 0.9);
          ctx.fillRect(2.5, 0.4, 1.1, 0.9);
        } else {
          ctx.fillStyle = '#243454';
          ctx.beginPath(); ctx.arc(-0.3, 0, 2.3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0.6, -2.1, 1.0, 4.2);
          ctx.beginPath(); ctx.arc(-2.3, 0, 1.1, 0, Math.PI * 2); ctx.fill();
        }

        if (stunned) {
          const sa = this.tick * 0.25;
          ctx.fillStyle = '#6be6ff';
          ctx.fillRect(Math.cos(sa) * 5 - 1, Math.sin(sa) * 5 - 1, 2, 2);
          ctx.fillStyle = '#ffd13b';
          ctx.fillRect(Math.cos(sa + Math.PI) * 5 - 1, Math.sin(sa + Math.PI) * 5 - 1, 2, 2);
        }

        ctx.restore();
      };
      for (const ped of this.peds) {
        if (ped.alive) {
          drawPerson(ped.x, ped.y, ped.angle, ped.animTime, ped.color, ped.kind === 'krampus' ? 'krampus' : 'elf', {
            moving: ped.stunTimer <= 0, fleeing: ped.fleeTimer > 0, stunned: ped.stunTimer > 0,
          });
        }
      }
      for (const cop of this.cops) {
        if (cop.alive) {
          drawPerson(cop.x, cop.y, cop.angle, cop.animTime, '#2962ff', 'cop', {
            moving: cop.stunTimer <= 0, stunned: cop.stunTimer > 0, aiming: cop.shootCd > 1.8,
          });
        }
      }
      for (const p of this.players) {
        if (p.alive && !p.car && !p.passengerCar && (p.invuln <= 0 || Math.floor(this.tick / 4) % 2 === 0)) {
          drawPerson(p.x, p.y, p.angle, p.animTime, '#d92128', p.isElf ? 'elfP2' : 'santa', {
            moving: Math.hypot(p.vx, p.vy) > 5, aiming: p.fireCd > 0.05,
          });
        }
      }

      const ordered = this.cars.filter((c) => c.alive && c.x > vx0 && c.x < vx1 && c.y > vy0 && c.y < vy1).sort((a, b) => a.z - b.z);
      for (const c of ordered) {
        const sc = 1 + c.z * 0.012;
        ctx.save(); ctx.translate(c.x + 3 + c.z * 0.4, c.y + 4 + c.z * 0.4); ctx.rotate(c.angle);
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore();

        ctx.save(); ctx.translate(c.x, c.y - c.z * 0.6); ctx.rotate(c.angle); ctx.scale(sc, sc);
        ctx.fillStyle = 'rgba(255, 244, 175, 0.22)';
        ctx.beginPath(); ctx.moveTo(c.w / 2, -c.h * 0.35); ctx.lineTo(c.w / 2 + 46, -c.h * 1.1);
        ctx.lineTo(c.w / 2 + 46, c.h * 1.1); ctx.lineTo(c.w / 2, c.h * 0.35); ctx.closePath(); ctx.fill();

        ctx.fillStyle = c.color; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.strokeStyle = '#0c1120'; ctx.lineWidth = 1.2; ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.fillStyle = '#88e5ff'; ctx.fillRect(c.w * 0.08, -c.h * 0.38, c.w * 0.22, c.h * 0.76);
        ctx.fillStyle = c.roof; ctx.fillRect(-c.w * 0.32, -c.h * 0.36, c.w * 0.42, c.h * 0.72);
        ctx.fillStyle = c.trim; ctx.fillRect(-c.w / 2, -2, c.w, 4);
        if (c.isPolice) {
          const fl = Math.floor(this.tick / 6) % 2 === 0;
          ctx.fillStyle = fl ? '#ff2a3c' : '#38b6ff'; ctx.fillRect(-2, -c.h * 0.34, 4, c.h * 0.34);
          ctx.fillStyle = fl ? '#38b6ff' : '#ff2a3c'; ctx.fillRect(-2, 0, 4, c.h * 0.34);
        }
        if (c.boostFlame > 0) { ctx.fillStyle = '#ffd13b'; ctx.fillRect(-c.w / 2 - 7, -4, 7, 8); }
        ctx.restore();

        if (c.hp < c.maxHp * 0.35 && this.tick % 6 === 0) {
          this.particles.push({ x: c.x, y: c.y, vx: (Math.random() - 0.5) * 18, vy: -18, color: '#9cb2db', life: 0.5 });
        }
      }
      for (const s of this.shots) {
        ctx.fillStyle = s.fromCop ? '#ff4d5a' : '#ffffff'; ctx.beginPath(); ctx.arc(s.x, s.y, 2.8, 0, Math.PI * 2); ctx.fill();
      }
      for (const b of this.bombs) {
        ctx.strokeStyle = '#ff4d5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, 12 + b.timer * 14, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
        ctx.fillStyle = 'rgba(255, 77, 90, 0.28)'; ctx.beginPath(); ctx.arc(b.x, b.y, 22, 0, Math.PI * 2); ctx.fill();
      }
      for (const pt of this.particles) { ctx.fillStyle = pt.color; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2.5, 2.5); }
    }

    render25DBuildings(ctx, ox, oy) {
      const cx = W / 2, cy = H / 2;
      for (const b of this.city.buildings) {
        const bx = b.x + ox, by = b.y + oy;
        if (bx + b.w < -70 || bx > W + 70 || by + b.h < -70 || by > H + 70) continue;
        const k = b.height * 0.0028;
        const proj = (px, py) => [px + (px - cx) * k, py + (py - cy) * k];
        const [rx0, ry0] = proj(bx, by), [rx1, ry1] = proj(bx + b.w, by);
        const [rx2, ry2] = proj(bx + b.w, by + b.h), [rx3, ry3] = proj(bx, by + b.h);
        const drawQuad = (x1, y1, x2, y2, x3, y3, x4, y4, fill) => {
          ctx.fillStyle = fill; ctx.beginPath();
          ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
          ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(8, 12, 24, 0.5)'; ctx.stroke();
        };
        if (ry0 > by) drawQuad(bx, by, bx + b.w, by, rx1, ry1, rx0, ry0, b.color);
        if (ry3 < by + b.h) drawQuad(bx, by + b.h, bx + b.w, by + b.h, rx2, ry2, rx3, ry3, b.color);
        if (rx0 > bx) drawQuad(bx, by, bx, by + b.h, rx3, ry3, rx0, ry0, b.color);
        if (rx1 < bx + b.w) drawQuad(bx + b.w, by, bx + b.w, by + b.h, rx2, ry2, rx1, ry1, b.color);

        ctx.fillStyle = '#dcebfa'; ctx.fillRect(rx0, ry0, rx1 - rx0, ry3 - ry0);
        ctx.fillStyle = b.roof; ctx.fillRect(rx0 + 4, ry0 + 4, Math.max(4, rx1 - rx0 - 8), Math.max(4, ry3 - ry0 - 8));
        ctx.strokeStyle = '#121b30'; ctx.strokeRect(rx0 + 0.5, ry0 + 0.5, rx1 - rx0 - 1, ry3 - ry0 - 1);
        if (b.name) Font.draw(ctx, b.name, Math.round((rx0 + rx1) / 2), Math.round((ry0 + ry3) / 2 - 3), '#ffffff', 1, 'center', '#091020');
      }
    }

    renderWorldOverlays(ctx) {
      if (this.chopper.active) {
        ctx.fillStyle = 'rgba(255, 248, 180, 0.25)'; ctx.beginPath(); ctx.arc(this.chopper.x, this.chopper.y, 44, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(this.chopper.x, this.chopper.y, 44, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      }

      const p1 = this.players[0];
      if (p1 && p1.alive && this.state === 'playing') {
        let gx = null, gy = null, gCol = '#ffd13b';
        if (this.mission) {
          if (this.mission.kind === 'deliver') {
            const nt = this.mission.targets.find((t) => !t.done);
            if (nt) { gx = nt.x; gy = nt.y; gCol = '#ffd13b'; }
          } else if (this.mission.kind === 'chase' && this.mission.targetCar && this.mission.targetCar.alive) {
            gx = this.mission.targetCar.x; gy = this.mission.targetCar.y; gCol = '#3dff72';
          } else if (this.mission.kind === 'escape') {
            const ng = this.city.garages.reduce((a, b) => (dist2(p1.x, p1.y, a.x, a.y) < dist2(p1.x, p1.y, b.x, b.y) ? a : b));
            gx = ng.x; gy = ng.y; gCol = '#6be6ff';
          } else if (this.mission.kind === 'rampage') {
            const nb = this.mission.bots.find((b) => b.alive);
            if (nb) { gx = nb.x; gy = nb.y; gCol = '#ff9f43'; }
          } else if (this.mission.kind === 'stunt') {
            const nr = this.city.ramps.reduce((a, b) => (dist2(p1.x, p1.y, a.x, a.y) < dist2(p1.x, p1.y, b.x, b.y) ? a : b));
            gx = nr.x; gy = nr.y; gCol = '#6be6ff';
          }
        } else if (this.wantedStars >= 3) {
          const ng = this.city.garages.reduce((a, b) => (dist2(p1.x, p1.y, a.x, a.y) < dist2(p1.x, p1.y, b.x, b.y) ? a : b));
          gx = ng.x; gy = ng.y; gCol = '#6be6ff';
        }
        if (gx !== null && dist2(p1.x, p1.y, gx, gy) > 52) {
          const ang = Math.atan2(gy - p1.y, gx - p1.x);
          const ax = p1.x + Math.cos(ang) * 28, ay = p1.y + Math.sin(ang) * 28;
          ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang); ctx.fillStyle = gCol;
          ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -5); ctx.lineTo(-2, 0); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        if (!p1.car) {
          const nearCar = this.cars.find((c) => c.alive && dist2(p1.x, p1.y, c.x, c.y) < 38);
          if (nearCar) Font.draw(ctx, `[E/Y] ${nearCar.name}`, nearCar.x, nearCar.y - 16, '#ffd13b', 1, 'center', '#080e1c');
        }
      }

      for (const pop of this.popups) {
        Font.draw(ctx, pop.text, Math.round(pop.x), Math.round(pop.y), pop.color, 1, 'center', '#080e1c');
      }
    }

    renderSantaAvatar(ctx, px, py, size = 40) {
      const p1 = this.players[0];
      const hearts = p1 ? p1.hearts : 5;
      const car = p1 && p1.car;
      const carSpd = car ? Math.hypot(car.vx, car.vy) : 0;
      const onFootMoving = p1 && !car && Math.hypot(p1.vx, p1.vy) > 5;

      const isDead = this.state === 'gameOver' || hearts <= 0;
      const isOuch = !isDead && this.faceOuchTimer > 0;
      const isGrin = !isDead && !isOuch && this.faceGrinTimer > 0;
      const isRage = !isDead && !isOuch && p1 && p1.fireCd > 0.04;
      const isShades = !isDead && !isOuch && car && (car.drifting || car.stuntAir || carSpd > 215);
      const isCritical = !isDead && hearts <= 1;
      const dmg = isDead ? 3 : hearts <= 1 ? 3 : hearts <= 2 ? 2 : hearts <= 3 ? 1 : 0;

      // Classic DOOM chunky steel-bevel portrait frame
      const sirenFlash = this.wantedStars >= 2 && Math.floor(this.tick / 7) % 2 === 0;
      const borderCol = isOuch || (isCritical && Math.floor(this.tick / 8) % 2 === 0)
        ? '#ff4d5a'
        : isGrin ? '#ffd13b'
          : this.wantedStars >= 2 ? (sirenFlash ? '#ff2a3c' : '#38b6ff')
            : '#4d6aa8';

      ctx.fillStyle = '#090e1b';
      ctx.fillRect(px, py, size, size);
      ctx.strokeStyle = borderCol;
      ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
      // Inner metallic bevel
      ctx.fillStyle = '#738ec4';
      ctx.fillRect(px + 1, py + 1, size - 2, 1);
      ctx.fillRect(px + 1, py + 1, 1, size - 2);
      ctx.fillStyle = '#141e36';
      ctx.fillRect(px + 1, py + size - 2, size - 2, 1);
      ctx.fillRect(px + size - 2, py + 1, 1, size - 2);
      // Corner rivets
      ctx.fillStyle = '#b4c9f2';
      ctx.fillRect(px + 1, py + 1, 1, 1);
      ctx.fillRect(px + size - 2, py + 1, 1, 1);
      ctx.fillRect(px + 1, py + size - 2, 1, 1);
      ctx.fillRect(px + size - 2, py + size - 2, 1, 1);

      const inner = size - 4; // 36x36 viewport
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 2, py + 2, inner, inner);
      ctx.clip();
      ctx.translate(px + 2, py + 2);

      // Doom mugshot backdrop
      ctx.fillStyle = '#121b30';
      ctx.fillRect(0, 0, inner, inner);
      ctx.fillStyle = '#1a2745';
      ctx.fillRect(4, 0, inner - 8, inner);
      ctx.fillStyle = '#213257';
      ctx.fillRect(10, 0, inner - 20, inner);
      ctx.fillStyle = 'rgba(6, 10, 20, 0.25)';
      for (let sy = 2; sy < inner; sy += 4) ctx.fillRect(0, sy, inner, 1);

      if (isDead) {
        ctx.fillStyle = 'rgba(130, 16, 28, 0.55)';
        ctx.fillRect(0, 0, inner, inner);
      } else if (isOuch) {
        ctx.fillStyle = 'rgba(235, 36, 48, 0.52)';
        ctx.fillRect(0, 0, inner, inner);
      } else if (isGrin) {
        ctx.fillStyle = 'rgba(255, 209, 59, 0.20)';
        ctx.fillRect(0, 0, inner, inner);
      } else if (this.wantedStars >= 2) {
        ctx.fillStyle = sirenFlash ? 'rgba(255, 42, 60, 0.24)' : 'rgba(56, 182, 255, 0.24)';
        ctx.fillRect(0, 0, inner / 2, inner);
        ctx.fillStyle = sirenFlash ? 'rgba(56, 182, 255, 0.24)' : 'rgba(255, 42, 60, 0.24)';
        ctx.fillRect(inner / 2, 0, inner / 2, inner);
      } else if (isCritical && Math.floor(this.tick / 10) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 42, 60, 0.22)';
        ctx.fillRect(0, 0, inner, inner);
      }

      // Subtle head bob / hit jolt
      const jx = isOuch ? Math.round(Math.sin(this.tick * 2.1) * 1.4) : 0;
      const jy = isDead ? 2
        : (car && carSpd > 65) ? Math.round(Math.sin(this.tick * 0.95) * 0.6)
          : onFootMoving ? Math.round(Math.sin(p1.animTime * 11) * 0.65)
            : 0;
      ctx.translate(jx, jy);

      // Shoulders / Red Santa suit collar
      ctx.fillStyle = '#0b1020'; ctx.fillRect(4, 29, 28, 9);
      ctx.fillStyle = '#c41822'; ctx.fillRect(5, 30, 26, 8);
      ctx.fillStyle = '#e6222c'; ctx.fillRect(6, 30, 7, 5);
      ctx.fillStyle = '#8f1018'; ctx.fillRect(24, 30, 7, 7);
      ctx.fillStyle = '#ffd13b'; ctx.fillRect(8, 32, 2, 2); ctx.fillRect(26, 32, 2, 2);

      // Ears
      ctx.fillStyle = '#0b1020'; ctx.fillRect(6, 16, 3, 5); ctx.fillRect(27, 16, 3, 5);
      ctx.fillStyle = '#f0b58e'; ctx.fillRect(7, 17, 2, 3);
      ctx.fillStyle = '#d99a73'; ctx.fillRect(27, 17, 2, 3);

      // Face / Head
      ctx.fillStyle = '#0b1020'; ctx.fillRect(8, 12, 20, 14);
      ctx.fillStyle = '#ffd4ae'; ctx.fillRect(9, 13, 18, 12);
      ctx.fillStyle = '#e3a87f'; ctx.fillRect(9, 13, 18, 2); // hat brim shadow
      ctx.fillStyle = '#ebb68d'; ctx.fillRect(24, 15, 3, 7); // cheek shading
      ctx.fillStyle = '#f78d9c'; ctx.fillRect(10, 19, 4, 2); ctx.fillRect(22, 19, 4, 2); // rosy cheeks

      // Cartoon battle-scuff shiner when battered (<= 2 hearts)
      if (dmg >= 2) {
        ctx.fillStyle = '#5b4b8a'; ctx.fillRect(10, 18, 5, 2);
        ctx.fillStyle = '#7c63a8'; ctx.fillRect(11, 19, 3, 1);
      }

      // Full fluffy white Santa beard
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(7, 20, 22, 8);
      ctx.fillRect(9, 27, 18, 5);
      ctx.fillRect(12, 31, 12, 3);
      ctx.fillRect(15, 33, 6, 2);

      ctx.fillStyle = '#f5f8ff';
      ctx.fillRect(8, 20, 20, 7);
      ctx.fillRect(10, 26, 16, 5);
      ctx.fillRect(13, 30, 10, 3);
      ctx.fillRect(16, 32, 4, 2);

      // Beard shading tufts for 16-bit volume
      ctx.fillStyle = '#c8d6eb';
      ctx.fillRect(8, 24, 3, 3); ctx.fillRect(25, 24, 3, 3);
      ctx.fillRect(10, 29, 3, 2); ctx.fillRect(23, 29, 3, 2);
      ctx.fillRect(13, 31, 10, 1); ctx.fillRect(16, 33, 4, 1);
      ctx.fillStyle = '#dce6f5';
      ctx.fillRect(14, 28, 8, 2);
      if (dmg >= 2) {
        // Scruffy beard notch when beat up
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(10, 27, 1, 2);
        ctx.fillRect(24, 26, 1, 2);
      }

      // Reactive Doom mouth inside beard
      if (isDead) {
        ctx.fillStyle = '#2b0d14'; ctx.fillRect(14, 24, 8, 3);
        ctx.fillStyle = '#0b1020'; ctx.fillRect(18, 26, 5, 4);
        ctx.fillStyle = '#ff6680'; ctx.fillRect(19, 26, 3, 3);
      } else if (isOuch) {
        ctx.fillStyle = '#0b1020'; ctx.fillRect(14, 23, 8, 6);
        ctx.fillStyle = '#4f101b'; ctx.fillRect(15, 24, 6, 4);
        ctx.fillStyle = '#ff5c72'; ctx.fillRect(16, 26, 4, 2);
      } else if (isGrin) {
        // Classic Doom evil grin!
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(12, 23, 12, 4);
        ctx.fillRect(11, 22, 2, 2);
        ctx.fillRect(23, 22, 2, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(13, 24, 10, 2);
        ctx.fillStyle = '#ffe999';
        ctx.fillRect(14, 24, 2, 1);
      } else if (isRage || this.wantedStars >= 4) {
        // Classic Doom chaingun gritted teeth!
        ctx.fillStyle = '#0b1020'; ctx.fillRect(12, 23, 12, 5);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(13, 24, 10, 3);
        ctx.fillStyle = '#6e222e';
        ctx.fillRect(15, 24, 1, 3); ctx.fillRect(18, 24, 1, 3); ctx.fillRect(21, 24, 1, 3);
        ctx.fillStyle = 'rgba(11, 16, 32, 0.45)';
        ctx.fillRect(13, 25, 10, 1);
      } else if (dmg >= 2) {
        // Gritty battered scowl
        ctx.fillStyle = '#3b121b'; ctx.fillRect(14, 24, 8, 3);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(15, 24, 6, 1);
        ctx.fillStyle = '#3b121b'; ctx.fillRect(19, 24, 1, 1);
      } else {
        // Jolly tough smirk
        ctx.fillStyle = '#591a24'; ctx.fillRect(15, 24, 6, 2);
        ctx.fillStyle = '#f78d9c'; ctx.fillRect(16, 25, 4, 1);
      }

      // Swooping Santa mustache + rosy nose
      ctx.fillStyle = '#b9c9e3';
      ctx.fillRect(10, 22, 7, 2); ctx.fillRect(19, 22, 7, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(11, 21, 6, 2); ctx.fillRect(19, 21, 6, 2); ctx.fillRect(16, 21, 4, 2);
      ctx.fillRect(9, 22, 2, 1); ctx.fillRect(25, 22, 2, 1);

      ctx.fillStyle = '#d16358'; ctx.fillRect(16, 20, 4, 1);
      ctx.fillStyle = '#ff8c7a'; ctx.fillRect(16, 18, 4, 2);
      ctx.fillStyle = '#ffe8e0'; ctx.fillRect(17, 18, 1, 1);

      // Doom-style glancing eyes (tracks steering/movement or scans left-center-right!)
      const vxMove = car ? car.vx : (p1 ? p1.vx : 0);
      let lookX = 0;
      if (Math.abs(vxMove) > 30) lookX = vxMove < 0 ? -1 : 1;
      else {
        const scanSeq = [0, 0, -1, 0, 0, 1, 0];
        lookX = scanSeq[Math.floor(this.tick / 55) % scanSeq.length];
      }
      const blinking = !isDead && !isOuch && !isRage && !isShades && (this.tick % 210 >= 205);

      if (isDead) {
        // Classic X_X eyes
        ctx.fillStyle = '#0b1020';
        for (let k = 0; k < 4; k++) {
          ctx.fillRect(11 + k, 15 + k, 1, 1); ctx.fillRect(14 - k, 15 + k, 1, 1);
          ctx.fillRect(21 + k, 15 + k, 1, 1); ctx.fillRect(24 - k, 15 + k, 1, 1);
        }
        ctx.fillStyle = '#ff4d5a';
        ctx.fillRect(12, 16, 2, 2); ctx.fillRect(22, 16, 2, 2);
      } else if (isShades) {
        // Deal-With-It turbo drift / stunt shades!
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(8, 16, 2, 1); ctx.fillRect(26, 16, 2, 1);
        ctx.fillRect(10, 15, 7, 4); ctx.fillRect(17, 16, 2, 1); ctx.fillRect(19, 15, 7, 4);
        ctx.fillStyle = '#18243d';
        ctx.fillRect(11, 16, 5, 2); ctx.fillRect(20, 16, 5, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(11, 16, 1, 1); ctx.fillRect(12, 17, 1, 1);
        ctx.fillRect(20, 16, 1, 1); ctx.fillRect(21, 17, 1, 1);
        ctx.fillStyle = '#6be6ff';
        ctx.fillRect(13, 16, 1, 1); ctx.fillRect(22, 16, 1, 1);
      } else if (blinking) {
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(11, 17, 4, 1); ctx.fillRect(21, 17, 4, 1);
      } else if (isOuch) {
        ctx.fillStyle = '#0b1020'; ctx.fillRect(10, 14, 6, 5); ctx.fillRect(20, 14, 6, 5);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(11, 15, 4, 3); ctx.fillRect(21, 15, 4, 3);
        ctx.fillStyle = '#0b1020'; ctx.fillRect(12, 16, 2, 1); ctx.fillRect(22, 16, 2, 1);
      } else {
        const eyeY = isCritical ? 15 : 16;
        const eyeH = isCritical ? 4 : 3;
        ctx.fillStyle = '#c98c66'; ctx.fillRect(11, eyeY - 1, 4, 1); ctx.fillRect(21, eyeY - 1, 4, 1);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(11, eyeY, 4, eyeH); ctx.fillRect(21, eyeY, 4, eyeH);
        const pxL = clamp(12 + lookX, 11, 13);
        const pxR = clamp(22 + lookX, 21, 23);
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(pxL, eyeY + (isCritical ? 1 : 0), 2, 2);
        ctx.fillRect(pxR, eyeY + (isCritical ? 1 : 0), 2, 2);
        if (isRage) {
          ctx.fillStyle = '#6be6ff';
          ctx.fillRect(pxL, eyeY, 1, 1); ctx.fillRect(pxR, eyeY, 1, 1);
        }
      }

      // Expressive bushy white eyebrows
      ctx.fillStyle = '#ffffff';
      if (isRage || this.wantedStars >= 2 || (dmg >= 1 && !isGrin && !isOuch && !isCritical)) {
        // V-shaped Doom battle scowl!
        ctx.fillRect(10, 14, 3, 2); ctx.fillRect(13, 15, 3, 1);
        ctx.fillRect(23, 14, 3, 2); ctx.fillRect(20, 15, 3, 1);
      } else if (isOuch || isCritical) {
        ctx.fillRect(10, 13, 5, 2); ctx.fillRect(21, 13, 5, 2);
      } else if (isGrin) {
        ctx.fillRect(10, 14, 5, 2); ctx.fillRect(21, 13, 5, 2);
      } else {
        ctx.fillRect(10, 14, 5, 2); ctx.fillRect(21, 14, 5, 2);
        ctx.fillStyle = '#b8cae6';
        ctx.fillRect(10, 15, 5, 1); ctx.fillRect(21, 15, 5, 1);
      }

      // Classic red Santa hat + dangling pom-pom (crooked when battered!)
      const hs = dmg >= 2 ? 1 : 0;
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(12 + hs, 1, 14, 4);
      ctx.fillRect(8 + hs, 3, 20, 6);
      ctx.fillRect(25, 4, 6, 5);
      ctx.fillRect(27, 6, 6, 5);

      ctx.fillStyle = '#d92128';
      ctx.fillRect(13 + hs, 2, 12, 3);
      ctx.fillRect(9 + hs, 4, 18, 5);
      ctx.fillRect(25, 5, 5, 4);
      ctx.fillRect(28, 7, 4, 3);
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(13 + hs, 2, 5, 2);
      ctx.fillRect(10 + hs, 4, 5, 3);
      ctx.fillStyle = '#9e121b';
      ctx.fillRect(23 + hs, 4, 4, 4);

      // Fluffy white hat brim (sits cleanly above eyebrows)
      ctx.fillStyle = '#0b1020'; ctx.fillRect(6, 7, 24, 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(7, 8, 22, 4);
      ctx.fillStyle = '#c8d6eb'; ctx.fillRect(7, 11, 22, 1);

      // Dangling pom-pom on right
      ctx.fillStyle = '#0b1020'; ctx.fillRect(28, 8, 6, 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(29, 9, 4, 4);
      ctx.fillStyle = '#c4d4eb'; ctx.fillRect(29, 12, 4, 1);

      // Slapstick battle-damage props (Band-Aid, Snowball Splat, Sweat Drop)
      if (dmg >= 1) {
        // Band-Aid plaster on right cheek
        ctx.fillStyle = '#8c5a2b'; ctx.fillRect(21, 19, 6, 3);
        ctx.fillStyle = '#f5c989'; ctx.fillRect(22, 20, 4, 1);
        ctx.fillStyle = '#d99d55'; ctx.fillRect(23, 20, 2, 1);
      }
      if (dmg >= 2) {
        // Snowball splat stuck on hat brim!
        ctx.fillStyle = '#7ec8ff'; ctx.fillRect(9, 6, 5, 4);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(10, 7, 3, 3); ctx.fillRect(11, 10, 2, 1);
      }
      if (!isDead && (isCritical || this.wantedStars >= 3)) {
        // Animated sweat drop on temple
        const swY = 13 + (Math.floor(this.tick / 12) % 3);
        ctx.fillStyle = '#38b6ff'; ctx.fillRect(25, swY, 2, 3);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(25, swY, 1, 1);
      }

      ctx.restore();
    }

    renderHUD(ctx) {
      const p1 = this.players[0];
      // DOOM-style reactive Santa portrait on far left of HUD bar
      this.renderSantaAvatar(ctx, 6, 6, 40);

      // Stats panel right beside Santa's portrait
      ctx.fillStyle = 'rgba(8, 13, 26, 0.84)'; ctx.fillRect(46, 6, 178, 40);
      ctx.strokeStyle = '#3c5488'; ctx.strokeRect(46.5, 6.5, 177, 39);
      Font.draw(ctx, fmtCash(this.cash), 52, 10, '#3dff72', 1, 'left');
      Font.draw(ctx, `TRIES:${this.strikesLeft}`, 218, 10, '#ffd13b', 1, 'right');

      if (p1) {
        for (let h = 0; h < p1.maxHearts; h++) {
          const spr = h < p1.hearts ? this.common.heart : this.common.heartEmpty;
          const img = spr && (spr.right || spr);
          if (img) ctx.drawImage(img, 50 + h * 10, 22);
        }
        if (p1.car) {
          Font.draw(ctx, p1.car.name, 105, 23, '#6be6ff', 1, 'left');
          ctx.fillStyle = '#1f2d4d'; ctx.fillRect(52, 36, 166, 5);
          const hpF = clamp(p1.car.hp / p1.car.maxHp, 0, 1);
          ctx.fillStyle = hpF < 0.3 ? '#ff4d5a' : '#3dff72';
          ctx.fillRect(52, 36, Math.round(166 * hpF), 5);
        } else {
          Font.draw(ctx, 'ON FOOT - [E/Y] CAR', 105, 23, '#b7c8ea', 1, 'left');
          Font.draw(ctx, this.gamepadActive ? 'BLAST [X]  RADIO [LB]' : 'BLAST [F/X]  RADIO [R]', 52, 35, '#7c94bf', 1, 'left');
        }
      }

      ctx.fillStyle = 'rgba(8, 13, 26, 0.8)'; ctx.fillRect(W - 142, 6, 136, this.mission ? 38 : 24);
      ctx.strokeStyle = this.wantedStars > 0 ? '#ff4d5a' : '#3c5488';
      ctx.strokeRect(W - 141.5, 6.5, 135, this.mission ? 37 : 23);
      Font.draw(ctx, 'NAUGHTY', W - 135, 11, this.wantedStars > 0 ? '#ff4d5a' : '#8fa6c9', 1, 'left');
      for (let s = 1; s <= 5; s++) {
        const lit = s <= this.wantedStars;
        const col = lit ? (Math.floor(this.tick / 8) % 2 === 0 ? '#ffd13b' : '#ff4d5a') : '#2b3a5c';
        Font.draw(ctx, '*', W - 82 + s * 13, 10, col, 2, 'center');
      }
      if (this.mission) Font.draw(ctx, `${this.mission.title} ${Math.ceil(this.mission.timeLeft)}S`, W - 74, 29, '#3dff72', 1, 'center');

      const rx = 8, ry = H - 68, rs = 60, sc = rs / WORLD_W;
      ctx.fillStyle = 'rgba(8, 13, 26, 0.88)'; ctx.fillRect(rx, ry, rs, rs);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1.5; ctx.strokeRect(rx, ry, rs, rs); ctx.lineWidth = 1;
      ctx.fillStyle = '#33456b';
      for (const line of ROAD_LINES) { ctx.fillRect(rx + line * sc - 1, ry, 2, rs); ctx.fillRect(rx, ry + line * sc - 1, rs, 2); }
      ctx.fillStyle = '#6be6ff';
      for (const g of this.city.garages) ctx.fillRect(rx + g.x * sc - 2, ry + g.y * sc - 2, 4, 4);
      if (!this.mission) {
        ctx.fillStyle = '#3dff72';
        for (const pb of this.city.phoneBooths) ctx.fillRect(rx + pb.x * sc - 1.5, ry + pb.y * sc - 1.5, 3, 3);
      } else if (this.mission.kind === 'deliver') {
        ctx.fillStyle = '#ffd13b';
        for (const t of this.mission.targets) if (!t.done) ctx.fillRect(rx + t.x * sc - 2, ry + t.y * sc - 2, 4, 4);
      } else if (this.mission.kind === 'chase' && this.mission.targetCar && this.mission.targetCar.alive) {
        ctx.fillStyle = '#3dff72';
        ctx.fillRect(rx + this.mission.targetCar.x * sc - 2, ry + this.mission.targetCar.y * sc - 2, 4, 4);
      } else if (this.mission.kind === 'rampage') {
        ctx.fillStyle = '#ff9f43';
        for (const b of this.mission.bots) if (b.alive) ctx.fillRect(rx + b.x * sc - 2, ry + b.y * sc - 2, 4, 4);
      }
      ctx.fillStyle = Math.floor(this.tick / 6) % 2 === 0 ? '#ff2a3c' : '#38b6ff';
      for (const c of this.cars) if (c.alive && c.aiCop) ctx.fillRect(rx + c.x * sc - 1.5, ry + c.y * sc - 1.5, 3, 3);
      if (p1) { ctx.fillStyle = '#ffffff'; ctx.fillRect(rx + p1.x * sc - 2, ry + p1.y * sc - 2, 4, 4); }

      if (this.radioTimer > 0) {
        const rw = Font.measure(this.radioToast, 1) + 14;
        ctx.fillStyle = 'rgba(8, 13, 26, 0.86)'; ctx.fillRect(Math.round((W - rw) / 2), 50, rw, 13);
        ctx.strokeStyle = '#6be6ff'; ctx.strokeRect(Math.round((W - rw) / 2) + 0.5, 50.5, rw - 1, 12);
        Font.draw(ctx, this.radioToast, W / 2, 53, '#6be6ff', 1, 'center');
      }
      else if (this.bannerTimer > 0 && this.state === 'playing') {
        const bw = Math.min(W - 36, Math.max(Font.measure(this.bannerText, 1) + 18, 170));
        ctx.fillStyle = 'rgba(8, 13, 26, 0.86)'; ctx.fillRect(Math.round((W - bw) / 2), H - 22, bw, 14);
        ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(Math.round((W - bw) / 2) + 0.5, H - 21.5, bw - 1, 13);
        Font.draw(ctx, this.bannerText, W / 2, H - 18, '#ffd13b', 1, 'center');
      }

      if (this.bigBanner && this.state === 'playing') {
        ctx.fillStyle = 'rgba(6, 10, 22, 0.72)'; ctx.fillRect(0, 96, W, 62);
        Font.draw(ctx, this.bigBanner.title, W / 2, 108, this.bigBanner.color, 2, 'center', '#090d1a');
        Font.draw(ctx, this.bigBanner.sub, W / 2, 136, '#ffffff', 1, 'center', '#090d1a');
      }
    }

    renderTitle(ctx) {
      ctx.fillStyle = 'rgba(6, 11, 24, 0.84)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38'; ctx.fillRect(32, 18, W - 64, H - 36);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 2; ctx.strokeRect(33, 19, W - 66, H - 38);

      Font.draw(ctx, 'GRAND THEFT SLEIGH', W / 2, 32, '#ffd13b', 2, 'center', '#7a1219');
      Font.draw(ctx, 'NORTH POLE CITY - OPEN WORLD SANDBOX, MISSIONS & 5-STAR COPS!', W / 2, 58, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'HIJACK ANY RIDE - HIT STUNT RAMPS - LOSE HEAT AT PAY N WRAP!', W / 2, 74, '#3dff72', 1, 'center');

      // Mini animated Sleigh vs Elf Police Cruiser chase showcase on title!
      const chaseX = 110 + ((this.tick * 2) % 260);
      ctx.fillStyle = '#232d42'; ctx.fillRect(68, 92, W - 136, 30);
      ctx.fillStyle = '#ffd13b'; for (let x = 76; x < W - 76; x += 24) ctx.fillRect(x, 106, 12, 2);
      // Red Turbo Sleigh leading
      ctx.fillStyle = '#e6222c'; ctx.fillRect(chaseX, 99, 28, 14);
      ctx.fillStyle = '#ffd13b'; ctx.fillRect(chaseX, 104, 28, 4);
      ctx.fillStyle = '#8ce8ff'; ctx.fillRect(chaseX + 18, 101, 7, 10);
      // Flashing Elf Police Cruiser chasing!
      const copX = Math.max(72, chaseX - 46);
      ctx.fillStyle = '#1b3563'; ctx.fillRect(copX, 99, 28, 14);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(copX + 7, 101, 14, 10);
      ctx.fillStyle = Math.floor(this.tick / 6) % 2 === 0 ? '#ff2a3c' : '#38b6ff'; ctx.fillRect(copX + 12, 101, 4, 5);
      ctx.fillStyle = Math.floor(this.tick / 6) % 2 === 0 ? '#38b6ff' : '#ff2a3c'; ctx.fillRect(copX + 12, 106, 4, 5);

      const drawBtn = (x, y, w, lbl, active) => {
        ctx.fillStyle = active ? '#d92128' : '#1a294d'; ctx.fillRect(x, y, w, 22);
        ctx.strokeStyle = active ? '#ffd13b' : '#4a6496'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 21);
        Font.draw(ctx, lbl, x + w / 2, y + 8, active ? '#ffd13b' : '#b8c9eb', 1, 'center');
      };
      drawBtn(112, 134, 118, '1P SANTA [1]', this.numPlayers === 1);
      drawBtn(250, 134, 118, '2P SHOTGUN [2]', this.numPlayers === 2);

      Font.draw(ctx,
        this.gamepadActive ? 'DRIVE: STICK+A/RT - DRIFT: B - HIJACK/PHONE: Y - BLAST: X - RADIO: LB' : 'WASD: DRIVE - SPACE/SHIFT: DRIFT - E: HIJACK/PHONE - F: BLAST - R: RADIO',
        W / 2, 168, '#dceaff', 1, 'center'
      );

      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#157d32'; ctx.fillRect(130, 188, 220, 26);
      ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(130.5, 188.5, 219, 25);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO HIT THE STREETS!' : 'CLICK OR ENTER TO HIT THE STREETS!', W / 2, 198, '#ffffff', 1, 'center');
      Font.draw(ctx, `BEST CASH ${fmtCash(this.highScore)}  *  BEST MISSIONS ${this.bestMissions}`, W / 2, 225, '#ffd13b', 1, 'center');
    }

    renderPause(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 26, 0.8)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111d38'; ctx.fillRect(62, 62, W - 124, 146);
      ctx.strokeStyle = '#ffd13b'; ctx.strokeRect(62.5, 62.5, W - 125, 145);
      Font.draw(ctx, 'PAUSED', W / 2, 76, '#ffd13b', 2, 'center');
      Font.draw(ctx, 'ANSWER GREEN PAYPHONES FOR MISSIONS & BIG CASH!', W / 2, 110, '#3dff72', 1, 'center');
      Font.draw(ctx, 'DRIVE INTO PAY N WRAP (CYAN ON RADAR) TO CLEAR COPS!', W / 2, 126, '#6be6ff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] RESUME - [X] RESTART - [B] TITLE' : '[P/SPACE] RESUME - [R] RESTART - [T] TITLE', W / 2, 158, '#ffffff', 1, 'center');
      Font.draw(ctx, `[M] MUTE - [B] MUSIC - [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, 180, '#ffd13b', 1, 'center');
    }

    renderGameOver(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.86)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111a33'; ctx.fillRect(74, 52, W - 148, 166);
      ctx.strokeStyle = '#ff4d5a'; ctx.strokeRect(74.5, 52.5, W - 149, 165);
      Font.draw(ctx, 'BUSTED!', W / 2, 68, '#ff4d5a', 2, 'center');
      Font.draw(ctx, `FINAL CASH ${fmtCash(this.cash)}   MISSIONS ${this.missionsDone}`, W / 2, 108, '#ffd13b', 1, 'center');
      Font.draw(ctx, `BEST CASH ${fmtCash(this.highScore)}`, W / 2, 128, '#ffffff', 1, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW NORTH POLE LEGEND!', W / 2, 146, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A/START] BACK ON THE STREETS' : '[ENTER / CLICK] BACK ON THE STREETS', W / 2, 174, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#ffffff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] TITLE SCREEN' : '[T] TITLE SCREEN', W / 2, 198, '#9cb2db', 1, 'center');
    }
  }

  global.GrandTheftSleighGame = GrandTheftSleighGame;
})(window);
