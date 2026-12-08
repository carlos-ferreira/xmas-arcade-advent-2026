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
      prevPadSnapshots: new Map(), // keyed by pad.index so dynamic reorder never misfires
      independentFrames: new Map(), // proves a 2nd gamepad slot is truly a separate physical controller
      suppressedMirrors: 0,
      lastPad0ActiveTs: 0,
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

    // Deduplicates Steam Input / Windows dual virtual+raw gamepad nodes (Steam Deck, Xbox, PlayStation, Switch)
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

      // Steam Input / XInput often exposes BOTH a virtual X360/XInput pad AND a raw HID pad
      // (Valve 28de, Xbox Wireless 045e, DualSense 054c, Switch Pro 057e) for ONE physical controller!
      const isVirtualXInput = (id) => /x-?box\s*360|steam\s*virtual|xinput/i.test(id || '');
      const isRawHardwareNode = (id) =>
        /28de|valve|steam\s*deck|neptune|lizard|xbox\s*(one|wireless|series)|045e|054c|dualsense|dualshock|057e|pro\s*controller/i.test(id || '');

      const virtualPads = all.filter((p) => isVirtualXInput(p.id));
      const filtered = virtualPads.length > 0
        ? all.filter((p) => isVirtualXInput(p.id) || !isRawHardwareNode(p.id))
        : all;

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
        mgr.independentFrames.clear();
        mgr.prevPadSnapshots.clear();
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(false, 0);
      }

      // Build Slot 0 (Primary Controller — always active)
      const pad0 = pads[0] || null;
      let snap0 = null;
      if (pad0) {
        snap0 = snapshotPad(pad0);
        const key0 = pad0.index !== undefined ? pad0.index : 0;
        const prev0 = mgr.prevPadSnapshots.get(key0) || {};
        const just0 = {};
        let anyJust0 = false;
        Object.keys(snap0).forEach((k) => {
          just0[k] = snap0[k] && !prev0[k];
          if (just0[k]) anyJust0 = true;
        });
        if (anyJust0 && Audio) Audio.unlock();
        if (hasAnyInput(snap0)) mgr.lastPad0ActiveTs = Date.now();
        mgr.padStates[0] = { curr: snap0, just: just0 };
        mgr.prevPadSnapshots.set(key0, snap0);
      } else {
        mgr.padStates[0] = null;
      }

      // Build Slot 1 (Second Player Controller) WITH dynamic mirror suppression!
      // Any duplicate slot that only mirrors Slot 0's exact state on the same frames is muted
      // until it proves itself to be a genuinely independent physical controller.
      let foundP2 = null;
      for (let i = 1; i < pads.length; i++) {
        const pad = pads[i];
        const snap = snapshotPad(pad);
        const key = pad.index !== undefined ? pad.index : i;
        const prev = mgr.prevPadSnapshots.get(key) || {};
        const just = {};
        let anyJust = false;
        Object.keys(snap).forEach((k) => {
          just[k] = snap[k] && !prev[k];
          if (just[k]) anyJust = true;
        });
        mgr.prevPadSnapshots.set(key, snap);

        let ind = mgr.independentFrames.get(key) || 0;
        if (snap0 && hasAnyInput(snap)) {
          if (!statesEqual(snap, snap0)) {
            ind++;
            mgr.independentFrames.set(key, ind);
          }
        }

        // If this slot is actively mirroring Slot 0 and hasn't proven independence yet, suppress it!
        const isMirroring = snap0 && hasAnyInput(snap) && statesEqual(snap, snap0) && ind < 2;
        if (isMirroring) {
          mgr.suppressedMirrors++;
          continue;
        }

        // Require at least 1 independent differing input before exposing as P2 when mirroring could occur
        if (ind < 1 && snap0 && statesEqual(snap, snap0)) {
          continue;
        }

        if (anyJust && Audio) Audio.unlock();
        foundP2 = { curr: snap, just };
        break;
      }
      mgr.padStates[1] = foundP2;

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
        mgr.independentFrames.clear();
        mgr.prevPadSnapshots.clear();
        if (typeof mgr.onGamepadChange === 'function') mgr.onGamepadChange(false, 0);
      }
    });

    return mgr;
  }

  global.XmasInput = { create: createInputManager };
})(window);
