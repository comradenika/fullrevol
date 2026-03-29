/**
 * РЕВОЛЮЦИЯ — Developer Mode (F3)
 * Tabs:
 *   ПРОВИНЦИИ — edit province names / descriptions
 *   ГОРОДА    — edit city names / descriptions
 *   КАРТА     — full visual province border editor
 */

/* ================================================================
   DevMode  — menu toggle + tabs
   ================================================================ */
const DevMode = (() => {
  'use strict';

  let active = false;
  let currentTab = 'provinces';

  document.addEventListener('keydown', e => {
    if (e.key === 'F3') {
      e.preventDefault();
      const introActive  = document.getElementById('intro-screen')?.classList.contains('active');
      const gameActive   = document.getElementById('game-screen')?.classList.contains('active');
      if (introActive) {
        if (typeof MainEditor !== 'undefined') MainEditor.open();
      } else if (gameActive) {
        toggle();
      }
    }
  });

  function toggle() {
    active = !active;
    const menu = document.getElementById('dev-menu');
    const btn  = document.getElementById('btn-dev-toggle');
    if (!menu) return;
    menu.style.display = active ? 'flex' : 'none';
    if (btn) btn.classList.toggle('dev-active', active);
    if (active) renderTab(currentTab);
    if (!active && currentTab === 'map') MapEditor.close();
  }

  function switchTab(tab) {
    if (currentTab === 'map' && tab !== 'map') MapEditor.close();
    currentTab = tab;
    document.querySelectorAll('.dev-tab').forEach(t => t.classList.remove('active'));
    const ids = { provinces: 'dev-tab-prov', cities: 'dev-tab-cities', map: 'dev-tab-map', resources: 'dev-tab-res' };
    const el = document.getElementById(ids[tab]);
    if (el) el.classList.add('active');
    renderTab(tab);
  }

  function getCustomNames() {
    if (!Game.state) return {};
    if (!Game.state.customNames) Game.state.customNames = {};
    return Game.state.customNames;
  }

  function applyCustomNames() {
    if (!Game.state) return;
    const cn = Game.state.customNames || {};
    Game.state.provinces.forEach(prov => {
      if (cn['prov_name_' + prov.id]) prov.name = cn['prov_name_' + prov.id];
      if (cn['prov_desc_' + prov.id]) prov.desc = cn['prov_desc_' + prov.id];
      (prov.cities || []).forEach(city => {
        if (cn['city_name_' + city.id]) city.name = cn['city_name_' + city.id];
        if (cn['city_desc_' + city.id]) city.desc = cn['city_desc_' + city.id];
      });
    });
  }

  function renderTab(tab) {
    const container = document.getElementById('dev-tab-content');
    if (!container) return;
    if (tab !== 'map' && (!window.Game || !Game.state)) {
      container.innerHTML = '<div class="dev-empty">Игра не запущена</div>';
      return;
    }
    container.innerHTML = '';
    if (tab === 'provinces') renderProvincesTab(container);
    else if (tab === 'cities') renderCitiesTab(container);
    else if (tab === 'resources') renderResourcesTab(container);
    else renderMapTab(container);
  }

  function renderProvincesTab(container) {
    Game.state.provinces.forEach(prov => {
      const block = document.createElement('div');
      block.className = 'dev-block';
      block.innerHTML = `
        <div class="dev-block-title">${prov.emoji || ''} ${prov.name}
          <span class="dev-id">[${prov.id}]</span></div>
        <label class="dev-label">Название:</label>
        <input class="dev-input" id="dev-prov-name-${prov.id}"
               type="text" value="${prov.name}" maxlength="40"/>
        <label class="dev-label">Описание:</label>
        <textarea class="dev-textarea" id="dev-prov-desc-${prov.id}"
                  rows="3">${prov.desc || ''}</textarea>
        <button class="dev-save-btn"
                onclick="DevMode.saveProvince('${prov.id}')">💾 Сохранить</button>
      `;
      container.appendChild(block);
    });
  }

  function renderCitiesTab(container) {
    Game.state.provinces.forEach(prov => {
      (prov.cities || []).forEach(city => {
        const block = document.createElement('div');
        block.className = 'dev-block';
        block.innerHTML = `
          <div class="dev-block-title">🏙 ${city.name}
            <span class="dev-id">[${city.id}]</span>
            <span class="dev-prov-ref">📍 ${prov.name}</span></div>
          <label class="dev-label">Название:</label>
          <input class="dev-input" id="dev-city-name-${city.id}"
                 type="text" value="${city.name}" maxlength="40"/>
          <label class="dev-label">Описание:</label>
          <textarea class="dev-textarea" id="dev-city-desc-${city.id}"
                    rows="3">${city.desc || ''}</textarea>
          <button class="dev-save-btn"
                  onclick="DevMode.saveCity('${city.id}', '${prov.id}')">💾 Сохранить</button>
        `;
        container.appendChild(block);
      });
    });
  }

  function renderResourcesTab(container) {
    Game.state.provinces.forEach(prov => {
      const rs = prov.resources || {};
      const buildings = prov.buildings || [];
      const BT = window.Game && Game.BUILDING_TYPES ? Game.BUILDING_TYPES : {};

      // Building rows
      const bldRows = buildings.map((bld, idx) => {
        const bt = BT[bld.type] || {};
        const pct = bld.progress >= bld.maxProgress ? 100 : Math.round((bld.progress / bld.maxProgress) * 100);
        const status = bld.progress >= bld.maxProgress ? '✅' : `🔨 ${pct}%`;
        const modeOpts = bt.modes
          ? Object.keys(bt.modes).map(m => `<option value="${m}" ${m === bld.mode ? 'selected' : ''}>${m}</option>`).join('')
          : '';
        return `<div class="dev-bld-row">
          <span>${bt.emoji || '🏗'}</span>
          <span class="dev-bld-name">${bt.name || bld.type}</span>
          <span class="dev-bld-status">${status}</span>
          ${modeOpts ? `<select class="dev-input dev-bld-mode"
            onchange="DevMode.setBldMode('${prov.id}',${idx},this.value)">${modeOpts}</select>` : ''}
          <button class="dev-del-btn" onclick="DevMode.removeBld('${prov.id}',${idx})">✕</button>
        </div>`;
      }).join('') || '<div style="color:#555;font-size:10px">нет построек</div>';

      // Instant-build select
      const btOpts = Object.entries(BT).map(([type, bt]) =>
        `<option value="${type}">${bt.emoji} ${bt.name}</option>`
      ).join('');

      const block = document.createElement('div');
      block.className = 'dev-block';
      block.innerHTML = `
        <div class="dev-block-title">${prov.emoji || ''} ${prov.name}
          <span class="dev-id">[${prov.id}]</span>
          <span class="dev-prov-ref" style="color:${prov.capitalCitySide==='revolution'?'#c04040':'#4090d0'}">
            ${prov.capitalCitySide === 'revolution' ? '🔴' : '🔵'} контроль ${prov.control||0}%
          </span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;margin:6px 0">
          <label class="dev-label">⚒ Железо</label>
          <input class="dev-input" id="dev-res-iron-${prov.id}" type="number" min="0" max="20" value="${rs.iron||0}" style="width:60px"/>
          <label class="dev-label">🪨 Уголь</label>
          <input class="dev-input" id="dev-res-coal-${prov.id}" type="number" min="0" max="20" value="${rs.coal||0}" style="width:60px"/>
          <label class="dev-label">🌾 Продовольствие</label>
          <input class="dev-input" id="dev-res-food-${prov.id}" type="number" min="0" max="20" value="${rs.food||0}" style="width:60px"/>
          <label class="dev-label">📦 ТНП</label>
          <input class="dev-input" id="dev-res-goods-${prov.id}" type="number" min="0" max="20" value="${rs.goods||0}" style="width:60px"/>
        </div>
        <button class="dev-save-btn" onclick="DevMode.saveResources('${prov.id}')">💾 Сохранить ресурсы</button>
        <hr style="border-color:#1e2230;margin:8px 0"/>
        <div style="font-size:10px;color:#888;margin-bottom:4px">🏗 Постройки (${buildings.length}/12)</div>
        <div class="dev-bld-list">${bldRows}</div>
        <div style="display:flex;gap:6px;margin-top:6px;align-items:center">
          <select class="dev-input" id="dev-new-bld-${prov.id}" style="flex:1">${btOpts}</select>
          <button class="dev-save-btn" onclick="DevMode.addBldInstant('${prov.id}')"
            ${buildings.length>=12?'disabled':''}>⚡ Построить</button>
        </div>
      `;
      container.appendChild(block);
    });
  }

  function saveResources(provId) {
    const prov = Game.state.provinces.find(p => p.id === provId);
    if (!prov) return;
    if (!prov.resources) prov.resources = {};
    const get = id => {
      const el = document.getElementById(id);
      return el ? Math.max(0, Math.min(20, parseInt(el.value, 10) || 0)) : 0;
    };
    prov.resources.iron  = get(`dev-res-iron-${provId}`);
    prov.resources.coal  = get(`dev-res-coal-${provId}`);
    prov.resources.food  = get(`dev-res-food-${provId}`);
    prov.resources.goods = get(`dev-res-goods-${provId}`);
    UI.showToast(`Ресурсы ${prov.name} обновлены`, 'good');
    Game.saveGame(true);
  }

  function removeBld(provId, idx) {
    const prov = Game.state.provinces.find(p => p.id === provId);
    if (!prov || !prov.buildings) return;
    prov.buildings.splice(idx, 1);
    if (typeof MapRenderer !== 'undefined') MapRenderer.updateBuildingIcons(Game.state.provinces);
    renderTab('resources');
    UI.showToast('Постройка удалена', 'info');
  }

  function setBldMode(provId, idx, mode) {
    const prov = Game.state.provinces.find(p => p.id === provId);
    if (!prov || !prov.buildings || !prov.buildings[idx]) return;
    const bld = prov.buildings[idx];
    const bt = Game.BUILDING_TYPES && Game.BUILDING_TYPES[bld.type];
    if (bt && bt.modes[mode]) bld.mode = mode;
  }

  function addBldInstant(provId) {
    const prov = Game.state.provinces.find(p => p.id === provId);
    if (!prov) return;
    if (!prov.buildings) prov.buildings = [];
    if (prov.buildings.length >= 12) { UI.showToast('Макс. 12 построек', 'bad'); return; }
    const sel = document.getElementById(`dev-new-bld-${provId}`);
    const type = sel ? sel.value : 'factory';
    const BT = Game.BUILDING_TYPES;
    const bt = BT && BT[type];
    if (!bt) return;
    const modeKey = Object.keys(bt.modes)[0];
    prov.buildings.push({
      id: type + '_dev_' + Date.now().toString(36),
      type, mode: modeKey,
      progress: bt.buildTime, maxProgress: bt.buildTime,
      side: 'revolution'
    });
    if (typeof MapRenderer !== 'undefined') MapRenderer.updateBuildingIcons(Game.state.provinces);
    renderTab('resources');
    UI.showToast(`${bt.emoji} ${bt.name} построена мгновенно`, 'good');
  }

  function renderMapTab(container) {
    container.innerHTML = `
      <div style="padding:12px 14px">
        <div style="color:#d4a017;font-size:11px;font-weight:bold;
                    letter-spacing:.1em;margin-bottom:8px">
          ✏ РЕДАКТОР ГРАНИЦ АКТИВЕН
        </div>
        <div style="font-size:10px;color:#778;line-height:1.9;
                    border:1px solid #1e2230;padding:8px;border-radius:2px">
          <b style="color:#aaa">Управление:</b><br>
          🖱 Клик на провинцию — выбрать<br>
          🟡 Тянуть точку — переместить вершину<br>
          🟢 Клик на «+» на ребре — добавить вершину<br>
          ❌ Правый клик на 🟡 — удалить вершину<br>
          <kbd style="background:#1a1d24;padding:1px 5px;border:1px solid #333;
               border-radius:2px">Del</kbd> — удалить выбранную вершину<br>
          <kbd style="background:#1a1d24;padding:1px 5px;border:1px solid #333;
               border-radius:2px">↑↓←→</kbd> — сдвиг на 1px (Ctrl=5px)<br>
          <kbd style="background:#1a1d24;padding:1px 5px;border:1px solid #333;
               border-radius:2px">Ctrl+Z</kbd> — отменить<br>
          <kbd style="background:#1a1d24;padding:1px 5px;border:1px solid #333;
               border-radius:2px">Esc</kbd> — снять выделение
        </div>
        <div style="margin-top:10px;font-size:9px;color:#555;line-height:1.6">
          Панель управления появляется справа внизу карты.<br>
          После редактирования нажмите <b style="color:#d4a017">▶ ПРИМЕНИТЬ</b>
          и скопируйте изменённые points.
        </div>
      </div>
    `;
    MapEditor.open();
  }

  function saveProvince(provId) {
    const prov = Game.state.provinces.find(p => p.id === provId);
    if (!prov) return;
    const cn     = getCustomNames();
    const nameEl = document.getElementById('dev-prov-name-' + provId);
    const descEl = document.getElementById('dev-prov-desc-' + provId);
    if (nameEl) { prov.name = nameEl.value; cn['prov_name_' + provId] = prov.name; }
    if (descEl) { prov.desc = descEl.value; cn['prov_desc_' + provId] = prov.desc; }
    MapRenderer.render(Game.state.provinces);
    UI.showToast(`Провинция "${prov.name}" обновлена`, 'good');
    Game.saveGame(true);
  }

  function saveCity(cityId, provId) {
    const prov = Game.state.provinces.find(p => p.id === provId);
    if (!prov) return;
    const city = (prov.cities || []).find(c => c.id === cityId);
    if (!city) return;
    const cn     = getCustomNames();
    const nameEl = document.getElementById('dev-city-name-' + cityId);
    const descEl = document.getElementById('dev-city-desc-' + cityId);
    if (nameEl) { city.name = nameEl.value; cn['city_name_' + cityId] = city.name; }
    if (descEl) { city.desc = descEl.value; cn['city_desc_' + cityId] = city.desc; }
    MapRenderer.renderCityDots(Game.state.provinces);
    UI.showToast(`Город "${city.name}" обновлён`, 'good');
    Game.saveGame(true);
  }

  return {
    toggle,
    switchTab,
    applyCustomNames,
    saveProvince,
    saveCity,
    saveResources,
    removeBld,
    setBldMode,
    addBldInstant,
    get active() { return active; }
  };
})();


