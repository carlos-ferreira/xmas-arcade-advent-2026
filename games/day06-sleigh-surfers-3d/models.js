(function (global) {
  'use strict';

  function makeTextures(THREE) {
    // 1) Candy-cane diagonal stripe texture
    const cc = document.createElement('canvas');
    cc.width = 128; cc.height = 128;
    const cctx = cc.getContext('2d');
    cctx.fillStyle = '#f7f8fc'; cctx.fillRect(0, 0, 128, 128);
    cctx.fillStyle = '#e0242c';
    for (let i = -128; i < 256; i += 32) {
      cctx.beginPath();
      cctx.moveTo(i, 0); cctx.lineTo(i + 16, 0);
      cctx.lineTo(i + 144, 128); cctx.lineTo(i + 128, 128);
      cctx.closePath(); cctx.fill();
    }
    const candyTex = new THREE.CanvasTexture(cc);
    candyTex.wrapS = candyTex.wrapT = THREE.RepeatWrapping;

    // 2) Packed snow 3-lane track + wooden ties + steel rails texture (seamless scrolling!)
    const tc = document.createElement('canvas');
    tc.width = 512; tc.height = 512;
    const tctx = tc.getContext('2d');
    tctx.fillStyle = '#dceeff';
    tctx.fillRect(0, 0, 512, 512);
    // Subtle lane shading
    tctx.fillStyle = '#cfe5f8';
    tctx.fillRect(0, 0, 170, 512);
    tctx.fillRect(342, 0, 170, 512);
    // Soft snow sparkle speckles
    for (let i = 0; i < 160; i++) {
      tctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(155,195,235,0.35)';
      tctx.fillRect((i * 73) % 512, (i * 139) % 512, 4, 4);
    }
    // Wooden railway ties in each of the 3 lanes
    const laneCenters = [85, 256, 427];
    for (let y = 0; y < 512; y += 64) {
      laneCenters.forEach((cx) => {
        tctx.fillStyle = '#6c4932';
        tctx.fillRect(cx - 56, y + 18, 112, 14);
        tctx.fillStyle = '#8b6043';
        tctx.fillRect(cx - 54, y + 19, 108, 4);
      });
    }
    // Gleaming metallic twin rails per lane
    laneCenters.forEach((cx) => {
      [-38, 38].forEach((ox) => {
        tctx.fillStyle = '#7993b5';
        tctx.fillRect(cx + ox - 5, 0, 10, 512);
        tctx.fillStyle = '#eef7ff';
        tctx.fillRect(cx + ox - 2, 0, 4, 512);
      });
    });
    // Subtle cyan lane divider dashes
    [170, 342].forEach((dx) => {
      tctx.fillStyle = '#8cb6de';
      tctx.fillRect(dx - 3, 0, 6, 512);
    });
    const trackTex = new THREE.CanvasTexture(tc);
    trackTex.wrapS = trackTex.wrapT = THREE.RepeatWrapping;
    trackTex.repeat.set(1, 14);
    trackTex.anisotropy = 4;

    // 3) Glowing yellow ramp chevron texture
    const rc = document.createElement('canvas');
    rc.width = 128; rc.height = 256;
    const rctx = rc.getContext('2d');
    rctx.fillStyle = '#ffbe26'; rctx.fillRect(0, 0, 128, 256);
    rctx.strokeStyle = '#d92128'; rctx.lineWidth = 14;
    for (let y = 36; y < 256; y += 64) {
      rctx.beginPath();
      rctx.moveTo(16, y + 26); rctx.lineTo(64, y - 14); rctx.lineTo(112, y + 26);
      rctx.stroke();
    }
    const rampTex = new THREE.CanvasTexture(rc);

    // 4) Train warm lit side windows texture
    const wc = document.createElement('canvas');
    wc.width = 512; wc.height = 128;
    const wctx = wc.getContext('2d');
    wctx.fillStyle = '#c41e25'; wctx.fillRect(0, 0, 512, 128);
    wctx.fillStyle = '#ffd13b'; wctx.fillRect(0, 82, 512, 14);
    for (let x = 22; x < 480; x += 78) {
      wctx.fillStyle = '#241a24'; wctx.fillRect(x - 3, 20, 58, 46);
      wctx.fillStyle = '#ffe585'; wctx.fillRect(x, 23, 52, 40);
      wctx.fillStyle = '#fff7d1'; wctx.fillRect(x + 4, 27, 18, 12);
    }
    const trainSideRed = new THREE.CanvasTexture(wc);

    const wc2 = document.createElement('canvas');
    wc2.width = 512; wc2.height = 128;
    const wctx2 = wc2.getContext('2d');
    wctx2.fillStyle = '#1b8a3f'; wctx2.fillRect(0, 0, 512, 128);
    wctx2.fillStyle = '#ffd13b'; wctx2.fillRect(0, 82, 512, 14);
    for (let x = 22; x < 480; x += 78) {
      wctx2.fillStyle = '#182428'; wctx2.fillRect(x - 3, 20, 58, 46);
      wctx2.fillStyle = '#ffe585'; wctx2.fillRect(x, 23, 52, 40);
      wctx2.fillStyle = '#fff7d1'; wctx2.fillRect(x + 4, 27, 18, 12);
    }
    const trainSideGreen = new THREE.CanvasTexture(wc2);

    const wc3 = document.createElement('canvas');
    wc3.width = 512; wc3.height = 128;
    const wctx3 = wc3.getContext('2d');
    wctx3.fillStyle = '#2368b8'; wctx3.fillRect(0, 0, 512, 128);
    wctx3.fillStyle = '#ffd13b'; wctx3.fillRect(0, 82, 512, 14);
    for (let x = 22; x < 480; x += 78) {
      wctx3.fillStyle = '#141e33'; wctx3.fillRect(x - 3, 20, 58, 46);
      wctx3.fillStyle = '#ffe585'; wctx3.fillRect(x, 23, 52, 40);
      wctx3.fillStyle = '#fff7d1'; wctx3.fillRect(x + 4, 27, 18, 12);
    }
    const trainSideBlue = new THREE.CanvasTexture(wc3);

    return { candyTex, trackTex, rampTex, trainSideRed, trainSideGreen, trainSideBlue };
  }

  function createFactory(THREE) {
    const tex = makeTextures(THREE);
    const mat = {
      red: new THREE.MeshStandardMaterial({ color: 0xd92128, roughness: 0.42, metalness: 0.08 }),
      darkRed: new THREE.MeshStandardMaterial({ color: 0x9c1419, roughness: 0.5 }),
      green: new THREE.MeshStandardMaterial({ color: 0x1fa845, roughness: 0.48 }),
      darkGreen: new THREE.MeshStandardMaterial({ color: 0x146e2e, roughness: 0.6 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xffcf33, roughness: 0.25, metalness: 0.65 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.55 }),
      snow: new THREE.MeshStandardMaterial({ color: 0xeef7ff, roughness: 0.72 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xf8c39b, roughness: 0.6 }),
      black: new THREE.MeshStandardMaterial({ color: 0x1b2130, roughness: 0.5 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.78 }),
      darkWood: new THREE.MeshStandardMaterial({ color: 0x4d2d16, roughness: 0.85 }),
      orange: new THREE.MeshStandardMaterial({ color: 0xff7b26, roughness: 0.4 }),
      iceCyan: new THREE.MeshStandardMaterial({ color: 0x6be6ff, emissive: 0x1c79a6, emissiveIntensity: 0.35, roughness: 0.22 }),
      glowGold: new THREE.MeshStandardMaterial({ color: 0xffe46b, emissive: 0xffb822, emissiveIntensity: 0.75, roughness: 0.2 }),
      glowRed: new THREE.MeshStandardMaterial({ color: 0xff4d5a, emissive: 0xd91c28, emissiveIntensity: 0.6, roughness: 0.25 }),
      glowGreen: new THREE.MeshStandardMaterial({ color: 0x3dff72, emissive: 0x18a845, emissiveIntensity: 0.5, roughness: 0.25 }),
      candy: new THREE.MeshStandardMaterial({ map: tex.candyTex, roughness: 0.35 }),
      ramp: new THREE.MeshStandardMaterial({ map: tex.rampTex, roughness: 0.4 }),
      cookie: new THREE.MeshStandardMaterial({ color: 0xffc642, emissive: 0x664008, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.35 }),
      chip: new THREE.MeshStandardMaterial({ color: 0x4a2612, roughness: 0.7 }),
      shieldBubble: new THREE.MeshStandardMaterial({ color: 0x6be6ff, emissive: 0x2ec8ff, emissiveIntensity: 0.45, transparent: true, opacity: 0.28, roughness: 0.1 }),
      jetFlame: new THREE.MeshBasicMaterial({ color: 0xff9b26, transparent: true, opacity: 0.9 }),
      headlightBeam: new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.22, depthWrite: false }),
      yetiFur: new THREE.MeshStandardMaterial({ color: 0xdceeff, roughness: 0.78 }),
      yetiIce: new THREE.MeshStandardMaterial({ color: 0x72c8f5, roughness: 0.5 }),
      trainFrontRed: new THREE.MeshStandardMaterial({ color: 0xc41e25, roughness: 0.35, metalness: 0.15 }),
      trainFrontGreen: new THREE.MeshStandardMaterial({ color: 0x1b8a3f, roughness: 0.35, metalness: 0.15 }),
      trainFrontBlue: new THREE.MeshStandardMaterial({ color: 0x2368b8, roughness: 0.35, metalness: 0.15 }),
      trainSideRed: new THREE.MeshStandardMaterial({ map: tex.trainSideRed, roughness: 0.38, metalness: 0.1 }),
      trainSideGreen: new THREE.MeshStandardMaterial({ map: tex.trainSideGreen, roughness: 0.38, metalness: 0.1 }),
      trainSideBlue: new THREE.MeshStandardMaterial({ map: tex.trainSideBlue, roughness: 0.38, metalness: 0.1 }),
    };

    function shadowify(mesh, cast = true, receive = true) {
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      return mesh;
    }

    // ===== 1. SANTA (or P2 ELF) RIDING A 3D SNOW SLEIGH! =====
    function createSleighRider(isElf) {
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const suitMat = isElf ? mat.green : mat.red;
      const trimMat = isElf ? mat.red : mat.white;

      // Twin Gleaming Curved Golden Sleigh Runners
      [-0.62, 0.62].forEach((rx) => {
        const rail = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.25), mat.gold));
        rail.position.set(rx, 0.08, 0.05);
        bodyPivot.add(rail);
        // Upturned front curl of runner
        const curl = shadowify(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 12, Math.PI * 0.85), mat.gold));
        curl.rotation.y = Math.PI / 2;
        curl.rotation.z = -Math.PI * 0.15;
        curl.position.set(rx, 0.28, -1.02);
        bodyPivot.add(curl);
        // Struts connecting runners to sleigh deck
        [-0.55, 0.55].forEach((sz) => {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.1), mat.gold);
          st.position.set(rx, 0.24, sz);
          bodyPivot.add(st);
        });
      });

      // Sculpted Sleigh Deck & Side Panels
      const deck = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.28, 1.95), suitMat));
      deck.position.set(0, 0.44, 0.05);
      bodyPivot.add(deck);
      const goldTrim = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 2.02), mat.gold));
      goldTrim.position.set(0, 0.59, 0.05);
      bodyPivot.add(goldTrim);
      // Curved front nose shield
      const frontLip = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.42, 0.16), suitMat));
      frontLip.position.set(0, 0.68, -0.92);
      frontLip.rotation.x = -0.25;
      bodyPivot.add(frontLip);
      // High sleigh backrest
      const backRest = shadowify(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.52, 0.16), suitMat));
      backRest.position.set(0, 0.76, 0.96);
      backRest.rotation.x = 0.22;
      bodyPivot.add(backRest);

      // Toy Sack tucked in the sleigh behind Santa!
      const sack = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), isElf ? mat.red : mat.green));
      sack.scale.set(1.15, 0.92, 0.85);
      sack.position.set(0, 0.88, 0.6);
      bodyPivot.add(sack);

      // Rider Torso Group (squashes smoothly when ducking!)
      const rider = new THREE.Group();
      rider.position.set(0, 0.6, -0.05);
      bodyPivot.add(rider);

      const torso = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.42, 6, 12), suitMat));
      torso.position.set(0, 0.55, 0);
      rider.add(torso);

      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.13, 14), mat.black);
      belt.position.set(0, 0.48, 0);
      rider.add(belt);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.12), mat.gold);
      buckle.position.set(0, 0.48, -0.38);
      rider.add(buckle);

      // Arms reaching forward to steer!
      [-0.44, 0.44].forEach((ax) => {
        const arm = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.36, 4, 8), suitMat));
        arm.position.set(ax, 0.65, -0.18);
        arm.rotation.x = Math.PI * 0.35;
        arm.rotation.z = ax > 0 ? 0.22 : -0.22;
        rider.add(arm);
        const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), mat.white);
        mitten.position.set(ax * 0.92, 0.56, -0.44);
        rider.add(mitten);
      });

      // Head + Fluffy Beard + Festive Hat with Bouncing Pom-Pom!
      const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 12), mat.skin));
      head.position.set(0, 1.16, 0);
      rider.add(head);

      if (!isElf) {
        const beard = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 10), mat.white);
        beard.scale.set(1.05, 0.9, 0.8);
        beard.position.set(0, 1.0, -0.16);
        rider.add(beard);
      }

      const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.085, 8, 16), trimMat);
      hatBrim.rotation.x = Math.PI / 2;
      hatBrim.position.set(0, 1.38, 0);
      rider.add(hatBrim);

      const hatPivot = new THREE.Group();
      hatPivot.position.set(0, 1.4, 0);
      rider.add(hatPivot);
      const hatCone = shadowify(new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.66, 12), suitMat));
      hatCone.position.set(0, 0.3, 0.14);
      hatCone.rotation.x = 0.42;
      hatPivot.add(hatCone);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat.white);
      pom.position.set(0, 0.58, 0.36);
      hatPivot.add(pom);

      // Twin Rocket Jetpack (hidden until Jetpack power-up active!)
      const jetpackGroup = new THREE.Group();
      jetpackGroup.visible = false;
      [-0.24, 0.24].forEach((jx) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.56, 10), mat.red);
        tank.position.set(jx, 0.64, 0.44);
        jetpackGroup.add(tank);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat.gold);
        cap.position.set(jx, 0.92, 0.44);
        jetpackGroup.add(cap);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 8), mat.jetFlame);
        flame.rotation.x = Math.PI;
        flame.position.set(jx, 0.08, 0.44);
        jetpackGroup.add(flame);
      });
      rider.add(jetpackGroup);

      // Glowing Emerald Spring Boots Glow (visible when Super Boots active!)
      const bootsGlow = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 20), mat.glowGreen);
      bootsGlow.rotation.x = Math.PI / 2;
      bootsGlow.position.set(0, 0.16, 0);
      bootsGlow.visible = false;
      bodyPivot.add(bootsGlow);

      // Magic Sleigh Hover-Shield Bubble!
      const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.38, 18, 14), mat.shieldBubble);
      shieldMesh.scale.set(1.0, 0.88, 1.18);
      shieldMesh.position.set(0, 0.95, 0);
      shieldMesh.visible = false;
      bodyPivot.add(shieldMesh);

      const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.07, 8, 24), mat.iceCyan);
      shieldRing.rotation.x = Math.PI / 2;
      shieldRing.position.set(0, 0.18, 0);
      shieldRing.visible = false;
      bodyPivot.add(shieldRing);

      return { root, bodyPivot, rider, hatPivot, jetpackGroup, bootsGlow, shieldMesh, shieldRing };
    }

    // ===== 2. 3D NORTH POLE EXPRESS TRAIN CAR =====
    function createTrain(colorKind, moving) {
      const g = new THREE.Group();
      const length = 14.4;
      const frontMat = colorKind === 'green' ? mat.trainFrontGreen : colorKind === 'blue' ? mat.trainFrontBlue : mat.trainFrontRed;
      const sideMat = colorKind === 'green' ? mat.trainSideGreen : colorKind === 'blue' ? mat.trainSideBlue : mat.trainSideRed;

      // Main 3D Train Body with lit window textures on both sides!
      const bodyMats = [sideMat, sideMat, mat.snow, mat.black, frontMat, frontMat];
      const body = shadowify(new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.2, length), bodyMats));
      body.position.set(0, 1.38, 0);
      g.add(body);

      // Fluffy rounded Snowy Roof (clearly surfable!)
      const roof = shadowify(new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.28, length + 0.12), mat.snow));
      roof.position.set(0, 2.58, 0);
      g.add(roof);

      // Dark undercarriage & chunky wheels
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.32, length - 0.4), mat.black);
      chassis.position.set(0, 0.24, 0);
      g.add(chassis);

      // Front Locomotive Details (facing +Z toward Santa!)
      const zFront = length / 2;
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.72, 0.12), mat.iceCyan);
      windshield.position.set(0, 1.88, zFront + 0.02);
      g.add(windshield);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.22, 0.12), mat.gold);
      stripe.position.set(0, 1.15, zFront + 0.02);
      g.add(stripe);

      // Golden front bumper / cowcatcher
      const bumper = shadowify(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.36, 0.45), mat.gold));
      bumper.position.set(0, 0.34, zFront + 0.18);
      g.add(bumper);

      // Brass smokestack on locomotive front roof
      const stack = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.52, 10), mat.gold));
      stack.position.set(0, 2.9, zFront - 1.4);
      g.add(stack);

      // Twin glowing headlights (+ light beams on moving trains!)
      [-0.72, 0.72].forEach((hx) => {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), mat.glowGold);
        lamp.position.set(hx, 0.82, zFront + 0.06);
        g.add(lamp);
        if (moving) {
          const beam = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.5, 10, 1, true), mat.headlightBeam);
          beam.rotation.x = -Math.PI / 2;
          beam.position.set(hx, 0.78, zFront + 2.35);
          g.add(beam);
        }
      });

      return g;
    }

    // ===== 3. 3D YELLOW SNOW-JUMP RAMP =====
    function createRamp() {
      const g = new THREE.Group();
      const rampLen = 5.4;
      const rampH = 2.65;
      const slopeLen = Math.hypot(rampLen, rampH);
      const slopeAng = Math.atan2(rampH, rampLen);
      const deck = shadowify(new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, slopeLen), mat.ramp));
      deck.position.set(0, rampH * 0.5, 0);
      deck.rotation.x = slopeAng;
      g.add(deck);

      // Side glowing red guard rails along the ramp
      [-1.12, 1.12].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, slopeLen), mat.red);
        rail.position.set(rx, rampH * 0.5 + 0.12, 0);
        rail.rotation.x = slopeAng;
        g.add(rail);
      });
      return g;
    }

    // ===== 4. 3D CANDY-CANE HURDLE BARRIER (Jump Over!) =====
    function createHurdle() {
      const g = new THREE.Group();
      const bar = shadowify(new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.58, 0.34), mat.candy));
      bar.position.set(0, 1.02, 0);
      g.add(bar);
      const snowTop = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, 0.38), mat.snow);
      snowTop.position.set(0, 1.35, 0);
      g.add(snowTop);
      [-0.96, 0.96].forEach((px) => {
        const leg = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 0.3), mat.darkWood));
        leg.position.set(px, 0.48, 0);
        g.add(leg);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mat.glowRed);
        beacon.position.set(px, 1.48, 0);
        g.add(beacon);
      });
      return g;
    }

    // ===== 5. 3D HIGH GARLAND ARCH (Duck / Roll Under!) =====
    function createArch() {
      const g = new THREE.Group();
      [-1.16, 1.16].forEach((px) => {
        const post = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 3.1, 10), mat.candy));
        post.position.set(px, 1.55, 0);
        g.add(post);
      });
      // High evergreen garland crossbeam (wide open under y = 1.65 so Ducking is super clear!)
      const beam = shadowify(new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.85, 0.52), mat.green));
      beam.position.set(0, 2.55, 0);
      g.add(beam);
      const snowCap = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.22, 0.56), mat.snow);
      snowCap.position.set(0, 3.04, 0);
      g.add(snowCap);
      // Glowing festive ornaments hanging along the arch!
      const bulbMats = [mat.glowRed, mat.glowGold, mat.iceCyan, mat.glowGreen];
      for (let i = 0; i < 5; i++) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bulbMats[i % 4]);
        bulb.position.set(-0.92 + i * 0.46, 2.02, 0.24);
        g.add(bulb);
      }
      return g;
    }

    // ===== 6. 3D BLOCKING SNOWMAN =====
    function createSnowman() {
      const g = new THREE.Group();
      const b1 = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), mat.snow));
      b1.position.set(0, 0.78, 0); g.add(b1);
      const b2 = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), mat.snow));
      b2.position.set(0, 1.72, 0); g.add(b2);
      const b3 = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), mat.snow));
      b3.position.set(0, 2.46, 0); g.add(b3);
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.1, 8, 14), mat.red);
      scarf.rotation.x = Math.PI / 2; scarf.position.set(0, 2.12, 0); g.add(scarf);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.48, 8), mat.orange);
      nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.46, 0.52); g.add(nose);
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 12), mat.black);
      hatBrim.position.set(0, 2.84, 0); g.add(hatBrim);
      const hatTop = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.46, 12), mat.black));
      hatTop.position.set(0, 3.08, 0); g.add(hatTop);
      return g;
    }

    // ===== 7. 3D CHASING ABOMINABLE YETI =====
    function createYeti() {
      const g = new THREE.Group();
      const body = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.72, 6, 12), mat.yetiFur));
      body.position.set(0, 1.25, 0); g.add(body);
      const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), mat.yetiFur));
      head.position.set(0, 2.08, -0.08); g.add(head);
      const armL = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.65, 4, 8), mat.yetiIce));
      armL.position.set(-0.78, 1.38, -0.2); armL.rotation.x = 0.5; g.add(armL);
      const armR = shadowify(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.65, 4, 8), mat.yetiIce));
      armR.position.set(0.78, 1.38, -0.2); armR.rotation.x = -0.5; g.add(armR);
      return { group: g, armL, armR };
    }

    // ===== 8. 3D SPINNING GOLDEN COOKIE COIN =====
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14);
    const chipGeo = new THREE.SphereGeometry(0.08, 6, 6);
    function createCoin() {
      const g = new THREE.Group();
      const disc = new THREE.Mesh(coinGeo, mat.cookie);
      disc.rotation.x = Math.PI / 2;
      g.add(disc);
      [[0.15, 0.12], [-0.16, 0.08], [0.02, -0.18]].forEach(([cx, cy]) => {
        const ch = new THREE.Mesh(chipGeo, mat.chip);
        ch.position.set(cx, cy, 0.07);
        g.add(ch);
      });
      return g;
    }

    // ===== 9. 3D FLOATING POWER-UP ORBS =====
    function createPowerup(type) {
      const g = new THREE.Group();
      const haloMat = type === 'magnet' ? mat.glowRed : type === 'jetpack' ? mat.orange : type === 'boots' ? mat.glowGreen : type === 'double' ? mat.glowGold : type === 'heal' ? mat.glowRed : mat.iceCyan;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 18), haloMat);
      g.add(ring);
      if (type === 'magnet') {
        const u = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 14, Math.PI), mat.red);
        u.rotation.z = Math.PI;
        g.add(u);
      } else if (type === 'jetpack') {
        [-0.18, 0.18].forEach((x) => {
          const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.56, 8), mat.gold);
          t.position.x = x;
          g.add(t);
        });
      } else if (type === 'boots') {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.55), mat.glowGreen);
        g.add(b);
      } else if (type === 'double') {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), mat.glowGold);
        g.add(s);
      } else if (type === 'heal') {
        // Warm Cocoa Heart Heal!
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.44, 12), mat.red);
        g.add(cup);
        const cream = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), mat.white);
        cream.position.y = 0.24;
        g.add(cream);
      } else {
        const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.44), mat.iceCyan);
        g.add(sh);
      }
      return g;
    }

    // ===== 10. 3D SCENERY PROPS (Pines, Lit Cottages, Candy Lampposts!) =====
    function createPine(lit) {
      const g = new THREE.Group();
      const trunk = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.3, 8), mat.wood), true, false);
      trunk.position.y = 0.65; g.add(trunk);
      [[1.55, 2.2, 2.0], [1.2, 1.9, 3.2], [0.82, 1.5, 4.25]].forEach(([r, h, y], idx) => {
        const cone = shadowify(new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), idx % 2 === 0 ? mat.darkGreen : mat.green), true, false);
        cone.position.y = y; g.add(cone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, h * 0.42, 8), mat.snow);
        cap.position.y = y + h * 0.3; g.add(cap);
      });
      if (lit) {
        const bMats = [mat.glowRed, mat.glowGold, mat.iceCyan];
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6;
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), bMats[i % 3]);
          b.position.set(Math.cos(ang) * 0.95, 1.85 + (i % 2) * 1.1, Math.sin(ang) * 0.95);
          g.add(b);
        }
        const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), mat.glowGold);
        topper.position.y = 5.15; g.add(topper);
      }
      return g;
    }

    function createCabin() {
      const g = new THREE.Group();
      const base = shadowify(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 3.0), mat.wood), true, false);
      base.position.y = 1.2; g.add(base);
      const roof = shadowify(new THREE.Mesh(new THREE.ConeGeometry(2.7, 1.8, 4), mat.red), true, false);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 3.25; g.add(roof);
      const snowRoof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.35, 4), mat.snow);
      snowRoof.rotation.y = Math.PI / 4;
      snowRoof.position.y = 3.55; g.add(snowRoof);
      // Warm glowing front & side windows!
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.14), mat.glowGold);
      win.position.set(0, 1.35, 1.5); g.add(win);
      const winSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.95), mat.glowGold);
      winSide.position.set(1.7, 1.35, 0); g.add(winSide);
      const winSide2 = winSide.clone(); winSide2.position.x = -1.7; g.add(winSide2);
      return g;
    }

    function createLamppost() {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3.8, 8), mat.candy);
      pole.position.y = 1.9; g.add(pole);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), mat.glowGold);
      lantern.position.y = 3.95; g.add(lantern);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.34, 8), mat.red);
      cap.position.y = 4.3; g.add(cap);
      return g;
    }

    return {
      tex,
      mat,
      createSleighRider,
      createTrain,
      createRamp,
      createHurdle,
      createArch,
      createSnowman,
      createYeti,
      createCoin,
      createPowerup,
      createPine,
      createCabin,
      createLamppost,
    };
  }

  global.SleighSurfers3DModels = { create: createFactory };
})(window);
