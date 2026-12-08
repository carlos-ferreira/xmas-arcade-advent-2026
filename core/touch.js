(function (global) {
  'use strict';

  function vibrate(ms) {
    try {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(ms);
      }
    } catch (_) {}
  }

  function setupTouchPad(inputMgr, padEl) {
    const dpadEl = padEl.querySelector('[data-role="dpad"]');
    const nubEl = padEl.querySelector('[data-role="nub"]');
    const dirEls = {
      up: dpadEl.querySelector('[data-dir="up"]'),
      down: dpadEl.querySelector('[data-dir="down"]'),
      left: dpadEl.querySelector('[data-dir="left"]'),
      right: dpadEl.querySelector('[data-dir="right"]'),
    };
    const actionButtons = padEl.querySelectorAll('[data-action]');

    let dpadPointerId = null;

    function setDirs(left, right, up, down) {
      inputMgr.setTouch('left', left);
      inputMgr.setTouch('right', right);
      inputMgr.setTouch('up', up);
      inputMgr.setTouch('down', down);
      if (dirEls.left) dirEls.left.classList.toggle('active', left);
      if (dirEls.right) dirEls.right.classList.toggle('active', right);
      if (dirEls.up) dirEls.up.classList.toggle('active', up);
      if (dirEls.down) dirEls.down.classList.toggle('active', down);
    }

    function updateDpad(clientX, clientY) {
      const rect = dpadEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.44;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);

      if (nubEl) {
        const clampR = Math.min(dist, maxR * 0.52);
        const ang = Math.atan2(dy, dx);
        const nx = dist > 2 ? Math.cos(ang) * clampR : 0;
        const ny = dist > 2 ? Math.sin(ang) * clampR : 0;
        nubEl.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
      }

      const deadzone = rect.width * 0.11;
      if (dist < deadzone) {
        setDirs(false, false, false, false);
        return;
      }

      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      setDirs(
        dx < -deadzone && absX >= absY * 0.45,
        dx > deadzone && absX >= absY * 0.45,
        dy < -deadzone * 1.1 && absY >= absX * 0.68,
        dy > deadzone * 1.1 && absY >= absX * 0.68
      );
    }

    function resetDpad() {
      dpadPointerId = null;
      setDirs(false, false, false, false);
      if (nubEl) nubEl.style.transform = 'translate(0px, 0px)';
    }

    dpadEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (dpadPointerId !== null) return;
      dpadPointerId = e.pointerId;
      try { dpadEl.setPointerCapture(e.pointerId); } catch (_) {}
      vibrate(6);
      updateDpad(e.clientX, e.clientY);
    });

    dpadEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== dpadPointerId) return;
      e.preventDefault();
      updateDpad(e.clientX, e.clientY);
    });

    const onUp = (e) => {
      if (e.pointerId !== dpadPointerId) return;
      e.preventDefault();
      resetDpad();
    };
    dpadEl.addEventListener('pointerup', onUp);
    dpadEl.addEventListener('pointercancel', onUp);
    dpadEl.addEventListener('lostpointercapture', resetDpad);

    const activeByAction = new Map();
    actionButtons.forEach((btn) => {
      const action = btn.getAttribute('data-action');
      activeByAction.set(action, new Set());
      const sync = () => {
        const active = activeByAction.get(action).size > 0;
        btn.classList.toggle('active', active);
        inputMgr.setTouch(action, active);
      };

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        activeByAction.get(action).add(e.pointerId);
        vibrate(10);
        sync();
      });

      const rel = (e) => {
        if (!activeByAction.get(action).has(e.pointerId)) return;
        e.preventDefault();
        activeByAction.get(action).delete(e.pointerId);
        sync();
      };
      btn.addEventListener('pointerup', rel);
      btn.addEventListener('pointercancel', rel);
      btn.addEventListener('lostpointercapture', () => {
        activeByAction.get(action).clear();
        sync();
      });
    });

    const clearAll = () => {
      resetDpad();
      actionButtons.forEach((btn) => {
        const action = btn.getAttribute('data-action');
        activeByAction.get(action).clear();
        btn.classList.remove('active');
        inputMgr.setTouch(action, false);
      });
    };

    global.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
    padEl.addEventListener('contextmenu', (e) => e.preventDefault());

    return { clearAll };
  }

  global.XmasTouch = { setup: setupTouchPad };
})(window);
