(function (global) {
  'use strict';

  // Logical coordinate system: 480 x 270 (16:9), HUD occupies y = 0..24
  // Vertical platform top surfaces:
  //   Bottom floor: y = 260 (h=10, solid)
  //   Tier 1:       y = 204 (h=8, jump-through)
  //   Tier 2:       y = 146 (h=8, jump-through)
  //   Tier 3:       y = 88  (h=8, jump-through)

  const STAGES = [
    // ===== STAGE 01: SWEATER LANE (Warm-up bowling showcase) =====
    {
      number: 1,
      name: 'SWEATER LANE',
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

    // ===== STAGE 02: FRY-DAY NIGHT (Zigzag ramps + Fry-Boxes & Pizza) =====
    {
      number: 2,
      name: 'FRY-DAY NIGHT',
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

    // ===== STAGE 03: SWEATER STREET (Direct homage to the concept screenshot!) =====
    {
      number: 3,
      name: 'SWEATER STREET',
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

    // ===== STAGE 04: SODA POP TOWER (Wraparound bowling mayhem!) =====
    {
      number: 4,
      name: 'SODA POP TOWER',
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

    // ===== STAGE 05: XMAS OVER?! (Santa's Food Coma Finale + Mega-Burger Boss!) =====
    {
      number: 5,
      name: 'SANTA IS FULL!',
      subtitle: 'TOPPLE THE MEGA-BURGER TO SAVE XMAS!',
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
