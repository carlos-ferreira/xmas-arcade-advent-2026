(function (global) {
  'use strict';

  // Single registry for all 30 Christmas Advent Calendar games!
  // To ship a new day: drop a folder in games/dayXX-slug/ and add its entry below.
  const READY_GAMES = {
    1: {
      id: 'backup-claus',
      title: 'BACKUP CLAUS',
      genre: '1P / 2P SNOWBALL ARCADE',
      accent: '#d92128',
      icon: 'SNOWMAN',
      path: 'games/day01-backup-claus/index.html',
      thumb: 'art/day01.svg',
      players: '1-2P',
    },
    2: {
      id: 'silent-night-ops',
      title: 'SILENT NIGHT OPS',
      genre: 'TACTICAL SANTA STEALTH',
      accent: '#1fa845',
      icon: 'NVG SANTA',
      path: 'games/day02-silent-night-ops/index.html',
      thumb: 'art/day02.svg',
      players: '1-2P',
    },
    3: {
      id: 'rooftop-rush',
      title: 'ROOFTOP RUSH',
      genre: 'ENDLESS ROOFTOP RUNNER',
      accent: '#ffd13b',
      icon: 'RUN SANTA',
      path: 'games/day03-rooftop-rush/index.html',
      thumb: 'art/day03.svg',
      players: '1-2P',
    },
    4: {
      id: 'santa-survivors',
      title: 'SANTA SURVIVORS',
      genre: 'ELEMENTAL MACHINE-GUN ARENA',
      accent: '#6be6ff',
      icon: 'FROST SANTA',
      path: 'games/day04-santa-survivors/index.html',
      thumb: 'art/day04.svg',
      players: '1-2P',
    },
    5: {
      id: 'sleigh-surfers',
      title: 'SLEIGH SURFERS',
      genre: '3-LANE SNOW SLEIGH RUNNER',
      accent: '#ff77a8',
      icon: 'SLEIGH',
      path: 'games/day05-sleigh-surfers/index.html',
      thumb: 'art/day05.svg',
      players: '1-2P',
    },
    6: {
      id: 'sleigh-surfers-3d',
      title: 'SLEIGH SURFERS 3D',
      genre: 'TRUE 3D SNOW SLEIGH RUNNER',
      accent: '#3dff72',
      icon: '3D SLEIGH',
      path: 'games/day06-sleigh-surfers-3d/index.html',
      thumb: 'art/day06.svg',
      players: '1-2P',
    },
    7: {
      id: 'super-santa-bros',
      title: 'SUPER SANTA BROS.',
      genre: '2.5D WEBGL PLATFORMER & BOSSES',
      accent: '#ff9f43',
      icon: 'SUPER SANTA',
      path: 'games/day07-super-santa-bros/index.html',
      thumb: 'art/day07.svg',
      players: '1-2P',
    },
    8: {
      id: 'paws-and-presents',
      title: 'PAWS & PRESENTS',
      genre: 'RANDOM MAZE DELIVERY CHASE',
      accent: '#c8ff2e',
      icon: 'BONE MAZE',
      path: 'games/day08-paws-and-presents/index.html',
      thumb: 'art/day08.svg',
      players: '1-2P',
    },
    9: {
      id: 'light-the-night',
      title: 'LIGHT THE NIGHT',
      genre: 'BLACKOUT LANTERN & WIRE FIXER',
      accent: '#ffe866',
      icon: 'LANTERN',
      path: 'games/day09-light-the-night/index.html',
      thumb: 'art/day09.svg',
      players: '1-2P',
    },
    10: {
      id: 'power-tower',
      title: 'POWER TOWER',
      genre: 'SIDE-VIEW POWERED ADVENTURE',
      accent: '#38d9ff',
      icon: 'POWER TOWER',
      path: 'games/day10-power-tower/index.html',
      thumb: 'art/day10.svg',
      players: '1-2P',
    },
    11: {
      id: 'grand-theft-sleigh',
      title: 'GRAND THEFT SLEIGH',
      genre: '2.5D OPEN-WORLD XMAS SANDBOX',
      accent: '#ff4d5a',
      icon: 'GTA SLEIGH',
      path: 'games/day11-grand-theft-sleigh/index.html',
      thumb: 'art/day11.svg',
      players: '1-2P',
    },
    12: {
      id: 'tinsel-climb',
      title: 'TINSEL CLIMB',
      genre: 'ENDLESS VERTICAL PLATFORMER',
      accent: '#6be6ff',
      icon: 'SKY CLIMB',
      path: 'games/day12-tinsel-climb/index.html',
      thumb: 'art/day12.svg',
      players: '1-2P',
    },
  };

  const DAYS = [];
  for (let day = 1; day <= 30; day++) {
    const entry = READY_GAMES[day];
    if (entry) {
      DAYS.push(Object.assign({ day, ready: true }, entry));
    } else {
      DAYS.push({
        day,
        ready: false,
        id: `day-${String(day).padStart(2, '0')}`,
        title: 'WRAPPED GIFT',
        genre: 'COMING SOON',
        accent: '#28395e',
        players: '',
      });
    }
  }

  global.XmasAdventManifest = { DAYS };
})(window);
