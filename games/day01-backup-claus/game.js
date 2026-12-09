(function (global) {
  'use strict';

  const Audio = global.XmasAudio;
  const CoreSprites = global.XmasSprites;
  const GameSprites = global.BackupClausSprites;
  const Font = global.XmasFont;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;
  const Levels = global.BackupClausLevels;

  const GAME_ID = 'backup-claus';
  const W = 480;
  const H = 270;
  const HUD_H = 24;
  const SCALE = 3;
  const GRAVITY = 780;
  const MAX_FALL = 340;

  const HERO_DEFS = [
    { id: 'ginger',  name: 'GINGER',  tag: 'ICING + 2X JUMP',  atkLabel: 'ICING', speed: 112, jumpVel: -326, climbSpeed: 88,  doubleJump: true,  attackCooldown: 0.24, color: '#e59a54' },
    { id: 'snowman', name: 'SNOWMAN', tag: 'FAST FROST BEAM',  atkLabel: 'FROST', speed: 104, jumpVel: -320, climbSpeed: 78,  doubleJump: false, attackCooldown: 0.20, color: '#6be6ff' },
    { id: 'elf',     name: 'ELF',     tag: 'BAT + FAST CLIMB', atkLabel: 'BAT',   speed: 124, jumpVel: -330, climbSpeed: 114, doubleJump: false, attackCooldown: 0.22, color: '#34d363' },
  ];

  const ENEMY_SPECS = {
    burger:     { w: 16, h: 13, speed: 44, maxEncase: 3, score: 300,  flying: false },
    hotdog:     { w: 16, h: 10, speed: 58, maxEncase: 3, score: 350,  flying: false },
    frybox:     { w: 16, h: 13, speed: 34, maxEncase: 3, score: 450,  flying: false, shoots: 'fry' },
    pizza:      { w: 16, h: 12, speed: 56, maxEncase: 3, score: 500,  flying: true },
    soda:       { w: 16, h: 14, speed: 52, maxEncase: 3, score: 450,  flying: false, shoots: 'soda' },
    megahotdog: {
      w: 26, h: 17, speed: 52, maxEncase: 3.5, score: 2000, flying: false,
      boss: true, spriteKey: 'hotdog', bossName: 'MEGA HOT DOG', barColor: '#ff7b47',
      maxHp: 4, jumpVel: -255, jumpMin: 1.0, jumpMax: 1.8,
      summonPool: ['hotdog', 'burger'], summonShout: 'HOT DOG RUSH!',
    },
    megafrybox: {
      w: 26, h: 21, speed: 38, maxEncase: 4.0, score: 2200, flying: false, shoots: 'frySpread',
      boss: true, spriteKey: 'frybox', bossName: 'MEGA FRY BOX', barColor: '#ffd13b',
      maxHp: 5, jumpVel: -200, jumpMin: 2.0, jumpMax: 3.1,
      summonPool: ['frybox', 'hotdog'], summonShout: 'EXTRA CRISPY!',
    },
    megapizza: {
      w: 26, h: 20, speed: 62, maxEncase: 4.2, score: 2400, flying: true, shoots: 'pizzaDrop',
      boss: true, spriteKey: 'pizza', bossName: 'MEGA PIZZA SLICE', barColor: '#ff9f43',
      maxHp: 6,
      summonPool: ['pizza', 'hotdog'], summonShout: 'HOT DELIVERY!',
    },
    megasoda: {
      w: 26, h: 23, speed: 50, maxEncase: 4.5, score: 2600, flying: false, shoots: 'sodaSpread',
      boss: true, spriteKey: 'soda', bossName: 'MEGA SODA POP', barColor: '#ff4d79',
      maxHp: 7, jumpVel: -245, jumpMin: 1.5, jumpMax: 2.4,
      summonPool: ['soda', 'burger'], summonShout: 'FIZZ BLAST!',
    },
    megaburger: {
      w: 26, h: 21, speed: 44, maxEncase: 5.0, score: 3000, flying: false, shoots: 'burgerRage',
      boss: true, spriteKey: 'burger', bossName: 'MEGA BURGER', barColor: '#ff4d5a',
      maxHp: 8, jumpVel: -230, jumpMin: 1.8, jumpMax: 2.9,
      summonPool: ['burger', 'hotdog', 'frybox'], summonShout: 'ORDER UP!',
    },
  };

  const aabb = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

  class BackupClausGame {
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
          if (this.state === 'stageIntro' && (name === 'jump' || name === 'attack')) {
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
      this.hitStop = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      this.numPlayers = 1;
      this.p1Choice = 1; // Snowman
      this.p2Choice = 2; // Elf
      this.startStageIdx = 0;

      this.highScore = Storage.getHighScore(GAME_ID, 15000);
      this.newHighScore = false;

      this.stageIdx = 0;
      this.stage = null;
      this.stageElapsed = 0;
      this.hurryTriggered = false;
      this.chimneyUnlocked = false;
      this.stageNoHit = true;

      this.players = [];
      this.enemies = [];
      this.projectiles = [];
      this.pickups = [];
      this.particles = [];
      this.popups = [];
      this.snowflakes = Array.from({ length: 24 }, (_, i) => ({
        x: Math.random() * W,
        y: HUD_H + Math.random() * (H - HUD_H),
        r: i % 5 === 0 ? 5 : i % 3 === 0 ? 3 : 1,
        vy: 5 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
        bg: i % 3 === 0,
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
        const p1 = this.players[0];
        this.onStateChange({
          primaryLabel: p1 ? p1.hero.atkLabel : 'ATK',
          primarySub: 'HOLD',
        });
      }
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
        } else if (code === 'KeyQ' || code === 'BracketLeft') {
          this.startStageIdx = (this.startStageIdx + Levels.STAGES.length - 1) % Levels.STAGES.length; Audio.sfx.select();
        } else if (code === 'KeyE' || code === 'BracketRight') {
          this.startStageIdx = (this.startStageIdx + 1) % Levels.STAGES.length; Audio.sfx.select();
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyF') {
          Audio.sfx.confirm(); this.startNewGame();
        }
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
        else if (code === 'KeyR') { this.loadStage(this.stageIdx, false); Audio.sfx.confirm(); }
        else if (code === 'KeyT') this.returnToTitle();
        return;
      }

      if (this.state === 'stageIntro') {
        if (code === 'Space' || code === 'Enter' || code === 'KeyF') this.state = 'playing';
        return;
      }

      if (this.state === 'gameOver') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') { Audio.sfx.confirm(); this.startNewGame(this.stageIdx); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
        return;
      }

      if (this.state === 'victory') {
        if (code === 'Enter' || code === 'Space') { Audio.sfx.confirm(); this.loadStage(this.stageIdx + 1, true); }
        else if (code === 'KeyT' || code === 'Escape') this.returnToTitle();
      }
    }

    onCanvasClick(lx, ly) {
      if (this.state === 'title') {
        if (ly >= 70 && ly <= 96) {
          if (lx >= 105 && lx <= 236) { this.numPlayers = 1; Audio.sfx.select(); return; }
          if (lx >= 244 && lx <= 375) { this.numPlayers = 2; Audio.sfx.select(); return; }
        }
        if (ly >= 96 && ly <= 200 && lx >= 72 && lx <= 408) {
          const slot = clamp(Math.floor((lx - 72) / 112), 0, 2);
          if (this.numPlayers === 1 || ly < 162) this.p1Choice = slot;
          else this.p2Choice = slot;
          Audio.sfx.select();
          return;
        }
        if (ly >= 200 && ly <= 222) {
          this.startStageIdx = (this.startStageIdx + Levels.STAGES.length + (lx < W / 2 ? -1 : 1)) % Levels.STAGES.length;
          Audio.sfx.select();
          return;
        }
        if (ly >= 222 && ly <= 264 && lx >= 130 && lx <= 350) {
          Audio.sfx.confirm(); this.startNewGame();
        }
      } else if (this.state === 'stageIntro') {
        this.state = 'playing';
      } else if (this.state === 'paused') {
        if (ly >= 166 && ly <= 186) {
          if (lx < W / 2) { this.loadStage(this.stageIdx, false); Audio.sfx.confirm(); }
          else this.returnToTitle();
          return;
        }
        if (ly >= 187 && ly <= 212) {
          if (lx < 195) Audio.toggleMute();
          else if (lx < 275) Audio.toggleBgm();
          else this.cycleKnitMode();
          this.notifyUI();
          return;
        }
        this.togglePause();
      } else if (this.state === 'gameOver') {
        if (ly >= 227) this.returnToTitle();
        else { Audio.sfx.confirm(); this.startNewGame(this.stageIdx); }
      } else if (this.state === 'victory') {
        if (ly >= 206) this.returnToTitle();
        else { Audio.sfx.confirm(); this.loadStage(this.stageIdx + 1, true); }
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
          if (p0.just.lb) { this.startStageIdx = (this.startStageIdx + Levels.STAGES.length - 1) % Levels.STAGES.length; Audio.sfx.select(); }
          else if (p0.just.rb) { this.startStageIdx = (this.startStageIdx + 1) % Levels.STAGES.length; Audio.sfx.select(); }
          if (p0.just.a || p0.just.start) { Audio.sfx.confirm(); this.startNewGame(); return; }
          if (p0.just.b && this.shell) { this.shell.goHome(); return; }
        }
        if (this.input.isPad1Independent('left') || this.input.isPad1Independent('right')) {
          this.numPlayers = 2;
          this.p2Choice = (this.p2Choice + HERO_DEFS.length + (p1.just.left ? -1 : 1)) % HERO_DEFS.length;
          Audio.sfx.select();
        }
        if (this.input.isPad1Independent('start')) {
          if (this.numPlayers === 1) { this.numPlayers = 2; Audio.sfx.select(); }
          else { Audio.sfx.confirm(); this.startNewGame(); }
        }
        return;
      }

      if (this.state === 'stageIntro') {
        if (p0 && (p0.just.a || p0.just.x || p0.just.start)) this.state = 'playing';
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
        else if (p0 && p0.just.x) { this.loadStage(this.stageIdx, false); Audio.sfx.confirm(); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
        else if (p0 && p0.just.lb) { Audio.toggleBgm(); this.notifyUI(); }
        else if (p0 && p0.just.rb) { this.cycleKnitMode(); this.notifyUI(); }
        return;
      }

      if (this.state === 'gameOver') {
        if (p0 && (p0.just.a || p0.just.start)) { Audio.sfx.confirm(); this.startNewGame(this.stageIdx); }
        else if (p0 && (p0.just.b || p0.just.view)) this.returnToTitle();
        return;
      }

      if (this.state === 'victory') {
        if (p0 && (p0.just.a || p0.just.start)) { Audio.sfx.confirm(); this.loadStage(this.stageIdx + 1, true); }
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
      let jumpHeld = false, jumpJust = false, attackHeld = false, attackJust = false, dropJust = false;

      if (pIdx === 0) {
        left = down.has('KeyA') || (solo && down.has('ArrowLeft')) || !!td.left;
        right = down.has('KeyD') || (solo && down.has('ArrowRight')) || !!td.right;
        up = down.has('KeyW') || (solo && down.has('ArrowUp')) || !!td.up;
        downKey = down.has('KeyS') || (solo && down.has('ArrowDown')) || !!td.down;
        jumpHeld = down.has('Space') || down.has('KeyW') || !!td.jump || (solo && (down.has('ArrowUp') || down.has('KeyZ') || down.has('KeyK')));
        jumpJust = pressed.has('Space') || pressed.has('KeyW') || !!tp.jump || (solo && (pressed.has('ArrowUp') || pressed.has('KeyZ') || pressed.has('KeyK')));
        attackHeld = down.has('KeyF') || down.has('KeyG') || !!td.attack || (solo && (down.has('KeyJ') || down.has('KeyX') || down.has('ShiftLeft') || down.has('ShiftRight') || down.has('Enter')));
        attackJust = pressed.has('KeyF') || pressed.has('KeyG') || !!tp.attack || (solo && (pressed.has('KeyJ') || pressed.has('KeyX') || pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('Enter')));
        dropJust = !!tp.drop;
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        left = down.has('ArrowLeft') && kbOk('ArrowLeft');
        right = down.has('ArrowRight') && kbOk('ArrowRight');
        up = down.has('ArrowUp') && kbOk('ArrowUp');
        downKey = down.has('ArrowDown') && kbOk('ArrowDown');
        jumpHeld = (down.has('ArrowUp') && kbOk('ArrowUp')) || down.has('ShiftRight') || down.has('Slash');
        jumpJust = (pressed.has('ArrowUp') && kbOk('ArrowUp')) || pressed.has('ShiftRight') || pressed.has('Slash');
        attackHeld = down.has('KeyK') || down.has('KeyL') || (down.has('Enter') && kbOk('Enter')) || down.has('Numpad0') || down.has('Period');
        attackJust = pressed.has('KeyK') || pressed.has('KeyL') || (pressed.has('Enter') && kbOk('Enter')) || pressed.has('Numpad0') || pressed.has('Period');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) left = true;
        if (pad.curr.right) right = true;
        if (pad.curr.up) up = true;
        if (pad.curr.down) downKey = true;
        if (pad.curr.a) jumpHeld = true;
        if (pad.just.a) jumpJust = true;
        if (pad.curr.x || pad.curr.y || pad.curr.rb || pad.curr.rt) attackHeld = true;
        if (pad.just.x || pad.just.y || pad.just.rb || pad.just.rt) attackJust = true;
        if (pad.just.b || pad.just.lb) dropJust = true;
      }
      return { left, right, up, down: downKey, jumpHeld, jumpJust, attackHeld, attackJust, dropJust };
    }

    createPlayer(index, heroDef, spawn) {
      return {
        index,
        label: index === 0 ? 'P1' : 'P2',
        badgeColor: index === 0 ? '#ff4d5a' : '#4da6ff',
        hero: heroDef,
        x: spawn.x, y: spawn.y, w: 14, h: 17, vx: 0, vy: 0,
        facing: index === 0 ? 1 : -1,
        onGround: false, onLadder: false, coyote: 0, jumpBuffer: 0,
        airJumpsLeft: heroDef.doubleJump ? 1 : 0,
        dropThroughTimer: 0, attackCd: 0, holdFireCd: 0, attackBuffer: 0, batTimer: 0, batHitIds: new Set(),
        invuln: 2.0, kickGrace: 0, speedBoost: 0, starTimer: 0, rapidTimer: 0,
        hearts: 3, maxHearts: 3, alive: true, score: 0, animTime: 0,
      };
    }

    startNewGame(stageOverride = null) {
      this.newHighScore = false;
      this.stageIdx = stageOverride !== null ? stageOverride : this.startStageIdx;
      const stage = Levels.getStage(this.stageIdx);
      this.players = [this.createPlayer(0, HERO_DEFS[this.p1Choice], stage.spawns[0])];
      if (this.numPlayers === 2) {
        this.players.push(this.createPlayer(1, HERO_DEFS[this.p2Choice], stage.spawns[1]));
      }
      this.loadStage(this.stageIdx, false);
      Audio.startBgm('jingleArcade');
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2 || !this.stage) return;
      this.numPlayers = 2;
      this.p2Choice = this.p1Choice === 2 ? 1 : 2;
      const p2 = this.createPlayer(1, HERO_DEFS[this.p2Choice], this.stage.spawns[1]);
      this.players.push(p2);
      this.spawnBurst(p2.x + 7, p2.y + 8, '#4da6ff', 16);
      this.addPopup(p2.x + 7, p2.y - 6, 'P2 JOINED!', '#6be6ff');
      Audio.sfx.confirm();
    }

    loadStage(index, preservePlayers = true) {
      this.stageIdx = index;
      this.stage = Levels.getStage(index);
      this.stageElapsed = 0;
      this.hurryTriggered = false;
      this.chimneyUnlocked = false;
      this.stageNoHit = true;
      this.projectiles = [];
      this.pickups = [];
      this.particles = [];
      this.popups = [];

      this.players.forEach((p, idx) => {
        const sp = this.stage.spawns[idx] || this.stage.spawns[0];
        p.x = sp.x; p.y = sp.y; p.vx = 0; p.vy = 0;
        p.onGround = false; p.onLadder = false; p.coyote = 0; p.jumpBuffer = 0;
        p.dropThroughTimer = 0; p.attackCd = 0; p.holdFireCd = 0; p.attackBuffer = 0; p.batTimer = 0; p.invuln = 2.0;
        if (!preservePlayers) { p.hearts = 3; p.alive = true; p.speedBoost = 0; p.starTimer = 0; p.rapidTimer = 0; }
        else if (!p.alive) { p.hearts = 2; p.alive = true; }
      });

      this.enemies = this.stage.enemies.map((e, i) => this.makeEnemy(e, i + 1));
      this.state = 'stageIntro';
      this.stateTimer = 1.35;
      this.notifyUI();
    }

    makeEnemy(def, id) {
      const spec = ENEMY_SPECS[def.type];
      const spd = spec.speed * (this.stage ? this.stage.speedMult : 1);
      const loopBonus = spec.boss && this.stage && this.stage.loop > 1 ? Math.min(3, this.stage.loop - 1) : 0;
      const maxHp = (spec.maxHp || 1) + loopBonus;
      return {
        id, type: def.type, x: def.x, y: def.y, w: spec.w, h: spec.h,
        vx: (def.dir || 1) * spd, vy: 0, dir: def.dir || 1, baseSpeed: spd,
        flying: !!spec.flying, boss: !!spec.boss, hp: maxHp, maxHp,
        score: spec.score, maxEncase: spec.maxEncase, encase: 0, encaseDecayTimer: 0,
        encaseStyle: 'snow', encaseOwner: 0, ballState: 'none', ballTimer: 0,
        ballBounces: 0, ballCombo: 0, ballTurbo: false, ballOwner: 0, onGround: false,
        aiTimer: 0.8 + Math.random() * 1.4, shootTimer: 1.6 + Math.random() * 1.8,
        flyBaseY: def.y, flyPhase: Math.random() * Math.PI * 2, animTime: Math.random() * 4,
        hurtFlash: 0, bossSummonTimer: 5.2,
      };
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
        sf.x += Math.sin(this.tick * 0.02 + sf.phase) * 6 * dt;
        if (sf.y > H + 6) { sf.y = HUD_H - 4; sf.x = Math.random() * W; }
      }
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

      if (this.state === 'stageIntro') {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this.state = 'playing';
        return;
      }
      if (this.state === 'stageClear') {
        this.updateParticles(dt);
        this.updatePopups(dt);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          if (this.stageIdx + 1 === Levels.STAGES.length) {
            this.state = 'victory';
            Audio.sfx.stageClear();
            this.notifyUI();
          } else {
            this.loadStage(this.stageIdx + 1, true);
          }
        }
        return;
      }
      if (this.state !== 'playing') return;
      if (this.hitStop > 0) { this.hitStop = Math.max(0, this.hitStop - dt); return; }

      this.stageElapsed += dt;
      if (!this.hurryTriggered && !this.chimneyUnlocked && this.stageElapsed > 75) {
        this.hurryTriggered = true;
        Audio.sfx.hurry();
        this.addPopup(W / 2, 56, 'HURRY UP! SPICY MODE!', '#ffd13b');
        this.enemies.forEach((e) => { e.baseSpeed *= 1.25; });
      }

      for (const p of this.players) this.updatePlayer(p, dt);
      this.updateProjectiles(dt);
      this.updateEnemies(dt);
      this.updatePickups(dt);
      this.updateParticles(dt);
      this.updatePopups(dt);

      if (!this.chimneyUnlocked && this.enemies.length === 0) {
        this.chimneyUnlocked = true;
        Audio.sfx.unlock();
        const ch = this.stage.chimney;
        this.spawnBurst(ch.x, ch.y - 16, '#ffd13b', 24);
        this.addPopup(ch.x, ch.y - 36, 'CHIMNEY OPEN!', '#ffd13b');
        this.triggerShake(0.22, 3);
        this.input.rumble(0, 150, 0.5, 0.45);
      }

      if (this.chimneyUnlocked) {
        const ch = this.stage.chimney;
        const chBox = { x: ch.x - 12, y: ch.y - 26, w: 24, h: 26 };
        if (this.players.some((p) => p.alive && aabb(p, chBox))) this.completeStage();
      }
      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    findOverlappingLadder(entity) {
      const cx = entity.x + entity.w / 2;
      const feetY = entity.y + entity.h;
      for (const l of this.stage.ladders) {
        const t = clamp((feetY - l.yTop) / Math.max(1, l.yBottom - l.yTop), 0, 1);
        const lx = l.x + (l.slant || 0) * (t - 0.5);
        if (cx >= lx - 3 && cx <= lx + l.w + 3 && feetY >= l.yTop - 2 && entity.y <= l.yBottom) {
          return { ladder: l, centerX: lx + l.w / 2 };
        }
      }
      return null;
    }

    updatePlayer(p, dt) {
      if (!p.alive) return;
      const inp = this.readPlayerInput(p.index);
      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.kickGrace > 0) p.kickGrace = Math.max(0, p.kickGrace - dt);
      if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
      if (p.holdFireCd > 0) p.holdFireCd = Math.max(0, p.holdFireCd - dt);
      if (inp.attackJust) p.attackBuffer = 0.08;
      else if (p.attackBuffer > 0) p.attackBuffer = Math.max(0, p.attackBuffer - dt);
      if (p.batTimer > 0) p.batTimer = Math.max(0, p.batTimer - dt);
      if (p.dropThroughTimer > 0) p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
      if (p.speedBoost > 0) p.speedBoost = Math.max(0, p.speedBoost - dt);
      if (p.starTimer > 0) p.starTimer = Math.max(0, p.starTimer - dt);
      if (p.rapidTimer > 0) p.rapidTimer = Math.max(0, p.rapidTimer - dt);

      const speedMult = p.speedBoost > 0 ? 1.32 : 1;
      const moveSpeed = p.hero.speed * speedMult;
      const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (moveX !== 0) p.facing = moveX;

      const ladderHit = this.findOverlappingLadder(p);
      if (inp.jumpJust) p.jumpBuffer = 0.1;
      else if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

      if (p.onGround || p.onLadder) {
        p.coyote = 0.09;
        p.airJumpsLeft = p.hero.doubleJump ? 1 : 0;
      } else if (p.coyote > 0) {
        p.coyote = Math.max(0, p.coyote - dt);
      }

      if (!p.onLadder && ladderHit) {
        const feetY = p.y + p.h;
        if (inp.up && feetY > ladderHit.ladder.yTop + 2) {
          p.onLadder = true; p.onGround = false; p.vy = 0; p.vx = 0; p.jumpBuffer = 0;
        } else if (inp.down && feetY < ladderHit.ladder.yBottom - 1) {
          p.onLadder = true; p.onGround = false; p.vy = 0; p.vx = 0; p.y += 2;
        }
      }

      if (!p.onLadder && p.onGround && ((inp.down && inp.jumpJust) || inp.dropJust)) {
        const standingSolid = this.stage.platforms.some(
          (pl) => pl.solid && Math.abs(p.y + p.h - pl.y) <= 2 && p.x + p.w > pl.x && p.x < pl.x + pl.w
        );
        if (!standingSolid) {
          p.dropThroughTimer = 0.2; p.y += 3; p.onGround = false; p.jumpBuffer = 0; p.coyote = 0;
        }
      }

      if (p.onLadder) {
        if (!ladderHit) {
          p.onLadder = false;
        } else {
          if (inp.up || inp.down) p.x += (ladderHit.centerX - (p.x + p.w / 2)) * Math.min(1, dt * 14);
          p.vx = moveX * moveSpeed * 0.6;
          p.vy = inp.up ? -p.hero.climbSpeed * speedMult : inp.down ? p.hero.climbSpeed * speedMult : 0;
          p.x += p.vx * dt; p.y += p.vy * dt;

          if (p.y + p.h <= ladderHit.ladder.yTop + 1 && inp.up) {
            p.y = ladderHit.ladder.yTop - p.h; p.onLadder = false; p.onGround = true;
          } else if (p.y + p.h >= ladderHit.ladder.yBottom && inp.down) {
            p.y = ladderHit.ladder.yBottom - p.h; p.onLadder = false; p.onGround = true;
          }
          const solo = this.players.length === 1;
          const padJump = Boolean(this.input.padStates[p.index] && this.input.padStates[p.index].just.a);
          const explicitJump = padJump ||
            (p.index === 0
              ? this.input.keysPressed.has('Space') || !!this.input.touchPressed.jump || (solo && (this.input.keysPressed.has('KeyZ') || this.input.keysPressed.has('KeyK')))
              : this.input.keysPressed.has('ShiftRight') || this.input.keysPressed.has('Slash')) ||
            (moveX !== 0 && inp.jumpJust && !inp.up);
          if (explicitJump) {
            p.onLadder = false; p.vy = p.hero.jumpVel; p.jumpBuffer = 0; Audio.sfx.jump();
          }
        }
      } else {
        const targetVx = moveX * moveSpeed;
        const accel = p.onGround ? 1400 : 950;
        p.vx = p.vx < targetVx ? Math.min(targetVx, p.vx + accel * dt) : Math.max(targetVx, p.vx - accel * dt);

        if (p.jumpBuffer > 0) {
          if (p.coyote > 0) {
            p.vy = p.hero.jumpVel; p.onGround = false; p.coyote = 0; p.jumpBuffer = 0; Audio.sfx.jump();
          } else if (p.airJumpsLeft > 0) {
            p.vy = -284; p.airJumpsLeft--; p.jumpBuffer = 0;
            this.spawnBurst(p.x + p.w / 2, p.y + p.h, '#f5deb3', 7);
            Audio.sfx.doubleJump();
          }
        }
        if (!inp.jumpHeld && p.vy < -120) p.vy += GRAVITY * 1.15 * dt;

        const prevBottom = p.y + p.h;
        p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
        p.x += p.vx * dt; p.y += p.vy * dt;

        p.onGround = false;
        if (p.vy >= 0) {
          for (const pl of this.stage.platforms) {
            if (!pl.solid && p.dropThroughTimer > 0) continue;
            if (p.x + p.w - 2 > pl.x && p.x + 2 < pl.x + pl.w && prevBottom <= pl.y + 4 && p.y + p.h >= pl.y) {
              p.y = pl.y - p.h; p.vy = 0; p.onGround = true; break;
            }
          }
        }
        if (p.y < HUD_H + 2) { p.y = HUD_H + 2; if (p.vy < 0) p.vy = 0; }
        if (p.y > H + 4) { p.y = HUD_H + 4; p.vy = Math.min(p.vy, 120); }
      }

      if (this.stage.wrapSides) {
        if (p.x + p.w < 0) p.x = W - 2;
        else if (p.x > W) p.x = -p.w + 2;
      } else {
        p.x = clamp(p.x, 2, W - p.w - 2);
      }

      const tapReady = p.attackBuffer > 0 && p.attackCd <= 0;
      const holdReady = inp.attackHeld && p.attackCd <= 0 && p.holdFireCd <= 0;
      if (tapReady || holdReady) {
        p.attackBuffer = 0;
        this.performHeroAttack(p);
      }
      if (p.batTimer > 0) this.processBatSwing(p);

      if (this.players.length > 1 && p.vy > 60) {
        for (const other of this.players) {
          if (other === p || !other.alive) continue;
          if (p.x + p.w > other.x + 2 && p.x < other.x + other.w - 2 && p.y + p.h >= other.y && p.y + p.h <= other.y + 7) {
            p.vy = -250; Audio.sfx.jump();
          }
        }
      }
    }

    performHeroAttack(p) {
      let cd = p.hero.attackCooldown;
      if (p.speedBoost > 0) cd *= 0.78;
      if (p.rapidTimer > 0) cd *= 0.68;
      p.attackCd = cd;
      p.holdFireCd = p.rapidTimer > 0 ? cd : cd * 2.5;
      const reachBox = { x: p.facing > 0 ? p.x + p.w - 2 : p.x - 18, y: p.y - 2, w: 20, h: p.h + 4 };
      for (const e of this.enemies) {
        if (e.ballState === 'ready' && aabb(reachBox, e)) {
          this.launchBall(e, p, p.hero.id === 'elf');
          if (p.hero.id === 'elf') { p.batTimer = 0.16; p.batHitIds.clear(); p.batHitIds.add(e.id); }
          return;
        }
      }

      if (p.hero.id === 'snowman') {
        Audio.sfx.frost();
        this.projectiles.push({ kind: 'frost', friendly: true, owner: p.index, x: p.facing > 0 ? p.x + p.w - 1 : p.x - 10, y: p.y + 5, w: 10, h: 8, vx: p.facing * 235, vy: 0, gravity: 110, life: 0.42, encaseAmt: 1.55, style: 'snow' });
        this.spawnBurst(p.facing > 0 ? p.x + p.w : p.x, p.y + 8, '#9ff2ff', 4);
      } else if (p.hero.id === 'ginger') {
        Audio.sfx.icing();
        this.projectiles.push({ kind: 'icing', friendly: true, owner: p.index, x: p.facing > 0 ? p.x + p.w - 2 : p.x - 8, y: p.y + 4, w: 9, h: 9, vx: p.facing * 215, vy: -42, gravity: 300, life: 0.56, encaseAmt: 1.35, style: 'icing' });
        this.spawnBurst(p.facing > 0 ? p.x + p.w : p.x, p.y + 8, '#fff2dc', 4);
      } else {
        Audio.sfx.bat();
        p.batTimer = 0.17;
        p.batHitIds.clear();
        this.projectiles.push({ kind: 'candy', friendly: true, owner: p.index, x: p.facing > 0 ? p.x + p.w + 2 : p.x - 9, y: p.y + 6, w: 8, h: 8, vx: p.facing * 220, vy: 0, gravity: 60, life: 0.36, encaseAmt: 1.05, style: 'candy' });
      }
    }

    processBatSwing(p) {
      const batBox = { x: p.facing > 0 ? p.x + p.w - 2 : p.x - 20, y: p.y - 3, w: 22, h: p.h + 5 };
      for (const pr of this.projectiles) {
        if (!pr.friendly && aabb(batBox, pr)) {
          pr.friendly = true; pr.owner = p.index;
          pr.vx = p.facing * Math.max(210, Math.abs(pr.vx) * 1.45);
          pr.vy = -25; pr.life = 0.9; pr.encaseAmt = 2.0; pr.style = 'candy';
          Audio.sfx.kickBall();
          this.addPopup(pr.x, pr.y - 6, 'DEFLECT!', '#ffd13b');
          this.spawnBurst(pr.x, pr.y, '#ffd13b', 8);
        }
      }
      for (const e of this.enemies) {
        if (p.batHitIds.has(e.id) || !aabb(batBox, e)) continue;
        p.batHitIds.add(e.id);
        if (e.ballState === 'ready') this.launchBall(e, p, true);
        else if (e.ballState === 'none') {
          this.applyEncase(e, 1.5, 'candy', p.index);
          e.vx = p.facing * 95; e.vy = -80;
          this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#ff77a8', 6);
        }
      }
    }

    applyEncase(e, amount, style, ownerIdx) {
      if (e.ballState !== 'none') return;
      e.encase = Math.min(e.maxEncase, e.encase + amount);
      e.encaseDecayTimer = 3.2; e.encaseStyle = style; e.encaseOwner = ownerIdx; e.hurtFlash = 0.12;
      if (e.encase >= e.maxEncase) {
        if (e.boss) {
          e.hp--; e.encase = 0; e.hurtFlash = 0.35;
          Audio.sfx.enemyPop(2); this.triggerShake(0.18, 3);
          this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#6be6ff', 14);
          this.addPopup(e.x + e.w / 2, e.y - 6, 'CHILL HIT!', '#6be6ff');
          if (e.hp <= 0) this.defeatEnemy(e, ownerIdx, 2);
          return;
        }
        e.ballState = 'ready'; e.ballTimer = 7.5; e.ballOwner = ownerIdx; e.vx = 0; e.vy = 0; e.flying = false;
        Audio.sfx.freezeComplete();
        this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#b8f3ff', 10);
      }
    }

    launchBall(e, player, isTurbo = false) {
      e.ballState = 'rolling'; e.ballTurbo = isTurbo; e.ballBounces = 0; e.ballCombo = 0; e.ballTimer = 4.6;
      e.dir = player.facing || 1; e.vx = e.dir * (isTurbo ? 278 : 212); e.vy = 0;
      const isCoopAssist = this.players.length > 1 && e.encaseOwner !== player.index;
      e.ballOwner = player.index; player.kickGrace = 0.28;
      if (isCoopAssist && isTurbo) { this.awardScore(player.index, 300); this.addPopup(e.x + e.w / 2, e.y - 10, 'CO-OP BAT! +300', '#ffd13b'); }
      else if (isTurbo) this.addPopup(e.x + e.w / 2, e.y - 10, 'TURBO BALL!', '#ff77a8');
      Audio.sfx.kickBall();
      this.triggerShake(0.12, isTurbo ? 3 : 2);
      this.input.rumble(player.index, isTurbo ? 90 : 55, isTurbo ? 0.6 : 0.35, isTurbo ? 0.5 : 0.25);
      this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, isTurbo ? '#ffd13b' : '#ffffff', 10);
    }

    updateProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt; pr.vy += (pr.gravity || 0) * dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt;
        if (pr.life <= 0 || pr.x < -16 || pr.x > W + 16 || pr.y > H + 16) { this.projectiles.splice(i, 1); continue; }
        if (pr.friendly) {
          let hit = false;
          for (const e of this.enemies) {
            if (e.ballState === 'rolling' || !aabb(pr, e)) continue;
            if (e.ballState === 'none') this.applyEncase(e, pr.encaseAmt, pr.style, pr.owner);
            else e.ballTimer = Math.min(7.5, e.ballTimer + 1.2);
            this.spawnBurst(pr.x + pr.w / 2, pr.y + pr.h / 2, '#d9f8ff', 4);
            hit = true; break;
          }
          if (hit) this.projectiles.splice(i, 1);
        } else {
          for (const p of this.players) {
            if (p.alive && aabb(pr, p)) { this.hurtPlayer(p); this.projectiles.splice(i, 1); break; }
          }
        }
      }
    }

    updateEnemies(dt) {
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (!e || e.dead) continue;
        e.animTime += dt;
        if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt);
        if (e.ballState === 'rolling') { this.updateRollingBall(e, dt); continue; }
        if (e.ballState === 'ready') { this.updateReadyBall(e, dt); continue; }

        if (e.encase > 0) {
          e.encaseDecayTimer -= dt;
          if (e.encaseDecayTimer <= 0) e.encase = Math.max(0, e.encase - 0.5 * dt);
        }
        const slow = e.encase > 0 ? Math.max(0.28, 1 - e.encase * 0.28) : 1;
        const spec = ENEMY_SPECS[e.type];

        if (e.boss) {
          if (!e.enraged && e.maxHp >= 5 && e.hp <= Math.floor(e.maxHp / 2)) {
            e.enraged = true;
            e.baseSpeed *= 1.24;
            Audio.sfx.hurry();
            this.triggerShake(0.24, 3);
            this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#ff4d5a', 16);
            this.addPopup(e.x + e.w / 2, e.y - 12, 'SPICY RAGE!', '#ff4d5a');
          }
          e.bossSummonTimer -= dt;
          if (e.bossSummonTimer <= 0 && this.enemies.length < (e.enraged ? 5 : 4)) {
            e.bossSummonTimer = e.enraged ? 4.8 : 6.0;
            const pool = spec.summonPool || ['hotdog', 'burger'];
            const mType = pool[Math.floor(Math.random() * pool.length)];
            const m = this.makeEnemy({
              type: mType,
              x: clamp(e.x + (Math.random() < 0.5 ? -26 : 26), 24, W - 40),
              y: clamp(e.y, HUD_H + 28, H - 46),
              dir: -e.dir,
            }, Date.now() + Math.random());
            if (!m.flying) m.vy = -140;
            this.enemies.push(m);
            this.addPopup(e.x + e.w / 2, e.y - 8, spec.summonShout || 'ORDER UP!', '#ffd13b');
          }
        }

        if (spec.shoots && e.encase < (e.boss ? 2.6 : 1.5)) {
          e.shootTimer -= dt * (e.enraged ? 1.28 : 1);
          if (e.shootTimer <= 0) {
            const baseCd = spec.shoots === 'frySpread' ? 2.4 : spec.shoots === 'sodaSpread' ? 2.4 : spec.shoots === 'pizzaDrop' ? 1.9 : spec.shoots === 'burgerRage' ? 2.0 : e.type === 'frybox' ? 2.5 : 2.9;
            e.shootTimer = baseCd / this.stage.speedMult;
            const target = this.nearestPlayer(e);
            if (target) {
              const aim = target.x + target.w / 2 >= e.x + e.w / 2 ? 1 : -1;
              if (!e.flying) e.dir = aim;
              const sx = aim > 0 ? e.x + e.w : e.x - 8;
              const sy = e.y + Math.round(e.h * 0.35);
              if (spec.shoots === 'fry') {
                this.projectiles.push({ kind: 'fry', friendly: false, x: sx, y: sy, w: 9, h: 3, vx: aim * 125 * this.stage.speedMult, vy: 0, gravity: 0, life: 2.2 });
              } else if (spec.shoots === 'frySpread') {
                const fan = e.enraged ? [-72, -36, 0, 36, 72] : [-48, 0, 48];
                fan.forEach((vy) => {
                  this.projectiles.push({ kind: 'fry', friendly: false, x: sx, y: sy, w: 9, h: 3, vx: aim * 122 * this.stage.speedMult, vy, gravity: 0, life: 2.0 });
                });
              } else if (spec.shoots === 'soda') {
                this.projectiles.push({ kind: 'sodaDrop', friendly: false, x: sx, y: sy, w: 6, h: 6, vx: aim * 95 * this.stage.speedMult, vy: -110, gravity: 340, life: 1.6 });
              } else if (spec.shoots === 'sodaSpread') {
                const arcs = e.enraged ? [[58, -145], [95, -172], [132, -145], [164, -110]] : [[70, -135], [108, -165], [142, -118]];
                arcs.forEach(([vx, vy]) => {
                  this.projectiles.push({ kind: 'sodaDrop', friendly: false, x: sx, y: sy, w: 6, h: 6, vx: aim * vx * this.stage.speedMult, vy, gravity: 340, life: 1.7 });
                });
              } else if (spec.shoots === 'pizzaDrop') {
                const shots = e.enraged ? [-48, 48] : [aim * 52];
                shots.forEach((vx) => {
                  this.projectiles.push({ kind: 'pizzaDrop', friendly: false, x: e.x + e.w / 2 - 4, y: e.y + e.h - 2, w: 8, h: 7, vx: vx * this.stage.speedMult, vy: -25, gravity: 240, life: 2.1 });
                });
              } else if (spec.shoots === 'burgerRage' && e.enraged) {
                // Mega Burger fires spicy sauce arcs in both directions when enraged!
                [[-115, -155], [-65, -185], [65, -185], [115, -155]].forEach(([vx, vy]) => {
                  this.projectiles.push({ kind: 'sodaDrop', friendly: false, x: e.x + e.w / 2 - 3, y: e.y + 4, w: 6, h: 6, vx: vx * this.stage.speedMult, vy, gravity: 340, life: 1.8 });
                });
              }
            }
          }
        }

        if (e.flying) {
          e.flyPhase += dt * (e.boss ? 2.6 : 3.1) * slow;
          e.x += e.dir * e.baseSpeed * slow * dt;
          const amp = e.boss ? 24 : 20;
          e.y = clamp(e.flyBaseY + Math.sin(e.flyPhase) * amp, HUD_H + 22, H - 36);
          const target = this.nearestPlayer(e);
          if (target) {
            const trackSpd = e.boss ? 18 : 10;
            const minBase = e.boss ? HUD_H + 36 : HUD_H + 14;
            const maxBase = e.boss ? H - 56 : H - 40;
            e.flyBaseY = clamp(e.flyBaseY + Math.sign(target.y - e.flyBaseY) * trackSpd * slow * dt, minBase, maxBase);
          }
          if (this.stage.wrapSides) { if (e.x + e.w < 0) e.x = W - 2; else if (e.x > W) e.x = -e.w + 2; }
          else { if (e.x < 4) { e.x = 4; e.dir = 1; } if (e.x + e.w > W - 4) { e.x = W - 4 - e.w; e.dir = -1; } }
        } else {
          e.aiTimer -= dt;
          e.vx = e.dir * e.baseSpeed * slow;
          if ((e.type === 'hotdog' || e.type === 'soda') && e.onGround && e.aiTimer <= 0) {
            e.vy = e.type === 'soda' ? -220 : -190; e.onGround = false; e.aiTimer = 1.4 + Math.random() * 1.4;
          }
          if (e.boss && e.onGround && e.aiTimer <= 0) {
            e.vy = spec.jumpVel || -210;
            e.onGround = false;
            const jMin = spec.jumpMin || 2.2, jMax = spec.jumpMax || 3.5;
            e.aiTimer = jMin + Math.random() * (jMax - jMin);
          }

          const prevBot = e.y + e.h;
          e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
          e.x += e.vx * dt; e.y += e.vy * dt;
          let plat = null;
          e.onGround = false;
          if (e.vy >= 0) {
            for (const pl of this.stage.platforms) {
              if (e.x + e.w - 2 > pl.x && e.x + 2 < pl.x + pl.w && prevBot <= pl.y + 5 && e.y + e.h >= pl.y) {
                e.y = pl.y - e.h; e.vy = 0; e.onGround = true; plat = pl; break;
              }
            }
          }
          if (plat && e.onGround && ((e.dir < 0 && e.x <= plat.x + 2) || (e.dir > 0 && e.x + e.w >= plat.x + plat.w - 2))) {
            if (e.boss || plat.solid || Math.random() < 0.78) e.dir *= -1;
          }
          if (this.stage.wrapSides) { if (e.x + e.w < 0) e.x = W - 2; else if (e.x > W) e.x = -e.w + 2; }
          else { if (e.x <= 2) { e.x = 2; e.dir = 1; } if (e.x + e.w >= W - 2) { e.x = W - 2 - e.w; e.dir = -1; } }
          if (e.y > H + 4) { e.y = HUD_H + 4; e.vy = 0; }
        }

        for (const p of this.players) {
          if (!p.alive || !aabb(p, e)) continue;
          if (p.starTimer > 0) {
            if (e.boss) {
              if (e.hurtFlash <= 0) {
                e.hp--; e.hurtFlash = 0.45; e.vy = -110;
                Audio.sfx.enemyPop(2); this.triggerShake(0.18, 3);
                this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#ffd13b', 14);
                this.addPopup(e.x + e.w / 2, e.y - 8, 'STAR SLAM!', '#ffd13b');
                if (e.hp <= 0) this.defeatEnemy(e, p.index, 2);
              }
            } else {
              this.defeatEnemy(e, p.index, 1);
            }
            break;
          } else if (e.encase < e.maxEncase * 0.85) this.hurtPlayer(p);
        }
      }
      this.enemies = this.enemies.filter((e) => !e.dead);
    }

    updateReadyBall(e, dt) {
      e.ballTimer -= dt;
      const prevBot = e.y + e.h;
      e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
      e.y += e.vy * dt;
      if (e.vy >= 0) {
        for (const pl of this.stage.platforms) {
          if (e.x + e.w - 2 > pl.x && e.x + 2 < pl.x + pl.w && prevBot <= pl.y + 6 && e.y + e.h >= pl.y) {
            e.y = pl.y - e.h; e.vy = 0; break;
          }
        }
      }
      if (e.y > H + 4) e.y = HUD_H + 4;
      for (const p of this.players) {
        if (p.alive && aabb(p, e)) {
          p.facing = p.x + p.w / 2 < e.x + e.w / 2 ? 1 : -1;
          this.launchBall(e, p, false);
          return;
        }
      }
      if (e.ballTimer <= 0) {
        e.ballState = 'none'; e.encase = 0; e.flying = !!ENEMY_SPECS[e.type].flying; e.flyBaseY = e.y;
        this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#ffffff', 6);
      }
    }

    updateRollingBall(e, dt) {
      e.ballTimer -= dt;
      const prevBot = e.y + e.h;
      e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
      e.x += e.vx * dt; e.y += e.vy * dt;

      if (this.tick % 2 === 0) {
        this.particles.push({ x: e.x + e.w / 2, y: e.y + e.h - 3, vx: -e.vx * 0.15 + (Math.random() - 0.5) * 20, vy: -15 - Math.random() * 25, life: 0.25, size: e.ballTurbo ? 3 : 2, color: e.ballTurbo ? '#ffd13b' : '#b8f3ff' });
      }
      if (e.vy >= 0) {
        for (const pl of this.stage.platforms) {
          if (e.x + e.w - 2 > pl.x && e.x + 2 < pl.x + pl.w && prevBot <= pl.y + 8 && e.y + e.h >= pl.y) {
            e.y = pl.y - e.h; e.vy = 0; break;
          }
        }
      }
      if (this.stage.wrapSides) {
        if (e.x + e.w < 0) e.x = W - 2; else if (e.x > W) e.x = -e.w + 2;
      } else {
        if (e.x <= 2) { e.x = 2; e.vx = Math.abs(e.vx); e.ballBounces++; Audio.sfx.ballBounce(); this.spawnBurst(e.x, e.y + e.h / 2, '#ffffff', 5); }
        else if (e.x + e.w >= W - 2) { e.x = W - 2 - e.w; e.vx = -Math.abs(e.vx); e.ballBounces++; Audio.sfx.ballBounce(); this.spawnBurst(e.x + e.w, e.y + e.h / 2, '#ffffff', 5); }
      }
      if (e.y > H + 4) e.y = HUD_H + 4;

      for (const other of this.enemies) {
        if (other === e || other.dead || !aabb(e, other)) continue;
        if (other.ballState === 'ready') {
          other.ballState = 'rolling'; other.ballTurbo = e.ballTurbo; other.ballOwner = e.ballOwner;
          other.ballTimer = 4.2; other.ballBounces = 0; other.ballCombo = e.ballCombo;
          other.vx = Math.sign(e.vx) * (e.ballTurbo ? 270 : 215);
          Audio.sfx.kickBall(); this.addPopup(other.x + other.w / 2, other.y - 8, 'CHAIN!', '#6be6ff');
          continue;
        }
        if (other.ballState === 'rolling') continue;
        if (other.boss) {
          other.hp--; other.hurtFlash = 0.35; other.vy = -120; this.hitStop = 0.045;
          this.triggerShake(0.24, 4); this.spawnBurst(other.x + other.w / 2, other.y + other.h / 2, '#ffd13b', 18);
          this.awardScore(e.ballOwner, 750); this.addPopup(other.x + other.w / 2, other.y - 10, 'BOSS HIT! +750', '#ffd13b');
          Audio.sfx.enemyPop(3);
          if (other.hp <= 0) this.defeatEnemy(other, e.ballOwner, 4);
          this.defeatEnemy(e, e.ballOwner, Math.max(1, e.ballCombo + 1), true);
          return;
        }
        e.ballCombo++;
        this.defeatEnemy(other, e.ballOwner, e.ballCombo + (e.ballTurbo ? 1 : 0));
      }
      if (e.ballBounces >= 4 || e.ballTimer <= 0) this.defeatEnemy(e, e.ballOwner, Math.max(1, e.ballCombo + 1), true);
    }

    defeatEnemy(e, ownerIdx, combo = 1, isBallSelf = false) {
      if (e.dead) return;
      e.dead = true;
      const pts = e.score * Math.min(combo, 5);
      this.awardScore(ownerIdx, pts);
      Audio.sfx.enemyPop(combo);
      this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, combo >= 2 ? '#ffd13b' : '#ffffff', e.boss ? 28 : 14);
      if (combo >= 2) {
        this.hitStop = 0.032; this.triggerShake(0.14, Math.min(4, 1 + combo));
        this.addPopup(e.x + e.w / 2, e.y - 4, `+${pts}`, '#ffd13b');
        this.addPopup(e.x + e.w / 2, e.y - 14, `${combo}X COMBO!`, '#6be6ff');
      } else if (!isBallSelf || e.boss) {
        this.addPopup(e.x + e.w / 2, e.y - 4, `+${pts}`, '#f7f8fc');
      }
      if (Math.random() < (e.boss ? 1 : combo >= 2 ? 0.85 : 0.25)) {
        const r = Math.random();
        const type = r < 0.12 ? 'heart' : r < 0.27 ? 'star' : r < 0.45 ? 'rapid' : r < 0.65 ? 'cocoa' : 'present';
        this.pickups.push({ type, x: clamp(e.x + e.w / 2 - 5, 12, W - 24), y: clamp(e.y, HUD_H + 8, H - 24), w: 11, h: 9, vy: -95, life: 11.0 });
      }
    }

    updatePickups(dt) {
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        pk.life -= dt;
        if (pk.life <= 0) { this.pickups.splice(i, 1); continue; }
        const prevBot = pk.y + pk.h;
        pk.vy = Math.min(MAX_FALL, pk.vy + GRAVITY * 0.7 * dt);
        pk.y += pk.vy * dt;
        if (pk.vy >= 0) {
          for (const pl of this.stage.platforms) {
            if (pk.x + pk.w > pl.x && pk.x < pl.x + pl.w && prevBot <= pl.y + 5 && pk.y + pk.h >= pl.y) { pk.y = pl.y - pk.h; pk.vy = 0; break; }
          }
        }
        for (const p of this.players) {
          if (!p.alive || !aabb(p, pk)) continue;
          Audio.sfx.pickup(); this.spawnBurst(pk.x + 5, pk.y + 4, '#ffd13b', 10);
          if (pk.type === 'present') { this.awardScore(p.index, 500); this.addPopup(pk.x + 5, pk.y - 6, '+500 GIFT!', '#ffd13b'); }
          else if (pk.type === 'cocoa') { p.speedBoost = 10; this.awardScore(p.index, 250); this.addPopup(pk.x + 5, pk.y - 6, 'COCOA SPEED!', '#ff9f43'); }
          else if (pk.type === 'rapid') { p.rapidTimer = 8.5; p.holdFireCd = Math.min(p.holdFireCd, p.attackCd); this.awardScore(p.index, 250); this.spawnBurst(pk.x + 5, pk.y + 4, '#6be6ff', 12); this.addPopup(pk.x + 5, pk.y - 6, 'RAPID FIRE!', '#6be6ff'); }
          else if (pk.type === 'star') { p.starTimer = 7.5; this.awardScore(p.index, 300); this.addPopup(pk.x + 5, pk.y - 6, 'STAR POWER!', '#ffd13b'); }
          else {
            const fallen = this.players.find((o) => !o.alive);
            if (fallen) { fallen.alive = true; fallen.hearts = 2; fallen.invuln = 2.5; fallen.x = p.x; fallen.y = p.y - 8; this.addPopup(p.x + 7, p.y - 10, `${fallen.label} REVIVED!`, '#ff77a8'); }
            else if (p.hearts < p.maxHearts) { p.hearts++; this.addPopup(pk.x + 5, pk.y - 6, '+1 HEART!', '#ff4d5a'); }
            else { this.awardScore(p.index, 1000); this.addPopup(pk.x + 5, pk.y - 6, 'MAX +1000!', '#ff4d5a'); }
          }
          this.pickups.splice(i, 1); break;
        }
      }
    }

    hurtPlayer(p) {
      if (p.invuln > 0 || p.kickGrace > 0 || p.starTimer > 0 || !p.alive) return;
      p.hearts--; this.stageNoHit = false; Audio.sfx.hurt();
      this.triggerShake(0.22, 4); this.input.rumble(p.index, 140, 0.7, 0.65);
      this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, '#ff4d5a', 14);
      if (p.hearts <= 0) { p.alive = false; this.addPopup(p.x + p.w / 2, p.y - 8, `${p.label} FULL!`, '#ff4d5a'); }
      else { p.invuln = 2.2; p.vy = -170; p.onLadder = false; this.addPopup(p.x + p.w / 2, p.y - 8, 'OUCH!', '#ff4d5a'); }
    }

    awardScore(playerIndex, amount) {
      const p = this.players[playerIndex] || this.players[0];
      if (!p) return;
      p.score += amount;
      const total = this.players.reduce((s, pl) => s + pl.score, 0);
      if (Storage.setHighScore(GAME_ID, total)) { this.highScore = total; this.newHighScore = true; }
    }

    completeStage() {
      this.state = 'stageClear'; this.stateTimer = 2.2; Audio.sfx.stageClear();
      const bonus = 1000 + (this.stageNoHit ? 500 : 0);
      this.players.forEach((p) => { if (p.alive) this.awardScore(p.index, bonus); });
      const clearedNum = this.stage.displayNumber;
      Storage.setStars(GAME_ID, clearedNum >= 10 ? 3 : clearedNum >= 6 ? 2 : clearedNum >= 2 ? 1 : 0);
      this.spawnBurst(this.stage.chimney.x, this.stage.chimney.y - 16, '#ffd13b', 30);
    }

    nearestPlayer(ent) {
      let best = null, bestD = Infinity;
      for (const p of this.players) { if (!p.alive) continue; const d = Math.hypot(p.x - ent.x, p.y - ent.y); if (d < bestD) { bestD = d; best = p; } }
      return best;
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }
    spawnBurst(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.5, s = 28 + Math.random() * 78;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.35 + Math.random() * 0.3, size: Math.random() < 0.4 ? 3 : 2, color });
      }
    }
    addPopup(x, y, text, color = '#ffd13b') { this.popups.push({ x: clamp(x, 38, W - 38), y: clamp(y, HUD_H + 10, H - 14), text, color, life: 0.95 }); }
    updateParticles(dt) { for (let i = this.particles.length - 1; i >= 0; i--) { const pt = this.particles[i]; pt.life -= dt; pt.vy += 180 * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; if (pt.life <= 0) this.particles.splice(i, 1); } }
    updatePopups(dt) { for (let i = this.popups.length - 1; i >= 0; i--) { const pop = this.popups[i]; pop.life -= dt; pop.y -= 18 * dt; if (pop.life <= 0) this.popups.splice(i, 1); } }

    // ===== RENDERING =====
    render() {
      const ctx = this.bctx;
      ctx.imageSmoothingEnabled = false;
      if (this.state === 'title') this.renderTitleScreen(ctx);
      else if (this.state === 'gameOver') this.renderGameOverScreen(ctx);
      else {
        this.renderGameplay(ctx);
        if (this.state === 'stageIntro') this.renderStageIntroOverlay(ctx);
        if (this.state === 'paused') this.renderPauseOverlay(ctx);
        if (this.state === 'stageClear') this.renderStageClearOverlay(ctx);
        if (this.state === 'victory') this.renderVictoryOverlay(ctx);
      }
      CoreSprites.present(this.ctx, this.buf, this.knitMode, SCALE);
    }

    renderBackground(ctx, bgColor, theme = null) {
      ctx.fillStyle = bgColor || '#0e1526';
      ctx.fillRect(0, 0, W, H);
      if (theme) this.renderStageScenario(ctx, theme);
      else {
        [[36, 46], [164, 56], [316, 52], [444, 48], [104, 174], [240, 174], [376, 174], [44, 232], [436, 232]]
          .forEach(([mx, my]) => CoreSprites.drawSnowflake(ctx, mx, my, 8, 'rgba(65, 94, 145, 0.22)'));
      }
      for (const sf of this.snowflakes) {
        ctx.fillStyle = sf.bg ? 'rgba(130, 165, 220, 0.25)' : 'rgba(247, 248, 252, 0.35)';
        ctx.fillRect(Math.round(sf.x), Math.round(sf.y), sf.r > 2 ? 2 : 1, sf.r > 2 ? 2 : 1);
      }
    }

    renderStageScenario(ctx, theme) {
      const tw = Math.floor(this.tick / 16);
      const bulbCols = ['#ff4d5a', '#ffd13b', '#6be6ff', '#3dff72'];

      if (theme === 'village' || theme === 'villageBoss') {
        // Twinkling starry sky + crescent moon
        for (let i = 0; i < 18; i++) {
          const sx = (i * 67 + 19) % W, sy = HUD_H + 8 + ((i * 29) % 52);
          ctx.fillStyle = (tw + i) % 3 === 0 ? 'rgba(255, 235, 160, 0.65)' : 'rgba(180, 210, 255, 0.35)';
          ctx.fillRect(sx, sy, 2, 2);
        }
        ctx.fillStyle = '#ffe999';
        ctx.beginPath(); ctx.arc(412, 52, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = theme === 'villageBoss' ? '#1a1222' : '#0e1526';
        ctx.beginPath(); ctx.arc(418, 49, 11, 0, Math.PI * 2); ctx.fill();

        // Distant snowy pine hills
        ctx.fillStyle = 'rgba(24, 38, 68, 0.85)';
        ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 188); ctx.lineTo(82, 146); ctx.lineTo(175, 182); ctx.lineTo(295, 136); ctx.lineTo(395, 178); ctx.lineTo(W, 152); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(195, 220, 255, 0.14)';
        ctx.fillRect(62, 146, 38, 4); ctx.fillRect(274, 136, 42, 4);

        // Cozy North Pole Cottages & glowing warm windows along lower backdrop
        [[28, 214, 52, 42, '#4a212a'], [122, 222, 44, 34, '#243c32'], [316, 218, 54, 38, '#4a212a'], [404, 210, 50, 46, '#2b2d4a']].forEach(([x, y, w, h, roof]) => {
          ctx.fillStyle = '#1b2238'; ctx.fillRect(x, y, w, h);
          ctx.fillStyle = roof; ctx.fillRect(x - 3, y - 6, w + 6, 8);
          ctx.fillStyle = 'rgba(247, 248, 252, 0.35)'; ctx.fillRect(x - 3, y - 8, w + 6, 3);
          ctx.fillStyle = 'rgba(255, 209, 59, 0.42)';
          ctx.fillRect(x + 8, y + 9, 9, 9); ctx.fillRect(x + w - 17, y + 9, 9, 9);
        });

        // Draped twinkling Christmas lights along the top!
        ctx.strokeStyle = 'rgba(90, 120, 170, 0.35)'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) ctx.lineTo(x, HUD_H + 6 + Math.abs(Math.sin(x * 0.03)) * 10);
        ctx.stroke();
        for (let x = 12; x < W; x += 24) {
          ctx.fillStyle = bulbCols[(tw + Math.floor(x / 24)) % 4];
          ctx.fillRect(x - 1, HUD_H + 10 + Math.round(Math.abs(Math.sin(x * 0.03)) * 8), 3, 3);
        }
        if (theme === 'villageBoss') {
          ctx.fillStyle = 'rgba(255, 100, 60, 0.14)'; ctx.fillRect(172, 162, 136, 22);
          ctx.strokeStyle = 'rgba(255, 160, 80, 0.4)'; ctx.strokeRect(172.5, 162.5, 135, 21);
          Font.draw(ctx, 'HOT DOG STAND', W / 2, 170, 'rgba(255, 190, 95, 0.55)', 1, 'center');
        }
      } else if (theme === 'diner') {
        // Retro 50s Fast-Food Diner Backdrop!
        // Subtle red/cream diner tiles band across middle wall
        for (let tx = 0; tx < W; tx += 16) {
          ctx.fillStyle = (tx / 16) % 2 === 0 ? 'rgba(217, 33, 40, 0.12)' : 'rgba(247, 248, 252, 0.07)';
          ctx.fillRect(tx, 146, 16, 12);
          ctx.fillRect(tx, 204, 16, 12);
        }
        // Chrome diner jukebox / counter silhouettes
        ctx.fillStyle = 'rgba(90, 108, 145, 0.22)';
        ctx.fillRect(18, 204, 48, 56); ctx.fillRect(W - 66, 204, 48, 56);
        ctx.fillStyle = 'rgba(107, 230, 255, 0.18)';
        ctx.fillRect(26, 212, 32, 18); ctx.fillRect(W - 58, 212, 32, 18);

        // Glowing Neon Diner Signs (flickering softly!)
        const neonOn = Math.floor(this.tick / 22) % 6 !== 0;
        ctx.fillStyle = 'rgba(18, 14, 30, 0.65)';
        ctx.fillRect(54, 42, 92, 24); ctx.fillRect(334, 42, 92, 24);
        ctx.strokeStyle = neonOn ? 'rgba(255, 209, 59, 0.55)' : 'rgba(255, 209, 59, 0.2)';
        ctx.lineWidth = 1; ctx.strokeRect(54.5, 42.5, 91, 23);
        ctx.strokeStyle = 'rgba(255, 80, 120, 0.5)'; ctx.strokeRect(334.5, 42.5, 91, 23);
        Font.draw(ctx, 'HOT FRIES!', 100, 51, neonOn ? 'rgba(255, 215, 70, 0.68)' : 'rgba(255, 215, 70, 0.25)', 1, 'center');
        Font.draw(ctx, 'OPEN 24H', 380, 51, 'rgba(255, 110, 145, 0.65)', 1, 'center');

        // Soft warm hanging diner pendant lights
        [108, 240, 372].forEach((lx) => {
          ctx.fillStyle = 'rgba(255, 209, 59, 0.06)';
          ctx.beginPath(); ctx.moveTo(lx, 32); ctx.lineTo(lx - 42, 146); ctx.lineTo(lx + 42, 146); ctx.closePath(); ctx.fill();
        });
      } else if (theme === 'sweater') {
        // Ugly Christmas Sweater Fair-Isle Knit Pattern Wall!
        for (let row = 0; row < 4; row++) {
          const ry = 44 + row * 58;
          ctx.fillStyle = row % 2 === 0 ? 'rgba(217, 33, 40, 0.12)' : 'rgba(31, 168, 69, 0.12)';
          ctx.fillRect(0, ry, W, 18);
          for (let dx = 12; dx < W; dx += 24) {
            ctx.fillStyle = 'rgba(255, 209, 59, 0.14)';
            ctx.fillRect(dx, ry + 5, 4, 8); ctx.fillRect(dx - 2, ry + 7, 8, 4);
          }
        }
        // Giant background snowflakes & hanging knit stockings
        [[86, 62], [394, 62], [240, 174]].forEach(([sx, sy]) => CoreSprites.drawSnowflake(ctx, sx, sy, 12, 'rgba(159, 242, 255, 0.18)'));
        [120, 180, 300, 360].forEach((sx, idx) => {
          ctx.fillStyle = idx % 2 === 0 ? 'rgba(217, 33, 40, 0.35)' : 'rgba(31, 168, 69, 0.35)';
          ctx.fillRect(sx, 96, 8, 12); ctx.fillRect(sx - 3, 104, 11, 5);
          ctx.fillStyle = 'rgba(247, 248, 252, 0.45)'; ctx.fillRect(sx - 1, 95, 10, 3);
        });
      } else if (theme === 'pizzaSky') {
        // Giant Glowing Pepperoni Moon + Night City Rooftops!
        for (let i = 0; i < 22; i++) {
          const sx = (i * 53 + 11) % W, sy = HUD_H + 6 + ((i * 37) % 100);
          ctx.fillStyle = (tw + i) % 2 === 0 ? 'rgba(255, 230, 140, 0.55)' : 'rgba(180, 210, 255, 0.3)';
          ctx.fillRect(sx, sy, 2, 2);
        }
        // Giant Golden Cheese Moon with subtle pepperoni craters!
        ctx.fillStyle = 'rgba(255, 209, 59, 0.12)';
        ctx.beginPath(); ctx.arc(240, 106, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255, 212, 84, 0.36)';
        ctx.beginPath(); ctx.arc(240, 106, 36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(217, 45, 45, 0.32)';
        [[228, 96, 5], [250, 100, 6], [236, 118, 5], [252, 116, 4], [224, 112, 4]].forEach(([px, py, pr]) => {
          ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        });
        // Distant city skyline silhouettes with tiny twinkling windows
        [[0, 205, 58], [62, 186, 46], [116, 212, 52], [180, 195, 44], [260, 198, 54], [322, 180, 50], [382, 204, 48], [434, 190, 46]].forEach(([bx, by, bw], idx) => {
          ctx.fillStyle = 'rgba(18, 22, 44, 0.85)';
          ctx.fillRect(bx, by, bw, H - by);
          ctx.fillStyle = 'rgba(255, 209, 59, 0.25)';
          for (let wy = by + 8; wy < H - 18; wy += 12) {
            if ((idx + wy) % 3 !== 0) ctx.fillRect(bx + 8, wy, 5, 6);
            if ((idx + wy) % 2 === 0) ctx.fillRect(bx + bw - 14, wy, 5, 6);
          }
        });
      } else if (theme === 'sodaFactory') {
        // Fizzy Soda Bottling Vats with live rising bubbles!
        [44, 166, 314, 436].forEach((vx, idx) => {
          ctx.fillStyle = 'rgba(30, 48, 86, 0.55)';
          ctx.fillRect(vx - 18, HUD_H + 6, 36, H - HUD_H - 16);
          ctx.fillStyle = idx % 2 === 0 ? 'rgba(217, 33, 68, 0.22)' : 'rgba(60, 195, 255, 0.2)';
          ctx.fillRect(vx - 14, HUD_H + 22, 28, H - HUD_H - 36);
          ctx.strokeStyle = 'rgba(155, 190, 235, 0.28)'; ctx.lineWidth = 1;
          ctx.strokeRect(vx - 17.5, HUD_H + 6.5, 35, H - HUD_H - 17);
          // Rising fizzy bubbles!
          for (let b = 0; b < 5; b++) {
            const by = H - 16 - ((this.tick * (0.8 + b * 0.15) + idx * 37 + b * 46) % (H - HUD_H - 42));
            const bx = vx - 8 + ((b * 7 + idx * 5) % 16);
            ctx.fillStyle = 'rgba(247, 248, 252, 0.42)';
            ctx.fillRect(Math.round(bx), Math.round(by), b % 2 === 0 ? 3 : 2, b % 2 === 0 ? 3 : 2);
          }
        });
        // Steel cross-beams & factory pressure gauge
        ctx.fillStyle = 'rgba(120, 145, 190, 0.18)';
        ctx.fillRect(0, 114, W, 5); ctx.fillRect(0, 174, W, 5);
        Font.draw(ctx, 'NORTH POLE FIZZ CO.', W / 2, 118, 'rgba(107, 230, 255, 0.35)', 1, 'center');
      } else if (theme === 'banquet') {
        // Grand Royal Christmas Banquet Hall!
        // Velvet crimson curtains flanking left & right walls
        ctx.fillStyle = 'rgba(156, 20, 32, 0.34)';
        ctx.fillRect(0, HUD_H, 34, H - HUD_H); ctx.fillRect(W - 34, HUD_H, 34, H - HUD_H);
        ctx.fillStyle = 'rgba(255, 209, 59, 0.25)';
        ctx.fillRect(32, HUD_H, 2, H - HUD_H); ctx.fillRect(W - 34, HUD_H, 2, H - HUD_H);
        // 3 Arched Cathedral Windows showing snowy moonlight!
        [108, 240, 372].forEach((wx) => {
          ctx.fillStyle = '#0e1934';
          ctx.fillRect(wx - 22, 62, 44, 72);
          ctx.beginPath(); ctx.arc(wx, 62, 22, Math.PI, 0); ctx.fill();
          ctx.strokeStyle = 'rgba(255, 209, 59, 0.35)'; ctx.lineWidth = 2;
          ctx.strokeRect(wx - 22, 62, 44, 72);
          ctx.fillStyle = 'rgba(255, 209, 59, 0.22)';
          ctx.fillRect(wx - 1, 42, 2, 92); ctx.fillRect(wx - 22, 96, 44, 2);
        });
        // Glowing Banquet Chandeliers!
        [146, 334].forEach((cx) => {
          ctx.fillStyle = 'rgba(255, 209, 59, 0.45)';
          ctx.fillRect(cx - 1, HUD_H, 2, 14); ctx.fillRect(cx - 14, HUD_H + 14, 28, 3);
          ctx.fillStyle = 'rgba(255, 225, 110, 0.1)';
          ctx.beginPath(); ctx.arc(cx, HUD_H + 16, 26, 0, Math.PI * 2); ctx.fill();
          [-12, 0, 12].forEach((ox) => {
            ctx.fillStyle = tw % 2 === 0 ? '#ffd13b' : '#fff2b2';
            ctx.fillRect(cx + ox - 1, HUD_H + 10, 2, 4);
          });
        });
      }
    }

    renderTitleScreen(ctx) {
      this.renderBackground(ctx, '#0d1323');
      CoreSprites.drawGirder(ctx, 0, 0, W, 7);
      CoreSprites.drawGirder(ctx, 0, H - 7, W, 7);
      CoreSprites.drawLadder(ctx, 18, 30, 96, 18, -10);
      CoreSprites.drawLadder(ctx, W - 36, 30, 96, 18, 10);
      CoreSprites.drawLadder(ctx, 18, 172, 248, 18, 10);
      CoreSprites.drawLadder(ctx, W - 36, 172, 248, 18, -10);

      const frame = Math.floor(this.tick / 18) % 2;
      CoreSprites.drawSprite(ctx, this.baked.pizza[frame], 52, 42 + Math.sin(this.tick * 0.06) * 3, true, 1);
      CoreSprites.drawSprite(ctx, this.baked.burger[frame], 412, 44, false, 1);
      CoreSprites.drawSprite(ctx, this.baked.frybox[frame], 50, 198, true, 1);
      CoreSprites.drawSprite(ctx, this.baked.hotdog[frame], 412, 200, false, 1);
      CoreSprites.drawSprite(ctx, this.baked.soda[frame], 46, 126, true, 1);
      CoreSprites.drawSprite(ctx, this.baked.pizza[1 - frame], 416, 124 + Math.cos(this.tick * 0.06) * 3, false, 1);

      Font.draw(ctx, 'BACKUP CLAUS', W / 2, 16, '#ffd13b', 3, 'center', '#8a1c1c');
      Font.draw(ctx, 'SANTA IS FULL! SAVE CHRISTMAS!', W / 2, 42, '#f7f8fc', 1, 'center', '#141926');
      CoreSprites.drawSprite(ctx, this.baked.santa, W / 2 - 19, 54, true, 1);
      Font.draw(ctx, 'Z', W / 2 + 20 + (Math.floor(this.tick / 16) % 3) * 2, 53 - (Math.floor(this.tick / 16) % 3) * 2, '#9ff2ff', 1, 'left');

      const drawPill = (x, y, w, label, active) => {
        ctx.fillStyle = active ? '#d92128' : '#1b2540';
        ctx.fillRect(x, y, w, 16);
        ctx.strokeStyle = active ? '#ffd13b' : '#4a5c88';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 15);
        Font.draw(ctx, label, x + w / 2, y + 5, active ? '#ffd13b' : '#b4c2e0', 1, 'center');
      };
      drawPill(120, 76, 110, '1 PLAYER [1]', this.numPlayers === 1);
      drawPill(250, 76, 110, '2P CO-OP [2]', this.numPlayers === 2);

      const bx = 72, by = 96, bw = 336, bh = 104;
      ctx.fillStyle = '#0a0f1c';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#f7f8fc';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'SELECT PLAYER', W / 2, by + 6, '#f7f8fc', 1, 'center');

      HERO_DEFS.forEach((hero, i) => {
        const cx = bx + 56 + i * 112, cy = by + 44;
        const p1Sel = this.p1Choice === i;
        const p2Sel = this.numPlayers === 2 && this.p2Choice === i;
        const drawBrackets = (color, pad) => {
          const l = cx - 22 - pad, r = cx + 22 + pad, t = cy - 20 - pad, b = cy + 19 + pad;
          ctx.fillStyle = color;
          ctx.fillRect(l, t, 7, 2); ctx.fillRect(l, t, 2, 7);
          ctx.fillRect(r - 7, t, 7, 2); ctx.fillRect(r - 2, t, 2, 7);
          ctx.fillRect(l, b - 2, 7, 2); ctx.fillRect(l, b - 7, 2, 7);
          ctx.fillRect(r - 7, b - 2, 7, 2); ctx.fillRect(r - 2, b - 7, 2, 7);
        };
        if (p1Sel) drawBrackets('#ff4d5a', 0);
        if (p2Sel) drawBrackets('#4da6ff', p1Sel ? 3 : 0);
        CoreSprites.drawSprite(ctx, this.baked[hero.id][p1Sel || p2Sel ? frame : 0], cx - 16, cy - 17, true, 2);
        if (p1Sel && p2Sel) { Font.draw(ctx, 'P1', cx - 12, by + 15, '#ff4d5a', 1, 'center'); Font.draw(ctx, 'P2', cx + 12, by + 15, '#4da6ff', 1, 'center'); }
        else if (p1Sel) Font.draw(ctx, 'P1', cx, by + 15, '#ff4d5a', 1, 'center');
        else if (p2Sel) Font.draw(ctx, 'P2', cx, by + 15, '#4da6ff', 1, 'center');
        Font.draw(ctx, hero.name, cx, by + 68, hero.color, 1, 'center');
        Font.draw(ctx, hero.tag, cx, by + 78, '#cfd7e6', 1, 'center');
      });

      const hint = this.gamepadActive ? 'STICK/DPAD: HERO  Y: 1P/2P  B: CALENDAR'
        : this.numPlayers === 2 ? 'P1: A/D  P2: ARROWS  (OR CLICK TOP/BOTTOM)' : 'P1: A/D OR ARROWS TO CHOOSE HERO';
      Font.draw(ctx, hint, W / 2, by + 90, '#758cb8', 1, 'center');

      const stg = Levels.STAGES[this.startStageIdx];
      const stgNum = String(stg.number).padStart(2, '0');
      const bossTag = stg.isBossStage ? ' [BOSS]' : '';
      Font.draw(ctx, this.gamepadActive ? `< [LB] STAGE ${stgNum}: ${stg.name}${bossTag} [RB] >` : `< [Q] STAGE ${stgNum}: ${stg.name}${bossTag} [E] >`, W / 2, 207, stg.isBossStage ? '#ffd13b' : '#9ff2ff', 1, 'center');

      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#168034';
      ctx.fillRect(148, 224, 184, 20);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1; ctx.strokeRect(148.5, 224.5, 183, 19);
      Font.draw(ctx, this.gamepadActive ? 'PRESS A OR START TO PLAY' : 'TAP OR ENTER TO PLAY', W / 2, 231, '#f7f8fc', 1, 'center', '#103b1c');
      Font.draw(ctx, `HI-SCORE ${padScore(this.highScore)}`, W / 2, 251, '#ffd13b', 1, 'center');
    }

    renderGameplay(ctx) {
      this.renderBackground(ctx, this.stage.bgTint, this.stage.theme);
      ctx.save();
      if (this.shakeTimer > 0) ctx.translate(Math.round((Math.random() - 0.5) * 2 * this.shakeMag), Math.round((Math.random() - 0.5) * 2 * this.shakeMag));
      for (const l of this.stage.ladders) CoreSprites.drawLadder(ctx, l.x, l.yTop, l.yBottom, l.w, l.slant || 0);
      for (const pl of this.stage.platforms) CoreSprites.drawGirder(ctx, pl.x, pl.y, pl.w, pl.h);
      if (this.stage.santaNapping && this.stage.santaPos) {
        const sp = this.stage.santaPos;
        CoreSprites.drawSprite(ctx, this.baked.santa, sp.x, sp.y, true, 1);
        Font.draw(ctx, 'Z', sp.x + 36 + (Math.floor(this.tick / 20) % 3) * 2, sp.y - 4 - (Math.floor(this.tick / 20) % 3) * 2, '#9ff2ff', 1, 'left');
      }
      const ch = this.stage.chimney;
      GameSprites.drawChimney(ctx, ch.x, ch.y, this.chimneyUnlocked, this.tick);
      if (this.chimneyUnlocked && Math.floor(this.tick / 14) % 2 === 0) Font.draw(ctx, 'GO!', ch.x, ch.y - 40, '#ffd13b', 1, 'center', '#141926');
      for (const pk of this.pickups) {
        if (pk.life < 2.2 && Math.floor(this.tick / 5) % 2 === 0) continue;
        CoreSprites.drawSprite(ctx, this.baked[pk.type], pk.x, pk.y + Math.sin(this.tick * 0.14 + pk.x) * 1.5, true, 1);
      }
      for (const e of this.enemies) this.renderEnemy(ctx, e);
      for (const p of this.players) this.renderPlayer(ctx, p);
      for (const pr of this.projectiles) this.renderProjectile(ctx, pr);
      for (const pt of this.particles) { ctx.fillStyle = pt.color; ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size); }
      for (const pop of this.popups) Font.draw(ctx, pop.text, pop.x, pop.y, pop.color, 1, 'center', '#0c101b');
      const boss = this.enemies.find((e) => e.boss);
      if (boss) {
        const bSpec = ENEMY_SPECS[boss.type] || {};
        const bw = 128, bx = W / 2 - bw / 2, by = HUD_H + 5;
        ctx.fillStyle = '#0d1323'; ctx.fillRect(bx - 2, by - 2, bw + 4, 15);
        Font.draw(ctx, bSpec.bossName || 'MEGA BOSS', W / 2, by, '#ffd13b', 1, 'center');
        const gap = 2;
        const segW = Math.max(4, Math.floor((bw - 4 - (boss.maxHp - 1) * gap) / boss.maxHp));
        const totalBarW = boss.maxHp * segW + (boss.maxHp - 1) * gap;
        const startX = Math.round(W / 2 - totalBarW / 2);
        for (let s = 0; s < boss.maxHp; s++) {
          ctx.fillStyle = s < boss.hp ? (bSpec.barColor || '#ff4d5a') : '#35222c';
          ctx.fillRect(startX + s * (segW + gap), by + 8, segW, 4);
        }
      }
      ctx.restore();
      this.renderHUD(ctx);
    }

    renderPlayer(ctx, p) {
      if (!p.alive || (p.invuln > 0 && Math.floor(this.tick / 4) % 2 === 0)) return;
      const frame = (Math.abs(p.vx) > 8 || (p.onLadder && Math.abs(p.vy) > 5)) ? Math.floor(p.animTime * 9) % 2 : 0;
      if (p.starTimer > 0) {
        ctx.fillStyle = this.tick % 6 < 3 ? 'rgba(255, 215, 64, 0.35)' : 'rgba(107, 230, 255, 0.35)';
        ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 2), p.w + 6, p.h + 4);
      } else if (p.rapidTimer > 0 && (p.rapidTimer > 2 || Math.floor(this.tick / 4) % 2 === 0)) {
        ctx.strokeStyle = this.tick % 8 < 4 ? '#6be6ff' : '#ffd13b';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(p.x - 2) + 0.5, Math.round(p.y - 1) + 0.5, p.w + 3, p.h + 1);
      }
      CoreSprites.drawSprite(ctx, this.baked[p.hero.id][frame], p.x - 1, p.y, p.facing > 0, 1);
      if (p.batTimer > 0 && p.hero.id === 'elf') {
        const bx = p.facing > 0 ? p.x + p.w : p.x - 14, by = p.y + 4;
        ctx.fillStyle = '#f7f8fc'; ctx.fillRect(Math.round(bx), Math.round(by + 3), 13, 3);
        ctx.fillStyle = '#d92128'; ctx.fillRect(Math.round(bx + 2), Math.round(by + 3), 3, 3); ctx.fillRect(Math.round(bx + 8), Math.round(by + 3), 3, 3);
        ctx.fillStyle = 'rgba(255, 225, 110, 0.7)'; ctx.fillRect(Math.round(p.facing > 0 ? bx + 11 : bx - 2), Math.round(by), 4, 9);
      }
      const mx = Math.round(p.x + p.w / 2), my = Math.round(p.y - 12);
      Font.draw(ctx, p.label, mx, my, p.badgeColor, 1, 'center', '#0c101b');
      ctx.fillStyle = p.badgeColor;
      ctx.fillRect(mx - 2, my + 8, 5, 1); ctx.fillRect(mx - 1, my + 9, 3, 1); ctx.fillRect(mx, my + 10, 1, 1);
    }

    renderEnemy(ctx, e) {
      const spec = ENEMY_SPECS[e.type] || {};
      const sp = this.baked[spec.spriteKey || e.type][Math.floor(e.animTime * 6) % 2];
      const scale = e.boss ? 1.62 : 1;
      const shakeX = (e.ballState === 'ready' && e.ballTimer < 1.8) ? (Math.floor(this.tick / 2) % 2 === 0 ? -1 : 1) : 0;
      if (e.ballState === 'ready' || e.ballState === 'rolling') {
        const cx = Math.round(e.x + e.w / 2 + shakeX), cy = Math.round(e.y + e.h / 2), r = e.ballState === 'rolling' ? 10 : 11;
        if (e.ballTurbo) { ctx.fillStyle = 'rgba(255, 209, 59, 0.35)'; ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, Math.PI * 2); ctx.fill(); }
        CoreSprites.drawSprite(ctx, sp, e.x + shakeX, e.y, e.dir > 0, scale);
        ctx.fillStyle = e.encaseStyle === 'icing' ? 'rgba(255, 244, 224, 0.72)' : e.encaseStyle === 'candy' ? 'rgba(255, 214, 232, 0.72)' : 'rgba(185, 245, 255, 0.72)';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = e.encaseStyle === 'icing' ? '#f2c794' : e.encaseStyle === 'candy' ? '#ff6fa5' : '#5ce1ff';
        ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 5, cy - 6, 3, 2); ctx.fillRect(cx - 6, cy - 4, 2, 2);
        return;
      }
      if (e.boss && e.enraged) {
        ctx.fillStyle = this.tick % 6 < 3 ? 'rgba(255, 77, 90, 0.34)' : 'rgba(255, 209, 59, 0.28)';
        ctx.fillRect(Math.round(e.x - 2), Math.round(e.y - 2), e.w + 4, e.h + 4);
      }
      CoreSprites.drawSprite(ctx, sp, e.x, e.y, e.dir > 0, scale);
      if (e.boss) {
        const cx = Math.round(e.x + e.w / 2);
        const cy = Math.round(e.y - 6 + Math.sin(this.tick * 0.14) * 1);
        ctx.fillStyle = '#d69718'; ctx.fillRect(cx - 6, cy + 3, 12, 2);
        ctx.fillStyle = '#ffd13b'; ctx.fillRect(cx - 6, cy + 1, 12, 3);
        ctx.fillRect(cx - 6, cy - 1, 2, 3); ctx.fillRect(cx - 1, cy - 2, 2, 4); ctx.fillRect(cx + 4, cy - 1, 2, 3);
        ctx.fillStyle = '#ff4d5a'; ctx.fillRect(cx - 1, cy + 1, 2, 2);
        ctx.fillStyle = '#6be6ff'; ctx.fillRect(cx - 5, cy + 1, 1, 1); ctx.fillRect(cx + 4, cy + 1, 1, 1);
      }
      if (e.encase > 0) {
        const coatH = Math.max(3, Math.round(e.h * clamp(e.encase / e.maxEncase, 0, 1)));
        ctx.fillStyle = e.encaseStyle === 'icing' ? 'rgba(255, 244, 224, 0.65)' : e.encaseStyle === 'candy' ? 'rgba(255, 195, 220, 0.65)' : 'rgba(165, 242, 255, 0.68)';
        ctx.fillRect(Math.round(e.x - 1), Math.round(e.y + e.h - coatH), e.w + 2, coatH);
      }
      if (e.hurtFlash > 0) { ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'; ctx.fillRect(Math.round(e.x), Math.round(e.y), e.w, e.h); }
    }

    renderProjectile(ctx, pr) {
      const rx = Math.round(pr.x), ry = Math.round(pr.y);
      if (pr.kind === 'frost') { ctx.fillStyle = '#c8f8ff'; ctx.fillRect(rx + 1, ry + 1, pr.w - 2, pr.h - 2); ctx.fillStyle = '#5ce1ff'; ctx.fillRect(rx, ry + 2, pr.w, pr.h - 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(rx + 2, ry + 2, 3, 2); }
      else if (pr.kind === 'icing') { ctx.fillStyle = '#fff5e4'; ctx.fillRect(rx + 1, ry, pr.w - 2, pr.h); ctx.fillRect(rx, ry + 1, pr.w, pr.h - 2); ctx.fillStyle = '#f0c693'; ctx.fillRect(rx + 2, ry + pr.h - 2, pr.w - 4, 2); }
      else if (pr.kind === 'candy') { ctx.fillStyle = '#ffffff'; ctx.fillRect(rx + 1, ry + 1, 6, 6); ctx.fillStyle = '#d92128'; ctx.fillRect(rx + 2, ry + 1, 2, 6); ctx.fillRect(rx + 1, ry + 3, 6, 2); }
      else if (pr.kind === 'fry') { ctx.fillStyle = '#ffd13b'; ctx.fillRect(rx, ry, pr.w, pr.h); ctx.fillStyle = '#d69718'; ctx.fillRect(rx, ry + pr.h - 1, pr.w, 1); }
      else if (pr.kind === 'pizzaDrop') { ctx.fillStyle = '#ffd13b'; ctx.fillRect(rx + 1, ry, 6, 7); ctx.fillRect(rx, ry + 1, 8, 5); ctx.fillStyle = '#d92128'; ctx.fillRect(rx + 2, ry + 2, 4, 3); ctx.fillStyle = '#fff5e4'; ctx.fillRect(rx + 2, ry + 1, 2, 1); }
      else { ctx.fillStyle = '#d92128'; ctx.fillRect(rx + 1, ry, 4, 6); ctx.fillRect(rx, ry + 2, 6, 3); ctx.fillStyle = '#ff9aa2'; ctx.fillRect(rx + 1, ry + 1, 2, 2); }
    }

    renderHUD(ctx) {
      ctx.fillStyle = '#090e1a'; ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = '#f7f8fc'; ctx.fillRect(0, HUD_H - 1, W, 1);
      const p1 = this.players[0];
      if (p1) {
        Font.draw(ctx, 'P1', 6, 8, '#ff4d5a', 1, 'left');
        Font.draw(ctx, padScore(p1.score), 22, 8, '#f7f8fc', 1, 'left');
        for (let h = 0; h < p1.maxHearts; h++) CoreSprites.drawSprite(ctx, h < p1.hearts ? this.baked.heart : this.baked.heartEmpty, 64 + h * 10, 8, true, 1);
      }
      const num = String(this.stage.displayNumber).padStart(2, '0');
      Font.draw(ctx, this.chimneyUnlocked ? 'CHIMNEY OPEN! JUMP IN!' : `BACKUP CLAUS - STAGE ${num}`, W / 2, 8, this.chimneyUnlocked ? (Math.floor(this.tick / 10) % 2 === 0 ? '#ffd13b' : '#6be6ff') : '#f7f8fc', 1, 'center');
      const p2 = this.players[1];
      if (p2) {
        Font.draw(ctx, 'P2', W - 110, 8, '#4da6ff', 1, 'left');
        Font.draw(ctx, padScore(p2.score), W - 94, 8, '#f7f8fc', 1, 'left');
        for (let h = 0; h < p2.maxHearts; h++) CoreSprites.drawSprite(ctx, h < p2.hearts ? this.baked.heart : this.baked.heartEmpty, W - 34 + h * 10, 8, true, 1);
      } else {
        Font.draw(ctx, `HI ${padScore(this.highScore)}`, W - 6, 4, '#ffd13b', 1, 'right');
        Font.draw(ctx, this.gamepadActive ? '2P: PRESS START' : '2P JOIN: [K]', W - 6, 13, '#6c82b0', 1, 'right');
      }
    }

    renderStageIntroOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.72)'; ctx.fillRect(0, 92, W, 68);
      const barCol = this.stage.isBossStage ? '#ff4d5a' : '#f7f8fc';
      ctx.fillStyle = barCol; ctx.fillRect(0, 92, W, 2); ctx.fillRect(0, 158, W, 2);
      const num = String(this.stage.displayNumber).padStart(2, '0');
      const prefix = this.stage.isBossStage ? 'BOSS STAGE' : 'STAGE';
      Font.draw(ctx, `${prefix} ${num}${this.stage.loop > 1 ? ` (LOOP ${this.stage.loop})` : ''}`, W / 2, 102, this.stage.isBossStage ? '#ff5c6c' : '#ffd13b', 2, 'center', '#141926');
      Font.draw(ctx, this.stage.name, W / 2, 124, '#f7f8fc', 1, 'center');
      Font.draw(ctx, this.stage.subtitle, W / 2, 139, this.stage.isBossStage ? '#ffd13b' : '#6be6ff', 1, 'center');
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.82)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const bx = 78, by = 52, bw = 324, bh = 166;
      ctx.fillStyle = '#11192e'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#f7f8fc'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      Font.draw(ctx, 'PAUSED', W / 2, by + 12, '#ffd13b', 2, 'center', '#090e1a');
      ctx.fillStyle = '#c41e25'; ctx.fillRect(bx + 18, by + 38, bw - 36, 48);
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 1; ctx.strokeRect(bx + 18.5, by + 38.5, bw - 37, 47);
      CoreSprites.drawSprite(ctx, this.baked.ginger[0], bx + bw - 48, by + 54, false, 1);
      Font.draw(ctx, 'SWEATER TAG:', bx + 26, by + 44, '#ffd13b', 1, 'left');
      Font.draw(ctx, '"ANOTHER UGLY XMAS SWEATER?', bx + 26, by + 56, '#f7f8fc', 1, 'left');
      Font.draw(ctx, ' REALLY??????"', bx + 26, by + 66, '#f7f8fc', 1, 'left');
      Font.draw(ctx, 'SANTA: SORRY, BRO!', bx + 26, by + 76, '#9ff2ff', 1, 'left');
      if (this.gamepadActive) {
        Font.draw(ctx, '[A / START] RESUME', W / 2, by + 104, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[X] RESTART STAGE   [B] SELECT PLAYER', W / 2, by + 120, '#9ff2ff', 1, 'center');
        Font.draw(ctx, `[LB] MUSIC  [RB] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 140, '#ffd13b', 1, 'center');
      } else {
        Font.draw(ctx, '[P / SPACE] RESUME', W / 2, by + 104, '#f7f8fc', 1, 'center');
        Font.draw(ctx, '[R] RESTART STAGE   [T] SELECT PLAYER', W / 2, by + 120, '#9ff2ff', 1, 'center');
        Font.draw(ctx, `[M] MUTE  [B] MUSIC  [N] KNIT: ${this.knitMode.toUpperCase()}`, W / 2, by + 140, '#ffd13b', 1, 'center');
      }
    }

    renderStageClearOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.72)'; ctx.fillRect(0, 92, W, 68);
      ctx.fillStyle = '#ffd13b'; ctx.fillRect(0, 92, W, 2); ctx.fillRect(0, 158, W, 2);
      Font.draw(ctx, 'STAGE CLEAR!', W / 2, 104, '#ffd13b', 2, 'center', '#141926');
      Font.draw(ctx, this.stageNoHit ? 'CLEAR +1000   NO-HIT +500!' : 'STAGE CLEAR BONUS +1000!', W / 2, 130, '#6be6ff', 1, 'center');
      Font.draw(ctx, 'DOWN THE CHIMNEY TO THE NEXT SWEATER...', W / 2, 144, '#f7f8fc', 1, 'center');
    }

    renderVictoryOverlay(ctx) {
      ctx.fillStyle = 'rgba(9, 14, 26, 0.88)'; ctx.fillRect(0, HUD_H, W, H - HUD_H);
      CoreSprites.drawGirder(ctx, 40, 46, W - 80, 8); CoreSprites.drawGirder(ctx, 40, 228, W - 80, 8);
      Font.draw(ctx, 'CHRISTMAS SAVED!', W / 2, 64, '#ffd13b', 2, 'center', '#8a1c1c');
      Font.draw(ctx, 'SANTA WOKE UP FROM HIS FOOD COMA!', W / 2, 88, '#6be6ff', 1, 'center');
      const f = Math.floor(this.tick / 12) % 2;
      CoreSprites.drawSprite(ctx, this.baked.ginger[f], W / 2 - 64, 108, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.snowman[f], W / 2 - 16, 108, true, 2);
      CoreSprites.drawSprite(ctx, this.baked.elf[f], W / 2 + 32, 108, false, 2);
      const total = this.players.reduce((s, p) => s + p.score, 0);
      Font.draw(ctx, `TEAM SCORE: ${padScore(total)}`, W / 2, 156, '#f7f8fc', 2, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 178, '#ffd13b', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] CONTINUE TO LOOP 2 (SPICY!)' : '[ENTER] CONTINUE TO LOOP 2 (SPICY!)', W / 2, 196, '#34d363', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] BACK TO SELECT PLAYER' : '[T] BACK TO SELECT PLAYER', W / 2, 211, '#b4c2e0', 1, 'center');
    }

    renderGameOverScreen(ctx) {
      this.renderBackground(ctx, '#0d1322');
      CoreSprites.drawGirder(ctx, 0, 12, W, 8); CoreSprites.drawGirder(ctx, 0, 88, W, 8);
      CoreSprites.drawGirder(ctx, 0, 166, W, 8); CoreSprites.drawGirder(ctx, 0, 250, W, 8);
      CoreSprites.drawLadder(ctx, 28, 96, 166, 18, -10); CoreSprites.drawLadder(ctx, W - 46, 174, 250, 18, 10);
      CoreSprites.drawSprite(ctx, this.baked.burger[0], 34, 48, true, 1);
      CoreSprites.drawSprite(ctx, this.baked.pizza[0], W - 52, 48, false, 1);
      CoreSprites.drawSprite(ctx, this.baked.soda[0], 84, 134, true, 1);
      CoreSprites.drawSprite(ctx, this.baked.pizza[0], 350, 134, false, 1);
      CoreSprites.drawSprite(ctx, this.baked.hotdog[0], 414, 140, false, 1);
      CoreSprites.drawSprite(ctx, this.baked.frybox[0], 392, 216, true, 1);
      Font.draw(ctx, 'XMAS OVER', W / 2, 34, '#f7f8fc', 4, 'center', '#9c1419');
      Font.draw(ctx, 'SANTA IS FULL!', W / 2, 106, '#f7f8fc', 2, 'center', '#141926');
      CoreSprites.drawSprite(ctx, this.baked.santa, W / 2 - 38, 142, true, 2);
      Font.draw(ctx, 'ZZZ', W / 2 + 40 + (Math.floor(this.tick / 18) % 3) * 2, 134 - (Math.floor(this.tick / 18) % 3) * 2, '#9ff2ff', 1, 'left');
      const total = this.players.reduce((s, p) => s + p.score, 0);
      Font.draw(ctx, `FINAL SCORE: ${padScore(total)}   HI: ${padScore(this.highScore)}`, W / 2, 188, '#ffd13b', 1, 'center');
      if (this.newHighScore) Font.draw(ctx, 'NEW HI-SCORE!', W / 2, 202, '#6be6ff', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[A / START] TRY AGAIN' : '[ENTER / SPACE] TRY AGAIN', W / 2, 218, Math.floor(this.tick / 18) % 2 === 0 ? '#34d363' : '#f7f8fc', 1, 'center');
      Font.draw(ctx, this.gamepadActive ? '[B] SELECT PLAYER' : '[T] SELECT PLAYER', W / 2, 232, '#b4c2e0', 1, 'center');
    }
  }

  global.BackupClausGame = BackupClausGame;
})(window);
