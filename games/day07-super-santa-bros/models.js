(function (global) {
  'use strict';

  function makeTextures(THREE) {
    // 1) Classic '?' Gift Block texture (shiny gold block with bold white '?' & corner rivets!)
    const qc = document.createElement('canvas');
    qc.width = 128; qc.height = 128;
    const qctx = qc.getContext('2d');
    qctx.fillStyle = '#ffbf24'; qctx.fillRect(0, 0, 128, 128);
    qctx.strokeStyle = '#c46c0c'; qctx.lineWidth = 10;
    qctx.strokeRect(5, 5, 118, 118);
    qctx.strokeStyle = '#fff0a6'; qctx.lineWidth = 4;
    qctx.strokeRect(12, 12, 104, 104);
    // Corner gold bolts
    [[22, 22], [106, 22], [22, 106], [106, 106]].forEach(([bx, by]) => {
      qctx.fillStyle = '#9e4c06';
      qctx.beginPath(); qctx.arc(bx, by, 5, 0, Math.PI * 2); qctx.fill();
    });
    // Bold '?' symbol
    qctx.textAlign = 'center'; qctx.textBaseline = 'middle';
    qctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
    qctx.fillStyle = '#7a3304'; qctx.fillText('?', 68, 72);
    qctx.fillStyle = '#ffffff'; qctx.fillText('?', 64, 68);
    const qBlockTex = new THREE.CanvasTexture(qc);

    // 2) Used empty iron-gold block texture
    const uc = document.createElement('canvas');
    uc.width = 128; uc.height = 128;
    const uctx = uc.getContext('2d');
    uctx.fillStyle = '#8b684c'; uctx.fillRect(0, 0, 128, 128);
    uctx.strokeStyle = '#523926'; uctx.lineWidth = 10;
    uctx.strokeRect(5, 5, 118, 118);
    [[22, 22], [106, 22], [22, 106], [106, 106]].forEach(([bx, by]) => {
      uctx.fillStyle = '#3b2618';
      uctx.beginPath(); uctx.arc(bx, by, 5, 0, Math.PI * 2); uctx.fill();
    });
    const usedBlockTex = new THREE.CanvasTexture(uc);

    // 3) Breakable Festive Brick texture
    const bc = document.createElement('canvas');
    bc.width = 128; bc.height = 128;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#b84228'; bctx.fillRect(0, 0, 128, 128);
    bctx.fillStyle = '#e06643';
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      const off = (row % 2) * 32;
      for (let x = -32; x < 160; x += 64) {
        bctx.fillRect(x + off + 3, y + 3, 58, 26);
      }
    }
    bctx.fillStyle = '#f2f8ff';
    bctx.fillRect(0, 0, 128, 10);
    const brickTex = new THREE.CanvasTexture(bc);

    // 4) Ice Crystal Brick texture (Frost Cavern biome)
    const ic = document.createElement('canvas');
    ic.width = 128; ic.height = 128;
    const ictx = ic.getContext('2d');
    ictx.fillStyle = '#2c6ea8'; ictx.fillRect(0, 0, 128, 128);
    ictx.fillStyle = '#5ec4f2';
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      const off = (row % 2) * 32;
      for (let x = -32; x < 160; x += 64) {
        ictx.fillRect(x + off + 3, y + 3, 58, 26);
      }
    }
    ictx.fillStyle = '#ffffff';
    ictx.fillRect(0, 0, 128, 10);
    const iceBrickTex = new THREE.CanvasTexture(ic);

    // 5) Dark Fortress Brick texture (Krampus Forge biome)
    const fc = document.createElement('canvas');
    fc.width = 128; fc.height = 128;
    const fctx = fc.getContext('2d');
    fctx.fillStyle = '#2d2438'; fctx.fillRect(0, 0, 128, 128);
    fctx.fillStyle = '#4e3f61';
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      const off = (row % 2) * 32;
      for (let x = -32; x < 160; x += 64) {
        fctx.fillRect(x + off + 3, y + 3, 58, 26);
      }
    }
    fctx.fillStyle = '#ff6b35';
    fctx.fillRect(0, 0, 128, 6);
    const forgeBrickTex = new THREE.CanvasTexture(fc);

    // 6) Candy-Cane Diagonal Stripe texture
    const cc = document.createElement('canvas');
    cc.width = 128; cc.height = 128;
    const cctx = cc.getContext('2d');
    cctx.fillStyle = '#f8fbff'; cctx.fillRect(0, 0, 128, 128);
    cctx.fillStyle = '#e0242c';
    for (let i = -128; i < 256; i += 32) {
      cctx.beginPath();
      cctx.moveTo(i, 0); cctx.lineTo(i + 16, 0);
      cctx.lineTo(i + 144, 128); cctx.lineTo(i + 128, 128);
      cctx.closePath(); cctx.fill();
    }
    const candyTex = new THREE.CanvasTexture(cc);
    candyTex.wrapS = candyTex.wrapT = THREE.RepeatWrapping;

    // 7) Snowy Turf Ground Side Texture (rich earth + thick bright snow cap!)
    const gc = document.createElement('canvas');
    gc.width = 128; gc.height = 128;
    const gctx = gc.getContext('2d');
    gctx.fillStyle = '#754b2c'; gctx.fillRect(0, 0, 128, 128);
    gctx.fillStyle = '#5a361d';
    for (let i = 0; i < 18; i++) {
      gctx.fillRect((i * 29) % 116, 36 + (i * 19) % 80, 14, 10);
    }
    gctx.fillStyle = '#b9e2ff'; gctx.fillRect(0, 22, 128, 12);
    gctx.fillStyle = '#f7fbff'; gctx.fillRect(0, 0, 128, 26);
    // Scalloped snow overhang drips
    for (let x = 8; x < 128; x += 24) {
      gctx.beginPath(); gctx.arc(x, 26, 9, 0, Math.PI); gctx.fill();
    }
    const groundTex = new THREE.CanvasTexture(gc);
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;

    return { qBlockTex, usedBlockTex, brickTex, iceBrickTex, forgeBrickTex, candyTex, groundTex };
  }

  function createFactory(THREE) {
    const tex = makeTextures(THREE);
    const mat = {
      red: new THREE.MeshStandardMaterial({ color: 0xe0222b, roughness: 0.38, metalness: 0.08 }),
      darkRed: new THREE.MeshStandardMaterial({ color: 0x99121a, roughness: 0.48 }),
      green: new THREE.MeshStandardMaterial({ color: 0x22b84a, roughness: 0.42 }),
      darkGreen: new THREE.MeshStandardMaterial({ color: 0x137530, roughness: 0.55 }),
      pipeGreen: new THREE.MeshStandardMaterial({ color: 0x1fc24e, roughness: 0.28, metalness: 0.22 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xffcf33, roughness: 0.24, metalness: 0.65 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.48 }),
      snow: new THREE.MeshStandardMaterial({ color: 0xeef7ff, roughness: 0.68 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xfac89e, roughness: 0.55 }),
      black: new THREE.MeshStandardMaterial({ color: 0x1a202e, roughness: 0.5 }),
      brown: new THREE.MeshStandardMaterial({ color: 0x8a5228, roughness: 0.72 }),
      ginger: new THREE.MeshStandardMaterial({ color: 0xc27636, roughness: 0.62 }),
      blue: new THREE.MeshStandardMaterial({ color: 0x2c78e0, roughness: 0.38 }),
      purple: new THREE.MeshStandardMaterial({ color: 0x7b3fe4, roughness: 0.4 }),
      orange: new THREE.MeshStandardMaterial({ color: 0xff7b26, roughness: 0.36 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xb8c8de, roughness: 0.3, metalness: 0.65 }),
      iceCyan: new THREE.MeshStandardMaterial({ color: 0x6be6ff, emissive: 0x1b79a8, emissiveIntensity: 0.35, roughness: 0.2 }),
      glowGold: new THREE.MeshStandardMaterial({ color: 0xffe46b, emissive: 0xffb822, emissiveIntensity: 0.72, roughness: 0.2 }),
      glowRed: new THREE.MeshStandardMaterial({ color: 0xff4d5a, emissive: 0xd91c28, emissiveIntensity: 0.65, roughness: 0.22 }),
      glowGreen: new THREE.MeshStandardMaterial({ color: 0x3dff72, emissive: 0x19a846, emissiveIntensity: 0.55, roughness: 0.22 }),
      glowOrange: new THREE.MeshStandardMaterial({ color: 0xffa633, emissive: 0xff5a12, emissiveIntensity: 0.75, roughness: 0.2 }),
      qBlock: new THREE.MeshStandardMaterial({ map: tex.qBlockTex, roughness: 0.32, metalness: 0.12 }),
      usedBlock: new THREE.MeshStandardMaterial({ map: tex.usedBlockTex, roughness: 0.65 }),
      brick: new THREE.MeshStandardMaterial({ map: tex.brickTex, roughness: 0.65 }),
      iceBrick: new THREE.MeshStandardMaterial({ map: tex.iceBrickTex, roughness: 0.35 }),
      forgeBrick: new THREE.MeshStandardMaterial({ map: tex.forgeBrickTex, roughness: 0.65 }),
      candy: new THREE.MeshStandardMaterial({ map: tex.candyTex, roughness: 0.35 }),
      groundSide: new THREE.MeshStandardMaterial({ map: tex.groundTex, roughness: 0.75 }),
      bubble: new THREE.MeshStandardMaterial({ color: 0x9beeff, emissive: 0x35bfff, emissiveIntensity: 0.45, transparent: true, opacity: 0.34, roughness: 0.1 }),
      fireWhite: new THREE.MeshStandardMaterial({ color: 0xfff8f0, emissive: 0x552211, emissiveIntensity: 0.15, roughness: 0.32 }),
      fireRed: new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xaa1100, emissiveIntensity: 0.35, roughness: 0.3 }),
      starRainbow: new THREE.MeshStandardMaterial({ color: 0xffe64d, emissive: 0xffaa00, emissiveIntensity: 0.75, roughness: 0.18 }),
      cookie: new THREE.MeshStandardMaterial({ color: 0xffcf3b, emissive: 0x704606, emissiveIntensity: 0.28, roughness: 0.25, metalness: 0.5 }),
      chip: new THREE.MeshStandardMaterial({ color: 0x4f2711, roughness: 0.7 }),
    };

    // Cached shared geometries for zero-allocation runtime spawns!
    const geo = {
      box1: new THREE.BoxGeometry(1, 1, 1),
      coinDisc: new THREE.CylinderGeometry(0.32, 0.32, 0.11, 14),
      coinChip: new THREE.SphereGeometry(0.06, 6, 6),
      fireball: new THREE.SphereGeometry(0.24, 10, 10),
      fireRing: new THREE.TorusGeometry(0.26, 0.05, 6, 12),
      enemyProj: new THREE.SphereGeometry(0.32, 10, 10),
    };

    function shadowify(mesh, cast = true, receive = true) {
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      return mesh;
    }

    // ===== 1. 3D PLAYABLE SANTA (P1) & ELF BRO (P2) =====
    // Faces +X by default, pivots smoothly left/right!
    function createHero(isElf) {
      const root = new THREE.Group();
      const pivot = new THREE.Group();
      root.add(pivot);

      const suitMat = isElf ? mat.green : mat.red;
      const trimMat = isElf ? mat.red : mat.white;
      const baseSuitMat = suitMat;

      // Animated Legs / Boots
      const legL = new THREE.Group();
      legL.position.set(0, 0.42, 0.16);
      const bootL = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.24), mat.black));
      bootL.position.set(0.04, -0.22, 0);
      legL.add(bootL);
      pivot.add(legL);

      const legR = new THREE.Group();
      legR.position.set(0, 0.42, -0.16);
      const bootR = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.24), mat.black));
      bootR.position.set(0.04, -0.22, 0);
      legR.add(bootR);
      pivot.add(legR);

      // Plump Festive Torso (changes material for Fire Suit / Star Power!)
      const torsoMesh = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.34, isElf ? 0.44 : 0.34, 6, 12), suitMat));
      torsoMesh.position.set(0, 0.72, 0);
      pivot.add(torsoMesh);

      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 14), mat.black);
      belt.position.set(0, 0.62, 0);
      pivot.add(belt);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.18), mat.gold);
      buckle.position.set(0.33, 0.62, 0);
      pivot.add(buckle);

      // Animated Arms with White Mittens
      const armL = new THREE.Group();
      armL.position.set(0, 0.9, 0.38);
      const armMeshL = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 4, 8), suitMat));
      armMeshL.position.set(0, -0.14, 0);
      const mitL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), mat.white);
      mitL.position.set(0.02, -0.32, 0);
      armL.add(armMeshL, mitL);
      pivot.add(armL);

      const armR = new THREE.Group();
      armR.position.set(0, 0.9, -0.38);
      const armMeshR = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 4, 8), suitMat));
      armMeshR.position.set(0, -0.14, 0);
      const mitR = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), mat.white);
      mitR.position.set(0.02, -0.32, 0);
      armR.add(armMeshR, mitR);
      pivot.add(armR);

      // Expressive Head, Eyes, Nose, Fluffy Beard & Bouncing Hat!
      const headY = isElf ? 1.32 : 1.26;
      const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 12), mat.skin));
      head.position.set(0, headY, 0);
      pivot.add(head);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), mat.red);
      nose.position.set(0.29, headY - 0.02, 0);
      pivot.add(nose);

      [-0.1, 0.1].forEach((ez) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), mat.black);
        eye.position.set(0.25, headY + 0.06, ez);
        pivot.add(eye);
      });

      if (!isElf) {
        const beard = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), mat.white);
        beard.scale.set(0.85, 0.9, 1.05);
        beard.position.set(0.18, headY - 0.16, 0);
        pivot.add(beard);
      } else {
        // Pointy festive elf ears!
        [-0.31, 0.31].forEach((ez) => {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), mat.skin);
          ear.rotation.x = ez > 0 ? Math.PI / 2 : -Math.PI / 2;
          ear.position.set(-0.02, headY + 0.02, ez);
          pivot.add(ear);
        });
      }

      const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.075, 8, 16), trimMat);
      hatBrim.rotation.x = Math.PI / 2;
      hatBrim.position.set(0, headY + 0.21, 0);
      pivot.add(hatBrim);

      const hatPivot = new THREE.Group();
      hatPivot.position.set(0, headY + 0.23, 0);
      const hatCone = shadowify(new THREE.Mesh(new THREE.ConeGeometry(0.27, isElf ? 0.68 : 0.56, 12), suitMat));
      hatCone.position.set(-0.1, 0.26, 0);
      hatCone.rotation.z = 0.36;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), isElf ? mat.gold : mat.white);
      pom.position.set(-0.24, 0.52, 0);
      hatPivot.add(hatCone, pom);
      pivot.add(hatPivot);

      // Co-op NSMB Respawn Snow Bubble!
      const bubbleMesh = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 14), mat.bubble);
      bubbleMesh.position.set(0, 0.9, 0);
      bubbleMesh.visible = false;
      root.add(bubbleMesh);

      // Star Power Golden Halo Ring!
      const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.06, 8, 20), mat.glowGold);
      starRing.rotation.x = Math.PI / 2;
      starRing.position.set(0, 0.5, 0);
      starRing.visible = false;
      root.add(starRing);

      const suitMeshes = [torsoMesh, armMeshL, armMeshR, hatCone];

      return {
        root, pivot, legL, legR, armL, armR, hatPivot,
        bubbleMesh, starRing, suitMeshes, baseSuitMat,
      };
    }

    // ===== 2. 3D INTERACTIVE BLOCKS, GROUND, PIPES & PLATFORMS =====
    function createBlock(kind, biomeIdx) {
      let m = mat.brick;
      if (kind === 'question') m = mat.qBlock;
      else if (kind === 'used') m = mat.usedBlock;
      else if (kind === 'ice') m = mat.iceBrick;
      else if (kind === 'solid') m = biomeIdx === 3 ? mat.forgeBrick : biomeIdx === 2 ? mat.iceBrick : mat.candy;
      else if (kind === 'brick') m = biomeIdx === 3 ? mat.forgeBrick : biomeIdx === 2 ? mat.iceBrick : mat.brick;
      const mesh = shadowify(new THREE.Mesh(geo.box1, m));
      return mesh;
    }

    function createGroundSlab(width, height, biomeIdx) {
      const g = new THREE.Group();
      const topMat = biomeIdx === 3 ? mat.forgeBrick : biomeIdx === 2 ? mat.iceCyan : mat.snow;
      const bodyMat = biomeIdx === 3 ? mat.forgeBrick : biomeIdx === 2 ? mat.iceBrick : biomeIdx === 1 ? mat.ginger : mat.groundSide;
      const base = shadowify(new THREE.Mesh(new THREE.BoxGeometry(width, height, 2.2), bodyMat), false, true);
      base.position.set(0, -height / 2, 0);
      g.add(base);
      const snowCap = shadowify(new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.28, 2.32), topMat), false, true);
      snowCap.position.set(0, -0.1, 0);
      g.add(snowCap);
      return g;
    }

    function createPipe(height) {
      const g = new THREE.Group();
      const bodyH = Math.max(0.5, height - 0.55);
      const shaft = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, bodyH, 16), mat.pipeGreen));
      shaft.position.set(0, bodyH / 2, 0);
      g.add(shaft);
      const rim = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.56, 16), mat.pipeGreen));
      rim.position.set(0, height - 0.28, 0);
      g.add(rim);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.06, 14), mat.black);
      hole.position.set(0, height + 0.01, 0);
      g.add(hole);
      const snowLip = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.09, 6, 16), mat.snow);
      snowLip.rotation.x = Math.PI / 2;
      snowLip.position.set(0, height - 0.02, 0);
      g.add(snowLip);
      return g;
    }

    function createMovingPlatform(width) {
      const g = new THREE.Group();
      const deck = shadowify(new THREE.Mesh(new THREE.BoxGeometry(width, 0.42, 1.6), mat.candy));
      g.add(deck);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.14, 1.68), mat.gold);
      trim.position.y = 0.2;
      g.add(trim);
      return g;
    }

    function createSpringPad() {
      const g = new THREE.Group();
      const base = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.95), mat.red));
      base.position.y = 0.11; g.add(base);
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 10), mat.gold);
      coil.position.y = 0.38; g.add(coil);
      const cap = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.22, 1.02), mat.glowGreen));
      cap.position.y = 0.64; g.add(cap);
      return { group: g, cap };
    }

    // ===== 3. COINS, POWER-UPS & FIREBALLS =====
    function createCoin() {
      const g = new THREE.Group();
      const disc = new THREE.Mesh(geo.coinDisc, mat.cookie);
      disc.rotation.x = Math.PI / 2;
      g.add(disc);
      [[0.11, 0.1], [-0.12, 0.06], [0.02, -0.14]].forEach(([cx, cy]) => {
        const ch = new THREE.Mesh(geo.coinChip, mat.chip);
        ch.position.set(cx, cy, 0.06);
        g.add(ch);
      });
      return g;
    }

    function createPowerup(type) {
      const g = new THREE.Group();
      if (type === 'mushroom' || type === 'oneup') {
        const capMat = type === 'oneup' ? mat.glowGreen : mat.red;
        const stem = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.38, 12), mat.skin));
        stem.position.y = 0.19; g.add(stem);
        const cap = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), capMat));
        cap.position.y = 0.36; g.add(cap);
        [[0.26, 0.56, 0.16], [-0.26, 0.56, 0.16], [0, 0.72, 0.18]].forEach(([sx, sy, sz]) => {
          const spot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat.white);
          spot.position.set(sx, sy, sz); g.add(spot);
        });
      } else if (type === 'fire') {
        // Glowing Peppermint Fire Flower!
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.45, 8), mat.green);
        stem.position.y = 0.22; g.add(stem);
        const petal = shadowify(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.11, 8, 16), mat.glowRed));
        petal.position.y = 0.62; g.add(petal);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), mat.glowGold);
        core.position.y = 0.62; g.add(core);
      } else {
        // Super Christmas Star!
        const star = shadowify(new THREE.Mesh(new THREE.OctahedronGeometry(0.44), mat.glowGold));
        star.position.y = 0.52; g.add(star);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.05, 8, 18), mat.iceCyan);
        halo.position.y = 0.52; g.add(halo);
      }
      return g;
    }

    function createFireball() {
      const g = new THREE.Group();
      const core = new THREE.Mesh(geo.fireball, mat.glowOrange);
      const ring = new THREE.Mesh(geo.fireRing, mat.glowGold);
      g.add(core, ring);
      return g;
    }

    // ===== 4. FIVE CLASSIC HOLIDAY 3D ENEMIES =====
    function createEnemy(type) {
      const g = new THREE.Group();
      if (type === 'goomba') {
        // Waddling Gingerbread Goomba!
        const body = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), mat.ginger));
        body.scale.set(1.05, 0.95, 0.85);
        body.position.y = 0.52; g.add(body);
        const icing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.06, 6, 14), mat.white);
        icing.rotation.x = Math.PI / 2; icing.position.y = 0.82; g.add(icing);
        [-0.2, 0.2].forEach((fx) => {
          const foot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), mat.brown);
          foot.position.set(fx, 0.14, 0); g.add(foot);
        });
        [-0.14, 0.14].forEach((ez) => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), mat.black);
          eye.position.set(-0.36, 0.62, ez); g.add(eye);
        });
      } else if (type === 'koopa') {
        // Nutcracker Koopa (walks upright, retracts into spinning red/gold shell!)
        const shell = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), mat.red));
        shell.scale.set(0.95, 1.0, 0.9);
        shell.position.y = 0.48; g.add(shell);
        const trim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 6, 14), mat.gold);
        trim.rotation.x = Math.PI / 2; trim.position.y = 0.44; g.add(trim);
        const upper = new THREE.Group();
        const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), mat.skin));
        head.position.set(-0.22, 0.96, 0); upper.add(head);
        const hat = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.36, 10), mat.black));
        hat.position.set(-0.22, 1.24, 0); upper.add(hat);
        g.add(upper);
        g.userData.upper = upper;
      } else if (type === 'spiny') {
        // Spiky Frost Beetle (roast with fireballs or bowl with shells!)
        const dome = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), mat.iceCyan));
        dome.scale.set(1.1, 0.78, 0.95);
        dome.position.y = 0.38; g.add(dome);
        [[-0.25, 0.85, 0], [0, 0.95, 0], [0.25, 0.85, 0], [0, 0.82, 0.25], [0, 0.82, -0.25]].forEach(([sx, sy, sz]) => {
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), mat.white);
          sp.position.set(sx, sy, sz); g.add(sp);
        });
      } else if (type === 'paratroopa') {
        // Flying Ornament Paratroopa!
        const orb = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), mat.glowRed));
        orb.position.y = 0.5; g.add(orb);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.16, 8), mat.gold);
        cap.position.y = 0.96; g.add(cap);
        const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.65), mat.white);
        wingL.position.set(0.08, 0.65, 0.52); g.add(wingL);
        const wingR = wingL.clone(); wingR.position.z = -0.52; g.add(wingR);
        g.userData.wingL = wingL; g.userData.wingR = wingR;
      } else if (type === 'piranha') {
        // Chimney Frost Piranha Plant!
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.9, 8), mat.green);
        stem.position.y = 0.45; g.add(stem);
        const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), mat.red));
        head.position.y = 1.05; g.add(head);
        const lip = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 6, 12), mat.white);
        lip.rotation.x = Math.PI / 2; lip.position.y = 1.38; g.add(lip);
      }
      return g;
    }

    // ===== 5. FOUR ESCALATING 3D MEGA BOSSES! =====
    function createBoss(kind) {
      const g = new THREE.Group();
      if (kind === 'gingerKing') {
        // Giant Crowned King Gingerbread!
        const body = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.0, 1.15), mat.ginger));
        body.position.y = 1.35; g.add(body);
        const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.78, 14, 12), mat.ginger));
        head.position.y = 2.85; g.add(head);
        const crown = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.52, 0.48, 8), mat.glowGold));
        crown.position.y = 3.68; g.add(crown);
        [-0.3, 0.3].forEach((bx) => {
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mat.glowRed);
          btn.position.set(-0.88, 1.55 + bx, bx * 0.8); g.add(btn);
        });
      } else if (kind === 'nutcrackerGeneral') {
        // Giant Armored Nutcracker General!
        const torso = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 2.1, 14), mat.red));
        torso.position.y = 1.4; g.add(torso);
        const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.28, 14), mat.gold);
        belt.position.y = 1.25; g.add(belt);
        const head = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), mat.skin));
        head.position.y = 2.9; g.add(head);
        const shako = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.95, 12), mat.black));
        shako.position.y = 3.85; g.add(shako);
        const plume = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), mat.glowGold);
        plume.position.y = 4.4; g.add(plume);
      } else if (kind === 'krampusBowser') {
        // Abominable Snow Bowser / Krampus King!
        const shell = shadowify(new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 12), mat.purple));
        shell.position.set(0.25, 1.55, 0); g.add(shell);
        const belly = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.82, 0.95, 6, 12), mat.iceCyan));
        belly.position.set(-0.2, 1.5, 0); g.add(belly);
        const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 12), mat.darkRed));
        head.position.set(-0.55, 2.75, 0); g.add(head);
        [-0.45, 0.45].forEach((hz) => {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 8), mat.gold);
          horn.rotation.z = 0.45; horn.position.set(-0.45, 3.45, hz); g.add(horn);
        });
      } else {
        // Mega Frost Mech-Tree!
        const trunk = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, 1.1, 10), mat.steel));
        trunk.position.y = 0.55; g.add(trunk);
        [[1.45, 1.6, 1.65], [1.15, 1.4, 2.65], [0.8, 1.2, 3.55]].forEach(([r, h, y], i) => {
          const tier = shadowify(new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), i % 2 === 0 ? mat.darkGreen : mat.green));
          tier.position.y = y; g.add(tier);
        });
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.48), mat.glowGold);
        star.position.y = 4.4; g.add(star);
      }
      return g;
    }

    // ===== 6. GIANT CHRISTMAS TREE FLAGPOLE GOAL! =====
    function createFlagpole() {
      const g = new THREE.Group();
      const base = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 1.4), mat.gold));
      base.position.y = 0.4; g.add(base);
      const pole = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 8.8, 10), mat.candy));
      pole.position.y = 4.8; g.add(pole);
      const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), mat.glowGold);
      topper.position.y = 9.4; g.add(topper);
      const flag = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.14), mat.glowRed));
      flag.position.set(-0.8, 8.2, 0);
      g.add(flag);
      return { group: g, flag, topper };
    }

    // ===== 7. PARALLAX 3D WINTER SCENERY =====
    function createPine(lit) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.3, 8), mat.brown);
      trunk.position.y = 0.65; g.add(trunk);
      [[1.5, 2.2, 2.0], [1.15, 1.85, 3.2], [0.78, 1.45, 4.2]].forEach(([r, h, y], i) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), i % 2 === 0 ? mat.darkGreen : mat.green);
        cone.position.y = y; g.add(cone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, h * 0.42, 8), mat.snow);
        cap.position.y = y + h * 0.3; g.add(cap);
      });
      if (lit) {
        const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), mat.glowGold);
        topper.position.y = 5.1; g.add(topper);
      }
      return g;
    }

    function createCloud() {
      const g = new THREE.Group();
      [[0, 0, 1.05], [-0.95, -0.15, 0.78], [0.95, -0.15, 0.78]].forEach(([x, y, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat.white);
        puff.position.set(x, y, 0); g.add(puff);
      });
      return g;
    }

    function createSnowHill(radius, height, biomeIdx) {
      const m = biomeIdx === 3 ? mat.forgeBrick : biomeIdx === 2 ? mat.blue : biomeIdx === 1 ? mat.purple : mat.green;
      const g = new THREE.Group();
      const hill = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 10), m);
      hill.position.y = height * 0.5; g.add(hill);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.45, height * 0.42, 10), mat.snow);
      cap.position.y = height * 0.79; g.add(cap);
      return g;
    }

    return {
      tex, mat, geo,
      createHero,
      createBlock,
      createGroundSlab,
      createPipe,
      createMovingPlatform,
      createSpringPad,
      createCoin,
      createPowerup,
      createFireball,
      createEnemy,
      createBoss,
      createFlagpole,
      createPine,
      createCloud,
      createSnowHill,
    };
  }

  global.SuperSanta3DModels = { create: createFactory };
})(window);
