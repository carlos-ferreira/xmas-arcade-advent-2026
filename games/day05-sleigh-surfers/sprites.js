(function (global) {
  'use strict';

  const CoreSprites = global.XmasSprites;

  // All sprites use XmasSprites.PALETTE and exact uniform row widths!
  const DEFS = {
    // Behind-the-back Santa riding his red-and-gold Snow Sleigh! (18x18, 2 frames)
    santaSleigh: [
      [
        '......RRRRWW......',
        '.....RRRRRRWW.....',
        '....WWWWWWWWWW....',
        '....RRRRRRRRRR....',
        '...RRRRRRRRRRRR...',
        '...RRRRYYYYRRRR...',
        '..WRRRRRRRRRRRRW..',
        '..WRRRKKKKKKRRRW..',
        '...RRRRRRRRRRRR...',
        '..YYYYYYYYYYYYYY..',
        '.YRRRRRRRRRRRRRRY.',
        '.YRYYYYYYYYYYYYRY.',
        '.YRRRRRRRRRRRRRRY.',
        '..YYYYYYYYYYYYYY..',
        '.YY..YY....YY..YY.',
        'YY...YY....YY...YY',
        '.....CC....CC.....',
        '..................',
      ],
      [
        '.....RRRRWW.......',
        '....RRRRRRWW......',
        '....WWWWWWWWWW....',
        '....RRRRRRRRRR....',
        '...RRRRRRRRRRRR...',
        '...RRRRYYYYRRRR...',
        '..WRRRRRRRRRRRRW..',
        '..WRRRKKKKKKRRRW..',
        '...RRRRRRRRRRRR...',
        '..YYYYYYYYYYYYYY..',
        '.YRRRRRRRRRRRRRRY.',
        '.YRYYYYYYYYYYYYRY.',
        '.YRRRRRRRRRRRRRRY.',
        '..YYYYYYYYYYYYYY..',
        '.YY..YY....YY..YY.',
        'YY...YY....YY...YY',
        '....CCC....CCC....',
        '..................',
      ],
    ],

    // Behind-the-back P2 Elf riding a green-and-gold Snow Sleigh! (18x18, 2 frames)
    elfSleigh: [
      [
        '.......GGGG.......',
        '......GGGGGG......',
        '.....GGGGGGGG.....',
        '....RRRRRRRRRR....',
        '...GGGGGGGGGGGG...',
        '...GGGGYYYYGGGG...',
        '..SGGGGGGGGGGGGS..',
        '..SGGGKKKKKKGGGS..',
        '...GGGGGGGGGGGG...',
        '..YYYYYYYYYYYYYY..',
        '.YGGGGGGGGGGGGGGY.',
        '.YGYYYYYYYYYYYYGY.',
        '.YGGGGGGGGGGGGGGY.',
        '..YYYYYYYYYYYYYY..',
        '.YY..YY....YY..YY.',
        'YY...YY....YY...YY',
        '.....CC....CC.....',
        '..................',
      ],
      [
        '......GGGG........',
        '.....GGGGGG.......',
        '.....GGGGGGGG.....',
        '....RRRRRRRRRR....',
        '...GGGGGGGGGGGG...',
        '...GGGGYYYYGGGG...',
        '..SGGGGGGGGGGGGS..',
        '..SGGGKKKKKKGGGS..',
        '...GGGGGGGGGGGG...',
        '..YYYYYYYYYYYYYY..',
        '.YGGGGGGGGGGGGGGY.',
        '.YGYYYYYYYYYYYYGY.',
        '.YGGGGGGGGGGGGGGY.',
        '..YYYYYYYYYYYYYY..',
        '.YY..YY....YY..YY.',
        'YY...YY....YY...YY',
        '....CCC....CCC....',
        '..................',
      ],
    ],

    // Ducking / Snow-Roll Santa on Sleigh (18x12)
    santaDuck: [
      '....RRRRWW........',
      '...WWWWWWWW.......',
      '..RRRRYYYYRRRR....',
      '.WRRRRKKKKRRRRW...',
      '..YYYYYYYYYYYYYY..',
      '.YRRRRRRRRRRRRRRY.',
      '.YRYYYYYYYYYYYYRY.',
      '.YRRRRRRRRRRRRRRY.',
      '..YYYYYYYYYYYYYY..',
      '.YY..YY....YY..YY.',
      'YY...CC....CC...YY',
      '..................',
    ],

    // Ducking P2 Elf on Sleigh (18x12)
    elfDuck: [
      '.....GGGG.........',
      '...RRRRRRRR.......',
      '..GGGGYYYYGGGG....',
      '.SGGGGKKKKGGGGS...',
      '..YYYYYYYYYYYYYY..',
      '.YGGGGGGGGGGGGGGY.',
      '.YGYYYYYYYYYYYYGY.',
      '.YGGGGGGGGGGGGGGY.',
      '..YYYYYYYYYYYYYY..',
      '.YY..YY....YY..YY.',
      'YY...CC....CC...YY',
      '..................',
    ],

    // Grumpy Chasing Yeti behind Santa (16x16, 2 frames)
    yeti: [
      [
        '....WWWWWWWW....',
        '...WWWWWWWWWW...',
        '..WWCCWWWWCCWW..',
        '..WWKWWWWWWKWW..',
        '..WWWRRRRRRWWW..',
        '.WWWWWWWWWWWWWW.',
        'WWWWWWWWWWWWWWWW',
        'WW.WWWWWWWWWW.WW',
        '...WWWWWWWWWW...',
        '...WWWWWWWWWW...',
        '...WWWW..WWWW...',
        '...WWWW..WWWW...',
        '..CCCC....CCCC..',
        '................',
        '................',
        '................',
      ],
      [
        '....WWWWWWWW....',
        '...WWWWWWWWWW...',
        '..WWCCWWWWCCWW..',
        '..WWKWWWWWWKWW..',
        '..WWWRRRRRRWWW..',
        '.WWWWWWWWWWWWWW.',
        'WWWWWWWWWWWWWWWW',
        '..WWWWWWWWWWWW..',
        '.WW.WWWWWWWW.WW.',
        '...WWWWWWWWWW...',
        '..WWWW....WWWW..',
        '..CCCC....CCCC..',
        '................',
        '................',
        '................',
        '................',
      ],
    ],

    // Golden Cookie Coin (9x9)
    cookie: [
      '..YYYYY..',
      '.YYYYYYY.',
      'YYBYYYBYY',
      'YYYYYYYYY',
      'YYYYBYYYY',
      'YYBYYYBYY',
      '.YYYYYYY.',
      '..yyyyy..',
      '.........',
    ],

    // Power-up Icons (11x9)
    magnet: [
      '.RR.....RR.',
      '.WW.....WW.',
      '.RR.....RR.',
      '.RR.....RR.',
      '.RR.....RR.',
      '..RR...RR..',
      '...RRRRR...',
      '....rrr....',
      '...........',
    ],
    jetpack: [
      '..AA...AA..',
      '.ARRA.ARRA.',
      '.ARRA.ARRA.',
      '.ARRAAARRA.',
      '.ARRA.ARRA.',
      '..YY...YY..',
      '..OO...OO..',
      '...O...O...',
      '...........',
    ],
    boots: [
      '..GG...GG..',
      '..GG...GG..',
      '..GG...GG..',
      '.GGG..GGG..',
      'GGGG.GGGG..',
      'YYYY.YYYY..',
      '..CC...CC..',
      '..CC...CC..',
      '...........',
    ],
    shieldBoard: [
      '....CCC....',
      '..CCWWWCC..',
      '.CWYYYYYWC.',
      'CWYRRRRRYWC',
      'CWYYYYYYYWC',
      '.CWYYYYYWC.',
      '..CCWWWCC..',
      '....CCC....',
      '...........',
    ],
  };

  let baked = null;

  global.SleighSurfersSprites = {
    get() {
      if (!baked) {
        const common = CoreSprites.common();
        baked = Object.assign({}, CoreSprites.bakeBank(DEFS), {
          heart: common.heart,
          heartEmpty: common.heartEmpty,
          star: common.star,
          present: common.present,
        });
      }
      return baked;
    },
  };
})(window);
