(function (global) {
  'use strict';

  const CoreSprites = global.XmasSprites;

  const DEFS = {
    santaRun: [
      [
        '.....RRRRWW.....',
        '....RRRRRRWW....',
        '...WWWWWWWWWW...',
        '...SSKSSSSKSS...',
        '..bSSWWWWWWSS...',
        '.bbBWWWWWWWW....',
        'bbbBRRRRRRRR....',
        'bbbBRRRRRRRRG...',
        '.bbBKKKKKKKK....',
        '.bbBKKKYYKKK....',
        '...RRRRRRRRR....',
        '...WWWWWWWWW....',
        '..rrr.....rrr...',
        '.KKKK......KKK..',
        '................',
      ],
      [
        '.....RRRRWW.....',
        '....RRRRRRWW....',
        '...WWWWWWWWWW...',
        '...SSKSSSSKSS...',
        '..bSSWWWWWWSS...',
        '.bbBWWWWWWWW....',
        'bbbBRRRRRRRRG...',
        'bbbBRRRRRRRR....',
        '.bbBKKKKKKKK....',
        '.bbBKKKYYKKK....',
        '...RRRRRRRRR....',
        '...WWWWWWWWW....',
        '....rrr..rrr....',
        '....KKK..KKK....',
        '................',
      ],
    ],
    santaSlide: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........RRRRW..',
      '........RRRRRRW.',
      '..bb...WWWWWWWWW',
      '.bbbBRRRRRRWWKSS',
      'KKKKKRRRRRWWWWWW',
      'KKKKKWWYYWWWWWW.',
      '................',
      '................',
      '................',
      '................',
    ],
    elfRun: [
      [
        '......GGGG......',
        '.....GGGGGG.....',
        '....GGGGGGGG....',
        '...RRRRRRRRRR...',
        '...SSKSSSSKSS...',
        '...SSPSSTSPSS...',
        '...GGRRRRRRGG...',
        '..GGGYGGGGYGGG..',
        '..SSGGGGGGGGSS..',
        '....KKKKKKKK....',
        '....KKKYYKKK....',
        '...GGGGGGGGGG...',
        '..RRR......RRR..',
        '.RRRR.......RR..',
        '................',
      ],
      [
        '......GGGG......',
        '.....GGGGGG.....',
        '....GGGGGGGG....',
        '...RRRRRRRRRR...',
        '...SSKSSSSKSS...',
        '...SSPSSTSPSS...',
        '...GGRRRRRRGG...',
        '...GGYGGGGYGG...',
        '...SGGGGGGGGS...',
        '....KKKKKKKK....',
        '....KKKYYKKK....',
        '....GGGGGGGG....',
        '....RRR..RRR....',
        '....RRR..RRR....',
        '................',
      ],
    ],
    elfSlide: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........GGGGG..',
      '........GGGGGGG.',
      '.......RRRRRRRRR',
      '..RRRGGGGGGSSKSS',
      '.RRRRGGYYGGSSSSS',
      '.....GGGGGG.....',
      '................',
      '................',
      '................',
      '................',
    ],
    antenna: [
      'A..........A',
      '.A...AA...A.',
      '..AAAAAAAA..',
      '.....AA.....',
      '...AAAAAA...',
      '.....AA.....',
      '.....AA.....',
      '....AAAA....',
      '....aAAa....',
      '...aaaaaa...',
    ],
    drone: [
      [
        'WW..aaaa..WW',
        '..aaRRRRaa..',
        '.aRRRRRRRRa.',
        '.aRRWYYWRRa.',
        '..aaRRRRaa..',
        '....a..a....',
      ],
      [
        '.WW.aaaa.WW.',
        '..aaRRRRaa..',
        '.aRRRRRRRRa.',
        '.aRRWCCWRRa.',
        '..aaRRRRaa..',
        '....a..a....',
      ],
    ],
    cookie: [
      '..BBBB..',
      '.BBbBBB.',
      'BBBBbBBB',
      'BBbBBBBB',
      '.BBBBbB.',
      '..BBBB..',
    ],
    bell: [
      '...YY...',
      '..YYYY..',
      '.YYYYYY.',
      '.YYWWYY.',
      'YYYYYYYY',
      'yyyyyyyy',
      '...yy...',
    ],
  };

  let baked = null;

  global.RooftopRushSprites = {
    get() {
      if (!baked) {
        const common = CoreSprites.common();
        baked = Object.assign({}, CoreSprites.bakeBank(DEFS), {
          gift: common.giftSmall,
          cocoa: common.cocoa,
          heart: common.heart,
          heartEmpty: common.heartEmpty,
          sleigh: common.sleigh,
        });
      }
      return baked;
    },

    drawChimney(ctx, x, roofY, w, h, delivered, tick) {
      const rx = Math.round(x), ry = Math.round(roofY - h);
      if (!delivered) {
        const pulse = 0.22 + 0.14 * Math.sin(tick * 0.16);
        ctx.fillStyle = `rgba(255, 209, 59, ${pulse})`;
        ctx.fillRect(rx - 4, ry - 6, w + 8, h + 6);
      }
      // Brick shaft
      ctx.fillStyle = '#c43a2b';
      ctx.fillRect(rx + 2, ry + 4, w - 4, h - 4);
      ctx.fillStyle = '#f0ba84';
      for (let r = 0; r < Math.floor((h - 4) / 5); r++) {
        ctx.fillRect(rx + 2, ry + 7 + r * 5, w - 4, 1);
      }
      // Snow-topped rim
      ctx.fillStyle = '#e04f38';
      ctx.fillRect(rx, ry + 2, w, 4);
      ctx.fillStyle = '#f7f8fc';
      ctx.fillRect(rx, ry, w, 2);

      if (delivered) {
        // Festive green checkmark/sparkle glow!
        ctx.fillStyle = '#3dff72';
        ctx.fillRect(rx + w / 2 - 4, ry - 8, 8, 2);
        ctx.fillRect(rx + w / 2 - 1, ry - 11, 2, 8);
      } else {
        // Pulsing golden DROP arrow
        const bob = Math.round(Math.sin(tick * 0.18) * 2);
        const cx = Math.round(rx + w / 2), ay = ry - 14 + bob;
        ctx.fillStyle = '#ffd13b';
        ctx.fillRect(cx - 2, ay, 4, 4);
        ctx.fillRect(cx - 4, ay + 3, 8, 2);
        ctx.fillRect(cx - 2, ay + 5, 4, 1);
      }
    },

    drawWireHazard(ctx, x, y, w, tick) {
      const rx = Math.round(x), ry = Math.round(y);
      // Posts on left & right holding low festive string lights (duck/slide under!)
      ctx.fillStyle = '#5e3415';
      ctx.fillRect(rx, ry, 3, 28);
      ctx.fillRect(rx + w - 3, ry, 3, 28);
      // Wire bar
      ctx.fillStyle = '#24304a';
      ctx.fillRect(rx, ry + 2, w, 2);
      // Blinking string lights
      const cols = ['#ff4242', '#ffd13b', '#6be6ff', '#3dff72'];
      const phase = Math.floor(tick / 10);
      for (let lx = rx + 6; lx < rx + w - 4; lx += 8) {
        ctx.fillStyle = cols[(Math.floor(lx / 8) + phase) % cols.length];
        ctx.fillRect(lx, ry + 4, 3, 4);
      }
    },
  };
})(window);
