(function (global) {
  'use strict';

  const PREVENT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

  function createInputManager(options = {}) {
    const Audio = global.XmasAudio;
    const params = new URLSearchParams(global.location ? global.location.search : '');
    const isDeckMode = params.has('deck') || params.has('kiosk');

    const mgr = {
      isDeckMode,
      gamepadActive: isDeckMode,
      isTouchDevice: !isDeckMode && Boolean(
        (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ||
        (global.navigator && global.navigator.maxTouchPoints > 0) ||
        (global.innerWidth && global.innerWidth <= 900)
      ),
      keysDown: new Set(),
      keysPressed: new Set(),
      touchDown: {},
      touchPressed: {},
      connectedPads: [],
      padStates: [null, null],
      prevPadSnapshots: [null, null],
      onKeyDown: options.onKeyDown || null,
      onGamepadChange: options.onGamepadChange || null,
      onTouchAction: options.onTouchAction || null,
    };

    mgr.clearAll = function () {
      mgr.keysDown.clear();
      mgr.keysPressed.clear();
      Object.keys(mgr.touchDown).forEach((k) => { mgr.touchDown[k] = false; });
      Object.keys(mgr.touchPressed).forEach((k) => { mgr.touchPressed[k] = false; });
    };

    mgr.endFrame = function () {
      mgr.keysPressed.clear();
      Object.keys(mgr.touchPressed).forEach((k) => { mgr.touchPressed[k] = false; });
    };

    mgr.setTouch = function (name, active) {
      const prev = Boolean(mgr.touchDown[name]);
      mgr.touchDown[name] = Boolean(active);
      if (active && !prev) {
        if (Audio) Audio.unlock();
        mgr.touchPressed[name] = true;
        if (typeof mgr.onTouchAction === 'function') mgr.onTouchAction(name);
      }
    };

    // Deduplicates SteamOS / Steam Input dual raw Valve HID (28de) + virtual Xbox 360 nodes
    mgr.getConnectedGamepads = function () {
      const raw = global.navigator && global.navigator.getGamepads ? global.navigator.getGamepads() : [];
      const all = [];
      if (raw) {
        for (let i = 0; i < raw.length; i++) {
          const pad = raw[i];
          if (!pad || pad.connected === false) continue;
          if (!pad.buttons || pad.buttons.length < 10) continue;
          all.push(pad);
        }
      }
      const isSteamVirtual = (id) => /x-?box\s*360|steam\s*virtual|xinput/i.test(id || '');
      const isRawValveDeck = (id) => /28de|valve|steam\s*deck|neptune|lizard/i.test(id || '');
      const hasVirtual = all.some((p) => isSteamVirtual(p.id));
      const filtered = hasVirtual
        ? all.filter((p) => !(isRawValveDeck(p.id) && !isSteamVirtual(p.id)))
        : all;

      filtered.sort((a, b) => (b.mapping === 'standard' ? 1 : 0) - (a.mapping === 'standard' ? 1 : 0));
      return filtered;
    };

    mgr.pollGamepads = function () {
      const pads = mgr.getConnectedGamepads();
      mgr.connectedPads = pads;

      const hasPad = pads.length > 0;
      if (hasPad && !mgr.gamepadActive) {
        mgr.gamepadActive = true;
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(true, pads.length);
      } else if (!hasPad && !mgr.isDeckMode && mgr.gamepadActive) {
        mgr.gamepadActive = false;
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(false, 0);
      }

      for (let slot = 0; slot < 2; slot++) {
        const pad = pads[slot] || null;
        if (!pad) {
          mgr.padStates[slot] = null;
          mgr.prevPadSnapshots[slot] = null;
          continue;
        }
        const btn = (i) => !!(pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5));
        const axX = pad.axes[0] || 0;
        const axY = pad.axes[1] || 0;

        const curr = {
          left: axX < -0.4 || btn(14),
          right: axX > 0.4 || btn(15),
          up: axY < -0.45 || btn(12),
          down: axY > 0.45 || btn(13),
          a: btn(0),
          b: btn(1),
          x: btn(2),
          y: btn(3),
          lb: btn(4),
          rb: btn(5),
          lt: btn(6),
          rt: btn(7),
          view: btn(8),
          start: btn(9),
        };
        const prev = mgr.prevPadSnapshots[slot] || {};
        const just = {};
        let anyJust = false;
        Object.keys(curr).forEach((k) => {
          just[k] = curr[k] && !prev[k];
          if (just[k]) anyJust = true;
        });
        if (anyJust && Audio) Audio.unlock();
        mgr.padStates[slot] = { curr, just };
        mgr.prevPadSnapshots[slot] = curr;
      }

      return mgr.padStates;
    };

    // Guard against any non-Valve duplicate mirror pad firing identical P0/P1 inputs
    mgr.isPad1Independent = function (key) {
      const p0 = mgr.padStates[0];
      const p1 = mgr.padStates[1];
      return Boolean(p1 && p1.just[key] && !(p0 && (p0.just[key] || p0.curr[key])));
    };

    mgr.rumble = function (slot = 0, durationMs = 70, weak = 0.35, strong = 0.25) {
      const pad = mgr.connectedPads[slot] || mgr.connectedPads[0];
      if (!pad || !pad.vibrationActuator) return;
      try {
        if (typeof pad.vibrationActuator.playEffect === 'function') {
          pad.vibrationActuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            weakMagnitude: weak,
            strongMagnitude: strong,
          }).catch(() => {});
        }
      } catch (_) {}
    };

    global.addEventListener('keydown', (e) => {
      if (PREVENT_KEYS.has(e.code)) e.preventDefault();
      if (Audio) Audio.unlock();
      if (!mgr.keysDown.has(e.code)) {
        mgr.keysPressed.add(e.code);
        if (typeof mgr.onKeyDown === 'function') mgr.onKeyDown(e.code);
      }
      mgr.keysDown.add(e.code);
    });

    global.addEventListener('keyup', (e) => {
      mgr.keysDown.delete(e.code);
    });

    global.addEventListener('blur', () => mgr.clearAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) mgr.clearAll();
    });

    global.addEventListener('gamepadconnected', () => {
      const pads = mgr.getConnectedGamepads();
      if (pads.length > 0 && !mgr.gamepadActive) {
        mgr.gamepadActive = true;
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(true, pads.length);
      }
    });

    global.addEventListener('gamepaddisconnected', () => {
      const pads = mgr.getConnectedGamepads();
      if (pads.length === 0 && !mgr.isDeckMode && mgr.gamepadActive) {
        mgr.gamepadActive = false;
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(false, 0);
      }
    });

    return mgr;
  }

  global.XmasInput = { create: createInputManager };
})(window);
