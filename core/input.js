(function (global) {
  'use strict';

  const PREVENT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

  function snapshotPad(pad) {
    const btn = (i) => !!(pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5));
    const axX = pad.axes[0] || 0;
    const axY = pad.axes[1] || 0;
    return {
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
  }

  function hasAnyInput(s) {
    return s.left || s.right || s.up || s.down || s.a || s.b || s.x || s.y || s.lb || s.rb || s.lt || s.rt || s.view || s.start;
  }

  function statesEqual(a, b) {
    return (
      a.left === b.left && a.right === b.right && a.up === b.up && a.down === b.down &&
      a.a === b.a && a.b === b.b && a.x === b.x && a.y === b.y &&
      a.lb === b.lb && a.rb === b.rb && a.lt === b.lt && a.rt === b.rt &&
      a.view === b.view && a.start === b.start
    );
  }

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
      primaryPadKey: null,
      p2PadKey: null,
      everActiveKeys: new Set(),
      lastActiveTs: new Map(),
      prevPadSnapshots: new Map(), // keyed by pad.index so dynamic reorder never misfires
      independentFrames: new Map(), // proves a 2nd gamepad slot is truly a separate physical controller
      suppressedMirrors: 0,
      lastPad0ActiveTs: 0,
      onKeyDown: options.onKeyDown || null,
      onGamepadChange: options.onGamepadChange || null,
      onTouchAction: options.onTouchAction || null,
    };

    const Storage = global.XmasStorage;
    const PREF_PAD_KEY = 'preferred_pad_id';
    function getPreferredPadId() {
      try {
        if (Storage && typeof Storage.getJSON === 'function') return Storage.getJSON(PREF_PAD_KEY, null);
        return global.sessionStorage ? global.sessionStorage.getItem('xmas_' + PREF_PAD_KEY) : null;
      } catch (_) { return null; }
    }
    function setPreferredPadId(id) {
      if (!id) return;
      try {
        if (Storage && typeof Storage.setJSON === 'function') Storage.setJSON(PREF_PAD_KEY, id);
        else if (global.sessionStorage) global.sessionStorage.setItem('xmas_' + PREF_PAD_KEY, id);
      } catch (_) {}
    }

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

    // Collects all real connected gamepads without ever dropping an external Xbox/PS/Switch pad
    // just because Steam Deck's built-in virtual pad is also present!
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

      // Only filter non-standard raw Valve Lizard/Neptune hardware nodes when a standard Steam Virtual pad exists
      const hasStandardVirtual = all.some((p) => p.mapping === 'standard' && /x-?box\s*360|steam\s*virtual|xinput/i.test(p.id || ''));
      const isValveNonStandardRaw = (p) =>
        p.mapping !== 'standard' && /28de|valve|steam\s*deck|neptune|lizard/i.test(p.id || '');

      const filtered = hasStandardVirtual ? all.filter((p) => !isValveNonStandardRaw(p)) : all;

      // Prefer standard-mapped controllers first, then stable index order
      filtered.sort((a, b) => {
        const stdDiff = (b.mapping === 'standard' ? 1 : 0) - (a.mapping === 'standard' ? 1 : 0);
        return stdDiff !== 0 ? stdDiff : (a.index || 0) - (b.index || 0);
      });
      return filtered;
    };

    mgr.pollGamepads = function () {
      const pads = mgr.getConnectedGamepads();
      mgr.connectedPads = pads;
      mgr.suppressedMirrors = 0;

      const hasPad = pads.length > 0;
      if (hasPad && !mgr.gamepadActive) {
        mgr.gamepadActive = true;
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(true, pads.length);
      } else if (!hasPad && !mgr.isDeckMode && mgr.gamepadActive) {
        mgr.gamepadActive = false;
        mgr.primaryPadKey = null;
        mgr.p2PadKey = null;
        mgr.everActiveKeys.clear();
        mgr.lastActiveTs.clear();
        mgr.independentFrames.clear();
        mgr.prevPadSnapshots.clear();
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(false, 0);
      }

      if (!hasPad) {
        mgr.padStates[0] = null;
        mgr.padStates[1] = null;
        return mgr.padStates;
      }

      const now = Date.now();
      const entries = [];
      const byKey = new Map();
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        const key = pad.index !== undefined ? pad.index : i;
        const snap = snapshotPad(pad);
        const prev = mgr.prevPadSnapshots.get(key) || snapshotPad({ buttons: [], axes: [] });
        const just = {};
        let anyJust = false;
        Object.keys(snap).forEach((k) => {
          just[k] = snap[k] && !prev[k];
          if (just[k]) anyJust = true;
        });
        const active = hasAnyInput(snap);
        const entry = { pad, key, snap, prev, just, anyJust, active };
        entries.push(entry);
        byKey.set(key, entry);
      }

      // Drop stale bindings if a controller disconnected
      if (mgr.primaryPadKey !== null && !byKey.has(mgr.primaryPadKey)) mgr.primaryPadKey = null;
      if (mgr.p2PadKey !== null && !byKey.has(mgr.p2PadKey)) mgr.p2PadKey = null;

      // Pick initial primary controller: active pad first, else preferred controller from Hub/previous game, else pads[0]
      if (mgr.primaryPadKey === null) {
        const activeFirst = entries.find((e) => e.active);
        const prefId = getPreferredPadId();
        const prefMatch = prefId ? entries.find((e) => e.pad.id === prefId) : null;
        mgr.primaryPadKey = (activeFirst || prefMatch || entries[0]).key;
      }

      // Smart Auto-Claim P1: if the current P1 controller (e.g. docked Steam Deck) has NEVER been touched
      // or has been idle > 2s with no P2 bound, automatically hand P1 to whichever controller you actually press!
      let p0Entry = byKey.get(mgr.primaryPadKey);
      if (p0Entry && !p0Entry.active) {
        const p0NeverTouched = !mgr.everActiveKeys.has(p0Entry.key);
        const p0IdleLong = mgr.p2PadKey === null && (now - (mgr.lastActiveTs.get(p0Entry.key) || 0)) > 2000;
        if (p0NeverTouched || p0IdleLong) {
          const activeOther = entries.find((e) => e.key !== p0Entry.key && e.key !== mgr.p2PadKey && e.active);
          if (activeOther) {
            mgr.primaryPadKey = activeOther.key;
            p0Entry = activeOther;
          }
        }
      }

      // Publish Slot 0 (Primary P1 Controller)
      const snap0 = p0Entry.snap;
      const prev0 = p0Entry.prev;
      if (p0Entry.anyJust && Audio) Audio.unlock();
      if (p0Entry.active) {
        mgr.everActiveKeys.add(p0Entry.key);
        mgr.lastActiveTs.set(p0Entry.key, now);
        mgr.lastPad0ActiveTs = now;
        setPreferredPadId(p0Entry.pad.id);
      }
      mgr.padStates[0] = { curr: snap0, just: p0Entry.just };

      // Publish Slot 1 (Second Player Controller) with frame-accurate + 1-frame-staggered mirror suppression!
      let foundP2 = null;
      for (const e of entries) {
        if (e.key === p0Entry.key) continue;
        const mirrorsP0 = statesEqual(e.snap, snap0) || statesEqual(e.snap, prev0) || statesEqual(e.prev, snap0);
        let ind = mgr.independentFrames.get(e.key) || 0;
        if (e.active) {
          if (mirrorsP0) {
            if (ind < 3) {
              mgr.suppressedMirrors++;
              continue;
            }
          } else {
            ind++;
            mgr.independentFrames.set(e.key, ind);
            mgr.everActiveKeys.add(e.key);
            mgr.lastActiveTs.set(e.key, now);
          }
        } else if (ind < 1 && e.key !== mgr.p2PadKey) {
          continue;
        }

        if (ind < 1 && e.key !== mgr.p2PadKey) continue;
        if (ind >= 2 || (e.just.start && !mirrorsP0)) {
          mgr.p2PadKey = e.key;
        }
        if (e.anyJust && Audio) Audio.unlock();
        foundP2 = { curr: e.snap, just: e.just };
        break;
      }
      mgr.padStates[1] = foundP2;

      // Save snapshots for next frame's edge detection
      for (const e of entries) {
        mgr.prevPadSnapshots.set(e.key, e.snap);
      }

      // While a Shell modal (e.g. How-To-Play Guide) is open, keep prevPadSnapshots synced
      // so closing never misfires, but mute padStates for the underlying game!
      if (global.XmasInput && global.XmasInput.modalActive) {
        mgr.padStates[0] = null;
        mgr.padStates[1] = null;
      }

      return mgr.padStates;
    };

    mgr.isPad1Independent = function (key) {
      const p0 = mgr.padStates[0];
      const p1 = mgr.padStates[1];
      return Boolean(p1 && p1.just[key] && !(p0 && (p0.just[key] || p0.curr[key])));
    };

    // Guard against Steam Desktop Config leaking keyboard Arrow/Enter presses onto P2 while P1 uses a controller
    mgr.isKeyboardMirroringPad0 = function (code) {
      const p0 = mgr.padStates[0];
      if (!p0 || (Date.now() - mgr.lastPad0ActiveTs) > 250) return false;
      if (code === 'ArrowLeft' && p0.curr.left) return true;
      if (code === 'ArrowRight' && p0.curr.right) return true;
      if (code === 'ArrowUp' && (p0.curr.up || p0.curr.a)) return true;
      if (code === 'ArrowDown' && p0.curr.down) return true;
      if (code === 'Enter' && (p0.curr.a || p0.curr.start || p0.curr.x)) return true;
      return false;
    };

    mgr.rumble = function (slot = 0, durationMs = 70, weak = 0.35, strong = 0.25) {
      const targetKey = slot === 0 ? mgr.primaryPadKey : mgr.p2PadKey;
      const pad = mgr.connectedPads.find((p) => (p.index !== undefined ? p.index : 0) === targetKey) || mgr.connectedPads[slot] || mgr.connectedPads[0];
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
      if (global.XmasInput && global.XmasInput.modalActive) return;
      if (PREVENT_KEYS.has(e.code)) e.preventDefault();
      if (e.repeat) return;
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
        mgr.primaryPadKey = null;
        mgr.p2PadKey = null;
        mgr.everActiveKeys.clear();
        mgr.lastActiveTs.clear();
        mgr.independentFrames.clear();
        mgr.prevPadSnapshots.clear();
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(false, 0);
      }
    });

    return mgr;
  }

  global.XmasInput = { create: createInputManager, modalActive: false };
})(window);
