(function (global) {
  'use strict';

  const Storage = global.XmasStorage;
  const prefs = Storage ? Storage.getPrefs() : { muted: false, bgm: true };

  // Clean equal-temperament note-name parser ('C4', 'F#5', 'Bb3', 0/null -> rest)
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const noteCache = new Map();
  function noteHz(n) {
    if (!n) return 0;
    if (typeof n === 'number') return n;
    if (noteCache.has(n)) return noteCache.get(n);
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
    if (!m) return 0;
    let semi = SEMI[m[1]];
    if (m[2] === '#') semi += 1;
    else if (m[2] === 'b') semi -= 1;
    const midi = (parseInt(m[3], 10) + 1) * 12 + semi;
    const hz = 440 * Math.pow(2, (midi - 69) / 12);
    noteCache.set(n, hz);
    return hz;
  }

  // ===== MULTI-SECTION HOLIDAY CHIPTUNE COMPOSITIONS =====
  // Each song has distinct sections (A, B, C...) + harmony chords + drum styles,
  // and each game mood cycles through a multi-song playlist with rotating voicings
  // and live arrangement layers so the music evolves instead of looping identically!
  const SONGS = {
    // 1. Jingle Bells (Full Chorus + Verse + Festive Bridge!)
    jingleFull: {
      stepMs: 148,
      drumStyle: 'bounce',
      order: ['A', 'B', 'C', 'B'],
      sections: {
        A: {
          lead: [
            'E5',0,'E5',0,'E5',0,0,0, 'E5',0,'E5',0,'E5',0,0,0,
            'E5',0,'G5',0,'C5',0,'D5',0, 'E5',0,0,0,0,0,0,0,
            'F5',0,'F5',0,'F5',0,'F5',0, 'F5',0,'E5',0,'E5',0,'E5','E5',
            'E5',0,'D5',0,'D5',0,'E5',0, 'D5',0,0,0,'G5',0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'C3',0,'G3',0, 'C3',0,'G3',0,'C3',0,'E3',0,
            'C3',0,'G3',0,'A3',0,'G3',0, 'C3',0,'E3',0,'G3',0,'C3',0,
            'F3',0,'C4',0,'F3',0,'A3',0, 'C3',0,'G3',0,'C3',0,'E3',0,
            'D3',0,'A3',0,'D3',0,'F#3',0, 'G3',0,'D3',0,'G3',0,'B3',0,
          ],
          chords: [
            ['C4','E4','G4'], ['C4','E4','G4'], ['C4','E4','G4'], ['C4','E4','G4'],
            ['F4','A4','C5'], ['C4','E4','G4'], ['D4','F#4','A4'], ['G4','B4','D5'],
          ],
        },
        B: {
          lead: [
            'E5',0,'E5',0,'E5',0,0,0, 'E5',0,'E5',0,'E5',0,0,0,
            'E5',0,'G5',0,'C5',0,'D5',0, 'E5',0,0,0,0,0,0,0,
            'F5',0,'F5',0,'F5',0,'F5',0, 'F5',0,'E5',0,'E5',0,'E5','E5',
            'G5',0,'G5',0,'F5',0,'D5',0, 'C5',0,0,0,0,0,'G4',0,
          ],
          bass: [
            'C3',0,'G3',0,'C3',0,'G3',0, 'C3',0,'G3',0,'C3',0,'E3',0,
            'C3',0,'G3',0,'A3',0,'B3',0, 'C4',0,'G3',0,'E3',0,'C3',0,
            'F3',0,'C4',0,'F3',0,'A3',0, 'C3',0,'G3',0,'E3',0,'C3',0,
            'G3',0,'B3',0,'D4',0,'G3',0, 'C3',0,'G3',0,'C3',0,0,0,
          ],
          chords: [
            ['C4','E4','G4'], ['C4','E4','G4'], ['C4','E4','G4'], ['C4','E4','G4'],
            ['F4','A4','C5'], ['C4','E4','G4'], ['G4','B4','D5'], ['C4','E4','G4'],
          ],
        },
        C: {
          // Dashing through the snow (verse!)
          lead: [
            'G4',0,'E5',0,'D5',0,'C5',0, 'G4',0,0,0,0,0,'G4','G4',
            'G4',0,'E5',0,'D5',0,'C5',0, 'A4',0,0,0,0,0,0,0,
            'A4',0,'F5',0,'E5',0,'D5',0, 'B4',0,0,0,0,0,'G5',0,
            'G5',0,'G5',0,'F5',0,'D5',0, 'E5',0,0,0,0,0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'E3',0,'G3',0, 'C3',0,'G3',0,'E3',0,'C3',0,
            'C3',0,'G3',0,'E3',0,'G3',0, 'F3',0,'C4',0,'A3',0,'F3',0,
            'F3',0,'C4',0,'A3',0,'F3',0, 'G3',0,'D4',0,'B3',0,'G3',0,
            'G3',0,'B3',0,'D4',0,'G3',0, 'C3',0,'E3',0,'G3',0,'C3',0,
          ],
          chords: [
            ['C4','E4','G4'], ['C4','E4','G4'], ['C4','E4','G4'], ['F4','A4','C5'],
            ['F4','A4','C5'], ['G4','B4','D5'], ['G4','B4','D5'], ['C4','E4','G4'],
          ],
        },
      },
    },

    // 2. Deck the Halls (Bouncy Fa-La-La Arcade!)
    deckHalls: {
      stepMs: 145,
      drumStyle: 'bounce',
      order: ['A', 'A', 'B', 'A'],
      sections: {
        A: {
          lead: [
            'G5',0,0,'F5','E5',0,'D5',0, 'C5',0,'D5',0,'E5',0,'C5',0,
            'D5','E5','F5','D5','E5',0,0,'D5', 'C5',0,'B4',0,'C5',0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'C3',0,'G3',0, 'C3',0,'G3',0,'E3',0,'C3',0,
            'F3',0,'D3',0,'G3',0,'G3',0, 'C3',0,'G3',0,'C3',0,'E3',0,
          ],
          chords: [
            ['C4','E4','G4'], ['C4','E4','G4'], ['F4','A4','C5'], ['C4','G4','C5'],
          ],
        },
        B: {
          lead: [
            'D5',0,0,'E5','F5',0,'D5',0, 'E5',0,0,'F5','G5',0,'D5',0,
            'E5','F#5','G5',0,'A5','B5','C6',0, 'B5',0,'A5',0,'G5',0,0,0,
          ],
          bass: [
            'G3',0,'D3',0,'G3',0,'B3',0, 'C3',0,'G3',0,'G3',0,'B3',0,
            'C3',0,'D3',0,'E3',0,'A3',0, 'D3',0,'F#3',0,'G3',0,'D3',0,
          ],
          chords: [
            ['G4','B4','D5'], ['C4','E4','G4'], ['A4','C5','E5'], ['G4','B4','D5'],
          ],
        },
      },
    },

    // 3. We Wish You a Merry Christmas (Peppy Arcade Mix)
    merryWish: {
      stepMs: 152,
      drumStyle: 'waltz',
      order: ['A', 'B'],
      sections: {
        A: {
          lead: [
            'G4',0,'C5',0,'C5','D5','C5','B4', 'A4',0,'A4',0,'A4',0,0,0,
            'A4',0,'D5',0,'D5','E5','D5','C5', 'B4',0,'G4',0,'G4',0,0,0,
            'G4',0,'E5',0,'E5','F5','E5','D5', 'C5',0,'A4',0,'G4','G4',0,0,
            'A4',0,'D5',0,'B4',0,'C5',0, 0,0,0,0,0,0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'E3',0,'G3',0, 'F3',0,'C4',0,'A3',0,'F3',0,
            'D3',0,'A3',0,'F#3',0,'A3',0, 'G3',0,'D4',0,'B3',0,'G3',0,
            'E3',0,'B3',0,'G#3',0,'E3',0, 'A3',0,'E4',0,'C4',0,'A3',0,
            'F3',0,'D3',0,'G3',0,'C3',0, 'C3',0,'G3',0,'C3',0,0,0,
          ],
          chords: [
            ['C4','E4','G4'], ['F4','A4','C5'], ['D4','F#4','A4'], ['G4','B4','D5'],
            ['E4','G#4','B4'], ['A4','C5','E5'], ['F4','G4','B4'], ['C4','E4','G4'],
          ],
        },
        B: {
          // Good tidings we bring!
          lead: [
            'G4',0,'C5',0,'C5',0,'C5',0, 'B4',0,0,0,'B4',0,0,0,
            'C5',0,'B4',0,'A4',0,'G4',0, 'D5',0,0,0,0,0,0,0,
            'E5',0,'D5',0,'C5',0,'G5',0, 'G4',0,'G4',0,0,0,'G4','G4',
            'A4',0,'D5',0,'B4',0,'C5',0, 0,0,0,0,0,0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'E3',0,'C3',0, 'G3',0,'D4',0,'B3',0,'G3',0,
            'A3',0,'E4',0,'C4',0,'A3',0, 'D3',0,'A3',0,'G3',0,'D3',0,
            'C3',0,'G3',0,'E3',0,'C3',0, 'E3',0,'B3',0,'G3',0,'E3',0,
            'F3',0,'D3',0,'G3',0,'C3',0, 'C3',0,'G3',0,'C3',0,0,0,
          ],
          chords: [
            ['C4','E4','G4'], ['G4','B4','D5'], ['A4','C5','E5'], ['D4','F#4','A4'],
            ['C4','E4','G4'], ['E4','G4','B4'], ['F4','G4','D5'], ['C4','E4','G4'],
          ],
        },
      },
    },

    // 4. God Rest Ye Merry Gentlemen — Slinky Minor Stealth Groove (Day 02!)
    merrySpy: {
      stepMs: 162,
      drumStyle: 'stealth',
      order: ['A', 'B', 'C', 'A'],
      sections: {
        A: {
          lead: [
            'D4',0,'D4',0,'A4',0,'A4',0, 'G4',0,'F4',0,'E4',0,'D4',0,
            'C4',0,'D4',0,'E4',0,'F4',0, 'G4',0,'A4',0,0,0,0,0,
          ],
          bass: [
            'D2',0,'A2',0,'D3',0,'A2',0, 'Bb2',0,'F3',0,'A2',0,'E3',0,
            'C3',0,'G3',0,'D3',0,'F3',0, 'G2',0,'D3',0,'A2',0,'E3',0,
          ],
          chords: [
            ['D4','F4','A4'], ['Bb3','D4','F4'], ['C4','E4','G4'], ['A3','C#4','E4'],
          ],
        },
        B: {
          lead: [
            'A4',0,'Bb4',0,'G4',0,'A4',0, 'Bb4',0,'C5',0,'D5',0,'A4',0,
            'G4',0,'F4',0,'D4',0,'E4',0, 'F4',0,0,0,'G4',0,'F4','G4',
            'A4',0,'Bb4',0,'A4',0,'G4',0, 'F4',0,'E4',0,'D4',0,0,0,
          ],
          bass: [
            'D2',0,'A2',0,'G2',0,'D3',0, 'Bb2',0,'F3',0,'D3',0,'A2',0,
            'G2',0,'D3',0,'A2',0,'E3',0, 'D2',0,'A2',0,'G2',0,'D3',0,
            'F2',0,'C3',0,'G2',0,'D3',0, 'A2',0,'E3',0,'D2',0,'A2',0,
          ],
          chords: [
            ['D4','F4','A4'], ['Bb3','D4','F4'], ['G3','Bb3','D4'], ['D4','F4','A4'],
            ['F4','A4','C5'], ['A3','C#4','E4'],
          ],
        },
        C: {
          // Cool sneaking bass-led spy break!
          lead: [
            0,0,'A4',0,0,0,'Bb4','A4', 'G4',0,0,0,'F4',0,'E4',0,
            0,0,'D4',0,0,'F4','A4',0, 'G4',0,'E4',0,'D4',0,0,0,
          ],
          bass: [
            'D2',0,'F2',0,'A2',0,'G2',0, 'D2',0,'F2',0,'Ab2',0,'G2',0,
            'C2',0,'E2',0,'G2',0,'F2',0, 'A2',0,'G2',0,'F2',0,'E2',0,
          ],
          chords: [
            ['D4','F4','A4'], ['G3','Bb3','D4'], ['C4','E4','G4'], ['A3','C#4','E4'],
          ],
        },
      },
    },

    // 5. Carol of the Bells (Works great in BOTH Stealth tension AND Fast Survivor Action!)
    carolAction: {
      stepMs: 128,
      drumStyle: 'drive',
      order: ['A', 'B', 'C', 'D'],
      sections: {
        A: {
          lead: [
            'G5',0,'F#5','G5','E5',0, 'G5',0,'F#5','G5','E5',0,
            'G5',0,'F#5','G5','E5',0, 'G5',0,'F#5','G5','E5',0,
          ],
          bass: [
            'E3',0,0,'E3',0,0, 'D3',0,0,'D3',0,0,
            'C3',0,0,'C3',0,0, 'B2',0,0,'B2',0,0,
          ],
          chords: [
            ['E4','G4','B4'], ['D4','F#4','A4'], ['C4','E4','G4'], ['B3','D#4','F#4'],
          ],
        },
        B: {
          lead: [
            'B5',0,'A5','B5','G5',0, 'B5',0,'A5','B5','G5',0,
            'E6',0,'E6','E6','D6','C6', 'B5',0,'B5','B5','A5','G5',
          ],
          bass: [
            'E3',0,'B3',0,'E3',0, 'G3',0,'D4',0,'G3',0,
            'C3',0,'G3',0,'C4',0, 'E3',0,'B3',0,'G3',0,
          ],
          chords: [
            ['E4','G4','B4'], ['G4','B4','D5'], ['C4','E4','G4'], ['E4','G4','B4'],
          ],
        },
        C: {
          lead: [
            'A5',0,'A5','A5','B5','A5', 'G5',0,'F#5','G5','E5',0,
            'B4','C#5','D#5','E5','F#5','G5', 'A5',0,'B5',0,'A5',0,
          ],
          bass: [
            'A2',0,'E3',0,'A3',0, 'E3',0,'B3',0,'E3',0,
            'B2',0,'F#3',0,'B3',0, 'B2',0,'D#3',0,'F#3',0,
          ],
          chords: [
            ['A4','C5','E5'], ['E4','G4','B4'], ['B3','D#4','F#4'], ['B3','F#4','A4'],
          ],
        },
        D: {
          lead: [
            'E5',0,'F#5','G5','A5','B5', 'C6',0,'B5',0,'A5',0,
            'G5',0,'F#5',0,'E5',0, 'B5',0,0,0,0,0,
          ],
          bass: [
            'E3',0,'G3',0,'B3',0, 'C3',0,'E3',0,'G3',0,
            'A2',0,'B2',0,'E3',0, 'B2',0,'D#3',0,'F#3',0,
          ],
          chords: [
            ['E4','G4','B4'], ['C4','E4','G4'], ['A3','C4','E4'], ['B3','D#4','F#4'],
          ],
        },
      },
    },

    // 6. Up on the Housetop — High-Energy Rooftop Runner! (Day 03!)
    housetopDash: {
      stepMs: 126,
      drumStyle: 'gallop',
      order: ['A', 'A', 'B', 'C'],
      sections: {
        A: {
          lead: [
            'G5',0,'G5','A5','G5',0,'E5',0, 'C5',0,'E5',0,'G5',0,0,0,
            'A5',0,'A5',0,'G5',0,'E5',0, 'D5',0,'G5',0,'G5',0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'C3',0,'G3',0, 'C3',0,'E3',0,'G3',0,'C3',0,
            'F3',0,'C4',0,'C3',0,'G3',0, 'G3',0,'D3',0,'G3',0,'B3',0,
          ],
          chords: [
            ['C4','E4','G4'], ['C4','E4','G4'], ['F4','A4','C5'], ['G4','B4','D5'],
          ],
        },
        B: {
          // Ho ho ho, who wouldn't go!
          lead: [
            'F5',0,'F5',0,'A5',0,0,0, 'G5',0,'G5','G5','E5',0,0,0,
            'D5',0,'D5',0,'F5',0,0,0, 'E5',0,'G5','G5','C5',0,0,0,
          ],
          bass: [
            'F3',0,'C4',0,'F3',0,'A3',0, 'C3',0,'G3',0,'C3',0,'E3',0,
            'G3',0,'D4',0,'G3',0,'B3',0, 'C3',0,'G3',0,'C3',0,'E3',0,
          ],
          chords: [
            ['F4','A4','C5'], ['C4','E4','G4'], ['G4','B4','D5'], ['C4','E4','G4'],
          ],
        },
        C: {
          // Click click click! Down through the chimney!
          lead: [
            'G5',0,'G5',0,'A5',0,'G5',0, 'E5',0,'C5',0,'E5',0,'G5',0,
            'A5',0,'A5','A5','G5',0,'F5',0, 'E5',0,'D5',0,'C5',0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'A3',0,'E3',0, 'C3',0,'G3',0,'E3',0,'C3',0,
            'F3',0,'C4',0,'G3',0,'B3',0, 'C3',0,'G3',0,'C3',0,0,0,
          ],
          chords: [
            ['C4','E4','G4'], ['A4','C5','E5'], ['F4','A4','D5'], ['C4','E4','G4'],
          ],
        },
      },
    },

    // 7. Joy to the World — Turbo Sleigh Chiptune! (Day 03 playlist #2!)
    joyTurbo: {
      stepMs: 132,
      drumStyle: 'gallop',
      order: ['A', 'B'],
      sections: {
        A: {
          lead: [
            'C6',0,'B5',0,'A5',0,'G5',0, 0,'F5','E5',0,'D5',0,'C5',0,
            0,0,'G5',0,'A5',0,0,'A5', 'B5',0,0,'B5','C6',0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'F3',0,'C3',0, 'G3',0,'C3',0,'G3',0,'C3',0,
            'G3',0,'B3',0,'F3',0,'C4',0, 'G3',0,'D4',0,'C3',0,'G3',0,
          ],
          chords: [
            ['C4','E4','G4'], ['F4','G4','C5'], ['F4','A4','C5'], ['G4','C5','E5'],
          ],
        },
        B: {
          lead: [
            'C6','C6','B5','A5','G5',0,'G5','F5', 'E5',0,'C6','C6','B5','A5','G5',0,
            'E5','E5','E5','E5','E5','F5','G5',0, 'F5','E5','D5','D5','D5','E5','F5',0,
            'E5','D5','C5',0,'C6',0,'A5',0, 'G5',0,'F5','E5','D5',0,'C5',0,
          ],
          bass: [
            'C3',0,'G3',0,'C3',0,'G3',0, 'C3',0,'G3',0,'C3',0,'E3',0,
            'C3',0,'G3',0,'C3',0,'E3',0, 'G3',0,'D4',0,'G3',0,'B3',0,
            'C3',0,'E3',0,'F3',0,'A3',0, 'G3',0,'B3',0,'C3',0,'G3',0,
          ],
          chords: [
            ['C4','E4','G4'], ['C4','E4','G4'], ['C4','E4','G4'], ['G4','B4','D5'],
            ['C4','F4','A4'], ['G4','B4','C5'],
          ],
        },
      },
    },

    // 8. Nutcracker March — Heroic Action Chiptune (Day 04 Survivor playlist #2!)
    nutcrackerBlitz: {
      stepMs: 124,
      drumStyle: 'drive',
      order: ['A', 'B', 'A', 'C'],
      sections: {
        A: {
          lead: [
            'G5',0,'G5','G5','G5',0,'E5',0, 'A5',0,'G5',0,'E5',0,0,0,
            'C6',0,'B5','A5','G5',0,'F#5',0, 'G5',0,'D5',0,'G5',0,0,0,
          ],
          bass: [
            'G2',0,'D3',0,'G3',0,'B3',0, 'C3',0,'G3',0,'C3',0,'G3',0,
            'A2',0,'E3',0,'D3',0,'A3',0, 'G2',0,'D3',0,'G2',0,'D3',0,
          ],
          chords: [
            ['G4','B4','D5'], ['C4','E4','G4'], ['A4','C5','D5'], ['G4','B4','D5'],
          ],
        },
        B: {
          lead: [
            'D5','E5','F#5','G5','A5',0,'F#5',0, 'G5','A5','B5','C6','D6',0,'B5',0,
            'C6',0,'A5',0,'B5',0,'G5',0, 'A5',0,'F#5',0,'D5',0,0,0,
          ],
          bass: [
            'D3',0,'A3',0,'D3',0,'F#3',0, 'G2',0,'D3',0,'G3',0,'B3',0,
            'C3',0,'A2',0,'G2',0,'E3',0, 'D3',0,'A3',0,'D3',0,'A2',0,
          ],
          chords: [
            ['D4','F#4','A4'], ['G4','B4','D5'], ['C4','E4','G4'], ['D4','F#4','A4'],
          ],
        },
        C: {
          // Sugar Plum Sparkle Bridge!
          lead: [
            'E5',0,'G5',0,'E5',0,'D#5',0, 'E5',0,'C5',0,'B4',0,0,0,
            'A4',0,'C5',0,'F#5',0,'E5',0, 'D#5',0,'B4',0,'E5',0,0,0,
          ],
          bass: [
            'E2',0,'B2',0,'E3',0,'B2',0, 'C3',0,'G3',0,'B2',0,'F#3',0,
            'A2',0,'E3',0,'A2',0,'C3',0, 'B2',0,'F#3',0,'E2',0,'B2',0,
          ],
          chords: [
            ['E4','G4','B4'], ['C4','E4','B4'], ['A3','C4','E4'], ['B3','D#4','F#4'],
          ],
        },
      },
    },

    // 9. Silent Night — Mellow Stealth Music-Box Break (Day 02 playlist #2!)
    silentBox: {
      stepMs: 185,
      drumStyle: 'stealth',
      order: ['A', 'B'],
      sections: {
        A: {
          lead: [
            'G4',0,0,'A4','G4',0,'E4',0, 0,0,0,0, 'G4',0,0,'A4','G4',0,'E4',0, 0,0,0,0,
            'D5',0,0,0,'D5',0,'B4',0, 0,0,0,0, 'C5',0,0,0,'C5',0,'G4',0, 0,0,0,0,
          ],
          bass: [
            'C3',0,'G3',0,'E3',0,'G3',0, 'C3',0,'G3',0, 'C3',0,'G3',0,'E3',0,'G3',0, 'C3',0,'G3',0,
            'G2',0,'D3',0,'B3',0,'D3',0, 'G2',0,'D3',0, 'C3',0,'G3',0,'E3',0,'G3',0, 'C3',0,'G3',0,
          ],
          chords: [
            ['C4','E4','G4'], ['C4','E4','G4'], ['G3','B3','D4'], ['C4','E4','G4'],
          ],
        },
        B: {
          lead: [
            'A4',0,0,0,'A4',0,'C5',0, 'B4',0,'A4',0, 'G4',0,0,'A4','G4',0,'E4',0, 0,0,0,0,
            'D5',0,0,0,'D5',0,'F5',0, 'D5',0,'B4',0, 'C5',0,0,0,'E5',0,0,0, 'C5',0,'G4','E4',
          ],
          bass: [
            'F2',0,'C3',0,'A3',0,'C3',0, 'F2',0,'C3',0, 'C3',0,'G3',0,'E3',0,'G3',0, 'C3',0,'G3',0,
            'G2',0,'D3',0,'B3',0,'D3',0, 'G2',0,'B2',0, 'C3',0,'G3',0,'E3',0,'G3',0, 'C3',0,0,0,
          ],
          chords: [
            ['F4','A4','C5'], ['C4','E4','G4'], ['G3','B3','D4'], ['C4','E4','G4'],
          ],
        },
      },
    },

    // 10. Jingle Bells (Haunted C-Minor Blackout Edition!)
    jingleDark: {
      stepMs: 162,
      drumStyle: 'underground',
      underground: true,
      order: ['A', 'B', 'C', 'B'],
      sections: {
        A: {
          lead: [
            'Eb4',0,'Eb4',0,'Eb4',0,0,0, 'Eb4',0,'Eb4',0,'Eb4',0,0,0,
            'Eb4',0,'G4',0,'C4',0,'D4',0, 'Eb4',0,0,0,0,0,0,0,
            'F4',0,'F4',0,'F4',0,'F4',0, 'F4',0,'Eb4',0,'Eb4',0,'Eb4','Eb4',
            'Eb4',0,'D4',0,'D4',0,'Eb4',0, 'D4',0,0,0,'G4',0,0,0,
          ],
          bass: [
            'C2',0,'G2',0,'Eb2',0,'G2',0, 'C2',0,'G2',0,'Ab2',0,'G2',0,
            'C2',0,'G2',0,'Ab2',0,'F2',0, 'C2',0,'Eb2',0,'G2',0,'C2',0,
            'F2',0,'C3',0,'Ab2',0,'F2',0, 'C2',0,'G2',0,'Eb2',0,'C2',0,
            'D2',0,'Ab2',0,'F2',0,'D2',0, 'G2',0,'D2',0,'G2',0,'B2',0,
          ],
          chords: [
            ['C3','Eb3','G3'], ['C3','Eb3','G3'], ['Ab2','C3','Eb3'], ['C3','Eb3','G3'],
            ['F3','Ab3','C4'], ['C3','Eb3','G3'], ['D3','F3','Ab3'], ['G2','B2','D3'],
          ],
        },
        B: {
          lead: [
            'Eb4',0,'Eb4',0,'Eb4',0,0,0, 'Eb4',0,'Eb4',0,'Eb4',0,0,0,
            'Eb4',0,'G4',0,'C4',0,'D4',0, 'Eb4',0,0,0,0,0,0,0,
            'F4',0,'F4',0,'F4',0,'F4',0, 'F4',0,'Eb4',0,'Eb4',0,'Eb4','Eb4',
            'G4',0,'G4',0,'F4',0,'D4',0, 'C4',0,0,0,0,0,'B3',0,
          ],
          bass: [
            'C2',0,'G2',0,'Eb2',0,'G2',0, 'C2',0,'G2',0,'Ab2',0,'G2',0,
            'C2',0,'G2',0,'Ab2',0,'G2',0, 'C2',0,'Eb2',0,'G2',0,'C2',0,
            'F2',0,'C3',0,'Ab2',0,'F2',0, 'C2',0,'G2',0,'Eb2',0,'C2',0,
            'G2',0,'B2',0,'D3',0,'G2',0, 'C2',0,'G2',0,'C2',0,0,0,
          ],
          chords: [
            ['C3','Eb3','G3'], ['C3','Eb3','G3'], ['Ab2','C3','Eb3'], ['C3','Eb3','G3'],
            ['F3','Ab3','C4'], ['C3','Eb3','G3'], ['G2','B2','D3'], ['C3','Eb3','G3'],
          ],
        },
        C: {
          // Creeping minor verse ("Dashing through the dark...")
          lead: [
            'G3',0,'Eb4',0,'D4',0,'C4',0, 'G3',0,0,0,0,0,'G3','G3',
            'G3',0,'Eb4',0,'D4',0,'C4',0, 'Ab3',0,0,0,0,0,0,0,
            'Ab3',0,'F4',0,'Eb4',0,'D4',0, 'B3',0,0,0,0,0,'G4',0,
            'G4',0,'Ab4',0,'F4',0,'D4',0, 'Eb4',0,0,0,0,0,0,0,
          ],
          bass: [
            'C2',0,'G2',0,'Eb2',0,'G2',0, 'C2',0,'G2',0,'Eb2',0,'C2',0,
            'C2',0,'G2',0,'Eb2',0,'G2',0, 'F2',0,'C3',0,'Ab2',0,'F2',0,
            'F2',0,'C3',0,'Ab2',0,'F2',0, 'G2',0,'D3',0,'B2',0,'G2',0,
            'G2',0,'B2',0,'D3',0,'G2',0, 'C2',0,'Eb2',0,'G2',0,'C2',0,
          ],
          chords: [
            ['C3','Eb3','G3'], ['C3','Eb3','G3'], ['F3','Ab3','C4'], ['F3','Ab3','C4'],
            ['G2','B2','D3'], ['G2','B2','D3'], ['C3','Eb3','G3'], ['C3','Eb3','G3'],
          ],
        },
      },
    },

    // 11. Deck the Halls (Shadow D-Minor Blackout Edition!)
    deckDark: {
      stepMs: 166,
      drumStyle: 'underground',
      underground: true,
      order: ['A', 'A', 'B', 'A'],
      sections: {
        A: {
          lead: [
            'A4',0,0,'G4','F4',0,'E4',0, 'D4',0,'E4',0,'F4',0,'D4',0,
            'E4','F4','G4','E4','F4',0,0,'E4', 'D4',0,'C#4',0,'D4',0,0,0,
          ],
          bass: [
            'D2',0,'A2',0,'F2',0,'A2',0, 'D2',0,'A2',0,'Bb2',0,'A2',0,
            'G2',0,'D3',0,'A2',0,'C#3',0, 'D2',0,'A2',0,'D2',0,0,0,
          ],
          chords: [
            ['D3','F3','A3'], ['Bb2','D3','F3'], ['G2','Bb2','D3'], ['A2','C#3','E3'],
          ],
        },
        B: {
          lead: [
            'E4',0,0,'F4','G4',0,'E4',0, 'F4',0,0,'G4','A4',0,'E4',0,
            'F4','G4','A4',0,'Bb4','A4','G4',0, 'F4',0,'E4',0,'D4',0,0,0,
          ],
          bass: [
            'A2',0,'E3',0,'C#3',0,'A2',0, 'D2',0,'A2',0,'F2',0,'D2',0,
            'Bb2',0,'F3',0,'G2',0,'D3',0, 'A2',0,'C#3',0,'D2',0,'A2',0,
          ],
          chords: [
            ['A2','C#3','E3'], ['D3','F3','A3'], ['Bb2','D3','F3'], ['A2','C#3','E3'],
          ],
        },
      },
    },

    // 12. We Wish You a Merry Christmas (Eerie A-Minor Music-Box Edition!)
    wishDark: {
      stepMs: 170,
      drumStyle: 'underground',
      underground: true,
      order: ['A', 'B'],
      sections: {
        A: {
          lead: [
            'E4',0,'A4',0,'A4','B4','A4','G#4', 'F4',0,'F4',0,'F4',0,0,0,
            'F4',0,'B4',0,'B4','C5','B4','A4', 'G#4',0,'E4',0,'E4',0,0,0,
            'E4',0,'C5',0,'C5','D5','C5','B4', 'A4',0,'F4',0,'E4','E4',0,0,
            'F4',0,'B4',0,'G#4',0,'A4',0, 0,0,0,0,0,0,0,0,
          ],
          bass: [
            'A2',0,'E3',0,'C3',0,'E3',0, 'F2',0,'C3',0,'A2',0,'F2',0,
            'D2',0,'A2',0,'F2',0,'D2',0, 'E2',0,'B2',0,'G#2',0,'E2',0,
            'A2',0,'E3',0,'C3',0,'A2',0, 'F2',0,'C3',0,'A2',0,'F2',0,
            'D2',0,'B2',0,'E2',0,'A2',0, 'A2',0,'E2',0,'A2',0,0,0,
          ],
          chords: [
            ['A2','C3','E3'], ['F2','A2','C3'], ['D2','F2','A2'], ['E2','G#2','B2'],
            ['A2','C3','E3'], ['F2','A2','C3'], ['D2','E2','G#2'], ['A2','C3','E3'],
          ],
        },
        B: {
          lead: [
            'E4',0,'A4',0,'A4',0,'A4',0, 'G#4',0,0,0,'G#4',0,0,0,
            'A4',0,'G#4',0,'F4',0,'E4',0, 'B4',0,0,0,0,0,0,0,
            'C5',0,'B4',0,'A4',0,'E5',0, 'E4',0,'E4',0,0,0,'E4','E4',
            'F4',0,'B4',0,'G#4',0,'A4',0, 0,0,0,0,0,0,0,0,
          ],
          bass: [
            'A2',0,'E3',0,'C3',0,'A2',0, 'E2',0,'B2',0,'G#2',0,'E2',0,
            'F2',0,'C3',0,'A2',0,'F2',0, 'B2',0,'F3',0,'E2',0,'B2',0,
            'A2',0,'E3',0,'C3',0,'A2',0, 'E2',0,'B2',0,'G#2',0,'E2',0,
            'D2',0,'B2',0,'E2',0,'A2',0, 'A2',0,'E2',0,'A2',0,0,0,
          ],
          chords: [
            ['A2','C3','E3'], ['E2','G#2','B2'], ['F2','A2','C3'], ['E2','G#2','B2'],
            ['A2','C3','E3'], ['E2','G#2','B2'], ['D2','E2','G#2'], ['A2','C3','E3'],
          ],
        },
      },
    },
  };

  // Curated Multi-Song Holiday Playlists (every game cycles through varied songs + arrangements!)
  const BGM_PLAYLISTS = {
    jingleArcade:  ['jingleFull', 'deckHalls', 'merryWish'],
    stealthSpy:    ['merrySpy', 'carolAction', 'silentBox'],
    rooftopDash:   ['housetopDash', 'joyTurbo', 'deckHalls'],
    survivorBlitz: ['carolAction', 'nutcrackerBlitz', 'housetopDash'],
    blackout:      ['jingleDark', 'deckDark', 'wishDark'],
  };

  // Arrangement styles rotate each pass through a song so it stays fresh & musical!
  const ARRANGEMENTS = [
    { leadType: 'triangle', leadVol: 0.19, arp: false, octShift: 1,   bells: true,  harmony: false },
    { leadType: 'square',   leadVol: 0.11, arp: true,  octShift: 1,   bells: true,  harmony: true  },
    { leadType: 'triangle', leadVol: 0.17, arp: true,  octShift: 2,   bells: false, harmony: false }, // sparkling music-box high octave!
    { leadType: 'square',   leadVol: 0.12, arp: true,  octShift: 1,   bells: true,  harmony: true  },
  ];

  const AudioEngine = {
    ctx: null,
    muted: Boolean(prefs.muted),
    bgmEnabled: prefs.bgm !== false,
    bgmTimer: null,
    bgmStep: 0,
    activeTrack: 'jingleArcade',
    playlist: ['jingleFull'],
    playlistIdx: 0,
    songLoopCount: 0,
    sectionIdx: 0,
    sectionStep: 0,
    masterGain: null,
    sfxGain: null,
    bgmGain: null,
    bgmFilter: null,
    presets: BGM_PLAYLISTS,
    songs: SONGS,

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.78;
      this.sfxGain.connect(this.masterGain);

      // Warm low-pass filter on the BGM bus so chiptune stays cozy & never harsh!
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.36;
      if (typeof this.ctx.createBiquadFilter === 'function') {
        this.bgmFilter = this.ctx.createBiquadFilter();
        this.bgmFilter.type = 'lowpass';
        this.bgmFilter.frequency.value = 2600;
        this.bgmGain.connect(this.bgmFilter);
        this.bgmFilter.connect(this.masterGain);
      } else {
        this.bgmGain.connect(this.masterGain);
      }
    },

    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (Storage) Storage.savePrefs({ muted: this.muted });
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.02);
      }
    },

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    },

    toggleBgm() {
      this.bgmEnabled = !this.bgmEnabled;
      if (Storage) Storage.savePrefs({ bgm: this.bgmEnabled });
      if (!this.bgmEnabled) this.stopBgm();
      else this.startBgm(this.activeTrack);
      return this.bgmEnabled;
    },

    tone(freq, dur, type = 'square', vol = 0.24, delay = 0, slideTo = null, target = 'sfx') {
      if (!this.ctx || this.muted || !freq) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(target === 'bgm' ? this.bgmGain : this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    },

    noise(dur, vol = 0.18, delay = 0, highpass = 900, target = 'sfx') {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + delay;
      const size = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(highpass, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(target === 'bgm' ? this.bgmGain : this.sfxGain);
      src.start(now);
    },

    playDrum(style, step, bellsOn) {
      const beat = step % 8;
      if (style === 'underground') {
        if (beat === 0 || beat === 4) this.tone(92, 0.06, 'sine', 0.22, 0, 40, 'bgm');
        if (beat === 2 || beat === 6) this.noise(0.018, 0.032, 0, 3400, 'bgm');
      } else if (style === 'stealth') {
        if (beat === 0) this.tone(105, 0.07, 'sine', 0.16, 0, 46, 'bgm');
        if (beat === 4) this.noise(0.025, 0.035, 0, 4200, 'bgm');
        if (bellsOn && beat === 6) this.noise(0.02, 0.025, 0, 7200, 'bgm');
      } else if (style === 'waltz') {
        if (step % 6 === 0) this.tone(118, 0.08, 'sine', 0.2, 0, 48, 'bgm');
        if (step % 6 === 2 || step % 6 === 4) this.noise(0.02, 0.03, 0, 6200, 'bgm');
      } else if (style === 'gallop' || style === 'drive') {
        if (beat === 0 || (style === 'drive' && beat === 4)) this.tone(132, 0.075, 'sine', 0.22, 0, 46, 'bgm');
        if (beat === 4 || (style === 'gallop' && beat === 6)) this.noise(0.04, 0.06, 0, 2200, 'bgm');
        if (bellsOn && beat % 2 === 1) this.noise(0.02, 0.032, 0, 6800, 'bgm');
      } else {
        // bounce
        if (beat === 0 || beat === 4) this.tone(124, 0.075, 'sine', 0.2, 0, 48, 'bgm');
        if (beat === 2 || beat === 6) this.noise(0.028, 0.042, 0, 5600, 'bgm');
        if (bellsOn && beat === 7) this.noise(0.022, 0.03, 0, 7600, 'bgm');
      }
    },

    // Rich shared library of retro arcade + stealth + festive SFX
    sfx: {
      select() { AudioEngine.tone(460, 0.045, 'square', 0.17, 0, 640); },
      confirm() {
        AudioEngine.tone(523, 0.06, 'square', 0.2, 0);
        AudioEngine.tone(784, 0.11, 'square', 0.22, 0.06);
      },
      jump() { AudioEngine.tone(240, 0.12, 'square', 0.19, 0, 540); },
      doubleJump() {
        AudioEngine.tone(360, 0.12, 'square', 0.2, 0, 780);
        AudioEngine.tone(540, 0.08, 'triangle', 0.15, 0.04, 920);
      },
      pickup() {
        AudioEngine.tone(523, 0.06, 'square', 0.2, 0);
        AudioEngine.tone(659, 0.06, 'square', 0.2, 0.05);
        AudioEngine.tone(1046, 0.11, 'square', 0.22, 0.1);
      },
      hurt() {
        AudioEngine.tone(240, 0.18, 'sawtooth', 0.26, 0, 80);
        AudioEngine.noise(0.14, 0.2, 0, 500);
      },
      unlock() {
        [523, 659, 784, 1046, 1318].forEach((n, i) => AudioEngine.tone(n, 0.12, 'square', 0.22, i * 0.07));
      },
      stageClear() {
        [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1046, 0.3, 0.16], [784, 0.48, 0.1], [1046, 0.6, 0.32]]
          .forEach(([f, d, dur]) => AudioEngine.tone(f, dur, 'square', 0.24, d));
      },
      gameOver() {
        [[440, 0, 0.16], [415, 0.18, 0.16], [392, 0.36, 0.16], [349, 0.54, 0.35], [261, 0.92, 0.45]]
          .forEach(([f, d, dur]) => AudioEngine.tone(f, dur, 'sawtooth', 0.22, d));
      },
      hurry() {
        for (let i = 0; i < 4; i++) AudioEngine.tone(i % 2 === 0 ? 740 : 587, 0.09, 'square', 0.22, i * 0.11);
      },
      frost() {
        AudioEngine.tone(720, 0.07, 'triangle', 0.18, 0, 1280);
        AudioEngine.noise(0.06, 0.12, 0, 2400);
      },
      icing() {
        AudioEngine.tone(380, 0.08, 'triangle', 0.22, 0, 220);
        AudioEngine.tone(520, 0.05, 'sine', 0.15, 0.03, 700);
      },
      bat() {
        AudioEngine.tone(180, 0.09, 'sawtooth', 0.28, 0, 520);
        AudioEngine.noise(0.05, 0.22, 0, 1200);
      },
      freezeComplete() {
        AudioEngine.tone(587, 0.07, 'square', 0.2, 0);
        AudioEngine.tone(880, 0.08, 'square', 0.22, 0.06);
        AudioEngine.tone(1175, 0.12, 'triangle', 0.22, 0.11);
      },
      kickBall() {
        AudioEngine.tone(160, 0.1, 'square', 0.3, 0, 440);
        AudioEngine.noise(0.07, 0.2, 0, 900);
      },
      ballBounce() { AudioEngine.tone(190, 0.06, 'triangle', 0.24, 0, 110); },
      enemyPop(combo = 1) {
        const base = 330 * Math.pow(1.16, Math.min(combo - 1, 8));
        AudioEngine.tone(base, 0.08, 'square', 0.24, 0, base * 1.45);
        AudioEngine.tone(base * 1.5, 0.1, 'triangle', 0.2, 0.05, base * 2);
      },
      creak() {
        AudioEngine.tone(175, 0.14, 'sawtooth', 0.16, 0, 125);
        AudioEngine.tone(210, 0.08, 'triangle', 0.12, 0.05, 160);
      },
      hide() { AudioEngine.tone(310, 0.06, 'triangle', 0.15, 0, 210); },
      toss() { AudioEngine.tone(360, 0.09, 'triangle', 0.2, 0, 680); },
      emp() {
        AudioEngine.tone(920, 0.24, 'sawtooth', 0.22, 0, 140);
        AudioEngine.tone(660, 0.18, 'square', 0.18, 0.04, 180);
        AudioEngine.noise(0.18, 0.16, 0, 1800);
      },
      smoke() {
        AudioEngine.noise(0.28, 0.24, 0, 500);
        AudioEngine.tone(150, 0.18, 'triangle', 0.14, 0, 70);
      },
      fuse() {
        AudioEngine.tone(420, 0.06, 'square', 0.22, 0);
        AudioEngine.tone(260, 0.12, 'square', 0.22, 0.05, 95);
        AudioEngine.noise(0.08, 0.16, 0.04, 1600);
      },
      door() { AudioEngine.tone(160, 0.07, 'triangle', 0.16, 0, 220); },
      bark() {
        AudioEngine.tone(320, 0.08, 'sawtooth', 0.25, 0, 170);
        AudioEngine.tone(380, 0.09, 'sawtooth', 0.24, 0.1, 160);
      },
      munch() {
        AudioEngine.tone(260, 0.05, 'triangle', 0.18, 0, 340);
        AudioEngine.tone(320, 0.06, 'triangle', 0.18, 0.08, 420);
      },
      alertBlip() { AudioEngine.tone(740, 0.06, 'square', 0.18, 0, 880); },
      alarm() {
        AudioEngine.tone(880, 0.12, 'sawtooth', 0.26, 0, 520);
        AudioEngine.tone(880, 0.12, 'sawtooth', 0.26, 0.14, 520);
      },
      lego() {
        AudioEngine.tone(540, 0.08, 'sawtooth', 0.26, 0, 220);
        AudioEngine.tone(280, 0.14, 'square', 0.22, 0.07, 110);
      },
      giftDrop() {
        [523, 659, 784, 1046].forEach((n, i) => AudioEngine.tone(n, 0.09, 'square', 0.22, i * 0.055));
      },
      exfilReady() {
        [587, 784, 988, 1175].forEach((n, i) => AudioEngine.tone(n, 0.12, 'triangle', 0.25, i * 0.07));
      },
    },

    getCurrentSong() {
      const songKey = this.playlist[this.playlistIdx % this.playlist.length];
      return SONGS[songKey] || SONGS.jingleFull;
    },

    stepSongScheduler() {
      if (!this.bgmEnabled || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const song = this.getCurrentSong();
      const secKey = song.order[this.sectionIdx % song.order.length];
      const sec = song.sections[secKey];
      const len = sec.lead.length;
      const step = this.sectionStep;
      const arr = ARRANGEMENTS[(this.songLoopCount + this.sectionIdx) % ARRANGEMENTS.length];

      const leadNote = noteHz(sec.lead[step]);
      const bassNote = noteHz(sec.bass[step % sec.bass.length]);

      if (this.bgmFilter && this.bgmFilter.frequency) {
        const targetHz = song.underground ? 1450 : 2600;
        if (this.bgmFilter.frequency.value !== targetHz) this.bgmFilter.frequency.value = targetHz;
      }

      if (leadNote > 0) {
        if (song.underground) {
          this.tone(leadNote, 0.10, 'square', 0.14, 0, null, 'bgm');
        } else {
          const freq = arr.octShift === 2 && leadNote > 784 ? leadNote : leadNote * arr.octShift;
          this.tone(freq, 0.115, arr.leadType, arr.leadVol, 0, null, 'bgm');
          // Soft counter-harmony shimmer on select passes!
          if (arr.harmony && step % 2 === 0) {
            this.tone(freq * 0.5, 0.1, 'sine', 0.075, 0, null, 'bgm');
          }
        }
      }

      if (bassNote > 0) {
        this.tone(bassNote, song.underground ? 0.12 : 0.14, 'triangle', song.underground ? 0.30 : 0.24, 0, null, 'bgm');
      }

      // Sparkling chord arpeggio channel!
      if (!song.underground && arr.arp && sec.chords && sec.chords.length > 0 && step % 2 === 0) {
        const chordIdx = Math.floor((step / len) * sec.chords.length) % sec.chords.length;
        const chord = sec.chords[chordIdx];
        const arpHz = noteHz(chord[(step >> 1) % chord.length]);
        if (arpHz > 0) this.tone(arpHz, 0.09, 'sine', 0.08, 0, null, 'bgm');
      }

      this.playDrum(song.drumStyle, step, arr.bells);

      this.bgmStep++;
      this.sectionStep++;
      if (this.sectionStep >= len) {
        this.sectionStep = 0;
        this.sectionIdx++;
        if (this.sectionIdx >= song.order.length) {
          this.sectionIdx = 0;
          this.songLoopCount++;
          // Seamlessly advance to the NEXT holiday song in the playlist!
          if (this.playlist.length > 1) {
            this.playlistIdx = (this.playlistIdx + 1) % this.playlist.length;
            this.restartBgmTimer();
          }
        }
      }
    },

    restartBgmTimer() {
      if (this.bgmTimer) {
        global.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (!this.bgmEnabled) return;
      const song = this.getCurrentSong();
      this.bgmTimer = global.setInterval(() => this.stepSongScheduler(), song.stepMs || 150);
    },

    nextTrack() {
      if (this.playlist.length > 1) {
        this.playlistIdx = (this.playlistIdx + 1) % this.playlist.length;
        this.sectionIdx = 0;
        this.sectionStep = 0;
        this.songLoopCount++;
        if (this.bgmEnabled) this.restartBgmTimer();
      }
    },

    startBgm(trackOrName = 'jingleArcade') {
      this.activeTrack = trackOrName;
      if (!this.bgmEnabled) return;
      this.stopBgm();
      this.init();

      if (typeof trackOrName === 'string') {
        if (BGM_PLAYLISTS[trackOrName]) {
          this.playlist = BGM_PLAYLISTS[trackOrName].slice();
        } else if (SONGS[trackOrName]) {
          this.playlist = [trackOrName];
        } else {
          this.playlist = BGM_PLAYLISTS.jingleArcade.slice();
        }
        this.playlistIdx = 0;
        this.sectionIdx = 0;
        this.sectionStep = 0;
        this.bgmStep = 0;
        this.songLoopCount = 0;
        this.restartBgmTimer();
        return;
      }

      // Backward-compatible legacy custom { melody, bass, stepMs } object
      const custom = trackOrName;
      this.bgmStep = 0;
      const len = Math.max(custom.melody.length, custom.bass.length);
      this.bgmTimer = global.setInterval(() => {
        if (!this.bgmEnabled || this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const idx = this.bgmStep % len;
        const m = noteHz(custom.melody[idx % custom.melody.length]);
        const b = noteHz(custom.bass[idx % custom.bass.length]);
        if (m > 0) this.tone(m, 0.1, 'triangle', 0.18, 0, null, 'bgm');
        if (b > 0) this.tone(b, 0.12, 'triangle', 0.24, 0, null, 'bgm');
        if (idx % 4 === 2) this.noise(0.02, 0.04, 0, 5500, 'bgm');
        this.bgmStep++;
      }, custom.stepMs || 160);
    },

    stopBgm() {
      if (this.bgmTimer) {
        global.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    },
  };

  global.XmasAudio = AudioEngine;
})(window);
