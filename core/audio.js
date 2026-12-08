(function (global) {
  'use strict';

  const Storage = global.XmasStorage;
  const prefs = Storage ? Storage.getPrefs() : { muted: false, bgm: true };

  // Built-in festive chiptune BGM presets (any new Advent game can pick a preset or pass its own!)
  const BGM_PRESETS = {
    jingleArcade: {
      stepMs: 155,
      melody: [
        659, 659, 659, 0, 659, 659, 659, 0,
        659, 784, 523, 587, 659, 0, 0, 0,
        698, 698, 698, 698, 698, 659, 659, 659,
        659, 587, 587, 659, 587, 0, 784, 0,
        659, 659, 659, 0, 659, 659, 659, 0,
        659, 784, 523, 587, 659, 0, 0, 0,
        698, 698, 698, 698, 698, 659, 659, 784,
        784, 698, 587, 523, 0, 392, 523, 0,
      ],
      bass: [
        261, 0, 196, 0, 261, 0, 196, 0,
        261, 0, 196, 0, 261, 196, 220, 246,
        174, 0, 220, 0, 261, 0, 196, 0,
        146, 0, 196, 0, 196, 220, 246, 196,
        261, 0, 196, 0, 261, 0, 196, 0,
        261, 0, 196, 0, 261, 196, 220, 246,
        174, 0, 220, 0, 261, 0, 196, 0,
        196, 0, 196, 0, 261, 0, 130, 0,
      ],
    },
    stealthSpy: {
      stepMs: 175,
      melody: [
        0, 0, 587, 0, 0, 659, 698, 0,
        587, 0, 0, 0, 523, 0, 587, 0,
        0, 0, 523, 0, 0, 587, 659, 0,
        698, 659, 587, 0, 440, 0, 0, 0,
      ],
      bass: [
        146, 0, 174, 0, 220, 0, 174, 0,
        146, 0, 174, 0, 207, 0, 196, 0,
        130, 0, 164, 0, 196, 0, 164, 0,
        146, 0, 174, 0, 220, 196, 174, 164,
      ],
    },
  };

  const AudioEngine = {
    ctx: null,
    muted: Boolean(prefs.muted),
    bgmEnabled: prefs.bgm !== false,
    bgmTimer: null,
    bgmStep: 0,
    activeTrack: 'jingleArcade',
    masterGain: null,
    sfxGain: null,
    bgmGain: null,
    presets: BGM_PRESETS,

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

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.21;
      this.bgmGain.connect(this.masterGain);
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
      if (!this.ctx || this.muted) return;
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

    noise(dur, vol = 0.18, delay = 0, highpass = 900) {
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
      gain.connect(this.sfxGain);
      src.start(now);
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
      // Action / Snowball SFX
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
      // Stealth / Tactical SFX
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

    startBgm(trackOrName = 'jingleArcade') {
      this.activeTrack = trackOrName;
      if (!this.bgmEnabled) return;
      this.stopBgm();
      this.init();
      const track = typeof trackOrName === 'string'
        ? (BGM_PRESETS[trackOrName] || BGM_PRESETS.jingleArcade)
        : trackOrName;
      this.bgmStep = 0;
      const len = Math.max(track.melody.length, track.bass.length);
      this.bgmTimer = global.setInterval(() => {
        if (!this.bgmEnabled || this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const idx = this.bgmStep % len;
        const m = track.melody[idx % track.melody.length] || 0;
        const b = track.bass[idx % track.bass.length] || 0;
        if (m > 0) this.tone(m, 0.1, 'square', 0.16, 0, null, 'bgm');
        if (b > 0) this.tone(b, 0.12, 'triangle', 0.26, 0, null, 'bgm');
        if (idx % 4 === 2) this.noise(0.02, 0.04, 0, 5500);
        this.bgmStep++;
      }, track.stepMs || 160);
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
