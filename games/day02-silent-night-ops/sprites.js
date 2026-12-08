(function (global) {
  'use strict';

  const CoreSprites = global.XmasSprites;

  // Only Silent Night Ops-specific sprites (hearts, small gifts, sleigh come from core/sprites.js!)
  const DEFS = {
    santa: [
      [
        '.....RRRRWW.....',
        '....RRRRRRWW....',
        '...WWWWWWWWWW...',
        '...KKnNNnNNKK...',
        '..bbSSWWWWSS....',
        '..bbBWWWWWW.....',
        '.bbbBWWWWWW.....',
        '.bbbBRRRRRRR....',
        '.bbbBRRRRRRRG...',
        '..bbBKKKKKKK....',
        '..bbBKKYYKKK....',
        '...RRRRRRRRR....',
        '...WWWWWWWWW....',
        '....rrr..rrr....',
        '...KKKK..KKKK...',
        '...KKK....KKK...',
      ],
      [
        '.....RRRRWW.....',
        '....RRRRRRWW....',
        '...WWWWWWWWWW...',
        '...KKnNNnNNKK...',
        '..bbSSWWWWSS....',
        '..bbBWWWWWW.....',
        '.bbbBWWWWWW.....',
        '.bbbBRRRRRRRG...',
        '.bbbBRRRRRRR....',
        '..bbBKKKKKKK....',
        '..bbBKKYYKKK....',
        '...RRRRRRRRR....',
        '..WWWWWWWWWW....',
        '..rrr.....rrr...',
        '.KKKK......KKK..',
        '................',
      ],
    ],
    santaCrouch: [
      '................',
      '................',
      '................',
      '................',
      '.....RRRRWW.....',
      '....RRRRRRWW....',
      '...WWWWWWWWWW...',
      '..bKKnNNnNNKK...',
      '.bbbBWWWWWW.....',
      '.bbbBRRRRRRRG...',
      '..bbBKKYYKKK....',
      '..RRRRRRRRRR....',
      '..WWWWWWWWWW....',
      '..KKKK..KKKK....',
      '..KKK....KKK....',
      '................',
    ],
    elf: [
      [
        '......GGGG......',
        '.....GGGGGG.....',
        '....GGGGGGGG....',
        '...RRRRRRRRRR...',
        '...KKnNNnNNKK...',
        '...SSPSSTSPSS...',
        '....SSSSSSSS....',
        '...GGRRRRRRGG...',
        '...GGYGGGGYGG...',
        '..SSGGGGGGGGSS..',
        '....KKKKKKKK....',
        '....KKKYYKKK....',
        '....GGGGGGGG....',
        '...ggg....ggg...',
        '..RRRR....RRRR..',
        '..RRR......RRR..',
      ],
      [
        '......GGGG......',
        '.....GGGGGG.....',
        '....GGGGGGGG....',
        '...RRRRRRRRRR...',
        '...KKnNNnNNKK...',
        '...SSPSSTSPSS...',
        '....SSSSSSSS....',
        '...GGRRRRRRGG...',
        '..GGGYGGGGYGGG..',
        '.SSGGGGGGGGGGSS.',
        '....KKKKKKKK....',
        '....KKKYYKKK....',
        '...GGGGGGGGGG...',
        '..RRR......RRR..',
        '.RRRR.......RR..',
        '................',
      ],
    ],
    elfCrouch: [
      '................',
      '................',
      '................',
      '................',
      '.....GGGGGG.....',
      '....GGGGGGGG....',
      '...RRRRRRRRRR...',
      '...KKnNNnNNKK...',
      '...SSGGGGGGSS...',
      '...GKKKYYKKKG...',
      '...GGGGGGGGGG...',
      '...RRRR..RRRR...',
      '...RRR....RRR...',
      '................',
      '................',
      '................',
    ],
    dog: [
      [
        '............bb..',
        '...........bBBb.',
        '..........bBBBBb',
        'b........bBBKBBB',
        '.b.......bBBBBBK',
        '..bbbbbbbRRRBBb.',
        '..bBBBBBBBBBBb..',
        '..bBBBBbBBBBb...',
        '..bBBBBBBBBBb...',
        '...bb.....bb....',
        '...b.......b....',
      ],
      [
        '............bb..',
        '...........bBBb.',
        '..........bBBBBb',
        '.b.......bBBKBBB',
        '..b......bBBBBBK',
        '..bbbbbbbRRRBBb.',
        '..bBBBBBBBBBBb..',
        '..bBBBBbBBBBb...',
        '..bBBBBBBBBBb...',
        '....bb...bb.....',
        '.....b...b......',
      ],
    ],
    dogMunch: [
      '................',
      '................',
      'b...............',
      '.b........bb....',
      '..bbbbbb.bBBb...',
      '..bBBBBBbBBKBB..',
      '..bBBBBBRRBBBBb.',
      '..bBBBBBBBBBBK..',
      '...bb....bbWWY..',
      '...b.....b.YW...',
      '................',
    ],
    kid: [
      [
        '....bbbbbb......',
        '...bbbbbbbb.....',
        '...bbSSSSbb.....',
        '...SSKSSKSS.....',
        '....SSSSSS......',
        '...CWCWCWCW.....',
        '...WCWCWCWCaaY..',
        '...CWCWCWCSaaY..',
        '...WCWCWCWC.....',
        '...CWCWCWCW.....',
        '...WCW..CWC.....',
        '...CWC..WCW.....',
        '...SSS..SSS.....',
      ],
      [
        '....bbbbbb......',
        '...bbbbbbbb.....',
        '...bbSSSSbb.....',
        '...SSKSSKSS.....',
        '....SSSSSS......',
        '...CWCWCWCW.....',
        '...WCWCWCWCaaY..',
        '...CWCWCWCSaaY..',
        '...WCWCWCWC.....',
        '...CWCWCWCW.....',
        '..WCW....CWC....',
        '..CWC....WCW....',
        '..SSS....SSS....',
      ],
    ],
    roomba: [
      ['....aaaaaa....','..aaAAAAAAaa..','.aAAAAARAAAAa.','.KKKKKKKKKKKK.','..KKKKKKKKKK..'],
      ['....aaaaaa....','..aaAAAAAAaa..','.aAAAARrAAAAa.','.KKKKKKKKKKKK.','..KKKKKKKKKK..'],
    ],
    cat: [
      ['O......O..O.','O.....OOOOOO','O.....OKYOKY','.O...OOOOOOO','..OOOOOOOOO.','...OOOOOOOO.','...OO....OO.'],
      ['.O.....O..O.','..O...OOOOOO','..O...OKYOKY','..O..OOOOOOO','..OOOOOOOOO.','...OOOOOOOO.','...OO....OO.'],
    ],
    bone: ['.WW....WW.','WYYWWWWYYW','.WW....WW.'],
    cookie: ['...B.b..B...','..BbbB.Bbb..','.WWWWWWWWWW.','..wwwwwwww..'],
    pizza: ['....yyyy....','...YYRRYY...','....YYYY....','.WWWWWWWWWW.','..wwwwwwww..'],
  };

  let baked = null;

  global.SilentNightSprites = {
    get() {
      if (!baked) {
        const common = CoreSprites.common();
        baked = Object.assign({}, CoreSprites.bakeBank(DEFS), {
          gift: common.giftSmall,
          heart: common.heart,
          heartEmpty: common.heartEmpty,
          sleigh: common.sleigh,
        });
      }
      return baked;
    },

    drawCover(ctx, x, y, w, h, occupied) {
      const rx = Math.round(x), ry = Math.round(y);
      ctx.fillStyle = '#144f28'; ctx.fillRect(rx, ry + 2, w, h - 2);
      ctx.fillStyle = '#1e733b'; ctx.fillRect(rx + 2, ry, w - 4, h - 4);
      ctx.fillStyle = '#2c944f';
      ctx.fillRect(rx + 3, ry + 2, w - 6, 3);
      ctx.fillRect(rx, ry + 5, 4, h - 6);
      ctx.fillRect(rx + w - 4, ry + 5, 4, h - 6);
      ctx.fillStyle = '#5e3415';
      ctx.fillRect(rx + 2, ry + h - 2, 2, 2);
      ctx.fillRect(rx + w - 4, ry + h - 2, 2, 2);
      if (occupied) { ctx.strokeStyle = '#3dff72'; ctx.lineWidth = 1; ctx.strokeRect(rx - 0.5, ry - 0.5, w + 1, h + 1); }
    },

    drawTree(ctx, cx, bottomY, delivered, tick) {
      const x = Math.round(cx), y = Math.round(bottomY);
      ctx.fillStyle = '#5e3415'; ctx.fillRect(x - 3, y - 6, 6, 6);
      [{ w: 26, y: y - 12, h: 7 }, { w: 22, y: y - 19, h: 8 }, { w: 16, y: y - 26, h: 8 }, { w: 10, y: y - 32, h: 7 }]
        .forEach((t, i) => {
          ctx.fillStyle = i % 2 === 0 ? '#126328' : '#187a32';
          ctx.fillRect(x - t.w / 2, t.y, t.w, t.h);
          ctx.fillStyle = '#249e44';
          ctx.fillRect(x - t.w / 2 + 2, t.y + 1, t.w - 4, 2);
        });
      const b = Math.floor(tick / 14) % 2;
      [[-6, -10, b ? '#ffd13b' : '#d92128'], [5, -11, b ? '#6be6ff' : '#ffd13b'], [-4, -18, b ? '#ff77a8' : '#ffd13b'], [4, -17, b ? '#d92128' : '#6be6ff'], [0, -24, b ? '#ffd13b' : '#ff77a8']]
        .forEach(([ox, oy, col]) => { ctx.fillStyle = col; ctx.fillRect(x + ox, y + oy, 2, 2); });
      ctx.fillStyle = '#ffd13b'; ctx.fillRect(x - 2, y - 36, 4, 4);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 35, 2, 2);

      if (delivered) {
        const g = this.get().gift;
        CoreSprites.drawSprite(ctx, g, x - 11, y - 6, true, 1);
        CoreSprites.drawSprite(ctx, g, x + 2, y - 6, true, 1);
      } else {
        const ay = y - 43 + Math.round(Math.sin(tick * 0.14) * 2);
        ctx.fillStyle = '#ffd13b';
        ctx.fillRect(x - 2, ay, 4, 4);
        ctx.fillRect(x - 4, ay + 3, 8, 2);
        ctx.fillRect(x - 2, ay + 5, 4, 1);
      }
    },

    drawFuseBox(ctx, x, y, active, tick) {
      const rx = Math.round(x), ry = Math.round(y);
      if (active) {
        ctx.fillStyle = `rgba(107, 230, 255, ${0.25 + 0.15 * Math.sin(tick * 0.15)})`;
        ctx.fillRect(rx - 2, ry - 2, 14, 18);
      }
      ctx.fillStyle = active ? '#2587c9' : '#3a465c'; ctx.fillRect(rx, ry, 10, 14);
      ctx.strokeStyle = active ? '#6be6ff' : '#657491'; ctx.lineWidth = 1; ctx.strokeRect(rx + 0.5, ry + 0.5, 9, 13);
      ctx.fillStyle = active ? '#ffd13b' : '#232a38';
      ctx.fillRect(rx + 5, ry + 3, 2, 3); ctx.fillRect(rx + 3, ry + 6, 4, 2); ctx.fillRect(rx + 4, ry + 8, 2, 3);
    },

    drawChimney(ctx, cx, bottomY, ready, tick) {
      const w = 26, h = 22, x = Math.round(cx - w / 2), y = Math.round(bottomY - h);
      if (ready) {
        ctx.fillStyle = `rgba(61, 255, 114, ${0.28 + 0.16 * Math.sin(tick * 0.16)})`;
        ctx.fillRect(x - 4, y - 5, w + 8, h + 6);
      }
      ctx.fillStyle = '#b83526'; ctx.fillRect(x + 2, y + 4, w - 4, h - 4);
      ctx.fillStyle = '#e8b080';
      for (let r = 0; r < 3; r++) ctx.fillRect(x + 2, y + 7 + r * 5, w - 4, 1);
      ctx.fillStyle = '#d44835'; ctx.fillRect(x, y + 2, w, 4);
      ctx.fillStyle = '#f7f8fc'; ctx.fillRect(x, y, w, 2);
    },

    drawCamera(ctx, x, y, facingRight, disabled, alert) {
      const rx = Math.round(x), ry = Math.round(y);
      ctx.fillStyle = '#505c73'; ctx.fillRect(rx - 2, ry - 4, 4, 5);
      ctx.fillStyle = disabled ? '#3d485c' : '#8d9bb5'; ctx.fillRect(rx - 4, ry, 8, 5);
      ctx.fillStyle = disabled ? '#6be6ff' : alert ? '#ff3b3b' : '#3dff72';
      ctx.fillRect(facingRight ? rx + 2 : rx - 4, ry + 1, 2, 2);
    },

    drawLegoPatch(ctx, x, y, w) {
      const colors = ['#d92128', '#ffd13b', '#2587c9', '#1fa845', '#f47b20'];
      const count = Math.max(3, Math.floor(w / 6));
      for (let i = 0; i < count; i++) {
        const bx = Math.round(x + 2 + i * ((w - 6) / Math.max(1, count - 1)));
        const by = Math.round(y - 3 + (i % 2));
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(bx, by, 4, 2); ctx.fillRect(bx + 1, by - 1, 2, 1);
      }
    },
  };
})(window);
