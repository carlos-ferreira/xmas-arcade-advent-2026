(function (global) {
  'use strict';

  const S = global.XmasSprites;

  const EXTRA_PAL = {
    'E': '#f2c17d', // beagle / bulldog warm tan
    'e': '#b87c3c', // shaded tan
    'Z': '#8aa4c2', // greyhound silver-blue
    'z': '#536885', // dark greyhound slate
    'V': '#c8ff2e', // neon tennis ball lime
    'v': '#78b814', // shaded tennis ball green
    'H': '#36d9ff', // warp chimney cyan
    'h': '#167ba8', // dark cyan
    'F': '#ffaa22', // glowing gold lamp
    'Q': '#e8c49a', // pug fawn
    'q': '#9e754c', // pug dark mask
  };

  function bake(rows) {
    return S.bakeSprite(rows, EXTRA_PAL);
  }

  const SPR = {
    // Top-down / 3/4 Chibi Santa (2 walk frames)
    santa1: bake([
      '....RRRR....',
      '...RRRRRW...',
      '..WWWWWWWW..',
      '..WSSKKSSW..',
      '..WSSSSSSW..',
      '..WWWWWWWW..',
      '..RRRRRRRR..',
      '.WRRKKYYRRW.',
      '.WRRRRRRRRW.',
      '..RRRRRRRR..',
      '..KK....KK..',
      '..KK....KK..',
    ]),
    santa2: bake([
      '....RRRR....',
      '...RRRRRW...',
      '..WWWWWWWW..',
      '..WSSKKSSW..',
      '..WSSSSSSW..',
      '..WWWWWWWW..',
      '..RRRRRRRR..',
      '.WRRKKYYRRW.',
      '..RRRRRRRR..',
      '...KK..KK...',
      '..KK....KK..',
      '............',
    ]),

    // P2 Helper Elf (2 walk frames)
    elf1: bake([
      '....GGGG....',
      '...GGGGGY...',
      '..RRRRRRRR..',
      '..RSSKKSSR..',
      '..RSSSSSSR..',
      '..GGGGGGGG..',
      '.WGGKKYYGGW.',
      '.WGGGGGGGGW.',
      '..GGGGGGGG..',
      '..RR....RR..',
      '..bb....bb..',
      '............',
    ]),
    elf2: bake([
      '....GGGG....',
      '...GGGGGY...',
      '..RRRRRRRR..',
      '..RSSKKSSR..',
      '..RSSSSSSR..',
      '..GGGGGGGG..',
      '.WGGKKYYGGW.',
      '..GGGGGGGG..',
      '...RR..RR...',
      '..bb....bb..',
      '............',
      '............',
    ]),

    // 1. Beagle (Sniffer — floppy brown ears, white belly, wagging tail!)
    beagle1: bake([
      '............',
      '..b.....bb..',
      '.bb....bEEb.',
      '..EEEEEbEKb.',
      '.EEEEEEEEEE.',
      '.EWWWWWWEE..',
      '.eWWWWWWee..',
      '..EE....EE..',
      '..WW....WW..',
      '............',
    ]),
    beagle2: bake([
      '............',
      '...b....bb..',
      '..bb...bEEb.',
      '..EEEEEbEKb.',
      '.EEEEEEEEEE.',
      '.EWWWWWWEE..',
      '.eWWWWWWee..',
      '...EE..EE...',
      '..WW....WW..',
      '............',
    ]),

    // 2. Greyhound (Zoomie — sleek silver-blue sprinter with red festive bandana!)
    greyhound1: bake([
      '........ZZ..',
      '.......ZZKZ.',
      '......ZZZKK.',
      'Z....RRRZZ..',
      '.ZZZZZRRZ...',
      '..ZZZZZZ....',
      '..z....z....',
      '.z......z...',
      '............',
      '............',
    ]),
    greyhound2: bake([
      '........ZZ..',
      '.......ZZKZ.',
      '......ZZZKK.',
      '.Z...RRRZZ..',
      '..ZZZZRRZ...',
      '..ZZZZZZ....',
      '...z..z.....',
      '..z....z....',
      '............',
      '............',
    ]),

    // 3. Sleepy Bulldog (Chunky square guard dog with spiked red holiday collar!)
    bulldog1: bake([
      '............',
      '......eEEe..',
      '.eEEEEEEKKe.',
      '.EEEEEEKKKe.',
      '.EEERRWWEE..',
      '.eeEEEEeee..',
      '.eeEEEEeee..',
      '..ee....ee..',
      '..WW....WW..',
      '............',
    ]),
    bulldogSleep: bake([
      '............',
      '............',
      '....eEEe....',
      '..eEEEEEEe..',
      '.EEEERRqqEe.',
      '.eeEEEEEqqe.',
      '.eeWWWWWWee.',
      '..eeeeeeee..',
      '............',
      '............',
    ]),

    // 4. Festive Sweater Pug (Flanker — curly tail, black snout, green sweater!)
    pug1: bake([
      '............',
      '.QQ....qq...',
      'Q..QQ.qQQq..',
      '..GGGGQQKK..',
      '..GRRGQQKK..',
      '..GGGGQQq...',
      '...QQ..QQ...',
      '..qq....qq..',
      '............',
      '............',
    ]),
    pug2: bake([
      '............',
      '..Q....qq...',
      '.Q.QQ.qQQq..',
      '..GGGGQQKK..',
      '..GRRGQQKK..',
      '..GGGGQQq...',
      '..QQ....QQ..',
      '...qq..qq...',
      '............',
      '............',
    ]),

    // 5. MEGA ST. BERNARD (Boss Hound — big fluffy mountain dog with cocoa barrel collar!)
    stBernard1: bake([
      '...........bbbb.',
      '..B.......bWWWWb',
      '.BBB.....bbWKKWb',
      '..BBBBBBBBWWKKWb',
      '.BBWWWWWWBBWKKb.',
      '.BWWWWWWWWBYYBb.',
      '.BWWWWWWWWBYYB..',
      '.bBWWWWWWBBBB...',
      '..BB......BB....',
      '..WW......WW....',
      '..WW......WW....',
      '................',
    ]),
    stBernard2: bake([
      '...........bbbb.',
      '...B......bWWWWb',
      '..BBB....bbWKKWb',
      '..BBBBBBBBWWKKWb',
      '.BBWWWWWWBBWKKb.',
      '.BWWWWWWWWBYYBb.',
      '.BWWWWWWWWBYYB..',
      '.bBWWWWWWBBBB...',
      '...BB....BB.....',
      '..WW......WW....',
      '................',
      '................',
    ]),

    // Dog Bone!
    bone: bake([
      '.WW......WW.',
      'WWWWWWWWWWWW',
      'WWwwwwwwwwWW',
      '.WW......WW.',
    ]),

    // Squeaky Tennis Ball!
    ball: bake([
      '..VVVV..',
      '.VVWWVV.',
      'VVWVVWVV',
      'VVVVWVVV',
      '.VVWVVv.',
      '..vvvv..',
    ]),

    // Giant Turkey Leg (Boss Feast!)
    turkey: bake([
      '....BBBB....',
      '..BBBBBBBb..',
      '.BBOOBBBBBb.',
      '.BBBBBBBBbb.',
      '..bbbbbbWW..',
      '........WWW.',
      '.........WW.',
    ]),

    // Delivery Christmas Tree (Unlit / Ready)
    treeLit: bake([
      '.....YY.....',
      '....YYYY....',
      '....GGGG....',
      '...GGRGGG...',
      '..GGGGGYYG..',
      '..GGCCGGGG..',
      '.GGGGGRGGGG.',
      '.gGGYYGGGGg.',
      'gggggggggggg',
      '....bbbb....',
      '....bbbb....',
      '............',
    ]),
    treeGold: bake([
      '.....WW.....',
      '....YYYY....',
      '...YYYYYY...',
      '..YYWWYYYY..',
      '..YYYYRRYY..',
      '.YYYYYYYYYY.',
      '.YYWWYYYYYY.',
      'YYYYYYYYYYYY',
      'yyyyyyyyyyyy',
      '....bbbb....',
      '....bbbb....',
      '............',
    ]),
    treeDone: bake([
      '.....YY.....',
      '....GGGG....',
      '...GGGGGG...',
      '..gGGGGGGg..',
      '.gGGGGGGGGg.',
      '.gggggggggg.',
      '.RRYYbbYYCC.',
      '.YYYYbbYYYY.',
      '.RRYYbbYYCC.',
      '............',
    ]),

    // Warp Chimney
    chimneyCyan: bake([
      '.WWWWWWWWWW.',
      'WCHHHHHHHHCW',
      'WHCCCCCCCCWH',
      '.TttTttTttT.',
      '.tTttTttTtT.',
      '.TttTttTttT.',
      '.tTttTttTtT.',
      '.TttTttTttT.',
    ]),
    chimneyGold: bake([
      '.WWWWWWWWWW.',
      'WYFFFFFFFFYW',
      'WFYYYYYYYYWF',
      '.TttTttTttT.',
      '.tTttTttTtT.',
      '.TttTttTttT.',
      '.tTttTttTtT.',
      '.TttTttTttT.',
    ]),

    // Getaway Sleigh (at Exit Gate!)
    sleigh: bake([
      '.......RRRR.....',
      '..GG..RRRRRR....',
      '.GYYG.RRWWWRR...',
      'RRRRRRRRRRRRRR..',
      'RRRRYYYYYYYYRRR.',
      '.rrrrrrrrrrrrr..',
      '..Y........Y..Y.',
      '.YYYYYYYYYYYYY..',
    ]),
  };

  global.PawsPresentsSprites = SPR;
})(window);
