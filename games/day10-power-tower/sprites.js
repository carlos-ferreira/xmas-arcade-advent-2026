(function (global) {
  'use strict';

  const S = global.XmasSprites;

  const EXTRA_PAL = {
    'U': '#38d9ff', // electric cyan
    'u': '#1270b8', // deep electric blue
    'M': '#a864ff', // shadow boo purple
    'm': '#4f288a', // dark purple
    'L': '#ffe866', // warm flashlight / volt gold
    'l': '#d48b1c', // brass gold
    'X': '#6b7c9e', // steel grey
    'x': '#2c374f', // dark steel
    'E': '#3dff72', // friendly emerald green
    'e': '#158f3a', // deep green
  };

  function bake(rows) {
    return S.bakeSprite(rows, EXTRA_PAL);
  }

  const SPR = {
    // P1 Santa (active side-view hero with Frost-Spark Blaster & optional Flashlight!)
    santaIdle: bake([
      '....RRRR....',
      '...RRRRRW...',
      '..WWWWWWWW..',
      '..WSSKKSSW..',
      '..WSSSSSSW..',
      '..WWWWWWWW..',
      '..RRRRRRRRUU',
      '.WRRKKYYRRXu',
      '.WRRRRRRRR..',
      '..RRRRRRRR..',
      '..KK....KK..',
      '..KK....KK..',
    ]),
    santaRun: bake([
      '....RRRR....',
      '...RRRRRW...',
      '..WWWWWWWW..',
      '..WSSKKSSW..',
      '..WSSSSSSW..',
      '..WWWWWWWW..',
      '..RRRRRRRRUU',
      '.WRRKKYYRRXu',
      '..RRRRRRRR..',
      '...KK..KK...',
      '.KK......KK.',
      '............',
    ]),
    santaJump: bake([
      '....RRRR....',
      '...RRRRRW...',
      '..WWWWWWWW..',
      '..WSSKKSSW..',
      '..WSSSSSSW..',
      '.WWWWWWWWUU.',
      '.WRRRRRRRXu.',
      '..RRKKYYRR..',
      '..RRRRRRRR..',
      '.KK......KK.',
      '............',
      '............',
    ]),

    // P2 Elf Hero
    elfIdle: bake([
      '....GGGG....',
      '...GGGGGY...',
      '..RRRRRRRR..',
      '..RSSKKSSR..',
      '..RSSSSSSR..',
      '..GGGGGGGG..',
      '.WGGKKYYGGUU',
      '.WGGGGGGGGXu',
      '..GGGGGGGG..',
      '..RR....RR..',
      '..bb....bb..',
      '............',
    ]),
    elfRun: bake([
      '....GGGG....',
      '...GGGGGY...',
      '..RRRRRRRR..',
      '..RSSKKSSR..',
      '..RSSSSSSR..',
      '..GGGGGGGG..',
      '.WGGKKYYGGUU',
      '..GGGGGGGGXu',
      '...RR..RR...',
      '.bb......bb.',
      '............',
      '............',
    ]),

    // Enemy 1: Cheeky Hopper Spark-Gremlin (blue — jumps ledges & accidentally dodges snowballs!)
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

    // Enemy 2: Shadow Boo (floats in dark rooms, freezes shyly in Flashlight, POOFs when room powers ON!)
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

    // Enemy 3: Red Plug-Snatcher Imp (hops across platforms & steals loose Green Fuse Plugs!)
    imp1: bake([
      '.O........O.',
      '..OO....OO..',
      '..RRRRRRRR..',
      '.RRYYRRYYRR.',
      '.RRRRRRRRRR.',
      '.ArrWWWWrrA.',
      '..rRRRRRRr..',
      '..rr....rr..',
      '.KK......KK.',
      '............',
    ]),
    imp2: bake([
      '..O......O..',
      '...OO..OO...',
      '..RRRRRRRR..',
      '.RRYYRRYYRR.',
      '.RRRRRRRRRR.',
      '..rrWWWWrr..',
      '.ArRRRRRRrA.',
      '...rr..rr...',
      '..KK....KK..',
      '............',
    ]),

    // Enemy 4: Amber Volt-Crawler Bot (heavy patrol bot that charges fast when alerted!)
    crawler1: bake([
      '....LLLL....',
      '..XXLLLLXX..',
      '.XXXXXXXXXX.',
      '.XXYYXXYYXX.',
      '.XXXXXXXXXX.',
      '.xxLLLLLLxx.',
      '..xxxxxxxx..',
      '.KK.KK.KK.KK',
      '............',
    ]),
    crawler2: bake([
      '....WWWW....',
      '..XXLLLLXX..',
      '.XXXXXXXXXX.',
      '.XXYYXXYYXX.',
      '.XXXXXXXXXX.',
      '.xxLLLLLLxx.',
      '..xxxxxxxx..',
      '..KK.KK.KK..',
      '............',
    ]),

    // Penthouse Mega Boss: Crowned Volt-Krampus Dynamo!
    boss1: bake([
      '...Y..Y..Y..',
      '...YYYYYY...',
      '..RRRRRRRR..',
      '.RRUUUUUURR.',
      '.RRYWUUWYRr.',
      '.RRUUUUUURR.',
      'xRRRRWWWRRRx',
      'xXXRRRRRRXXx',
      '.XXLLYYLLXX.',
      '..XXRRRRXX..',
      '..KK....KK..',
      '.KK......KK.',
    ]),
    boss2: bake([
      '...Y..Y..Y..',
      '...YYYYYY...',
      '..RRRRRRRR..',
      '.RRUUUUUURR.',
      '.RRYWUUWYRr.',
      '.RRUUUUUURR.',
      'xXRRRRWWWRXx',
      '.XXRRRRRRXX.',
      'xXXLLYYLLXXx',
      '..XXRRRRXX..',
      '...KK..KK...',
      '..KK....KK..',
    ]),

    // Kickable Frozen Electric Snowball (roll to bowl enemies across the floor!)
    snowball1: bake([
      '...UUUUUU...',
      '..UWWWWWWU..',
      '.UWWUWWWWWU.',
      '.UWWWWWWUWU.',
      '.UWWUWWWWWU.',
      '.UWWWWWWUWU.',
      '..UWWWWWWU..',
      '...UUUUUU...',
    ]),
    snowball2: bake([
      '...UUUUUU...',
      '..UWWWWWWU..',
      '.UWWWWUWWWU.',
      '.UWUWWWWWWU.',
      '.UWWWWUWWWU.',
      '.UWUWWWWWWU.',
      '..UWWWWWWU..',
      '...UUUUUU...',
    ]),

    // Tactical Flashlight Pickup!
    flashlight: bake([
      '........LL..',
      '.......LLW..',
      '.xxxxxxLLL..',
      'xXXXXXXLLW..',
      'xXYYXXXLLL..',
      '.xxxxxxLLW..',
      '........LL..',
    ]),

    // Friendly Glowing Green & Gold 2-Prong Fuse Plug!
    plug: bake([
      '..WW....WW..',
      '..WW....WW..',
      '..YY....YY..',
      '.EEEEEEEEEE.',
      '.EEWWWWWWEE.',
      '.EeeeeeeeeE.',
      '..eeeeeeee..',
      '....eYYe....',
      '.....ee.....',
    ]),

    // Lantern Battery Pack Pickup!
    battery: bake([
      '....XXXX....',
      '..xLLLLLLx..',
      '..xLWWWWLx..',
      '..xLLLLLLx..',
      '..xLllllLx..',
      '..xLLLLLLx..',
      '..xxxxxxxx..',
    ]),

    // Rapid Arc Coil Power-Up (10s Machine-Gun Chain Lightning!)
    coil: bake([
      '....UUUU....',
      '...UUWWUU...',
      '..UULLLLUU..',
      '...UUWWUU...',
      '..UULLLLUU..',
      '...UUWWUU...',
      '....XXXX....',
      '...xxxxxx...',
    ]),

    // High-Voltage Overdrive Star Power-Up (8s Invincible Bright Santa!)
    voltStar: bake([
      '.....LL.....',
      '.....LL.....',
      '.LLLLWWLLLL.',
      '..LLWWWWLL..',
      '...LLLLLL...',
      '..LLL..LLL..',
      '.LL......LL.',
    ]),

    // Breaker Boxes (Broken / Blown Smoking / Powered Fixed!)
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
    ]),
    boxBlown: bake([
      '.xxxxxxxxxx.',
      'xKKxKKKKxKKx',
      'xKxxKKKKxxKx',
      'xKKOOKKxxKKx',
      'xKxxKKOOKKKx',
      'xKKxxKKxxKKx',
      'xKKKxxxxKKKx',
      'xKKxKKKKxKKx',
      '.xxxxxxxxxx.',
    ]),
    boxFixed: bake([
      '.xxxxxxxxxx.',
      'xXXXXXXXXXXx',
      'xXEEEEEEEEEx',
      'xXEWWEEEEEXx',
      'xXEEEEEEEEEx',
      'xXeeXYYXeeXx',
      'xXEEEEEEEEEx',
      'xXXXXXXXXXXx',
      '.xxxxxxxxxx.',
    ]),

    // Master Rooftop Christmas Tree (Dark vs Lit!)
    treeDark: bake([
      '.....xx.....',
      '....eeee....',
      '...eeeeee...',
      '..eeeeeeee..',
      '.eeeeeeeeee.',
      'eeeeeeeeeeee',
      '....bbbb....',
      '....bbbb....',
    ]),
    treeBright: bake([
      '.....LL.....',
      '....EEEE....',
      '...EEREEE...',
      '..EELLLEEE..',
      '.EEUUEEEREE.',
      'EEEEEELLLEEE',
      '....bbbb....',
      '....bbbb....',
    ]),
  };

  global.PowerTowerSprites = SPR;
})(window);
