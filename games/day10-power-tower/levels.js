(function (global) {
  'use strict';

  // 3 Handcrafted 6-Room (3-Floor x 2-Wing) Side-View Powered Tower Blueprints!
  // Every room introduces a DIFFERENT physical in-world power mechanic — NO repetitive chores:
  //   - Solar Photo-Sensors (aim Flashlight beam to charge!) + Ghost Platforms (materialize in beam!)
  //   - Snowball-Bowling Bumper Switches (freeze a monster & KICK it into the bumper!)
  //   - Shoot-to-Charge Spinning Dynamos (blast wheel to 100% while dodging & fighting!)
  //   - Live Wall Toggle Levers (shoot or flip to trade Floodlights <-> Super Zapper Traps & Reverse Conveyors!)
  //   - Special Master Circuit Box (at most 1 randomized BioShock pipe/wire puzzle on Towers 2 & 3!)
  //   - Interactive Volt-Shield Penthouse Boss (shatter shield via Zapper Lever, bowled minion, or Star!)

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

  function buildTowerGeometry(spec) {
    const solids = [];
    const oneWays = [];
    const T = 12;

    solids.push({ x: 0, y: 0, w: WORLD_W, h: T });
    solids.push({ x: 0, y: WORLD_H - T, w: WORLD_W, h: T });
    solids.push({ x: 0, y: 0, w: T, h: WORLD_H });
    solids.push({ x: WORLD_W - T, y: 0, w: T, h: WORLD_H });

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

    if (!spec.openPenthouse) {
      solids.push({ x: 426, y: 12, w: 12, h: 64 });
      if (spec.f3WallSolid) solids.push({ x: 426, y: 76, w: 12, h: 56 });
    }
    solids.push({ x: 426, y: 144, w: 12, h: 76 });
    if (spec.f2WallSolid) solids.push({ x: 426, y: 220, w: 12, h: 56 });
    solids.push({ x: 426, y: 288, w: 12, h: 76 });
    if (spec.f1WallSolid) solids.push({ x: 426, y: 364, w: 12, h: 56 });

    for (const p of (spec.platforms || [])) {
      oneWays.push({ x: p.x, y: p.y, w: p.w, h: 8 });
    }
    return { solids, oneWays };
  }

  const TOWERS = [
    // =========================================================================
    // TOWER 1: TOY FACTORY POWER HOUSE (ZERO POPUPS — 3 PURE IN-WORLD POWER TOYS!)
    //   Room 1 (F2-L Lobby): Grab Flashlight!
    //   Obj 1 (F1-L Dark Basement): Shine Flashlight to materialize GHOST PLATFORMS & charge SOLAR SENSOR!
    //          -> Powers Basement Right + opens Vault Door #1!
    //   Obj 2 (F1-R Generator Vault): Freeze a Gremlin & KICK IT into the SNOWBALL BUMPER SWITCH!
    //          (Bonus Live Wall Lever flips Lights <-> Super Zapper Trap!)
    //          -> Powers Floor 2 Workshop + Door #2 + Conveyor + Spring Pad!
    //   Obj 3 (F2-R Conveyor Workshop): Blast the SPINNING DYNAMO WHEEL to 100% while riding conveyor/spring!
    //          -> Lights up Penthouse & wakes up the DEAD ELEVATOR!
    //   Finale (F3 Penthouse): Shatter MEGA VOLT-GOLEM's Shield with Penthouse Zapper Lever or Bowled Minion!
    // =========================================================================
    {
      name: 'TOY FACTORY POWER HOUSE',
      palette: {
        bgDark: '#0b1224', bgLit: '#1c2f54', wallMain: '#284573', wallTop: '#4770b0',
        floorTrim: '#c92e36', accent: '#ffd13b',
      },
      winBgm: 'jingleArcade',
      roomNames: ['PENTHOUSE ARENA', 'MASTER TREE HALL', 'FACTORY LOBBY', 'DYNAMO WORKSHOP', 'GHOST BASEMENT', 'BOWLING VAULT'],
      initialLitRooms: [2],
      openPenthouse: true,
      spawn: { x: 86, y: 262 },
      flashlightPos: { x: 168, y: 264 },
      f3Gaps: [[246, 302]],
      f2Gaps: [[58, 94], [246, 302]],
      platforms: [
        // F2-L Lobby
        { x: 118, y: 222, w: 108 },
        { x: 318, y: 214, w: 92 },
        // F1-L Ghost Basement (ledge 1 solid, bridge to Solar Sensor is a GHOST PLATFORM!)
        { x: 110, y: 368, w: 96 },
        { x: 320, y: 356, w: 86 },
        // F1-R Bowling Vault
        { x: 472, y: 364, w: 120 },
        { x: 644, y: 356, w: 136 },
        // F2-R Dynamo Workshop
        { x: 472, y: 222, w: 124 },
        { x: 660, y: 208, w: 134 },
        // F3 Penthouse Boss Arena
        { x: 86,  y: 84, w: 120 },
        { x: 368, y: 78, w: 128 },
        { x: 636, y: 84, w: 120 },
      ],
      // Invisible Ghost Platforms — shine Flashlight beam on them to materialize solid!
      ghostPlatforms: [
        { x: 220, y: 362, w: 88, room: 4 },
      ],
      ladders: [
        { x: 76,  yTop: 274, yBot: 420 },
        { x: 156, yTop: 220, yBot: 276 },
        { x: 146, yTop: 366, yBot: 420 },
        { x: 520, yTop: 362, yBot: 420 },
        { x: 520, yTop: 220, yBot: 276 },
      ],
      doors: [
        { id: 'door-b1', x: 426, y: 364, w: 12, h: 56, roomA: 4, roomB: 5, poweredBy: 'pwr-1', label: 'VAULT DOOR' },
        { id: 'door-f2', x: 426, y: 220, w: 12, h: 56, roomA: 2, roomB: 3, poweredBy: 'pwr-2', label: 'WORKSHOP DOOR' },
      ],
      elevators: [
        { id: 'elev-main', x: 250, w: 48, minY: 132, maxY: 276, startY: 276, poweredBy: 'pwr-3', label: 'PENTHOUSE LIFT' },
      ],
      springs: [
        { id: 'spr-1', x: 748, y: 276, room: 3, poweredBy: 'pwr-2', vy: -312 },
        { id: 'spr-boss', x: 152, y: 132, room: 0, poweredBy: 'pwr-3', vy: -295 },
      ],
      conveyors: [
        { id: 'conv-1', x: 492, y: 276, w: 210, dir: 1, speed: 56, room: 3, poweredBy: 'pwr-2' },
      ],
      zappers: [
        { id: 'zap-1', x: 560, y: 420, w: 66, room: 5, poweredBy: 'lever-v1' },
        { id: 'zap-boss', x: 416, y: 132, w: 72, room: 0, poweredBy: 'lever-boss' },
      ],
      // Live Wall Toggle Levers — shoot or press E/Y mid-fight!
      levers: [
        { id: 'lever-v1',   x: 500, y: 356, room: 5, zapsRoom: 5, label: 'TRAP LEVER', flipsConveyor: null },
        { id: 'lever-w1',   x: 560, y: 214, room: 3, zapsRoom: null, label: 'REV BELT', flipsConveyor: 'conv-1' },
        { id: 'lever-boss', x: 432, y: 70,  room: 0, zapsRoom: 0, label: 'BOSS ZAPPER', flipsConveyor: null },
      ],
      // Obj 1: Solar Photo-Sensor (Aim Flashlight beam!)
      solarSensors: [
        {
          id: 'pwr-1', room: 4, x: 392, y: 342,
          powersRooms: [4, 5],
          powersLabel: 'SOLAR CHARGED! BOWLING VAULT & DOOR #1 OPEN!',
          panTarget: { x: 560, y: 360 },
          conduit: [[392, 342], [392, 304], [432, 304], [580, 304], [580, 360]],
        },
      ],
      // Obj 2: Snowball-Bowling Bumper Switch (Freeze a monster & KICK it into bumper!)
      bowlSwitches: [
        {
          id: 'pwr-2', room: 5, x: 822, y: 404, grateX: 774,
          powersRooms: [3],
          powersLabel: 'BOWL STRIKE! FLOOR 2 DYNAMO WORKSHOP POWERED!',
          panTarget: { x: 610, y: 215 },
          conduit: [[822, 404], [834, 404], [834, 210], [640, 210], [432, 240]],
          respawnPos: { x: 640, y: 408 },
        },
      ],
      // Obj 3: Shoot-to-Charge Spinning Dynamo Wheel!
      dynamos: [
        {
          id: 'pwr-3', room: 3, x: 760, y: 192,
          powersRooms: [0, 1],
          powersLabel: 'DYNAMO 100%! PENTHOUSE & ELEVATOR ONLINE!',
          panTarget: { x: 280, y: 120 },
          conduit: [[760, 192], [760, 154], [274, 154], [274, 120]],
        },
      ],
      breakers: [], // Tower 1 is 100% pure live action — ZERO popup pauses!
      pickups: [
        { type: 'battery', x: 146, y: 356, room: 4 },
        { type: 'battery', x: 520, y: 352, room: 5 },
        { type: 'coil',    x: 688, y: 264, room: 3 }, // Rapid Arc Coil to super-spin the Dynamo!
        { type: 'star',    x: 696, y: 344, room: 5 }, // High-Voltage Overdrive Star!
        { type: 'cocoa',   x: 356, y: 408, room: 4 },
        { type: 'cocoa',   x: 786, y: 264, room: 3 },
        { type: 'cocoa',   x: 110, y: 72,  room: 0 },
      ],
      enemies: [
        { type: 'boo',     x: 310, y: 334, room: 4 },
        { type: 'gremlin', x: 240, y: 408, room: 4 },
        { type: 'gremlin', x: 620, y: 408, room: 5 },
        { type: 'gremlin', x: 700, y: 408, room: 5 },
        { type: 'crawler', x: 600, y: 264, room: 3 },
        { type: 'gremlin', x: 700, y: 196, room: 3 },
        { type: 'boo',     x: 550, y: 184, room: 3 },
      ],
      boss: {
        name: 'MEGA VOLT-GOLEM',
        x: 620, y: 112, room: 1, hp: 14, speed: 64,
        triggerRoom: [0, 1],
        starPos: { x: 140, y: 72 },
      },
      masterTree: { x: 792, y: 120, room: 1 },
    },

    // =========================================================================
    // TOWER 2: CLOCKWORK MANOR (TOP-TO-BOTTOM POWER SURGE + 1 SPECIAL PIPE PUZZLE!)
    //   Start UP TOP in Floor 3 Left (Attic)!
    //   Obj 1 (F3-L Attic): SNOWBALL BUMPER -> sends power ALL THE WAY DOWN to Basement Cellar!
    //   F2-L Dark Gallery: Flashlight reveals GHOST PLATFORMS + charges SOLAR SENSOR to wake Right Lift!
    //   Obj 3 (F1-L Cellar): 1 special MASTER CIRCUIT BOX (BioShock 4x3 Random Pipes!) -> unlocks Penthouse!
    // =========================================================================
    {
      name: 'CLOCKWORK MANOR',
      palette: {
        bgDark: '#120c21', bgLit: '#2d1e47', wallMain: '#59347a', wallTop: '#8858b5',
        floorTrim: '#ffd13b', accent: '#6be6ff',
      },
      winBgm: 'rooftopDash',
      roomNames: ['ATTIC BOWL DECK', 'PENTHOUSE REACTOR', 'GHOST GALLERY', 'TURBINE FOUNDRY', 'CIRCUIT CELLAR', 'LIFT SHAFT'],
      initialLitRooms: [0],
      openPenthouse: false,
      spawn: { x: 74, y: 118 },
      flashlightPos: { x: 158, y: 120 },
      f3Gaps: [[58, 94], [740, 796]],
      f2Gaps: [[190, 226], [740, 796]],
      platforms: [
        { x: 122, y: 80,  w: 124 },
        { x: 274, y: 76,  w: 112 },
        { x: 76,  y: 222, w: 96 },
        { x: 300, y: 214, w: 102 },
        { x: 64,  y: 364, w: 126 },
        { x: 244, y: 356, w: 136 },
        { x: 472, y: 362, w: 136 },
        { x: 626, y: 354, w: 96 },
        { x: 474, y: 220, w: 128 },
        { x: 620, y: 208, w: 98 },
        { x: 476, y: 80,  w: 110 },
        { x: 624, y: 74,  w: 100 },
      ],
      ghostPlatforms: [
        { x: 186, y: 218, w: 102, room: 2 }, // Dark Gallery Ghost Bridge!
      ],
      ladders: [
        { x: 76,  yTop: 130, yBot: 276 },
        { x: 208, yTop: 274, yBot: 420 },
        { x: 130, yTop: 362, yBot: 420 },
        { x: 522, yTop: 218, yBot: 276 },
      ],
      doors: [
        { id: 'door-c1', x: 426, y: 364, w: 12, h: 56, roomA: 4, roomB: 5, poweredBy: 'pwr-1', label: 'CELLAR GATE' },
        { id: 'door-c2', x: 426, y: 76,  w: 12, h: 56, roomA: 0, roomB: 1, poweredBy: 'pwr-3', label: 'REACTOR GATE' },
      ],
      elevators: [
        { id: 'elev-r', x: 744, w: 48, minY: 132, maxY: 420, startY: 420, poweredBy: 'pwr-2', label: 'TURBINE LIFT' },
      ],
      springs: [
        { id: 'spr-c1', x: 360, y: 420, room: 4, poweredBy: 'pwr-1', vy: -305 },
        { id: 'spr-c2', x: 530, y: 276, room: 3, poweredBy: 'pwr-2', vy: -305 },
      ],
      conveyors: [
        { id: 'conv-c1', x: 480, y: 420, w: 220, dir: 1, speed: 58, room: 5, poweredBy: 'pwr-2' },
      ],
      zappers: [
        { id: 'zap-c1', x: 140, y: 420, w: 66, room: 4, poweredBy: 'lever-c1' },
        { id: 'zap-c2', x: 576, y: 132, w: 68, room: 1, poweredBy: 'lever-cboss' },
      ],
      levers: [
        { id: 'lever-c1',    x: 112, y: 356, room: 4, zapsRoom: 4, label: 'TRAP LEVER', flipsConveyor: null },
        { id: 'lever-cboss', x: 524, y: 72,  room: 1, zapsRoom: 1, label: 'BOSS ZAPPER', flipsConveyor: null },
      ],
      bowlSwitches: [
        {
          id: 'pwr-1', room: 0, x: 398, y: 116, grateX: 352,
          powersRooms: [4],
          powersLabel: 'ATTIC STRIKE! BASEMENT CELLAR & GATE POWERED!',
          panTarget: { x: 240, y: 360 },
          conduit: [[398, 116], [412, 116], [412, 310], [210, 310], [210, 370]],
          respawnPos: { x: 240, y: 120 },
        },
      ],
      solarSensors: [
        {
          id: 'pwr-2', room: 2, x: 386, y: 200,
          powersRooms: [2, 5, 3],
          powersLabel: 'GALLERY SOLAR! TURBINE LIFT & FOUNDRY ONLINE!',
          panTarget: { x: 740, y: 340 },
          conduit: [[386, 200], [432, 200], [768, 200], [768, 340]],
        },
      ],
      dynamos: [],
      breakers: [
        {
          id: 'pwr-3', room: 4, x: 312, y: 356, puzzleKind: 'pipes',
          powersRooms: [1],
          powersLabel: 'MASTER CIRCUIT FIXED! PENTHOUSE REACTOR LIT!',
          panTarget: { x: 600, y: 80 },
          conduit: [[312, 356], [432, 356], [432, 152], [600, 152], [600, 80]],
        },
      ],
      pickups: [
        { type: 'plug',    x: 540, y: 350, room: 5 },
        { type: 'plug',    x: 100, y: 352, room: 4 },
        { type: 'battery', x: 116, y: 210, room: 2 },
        { type: 'battery', x: 280, y: 408, room: 4 },
        { type: 'coil',    x: 656, y: 342, room: 5 },
        { type: 'star',    x: 320, y: 264, room: 2 },
        { type: 'cocoa',   x: 112, y: 408, room: 4 },
        { type: 'cocoa',   x: 660, y: 264, room: 3 },
        { type: 'cocoa',   x: 492, y: 68,  room: 1 },
      ],
      enemies: [
        { type: 'gremlin', x: 260, y: 120, room: 0 },
        { type: 'boo',     x: 270, y: 192, room: 2 },
        { type: 'imp',     x: 300, y: 264, room: 2 },
        { type: 'crawler', x: 180, y: 408, room: 4 },
        { type: 'gremlin', x: 590, y: 408, room: 5 },
        { type: 'imp',     x: 650, y: 264, room: 3 },
        { type: 'crawler', x: 560, y: 264, room: 3 },
      ],
      boss: {
        name: 'MEGA DYNAMO NUTCRACKER',
        x: 620, y: 112, room: 1, hp: 18, speed: 70,
        triggerRoom: [1],
        starPos: { x: 668, y: 62 },
      },
      masterTree: { x: 804, y: 120, room: 1 },
    },

    // =========================================================================
    // TOWER 3: NORTH POLE REACTOR (ALL 4 MECHANICS IN ONE EPIC FINALE!)
    //   Obj 1 (F2-L Dark Conduit): Ghost Platforms + Solar Sensor -> powers Cooling Bay + Lift #1!
    //   Obj 2 (F1-R Cooling Bay): Shoot-to-Charge Dynamo -> powers Tesla Foundry + Door #2!
    //   Obj 3 (F2-R Tesla Foundry): Master BioShock 4x4 Random Pipe Box -> powers Penthouse + Core Lift!
    // =========================================================================
    {
      name: 'NORTH POLE REACTOR',
      palette: {
        bgDark: '#07141f', bgLit: '#14364a', wallMain: '#1f5e7a', wallTop: '#3a95ba',
        floorTrim: '#3dff72', accent: '#ffe866',
      },
      winBgm: 'jingleArcade',
      roomNames: ['CONTROL DECK', 'STAR CORE', 'GHOST CONDUIT', 'TESLA FOUNDRY', 'AIRLOCK ENTRY', 'DYNAMO BAY'],
      initialLitRooms: [4],
      openPenthouse: true,
      spawn: { x: 74, y: 406 },
      flashlightPos: { x: 158, y: 408 },
      f3Gaps: [[196, 252], [620, 676]],
      f2Gaps: [[58, 94], [196, 252], [620, 676]],
      platforms: [
        { x: 120, y: 364, w: 120 },
        { x: 280, y: 356, w: 122 },
        { x: 472, y: 364, w: 124 },
        { x: 700, y: 354, w: 124 },
        { x: 96,  y: 222, w: 78 },
        { x: 296, y: 214, w: 112 },
        { x: 472, y: 220, w: 126 },
        { x: 700, y: 208, w: 126 },
        { x: 76,  y: 82,  w: 106 },
        { x: 350, y: 76,  w: 156 },
        { x: 704, y: 82,  w: 112 },
      ],
      ghostPlatforms: [
        { x: 186, y: 218, w: 98, room: 2 },
      ],
      ladders: [
        { x: 76,  yTop: 274, yBot: 420 },
        { x: 156, yTop: 362, yBot: 420 },
        { x: 520, yTop: 362, yBot: 420 },
        { x: 520, yTop: 218, yBot: 276 },
      ],
      doors: [
        { id: 'door-r1', x: 426, y: 364, w: 12, h: 56, roomA: 4, roomB: 5, poweredBy: 'pwr-1', label: 'BAY GATE' },
        { id: 'door-r2', x: 426, y: 220, w: 12, h: 56, roomA: 2, roomB: 3, poweredBy: 'pwr-2', label: 'TESLA DOOR' },
      ],
      elevators: [
        { id: 'elev-l', x: 200, w: 48, minY: 132, maxY: 420, startY: 420, poweredBy: 'pwr-3', label: 'CORE LIFT' },
        { id: 'elev-r', x: 624, w: 48, minY: 276, maxY: 420, startY: 420, poweredBy: 'pwr-1', label: 'BAY LIFT' },
      ],
      springs: [
        { id: 'spr-r1', x: 774, y: 420, room: 5, poweredBy: 'pwr-1', vy: -310 },
        { id: 'spr-r2', x: 774, y: 276, room: 3, poweredBy: 'pwr-2', vy: -310 },
        { id: 'spr-r3', x: 126, y: 132, room: 0, poweredBy: 'pwr-3', vy: -295 },
      ],
      conveyors: [
        { id: 'conv-r1', x: 460, y: 276, w: 146, dir: 1, speed: 60, room: 3, poweredBy: 'pwr-2' },
      ],
      zappers: [
        { id: 'zap-r1', x: 540, y: 420, w: 66, room: 5, poweredBy: 'lever-r1' },
        { id: 'zap-rboss', x: 400, y: 132, w: 72, room: 0, poweredBy: 'lever-rboss' },
      ],
      levers: [
        { id: 'lever-r1',    x: 520, y: 356, room: 5, zapsRoom: 5, label: 'TRAP LEVER', flipsConveyor: null },
        { id: 'lever-rboss', x: 426, y: 68,  room: 0, zapsRoom: 0, label: 'BOSS ZAPPER', flipsConveyor: null },
      ],
      solarSensors: [
        {
          id: 'pwr-1', room: 2, x: 386, y: 198,
          powersRooms: [2, 5],
          powersLabel: 'CONDUIT SOLAR! DYNAMO BAY & LIFT POWERED!',
          panTarget: { x: 620, y: 360 },
          conduit: [[386, 198], [432, 198], [432, 312], [648, 312], [648, 370]],
        },
      ],
      dynamos: [
        {
          id: 'pwr-2', room: 5, x: 760, y: 338,
          powersRooms: [3],
          powersLabel: 'DYNAMO 100%! TESLA FOUNDRY & DOOR OPEN!',
          panTarget: { x: 620, y: 210 },
          conduit: [[760, 338], [818, 338], [818, 210], [600, 210]],
        },
      ],
      bowlSwitches: [],
      breakers: [
        {
          id: 'pwr-3', room: 3, x: 760, y: 208, puzzleKind: 'pipes',
          powersRooms: [0, 1],
          powersLabel: 'REACTOR CIRCUIT! PENTHOUSE & CORE LIFT ONLINE!',
          panTarget: { x: 240, y: 110 },
          conduit: [[760, 208], [760, 152], [224, 152], [224, 110]],
        },
      ],
      pickups: [
        { type: 'plug',    x: 524, y: 206, room: 3 },
        { type: 'plug',    x: 520, y: 352, room: 5 },
        { type: 'battery', x: 290, y: 264, room: 2 },
        { type: 'battery', x: 740, y: 408, room: 5 },
        { type: 'coil',    x: 740, y: 408, room: 5 },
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
        x: 610, y: 112, room: 1, hp: 22, speed: 76,
        triggerRoom: [0, 1],
        starPos: { x: 112, y: 70 },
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
