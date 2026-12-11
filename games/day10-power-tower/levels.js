(function (global) {
  'use strict';

  // 3 Handcrafted 6-Room (3-Floor x 2-Wing) Side-View Powered Tower Blueprints!
  // World dimensions: 864 x 432 px
  // - Left Wing:  x = 0 .. 432    (Center divider wall at x = 424..440 with Blast Doors!)
  // - Right Wing: x = 432 .. 864
  // - Floor 3 (Penthouse): y = 0   .. 144 (floor surface at y = 132)
  // - Floor 2 (Mid Wing):  y = 144 .. 288 (floor surface at y = 276)
  // - Floor 1 (Basement):  y = 288 .. 432 (floor surface at y = 420)
  //
  // Room IDs:
  //   0: F3-L (Penthouse Left)    |  1: F3-R (Penthouse Right)
  //   2: F2-L (Mid Left)          |  3: F2-R (Mid Right)
  //   4: F1-L (Basement Left)     |  5: F1-R (Basement Right)
  //
  // Every Breaker physically sends a surging lightning bolt through conduit pipes to power
  // OTHER rooms (next room, bottom floor, top floor!), waking up Elevators, Blast Doors,
  // Floodlights, Spring Pads, Conveyors, and Floor Zapper Traps!

  const WORLD_W = 864;
  const WORLD_H = 432;
  const ROOM_W = 432;
  const FLOOR_H = 144;

  const ROOM_RECTS = [
    { id: 0, col: 0, row: 0, x: 0,   y: 0,   w: ROOM_W, h: FLOOR_H },
    { id: 1, col: 1, row: 0, x: 432, y: 0,   w: ROOM_W, h: FLOOR_H },
    { id: 2, col: 0, row: 1, x: 0,   y: 144, w: ROOM_W, h: FLOOR_H },
    { id: 3, col: 1, row: 1, x: 432, y: 144, w: ROOM_W, h: FLOOR_H },
    { id: 4, col: 0, row: 2, x: 0,   y: 288, w: ROOM_W, h: FLOOR_H },
    { id: 5, col: 1, row: 2, x: 432, y: 288, w: ROOM_W, h: FLOOR_H },
  ];

  // Shared outer shell + internal walls/ceilings builder with explicit openings for ladders/elevators/doors
  function buildTowerGeometry(spec) {
    const solids = [];
    const oneWays = [];
    const T = 12;

    // Outer perimeter walls & roof & basement floor
    solids.push({ x: 0, y: 0, w: WORLD_W, h: T });
    solids.push({ x: 0, y: WORLD_H - T, w: WORLD_W, h: T });
    solids.push({ x: 0, y: 0, w: T, h: WORLD_H });
    solids.push({ x: WORLD_W - T, y: 0, w: T, h: WORLD_H });

    // Helper: add horizontal floor strip with gaps for vertical shafts (ladders / elevators)
    const addFloorWithGaps = (y, gaps) => {
      const sorted = gaps.slice().sort((a, b) => a[0] - b[0]);
      let cx = T;
      for (const [gx0, gx1] of sorted) {
        if (gx0 > cx) solids.push({ x: cx, y, w: gx0 - cx, h: T });
        cx = Math.max(cx, gx1);
      }
      if (WORLD_W - T > cx) solids.push({ x: cx, y, w: WORLD_W - T - cx, h: T });
    };

    addFloorWithGaps(132, spec.f3Gaps || []);
    addFloorWithGaps(276, spec.f2Gaps || []);

    // Center divider wall between Left Wing & Right Wing on each floor (with doorway opening 56px tall at floor bottom!)
    // Floor 3 divider (y: 12..132): doorway at y: 76..132 unless openPenthouse
    if (!spec.openPenthouse) {
      solids.push({ x: 426, y: 12, w: 12, h: 64 });
      if (spec.f3WallSolid) solids.push({ x: 426, y: 76, w: 12, h: 56 });
    }
    // Floor 2 divider (y: 144..276): doorway at y: 220..276
    solids.push({ x: 426, y: 144, w: 12, h: 76 });
    if (spec.f2WallSolid) solids.push({ x: 426, y: 220, w: 12, h: 56 });
    // Floor 1 divider (y: 288..420): doorway at y: 364..420
    solids.push({ x: 426, y: 288, w: 12, h: 76 });
    if (spec.f1WallSolid) solids.push({ x: 426, y: 364, w: 12, h: 56 });

    // Room-internal catwalks / shelves (jump-through one-way ledges!)
    for (const p of (spec.platforms || [])) {
      oneWays.push({ x: p.x, y: p.y, w: p.w, h: 8 });
    }

    return { solids, oneWays };
  }

  const TOWERS = [
    // =========================================================================
    // TOWER 1: TOY FACTORY POWER HOUSE
    // Amazing Domino Chain:
    //   Start in F2-L (Lit Lobby) -> Grab Flashlight -> Climb down into DARK F1-L (Basement)
    //   Fix Breaker 1 (F1-L) -> Lightning bolts SIDEWAYS to power F1-R (Door 1 opens + Zapper Trap ON!)
    //   Fix Breaker 2 (F1-R) -> Lightning rockets UPWARD to power F2-R (Door 2 opens + Conveyor + Spring ON!)
    //   Fix Breaker 3 (F2-R) -> Lightning shoots UP to F3 Penthouse & WAKES UP THE DEAD ELEVATOR!
    //   Ride Elevator to F3 Penthouse -> Beat Mega Volt-Golem Boss & Light the Master Tree!
    // =========================================================================
    {
      name: 'TOY FACTORY POWER HOUSE',
      palette: {
        bgDark: '#0b1224', bgLit: '#1c2f54', wallMain: '#284573', wallTop: '#4770b0',
        floorTrim: '#c92e36', accent: '#ffd13b',
      },
      winBgm: 'jingleArcade',
      roomNames: ['PENTHOUSE BOSS', 'MASTER TREE HALL', 'FACTORY LOBBY', 'CONVEYOR WORKSHOP', 'DARK BASEMENT', 'GENERATOR VAULT'],
      initialLitRooms: [2], // ONLY Floor 2 Left Lobby starts lit!
      openPenthouse: true,  // Penthouse spans full top floor for epic Boss fight!
      spawn: { x: 86, y: 262 },
      flashlightPos: { x: 168, y: 264 }, // Right in front of Santa in the Lobby!
      f3Gaps: [[246, 302]], // Elevator shaft up to Penthouse!
      f2Gaps: [[58, 94], [246, 302]], // Ladder down to Basement (x=76) + Elevator shaft!
      platforms: [
        // F2-L Lobby shelves
        { x: 118, y: 222, w: 108 },
        { x: 318, y: 214, w: 92 },
        // F1-L Dark Basement shelves
        { x: 116, y: 368, w: 112 },
        { x: 268, y: 356, w: 120 },
        // F1-R Generator Vault shelves
        { x: 472, y: 366, w: 120 },
        { x: 644, y: 352, w: 150 },
        // F2-R Conveyor Workshop shelves
        { x: 476, y: 220, w: 128 },
        { x: 656, y: 204, w: 146 },
        // F3 Penthouse Boss platforms
        { x: 86,  y: 84, w: 124 },
        { x: 368, y: 78, w: 130 },
        { x: 636, y: 84, w: 124 },
      ],
      ladders: [
        { x: 76,  yTop: 274, yBot: 420 }, // Lobby -> Dark Basement
        { x: 162, yTop: 220, yBot: 276 }, // Lobby mid shelf
        { x: 158, yTop: 366, yBot: 420 }, // Basement shelf
        { x: 520, yTop: 364, yBot: 420 }, // Generator Vault shelf
        { x: 526, yTop: 218, yBot: 276 }, // Workshop shelf
      ],
      doors: [
        { id: 'door-b1', x: 426, y: 364, w: 12, h: 56, roomA: 4, roomB: 5, poweredBy: 'brk-1', label: 'VAULT DOOR' },
        { id: 'door-f2', x: 426, y: 220, w: 12, h: 56, roomA: 2, roomB: 3, poweredBy: 'brk-2', label: 'WORKSHOP DOOR' },
      ],
      elevators: [
        { id: 'elev-main', x: 250, w: 48, minY: 132, maxY: 276, startY: 276, poweredBy: 'brk-3', label: 'PENTHOUSE LIFT' },
      ],
      springs: [
        { id: 'spr-1', x: 744, y: 276, room: 3, poweredBy: 'brk-2', vy: -315 },
        { id: 'spr-boss', x: 154, y: 132, room: 0, poweredBy: 'brk-3', vy: -295 },
      ],
      conveyors: [
        { id: 'conv-1', x: 500, y: 276, w: 200, dir: 1, speed: 56, room: 3, poweredBy: 'brk-2' },
      ],
      zappers: [
        { id: 'zap-1', x: 564, y: 420, w: 58, room: 5, poweredBy: 'brk-1' },
        { id: 'zap-2', x: 416, y: 132, w: 56, room: 0, poweredBy: 'brk-3' },
      ],
      breakers: [
        {
          id: 'brk-1', room: 4, x: 356, y: 356, puzzleKind: 'wires',
          powersRooms: [4, 5],
          powersLabel: 'BASEMENT VAULT & DOOR #1 POWERED!',
          panTarget: { x: 530, y: 360 },
          conduit: [[356, 356], [356, 304], [432, 304], [580, 304], [580, 360]],
        },
        {
          id: 'brk-2', room: 5, x: 760, y: 352, puzzleKind: 'pipes',
          powersRooms: [3],
          powersLabel: 'FLOOR 2 WORKSHOP, CONVEYOR & DOOR POWERED!',
          panTarget: { x: 580, y: 215 },
          conduit: [[760, 352], [818, 352], [818, 210], [640, 210], [432, 240]],
        },
        {
          id: 'brk-3', room: 3, x: 760, y: 204, puzzleKind: 'sequence',
          powersRooms: [0, 1],
          powersLabel: 'PENTHOUSE & MAIN ELEVATOR POWERED!',
          panTarget: { x: 280, y: 120 },
          conduit: [[760, 204], [760, 154], [274, 154], [274, 120]],
        },
      ],
      pickups: [
        { type: 'plug',    x: 210, y: 408, room: 4 },
        { type: 'plug',    x: 684, y: 408, room: 5 },
        { type: 'plug',    x: 560, y: 206, room: 3 },
        { type: 'plug',    x: 352, y: 200, room: 2 }, // spare!
        { type: 'battery', x: 146, y: 354, room: 4 },
        { type: 'battery', x: 520, y: 352, room: 5 },
        { type: 'battery', x: 690, y: 264, room: 3 },
        { type: 'coil',    x: 696, y: 338, room: 5 }, // Rapid Arc Machine-Gun!
        { type: 'star',    x: 530, y: 206, room: 3 }, // High-Voltage Invincible Star!
        { type: 'cocoa',   x: 374, y: 408, room: 4 },
        { type: 'cocoa',   x: 786, y: 264, room: 3 },
        { type: 'cocoa',   x: 110, y: 72,  room: 0 },
      ],
      enemies: [
        { type: 'gremlin', x: 250, y: 408, room: 4 },
        { type: 'boo',     x: 326, y: 334, room: 4 },
        { type: 'imp',     x: 616, y: 408, room: 5 },
        { type: 'gremlin', x: 700, y: 338, room: 5 },
        { type: 'crawler', x: 600, y: 264, room: 3 },
        { type: 'gremlin', x: 704, y: 192, room: 3 },
        { type: 'boo',     x: 550, y: 184, room: 3 },
      ],
      boss: {
        name: 'MEGA VOLT-GOLEM',
        x: 620, y: 112, room: 1, hp: 14, speed: 64,
        triggerRoom: [0, 1],
      },
      masterTree: { x: 792, y: 120, room: 1 },
    },

    // =========================================================================
    // TOWER 2: CLOCKWORK MANOR (TOP-TO-BOTTOM POWER SURGE!)
    // Amazing Surprise:
    //   Start UP TOP in Floor 3 Left (Clockwork Attic)!
    //   Grab Flashlight -> Fix Attic Breaker 1 -> Current plunges ALL THE WAY DOWN to Floor 1 Basement!
    //   Descend through Dark Floor 2 Left (Flashlight + Shadow Boos!) -> reach freshly lit Basement!
    //   Fix Basement Breaker 2 -> Powers the RIGHT TOWER ELEVATOR straight up to Floor 2 Right & Penthouse Boss!
    // =========================================================================
    {
      name: 'CLOCKWORK MANOR',
      palette: {
        bgDark: '#120c21', bgLit: '#2d1e47', wallMain: '#59347a', wallTop: '#8858b5',
        floorTrim: '#ffd13b', accent: '#6be6ff',
      },
      winBgm: 'rooftopDash',
      roomNames: ['ATTIC GENERATOR', 'PENTHOUSE REACTOR', 'DARK GALLERY', 'GEAR FOUNDRY', 'FLOODLIT CELLAR', 'TURBINE LIFT'],
      initialLitRooms: [0], // Top-Left Attic starts lit!
      openPenthouse: false,
      spawn: { x: 74, y: 118 },
      flashlightPos: { x: 162, y: 120 },
      f3Gaps: [[58, 94], [740, 796]], // Left ladder down to Dark Gallery + Right Elevator shaft!
      f2Gaps: [[190, 226], [740, 796]], // Gallery ladder down to Basement + Right Elevator shaft!
      platforms: [
        // F3-L Attic
        { x: 122, y: 78, w: 124 },
        { x: 278, y: 74, w: 124 },
        // F2-L Dark Gallery
        { x: 90,  y: 222, w: 116 },
        { x: 256, y: 212, w: 136 },
        // F1-L Cellar
        { x: 64,  y: 364, w: 126 },
        { x: 244, y: 356, w: 136 },
        // F1-R Turbine Lift
        { x: 472, y: 362, w: 136 },
        { x: 626, y: 354, w: 96 },
        // F2-R Gear Foundry
        { x: 474, y: 220, w: 128 },
        { x: 620, y: 208, w: 98 },
        // F3-R Penthouse Boss
        { x: 476, y: 80, w: 110 },
        { x: 624, y: 74, w: 100 },
      ],
      ladders: [
        { x: 76,  yTop: 130, yBot: 276 }, // Attic -> Dark Gallery
        { x: 208, yTop: 274, yBot: 420 }, // Dark Gallery -> Cellar
        { x: 314, yTop: 72,  yBot: 132 }, // Attic shelf
        { x: 130, yTop: 362, yBot: 420 }, // Cellar shelf
        { x: 522, yTop: 218, yBot: 276 }, // Gear Foundry shelf
      ],
      doors: [
        { id: 'door-c1', x: 426, y: 364, w: 12, h: 56, roomA: 4, roomB: 5, poweredBy: 'brk-1', label: 'CELLAR GATE' },
        { id: 'door-c2', x: 426, y: 76,  w: 12, h: 56, roomA: 0, roomB: 1, poweredBy: 'brk-3', label: 'REACTOR GATE' },
      ],
      elevators: [
        { id: 'elev-r', x: 744, w: 48, minY: 132, maxY: 420, startY: 420, poweredBy: 'brk-2', label: 'TURBINE LIFT' },
      ],
      springs: [
        { id: 'spr-c1', x: 360, y: 420, room: 4, poweredBy: 'brk-1', vy: -305 },
        { id: 'spr-c2', x: 530, y: 276, room: 3, poweredBy: 'brk-2', vy: -305 },
      ],
      conveyors: [
        { id: 'conv-c1', x: 480, y: 420, w: 220, dir: 1, speed: 58, room: 5, poweredBy: 'brk-2' },
      ],
      zappers: [
        { id: 'zap-c1', x: 140, y: 420, w: 58, room: 4, poweredBy: 'brk-1' },
        { id: 'zap-c2', x: 580, y: 132, w: 56, room: 1, poweredBy: 'brk-3' },
      ],
      breakers: [
        {
          id: 'brk-1', room: 0, x: 356, y: 74, puzzleKind: 'pipes',
          powersRooms: [4],
          powersLabel: 'BASEMENT CELLAR FLOODLIGHTS & GATE POWERED!',
          panTarget: { x: 250, y: 360 },
          conduit: [[356, 74], [412, 74], [412, 310], [210, 310], [210, 370]],
        },
        {
          id: 'brk-2', room: 4, x: 312, y: 356, puzzleKind: 'wires',
          powersRooms: [5, 3],
          powersLabel: 'TURBINE LIFT & GEAR FOUNDRY POWERED!',
          panTarget: { x: 740, y: 340 },
          conduit: [[312, 356], [432, 356], [768, 356], [768, 220]],
        },
        {
          id: 'brk-3', room: 3, x: 516, y: 220, puzzleKind: 'sequence',
          powersRooms: [2, 1],
          powersLabel: 'PENTHOUSE REACTOR & GALLERY LIGHTS ON!',
          panTarget: { x: 600, y: 80 },
          conduit: [[516, 220], [516, 152], [600, 152], [600, 80]],
        },
      ],
      pickups: [
        { type: 'plug',    x: 210, y: 66,  room: 0 },
        { type: 'plug',    x: 340, y: 200, room: 2 },
        { type: 'plug',    x: 550, y: 350, room: 5 },
        { type: 'plug',    x: 100, y: 352, room: 4 },
        { type: 'battery', x: 136, y: 210, room: 2 },
        { type: 'battery', x: 280, y: 408, room: 4 },
        { type: 'battery', x: 654, y: 196, room: 3 },
        { type: 'coil',    x: 656, y: 342, room: 5 },
        { type: 'star',    x: 320, y: 264, room: 2 },
        { type: 'cocoa',   x: 112, y: 408, room: 4 },
        { type: 'cocoa',   x: 660, y: 264, room: 3 },
        { type: 'cocoa',   x: 506, y: 68,  room: 1 },
      ],
      enemies: [
        { type: 'gremlin', x: 280, y: 120, room: 0 },
        { type: 'boo',     x: 270, y: 192, room: 2 },
        { type: 'imp',     x: 300, y: 264, room: 2 },
        { type: 'crawler', x: 180, y: 408, room: 4 },
        { type: 'gremlin', x: 590, y: 408, room: 5 },
        { type: 'imp',     x: 650, y: 264, room: 3 },
        { type: 'crawler', x: 560, y: 264, room: 3 },
      ],
      boss: {
        name: 'MEGA DYNAMO NUTCRACKER',
        x: 610, y: 112, room: 1, hp: 18, speed: 72,
        triggerRoom: [1],
      },
      masterTree: { x: 804, y: 120, room: 1 },
    },

    // =========================================================================
    // TOWER 3: NORTH POLE VOLT REACTOR (FULL BUILDING CROSS-WIRE!)
    // Start in Floor 1 Left (Lit Airlock) -> Both doors & lift dead!
    // Every breaker zig-zags electricity diagonally across the tower!
    // =========================================================================
    {
      name: 'NORTH POLE REACTOR',
      palette: {
        bgDark: '#07141f', bgLit: '#14364a', wallMain: '#1f5e7a', wallTop: '#3a95ba',
        floorTrim: '#3dff72', accent: '#ffe866',
      },
      winBgm: 'jingleArcade',
      roomNames: ['CONTROL DECK', 'STAR CORE', 'DARK CONDUIT', 'TESLA FOUNDRY', 'AIRLOCK ENTRY', 'COOLING BAY'],
      initialLitRooms: [4], // Basement Left Airlock starts lit!
      openPenthouse: true,
      spawn: { x: 74, y: 406 },
      flashlightPos: { x: 158, y: 408 },
      f3Gaps: [[196, 252], [620, 676]], // Dual shafts!
      f2Gaps: [[58, 94], [196, 252], [620, 676]],
      platforms: [
        { x: 120, y: 364, w: 120 },
        { x: 280, y: 356, w: 122 },
        { x: 472, y: 364, w: 124 },
        { x: 700, y: 354, w: 124 },
        { x: 106, y: 222, w: 80 },
        { x: 286, y: 214, w: 120 },
        { x: 472, y: 220, w: 126 },
        { x: 700, y: 208, w: 126 },
        { x: 76,  y: 82,  w: 106 },
        { x: 350, y: 76,  w: 156 },
        { x: 704, y: 82,  w: 112 },
      ],
      ladders: [
        { x: 76,  yTop: 274, yBot: 420 }, // Airlock -> Dark Conduit
        { x: 156, yTop: 362, yBot: 420 },
        { x: 520, yTop: 362, yBot: 420 },
        { x: 520, yTop: 218, yBot: 276 },
      ],
      doors: [
        { id: 'door-r1', x: 426, y: 364, w: 12, h: 56, roomA: 4, roomB: 5, poweredBy: 'brk-1', label: 'COOLING GATE' },
        { id: 'door-r2', x: 426, y: 220, w: 12, h: 56, roomA: 2, roomB: 3, poweredBy: 'brk-2', label: 'TESLA DOOR' },
      ],
      elevators: [
        { id: 'elev-l', x: 200, w: 48, minY: 132, maxY: 420, startY: 420, poweredBy: 'brk-3', label: 'CORE ELEVATOR' },
        { id: 'elev-r', x: 624, w: 48, minY: 276, maxY: 420, startY: 420, poweredBy: 'brk-1', label: 'COOLING LIFT' },
      ],
      springs: [
        { id: 'spr-r1', x: 774, y: 420, room: 5, poweredBy: 'brk-1', vy: -310 },
        { id: 'spr-r2', x: 774, y: 276, room: 3, poweredBy: 'brk-2', vy: -310 },
        { id: 'spr-r3', x: 126, y: 132, room: 0, poweredBy: 'brk-3', vy: -295 },
      ],
      conveyors: [
        { id: 'conv-r1', x: 460, y: 276, w: 146, dir: 1, speed: 60, room: 3, poweredBy: 'brk-2' },
      ],
      zappers: [
        { id: 'zap-r1', x: 540, y: 420, w: 58, room: 5, poweredBy: 'brk-1' },
        { id: 'zap-r2', x: 400, y: 132, w: 64, room: 0, poweredBy: 'brk-3' },
      ],
      breakers: [
        {
          id: 'brk-1', room: 2, x: 356, y: 214, puzzleKind: 'pipes',
          powersRooms: [2, 5],
          powersLabel: 'COOLING BAY, GATE & COOLING LIFT POWERED!',
          panTarget: { x: 620, y: 360 },
          conduit: [[356, 214], [432, 214], [432, 312], [648, 312], [648, 370]],
        },
        {
          id: 'brk-2', room: 5, x: 760, y: 354, puzzleKind: 'sequence',
          powersRooms: [3],
          powersLabel: 'TESLA FOUNDRY & DOOR POWERED!',
          panTarget: { x: 620, y: 210 },
          conduit: [[760, 354], [818, 354], [818, 210], [600, 210]],
        },
        {
          id: 'brk-3', room: 3, x: 760, y: 208, puzzleKind: 'wires',
          powersRooms: [0, 1],
          powersLabel: 'CONTROL DECK & CORE ELEVATOR POWERED!',
          panTarget: { x: 240, y: 110 },
          conduit: [[760, 208], [760, 152], [224, 152], [224, 110]],
        },
      ],
      pickups: [
        { type: 'plug',    x: 334, y: 344, room: 4 },
        { type: 'plug',    x: 520, y: 352, room: 5 },
        { type: 'plug',    x: 530, y: 208, room: 3 },
        { type: 'plug',    x: 138, y: 210, room: 2 },
        { type: 'battery', x: 290, y: 264, room: 2 },
        { type: 'battery', x: 740, y: 408, room: 5 },
        { type: 'battery', x: 740, y: 264, room: 3 },
        { type: 'coil',    x: 340, y: 408, room: 4 },
        { type: 'star',    x: 748, y: 196, room: 3 },
        { type: 'cocoa',   x: 150, y: 264, room: 2 },
        { type: 'cocoa',   x: 560, y: 408, room: 5 },
        { type: 'cocoa',   x: 112, y: 70,  room: 0 },
      ],
      enemies: [
        { type: 'gremlin', x: 310, y: 408, room: 4 },
        { type: 'boo',     x: 290, y: 190, room: 2 },
        { type: 'imp',     x: 240, y: 264, room: 2 },
        { type: 'gremlin', x: 560, y: 408, room: 5 },
        { type: 'crawler', x: 740, y: 408, room: 5 },
        { type: 'gremlin', x: 560, y: 264, room: 3 },
        { type: 'boo',     x: 720, y: 184, room: 3 },
        { type: 'imp',     x: 740, y: 264, room: 3 },
      ],
      boss: {
        name: 'MEGA VOLT-KRAMPUS',
        x: 610, y: 112, room: 1, hp: 22, speed: 78,
        triggerRoom: [0, 1],
      },
      masterTree: { x: 800, y: 120, room: 1 },
    },
  ];

  global.PowerTowerLevels = {
    WORLD_W,
    WORLD_H,
    ROOM_W,
    FLOOR_H,
    ROOM_RECTS,
    TOWERS,
    buildTowerGeometry,
  };
})(window);
