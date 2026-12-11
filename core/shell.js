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
            <button class="btn" id="btn-guide" type="button" title="How to Play &amp; Items">? GUIDE</button>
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
            <button class="fs-pill" id="fs-btn-guide" type="button" title="How to Play &amp; Items">?</button>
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
    const btnGuide = document.getElementById('btn-guide');
    const btnPad = document.getElementById('btn-pad');
    const btnKnit = document.getElementById('btn-knit');
    const btnBgm = document.getElementById('btn-bgm');
    const btnMute = document.getElementById('btn-mute');
    const btnPause = document.getElementById('btn-pause');
    const btnFull = document.getElementById('btn-full');
    const btnHub = root.querySelector('.btn-hub');
    const fsBtnHub = document.getElementById('fs-btn-hub');
    const fsBtnGuide = document.getElementById('fs-btn-guide');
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

    // ===== HOW TO PLAY & ITEMS BRIEFING OVERLAY =====
    const GUIDE_ICONS = {
      frost: '<svg viewBox="0 0 24 24"><path d="M12 2v20M4.9 6.5l14.2 11M19.1 6.5L4.9 17.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
      cocoa: '<svg viewBox="0 0 24 24"><rect x="4" y="8" width="12" height="11" rx="2" fill="currentColor"/><path d="M16 10h2.5a2.5 2.5 0 0 1 0 5H16" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 5c0-1.5 1-2 1-3M12 5c0-1.5 1-2 1-3" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
      star: '<svg viewBox="0 0 24 24"><polygon points="12,2 15,9 22,9.5 16.5,14 18.2,21 12,17.2 5.8,21 7.5,14 2,9.5 9,9" fill="currentColor"/></svg>',
      gift: '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="12" rx="2" fill="currentColor"/><rect x="10.5" y="9" width="3" height="12" fill="#ffd13b"/><rect x="3" y="13.5" width="18" height="3" fill="#ffd13b"/><path d="M12 9c-3.5 0-5-3.5-2-4.5S12 9 12 9s1-5.5 4-4.5S15.5 9 12 9z" fill="#ffd13b"/></svg>',
      boss: '<svg viewBox="0 0 24 24"><path d="M3 18h18l-1.5-10-4.5 4L12 5l-3 7-4.5-4z" fill="currentColor"/><rect x="4" y="19" width="16" height="2.5" rx="1" fill="#ffd13b"/></svg>',
      cookie: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="9" cy="9" r="1.5" fill="#4d260f"/><circle cx="15" cy="10" r="1.5" fill="#4d260f"/><circle cx="11" cy="15" r="1.6" fill="#4d260f"/><circle cx="15.5" cy="15" r="1.2" fill="#4d260f"/></svg>',
      zap: '<svg viewBox="0 0 24 24"><polygon points="13,2 4,14 11,14 10,22 20,10 13,10" fill="currentColor"/></svg>',
      smoke: '<svg viewBox="0 0 24 24"><circle cx="8" cy="14" r="4.5" fill="currentColor"/><circle cx="14" cy="11" r="5.5" fill="currentColor"/><circle cx="17" cy="15" r="3.5" fill="currentColor"/></svg>',
      fuse: '<svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="3" height="6" rx="1" fill="#f7f8fc"/><rect x="14" y="2.5" width="3" height="6" rx="1" fill="#f7f8fc"/><rect x="5" y="8" width="14" height="9" rx="2.5" fill="currentColor" stroke="#ffd13b" stroke-width="1.5"/><path d="M12 17v4.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
      hide: '<svg viewBox="0 0 24 24"><path d="M3 14c2.5-4.5 5.5-6.5 9-6.5s6.5 2 9 6.5c-2.5 4.5-5.5 6.5-9 6.5S5.5 18.5 3 14z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="14" r="2.8" fill="currentColor"/></svg>',
      chimney: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="12" rx="1.5" fill="currentColor"/><rect x="2.5" y="5" width="19" height="4.5" rx="1.5" fill="#f7f8fc"/><rect x="7" y="13" width="10" height="2" fill="rgba(0,0,0,0.3)"/></svg>',
      cane: '<svg viewBox="0 0 24 24"><path d="M15 21V9a4 4 0 0 0-8 0v2" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>',
      shield: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3.5v6c0 5-3.4 9.2-8 10.5-4.6-1.3-8-5.5-8-10.5v-6z" fill="currentColor"/></svg>',
      magnet: '<svg viewBox="0 0 24 24"><path d="M6 4v8a6 6 0 0 0 12 0V4" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><rect x="4" y="3" width="4" height="3.5" fill="#f7f8fc"/><rect x="16" y="3" width="4" height="3.5" fill="#f7f8fc"/></svg>',
      jetpack: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5.5" height="12" rx="2.5" fill="currentColor"/><rect x="13.5" y="4" width="5.5" height="12" rx="2.5" fill="currentColor"/><polygon points="7.8,22 5.5,16.5 10,16.5" fill="#ffd13b"/><polygon points="16.2,22 14,16.5 18.5,16.5" fill="#ffd13b"/></svg>',
      boots: '<svg viewBox="0 0 24 24"><path d="M6 4h6v10h7v5H5V4z" fill="currentColor"/><path d="M6 21h13" stroke="#ffd13b" stroke-width="2.4" stroke-linecap="round"/></svg>',
      fire: '<svg viewBox="0 0 24 24"><path d="M12 2c3.5 4.2 6.5 7.4 6.5 11.5a6.5 6.5 0 1 1-13 0c0-2.6 1.5-5.3 3.2-7.3-.2 2 .8 3.2 2 3.2-.5-2.6.2-5 1.3-7.4z" fill="currentColor"/></svg>',
      crate: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" fill="currentColor"/><path d="M3 4l18 16M21 4L3 20" stroke="rgba(0,0,0,0.35)" stroke-width="2.2"/></svg>',
      qblock: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" fill="currentColor"/><text x="12" y="17.5" text-anchor="middle" font-size="15" font-weight="900" fill="#10182b">?</text></svg>',
      mushroom: '<svg viewBox="0 0 24 24"><path d="M3 13a9 9 0 0 1 18 0z" fill="currentColor"/><rect x="8.5" y="13" width="7" height="7.5" rx="2" fill="#f8c39b"/><circle cx="9" cy="8.5" r="1.8" fill="#fff"/><circle cx="15" cy="8.5" r="1.8" fill="#fff"/></svg>',
      pound: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0l-5-5m5 5l5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 20h16" stroke="#ffd13b" stroke-width="2.6" stroke-linecap="round"/></svg>',
      shell: '<svg viewBox="0 0 24 24"><path d="M3 16a9 9 0 0 1 18 0v2H3z" fill="currentColor"/><rect x="3" y="16" width="18" height="3" rx="1.5" fill="#ffd13b"/></svg>',
      bone: '<svg viewBox="0 0 24 24"><rect x="6" y="9.5" width="12" height="5" rx="2" fill="currentColor"/><circle cx="5.5" cy="9" r="3" fill="currentColor"/><circle cx="5.5" cy="15" r="3" fill="currentColor"/><circle cx="18.5" cy="9" r="3" fill="currentColor"/><circle cx="18.5" cy="15" r="3" fill="currentColor"/></svg>',
      ball: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M5 7c4 2 4 8 0 10M19 7c-4 2-4 8 0 10" fill="none" stroke="#fff" stroke-width="2"/></svg>',
      turkey: '<svg viewBox="0 0 24 24"><ellipse cx="10" cy="11" rx="7" ry="5.5" fill="currentColor"/><path d="M15.5 14l4.5 4.5" stroke="#f7f8fc" stroke-width="3.2" stroke-linecap="round"/><circle cx="20.5" cy="17.5" r="2" fill="#f7f8fc"/><circle cx="18.5" cy="19.5" r="2" fill="#f7f8fc"/></svg>',
      gate: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="3" height="15" fill="currentColor"/><rect x="18" y="5" width="3" height="15" fill="currentColor"/><rect x="6" y="8" width="12" height="3" fill="#ffd13b"/><rect x="6" y="14" width="12" height="3" fill="#ffd13b"/></svg>',
      tree: '<svg viewBox="0 0 24 24"><polygon points="12,3 5,13 9,13 4,19 20,19 15,13 19,13" fill="currentColor"/><rect x="10.2" y="19" width="3.6" height="3" fill="#8a5228"/><circle cx="12" cy="3" r="2" fill="#ffd13b"/></svg>',
    };

    let guideModal = null;
    let guideOpen = false;
    let guideOpenedTs = 0;
    let guidePausedGame = false;
    let guidePadRaf = 0;
    let guidePrevConfirm = true;

    function buildGuideModal(guide) {
      const itemsHtml = (guide.items || []).map((it) => {
        const svg = GUIDE_ICONS[it.icon] || GUIDE_ICONS.star;
        const col = it.color || '#ffd13b';
        return `
          <div class="guide-item" style="--item-col:${col}">
            <div class="guide-icon" style="color:${col}">${svg}</div>
            <div class="guide-item-copy">
              <strong>${it.name}</strong>
              <span>${it.desc}</span>
            </div>
          </div>`;
      }).join('');

      const wrap = document.createElement('div');
      wrap.className = 'guide-backdrop';
      wrap.id = 'guide-modal';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', config.title + ' How to Play');
      wrap.innerHTML = `
        <div class="guide-card">
          <div class="guide-head">
            <div>
              <div class="guide-eyebrow">HOW TO PLAY</div>
              <h2 class="guide-title">${config.title}</h2>
            </div>
            <button class="guide-close" id="guide-btn-x" type="button" aria-label="Close">&times;</button>
          </div>
          <p class="guide-goal">${guide.goal || ''}</p>
          <div class="guide-section-lbl">ITEMS &amp; POWER-UPS</div>
          <div class="guide-items">${itemsHtml}</div>
          ${guide.controls ? `<div class="guide-controls">${guide.controls}</div>` : ''}
          <button class="guide-play-btn" id="guide-btn-play" type="button">GOT IT! LET&rsquo;S PLAY</button>
        </div>
      `;
      document.body.appendChild(wrap);

      const closeBtn = wrap.querySelector('#guide-btn-x');
      const playBtn = wrap.querySelector('#guide-btn-play');
      if (closeBtn) closeBtn.addEventListener('click', closeGuide);
      if (playBtn) playBtn.addEventListener('click', closeGuide);
      return wrap;
    }

    function pollGuideGamepad() {
      if (!guideOpen) return;
      const pads = global.navigator && global.navigator.getGamepads ? global.navigator.getGamepads() : [];
      let confirmDown = false;
      for (let i = 0; pads && i < pads.length; i++) {
        const p = pads[i];
        if (!p || p.connected === false || !p.buttons) continue;
        const pressed = (idx) => Boolean(p.buttons[idx] && (p.buttons[idx].pressed || p.buttons[idx].value > 0.5));
        if (pressed(0) || pressed(1) || pressed(9)) confirmDown = true;
      }
      if (confirmDown && !guidePrevConfirm && (Date.now() - guideOpenedTs) > 280) {
        closeGuide();
        return;
      }
      guidePrevConfirm = confirmDown;
      if (global.requestAnimationFrame) guidePadRaf = global.requestAnimationFrame(pollGuideGamepad);
    }

    function onGuideKeyDown(e) {
      if (!guideOpen) return;
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if ((Date.now() - guideOpenedTs) > 180) closeGuide();
      }
    }

    function openGuide(fromButton = false) {
      if (!config.guide || guideOpen) return;
      if (!guideModal) guideModal = buildGuideModal(config.guide);
      guideOpen = true;
      guideOpenedTs = Date.now();
      guidePrevConfirm = true;
      guidePausedGame = false;

      if (fromButton && game && game.state === 'playing' && typeof game.togglePause === 'function') {
        game.togglePause();
        guidePausedGame = true;
        syncUI();
      }
      if (global.XmasInput) global.XmasInput.modalActive = true;
      if (game && game.input && typeof game.input.clearAll === 'function') game.input.clearAll();
      guideModal.classList.add('open');
      global.addEventListener('keydown', onGuideKeyDown, true);
      if (global.requestAnimationFrame) guidePadRaf = global.requestAnimationFrame(pollGuideGamepad);
    }

    function closeGuide() {
      if (!guideOpen) return;
      guideOpen = false;
      if (guideModal) guideModal.classList.remove('open');
      if (guidePadRaf && global.cancelAnimationFrame) global.cancelAnimationFrame(guidePadRaf);
      global.removeEventListener('keydown', onGuideKeyDown, true);
      if (Audio) { Audio.unlock(); if (Audio.sfx && Audio.sfx.confirm) Audio.sfx.confirm(); }
      if (global.XmasInput) global.XmasInput.modalActive = false;
      if (game && game.input && typeof game.input.clearAll === 'function') game.input.clearAll();
      if (guidePausedGame && game && game.state === 'paused' && typeof game.togglePause === 'function') {
        game.togglePause();
        syncUI();
      }
      guidePausedGame = false;
    }

    if (config.guide) {
      if (btnGuide) btnGuide.addEventListener('click', () => openGuide(true));
      if (fsBtnGuide) fsBtnGuide.addEventListener('click', () => openGuide(true));
      openGuide(false);
    } else {
      if (btnGuide) btnGuide.style.display = 'none';
      if (fsBtnGuide) fsBtnGuide.style.display = 'none';
    }

    return { game, shell: shellApi };
  }

  global.XmasShell = { mount };
})(window);
