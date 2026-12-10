(function (global) {
  'use strict';

  const THREE = global.THREE;
  const Models = global.SleighSurfers3DModels;
  const Audio = global.XmasAudio;
  const Storage = global.XmasStorage;
  const Input = global.XmasInput;

  const GAME_ID = 'sleigh-surfers-3d';
  const HUD_W = 1440;
  const HUD_H = 810;

  // 3D World Metrics (Santa surfs at z = 0 facing -Z toward the snowy horizon!)
  const LANE_SPACING = 3.0;
  const TRAIN_LEN = 14.4;
  const TRAIN_ROOF_Y = 2.72;
  const RAMP_LEN = 5.4;
  const JETPACK_Y = 7.4;
  const SPAWN_Z = -118;
  const DESPAWN_Z = 18;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const padScore = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  class SleighSurfers3DGame {
    constructor(canvas, shell) {
      this.canvas = canvas;
      this.shell = shell || null;
      this.canvas.width = HUD_W;
      this.canvas.height = HUD_H;

      // Crisp 2D Vector HUD / Menu Overlay layered right over the 3D WebGL canvas!
      this.hudCanvas = document.createElement('canvas');
      this.hudCanvas.width = HUD_W;
      this.hudCanvas.height = HUD_H;
      this.hudCanvas.className = 'hud-overlay-3d';
      if (canvas.parentElement) {
        canvas.parentElement.style.position = 'relative';
        canvas.parentElement.appendChild(this.hudCanvas);
      }
      this.hctx = this.hudCanvas.getContext('2d');

      this.qualityMode = 'high'; // 'high' | 'med' | 'fast' (wired to shell GFX button!)
      this.knitMode = 'HIGH';

      this.input = Input.create({
        onKeyDown: (code) => this.onKeyJustPressed(code),
        onGamepadChange: (active, count) => {
          if (active && this.state === 'title' && count === 1) this.numPlayers = 1;
          this.notifyUI();
        },
        onTouchAction: (name) => {
          if ((this.state === 'title' || this.state === 'gameOver') && (name === 'jump' || name === 'shield')) {
            Audio.sfx.confirm(); this.startRun();
          }
        },
      });

      // Mobile Subway Surfers Swipe + Double-Tap directly on canvas!
      this.swipeStart = null;
      this.lastTapTs = 0;
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') e.preventDefault();
        Audio.unlock();
        const rect = this.canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * HUD_W;
        const ly = ((e.clientY - rect.top) / rect.height) * HUD_H;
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
        const lx = ((e.clientX - rect.left) / rect.width) * HUD_W;
        const ly = ((e.clientY - rect.top) / rect.height) * HUD_H;
        const dx = lx - this.swipeStart.x, dy = ly - this.swipeStart.y;
        if (Math.hypot(dx, dy) > 48 && this.players[0]) {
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
      this.bestDist = Storage.getJSON('sleigh_surfers_3d_best_dist', 0) || 0;
      this.newHighScore = false;

      this.speed = 18.5;
      this.distance = 0;
      this.score = 0;
      this.cookies = 0;
      this.doubleTimer = 0;
      this.yetiClose = 0.72;

      this.players = [];
      this.obstacles = [];
      this.coins = [];
      this.powerups = [];
      this.scenery = [];
      this.particles3D = [];
      this.popups = [];
      this.nextWaveZ = -48;
      this.waveCount = 0;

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
      if (this.yeti && this.yeti.group) this.yeti.group.visible = false;
      this.seedDemoScene();
      Audio.sfx.select();
      this.notifyUI();
    }

    // ===== THREE.JS 3D SCENE SETUP =====
    initThreeScene() {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x101d3b);
      this.scene.fog = new THREE.Fog(0x15254a, 38, 128);

      this.camera = new THREE.PerspectiveCamera(54, HUD_W / HUD_H, 0.2, 180);
      this.camera.position.set(0, 5.1, 9.2);
      this.camera.lookAt(0, 1.5, -16);

      try {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
        this.renderer.setSize(HUD_W, HUD_H, false);
        this.renderer.setPixelRatio(1);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputEncoding = THREE.sRGBEncoding;
      } catch (_) {
        // Headless Node verification fallback when no GPU WebGL context exists
        this.renderer = { render() {}, shadowMap: { enabled: false } };
      }

      this.models = Models.create(THREE);

      // Rich Festive Winter Lighting (Cool Sky + Warm Golden Sun/Moon Rim + Real Shadows!)
      const hemi = new THREE.HemisphereLight(0xb2dcff, 0x2b3e68, 0.95);
      this.scene.add(hemi);

      const dir = new THREE.DirectionalLight(0xfff1d0, 1.15);
      dir.position.set(16, 28, 14);
      dir.castShadow = true;
      dir.shadow.mapSize.width = 1024;
      dir.shadow.mapSize.height = 1024;
      dir.shadow.camera.near = 4;
      dir.shadow.camera.far = 90;
      dir.shadow.camera.left = -22;
      dir.shadow.camera.right = 22;
      dir.shadow.camera.top = 30;
      dir.shadow.camera.bottom = -20;
      this.scene.add(dir);
      this.sunLight = dir;

      // Glowing Moon + Starry Sky + Alpine Mountain Silhouette in the distance!
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xfff0b3, fog: false })
      );
      moon.position.set(24, 30, -110);
      this.scene.add(moon);

      // Northern Lights Aurora ribbon floating over the mountains!
      const auroraGeo = new THREE.PlaneGeometry(140, 16, 16, 1);
      this.auroraMesh = new THREE.Mesh(
        auroraGeo,
        new THREE.MeshBasicMaterial({ color: 0x3dff9a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, fog: false })
      );
      this.auroraMesh.position.set(0, 26, -115);
      this.scene.add(this.auroraMesh);

      // Distant Snow-Capped Mountains
      const mtnMat = new THREE.MeshStandardMaterial({ color: 0x1d315c, roughness: 0.9, fog: true });
      const peakMat = new THREE.MeshStandardMaterial({ color: 0xdcf0ff, roughness: 0.8, fog: true });
      [[-42, 26, -108], [-18, 22, -114], [12, 28, -110], [38, 24, -106], [0, 20, -118]].forEach(([mx, mh, mz]) => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(mh * 0.85, mh, 6), mtnMat);
        m.position.set(mx, mh * 0.45, mz);
        this.scene.add(m);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(mh * 0.36, mh * 0.4, 6), peakMat);
        cap.position.set(mx, mh * 0.72, mz);
        this.scene.add(cap);
      });

      // Wide Snow Valley Ground Flanks
      const valley = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 180),
        new THREE.MeshStandardMaterial({ color: 0x9ec5e6, roughness: 0.85 })
      );
      valley.rotation.x = -Math.PI / 2;
      valley.position.set(0, -0.08, -60);
      valley.receiveShadow = true;
      this.scene.add(valley);

      // Main 3-Lane Packed Snow Railway Track (Scrolling seamless texture!)
      this.trackMat = new THREE.MeshStandardMaterial({ map: this.models.tex.trackTex, roughness: 0.62 });
      const track = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 160), this.trackMat);
      track.rotation.x = -Math.PI / 2;
      track.position.set(0, 0, -60);
      track.receiveShadow = true;
      this.scene.add(track);

      // Candy-Cane Outer Track Curbs!
      [-4.95, 4.95].forEach((cx) => {
        const curbMat = new THREE.MeshStandardMaterial({ map: this.models.tex.candyTex.clone(), roughness: 0.4 });
        curbMat.map.wrapS = curbMat.map.wrapT = THREE.RepeatWrapping;
        curbMat.map.repeat.set(1, 32);
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 160), curbMat);
        curb.position.set(cx, 0.16, -60);
        curb.receiveShadow = true;
        this.scene.add(curb);
        if (!this.curbMats) this.curbMats = [];
        this.curbMats.push(curbMat);
      });

      // 3D Falling Snowflakes (THREE.Points)
      const snowCount = 260;
      const snowPos = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i++) {
        snowPos[i * 3] = (Math.random() - 0.5) * 42;
        snowPos[i * 3 + 1] = Math.random() * 18;
        snowPos[i * 3 + 2] = 10 - Math.random() * 75;
      }
      const snowGeo = new THREE.BufferGeometry();
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
      this.snowPoints = new THREE.Points(
        snowGeo,
        new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.8 })
      );
      this.scene.add(this.snowPoints);

      // Dynamic World Containers
      this.worldGroup = new THREE.Group();
      this.scene.add(this.worldGroup);

      // Chasing 3D Yeti!
      this.yeti = this.models.createYeti();
      this.yeti.group.visible = false;
      this.scene.add(this.yeti.group);

      // Populate Flanking 3D Pine Forest, Cozy Cabins & Candy Lampposts!
      for (let z = -120; z <= 14; z += 9.5) {
        [-1, 1].forEach((side, sIdx) => {
          const idx = Math.abs(Math.round(z)) + sIdx;
          const kind = idx % 5 === 0 ? 'cabin' : idx % 3 === 0 ? 'lamp' : 'pine';
          const mesh = kind === 'cabin'
            ? this.models.createCabin()
            : kind === 'lamp'
              ? this.models.createLamppost()
              : this.models.createPine(idx % 2 === 0);
          const distX = kind === 'lamp' ? 6.0 : kind === 'cabin' ? 9.6 : 7.4 + ((idx * 17) % 10) * 0.45;
          mesh.position.set(side * distX, 0, z + sIdx * 4.2);
          if (kind === 'cabin') mesh.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          this.scene.add(mesh);
          this.scenery.push(mesh);
        });
      }

      // Reusable 3D particle geometry + cached color materials (zero runtime allocations!)
      this.partGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
      this.particleMats = Object.create(null);
    }

    seedDemoScene() {
      this.clearDynamicWorld();
      const demo = this.makePlayer(0);
      demo.lane = 0; demo.laneX = 0;
      this.players = [demo];
    }

    clearDynamicWorld() {
      while (this.worldGroup.children.length > 0) {
        this.worldGroup.remove(this.worldGroup.children[0]);
      }
      this.players = [];
      this.obstacles = [];
      this.coins = [];
      this.powerups = [];
      this.particles3D = [];
      this.popups = [];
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
      const rig = this.models.createSleighRider(idx === 1);
      rig.root.position.set(startLane * LANE_SPACING, 0, 0);
      this.worldGroup.add(rig.root);
      return {
        index: idx,
        isElf: idx === 1,
        label: idx === 0 ? 'P1' : 'P2',
        badgeColor: idx === 0 ? '#ff4d5a' : '#4da6ff',
        rig,
        lane: startLane,
        prevLane: startLane,
        laneX: startLane,
        tilt: 0,
        elev: 0,
        vy: 0,
        onSurface: true,
        jumpBuffer: 0,
        duckTimer: 0,
        invuln: 2.0,
        hearts: 3,
        maxHearts: 3,
        alive: true,
        shieldCharges: 3,
        shieldTimer: 0,
        magnetTimer: 0,
        bootsTimer: 0,
        jetpackTimer: 0,
        animTime: 0,
      };
    }

    startRun() {
      this.clearDynamicWorld();
      this.state = 'playing';
      this.speed = 18.5;
      this.distance = 0;
      this.score = 0;
      this.cookies = 0;
      this.doubleTimer = 0;
      this.newHighScore = false;
      this.yetiClose = 0.55;
      this.waveCount = 0;
      this.nextWaveZ = -58;

      this.players = [this.makePlayer(0)];
      if (this.numPlayers === 2) this.players.push(this.makePlayer(1));

      // Starter inviting cookie trail right down the center lane!
      for (let i = 0; i < 6; i++) this.addCoin(0, -18 - i * 3.4, 0.9);
      while (this.nextWaveZ > SPAWN_Z - 30) this.spawnWave();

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
      this.spawnBurst3D(p2.laneX * LANE_SPACING, 1.2, 0, 0x4da6ff, 14);
      this.addPopup('P2 ELF JOINED!', '#6be6ff');
      Audio.sfx.confirm();
    }

    addCoin(lane, z, elev, sky = false) {
      const mesh = this.models.createCoin();
      mesh.position.set(lane * LANE_SPACING, elev, z);
      this.worldGroup.add(mesh);
      this.coins.push({ lane, laneX: lane, z, elev, sky, mesh, taken: false });
    }

    addPowerup(type, lane, z, elev = 1.2) {
      const mesh = this.models.createPowerup(type);
      mesh.position.set(lane * LANE_SPACING, elev, z);
      this.worldGroup.add(mesh);
      this.powerups.push({ type, lane, z, elev, mesh, taken: false });
    }

    addObstacle(type, lane, z, opts = {}) {
      let mesh, len, height;
      if (type === 'train') {
        const col = opts.color || (Math.random() < 0.34 ? 'green' : Math.random() < 0.5 ? 'blue' : 'red');
        mesh = this.models.createTrain(col, !!opts.moving);
        len = TRAIN_LEN; height = TRAIN_ROOF_Y;
      } else if (type === 'ramp') {
        mesh = this.models.createRamp();
        len = RAMP_LEN; height = TRAIN_ROOF_Y;
      } else if (type === 'hurdle') {
        mesh = this.models.createHurdle();
        len = 1.6; height = 1.45;
      } else if (type === 'arch') {
        mesh = this.models.createArch();
        len = 1.6; height = 3.2;
      } else {
        mesh = this.models.createSnowman();
        len = 2.0; height = 2.9;
      }
      mesh.position.set(lane * LANE_SPACING, 0, z);
      this.worldGroup.add(mesh);
      const ob = { type, lane, z, len, height, moving: !!opts.moving, mesh, smashed: false };
      this.obstacles.push(ob);
      return ob;
    }

    spawnWave() {
      this.waveCount++;
      const z = this.nextWaveZ;
      const lanes = [-1, 0, 1];
      const safeLane = lanes[Math.floor(Math.random() * 3)];
      const otherLanes = lanes.filter((l) => l !== safeLane);
      const warmup = this.waveCount <= 3 || this.distance < 160;
      const allowMoving = this.distance > 340;
      const roll = Math.random();

      if (warmup) {
        // Friendly, legible warmup waves with wide-open sightlines & inviting ramps!
        if (this.waveCount % 2 === 1) {
          this.addObstacle('train', otherLanes[0], z, { moving: false });
          this.addObstacle('ramp', otherLanes[0], z + TRAIN_LEN / 2 + RAMP_LEN / 2);
          for (let c = 0; c < 5; c++) this.addCoin(otherLanes[0], z + 5 - c * 2.8, TRAIN_ROOF_Y + 0.9);
          for (let c = 0; c < 5; c++) this.addCoin(safeLane, z + 6 - c * 3.0, 0.9);
          this.nextWaveZ -= 38;
        } else {
          this.addObstacle(this.waveCount === 2 ? 'hurdle' : 'arch', otherLanes[0], z);
          for (let c = 0; c < 5; c++) this.addCoin(safeLane, z + 5 - c * 2.8, 0.9);
          this.nextWaveZ -= 32;
        }
      } else if (roll < 0.36) {
        // Express Train + Yellow Ramp combo!
        const tLane = otherLanes[0];
        const hasRamp = Math.random() < 0.8;
        const moving = !hasRamp && allowMoving && Math.random() < 0.38;
        this.addObstacle('train', tLane, z, { moving });
        if (hasRamp) {
          this.addObstacle('ramp', tLane, z + TRAIN_LEN / 2 + RAMP_LEN / 2);
          for (let c = 0; c < 5; c++) this.addCoin(tLane, z + 5 - c * 2.8, TRAIN_ROOF_Y + 0.9);
        }
        const sLane = otherLanes[1];
        this.addObstacle(Math.random() < 0.5 ? 'hurdle' : 'arch', sLane, z + 2);
        for (let c = 0; c < 5; c++) this.addCoin(safeLane, z + 6 - c * 3.0, 0.9);
        this.nextWaveZ -= 37;
      } else if (roll < 0.66) {
        // Jump Hurdles & Duck Garland Arches (always keeps a clear lane early!)
        otherLanes.forEach((ln, i) => {
          this.addObstacle((i + this.waveCount) % 2 === 0 ? 'arch' : 'hurdle', ln, z - i * 4);
        });
        if (this.distance > 280 && Math.random() < 0.45) {
          this.addObstacle('hurdle', safeLane, z);
          [-5.5, -2.7, 0, 2.7, 5.5].forEach((dz, i) => {
            this.addCoin(safeLane, z + dz, [1.0, 2.2, 3.0, 2.2, 1.0][i]);
          });
        } else {
          for (let c = 0; c < 5; c++) this.addCoin(safeLane, z + 5 - c * 2.8, 0.9);
        }
        this.nextWaveZ -= 31;
      } else if (roll < 0.86) {
        // Double Train Canyon (always has a glowing ramp + open weave lane!)
        otherLanes.forEach((ln, idx) => {
          const hasRamp = idx === 0;
          this.addObstacle('train', ln, z, { moving: !hasRamp && allowMoving && Math.random() < 0.35 });
          if (hasRamp) {
            this.addObstacle('ramp', ln, z + TRAIN_LEN / 2 + RAMP_LEN / 2);
            for (let c = 0; c < 5; c++) this.addCoin(ln, z + 5 - c * 2.8, TRAIN_ROOF_Y + 0.9);
          }
        });
        for (let c = 0; c < 5; c++) this.addCoin(safeLane, z + 6 - c * 3.0, 0.9);
        this.nextWaveZ -= 39;
      } else {
        // Snowman Slalom (wide open weave lane!)
        this.addObstacle('snowman', otherLanes[0], z + 3);
        if (this.distance > 320) this.addObstacle('arch', safeLane, z);
        this.addObstacle('snowman', otherLanes[1], z - 4);
        for (let c = 0; c < 5; c++) this.addCoin(safeLane, z + 5 - c * 2.8, 0.9);
        this.nextWaveZ -= 32;
      }

      if (this.waveCount % 2 === 0) {
        const needsHeal = this.players.some((p) => p.alive && p.hearts < p.maxHearts);
        const types = needsHeal
          ? ['heal', 'magnet', 'jetpack', 'boots', 'double', 'shield']
          : ['magnet', 'jetpack', 'boots', 'double', 'shield'];
        this.addPowerup(types[Math.floor(Math.random() * types.length)], safeLane, z - 12, 1.2);
      }
    }

    shiftLane(p, dir) {
      const next = clamp(p.lane + dir, -1, 1);
      if (next !== p.lane) {
        p.prevLane = p.lane;
        p.lane = next;
        p.tilt = dir * 1.0;
        Audio.sfx.select();
        this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 0.3, 0.4, 0xffffff, 5);
      }
    }

    triggerJump(p) {
      p.jumpBuffer = 0.16;
    }

    triggerDuckOrSlam(p) {
      if (p.jetpackTimer > 0) return;
      if (!p.onSurface && p.elev > 0.35) {
        p.vy = -34;
        p.duckTimer = 0.65;
        Audio.sfx.toss();
      } else {
        p.duckTimer = 0.82;
        Audio.sfx.hide();
      }
    }

    activateSleighShield(p) {
      if (!p.alive || p.shieldTimer > 0 || p.shieldCharges <= 0) return;
      p.shieldCharges--;
      p.shieldTimer = 10.0;
      Audio.sfx.unlock();
      this.input.rumble(p.index, 95, 0.45, 0.4);
      this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 1.0, 0, 0x6be6ff, 14);
      this.addPopup('MAGIC SLEIGH SHIELD!', '#6be6ff');
    }

    getSurfaceHeightUnder(laneX, prevElev) {
      let floorY = 0;
      for (const ob of this.obstacles) {
        if (ob.smashed || Math.abs(ob.lane - laneX) > 0.48) continue;
        const half = ob.len / 2;
        if (ob.type === 'ramp' && 0 >= ob.z - half - 0.5 && 0 <= ob.z + half + 0.5) {
          // Bottom of ramp is at ob.z + half; top of ramp (meeting train roof) is at ob.z - half
          const frac = clamp((ob.z + half) / Math.max(0.1, ob.len), 0, 1);
          floorY = Math.max(floorY, frac * TRAIN_ROOF_Y);
        } else if (ob.type === 'train' && 0 >= ob.z - half - 0.6 && 0 <= ob.z + half + 0.6) {
          if (prevElev >= TRAIN_ROOF_Y - 0.85) floorY = Math.max(floorY, TRAIN_ROOF_Y);
        }
      }
      return floorY;
    }

    updateRecords() {
      if (Storage.setHighScore(GAME_ID, Math.floor(this.score))) {
        this.highScore = Math.floor(this.score);
        this.newHighScore = true;
      }
      if (Math.floor(this.distance) > this.bestDist) {
        this.bestDist = Math.floor(this.distance);
        Storage.setJSON('sleigh_surfers_3d_best_dist', this.bestDist);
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
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

      // Gentle 3D snowfall + subtle aurora shimmer
      if (this.snowPoints && this.snowPoints.visible) {
        const arr = this.snowPoints.geometry.attributes.position.array;
        const windZ = this.state === 'playing' ? this.speed * 0.45 : 8;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] -= 3.2 * dt;
          arr[i + 2] += windZ * dt;
          if (arr[i + 1] < 0) arr[i + 1] = 17;
          if (arr[i + 2] > 12) arr[i + 2] = -65;
        }
        this.snowPoints.geometry.attributes.position.needsUpdate = true;
      }
      if (this.auroraMesh) {
        this.auroraMesh.position.x = Math.sin(this.tick * 0.015) * 8;
      }

      if (this.state === 'title') {
        // Live 3D demo cruise behind Santa on Title Screen!
        this.scrollWorldDecor(14 * dt);
        if (this.players[0]) {
          this.players[0].animTime += dt;
          this.players[0].rig.hatPivot.rotation.x = Math.sin(this.tick * 0.14) * 0.14;
          this.players[0].rig.bodyPivot.position.y = Math.sin(this.tick * 0.12) * 0.06;
        }
        this.camera.position.set(Math.sin(this.tick * 0.012) * 2.2, 4.6, 8.2);
        this.camera.lookAt(0, 1.4, -12);
        return;
      }

      if (this.state !== 'playing') return;

      if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - dt);
      const anyJetpack = this.players.some((p) => p.alive && p.jetpackTimer > 0);
      const baseSpd = Math.min(40, 18.5 + this.distance * 0.011);
      this.speed = baseSpd * (anyJetpack ? 1.48 : 1);

      const dz = this.speed * dt;
      this.distance += dz * 0.72;
      this.score += dz * 1.2 * (this.doubleTimer > 0 ? 2 : 1);
      this.yetiClose = Math.max(0.06, this.yetiClose - dt * 0.075);
      this.updateRecords();

      this.scrollWorldDecor(dz);

      // Advance wave spawner, obstacles, coins & powerups
      this.nextWaveZ += dz;
      while (this.nextWaveZ > SPAWN_Z - 30) this.spawnWave();

      for (const ob of this.obstacles) {
        ob.z += dz + (ob.moving ? 8.5 * dt : 0);
        ob.mesh.position.z = ob.z;
      }
      for (const c of this.coins) {
        c.z += dz;
        c.mesh.position.set(c.laneX * LANE_SPACING, c.elev + Math.sin(this.tick * 0.12 + c.z) * 0.12, c.z);
        c.mesh.rotation.y += 3.8 * dt;
      }
      for (const pk of this.powerups) {
        pk.z += dz;
        pk.mesh.position.set(pk.lane * LANE_SPACING, pk.elev + Math.sin(this.tick * 0.14 + pk.z) * 0.2, pk.z);
        pk.mesh.rotation.y += 2.6 * dt;
      }

      // Rainbow Sky Cookie Trails during Jetpack Flight!
      if (anyJetpack && this.tick % 5 === 0) {
        const ln = [-1, 0, 1][Math.floor(this.tick / 14) % 3];
        this.addCoin(ln, -64, JETPACK_Y + 0.6, true);
      }

      for (const p of this.players) this.updatePlayer(p, dt);

      // Prune passed / collected meshes cleanly from Three.js scene
      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const ob = this.obstacles[i];
        if (ob.smashed || ob.z - ob.len / 2 > DESPAWN_Z) {
          this.worldGroup.remove(ob.mesh);
          this.obstacles.splice(i, 1);
        }
      }
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        if (c.taken || c.z > DESPAWN_Z) {
          this.worldGroup.remove(c.mesh);
          this.coins.splice(i, 1);
        }
      }
      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const pk = this.powerups[i];
        if (pk.taken || pk.z > DESPAWN_Z) {
          this.worldGroup.remove(pk.mesh);
          this.powerups.splice(i, 1);
        }
      }

      this.updateParticles3D(dt);
      this.updateYetiAndCamera(dt);

      for (let i = this.popups.length - 1; i >= 0; i--) {
        this.popups[i].life -= dt;
        this.popups[i].y -= 72 * dt;
        if (this.popups[i].life <= 0) this.popups.splice(i, 1);
      }

      if (this.players.every((p) => !p.alive)) {
        this.state = 'gameOver';
        Audio.stopBgm();
        Audio.sfx.gameOver();
        this.notifyUI();
      }
    }

    scrollWorldDecor(dz) {
      // Seamless scrolling railway snow texture & candy-cane curbs!
      this.trackMat.map.offset.y += dz * 0.088;
      if (this.curbMats) {
        for (const cm of this.curbMats) cm.map.offset.y += dz * 0.2;
      }
      for (const mesh of this.scenery) {
        mesh.position.z += dz;
        if (mesh.position.z > 16) mesh.position.z -= 136;
      }
    }

    updatePlayer(p, dt) {
      if (!p.alive) {
        p.rig.root.visible = false;
        return;
      }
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

      p.laneX += (p.lane - p.laneX) * Math.min(1, dt * 20);
      p.tilt *= Math.pow(0.008, dt);
      if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

      if (p.jetpackTimer > 0) {
        p.elev += (JETPACK_Y - p.elev) * Math.min(1, dt * 7);
        p.vy = 0;
        p.onSurface = false;
        p.duckTimer = 0;
        p.invuln = Math.max(p.invuln, 0.35);
        if (this.tick % 2 === 0) {
          this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 0.4, 0.7, 0xff9b26, 2);
        }
      } else {
        if (p.jumpBuffer > 0 && p.onSurface) {
          p.vy = p.bootsTimer > 0 ? 21.0 : 16.4;
          p.onSurface = false;
          p.jumpBuffer = 0;
          p.duckTimer = 0;
          if (p.bootsTimer > 0) Audio.sfx.doubleJump();
          else Audio.sfx.jump();
          this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 0.2, 0.4, p.bootsTimer > 0 ? 0x3dff72 : 0xffffff, 7);
        }

        const prevElev = p.elev;
        p.vy -= 38 * dt;
        p.elev += p.vy * dt;

        const nextSurface = this.getSurfaceHeightUnder(p.laneX, Math.max(prevElev, p.elev));
        if (p.elev <= nextSurface) {
          p.elev = nextSurface;
          if (p.vy < 0) p.vy = 0;
          p.onSurface = true;
        } else {
          p.onSurface = false;
        }

        if (p.onSurface && this.tick % 4 === 0) {
          this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 0.15, 0.9, p.shieldTimer > 0 ? 0x6be6ff : 0xeef7ff, 1);
        }
      }

      // Animate 3D Sleigh & Santa Rig!
      const rig = p.rig;
      rig.root.visible = !(p.invuln > 0 && p.jetpackTimer <= 0 && Math.floor(this.tick / 4) % 2 === 0);
      rig.root.position.set(p.laneX * LANE_SPACING, p.elev, 0);
      rig.bodyPivot.rotation.z = -p.tilt * 0.28;
      rig.bodyPivot.rotation.x = p.jetpackTimer > 0 ? -0.14 : clamp(p.vy * 0.022, -0.22, 0.28);
      rig.rider.scale.y = p.duckTimer > 0 ? 0.56 : 1.0;
      rig.hatPivot.rotation.x = Math.sin(p.animTime * 12) * 0.16;
      rig.jetpackGroup.visible = p.jetpackTimer > 0;
      rig.bootsGlow.visible = p.bootsTimer > 0;
      const shVis = p.shieldTimer > 0 && (p.shieldTimer > 2 || Math.floor(this.tick / 4) % 2 === 0);
      rig.shieldMesh.visible = shVis;
      rig.shieldRing.visible = shVis;
      if (shVis) rig.shieldRing.rotation.z += 4 * dt;

      // Collect Spinning 3D Golden Cookies!
      const mult = this.doubleTimer > 0 ? 2 : 1;
      for (const c of this.coins) {
        if (c.taken) continue;
        if (p.magnetTimer > 0 && c.z > -24 && c.z < 3) {
          c.laneX += (p.laneX - c.laneX) * Math.min(1, dt * 14);
          c.elev += (p.elev + 0.9 - c.elev) * Math.min(1, dt * 14);
        }
        if (Math.abs(c.z) < 2.2 && Math.abs(c.laneX - p.laneX) < 0.48 && Math.abs(c.elev - (p.elev + 1.0)) < 1.8) {
          c.taken = true;
          this.cookies++;
          this.score += 25 * mult;
          if (this.cookies % 20 === 0) {
            p.shieldCharges = Math.min(5, p.shieldCharges + 1);
            this.addPopup('+1 MAGIC SLEIGH!', '#6be6ff');
          }
          Audio.sfx.select();
          this.spawnBurst3D(c.laneX * LANE_SPACING, c.elev, c.z, 0xffd13b, 4);
        }
      }

      // Collect Power-Ups!
      for (const pk of this.powerups) {
        if (pk.taken) continue;
        if (Math.abs(pk.z) < 2.4 && Math.abs(pk.lane - p.laneX) < 0.5 && Math.abs(pk.elev - (p.elev + 1.0)) < 2.3) {
          pk.taken = true;
          this.applyPowerup(p, pk.type);
        }
      }

      // 3D Obstacle Collisions (forgiving Subway Surfers hitboxes + train side-scrape bounce!)
      if (p.jetpackTimer > 0) return;
      for (const ob of this.obstacles) {
        if (ob.smashed || ob.type === 'ramp') continue;
        if (Math.abs(ob.lane - p.laneX) > 0.34) continue;
        const half = ob.len / 2;
        if (0 < ob.z - half - 0.45 || 0 > ob.z + half + 0.45) continue;

        let hit = false;
        if (ob.type === 'hurdle') {
          if (p.elev < ob.height - 0.45) hit = true;
        } else if (ob.type === 'arch') {
          if (p.duckTimer <= 0 && p.elev < 2.85) hit = true;
        } else if (ob.type === 'snowman') {
          if (p.elev < ob.height - 0.5) hit = true;
        } else if (ob.type === 'train') {
          if (p.elev < TRAIN_ROOF_Y - 0.65) {
            // Classic Subway Surfers forgiveness: switching sideways into the SIDE of a train bounces you back without losing a heart!
            const sideSwipe = p.prevLane !== ob.lane && 0 < ob.z + half - 1.1 && 0 > ob.z - half + 0.6;
            if (sideSwipe && p.shieldTimer <= 0) {
              p.lane = p.prevLane;
              p.tilt = (p.lane - ob.lane) * 1.1;
              p.invuln = Math.max(p.invuln, 0.65);
              this.yetiClose = Math.min(0.95, this.yetiClose + 0.3);
              Audio.sfx.ballBounce();
              this.triggerShake(0.14, 0.22);
              this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 1.0, 0, 0xffe46b, 8);
              this.addPopup('SIDE SCRAPE!', '#ffd13b');
              break;
            }
            hit = true;
          }
        }

        if (hit) {
          if (p.shieldTimer > 0) {
            ob.smashed = true;
            p.shieldTimer = 0;
            p.invuln = 1.6;
            this.yetiClose = 0.06;
            this.score += 200;
            Audio.sfx.emp();
            this.triggerShake(0.24, 0.38);
            this.input.rumble(p.index, 130, 0.65, 0.55);
            this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 1.2, 0, 0x6be6ff, 18);
            this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 1.2, 0, 0xffd13b, 12);
            this.addPopup('SLEIGH SMASH! +200', '#6be6ff');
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
      this.input.rumble(p.index, 70, 0.4, 0.35);
      const x = p.laneX * LANE_SPACING;
      if (type === 'magnet') {
        this.players.forEach((pl) => { if (pl.alive) pl.magnetTimer = 8.5; });
        this.spawnBurst3D(x, p.elev + 1, 0, 0xff4d5a, 14);
        this.addPopup('CANDY MAGNET!', '#ff4d5a');
      } else if (type === 'jetpack') {
        this.players.forEach((pl) => { if (pl.alive) pl.jetpackTimer = 6.5; });
        Audio.sfx.unlock();
        this.spawnBurst3D(x, p.elev + 1, 0, 0xff9b26, 18);
        this.addPopup('SLEIGH JETPACK!', '#ffd13b');
      } else if (type === 'boots') {
        p.bootsTimer = 9.5;
        this.spawnBurst3D(x, p.elev + 1, 0, 0x3dff72, 14);
        this.addPopup('SUPER SPRING BOOTS!', '#3dff72');
      } else if (type === 'double') {
        this.doubleTimer = 10.0;
        this.spawnBurst3D(x, p.elev + 1, 0, 0xffd13b, 14);
        this.addPopup('2X SCORE STAR!', '#ffd13b');
      } else if (type === 'heal') {
        this.players.forEach((pl) => {
          if (pl.alive) pl.hearts = Math.min(pl.maxHearts, pl.hearts + 1);
        });
        Audio.sfx.exfilReady();
        this.spawnBurst3D(x, p.elev + 1, 0, 0xff4d5a, 16);
        this.addPopup('HOT COCOA +1 ♥!', '#ff4d5a');
      } else {
        p.shieldCharges = Math.min(5, p.shieldCharges + 1);
        this.activateSleighShield(p);
      }
    }

    hurtPlayer(p) {
      if (p.invuln > 0 || !p.alive) return;
      p.hearts--;
      p.invuln = 2.3;
      this.yetiClose = Math.min(1, this.yetiClose + 0.55);
      Audio.sfx.hurt();
      this.triggerShake(0.24, 0.36);
      this.input.rumble(p.index, 140, 0.7, 0.65);
      this.spawnBurst3D(p.laneX * LANE_SPACING, p.elev + 1, 0, 0xff4d5a, 16);
      if (p.hearts <= 0) {
        p.alive = false;
        this.addPopup('WIPED OUT!', '#ff4d5a');
      } else {
        this.addPopup('YETI GAINING!', '#ff5c6c');
      }
    }

    updateYetiAndCamera(dt) {
      const living = this.players.filter((p) => p.alive);
      if (living.length === 0) return;

      const avgX = living.reduce((s, p) => s + p.laneX * LANE_SPACING, 0) / living.length;
      const maxElev = Math.max(...living.map((p) => p.elev));
      const anyJetpack = living.some((p) => p.jetpackTimer > 0);

      // Chasing 3D Yeti lumbers right behind Santa when yetiClose > 0.2!
      const showYeti = this.yetiClose > 0.22 && !anyJetpack;
      this.yeti.group.visible = showYeti;
      if (showYeti) {
        const yz = 2.6 + (1 - this.yetiClose) * 4.5;
        this.yeti.group.position.set(living[0].laneX * LANE_SPACING, Math.abs(Math.sin(this.tick * 0.28)) * 0.35, yz);
        this.yeti.armL.rotation.x = Math.sin(this.tick * 0.28) * 0.85;
        this.yeti.armR.rotation.x = -Math.sin(this.tick * 0.28) * 0.85;
      }

      // Dynamic smooth 3D Chase Camera!
      const targetCamX = avgX * 0.45;
      const targetCamY = 4.9 + maxElev * 0.78;
      const targetCamZ = anyJetpack ? 11.4 : 9.0;
      const targetFov = anyJetpack ? 64 : 54;

      this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 7);
      this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 6);
      this.camera.position.z += (targetCamZ - this.camera.position.z) * Math.min(1, dt * 5);
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
        this.camera.updateProjectionMatrix();
      }
      if (this.shakeTimer > 0) {
        this.camera.position.x += (Math.random() - 0.5) * this.shakeMag;
        this.camera.position.y += (Math.random() - 0.5) * this.shakeMag;
      }
      this.camera.lookAt(avgX * 0.35, 1.5 + maxElev * 0.65, -16);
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
          vy: 2 + Math.random() * 6,
          vz: (Math.random() - 0.5) * 8,
          life: 0.32 + Math.random() * 0.25,
        });
      }
    }

    updateParticles3D(dt) {
      for (let i = this.particles3D.length - 1; i >= 0; i--) {
        const pt = this.particles3D[i];
        pt.life -= dt;
        pt.vy -= 18 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.scale.setScalar(Math.max(0.05, pt.life * 2.4));
        if (pt.life <= 0) {
          this.worldGroup.remove(pt.mesh);
          this.particles3D.splice(i, 1);
        }
      }
    }

    triggerShake(dur, mag) { this.shakeTimer = Math.max(this.shakeTimer, dur); this.shakeMag = Math.max(this.shakeMag, mag); }
    addPopup(text, color = '#ffd13b') {
      this.popups.push({ text, color, y: 230, life: 1.05 });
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

      // Sleek Translucent Top HUD Bar
      ctx.fillStyle = 'rgba(8, 15, 32, 0.72)';
      roundRect(ctx, 18, 14, HUD_W - 36, 62, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(107, 230, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const p1 = this.players[0];
      if (p1) {
        // Crisp vector hearts
        for (let h = 0; h < p1.maxHearts; h++) {
          this.drawHeart(ctx, 48 + h * 36, 45, 13, h < p1.hearts ? '#ff4d5a' : '#2d3b5c');
        }
        // Magic Sleigh Shield charge badge
        ctx.fillStyle = p1.shieldTimer > 0 ? 'rgba(61, 255, 114, 0.22)' : 'rgba(107, 230, 255, 0.16)';
        roundRect(ctx, 168, 26, 154, 38, 10);
        ctx.fill();
        ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = p1.shieldTimer > 0 ? '#3dff72' : '#6be6ff';
        ctx.fillText(`SLEIGH x${p1.shieldCharges}`, 184, 46);
      }

      // Distance & Cookie Counters
      ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e6f5ff';
      ctx.fillText(`${Math.floor(this.distance)} m`, 450, 46);
      ctx.fillStyle = '#ffd13b';
      ctx.fillText(`★ ${this.cookies}`, 610, 46);

      // Active Power-Up Status Pills!
      const pills = [];
      if (p1 && p1.shieldTimer > 0) pills.push([`SHIELD ${Math.ceil(p1.shieldTimer)}s`, '#6be6ff']);
      if (p1 && p1.jetpackTimer > 0) pills.push([`JETPACK ${Math.ceil(p1.jetpackTimer)}s`, '#ff9f43']);
      if (p1 && p1.magnetTimer > 0) pills.push([`MAGNET ${Math.ceil(p1.magnetTimer)}s`, '#ff4d5a']);
      if (p1 && p1.bootsTimer > 0) pills.push([`BOOTS ${Math.ceil(p1.bootsTimer)}s`, '#3dff72']);
      if (this.doubleTimer > 0) pills.push([`2X SCORE ${Math.ceil(this.doubleTimer)}s`, '#ffd13b']);

      if (pills.length > 0) {
        let px = 710;
        ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
        pills.slice(0, 2).forEach(([txt, col]) => {
          ctx.fillStyle = 'rgba(15, 28, 56, 0.85)';
          roundRect(ctx, px, 27, 178, 36, 10);
          ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
          ctx.fillStyle = col; ctx.textAlign = 'center';
          ctx.fillText(txt, px + 89, 46);
          px += 188;
        });
      } else {
        ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#8fa8d4';
        ctx.textAlign = 'center';
        ctx.fillText(this.gamepadActive ? 'Press X for Magic Sleigh Shield' : 'Press F / Shift for Magic Sleigh Shield', 865, 46);
      }

      // P2 Hearts & Total Score on Right
      const p2 = this.players[1];
      if (p2) {
        ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#4da6ff'; ctx.textAlign = 'right';
        ctx.fillText('P2', 1126, 46);
        for (let h = 0; h < p2.maxHearts; h++) {
          this.drawHeart(ctx, 1152 + h * 30, 45, 11, h < p2.hearts ? '#4da6ff' : '#2d3b5c');
        }
      }
      ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = this.doubleTimer > 0 ? '#ffd13b' : '#ffffff';
      ctx.fillText(padScore(this.score), HUD_W - 38, 46);

      // Floating Action Popups
      ctx.font = '900 38px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const pop of this.popups) {
        ctx.save();
        ctx.globalAlpha = clamp(pop.life * 1.4, 0, 1);
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(8, 14, 30, 0.85)';
        ctx.strokeText(pop.text, HUD_W / 2, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, HUD_W / 2, pop.y);
        ctx.restore();
      }

      if (this.state === 'paused') this.renderPauseOverlay(ctx);
      else if (this.state === 'gameOver') this.renderGameOverOverlay(ctx);
    }

    drawHeart(ctx, x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.85);
      ctx.bezierCurveTo(x - r * 1.3, y + r * 0.1, x - r * 1.2, y - r * 0.95, x, y - r * 0.3);
      ctx.bezierCurveTo(x + r * 1.2, y - r * 0.95, x + r * 1.3, y + r * 0.1, x, y + r * 0.85);
      ctx.fill();
    }

    renderTitleOverlay(ctx) {
      ctx.fillStyle = 'rgba(7, 14, 32, 0.52)';
      ctx.fillRect(0, 0, HUD_W, HUD_H);

      // Bold Glossy Modern 3D Title Banner
      ctx.textAlign = 'center';
      ctx.font = '900 84px "Segoe UI", "Trebuchet MS", system-ui, sans-serif';
      ctx.lineWidth = 10; ctx.strokeStyle = '#0d2247';
      ctx.strokeText('SLEIGH SURFERS 3D', HUD_W / 2, 130);
      ctx.fillStyle = '#6be6ff';
      ctx.fillText('SLEIGH SURFERS 3D', HUD_W / 2, 130);

      ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b';
      ctx.fillText('TRUE 3D SNOW EXPRESS RUNNER — SURF TRAINS, DODGE ARCHES & FLY!', HUD_W / 2, 198);

      // Feature Badges
      [['MAGNET', '#ff4d5a'], ['JETPACK', '#ff9f43'], ['SUPER BOOTS', '#3dff72'], ['MAGIC SLEIGH', '#6be6ff']].forEach(([lbl, col], i) => {
        const bx = 286 + i * 224;
        ctx.fillStyle = 'rgba(10, 20, 44, 0.82)';
        roundRect(ctx, bx, 250, 200, 46, 12); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
        ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = col; ctx.fillText(lbl, bx + 100, 274);
      });

      // 1P / 2P Toggle Pills
      const drawPill = (x, y, w, label, active) => {
        ctx.fillStyle = active ? '#d92128' : 'rgba(18, 30, 58, 0.85)';
        roundRect(ctx, x, y, w, 56, 14); ctx.fill();
        ctx.strokeStyle = active ? '#ffd13b' : '#4a6496'; ctx.lineWidth = 3; ctx.stroke();
        ctx.font = '800 25px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = active ? '#ffd13b' : '#bfd0f0';
        ctx.fillText(label, x + w / 2, y + 29);
      };
      drawPill(360, 360, 340, '1P SANTA [1]', this.numPlayers === 1);
      drawPill(740, 360, 340, '2P + ELF CO-OP [2]', this.numPlayers === 2);

      ctx.font = '700 23px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#dbeaff';
      ctx.fillText(
        this.gamepadActive
          ? 'LEFT / RIGHT: Lane   •   A: Jump   •   B: Duck / Fast-Slam   •   X: Magic Sleigh'
          : 'A / D: Lane   •   W / Space: Jump   •   S: Duck / Fast-Slam   •   F: Magic Sleigh',
        HUD_W / 2, 474
      );

      // Pulsing Start Button
      const pulse = Math.floor(this.tick / 18) % 2 === 0;
      ctx.fillStyle = pulse ? '#1fa845' : '#168535';
      roundRect(ctx, 460, 545, 520, 74, 18); ctx.fill();
      ctx.strokeStyle = '#ffd13b'; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.gamepadActive ? 'PRESS A OR START TO SURF' : 'CLICK OR PRESS ENTER TO SURF', HUD_W / 2, 583);

      ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b';
      ctx.fillText(`HI-SCORE ${padScore(this.highScore)}   •   BEST ${this.bestDist} m`, HUD_W / 2, 682);
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#8fa8d4';
      ctx.fillText(this.gamepadActive ? 'Y: 1P/2P   •   B: Advent Calendar' : 'Swipe on Phone!   •   ESC: Advent Calendar', HUD_W / 2, 728);
    }

    renderPauseOverlay(ctx) {
      ctx.fillStyle = 'rgba(7, 12, 26, 0.78)';
      ctx.fillRect(0, 0, HUD_W, HUD_H);
      ctx.fillStyle = '#111c36';
      roundRect(ctx, 340, 180, 760, 430, 22); ctx.fill();
      ctx.strokeStyle = '#6be6ff'; ctx.lineWidth = 4; ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b'; ctx.fillText('PAUSED', HUD_W / 2, 255);
      ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#cde6ff';
      ctx.fillText('Press DOWN in mid-air to Fast-Slam onto snow or trains!', HUD_W / 2, 330);
      ctx.fillText('Hit Yellow Ramps to surf on top of North Pole Express Trains!', HUD_W / 2, 372);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.gamepadActive ? '[A / START] Resume   •   [X] Restart   •   [B] Title' : '[P / Space] Resume   •   [R] Restart   •   [T] Title', HUD_W / 2, 468);
      ctx.fillStyle = '#ffd13b';
      ctx.fillText(this.gamepadActive ? `[LB] Music   •   [RB] Graphics: ${this.knitMode}` : `[M] Mute   •   [B] Music   •   [N] Graphics: ${this.knitMode}`, HUD_W / 2, 535);
    }

    renderGameOverOverlay(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.8)';
      ctx.fillRect(0, 0, HUD_W, HUD_H);
      ctx.fillStyle = '#111a33';
      roundRect(ctx, 320, 140, 800, 520, 24); ctx.fill();
      ctx.strokeStyle = '#ff4d5a'; ctx.lineWidth = 4; ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '900 68px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ff4d5a'; ctx.fillText('SLEIGH CRASH!', HUD_W / 2, 230);
      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd13b'; ctx.fillText(`SURFED ${Math.floor(this.distance)} m   •   ${this.cookies} COOKIES`, HUD_W / 2, 314);
      ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff'; ctx.fillText(`SCORE ${padScore(this.score)}   •   HI ${padScore(this.highScore)}`, HUD_W / 2, 400);
      if (this.newHighScore) {
        ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#3dff72'; ctx.fillText('NEW HI-SCORE!', HUD_W / 2, 462);
      }
      ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = Math.floor(this.tick / 16) % 2 === 0 ? '#3dff72' : '#ffffff';
      ctx.fillText(this.gamepadActive ? '[A / START] SURF AGAIN' : '[ENTER / CLICK] SURF AGAIN', HUD_W / 2, 540);
      ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#9cb2db';
      ctx.fillText(this.gamepadActive ? '[B] Title Screen' : '[T] Title Screen', HUD_W / 2, 608);
    }
  }

  global.SleighSurfers3DGame = SleighSurfers3DGame;
})(window);