/* ================================================================
   MapEditor  — visual province boundary editor
   Opens automatically when "КАРТА" tab is selected in dev-menu.
   ================================================================ */
const MapEditor = (() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  let isOpen         = false;
  let editPoints     = {};  // provId → [{x,y}]  working copy
  let originalPoints = {};  // provId → [{x,y}]  snapshot on open
  let modifiedProvs  = new Set();
  let undoStack      = {};  // provId → [[{x,y}], ...]  history

  let selectedProvId    = null;
  let selectedVertexIdx = null;
  let dragState         = null;  // { provId, ptIdx } while dragging

  let panel = null;  // floating control panel DOM element

  /* ---- points helpers ----------------------------------------- */
  function parsePoints(str) {
    return str.trim().split(/\s+/).map(pair => {
      const [x, y] = pair.split(',').map(Number);
      return { x, y };
    });
  }
  function serializePoints(pts) {
    return pts.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ');
  }

  /* ---- SVG coordinate conversion (respects zoom/pan viewBox) --- */
  function toSVG(e) {
    const svg = document.getElementById('game-map');
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  /* ---- bounding-box helper ------------------------------------ */
  function bboxOf(pts) {
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    return { minX, maxX, minY, maxY,
             cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }

  /* ================================================================
     OPEN / CLOSE
     ================================================================ */
  function open() {
    if (isOpen) return;
    isOpen = true;

    editPoints     = {};
    originalPoints = {};
    modifiedProvs  = new Set();
    undoStack      = {};

    if (window.Game && Game.state) {
      Game.state.provinces.forEach(prov => {
        const pts = parsePoints(prov.points);
        editPoints[prov.id]     = pts;
        originalPoints[prov.id] = pts.map(p => ({ ...p }));
      });
    }

    buildSVGLayer();
    buildPanel();

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup',   onMouseUp);
    document.addEventListener('keydown',   onKeyDown);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;

    const layer = document.getElementById('editor-layer');
    if (layer) layer.remove();
    if (panel)  { panel.remove(); panel = null; }

    selectedProvId    = null;
    selectedVertexIdx = null;
    dragState         = null;

    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup',   onMouseUp);
    document.removeEventListener('keydown',   onKeyDown);
  }

  /* ================================================================
     SVG EDITOR LAYER
     ================================================================ */
  function buildSVGLayer() {
    const svg = document.getElementById('game-map');
    if (!svg) return;
    const old = document.getElementById('editor-layer');
    if (old) old.remove();
    const layer = document.createElementNS(SVG_NS, 'g');
    layer.setAttribute('id', 'editor-layer');
    svg.appendChild(layer);
    redrawLayer();
  }

  function redrawLayer() {
    const layer = document.getElementById('editor-layer');
    if (!layer || !isOpen) return;
    layer.innerHTML = '';

    const provinces = window.Game && Game.state ? Game.state.provinces : [];

    provinces.forEach(prov => {
      const pts = editPoints[prov.id];
      if (!pts || pts.length < 3) return;

      const isSel = prov.id === selectedProvId;
      const isMod = modifiedProvs.has(prov.id);

      /* Province outline / hit-area */
      const outline = document.createElementNS(SVG_NS, 'polygon');
      outline.setAttribute('points', serializePoints(pts));
      outline.setAttribute('fill',
        isSel ? 'rgba(240,192,64,0.07)' : 'rgba(0,0,0,0.001)');
      outline.setAttribute('stroke',
        isSel ? '#f0c040' : isMod ? '#40c0a0' : '#4488cc');
      outline.setAttribute('stroke-width', isSel ? '2.5' : '1.5');
      outline.setAttribute('stroke-opacity', isSel ? '1' : '0.5');
      outline.style.cursor = 'pointer';
      outline.addEventListener('click', e => {
        e.stopPropagation();
        selectProv(prov.id);
      });
      layer.appendChild(outline);

      /* Province ID label */
      const bb  = bboxOf(pts);
      const lbl = document.createElementNS(SVG_NS, 'text');
      lbl.setAttribute('x', bb.cx);
      lbl.setAttribute('y', bb.cy);
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('dominant-baseline', 'middle');
      lbl.setAttribute('font-size', '9');
      lbl.setAttribute('font-family', 'ComicSansPixel, monospace');
      lbl.setAttribute('fill', isSel ? '#f0c040' : '#4466aa');
      lbl.setAttribute('pointer-events', 'none');
      lbl.setAttribute('opacity', '0.7');
      lbl.textContent = prov.id;
      layer.appendChild(lbl);

      if (isSel) {
        drawEdgeMidpoints(layer, prov.id, pts);
        drawVertexHandles(layer, prov.id, pts);
      }
    });
  }

  /* Yellow drag handles on each vertex of selected province */
  function drawVertexHandles(layer, provId, pts) {
    pts.forEach((pt, idx) => {
      const isSel = idx === selectedVertexIdx;

      if (isSel) {
        const ring = document.createElementNS(SVG_NS, 'circle');
        ring.setAttribute('cx', pt.x); ring.setAttribute('cy', pt.y);
        ring.setAttribute('r', '10');
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', '#ff6666');
        ring.setAttribute('stroke-width', '1.5');
        ring.setAttribute('pointer-events', 'none');
        layer.appendChild(ring);
      }

      const h = document.createElementNS(SVG_NS, 'circle');
      h.setAttribute('cx', pt.x); h.setAttribute('cy', pt.y);
      h.setAttribute('r', '6');
      h.setAttribute('fill', isSel ? '#ff6666' : '#f0c040');
      h.setAttribute('stroke', '#07090d');
      h.setAttribute('stroke-width', '1.5');
      h.style.cursor = 'grab';

      h.addEventListener('mousedown', e => {
        e.preventDefault(); e.stopPropagation();
        selectedVertexIdx = idx;
        dragState = { provId, ptIdx: idx };
        redrawLayer();
        updatePanel();
      });
      h.addEventListener('contextmenu', e => {
        e.preventDefault(); e.stopPropagation();
        deleteVertex(provId, idx);
      });
      layer.appendChild(h);

      /* Coordinate label */
      const cl = document.createElementNS(SVG_NS, 'text');
      cl.setAttribute('x', pt.x + 8); cl.setAttribute('y', pt.y - 7);
      cl.setAttribute('font-size', '8'); cl.setAttribute('font-family', 'ComicSansPixel, monospace');
      cl.setAttribute('fill', '#6688bb'); cl.setAttribute('pointer-events', 'none');
      cl.textContent = `${Math.round(pt.x)},${Math.round(pt.y)}`;
      layer.appendChild(cl);

      /* Index badge */
      const bi = document.createElementNS(SVG_NS, 'text');
      bi.setAttribute('x', pt.x - 8); bi.setAttribute('y', pt.y + 4);
      bi.setAttribute('font-size', '7'); bi.setAttribute('font-family', 'ComicSansPixel, monospace');
      bi.setAttribute('fill', isSel ? '#ff9999' : '#886633');
      bi.setAttribute('text-anchor', 'middle');
      bi.setAttribute('pointer-events', 'none');
      bi.textContent = idx;
      layer.appendChild(bi);
    });
  }

  /* Green "+" midpoint handles on each edge to insert new vertices */
  function drawEdgeMidpoints(layer, provId, pts) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 14) continue;

      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;

      const m = document.createElementNS(SVG_NS, 'circle');
      m.setAttribute('cx', mx); m.setAttribute('cy', my);
      m.setAttribute('r', '5');
      m.setAttribute('fill', 'rgba(60,200,100,0.35)');
      m.setAttribute('stroke', '#44ee88');
      m.setAttribute('stroke-width', '1');
      m.style.cursor = 'cell';

      /* Draw "+" inside */
      [[mx - 2.5, my, mx + 2.5, my], [mx, my - 2.5, mx, my + 2.5]].forEach(([x1,y1,x2,y2]) => {
        const ln = document.createElementNS(SVG_NS, 'line');
        ln.setAttribute('x1', x1); ln.setAttribute('y1', y1);
        ln.setAttribute('x2', x2); ln.setAttribute('y2', y2);
        ln.setAttribute('stroke', '#44ee88'); ln.setAttribute('stroke-width', '1.2');
        ln.setAttribute('pointer-events', 'none');
        layer.appendChild(ln);
      });

      const ei = i;
      const doInsert = e => {
        e.preventDefault(); e.stopPropagation();
        insertVertex(provId, ei, { x: Math.round(mx), y: Math.round(my) });
      };
      m.addEventListener('click', doInsert);
      m.addEventListener('dblclick', doInsert);
      layer.appendChild(m);
    }
  }

  /* ================================================================
     SELECTION
     ================================================================ */
  function selectProv(id) {
    selectedProvId    = id;
    selectedVertexIdx = null;
    redrawLayer();
    updatePanel();
  }

  /* ================================================================
     DRAG
     ================================================================ */
  function onMouseMove(e) {
    if (!dragState || !isOpen) return;
    const { provId, ptIdx } = dragState;
    const pt   = toSVG(e);
    const snap = e.ctrlKey ? 5 : 1;
    const nx = Math.round(Math.max(0, Math.min(800, pt.x)) / snap) * snap;
    const ny = Math.round(Math.max(0, Math.min(520, pt.y)) / snap) * snap;
    editPoints[provId][ptIdx] = { x: nx, y: ny };
    modifiedProvs.add(provId);
    redrawLayer();
    updatePanel();
  }

  function onMouseUp() { dragState = null; }

  /* ================================================================
     KEYBOARD
     ================================================================ */
  function onKeyDown(e) {
    if (!isOpen) return;
    const tag = document.activeElement.tagName;
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    /* Delete selected vertex */
    if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput) {
      if (selectedProvId !== null && selectedVertexIdx !== null) {
        e.preventDefault();
        deleteVertex(selectedProvId, selectedVertexIdx);
      }
    }

    /* Escape — deselect */
    if (e.key === 'Escape') {
      selectedProvId    = null;
      selectedVertexIdx = null;
      redrawLayer();
      updatePanel();
    }

    /* Ctrl+Z — undo */
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      undoLast();
    }

    /* Arrow nudge (vertex must be selected) */
    if (selectedProvId !== null && selectedVertexIdx !== null && !inInput) {
      const d = e.ctrlKey ? 5 : 1;
      const dirs = {
        ArrowLeft:  [-d,  0],
        ArrowRight: [ d,  0],
        ArrowUp:    [ 0, -d],
        ArrowDown:  [ 0,  d]
      };
      if (dirs[e.key]) {
        e.preventDefault();
        const [dx, dy] = dirs[e.key];
        const p = editPoints[selectedProvId][selectedVertexIdx];
        editPoints[selectedProvId][selectedVertexIdx] = {
          x: Math.round(Math.max(0, Math.min(800, p.x + dx))),
          y: Math.round(Math.max(0, Math.min(520, p.y + dy)))
        };
        modifiedProvs.add(selectedProvId);
        redrawLayer();
        updatePanel();
      }
    }
  }

  /* ================================================================
     EDIT OPERATIONS
     ================================================================ */
  function pushUndo(provId) {
    if (!undoStack[provId]) undoStack[provId] = [];
    undoStack[provId].push(editPoints[provId].map(p => ({ ...p })));
    if (undoStack[provId].length > 50) undoStack[provId].shift();
  }

  function undoLast() {
    if (!selectedProvId) return;
    const stack = undoStack[selectedProvId];
    if (!stack || !stack.length) {
      if (window.UI) UI.showToast('Нечего отменять', 'bad'); return;
    }
    editPoints[selectedProvId] = stack.pop();
    modifiedProvs.add(selectedProvId);
    selectedVertexIdx = null;
    redrawLayer();
    updatePanel();
  }

  function deleteVertex(provId, idx) {
    if (editPoints[provId].length <= 3) {
      if (window.UI) UI.showToast('Минимум 3 вершины', 'bad'); return;
    }
    pushUndo(provId);
    editPoints[provId].splice(idx, 1);
    modifiedProvs.add(provId);
    selectedVertexIdx = null;
    redrawLayer();
    updatePanel();
  }

  function insertVertex(provId, afterIdx, pt) {
    pushUndo(provId);
    editPoints[provId].splice(afterIdx + 1, 0, pt);
    modifiedProvs.add(provId);
    selectedVertexIdx = afterIdx + 1;
    redrawLayer();
    updatePanel();
    if (window.UI) UI.showToast(`Вершина добавлена (${pt.x},${pt.y})`, 'good');
  }

  function scaleProvince(provId, factor) {
    pushUndo(provId);
    const bb = bboxOf(editPoints[provId]);
    editPoints[provId] = editPoints[provId].map(p => ({
      x: Math.round(Math.max(0, Math.min(800, bb.cx + (p.x - bb.cx) * factor))),
      y: Math.round(Math.max(0, Math.min(520, bb.cy + (p.y - bb.cy) * factor)))
    }));
    modifiedProvs.add(provId);
    redrawLayer();
    updatePanel();
  }

  function resetProvince(provId) {
    if (!originalPoints[provId]) return;
    pushUndo(provId);
    editPoints[provId] = originalPoints[provId].map(p => ({ ...p }));
    modifiedProvs.delete(provId);
    selectedVertexIdx = null;
    redrawLayer();
    updatePanel();
    if (window.UI) UI.showToast(`Сброшено: ${provId}`, 'good');
  }

  function applyToGame() {
    if (!window.Game || !Game.state) return;
    modifiedProvs.forEach(provId => {
      const prov = Game.state.provinces.find(p => p.id === provId);
      if (!prov) return;
      prov.points = serializePoints(editPoints[provId]);
      const bb = bboxOf(editPoints[provId]);
      prov.cx = Math.round(bb.cx);
      prov.cy = Math.round(bb.cy);
    });
    MapRenderer.render(Game.state.provinces);
    buildSVGLayer();            // re-add layer after map re-render
    if (selectedProvId) selectProv(selectedProvId);
    if (window.UI) UI.showToast(`Применено: ${modifiedProvs.size} провинций`, 'good');
  }

  function copyOutput() {
    if (!modifiedProvs.size) {
      if (window.UI) UI.showToast('Нет изменений', 'bad'); return;
    }
    const lines = ['// ===== ИЗМЕНЁННЫЕ ПРОВИНЦИИ (вставьте в data.js) =====', ''];
    modifiedProvs.forEach(provId => {
      const prov = window.Game && Game.state
        ? Game.state.provinces.find(p => p.id === provId) : null;
      lines.push(`// ${prov ? prov.name : '?'} — ${provId}`);
      lines.push(`points: '${serializePoints(editPoints[provId])}',`);
      lines.push('');
    });
    const text = lines.join('\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text)
        .then(() => { if (window.UI) UI.showToast('Скопировано в буфер', 'good'); })
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    ta.remove();
    if (window.UI) UI.showToast('Скопировано (fallback)', 'good');
  }

  /* ================================================================
     FLOATING PANEL
     ================================================================ */

  /* Mini button style helper */
  function bs(accent) {
    const map = {
      gold:   'border:1px solid #d4a017;color:#d4a017;background:rgba(212,160,23,0.12)',
      green:  'border:1px solid #44c888;color:#44c888;background:rgba(68,200,136,0.10)',
      red:    'border:1px solid #c05050;color:#c05050;background:rgba(192,80,80,0.10)',
      grey:   'border:1px solid #444;color:#888;background:rgba(100,100,100,0.08)',
      yellow: 'border:1px solid #a0a030;color:#c0c040;background:rgba(140,140,40,0.08)',
    };
    return `font-family:"ComicSansPixel","Courier New",monospace;font-size:10px;cursor:pointer;` +
           `padding:4px 8px;border-radius:2px;letter-spacing:.04em;${map[accent] || map.grey}`;
  }

  function buildPanel() {
    if (panel) panel.remove();
    panel = document.createElement('div');
    panel.id = 'map-editor-panel';
    Object.assign(panel.style, {
      position: 'fixed', zIndex: '9999',
      bottom: '55px', right: '22px',
      background: 'rgba(6,8,14,0.97)',
      border: '1px solid #d4a017',
      fontFamily: '"ComicSansPixel","Courier New",monospace',
      fontSize: '11px', color: '#cdd0d8',
      width: '278px',
      borderRadius: '3px',
      boxShadow: '0 8px 32px rgba(0,0,0,0.92)',
      userSelect: 'none',
    });
    document.body.appendChild(panel);
    updatePanel();
  }

  function updatePanel() {
    if (!panel) return;

    const provinces = window.Game && Game.state ? Game.state.provinces : [];
    const prov  = selectedProvId ? provinces.find(p => p.id === selectedProvId) : null;
    const pts   = selectedProvId ? editPoints[selectedProvId] : null;
    const vtx   = (prov && selectedVertexIdx !== null && pts) ? pts[selectedVertexIdx] : null;
    const modc  = modifiedProvs.size;

    const provOptions = [
      '<option value="">— выбрать провинцию —</option>',
      ...provinces.map(p => {
        const tag = modifiedProvs.has(p.id) ? '● ' : '  ';
        const sel = p.id === selectedProvId ? 'selected' : '';
        return `<option value="${p.id}" ${sel}>${tag}${p.name} [${p.id}]</option>`;
      })
    ].join('');

    panel.innerHTML = `
      <!-- Header -->
      <div style="padding:8px 12px;border-bottom:1px solid #1e2230;
                  display:flex;justify-content:space-between;align-items:center">
        <span style="color:#d4a017;font-weight:bold;letter-spacing:.1em">
          ✏ РЕДАКТОР КАРТЫ</span>
        <span style="font-size:9px">
          ${modc > 0
            ? `<span style="color:#40c0a0">${modc} изм.</span>`
            : '<span style="color:#333">нет изм.</span>'
          }
        </span>
      </div>

      <!-- Province dropdown -->
      <div style="padding:8px 12px;border-bottom:1px solid #1a1d24">
        <div style="color:#444;font-size:9px;letter-spacing:.08em;margin-bottom:4px">ПРОВИНЦИЯ</div>
        <select id="editor-prov-sel"
          style="width:100%;background:#0a0b0e;border:1px solid #2a2f3a;
                 color:#bbc;font-family:"ComicSansPixel",monospace;font-size:10px;
                 padding:4px;box-sizing:border-box;cursor:pointer">
          ${provOptions}
        </select>
      </div>

      ${prov ? `
      <!-- Selected province info -->
      <div style="padding:8px 12px;border-bottom:1px solid #1a1d24">
        <div style="color:#f0f4ff;font-weight:bold;margin-bottom:2px">
          ${prov.emoji || ''} ${prov.name}
        </div>
        <div style="color:#444;font-size:9px">
          [${prov.id}] · ${pts ? pts.length : 0} вершин
          ${modifiedProvs.has(prov.id)
            ? ' · <span style="color:#40c0a0">изменена</span>' : ''}
        </div>
        ${vtx
          ? `<div style="color:#f0c040;font-size:9px;margin-top:5px;padding:3px 6px;
                         background:#191600;border-radius:2px">
               ▶ Вершина [${selectedVertexIdx}]:
               <b>${Math.round(vtx.x)},${Math.round(vtx.y)}</b>
             </div>`
          : `<div style="color:#333;font-size:9px;margin-top:3px">
               вершина не выбрана</div>`
        }
      </div>

      <!-- Scale -->
      <div style="padding:8px 12px;border-bottom:1px solid #1a1d24">
        <div style="color:#444;font-size:9px;letter-spacing:.08em;margin-bottom:5px">
          МАСШТАБ ПРОВИНЦИИ</div>
        <div style="display:flex;gap:4px">
          <button onclick="MapEditor._scale(0.85)" style="${bs('red')}">−15%</button>
          <button onclick="MapEditor._scale(0.95)" style="${bs('red')}">−5%</button>
          <button onclick="MapEditor._scale(1.05)" style="${bs('green')}">+5%</button>
          <button onclick="MapEditor._scale(1.15)" style="${bs('green')}">+15%</button>
        </div>
      </div>

      <!-- Points textarea -->
      <div style="padding:8px 12px;border-bottom:1px solid #1a1d24">
        <div style="color:#444;font-size:9px;letter-spacing:.08em;margin-bottom:3px">
          POINTS (только чтение)</div>
        <textarea readonly rows="3"
          style="width:100%;background:#080a0d;border:1px solid #1e2230;
                 color:#5577aa;font-family:"ComicSansPixel",monospace;font-size:9px;
                 padding:4px 6px;resize:vertical;box-sizing:border-box;
                 line-height:1.5">${pts ? serializePoints(pts) : ''}</textarea>
      </div>

      <!-- Undo / Reset -->
      <div style="padding:7px 12px;border-bottom:1px solid #1a1d24;display:flex;gap:4px">
        <button onclick="MapEditor._undo()"  style="${bs('yellow')};flex:1">
          ↩ Отменить</button>
        <button onclick="MapEditor._reset()" style="${bs('red')};flex:1">
          ✕ Сбросить</button>
      </div>

      ` : `
      <!-- No selection -->
      <div style="padding:14px 12px;font-size:10px;color:#3a4060;
                  line-height:1.9;border-bottom:1px solid #1a1d24">
        <span style="color:#4488cc">■</span> без изм. &nbsp;
        <span style="color:#40c0a0">■</span> изменена &nbsp;
        <span style="color:#f0c040">■</span> выбрана<br>
        🟡 — вершина (тяни)<br>
        🟢 — добавить вершину (клик)
      </div>
      `}

      <!-- Apply / Copy -->
      <div style="padding:8px 12px;display:flex;gap:5px">
        <button onclick="MapEditor._apply()"
          style="${bs('gold')};flex:2;font-weight:bold">▶ ПРИМЕНИТЬ</button>
        <button onclick="MapEditor._copy()"
          style="${bs('grey')};flex:1">📋 КОПИРОВАТЬ</button>
      </div>
      <div style="padding:0 12px 8px;font-size:9px;color:#2e3040;line-height:1.55">
        ПКМ на 🟡 — удалить вершину &nbsp;|&nbsp; Del — удалить выбранную<br>
        ↑↓←→ — двигать вершину &nbsp;|&nbsp; Ctrl+Z — отменить
      </div>
    `;

    /* Attach dropdown listener after innerHTML */
    const sel = document.getElementById('editor-prov-sel');
    if (sel) {
      sel.addEventListener('change', () => {
        if (sel.value) {
          selectProv(sel.value);
        } else {
          selectedProvId = null; selectedVertexIdx = null;
          redrawLayer(); updatePanel();
        }
      });
    }
  }

  /* ================================================================
     PUBLIC API
     ================================================================ */
  return {
    open,
    close,
    _scale: f  => { if (selectedProvId) scaleProvince(selectedProvId, f); },
    _undo:  ()  => undoLast(),
    _reset: ()  => { if (selectedProvId) resetProvince(selectedProvId); },
    _apply: ()  => applyToGame(),
    _copy:  ()  => copyOutput(),
  };
})();
