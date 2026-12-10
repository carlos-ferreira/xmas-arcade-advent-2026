(function (global) {
  'use strict';

  const THREE = global.THREE;
  const Models = global.SuperSanta3DModels;
  const Audio = global.XmasAudio;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'super-santa-bros';
  const HUD_W = 1440;
  const HUD_H = 810;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

  const BIOMES = [
    { name: 'NORTH POLE MEADOW', sky: 0x3b8be8, fog: 0x5aa6f5, sun: 0xfff4d6, hemiTop: 0xcbe8ff, hemiBot: 0x3b6e4c, bgm: 'jingleArcade' },
    { name: 'PEPPERMINT SUNSET', sky: 0xd96b52, fog: 0xe88b68, sun: 0xffd799, hemiTop: 0xffcfb3, hemiBot: 0x5c3658, bgm: 'rooftopDash' },
    { name: 'AURORA FROST CAVERN', sky: 0x102247, fog: 0x1a3566, sun: 0xb8ecff, hemiTop: 0x70c8ff, hemiBot: 0x1e385c, bgm: 'stealthSpy' },
    { name: 'KRAMPUS FORGE CASTLE', sky: 0x261224, fog: 0x451a2a, sun: 0xff9e66, hemiTop: 0xff8c66, hemiBot: 0x2e141c, bgm: 'survivorBlitz' },
  ];

  const BOSS_ROSTER = [
    { kind: 'gingerKing', name: 'KING GINGERBREAD', color: 0xffb84d },
    { kind: 'nutcrackerGeneral', name: 'MEGA NUTCRACKER', color: 0xff4d5a },
    { kind: 'krampusBowser', name: 'SNOW BOWSER KRAMPUS', color: 0x6be6ff },
    { kind: 'frostMechTree', name: 'MEGA FROST MECH-TREE', color: 0x3dff72 },
  ];

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function aabbOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  class SuperSantaBrosGame {
    constructor(canvas, shell) {
      this.canvas = canvas;
      this.shell = shell || null;
      this.canvas.width = HUD_W;
      this.canvas.height = HUD_H;

      // Crisp modern 2D Vector HUD overlay layered right above the 3D WebGL canvas!
      this.hudCanvas = document.createElement('canvas');
      this.hudCanvas.width = HUD_W;
      this.hudCanvas.height = HUD_H;
      this.hudCanvas.className = 'hud-overlay-3d';
      if (canvas.parentElement) {
        canvas.parentElement.style.position = 'relative';
        canvas.parentElement.appendChild(this.hudCanvas);
      }
      this.hctx = this.hudCanvas.getContext('2d');

      this.qualityMode = 'high'; // 'high' | 'med' | 'fast'
      this.knitMode = 'HIGH';

      this.input = Input.create({
        onKeyDown: (code) => this.onKeyJustPressed(code),
        onGamepadChange: (active, count) => {
          if (active && this.state === 'title' && count === 1) this.numPlayers = 1;
          this.notifyUI();
        },
        onTouchAction: (name) => {
          if ((this.state === 'title' || this.state === 'gameOver') && (name === 'jump' || name === 'attack')) {
            Audio.sfx.confirm();
            this.startRun();
          }
        },
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') e.preventDefault();
        Audio.unlock();
        const rect = this.canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * HUD_W;
        const ly = ((e.clientY - rect.top) / rect.height) * HUD_H;
        this.onCanvasClick(lx, ly);
      });

      this.state = 'title';
      this.tick = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      this.numPlayers = 1;
      this.highScore = Storage.getHighScore(GAME_ID, 5000);
      this.bestStage = Storage.getJSON('super_santa_best_stage', 1) || 1;
      this.newHighScore = false;

      this.stage = 1;
      this.score = 0;
      this.coinsCount = 0;
      this.lives = 5;
      this.distance = 0;
      this.bannerTimer = 0;
      this.bannerTitle = '';
      this.bannerSub = '';
      this.stageClearTimer = 0;

      this.camX = 6;
      this.camY = 5.4;
      this.arenaLock = null;
      this.activeBoss = null;
      this.bossSupplyTimer = 0;

      this.players = [];
      this.solids = [];
      this.blocks = [];
      this.movingPlats = [];
      this.springs = [];
      this.coins = [];
      this.powerups = [];
      this.enemies = [];
      this.fireballs = [];
      this.bossProjs = [];
      this.flagpoles = [];
      this.scenery = [];
      this.particles3D = [];
      this.popups = [];
      this.genCursorX = 0;
      this.nextStageIdx = 1;

      this.initThreeScene();
      this.seedDemoScene();

      this.lastTs = 0;
      this.accum = 0;
      this.fixedDt = 1 / 60;
      this.boundLoop = this.loop.bind(this);
      global.requestAnimationFrame(this.boundLoop);
    }

    get gamepadActive() { return this.input.gamepadActive; }

    cycleKnitMode() {
      const modes = ['high', 'med', 'fast'];
      this.qualityMode = modes[(modes.indexOf(this.qualityMode) + 1) % modes.length];
      this.knitMode = this.qualityMode.toUpperCase();
      if (this.renderer && this.renderer.shadowMap) {
        this.renderer.shadowMap.enabled = this.qualityMode === 'high';
      }
      if (this.snowPoints) this.snowPoints.visible = this.qualityMode !== 'fast';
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
      this.seedDemoScene();
      Audio.sfx.select();
      this.notifyUI();
    }

    // ===== THREE.JS 2.5D SIDE-SCROLLING SCENE =====
    initThreeScene() {
      this.scene = new THREE.Scene();
      this.skyColor = new THREE.Color(BIOMES[0].sky);
      this.fogColor = new THREE.Color(BIOMES[0].fog);
      this.targetSkyColor = new THREE.Color(BIOMES[0].sky);
      this.targetFogColor = new THREE.Color(BIOMES[0].fog);
      this.scene.background = this.skyColor;
      this.scene.fog = new THREE.Fog(this.fogColor, 34, 86);

      this.camera = new THREE.PerspectiveCamera(42, HUD_W / HUD_H, 0.2, 130);
      this.camera.position.set(6, 5.4, 16.8);
      this.camera.lookAt(6, 3.3, 0);

      try {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
        this.renderer.setSize(HUD_W, HUD_H, false);
        this.renderer.setPixelRatio(1);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputEncoding = THREE.sRGBEncoding;
      } catch (_) {
        this.renderer = { render() {}, shadowMap: { enabled: false } };
      }

      this.models = Models.create(THREE);

      // Crisp NSMB Daylight / Sunset / Aurora / Forge lighting rig!
      this.hemiLight = new THREE.HemisphereLight(BIOMES[0].hemiTop, BIOMES[0].hemiBot, 0.95);
      this.scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(BIOMES[0].sun, 1.15);
      this.sunLight.position.set(14, 24, 16);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 1024;
      this.sunLight.shadow.mapSize.height = 1024;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 70;
      this.sunLight.shadow.camera.left = -22;
      this.sunLight.shadow.camera.right = 22;
      this.sunLight.shadow.camera.top = 20;
      this.sunLight.shadow.camera.bottom = -12;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      // Gently drifting 3D Snowflakes following the camera!
      const snowCount = 200;
      const snowPos = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i++) {
        snowPos[i * 3] = (Math.random() - 0.5) * 44;
        snowPos[i * 3 + 1] = Math.random() * 18;
        snowPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
      }
      const snowGeo = new THREE.BufferGeometry();
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
      this.snowPoints = new THREE.Points(
        snowGeo,
        new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.78 })
      );
      this.scene.add(this.snowPoints);

      this.worldGroup = new THREE.Group();
      this.scene.add(this.worldGroup);

      // Reusable 3D particle geometry + cached color materials (zero runtime allocations!)
      this.partGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
      this.particleMats = Object.create(null);
    }

    applyBiomeTheme(stageNum, instant = false) {
      const b = BIOMES[(stageNum - 1) % BIOMES.length];
      this.targetSkyColor.setHex(b.sky);
      this.targetFogColor.setHex(b.fog);
      if (instant) {
        this.skyColor.copy(this.targetSkyColor);
        this.fogColor.copy(this.targetFogColor);
      }
      this.targetBiome = b;
      if (this.sunLight) this.sunLight.color.setHex(b.sun);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(b.hemiTop);
        this.hemiLight.groundColor.setHex(b.hemiBot);
      }
    }

    clearWorld() {
      while (this.worldGroup.children.length > 0) {
        this.worldGroup.remove(this.worldGroup.children[0]);
      }
      this.players = [];
      this.solids = [];
      this.blocks = [];
      this.movingPlats = [];
      this.springs = [];
      this.coins = [];
      this.powerups = [];
      this.enemies = [];
      this.fireballs = [];
      this.bossProjs = [];
      this.flagpoles = [];
      this.scenery = [];
      this.particles3D = [];
      this.popups = [];
      this.arenaLock = null;
      this.activeBoss = null;
      this.genCursorX = -8;
      this.nextStageIdx = 1;
    }

    seedDemoScene() {
      this.clearWorld();
      this.stage = 1;
      this.applyBiomeTheme(1, true);
      this.addGround(-8, 42, 0);
      this.addBlock(8, 3.5, 'brick', 0);
      this.addBlock(9, 3.5, 'question', 0, 'mushroom');
      this.addBlock(10, 3.5, 'brick', 0);
      this.addBlock(11, 3.5, 'question', 0, 'coin');
      this.addBlock(12, 3.5, 'brick', 0);
      this.addPipe(16, 2.2);
      for (let i = 0; i < 5; i++) this.addCoin(8 + i, 5.4);
      this.populateScenery(-10, 44, 0);

      const p1 = this.makePlayer(0, 4, 0);
      const p2 = this.makePlayer(1, 2.2, 0);
      this.players = [p1, p2];
      this.camX = 8;
      this.camY = 5.1;
    }

    // ===== WORLD BUILDER HELPERS =====
    addGround(xStart, xEnd, biomeIdx) {
      const w = xEnd - xStart;
      if (w <= 0) return;
      const mesh = this.models.createGroundSlab(w, 4.5, biomeIdx);
      mesh.position.set(xStart + w / 2, 0, 0);
      this.worldGroup.add(mesh);
      this.solids.push({ kind: 'ground', x: xStart, y: -4.5, w, h: 4.5, mesh });
    }

    addBlock(tx, ty, kind, biomeIdx, payload = 'coin') {
      const mesh = this.models.createBlock(kind, biomeIdx);
      mesh.position.set(tx + 0.5, ty + 0.5, 0);
      this.worldGroup.add(mesh);
      const blk = {
        kind, x: tx, y: ty, w: 1, h: 1, baseY: ty + 0.5,
        payload, used: kind === 'used' || kind === 'solid',
        bump: 0, broken: false, biomeIdx, mesh,
      };
      this.blocks.push(blk);
      this.solids.push(blk);
      return blk;
    }

    addPipe(x, height, hasPiranha = false) {
      const mesh = this.models.createPipe(height);
      mesh.position.set(x + 0.8, 0, 0);
      this.worldGroup.add(mesh);
      this.solids.push({ kind: 'pipe', x, y: 0, w: 1.6, h: height, mesh });
      if (hasPiranha) {
        this.addEnemy('piranha', x + 0.8, height - 1.2, { pipeTopY: height });
      }
    }

    addMovingPlatform(x, y, width, ampX, ampY, speed) {
      const mesh = this.models.createMovingPlatform(width);
      mesh.position.set(x, y, 0);
      this.worldGroup.add(mesh);
      const mp = {
        kind: 'moving', baseX: x, baseY: y, w: width, h: 0.45,
        x: x - width / 2, y: y - 0.22, prevX: x - width / 2, prevY: y - 0.22,
        ampX, ampY, speed, phase: Math.random() * Math.PI * 2, mesh,
      };
      this.movingPlats.push(mp);
      return mp;
    }

    addSpring(x, y) {
      const sp = this.models.createSpringPad();
      sp.group.position.set(x + 0.5, y, 0);
      this.worldGroup.add(sp.group);
      this.springs.push({ x, y, w: 1.0, h: 0.75, bounceAnim: 0, group: sp.group, cap: sp.cap });
    }

    addCoin(x, y) {
      const mesh = this.models.createCoin();
      mesh.position.set(x, y, 0);
      this.worldGroup.add(mesh);
      this.coins.push({ x, y, baseY: y, taken: false, mesh });
    }

    spawnPowerup(type, x, y) {
      const mesh = this.models.createPowerup(type);
      mesh.position.set(x, y, 0);
      this.worldGroup.add(mesh);
      this.powerups.push({
        type, x, y, w: 0.85, h: 0.85,
        vx: type === 'fire' ? 0 : 3.4,
        vy: type === 'star' ? 9.5 : 5.2,
        emergeY: y + 0.65,
        taken: false, mesh,
      });
    }

    addEnemy(type, x, y, extra = {}) {
      const mesh = this.models.createEnemy(type);
      mesh.position.set(x, y, 0);
      this.worldGroup.add(mesh);
      const speedBoost = 1 + (this.stage - 1) * 0.1;
      const en = {
        type, x, y, w: 0.88, h: type === 'koopa' ? 1.25 : 0.92,
        vx: type === 'piranha' ? 0 : -2.6 * speedBoost,
        vy: 0,
        baseY: y,
        pipeTopY: extra.pipeTopY || y,
        phase: Math.random() * Math.PI * 2,
        state: 'walk', // 'walk' | 'shell' | 'spinShell' | 'squashed'
        dead: false,
        squashTimer: 0,
        mesh,
      };
      this.enemies.push(en);
      return en;
    }

    populateScenery(xStart, xEnd, biomeIdx) {
      for (let x = xStart; x < xEnd; x += 7.5) {
        const idx = Math.abs(Math.round(x));
        // Distant Snow Hill
        if (idx % 15 < 8) {
          const h = this.models.createSnowHill(4.5 + (idx % 4), 5.5 + (idx % 5) * 1.1, biomeIdx);
          h.position.set(x, -1.5, -10 - (idx % 5) * 1.8);
          this.worldGroup.add(h);
          this.scenery.push({ x, mesh: h });
        }
        // Midground Festive Pine Tree
        const pine = this.models.createPine(idx % 2 === 0);
        pine.position.set(x + 2.2, -0.3, -4.4 - (idx % 3) * 1.6);
        this.worldGroup.add(pine);
        this.scenery.push({ x: x + 2.2, mesh: pine });
        // Fluffy 3D Cloud high in sky
        if (idx % 12 < 6) {
          const cl = this.models.createCloud();
          cl.position.set(x + 1, 9.2 + (idx % 3) * 1.4, -7.5);
          this.worldGroup.add(cl);
          this.scenery.push({ x: x + 1, mesh: cl });
        }
      }
    }

    // ===== ENDLESS ESCALATING STAGE + MEGA BOSS CHECKPOINT GENERATOR =====
    generateStageSegment(stageNum) {
      const biomeIdx = (stageNum - 1) % BIOMES.length;
      const startX = this.genCursorX;
      let cx = startX;

      // 1. Safe Welcoming Meadow + Starter Power-Up '?' Block!
      this.addGround(cx, cx + 18, biomeIdx);
      this.addBlock(cx + 9, 3.5, 'question', biomeIdx, 'powerup');
      this.addBlock(cx + 10, 3.5, 'brick', biomeIdx);
      this.addBlock(cx + 11, 3.5, 'question', biomeIdx, 'coin');
      for (let i = 0; i < 4; i++) this.addCoin(cx + 5 + i, 1.4);
      cx += 18;

      // 2. Six Exciting Mario-Style Action Chunks (escalating difficulty per stage!)
      const chunkCount = 6;
      for (let c = 0; c < chunkCount; c++) {
        const pattern = (stageNum * 3 + c + Math.floor(Math.random() * 2)) % 6;
        if (pattern === 0) {
          // Classic '?' Row + Goomba & Koopa Patrol!
          this.addGround(cx, cx + 16, biomeIdx);
          for (let i = 0; i < 5; i++) {
            const isQ = i === 1 || i === 3;
            this.addBlock(cx + 4 + i, 3.5, isQ ? 'question' : 'brick', biomeIdx, i === 3 ? 'powerup' : 'coin');
          }
          this.addBlock(cx + 6, 7.0, 'question', biomeIdx, c === 3 ? 'star' : 'coin');
          this.addEnemy('goomba', cx + 7, 0);
          this.addEnemy('koopa', cx + 12, 0);
          for (let i = 0; i < 5; i++) this.addCoin(cx + 4.5 + i, 5.2);
          cx += 16;
        } else if (pattern === 1) {
          // Warp Chimney Alley + Piranha Plants + Coin Arc!
          this.addGround(cx, cx + 17, biomeIdx);
          this.addPipe(cx + 3, 2.1, false);
          this.addPipe(cx + 8, 3.1, stageNum >= 2 || c >= 2);
          this.addPipe(cx + 13, 2.4, true);
          for (let i = 0; i < 5; i++) this.addCoin(cx + 5 + i * 1.1, 3.8 + Math.sin((i / 4) * Math.PI) * 1.8);
          this.addEnemy('goomba', cx + 6.2, 0);
          cx += 17;
        } else if (pattern === 2) {
          // Candy Spring Pad Sky-Launch over Pit into Sky Coins!
          this.addGround(cx, cx + 5, biomeIdx);
          this.addSpring(cx + 3, 0);
          // Gap of 4.5 tiles (super easy with spring OR running jump!)
          for (let i = 0; i < 6; i++) this.addCoin(cx + 5.2 + i * 1.1, 4.5 + Math.sin((i / 5) * Math.PI) * 2.5);
          this.addBlock(cx + 6.5, 4.0, 'brick', biomeIdx);
          this.addBlock(cx + 7.5, 4.0, 'question', biomeIdx, 'coin');
          this.addBlock(cx + 8.5, 4.0, 'brick', biomeIdx);
          this.addGround(cx + 9.5, cx + 16, biomeIdx);
          this.addEnemy('paratroopa', cx + 12, 2.5);
          cx += 16;
        } else if (pattern === 3) {
          // Moving Candy-Cane Sky Bridge + Flying Ornament!
          this.addGround(cx, cx + 4, biomeIdx);
          this.addMovingPlatform(cx + 7.5, 2.2, 3.2, 1.8, 0, 1.8);
          this.addMovingPlatform(cx + 13.5, 3.6, 3.2, 0, 1.5, 2.0);
          for (let i = 0; i < 6; i++) this.addCoin(cx + 6.2 + i * 1.5, 5.4);
          this.addEnemy('paratroopa', cx + 10.5, 4.2);
          this.addGround(cx + 17, cx + 21, biomeIdx);
          cx += 21;
        } else if (pattern === 4) {
          // Koopa Shell Bowling Alley (Kick one Koopa to wipe a whole row of Goombas & Spinies!)
          this.addGround(cx, cx + 19, biomeIdx);
          this.addEnemy('koopa', cx + 3.5, 0);
          this.addEnemy('goomba', cx + 7.5, 0);
          this.addEnemy('goomba', cx + 9.5, 0);
          this.addEnemy(stageNum >= 2 ? 'spiny' : 'goomba', cx + 12.5, 0);
          this.addEnemy('goomba', cx + 14.5, 0);
          this.addBlock(cx + 9, 3.8, 'question', biomeIdx, 'powerup');
          this.addPipe(cx + 16.5, 2.3, false);
          cx += 19;
        } else {
          // Classic Staircase Pyramid + Pit Leap + Hidden 1UP!
          this.addGround(cx, cx + 8, biomeIdx);
          for (let step = 0; step < 3; step++) {
            for (let h = 0; h <= step; h++) {
              this.addBlock(cx + 3 + step, h, 'solid', biomeIdx);
            }
          }
          // Safe 3.2-tile jump gap!
          for (let i = 0; i < 4; i++) this.addCoin(cx + 8 + i * 0.9, 4.2 + (i === 1 || i === 2 ? 0.8 : 0));
          this.addGround(cx + 11.2, cx + 18, biomeIdx);
          this.addBlock(cx + 13.5, 4.0, 'question', biomeIdx, c === 5 ? 'oneup' : 'coin');
          this.addEnemy('spiny', cx + 15, 0);
          cx += 18;
        }
      }

      // 3. MEGA BOSS ARENA CHECKPOINT!
      const arenaStart = cx;
      const arenaW = 24;
      const arenaEnd = arenaStart + arenaW;
      this.addGround(arenaStart, arenaEnd + 16, biomeIdx);

      // Left & Right Arena Decorative Pillars + Mid-Air Rescue Platforms + Boss '?' Supply Block!
      this.addBlock(arenaStart + 5, 3.4, 'brick', biomeIdx);
      this.addBlock(arenaStart + 6, 3.4, 'brick', biomeIdx);
      const supplyBlk = this.addBlock(arenaStart + 12, 4.4, 'question', biomeIdx, 'powerup');
      this.addBlock(arenaStart + 18, 3.4, 'brick', biomeIdx);
      this.addBlock(arenaStart + 19, 3.4, 'brick', biomeIdx);

      // Spawn the Stage's Mega Boss waiting inside the arena!
      const bossSpec = BOSS_ROSTER[(stageNum - 1) % BOSS_ROSTER.length];
      const maxHp = 5 + (stageNum - 1) * 2;
      const bossMesh = this.models.createBoss(bossSpec.kind);
      bossMesh.position.set(arenaStart + 17.5, 0, 0);
      this.worldGroup.add(bossMesh);

      const bossObj = {
        stageNum,
        kind: bossSpec.kind,
        name: bossSpec.name,
        color: bossSpec.color,
        x: arenaStart + 17.5,
        y: 0,
        w: 2.1,
        h: 3.6,
        vx: -3.2 - stageNum * 0.35,
        vy: 0,
        hp: maxHp,
        maxHp,
        invuln: 0,
        attackTimer: 1.6,
        hopTimer: 2.0,
        arenaStart,
        arenaEnd,
        supplyBlk,
        activated: false,
        defeated: false,
        mesh: bossMesh,
      };
      if (!this.pendingBosses) this.pendingBosses = [];
      this.pendingBosses.push(bossObj);

      // 4. Giant Christmas Tree Flagpole right after the Boss Arena!
      const fpX = arenaEnd + 6;
      const fp = this.models.createFlagpole();
      fp.group.position.set(fpX, 0, 0);
      this.worldGroup.add(fp.group);
      this.flagpoles.push({
        stageNum,
        x: fpX,
        reached: false,
        flagY: 8.2,
        group: fp.group,
        flag: fp.flag,
        topper: fp.topper,
      });

      this.populateScenery(startX, arenaEnd + 16, biomeIdx);
      this.genCursorX = arenaEnd + 16;
    }

    // ===== PLAYER SETUP & CONTROLS =====
    makePlayer(idx, x, y) {
      const rig = this.models.createHero(idx === 1);
      rig.root.position.set(x, y, 0);
      this.worldGroup.add(rig.root);
      return {
        index: idx,
        isElf: idx === 1,
        label: idx === 0 ? 'P1 SANTA' : 'P2 ELF',
        badgeColor: idx === 0 ? '#ff4d5a' : '#3dff72',
        rig,
        x, y,
        vx: 0, vy: 0,
        facing: 1,
        power: 1, // Start BIG Santa (kid-friendly!) — 0: small, 1: big, 2: fire
        starTimer: 0,
        invuln: 1.4,
        onGround: false,
        coyoteTimer: 0,
        jumpBuffer: 0,
        crouching: false,
        groundPound: false,
        gpHang: 0,
        twirlUsed: false,
        twirlTimer: 0,
        fireCd: 0,
        stompCombo: 0,
        bubbled: false,
        bubbleTimer: 0,
        alive: true,
        animTime: 0,
      };
    }

    getPlayerHeight(p) {
      if (p.crouching) return 0.95;
      return p.power >= 1 ? 1.65 : 1.12;
    }

    startRun() {
      this.clearWorld();
      this.pendingBosses = [];
      this.state = 'playing';
      this.stage = 1;
      this.score = 0;
      this.coinsCount = 0;
      this.lives = this.numPlayers === 2 ? 7 : 5;
      this.distance = 0;
      this.newHighScore = false;
      this.stageClearTimer = 0;
      this.applyBiomeTheme(1, true);

      this.genCursorX = -6;
      this.generateStageSegment(1);
      this.generateStageSegment(2);
      this.nextStageIdx = 3;

      this.players = [this.makePlayer(0, 2, 0.2)];
      if (this.numPlayers === 2) this.players.push(this.makePlayer(1, 0.2, 0.2));

      this.camX = 6;
      this.camY = 5.4;
      this.showBanner('STAGE 1-1', BIOMES[0].name);
      Audio.startBgm(BIOMES[0].bgm);
      this.notifyUI();
    }

    dropInPlayer2() {
      if (this.players.length >= 2) return;
      this.numPlayers = 2;
      this.lives += 2;
      const p1 = this.players[0];
      const p2 = this.makePlayer(1, p1 ? p1.x - 1.5 : this.camX, (p1 ? p1.y : 2) + 2.5);
      p2.invuln = 2.4;
      this.players.push(p2);
      this.spawnBurst3D(p2.x, p2.y + 1, 0, 0x3dff72, 16);
      this.addPopup('P2 ELF BRO JOINED!', p2.x, p2.y + 2.2, '#3dff72');
      Audio.sfx.confirm();
    }

    showBanner(title, sub) {
      this.bannerTitle = title;
      this.bannerSub = sub;
      this.bannerTimer = 2.4;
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
      if (this.state === 'title') {
        if (ly >= 355 && ly <= 425) {
          if (lx >= 340 && lx <= 705) { this.numPlayers = 1; Audio.sfx.select(); return; }
          if (lx >= 735 && lx <= 1100) { this.numPlayers = 2; Audio.sfx.select(); return; }
        }
        if (ly >= 530 && ly <= 660 && lx >= 400 && lx <= 1040) { Audio.sfx.confirm(); this.startRun(); }
      } else if (this.state === 'paused') {
        if (ly >= 460 && ly <= 535) {
          if (lx < HUD_W / 2) { Audio.sfx.confirm(); this.startRun(); }
          else this.returnToTitle();
          return;
        }
        this.togglePause();
      } else if (this.state === 'gameOver') {
        if (ly >= 585) this.returnToTitle();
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
      const held = this.input.keysDown;
      const pressed = this.input.keysPressed;
      const th = this.input.touchDown;
      const tp = this.input.touchPressed;
      const solo = this.players.length === 1;

      let left = false, right = false, down = false, downJust = false;
      let jumpHeld = false, jumpJust = false;
      let attackHeld = false, attackJust = false;

      if (pIdx === 0) {
        left = held.has('KeyA') || (solo && held.has('ArrowLeft')) || !!th.left;
        right = held.has('KeyD') || (solo && held.has('ArrowRight')) || !!th.right;
        down = held.has('KeyS') || (solo && held.has('ArrowDown')) || !!th.down || !!th.pound;
        downJust = pressed.has('KeyS') || (solo && pressed.has('ArrowDown')) || !!tp.down || !!tp.pound;
        jumpHeld = held.has('KeyW') || held.has('Space') || (solo && held.has('ArrowUp')) || !!th.jump || !!th.up;
        jumpJust = pressed.has('KeyW') || pressed.has('Space') || (solo && pressed.has('ArrowUp')) || !!tp.jump || !!tp.up;
        attackHeld = held.has('KeyF') || held.has('KeyX') || held.has('ShiftLeft') || (solo && (held.has('KeyJ') || held.has('Enter'))) || !!th.attack;
        attackJust = pressed.has('KeyF') || pressed.has('KeyX') || pressed.has('ShiftLeft') || (solo && (pressed.has('KeyJ') || pressed.has('Enter'))) || !!tp.attack;
      } else {
        const kbOk = (code) => !this.input.isKeyboardMirroringPad0(code);
        left = held.has('ArrowLeft') && kbOk('ArrowLeft');
        right = held.has('ArrowRight') && kbOk('ArrowRight');
        down = held.has('ArrowDown') && kbOk('ArrowDown');
        downJust = pressed.has('ArrowDown') && kbOk('ArrowDown');
        jumpHeld = (held.has('ArrowUp') && kbOk('ArrowUp')) || held.has('ShiftRight') || held.has('Slash');
        jumpJust = (pressed.has('ArrowUp') && kbOk('ArrowUp')) || pressed.has('ShiftRight') || pressed.has('Slash');
        attackHeld = held.has('KeyK') || held.has('KeyL') || (held.has('Enter') && kbOk('Enter')) || held.has('Numpad0');
        attackJust = pressed.has('KeyK') || pressed.has('KeyL') || (pressed.has('Enter') && kbOk('Enter')) || pressed.has('Numpad0');
      }

      const pad = this.input.padStates[pIdx];
      if (pad) {
        if (pad.curr.left) left = true;
        if (pad.curr.right) right = true;
        if (pad.curr.down) down = true;
        if (pad.just.down) downJust = true;
        if (pad.curr.a || pad.curr.up) jumpHeld = true;
        if (pad.just.a || pad.just.up) jumpJust = true;
        if (pad.curr.x || pad.curr.b || pad.curr.rb || pad.curr.rt) attackHeld = true;
        if (pad.just.x || pad.just.b || pad.just.rb || pad.just.rt) attackJust = true;
      }
      return { left, right, down, downJust, jumpHeld, jumpJust, attackHeld, attackJust };
    }

    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.score))) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      if (this.stage > this.bestStage) {
        this.bestStage = this.stage;
        Storage.setJSON('super_santa_best_stage', this.bestStage);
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

      // Smoothly transition sky & fog across holiday biomes!
      if (this.targetBiome) {
        this.skyColor.lerp(this.targetSkyColor, Math.min(1, dt * 1.8));
        this.fogColor.lerp(this.targetFogColor, Math.min(1, dt * 1.8));
        this.scene.fog.color.copy(this.fogColor);
      }

      // Gently drifting 3D snowflakes tracking the camera!
      if (this.snowPoints && this.snowPoints.visible) {
        this.snowPoints.position.x = this.camX;
        const arr = this.snowPoints.geometry.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] -= 1.1 * dt;
          arr[i + 1] -= 2.2 * dt;
          if (arr[i] < -22) arr[i] = 22;
          if (arr[i + 1] < -1) arr[i + 1] = 17;
        }
        this.snowPoints.geometry.attributes.position.needsUpdate = true;
      }

      if (this.state === 'title') {
        // Lively 3D Title Demo: Santa & Elf Bro cheering under the '?' blocks!
        for (let i = 0; i < this.players.length; i++) {
          const p = this.players[i];
          p.animTime += dt;
          const hop = Math.max(0, Math.sin(this.tick * 0.09 + i * 2.2)) * 0.65;
          p.rig.root.position.set(p.x, hop, 0);
          p.rig.hatPivot.rotation.z = Math.sin(this.tick * 0.14 + i) * 0.15;
          p.rig.armL.rotation.z = Math.sin(this.tick * 0.16 + i) * 0.6;
          p.rig.armR.rotation.z = -Math.sin(this.tick * 0.16 + i) * 0.6;
        }
        for (const c of this.coins) c.mesh.rotation.y += 3.2 * dt;
        this.camera.position.set(8.5 + Math.sin(this.tick * 0.014) * 1.8, 5.2, 16.2);
        this.camera.lookAt(8.5, 3.2, 0);
        return;
      }

      if (this.state !== 'playing') return;

      // Update Moving Platforms (before players so riders carry cleanly!)
      for (const mp of this.movingPlats) {
        mp.prevX = mp.x;
        mp.prevY = mp.y;
        mp.phase += mp.speed * dt;
        const cx = mp.baseX + Math.sin(mp.phase) * mp.ampX;
        const cy = mp.baseY + Math.cos(mp.phase) * mp.ampY;
        mp.x = cx - mp.w / 2;
        mp.y = cy - mp.h / 2;
        mp.mesh.position.set(cx, cy, 0);
      }

      // Animate bumped blocks & springs
      for (const blk of this.blocks) {
        if (blk.bump > 0) {
          blk.bump = Math.max(0, blk.bump - dt * 5.2);
          blk.mesh.position.y = blk.baseY + Math.sin(blk.bump * Math.PI) * 0.38;
        }
      }
      for (const sp of this.springs) {
        if (sp.bounceAnim > 0) {
          sp.bounceAnim = Math.max(0, sp.bounceAnim - dt * 5);
          sp.cap.position.y = 0.64 + Math.sin(sp.bounceAnim * Math.PI) * 0.35;
        }
      }

      // Update Players
      for (const p of this.players) this.updatePlayer(p, dt);

      // Keep generating upcoming endless stages ahead of the lead player!
      const leadX = Math.max(...this.players.map((p) => p.x));
      this.distance = Math.max(this.distance, Math.floor(Math.max(0, leadX)));
      if (leadX > this.genCursorX - 95) {
        this.generateStageSegment(this.nextStageIdx++);
      }

      // Check Boss Arena Triggers!
      if (!this.activeBoss && this.pendingBosses) {
        for (const boss of this.pendingBosses) {
          if (!boss.defeated && !boss.activated && leadX >= boss.arenaStart + 3.2) {
            boss.activated = true;
            this.activeBoss = boss;
            this.arenaLock = { minX: boss.arenaStart + 0.5, maxX: boss.arenaEnd - 0.5, centerX: (boss.arenaStart + boss.arenaEnd) / 2 };
            this.bossSupplyTimer = 10;
            this.showBanner(`BOSS: ${boss.name}!`, `STAGE ${boss.stageNum} CHECKPOINT — STOMP OR FIREBALL!`);
            Audio.sfx.hurry();
            break;
          }
        }
      }

      this.updatePowerups(dt);
      this.updateFireballs(dt);
      this.updateEnemies(dt);
      this.updateBoss(dt);
      this.updateFlagpoles(dt);
      this.updateCoins(dt);
      this.updateParticles3D(dt);
      this.updateCamera(dt);
      this.pruneBehindCamera();
      this.updateRecords();

      for (let i = this.popups.length - 1; i >= 0; i--) {
        this.popups[i].life -= dt;
        this.popups[i].y += 1.4 * dt;
        if (this.popups[i].life <= 0) this.popups.splice(i, 1);
      }

      if (this.players.every((p) => !p.alive && !p.bubbled)) {
        this.state = 'gameOver';
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    // ===== PLAYER PHYSICS, STOMP, FIREBALLS, GROUND POUND & CO-OP BUBBLE =====
    updatePlayer(p, dt) {
      if (!p.alive && !p.bubbled) {
        p.rig.root.visible = false;
        return;
      }

      const inp = this.readPlayerInput(p.index);

      // 2P Co-Op NSMB Snow-Bubble Float!
      if (p.bubbled) {
        const buddy = this.players.find((o) => o !== p && o.alive && !o.bubbled);
        if (!buddy) {
          p.bubbled = false;
          p.alive = false;
          return;
        }
        p.bubbleTimer += dt;
        const targetX = buddy.x - 1.8 * buddy.facing;
        const targetY = buddy.y + 2.2 + Math.sin(p.bubbleTimer * 4) * 0.45;
        p.x += (targetX - p.x) * Math.min(1, dt * 4);
        p.y += (targetY - p.y) * Math.min(1, dt * 4);
        p.rig.root.visible = true;
        p.rig.root.position.set(p.x, p.y, 0);
        p.rig.bubbleMesh.visible = true;
        p.rig.starRing.visible = false;
        const touchedBuddy = Math.hypot(buddy.x - p.x, buddy.y - p.y) < 1.35;
        if (touchedBuddy || (p.bubbleTimer > 0.75 && inp.jumpJust)) {
          p.bubbled = false;
          p.alive = true;
          p.invuln = 2.0;
          p.vy = 6;
          p.rig.bubbleMesh.visible = false;
          Audio.sfx.unlock();
          this.spawnBurst3D(p.x, p.y + 1, 0, 0x9beeff, 12);
          this.addPopup('BUBBLE POP!', p.x, p.y + 2.0, '#6be6ff');
        }
        return;
      }

      p.animTime += dt;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.starTimer > 0) p.starTimer = Math.max(0, p.starTimer - dt);
      if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);
      if (p.twirlTimer > 0) p.twirlTimer = Math.max(0, p.twirlTimer - dt);
      if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
      if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

      if (inp.jumpJust) p.jumpBuffer = 0.12;

      // Ground Pound trigger in mid-air!
      if (!p.onGround && inp.downJust && !p.groundPound && p.y > 0.8) {
        p.groundPound = true;
        p.gpHang = 0.14;
        p.vx = 0;
        p.vy = 0;
        Audio.sfx.toss();
      }

      if (p.groundPound) {
        if (p.gpHang > 0) {
          p.gpHang -= dt;
          p.rig.pivot.rotation.z += 28 * dt;
        } else {
          p.rig.pivot.rotation.z = 0;
          p.vy = -28;
        }
      } else {
        p.rig.pivot.rotation.z = 0;
        p.crouching = p.onGround && inp.down;

        const speedScale = 1 + Math.min(0.32, (this.stage - 1) * 0.06);
        const starBoost = p.starTimer > 0 ? 1.24 : 1;
        const maxSpeed = (inp.attackHeld ? 10.2 : 7.8) * speedScale * starBoost;
        const accel = p.onGround ? 44 : 28;

        if (!p.crouching) {
          if (inp.left && !inp.right) {
            p.vx = Math.max(-maxSpeed, p.vx - accel * dt);
            p.facing = -1;
          } else if (inp.right && !inp.left) {
            p.vx = Math.min(maxSpeed, p.vx + accel * dt);
            p.facing = 1;
          } else {
            const drag = p.onGround ? 36 : 10;
            if (Math.abs(p.vx) <= drag * dt) p.vx = 0;
            else p.vx -= Math.sign(p.vx) * drag * dt;
          }
        } else {
          p.vx *= Math.pow(0.002, dt);
        }

        // Variable-height Jump with Coyote Time & Jump Buffer!
        if (p.jumpBuffer > 0 && (p.onGround || p.coyoteTimer > 0)) {
          p.vy = 15.2 + Math.min(1.4, Math.abs(p.vx) * 0.11);
          p.onGround = false;
          p.coyoteTimer = 0;
          p.jumpBuffer = 0;
          p.twirlUsed = false;
          Audio.sfx.jump();
          this.spawnBurst3D(p.x, p.y + 0.1, 0, 0xffffff, 5);
        }

        // Fireball Throwing (Fire Santa!) OR NSMB Mid-Air Spin-Twirl!
        if (p.power >= 2 && (inp.attackJust || (inp.attackHeld && p.fireCd <= 0))) {
          this.throwFireball(p);
        } else if (p.power < 2 && inp.attackJust && !p.onGround && !p.twirlUsed) {
          p.twirlUsed = true;
          p.twirlTimer = 0.28;
          p.vy = Math.max(p.vy, 5.4);
          Audio.sfx.doubleJump();
          this.spawnBurst3D(p.x, p.y + 0.5, 0, 0x6be6ff, 6);
        }

        // Gravity (lighter while holding Jump on ascent for classic Mario arc!)
        const grav = (p.vy > 0 && inp.jumpHeld) ? 26 : 44;
        p.vy = Math.max(-24, p.vy - grav * dt);
      }

      // Horizontal Move + Solid Collision
      const pw = 0.76;
      const ph = this.getPlayerHeight(p);
      p.x += p.vx * dt;

      // Clamp to Camera / Boss Arena walls
      const minX = this.arenaLock ? this.arenaLock.minX : Math.max(-5, this.camX - 11.8);
      if (p.x < minX) {
        p.x = minX;
        if (p.vx < 0) p.vx = 0;
      }
      if (this.arenaLock && p.x > this.arenaLock.maxX) {
        p.x = this.arenaLock.maxX;
        if (p.vx > 0) p.vx = 0;
      }

      for (const s of this.solids) {
        if (s.broken) continue;
        if (Math.abs(s.x + s.w / 2 - p.x) > s.w / 2 + 2) continue;
        if (aabbOverlap(p.x - pw / 2, p.y + 0.06, pw, ph - 0.12, s.x, s.y, s.w, s.h)) {
          if (p.vx > 0) p.x = s.x - pw / 2;
          else if (p.vx < 0) p.x = s.x + s.w + pw / 2;
          p.vx = 0;
        }
      }

      // Vertical Move + Ground / Block Headbutt / Moving Platform Collision!
      const prevY = p.y;
      p.y += p.vy * dt;
      let landed = false;

      // Check solid blocks, ground & pipes
      for (const s of this.solids) {
        if (s.broken) continue;
        if (Math.abs(s.x + s.w / 2 - p.x) > s.w / 2 + 1.5) continue;
        if (aabbOverlap(p.x - pw / 2, p.y, pw, ph, s.x, s.y, s.w, s.h)) {
          if (p.vy <= 0 && prevY >= s.y + s.h - 0.65) {
            p.y = s.y + s.h;
            if (p.groundPound) {
              this.onGroundPoundLand(p, s);
            }
            p.vy = 0;
            landed = true;
          } else if (p.vy > 0 && prevY + ph <= s.y + 0.45) {
            p.y = s.y - ph;
            p.vy = -1.5;
            if (s.kind === 'question' || s.kind === 'brick') {
              this.hitBlockFromBelow(p, s);
            }
          }
        }
      }

      // One-way Moving Candy Platforms!
      if (p.vy <= 0) {
        for (const mp of this.movingPlats) {
          if (p.x + pw / 2 > mp.x && p.x - pw / 2 < mp.x + mp.w) {
            if (prevY >= mp.prevY + mp.h - 0.55 && p.y <= mp.y + mp.h + 0.08) {
              p.y = mp.y + mp.h;
              p.x += (mp.x - mp.prevX);
              p.vy = 0;
              if (p.groundPound) { p.groundPound = false; this.triggerShake(0.14, 0.22); }
              landed = true;
            }
          }
        }
      }

      // Candy Spring Pads!
      for (const sp of this.springs) {
        if (p.vy <= 0 && aabbOverlap(p.x - pw / 2, p.y, pw, ph, sp.x, sp.y, sp.w, sp.h)) {
          p.y = sp.y + sp.h;
          p.vy = inp.jumpHeld ? 22.8 : 19.2;
          p.onGround = false;
          p.groundPound = false;
          p.twirlUsed = false;
          sp.bounceAnim = 1.0;
          Audio.sfx.doubleJump();
          this.spawnBurst3D(sp.x + 0.5, sp.y + 0.7, 0, 0x3dff72, 10);
          landed = false;
        }
      }

      if (landed) {
        p.onGround = true;
        p.coyoteTimer = 0.11;
        p.stompCombo = 0;
        p.twirlUsed = false;
      } else {
        p.onGround = false;
      }

      // Fell into a bottomless snow chasm!
      if (p.y < -6.5) {
        this.koPlayer(p, true);
        return;
      }

      // Animate 3D Hero Rig!
      const rig = p.rig;
      rig.root.visible = !(p.invuln > 0 && p.starTimer <= 0 && Math.floor(this.tick / 4) % 2 === 0);
      rig.root.position.set(p.x, p.y, 0);
      const scaleVal = p.power >= 1 ? 1.16 : 0.84;
      rig.root.scale.set(scaleVal, p.crouching ? scaleVal * 0.65 : scaleVal, scaleVal);
      const targetRotY = p.facing > 0 ? 0 : Math.PI;
      if (p.twirlTimer > 0) {
        rig.pivot.rotation.y += 26 * dt;
      } else {
        rig.pivot.rotation.y = targetRotY;
      }

      const runPhase = p.onGround ? Math.sin(p.animTime * (8 + Math.abs(p.vx) * 1.4)) * Math.min(1, Math.abs(p.vx) / 5) : 0.65;
      rig.legL.rotation.z = runPhase * 0.7;
      rig.legR.rotation.z = -runPhase * 0.7;
      rig.armL.rotation.z = -runPhase * 0.65;
      rig.armR.rotation.z = runPhase * 0.65;
      rig.hatPivot.rotation.z = Math.sin(p.animTime * 11) * 0.12 - clamp(p.vx * 0.02, -0.2, 0.2);

      // Visual Suit Material Swap (Normal -> White/Gold Fire Suit -> Rainbow Star!)
      const suitMat = p.starTimer > 0
        ? (Math.floor(this.tick / 3) % 3 === 0 ? this.models.mat.glowGold : Math.floor(this.tick / 3) % 3 === 1 ? this.models.mat.iceCyan : this.models.mat.glowRed)
        : p.power >= 2 ? this.models.mat.fireWhite : rig.baseSuitMat;
      for (const m of rig.suitMeshes) m.material = suitMat;
      rig.starRing.visible = p.starTimer > 0;
      if (p.starTimer > 0) rig.starRing.rotation.z += 5 * dt;
      rig.bubbleMesh.visible = false;
    }

    onGroundPoundLand(p, solid) {
      p.groundPound = false;
      this.triggerShake(0.18, 0.28);
      this.input.rumble(p.index, 90, 0.5, 0.45);
      Audio.sfx.kickBall();
      this.spawnBurst3D(p.x, p.y + 0.15, 0, 0xffffff, 12);

      // Smash brick block directly beneath Ground Pound!
      if (solid && solid.kind === 'brick' && !solid.broken) {
        this.shatterBrick(solid);
      }
      // Shockwave knocks out nearby small ground enemies!
      for (const en of this.enemies) {
        if (en.dead || en.type === 'piranha') continue;
        if (Math.abs(en.x - p.x) < 2.6 && Math.abs(en.y - p.y) < 1.2) {
          this.defeatEnemy(en, p, 200);
        }
      }
    }

    shatterBrick(blk) {
      blk.broken = true;
      this.worldGroup.remove(blk.mesh);
      this.score += 50;
      Audio.sfx.bat();
      this.spawnBurst3D(blk.x + 0.5, blk.y + 0.5, 0, blk.biomeIdx === 2 ? 0x6be6ff : 0xd95f38, 12);
    }

    hitBlockFromBelow(p, blk) {
      if (blk.broken) return;
      blk.bump = 1.0;

      // Knock out any enemy standing right on top of the bumped block!
      for (const en of this.enemies) {
        if (!en.dead && Math.abs(en.x - (blk.x + 0.5)) < 1.0 && Math.abs(en.y - (blk.y + 1)) < 0.7) {
          this.defeatEnemy(en, p, 200);
        }
      }

      if (blk.kind === 'brick') {
        if (p.power >= 1) {
          this.shatterBrick(blk);
        } else {
          Audio.sfx.ballBounce();
        }
        return;
      }

      if (blk.kind === 'question' && !blk.used) {
        blk.used = true;
        blk.mesh.material = this.models.mat.usedBlock;
        const bx = blk.x + 0.5, by = blk.y + 1.05;

        if (blk.payload === 'powerup') {
          const dropType = p.power === 0 ? 'mushroom' : 'fire';
          this.spawnPowerup(dropType, bx, by);
          Audio.sfx.unlock();
        } else if (blk.payload === 'mushroom' || blk.payload === 'fire' || blk.payload === 'star' || blk.payload === 'oneup') {
          this.spawnPowerup(blk.payload, bx, by);
          Audio.sfx.unlock();
        } else {
          this.collectCoin(bx, by, 100);
          this.spawnBurst3D(bx, by, 0, 0xffd13b, 8);
        }
      } else {
        Audio.sfx.ballBounce();
      }
    }

    throwFireball(p) {
      const ownCount = this.fireballs.filter((f) => f.owner === p.index).length;
      if (ownCount >= 3 || p.fireCd > 0) return;
      p.fireCd = 0.28;
      const mesh = this.models.createFireball();
      const fx = p.x + p.facing * 0.65;
      const fy = p.y + 1.0;
      mesh.position.set(fx, fy, 0);
      this.worldGroup.add(mesh);
      this.fireballs.push({
        owner: p.index,
        x: fx, y: fy,
        vx: p.facing * 15.5 + p.vx * 0.25,
        vy: -2.0,
        life: 2.2,
        bounces: 0,
        mesh,
      });
      Audio.sfx.frost();
    }

    collectCoin(x, y, pts = 100) {
      this.coinsCount++;
      this.score += pts;
      Audio.sfx.select();
      this.addPopup(`+${pts}`, x, y + 0.5, '#ffd13b');
      if (this.coinsCount >= 100) {
        this.coinsCount -= 100;
        this.lives++;
        Audio.sfx.exfilReady();
        this.addPopup('1-UP!', x, y + 1.4, '#3dff72');
      }
    }

    damagePlayer(p) {
      if (p.invuln > 0 || p.starTimer > 0 || !p.alive || p.bubbled) return;
      if (p.power >= 2) {
        p.power = 1;
        p.invuln = 1.9;
        Audio.sfx.hurt();
        this.triggerShake(0.2, 0.28);
        this.spawnBurst3D(p.x, p.y + 1, 0, 0xff9b26, 12);
        this.addPopup('SHRUNK!', p.x, p.y + 2, '#ff9f43');
      } else if (p.power === 1) {
        p.power = 0;
        p.invuln = 1.9;
        Audio.sfx.hurt();
        this.triggerShake(0.2, 0.28);
        this.spawnBurst3D(p.x, p.y + 0.8, 0, 0xff4d5a, 12);
        this.addPopup('SMALL SANTA!', p.x, p.y + 1.8, '#ff4d5a');
      } else {
        this.koPlayer(p, false);
      }
    }

    koPlayer(p, fellInPit) {
      if (!p.alive || p.bubbled) return;
      Audio.sfx.hurt();
      this.triggerShake(0.24, 0.34);
      this.input.rumble(p.index, 140, 0.7, 0.65);

      this.lives = Math.max(0, this.lives - 1);
      const otherAlive = this.players.find((o) => o !== p && o.alive && !o.bubbled);

      if (this.lives > 0) {
        p.power = 1;
        p.vx = 0; p.vy = 0;
        p.groundPound = false;
        if (otherAlive) {
          // Classic NSMB Co-op Bubble Respawn right beside buddy!
          p.bubbled = true;
          p.bubbleTimer = 0;
          p.x = otherAlive.x - 1.5;
          p.y = otherAlive.y + 2.5;
          this.addPopup(`${p.label} IN BUBBLE!`, otherAlive.x, otherAlive.y + 2.6, '#6be6ff');
        } else {
          // Solo respawn cleanly on the nearest solid ground!
          const safeX = this.findSafeRespawnX(p.x);
          p.x = safeX;
          p.y = 3.2;
          p.invuln = 2.4;
          this.addPopup(fellInPit ? 'SAVED BY SLEIGH!' : 'TRY AGAIN!', safeX, 4.5, '#ffd13b');
        }
      } else {
        p.alive = false;
        p.bubbled = false;
        p.rig.root.visible = false;
      }
    }

    findSafeRespawnX(fromX) {
      if (this.arenaLock) return this.arenaLock.minX + 2.5;
      let best = Math.max(2, fromX - 4);
      for (const s of this.solids) {
        if (s.kind === 'ground' && s.x <= fromX && s.x + s.w >= fromX - 8) {
          best = clamp(fromX - 2, s.x + 1.5, s.x + s.w - 1.5);
          break;
        }
      }
      return best;
    }

    // ===== POWER-UPS, FIREBALLS, ENEMIES, BOSSES & FLAGPOLE =====
    updatePowerups(dt) {
      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const pk = this.powerups[i];
        if (pk.taken) {
          this.worldGroup.remove(pk.mesh);
          this.powerups.splice(i, 1);
          continue;
        }
        pk.vy -= 28 * dt;
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;

        // Ground & wall bounce for Mushrooms & Stars
        for (const s of this.solids) {
          if (s.broken) continue;
          if (Math.abs(s.x + s.w / 2 - pk.x) > s.w / 2 + 1.5) continue;
          if (aabbOverlap(pk.x - 0.35, pk.y, 0.7, 0.7, s.x, s.y, s.w, s.h)) {
            if (pk.vy <= 0 && pk.y >= s.y + s.h - 0.5) {
              pk.y = s.y + s.h;
              pk.vy = pk.type === 'star' ? 11.5 : 0;
            } else {
              pk.vx = -pk.vx;
            }
          }
        }
        pk.mesh.position.set(pk.x, pk.y, 0);
        pk.mesh.rotation.y += 2.6 * dt;

        // Pickup by players
        for (const p of this.players) {
          if (!p.alive || p.bubbled) continue;
          if (Math.abs(p.x - pk.x) < 0.95 && Math.abs(p.y + 0.7 - (pk.y + 0.4)) < 1.15) {
            pk.taken = true;
            Audio.sfx.pickup();
            this.score += 500;
            if (pk.type === 'mushroom') {
              p.power = Math.max(1, p.power);
              this.addPopup('SUPER BIG SANTA!', p.x, p.y + 2.2, '#ff4d5a');
              this.spawnBurst3D(p.x, p.y + 1, 0, 0xff4d5a, 14);
            } else if (pk.type === 'fire') {
              p.power = 2;
              this.addPopup('PEPPERMINT FIRE!', p.x, p.y + 2.2, '#ff9f43');
              this.spawnBurst3D(p.x, p.y + 1, 0, 0xff9f43, 16);
            } else if (pk.type === 'star') {
              p.starTimer = 9.0;
              this.addPopup('CHRISTMAS STAR!', p.x, p.y + 2.2, '#ffd13b');
              this.spawnBurst3D(p.x, p.y + 1, 0, 0xffd13b, 18);
            } else if (pk.type === 'oneup') {
              this.lives++;
              Audio.sfx.exfilReady();
              this.addPopup('1-UP EXTRA LIFE!', p.x, p.y + 2.2, '#3dff72');
              this.spawnBurst3D(p.x, p.y + 1, 0, 0x3dff72, 16);
            }
            break;
          }
        }
        if (pk.y < -8) {
          this.worldGroup.remove(pk.mesh);
          this.powerups.splice(i, 1);
        }
      }
    }

    updateFireballs(dt) {
      for (let i = this.fireballs.length - 1; i >= 0; i--) {
        const fb = this.fireballs[i];
        fb.life -= dt;
        fb.vy -= 36 * dt;
        fb.x += fb.vx * dt;
        fb.y += fb.vy * dt;

        let hitWall = false;
        for (const s of this.solids) {
          if (s.broken) continue;
          if (Math.abs(s.x + s.w / 2 - fb.x) > s.w / 2 + 1) continue;
          if (aabbOverlap(fb.x - 0.22, fb.y - 0.22, 0.44, 0.44, s.x, s.y, s.w, s.h)) {
            if (fb.vy < 0 && fb.y >= s.y + s.h - 0.38) {
              fb.y = s.y + s.h + 0.22;
              fb.vy = 9.2;
              fb.bounces++;
            } else {
              hitWall = true;
            }
          }
        }

        // Roast enemies!
        let consumed = hitWall || fb.life <= 0 || fb.bounces > 5 || fb.y < -7;
        if (!consumed) {
          for (const en of this.enemies) {
            if (en.dead) continue;
            if (Math.abs(en.x - fb.x) < 0.78 && Math.abs(en.y + en.h * 0.5 - fb.y) < 0.85) {
              this.defeatEnemy(en, this.players[fb.owner], 200);
              consumed = true;
              break;
            }
          }
        }

        // Roast Active Mega Boss!
        if (!consumed && this.activeBoss && !this.activeBoss.defeated) {
          const b = this.activeBoss;
          if (aabbOverlap(fb.x - 0.25, fb.y - 0.25, 0.5, 0.5, b.x - b.w / 2, b.y, b.w, b.h)) {
            this.damageBoss(b, 1, this.players[fb.owner]);
            consumed = true;
          }
        }

        fb.mesh.position.set(fb.x, fb.y, 0);
        fb.mesh.rotation.z -= 12 * dt;
        if (consumed) {
          this.spawnBurst3D(fb.x, fb.y, 0, 0xff9b26, 6);
          this.worldGroup.remove(fb.mesh);
          this.fireballs.splice(i, 1);
        }
      }
    }

    defeatEnemy(en, byPlayer, pts = 200) {
      if (en.dead) return;
      en.dead = true;
      this.score += pts;
      Audio.sfx.enemyPop(byPlayer ? Math.max(1, byPlayer.stompCombo) : 1);
      this.spawnBurst3D(en.x, en.y + 0.5, 0, 0xffd13b, 9);
      this.addPopup(`+${pts}`, en.x, en.y + 1.2, '#ffd13b');
      this.worldGroup.remove(en.mesh);
    }

    updateEnemies(dt) {
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const en = this.enemies[i];
        if (en.dead) {
          this.enemies.splice(i, 1);
          continue;
        }
        if (en.state === 'squashed') {
          en.squashTimer -= dt;
          en.mesh.scale.y = 0.24;
          if (en.squashTimer <= 0) {
            this.worldGroup.remove(en.mesh);
            this.enemies.splice(i, 1);
          }
          continue;
        }
        // Only simulate enemies near the camera!
        if (Math.abs(en.x - this.camX) > 26) continue;

        if (en.type === 'piranha') {
          en.phase += dt * 1.9;
          const playerOnPipe = this.players.some((p) => p.alive && Math.abs(p.x - en.x) < 1.35);
          const wave = Math.sin(en.phase);
          const targetY = (playerOnPipe && en.y <= en.pipeTopY - 0.8) ? en.pipeTopY - 1.3 : en.pipeTopY - 0.5 + wave * 0.85;
          en.y += (targetY - en.y) * Math.min(1, dt * 6);
          en.mesh.position.set(en.x, en.y, 0);
        } else if (en.type === 'paratroopa') {
          en.phase += dt * 3.4;
          en.x += en.vx * dt;
          en.y = en.baseY + Math.sin(en.phase) * 1.45;
          en.mesh.position.set(en.x, en.y, 0);
          if (en.mesh.userData.wingL) {
            const flap = Math.sin(en.phase * 4) * 0.6;
            en.mesh.userData.wingL.rotation.x = flap;
            en.mesh.userData.wingR.rotation.x = -flap;
          }
        } else {
          en.vy -= 36 * dt;
          en.x += en.vx * dt;
          en.y += en.vy * dt;

          // Collide with solids & reverse at walls
          for (const s of this.solids) {
            if (s.broken) continue;
            if (Math.abs(s.x + s.w / 2 - en.x) > s.w / 2 + 1.5) continue;
            if (aabbOverlap(en.x - en.w / 2, en.y, en.w, en.h, s.x, s.y, s.w, s.h)) {
              if (en.vy <= 0 && en.y >= s.y + s.h - 0.5) {
                en.y = s.y + s.h;
                en.vy = 0;
              } else {
                en.vx = -en.vx;
                en.x += Math.sign(en.vx) * 0.12;
                if (en.state === 'spinShell') Audio.sfx.ballBounce();
              }
            }
          }

          en.mesh.position.set(en.x, en.y, 0);
          if (en.state === 'spinShell') {
            en.mesh.rotation.y += 18 * dt;
            // Kicked spinning shell bowls through OTHER enemies!
            for (const other of this.enemies) {
              if (other === en || other.dead || other.state === 'squashed') continue;
              if (Math.abs(other.x - en.x) < 0.95 && Math.abs(other.y - en.y) < 1.0) {
                this.defeatEnemy(other, this.players[0], 400);
              }
            }
            if (this.activeBoss && !this.activeBoss.defeated) {
              const b = this.activeBoss;
              if (aabbOverlap(en.x - 0.45, en.y, 0.9, 0.9, b.x - b.w / 2, b.y, b.w, b.h)) {
                this.damageBoss(b, 2, this.players[0]);
                this.defeatEnemy(en, this.players[0], 400);
                continue;
              }
            }
          } else {
            en.mesh.rotation.y = en.vx < 0 ? 0 : Math.PI;
          }
        }

        if (en.y < -8) {
          this.worldGroup.remove(en.mesh);
          this.enemies.splice(i, 1);
          continue;
        }

        // Player <-> Enemy Interaction!
        for (const p of this.players) {
          if (!p.alive || p.bubbled) continue;
          const ph = this.getPlayerHeight(p);
          if (!aabbOverlap(p.x - 0.38, p.y, 0.76, ph, en.x - en.w / 2, en.y, en.w, en.h)) continue;

          if (p.starTimer > 0) {
            this.defeatEnemy(en, p, 400);
            break;
          }

          // Kick resting Nutcracker Shell!
          if (en.state === 'shell') {
            en.state = 'spinShell';
            en.vx = (p.x <= en.x ? 1 : -1) * 16.5;
            en.x += Math.sign(en.vx) * 0.55;
            Audio.sfx.kickBall();
            this.addPopup('SHELL KICK!', en.x, en.y + 1.2, '#6be6ff');
            break;
          }

          // Check Mario Stomp (player falling onto top half of stompable enemy!)
          const stompable = en.type !== 'spiny' && en.type !== 'piranha';
          const isStomp = stompable && p.vy < -0.5 && (p.y >= en.y + en.h * 0.35 || p.groundPound);

          if (isStomp) {
            p.stompCombo++;
            const pts = Math.min(1000, 100 * Math.pow(2, p.stompCombo - 1));
            if (p.groundPound) {
              this.defeatEnemy(en, p, pts * 2);
              p.vy = 8.5;
              p.groundPound = false;
            } else {
              p.vy = 13.5;
              p.twirlUsed = false;
              if (en.type === 'koopa' && en.state === 'walk') {
                en.state = 'shell';
                en.vx = 0;
                en.h = 0.75;
                if (en.mesh.userData.upper) en.mesh.userData.upper.visible = false;
                this.score += pts;
                Audio.sfx.enemyPop(p.stompCombo);
                this.addPopup('SHELL!', en.x, en.y + 1.2, '#ffd13b');
              } else if (en.type === 'paratroopa') {
                this.defeatEnemy(en, p, pts);
              } else {
                en.state = 'squashed';
                en.squashTimer = 0.25;
                en.vx = 0;
                this.score += pts;
                Audio.sfx.enemyPop(p.stompCombo);
                this.spawnBurst3D(en.x, en.y + 0.4, 0, 0xffd13b, 7);
                this.addPopup(`+${pts}`, en.x, en.y + 1.2, '#ffd13b');
              }
            }
            if (p.stompCombo >= 5) {
              this.lives++;
              Audio.sfx.exfilReady();
              this.addPopup('COMBO 1-UP!', p.x, p.y + 2.2, '#3dff72');
            }
            break;
          } else {
            this.damagePlayer(p);
          }
        }
      }
    }

    // ===== MEGA BOSS CHECKPOINT AI & COMBAT =====
    damageBoss(boss, dmg, byPlayer) {
      if (boss.defeated || boss.invuln > 0) return;
      boss.hp = Math.max(0, boss.hp - dmg);
      boss.invuln = 0.45;
      this.triggerShake(0.22, 0.32);
      Audio.sfx.emp();
      this.spawnBurst3D(boss.x, boss.y + 1.8, 0, boss.color, 16);
      this.addPopup(dmg >= 2 ? `CRUSH! -${dmg}` : `HIT! -${dmg}`, boss.x, boss.y + 3.8, '#ffd13b');

      if (boss.hp <= 0) {
        boss.defeated = true;
        this.activeBoss = null;
        this.arenaLock = null;
        this.worldGroup.remove(boss.mesh);
        const bonus = 1500 * boss.stageNum;
        this.score += bonus;
        Audio.sfx.stageClear();
        this.spawnBurst3D(boss.x, boss.y + 2.0, 0, 0xffd13b, 24);
        this.spawnBurst3D(boss.x, boss.y + 2.5, 0, 0x3dff72, 18);
        this.showBanner(`${boss.name} DEFEATED!`, `+${bonus} BONUS — GRAB THE CHRISTMAS FLAGPOLE!`);
        // Clear lingering boss projectiles
        for (const bp of this.bossProjs) this.worldGroup.remove(bp.mesh);
        this.bossProjs = [];
      }
    }

    updateBoss(dt) {
      const b = this.activeBoss;
      if (!b || b.defeated) return;

      if (b.invuln > 0) b.invuln = Math.max(0, b.invuln - dt);

      // Periodic Rescue Power-Up '?' Block refresh so kids always have a shot at Fire Power!
      this.bossSupplyTimer -= dt;
      if (this.bossSupplyTimer <= 0 && b.supplyBlk && b.supplyBlk.used) {
        b.supplyBlk.used = false;
        b.supplyBlk.mesh.material = this.models.mat.qBlock;
        this.bossSupplyTimer = 11;
        this.spawnBurst3D(b.supplyBlk.x + 0.5, b.supplyBlk.y + 0.5, 0, 0xffd13b, 8);
      }

      const enraged = b.hp <= Math.ceil(b.maxHp * 0.45);
      const speedMult = (enraged ? 1.38 : 1.0) * (1 + (b.stageNum - 1) * 0.08);

      b.vy -= 30 * dt;
      b.x += b.vx * speedMult * dt;
      b.y += b.vy * dt;
      if (b.y <= 0) {
        if (b.vy < -10) this.triggerShake(0.14, 0.22);
        b.y = 0;
        b.vy = 0;
      }

      // Patrol cleanly inside arena bounds
      if (b.x < b.arenaStart + 3.2) { b.x = b.arenaStart + 3.2; b.vx = Math.abs(b.vx); }
      if (b.x > b.arenaEnd - 2.6) { b.x = b.arenaEnd - 2.6; b.vx = -Math.abs(b.vx); }

      // Boss Hop Attack!
      b.hopTimer -= dt * (enraged ? 1.35 : 1);
      if (b.hopTimer <= 0 && b.y <= 0.05) {
        b.vy = b.kind === 'krampusBowser' ? 14.5 : 11.5;
        b.hopTimer = 2.0 + Math.random() * 1.1;
        Audio.sfx.jump();
      }

      // Boss Projectile Barrage!
      b.attackTimer -= dt * (enraged ? 1.45 : 1);
      if (b.attackTimer <= 0) {
        b.attackTimer = Math.max(1.1, 2.3 - b.stageNum * 0.14);
        const target = this.players.find((p) => p.alive && !p.bubbled) || this.players[0];
        const dir = target && target.x < b.x ? -1 : 1;
        const projMesh = new THREE.Mesh(this.models.geo.enemyProj, b.kind === 'krampusBowser' ? this.models.mat.iceCyan : this.models.mat.glowOrange);
        projMesh.position.set(b.x + dir * 1.1, b.y + 1.8, 0);
        this.worldGroup.add(projMesh);
        this.bossProjs.push({
          x: b.x + dir * 1.1,
          y: b.y + 1.8,
          vx: dir * (7.2 + b.stageNum * 0.6),
          vy: b.kind === 'frostMechTree' ? 6.5 : 3.2,
          life: 4.0,
          mesh: projMesh,
        });
        Audio.sfx.toss();
      }

      b.mesh.position.set(b.x, b.y, 0);
      b.mesh.visible = !(b.invuln > 0 && Math.floor(this.tick / 3) % 2 === 0);

      // Update Boss Projectiles
      for (let i = this.bossProjs.length - 1; i >= 0; i--) {
        const bp = this.bossProjs[i];
        bp.life -= dt;
        bp.vy -= 18 * dt;
        bp.x += bp.vx * dt;
        bp.y += bp.vy * dt;
        if (bp.y <= 0.35) { bp.y = 0.35; bp.vy = 8.2; }
        bp.mesh.position.set(bp.x, bp.y, 0);
        bp.mesh.rotation.z += 9 * dt;

        let hit = bp.life <= 0;
        for (const p of this.players) {
          if (!p.alive || p.bubbled) continue;
          if (Math.abs(p.x - bp.x) < 0.72 && Math.abs(p.y + 0.8 - bp.y) < 0.9) {
            if (p.starTimer <= 0) this.damagePlayer(p);
            hit = true;
          }
        }
        if (hit) {
          this.worldGroup.remove(bp.mesh);
          this.bossProjs.splice(i, 1);
        }
      }

      // Player <-> Mega Boss Stomp or Hit!
      for (const p of this.players) {
        if (!p.alive || p.bubbled) continue;
        const ph = this.getPlayerHeight(p);
        if (!aabbOverlap(p.x - 0.38, p.y, 0.76, ph, b.x - b.w / 2, b.y, b.w, b.h)) continue;

        const isHeadStomp = p.vy < -0.5 && (p.y >= b.y + b.h * 0.55 || p.groundPound);
        if (p.starTimer > 0) {
          this.damageBoss(b, 2, p);
        } else if (isHeadStomp) {
          const dmg = p.groundPound ? 2 : 1;
          p.vy = 15.5;
          p.vx = (p.x < b.x ? -6.5 : 6.5);
          p.groundPound = false;
          this.damageBoss(b, dmg, p);
        } else {
          this.damagePlayer(p);
        }
      }
    }

    updateFlagpoles(dt) {
      for (const fp of this.flagpoles) {
        fp.topper.rotation.y += 2.5 * dt;
        if (fp.reached) {
          fp.flagY = Math.max(1.4, fp.flagY - 7.5 * dt);
          fp.flag.position.y = fp.flagY;
          continue;
        }
        for (const p of this.players) {
          if (!p.alive || p.bubbled) continue;
          if (Math.abs(p.x - fp.x) < 1.1 && p.y <= 9.6) {
            fp.reached = true;
            const bonus = clamp(Math.round((p.y / 8.0) * 800 + 200), 200, 1000);
            this.score += bonus;
            this.stage = fp.stageNum + 1;
            const nextBiome = BIOMES[(this.stage - 1) % BIOMES.length];
            this.applyBiomeTheme(this.stage, false);
            Audio.sfx.stageClear();
            Audio.startBgm(nextBiome.bgm);
            this.spawnBurst3D(fp.x, Math.max(2, p.y), 0, 0xffd13b, 22);
            this.spawnBurst3D(fp.x, 7.5, 0, 0x3dff72, 18);
            this.addPopup(`FLAGPOLE +${bonus}!`, fp.x, Math.max(3, p.y + 1.5), '#ffd13b');
            this.showBanner(`STAGE ${this.stage}-1`, `${nextBiome.name} — SPEED UP!`);
            // Heal / pop any bubbled P2 brother for the new stage!
            for (const pl of this.players) {
              if (pl.bubbled) {
                pl.bubbled = false;
                pl.alive = true;
                pl.x = fp.x - 1.5;
                pl.y = 2;
                pl.invuln = 2;
                pl.rig.bubbleMesh.visible = false;
              }
            }
            break;
          }
        }
      }
    }

    updateCoins(dt) {
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        if (c.taken) {
          this.worldGroup.remove(c.mesh);
          this.coins.splice(i, 1);
          continue;
        }
        c.mesh.rotation.y += 3.6 * dt;
        c.mesh.position.y = c.baseY + Math.sin(this.tick * 0.1 + c.x) * 0.14;
        for (const p of this.players) {
          if (!p.alive || p.bubbled) continue;
          if (Math.abs(p.x - c.x) < 0.9 && Math.abs(p.y + 0.8 - c.baseY) < 1.15) {
            c.taken = true;
            this.collectCoin(c.x, c.baseY, 100);
            this.spawnBurst3D(c.x, c.baseY, 0, 0xffd13b, 4);
            break;
          }
        }
      }
    }

    updateCamera(dt) {
      const living = this.players.filter((p) => p.alive && !p.bubbled);
      if (living.length === 0) return;

      const leadX = Math.max(...living.map((p) => p.x));
      const maxY = Math.max(...living.map((p) => p.y));

      // Co-op safety: if trailing brother lags > 12 units behind camera, gently bubble them forward!
      if (living.length === 2 && !this.arenaLock) {
        const lagger = living[0].x < living[1].x ? living[0] : living[1];
        if (lagger.x < this.camX - 11.4) {
          lagger.bubbled = true;
          lagger.bubbleTimer = 0;
        }
      }

      const targetX = this.arenaLock ? this.arenaLock.centerX : Math.max(this.camX, leadX + 2.8);
      const targetY = clamp(5.1 + Math.max(0, maxY - 3.5) * 0.55, 5.1, 8.8);
      this.camX += (targetX - this.camX) * Math.min(1, dt * 6.5);
      this.camY += (targetY - this.camY) * Math.min(1, dt * 4.5);

      let sx = 0, sy = 0;
      if (this.shakeTimer > 0) {
        sx = (Math.random() - 0.5) * this.shakeMag;
        sy = (Math.random() - 0.5) * this.shakeMag;
      }
      this.camera.position.set(this.camX + sx, this.camY + sy, this.arenaLock ? 18.8 : 16.6);
      this.camera.lookAt(this.camX, this.camY - 2.0, 0);

      // Keep sun shadow frustum centered right over the players!
      if (this.sunLight) {
        this.sunLight.position.set(this.camX + 10, 24, 16);
        this.sunLight.target.position.set(this.camX, 2, 0);
      }
    }

    pruneBehindCamera() {
      const cutoff = this.camX - 38;
      const pruneArr = (arr, xFn) => {
        for (let i = arr.length - 1; i >= 0; i--) {
          if (xFn(arr[i]) < cutoff) {
            if (arr[i].mesh) this.worldGroup.remove(arr[i].mesh);
            else if (arr[i].group) this.worldGroup.remove(arr[i].group);
            arr.splice(i, 1);
          }
        }
      };
      pruneArr(this.solids, (s) => s.x + s.w);
      pruneArr(this.blocks, (b) => b.x + 1);
      pruneArr(this.movingPlats, (m) => m.baseX + m.w);
      pruneArr(this.springs, (sp) => sp.x + 1);
      pruneArr(this.coins, (c) => c.x);
      pruneArr(this.enemies, (e) => e.x);
      pruneArr(this.flagpoles, (f) => f.x);
      pruneArr(this.scenery, (sc) => sc.x);
    }

    spawnBurst3D(x, y, z, colorHex, count = 8) {
      if (this.qualityMode === 'fast' && this.particles3D.length > 24) return;
      let pMat = this.particleMats[colorHex];
      if (!pMat) {
        pMat = new THREE.MeshBasicMaterial({ color: colorHex });
        this.particleMats[colorHex] = pMat;
      }
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(this.partGeo, pMat);
        mesh.position.set(x, y, z);
        this.worldGroup.add(mesh);
        this.particles3D.push({
          mesh,
          vx: (Math.random() - 0.5) * 9,
          vy: 2 + Math.random() * 6.5,
          vz: (Math.random() - 0.5) * 6,
          life: 0.3 + Math.random() * 0.28,
        });
      }
    }

    updateParticles3D(dt) {
      for (let i = this.particles3D.length - 1; i >= 0; i--) {
        const pt = this.particles3D[i];
        pt.life -= dt;
        pt.vy -= 22 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.scale.setScalar(Math.max(0.05, pt.life * 2.2));
        if (pt.life <= 0) {
          this.worldGroup.remove(pt.mesh);
          this.particles3D.splice(i, 1);
        }
      }
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }
    addPopup(text, wx, wy, color = '#ffd13b') {
      this.popups.push({ text, x: wx, y: wy, color, life: 0.95 });
    }

    // ===== RENDER 3D SCENE + CRISP MODERN VECTOR HUD =====
    render() {
      this.renderer.render(this.scene, this.camera);
      this.renderHUD();
    }

    renderHUD() {
      const ctx = this.hctx;
      if (!ctx) return;
      ctx.clearRect(0, 0, HUD_W, HUD_H);
      ctx.textBaseline = 'middle';

      if (this.state === 'title') {
        this.renderTitleOverlay(ctx);
        return;
      }

      // Glossy Translucent NSMB Top HUD Bar!
      ctx.fillStyle = 'rgba(8, 15, 32, 0.74)';
      roundRect(ctx, 18, 14, HUD_W - 36, 62, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 209, 59, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Left: Lives + Power-Up Badge
      ctx.textAlign = 'left';
      ctx.font = '900 26px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ff4d5a';
      ctx.fillText(`♥ x${this.lives}`, 42, 46);

      const p1 = this.players[0];
      const pwrLbl = p1 && p1.starTimer > 0
        ? `STAR ${Math.ceil(p1.starTimer)}s`
        : p1 && p1.power >= 2 ? 'FIRE SANTA' : p1 && p1.power === 1 ? 'BIG SANTA' : 'SMALL';
      const pwrCol = p1 && p1.starTimer > 0 ? '#ffd13b' : p1 && p1.power >= 2 ? '#ff9f43' : p1 && p1.power === 1 ? '#3dff72' : '#9cb2db';
      ctx.fillStyle = 'rgba(20, 32, 62, 0.85)';
      roundRect(ctx, 152, 26, 174, 38, 10); ctx.fill();
      ctx.strokeStyle = pwrCol; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = pwrCol; ctx.textAlign = 'center';
      ctx.fillText(pwrLbl, 239, 46);

      // Center: Stage / Biome + Cookies + Distance
      ctx.font = '800 25px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b';
      ctx.fillText(`★ ${String(this.coinsCount).padStart(2, '0')}`, 420, 46);

      ctx.fillStyle = '#6be6ff';
      ctx.fillText(`WORLD ${this.stage}-1`, 610, 46);

      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#b9d6ff';
      ctx.fillText(BIOMES[(this.stage - 1) % BIOMES.length].name, 885, 46);

      // Right: Score
      ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(padScore(this.score), HUD_W - 38, 46);

      // Active Mega Boss HP Bar!
      if (this.activeBoss && !this.activeBoss.defeated) {
        const b = this.activeBoss;
        const bw = 560, bx = (HUD_W - bw) / 2, by = 92;
        ctx.fillStyle = 'rgba(12, 18, 36, 0.86)';
        roundRect(ctx, bx - 14, by - 10, bw + 28, 60, 14); ctx.fill();
        ctx.strokeStyle = '#ff4d5a'; ctx.lineWidth = 3; ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = '900 21px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#ffd13b';
        ctx.fillText(`${b.name}  (${b.hp}/${b.maxHp} HP)`, HUD_W / 2, by + 6);
        ctx.fillStyle = '#251a2e';
        roundRect(ctx, bx, by + 22, bw, 18, 8); ctx.fill();
        const frac = clamp(b.hp / b.maxHp, 0, 1);
        ctx.fillStyle = frac < 0.45 ? '#ff384c' : '#ff9f43';
        if (frac > 0) { roundRect(ctx, bx, by + 22, Math.max(14, bw * frac), 18, 8); ctx.fill(); }
      }

      // Stage / Boss Announcement Banner!
      if (this.bannerTimer > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(this.bannerTimer * 1.4, 0, 1);
        ctx.fillStyle = 'rgba(8, 16, 36, 0.82)';
        roundRect(ctx, 320, 175, 800, 108, 20); ctx.fill();
        ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 3; ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = '900 42px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#ffd13b';
        ctx.fillText(this.bannerTitle, HUD_W / 2, 214);
        ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#d6ecff';
        ctx.fillText(this.bannerSub, HUD_W / 2, 256);
        ctx.restore();
      }

      // World-projected Floating Popups!
      ctx.font = '900 28px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const pop of this.popups) {
        const sx = HUD_W / 2 + (pop.x - this.camX) * 62;
        const sy = HUD_H * 0.64 - (pop.y - (this.camY - 2.0)) * 62;
        if (sx < 40 || sx > HUD_W - 40) continue;
        ctx.save();
        ctx.globalAlpha = clamp(pop.life * 1.4, 0, 1);
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8, 14, 30, 0.85)';
        ctx.strokeText(pop.text, sx, sy);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, sx, sy);
        ctx.restore();
      }

      if (this.state === 'paused') this.renderPauseOverlay(ctx);
      else if (this.state === 'gameOver') this.renderGameOverOverlay(ctx);
    }

    renderTitleOverlay(ctx) {
      ctx.fillStyle = 'rgba(7, 14, 32, 0.46)';
      ctx.fillRect(0, 0, HUD_W, HUD_H);

      ctx.textAlign = 'center';
      ctx.font = '900 84px "Segoe UI", "Trebuchet MS", system-ui, sans-serif';
      ctx.lineWidth = 10; ctx.strokeStyle = '#471014';
      ctx.strokeText('SUPER SANTA BROS.', HUD_W / 2, 130);
      ctx.fillStyle = '#ffd13b';
      ctx.fillText('SUPER SANTA BROS.', HUD_W / 2, 130);

      ctx.font = '800 27px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#6be6ff';
      ctx.fillText('2.5D WEBGL HOLIDAY PLATFORMER — STOMP, FIREBALL, SHELL-KICK & MEGA BOSSES!', HUD_W / 2, 198);

      // Feature Badges
      [['? GIFT BLOCKS', '#ffd13b'], ['FIRE SANTA', '#ff9f43'], ['GROUND POUND', '#6be6ff'], ['MEGA BOSSES', '#ff4d5a']].forEach(([lbl, col], i) => {
        const bx = 256 + i * 238;
        ctx.fillStyle = 'rgba(10, 20, 44, 0.84)';
        roundRect(ctx, bx, 250, 214, 46, 12); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
        ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = col; ctx.fillText(lbl, bx + 107, 274);
      });

      const drawPill = (x, y, w, label, active) => {
        ctx.fillStyle = active ? '#d92128' : 'rgba(18, 30, 58, 0.88)';
        roundRect(ctx, x, y, w, 56, 14); ctx.fill();
        ctx.strokeStyle = active ? '#ffd13b' : '#4a6496'; ctx.lineWidth = 3; ctx.stroke();
        ctx.font = '800 25px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = active ? '#ffd13b' : '#bfd0f0';
        ctx.fillText(label, x + w / 2, y + 29);
      };
      drawPill(360, 360, 340, '1P SANTA [1]', this.numPlayers === 1);
      drawPill(740, 360, 340, '2P + ELF BRO [2]', this.numPlayers === 2);

      ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#e4f0ff';
      ctx.fillText(
        this.gamepadActive
          ? 'STICK / D-PAD: Run   •   A: Jump   •   DOWN in Air: Ground Pound   •   X / B: Fireball & Sprint'
          : 'A / D: Run   •   W / Space: Jump   •   S in Air: Ground Pound   •   F / Shift: Fireball & Sprint',
        HUD_W / 2, 474
      );

      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#168535';
      roundRect(ctx, 450, 545, 540, 74, 18); ctx.fill();
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.gamepadActive ? 'PRESS A OR START TO JUMP IN' : 'CLICK OR PRESS ENTER TO PLAY', HUD_W / 2, 583);

      ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b';
      ctx.fillText(`HI-SCORE ${padScore(this.highScore)}   •   BEST WORLD ${this.bestStage}-1`, HUD_W / 2, 682);
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#9cb2db';
      ctx.fillText(this.gamepadActive ? 'Y: 1P/2P   •   B: Advent Calendar' : 'P2 Drop-In Anytime [K]   •   ESC: Advent Calendar', HUD_W / 2, 728);
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 26, 0.78)';
      ctx.fillRect(0, 0, HUD_W, HUD_H);
      ctx.fillStyle = '#111c36';
      roundRect(ctx, 340, 180, 760, 430, 22); ctx.fill();
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 4; ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b'; ctx.fillText('PAUSED', HUD_W / 2, 255);
      ctx.font = '700 23px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#cde6ff';
      ctx.fillText('Ground Pound (DOWN in mid-air) deals 2X Damage to Mega Bosses!', HUD_W / 2, 330);
      ctx.fillText('Stomp Nutcracker Koopas into Shells & kick them through enemies!', HUD_W / 2, 372);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.gamepadActive ? '[A / START] Resume   •   [X] Restart   •   [B] Title' : '[P / Space] Resume   •   [R] Restart   •   [T] Title', HUD_W / 2, 468);
      ctx.fillStyle = '#ffd13b';
      ctx.fillText(this.gamepadActive ? `[LB] Music   •   [RB] Graphics: ${this.knitMode}` : `[M] Mute   •   [B] Music   •   [N] Graphics: ${this.knitMode}`, HUD_W / 2, 535);
    }

    renderGameOverOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.82)';
      ctx.fillRect(0, 0, HUD_W, HUD_H);
      ctx.fillStyle = '#111a33';
      roundRect(ctx, 320, 140, 800, 520, 24); ctx.fill();
      ctx.strokeStyle = '#ff4d5a'; ctx.lineWidth = 4; ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '900 68px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ff4d5a'; ctx.fillText('GAME OVER!', HUD_W / 2, 230);
      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b'; ctx.fillText(`REACHED WORLD ${this.stage}-1   •   ${this.distance} m`, HUD_W / 2, 314);
      ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff'; ctx.fillText(`SCORE ${padScore(this.score)}   •   HI ${padScore(this.highScore)}`, HUD_W / 2, 400);
      if (this.newHighScore) {
        ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#3dff72'; ctx.fillText('NEW HI-SCORE!', HUD_W / 2, 462);
      }
      ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#ffffff';
      ctx.fillText(this.gamepadActive ? '[A / START] PLAY AGAIN' : '[ENTER / CLICK] PLAY AGAIN', HUD_W / 2, 540);
      ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#9cb2db';
      ctx.fillText(this.gamepadActive ? '[B] Title Screen' : '[T] Title Screen', HUD_W / 2, 608);
    }
  }

  global.SuperSantaBrosGame = SuperSantaBrosGame;
})(window);
