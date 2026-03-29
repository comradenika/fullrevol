/**
 * РЕВОЛЮЦИЯ — Event System
 * Handles event queue, display, and outcome processing
 */

const EventSystem = (() => {
  'use strict';

  let eventQueue = [];
  let shownEventIds = new Set();
  let pendingHiddenChance = null;

  // Guard against rapid double-clicks on event choice buttons
  let _choosingEvent = false;

  // Last captured city context for dynamic event text
  let _lastCapturedCity = null;

  // ---- Build event queue ----
  function initQueue() {
    eventQueue = [];
    shownEventIds.clear();
    // Add some starting events
    scheduleEvent('ev_defection', 5);
    scheduleEvent('ev_factory_workers', 10);
  }

  function scheduleEvent(id, delayTicks) {
    const ev = DATA.events.find(e => e.id === id);
    if (ev) eventQueue.push({ ev, scheduledTick: (Game.state.tick || 0) + delayTicks });
  }

  // ---- Tick-based event selection ----
  function checkEvents() {
    const state = Game.state;
    const freq = DATA.difficulty[state.difficulty].eventFrequency;

    // Process scheduled events
    for (let i = eventQueue.length - 1; i >= 0; i--) {
      const item = eventQueue[i];
      if (state.tick >= item.scheduledTick) {
        eventQueue.splice(i, 1);
        triggerEvent(item.ev);
        return true;
      }
    }

    // Random event selection every `freq` ticks
    if (state.tick % freq !== 0) return false;
    if (state.activeEvent) return false;

    const available = DATA.events.filter(ev => {
      if (shownEventIds.has(ev.id)) return false;
      if (ev.trigger) {
        try {
          // Evaluate trigger condition
          return evalTrigger(ev.trigger, state);
        } catch(e) { return false; }
      }
      return true;
    });

    if (available.length === 0) {
      // Reset pool after all events shown
      shownEventIds.clear();
      return false;
    }

    // Weighted random selection
    const totalWeight = available.reduce((s, e) => s + (e.weight || 1), 0);
    let rand = Math.random() * totalWeight;
    let selected = null;
    for (const ev of available) {
      rand -= (ev.weight || 1);
      if (rand <= 0) { selected = ev; break; }
    }
    if (!selected) selected = available[Math.floor(Math.random() * available.length)];

    triggerEvent(selected);
    return true;
  }

  function evalTrigger(trigger, state) {
    // Safe evaluation of trigger strings
    if (trigger.startsWith('hasProvinceControl')) {
      const m = trigger.match(/hasProvinceControl\("(\w+)",\s*(\d+)\)/);
      if (m) {
        const prov = state.provinces.find(p => p.id === m[1]);
        return prov && prov.control >= parseInt(m[2]);
      }
    }
    if (trigger.startsWith('resources.')) {
      const parts = trigger.split(/\s+/);
      const key = parts[0].replace('resources.', '');
      const op = parts[1];
      const val = parseFloat(parts[2]);
      const res = state.resources[key];
      if (op === '>') return res > val;
      if (op === '<') return res < val;
      if (op === '>=') return res >= val;
      if (op === '<=') return res <= val;
    }
    return false;
  }

  function triggerEvent(ev) {
    if (!ev) return;
    // For city-capture events allow re-triggering (don't add to shown set permanently)
    if (ev.id !== 'ev_city_captured') shownEventIds.add(ev.id);
    Game.state.activeEvent = ev;
    Game.pauseForEvent();

    // Dynamic title/text for city-capture event
    if (ev.id === 'ev_city_captured' && _lastCapturedCity) {
      const { city, prov, capturedBy } = _lastCapturedCity;
      const side = capturedBy === 'revolution' ? 'Революция захватила' : 'Режим отбил';
      ev = Object.assign({}, ev, {
        title: `${side}: ${city.name}`,
        text: `Город ${city.name} в провинции ${prov.name} перешёл под ${capturedBy === 'revolution' ? 'контроль революции' : 'власть режима'}. Промышленность, ресурсы и население теперь служат новому хозяину. Как распорядиться захваченными объектами?`
      });
    }

    showEventModal(ev);
    Audio.playAlert();
    UI.addEventToList(ev);
  }

  // ---- Modal display ----
  function showEventModal(ev) {
    const modal = document.getElementById('event-modal');
    const cat   = document.getElementById('event-cat');
    const title = document.getElementById('event-title');
    const portrait = document.getElementById('event-portrait');
    const text  = document.getElementById('event-text');
    const choices = document.getElementById('event-choices');

    cat.style.display = 'none';
    title.textContent = ev.title;
    portrait.textContent = ev.portrait || '';
    text.textContent = ev.text;
    choices.innerHTML = '';

    ev.choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';

      btn.innerHTML = `
        <div class="choice-header">
          <span class="choice-num">${idx + 1}</span>
          <span>${choice.label}</span>
        </div>
        <div class="choice-desc">${choice.desc}</div>
      `;

      btn.addEventListener('click', () => {
        if (_choosingEvent) return;
        _choosingEvent = true;
        btn.disabled = true; // Immediate visual feedback
        Audio.playClick();
        resolveChoice(ev, idx);
        closeEventModal();
      });

      choices.appendChild(btn);
    });

    modal.style.display = 'flex';
  }

  function buildEffectsHtml(effects, hiddenChance) {
    let html = '';
    const labels = {
      stability: 'СТАБИЛЬНОСТЬ',
      support: 'СТАБИЛЬНОСТЬ',
      morale: 'СТАБИЛЬНОСТЬ',
      military: 'АРМИЯ',
      treasury: 'КАЗНА',
      international: 'МЕЖ.ПДДР',
      provinceControl: 'КОНТРОЛЬ'
    };

    for (const [key, val] of Object.entries(effects || {})) {
      if (key === 'provinceControl') {
        const cls = val.delta >= 0 ? 'eff-pos' : 'eff-neg';
        const sign = val.delta >= 0 ? '+' : '';
        html += `<span class="eff-tag ${cls}">${sign}${val.delta} КОНТРОЛЬ (${val.id})</span>`;
      } else {
        if (val === 0) continue;
        const cls = val > 0 ? 'eff-pos' : 'eff-neg';
        const sign = val > 0 ? '+' : '';
        html += `<span class="eff-tag ${cls}">${sign}${val} ${labels[key] || key}</span>`;
      }
    }

    if (hiddenChance) {
      const cls = hiddenChance.bad ? 'eff-neg' : 'eff-pos';
      html += `<span class="eff-tag eff-neu">⚡ ШАНС ${Math.round(hiddenChance.chance * 100)}%: ${hiddenChance.label}</span>`;
    }

    return html || '<span class="eff-tag eff-neu">Нет прямых эффектов</span>';
  }

  function closeEventModal() {
    document.getElementById('event-modal').style.display = 'none';
    Game.state.activeEvent = null;
    _choosingEvent = false;
    Game.resumeAfterEvent();
  }

  // ---- Apply choice ----
  function resolveChoice(ev, choiceIdx) {
    const choice = ev.choices[choiceIdx];
    if (!choice) return;

    // Apply effects
    applyEffects(choice.effects, ev.title + ' → ' + choice.label);

    // Hidden chance
    if (choice.hiddenChance) {
      const rolled = Math.random();
      if (rolled < choice.hiddenChance.chance) {
        setTimeout(() => {
          UI.showToast(choice.hiddenChance.label, choice.hiddenChance.bad ? 'bad' : 'good');
          applyEffects(choice.hiddenChance.effects, '[Скрытый] ' + choice.hiddenChance.label);
          if (choice.hiddenChance.bad) Audio.playBoom();
          else Audio.playCrowd(0.3);
        }, 1500);
      }
    }

    // Log decision
    UI.addJournalEntry(
      ev.title,
      choice.label,
      choice.effects,
      ev.category
    );
  }

  function applyEffects(effects, label) {
    if (!effects) return;
    const r = Game.state.resources;

    for (const [key, val] of Object.entries(effects)) {
      if (key === 'provinceControl') {
        // In global front system, push the front line instead of directly modifying control
        Game.pushGlobalFront(val.delta * 0.5);
        const prov = Game.state.provinces.find(p => p.id === val.id);
        if (prov) MapRenderer.showBattleIcon(prov.id, val.delta > 0 ? '🔴' : '🔵');
      } else if (key === 'support' || key === 'morale') {
        // Both old stats are mapped to stability at a reduced rate
        // (combining two 0-100 stats into one; 0.45× keeps balance)
        const old = r.stability;
        r.stability = clampResource('stability', r.stability + val * 0.45);
        UI.flashResource('stability', r.stability - old);
      } else if (r.hasOwnProperty(key)) {
        const old = r[key];
        r[key] = clampResource(key, r[key] + val);
        const delta = r[key] - old;
        UI.flashResource(key, delta);
      }
    }

    UI.updateResourceDisplay();
  }

  function clampResource(key, val) {
    if (key === 'military') return Math.max(0, Math.min(1000, val));
    if (key === 'treasury') return Math.max(0, Math.min(10, val));
    return Math.max(0, Math.min(100, val)); // stability, international, etc.
  }

  return {
    initQueue,
    checkEvents,
    triggerEvent,
    applyEffects,
    clampResource,
    closeEventModal,
    scheduleEvent,
    set _lastCapturedCity(v) { _lastCapturedCity = v; }
  };
})();
