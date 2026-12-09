(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.SantaSurvivorsSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'santa-survivors';
  const W = 480;
  const H = 270;
  const HUD_H = 26;
  const SCALE = 3;
  const ARENA_W = 840;
  const ARENA_H = 560;
  const WALL_PAD = 22;

  const HERO_DEFS = [
    { id: 'santa',   name: 'FROST SANTA',   elem: 'ice',  tag: 'ICE MACHINE GUN',   color: '#6be6ff', speed: 102 },
    { id: 'elf',     name: 'COCOA ELF',     elem: 'fire', tag: 'FIREBALL BLASTER',  color: '#ff7b3b', speed: 112 },
    { id: 'snowman', name: 'SPARK SNOWMAN', elem: 'zap',  tag: 'CHAIN LIGHTS ZAP',  color: '#ffd13b', speed: 106 },
  ];

  const ENEMY_DEFS = {
    ginger:     { w: 12, h: 13, hp: 18,  speed: 38, score: 40,  xp: 2, sprite: 'ginger',     weak: null,   shoot: null },
    bat:        { w: 14, h: 10, hp: 11,  speed: 62, score: 50,  xp: 2, sprite: 'bat',        weak: null,   shoot: null },
    golem:      { w: 14, h: 14, hp: 42,  speed: 28, score: 90,  xp: 4, sprite: 'golem',      weak: 'fire', shoot: 'iceOrb',   shootCd: 3.1 },
    fruitcake:  { w: 14, h: 13, hp: 34,  speed: 46, score: 100, xp: 4, sprite: 'fruitcake',  weak: 'ice',  shoot: 'fireOrb',  shootCd: 2.7 },
    nutcracker: { w: 14, h: 15, hp: 50,  speed: 34, score: 120, xp: 5, sprite: 'nutcracker', weak: 'zap',  shoot: 'tinShot',  shootCd: 2.4 },
  };

  const BOSS_SCHEDULE = [
    {
      time: 42, tier: 1, id: 'megaGinger', name: 'MEGA GINGERBREAD', sprite: 'ginger', scale: 1.9,
      w: 24, h: 25, hp: 540, speed: 46, score: 1200, barColor: '#e59a54',
      weak: null, pattern: 'crumbRing', shootCd: 1.9, bulletSpd: 96,
      chargeCd: 7.5, chargeSpd: 185, summon: 'ginger', summonCount: 2,
    },
    {
      time: 84, tier: 2, id: 'megaGolem', name: 'MEGA SNOW GOLEM', sprite: 'golem', scale: 1.95,
      w: 26, h: 26, hp: 1200, speed: 44, score: 1800, barColor: '#6be6ff',
      weak: 'fire', pattern: 'frostFan', shootCd: 1.65, bulletSpd: 112,
      chargeCd: 6.2, chargeSpd: 215, summon: 'golem', summonCount: 2,
    },
    {
      time: 126, tier: 3, id: 'megaNutcracker', name: 'MEGA NUTCRACKER KING', sprite: 'nutcracker', scale: 2.0,
      w: 26, h: 28, hp: 2150, speed: 50, score: 2400, barColor: '#ffd13b',
      weak: 'zap', pattern: 'tinSpiral', shootCd: 1.25, bulletSpd: 124,
      chargeCd: 5.2, chargeSpd: 245, summon: 'nutcracker', summonCount: 3,
    },
    {
      time: 168, tier: 4, id: 'megaKrampus', name: 'MEGA KRAMPUS BOT', sprite: 'krampus', scale: 2.1,
      w: 30, h: 30, hp: 3500, speed: 56, score: 4000, barColor: '#ff4d5a',
      weak: null, pattern: 'krampusAll', shootCd: 1.05, bulletSpd: 136,
      chargeCd: 4.4, chargeSpd: 275, summon: 'fruitcake', summonCount: 3, isFinal: true,
    },
  ];

  const UPGRADES = [
    { id: 'ice',   name: 'ICE GUN',      icon: 'iconIce',   color: '#6be6ff', maxLv: 5, desc: 'RAPID SNOW + FREEZE!' },
    { id: 'fire',  name: 'FIRE BLASTER', icon: 'iconFire',  color: '#ff7b3b', maxLv: 5, desc: 'BURN + STEAM SHATTER!' },
    { id: 'zap',   name: 'CHAIN LIGHTS', icon: 'iconZap',   color: '#ffd13b', maxLv: 5, desc: 'ELECTRIC CHAIN ARCS!' },
    { id: 'candy', name: 'CANDY ORBIT',  icon: 'iconCandy', color: '#ff77a8', maxLv: 5, desc: 'SHIELD + BLOCKS SHOTS!' },
    { id: 'bomb',  name: 'BAUBLE BOMB',  icon: 'iconBomb',  color: '#ff4d5a', maxLv: 5, desc: 'CHERRY-BOMB BLASTS!' },
    { id: 'rate',  name: 'TURBO FIRE',   icon: 'star',      color: '#3dff72', maxLv: 5, desc: '+22% MACHINE GUN RATE!' },
    { id: 'speed', name: 'SLEIGH DASH',  icon: 'cocoa',     color: '#9ff2ff', maxLv: 4, desc: 'FASTER MOVE & DASH!' },
    { id: 'heal',  name: 'COCOA HEAL',   icon: 'heart',     color: '#ff5c6c', maxLv: 99, desc: 'HEAL +2 HEARTS + SHIELD!' },
  ];

  const POWERUP_DEFS = {
    shotgun: { kind: 'weapon', label: 'ICE SHOTGUN',  short: 'SHOTGUN', icon: 'iconIce',  color: '#6be6ff', dur: 11.0 },
    flame:   { kind: 'weapon', label: 'FLAME JET',    short: 'FLAME',   icon: 'iconFire', color: '#ff7b3b', dur: 11.0 },
    zapper:  { kind: 'weapon', label: 'MEGA ZAPPER',  short: 'ZAPPER',  icon: 'iconZap',  color: '#ffd13b', dur: 11.0 },
    minigun: { kind: 'weapon', label: 'RAINBOW MINI', short: 'MINIGUN', icon: 'star',     color: '#3dff72', dur: 10.5 },
    medkit:  { kind: 'health', label: 'COCOA +2 HP',  short: 'HEAL',    icon: 'cocoa',    color: '#ff5c6c', dur: 0 },
    heart:   { kind: 'health', label: '+1 HEART',     short: 'HEART',   icon: 'heart',    color: '#ff4d5a', dur: 0 },
  };
  const WEAPON_POWERUP_KEYS = ['shotgun', 'flame', 'zapper', 'minigun'];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');
  const fmtTime = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  class SantaSurvivorsGame {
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
          if (this.state === 'title' && (name === 'fire' || name === 'dash')) {
            Audio.sfx.confirm();
            this.startRun();
          } else if (this.state === 'levelUp' && this.levelUpGuard <= 0 && (name === 'fire' || name === 'dash')) {
            this.pickUpgrade(this.levelUpIdx);
          } else if (this.state === 'gameOver' && (name === 'fire' || name === 'dash')) {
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

      this.state = 'title';
      this.tick = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      this.numPlayers = 1;
      this.p1Choice = 0; // Frost Santa
      this.p2Choice = 1; // Cocoa Elf

      this.highScore = Storage.getHighScore(GAME_ID, 2500);
      this.newHighScore = false;

      this.score = 0;
      this.kills = 0;
      this.elapsed = 0;
      this.endless = false;
      this.nextBossIdx = 0;
      this.bossesDefeated = 0;
      this.endlessBossTimer = 42;
      this.spawnTimer = 0.6;
      this.xp = 0;
      this.xpNext = 12;
      this.level = 1;
      this.levelUpChoices = [];
      this.levelUpIdx = 1;
      this.levelUpGuard = 0;
      this.pendingLevelUps = 0;

      this.upgrades = {};
      this.players = [];
      this.enemies = [];
      this.bullets = [];
      this.enemyBullets = [];
      this.bombs = [];
      this.gems = [];
      this.powerups = [];
      this.chests = [];
      this.crates = [];
      this.decals = [];
      this.supplyTimer = 9.0;
      this.crateTimer = 14.0;
      this.smokeTimer = 0.35;
      this.rings = [];
      this.arcs = [];
      this.particles = [];
      this.popups = [];
      this.afterimages = [];

      this.camX = (ARENA_W - W) / 2;
      this.camY = (ARENA_H - H) / 2;

      // Rich North Pole Village Layout (landmarks, cover, lampposts, ice pond, pine forest!)
      this.initVillageScenery();
      this.snowflakes = Array.from({ length: 44 }, (_, i) => ({
        x: Math.random() * W,
        y: HUD_H + Math.random() * (H - HUD_H),
        vy: 10 + Math.random() * 14,
        vx: -6 + Math.random() * 12,
        big: i % 5 === 0,
      }));

      this.lastTs = 0;
      this.accum = 0;
      this.fixedDt = 1 / 60;
      this.boundLoop = this.loop.bind(this);
      global.requestAnimationFrame(this.boundLoop);
    }

    initVillageScenery() {
      const cx = ARENA_W / 2, cy = ARENA_H / 2;
      this.decorPatches = Array.from({ length: 34 }, (_, i) => ({
        x: 42 + ((i * 137) % (ARENA_W - 84)),
        y: 42 + ((i * 97) % (ARENA_H - 84)),
        w: 18 + (i % 4) * 9,
        h: 7 + (i % 3) * 3,
      }));
      this.icePond = { x: 642, y: 420, rx: 72, ry: 44 };
      this.cottages = [
        { x: 168, y: 132, roof: '#c41e25', trim: '#ffd13b', label: 'TOYS', r: 22 },
        { x: 672, y: 132, roof: '#1fa845', trim: '#ff77a8', label: 'COCOA', r: 22 },
        { x: 168, y: 426, roof: '#2587c9', trim: '#ffd13b', label: 'MAIL', r: 22 },
      ];
      this.giantTree = { x: cx, y: cy, r: 17 };
      this.pines = [
        { x: 74, y: 74, lit: true }, { x: 110, y: 66, lit: false },
        { x: 748, y: 74, lit: true }, { x: 786, y: 92, lit: false },
        { x: 72, y: 490, lit: true }, { x: 112, y: 504, lit: false },
        { x: 766, y: 492, lit: true }, { x: 734, y: 508, lit: false },
        { x: 300, y: 84, lit: true, solid: true, r: 10 },
        { x: 540, y: 84, lit: true, solid: true, r: 10 },
        { x: 300, y: 476, lit: true, solid: true, r: 10 },
        { x: 540, y: 476, lit: false, solid: true, r: 10 },
        { x: 84, y: 280, lit: true, solid: true, r: 10 },
        { x: 756, y: 280, lit: true, solid: true, r: 10 },
      ];
      this.lampposts = [
        { x: cx - 44, y: cy - 72 }, { x: cx + 44, y: cy - 72 },
        { x: cx - 44, y: cy + 72 }, { x: cx + 44, y: cy + 72 },
        { x: 248, y: cy - 30 }, { x: 592, y: cy - 30 },
        { x: cx - 32, y: 120 }, { x: cx + 32, y: 440 },
      ];
      this.snowmen = [
        { x: 248, y: 152 }, { x: 588, y: 152 },
        { x: 248, y: 416 }, { x: 556, y: 432 },
      ];
      this.obstacles = [
        this.giantTree,
        ...this.cottages,
        ...this.pines.filter((p) => p.solid),
      ];
    }

    pushOutOfObstacles(ent, entR = 8) {
      for (const ob of this.obstacles) {
        const dx = ent.x - ob.x, dy = ent.y - ob.y;
        const dist = Math.hypot(dx, dy);
        const minDist = ob.r + entR;
        if (dist < minDist) {
          const nx = dist > 0.01 ? dx / dist : 0;
          const ny = dist > 0.01 ? dy / dist : 1;
          ent.x = clamp(ob.x + nx * minDist, WALL_PAD, ARENA_W - WALL_PAD);
          ent.y = clamp(ob.y + ny * minDist, WALL_PAD, ARENA_H - WALL_PAD);
        }
      }
    }

    spawnSupplyCrate() {
      for (let tries = 0; tries < 10; tries++) {
        const x = 64 + Math.random() * (ARENA_W - 128);
        const y = 64 + Math.random() * (ARENA_H - 128);
        const blocked = this.obstacles.some((ob) => Math.hypot(x - ob.x, y - ob.y) < ob.r + 24);
        const nearP = this.players.some((p) => Math.hypot(x - p.x, y - p.y) < 55);
        if (!blocked && !nearP) {
          this.crates.push({ x, y, hp: 18, maxHp: 18, hurtFlash: 0, ribbon: Math.random() < 0.5 ? '#ffd13b' : '#6be6ff' });
          return;
        }
      }
    }

    damageCrate(cr, dmg, ownerIdx) {
      cr.hp -= dmg;
      cr.hurtFlash = 0.1;
      this.spawnBurst(cr.x, cr.y, cr.ribbon, 4);
      if (cr.hp <= 0) {
        cr.dead = true;
        Audio.sfx.kickBall();
        this.spawnBurst(cr.x, cr.y, '#ffd13b', 12);
        this.addScore(80);
        const r = Math.random();
        if (r < 0.45) {
          this.spawnPowerup(cr.x, cr.y, this.pickPowerupType(false));
          this.addPopup(cr.x, cr.y - 10, 'CRATE LOOT!', '#ffd13b');
        } else {
          for (let g = 0; g < 3; g++) {
            this.gems.push({ x: cr.x + (g - 1) * 7, y: cr.y + (Math.random() - 0.5) * 8, val: 4, big: true, life: 18 });
          }
          this.addPopup(cr.x, cr.y - 10, 'BONUS XP!', '#6be6ff');
        }
      }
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

    onKeyJustPressed(code) {
      if (code === 'KeyM') { Audio.toggleMute(); this.notifyUI(); return; }
      if (code === 'KeyB') { Audio.toggleBgm(); this.notifyUI(); return; }
      if (code === 'KeyN') { this.cycleKnitMode(); this.notifyUI(); return; }

      if (this.state === 'title') {
        if (code === 'Escape' && this.shell) { this.shell.goHome(); return; }
        if (code === 'Digit1') { this.numPlayers = 1; Audio.sfx.select(); }
        else if (code === 'Digit2') { this.numPlayers = 2; Audio.sfx.select(); }
        else if (code === 'Tab') { this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select(); }
        else if (code === 'KeyA' || (this.numPlayers === 1 && code === 'ArrowLeft')) {
          this.p1Choice = (this.p1Choice + HERO_DEFS.length - 1) % HERO_DEFS.length; Audio.sfx.select();
        } else if (code === 'KeyD' || (this.numPlayers === 1 && code === 'ArrowRight')) {
          this.p1Choice = (this.p1Choice + 1) % HERO_DEFS.length; Audio.sfx.select();
        } else if (this.numPlayers === 2 && code === 'ArrowLeft') {
          this.p2Choice = (this.p2Choice + HERO_DEFS.length - 1) % HERO_DEFS.length; Audio.sfx.select();
        } else if (this.numPlayers === 2 && code === 'ArrowRight') {
          this.p2Choice = (this.p2Choice + 1) % HERO_DEFS.length; Audio.sfx.select();
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyF') {
          Audio.sfx.confirm(); this.startRun();
        }
        return;
      }

      if (this.state === 'playing') {
        if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
        if (this.numPlayers === 1 && (code === 'KeyK' || code === 'KeyL' || code === 'Numpad0')) {
          this.dropInPlayer2();
        }
        return;
      }

      if (this.state === 'levelUp') {
        if (code === 'KeyA' || code === 'ArrowLeft') {
          this.levelUpIdx = (this.levelUpIdx + this.levelUpChoices.length - 1) % this.levelUpChoices.length; Audio.sfx.select();
        } else if (code === 'KeyD' || code === 'ArrowRight') {
          this.levelUpIdx = (this.levelUpIdx + 1) % this.levelUpChoices.length; Audio.sfx.select();
        } else if (this.levelUpGuard <= 0) {
          if (code === 'Digit1' && this.levelUpChoices[0]) this.pickUpgrade(0);
          else if (code === 'Digit2' && this.levelUpChoices[1]) this.pickUpgrade(1);
          else if (code === 'Digit3' && this.levelUpChoices[2]) this.pickUpgrade(2);
          else if (code === 'Enter' || code === 'Space' || code === 'KeyF') this.pickUpgrade(this.levelUpIdx);
        }
        return;
      }

      if (this.state === 'paused') {
        if (code === 'KeyP' || code === 'Escape' || code === 'Space' || code === 'Enter') this.togglePause();
        else if (code === 'KeyR') { Audio.sfx.confirm(); this.startRun(); }
        else if (code === 'KeyT') this.returnToTitle();
        return;
      }

      if (this.state === 'victory') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyF') { this.continueEndless(); }
        else if (code === 'KeyR') { Audio.sfx.confirm(); this.startRun(); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
        return;
      }

      if (this.state === 'gameOver') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') { Audio.sfx.confirm(); this.startRun(); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
      }
    }

    onCanvasClick(lx, ly) {
      if (this.state === 'title') {
        if (ly >= 66 && ly <= 92) {
          if (lx >= 105 && lx <= 236) { this.numPlayers = 1; Audio.sfx.select(); return; }
          if (lx >= 244 && lx <= 375) { this.numPlayers = 2; Audio.sfx.select(); return; }
        }
        if (ly >= 94 && ly <= 198 && lx >= 48 && lx <= 432) {
          const slot = clamp(Math.floor((lx - 48) / 128), 0, 2);
          if (this.numPlayers === 1 || ly < 160) this.p1Choice = slot;
          else this.p2Choice = slot;
          Audio.sfx.select();
          return;
        }
        if (ly >= 204 && ly <= 252 && lx >= 130 && lx <= 350) { Audio.sfx.confirm(); this.startRun(); }
      } else if (this.state === 'levelUp' && this.levelUpGuard <= 0) {
        if (ly >= 76 && ly <= 206 && lx >= 36 && lx <= 444) {
          const slot = clamp(Math.floor((lx - 36) / 136), 0, this.levelUpChoices.length - 1);
          this.pickUpgrade(slot);
        }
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
      } else if (this.state === 'victory') {
        if (ly >= 210) this.returnToTitle();
        else this.continueEndless();
      } else if (this.state === 'gameOver') {
        if (ly >= 220) this.returnToTitle();
        else { Audio.sfx.confirm(); this.startRun(); }
      }
    }

    handleGamepadMenus() {
      const [p0, p1] = this.input.padStates;
      if (!p0 && !p1) return;

      if (this.state === 'title') {
        if (p0) {
          if (p0.just.left) { this.p1Choice = (this.p1Choice + HERO_DEFS.length - 1) % HERO_DEFS.length; Audio.sfx.select(); }
          else if (p0.just.right) { this.p1Choice = (this.p1Choice + 1) % HERO_DEFS.length; Audio.sfx.select(); }
          if (p0.just.y || p0.just.view) { this.numPlayers = this.numPlayers === 1 ? 2 : 1; Audio.sfx.select(); }
          if (p0.just.a || p0.just.start) { Audio.sfx.confirm(); this.startRun(); return; }
          if (p0.just.b && this.shell) { this.shell.goHome(); return; }
        }
        if (this.input.isPad1Independent('left') || this.input.isPad1Independent('right')) {
          this.numPlayers = 2;
          this.p2Choice = (this.p2Choice + HERO_DEFS.length + (p1.just.left ? -1 : 1)) % HERO_DEFS.length;
          Audio.sfx.select();
        }
        if (this.input.isPad1Independent('start')) {
          if (this.numPlayers === 1) { this.numPlayers = 2; Audio.sfx.select(); }
          else { Audio.sfx.confirm(); this.startRun(); }
        }
        return;
      }

      if (this.state === 'playing') {
        if (p0 && p0.just.start) { this.togglePause(); return; }
        if (p0 && p0.just.view) { this.cycleKnitMode(); this.notifyUI(); }
        if (this.numPlayers === 1 && this.input.isPad1Independent('start')) this.dropInPlayer2();
        return;
      }

      if (this.state === 'levelUp') {
        if (p0) {
          if (p0.just.left) { this.levelUpIdx = (this.levelUpIdx + this.levelUpChoices.length - 1) % this.levelUpChoices.length; Audio.sfx.select(); }
          else if (p0.just.right) { this.levelUpIdx = (this.levelUpIdx + 1) % this.levelUpChoices.length; Audio.sfx.select(); }
          else if (this.levelUpGuard <= 0 && (p0.just.a || p0.just.x || p0.just.start)) this.pickUpgrade(this.levelUpIdx);
        }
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

      if (this.state === 'victory') {
        if (p0 && (p0.just.a || p0.just.start)) this.continueEndless();
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
        return;
      }

      if (this.state === 'gameOver') {
        if (p0 && (p0.just.a || p0.just.start)) { Audio.sfx.confirm(); this.startRun(); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
      }
    }

    readPlayerInput(pIdx) {
      const down = this.input.keysDown;
      const pressed = this.input.keysPressed;
      const td = this.input.touchDown;
      const tp = this.input.touchPressed;
      const solo = this.players.length === 1;

      let mx = 0, my = 0;
      let fireHeld = false, dashJust = false;

      if (pIdx === 0) {
        if (down.has('KeyA') || (solo && down.has('ArrowLeft')) || td.left) mx -= 1;
        if (down.has('KeyD') || (solo && down.has('ArrowRight')) || td.right) mx += 1;
        if (down.has('KeyW') || (solo && down.has('ArrowUp')) || td.up) my -= 1;
        if (down.has('KeyS') || (solo && down.has('ArrowDown')) || td.down) my += 1;
        fireHeld = down.has('KeyF') || down.has('KeyG') || !!td.fire || (solo && (down.has('KeyJ') || down.has('KeyX') || down.has('Enter')));
        dashJust = pressed.has('Space') || pressed.has('ShiftLeft') || !!tp.dash || (solo && (pressed.has('KeyZ') || pressed.has('ShiftRight')));
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        if (down.has('ArrowLeft') && kbOk('ArrowLeft')) mx -= 1;
        if (down.has('ArrowRight') && kbOk('ArrowRight')) mx += 1;
        if (down.has('ArrowUp') && kbOk('ArrowUp')) my -= 1;
        if (down.has('ArrowDown') && kbOk('ArrowDown')) my += 1;
        fireHeld = down.has('KeyK') || down.has('KeyL') || (down.has('Enter') && kbOk('Enter')) || down.has('Numpad0');
        dashJust = pressed.has('ShiftRight') || pressed.has('Slash') || pressed.has('Period');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) mx = -1;
        else if (pad.curr.right) mx = 1;
        if (pad.curr.up) my = -1;
        else if (pad.curr.down) my = 1;
        if (pad.curr.x || pad.curr.y || pad.curr.rb || pad.curr.rt) fireHeld = true;
        if (pad.just.a || pad.just.b || pad.just.lb || pad.just.lt) dashJust = true;
      }

      // Normalize diagonal movement
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      return { mx, my, fireHeld, dashJust };
    }

    makePlayer(idx, heroDef) {
      return {
        index: idx,
        hero: heroDef,
        label: idx === 0 ? 'P1' : 'P2',
        badgeColor: idx === 0 ? '#ff4d5a' : '#4da6ff',
        x: ARENA_W / 2 + (idx === 0 ? -18 : 18),
        y: ARENA_H / 2 + 46,
        w: 12,
        h: 14,
        facing: idx === 0 ? 1 : -1,
        aimAngle: idx === 0 ? 0 : Math.PI,
        hearts: 5,
        maxHearts: 5,
        alive: true,
        reviveProgress: 0,
        invuln: 1.5,
        dashTimer: 0,
        dashCd: 0,
        dashDx: 1,
        dashDy: 0,
        fireCd: 0,
        elemShotIdx: 0,
        weaponMode: null,
        weaponTimer: 0,
        bombCd: 1.2,
        orbitAngle: idx * Math.PI,
        lockTarget: null,
        animTime: 0,
      };
    }

    startRun() {
      this.state = 'playing';
      this.score = 0;
      this.kills = 0;
      this.elapsed = 0;
      this.endless = false;
      this.newHighScore = false;
      this.nextBossIdx = 0;
      this.bossesDefeated = 0;
      this.endlessBossTimer = 42;
      this.spawnTimer = 0.5;
      this.xp = 0;
      this.xpNext = 12;
      this.level = 1;
      this.levelUpChoices = [];
      this.pendingLevelUps = 0;

      this.upgrades = { ice: 0, fire: 0, zap: 0, candy: 0, bomb: 0, rate: 0, speed: 0 };
      const h1 = HERO_DEFS[this.p1Choice];
      this.upgrades[h1.elem] = 1;

      this.players = [this.makePlayer(0, h1)];
      if (this.numPlayers === 2) {
        const h2 = HERO_DEFS[this.p2Choice];
        this.upgrades[h2.elem] = Math.max(1, this.upgrades[h2.elem]);
        this.players.push(this.makePlayer(1, h2));
      }

      this.enemies = [];
      this.bullets = [];
      this.enemyBullets = [];
      this.bombs = [];
      this.gems = [];
      this.powerups = [];
      this.chests = [];
      this.crates = [];
      this.decals = [];
      this.supplyTimer = 9.0;
      this.crateTimer = 14.0;
      this.smokeTimer = 0.35;
      this.rings = [];
      this.arcs = [];
      this.particles = [];
      this.popups = [];
      this.afterimages = [];

      this.camX = ARENA_W / 2 - W / 2;
      this.camY = ARENA_H / 2 + 46 - (H + HUD_H) / 2;

      // Scatter destructible holiday supply crates around the village!
      for (let i = 0; i < 7; i++) this.spawnSupplyCrate();
      // Immediate starter wave so action begins right away!
      for (let i = 0; i < 6; i++) this.spawnEnemy('ginger');

      Audio.startBgm('survivorBlitz');
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2) return;
      this.numPlayers = 2;
      this.p2Choice = this.p1Choice === 0 ? 1 : 0;
      const h2 = HERO_DEFS[this.p2Choice];
      this.upgrades[h2.elem] = Math.max(1, this.upgrades[h2.elem]);
      const p2 = this.makePlayer(1, h2);
      if (this.players[0]) {
        p2.x = clamp(this.players[0].x + 24, WALL_PAD, ARENA_W - WALL_PAD);
        p2.y = clamp(this.players[0].y, WALL_PAD, ARENA_H - WALL_PAD);
      }
      this.players.push(p2);
      this.spawnBurst(p2.x, p2.y, '#6be6ff', 14);
      this.addPopup(p2.x, p2.y - 12, 'P2 JOINED!', '#6be6ff');
      Audio.sfx.confirm();
    }

    continueEndless() {
      this.endless = true;
      this.endlessBossTimer = 38;
      this.state = 'playing';
      this.players.forEach((p) => {
        p.alive = true;
        p.hearts = p.maxHearts;
        p.invuln = 2.5;
      });
      Audio.sfx.confirm();
      this.addPopup(this.players[0].x, this.players[0].y - 18, 'ENDLESS SPICY MODE!', '#ffd13b');
      this.notifyUI();
    }

    addScore(pts) {
      this.score += pts;
      if (Storage.setHighScore(GAME_ID, this.score)) {
        this.highScore = this.score;
        this.newHighScore = true;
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
        sf.y += sf.vy * dt;
        sf.x += sf.vx * dt;
        if (sf.y > H + 4) { sf.y = HUD_H; sf.x = Math.random() * W; }
        if (sf.x < -4) sf.x = W + 4;
        else if (sf.x > W + 4) sf.x = -4;
      }
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

      if (this.state === 'levelUp') {
        if (this.levelUpGuard > 0) this.levelUpGuard = Math.max(0, this.levelUpGuard - dt);
        return;
      }
      if (this.state !== 'playing') return;

      this.elapsed += dt;
      this.updateSpawner(dt);

      for (const p of this.players) this.updatePlayer(p, dt);
      this.updateCamera(dt);
      this.updateBullets(dt);
      this.updateBombs(dt);
      this.updateEnemyBullets(dt);
      this.updateEnemies(dt);
      this.updateGemsAndChests(dt);
      this.updateVisualFX(dt);

      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
        return;
      }

      if (this.pendingLevelUps > 0 && this.state === 'playing') {
        this.openLevelUpScreen();
      }
    }

    updateSpawner(dt) {
      // Scheduled Mega Bosses!
      if (!this.endless && this.nextBossIdx < BOSS_SCHEDULE.length) {
        if (this.elapsed >= BOSS_SCHEDULE[this.nextBossIdx].time) {
          this.spawnBoss(BOSS_SCHEDULE[this.nextBossIdx], 1);
          this.nextBossIdx++;
        }
      } else if (this.endless) {
        this.endlessBossTimer -= dt;
        if (this.endlessBossTimer <= 0) {
          this.endlessBossTimer = 38;
          const bSpec = BOSS_SCHEDULE[this.bossesDefeated % BOSS_SCHEDULE.length];
          const scale = Math.pow(1.42, Math.max(1, this.bossesDefeated - 3));
          this.spawnBoss(bSpec, scale);
        }
      }

      // Periodic North Pole Supply Drops (weapon swaps & health kits right nearby!)
      this.supplyTimer -= dt;
      if (this.supplyTimer <= 0 && this.powerups.length < 5) {
        this.supplyTimer = 14.0;
        const focus = this.players.find((p) => p.alive) || { x: ARENA_W / 2, y: ARENA_H / 2 + 46 };
        const ang = Math.random() * Math.PI * 2;
        const dist = 85 + Math.random() * 65;
        const pt = {
          x: clamp(focus.x + Math.cos(ang) * dist, WALL_PAD + 16, ARENA_W - WALL_PAD - 16),
          y: clamp(focus.y + Math.sin(ang) * dist, WALL_PAD + 16, ARENA_H - WALL_PAD - 16),
        };
        this.pushOutOfObstacles(pt, 16);
        this.spawnPowerup(pt.x, pt.y, this.pickPowerupType(true));
      }

      // Respawn destructible holiday crates + cozy cottage chimney smoke!
      this.crateTimer -= dt;
      if (this.crateTimer <= 0 && this.crates.length < 7) {
        this.crateTimer = 11.0;
        this.spawnSupplyCrate();
      }
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.48;
        const cot = this.cottages[Math.floor(Math.random() * this.cottages.length)];
        if (cot) {
          this.particles.push({
            x: cot.x + 12 + (Math.random() - 0.5) * 3,
            y: cot.y - 22,
            vx: 5 + Math.random() * 6,
            vy: -16 - Math.random() * 8,
            life: 0.95,
            size: 3,
            color: 'rgba(235, 245, 255, 0.65)',
          });
        }
      }

      // Regular horde pacing
      const maxEnemies = Math.min(48, 14 + Math.floor(this.elapsed / 9) * 3);
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < maxEnemies) {
        const rate = Math.max(0.32, 1.05 - this.elapsed * 0.0038);
        this.spawnTimer = rate;
        const burst = this.elapsed > 100 ? 3 : this.elapsed > 45 ? 2 : 1;
        for (let i = 0; i < burst; i++) {
          this.spawnEnemy(this.pickEnemyType());
        }
      }
    }

    pickEnemyType() {
      const r = Math.random();
      if (this.elapsed < 18) return r < 0.72 ? 'ginger' : 'bat';
      if (this.elapsed < 50) return r < 0.45 ? 'ginger' : r < 0.75 ? 'bat' : 'golem';
      if (this.elapsed < 90) return r < 0.28 ? 'ginger' : r < 0.52 ? 'bat' : r < 0.76 ? 'golem' : 'fruitcake';
      return r < 0.18 ? 'ginger' : r < 0.38 ? 'bat' : r < 0.58 ? 'golem' : r < 0.78 ? 'fruitcake' : 'nutcracker';
    }

    getSpawnPosOutsideView() {
      const focus = this.players.find((p) => p.alive) || { x: ARENA_W / 2, y: ARENA_H / 2 };
      const angle = Math.random() * Math.PI * 2;
      const dist = 165 + Math.random() * 85;
      return {
        x: clamp(focus.x + Math.cos(angle) * dist, WALL_PAD + 8, ARENA_W - WALL_PAD - 8),
        y: clamp(focus.y + Math.sin(angle) * dist, WALL_PAD + 8, ARENA_H - WALL_PAD - 8),
      };
    }

    spawnEnemy(type, posOverride = null) {
      const def = ENEMY_DEFS[type] || ENEMY_DEFS.ginger;
      const pos = posOverride || this.getSpawnPosOutsideView();
      const hpScale = 1 + Math.floor(this.elapsed / 50) * 0.22;
      this.enemies.push({
        type,
        boss: false,
        x: pos.x,
        y: pos.y,
        w: def.w,
        h: def.h,
        hp: Math.round(def.hp * hpScale),
        maxHp: Math.round(def.hp * hpScale),
        speed: def.speed * (1 + Math.min(0.45, this.elapsed * 0.0018)),
        score: def.score,
        xp: def.xp,
        sprite: def.sprite,
        scale: 1,
        weak: def.weak,
        shoot: def.shoot,
        shootCd: (def.shootCd || 2.8) * (0.7 + Math.random() * 0.5),
        facing: 1,
        chillTimer: 0,
        frostStacks: 0,
        freezeTimer: 0,
        burnTimer: 0,
        burnTick: 0.45,
        reactCd: 0,
        hurtFlash: 0,
        kbVx: 0,
        kbVy: 0,
        animTime: Math.random() * 4,
        dead: false,
      });
    }

    spawnBoss(spec, hpScale = 1) {
      const pos = this.getSpawnPosOutsideView();
      this.pushOutOfObstacles(pos, 16);
      const coopMult = this.players.length > 1 ? 1.45 : 1;
      const lvMult = 1 + Math.max(0, this.level - 3) * 0.08;
      const hp = Math.round(spec.hp * hpScale * coopMult * lvMult);
      const tier = (spec.tier || 1) + (this.endless ? Math.floor(this.bossesDefeated / BOSS_SCHEDULE.length) * 2 : 0);
      this.enemies.push({
        type: spec.id,
        boss: true,
        bossSpec: spec,
        bossTier: tier,
        bossPhase: 1,
        isFinal: !!spec.isFinal && !this.endless,
        x: pos.x,
        y: pos.y,
        w: spec.w,
        h: spec.h,
        hp,
        maxHp: hp,
        speed: spec.speed * (1 + Math.min(0.4, (tier - 1) * 0.05)),
        score: spec.score,
        xp: 18,
        sprite: spec.sprite,
        scale: spec.scale,
        weak: spec.weak,
        pattern: spec.pattern,
        patternCycle: 0,
        shootCd: 1.25,
        spiralAngle: 0,
        chargeCd: Math.max(3.2, (spec.chargeCd || 6.5) - (tier - 1) * 0.2),
        chargeTelegraph: 0,
        chargeTimer: 0,
        chargeAng: 0,
        summonCd: 5.0,
        freezeImmuneCd: 0,
        facing: 1,
        chillTimer: 0,
        frostStacks: 0,
        freezeTimer: 0,
        burnTimer: 0,
        burnTick: 0.45,
        reactCd: 0,
        hurtFlash: 0,
        kbVx: 0,
        kbVy: 0,
        animTime: 0,
        dead: false,
      });
      Audio.sfx.hurry();
      this.triggerShake(0.32, 4);
      this.input.rumble(0, 180, 0.65, 0.55);
      this.addPopup(pos.x, pos.y - 20, `BOSS TIER ${tier}: ${spec.name}!`, spec.barColor);
    }

    updatePlayer(p, dt) {
      p.animTime += dt;
      if (!p.alive) {
        // Co-op revive ring!
        const helper = this.players.find((o) => o !== p && o.alive && Math.hypot(o.x - p.x, o.y - p.y) < 28);
        if (helper) {
          p.reviveProgress += dt / 1.5;
          if (p.reviveProgress >= 1) {
            p.alive = true; p.hearts = 2; p.invuln = 2.4; p.reviveProgress = 0;
            Audio.sfx.unlock();
            this.spawnBurst(p.x, p.y, '#3dff72', 18);
            this.addPopup(p.x, p.y - 14, `${p.label} REVIVED!`, '#3dff72');
          }
        } else {
          p.reviveProgress = Math.max(0, p.reviveProgress - dt * 0.5);
        }
        return;
      }

      const inp = this.readPlayerInput(p.index);
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
      if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);
      if (p.weaponTimer > 0) {
        p.weaponTimer = Math.max(0, p.weaponTimer - dt);
        if (p.weaponTimer <= 0) p.weaponMode = null;
      }
      if (p.bombCd > 0) p.bombCd = Math.max(0, p.bombCd - dt);

      const onIce = Math.hypot((p.x - this.icePond.x) / this.icePond.rx, (p.y - this.icePond.y) / this.icePond.ry) <= 1;
      const speedMult = (1 + (this.upgrades.speed || 0) * 0.14) * (onIce ? 1.18 : 1);
      const moveSpeed = p.hero.speed * speedMult;

      if (inp.mx !== 0) p.facing = inp.mx > 0 ? 1 : -1;

      // DASH button: invincible sleigh-spark burst to dodge enemies & bullets!
      if (inp.dashJust && p.dashCd <= 0 && p.dashTimer <= 0) {
        const dx = (inp.mx !== 0 || inp.my !== 0) ? inp.mx : p.facing;
        const dy = (inp.mx !== 0 || inp.my !== 0) ? inp.my : 0;
        const dlen = Math.hypot(dx, dy) || 1;
        p.dashDx = dx / dlen;
        p.dashDy = dy / dlen;
        p.dashTimer = 0.18;
        p.invuln = Math.max(p.invuln, 0.26);
        p.dashCd = Math.max(0.5, 0.95 - (this.upgrades.speed || 0) * 0.11);
        Audio.sfx.jump();
        this.input.rumble(p.index, 45, 0.3, 0.25);
        this.spawnBurst(p.x, p.y, '#6be6ff', 8);
      }

      if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - dt);
        const dashSpd = 310 * (1 + (this.upgrades.speed || 0) * 0.08);
        p.x += p.dashDx * dashSpd * dt;
        p.y += p.dashDy * dashSpd * dt;
        if (this.tick % 2 === 0) {
          this.afterimages.push({ sprite: p.hero.id, x: p.x, y: p.y, facing: p.facing, life: 0.18 });
        }
      } else {
        p.x += inp.mx * moveSpeed * dt;
        p.y += inp.my * moveSpeed * dt;
        if ((inp.mx !== 0 || inp.my !== 0) && this.tick % 9 === 0) {
          this.particles.push({
            x: p.x + (Math.random() - 0.5) * 5,
            y: p.y + 6,
            vx: -inp.mx * 10,
            vy: -inp.my * 10,
            life: 0.28,
            size: 2,
            color: onIce ? '#9ff2ff' : 'rgba(225, 240, 255, 0.55)',
          });
        }
      }

      // Clamp inside arena walls, slide smoothly around village landmarks & keep 2P inside viewport
      p.x = clamp(p.x, WALL_PAD, ARENA_W - WALL_PAD);
      p.y = clamp(p.y, WALL_PAD, ARENA_H - WALL_PAD);
      this.pushOutOfObstacles(p, 7);

      // Dash-smash straight through destructible holiday crates!
      if (p.dashTimer > 0) {
        for (const cr of this.crates) {
          if (!cr.dead && Math.hypot(p.x - cr.x, p.y - cr.y) < 18) {
            this.damageCrate(cr, 99, p.index);
          }
        }
      }
      if (this.players.length > 1) {
        const other = this.players[1 - p.index];
        if (other && other.alive) {
          p.x = clamp(p.x, other.x - 360, other.x + 360);
          p.y = clamp(p.y, other.y - 185, other.y + 185);
        }
      }

      // Auto-aim lock-on to nearest enemy in range (with facing fallback)
      const target = this.findNearestEnemy(p.x, p.y, 235);
      p.lockTarget = target;
      if (target) {
        p.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
      } else if (inp.mx !== 0 || inp.my !== 0) {
        p.aimAngle = Math.atan2(inp.my, inp.mx);
      } else {
        p.aimAngle = p.facing > 0 ? 0 : Math.PI;
      }

      // HOLD FIRE: Machine Gun Elemental Stream + Ornament Bombs!
      if (inp.fireHeld) {
        if (p.fireCd <= 0) this.fireMachineGun(p);
        if ((this.upgrades.bomb || 0) > 0 && p.bombCd <= 0) this.launchOrnamentBomb(p);
      }

      // SPINNING PEPPERMINT ORBIT SHIELD (always active once unlocked — shreds enemies & blocks bullets!)
      const candyLv = this.upgrades.candy || 0;
      if (candyLv > 0) {
        p.orbitAngle += dt * (3.2 + candyLv * 0.35);
        const count = 1 + candyLv; // 2..6 candy canes!
        const radius = 26 + Math.min(10, candyLv * 2);
        for (let i = 0; i < count; i++) {
          const ang = p.orbitAngle + (Math.PI * 2 * i) / count;
          const ox = p.x + Math.cos(ang) * radius;
          const oy = p.y + Math.sin(ang) * radius;
          // Block enemy bullets!
          for (let j = this.enemyBullets.length - 1; j >= 0; j--) {
            const eb = this.enemyBullets[j];
            if (Math.hypot(eb.x - ox, eb.y - oy) < 11) {
              this.spawnBurst(eb.x, eb.y, '#ff77a8', 4);
              this.enemyBullets.splice(j, 1);
            }
          }
          // Hit & knock back enemies!
          for (const e of this.enemies) {
            if (e.dead || e.hurtFlash > 0.06) continue;
            if (Math.hypot(e.x - ox, e.y - oy) < (e.w * 0.55 + 8)) {
              this.damageEnemy(e, 9 + candyLv * 3, 'candy', p.index, ox, oy);
            }
          }
        }
      }
    }

    fireMachineGun(p) {
      const rateMult = Math.pow(0.83, this.upgrades.rate || 0);

      // Active Battlefield Weapon-Swap Power-Ups!
      if (p.weaponMode === 'shotgun') {
        p.fireCd = Math.max(0.14, 0.27 * rateMult);
        [-0.34, -0.17, 0, 0.17, 0.34].forEach((off) => {
          const ang = p.aimAngle + off;
          this.bullets.push({
            elem: 'ice', lv: Math.max(3, this.upgrades.ice || 1), owner: p.index,
            x: p.x + Math.cos(ang) * 8, y: p.y + Math.sin(ang) * 8,
            vx: Math.cos(ang) * 275, vy: Math.sin(ang) * 275,
            dmg: 11 + (this.upgrades.ice || 0) * 2, pierce: 1, hitSet: new Set(), life: 0.65,
          });
        });
        Audio.sfx.frost();
        return;
      }

      if (p.weaponMode === 'flame') {
        p.fireCd = Math.max(0.045, 0.068 * rateMult);
        for (let i = 0; i < 2; i++) {
          const ang = p.aimAngle + (Math.random() - 0.5) * 0.34;
          const spd = 205 + Math.random() * 45;
          this.bullets.push({
            elem: 'fire', lv: Math.max(3, this.upgrades.fire || 1), owner: p.index,
            x: p.x + Math.cos(ang) * 8, y: p.y + Math.sin(ang) * 8,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
            dmg: 8.5 + (this.upgrades.fire || 0) * 1.8, pierce: 2, hitSet: new Set(), life: 0.44,
          });
        }
        if (this.tick % 3 === 0) Audio.sfx.icing();
        return;
      }

      if (p.weaponMode === 'zapper') {
        p.fireCd = Math.max(0.075, 0.125 * rateMult);
        const ang = p.aimAngle + (Math.random() - 0.5) * 0.06;
        this.bullets.push({
          elem: 'zap', lv: Math.max(4, this.upgrades.zap || 1), owner: p.index,
          x: p.x + Math.cos(ang) * 8, y: p.y + Math.sin(ang) * 8,
          vx: Math.cos(ang) * 370, vy: Math.sin(ang) * 370,
          dmg: 13 + (this.upgrades.zap || 0) * 2.5, pierce: 2, hitSet: new Set(), life: 0.85,
        });
        if (this.tick % 2 === 0) Audio.sfx.select();
        return;
      }

      if (p.weaponMode === 'minigun') {
        p.fireCd = Math.max(0.045, 0.062 * rateMult);
        const cycle = ['ice', 'fire', 'zap'];
        const elem = cycle[p.elemShotIdx % 3];
        p.elemShotIdx++;
        const perp = p.aimAngle + Math.PI / 2;
        const side = (p.elemShotIdx % 2 === 0 ? 3.5 : -3.5);
        const ang = p.aimAngle + (Math.random() - 0.5) * 0.1;
        const spd = elem === 'zap' ? 335 : elem === 'ice' ? 290 : 265;
        this.bullets.push({
          elem, lv: Math.max(3, this.upgrades[elem] || 1), owner: p.index,
          x: p.x + Math.cos(ang) * 8 + Math.cos(perp) * side,
          y: p.y + Math.sin(ang) * 8 + Math.sin(perp) * side,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
          dmg: 11, pierce: elem === 'ice' ? 1 : 0, hitSet: new Set(), life: 0.88,
        });
        if (this.tick % 2 === 0) {
          if (elem === 'ice') Audio.sfx.frost();
          else if (elem === 'fire') Audio.sfx.icing();
          else Audio.sfx.select();
        }
        return;
      }

      const unlockedElems = [];
      if ((this.upgrades.ice || 0) > 0) unlockedElems.push('ice');
      if ((this.upgrades.fire || 0) > 0) unlockedElems.push('fire');
      if ((this.upgrades.zap || 0) > 0) unlockedElems.push('zap');
      if (unlockedElems.length === 0) unlockedElems.push(p.hero.elem);

      // Cycle smoothly through unlocked PvZ elements so every burst mixes Ice + Fire + Zap!
      const elem = unlockedElems[p.elemShotIdx % unlockedElems.length];
      p.elemShotIdx++;
      const lv = Math.max(1, this.upgrades[elem] || 1);
      const multiElemBonus = unlockedElems.length >= 3 ? 0.72 : unlockedElems.length === 2 ? 0.84 : 1;
      const baseCd = Math.max(0.055, (0.155 - (lv - 1) * 0.011) * rateMult * multiElemBonus);
      p.fireCd = baseCd;

      const shots = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      const spreadStep = 0.14;
      const spd = elem === 'zap' ? 315 : elem === 'ice' ? 275 : 245;
      const dmg = (elem === 'fire' ? 12 : elem === 'zap' ? 10 : 9) + (lv - 1) * 3.5;

      for (let i = 0; i < shots; i++) {
        const offset = (i - (shots - 1) / 2) * spreadStep + (Math.random() - 0.5) * 0.04;
        const ang = p.aimAngle + offset;
        this.bullets.push({
          elem,
          lv,
          owner: p.index,
          x: p.x + Math.cos(ang) * 8,
          y: p.y + Math.sin(ang) * 8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          dmg,
          pierce: elem === 'ice' && lv >= 4 ? 1 : 0,
          hitSet: new Set(),
          life: 0.92,
        });
      }

      // Crisp element-matched audio (softly throttled so high fire-rate sounds awesome, never harsh)
      if (this.tick % 2 === 0) {
        if (elem === 'ice') Audio.sfx.frost();
        else if (elem === 'fire') Audio.sfx.icing();
        else Audio.sfx.select();
      }
    }

    launchOrnamentBomb(p) {
      const lv = this.upgrades.bomb || 1;
      p.bombCd = Math.max(1.25, 2.9 - lv * 0.34);
      const target = this.findNearestEnemy(p.x, p.y, 190);
      const tx = target ? target.x : p.x + Math.cos(p.aimAngle) * 70;
      const ty = target ? target.y : p.y + Math.sin(p.aimAngle) * 70;
      this.bombs.push({
        owner: p.index,
        sx: p.x, sy: p.y,
        tx: clamp(tx, WALL_PAD, ARENA_W - WALL_PAD),
        ty: clamp(ty, WALL_PAD, ARENA_H - WALL_PAD),
        t: 0,
        dur: 0.48,
        radius: 46 + lv * 7,
        dmg: 28 + lv * 10,
      });
      Audio.sfx.toss();
    }

    findNearestEnemy(x, y, maxRange = Infinity) {
      let best = null, bestD = maxRange;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < bestD) { bestD = d; best = e; }
      }
      return best;
    }

    updateCamera(dt) {
      const living = this.players.filter((p) => p.alive);
      if (living.length === 0) return;
      const avgX = living.reduce((s, p) => s + p.x, 0) / living.length;
      const avgY = living.reduce((s, p) => s + p.y, 0) / living.length;
      const targetX = clamp(avgX - W / 2, 0, ARENA_W - W);
      const targetY = clamp(avgY - (H + HUD_H) / 2, 0, ARENA_H - (H - HUD_H));
      this.camX += (targetX - this.camX) * Math.min(1, dt * 8);
      this.camY += (targetY - this.camY) * Math.min(1, dt * 8);
    }

    updateBullets(dt) {
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || b.x < 0 || b.x > ARENA_W || b.y < 0 || b.y > ARENA_H) {
          this.bullets.splice(i, 1);
          continue;
        }
        let remove = false;
        for (const e of this.enemies) {
          if (e.dead || b.hitSet.has(e)) continue;
          const hitR = e.w * 0.55 + 5;
          if (Math.hypot(e.x - b.x, e.y - b.y) <= hitR) {
            b.hitSet.add(e);
            this.damageEnemy(e, b.dmg, b.elem, b.owner, b.x, b.y, b.lv);
            if (b.pierce > 0) b.pierce--;
            else { remove = true; break; }
          }
        }
        if (remove) { this.bullets.splice(i, 1); continue; }
        for (const cr of this.crates) {
          if (cr.dead) continue;
          if (Math.hypot(cr.x - b.x, cr.y - b.y) <= 12) {
            this.damageCrate(cr, b.dmg, b.owner);
            if (b.pierce > 0) b.pierce--;
            else { this.bullets.splice(i, 1); break; }
          }
        }
      }
      this.crates = this.crates.filter((cr) => !cr.dead);
      for (const cr of this.crates) if (cr.hurtFlash > 0) cr.hurtFlash = Math.max(0, cr.hurtFlash - dt);
    }

    updateBombs(dt) {
      for (let i = this.bombs.length - 1; i >= 0; i--) {
        const bm = this.bombs[i];
        bm.t += dt;
        if (bm.t >= bm.dur) {
          this.rings.push({ x: bm.tx, y: bm.ty, r: 8, maxR: bm.radius, color: '#ff4d5a', life: 0.28, maxLife: 0.28 });
          this.decals.push({ x: bm.tx, y: bm.ty, r: bm.radius * 0.55, color: 'rgba(255, 110, 60, 0.26)', life: 2.2, maxLife: 2.2 });
          this.spawnBurst(bm.tx, bm.ty, '#ffd13b', 18);
          this.spawnBurst(bm.tx, bm.ty, '#ff4d5a', 12);
          this.triggerShake(0.16, 3);
          Audio.sfx.emp();
          for (const e of this.enemies) {
            if (e.dead) continue;
            if (Math.hypot(e.x - bm.tx, e.y - bm.ty) <= bm.radius + e.w * 0.4) {
              this.damageEnemy(e, bm.dmg, 'fire', bm.owner, bm.tx, bm.ty, 2);
            }
          }
          this.bombs.splice(i, 1);
        }
      }
    }

    damageEnemy(e, rawDmg, elem, ownerIdx, hitX, hitY, lv = 1) {
      if (e.dead) return;
      let dmg = rawDmg;

      // PvZ Elemental Weakness bonus (2X on mobs, 1.5X on Mega Bosses!)
      if (e.weak && e.weak === elem) {
        dmg *= e.boss ? 1.5 : 2.0;
        if (e.hurtFlash <= 0.02 && Math.random() < 0.32) {
          const txt = elem === 'fire' ? (e.boss ? 'MELT!' : 'MELT 2X!') : elem === 'ice' ? 'COOL 2X!' : (e.boss ? 'ZAP!' : 'ZAP 2X!');
          const col = elem === 'fire' ? '#ff7b3b' : elem === 'ice' ? '#6be6ff' : '#ffd13b';
          this.addPopup(e.x, e.y - e.h * 0.6, txt, col);
        }
      }

      e.hp -= dmg;
      e.hurtFlash = 0.11;

      // Knockback away from impact (smaller for bosses)
      const kbAng = Math.atan2(e.y - hitY, e.x - hitX);
      const kbForce = e.boss ? 18 : elem === 'candy' ? 115 : 52;
      e.kbVx = Math.cos(kbAng) * kbForce;
      e.kbVy = Math.sin(kbAng) * kbForce;

      const partCol = elem === 'ice' ? '#9ff2ff' : elem === 'fire' ? '#ff9f43' : elem === 'zap' ? '#ffd13b' : '#ff77a8';
      this.spawnBurst(hitX, hitY, partCol, 3);

      // ===== PvZ ELEMENTAL STATUSES & EXPLOSIVE REACTIONS! =====
      const wasChilled = e.chillTimer > 0 || e.freezeTimer > 0;
      const wasBurning = e.burnTimer > 0;

      if (elem === 'ice') {
        if (wasBurning && e.reactCd <= 0) {
          this.triggerSteamShatter(e, ownerIdx);
        } else {
          e.chillTimer = Math.max(e.chillTimer, e.boss ? 1.8 : 2.6 + lv * 0.25);
          e.frostStacks += (e.weak === 'ice' ? 1.5 : 1);
          const freezeReq = e.boss ? 14 : 3;
          if (e.frostStacks >= freezeReq && e.freezeTimer <= 0 && (!e.boss || (e.freezeImmuneCd || 0) <= 0)) {
            e.frostStacks = 0;
            e.freezeTimer = e.boss ? 0.65 : 1.45;
            if (e.boss) { e.freezeImmuneCd = 5.0; e.chargeTelegraph = 0; e.chargeTimer = 0; }
            Audio.sfx.freezeComplete();
            this.spawnBurst(e.x, e.y, '#c8f8ff', 8);
            if (!e.boss && Math.random() < 0.35) this.addPopup(e.x, e.y - 10, 'FROZEN!', '#6be6ff');
            else if (e.boss) this.addPopup(e.x, e.y - 14, 'BOSS FROZEN!', '#6be6ff');
          }
        }
      } else if (elem === 'fire') {
        if (wasChilled && e.reactCd <= 0) {
          this.triggerSteamShatter(e, ownerIdx);
        } else {
          e.burnTimer = Math.max(e.burnTimer, 2.8 + lv * 0.3);
        }
      } else if (elem === 'zap') {
        let extraChains = 0;
        if (wasChilled && e.reactCd <= 0) {
          e.reactCd = 0.5;
          extraChains = 3;
          this.addPopup(e.x, e.y - 12, 'SUPER ZAP!', '#6be6ff');
          Audio.sfx.emp();
        } else if (wasBurning && e.reactCd <= 0) {
          e.reactCd = 0.5;
          e.burnTimer = 0;
          this.rings.push({ x: e.x, y: e.y, r: 6, maxR: 42, color: '#ffd13b', life: 0.24, maxLife: 0.24 });
          this.spawnBurst(e.x, e.y, '#ffd13b', 10);
          this.addPopup(e.x, e.y - 12, 'OVERLOAD!', '#ffd13b');
          this.triggerShake(0.12, 2);
          for (const other of this.enemies) {
            if (other === e || other.dead) continue;
            if (Math.hypot(other.x - e.x, other.y - e.y) <= 44) {
              other.hp -= 16 + lv * 4;
              other.hurtFlash = 0.14;
              if (other.hp <= 0) this.killEnemy(other, ownerIdx);
            }
          }
        }
        this.chainLightning(e, 1 + lv + extraChains, 85 + extraChains * 14, 7 + lv * 3, ownerIdx);
      }

      if (e.hp <= 0) this.killEnemy(e, ownerIdx);
    }

    triggerSteamShatter(e, ownerIdx) {
      e.reactCd = 0.5;
      e.chillTimer = 0;
      e.freezeTimer = 0;
      e.burnTimer = 0;
      const rad = 46;
      this.rings.push({ x: e.x, y: e.y, r: 6, maxR: rad, color: '#f7f8fc', life: 0.25, maxLife: 0.25 });
      this.decals.push({ x: e.x, y: e.y, r: 22, color: 'rgba(159, 242, 255, 0.3)', life: 2.4, maxLife: 2.4 });
      this.spawnBurst(e.x, e.y, '#9ff2ff', 10);
      this.spawnBurst(e.x, e.y, '#ff9f43', 8);
      this.addPopup(e.x, e.y - 14, 'STEAM SHATTER!', '#f7f8fc');
      Audio.sfx.kickBall();
      this.triggerShake(0.11, 2);
      for (const other of this.enemies) {
        if (other.dead) continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= rad) {
          other.hp -= 22;
          other.hurtFlash = 0.14;
          if (other.hp <= 0) this.killEnemy(other, ownerIdx);
        }
      }
    }

    chainLightning(startEnemy, jumps, range, dmg, ownerIdx) {
      const hit = new Set([startEnemy]);
      let cur = startEnemy;
      for (let j = 0; j < jumps; j++) {
        let next = null, bestD = range;
        for (const cand of this.enemies) {
          if (cand.dead || hit.has(cand)) continue;
          const d = Math.hypot(cand.x - cur.x, cand.y - cur.y);
          if (d < bestD) { bestD = d; next = cand; }
        }
        if (!next) break;
        hit.add(next);
        this.arcs.push({ x1: cur.x, y1: cur.y, x2: next.x, y2: next.y, life: 0.14 });
        const mult = next.weak === 'zap' ? 2.0 : 1;
        next.hp -= dmg * mult;
        next.hurtFlash = 0.1;
        if (next.hp <= 0) this.killEnemy(next, ownerIdx);
        cur = next;
      }
    }

    killEnemy(e, ownerIdx) {
      if (e.dead) return;
      e.dead = true;
      this.kills++;
      this.addScore(e.score);
      this.spawnBurst(e.x, e.y, e.boss ? '#ffd13b' : '#f7f8fc', e.boss ? 28 : 8);

      if (e.boss) {
        this.bossesDefeated++;
        Audio.sfx.stageClear();
        this.triggerShake(0.32, 5);
        this.input.rumble(ownerIdx || 0, 190, 0.7, 0.65);
        this.addPopup(e.x, e.y - 16, `${e.bossSpec.name} KO! +${e.score}`, '#ffd13b');
        this.chests.push({ x: e.x, y: e.y, life: 25 });
        const stars = this.bossesDefeated >= 4 ? 3 : this.bossesDefeated >= 2 ? 2 : 1;
        Storage.setStars(GAME_ID, stars);
        if (e.isFinal) {
          this.state = 'victory';
          this.notifyUI();
          return;
        }
      } else {
        if (this.kills % 2 === 0) Audio.sfx.enemyPop(1);
        this.gems.push({ x: e.x, y: e.y, val: e.xp, big: e.xp >= 4, life: 18 });
        if (this.powerups.length < 6 && Math.random() < 0.085) {
          this.spawnPowerup(e.x + 6, e.y, this.pickPowerupType(false));
        }
      }
    }

    updateEnemies(dt) {
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.dead) continue;
        e.animTime += dt;
        if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt);
        if (e.reactCd > 0) e.reactCd = Math.max(0, e.reactCd - dt);
        if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
        if (e.freezeTimer > 0) e.freezeTimer = Math.max(0, e.freezeTimer - dt);
        if (e.freezeImmuneCd > 0) e.freezeImmuneCd = Math.max(0, e.freezeImmuneCd - dt);

        // Boss Phase Enrage Transitions (progressively harder & more intense!)
        if (e.boss) {
          const hpFrac = e.hp / Math.max(1, e.maxHp);
          const wantPhase = (e.bossTier >= 4 && hpFrac <= 0.28) ? 3 : (e.bossTier >= 2 && hpFrac <= 0.55) ? 2 : 1;
          if (wantPhase > e.bossPhase) {
            e.bossPhase = wantPhase;
            e.speed *= 1.18;
            e.shootCd = Math.min(e.shootCd, 0.5);
            Audio.sfx.alarm();
            this.triggerShake(0.28, 4);
            this.rings.push({ x: e.x, y: e.y, r: 8, maxR: 72, color: '#ff4d5a', life: 0.35, maxLife: 0.35 });
            this.spawnBurst(e.x, e.y, '#ffd13b', 18);
            this.addPopup(e.x, e.y - 18, wantPhase === 3 ? 'FINAL OVERDRIVE!' : 'BOSS RAGE MODE!', '#ff4d5a');
            // Drop a helpful battlefield pickup on phase shift so intense boss fights stay fair!
            const dropPos = { x: clamp(e.x + (Math.random() < 0.5 ? -44 : 44), WALL_PAD + 16, ARENA_W - WALL_PAD - 16), y: clamp(e.y, WALL_PAD + 16, ARENA_H - WALL_PAD - 16) };
            this.pushOutOfObstacles(dropPos, 16);
            this.spawnPowerup(dropPos.x, dropPos.y, this.pickPowerupType(true));
          }
        }

        // Fire Burn DOT!
        if (e.burnTimer > 0) {
          e.burnTimer = Math.max(0, e.burnTimer - dt);
          e.burnTick -= dt;
          if (e.burnTick <= 0) {
            e.burnTick = 0.42;
            const burnDmg = (4 + (this.upgrades.fire || 1) * 1.6) * (e.weak === 'fire' ? 2.0 : 1);
            e.hp -= burnDmg;
            this.particles.push({ x: e.x + (Math.random() - 0.5) * 8, y: e.y - 4, vx: 0, vy: -26, life: 0.24, size: 2, color: '#ff7b3b' });
            if (e.hp <= 0) { this.killEnemy(e, 0); continue; }
          }
        }

        // Knockback decay
        e.x += e.kbVx * dt;
        e.y += e.kbVy * dt;
        e.kbVx *= Math.pow(0.04, dt);
        e.kbVy *= Math.pow(0.04, dt);

        const target = this.nearestLivingPlayer(e.x, e.y);
        if (target && e.freezeTimer <= 0) {
          const slow = e.chillTimer > 0 ? (e.boss ? 0.68 : 0.45) : 1;
          const ang = Math.atan2(target.y - e.y, target.x - e.x);
          e.facing = Math.cos(ang) >= 0 ? 1 : -1;

          // Regular ranged enemies & Mega Boss Charge + Bullet Patterns!
          if (e.boss) {
            if (e.chargeTelegraph > 0) {
              // Pause briefly showing bright red warning line before rocketing forward!
              e.chargeTelegraph -= dt;
              e.chargeAng = ang;
              if (e.chargeTelegraph <= 0) {
                e.chargeTimer = e.bossPhase >= 2 ? 0.5 : 0.42;
                Audio.sfx.kickBall();
                this.spawnBurst(e.x, e.y, e.bossSpec.barColor, 10);
              }
            } else if (e.chargeTimer > 0) {
              e.chargeTimer -= dt;
              const cSpd = (e.bossSpec.chargeSpd || 210) * (e.bossPhase >= 2 ? 1.15 : 1);
              e.x += Math.cos(e.chargeAng) * cSpd * dt;
              e.y += Math.sin(e.chargeAng) * cSpd * dt;
              if (this.tick % 2 === 0) {
                this.particles.push({ x: e.x, y: e.y, vx: -Math.cos(e.chargeAng) * 20, vy: -Math.sin(e.chargeAng) * 20, life: 0.25, size: 3, color: e.bossSpec.barColor });
              }
              if (e.chargeTimer <= 0) {
                // Slam ring of bullets at the end of a high-tier boss charge!
                const ringCount = e.bossTier >= 3 ? 8 : 5;
                for (let k = 0; k < ringCount; k++) {
                  const a = e.chargeAng + (Math.PI * 2 * k) / ringCount;
                  const bSpd = (e.bossSpec.bulletSpd || 105) * 0.92;
                  this.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 4, color: e.bossSpec.barColor, life: 2.4 });
                }
                this.triggerShake(0.14, 3);
              }
            } else {
              e.x += Math.cos(ang) * e.speed * slow * dt;
              e.y += Math.sin(ang) * e.speed * slow * dt;
              e.shootCd -= dt * slow;
              if (e.shootCd <= 0) this.fireBossPattern(e, target);

              e.chargeCd -= dt * (e.bossPhase >= 2 ? 1.3 : 1);
              if (e.chargeCd <= 0 && Math.hypot(target.x - e.x, target.y - e.y) < 220) {
                e.chargeTelegraph = 0.65;
                e.chargeAng = ang;
                e.chargeCd = Math.max(3.0, (e.bossSpec.chargeCd || 6.0) / (e.bossPhase >= 2 ? 1.25 : 1));
                Audio.sfx.alertBlip();
                this.addPopup(e.x, e.y - 18, 'DASH! CHARGE!', '#ff4d5a');
              }
            }

            e.summonCd -= dt;
            if (e.summonCd <= 0 && this.enemies.length < 36) {
              e.summonCd = e.bossPhase >= 2 ? 4.8 : 6.0;
              const cnt = (e.bossSpec.summonCount || 2) + (e.bossPhase >= 3 ? 1 : 0);
              for (let s = 0; s < cnt; s++) {
                this.spawnEnemy(e.bossSpec.summon || 'ginger', {
                  x: clamp(e.x + (Math.random() - 0.5) * 56, WALL_PAD, ARENA_W - WALL_PAD),
                  y: clamp(e.y + (Math.random() - 0.5) * 56, WALL_PAD, ARENA_H - WALL_PAD),
                });
              }
            }
          } else {
            e.x += Math.cos(ang) * e.speed * slow * dt;
            e.y += Math.sin(ang) * e.speed * slow * dt;
            if (e.shoot) {
              e.shootCd -= dt * slow;
              if (e.shootCd <= 0 && Math.hypot(target.x - e.x, target.y - e.y) < 195) {
                e.shootCd = (ENEMY_DEFS[e.type].shootCd || 2.8);
                const bSpd = e.shoot === 'tinShot' ? 105 : 88;
                const col = e.shoot === 'iceOrb' ? '#6be6ff' : e.shoot === 'fireOrb' ? '#ff7b3b' : '#ffd13b';
                this.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ang) * bSpd, vy: Math.sin(ang) * bSpd, r: 3.5, color: col, life: 2.5 });
              }
            }
          }
        }

        e.x = clamp(e.x, WALL_PAD, ARENA_W - WALL_PAD);
        e.y = clamp(e.y, WALL_PAD, ARENA_H - WALL_PAD);
        this.pushOutOfObstacles(e, Math.min(12, e.w * 0.42));

        // Contact damage against players (Dash invulnerability passes right through!)
        for (const p of this.players) {
          if (!p.alive || p.invuln > 0) continue;
          if (Math.hypot(p.x - e.x, p.y - e.y) < (e.w * 0.45 + 6)) {
            this.hurtPlayer(p);
          }
        }
      }
      this.enemies = this.enemies.filter((e) => !e.dead);
    }

    fireBossPattern(boss, target) {
      const ang = Math.atan2(target.y - boss.y, target.x - boss.x);
      const pat = boss.pattern;
      const enraged = boss.bossPhase >= 2;
      const tierBonus = Math.min(35, (boss.bossTier - 1) * 8);
      const bSpd = (boss.bossSpec.bulletSpd || 105) * (enraged ? 1.15 : 1) + tierBonus * 0.4;
      boss.shootCd = Math.max(0.55, boss.bossSpec.shootCd * (boss.bossPhase >= 3 ? 0.68 : enraged ? 0.8 : 1));
      boss.patternCycle = (boss.patternCycle || 0) + 1;

      if (pat === 'crumbRing') {
        const count = enraged ? 10 : 7;
        for (let i = 0; i < count; i++) {
          const a = ang + (Math.PI * 2 * i) / count;
          this.enemyBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 4, color: '#e59a54', life: 2.8 });
        }
      } else if (pat === 'frostFan') {
        const half = enraged ? 3 : 2;
        for (let k = -half; k <= half; k++) {
          const a = ang + k * 0.17;
          this.enemyBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 4, color: '#6be6ff', life: 2.7 });
        }
        if (enraged) {
          // Bonus fast aimed ice spike!
          this.enemyBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(ang) * (bSpd * 1.3), vy: Math.sin(ang) * (bSpd * 1.3), r: 4.5, color: '#f7f8fc', life: 2.6 });
        }
      } else if (pat === 'tinSpiral') {
        boss.spiralAngle += 0.42;
        const count = enraged ? 10 : 8;
        for (let i = 0; i < count; i++) {
          const a = boss.spiralAngle + (Math.PI * 2 * i) / count;
          this.enemyBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 3.8, color: '#ffd13b', life: 2.9 });
        }
        if (boss.patternCycle % 2 === 0) {
          // Aimed 3-way sniper burst!
          [-0.14, 0, 0.14].forEach((off) => {
            this.enemyBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(ang + off) * (bSpd * 1.22), vy: Math.sin(ang + off) * (bSpd * 1.22), r: 4, color: '#ff4d5a', life: 2.6 });
          });
        }
      } else {
        // Mega Krampus Bot (Final Boss): rotates multi-ring spiral + 5-way aimed spread!
        boss.spiralAngle += 0.48;
        if (boss.patternCycle % 2 === 1) {
          const count = boss.bossPhase >= 3 ? 14 : enraged ? 12 : 10;
          const col = boss.patternCycle % 4 === 1 ? '#ff4d5a' : '#6be6ff';
          for (let i = 0; i < count; i++) {
            const a = boss.spiralAngle + (Math.PI * 2 * i) / count;
            this.enemyBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 4, color: col, life: 3.0 });
          }
        } else {
          [-0.36, -0.18, 0, 0.18, 0.36].forEach((off) => {
            this.enemyBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(ang + off) * (bSpd * 1.25), vy: Math.sin(ang + off) * (bSpd * 1.25), r: 4.2, color: '#ffd13b', life: 2.7 });
          });
        }
      }
      Audio.sfx.toss();
    }

    updateEnemyBullets(dt) {
      for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
        const eb = this.enemyBullets[i];
        eb.life -= dt;
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (eb.life <= 0 || eb.x < 0 || eb.x > ARENA_W || eb.y < 0 || eb.y > ARENA_H) {
          this.enemyBullets.splice(i, 1);
          continue;
        }
        // Village cottages & giant Christmas tree block enemy bullets for real tactical cover!
        let hitCover = false;
        for (const ob of this.obstacles) {
          if (Math.hypot(eb.x - ob.x, eb.y - ob.y) < ob.r + eb.r * 0.5) {
            this.spawnBurst(eb.x, eb.y, eb.color, 4);
            this.enemyBullets.splice(i, 1);
            hitCover = true;
            break;
          }
        }
        if (hitCover) continue;
        for (const p of this.players) {
          if (!p.alive || p.invuln > 0) continue;
          if (Math.hypot(p.x - eb.x, p.y - eb.y) < eb.r + 5) {
            this.hurtPlayer(p);
            this.enemyBullets.splice(i, 1);
            break;
          }
        }
      }
    }

    hurtPlayer(p) {
      if (p.invuln > 0 || !p.alive) return;
      p.hearts--;
      p.invuln = 1.45;
      Audio.sfx.hurt();
      this.triggerShake(0.22, 4);
      this.input.rumble(p.index, 140, 0.7, 0.65);
      this.spawnBurst(p.x, p.y, '#ff4d5a', 14);
      if (p.hearts <= 0) {
        p.alive = false;
        p.reviveProgress = 0;
        this.addPopup(p.x, p.y - 12, this.players.length > 1 ? 'STAND NEAR TO REVIVE!' : 'DOWN!', '#ff4d5a');
      } else {
        this.addPopup(p.x, p.y - 12, 'OUCH!', '#ff4d5a');
      }
    }

    pickPowerupType(isSupplyDrop) {
      const lowHp = this.players.some((p) => !p.alive || p.hearts <= 3);
      const anyHurt = this.players.some((p) => !p.alive || p.hearts < p.maxHearts);
      const r = Math.random();
      if (lowHp && r < 0.36) return 'medkit';
      if (anyHurt && r < (isSupplyDrop ? 0.22 : 0.32)) return isSupplyDrop ? 'medkit' : 'heart';
      if (!isSupplyDrop && r < 0.16) return 'heart';
      return WEAPON_POWERUP_KEYS[Math.floor(Math.random() * WEAPON_POWERUP_KEYS.length)];
    }

    spawnPowerup(x, y, type) {
      const def = POWERUP_DEFS[type];
      if (!def) return;
      this.powerups.push({ type, x, y, life: 16.0 });
      this.rings.push({ x, y, r: 4, maxR: 20, color: def.color, life: 0.3, maxLife: 0.3 });
    }

    applyPowerup(p, type) {
      const def = POWERUP_DEFS[type];
      if (!def) return;
      Audio.sfx.pickup();
      this.spawnBurst(p.x, p.y, def.color, 14);
      this.input.rumble(p.index, 65, 0.4, 0.35);

      if (def.kind === 'weapon') {
        p.weaponMode = type;
        p.weaponTimer = def.dur;
        p.fireCd = 0;
        this.addScore(150);
        this.addPopup(p.x, p.y - 14, `${def.label}!`, def.color);
      } else {
        const healAmt = type === 'medkit' ? 2 : 1;
        const fallen = this.players.find((o) => !o.alive);
        if (type === 'medkit' && fallen) {
          fallen.alive = true; fallen.hearts = 2; fallen.invuln = 2.2;
          fallen.x = p.x; fallen.y = p.y;
          this.addPopup(p.x, p.y - 14, `${fallen.label} REVIVED!`, '#3dff72');
        }
        if (p.hearts < p.maxHearts) {
          p.hearts = Math.min(p.maxHearts, p.hearts + healAmt);
          p.invuln = Math.max(p.invuln, 1.0);
          this.addPopup(p.x, p.y - 14, def.label, def.color);
        } else {
          this.addScore(250);
          this.addPopup(p.x, p.y - 14, 'MAX HP +250!', '#ffd13b');
        }
      }
    }

    updateGemsAndChests(dt) {
      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const pk = this.powerups[i];
        pk.life -= dt;
        if (pk.life <= 0) { this.powerups.splice(i, 1); continue; }
        const p = this.nearestLivingPlayer(pk.x, pk.y);
        if (p && Math.hypot(p.x - pk.x, p.y - pk.y) < 17) {
          this.applyPowerup(p, pk.type);
          this.powerups.splice(i, 1);
        }
      }

      for (let i = this.gems.length - 1; i >= 0; i--) {
        const g = this.gems[i];
        g.life -= dt;
        if (g.life <= 0) { this.gems.splice(i, 1); continue; }
        const p = this.nearestLivingPlayer(g.x, g.y);
        if (!p) continue;
        const d = Math.hypot(p.x - g.x, p.y - g.y);
        if (d < 68 || g.magnet) {
          const pull = g.magnet ? 290 : 185;
          g.x += ((p.x - g.x) / Math.max(1, d)) * pull * dt;
          g.y += ((p.y - g.y) / Math.max(1, d)) * pull * dt;
        }
        if (d < 13) {
          if (g.heal) {
            if (p.hearts < p.maxHearts) { p.hearts++; this.addPopup(p.x, p.y - 12, '+1 HEART!', '#ff5c6c'); }
            else { this.addScore(150); this.addPopup(p.x, p.y - 12, '+150!', '#ffd13b'); }
            Audio.sfx.pickup();
          } else {
            this.xp += g.val;
            this.addScore(g.val * 10);
            Audio.sfx.select();
            while (this.xp >= this.xpNext) {
              this.xp -= this.xpNext;
              this.level++;
              this.xpNext = Math.round(this.xpNext * 1.32 + 6);
              this.pendingLevelUps++;
            }
          }
          this.gems.splice(i, 1);
        }
      }

      for (let i = this.chests.length - 1; i >= 0; i--) {
        const ch = this.chests[i];
        ch.life -= dt;
        if (ch.life <= 0) { this.chests.splice(i, 1); continue; }
        const p = this.nearestLivingPlayer(ch.x, ch.y);
        if (p && Math.hypot(p.x - ch.x, p.y - ch.y) < 18) {
          Audio.sfx.unlock();
          this.addScore(500);
          this.players.forEach((pl) => { if (pl.alive) pl.hearts = Math.min(pl.maxHearts, pl.hearts + 1); });
          this.gems.forEach((g) => { g.magnet = true; }); // Pull ALL XP gems on the map!
          this.pendingLevelUps++;
          this.spawnBurst(ch.x, ch.y, '#ffd13b', 22);
          this.addPopup(ch.x, ch.y - 14, 'SUPER GIFT CHEST!', '#ffd13b');
          this.chests.splice(i, 1);
        }
      }
    }

    openLevelUpScreen() {
      this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
      const pool = UPGRADES.filter((u) => {
        if (u.id === 'heal') return this.players.some((p) => p.alive && p.hearts < p.maxHearts);
        return (this.upgrades[u.id] || 0) < u.maxLv;
      });
      // Always guarantee 3 cards (pad with Cocoa Heal if nearly maxed out!)
      const shuffled = pool.slice().sort(() => Math.random() - 0.5);
      const choices = shuffled.slice(0, 3);
      while (choices.length < 3) choices.push(UPGRADES[UPGRADES.length - 1]);
      this.levelUpChoices = choices;
      this.levelUpIdx = 1;
      this.levelUpGuard = 0.35; // Prevents accidental instant pick while holding Fire/Dash!
      this.state = 'levelUp';
      Audio.sfx.unlock();
      this.notifyUI();
    }

    pickUpgrade(slotIdx) {
      const card = this.levelUpChoices[slotIdx];
      if (!card) return;
      if (card.id === 'heal') {
        this.players.forEach((p) => {
          if (p.alive) { p.hearts = Math.min(p.maxHearts, p.hearts + 2); p.invuln = Math.max(p.invuln, 1.5); }
        });
      } else {
        this.upgrades[card.id] = Math.min(card.maxLv, (this.upgrades[card.id] || 0) + 1);
      }
      Audio.sfx.confirm();
      const lead = this.players.find((p) => p.alive);
      if (lead) {
        this.spawnBurst(lead.x, lead.y, card.color, 16);
        this.addPopup(lead.x, lead.y - 16, `${card.name} UP!`, card.color);
      }
      this.state = 'playing';
      if (this.pendingLevelUps > 0) this.openLevelUpScreen();
      else this.notifyUI();
    }

    nearestLivingPlayer(x, y) {
      let best = null, bestD = Infinity;
      for (const p of this.players) {
        if (!p.alive) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }
    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const s = 26 + Math.random() * 72;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25 + Math.random() * 0.22, size: Math.random() < 0.45 ? 3 : 2, color });
      }
    }
    addPopup(x, y, text, color = '#ffd13b') {
      this.popups.push({ x, y, text, color, life: 0.85 });
    }
    updateVisualFX(dt) {
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i]; r.life -= dt;
        r.r = r.maxR * (1 - Math.max(0, r.life / r.maxLife));
        if (r.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.arcs.length - 1; i >= 0; i--) { this.arcs[i].life -= dt; if (this.arcs[i].life <= 0) this.arcs.splice(i, 1); }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i]; pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i]; pop.life -= dt; pop.y -= 18 * dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }
      for (let i = this.decals.length - 1; i >= 0; i--) {
        this.decals[i].life -= dt;
        if (this.decals[i].life <= 0) this.decals.splice(i, 1);
      }
    }

    // ===== RENDERING =====
    render() {
      const ctx = this.bctx;
      ctx.imageSmoothingEnabled = false;
      if (this.state === 'title') this.renderTitleScreen(ctx);
      else {
        this.renderArena(ctx);
        if (this.state === 'levelUp') this.renderLevelUpOverlay(ctx);
        if (this.state === 'paused') this.renderPauseOverlay(ctx);
        if (this.state === 'victory') this.renderVictoryOverlay(ctx);
        if (this.state === 'gameOver') this.renderGameOverOverlay(ctx);
      }
      CoreSprites.present(this.ctx, this.buf, this.knitMode, SCALE);
    }

    renderTitleScreen(ctx) {
      ctx.fillStyle = '#0c1528';
      ctx.fillRect(0, 0, W, H);
      CoreSprites.drawGirder(ctx, 0, 0, W, 6);
      CoreSprites.drawGirder(ctx, 0, H - 6, W, 6);
      for (const sf of this.snowflakes) {
        ctx.fillStyle = sf.big ? 'rgba(247,248,252,0.5)' : 'rgba(159,242,255,0.32)';
        ctx.fillRect(Math.round(sf.x), Math.round(sf.y), sf.big ? 2 : 1, sf.big ? 2 : 1);
      }

      Font.draw(ctx, 'SANTA SURVIVORS', W / 2, 14, '#6be6ff', 3, 'center', '#12294a');
      Font.draw(ctx, 'ICE + FIRE + LIGHTNING MACHINE-GUN ARENA!', W / 2, 41, '#ffd13b', 1, 'center', '#141926');
      Font.draw(ctx, 'HOLD FIRE TO BLAST   *   TAP DASH TO DODGE!', W / 2, 53, '#cfd7e6', 1, 'center');

      const drawPill = (x, y, w, label, active) => {
        ctx.fillStyle = active ? '#d92128' : '#182442'; ctx.fillRect(x, y, w, 16);
        ctx.strokeStyle = active ? '#ffd13b' : '#465c8a'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 15);
        Font.draw(ctx, label, x + w / 2, y + 5, active ? '#ffd13b' : '#b7c7e6', 1, 'center');
      };
      drawPill(120, 68, 110, '1 PLAYER [1]', this.numPlayers === 1);
      drawPill(250, 68, 110, '2P CO-OP [2]', this.numPlayers === 2);

      const bx = 48, by = 92, bw = 384, bh = 104;
      ctx.fillStyle = '#090f1d'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#f7f8fc'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'PICK YOUR STARTER ELEMENT', W / 2, by + 6, '#f7f8fc', 1, 'center');

      const f = Math.floor(this.tick / 14) % 2;
      HERO_DEFS.forEach((h, i) => {
        const cx = bx + 64 + i * 128, cy = by + 44;
        const p1 = this.p1Choice === i;
        const p2 = this.numPlayers === 2 && this.p2Choice === i;
        const drawBox = (col, pad) => {
          ctx.strokeStyle = col; ctx.lineWidth = 2;
          ctx.strokeRect(cx - 26 - pad, cy - 20 - pad, 52 + pad * 2, 42 + pad * 2);
        };
        if (p1) drawBox('#ff4d5a', 0);
        if (p2) drawBox('#4da6ff', p1 ? 3 : 0);
        CoreSprites.drawSprite(ctx, this.baked[h.id][p1 || p2 ? f : 0], cx - 14, cy - 15, true, 2);
        const iconKey = h.elem === 'ice' ? 'iconIce' : h.elem === 'fire' ? 'iconFire' : 'iconZap';
        CoreSprites.drawSprite(ctx, this.baked[iconKey], cx + 10, cy - 16, true, 1);
        if (p1 && p2) { Font.draw(ctx, 'P1', cx - 12, by + 16, '#ff4d5a', 1, 'center'); Font.draw(ctx, 'P2', cx + 12, by + 16, '#4da6ff', 1, 'center'); }
        else if (p1) Font.draw(ctx, 'P1', cx, by + 16, '#ff4d5a', 1, 'center');
        else if (p2) Font.draw(ctx, 'P2', cx, by + 16, '#4da6ff', 1, 'center');
        Font.draw(ctx, h.name, cx, by + 68, h.color, 1, 'center');
        Font.draw(ctx, h.tag, cx, by + 79, '#cfd7e6', 1, 'center');
      });

      const hint = this.gamepadActive ? 'STICK/DPAD: HERO   Y: 1P/2P   B: CALENDAR' : 'A/D: HERO   1/2: MODE   CLICK OR ENTER';
      Font.draw(ctx, hint, W / 2, by + 92, '#738bb8', 1, 'center');

      ctx.fillStyle = Math.floor(this.tick / 18) % 2 === 0 ? '#1fa845' : '#168034';
      ctx.fillRect(146, 206, 188, 22);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1; ctx.strokeRect(146.5, 206.5, 187, 21);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO PLAY' : 'TAP OR ENTER TO PLAY', W / 2, 214, '#f7f8fc', 1, 'center', '#103b1c');
      Font.draw(ctx, `HI-SCORE ${padScore(this.highScore)}`, W / 2, 238, '#ffd13b', 1, 'center');
      Font.draw(ctx, 'MIX ICE + FIRE = STEAM SHATTER!  ICE + ZAP = SUPER ZAP!', W / 2, 251, '#6be6ff', 1, 'center');
    }

    renderArena(ctx) {
      ctx.fillStyle = '#15223b';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      const sx = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * 2 * this.shakeMag) : 0;
      const sy = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * 2 * this.shakeMag) : 0;
      ctx.translate(Math.round(-this.camX + sx), Math.round(-this.camY + HUD_H + sy));

      // Knitted snowy North Pole Village floor!
      this.renderVillageFloor(ctx);

      // Fading frost/scorch decals from elemental blasts!
      for (const dc of this.decals) {
        ctx.save();
        ctx.globalAlpha = clamp(dc.life / dc.maxLife, 0, 1);
        ctx.fillStyle = dc.color;
        ctx.beginPath(); ctx.arc(dc.x, dc.y, dc.r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Candy-cane arena fence border!
      CoreSprites.drawGirder(ctx, 0, 0, ARENA_W, 10);
      CoreSprites.drawGirder(ctx, 0, ARENA_H - 10, ARENA_W, 10);
      ctx.fillStyle = '#d92128'; ctx.fillRect(0, 10, 10, ARENA_H - 20); ctx.fillRect(ARENA_W - 10, 10, 10, ARENA_H - 20);
      ctx.fillStyle = '#f7f8fc';
      for (let y = 14; y < ARENA_H - 14; y += 16) {
        ctx.fillRect(0, y, 10, 6);
        ctx.fillRect(ARENA_W - 10, y, 10, 6);
      }

      // Shockwave rings
      for (const r of this.rings) {
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = clamp(r.life / r.maxLife, 0, 1);
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Destructible Holiday Supply Crates (shoot or dash-smash for loot!)
      for (const cr of this.crates) {
        const cx = Math.round(cr.x - 8), cy = Math.round(cr.y - 8);
        ctx.fillStyle = 'rgba(8, 12, 24, 0.42)';
        ctx.fillRect(cx + 1, cy + 14, 14, 3);
        ctx.fillStyle = cr.hurtFlash > 0 ? '#ffffff' : '#9c1419';
        ctx.fillRect(cx, cy, 16, 15);
        ctx.fillStyle = cr.hurtFlash > 0 ? '#ffffff' : '#d92128';
        ctx.fillRect(cx + 1, cy + 1, 14, 11);
        ctx.fillStyle = cr.ribbon;
        ctx.fillRect(cx + 6, cy, 4, 15);
        ctx.fillRect(cx, cy + 5, 16, 3);
        ctx.fillRect(cx + 4, cy - 2, 3, 2); ctx.fillRect(cx + 9, cy - 2, 3, 2);
      }

      // Village Landmarks (Cottages, Pine Trees, Snowmen, Lampposts & Central Giant Tree!)
      this.renderVillageProps(ctx);

      // XP Star Gems & Heart Pickups
      for (const g of this.gems) {
        const bob = Math.sin(this.tick * 0.16 + g.x) * 1.5;
        if (g.heal) {
          CoreSprites.drawSprite(ctx, this.baked.heart, g.x - 4, g.y - 4 + bob, true, 1);
        } else {
          ctx.fillStyle = g.big ? '#ffd13b' : '#6be6ff';
          const sz = g.big ? 4 : 3;
          ctx.fillRect(Math.round(g.x - sz / 2), Math.round(g.y - sz / 2 + bob), sz, sz);
          ctx.fillStyle = '#f7f8fc';
          ctx.fillRect(Math.round(g.x), Math.round(g.y - 1 + bob), 1, 1);
        }
      }

      // Weapon-Swap & Health Power-Up Drops!
      for (const pk of this.powerups) {
        if (pk.life < 3.0 && Math.floor(this.tick / 5) % 2 === 0) continue;
        const def = POWERUP_DEFS[pk.type];
        const bob = Math.sin(this.tick * 0.14 + pk.x) * 2;
        ctx.fillStyle = def.color;
        ctx.globalAlpha = 0.24 + 0.1 * Math.sin(this.tick * 0.16);
        ctx.beginPath(); ctx.arc(pk.x, pk.y + bob, 10, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = def.color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(pk.x, pk.y + bob, 9.5, 0, Math.PI * 2); ctx.stroke();
        const ic = this.baked[def.icon];
        CoreSprites.drawSprite(ctx, ic, Math.round(pk.x - ic.w / 2), Math.round(pk.y - ic.h / 2 + bob), true, 1);
        Font.draw(ctx, def.short, pk.x, pk.y + 10 + bob, def.color, 1, 'center', '#090e1a');
      }

      // Golden Gift Chests
      for (const ch of this.chests) {
        const bob = Math.sin(this.tick * 0.15) * 2;
        ctx.fillStyle = 'rgba(255, 209, 59, 0.28)';
        ctx.beginPath(); ctx.arc(ch.x, ch.y, 11, 0, Math.PI * 2); ctx.fill();
        CoreSprites.drawSprite(ctx, this.baked.chest, ch.x - 5, ch.y - 5 + bob, true, 1);
      }

      // Dash afterimages
      for (const ai of this.afterimages) {
        ctx.save();
        ctx.globalAlpha = clamp(ai.life * 3, 0, 0.55);
        CoreSprites.drawSprite(ctx, this.baked[ai.sprite][0], ai.x - 7, ai.y - 7, ai.facing > 0, 1);
        ctx.restore();
      }

      // Enemies
      for (const e of this.enemies) this.renderEnemy(ctx, e);

      // Lock-on target reticle for auto-aim visibility
      for (const p of this.players) {
        if (p.alive && p.lockTarget && !p.lockTarget.dead) {
          const t = p.lockTarget;
          const r = Math.round(t.w * 0.6) + 3;
          ctx.strokeStyle = 'rgba(255, 209, 59, 0.72)';
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(t.x - r) + 0.5, Math.round(t.y - r) + 0.5, r * 2, r * 2);
        }
      }

      // Players & Peppermint Orbit Shields
      for (const p of this.players) this.renderPlayer(ctx, p);

      // Ornament Bombs in flight
      for (const bm of this.bombs) {
        const u = clamp(bm.t / bm.dur, 0, 1);
        const bx = bm.sx + (bm.tx - bm.sx) * u;
        const by = bm.sy + (bm.ty - bm.sy) * u - Math.sin(u * Math.PI) * 28;
        ctx.strokeStyle = 'rgba(255, 77, 90, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(bm.tx, bm.ty, bm.radius * u, 0, Math.PI * 2); ctx.stroke();
        CoreSprites.drawSprite(ctx, this.baked.iconBomb, bx - 5, by - 5, true, 1);
      }

      // Player Elemental Machine-Gun Bullets
      for (const b of this.bullets) {
        const rx = Math.round(b.x), ry = Math.round(b.y);
        if (b.elem === 'ice') {
          ctx.fillStyle = '#5ce1ff'; ctx.fillRect(rx - 3, ry - 2, 6, 4);
          ctx.fillStyle = '#f7f8fc'; ctx.fillRect(rx - 2, ry - 1, 4, 2);
        } else if (b.elem === 'fire') {
          ctx.fillStyle = '#d92128'; ctx.fillRect(rx - 3, ry - 3, 6, 6);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(rx - 2, ry - 2, 4, 4);
        } else {
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(rx - 3, ry - 1, 6, 3);
          ctx.fillStyle = '#f7f8fc'; ctx.fillRect(rx - 1, ry - 2, 2, 5);
        }
      }

      // Enemy Bullets (bright outlined orbs — easy to read & Dash through!)
      for (const eb of this.enemyBullets) {
        ctx.fillStyle = '#090e1a';
        ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r + 1.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = eb.color;
        ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f7f8fc';
        ctx.fillRect(Math.round(eb.x - 1), Math.round(eb.y - 1), 2, 2);
      }

      // Jagged Chain Lightning Arcs!
      for (const arc of this.arcs) {
        ctx.strokeStyle = '#ffd13b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const mx = (arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 10;
        const my = (arc.y1 + arc.y2) / 2 + (Math.random() - 0.5) * 10;
        ctx.moveTo(arc.x1, arc.y1); ctx.lineTo(mx, my); ctx.lineTo(arc.x2, arc.y2);
        ctx.stroke();
        ctx.strokeStyle = '#f7f8fc';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Particles & Floating Popups
      for (const pt of this.particles) { ctx.fillStyle = pt.color; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size); }
      for (const pop of this.popups) Font.draw(ctx, pop.text, pop.x, pop.y, pop.color, 1, 'center', '#0c101b');

      ctx.restore();

      // Subtle foreground snowfall
      for (const sf of this.snowflakes) {
        ctx.fillStyle = 'rgba(247, 248, 252, 0.25)';
        ctx.fillRect(Math.round(sf.x), Math.round(sf.y), sf.big ? 2 : 1, sf.big ? 2 : 1);
      }

      // Off-screen pointers for Power-Up Drops, Golden Chests & Mega Bosses!
      this.renderEdgePointers(ctx);

      // Active Boss HP Bar!
      const boss = this.enemies.find((e) => e.boss);
      if (boss) {
        const bw = 200, bx = W / 2 - bw / 2, by = HUD_H + 5;
        ctx.fillStyle = 'rgba(9, 14, 26, 0.88)'; ctx.fillRect(bx - 3, by - 2, bw + 6, 16);
        const phaseTxt = boss.bossPhase >= 3 ? ' [OVERDRIVE!]' : boss.bossPhase === 2 ? ' [RAGE!]' : '';
        Font.draw(ctx, `${boss.bossSpec.name}${phaseTxt}`, W / 2, by, boss.bossPhase >= 2 ? '#ff5c6c' : '#ffd13b', 1, 'center');
        ctx.fillStyle = '#2a1c28'; ctx.fillRect(bx, by + 9, bw, 4);
        ctx.fillStyle = boss.bossPhase >= 2 && this.tick % 8 < 4 ? '#ff4d5a' : boss.bossSpec.barColor;
        ctx.fillRect(bx, by + 9, Math.max(2, Math.round(bw * clamp(boss.hp / boss.maxHp, 0, 1))), 4);
      }

      const p1 = this.players[0];
      if (p1 && p1.weaponMode) {
        const wDef = POWERUP_DEFS[p1.weaponMode];
        const bw = 112, bx = W / 2 - bw / 2, by = H - 18;
        ctx.fillStyle = 'rgba(9, 14, 26, 0.85)'; ctx.fillRect(bx - 3, by - 2, bw + 6, 16);
        ctx.strokeStyle = wDef.color; ctx.lineWidth = 1; ctx.strokeRect(bx - 2.5, by - 1.5, bw + 5, 15);
        Font.draw(ctx, wDef.label, W / 2, by, wDef.color, 1, 'center');
        ctx.fillStyle = '#1b2640'; ctx.fillRect(bx, by + 9, bw, 3);
        ctx.fillStyle = wDef.color; ctx.fillRect(bx, by + 9, Math.round(bw * clamp(p1.weaponTimer / wDef.dur, 0, 1)), 3);
      }

      this.renderHUD(ctx);
    }

    renderVillageFloor(ctx) {
      const cx = ARENA_W / 2, cy = ARENA_H / 2;
      // Rich twilight snowfield
      ctx.fillStyle = '#1d3258';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      // Soft knitted snowdrifts & sparkling snow tiles
      for (const patch of this.decorPatches) {
        ctx.fillStyle = 'rgba(218, 238, 255, 0.13)';
        ctx.fillRect(patch.x, patch.y, patch.w, patch.h);
        ctx.fillStyle = 'rgba(247, 248, 252, 0.16)';
        ctx.fillRect(patch.x + 2, patch.y, patch.w - 4, 2);
      }

      // Cobblestone North Pole Avenues (N/S/E/W) + Central Holiday Plaza!
      ctx.fillStyle = '#2d3b59';
      ctx.fillRect(cx - 22, 12, 44, ARENA_H - 24);
      ctx.fillRect(12, cy - 20, ARENA_W - 24, 40);
      ctx.fillStyle = '#3b4c70';
      for (let y = 18; y < ARENA_H - 18; y += 14) {
        ctx.fillRect(cx - 18 + (y % 28 === 0 ? 0 : 6), y, 14, 9);
        ctx.fillRect(cx + 2 + (y % 28 === 0 ? 4 : 0), y, 14, 9);
      }
      for (let x = 18; x < ARENA_W - 18; x += 14) {
        ctx.fillRect(x, cy - 16 + (x % 28 === 0 ? 0 : 4), 10, 11);
        ctx.fillRect(x, cy + 2 + (x % 28 === 0 ? 3 : 0), 10, 11);
      }

      // Central Holiday Plaza circle
      ctx.fillStyle = '#314266';
      ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 209, 59, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 76, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 215, 110, 0.1)';
      ctx.beginPath(); ctx.arc(cx, cy, 56, 0, Math.PI * 2); ctx.fill();

      // Glistening Frozen Ice Skating Pond (SE quadrant — +18% skate boost!)
      const pnd = this.icePond;
      ctx.save();
      ctx.fillStyle = '#dbeeff';
      ctx.beginPath(); ctx.ellipse(pnd.x, pnd.y, pnd.rx + 5, pnd.ry + 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3ca9db';
      ctx.beginPath(); ctx.ellipse(pnd.x, pnd.y, pnd.rx, pnd.ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6be6ff';
      ctx.beginPath(); ctx.ellipse(pnd.x - 6, pnd.y - 4, pnd.rx * 0.78, pnd.ry * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(247, 248, 252, 0.45)';
      ctx.fillRect(pnd.x - 36, pnd.y - 16, 26, 2);
      ctx.fillRect(pnd.x + 8, pnd.y + 8, 28, 2);
      ctx.fillRect(pnd.x - 14, pnd.y + 18, 18, 2);
      Font.draw(ctx, 'ICE RINK +SPD', pnd.x, pnd.y + pnd.ry + 6, '#9ff2ff', 1, 'center', '#0d1930');
      ctx.restore();

      // Warm golden glow pools cast by lampposts
      for (const lp of this.lampposts) {
        ctx.fillStyle = 'rgba(255, 215, 100, 0.11)';
        ctx.beginPath(); ctx.arc(lp.x, lp.y + 4, 24, 0, Math.PI * 2); ctx.fill();
      }
    }

    renderVillageProps(ctx) {
      // Snowy Pine Trees (perimeter + inner cover)
      const lightCols = ['#ff4d5a', '#ffd13b', '#6be6ff', '#3dff72'];
      for (const tr of this.pines) {
        const x = tr.x, y = tr.y;
        ctx.fillStyle = 'rgba(8, 12, 24, 0.42)';
        ctx.fillRect(x - 10, y + 6, 20, 5);
        ctx.fillStyle = '#5e3415'; ctx.fillRect(x - 3, y + 2, 6, 8);
        ctx.fillStyle = '#126328';
        ctx.fillRect(x - 12, y - 4, 24, 8);
        ctx.fillRect(x - 9, y - 12, 18, 8);
        ctx.fillRect(x - 5, y - 19, 10, 7);
        ctx.fillStyle = '#1fa845';
        ctx.fillRect(x - 10, y - 5, 20, 5);
        ctx.fillRect(x - 7, y - 13, 14, 5);
        ctx.fillRect(x - 3, y - 20, 6, 5);
        ctx.fillStyle = '#f7f8fc';
        ctx.fillRect(x - 9, y - 6, 18, 2);
        ctx.fillRect(x - 6, y - 14, 12, 2);
        ctx.fillRect(x - 2, y - 21, 4, 2);
        if (tr.lit) {
          const shift = Math.floor(this.tick / 16);
          ctx.fillStyle = lightCols[(shift + x) % 4]; ctx.fillRect(x - 6, y - 2, 2, 2);
          ctx.fillStyle = lightCols[(shift + x + 1) % 4]; ctx.fillRect(x + 4, y - 3, 2, 2);
          ctx.fillStyle = lightCols[(shift + x + 2) % 4]; ctx.fillRect(x - 2, y - 10, 2, 2);
          ctx.fillStyle = '#ffd13b'; ctx.fillRect(x - 1, y - 23, 2, 2);
        }
      }

      // Cozy North Pole Cottages (solid cover + glowing windows + brick chimneys!)
      for (const c of this.cottages) {
        const x = c.x, y = c.y;
        ctx.fillStyle = 'rgba(8, 12, 24, 0.48)';
        ctx.fillRect(x - 24, y + 12, 48, 8);
        // Cabin walls
        ctx.fillStyle = '#6b3e22'; ctx.fillRect(x - 20, y - 6, 40, 22);
        ctx.fillStyle = '#8a5430'; ctx.fillRect(x - 19, y - 5, 38, 20);
        // Brick chimney
        ctx.fillStyle = '#b52b24'; ctx.fillRect(x + 9, y - 24, 7, 13);
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(x + 8, y - 25, 9, 2);
        // Snowy gabled roof
        ctx.fillStyle = c.roof;
        ctx.fillRect(x - 23, y - 11, 46, 7);
        ctx.fillRect(x - 18, y - 17, 36, 7);
        ctx.fillRect(x - 11, y - 22, 22, 6);
        ctx.fillStyle = '#f7f8fc';
        ctx.fillRect(x - 24, y - 12, 48, 3);
        ctx.fillRect(x - 18, y - 18, 36, 3);
        ctx.fillRect(x - 11, y - 23, 22, 3);
        // Glowing warm windows & door
        ctx.fillStyle = '#382112'; ctx.fillRect(x - 4, y + 3, 8, 13);
        ctx.fillStyle = c.trim; ctx.fillRect(x + 2, y + 9, 1, 2);
        const glow = Math.floor(this.tick / 20 + x) % 2 === 0 ? '#ffd13b' : '#ffe680';
        ctx.fillStyle = glow;
        ctx.fillRect(x - 15, y - 1, 8, 8);
        ctx.fillRect(x + 7, y - 1, 8, 8);
        ctx.fillStyle = '#5e3415';
        ctx.fillRect(x - 11, y - 1, 1, 8); ctx.fillRect(x - 15, y + 3, 8, 1);
        ctx.fillRect(x + 11, y - 1, 1, 8); ctx.fillRect(x + 7, y + 3, 8, 1);
        Font.draw(ctx, c.label, x, y - 10, '#f7f8fc', 1, 'center', '#141926');
      }

      // Jolly Village Snowmen!
      for (const sm of this.snowmen) {
        const x = sm.x, y = sm.y;
        ctx.fillStyle = 'rgba(8, 12, 24, 0.35)'; ctx.fillRect(x - 6, y + 5, 12, 3);
        ctx.fillStyle = '#f7f8fc';
        ctx.fillRect(x - 5, y - 1, 10, 7);
        ctx.fillRect(x - 4, y - 8, 8, 7);
        ctx.fillStyle = '#d92128'; ctx.fillRect(x - 4, y - 2, 8, 2);
        ctx.fillStyle = '#141926'; ctx.fillRect(x - 2, y - 6, 1, 1); ctx.fillRect(x + 1, y - 6, 1, 1);
        ctx.fillRect(x - 4, y - 10, 8, 2); ctx.fillRect(x - 3, y - 13, 6, 3);
        ctx.fillStyle = '#f47b20'; ctx.fillRect(x, y - 5, 3, 1);
      }

      // Candy-Cane Lampposts!
      for (const lp of this.lampposts) {
        const x = lp.x, y = lp.y;
        ctx.fillStyle = '#505c73'; ctx.fillRect(x - 3, y + 2, 6, 3);
        ctx.fillStyle = '#d92128'; ctx.fillRect(x - 1, y - 12, 2, 14);
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(x - 1, y - 10, 2, 3); ctx.fillRect(x - 1, y - 4, 2, 3);
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(x - 3, y - 16, 6, 4);
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(x - 1, y - 15, 2, 2);
      }

      // Central Landmark: GIANT LIT CHRISTMAS TREE!
      const gt = this.giantTree;
      const gx = gt.x, gy = gt.y;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.5)';
      ctx.beginPath(); ctx.ellipse(gx, gy + 12, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5e3415'; ctx.fillRect(gx - 5, gy + 2, 10, 14);
      // 4 Lush pine tiers
      [[-22, -4, 44, 11], [-18, -14, 36, 11], [-13, -24, 26, 11], [-7, -33, 14, 10]].forEach(([ox, oy, w, h]) => {
        ctx.fillStyle = '#126328'; ctx.fillRect(gx + ox, gy + oy, w, h);
        ctx.fillStyle = '#1fa845'; ctx.fillRect(gx + ox + 2, gy + oy, w - 4, h - 3);
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(gx + ox + 1, gy + oy, w - 2, 2);
      });
      // Twinkling colorful Christmas lights!
      const tw = Math.floor(this.tick / 12);
      [[-14, 1], [-4, 2], [7, 0], [14, 2], [-10, -8], [2, -7], [10, -9], [-6, -18], [5, -17], [0, -26]].forEach(([ox, oy], idx) => {
        ctx.fillStyle = lightCols[(tw + idx) % 4];
        ctx.fillRect(gx + ox, gy + oy, 3, 3);
      });
      // Pulsing Golden Tree-Topper Star!
      const starPulse = Math.floor(this.tick / 10) % 2 === 0;
      ctx.fillStyle = 'rgba(255, 209, 59, 0.35)';
      ctx.beginPath(); ctx.arc(gx, gy - 37, starPulse ? 8 : 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd13b';
      ctx.fillRect(gx - 3, gy - 39, 6, 4); ctx.fillRect(gx - 1, gy - 41, 2, 8);
      ctx.fillStyle = '#f7f8fc'; ctx.fillRect(gx - 1, gy - 38, 2, 2);
      // Tiny wrapped gifts resting under the tree!
      ctx.fillStyle = '#d92128'; ctx.fillRect(gx - 15, gy + 9, 6, 5);
      ctx.fillStyle = '#ffd13b'; ctx.fillRect(gx - 13, gy + 9, 2, 5);
      ctx.fillStyle = '#2587c9'; ctx.fillRect(gx + 9, gy + 10, 6, 5);
      ctx.fillStyle = '#ff77a8'; ctx.fillRect(gx + 11, gy + 10, 2, 5);
    }

    renderEdgePointers(ctx) {
      const targets = [];
      for (const ch of this.chests) targets.push({ x: ch.x, y: ch.y, label: 'CHEST', color: '#ffd13b' });
      for (const pk of this.powerups) {
        const def = POWERUP_DEFS[pk.type];
        if (def) targets.push({ x: pk.x, y: pk.y, label: def.short, color: def.color });
      }
      for (const e of this.enemies) {
        if (e.boss) targets.push({ x: e.x, y: e.y, label: 'BOSS', color: '#ff4d5a' });
      }

      for (const t of targets) {
        const sx = t.x - this.camX;
        const sy = t.y - this.camY + HUD_H;
        if (sx >= 12 && sx <= W - 12 && sy >= HUD_H + 10 && sy <= H - 12) continue;
        const ex = clamp(sx, 26, W - 26);
        const ey = clamp(sy, HUD_H + 16, H - 16);
        const pulse = Math.floor(this.tick / 10) % 2 === 0;
        ctx.fillStyle = 'rgba(9, 14, 26, 0.85)';
        ctx.fillRect(Math.round(ex - 22), Math.round(ey - 6), 44, 12);
        ctx.strokeStyle = pulse ? t.color : '#f7f8fc';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(ex - 21.5), Math.round(ey - 5.5), 43, 11);
        Font.draw(ctx, t.label, ex, ey - 3, t.color, 1, 'center');
      }
    }

    renderEnemy(ctx, e) {
      const sp = this.baked[e.sprite][e.freezeTimer > 0 ? 0 : Math.floor(e.animTime * 6) % 2];
      const dw = sp.w * e.scale, dh = sp.h * e.scale;
      const dx = Math.round(e.x - dw / 2), dy = Math.round(e.y - dh / 2);

      // Ground shadow
      ctx.fillStyle = 'rgba(8, 12, 24, 0.4)';
      ctx.fillRect(Math.round(e.x - e.w * 0.4), Math.round(e.y + dh / 2 - 2), Math.round(e.w * 0.8), 3);

      // Telegraphed Boss Charge Warning Line & Rage Aura!
      if (e.boss && e.bossPhase >= 2) {
        ctx.strokeStyle = this.tick % 6 < 3 ? 'rgba(255, 77, 90, 0.7)' : 'rgba(255, 209, 59, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.w * 0.65 + 4, 0, Math.PI * 2); ctx.stroke();
      }
      if (e.boss && e.chargeTelegraph > 0) {
        ctx.strokeStyle = this.tick % 4 < 2 ? '#ff4d5a' : '#ffd13b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.chargeAng) * 110, e.y + Math.sin(e.chargeAng) * 110);
        ctx.stroke();
        Font.draw(ctx, '!', e.x, dy - 16, '#ff4d5a', 2, 'center', '#090e1a');
      }

      CoreSprites.drawSprite(ctx, sp, dx, dy, e.facing > 0, e.scale);

      // Golden Crown on Mega Bosses!
      if (e.boss) {
        const cx = Math.round(e.x), cy = dy - 6 + Math.round(Math.sin(this.tick * 0.14));
        ctx.fillStyle = '#ffd13b';
        ctx.fillRect(cx - 6, cy + 1, 12, 3);
        ctx.fillRect(cx - 6, cy - 1, 2, 3); ctx.fillRect(cx - 1, cy - 2, 2, 4); ctx.fillRect(cx + 4, cy - 1, 2, 3);
        ctx.fillStyle = '#ff4d5a'; ctx.fillRect(cx - 1, cy + 1, 2, 2);
      }

      // PvZ Elemental Status Overlays!
      if (e.freezeTimer > 0) {
        ctx.fillStyle = 'rgba(130, 238, 255, 0.52)';
        ctx.fillRect(dx - 1, dy - 1, dw + 2, dh + 2);
        ctx.strokeStyle = '#f7f8fc'; ctx.lineWidth = 1;
        ctx.strokeRect(dx - 0.5, dy - 0.5, dw + 1, dh + 1);
      } else if (e.chillTimer > 0) {
        ctx.fillStyle = 'rgba(107, 230, 255, 0.34)';
        ctx.fillRect(dx, dy, dw, dh);
      }
      if (e.burnTimer > 0) {
        ctx.fillStyle = this.tick % 6 < 3 ? '#ff7b3b' : '#ffd13b';
        ctx.fillRect(Math.round(e.x - 4), dy - 3, 3, 3);
        ctx.fillRect(Math.round(e.x + 2), dy - 4, 2, 4);
      }
      if (e.hurtFlash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillRect(dx, dy, dw, dh);
      }
    }

    renderPlayer(ctx, p) {
      if (!p.alive) {
        // Co-op Revive Circle!
        ctx.strokeStyle = '#3dff72'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.stroke();
        Font.draw(ctx, 'REVIVE!', p.x, p.y - 16, '#3dff72', 1, 'center', '#090e1a');
        if (p.reviveProgress > 0) {
          ctx.fillStyle = '#3dff72';
          ctx.fillRect(Math.round(p.x - 12), Math.round(p.y + 12), Math.round(24 * p.reviveProgress), 3);
        }
        return;
      }

      // Spinning Peppermint Orbit Shield!
      const candyLv = this.upgrades.candy || 0;
      if (candyLv > 0) {
        const count = 1 + candyLv;
        const radius = 26 + Math.min(10, candyLv * 2);
        for (let i = 0; i < count; i++) {
          const ang = p.orbitAngle + (Math.PI * 2 * i) / count;
          const ox = Math.round(p.x + Math.cos(ang) * radius);
          const oy = Math.round(p.y + Math.sin(ang) * radius);
          CoreSprites.drawSprite(ctx, this.baked.iconCandy, ox - 5, oy - 4, true, 1);
        }
      }

      if (p.invuln > 0 && p.dashTimer <= 0 && Math.floor(this.tick / 4) % 2 === 0) return;

      // Ground shadow + Dash cooldown micro-bar under feet
      ctx.fillStyle = 'rgba(8, 12, 24, 0.45)';
      ctx.fillRect(Math.round(p.x - 5), Math.round(p.y + 6), 10, 3);
      if (p.dashCd > 0) {
        const readyFrac = clamp(1 - p.dashCd / 0.95, 0, 1);
        ctx.fillStyle = '#182442'; ctx.fillRect(Math.round(p.x - 6), Math.round(p.y + 10), 12, 2);
        ctx.fillStyle = '#6be6ff'; ctx.fillRect(Math.round(p.x - 6), Math.round(p.y + 10), Math.round(12 * readyFrac), 2);
      }

      if (p.weaponMode && (p.weaponTimer > 2.2 || Math.floor(this.tick / 4) % 2 === 0)) {
        const wDef = POWERUP_DEFS[p.weaponMode];
        ctx.strokeStyle = wDef.color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.stroke();
      }

      const frame = Math.floor(p.animTime * 8) % 2;
      CoreSprites.drawSprite(ctx, this.baked[p.hero.id][frame], Math.round(p.x - 7), Math.round(p.y - 8), p.facing > 0, 1);

      if (this.players.length > 1) {
        Font.draw(ctx, p.label, p.x, p.y - 16, p.badgeColor, 1, 'center', '#0c101b');
      }
    }

    renderHUD(ctx) {
      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, W, HUD_H);
      // Bright XP progress bar along bottom edge of HUD!
      ctx.fillStyle = '#192642';
      ctx.fillRect(0, HUD_H - 4, W, 4);
      ctx.fillStyle = '#3dff72';
      ctx.fillRect(0, HUD_H - 4, Math.round(W * clamp(this.xp / Math.max(1, this.xpNext), 0, 1)), 4);

      const p1 = this.players[0];
      if (p1) {
        for (let h = 0; h < p1.maxHearts; h++) {
          CoreSprites.drawSprite(ctx, h < p1.hearts ? this.baked.heart : this.baked.heartEmpty, 6 + h * 10, 4, true, 1);
        }
        Font.draw(ctx, `LV ${this.level}`, 60, 5, '#3dff72', 1, 'left');
      }

      // Active element badges in HUD
      let badgeX = 96;
      [['ice', 'iconIce', '#6be6ff'], ['fire', 'iconFire', '#ff7b3b'], ['zap', 'iconZap', '#ffd13b'], ['candy', 'iconCandy', '#ff77a8'], ['bomb', 'iconBomb', '#ff4d5a']].forEach(([k, ic, col]) => {
        if ((this.upgrades[k] || 0) > 0) {
          CoreSprites.drawSprite(ctx, this.baked[ic], badgeX, 3, true, 1);
          Font.draw(ctx, String(this.upgrades[k]), badgeX + 12, 6, col, 1, 'left');
          badgeX += 20;
        }
      });

      const clockLabel = this.endless ? `ENDLESS ${fmtTime(this.elapsed)}` : fmtTime(this.elapsed);
      Font.draw(ctx, clockLabel, W / 2, 5, '#ffd13b', 1, 'center');

      const p2 = this.players[1];
      if (p2) {
        Font.draw(ctx, 'P2', W - 118, 5, '#4da6ff', 1, 'left');
        for (let h = 0; h < p2.maxHearts; h++) {
          CoreSprites.drawSprite(ctx, h < p2.hearts ? this.baked.heart : this.baked.heartEmpty, W - 102 + h * 10, 4, true, 1);
        }
        Font.draw(ctx, padScore(this.score), W - 6, 5, '#f7f8fc', 1, 'right');
      } else {
        Font.draw(ctx, `KO ${this.kills}`, W - 70, 5, '#9ff2ff', 1, 'right');
        Font.draw(ctx, padScore(this.score), W - 6, 5, '#f7f8fc', 1, 'right');
      }
      Font.draw(ctx, this.gamepadActive ? 'HOLD X: FIRE   A: DASH' : 'HOLD F: FIRE   SPACE: DASH', W / 2, 14, '#738bb8', 1, 'center');
    }

    renderLevelUpOverlay(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 24, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      Font.draw(ctx, `LEVEL ${this.level}! PICK A POWER-UP`, W / 2, 42, '#ffd13b', 2, 'center', '#141926');

      this.levelUpChoices.forEach((card, i) => {
        const cx = 36 + i * 136, cy = 76, cw = 128, ch = 128;
        const sel = this.levelUpIdx === i;
        ctx.fillStyle = sel ? '#1a2c52' : '#0f182e';
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = sel ? '#ffd13b' : card.color;
        ctx.lineWidth = sel ? 3 : 1;
        ctx.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2);

        const curLv = this.upgrades[card.id] || 0;
        const badge = card.id === 'heal' ? 'INSTANT' : curLv === 0 ? 'NEW!' : `LV ${curLv} -> ${curLv + 1}`;
        Font.draw(ctx, badge, cx + cw / 2, cy + 10, sel ? '#ffd13b' : '#9ff2ff', 1, 'center');
        const ic = this.baked[card.icon];
        CoreSprites.drawSprite(ctx, ic, Math.round(cx + cw / 2 - ic.w), cy + 28, true, 2);
        Font.draw(ctx, card.name, cx + cw / 2, cy + 62, card.color, 1, 'center');

        // Split short description cleanly into two lines
        const words = card.desc.split(' ');
        const mid = Math.ceil(words.length / 2);
        Font.draw(ctx, words.slice(0, mid).join(' '), cx + cw / 2, cy + 82, '#f7f8fc', 1, 'center');
        Font.draw(ctx, words.slice(mid).join(' '), cx + cw / 2, cy + 94, '#cfd7e6', 1, 'center');
        Font.draw(ctx, sel ? '[ PICK! ]' : `[${i + 1}]`, cx + cw / 2, cy + 112, sel ? '#3dff72' : '#6c82b0', 1, 'center');
      });

      Font.draw(ctx, this.gamepadActive ? 'DPAD/STICK: CHOOSE   PRESS A TO PICK' : 'A/D + ENTER   OR CLICK ANY CARD', W / 2, 222, '#9ff2ff', 1, 'center');
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.84)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const bx = 82, by = 56, bw = 316, bh = 154;
      ctx.fillStyle = '#11192e'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#6be6ff'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'PAUSED', W / 2, by + 14, '#ffd13b', 2, 'center', '#090e1a');
      Font.draw(ctx, 'PvZ ELEMENT COMBOS:', W / 2, by + 44, '#3dff72', 1, 'center');
      Font.draw(ctx, 'ICE + FIRE = STEAM SHATTER!', W / 2, by + 58, '#f7f8fc', 1, 'center');
      Font.draw(ctx, 'ICE + ZAP = SUPER CHAIN ZAP!', W / 2, by + 70, '#6be6ff', 1, 'center');
      if (this.gamepadActive) {
        Font.draw(ctx, '[A / START] RESUME', W / 2, by + 96, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[X] RESTART   [B] HERO SELECT', W / 2, by + 114, '#9ff2ff', 1, 'center');
        Font.draw(ctx, `[LB] MUSIC   [RB] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 132, '#ffd13b', 1, 'center');
      } else {
        Font.draw(ctx, '[P / SPACE] RESUME', W / 2, by + 96, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[R] RESTART   [T] HERO SELECT', W / 2, by + 114, '#9ff2ff', 1, 'center');
        Font.draw(ctx, `[M] MUTE  [B] MUSIC  [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 132, '#ffd13b', 1, 'center');
      }
    }

    renderVictoryOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 14, 28, 0.88)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      Font.draw(ctx, 'NORTH POLE SAVED!', W / 2, 46, '#3dff72', 3, 'center', '#0c3b1e');
      Font.draw(ctx, 'MEGA KRAMPUS BOT DEFEATED!', W / 2, 78, '#ffd13b', 1, 'center');
      const f = Math.floor(this.tick / 12) % 2;
      CoreSprites.drawSprite(ctx, this.baked.santa[f], W / 2 - 58, 98, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.elf[f], W / 2 - 14, 98, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.snowman[f], W / 2 + 30, 98, false, 2);
      Font.draw(ctx, `SCORE: ${padScore(this.score)}   KO: ${this.kills}   LV: ${this.level}`, W / 2, 148, '#f7f8fc', 1, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 164, '#ffd13b', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] CONTINUE ENDLESS MODE!' : '[ENTER / TAP] CONTINUE ENDLESS MODE!', W / 2, 188, '#3dff72', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] HERO SELECT' : '[T] HERO SELECT', W / 2, 212, '#9cb2db', 1, 'center');
    }

    renderGameOverOverlay(ctx) {
      ctx.fillStyle = 'rgba(10, 12, 24, 0.86)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      Font.draw(ctx, 'SNOWED UNDER!', W / 2, 52, '#ff4d5a', 3, 'center', '#3b090b');
      Font.draw(ctx, `SURVIVED ${fmtTime(this.elapsed)}   *   ${this.kills} MONSTERS BLASTED!`, W / 2, 92, '#ffd13b', 1, 'center');
      Font.draw(ctx, `LEVEL ${this.level}   *   BOSSES KO: ${this.bossesDefeated}`, W / 2, 110, '#6be6ff', 1, 'center');
      Font.draw(ctx, `SCORE: ${padScore(this.score)}   HI: ${padScore(this.highScore)}`, W / 2, 144, '#f7f8fc', 2, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 168, '#ffd13b', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] PLAY AGAIN' : '[ENTER / TAP] PLAY AGAIN', W / 2, 196, Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#f7f8fc', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] HERO SELECT' : '[T] HERO SELECT', W / 2, 222, '#9cb2db', 1, 'center');
    }
  }

  global.SantaSurvivorsGame = SantaSurvivorsGame;
})(window);
