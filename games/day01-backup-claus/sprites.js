(function (global) {
  'use strict';

  const CoreSprites = global.XmasSprites;

  // Only Backup Claus-specific sprites (common hearts, presents, cocoa, star, padlock, sleeping Santa live in core/sprites.js!)
  const DEFS = {
    snowman: [
      [
        '.....WWWWWW.....',
        '....WWWWWWWW....',
        '...WWKWWWWKWW...',
        '...WWWWOOOWWW...',
        '...WWKWWWWKWW...',
        '....WWKKKKWW....',
        '...RRRWRRWRRR...',
        '.b..WRRWRRWW..b.',
        'b.b.WWWWWRRW.b.b',
        '..bWWWWWWRRWWb..',
        '..WWWWKWWWRWWW..',
        '..WWWWWWWWWWWW..',
        '..WWWWKWWWWWWW..',
        '...WWWWWWWWWW...',
        '...WWWWKWWWWW...',
        '....WWWWWWWW....',
        '.....wwwwww.....',
      ],
      [
        '.....WWWWWW.....',
        '....WWWWWWWW....',
        '...WWKWWWWKWW...',
        '...WWWWOOOWWW...',
        '...WWKWWWWKWW...',
        '....WWKKKKWW....',
        '...RRRWRRWRRR...',
        'b...WRRWRRWW...b',
        '.b.WWWWWWRRW..b.',
        '..bWWWWWWWRWWb..',
        '..WWWWKWWWRWWW..',
        '..WWWWWWWWWWWW..',
        '..WWWWKWWWWWWW..',
        '...WWWWWWWWWW...',
        '..WWWWKWWWWWWW..',
        '..wwww....wwww..',
        '................',
      ],
    ],
    elf: [
      [
        '......GGGG......',
        '.....GGGGGG.....',
        '....GGGGGGGG....',
        '...GGGGGGGGGG...',
        '..RRRRRRRRRRRR..',
        '..SSKSSSSSSKSS..',
        '.SSPSSTSSSTSPSS.',
        '..SSSSSSSSSSSS..',
        '...SSRRRRRRSS...',
        '....RRRRRRRR....',
        '...GGYGGGGYGG...',
        '..GGRGGGGGGGRG..',
        '..SSGGGGGGGGSS..',
        '....GGGGGGGG....',
        '....gGGGGGGg....',
        '...RRR....RRR...',
        '..RRRR....RRRR..',
      ],
      [
        '......GGGG......',
        '.....GGGGGG.....',
        '....GGGGGGGG....',
        '...GGGGGGGGGG...',
        '..RRRRRRRRRRRR..',
        '..SSKSSSSSSKSS..',
        '.SSPSSTSSSTSPSS.',
        '..SSSSSSSSSSSS..',
        '...SSRRRRRRSS...',
        '....RRRRRRRR....',
        '..GGGYGGGGYGGG..',
        '.SSGRGGGGGGGRSS.',
        '....GGGGGGGG....',
        '...GGGGGGGGGG...',
        '..RRR......RRR..',
        '.RRRR.......RRR.',
        '................',
      ],
    ],
    ginger: [
      [
        '.....BBBBBB.....',
        '....BBBBBBBB....',
        '...BBWBBBBWBB...',
        '...BBKBBBBKBB...',
        '...BBBBBBBBBB...',
        '....BBWWWWBB....',
        '....BBRRRRBB....',
        '.BBWBBBRRBBBWBB.',
        'BBBBBBBBBBBBBBBB',
        '.BBWBBBRRBBBWBB.',
        '....BBBBBBBB....',
        '....BBBRRBBB....',
        '....BBBBBBBB....',
        '...BBBB..BBBB...',
        '...BWWB..BWWB...',
        '...BBBB..BBBB...',
        '...bbbb..bbbb...',
      ],
      [
        '.....BBBBBB.....',
        '....BBBBBBBB....',
        '...BBWBBBBWBB...',
        '...BBKBBBBKBB...',
        '...BBBBBBBBBB...',
        '....BBWWWWBB....',
        '....BBRRRRBB....',
        'BBBWBBBRRBBBWBBB',
        '.BBBBBBBBBBBBBB.',
        '..BWBBBRRBBBWB..',
        '....BBBBBBBB....',
        '....BBBRRBBB....',
        '...BBBBBBBBBB...',
        '..BBBB....BBBB..',
        '.BWWB......BWWB.',
        '.bbbb......bbbb.',
        '................',
      ],
    ],
    burger: [
      [
        '....yyyyyyyy....',
        '..yyYYYYYYYYyy..',
        '.yYYWYYYYWYYYYy.',
        '.yYYKYYYYKYYYYy.',
        '.yyyyyyyyyyyyyy.',
        'LLLLLLLLLLLLLLLL',
        '.RRRRRRRRRRRRRR.',
        'MMMMMMMMMMMMMMMM',
        '.YYYYYYYYYYYYYY.',
        '.yyyyyyyyyyyyyy.',
        '..yyyyyyyyyyyy..',
        '....bb....bb....',
        '...bbb....bbb...',
      ],
      [
        '....yyyyyyyy....',
        '..yyYYYYYYYYyy..',
        '.yYYWYYYYWYYYYy.',
        '.yYYKYYYYKYYYYy.',
        '.yyyyyyyyyyyyyy.',
        'LLLLLLLLLLLLLLLL',
        '.RRRRRRRRRRRRRR.',
        'MMMMMMMMMMMMMMMM',
        '.YYYYYYYYYYYYYY.',
        '.yyyyyyyyyyyyyy.',
        '..yyyyyyyyyyyy..',
        '...bb......bb...',
        '..bbb......bbb..',
      ],
    ],
    hotdog: [
      [
        '....rrrrrrrr....',
        '..rrRRRRRRRRrr..',
        '.rRRWWRRRRWWRRr.',
        '.rRRKKRRRRKKRRr.',
        'yyYYYYyYYyYYYYyy',
        'yYYYYYYYYYYYYYYy',
        'yyyyyyyyyyyyyyyy',
        '.yyyyyyyyyyyyyy.',
        '...bb......bb...',
        '..bbb......bbb..',
      ],
      [
        '....rrrrrrrr....',
        '..rrRRRRRRRRrr..',
        '.rRRWWRRRRWWRRr.',
        '.rRRKKRRRRKKRRr.',
        'yyYYYYyYYyYYYYyy',
        'yYYYYYYYYYYYYYYy',
        'yyyyyyyyyyyyyyyy',
        '.yyyyyyyyyyyyyy.',
        '....bb....bb....',
        '.....bb..bb.....',
      ],
    ],
    frybox: [
      [
        '...YY.YY.YY.YY..',
        '..YYY.YY.YY.YYY.',
        '..YYY.YY.YY.YYY.',
        '..yYYyYYyYYyYYy.',
        '..RRRRRRRRRRRR..',
        '..RRRRRRRRRRRR..',
        '..RRWWRRRRWWRR..',
        '..RRKKRRRRKKRR..',
        '..RRRRRRRRRRRR..',
        '...RRRRRRRRRR...',
        '...rrrrYYrrrr...',
        '....rr....rr....',
        '...rrr....rrr...',
      ],
      [
        '..YY.YY.YY.YY...',
        '..YYY.YY.YY.YYY.',
        '..YYY.YY.YY.YYY.',
        '..yYYyYYyYYyYYy.',
        '..RRRRRRRRRRRR..',
        '..RRRRRRRRRRRR..',
        '..RRWWRRRRWWRR..',
        '..RRKKRRRRKKRR..',
        '..RRRRRRRRRRRR..',
        '...RRRRRRRRRR...',
        '...rrrrYYrrrr...',
        '...rr......rr...',
        '..rrr......rrr..',
      ],
    ],
    pizza: [
      [
        'WW..yyyyyyyy..WW',
        'WWW.YYYYYYYY.WWW',
        '.WW.YYRRRRYY.WW.',
        '..WWYYWYYWYYWW..',
        '....YYKYYKYY....',
        '....YYYYYYYY....',
        '.....YYRRYY.....',
        '.....YYYYYY.....',
        '......YYYY......',
        '......YRRy......',
        '.......YY.......',
        '.......yy.......',
      ],
      [
        '....yyyyyyyy....',
        '....YYYYYYYY....',
        '.WW.YYRRRRYY.WW.',
        'WWWWYYWYYWYYWWWW',
        'WW..YYKYYKYY..WW',
        '....YYYYYYYY....',
        '.....YYRRYY.....',
        '.....YYYYYY.....',
        '......YYYY......',
        '......YRRy......',
        '.......YY.......',
        '.......yy.......',
      ],
    ],
    soda: [
      [
        '........WW......',
        '.......WW.......',
        '......WW........',
        '..WWWWWWWWWWWW..',
        '..wwwwwwwwwwww..',
        '...RRRRRRRRRR...',
        '...RRWWRRWWRR...',
        '...RRKKRRKKRR...',
        '...RRRRRRRRRR...',
        '....RRRRRRRR....',
        '....RRRRRRRR....',
        '....rrrrrrrr....',
        '....rr....rr....',
        '...rrr....rrr...',
      ],
      [
        '.......WW.......',
        '......WW........',
        '......WW........',
        '..WWWWWWWWWWWW..',
        '..wwwwwwwwwwww..',
        '...RRRRRRRRRR...',
        '...RRWWRRWWRR...',
        '...RRKKRRKKRR...',
        '...RRRRRRRRRR...',
        '....RRRRRRRR....',
        '....RRRRRRRR....',
        '....rrrrrrrr....',
        '...rr......rr...',
        '..rrr......rrr..',
      ],
    ],
    rapid: [
      '.....C.....',
      '..C..W..C..',
      '...CWCWC...',
      '.CCWWYWWCC.',
      'CWWYYYYYWWC',
      '.CCWWYWWCC.',
      '...CWCWC...',
      '..C..W..C..',
      '.....C.....',
    ],
  };

  let baked = null;

  global.BackupClausSprites = {
    get() {
      if (!baked) {
        const common = CoreSprites.common();
        baked = Object.assign({}, CoreSprites.bakeBank(DEFS), {
          santa: common.santaSleep,
          present: common.present,
          cocoa: common.cocoa,
          star: common.star,
          heart: common.heart,
          heartEmpty: common.heartEmpty,
          padlock: common.padlock,
        });
      }
      return baked;
    },

    drawChimney(ctx, cx, bottomY, unlocked, tick) {
      const w = 28, h = 30;
      const x = Math.round(cx - w / 2), y = Math.round(bottomY - h);
      if (unlocked) {
        ctx.fillStyle = `rgba(255, 214, 70, ${0.25 + 0.15 * Math.sin(tick * 0.14)})`;
        ctx.fillRect(x - 5, y - 5, w + 10, h + 6);
      }
      ctx.fillStyle = '#c83b2b';
      ctx.fillRect(x + 2, y + 6, w - 4, h - 6);
      ctx.fillStyle = '#f2b880';
      for (let row = 0; row < 4; row++) {
        const by = y + 8 + row * 6;
        ctx.fillRect(x + 2, by, w - 4, 1);
        const offset = row % 2 === 0 ? 6 : 12;
        for (let bx = x + offset; bx < x + w - 4; bx += 10) ctx.fillRect(bx, by, 1, 6);
      }
      ctx.fillStyle = '#e04f38';
      ctx.fillRect(x, y + 2, w, 5);
      ctx.fillStyle = '#f7f8fc';
      ctx.fillRect(x, y, w, 2);
      ctx.fillRect(x + 2, y + 2, 5, 1);
      ctx.fillRect(x + w - 8, y + 2, 5, 1);
      if (unlocked) {
        ctx.fillStyle = '#ffe566';
        ctx.fillRect(x + 7, y + 11, w - 14, 14);
        ctx.fillStyle = '#fff9c4';
        ctx.fillRect(x + 9, y + 13, w - 18, 10);
      } else {
        ctx.fillStyle = '#291518';
        ctx.fillRect(x + 7, y + 11, w - 14, 14);
        CoreSprites.drawSprite(ctx, this.get().padlock, cx - 4, y + 14, true, 1);
      }
    },
  };
})(window);
