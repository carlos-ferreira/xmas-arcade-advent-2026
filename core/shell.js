(function (global) {
  'use strict';

  // Declarative arcade cabinet shell — builds toolbar, 16:9 knitted canvas, mobile touch pad,
  // Steam Deck 16:10 button strip, and desktop controls legend for ANY Advent Calendar game!
  function mount(config) {
    const Audio = global.XmasAudio;
    const Storage = global.XmasStorage;
    const params = new URLSearchParams(global.location ? global.location.search : '');
    const isDeck = params.has('deck') || params.has('kiosk');
    const hubHref = (config.hubUrl || '../../index.html') + (isDeck ? '?deck=1' : '');

    document.body.classList.add('pad-auto');
    if (config.themeClass) document.body.classList.add(config.themeClass);
    if (isDeck) document.body.classList.add('deck-mode');

    const root = document.getElementById('game-root') || document.body;

    const primaryAction = config.touchPrimary || { action: 'attack', label: 'ATK', sub: 'HOLD' };
    const jumpAction = config.touchJump || { action: 'jump', label: 'JUMP', sub: 'TAP' };
    const pills = config.touchPills || [];

    const pillsHtml = pills.length
      ? `<div class="action-pill-row">${pills.map((p) =>
          `<button class="touch-pill" type="button" data-action="${p.action}">${p.label}</button>`
        ).join('')}</div>`
      : '';

    const deckHtml = (config.deckStrip || []).map(([cap, txt]) =>
      `<span class="pill"><span class="keycap">${cap}</span> ${txt}</span>`
    ).join('');

    const cardsHtml = (config.cards || []).map((c) =>
      `<article class="card ${c.cls || ''}"><h2>${c.title}</h2>${c.lines.map((l) => `<p>${l}</p>`).join('')}</article>`
    ).join('');

    root.innerHTML = `
      <main class="cabinet">
        <header class="toolbar">
          <div class="brand">
            <a class="btn btn-hub" href="${hubHref}" title="Back to Advent Calendar">&larr; CALENDAR</a>
            <span class="brand-title">${config.title}</span>
            <span class="brand-sub">${config.subtitle || ''}</span>
          </div>
          <div class="toolbar-actions">
            <button class="btn" id="btn-pad" type="button">PAD: AUTO</button>
            <button class="btn" id="btn-knit" type="button">KNIT: FULL</button>
            <button class="btn" id="btn-bgm" type="button">MUSIC: ON</button>
            <button class="btn" id="btn-mute" type="button">SOUND: ON</button>
            <button class="btn" id="btn-pause" type="button">PAUSE</button>
            <button class="btn" id="btn-full" type="button">FULL</button>
          </div>
        </header>

        <div class="stage-wrap">
          <div class="fs-float-bar" id="fs-float-bar" aria-label="Fullscreen Quick Actions">
            <button class="fs-pill" id="fs-btn-hub" type="button" title="Back to Calendar">&larr;</button>
            <button class="fs-pill" id="fs-btn-pause" type="button" title="Pause">&#9646;&#9646;</button>
            <button class="fs-pill" id="fs-btn-exit" type="button" title="Show Toolbar / Exit Fullscreen">&times;</button>
          </div>
          <div class="fs-toast" id="fs-toast" role="status" aria-live="polite"></div>
          <section class="screen-frame ${config.frameClass || ''}" id="screen-frame">
            <div class="screen-inner">
              <canvas id="game-canvas" width="1440" height="810" aria-label="${config.title} Arcade Screen"></canvas>
            </div>
          </section>

          <section class="touch-pad" id="touch-pad" aria-label="Mobile Touch Controls">
            <div class="dpad" data-role="dpad" role="group" aria-label="Directional Pad">
              <div class="dpad-arm dpad-up" data-dir="up">&#9650;</div>
              <div class="dpad-arm dpad-down" data-dir="down">&#9660;</div>
              <div class="dpad-arm dpad-left" data-dir="left">&#9664;</div>
              <div class="dpad-arm dpad-right" data-dir="right">&#9654;</div>
              <div class="dpad-nub" data-role="nub"></div>
            </div>

            <div class="action-cluster">
              <div class="action-main-row">
                <button class="touch-btn touch-btn-primary" type="button" data-action="${primaryAction.action}">
                  <span id="touch-primary-label">${primaryAction.label}</span>
                  <small id="touch-primary-sub">${primaryAction.sub || ''}</small>
                </button>
                <button class="touch-btn touch-btn-jump" type="button" data-action="${jumpAction.action}">
                  <span>${jumpAction.label}</span>
                  <small>${jumpAction.sub || ''}</small>
                </button>
              </div>
              ${pillsHtml}
            </div>
          </section>
        </div>

        <p class="mobile-tip">${config.mobileTip || ''}</p>
        <footer class="deck-strip" aria-label="Steam Deck Controls">${deckHtml}</footer>
        <section class="controls-grid" aria-label="Controls and Tips">${cardsHtml}</section>
      </main>
    `;

    const canvas = document.getElementById('game-canvas');
    const frame = document.getElementById('screen-frame');
    const btnPad = document.getElementById('btn-pad');
    const btnKnit = document.getElementById('btn-knit');
    const btnBgm = document.getElementById('btn-bgm');
    const btnMute = document.getElementById('btn-mute');
    const btnPause = document.getElementById('btn-pause');
    const btnFull = document.getElementById('btn-full');
    const btnHub = root.querySelector('.btn-hub');
    const fsBtnHub = document.getElementById('fs-btn-hub');
    const fsBtnPause = document.getElementById('fs-btn-pause');
    const fsBtnExit = document.getElementById('fs-btn-exit');
    const fsToast = document.getElementById('fs-toast');
    const primaryLabelEl = document.getElementById('touch-primary-label');
    const primarySubEl = document.getElementById('touch-primary-sub');

    // Keep navigation inside iOS Home Screen standalone app without opening Safari
    if (btnHub) {
      btnHub.addEventListener('click', (e) => {
        e.preventDefault();
        global.location.href = hubHref;
      });
    }
    if (fsBtnHub) {
      fsBtnHub.addEventListener('click', () => { global.location.href = hubHref; });
    }

    const shellApi = {
      canvas,
      hubHref,
      goHome() {
        global.location.href = hubHref;
      },
      setPrimaryTouchLabel(label, sub) {
        if (primaryLabelEl && label !== undefined) primaryLabelEl.textContent = label;
        if (primarySubEl && sub !== undefined) primarySubEl.textContent = sub;
      },
    };

    const game = config.createGame(canvas, shellApi);
    global.__xmasGame = game;

    const isCustomQuality = Boolean(config.qualityBtnLabel);
    const qualityPrefix = config.qualityBtnLabel || 'KNIT';

    // Restore knit preference from shared storage (for pixel-art games)
    if (Storage && !isCustomQuality && game && typeof game.knitMode === 'string') {
      const saved = Storage.getPrefs();
      if (saved.knitMode) game.knitMode = saved.knitMode;
    }

    if (game && game.input) {
      global.XmasTouch.setup(game.input, document.getElementById('touch-pad'));
    }

    const padModes = ['auto', 'on', 'off'];
    let padModeIdx = 0;
    function applyPadMode() {
      const m = padModes[padModeIdx];
      document.body.classList.remove('pad-auto', 'pad-on', 'pad-off');
      document.body.classList.add('pad-' + m);
      btnPad.textContent = 'PAD: ' + m.toUpperCase();
    }

    function syncUI(extra) {
      const deckActive = Boolean(game && game.input && game.input.isDeckMode);
      const padActive = Boolean(game && game.input && game.input.gamepadActive);
      document.body.classList.toggle('deck-mode', deckActive);
      document.body.classList.toggle('gamepad-active', padActive);
      if (game && game.knitMode) btnKnit.textContent = qualityPrefix + ': ' + game.knitMode.toUpperCase();
      btnBgm.textContent = 'MUSIC: ' + (Audio.bgmEnabled ? 'ON' : 'OFF');
      btnMute.textContent = 'SOUND: ' + (Audio.muted ? 'OFF' : 'ON');
      btnPause.textContent = game && game.state === 'paused' ? 'RESUME' : 'PAUSE';
      if (extra && extra.primaryLabel) {
        shellApi.setPrimaryTouchLabel(extra.primaryLabel, extra.primarySub);
      }
    }

    if (game) game.onStateChange = syncUI;
    applyPadMode();
    syncUI();

    btnPad.addEventListener('click', () => {
      padModeIdx = (padModeIdx + 1) % padModes.length;
      applyPadMode();
    });

    btnKnit.addEventListener('click', () => {
      if (game && typeof game.cycleKnitMode === 'function') {
        const next = game.cycleKnitMode();
        if (Storage && !isCustomQuality) Storage.savePrefs({ knitMode: next });
        syncUI();
      }
    });

    btnBgm.addEventListener('click', () => {
      Audio.unlock();
      Audio.toggleBgm();
      syncUI();
    });

    btnMute.addEventListener('click', () => {
      Audio.unlock();
      Audio.toggleMute();
      syncUI();
    });

    btnPause.addEventListener('click', () => {
      if (game && typeof game.togglePause === 'function') {
        game.togglePause();
        syncUI();
      }
    });

    const isStandaloneApp = Boolean(
      (global.navigator && global.navigator.standalone === true) ||
      (global.matchMedia && (
        global.matchMedia('(display-mode: standalone)').matches ||
        global.matchMedia('(display-mode: fullscreen)').matches
      ))
    );
    const isIOS = Boolean(
      global.navigator && (
        /iPad|iPhone|iPod/.test(global.navigator.userAgent || '') ||
        (global.navigator.platform === 'MacIntel' && global.navigator.maxTouchPoints > 1)
      )
    );

    let fsToastTimer = null;
    function showFsToast(msg) {
      if (!fsToast) return;
      fsToast.textContent = msg;
      fsToast.classList.add('show');
      if (fsToastTimer) global.clearTimeout(fsToastTimer);
      fsToastTimer = global.setTimeout(() => fsToast.classList.remove('show'), 3800);
    }

    function getNativeFsEl() {
      return document.fullscreenElement || document.webkitFullscreenElement || null;
    }

    function setFullscreenView(on) {
      document.body.classList.toggle('fullscreen-view', Boolean(on));
      if (btnFull) btnFull.textContent = on ? 'EXIT FULL' : 'FULL';
    }

    function toggleFullscreen() {
      const nativeEl = getNativeFsEl();
      const inView = document.body.classList.contains('fullscreen-view');

      if (nativeEl || inView) {
        setFullscreenView(false);
        const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (nativeEl && exitFn) {
          try { Promise.resolve(exitFn.call(document)).catch(() => {}); } catch (_) {}
        }
        return;
      }

      setFullscreenView(true);
      const target = document.documentElement;
      const reqFn = target.requestFullscreen || target.webkitRequestFullscreen ||
        (frame && (frame.requestFullscreen || frame.webkitRequestFullscreen)) ||
        (canvas && (canvas.requestFullscreen || canvas.webkitRequestFullscreen));

      if (reqFn) {
        try {
          const res = reqFn.call(target);
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch (_) {}
      } else if (isIOS && !isStandaloneApp) {
        showFsToast('TIP: TAP SHARE -> ADD TO HOME SCREEN FOR TRUE NO-BAR FULLSCREEN!');
      }
      if (global.scrollTo) global.scrollTo(0, 1);
    }

    document.addEventListener('fullscreenchange', () => {
      if (!getNativeFsEl() && !isIOS) setFullscreenView(false);
    });
    document.addEventListener('webkitfullscreenchange', () => {
      if (!getNativeFsEl() && !isIOS) setFullscreenView(false);
    });

    if (fsBtnPause) {
      fsBtnPause.addEventListener('click', () => {
        if (game && typeof game.togglePause === 'function') {
          game.togglePause();
          syncUI();
        }
      });
    }
    if (fsBtnExit) {
      fsBtnExit.addEventListener('click', toggleFullscreen);
    }

    btnFull.addEventListener('click', toggleFullscreen);

    // When launched from iPhone / iPad Home Screen (Standalone Web App), start edge-to-edge fullscreen automatically!
    if (isStandaloneApp && !isDeck) {
      setFullscreenView(true);
    }

    return { game, shell: shellApi };
  }

  global.XmasShell = { mount };
})(window);
