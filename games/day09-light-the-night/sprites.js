(function (global) {
  'use strict';

  const S = global.XmasSprites;

  const EXTRA_PAL = {
    'U': '#38d9ff', // electric arc cyan
    'u': '#1270b8', // deep electric blue
    'M': '#9d5cff', // shadow boo purple
    'm': '#4f288a', // dark shadow purple
    'L': '#ffe866', // lantern warm glow yellow
    'l': '#d48b1c', // lantern brass
    'X': '#5b6a8a', // steel breaker box
    'x': '#2d374d', // dark breaker box
  };

  function bake(rows) {
    return S.bakeSprite(rows, EXTRA_PAL);
  }

  const SPR = {
    // P1 Santa Electrician (red suit + warm glowing golden lantern held out!)
    santa1: bake([
      '....RRRR....',
      '...RRRRRW...',
      '..WWWWWWWW..',
      '..WSSKKSSW..',
      '..WSSSSSSW..',
      '..WWWWWWWW.L',
      '..RRRRRRRRLL',
      '.WRRKKYYRRlL',
      '.WRRRRRRRR..',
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
      '..WWWWWWWW.L',
      '..RRRRRRRRLL',
      '.WRRKKYYRRlL',
      '..RRRRRRRR..',
      '...KK..KK...',
      '..KK....KK..',
      '............',
    ]),

    // P2 Elf Electrician (green suit + warm glowing lantern!)
    elf1: bake([
      '....GGGG....',
      '...GGGGGY...',
      '..RRRRRRRR..',
      '..RSSKKSSR..',
      '..RSSSSSSR..',
      '..GGGGGGGG.L',
      '.WGGKKYYGGLL',
      '.WGGGGGGGGlL',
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
      '..GGGGGGGG.L',
      '.WGGKKYYGGLL',
      '..GGGGGGGGlL',
      '...RR..RR...',
      '..bb....bb..',
      '............',
      '............',
    ]),

    // Spark Gremlin (mischievous buzzing electric blue imp!)
    gremlin1: bake([
      '..U......U..',
      '...UU..UU...',
      '..UUUUUUUU..',
      '.UUYYUUYYUU.',
      '.UUUUUUUUUU.',
      '..uUUWWUUu..',
      '..uUUUUUUu..',
      '.U.uu..uu.U.',
      '...u....u...',
      '............',
    ]),
    gremlin2: bake([
      '.U........U.',
      '..UU....UU..',
      '..UUUUUUUU..',
      '.UUYYUUYYUU.',
      '.UUUUUUUUUU.',
      '..uUWWWWUu..',
      '...uUUUUu...',
      '..U.u..u.U..',
      '..u......u..',
      '............',
    ]),

    // Shadow Grinch Boo (creeps in darkness, freezes shyly in Santa's lantern beam!)
    booChase: bake([
      '....MMMM....',
      '..MMMMMMMM..',
      '.MMMMMMMMMM.',
      '.MMRRMMRRMM.',
      '.MMMMMMMMMM.',
      '.MMMWWWMMMM.',
      '.mMMMMMMMMm.',
      '.mMmMMMMmMm.',
      '..m..mm..m..',
      '............',
    ]),
    booShy: bake([
      '....MMMM....',
      '..MMMMMMMM..',
      '.MMMMMMMMMM.',
      '.MMWMMMMWMM.',
      '.MMWMWWMWMM.',
      '.MMWWMMWWMM.',
      '.mMMMMMMMMm.',
      '.mMmMMMMmMm.',
      '..m..mm..m..',
      '............',
    ]),

    // Electrical Junction Box (Broken Sparking vs Fixed Glowing Green!)
    boxBroken: bake([
      '.xxxxxxxxxx.',
      'xXXXXXXXXXXx',
      'xXxxRRxxUUxX',
      'xXxRRRRxUUxX',
      'xXxxxxxxYYxX',
      'xXRRxUUxYYxX',
      'xXxxRxxUxxXX',
      'xXXXXXXXXXXx',
      '.xxxxxxxxxx.',
      '....xxxx....',
    ]),
    boxFixed: bake([
      '.xxxxxxxxxx.',
      'xXXXXXXXXXXx',
      'xXNNNNNNNNXx',
      'xXNWWNNNNNXx',
      'xXNNNNNNNNXx',
      'xXGGxYYxGGXx',
      'xXNNNNNNNNXx',
      'xXXXXXXXXXXx',
      '.xxxxxxxxxx.',
      '....xxxx....',
    ]),

    // Lantern Battery Bulb Pickup!
    battery: bake([
      '....LLLL....',
      '...LLWWLL...',
      '..LLWWWWLL..',
      '..LLLLLLLL..',
      '...LLLLLL...',
      '....XXXX....',
      '....xxxx....',
      '.....xx.....',
    ]),

    // Unlit vs Festively Lit Village Christmas Tree!
    treeDark: bake([
      '.....xx.....',
      '....gggg....',
      '...gggggg...',
      '..gggggggg..',
      '.gggggggggg.',
      'gggggggggggg',
      '....bbbb....',
      '....bbbb....',
    ]),
    treeBright: bake([
      '.....YY.....',
      '....GGGG....',
      '...GGRGGG...',
      '..GGYYGGGG..',
      '.GGCCGGGRGG.',
      'GGGGGGYYGGGG',
      '....bbbb....',
      '....bbbb....',
    ]),
  };

  global.LightTheNightSprites = SPR;
})(window);
