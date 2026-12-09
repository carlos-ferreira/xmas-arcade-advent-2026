(function (global) {
  'use strict';

  // Logical screen: 480 x 270 (HUD y=0..24, House cutaway y=62..236, Gadget bar y=236..270)
  // Standard 2-story house floors:
  //   Floor 0 (Upstairs):   top surface y = 148, ceiling y = 70
  //   Floor 1 (Downstairs): top surface y = 236, ceiling y = 156
  // Grand Finale 3-story mansion floors:
  //   Floor 0 (Attic):      y = 118 (ceil 62)
  //   Floor 1 (Bedrooms):   y = 180 (ceil 124)
  //   Floor 2 (Vault):      y = 242 (ceil 186)

  const HOUSES = [
    // ===== HOUSE 01: COZY COTTAGE (Friendly stealth intro) =====
    {
      number: 1,
      name: 'COZY COTTAGE',
      theme: 'cottage',
      subtitle: 'CROUCH BEHIND COUCHES & TOSS DOG TREATS!',
      stories: 2,
      bounds: { left: 26, right: 454, roofY: 70 },
      floors: [
        { y: 148, ceilY: 70, wallColor: '#2c2238', trimColor: '#5c3c24' },
        { y: 236, ceilY: 156, wallColor: '#362328', trimColor: '#6b4226' },
      ],
      chimney: { x: 64, floor: 0, roofX: 64 },
      sleighX: 102,
      gadgets: { treat: 3, emp: 2, smoke: 2 },
      stairs: [
        { x: 122, w: 26, topFloor: 0, botFloor: 1 },
        { x: 344, w: 26, topFloor: 0, botFloor: 1 },
      ],
      doors: [
        { x: 256, floor: 0, open: false },
      ],
      covers: [
        { x: 176, w: 28, h: 16, floor: 0 },
        { x: 184, w: 34, h: 16, floor: 1 },
      ],
      trees: [
        { x: 422, floor: 0 },
        { x: 420, floor: 1 },
      ],
      fuseBoxes: [
        { x: 382, floor: 0, targetFloor: 0, duration: 14 },
      ],
      cameras: [
        { x: 318, floor: 0, dir: -1, sweep: true, range: 92 },
      ],
      lasers: [],
      dogs: [
        { x: 292, floor: 1, minX: 230, maxX: 376, dir: -1, speed: 34 },
      ],
      kids: [],
      roombas: [],
      legos: [],
      squeaks: [
        { x: 204, w: 38, floor: 0 },
      ],
      cats: [],
      pickups: [
        { type: 'cookie', x: 56, floor: 1 },
      ],
    },

    // ===== HOUSE 02: LEGO LANE (Kids, LEGOs, Squeaks & Roomba) =====
    {
      number: 2,
      name: 'LEGO LANE',
      theme: 'suburb',
      subtitle: 'JUMP OVER LEGOS & SNEAK PAST FLASHLIGHTS!',
      stories: 2,
      bounds: { left: 26, right: 454, roofY: 70 },
      floors: [
        { y: 148, ceilY: 70, wallColor: '#25283d', trimColor: '#5c3c24' },
        { y: 236, ceilY: 156, wallColor: '#33252d', trimColor: '#6b4226' },
      ],
      chimney: { x: 58, floor: 0, roofX: 58 },
      sleighX: 98,
      gadgets: { treat: 3, emp: 2, smoke: 3 },
      stairs: [
        { x: 102, w: 26, topFloor: 0, botFloor: 1 },
        { x: 356, w: 26, topFloor: 0, botFloor: 1 },
      ],
      doors: [
        { x: 170, floor: 0, open: true },
      ],
      covers: [
        { x: 242, w: 28, h: 16, floor: 0 },
        { x: 238, w: 34, h: 16, floor: 1 },
      ],
      trees: [
        { x: 422, floor: 0 },
        { x: 64, floor: 1 },
        { x: 424, floor: 1 },
      ],
      fuseBoxes: [],
      cameras: [],
      lasers: [],
      dogs: [
        { x: 348, floor: 1, minX: 288, maxX: 396, dir: -1, speed: 38 },
      ],
      kids: [
        { x: 146, floor: 0, dir: 1, range: 112, peekPeriod: 4.8 },
      ],
      roombas: [
        { x: 196, floor: 1, minX: 136, maxX: 274, dir: 1, speed: 46 },
      ],
      legos: [
        { x: 158, w: 24, floor: 1 },
        { x: 306, w: 22, floor: 0 },
      ],
      squeaks: [
        { x: 278, w: 42, floor: 0 },
        { x: 102, w: 36, floor: 1 },
      ],
      cats: [],
      pickups: [
        { type: 'cookie', x: 214, floor: 0 },
        { type: 'cookie', x: 254, floor: 1 },
      ],
    },

    // ===== HOUSE 03: LASER LODGE (Motion Lasers & Fuse Box Heist) =====
    {
      number: 3,
      name: 'LASER LODGE',
      theme: 'lodge',
      subtitle: 'FLIP BLUE FUSE BOXES OR EMP MOTION LASERS!',
      stories: 2,
      bounds: { left: 26, right: 454, roofY: 70 },
      floors: [
        { y: 148, ceilY: 70, wallColor: '#202b3b', trimColor: '#5c3c24' },
        { y: 236, ceilY: 156, wallColor: '#2e2230', trimColor: '#6b4226' },
      ],
      chimney: { x: 62, floor: 0, roofX: 62 },
      sleighX: 102,
      gadgets: { treat: 3, emp: 3, smoke: 2 },
      stairs: [
        { x: 114, w: 26, topFloor: 0, botFloor: 1 },
        { x: 312, w: 26, topFloor: 0, botFloor: 1 },
      ],
      doors: [
        { x: 160, floor: 1, open: false },
      ],
      covers: [
        { x: 238, w: 28, h: 16, floor: 0 },
        { x: 268, w: 32, h: 16, floor: 1 },
      ],
      trees: [
        { x: 422, floor: 0 },
        { x: 60, floor: 1 },
        { x: 422, floor: 1 },
      ],
      fuseBoxes: [
        { x: 372, floor: 0, targetFloor: 'all', duration: 11 },
      ],
      cameras: [
        { x: 344, floor: 0, dir: -1, sweep: true, range: 95 },
      ],
      lasers: [
        { x1: 156, y1: 116, x2: 224, y2: 142, floor: 0, period: 3.4, phase: 0 },
        { x1: 186, y1: 204, x2: 254, y2: 230, floor: 1, period: 0, phase: 0 },
      ],
      dogs: [
        { x: 334, floor: 1, minX: 274, maxX: 392, dir: -1, speed: 40 },
      ],
      kids: [],
      roombas: [
        { x: 96, floor: 1, minX: 82, maxX: 146, dir: 1, speed: 48 },
      ],
      legos: [
        { x: 280, w: 20, floor: 0 },
      ],
      squeaks: [
        { x: 196, w: 36, floor: 0 },
      ],
      cats: [],
      pickups: [
        { type: 'cookie', x: 218, floor: 1 },
      ],
    },

    // ===== HOUSE 04: SUBURBAN SMART-HOME (Homage to our Concept Screenshot!) =====
    {
      number: 4,
      name: 'SMART-HOME',
      theme: 'smarthome',
      subtitle: 'KID FLASHLIGHT, LASERS, CAM, DOG & ROOMBA!',
      stories: 2,
      bounds: { left: 26, right: 454, roofY: 70 },
      floors: [
        { y: 148, ceilY: 70, wallColor: '#2d2433', trimColor: '#664026' },
        { y: 236, ceilY: 156, wallColor: '#3a2723', trimColor: '#75492a' },
      ],
      chimney: { x: 60, floor: 0, roofX: 118 },
      sleighX: 48,
      gadgets: { treat: 3, emp: 3, smoke: 3 },
      stairs: [
        { x: 184, w: 26, topFloor: 0, botFloor: 1 },
        { x: 374, w: 26, topFloor: 0, botFloor: 1 },
      ],
      doors: [
        { x: 152, floor: 0, open: true },
        { x: 146, floor: 1, open: false },
      ],
      covers: [
        { x: 224, w: 28, h: 16, floor: 1 },
        { x: 268, w: 28, h: 16, floor: 0 },
      ],
      trees: [
        { x: 422, floor: 0 },
        { x: 64, floor: 1 },
        { x: 422, floor: 1 },
      ],
      fuseBoxes: [
        { x: 350, floor: 0, targetFloor: 'all', duration: 10 },
      ],
      cameras: [
        { x: 334, floor: 0, dir: -1, sweep: true, range: 96 },
      ],
      lasers: [
        { x1: 214, y1: 102, x2: 338, y2: 140, floor: 0, period: 3.8, phase: 0 },
        { x1: 214, y1: 142, x2: 338, y2: 112, floor: 0, period: 3.8, phase: 1.9 },
      ],
      dogs: [
        { x: 326, floor: 1, minX: 268, maxX: 386, dir: -1, speed: 42 },
      ],
      kids: [
        { x: 124, floor: 0, dir: 1, range: 118, peekPeriod: 4.4 },
      ],
      roombas: [
        { x: 342, floor: 1, minX: 274, maxX: 392, dir: -1, speed: 52 },
      ],
      legos: [
        { x: 248, w: 24, floor: 1 },
        { x: 104, w: 20, floor: 1 },
      ],
      squeaks: [
        { x: 232, w: 34, floor: 0 },
      ],
      cats: [],
      pickups: [
        { type: 'cookie', x: 268, floor: 1 },
        { type: 'pizza', x: 118, floor: 1 },
      ],
    },

    // ===== HOUSE 05: NORTH POLE VAULT MANSION (3-Story Grand Finale!) =====
    {
      number: 5,
      name: 'VAULT MANSION',
      theme: 'mansion',
      subtitle: '3-STORY HEIST! WATCH FOR THE GRUMPY CAT!',
      stories: 3,
      bounds: { left: 26, right: 454, roofY: 62 },
      floors: [
        { y: 118, ceilY: 62, wallColor: '#21253a', trimColor: '#5c3c24' },
        { y: 180, ceilY: 124, wallColor: '#2e2236', trimColor: '#664026' },
        { y: 242, ceilY: 186, wallColor: '#382328', trimColor: '#75492a' },
      ],
      chimney: { x: 58, floor: 0, roofX: 58 },
      sleighX: 98,
      gadgets: { treat: 4, emp: 3, smoke: 3 },
      stairs: [
        { x: 112, w: 24, topFloor: 0, botFloor: 1 },
        { x: 356, w: 24, topFloor: 0, botFloor: 1 },
        { x: 100, w: 24, topFloor: 1, botFloor: 2 },
        { x: 340, w: 24, topFloor: 1, botFloor: 2 },
      ],
      doors: [
        { x: 162, floor: 1, open: true },
        { x: 244, floor: 2, open: false },
      ],
      covers: [
        { x: 222, w: 26, h: 15, floor: 0 },
        { x: 256, w: 28, h: 15, floor: 1 },
        { x: 284, w: 30, h: 15, floor: 2 },
      ],
      trees: [
        { x: 422, floor: 0 },
        { x: 58, floor: 1 },
        { x: 422, floor: 1 },
        { x: 422, floor: 2 },
      ],
      fuseBoxes: [
        { x: 382, floor: 0, targetFloor: 'all', duration: 10 },
        { x: 220, floor: 2, targetFloor: 2, duration: 12 },
      ],
      cameras: [
        { x: 266, floor: 0, dir: -1, sweep: true, range: 88 },
        { x: 320, floor: 2, dir: -1, sweep: true, range: 86 },
      ],
      lasers: [
        { x1: 286, y1: 88, x2: 346, y2: 112, floor: 0, period: 3.2, phase: 0 },
        { x1: 146, y1: 212, x2: 204, y2: 236, floor: 2, period: 0, phase: 0 },
      ],
      dogs: [
        { x: 318, floor: 1, minX: 266, maxX: 392, dir: -1, speed: 44 },
        { x: 332, floor: 2, minX: 268, maxX: 392, dir: 1, speed: 44 },
      ],
      kids: [
        { x: 138, floor: 1, dir: 1, range: 112, peekPeriod: 4.0 },
      ],
      roombas: [
        { x: 178, floor: 2, minX: 132, maxX: 236, dir: 1, speed: 54 },
      ],
      legos: [
        { x: 164, w: 22, floor: 0 },
        { x: 212, w: 22, floor: 2 },
      ],
      squeaks: [
        { x: 196, w: 40, floor: 1 },
      ],
      cats: [
        { x: 192, floor: 0 },
      ],
      pickups: [
        { type: 'cookie', x: 60, floor: 2 },
        { type: 'pizza', x: 234, floor: 1 },
      ],
    },
  ];

  global.SilentNightLevels = {
    HOUSES,
    getHouse(index) {
      return HOUSES[index % HOUSES.length];
    },
  };
})(window);
