(function (global) {
  'use strict';

  const Manifest = global.XmasAdventManifest;
  const Storage = global.XmasStorage;
  const Audio = global.XmasAudio;
  const Input = global.XmasInput;

  const gridEl = document.getElementById('calendar-grid');
  const unlockedEl = document.getElementById('stat-unlocked');
  const starsEl = document.getElementById('stat-stars');
  const toastEl = document.getElementById('toast');

  const params = new URLSearchParams(global.location ? global.location.search : '');
  const isDeck = params.has('deck') || params.has('kiosk');
  if (isDeck) document.body.classList.add('deck-mode');

  const days = Manifest.DAYS;
  let selectedIdx = 0;
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  function openDay(entry) {
    if (!entry.ready) {
      Audio.unlock();
      Audio.sfx.creak();
      showToast(`DAY ${String(entry.day).padStart(2, '0')} IS STILL WRAPPED! COMING SOON!`);
      return;
    }
    Audio.unlock();
    Audio.sfx.confirm();
    const suffix = isDeck ? '?deck=1' : '';
    global.location.href = entry.path + suffix;
  }

  // Render all 30 Advent Doors
  let readyCount = 0;
  let totalStars = 0;
  const doorEls = [];

  days.forEach((entry, idx) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'door ' + (entry.ready ? 'ready' : 'locked');
    el.style.setProperty('--accent', entry.accent);

    const dayLabel = 'DAY ' + String(entry.day).padStart(2, '0');
    if (entry.ready) {
      readyCount++;
      const hi = Storage.getHighScore(entry.id, 0);
      const stars = Storage.getStars(entry.id);
      totalStars += stars;
      const starStr = `${stars >= 1 ? '★' : '☆'}${stars >= 2 ? '★' : '☆'}${stars >= 3 ? '★' : '☆'}`;
      el.innerHTML = `
        <div>
          <div class="door-top">
            <span class="day-num">${dayLabel}</span>
            <span class="players-badge">${entry.players}</span>
          </div>
          <div class="door-title">${entry.title}</div>
          <div class="door-genre">${entry.genre}</div>
        </div>
        <div class="door-footer">
          <span class="stars">${starStr}</span>
          <span>HI ${String(hi).padStart(6, '0')}</span>
        </div>
      `;
    } else {
      el.innerHTML = `
        <div>
          <div class="door-top">
            <span class="day-num">${dayLabel}</span>
          </div>
          <div class="door-title">WRAPPED GIFT</div>
          <div class="door-genre">COMING SOON</div>
        </div>
        <div class="door-footer">
          <span>DEC ${entry.day}</span>
          <span>LOCKED</span>
        </div>
      `;
    }

    el.addEventListener('click', () => {
      selectIndex(idx);
      openDay(entry);
    });

    gridEl.appendChild(el);
    doorEls.push(el);
  });

  unlockedEl.textContent = `${readyCount} / 30`;
  starsEl.textContent = `${totalStars} / ${readyCount * 3}`;

  function getCols() {
    if (global.innerWidth <= 600) return 2;
    if (global.innerWidth <= 960) return 4;
    return 6;
  }

  function selectIndex(idx) {
    selectedIdx = (idx + days.length) % days.length;
    doorEls.forEach((el, i) => el.classList.toggle('selected', i === selectedIdx));
    if (!isDeck && doorEls[selectedIdx] && doorEls[selectedIdx].scrollIntoView) {
      doorEls[selectedIdx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  selectIndex(0);

  function moveSelection(dx, dy) {
    const cols = getCols();
    const next = selectedIdx + dx + dy * cols;
    if (next >= 0 && next < days.length) {
      selectIndex(next);
      Audio.unlock();
      Audio.sfx.select();
    }
  }

  // Unified Keyboard + Deduplicated Steam Deck Gamepad navigation on the Advent Hub!
  const input = Input.create({
    onKeyDown(code) {
      if (code === 'ArrowRight' || code === 'KeyD') moveSelection(1, 0);
      else if (code === 'ArrowLeft' || code === 'KeyA') moveSelection(-1, 0);
      else if (code === 'ArrowDown' || code === 'KeyS') moveSelection(0, 1);
      else if (code === 'ArrowUp' || code === 'KeyW') moveSelection(0, -1);
      else if (code === 'Enter' || code === 'Space') openDay(days[selectedIdx]);
    },
  });

  function pollLoop() {
    const pads = input.pollGamepads();
    const p0 = pads[0];
    if (p0) {
      if (p0.just.right) moveSelection(1, 0);
      else if (p0.just.left) moveSelection(-1, 0);
      else if (p0.just.down) moveSelection(0, 1);
      else if (p0.just.up) moveSelection(0, -1);
      else if (p0.just.a || p0.just.start) openDay(days[selectedIdx]);
    }
    input.endFrame();
    global.requestAnimationFrame(pollLoop);
  }
  global.requestAnimationFrame(pollLoop);
})(window);
