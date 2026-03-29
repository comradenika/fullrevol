/**
 * РЕВОЛЮЦИЯ — UI Manager
 * Handles all DOM updates, panels, toasts, and screen navigation
 */

const UI = (() => {
  'use strict';

  let toastContainer = null;
  let journalEntries = [];
  let logEntries = [];

  // ---- Cached DOM element references (populated in init()) ----
  const _els = {
    // Resource value labels: _els.val.support etc.
    val: {},
    // Resource bars: _els.bar.support etc.
    bar: {},
    // Resource warning wrappers: _els.warn.support etc.
    warn: {},
    // Game date element
    date: null,
    // Action buttons: _els.actions['recruit'] etc.
    actions: {},
    // Economy value/bar elements: _els.eco['iron'] = { val, bar }
    eco: {},
    // Active effects container
    activeEffects: null
  };

  // Dirty key for updateActiveEffects — skip DOM rebuild when nothing changed
  let _effectsKey = '';

  function init() {
    // Create toast container (guard against duplicates on load)
    if (!document.getElementById('toast-container')) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'toast-container';
      document.body.appendChild(toastContainer);
    } else {
      toastContainer = document.getElementById('toast-container');
    }

    // Create gov spirits container (guard duplicates)
    if (!document.getElementById('gov-spirits')) {
      const spiritsDiv = document.createElement('div');
      spiritsDiv.className = 'gov-spirits';
      spiritsDiv.id = 'gov-spirits';
      document.getElementById('game-screen').appendChild(spiritsDiv);
    }

    // Cache frequently-queried DOM elements once — avoids repeated tree walks
    const resKeys = ['stability', 'military', 'treasury', 'international'];
    resKeys.forEach(k => {
      _els.val[k]  = document.getElementById('val-' + k);
      _els.bar[k]  = document.getElementById('bar-' + k);
      _els.warn[k] = document.getElementById('res-' + k);
    });
    _els.date = document.getElementById('game-date');
    _els.activeEffects = document.getElementById('active-effects');

    ['recruit','propaganda','raid','negotiate','supply','sabotage','strike','assault'].forEach(k => {
      const btn = document.getElementById('act-' + k);
      if (!btn) return;
      // Ensure cooldown bar child exists so we can cache it too
      let bar = btn.querySelector('.cooldown-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'cooldown-bar';
        btn.appendChild(bar);
      }
      _els.actions[k] = { btn, bar };
    });

    ['iron','coal','food','goods'].forEach(k => {
      _els.eco[k] = {
        val: document.getElementById('val-eco-' + k),
        bar: document.getElementById('bar-eco-' + k)
      };
    });
  }

  // ---- Screen navigation ----
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById(id);
    if (target) target.classList.add('active');
  }

  function showDifficultyScreen() {
    Audio.resume();
    showScreen('difficulty-screen');
  }

  function startGame(difficulty) {
    showScreen('game-screen');
    Audio.resume();
    setTimeout(() => {
      Audio.startMusic();
      Game.init(difficulty);
    }, 50);
  }

  function loadGame() {
    showLoadModal();
  }

  // ---- Resource display ----
  function updateResourceDisplay() {
    const r = Game.state.resources;
    const s = Game.state;

    // Format army as actual troop count (internal 0-1000 × 3000 = 0-3,000,000)
    const rawMil = r.military || 0;
    const milReal = Math.round(rawMil * 3000);
    const milDisplay = milReal >= 1000000 ? (milReal / 1000000).toFixed(2) + 'M'
                     : milReal >= 1000    ? Math.round(milReal / 1000) + 'K'
                     : String(milReal);

    const tlabel = Game.getTreasuryLabel ? Game.getTreasuryLabel(r.treasury) : Math.round(r.treasury);
    const vals = { stability: Math.round(r.stability),
                   military: milDisplay, treasury: tlabel,
                   international: Math.round(r.international) };
    const bars = { stability: [r.stability, 100, 100],
                   military: [r.military, 1000, 300], treasury: [r.treasury, 10, 10],
                   international: [r.international, 100, 100] };
    const warns = { stability: [r.stability, 20, 35],
                    military: [r.military, 30, 60], treasury: [r.treasury, 1.5, 2.5],
                    international: [r.international, 15, 25] };

    for (const k in vals) {
      if (_els.val[k]) _els.val[k].textContent = vals[k];
      if (_els.bar[k]) {
        const [v, max, vis] = bars[k];
        _els.bar[k].style.width = Math.min(100, (v / vis) * 100) + '%';
      }
      if (_els.warn[k]) {
        const el = _els.warn[k];
        const [v, danger, warning] = warns[k];
        el.classList.remove('warning', 'danger');
        if (v <= danger) el.classList.add('danger');
        else if (v <= warning) el.classList.add('warning');
      }
    }

    // Equipment & Quality bars
    const eq  = s.armyEquipment ?? 50;
    const qlt = s.armyQuality   ?? 40;
    const eqEl  = document.getElementById('val-equipment');
    const qltEl = document.getElementById('val-quality');
    const eqBar = document.getElementById('bar-equipment');
    const qBar  = document.getElementById('bar-quality');
    if (eqEl)  eqEl.textContent  = Math.round(eq)  + '%';
    if (qltEl) qltEl.textContent = Math.round(qlt) + '%';
    if (eqBar) eqBar.style.width = Math.min(100, eq)  + '%';
    if (qBar)  qBar.style.width  = Math.min(100, qlt) + '%';

    // Colour equipment bar: red<30, yellow<60, green>=60
    const eqWrap = document.getElementById('res-equipment');
    const qWrap  = document.getElementById('res-quality');
    if (eqWrap) {
      eqWrap.classList.remove('warning','danger');
      if (eq < 20) eqWrap.classList.add('danger');
      else if (eq < 40) eqWrap.classList.add('warning');
    }
    if (qWrap) {
      qWrap.classList.remove('warning','danger');
      if (qlt < 15) qWrap.classList.add('danger');
      else if (qlt < 30) qWrap.classList.add('warning');
    }

    // Refresh military bar
    updateMilitaryBar();
  }

  function setValue(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function setBar(id, val, max, visMax) {
    const el = document.getElementById(id);
    if (!el) return;
    const pct = Math.min(100, (val / (visMax || max)) * 100);
    el.style.width = pct + '%';
  }

  function setWarning(id, val, dangerThresh, warningThresh) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('warning', 'danger');
    if (val <= dangerThresh) el.classList.add('danger');
    else if (val <= warningThresh) el.classList.add('warning');
  }

  function flashResource(key, delta) {
    const el = _els.warn[key] || document.getElementById('res-' + key);
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 600);
  }

  // ---- Date display ----
  function updateDate(date) {
    const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
                    'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
    const d = _els.date || document.getElementById('game-date');
    if (d) d.textContent = `${date.day} ${months[date.month]} ${date.year}`;
  }

  // ---- Speed buttons ----
  function updateSpeedDisplay(speed) {
    document.querySelectorAll('.sp-btn').forEach((btn, i) => {
      btn.classList.toggle('active', i === speed);
    });
  }

  // ---- Events list (left panel) ----
  function addEventToList(ev) {
    const list = document.getElementById('events-list');
    if (!list) return;

    const item = document.createElement('div');
    item.className = 'event-item';
    item.innerHTML = `
      <div class="ev-cat">${ev.catLabel}</div>
      <div class="ev-title">${ev.title}</div>
    `;
    item.addEventListener('click', () => {
      if (Game.state.activeEvent && Game.state.activeEvent.id === ev.id) {
        EventSystem.triggerEvent(ev);
      }
    });
    list.insertBefore(item, list.firstChild);

    // Keep only last 5
    while (list.children.length > 5) list.removeChild(list.lastChild);
  }

  // ---- Active effects display ----
  function updateActiveEffects(effects) {
    // Build a cheap key; skip DOM rebuild if nothing changed
    const key = effects.map(e => e.name + e.remaining).join('|');
    if (key === _effectsKey) return;
    _effectsKey = key;

    const container = _els.activeEffects || document.getElementById('active-effects');
    if (!container) return;
    container.innerHTML = '';
    effects.forEach(eff => {
      const div = document.createElement('div');
      div.className = 'effect-item ' + (eff.positive ? 'positive' : 'negative');
      div.textContent = `${eff.name} (${eff.remaining}т)`;
      container.appendChild(div);
    });
  }

  // ---- Journal / Log ----
  function addJournalEntry(eventTitle, choiceLabel, effects, category) {
    const date = Game.state.date;
    const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
                    'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
    const dateStr = `${date.day} ${months[date.month]}.${date.year}`;

    journalEntries.unshift({ dateStr, eventTitle, choiceLabel, effects, category });

    // Build a summary
    const effSummary = Object.entries(effects || {})
      .filter(([k]) => k !== 'provinceControl')
      .map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${k}`)
      .join(', ');

    addLog(`[${dateStr}] ${eventTitle}: "${choiceLabel}"${effSummary ? ' → ' + effSummary : ''}`, 'event');
  }

  function addLog(message, type = '') {
    const log = document.getElementById('journal-log');
    if (!log) return;

    const entry = document.createElement('div');
    entry.className = 'log-entry' + (type ? ' log-' + type : '');
    const date = Game.state ? Game.state.date : { day: 1, month: 0, year: 1920 };
    const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
                    'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
    entry.innerHTML = `
      <span class="log-date">[${date.day} ${months[date.month]}] </span>
      <span class="log-msg">${message}</span>
    `;
    log.insertBefore(entry, log.firstChild);

    // Keep last 50 entries
    while (log.children.length > 50) log.removeChild(log.lastChild);
  }

  // ---- Province detail panel ----
  function showProvincePanel(id) {
    const prov = Game.state.provinces.find(p => p.id === id);
    if (!prov) return;

    MapRenderer.selectProvince(id);

    document.getElementById('province-detail').style.display = 'block';
    document.getElementById('journal-log').style.display = 'none';
    document.getElementById('prov-name-detail').textContent = prov.name;

    const isRevOwned = Game.isRevProv ? Game.isRevProv(prov) : prov.control >= 50;
    const controlLabel = isRevOwned ? '🔴 Революция' : '🔵 Режим';
    const controlColor = isRevOwned ? '#e04040' : '#4090d0';

    // Territorial control % from front line position (pixel-precise)
    const revPct = (MapRenderer.getProvinceRevPercent && MapRenderer.getProvinceRevPercent(id)) ?? (isRevOwned ? 100 : 0);
    const govPct = Math.round((100 - revPct) * 10) / 10;
    const barRevW = revPct;
    const barGovW = govPct;
    const controlBarHtml = `
      <div style="display:flex;height:7px;border-radius:2px;overflow:hidden;margin-top:4px;border:1px solid #333">
        <div style="width:${barRevW}%;background:#b02020;transition:width .4s"></div>
        <div style="width:${barGovW}%;background:#1a3a7a;transition:width .4s"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:9px;margin-top:2px;color:#888">
        <span style="color:#e04040">🔴 ${revPct}%</span>
        <span style="color:#4090d0">${govPct}% 🔵</span>
      </div>
    `;
    const rs = prov.resources || {};
    const buildings = prov.buildings || [];

    const completedBuildings = buildings.filter(b => b.progress >= b.maxProgress);
    const inProgress        = buildings.filter(b => b.progress < b.maxProgress);

    const bldHtml = completedBuildings.length
      ? completedBuildings.map(b => {
          const bt = Game.BUILDING_TYPES[b.type] || {};
          return `<div class="pi-bld-item">${bt.emoji || '🏗'} ${bt.name || b.type}
            <span class="pi-bld-mode">[${b.mode}]</span>
            <button class="pi-bld-mode-btn" onclick="UI.cycleBuildingMode('${id}','${b.id}')">⟳ режим</button>
          </div>`;
        }).join('')
      : '<span style="color:#666;font-size:11px">нет построек</span>';

    const queueHtml = inProgress.map(b => {
      const bt = Game.BUILDING_TYPES[b.type] || {};
      const pct = Math.round((b.progress / b.maxProgress) * 100);
      return `<div class="pi-queue-item">${bt.emoji || '🔨'} ${bt.name || b.type} — ${pct}%
        <div class="pi-queue-bar"><div class="pi-queue-fill" style="width:${pct}%"></div></div>
      </div>`;
    }).join('');

    document.getElementById('prov-info').innerHTML = `
      <div class="pi-row"><span class="pi-label">Контроль</span><span class="pi-val" style="color:${controlColor}">${controlLabel}</span></div>
      <div class="pi-row" style="display:block">${controlBarHtml}</div>
      <div class="pi-row"><span class="pi-label">Тип</span><span class="pi-val">${prov.typeLabel || prov.type}</span></div>
      <div class="pi-row"><span class="pi-label">Население</span><span class="pi-val">${prov.population || 0}k чел.</span></div>
      <div class="pi-row"><span class="pi-label">Укрепления</span><span class="pi-val">${prov.fortification || 0}/10</span></div>
      <div class="pi-row"><span class="pi-label">Гарнизон</span><span class="pi-val">${prov.garrison || 0} ед.</span></div>
      <div class="pi-row"><span class="pi-label">Стратег.значение</span><span class="pi-val">${prov.strategic || 0}/10</span></div>
      <hr style="border-color:#333;margin:6px 0"/>
      <div class="pi-row"><span class="pi-label">⚒ Железо</span><span class="pi-val">${rs.iron || 0}</span></div>
      <div class="pi-row"><span class="pi-label">🪨 Уголь</span><span class="pi-val">${rs.coal || 0}</span></div>
      <div class="pi-row"><span class="pi-label">🌾 Продовольствие</span><span class="pi-val">${rs.food || 0}</span></div>
      <div class="pi-row"><span class="pi-label">📦 ТНП</span><span class="pi-val">${rs.goods || 0}</span></div>
      <hr style="border-color:#333;margin:6px 0"/>
      <div class="pi-section-title">🏭 Постройки</div>
      <div class="pi-buildings">${bldHtml}</div>
      ${queueHtml ? `<div class="pi-section-title">🔨 Строительство</div><div class="pi-queue">${queueHtml}</div>` : ''}
      ${isRevOwned ? `<button class="pi-build-btn" onclick="UI.showStatePanel('${id}')">+ Начать строительство</button>` : ''}
      <div style="margin-top:8px;font-size:10px;color:#888;line-height:1.5">${prov.desc || ''}</div>
    `;
  }

  function closeProvincePanel() {
    document.getElementById('province-detail').style.display = 'none';
    document.getElementById('journal-log').style.display = 'flex';
    MapRenderer.deselectProvince();
  }

  // ---- Toast notifications ----
  function showToast(message, type = '') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  // ---- Ending screen ----
  function showEnding(ending, state) {
    Audio.stopMusic();
    if (ending.type === 'victory') Audio.playVictory();
    else if (ending.type === 'defeat') Audio.playDefeat();

    const modal = document.getElementById('ending-modal');
    const typeEl = document.getElementById('ending-type');
    const titleEl = document.getElementById('ending-title');
    const textEl = document.getElementById('ending-text');
    const statsEl = document.getElementById('ending-stats');

    const typeLabels = { victory: '★ ПОБЕДА РЕВОЛЮЦИИ ★', defeat: '✕ РЕВОЛЮЦИЯ РАЗГРОМЛЕНА', neutral: '◆ ПАТ — ГРАЖДАНСКАЯ ВОЙНА' };
    typeEl.textContent = typeLabels[ending.type] || ending.type;
    typeEl.className = 'ending-type ' + ending.type;
    titleEl.textContent = ending.title;
    textEl.textContent = ending.text;

    const r = state.resources;
    const days = state.daysPassed;
    const ctrlPct = MapRenderer.getRevControlPercent(state.provinces);

    statsEl.innerHTML = `
      <div class="end-stat"><div class="end-stat-val">${ctrlPct}%</div><div class="end-stat-label">КОНТРОЛЬ КАРТЫ</div></div>
      <div class="end-stat"><div class="end-stat-val">${Math.round(r.stability)}</div><div class="end-stat-label">СТАБИЛЬНОСТЬ</div></div>
      <div class="end-stat"><div class="end-stat-val">${days}</div><div class="end-stat-label">ДНЕЙ БОРЬБЫ</div></div>
      <div class="end-stat"><div class="end-stat-val">${Math.round(r.military)}</div><div class="end-stat-label">АРМИЯ</div></div>
    `;

    modal.style.display = 'flex';
  }

  // ---- Menu ----
  function showMenu() {
    Game.setSpeed(0);
    document.getElementById('menu-overlay').style.display = 'flex';
  }

  function hideMenu() {
    document.getElementById('menu-overlay').style.display = 'none';
    Game.setSpeed(Game.state.lastSpeed || 1);
  }

  function toggleMusic() {
    const on = Audio.toggleMusic();
    document.getElementById('music-label').textContent = 'Музыка: ' + (on ? 'ВКЛ' : 'ВЫКЛ');
  }

  function toggleSFX() {
    const on = Audio.toggleSFX();
    document.getElementById('sfx-label').textContent = 'Звук: ' + (on ? 'ВКЛ' : 'ВЫКЛ');
  }

  // ---- Gov spirits display ----
  function updateGovSpirits(spirits) {
    const el = document.getElementById('gov-spirits');
    if (!el) return;
    el.innerHTML = spirits.map(s =>
      `<div class="spirit-badge">🔵 ${s.name}</div>`
    ).join('');
  }

  // ---- Action buttons state ----
  function updateActionButtons(resources, cooldowns) {
    const checks = {
      recruit:   () => resources.stability >= 20 && resources.treasury >= 1,
      propaganda:() => resources.treasury >= 2,
      raid:      () => resources.military >= 15,
      negotiate: () => resources.stability >= 15,
      supply:    () => resources.international >= 12,
      sabotage:  () => resources.military >= 10 && resources.international >= 5,
      strike:    () => resources.stability >= 25,
      assault:   () => resources.military >= 30 && resources.stability >= 15
    };

    for (const [key, check] of Object.entries(checks)) {
      const cached = _els.actions[key];
      if (!cached) continue;
      const enabled = check();
      const cd = cooldowns && cooldowns[key];
      cached.btn.classList.toggle('disabled', !enabled || cd > 0);
      cached.bar.style.width = cd > 0 ? (cd / 15 * 100) + '%' : '0%';
    }
  }

  // ---- Faction info panel ----
  function showFactionPanel(factionId) {
    const fac = DATA.factions && DATA.factions[factionId];
    if (!fac) return;

    // Remove existing
    const existing = document.getElementById('faction-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'faction-modal';
    modal.className = 'faction-modal-overlay';

    // Build SVG flag
    const flagSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120" width="180" height="120">
      <rect width="180" height="120" fill="${fac.flagBg}"/>
      ${fac.flagStripes ? fac.flagStripes.map((s, i) =>
        `<rect y="${i * 30}" width="180" height="30" fill="${s}" opacity="0.25"/>`
      ).join('') : ''}
      <text x="90" y="72" font-size="48" text-anchor="middle" fill="rgba(255,255,255,0.9)"
        font-family="serif">${fac.flagSymbol}</text>
      <rect width="180" height="120" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="3"/>
    </svg>`;

    const spiritsHtml = (fac.nationalSpirits || []).map(s => `
      <div class="ns-spirit">
        <span class="ns-icon">${s.icon}</span>
        <div class="ns-content">
          <div class="ns-name">${s.name}</div>
          <div class="ns-desc">${s.desc}</div>
        </div>
      </div>
    `).join('');

    const sideColor = fac.color || '#888';
    modal.innerHTML = `
      <div class="faction-panel" style="border-top:3px solid ${sideColor}">
        <button class="faction-panel-close" onclick="this.closest('#faction-modal').remove()">✕</button>
        <div class="fp-header">
          <div class="fp-flag">${flagSvg}</div>
          <div class="fp-info">
            <div class="fp-shortname" style="color:${sideColor}">${fac.shortName}</div>
            <div class="fp-name">${fac.name}</div>
            <div class="fp-meta">
              <span>👤 ${fac.leader}</span>
              <span>🗓 Осн. ${fac.founded}</span>
            </div>
            <div class="fp-ideology">${fac.ideology}</div>
          </div>
        </div>
        <div class="fp-desc">${fac.description}</div>
        <div class="fp-spirits-title">НАЦИОНАЛЬНЫЕ ДУХИ</div>
        <div class="fp-spirits">${spiritsHtml}</div>
      </div>
    `;

    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.body.appendChild(modal);
  }

  // ---- Stats Panel (unified) ----
  let _statsBuildProvId = null;

  function showStatsPanel(tab, provId) {
    if (provId !== undefined) _statsBuildProvId = provId;
    const panel = document.getElementById('stats-panel');
    if (!panel) return;
    panel.style.display = 'flex';
    showStatsTab(tab || 'stats');
  }

  function hideStatsPanel() {
    const panel = document.getElementById('stats-panel');
    if (panel) panel.style.display = 'none';
  }

  function showStatsTab(tab) {
    document.querySelectorAll('#stats-panel .stats-tab').forEach(t => t.classList.remove('active'));
    const idMap = { stats: 'stab-stats', build: 'stab-build2', eco: 'stab-eco2', production: 'stab-prod', army: 'stab-army', deploy: 'stab-deploy' };
    const btn = document.getElementById(idMap[tab] || 'stab-stats');
    if (btn) btn.classList.add('active');
    if (tab === 'stats') {
      renderStatsContent();
    } else if (tab === 'build') {
      renderConstructionTab(_statsBuildProvId);
    } else if (tab === 'eco') {
      renderEconomyTab();
    } else if (tab === 'production') {
      renderProductionTab();
    } else if (tab === 'army') {
      renderArmyTab();
    } else if (tab === 'deploy') {
      renderDeploymentTab();
    }
  }

  function doChangeBuildProv(provId) {
    _statsBuildProvId = provId;
    renderConstructionTab(provId);
  }

  function renderStatsContent() {
    const container = document.getElementById('stats-tab-content');
    if (!container || !Game.state) return;
    const r   = Game.state.resources;
    const eco = Game.state.economy;
    const provinces = Game.state.provinces;
    const date = Game.state.date;
    const months = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];

    const revProvinces = provinces.filter(p => Game.isRevProv ? Game.isRevProv(p) : p.control >= 50);
    const govProvinces = provinces.filter(p => Game.isRevProv ? !Game.isRevProv(p) : p.control < 50);
    const ctrlPct = Math.round(revProvinces.length / provinces.length * 100);

    // Sum deposits by side
    let ri=0,rc=0,rf=0,rg=0, ti=0,tc=0,tf=0,tg=0;
    provinces.forEach(p => {
      const rs = p.resources || {};
      ti += rs.iron||0; tc += rs.coal||0; tf += rs.food||0; tg += rs.goods||0;
      if (Game.isRevProv ? Game.isRevProv(p) : p.control >= 50) { ri += rs.iron||0; rc += rs.coal||0; rf += rs.food||0; rg += rs.goods||0; }
    });

    // Buildings
    let revBldTotal=0, govBldTotal=0;
    provinces.forEach(p => {
      const done = (p.buildings||[]).filter(b=>b.progress>= b.maxProgress).length;
      if (Game.isRevProv ? Game.isRevProv(p) : p.control >= 50) revBldTotal += done; else govBldTotal += done;
    });

    let totalCities=0, revCities=0;
    provinces.forEach(p => {
      (p.cities||[]).forEach(()=>{
        totalCities++;
        if (Game.isRevProv ? Game.isRevProv(p) : p.control >= 50) revCities++;
      });
    });
    const totalPop = provinces.reduce((s,p)=>s+(p.population||0),0);
    const revPop   = revProvinces.reduce((s,p)=>s+(p.population||0),0);

    function statRow(label, revVal, totalVal) {
      return `<tr>
        <td class="st-label">${label}</td>
        <td class="st-rev">🔴 ${revVal}</td>
        <td class="st-total">/ ${totalVal}</td>
      </tr>`;
    }
    function resRow(key, label, val, max) {
      const pct = Math.min(100,(val/max)*100).toFixed(1);
      return `<tr>
        <td class="st-label">${label}</td>
        <td class="st-rev" colspan="2">${Math.round(val)} <span class="st-bar-wrap">
          <span class="st-bar" style="width:${pct}%"></span></span>
          <span class="st-pct">${Math.round(val)}/${max}</span></td>
      </tr>`;
    }
    function ecoRow(label, ecoKey) {
      if (!eco) return '';
      const e = eco[ecoKey];
      const pct = Math.min(100,(e.stock/e.maxStock)*100).toFixed(1);
      const netColor = (e.production - e.consumption) >= 0 ? '#7c4' : '#e74';
      return `<tr>
        <td class="st-label">${label}</td>
        <td class="st-rev" colspan="2">
          <span style="color:${netColor}">${e.stock >= 0 ? '+' : ''}${Math.round(e.stock)}</span>
          &nbsp;<span class="st-bar-wrap"><span class="st-bar" style="width:${pct}%"></span></span>
          &nbsp;<span style="color:#888;font-size:10px">${Math.round(e.production)}/т → ${Math.round(e.consumption)}/т</span>
        </td>
      </tr>`;
    }

    container.innerHTML = `
      <div class="stats-date">📅 ${date.day} ${months[date.month]} ${date.year} — День ${Game.state.daysPassed}</div>

      <div class="stats-section-title">⚔ РЕСУРСЫ РЕВОЛЮЦИИ</div>
      <table class="stats-table">
        ${resRow('stability',     '⚖ Стабильность',    r.stability,     100)}
        <tr>
          <td class="st-label">⚔ Армия</td>
          <td class="st-rev" colspan="2">
            ${(Math.round(r.military * 3000)).toLocaleString('ru-RU')} чел.
            <span style="color:#888;font-size:10px;margin-left:4px">(${Math.round(r.military)} ед.)</span>
          </td>
        </tr>
        <tr><td class="st-label">💰 Казна</td><td class="st-rev" colspan="2">${Game.getTreasuryLabel ? Game.getTreasuryLabel(r.treasury) : Math.round(r.treasury)}</td></tr>
        ${resRow('international', '🌍 Межд. поддержка', r.international, 100)}
        <tr>
          <td class="st-label">🔫 Оснащённость</td>
          <td class="st-rev" colspan="2">
            <span style="color:${(Game.state.armyEquipment||0)<30?'#e74':'#7c4'}">${Math.round(Game.state.armyEquipment||0)}%</span>
            <span class="st-bar-wrap"><span class="st-bar" style="width:${Math.round(Game.state.armyEquipment||0)}%"></span></span>
          </td>
        </tr>
        <tr>
          <td class="st-label">⭐ Качество армии</td>
          <td class="st-rev" colspan="2">
            <span style="color:${(Game.state.armyQuality||0)<20?'#e74':'#7c4'}">${Math.round(Game.state.armyQuality||0)}%</span>
            <span class="st-bar-wrap"><span class="st-bar" style="width:${Math.round(Game.state.armyQuality||0)}%"></span></span>
          </td>
        </tr>
      </table>

      <div class="stats-section-title">📦 ЭКОНОМИКА (запас / поток)</div>
      <table class="stats-table">
        ${ecoRow('⚒ Железо',         'iron')}
        ${ecoRow('🪨 Уголь',          'coal')}
        ${ecoRow('🌾 Продовольствие', 'food')}
        ${ecoRow('📦 ТНП',            'goods')}
      </table>

      <div class="stats-section-title">🗺 ТЕРРИТОРИЯ</div>
      <table class="stats-table">
        <tr><td class="st-label">Провинции</td><td class="st-rev">🔴 ${revProvinces.length}</td><td class="st-total">/ ${provinces.length} (${ctrlPct}%)</td></tr>
        <tr><td class="st-label">Провинции режима</td><td class="st-rev" style="color:#4090d0">🔵 ${govProvinces.length}</td><td class="st-total">/ ${provinces.length}</td></tr>
        ${statRow('Города', revCities, totalCities)}
        ${statRow('Население', revPop+'k', totalPop+'k')}
        ${statRow('Постройки', revBldTotal, revBldTotal+govBldTotal)}
      </table>

      <div class="stats-section-title">🏭 ПРИРОДНЫЕ РЕСУРСЫ (провинций в руках революции)</div>
      <table class="stats-table">
        ${statRow('⚒ Железо',         ri, ti)}
        ${statRow('🪨 Уголь',          rc, tc)}
        ${statRow('🌾 Продовольствие', rf, tf)}
        ${statRow('📦 ТНП',            rg, tg)}
      </table>

      <div class="stats-section-title">🪖 МОБИЛИЗАЦИЯ И ЛОГИСТИКА АРМИИ</div>
      <table class="stats-table">
        <tr>
          <td class="st-label">Закон о мобилизации</td>
          <td class="st-rev" colspan="2">
            ${ (() => {
              const law = Game.state.mobilizationLaw || 'partial';
              const labels = { volunteer: '🟡 Добровольная', partial: '🟠 Частичная', general: '🔴 Всеобщая' };
              return `<span style="color:#d4a017">${labels[law]}</span>
                <span style="margin-left:6px">
                  <button style="font-size:9px;padding:1px 5px;background:rgba(212,160,23,0.12);border:1px solid rgba(212,160,23,0.35);color:#d4a017;cursor:pointer;border-radius:2px"
                    onclick="Game.setMobilizationLaw('volunteer')">Добров.</button>
                  <button style="font-size:9px;padding:1px 5px;background:rgba(212,160,23,0.12);border:1px solid rgba(212,160,23,0.35);color:#d4a017;cursor:pointer;border-radius:2px"
                    onclick="Game.setMobilizationLaw('partial')">Частичная</button>
                  <button style="font-size:9px;padding:1px 5px;background:rgba(212,160,23,0.12);border:1px solid rgba(212,160,23,0.35);color:#d4a017;cursor:pointer;border-radius:2px"
                    onclick="Game.setMobilizationLaw('general')">Всеобщая</button>
                </span>`;
            })() }
          </td>
        </tr>
        <tr>
          <td class="st-label">Мобилизовано бойцов</td>
          <td class="st-rev" colspan="2">
            ${Math.round(r.military)} / ${Game.state.manpower || 0}
            <span style="font-size:10px;color:#666;margin-left:4px">(макс. по закону)</span>
          </td>
        </tr>
        <tr>
          <td class="st-label">Нормы мобилизации</td>
          <td class="st-rev" colspan="2" style="color:#888;font-size:10px">
            Добров.: 15% нас. · Частичная: 30% · Всеобщая: 55%
          </td>
        </tr>
      </table>

      <div class="stats-section-title">🏆 ПРОГРЕСС</div>
      <table class="stats-table">
        <tr><td class="st-label">Скорость</td><td class="st-rev" colspan="2">${['ПАУЗА','МЕДЛЕННО','СРЕДНЕ','БЫСТРО','⚡'][Game.state.speed]}</td></tr>
        <tr><td class="st-label">Дней прошло</td><td class="st-rev" colspan="2">${Game.state.daysPassed}</td></tr>
        <tr><td class="st-label">Сложность</td><td class="st-rev" colspan="2">${Game.state.difficulty}</td></tr>
      </table>
    `;
  }

  // =====================================================================
  // ECONOMY BAR UPDATE
  // =====================================================================
  function updateEconomyDisplay(eco) {
    if (!eco) return;
    ['iron','coal','food','goods'].forEach(key => {
      const e = eco[key];
      const cached = _els.eco[key];
      if (cached) {
        if (cached.val) cached.val.textContent = Math.floor(e.stock);
        if (cached.bar) cached.bar.style.width = Math.min(100, (e.stock / e.maxStock) * 100) + '%';
      } else {
        // Fallback if cache not populated yet
        const valEl = document.getElementById('val-eco-' + key);
        const barEl = document.getElementById('bar-eco-' + key);
        if (valEl) valEl.textContent = Math.floor(e.stock);
        if (barEl) barEl.style.width = Math.min(100, (e.stock / e.maxStock) * 100) + '%';
      }
    });
  }

  // =====================================================================
  // STATE PANEL — merged into stats-panel; kept for backward compatibility
  // =====================================================================
  function showStatePanel(provId) {
    _statsBuildProvId = provId || null;
    showStatsPanel('build', provId);
  }

  function hideStatePanel() {
    hideStatsPanel();
  }

  // Legacy alias — routes to the unified tab switcher
  function showStateTab(tab) {
    showStatsTab(tab);
  }

  function renderConstructionTab(selectedProvId) {
    const content = document.getElementById('stats-tab-content');
    if (!content || !Game.state) return;

    const provinces = Game.state.provinces.filter(p => Game.isRevProv ? Game.isRevProv(p) : p.control >= 50);
    if (!provinces.length) {
      content.innerHTML = '<div style="color:#888;padding:16px">Нет провинций под контролем революции</div>';
      return;
    }

    const selProv = selectedProvId
      ? provinces.find(p => p.id === selectedProvId) || provinces[0]
      : provinces[0];

    const provOpts = provinces.map(p =>
      `<option value="${p.id}" ${p.id === selProv.id ? 'selected' : ''}>${p.name}</option>`
    ).join('');

    const BT = Game.BUILDING_TYPES;
    const treasury = Game.state.resources.treasury;
    const tlabel = Game.getTreasuryLabel ? Game.getTreasuryLabel(treasury) : Math.round(treasury);

    const totalBuilt = (selProv.buildings || []).length;
    const MAX_BUILDINGS = 12;

    const cards = Object.entries(BT).map(([type, bt]) => {
      const existing = (selProv.buildings || []).filter(b => b.type === type && b.progress >= b.maxProgress).length;
      const inQueue  = (selProv.buildings || []).filter(b => b.type === type && b.progress < b.maxProgress).length;
      const canBuild = treasury >= bt.cost.treasury && totalBuilt < MAX_BUILDINGS;
      const disabled = !canBuild ? 'bld-card-disabled' : '';
      return `<div class="bld-card ${disabled}">
        <div class="bld-card-top">
          <span class="bld-card-emoji">${bt.emoji}</span>
          <div class="bld-card-name">${bt.name}${existing ? ` ×${existing}` : ''}</div>
        </div>
        <div class="bld-card-meta">💰 ${bt.cost.treasury} · ⏱ ${bt.buildTime}т${inQueue ? ` · 🔨 ${inQueue}` : ''}</div>
        <button class="bld-card-btn" ${canBuild ? '' : 'disabled'}
          onclick="UI.doStartConstruction('${selProv.id}','${type}',null)">
          Построить
        </button>
      </div>`;
    }).join('');

    // In-progress queue
    const queue = (selProv.buildings || []).filter(b => b.progress < b.maxProgress);
    const queueHtml = queue.length ? queue.map(b => {
      const bt = BT[b.type] || {};
      const pct = Math.round((b.progress / b.maxProgress) * 100);
      return `<div class="bld-queue-item">
        ${bt.emoji || '🔨'} ${bt.name || b.type} — ${pct}%
        <div class="pi-queue-bar"><div class="pi-queue-fill" style="width:${pct}%"></div></div>
      </div>`;
    }).join('') : '<div style="color:#666;font-size:11px;padding:4px 0">очередь пуста</div>';

    content.innerHTML = `
      <div class="bld-prov-bar">
        <select class="bld-prov-sel" onchange="UI.doChangeBuildProv(this.value)">${provOpts}</select>
        <span class="bld-treasury">💰 ${tlabel}</span>
        <span class="bld-slots" style="font-size:10px;color:${totalBuilt>=MAX_BUILDINGS?'#e74':'#666'}">${totalBuilt}/${MAX_BUILDINGS} построек</span>
      </div>
      <div class="bld-cards">${cards}</div>
      <div class="bld-queue-title">🔨 Строится</div>
      <div class="bld-queue-list">${queueHtml}</div>
    `;
  }

  function doStartConstruction(provId, type, mode) {
    const BT = Game.BUILDING_TYPES;
    const resolvedMode = mode || (BT[type] ? Object.keys(BT[type].modes)[0] : null);
    const result = Game.startConstruction(provId, type, resolvedMode);
    if (result && result.error) {
      showToast(result.error, 'bad');
    } else {
      showToast(`Начато строительство: ${BT[type]?.name || type}`, 'good');
    }
    renderConstructionTab(provId);
  }

  function cycleBuildingMode(provId, buildingId) {
    if (!Game.state) return;
    const prov = Game.state.provinces.find(p => p.id === provId);
    if (!prov) return;
    const bld = (prov.buildings || []).find(b => b.id === buildingId);
    if (!bld) return;
    const bt = Game.BUILDING_TYPES[bld.type];
    if (!bt) return;
    const modes = Object.keys(bt.modes);
    const idx = modes.indexOf(bld.mode);
    const newMode = modes[(idx + 1) % modes.length];
    Game.setBuildingMode(provId, buildingId, newMode);
    showProvincePanel(provId);
  }

  function renderProductionTab() {
    const content = document.getElementById('stats-tab-content');
    if (!content || !Game.state) return;

    const MP     = Game.MILITARY_PRODUCTS;
    const BT     = Game.BUILDING_TYPES;
    const stocks = Game.equipmentStocks;
    if (!MP || !BT) {
      content.innerHTML = '<div style="color:#888;padding:16px">Данные производства недоступны</div>';
      return;
    }

    // ── Division status from MilitarySystem ──────────────────────────────────
    let divTotal = 0, divFull = 0, divLow = 0, divAvgEq = 0;
    if (typeof MilitarySystem !== 'undefined') {
      const revUnits = Object.values(MilitarySystem.units).filter(u => u.side === 'revolution' && u.health > 0);
      divTotal = revUnits.length;
      divFull  = revUnits.filter(u => u.equipment >= 90).length;
      divLow   = revUnits.filter(u => u.equipment < 50).length;
      divAvgEq = divTotal > 0 ? Math.round(revUnits.reduce((s, u) => s + u.equipment, 0) / divTotal) : 0;
    }

    // ── Equipment stockpile section ──────────────────────────────────────────
    // Map MILITARY_PRODUCTS to stock keys (artillery → heavy)
    const stockKeyMap = { rifles: 'rifles', ammo: 'ammo', uniforms: 'uniforms', artillery: 'heavy' };

    // All completed factories / workshops owned by revolution
    const revProvs = Game.state.provinces.filter(p => Game.isRevProv ? Game.isRevProv(p) : p.control >= 50);
    const allBuildings = [];
    revProvs.forEach(prov => {
      (prov.buildings || []).forEach(bld => {
        if (bld.progress < bld.maxProgress) return;
        if (bld.side !== 'revolution') return;
        const bt = BT[bld.type];
        if (!bt) return;
        const modes = Object.keys(bt.modes);
        if (!modes.includes('weapons') && !modes.includes('goods')) return;
        allBuildings.push({ prov, bld, bt });
      });
    });

    // Compute production rates per product type (×8 = stock units per tick)
    const prodRates = {};    // product key → stock units/tick
    const factoryCounts = {}; // product key → factory count
    let weaponsFactories = 0, goodsFactories = 0;
    allBuildings.forEach(({ bld, bt }) => {
      if (bld.mode === 'weapons') {
        weaponsFactories++;
        const prod = bld.militaryProduct || 'rifles';
        const mp   = MP[prod];
        if (mp) {
          const rate = (bld.type === 'factory') ? mp.militaryPerTick : mp.militaryPerTick * 0.5;
          prodRates[prod]    = (prodRates[prod]    || 0) + rate * 8;
          factoryCounts[prod] = (factoryCounts[prod] || 0) + 1;
        }
      } else {
        goodsFactories++;
      }
    });

    // ── Stockpile bars HTML ──────────────────────────────────────────────────
    const stockOrder = ['rifles', 'ammo', 'uniforms', 'heavy'];
    const stockLabels = {
      rifles:   { label: 'Винтовки',          emoji: '🔫', color: '#e05252' },
      ammo:     { label: 'Боеприпасы',        emoji: '📦', color: '#d4a017' },
      uniforms: { label: 'Снаряжение',        emoji: '🪖', color: '#5a9fd4' },
      heavy:    { label: 'Тяжёлое вооруж.', emoji: '💣', color: '#888' }
    };
    // Reverse map: stock key → MP product key (for rate lookup)
    const stockToMpKey = { rifles: 'rifles', ammo: 'ammo', uniforms: 'uniforms', heavy: 'artillery' };

    let stockHtml = '';
    if (stocks) {
      stockHtml = stockOrder.map(sk => {
        const entry = stocks[sk];
        if (!entry) return '';
        const meta  = stockLabels[sk];
        const pct   = Math.min(100, (entry.amount / entry.max) * 100);
        const mpKey = stockToMpKey[sk];
        const rate  = prodRates[mpKey] || 0;
        const rateStr = rate > 0
          ? `<span style="color:#7c4">+${rate.toFixed(1)}/т</span>`
          : `<span style="color:#666">нет произв.</span>`;
        const barCol = pct < 20 ? '#e04' : pct < 50 ? '#d4a017' : meta.color;
        const fcCount = factoryCounts[mpKey] || 0;
        const fcLabel = fcCount > 0 ? `${fcCount} зав.` : '';
        return `<div class="eq-stock-row">
          <span class="eq-stock-icon">${meta.emoji}</span>
          <div class="eq-stock-body">
            <div class="eq-stock-top">
              <span class="eq-stock-label">${meta.label}</span>
              <span class="eq-stock-nums">${Math.floor(entry.amount)} / ${entry.max}</span>
            </div>
            <div class="eq-stock-bar-bg">
              <div class="eq-stock-bar-fill" style="width:${pct.toFixed(1)}%;background:${barCol}"></div>
            </div>
          </div>
          <div class="eq-stock-meta">
            ${rateStr}
            ${fcLabel ? `<span style="color:#555;font-size:9px">${fcLabel}</span>` : ''}
          </div>
        </div>`;
      }).join('');
    }

    // ── Division equipment status HTML ───────────────────────────────────────
    const divColor = divAvgEq < 30 ? '#e74' : divAvgEq < 65 ? '#d4a017' : '#7c4';
    const divStatusHtml = divTotal > 0 ? `
      <div class="eq-div-status">
        <span class="eq-div-icon">🪖</span>
        <div class="eq-div-body">
          <div class="eq-div-top">
            <span class="eq-div-label">Оснащённость дивизий</span>
            <span style="color:${divColor};font-weight:bold">${divAvgEq}%</span>
          </div>
          <div class="eq-div-detail">
            <span style="color:#7c4">✔ ${divFull} полн.осн.</span>
            <span style="color:#888">·</span>
            <span style="color:#d4a017">${divTotal - divFull - divLow} частичн.</span>
            <span style="color:#888">·</span>
            <span style="color:#e74">✘ ${divLow} недосн.</span>
            <span style="color:#555;float:right">${divTotal} дивизий</span>
          </div>
        </div>
      </div>` : '';

    // ── Factory allocation summary ────────────────────────────────────────────
    const totalBld = allBuildings.length;
    const allocLine = totalBld > 0
      ? `<div class="prod-alloc-line">
          <span>Всего зданий: <b style="color:#ccc">${totalBld}</b></span>
          <span>⚔ Оружие: <b style="color:#e05252">${weaponsFactories}</b></span>
          <span>📦 ТНП: <b style="color:#5a9fd4">${goodsFactories}</b></span>
        </div>`
      : '';

    if (!allBuildings.length) {
      content.innerHTML = `
        <div class="prod-header">🏭 Производство и оснащение</div>
        ${stocks ? `<div style="margin-bottom:8px">${stockHtml}</div>` : ''}
        ${divStatusHtml}
        <div class="prod-info-box">
          <div style="font-size:22px;margin-bottom:8px">🏭</div>
          <div>Нет готовых производственных зданий</div>
          <div style="color:#888;font-size:11px;margin-top:4px">Постройте заводы или фабрики</div>
        </div>`;
      return;
    }

    // ── Factory rows ─────────────────────────────────────────────────────────
    const rowsHtml = allBuildings.map(({ prov, bld, bt }) => {
      const currentMode = bld.mode;
      const modes = Object.keys(bt.modes);

      const modeOpts = modes.map(m => {
        const label = m === 'goods' ? '📦 ТНП' : m === 'weapons' ? '⚔ Оружие' : m;
        return `<option value="${m}" ${m === currentMode ? 'selected' : ''}>${label}</option>`;
      }).join('');

      let weaponsSelectHtml = '';
      if (currentMode === 'weapons') {
        const current = bld.militaryProduct || 'rifles';
        const opts = Object.entries(MP)
          .map(([k, mp]) => `<option value="${k}" ${k === current ? 'selected' : ''}>${mp.emoji} ${mp.name}</option>`)
          .join('');
        weaponsSelectHtml = `<select class="prod-select" style="margin-top:3px"
          onchange="UI.setProductionAssignment('${prov.id}','${bld.id}',this.value)">${opts}</select>`;
      }

      let prodInfo = '';
      if (currentMode === 'weapons') {
        const curMp = MP[bld.militaryProduct || 'rifles'];
        const rate = curMp ? ((bld.type === 'factory') ? curMp.militaryPerTick : curMp.militaryPerTick * 0.5) : 0;
        const skLabel = stockLabels[stockKeyMap[bld.militaryProduct || 'rifles'] || 'rifles'];
        prodInfo = `${skLabel ? skLabel.emoji : ''} +${(rate * 8).toFixed(1)}/т`;
      } else if (currentMode === 'goods') {
        const md = bt.modes['goods'];
        prodInfo = md && md.prod ? `📦 +${md.prod.goods || 0} ТНП/т` : '';
      }

      return `<div class="prod-row">
        <span class="prod-bld-icon">${bt.emoji}</span>
        <div class="prod-row-info">
          <div class="prod-bld-name">${bt.name}</div>
          <div class="prod-prov-name">${prov.name} · <span style="color:#aaa">${prodInfo}</span></div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">
          <select class="prod-select"
            onchange="UI.setFactoryMode('${prov.id}','${bld.id}',this.value)">${modeOpts}</select>
          ${weaponsSelectHtml}
        </div>
      </div>`;
    }).join('');

    content.innerHTML = `
      <div class="prod-header">🏭 Производство и оснащение</div>
      ${stocks ? `<div class="eq-stocks-section">${stockHtml}</div>` : ''}
      ${divStatusHtml}
      ${allocLine}
      <div class="prod-section-title">ЗАВОДЫ</div>
      <div class="prod-list">${rowsHtml}</div>
    `;
  }

  function setFactoryMode(provId, buildingId, mode) {
    Game.setBuildingMode(provId, buildingId, mode);
    renderProductionTab();
  }

  function setProductionAssignment(provId, buildingId, product) {
    Game.setBuildingMilitaryProduct(provId, buildingId, product);
    renderProductionTab();
  }

  // =====================================================================
  // ARMY TAB
  // =====================================================================
  function renderArmyTab() {
    const content = document.getElementById('stats-tab-content');
    if (!content || !Game.state) return;
    const s  = Game.state;
    const r  = s.resources;
    const eq = Math.round(s.armyEquipment ?? 50);
    const ql = Math.round(s.armyQuality  ?? 40);
    const milReal = Math.round((r.military || 0) * 3000);
    const milDisp = milReal >= 1000000 ? (milReal/1000000).toFixed(2)+'M'
                  : milReal >= 1000    ? Math.round(milReal/1000)+'K' : String(milReal);

    // Generals
    const GP = Game.getGeneralsPool ? Game.getGeneralsPool() : [];
    const appointed = s.generals || [];
    const genRows = GP.map(g => {
      const isAppointed = appointed.includes(g.id);
      const bonusText = Object.entries(g.bonus)
        .map(([k,v]) => {
          if (k === 'attackBonus')  return `⚔+${(v*100).toFixed(0)}%`;
          if (k === 'defenseBonus') return `🛡${v>0?'+':''}${(v*100).toFixed(0)}%`;
          if (k === 'equipmentBonus') return `🔫+${v}`;
          if (k === 'qualityBonus')   return `⭐+${v}`;
          return '';
        }).filter(Boolean).join(' ');

      return `<div class="army-gen-row ${isAppointed ? 'gen-appointed' : ''}">
        <span class="army-gen-emoji">${g.emoji}</span>
        <div class="army-gen-info">
          <div class="army-gen-name">${g.name}</div>
          <div class="army-gen-spec">${g.specialty} · ${bonusText}</div>
          <div class="army-gen-desc" style="font-size:10px;color:#556">${g.desc}</div>
        </div>
        <div class="army-gen-act">
          ${isAppointed
            ? `<button class="army-btn army-btn-dismiss" onclick="UI.dismissGeneral('${g.id}')">Снять</button>`
            : `<button class="army-btn army-btn-appoint" ${appointed.length>=3?'disabled':''} onclick="UI.appointGeneral('${g.id}')">
                Назначить <span style="color:#d4a017">${g.cost}💰</span>
              </button>`
          }
        </div>
      </div>`;
    }).join('');

    // Military Laws
    const lawLabels   = { volunteer:'🟡 Добровольная', partial:'🟠 Частичная', general:'🔴 Всеобщая' };
    const docLabels   = { guerrilla:'🌿 Партизанская', regular:'⚔ Регулярная', shock:'⚡ Ударная' };
    const econLabels  = { peacetime:'☮ Мирное время', war:'🏭 Военная экономика', total:'🔥 Тотальная война' };
    const curLaw   = s.mobilizationLaw  || 'partial';
    const curDoc   = s.militaryDoctrine || 'regular';
    const curEcon  = s.warEconomy       || 'peacetime';

    function lawBtn(val, cur, fn, label) {
      return `<button class="army-law-btn ${cur===val?'army-law-active':''}" onclick="${fn}('${val}')">${label}</button>`;
    }

    // Logistics
    const eqColor  = eq  < 30 ? '#e74' : eq  < 60 ? '#d4a017' : '#7c4';
    const qlColor  = ql  < 20 ? '#e74' : ql  < 40 ? '#d4a017' : '#7c4';

    content.innerHTML = `
      <div class="army-section-title">🎖 КОМАНДУЮЩИЕ (макс. 3 / ${GP.length})</div>
      <div class="army-gen-list">${genRows}</div>

      <div class="army-section-title">📋 ВОЕННЫЕ ЗАКОНЫ</div>
      <div class="army-laws-group">
        <div class="army-law-label">🪖 Мобилизация:</div>
        <div class="army-law-btns">
          ${lawBtn('volunteer', curLaw, 'Game.setMobilizationLaw', '🟡 Добровольная')}
          ${lawBtn('partial',   curLaw, 'Game.setMobilizationLaw', '🟠 Частичная')}
          ${lawBtn('general',   curLaw, 'Game.setMobilizationLaw', '🔴 Всеобщая')}
        </div>
        <div style="font-size:10px;color:#556;padding:2px 0 6px">
          Добров.: 15% нас. · Частичная: 30% · Всеобщая: 55% (−стабильность)
        </div>
        <div class="army-law-label">⚔ Боевая доктрина:</div>
        <div class="army-law-btns">
          ${lawBtn('guerrilla', curDoc, 'Game.setMilitaryDoctrine', '🌿 Партизанская')}
          ${lawBtn('regular',   curDoc, 'Game.setMilitaryDoctrine', '⚔ Регулярная')}
          ${lawBtn('shock',     curDoc, 'Game.setMilitaryDoctrine', '⚡ Ударная')}
        </div>
        <div style="font-size:10px;color:#556;padding:2px 0 6px">
          Партизанская: +10% атака / -10% защита · Регулярная: баланс · Ударная: +20% атака / -15% защита
        </div>
        <div class="army-law-label">🏭 Военная экономика:</div>
        <div class="army-law-btns">
          ${lawBtn('peacetime', curEcon, 'Game.setWarEconomy', '☮ Мирное')}
          ${lawBtn('war',       curEcon, 'Game.setWarEconomy', '🏭 Военная')}
          ${lawBtn('total',     curEcon, 'Game.setWarEconomy', '🔥 Тотальная')}
        </div>
        <div style="font-size:10px;color:#556;padding:2px 0 6px">
          Военная: +5% оснащённость/тик · Тотальная: +12% осн., −качество, −стабильность
        </div>
      </div>

      <div class="army-section-title">🪖 МОБИЛИЗАЦИЯ</div>
      <table class="stats-table" style="margin-bottom:8px">
        <tr><td class="st-label">Действ. закон</td>
          <td class="st-rev" colspan="2" style="color:#d4a017">${lawLabels[curLaw]}</td></tr>
        <tr><td class="st-label">Армия</td>
          <td class="st-rev" colspan="2">${milDisp} чел.</td></tr>
        <tr><td class="st-label">Макс. мобилизация</td>
          <td class="st-rev" colspan="2">${((s.manpower||0)*3000).toLocaleString('ru-RU')} чел.</td></tr>
      </table>

      <div class="army-section-title">🔫 ЛОГИСТИКА И БОЕСПОСОБНОСТЬ</div>
      <table class="stats-table" style="margin-bottom:8px">
        <tr>
          <td class="st-label">Оснащённость</td>
          <td class="st-rev" colspan="2">
            <span style="color:${eqColor};font-size:13px;font-weight:bold">${eq}%</span>
            <span class="st-bar-wrap" style="width:80px"><span class="st-bar" style="width:${eq}%;background:${eqColor}"></span></span>
          </td>
        </tr>
        <tr>
          <td class="st-label">Качество войск</td>
          <td class="st-rev" colspan="2">
            <span style="color:${qlColor};font-size:13px;font-weight:bold">${ql}%</span>
            <span class="st-bar-wrap" style="width:80px"><span class="st-bar" style="width:${ql}%;background:${qlColor}"></span></span>
          </td>
        </tr>
        <tr>
          <td class="st-label">Доктрина</td>
          <td class="st-rev" colspan="2" style="color:#d4a017">${docLabels[curDoc]}</td>
        </tr>
        <tr>
          <td class="st-label">Экономика</td>
          <td class="st-rev" colspan="2" style="color:#d4a017">${econLabels[curEcon]}</td>
        </tr>
      </table>
      <div style="display:flex;gap:6px;margin-top:4px">
        <button class="army-btn army-btn-action" onclick="UI.doReequipArmy()">🔫 Переоснастить армию</button>
        <button class="army-btn army-btn-action" onclick="UI.doTrainArmy()">📋 Боевая подготовка <span style="color:#d4a017">-1💰</span></button>
      </div>
    `;
  }

  function doReequipArmy() {
    Game.reequipArmy();
    renderArmyTab();
  }
  function doTrainArmy() {
    Game.trainArmy();
    renderArmyTab();
  }
  function appointGeneral(id) {
    Game.appointGeneral(id);
    renderArmyTab();
  }
  function dismissGeneral(id) {
    Game.dismissGeneral(id);
    renderArmyTab();
  }

  // =====================================================================
  // DEPLOYMENT TAB — create infantry / artillery units
  // =====================================================================
  function renderDeploymentTab() {
    const content = document.getElementById('stats-tab-content');
    if (!content || !Game.state) return;
    if (typeof MilitarySystem === 'undefined') {
      content.innerHTML = '<div style="padding:16px;color:#888">Военная система не загружена</div>';
      return;
    }

    const s  = Game.state;
    const revProvs = s.provinces.filter(p => Game.isRevProv ? Game.isRevProv(p) : p.control >= 50);

    // Build city list from revolution provinces
    const cities = [];
    revProvs.forEach(prov => {
      (prov.cities || []).forEach(city => {
        cities.push({ city, prov });
      });
    });

    const cityOpts = cities.map(({ city, prov }) =>
      `<option value="${city.id}" data-x="${city.x}" data-y="${city.y}">${city.name} (${prov.name})</option>`
    ).join('');

    const UT = MilitarySystem.UNIT_TYPES;
    const unitCount  = Object.values(MilitarySystem.units).filter(u => u.side === 'revolution').length;
    const govCount   = Object.values(MilitarySystem.units).filter(u => u.side === 'government').length;
    const treasury   = Math.round(s.resources.treasury * 10) / 10;
    const militaryRaw = Math.round(s.resources.military || 0);

    // Army list
    const armies = Object.values(MilitarySystem.armies).filter(a => a.side === 'revolution');
    const armyHTML = armies.length ? armies.map(army => {
      const units = army.unitIds.map(id => MilitarySystem.units[id]).filter(Boolean);
      const genDef = army.generalId && Game.getGeneralsPool
        ? Game.getGeneralsPool().find(g => g.id === army.generalId) : null;
      const unitsInfo = units.map(u =>
        `<span class="dep-unit-chip dep-${u.type}">${UT[u.type].emoji}</span>`
      ).join('');
      return `<div class="dep-army-row">
        <div class="dep-army-name">${army.name}</div>
        <div class="dep-army-units">${unitsInfo || '<span style="color:#444">пусто</span>'}</div>
        <div class="dep-army-meta">
          ${genDef ? `<span class="dep-gen-badge">${genDef.emoji} ${genDef.name}</span>` : ''}
          <label class="dep-auto-label">
            <input type="checkbox" ${army.autoControl ? 'checked' : ''}
              onchange="MilitarySystem.setArmyAutoControl('${army.id}', this.checked)">
            Авто
          </label>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">
          ${Game.getGeneralsPool ? Game.getGeneralsPool().filter(g => !army.generalId || g.id === army.generalId).slice(0,4).map(g =>
            `<button class="dep-mini-btn ${army.generalId === g.id ? 'dep-mini-active' : ''}"
              onclick="MilitarySystem.setArmyGeneral('${army.id}','${g.id}')"
              title="${g.desc}">${g.emoji} ${g.name}</button>`
          ).join('') : ''}
        </div>
      </div>`;
    }).join('') : '<div style="color:#444;font-size:11px;padding:4px 0">Нет армий — выделите подразделения и нажмите «Создать армию»</div>';

    content.innerHTML = `
      <div class="dep-header">🗺 Развёртывание армии</div>
      <div class="dep-stats">
        <span>💰 Казна: ${treasury}</span>
        <span>⚔ Армия: ${militaryRaw} ед.</span>
        <span>🔴 Наши части: ${unitCount}</span>
        <span>🔵 Части врага: ${govCount}</span>
      </div>

      <div class="dep-section-title">➕ Развернуть подразделение</div>
      <div class="dep-form">
        <div class="dep-type-row">
          <div class="dep-type-card" id="dep-type-infantry" onclick="UI._depSelectType('infantry')">
            <div class="dep-type-emoji">${UT.infantry.emoji}</div>
            <div class="dep-type-name">${UT.infantry.name}</div>
            <div class="dep-type-stats">HP: 500 · Скор: ${UT.infantry.speed}</div>
            <div class="dep-type-cost">💰 1 · ⚔ 30 ед. армии</div>
          </div>
          <div class="dep-type-card" id="dep-type-artillery" onclick="UI._depSelectType('artillery')">
            <div class="dep-type-emoji">${UT.artillery.emoji}</div>
            <div class="dep-type-name">${UT.artillery.name}</div>
            <div class="dep-type-stats">HP: 300 · Скор: ${UT.artillery.speed}</div>
            <div class="dep-type-cost">💰 2 · ⚔ 30 ед. армии</div>
          </div>
        </div>
        <div style="margin-top:8px">
          <label class="dep-label">📍 Город размещения:</label>
          <select id="dep-city-sel" class="dep-select">
            ${cityOpts || '<option value="">— нет городов —</option>'}
          </select>
        </div>
        <div style="margin-top:6px">
          <label class="dep-label">Количество:</label>
          <input type="number" id="dep-count" class="dep-input" value="1" min="1" max="10">
        </div>
        <button class="dep-deploy-btn" onclick="UI._depDeploy()">
          🚀 Развернуть
        </button>
      </div>

      <div class="dep-section-title">🪖 Армейские группы</div>
      <div class="dep-armies">${armyHTML}</div>

      <div class="dep-section-title">📋 Подразделения на карте</div>
      <div class="dep-unit-list" id="dep-unit-list">
        ${Object.values(MilitarySystem.units).filter(u => u.side === 'revolution').map(u => {
          const hpPct = Math.round(u.health / u.maxHealth * 100);
          const stateColor = { idle: '#666', moving: '#4caf50', fighting: '#f44336', retreating: '#ff9800' }[u.state] || '#666';
          return `<div class="dep-unit-row">
            <span class="dep-unit-emoji">${UT[u.type].emoji}</span>
            <div class="dep-unit-info">
              <div>${UT[u.type].name} · <span style="color:${stateColor}">${u.state}</span></div>
              <div style="font-size:9px;color:#666">HP ${hpPct}% · Ос ${Math.round(u.equipment)}% · Бр ${Math.round(u.armor)}% · Дух ${Math.round(u.morale)} · Оп ${Math.round(u.experience)}</div>
            </div>
          </div>`;
        }).join('') || '<div style="color:#444;font-size:11px">Нет подразделений</div>'}
      </div>
    `;

    // Restore type selection highlight
    if (_UI_depType) {
      const el = document.getElementById('dep-type-' + _UI_depType);
      if (el) el.classList.add('dep-type-selected');
    }
  }

  let _UI_depType = 'infantry';

  function _depSelectType(type) {
    _UI_depType = type;
    document.querySelectorAll('.dep-type-card').forEach(el => el.classList.remove('dep-type-selected'));
    const el = document.getElementById('dep-type-' + type);
    if (el) el.classList.add('dep-type-selected');
  }

  function _depDeploy() {
    if (typeof MilitarySystem === 'undefined') return;
    const cityEl = document.getElementById('dep-city-sel');
    const countEl = document.getElementById('dep-count');
    if (!cityEl || !cityEl.value) { showToast('Выберите город!', 'bad'); return; }

    const selectedOpt = cityEl.options[cityEl.selectedIndex];
    const x = parseFloat(selectedOpt.getAttribute('data-x'));
    const y = parseFloat(selectedOpt.getAttribute('data-y'));
    const count = Math.max(1, Math.min(10, parseInt(countEl?.value) || 1));

    let deployed = 0;
    for (let i = 0; i < count; i++) {
      const spread = count > 1;
      const angle  = spread ? (i / count) * Math.PI * 2 : 0;
      const radius = spread ? 22 : 0;
      const result = MilitarySystem.deployUnit(_UI_depType,
        x + Math.cos(angle) * radius,
        y + Math.sin(angle) * radius
      );
      if (result && result.error) { showToast(result.error, 'bad'); break; }
      if (result) deployed++;
    }
    if (deployed) {
      showToast(`Развёрнуто ${deployed}× ${MilitarySystem.UNIT_TYPES[_UI_depType].emoji}`, 'good');
      renderDeploymentTab();
    }
  }

  // =====================================================================
  // MILITARY BAR — bottom controls for selected units
  // =====================================================================
  function updateMilitaryBar() {
    const bar = document.getElementById('military-bar');
    if (!bar || typeof MilitarySystem === 'undefined') return;

    const info = MilitarySystem.getSelInfo();

    if (!info) {
      // Nothing selected: show map mode hint
      bar.innerHTML = `
        <div class="mil-bar-hint">
          Выделите подразделения курсором на карте · Прокрутка — приближение карты · ПКМ + перетащить — панорама
          <span class="mil-mode-badge ${MapRenderer.isMilMode ? (MapRenderer.isMilMode() ? 'mil-mode-on' : '') : ''}">
            ${(typeof MapRenderer !== 'undefined' && MapRenderer.isMilMode && MapRenderer.isMilMode()) ? '🗺 Военная карта' : '🗺 Политическая карта'}
          </span>
        </div>`;
      return;
    }

    const hpColor = info.avgHealth > 55 ? '#4caf50' : info.avgHealth > 28 ? '#ff9800' : '#f44336';
    const armoryColor = info.avgArmor > 50 ? '#4caf50' : info.avgArmor > 20 ? '#ff9800' : '#f44336';

    bar.innerHTML = `
      <div class="mil-bar-left">
        <div class="mil-sel-info">
          <span class="mil-sel-count">${info.count} ед.</span>
          <div class="mil-stat-row">
            <span class="mil-stat-lbl">HP</span>
            <div class="mil-stat-bar"><div class="mil-stat-fill" style="width:${info.avgHealth.toFixed(0)}%;background:${hpColor}"></div></div>
            <span class="mil-stat-val">${info.avgHealth.toFixed(0)}%</span>
          </div>
          <div class="mil-stat-row">
            <span class="mil-stat-lbl">Ос</span>
            <div class="mil-stat-bar"><div class="mil-stat-fill" style="width:${info.avgEquip.toFixed(0)}%;background:#4080c0"></div></div>
            <span class="mil-stat-val">${info.avgEquip.toFixed(0)}%</span>
          </div>
          <div class="mil-stat-row">
            <span class="mil-stat-lbl">Бр</span>
            <div class="mil-stat-bar"><div class="mil-stat-fill" style="width:${info.avgArmor.toFixed(0)}%;background:${armoryColor}"></div></div>
            <span class="mil-stat-val">${info.avgArmor.toFixed(0)}%</span>
          </div>
          <div class="mil-stat-row">
            <span class="mil-stat-lbl">Дух</span>
            <div class="mil-stat-bar"><div class="mil-stat-fill" style="width:${info.avgMorale.toFixed(0)}%;background:#d4a017"></div></div>
            <span class="mil-stat-val">${info.avgMorale.toFixed(0)}</span>
          </div>
          <div class="mil-stat-row">
            <span class="mil-stat-lbl">Оп</span>
            <div class="mil-stat-bar"><div class="mil-stat-fill" style="width:${Math.min(100, info.avgExp / 10).toFixed(0)}%;background:#8a80f0"></div></div>
            <span class="mil-stat-val">${info.avgExp.toFixed(0)}</span>
          </div>
        </div>
      </div>

      <div class="mil-bar-center">
        <div class="mil-group-label">НАСТРОЙ:</div>
        <div class="mil-btn-group">
          <button class="mil-btn ${info.stance === 'aggressive' ? 'mil-btn-active' : ''}"
            onclick="MilitarySystem.setSelStance('aggressive');UI.updateMilitaryBar()">⚔ Агресс.</button>
          <button class="mil-btn ${info.stance === 'balanced' ? 'mil-btn-active' : ''}"
            onclick="MilitarySystem.setSelStance('balanced');UI.updateMilitaryBar()">⚖ Баланс</button>
          <button class="mil-btn ${info.stance === 'careful' ? 'mil-btn-active' : ''}"
            onclick="MilitarySystem.setSelStance('careful');UI.updateMilitaryBar()">🛡 Остор.</button>
        </div>
        <div class="mil-group-label" style="margin-top:4px">ВЕДЕНИЕ БОЯ:</div>
        <div class="mil-btn-group">
          <button class="mil-btn ${info.combatMode === 'ranged' ? 'mil-btn-active' : ''}"
            onclick="MilitarySystem.setSelMode('ranged');UI.updateMilitaryBar()">🔫 Перестрелка</button>
          <button class="mil-btn ${info.combatMode === 'melee' ? 'mil-btn-active' : ''}"
            onclick="MilitarySystem.setSelMode('melee');UI.updateMilitaryBar()">⚔ Резня</button>
        </div>
      </div>

      <div class="mil-bar-right">
        <button class="mil-btn mil-group-btn"
          onclick="MilitarySystem.groupSel();UI.updateMilitaryBar()">🪖 Создать армию</button>
        ${info.army ? `
          <div class="mil-army-name">${info.army.name}</div>
          <label class="mil-auto-label">
            <input type="checkbox" ${info.army.autoControl ? 'checked' : ''}
              onchange="MilitarySystem.setArmyAutoControl('${info.army.id}', this.checked)">
            Авто-план
          </label>
        ` : ''}
        <button class="mil-btn mil-desel-btn"
          onclick="MilitarySystem.clearSel();UI.updateMilitaryBar()">✕ Снять выделение</button>
      </div>`;
  }

  function renderEconomyTab() {    const content = document.getElementById('stats-tab-content');
    if (!content || !Game.state) return;
    const eco = Game.state.economy;
    if (!eco) { content.innerHTML = '<div style="padding:12px;color:#888">Нет данных экономики</div>'; return; }

    const rows = {
      iron:  { label: '⚒ Железо',         color: '#a88' },
      coal:  { label: '🪨 Уголь',          color: '#888' },
      food:  { label: '🌾 Продовольствие', color: '#8a6' },
      goods: { label: '📦 ТНП',            color: '#8ad' }
    };

    const html = Object.entries(rows).map(([key, meta]) => {
      const e = eco[key];
      const net = e.production - e.consumption;
      const pct = Math.min(100, (e.stock / e.maxStock) * 100);
      const col = net >= 0 ? '#7c4' : '#e74';
      return `<div class="eco-row">
        <div class="eco-row-header">
          <span class="eco-row-label" style="color:${meta.color}">${meta.label}</span>
          <span class="eco-row-stock">${Math.floor(e.stock)} / ${e.maxStock}</span>
        </div>
        <div class="eco-row-bar-bg"><div class="eco-row-bar-fill" style="width:${pct}%;background:${meta.color}"></div></div>
        <div class="eco-row-flow">
          <span>📈 +${e.production.toFixed(1)}/тик</span>
          <span>📉 ${e.consumption.toFixed(1)}/тик</span>
          <span style="color:${col}">Δ ${net >= 0 ? '+' : ''}${net.toFixed(1)}</span>
        </div>
      </div>`;
    }).join('');

    content.innerHTML = `<div class="eco-detail-list">${html}</div>`;
  }

  // =====================================================================
  // SAVE / LOAD MODALS
  // =====================================================================
  let _saveTab = 'game';
  let _loadTab = 'game';

  function showSaveModal() {
    Game.setSpeed(0);
    const m = document.getElementById('save-modal');
    if (m) m.style.display = 'flex';
    setSaveTab(_saveTab);
  }

  function hideSaveModal() {
    const m = document.getElementById('save-modal');
    if (m) m.style.display = 'none';
    if (Game.state) Game.setSpeed(Game.state.lastSpeed || 1);
  }

  function setSaveTab(tab) {
    _saveTab = tab;
    document.querySelectorAll('#save-modal .sl-tab').forEach(t => t.classList.remove('active'));
    const btnId = tab === 'setup' ? 'sl-save-setup-tab' : 'sl-save-game-tab';
    const btn = document.getElementById(btnId);
    if (btn) btn.classList.add('active');
    renderSaveSlots();
  }

  function renderSaveSlots() {
    const container = document.getElementById('save-slots-content');
    if (!container) return;
    const isSetup = _saveTab === 'setup';
    const prefix  = isSetup ? 'revol_setup_' : 'revol_save_';
    const slots   = 5;
    const inGame  = !!Game.state;

    let html = '';
    for (let i = 0; i < slots; i++) {
      const raw  = localStorage.getItem(prefix + i);
      const data = raw ? JSON.parse(raw) : null;
      const label = data ? data.name || `Слот ${i + 1}` : `— Слот ${i + 1} — (пусто)`;
      const date  = data && data.savedAt
        ? new Date(data.savedAt).toLocaleString('ru-RU')
        : '';
      const isAuto = i === 0 && !isSetup ? ' (автосохранение)' : '';
      html += `<div class="slot-item ${data ? 'slot-filled' : 'slot-empty'}">
        <div class="slot-info">
          <div class="slot-name">${label}${isAuto}</div>
          ${date ? `<div class="slot-date">${date}</div>` : ''}
        </div>
        <div class="slot-btns">
          ${inGame ? `<button class="slot-save-btn" onclick="${isSetup ? `Game.saveSetup(${i});UI.renderSaveSlots()` : `Game.saveToSlot(${i})`}">
            💾 Сохранить
          </button>` : ''}
        </div>
      </div>`;
    }
    container.innerHTML = html;
  }

  function showLoadModal() {
    const m = document.getElementById('load-modal');
    if (m) m.style.display = 'flex';
    setLoadTab(_loadTab);
  }

  function hideLoadModal() {
    const m = document.getElementById('load-modal');
    if (m) m.style.display = 'none';
  }

  function setLoadTab(tab) {
    _loadTab = tab;
    document.querySelectorAll('#load-modal .sl-tab').forEach(t => t.classList.remove('active'));
    const btnId = tab === 'setup' ? 'sl-load-setup-tab' : 'sl-load-game-tab';
    const btn = document.getElementById(btnId);
    if (btn) btn.classList.add('active');
    renderLoadSlots();
  }

  function renderLoadSlots() {
    const container = document.getElementById('load-slots-content');
    if (!container) return;
    const isSetup = _loadTab === 'setup';
    const prefix  = isSetup ? 'revol_setup_' : 'revol_save_';
    const slots   = 5;

    let html = '';
    for (let i = 0; i < slots; i++) {
      const raw  = localStorage.getItem(prefix + i);
      const data = raw ? JSON.parse(raw) : null;
      const label = data ? data.name || `Слот ${i + 1}` : `— Слот ${i + 1} — (пусто)`;
      const date  = data && data.savedAt ? new Date(data.savedAt).toLocaleString('ru-RU') : '';
      const isAuto = i === 0 && !isSetup ? ' (автосохранение)' : '';
      html += `<div class="slot-item ${data ? 'slot-filled' : 'slot-empty'}">
        <div class="slot-info">
          <div class="slot-name">${label}${isAuto}</div>
          ${date ? `<div class="slot-date">${date}</div>` : ''}
        </div>
        <div class="slot-btns">
          ${data ? `<button class="slot-load-btn" onclick="${isSetup ? `Game.loadSetup(${i})` : `Game.loadFromSlot(${i})`}">
            📂 Загрузить
          </button>` : '<span class="slot-empty-label">пусто</span>'}
        </div>
      </div>`;
    }
    container.innerHTML = html;
  }

  return {
    init,
    showScreen,
    showDifficultyScreen,
    startGame,
    loadGame,
    updateResourceDisplay,
    updateEconomyDisplay,
    flashResource,
    updateDate,
    updateSpeedDisplay,
    addEventToList,
    updateActiveEffects,
    addJournalEntry,
    addLog,
    showProvincePanel,
    closeProvincePanel,
    showToast,
    showEnding,
    showMenu,
    hideMenu,
    toggleMusic,
    toggleSFX,
    updateGovSpirits,
    updateActionButtons,
    showFactionPanel,
    showStatsPanel,
    hideStatsPanel,
    showStatsTab,
    renderStatsContent,
    doChangeBuildProv,
    // State panel (construction / economy) — legacy aliases
    showStatePanel,
    hideStatePanel,
    showStateTab,
    doStartConstruction,
    cycleBuildingMode,
    renderProductionTab,
    setProductionAssignment,
    setFactoryMode,
    // Save / Load
    showSaveModal,
    hideSaveModal,
    setSaveTab,
    renderSaveSlots,
    showLoadModal,
    hideLoadModal,
    setLoadTab,
    renderLoadSlots,
    // Army tab
    renderArmyTab,
    doReequipArmy,
    doTrainArmy,
    appointGeneral,
    dismissGeneral,
    // Military / deployment
    renderDeploymentTab,
    _depSelectType,
    _depDeploy,
    updateMilitaryBar
  };
})();
