(function (global) {
  'use strict';

  // Logical coordinate system: 480 x 270 (16:9), HUD occupies y = 0..24
  // Vertical platform top surfaces:
  //   Bottom floor: y = 260 (h=10, solid)
  //   Tier 1:       y = 204 (h=8, jump-through)
  //   Tier 2:       y = 146 (h=8, jump-through)
  //   Tier 3:       y = 88  (h=8, jump-through)
  //
  // Mega Boss every 2nd stage:
  //   Stage 02: MEGA HOT DOG
  //   Stage 04: MEGA FRY BOX
  //   Stage 06: MEGA PIZZA SLICE (flying boss!)
  //   Stage 08: MEGA SODA POP
  //   Stage 10: MEGA BURGER (Food-Coma Grand Finale!)

  const STAGES = [
    // ===== STAGE 01: SWEATER LANE (Warm-up bowling showcase) =====
    {
      number: 1,
      name: 'SWEATER LANE',
      theme: 'village',
      subtitle: 'FREEZE & BOWL THE FAST FOOD!',
      wrapSides: false,
      santaNapping: false,
      bgTint: '#0e1526',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 112, y: 242 },
        { x: 352, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 196, h: 8 },
        { x: 284, y: 204, w: 196, h: 8 },
        { x: 46, y: 146, w: 388, h: 8 },
        { x: 0, y: 88, w: 144, h: 8 },
        { x: 196, y: 88, w: 88, h: 8 },
        { x: 336, y: 88, w: 144, h: 8 },
      ],
      ladders: [
        { x: 44, yTop: 204, yBottom: 260, w: 18, slant: -8 },
        { x: 418, yTop: 204, yBottom: 260, w: 18, slant: 8 },
        { x: 118, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 344, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 76, yTop: 88, yBottom: 146, w: 18, slant: -8 },
        { x: 386, yTop: 88, yBottom: 146, w: 18, slant: 8 },
      ],
      enemies: [
        { type: 'burger', x: 96, y: 188, dir: 1 },
        { type: 'burger', x: 368, y: 188, dir: -1 },
        { type: 'hotdog', x: 180, y: 132, dir: 1 },
        { type: 'hotdog', x: 296, y: 132, dir: -1 },
        { type: 'burger', x: 64, y: 72, dir: 1 },
      ],
    },

    // ===== STAGE 02: BOSS #1 — MEGA HOT DOG! =====
    {
      number: 2,
      name: 'HOT DOG HAVOC',
      theme: 'villageBoss',
      subtitle: 'BOSS: TOPPLE THE BOUNCING MEGA HOT DOG!',
      isBossStage: true,
      wrapSides: false,
      santaNapping: false,
      bgTint: '#1a1222',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 86, y: 242 },
        { x: 378, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 164, h: 8 },
        { x: 202, y: 204, w: 76, h: 8 },
        { x: 316, y: 204, w: 164, h: 8 },
        { x: 40, y: 146, w: 400, h: 8 },
        { x: 0, y: 88, w: 144, h: 8 },
        { x: 196, y: 88, w: 88, h: 8 },
        { x: 336, y: 88, w: 144, h: 8 },
      ],
      ladders: [
        { x: 36, yTop: 204, yBottom: 260, w: 18, slant: -8 },
        { x: 426, yTop: 204, yBottom: 260, w: 18, slant: 8 },
        { x: 120, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 342, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 76, yTop: 88, yBottom: 146, w: 18, slant: -6 },
        { x: 386, yTop: 88, yBottom: 146, w: 18, slant: 6 },
      ],
      enemies: [
        { type: 'megahotdog', x: 226, y: 126, dir: 1 },
        { type: 'hotdog', x: 80, y: 190, dir: 1 },
        { type: 'hotdog', x: 384, y: 190, dir: -1 },
        { type: 'burger', x: 64, y: 72, dir: 1 },
      ],
    },

    // ===== STAGE 03: FRY-DAY NIGHT (Zigzag ramps + Fry-Boxes & Pizza) =====
    {
      number: 3,
      name: 'FRY-DAY NIGHT',
      theme: 'diner',
      subtitle: 'DODGE FLYING FRIES & PIZZA!',
      wrapSides: false,
      santaNapping: false,
      bgTint: '#101428',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 84, y: 242 },
        { x: 146, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 360, h: 8 },
        { x: 414, y: 204, w: 66, h: 8 },
        { x: 0, y: 146, w: 66, h: 8 },
        { x: 120, y: 146, w: 360, h: 8 },
        { x: 0, y: 88, w: 158, h: 8 },
        { x: 196, y: 88, w: 88, h: 8 },
        { x: 322, y: 88, w: 158, h: 8 },
      ],
      ladders: [
        { x: 314, yTop: 204, yBottom: 260, w: 18, slant: 8 },
        { x: 34, yTop: 204, yBottom: 260, w: 18, slant: -8 },
        { x: 148, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 432, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 34, yTop: 88, yBottom: 146, w: 18, slant: 8 },
        { x: 356, yTop: 88, yBottom: 146, w: 18, slant: -8 },
      ],
      enemies: [
        { type: 'hotdog', x: 230, y: 190, dir: -1 },
        { type: 'frybox', x: 280, y: 188, dir: -1 },
        { type: 'burger', x: 180, y: 130, dir: 1 },
        { type: 'frybox', x: 386, y: 130, dir: -1 },
        { type: 'pizza', x: 120, y: 66, dir: 1 },
        { type: 'burger', x: 382, y: 72, dir: -1 },
      ],
    },

    // ===== STAGE 04: BOSS #2 — MEGA FRY BOX! =====
    {
      number: 4,
      name: 'CRISPY CRATER',
      theme: 'diner',
      subtitle: 'BOSS: DODGE THE MEGA FRY BOX 3-FRY VOLLEY!',
      isBossStage: true,
      wrapSides: false,
      santaNapping: false,
      bgTint: '#1c161f',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 96, y: 242 },
        { x: 368, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 186, h: 8 },
        { x: 294, y: 204, w: 186, h: 8 },
        { x: 76, y: 146, w: 328, h: 8 },
        { x: 0, y: 88, w: 136, h: 8 },
        { x: 192, y: 88, w: 96, h: 8 },
        { x: 344, y: 88, w: 136, h: 8 },
      ],
      ladders: [
        { x: 42, yTop: 204, yBottom: 260, w: 18, slant: -6 },
        { x: 420, yTop: 204, yBottom: 260, w: 18, slant: 6 },
        { x: 124, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 338, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 88, yTop: 88, yBottom: 146, w: 18, slant: -8 },
        { x: 374, yTop: 88, yBottom: 146, w: 18, slant: 8 },
      ],
      enemies: [
        { type: 'megafrybox', x: 226, y: 120, dir: -1 },
        { type: 'frybox', x: 64, y: 72, dir: 1 },
        { type: 'frybox', x: 396, y: 72, dir: -1 },
        { type: 'hotdog', x: 132, y: 190, dir: 1 },
        { type: 'hotdog', x: 330, y: 190, dir: -1 },
      ],
    },

    // ===== STAGE 05: SWEATER STREET (Classic knit arena homage!) =====
    {
      number: 5,
      name: 'SWEATER STREET',
      theme: 'sweater',
      subtitle: 'CLASSIC KNIT ARENA - COMBO TIME!',
      wrapSides: false,
      santaNapping: false,
      bgTint: '#0d1424',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 150, y: 186 },
        { x: 294, y: 186 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 480, h: 8 },
        { x: 0, y: 146, w: 480, h: 8 },
        { x: 0, y: 88, w: 154, h: 8 },
        { x: 196, y: 88, w: 88, h: 8 },
        { x: 326, y: 88, w: 154, h: 8 },
      ],
      ladders: [
        { x: 96, yTop: 204, yBottom: 260, w: 18, slant: -10 },
        { x: 366, yTop: 204, yBottom: 260, w: 18, slant: 10 },
        { x: 30, yTop: 146, yBottom: 204, w: 18, slant: 10 },
        { x: 432, yTop: 146, yBottom: 204, w: 18, slant: -10 },
        { x: 52, yTop: 88, yBottom: 146, w: 18, slant: 10 },
        { x: 410, yTop: 88, yBottom: 146, w: 18, slant: -10 },
      ],
      enemies: [
        { type: 'soda', x: 152, y: 242, dir: 1 },
        { type: 'burger', x: 196, y: 242, dir: 1 },
        { type: 'hotdog', x: 318, y: 246, dir: -1 },
        { type: 'hotdog', x: 374, y: 190, dir: -1 },
        { type: 'frybox', x: 214, y: 130, dir: 1 },
        { type: 'burger', x: 332, y: 130, dir: -1 },
        { type: 'pizza', x: 136, y: 74, dir: 1 },
        { type: 'soda', x: 356, y: 72, dir: -1 },
      ],
    },

    // ===== STAGE 06: BOSS #3 — MEGA PIZZA SLICE! (Flying Boss!) =====
    {
      number: 6,
      name: 'PEPPERONI SKY',
      theme: 'pizzaSky',
      subtitle: 'BOSS: GROUND THE FLYING MEGA PIZZA SLICE!',
      isBossStage: true,
      wrapSides: true,
      santaNapping: false,
      bgTint: '#1a1529',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 108, y: 242 },
        { x: 356, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 152, h: 8 },
        { x: 186, y: 204, w: 108, h: 8 },
        { x: 328, y: 204, w: 152, h: 8 },
        { x: 52, y: 146, w: 156, h: 8 },
        { x: 272, y: 146, w: 156, h: 8 },
        { x: 0, y: 88, w: 126, h: 8 },
        { x: 192, y: 88, w: 96, h: 8 },
        { x: 354, y: 88, w: 126, h: 8 },
      ],
      ladders: [
        { x: 36, yTop: 204, yBottom: 260, w: 18, slant: 0 },
        { x: 426, yTop: 204, yBottom: 260, w: 18, slant: 0 },
        { x: 108, yTop: 146, yBottom: 204, w: 18, slant: 6 },
        { x: 354, yTop: 146, yBottom: 204, w: 18, slant: -6 },
        { x: 74, yTop: 88, yBottom: 146, w: 18, slant: -6 },
        { x: 388, yTop: 88, yBottom: 146, w: 18, slant: 6 },
      ],
      enemies: [
        { type: 'megapizza', x: 226, y: 112, dir: 1 },
        { type: 'pizza', x: 86, y: 104, dir: 1 },
        { type: 'pizza', x: 372, y: 104, dir: -1 },
        { type: 'burger', x: 226, y: 188, dir: 1 },
      ],
    },

    // ===== STAGE 07: SODA POP TOWER (Wraparound bowling mayhem!) =====
    {
      number: 7,
      name: 'SODA POP TOWER',
      theme: 'sodaFactory',
      subtitle: 'SIDE EDGES WRAP AROUND!',
      wrapSides: true,
      santaNapping: false,
      bgTint: '#121329',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 94, y: 242 },
        { x: 370, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 200, h: 10, solid: true },
        { x: 280, y: 260, w: 200, h: 10, solid: true },
        { x: 0, y: 204, w: 140, h: 8 },
        { x: 182, y: 204, w: 116, h: 8 },
        { x: 340, y: 204, w: 140, h: 8 },
        { x: 54, y: 146, w: 156, h: 8 },
        { x: 270, y: 146, w: 156, h: 8 },
        { x: 0, y: 88, w: 120, h: 8 },
        { x: 192, y: 88, w: 96, h: 8 },
        { x: 360, y: 88, w: 120, h: 8 },
      ],
      ladders: [
        { x: 28, yTop: 204, yBottom: 260, w: 18, slant: 0 },
        { x: 434, yTop: 204, yBottom: 260, w: 18, slant: 0 },
        { x: 102, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 360, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 74, yTop: 88, yBottom: 146, w: 18, slant: -6 },
        { x: 388, yTop: 88, yBottom: 146, w: 18, slant: 6 },
      ],
      enemies: [
        { type: 'soda', x: 230, y: 188, dir: 1 },
        { type: 'hotdog', x: 64, y: 190, dir: 1 },
        { type: 'frybox', x: 116, y: 130, dir: 1 },
        { type: 'frybox', x: 344, y: 130, dir: -1 },
        { type: 'soda', x: 394, y: 188, dir: -1 },
        { type: 'pizza', x: 140, y: 74, dir: 1 },
        { type: 'pizza', x: 332, y: 74, dir: -1 },
        { type: 'burger', x: 42, y: 72, dir: 1 },
      ],
    },

    // ===== STAGE 08: BOSS #4 — MEGA SODA POP! =====
    {
      number: 8,
      name: 'FIZZ FACTORY',
      theme: 'sodaFactory',
      subtitle: 'BOSS: COOL DOWN THE MEGA SODA POP!',
      isBossStage: true,
      wrapSides: false,
      santaNapping: false,
      bgTint: '#1b1126',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 80, y: 242 },
        { x: 384, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 170, h: 8 },
        { x: 204, y: 204, w: 72, h: 8 },
        { x: 310, y: 204, w: 170, h: 8 },
        { x: 44, y: 146, w: 392, h: 8 },
        { x: 0, y: 88, w: 146, h: 8 },
        { x: 196, y: 88, w: 88, h: 8 },
        { x: 334, y: 88, w: 146, h: 8 },
      ],
      ladders: [
        { x: 36, yTop: 204, yBottom: 260, w: 18, slant: -8 },
        { x: 426, yTop: 204, yBottom: 260, w: 18, slant: 8 },
        { x: 126, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 336, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 74, yTop: 88, yBottom: 146, w: 18, slant: -8 },
        { x: 388, yTop: 88, yBottom: 146, w: 18, slant: 8 },
      ],
      enemies: [
        { type: 'megasoda', x: 226, y: 118, dir: 1 },
        { type: 'soda', x: 72, y: 188, dir: 1 },
        { type: 'soda', x: 392, y: 188, dir: -1 },
        { type: 'frybox', x: 56, y: 72, dir: 1 },
        { type: 'frybox', x: 404, y: 72, dir: -1 },
      ],
    },

    // ===== STAGE 09: MIDNIGHT BUFFET (All-out snack gauntlet before finale!) =====
    {
      number: 9,
      name: 'MIDNIGHT BUFFET',
      theme: 'banquet',
      subtitle: 'ALL-YOU-CAN-FREEZE FAST FOOD FRENZY!',
      wrapSides: true,
      santaNapping: false,
      bgTint: '#11162a',
      chimney: { x: 240, y: 88 },
      spawns: [
        { x: 118, y: 242 },
        { x: 346, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 200, h: 8 },
        { x: 280, y: 204, w: 200, h: 8 },
        { x: 36, y: 146, w: 174, h: 8 },
        { x: 270, y: 146, w: 174, h: 8 },
        { x: 0, y: 88, w: 144, h: 8 },
        { x: 196, y: 88, w: 88, h: 8 },
        { x: 336, y: 88, w: 144, h: 8 },
      ],
      ladders: [
        { x: 46, yTop: 204, yBottom: 260, w: 18, slant: -6 },
        { x: 416, yTop: 204, yBottom: 260, w: 18, slant: 6 },
        { x: 146, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 316, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 76, yTop: 88, yBottom: 146, w: 18, slant: -8 },
        { x: 386, yTop: 88, yBottom: 146, w: 18, slant: 8 },
      ],
      enemies: [
        { type: 'burger', x: 74, y: 188, dir: 1 },
        { type: 'burger', x: 388, y: 188, dir: -1 },
        { type: 'frybox', x: 96, y: 130, dir: 1 },
        { type: 'frybox', x: 366, y: 130, dir: -1 },
        { type: 'soda', x: 56, y: 72, dir: 1 },
        { type: 'soda', x: 406, y: 72, dir: -1 },
        { type: 'pizza', x: 154, y: 112, dir: 1 },
        { type: 'pizza', x: 312, y: 112, dir: -1 },
        { type: 'hotdog', x: 224, y: 246, dir: 1 },
      ],
    },

    // ===== STAGE 10: FINAL BOSS #5 — MEGA BURGER! (Santa's Food Coma Finale) =====
    {
      number: 10,
      name: 'SANTA IS FULL!',
      theme: 'banquet',
      subtitle: 'FINAL BOSS: TOPPLE THE MEGA BURGER!',
      isBossStage: true,
      wrapSides: false,
      santaNapping: true,
      santaPos: { x: 182, y: 76 },
      bgTint: '#161124',
      chimney: { x: 274, y: 88 },
      spawns: [
        { x: 80, y: 242 },
        { x: 384, y: 242 },
      ],
      platforms: [
        { x: 0, y: 260, w: 480, h: 10, solid: true },
        { x: 0, y: 204, w: 168, h: 8 },
        { x: 206, y: 204, w: 68, h: 8 },
        { x: 312, y: 204, w: 168, h: 8 },
        { x: 36, y: 146, w: 408, h: 8 },
        { x: 0, y: 88, w: 132, h: 8 },
        { x: 174, y: 88, w: 132, h: 8 },
        { x: 348, y: 88, w: 132, h: 8 },
      ],
      ladders: [
        { x: 36, yTop: 204, yBottom: 260, w: 18, slant: -8 },
        { x: 426, yTop: 204, yBottom: 260, w: 18, slant: 8 },
        { x: 124, yTop: 146, yBottom: 204, w: 18, slant: 8 },
        { x: 338, yTop: 146, yBottom: 204, w: 18, slant: -8 },
        { x: 74, yTop: 88, yBottom: 146, w: 18, slant: -8 },
        { x: 388, yTop: 88, yBottom: 146, w: 18, slant: 8 },
      ],
      enemies: [
        { type: 'megaburger', x: 228, y: 118, dir: 1 },
        { type: 'hotdog', x: 74, y: 190, dir: 1 },
        { type: 'hotdog', x: 388, y: 190, dir: -1 },
        { type: 'frybox', x: 54, y: 72, dir: 1 },
        { type: 'soda', x: 408, y: 72, dir: -1 },
        { type: 'pizza', x: 150, y: 110, dir: 1 },
        { type: 'pizza', x: 320, y: 110, dir: -1 },
      ],
    },
  ];

  global.BackupClausLevels = {
    STAGES,
    getStage(index) {
      const base = STAGES[index % STAGES.length];
      const loop = Math.floor(index / STAGES.length) + 1;
      return {
        ...base,
        loop,
        displayNumber: index + 1,
        speedMult: 1 + (loop - 1) * 0.18,
      };
    },
  };
})(window);
