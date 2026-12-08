(function (global) {
  'use strict';

  const PREFIX = 'xmas_advent_v1_';

  const Storage = {
    getJSON(key, fallback) {
      try {
        const raw = global.localStorage.getItem(PREFIX + key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },

    setJSON(key, value) {
      try {
        global.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (_) {}
    },

    getHighScore(gameId, fallback = 0) {
      const val = this.getJSON(`hiscore_${gameId}`, fallback);
      return Number.isFinite(val) ? Math.max(0, Math.floor(val)) : fallback;
    },

    setHighScore(gameId, score) {
      const prev = this.getHighScore(gameId, 0);
      const next = Math.max(0, Math.floor(score));
      if (next > prev) {
        this.setJSON(`hiscore_${gameId}`, next);
        return true;
      }
      return false;
    },

    getStars(gameId) {
      const val = this.getJSON(`stars_${gameId}`, 0);
      return Number.isFinite(val) ? Math.max(0, Math.min(3, Math.floor(val))) : 0;
    },

    setStars(gameId, stars) {
      const prev = this.getStars(gameId);
      const next = Math.max(0, Math.min(3, Math.floor(stars)));
      if (next > prev) {
        this.setJSON(`stars_${gameId}`, next);
      }
      return Math.max(prev, next);
    },

    getPrefs() {
      return Object.assign(
        { knitMode: 'full', muted: false, bgm: true },
        this.getJSON('prefs', {})
      );
    },

    savePrefs(partial) {
      const next = Object.assign(this.getPrefs(), partial);
      this.setJSON('prefs', next);
      return next;
    },
  };

  global.XmasStorage = Storage;
})(window);
