(function (global) {
  'use strict';

  // OPEN-WORLD NORTH POLE CITY (2400 x 2400) for DAY 11: GRAND THEFT SLEIGH!
  const WORLD_W = 2400;
  const WORLD_H = 2400;
  const ROAD_W = 120;
  const ROAD_LINES = [60, 540, 1020, 1500, 1980, 2340];

  const VEHICLE_DEFS = {
    sleigh: {
      name: 'TURBO SLEIGH', w: 28, h: 15, maxSpd: 265, accel: 290, turn: 3.3, grip: 5.5,
      hp: 100, color: '#e6222c', trim: '#ffd13b', roof: '#b5141c', isPolice: false, mass: 1.0,
    },
    snowmobile: {
      name: 'ROCKET SLED', w: 24, h: 12, maxSpd: 305, accel: 350, turn: 3.9, grip: 6.2,
      hp: 75, color: '#3dff72', trim: '#ffffff', roof: '#1fa845', isPolice: false, mass: 0.75,
    },
    van: {
      name: 'GINGER VAN', w: 34, h: 17, maxSpd: 215, accel: 215, turn: 2.7, grip: 4.8,
      hp: 145, color: '#d98a3b', trim: '#ffffff', roof: '#f7efe0', isPolice: false, mass: 1.5,
    },
    plow: {
      name: 'SNOWPLOW TANK', w: 38, h: 19, maxSpd: 195, accel: 205, turn: 2.3, grip: 5.2,
      hp: 220, color: '#ffd13b', trim: '#252d42', roof: '#e6a817', isPolice: false, mass: 2.6,
    },
    cocoa: {
      name: 'COCOA MONSTER', w: 34, h: 18, maxSpd: 245, accel: 270, turn: 3.0, grip: 5.4,
      hp: 165, color: '#ff6ca8', trim: '#ffe866', roof: '#c43b76', isPolice: false, mass: 1.9,
    },
    police: {
      name: 'ELF CRUISER', w: 30, h: 15, maxSpd: 280, accel: 310, turn: 3.4, grip: 5.8,
      hp: 125, color: '#1b3563', trim: '#ffffff', roof: '#f7f8fc', isPolice: true, mass: 1.25,
    },
    swat: {
      name: 'SWAT PLOW VAN', w: 38, h: 19, maxSpd: 235, accel: 250, turn: 2.5, grip: 5.2,
      hp: 210, color: '#141e33', trim: '#38d9ff', roof: '#223457', isPolice: true, mass: 2.4,
    },
  };

  const PAINT_COLORS = [
    { color: '#e6222c', trim: '#ffd13b', roof: '#b5141c', name: 'CANDY RED' },
    { color: '#29b6f6', trim: '#ffffff', roof: '#0d78b0', name: 'ARCTIC BLUE' },
    { color: '#3dff72', trim: '#ffd13b', roof: '#1c9e42', name: 'ELF NEON' },
    { color: '#ffd13b', trim: '#d92128', roof: '#c98e12', name: 'SOLID GOLD' },
    { color: '#b06bff', trim: '#6be6ff', roof: '#692ea8', name: 'AURORA PURPLE' },
    { color: '#ff77a8', trim: '#ffffff', roof: '#c43b76', name: 'PEPPERMINT' },
  ];

  const RADIO_STATIONS = [
    { name: 'JINGLE BEATS FM', track: 'jingleArcade' },
    { name: 'ROOFTOP TURBO FM', track: 'rooftopDash' },
    { name: 'SNOW DRIFT FM', track: 'survivorBlitz' },
    { name: 'DARK XMAS FM', track: 'blackout' },
    { name: 'RADIO OFF', track: null },
  ];

  function isOnRoad(x, y) {
    const half = ROAD_W / 2;
    for (let i = 0; i < ROAD_LINES.length; i++) {
      if (Math.abs(x - ROAD_LINES[i]) <= half || Math.abs(y - ROAD_LINES[i]) <= half) return true;
    }
    return false;
  }

  function buildCity() {
    const buildings = [];
    const parks = [];
    const garages = [];
    const ramps = [];
    const phoneBooths = [];
    const dropZones = [];
    const snowmen = [];
    const trees = [];

    const blockSpec = [
      [
        { name: 'ELF GARAGE', kind: 'garage', col: '#2d5a47', roof: '#3dff72' },
        { name: 'TOY MART',   kind: 'mall',   col: '#8a2538', roof: '#d93848', h: 52 },
        { name: 'NORTH PD',   kind: 'pd',     col: '#1e3a66', roof: '#3876c9', h: 58 },
        { name: 'SNOW BANK',  kind: 'bank',   col: '#384b6e', roof: '#7898c9', h: 64 },
        { name: 'CANDY CLUB', kind: 'club',   col: '#5e2366', roof: '#c94be0', h: 48 },
      ],
      [
        { name: 'COCOA CAFE', kind: 'cafe',   col: '#6e3f2a', roof: '#c97b4b', h: 40 },
        { name: 'ELF LOFTS',  kind: 'apt',    col: '#2d4766', roof: '#5a82b0', h: 56 },
        { name: 'PINE PARK',  kind: 'park' },
        { name: 'SLEIGH INC', kind: 'corp',   col: '#264f47', roof: '#429e88', h: 68 },
        { name: 'ICICLE INN', kind: 'hotel',  col: '#2b527a', roof: '#6be6ff', h: 60 },
      ],
      [
        { name: 'WORKSHOP',   kind: 'fact',   col: '#7a3b26', roof: '#c95c38', h: 48 },
        { name: 'SANTA HQ',   kind: 'hq',     col: '#9e1c26', roof: '#e63946', h: 74 },
        { name: 'STAR PLAZA', kind: 'plaza',  col: '#2a3d66', roof: '#ffd13b', h: 50 },
        { name: 'PAY N WRAP', kind: 'garage', col: '#255e43', roof: '#3dff72' },
        { name: 'GINGER BKR', kind: 'bakery', col: '#7d4a26', roof: '#e69b4c', h: 44 },
      ],
      [
        { name: 'FROST DOCK', kind: 'dock',   col: '#1e425e', roof: '#478cb8', h: 42 },
        { name: 'TINSEL TWR', kind: 'tower',  col: '#4a2966', roof: '#9856d4', h: 66 },
        { name: 'GIFT DEPOT', kind: 'depot',  col: '#2a593a', roof: '#44ad62', h: 46 },
        { name: 'XMAS CINEMA', kind: 'cinema', col: '#802030', roof: '#ff4d6a', h: 54 },
        { name: 'SNOW PARK',  kind: 'park' },
      ],
      [
        { name: 'ICE PORT',   kind: 'port',   col: '#214259', roof: '#4f8db8', h: 42 },
        { name: 'POLAR EXP',  kind: 'rail',   col: '#6e2828', roof: '#c44545', h: 50 },
        { name: 'SLEIGH STRIP', kind: 'strip', col: '#2d3b54', roof: '#6b82ab', h: 44 },
        { name: 'ELF TOWER',  kind: 'tower',  col: '#264d47', roof: '#46a897', h: 62 },
        { name: 'WRAP LAB',   kind: 'lab',    col: '#3b3366', roof: '#7c6de0', h: 52 },
      ],
    ];

    for (let br = 0; br < 5; br++) {
      for (let bc = 0; bc < 5; bc++) {
        const x0 = ROAD_LINES[bc] + ROAD_W / 2;
        const y0 = ROAD_LINES[br] + ROAD_W / 2;
        const x1 = ROAD_LINES[bc + 1] - ROAD_W / 2;
        const y1 = ROAD_LINES[br + 1] - ROAD_W / 2;
        const bw = x1 - x0;
        const bh = y1 - y0;
        const spec = blockSpec[br][bc];
        const sx = x0 + 24, sy = y0 + 24, sw = bw - 48, sh = bh - 48;

        if (spec.kind === 'park') {
          parks.push({ x: sx, y: sy, w: sw, h: sh, name: spec.name, cx: sx + sw / 2, cy: sy + sh / 2 });
          trees.push({ x: sx + sw / 2, y: sy + sh / 2, giant: true });
          trees.push({ x: sx + 44, y: sy + 44, giant: false });
          trees.push({ x: sx + sw - 44, y: sy + 44, giant: false });
          trees.push({ x: sx + 44, y: sy + sh - 44, giant: false });
          trees.push({ x: sx + sw - 44, y: sy + sh - 44, giant: false });
          snowmen.push({ x: sx + sw / 2 - 64, y: sy + sh / 2 + 40, alive: true });
          snowmen.push({ x: sx + sw / 2 + 64, y: sy + sh / 2 - 40, alive: true });
          continue;
        }

        if (spec.kind === 'garage') {
          const gW = Math.min(180, sw - 20), gH = Math.min(130, sh - 60);
          const gx = sx + (sw - gW) / 2, gy = sy + 12;
          buildings.push({ x: gx, y: gy, w: gW, h: gH, height: 38, color: spec.col, roof: spec.roof, name: "PAY 'N' WRAP" });
          garages.push({ x: gx + gW / 2, y: gy + gH + 34, rx: 44, ry: 28, name: "PAY 'N' WRAP" });
          snowmen.push({ x: sx + 20, y: sy + sh - 20, alive: true });
          continue;
        }

        if (sw >= 260 && sh >= 260 && (bc + br) % 2 === 1) {
          const halfW = Math.floor((sw - 28) / 2);
          buildings.push({
            x: sx, y: sy, w: halfW, h: sh,
            height: spec.h || 50, color: spec.col, roof: spec.roof, name: spec.name,
          });
          buildings.push({
            x: sx + halfW + 28, y: sy + 18, w: halfW, h: sh - 36,
            height: Math.max(34, (spec.h || 50) - 12), color: '#2b3e5e', roof: '#4e6fa6', name: '',
          });
        } else {
          buildings.push({
            x: sx + 8, y: sy + 8, w: sw - 16, h: sh - 16,
            height: spec.h || 52, color: spec.col, roof: spec.roof, name: spec.name,
          });
        }

        dropZones.push({ x: x0 + bw / 2, y: y1 + 10, label: spec.name });
        if ((bc + br) % 2 === 0) snowmen.push({ x: x0 + 12, y: y0 + 12, alive: true });
      }
    }

    ramps.push(
      { x: 1020, y: 310, w: 38, h: 48, dirX: 0, dirY: -1 },
      { x: 1500, y: 780, w: 38, h: 48, dirX: 0, dirY: 1 },
      { x: 780,  y: 1020, w: 48, h: 38, dirX: 1, dirY: 0 },
      { x: 1740, y: 1500, w: 48, h: 38, dirX: -1, dirY: 0 },
      { x: 540,  y: 1740, w: 38, h: 48, dirX: 0, dirY: -1 },
      { x: 1260, y: 1980, w: 48, h: 38, dirX: 1, dirY: 0 }
    );

    phoneBooths.push(
      { id: 0, x: 1096, y: 1096, label: 'ELF PAYPHONE' },
      { id: 1, x: 944,  y: 1424, label: 'SANTA HOTLINE' },
      { id: 2, x: 1576, y: 944,  label: 'NORTH POLE OPS' },
      { id: 3, x: 616,  y: 1096, label: 'TOY BOSS CALL' }
    );

    return {
      WORLD_W, WORLD_H, ROAD_W, ROAD_LINES,
      buildings, parks, garages, ramps, phoneBooths, dropZones, snowmen, trees,
    };
  }

  global.GrandTheftSleighCity = {
    WORLD_W, WORLD_H, ROAD_W, ROAD_LINES,
    VEHICLE_DEFS, PAINT_COLORS, RADIO_STATIONS,
    isOnRoad, buildCity,
  };
})(window);
