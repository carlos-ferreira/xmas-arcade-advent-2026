(function (global) {
  'use strict';

  // Unified Ugly-Christmas-Sweater + Tactical Holiday Pixel Palette
  const PALETTE = {
    '.': null,
    'W': '#f7f8fc', // crisp yarn white
    'w': '#cfd7e6', // shaded white
    'R': '#d92128', // festive red
    'r': '#9c1419', // dark crimson
    'G': '#1fa845', // elf / pine green
    'g': '#126328', // dark pine green
    'N': '#3dff72', // bright night-vision neon green
    'n': '#158f38', // goggle bezel green
    'Y': '#ffd13b', // golden yellow
    'y': '#d69718', // mustard / warm amber
    'O': '#f47b20', // carrot orange
    'B': '#a8642c', // gingerbread / wood brown
    'b': '#5e3415', // dark wood / shadow brown
    'D': '#382112', // dark espresso
    'S': '#f8c39b', // skin
    's': '#d99870', // shaded skin
    'K': '#141926', // ink black / coal
    'C': '#6be6ff', // ice cyan / EMP
    'c': '#2587c9', // steel blue / fuse box
    'P': '#ff77a8', // rosy cheek / peppermint pink
    'L': '#56d13f', // burger lettuce green
    'M': '#6b331d', // burger patty brown
    'T': '#e8412c', // tomato / brick red
    't': '#9e2618', // dark brick
    'A': '#9aa8c2', // metallic silver
    'a': '#505c73', // dark metallic
  };

  function bakeSprite(rows, paletteOverride) {
    const h = rows.length;
    const w = rows[0].length;
    const pal = paletteOverride ? Object.assign({}, PALETTE, paletteOverride) : PALETTE;
    function build(flipX) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      for (let y = 0; y < h; y++) {
        const row = rows[y];
        for (let x = 0; x < w; x++) {
          const col = pal[row[x]];
          if (!col) continue;
          ctx.fillStyle = col;
          ctx.fillRect(flipX ? w - 1 - x : x, y, 1, 1);
        }
      }
      return c;
    }
    return { w, h, right: build(false), left: build(true) };
  }

  // Shared reusable holiday sprites across ALL 30 Advent Calendar games!
  const COMMON_ROWS = {
    heart: [
      '.RR..RR.',
      'RRRRRRRR',
      'RRWRRRRR',
      'RRRRRRRR',
      '.RRRRRR.',
      '..RRRR..',
      '...RR...',
    ],
    heartEmpty: [
      '.rr..rr.',
      'rr....rr',
      'r......r',
      'rr....rr',
      '.rr..rr.',
      '..rr.r..',
      '...rr...',
    ],
    present: [
      '...YY..YY...',
      '..YYYYYYYY..',
      '.RRRRYYRRRR.',
      '.RRRRYYRRRR.',
      '.YYYYYYYYYY.',
      '.RRRRYYRRRR.',
      '.RRRRYYRRRR.',
      '.rrrrYYrrrr.',
    ],
    giftSmall: [
      '..YY..YY..',
      '.YYYYYYYY.',
      'RRRRYYRRRR',
      'YYYYYYYYYY',
      'RRRRYYRRRR',
      'rrrrYYrrrr',
    ],
    cocoa: [
      '..w..w..w...',
      '...w..w.....',
      '.WWWWWWWW...',
      '.WbbbbbbWW..',
      '.RRRRRRRRWW.',
      '.RRRRRRRR.W.',
      '.RRRRRRRRWW.',
      '.rrrrrrrr...',
    ],
    star: [
      '....YY....',
      '....YY....',
      '..YYYYYY..',
      'YYYYWWYYYY',
      '.YYYYYYYY.',
      '..YYYYYY..',
      '.YYY..YYY.',
      '.yy....yy.',
    ],
    padlock: [
      '..YYYY..',
      '.YY..YY.',
      '.YY..YY.',
      'YYYYYYYY',
      'YYYKKYYY',
      'YYYKKYYY',
      'YYYYYYYY',
      'yyyyyyyy',
    ],
    sleigh: [
      '..................YYYY',
      '..RRR..GG........YY...',
      '.RRRRRGGGG......YY....',
      'RRRRRRRRRRR....YY.....',
      'RRRRRRRRRRRR..YY......',
      '.RRRRRRRRRRRRRY.......',
      '..rrrrrrrrrrrY........',
      '....Y.....Y...........',
      '..YYYYYYYYYYYYYYYY....',
    ],
    santaSleep: [
      '............RRRRRRRRRRRR..............',
      '..........RRRRRRRRRRRRRRRR............',
      '.........RRRRRRRRRRRRRRRRRR...........',
      '.......RRRRRRRRRRWRRRRRRRRRR..........',
      '....WWWRRRRRRRRRWWRRRRRRRRRRR.........',
      '...WWWWWSSSSSSSRWWRRRRRRRRRRRR........',
      '..WWWWWSSKSSKSSWWWRRRRRRRRRRRRR.......',
      '..WWWWWSSSPPPSSWWWRRRRRRYRRRRRRR......',
      '..WWWWWWSSSSSSWWWWRRRRRYYRRRRRRRR.....',
      '...WWWWWWWWWWWWWWWRRRRRRYRRRRRRbbb....',
      '....WWWWWWWWWWWWWRRRRRRRRRRRRRbbbb....',
      '.....WWWWWWWWWW..rrrrrrrrrrrrrbbbb....',
    ],
  };

  const knitOverlayCache = new Map();
  let commonBaked = null;

  const XmasSprites = {
    PALETTE,
    bakeSprite,

    bakeBank(defs, paletteOverride) {
      const out = {};
      Object.keys(defs).forEach((k) => {
        const val = defs[k];
        out[k] = Array.isArray(val[0])
          ? val.map((frame) => bakeSprite(frame, paletteOverride))
          : bakeSprite(val, paletteOverride);
      });
      return out;
    },

    common() {
      if (!commonBaked) commonBaked = this.bakeBank(COMMON_ROWS);
      return commonBaked;
    },

    drawSprite(ctx, sp, x, y, facingRight = true, scale = 1) {
      const img = facingRight ? sp.right : sp.left;
      ctx.drawImage(img, Math.round(x), Math.round(y), sp.w * scale, sp.h * scale);
    },

    drawGirder(ctx, x, y, w, h = 8) {
      const rx = Math.round(x), ry = Math.round(y), rw = Math.round(w);
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, h);
      ctx.clip();
      ctx.fillStyle = '#f7f8fc';
      ctx.fillRect(rx, ry, rw, h);
      ctx.fillStyle = '#d92128';
      const stripe = 7;
      for (let sx = rx - h * 2; sx < rx + rw + h * 2; sx += stripe * 2) {
        ctx.beginPath();
        ctx.moveTo(sx, ry + h);
        ctx.lineTo(sx + stripe, ry + h);
        ctx.lineTo(sx + stripe + h, ry);
        ctx.lineTo(sx + h, ry);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(rx, ry, rw, 1);
      ctx.fillStyle = 'rgba(20,25,38,0.45)';
      ctx.fillRect(rx, ry + h - 1, rw, 1);
      ctx.restore();
    },

    drawLadder(ctx, x, yTop, yBottom, width = 18, slant = 0) {
      const h = yBottom - yTop;
      const railW = 3;
      const leftX = Math.round(x);
      const rightX = Math.round(x + width - railW);

      for (let ry = yTop + 6; ry < yBottom - 2; ry += 8) {
        const t = (ry - yTop) / Math.max(1, h);
        const ox = Math.round(slant * (t - 0.5));
        ctx.fillStyle = '#b51920';
        ctx.fillRect(leftX + ox + 2, Math.round(ry), width - 4, 2);
        ctx.fillStyle = '#f2444b';
        ctx.fillRect(leftX + ox + 2, Math.round(ry), width - 4, 1);
      }

      for (let ry = yTop; ry < yBottom; ry++) {
        const t = (ry - yTop) / Math.max(1, h);
        const ox = Math.round(slant * (t - 0.5));
        ctx.fillStyle = Math.floor((ry - yTop) / 3) % 2 === 0 ? '#d92128' : '#f7f8fc';
        ctx.fillRect(leftX + ox, ry, railW, 1);
        ctx.fillRect(rightX + ox, ry, railW, 1);
      }

      const topOx = Math.round(-slant * 0.5);
      [leftX + topOx, rightX + topOx].forEach((hx) => {
        ctx.fillStyle = '#f7f8fc';
        ctx.fillRect(hx - 2, yTop - 3, 5, 2);
        ctx.fillStyle = '#d92128';
        ctx.fillRect(hx - 3, yTop - 2, 2, 3);
        ctx.fillRect(hx + 1, yTop - 3, 2, 2);
      });
    },

    drawSnowflake(ctx, x, y, r, color) {
      ctx.fillStyle = color;
      const rx = Math.round(x), ry = Math.round(y);
      for (let i = -r; i <= r; i++) {
        ctx.fillRect(rx + i, ry, 1, 1);
        ctx.fillRect(rx, ry + i, 1, 1);
        if (Math.abs(i) <= Math.floor(r * 0.7)) {
          ctx.fillRect(rx + i, ry + i, 1, 1);
          ctx.fillRect(rx + i, ry - i, 1, 1);
        }
      }
    },

    getKnitOverlay(width, height, cellSize = 3) {
      const key = `${width}x${height}x${cellSize}`;
      if (knitOverlayCache.has(key)) return knitOverlayCache.get(key);
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const ctx = c.getContext('2d');
      for (let y = 0; y < height; y += cellSize) {
        for (let x = 0; x < width; x += cellSize) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.fillRect(x, y, 1, 1);
          ctx.fillRect(x + cellSize - 1, y, 1, 1);
          ctx.fillRect(x + 1, y + 1, Math.max(1, cellSize - 2), 1);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.23)';
          ctx.fillRect(x, y + cellSize - 1, 1, 1);
          ctx.fillRect(x + cellSize - 1, y + cellSize - 1, 1, 1);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
          ctx.fillRect(x + 1, y, Math.max(1, cellSize - 2), 1);
        }
      }
      knitOverlayCache.set(key, c);
      return c;
    },

    // Reusable helper: composite 480x270 pixel buffer onto 3x display canvas + knitted stitch weave!
    present(displayCtx, bufferCanvas, knitMode = 'full', scale = 3) {
      const w = displayCtx.canvas.width;
      const h = displayCtx.canvas.height;
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.clearRect(0, 0, w, h);
      displayCtx.drawImage(bufferCanvas, 0, 0, w, h);
      if (knitMode !== 'off') {
        displayCtx.save();
        displayCtx.globalAlpha = knitMode === 'full' ? 0.9 : 0.44;
        displayCtx.drawImage(this.getKnitOverlay(w, h, scale), 0, 0);
        displayCtx.restore();
      }
    },
  };

  global.XmasSprites = XmasSprites;
})(window);
