/**
 * РЕВОЛЮЦИЯ — Main Menu Map Editor (F3 from intro screen)
 * Full standalone province/city/front-line editor.
 * Works on DATA.provinces directly — no running game required.
 */
const MainEditor = (() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  // ── Working data (deep copies of DATA) ──────────────────────────────
  let workingProvs  = [];   // editable copy
  let originalProvs = [];   // snapshot on open  (for reset)
  let provIdCounter = 100;  // for new province IDs

  // ── Editor state ────────────────────────────────────────────────────
  let currentTool   = 'select';
  let currentTab    = 'provinces';

  let selectedProvId    = null;
  let selectedVertexIdx = null;
  let selectedCityRef   = null; // { provId, cityId }

  let dragState     = null;     // { type:'vertex'|'city'|'front', provId, idx }
  let undoStack     = {};       // provId -> [[{x,y}], ...]
  let modifiedSet   = new Set();

  // New-province drawing
  let newProvPoints = [];       // [{x,y}] accumulated while user clicks
  let newProvHover  = null;     // current cursor position for preview

  // Front-line drag
  let frontDrag     = null;     // { provId, startX, startCtrl }

  // SVG zoom / pan (mirrors the game map)
  let edZoom = { x: 0, y: 0, w: 800, h: 520 };

  // ── Province colors by type ──────────────────────────────────────────
  const TYPE_COLORS = {
    capital:     '#6030a0',
    industrial:  '#304080',
    agricultural:'#2a5a28',
    mountain:    '#555560',
    border:      '#5a3a18',
    port:        '#1a4a5a',
    forest:      '#1e4a1e',
  };
  function provColor(prov) { return TYPE_COLORS[prov.type] || '#2a3040'; }

  // ── Utility ──────────────────────────────────────────────────────────
  function deepCopy(obj) { return JSON.parse(JSON.stringify(obj)); }

  function parsePoints(str) {
    return str.trim().split(/\s+/).map(p => {
      const [x, y] = p.split(',').map(Number);
      return { x, y };
    });
  }
  function serializePoints(pts) {
    return pts.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ');
  }

  function bboxOf(pts) {
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    return { minX, maxX, minY, maxY,
             cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
             w: maxX - minX, h: maxY - minY };
  }

  function toSVG(e) {
    const svg = document.getElementById('ed-svg');
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const vb   = svg.viewBox.baseVal;
    return {
      x: vb.x + (e.clientX - rect.left) * (vb.width  / rect.width),
      y: vb.y + (e.clientY - rect.top)  * (vb.height / rect.height)
    };
  }

  function pointInPolygon(pt, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y;
      const xj = pts[j].x, yj = pts[j].y;
      if (((yi > pt.y) !== (yj > pt.y)) &&
          (pt.x < (xj - xi) * (pt.y - yi) / (yj - yi) + xi))
        inside = !inside;
    }
    return inside;
  }

  function getProvAtPoint(pt) {
    return workingProvs.find(p => {
      const pts = parsePoints(p.points);
      return pointInPolygon(pt, pts);
    }) || null;
  }

  function genCityId(provId) {
    return provId + '_city_' + Date.now().toString(36);
  }

  function genProvId() {
    return 'prov_' + (provIdCounter++);
  }

  // ── Open / Close ─────────────────────────────────────────────────────
  function open() {
    // Deep copy DATA.provinces
    workingProvs  = deepCopy(DATA.provinces);
    originalProvs = deepCopy(DATA.provinces);
    modifiedSet   = new Set();
    undoStack     = {};
    newProvPoints = [];
    newProvHover  = null;
    frontDrag     = null;
    dragState     = null;
    selectedProvId    = null;
    selectedVertexIdx = null;
    selectedCityRef   = null;
    currentTool   = 'select';
    currentTab    = 'provinces';

    // Show screen
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('editor-screen').classList.add('active');

    renderAll();
    updateTab(currentTab);
    updateStatus();
    showProps(null);
    setActiveTool('select');

    // Events
    const svg = document.getElementById('ed-svg');
    svg.addEventListener('click',      onSVGClick);
    svg.addEventListener('mousedown',  onSVGMouseDown);
    svg.addEventListener('mousemove',  onSVGMouseMove);
    svg.addEventListener('contextmenu',onSVGContextMenu);
    document.addEventListener('mouseup',  onDocMouseUp);
    document.addEventListener('mousemove', onDocMouseMove);
    document.addEventListener('keydown',  onKeyDown);

    // Zoom
    initZoom();
  }

  function back() {
    cleanup();
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('intro-screen').classList.add('active');
  }

  function cleanup() {
    const svg = document.getElementById('ed-svg');
    if (svg) {
      svg.removeEventListener('click',      onSVGClick);
      svg.removeEventListener('mousedown',  onSVGMouseDown);
      svg.removeEventListener('mousemove',  onSVGMouseMove);
      svg.removeEventListener('contextmenu',onSVGContextMenu);
    }
    document.removeEventListener('mouseup',  onDocMouseUp);
    document.removeEventListener('mousemove', onDocMouseMove);
    document.removeEventListener('keydown',  onKeyDown);
  }

  function apply() {
    // Write back to DATA.provinces
    DATA.provinces.length = 0;
    workingProvs.forEach(p => DATA.provinces.push(deepCopy(p)));
    showToast('Изменения применены к игровым данным', 'good');
    // Also store in localStorage so game can reload
    try {
      localStorage.setItem('revol_editor_provinces', JSON.stringify(workingProvs));
    } catch (_) {}
    modifiedSet.clear();
    renderAll();
    updateTab(currentTab);
  }

  function resetAll() {
    if (!confirm('Сбросить ВСЕ изменения?')) return;
    workingProvs = deepCopy(originalProvs);
    modifiedSet.clear();
    undoStack = {};
    selectedProvId = null; selectedVertexIdx = null; selectedCityRef = null;
    newProvPoints = [];
    renderAll();
    updateTab(currentTab);
    showProps(null);
    showToast('Сброшено', 'info');
  }

  // ── Rendering ────────────────────────────────────────────────────────
  function renderAll() {
    renderProvinces();
    renderLabels();
    renderCityDots();
    renderFrontLine();
    renderVertexHandles();
    renderNewProvPreview();
  }

  function renderProvinces() {
    const g = document.getElementById('ed-prov-group');
    if (!g) return;
    g.innerHTML = '';

    workingProvs.forEach(prov => {
      const pts = parsePoints(prov.points);
      const isSel = prov.id === selectedProvId;
      const isMod = modifiedSet.has(prov.id);

      // Fill
      const fill = document.createElementNS(SVG_NS, 'polygon');
      fill.setAttribute('points', serializePoints(pts));
      fill.setAttribute('fill', isSel
        ? 'rgba(68,120,220,0.25)'
        : provColor(prov) + 'cc');
      fill.setAttribute('stroke', isSel ? '#6090ff' : isMod ? '#44c890' : '#1a2040');
      fill.setAttribute('stroke-width', isSel ? '2.5' : '1');
      fill.setAttribute('stroke-opacity', isSel ? '1' : '0.7');
      fill.style.cursor = 'pointer';
      fill.setAttribute('id', 'ed-prov-poly-' + prov.id);
      fill.addEventListener('click', e => {
        e.stopPropagation();
        if (currentTool === 'select') {
          selectProvince(prov.id);
        } else if (currentTool === 'add-city') {
          const pt = toSVG(e);
          beginAddCity(prov.id, pt.x, pt.y);
        } else if (currentTool === 'front-line') {
          // handle in mousedown
        }
      });
      g.appendChild(fill);

      // Mod indicator
      if (isMod) {
        const bb = bboxOf(pts);
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', bb.cx); dot.setAttribute('cy', bb.cy - bb.h * 0.3);
        dot.setAttribute('r', '3');
        dot.setAttribute('fill', '#44c890');
        dot.setAttribute('pointer-events', 'none');
        g.appendChild(dot);
      }
    });
  }

  function renderLabels() {
    const g = document.getElementById('ed-labels-group');
    if (!g) return;
    g.innerHTML = '';
    workingProvs.forEach(prov => {
      const pts = parsePoints(prov.points);
      const bb  = bboxOf(pts);

      const emoji = document.createElementNS(SVG_NS, 'text');
      emoji.setAttribute('x', bb.cx); emoji.setAttribute('y', bb.cy - 8);
      emoji.setAttribute('text-anchor', 'middle');
      emoji.setAttribute('font-size', '12');
      emoji.setAttribute('pointer-events', 'none');
      emoji.textContent = prov.emoji || '';
      g.appendChild(emoji);

      const lbl = document.createElementNS(SVG_NS, 'text');
      lbl.setAttribute('x', bb.cx); lbl.setAttribute('y', bb.cy + 8);
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('font-size', '8');
      lbl.setAttribute('fill', prov.id === selectedProvId ? '#c0d8ff' : '#8899aa');
      lbl.setAttribute('font-family', 'ComicSansPixel, monospace');
      lbl.setAttribute('pointer-events', 'none');
      lbl.textContent = prov.name;
      g.appendChild(lbl);
    });
  }

  function renderCityDots() {
    const g = document.getElementById('ed-cities-layer');
    if (!g) return;
    g.innerHTML = '';

    workingProvs.forEach(prov => {
      (prov.cities || []).forEach(city => {
        const isSel = selectedCityRef && selectedCityRef.cityId === city.id;

        // Glow
        const glow = document.createElementNS(SVG_NS, 'circle');
        glow.setAttribute('cx', city.x); glow.setAttribute('cy', city.y);
        glow.setAttribute('r', '10');
        glow.setAttribute('fill', isSel ? 'rgba(255,220,80,0.2)' : 'rgba(200,200,100,0.1)');
        glow.setAttribute('pointer-events', 'none');
        g.appendChild(glow);

        // Dot
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', city.x); dot.setAttribute('cy', city.y);
        dot.setAttribute('r', isSel ? '6' : '4');
        dot.setAttribute('fill', isSel ? '#ffd060' : '#d4c050');
        dot.setAttribute('stroke', '#080a10'); dot.setAttribute('stroke-width', '1.5');
        dot.style.cursor = 'pointer';
        dot.setAttribute('id', 'ed-city-' + city.id);
        dot.addEventListener('click', e => {
          e.stopPropagation();
          selectCity(prov.id, city.id);
        });
        dot.addEventListener('mousedown', e => {
          if (e.button !== 0) return;
          e.preventDefault(); e.stopPropagation();
          selectCity(prov.id, city.id);
          dragState = { type: 'city', provId: prov.id, cityId: city.id };
        });
        g.appendChild(dot);

        // Label
        const lbl = document.createElementNS(SVG_NS, 'text');
        lbl.setAttribute('x', city.x); lbl.setAttribute('y', city.y + 16);
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('font-size', '8');
        lbl.setAttribute('fill', isSel ? '#ffd060' : '#8a7a30');
        lbl.setAttribute('font-family', 'ComicSansPixel, monospace');
        lbl.setAttribute('pointer-events', 'none');
        lbl.textContent = city.name;
        g.appendChild(lbl);
      });
    });
  }

  function renderFrontLine() {
    const g = document.getElementById('ed-front-layer');
    if (!g) return;
    g.innerHTML = '';

    // Draw province fill overlay: red-tint for revolution, blue-tint for government.
    // Province ownership is binary — no per-province front line within a province.
    workingProvs.forEach(prov => {
      const pts = parsePoints(prov.points);
      const isRev = (prov.control || 0) >= 50;

      const fill = document.createElementNS(SVG_NS, 'polygon');
      fill.setAttribute('points', prov.points);
      fill.setAttribute('fill',         isRev ? '#cc3030' : '#2050aa');
      fill.setAttribute('fill-opacity',  '0.22');
      fill.setAttribute('stroke',        isRev ? '#e04040' : '#4080e0');
      fill.setAttribute('stroke-width',  '1');
      fill.setAttribute('stroke-opacity','0.45');
      fill.setAttribute('pointer-events', 'none');
      g.appendChild(fill);

      if (currentTool === 'front-line') {
        // Click-to-toggle handle at province centre
        const bbox = bboxOf(pts);
        const btn = document.createElementNS(SVG_NS, 'circle');
        btn.setAttribute('cx', bbox.cx); btn.setAttribute('cy', bbox.cy);
        btn.setAttribute('r', '10');
        btn.setAttribute('fill',         isRev ? '#cc3030' : '#2050aa');
        btn.setAttribute('fill-opacity',  '0.7');
        btn.setAttribute('stroke',        '#d4a017');
        btn.setAttribute('stroke-width',  '1.5');
        btn.style.cursor = 'pointer';
        btn.setAttribute('title', isRev ? 'Революция' : 'Режим');
        btn.addEventListener('click', e => {
          e.preventDefault(); e.stopPropagation();
          prov.control = isRev ? 0 : 100;
          modifiedSet.add(prov.id);
          renderFrontLine();
          // Sync front tab list if open
          const row = document.getElementById('ed-frow-' + prov.id);
          if (row) _updateFrontRow(prov, row);
        });
        g.appendChild(btn);

        const lbl = document.createElementNS(SVG_NS, 'text');
        lbl.setAttribute('x', bbox.cx); lbl.setAttribute('y', bbox.cy + 4);
        lbl.setAttribute('font-size', '9'); lbl.setAttribute('fill', '#fff');
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('font-family', 'ComicSansPixel, monospace');
        lbl.setAttribute('pointer-events', 'none');
        lbl.textContent = isRev ? '\u0420' : '\u0420\u0435\u0436';
        g.appendChild(lbl);
      }
    });
  }

  function renderVertexHandles() {
    const g = document.getElementById('ed-vertex-layer');
    if (!g) return;
    g.innerHTML = '';

    if (!selectedProvId || currentTool !== 'select') return;
    const prov = workingProvs.find(p => p.id === selectedProvId);
    if (!prov) return;

    const pts = parsePoints(prov.points);

    // Edge midpoints (add vertex)
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 14) continue;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;

      const m = document.createElementNS(SVG_NS, 'circle');
      m.setAttribute('cx', mx); m.setAttribute('cy', my);
      m.setAttribute('r', '5');
      m.setAttribute('fill', 'rgba(60,200,100,0.3)');
      m.setAttribute('stroke', '#44ee88'); m.setAttribute('stroke-width', '1');
      m.style.cursor = 'cell';

      const ei = i;
      m.addEventListener('click', e => {
        e.stopPropagation();
        insertVertex(prov.id, ei, { x: Math.round(mx), y: Math.round(my) });
      });
      g.appendChild(m);

      // "+" cross
      [[mx-2.5,my,mx+2.5,my],[mx,my-2.5,mx,my+2.5]].forEach(([x1,y1,x2,y2]) => {
        const l = document.createElementNS(SVG_NS,'line');
        l.setAttribute('x1',x1); l.setAttribute('y1',y1);
        l.setAttribute('x2',x2); l.setAttribute('y2',y2);
        l.setAttribute('stroke','#44ee88'); l.setAttribute('stroke-width','1.2');
        l.setAttribute('pointer-events','none');
        g.appendChild(l);
      });
    }

    // Vertex handles
    pts.forEach((pt, idx) => {
      const isSel = idx === selectedVertexIdx;

      if (isSel) {
        const ring = document.createElementNS(SVG_NS, 'circle');
        ring.setAttribute('cx', pt.x); ring.setAttribute('cy', pt.y);
        ring.setAttribute('r', '11');
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', '#ff6060'); ring.setAttribute('stroke-width', '1.5');
        ring.setAttribute('pointer-events', 'none');
        g.appendChild(ring);
      }

      const h = document.createElementNS(SVG_NS, 'circle');
      h.setAttribute('cx', pt.x); h.setAttribute('cy', pt.y);
      h.setAttribute('r', '6');
      h.setAttribute('fill', isSel ? '#ff6060' : '#f0c040');
      h.setAttribute('stroke', '#07090d'); h.setAttribute('stroke-width', '1.5');
      h.style.cursor = 'grab';

      h.addEventListener('mousedown', e => {
        e.preventDefault(); e.stopPropagation();
        selectedVertexIdx = idx;
        dragState = { type: 'vertex', provId: prov.id, ptIdx: idx };
        renderVertexHandles();
        showProvinceProps(prov.id);
      });
      h.addEventListener('contextmenu', e => {
        e.preventDefault(); e.stopPropagation();
        deleteVertex(prov.id, idx);
      });
      g.appendChild(h);

      // Coord label
      const cl = document.createElementNS(SVG_NS,'text');
      cl.setAttribute('x', pt.x + 8); cl.setAttribute('y', pt.y - 7);
      cl.setAttribute('font-size','8'); cl.setAttribute('font-family','ComicSansPixel, monospace');
      cl.setAttribute('fill', isSel ? '#ff9999' : '#4a6080');
      cl.setAttribute('pointer-events','none');
      cl.textContent = `${Math.round(pt.x)},${Math.round(pt.y)}`;
      g.appendChild(cl);
    });
  }

  function renderNewProvPreview() {
    const g = document.getElementById('ed-newprov-layer');
    if (!g) return;
    g.innerHTML = '';
    if (currentTool !== 'new-prov' || newProvPoints.length === 0) return;

    const allPts = newProvHover
      ? [...newProvPoints, newProvHover]
      : newProvPoints;

    // Draw polygon preview
    if (allPts.length >= 2) {
      const preview = document.createElementNS(SVG_NS, 'polygon');
      preview.setAttribute('points', serializePoints(allPts));
      preview.setAttribute('fill', 'rgba(100,200,100,0.12)');
      preview.setAttribute('stroke', '#44cc88');
      preview.setAttribute('stroke-width', '1.5');
      preview.setAttribute('stroke-dasharray', '5,3');
      preview.setAttribute('pointer-events', 'none');
      g.appendChild(preview);
    }

    // Vertices placed so far
    newProvPoints.forEach((pt, i) => {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y);
      c.setAttribute('r', '5'); c.setAttribute('fill', '#44cc88');
      c.setAttribute('stroke', '#080a10'); c.setAttribute('stroke-width', '1');
      c.setAttribute('pointer-events', 'none');
      g.appendChild(c);

      const t = document.createElementNS(SVG_NS, 'text');
      t.setAttribute('x', pt.x + 7); t.setAttribute('y', pt.y + 3);
      t.setAttribute('font-size', '8'); t.setAttribute('fill', '#44cc88');
      t.setAttribute('font-family', 'ComicSansPixel, monospace'); t.setAttribute('pointer-events', 'none');
      t.textContent = i;
      g.appendChild(t);
    });

    // Cursor hover point
    if (newProvHover) {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', newProvHover.x); c.setAttribute('cy', newProvHover.y);
      c.setAttribute('r', '4'); c.setAttribute('fill', 'rgba(68,200,136,0.5)');
      c.setAttribute('pointer-events', 'none');
      g.appendChild(c);
    }
  }

  // ── Tools ─────────────────────────────────────────────────────────────
  function setTool(tool) {
    currentTool = tool;
    setActiveTool(tool);

    const names = {
      'select':     'ВЫБОР ВЕРШИН',
      'add-city':   'ДОБАВИТЬ ГОРОД',
      'front-line': 'ЛИНИЯ ФРОНТА',
      'new-prov':   'НОВАЯ ПРОВИНЦИЯ'
    };
    const el = document.getElementById('ed-tool-name');
    if (el) el.textContent = names[tool] || tool;

    if (tool !== 'select') {
      selectedVertexIdx = null;
    }
    if (tool !== 'new-prov') {
      newProvPoints = [];
      newProvHover = null;
    }

    renderAll();

    // Show tool-specific hints in props
    if (tool === 'add-city') {
      document.getElementById('ed-props-panel').innerHTML = `
        <div class="ed-props-section">
          <div class="ed-props-title">🏙 ДОБАВИТЬ ГОРОД</div>
          <div class="ed-vertex-info">
            Кликните на любую провинцию на карте.<br>
            Город будет создан в этой точке.<br>
            Затем задайте имя и характеристики.
          </div>
        </div>`;
    } else if (tool === 'front-line') {
      document.getElementById('ed-props-panel').innerHTML = `
        <div class="ed-props-section">
          <div class="ed-props-title">⚔ ЛИНИЯ ФРОНТА</div>
          <div class="ed-vertex-info">
            Тяните жёлтые маркеры на карте влево/вправо.<br>
            Или используйте ползунки на вкладке ФРОНТ.<br><br>
            Левее = больше Революции (↑контроль)<br>
            Правее = больше Режима (↓контроль)
          </div>
        </div>`;
      showTab('front');
    } else if (tool === 'new-prov') {
      showNewProvHint();
    }
  }

  function setActiveTool(tool) {
    document.querySelectorAll('.ed-tool').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tool') === tool);
    });
  }

  // ── Tabs ──────────────────────────────────────────────────────────────
  function showTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.ed-stab').forEach(b => b.classList.remove('active'));
    const tabMap = { provinces: 'ed-stab-prov', cities: 'ed-stab-cities', front: 'ed-stab-front' };
    const el = document.getElementById(tabMap[tab]);
    if (el) el.classList.add('active');
    updateTab(tab);
  }

  function updateTab(tab) {
    const c = document.getElementById('ed-sidebar-content');
    if (!c) return;
    c.innerHTML = '';
    if (tab === 'provinces') renderProvincesTab(c);
    else if (tab === 'cities') renderCitiesTab(c);
    else renderFrontTab(c);
  }

  function renderProvincesTab(c) {
    // "New province" button
    const addBtn = document.createElement('button');
    addBtn.className = 'ed-add-btn';
    addBtn.textContent = '+ НОВАЯ ПРОВИНЦИЯ';
    addBtn.onclick = () => setTool('new-prov');
    c.appendChild(addBtn);

    workingProvs.forEach(prov => {
      const item = document.createElement('div');
      item.className = 'ed-prov-item' + (prov.id === selectedProvId ? ' active' : '');
      item.innerHTML = `
        <span class="ed-prov-emoji">${prov.emoji || '🗺'}</span>
        <div class="ed-prov-info">
          <div class="ed-prov-name">${prov.name}</div>
          <div class="ed-prov-id">[${prov.id}]</div>
        </div>`;
      item.onclick = () => { setTool('select'); selectProvince(prov.id); };
      c.appendChild(item);
    });
  }

  function renderCitiesTab(c) {
    const addBtn = document.createElement('button');
    addBtn.className = 'ed-add-btn';
    addBtn.textContent = '+ ДОБАВИТЬ ГОРОД';
    addBtn.onclick = () => setTool('add-city');
    c.appendChild(addBtn);

    workingProvs.forEach(prov => {
      (prov.cities || []).forEach(city => {
        const isSel = selectedCityRef && selectedCityRef.cityId === city.id;
        const item = document.createElement('div');
        item.className = 'ed-city-item' + (isSel ? ' active' : '');
        item.innerHTML = `
          <div>
            <div class="ed-city-name">🏙 ${city.name}</div>
            <div class="ed-city-prov">📍 ${prov.name}</div>
          </div>`;
        item.onclick = () => selectCity(prov.id, city.id);
        c.appendChild(item);
      });
    });
  }

  function renderFrontTab(c) {
    const info = document.createElement('div');
    info.className = 'ed-front-info';
    info.innerHTML = `<b>Начальные стороны провинций</b><br>
      Контроль определяется по городам. Выберите сторону для каждой провинции.`;
    c.appendChild(info);

    workingProvs.forEach(prov => {
      const isRev = (prov.control || 0) >= 50;
      const row = document.createElement('div');
      row.className = 'ed-ctrl-row';
      row.id = 'ed-frow-' + prov.id;
      row.innerHTML = `
        <span class="ed-ctrl-name" title="${prov.name}">${prov.emoji || ''} ${prov.name}</span>
        <div class="ed-side-btns">
          <button class="ed-side-rev${isRev ? ' active' : ''}"
            onclick="MainEditor._setProvSide('${prov.id}', 100)">🔴 Революция</button>
          <button class="ed-side-gov${isRev ? '' : ' active'}"
            onclick="MainEditor._setProvSide('${prov.id}', 0)">🔵 Режим</button>
        </div>`;
      c.appendChild(row);
    });
  }

  // ── Status bar ────────────────────────────────────────────────────────
  function updateStatus() {
    const pn = document.getElementById('ed-prov-count');
    const cn = document.getElementById('ed-city-count');
    if (pn) pn.textContent = workingProvs.length;
    if (cn) {
      let total = 0;
      workingProvs.forEach(p => { total += (p.cities || []).length; });
      cn.textContent = total;
    }
  }

  // ── Select ────────────────────────────────────────────────────────────
  function selectProvince(id) {
    selectedProvId    = id;
    selectedVertexIdx = null;
    selectedCityRef   = null;
    renderProvinces();
    renderLabels();
    renderVertexHandles();
    showProvinceProps(id);
    updateTab(currentTab);
    updateStatus();
  }

  function selectCity(provId, cityId) {
    selectedCityRef = { provId, cityId };
    selectedProvId  = provId;
    selectedVertexIdx = null;
    renderCityDots();
    showCityProps(provId, cityId);
    updateTab(currentTab);
  }

  // ── Props panels ──────────────────────────────────────────────────────
  function showProps(type) {
    const p = document.getElementById('ed-props-panel');
    if (!p) return;
    if (!type) {
      p.innerHTML = `<div class="ed-props-empty">
        Выберите провинцию<br><br>
        <span style="color:#333;font-size:9px;line-height:1.9">
          🟡 Вершина — drag перемещение<br>
          ПКМ вершины — удалить<br>
          ★ на ребре — добавить вершину<br>
          Ctrl+Z — отменить<br>
          Del — удалить вершину<br>
          ↑↓←→ — сдвинуть вершину
        </span>
      </div>`;
    }
  }

  function showProvinceProps(id) {
    const p   = document.getElementById('ed-props-panel');
    if (!p) return;
    const prov = workingProvs.find(x => x.id === id);
    if (!prov) return;

    const pts = parsePoints(prov.points);

    p.innerHTML = `
      <div class="ed-props-section">
        <div class="ed-props-title">⚙ ПРОВИНЦИЯ: ${prov.name}</div>
        <div class="ed-vertex-info">
          [${prov.id}] · ${pts.length} вершин
          ${modifiedSet.has(prov.id) ? ' · <span style="color:#44c890">изм.</span>' : ''}
        </div>
        <div class="ed-field">
          <label>НАЗВАНИЕ</label>
          <input id="ep-name" type="text" value="${escHtml(prov.name)}" maxlength="40"/>
        </div>
        <div class="ed-field">
          <label>ID</label>
          <input id="ep-id" type="text" value="${escHtml(prov.id)}" maxlength="30" style="color:#448"/>
        </div>
        <div class="ed-field">
          <label>ОПИСАНИЕ</label>
          <textarea id="ep-desc" rows="2">${escHtml(prov.desc || '')}</textarea>
        </div>
        <div class="ed-field">
          <label>EMOJI</label>
          <input id="ep-emoji" type="text" value="${prov.emoji || ''}" maxlength="3"/>
        </div>
        <div class="ed-field">
          <label>ТИП</label>
          <select id="ep-type">
            ${['capital','industrial','agricultural','mountain','border','port','forest'].map(t =>
              `<option value="${t}" ${prov.type === t ? 'selected' : ''}>${t}</option>`
            ).join('')}
          </select>
        </div>
        <div class="ed-field">
          <label>ЗАВОДЫ</label>
          <input id="ep-factories" type="number" min="0" max="20" value="${prov.factories || 0}"/>
        </div>
        <div class="ed-field">
          <label>СТРАТЕГ. ЦЕННОСТЬ</label>
          <input id="ep-strategic" type="number" min="0" max="10" value="${prov.strategic || 5}"/>
        </div>
        <div class="ed-field">
          <label>УКРЕПЛЕНИЯ</label>
          <input id="ep-fort" type="number" min="0" max="10" value="${prov.fortification || 0}"/>
        </div>
        <div class="ed-field">
          <label>НАЧАЛЬНАЯ СТОРОНА</label>
          <div style="display:flex;gap:6px;margin-top:4px">
            <button id="ep-side-rev" class="ed-side-rev${(prov.control||0)>=50?' active':''}" style="flex:1"
              onclick="MainEditor._setProvSide('${prov.id}',100)">🔴 Революция</button>
            <button id="ep-side-gov" class="ed-side-gov${(prov.control||0)<50?' active':''}" style="flex:1"
              onclick="MainEditor._setProvSide('${prov.id}',0)">🔵 Режим</button>
          </div>
        </div>
        <button class="ed-save-btn" onclick="MainEditor._saveProvProps('${prov.id}')">💾 СОХРАНИТЬ</button>
        <button class="ed-del-btn" onclick="MainEditor._deleteProvince('${prov.id}')">🗑 УДАЛИТЬ ПРОВИНЦИЮ</button>
      </div>
      <div class="ed-props-section">
        <div class="ed-props-title">ВЕРШИНЫ ПОЛИГОНА</div>
        ${selectedVertexIdx !== null && pts[selectedVertexIdx]
          ? `<div class="ed-vertex-info">
              ▶ Вершина [${selectedVertexIdx}]: <b style="color:#f0c040">${Math.round(pts[selectedVertexIdx].x)},${Math.round(pts[selectedVertexIdx].y)}</b>
             </div>` : ''}
        <div class="ed-vertex-info">
          Del / ПКМ — удалить вершину<br>
          ↑↓←→ — сдвиг (Ctrl=5px)<br>
          Ctrl+Z — отменить
        </div>
      </div>
    `;

    // Range listener removed — side buttons use onclick="MainEditor._setProvSide"
  }

  function showCityProps(provId, cityId) {
    const p = document.getElementById('ed-props-panel');
    if (!p) return;
    const prov = workingProvs.find(x => x.id === provId);
    if (!prov) return;
    const city = (prov.cities || []).find(c => c.id === cityId);
    if (!city) return;

    p.innerHTML = `
      <div class="ed-props-section">
        <div class="ed-props-title">🏙 ГОРОД: ${city.name}</div>
        <div class="ed-vertex-info">📍 Провинция: ${prov.name}<br>Координаты: ${Math.round(city.x)},${Math.round(city.y)}</div>
        <div class="ed-field">
          <label>НАЗВАНИЕ</label>
          <input id="ec-name" type="text" value="${escHtml(city.name)}" maxlength="40"/>
        </div>
        <div class="ed-field">
          <label>ТИП</label>
          <select id="ec-type">
            ${['capital','industrial','agricultural','fortress','port','mountain'].map(t =>
              `<option value="${t || 'industrial'}" ${city.type === t ? 'selected' : ''}>${t}</option>`
            ).join('')}
          </select>
        </div>
        <div class="ed-field">
          <label>ОПИСАНИЕ</label>
          <textarea id="ec-desc" rows="2">${escHtml(city.desc || '')}</textarea>
        </div>
        <div class="ed-field">
          <label>НАСЕЛЕНИЕ (тыс.)</label>
          <input id="ec-pop" type="number" min="1" max="5000" value="${city.population || 100}"/>
        </div>
        <button class="ed-save-btn" onclick="MainEditor._saveCityProps('${provId}','${cityId}')">💾 СОХРАНИТЬ</button>
        <button class="ed-del-btn"  onclick="MainEditor._deleteCity('${provId}','${cityId}')">🗑 УДАЛИТЬ ГОРОД</button>
      </div>
    `;
  }

  function showNewProvHint() {
    const p = document.getElementById('ed-props-panel');
    if (!p) return;
    p.innerHTML = `
      <div class="ed-newprov-hint">
        <b>Создание новой провинции:</b><br><br>
        Кликайте на карте для добавления вершин полигона.<br>
        Минимум 3 вершины.<br><br>
        <kbd style="background:#1a1d24;padding:2px 5px;border:1px solid #333">Enter</kbd> или
        кнопка «ЗАВЕРШИТЬ» — закрыть полигон.<br>
        <kbd style="background:#1a1d24;padding:2px 5px;border:1px solid #333">Esc</kbd> — отменить.
      </div>
      <button class="ed-finish-btn" onclick="MainEditor._finishNewProv()">✔ ЗАВЕРШИТЬ</button>
      <button class="ed-cancel-btn" onclick="MainEditor._cancelNewProv()">✕ ОТМЕНИТЬ</button>
      <div id="ed-newprov-form" style="display:none">
        <div class="ed-props-section">
          <div class="ed-props-title">ПАРАМЕТРЫ ПРОВИНЦИИ</div>
          <div class="ed-field"><label>НАЗВАНИЕ</label><input id="enp-name" type="text" value="Новая провинция" maxlength="40"/></div>
          <div class="ed-field"><label>ID</label><input id="enp-id" type="text" maxlength="30"/></div>
          <div class="ed-field">
            <label>ТИП</label>
            <select id="enp-type">
              ${['capital','industrial','agricultural','mountain','border','port','forest'].map(t =>
                `<option value="${t}">${t}</option>`
              ).join('')}
            </select>
          </div>
          <div class="ed-field"><label>EMOJI</label><input id="enp-emoji" type="text" value="🗺" maxlength="3"/></div>
          <div class="ed-field"><label>ЗАВОДЫ</label><input id="enp-factories" type="number" min="0" max="20" value="2"/></div>
          <div class="ed-field"><label>СТРАТЕГ. ЦЕННОСТЬ</label><input id="enp-strategic" type="number" min="0" max="10" value="5"/></div>
          <div class="ed-field"><label>УКРЕПЛЕНИЯ</label><input id="enp-fort" type="number" min="0" max="10" value="2"/></div>
          <div class="ed-field"><label>НАСЕЛЕНИЕ (тыс.)</label><input id="enp-pop" type="number" min="1" max="5000" value="200"/></div>
          <div class="ed-field"><label>КОНТРОЛЬ (нач.%)</label><input id="enp-ctrl" type="range" min="0" max="100" value="50"/></div>
          <button class="ed-save-btn" onclick="MainEditor._createNewProv()">✔ СОЗДАТЬ</button>
        </div>
      </div>
    `;
  }

  function showNewProvForm() {
    const form = document.getElementById('ed-newprov-form');
    if (form) form.style.display = 'block';
    // Suggest an ID
    const bb = bboxOf(newProvPoints);
    const suggestId = 'prov_' + Math.round(bb.cx) + '_' + Math.round(bb.cy);
    const idInput = document.getElementById('enp-id');
    if (idInput) idInput.value = suggestId;
  }

  // ── Events ────────────────────────────────────────────────────────────
  function onSVGClick(e) {
    if (dragState) return; // was a drag
    const pt = toSVG(e);

    if (currentTool === 'new-prov') {
      newProvPoints.push({ x: Math.round(pt.x), y: Math.round(pt.y) });
      if (newProvPoints.length >= 3) {
        showNewProvForm();
      }
      renderNewProvPreview();
      return;
    }

    if (currentTool === 'select') {
      // Click on background — deselect
      const prov = getProvAtPoint(pt);
      if (!prov) {
        selectedProvId = null; selectedVertexIdx = null;
        renderProvinces(); renderLabels(); renderVertexHandles();
        showProps(null);
      }
    }
  }

  function onSVGMouseDown(e) {
    if (e.button !== 0) return;
  }

  function onSVGMouseMove(e) {
    if (currentTool === 'new-prov') {
      newProvHover = toSVG(e);
      renderNewProvPreview();
    }
  }

  function onSVGContextMenu(e) {
    e.preventDefault();
  }

  function onDocMouseMove(e) {
    if (!dragState) return;

    if (dragState.type === 'vertex') {
      const pt = toSVG(e);
      const snap = e.ctrlKey ? 5 : 1;
      const nx = Math.round(Math.max(0, Math.min(800, pt.x)) / snap) * snap;
      const ny = Math.round(Math.max(0, Math.min(520, pt.y)) / snap) * snap;
      const prov = workingProvs.find(p => p.id === dragState.provId);
      if (!prov) return;
      const pts = parsePoints(prov.points);
      pts[dragState.ptIdx] = { x: nx, y: ny };
      prov.points = serializePoints(pts);
      const bb = bboxOf(pts);
      prov.cx = Math.round(bb.cx); prov.cy = Math.round(bb.cy);
      modifiedSet.add(prov.id);
      renderProvinces();
      renderLabels();
      renderVertexHandles();
      renderFrontLine();
      showProvinceProps(prov.id);
    }

    if (dragState.type === 'city') {
      const pt = toSVG(e);
      const prov = workingProvs.find(p => p.id === dragState.provId);
      if (!prov) return;
      const city = (prov.cities || []).find(c => c.id === dragState.cityId);
      if (!city) return;
      city.x = Math.round(pt.x);
      city.y = Math.round(pt.y);
      modifiedSet.add(prov.id);
      renderCityDots();
    }

    // front-line drag removed — province side is now a binary toggle (click to flip)
  }

  function onDocMouseUp() {
    dragState  = null;
    frontDrag  = null;
  }

  function onKeyDown(e) {
    const tag = document.activeElement.tagName;
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      if (currentTool === 'new-prov') {
        cancelNewProv();
      } else {
        selectedProvId = null; selectedVertexIdx = null; selectedCityRef = null;
        renderAll(); showProps(null);
      }
      return;
    }

    if (e.key === 'Enter' && currentTool === 'new-prov' && !inInput) {
      e.preventDefault();
      _finishNewProv();
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput) {
      if (selectedProvId !== null && selectedVertexIdx !== null) {
        e.preventDefault();
        deleteVertex(selectedProvId, selectedVertexIdx);
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      undoLast();
      return;
    }

    // Arrow nudge
    if (selectedProvId !== null && selectedVertexIdx !== null && !inInput) {
      const d = e.ctrlKey ? 5 : 1;
      const dirs = {
        ArrowLeft:  [-d, 0], ArrowRight: [d, 0],
        ArrowUp:    [0, -d], ArrowDown:  [0, d]
      };
      if (dirs[e.key]) {
        e.preventDefault();
        const [dx, dy] = dirs[e.key];
        const prov = workingProvs.find(p => p.id === selectedProvId);
        const pts  = parsePoints(prov.points);
        const pt   = pts[selectedVertexIdx];
        pts[selectedVertexIdx] = {
          x: Math.round(Math.max(0, Math.min(800, pt.x + dx))),
          y: Math.round(Math.max(0, Math.min(520, pt.y + dy)))
        };
        prov.points = serializePoints(pts);
        modifiedSet.add(prov.id);
        renderProvinces(); renderVertexHandles(); renderFrontLine();
        showProvinceProps(prov.id);
      }
    }
  }

  // ── Vertex edit operations ────────────────────────────────────────────
  function pushUndo(provId) {
    if (!undoStack[provId]) undoStack[provId] = [];
    const prov = workingProvs.find(p => p.id === provId);
    undoStack[provId].push(parsePoints(prov.points));
    if (undoStack[provId].length > 30) undoStack[provId].shift();
  }

  function undoLast() {
    if (!selectedProvId) return;
    const stack = undoStack[selectedProvId];
    if (!stack || !stack.length) { showToast('Нечего отменять', 'info'); return; }
    const prov = workingProvs.find(p => p.id === selectedProvId);
    const prev = stack.pop();
    prov.points = serializePoints(prev);
    const bb = bboxOf(prev);
    prov.cx = Math.round(bb.cx); prov.cy = Math.round(bb.cy);
    selectedVertexIdx = null;
    modifiedSet.add(selectedProvId);
    renderProvinces(); renderLabels(); renderVertexHandles(); renderFrontLine();
    showProvinceProps(selectedProvId);
  }

  function deleteVertex(provId, idx) {
    const prov = workingProvs.find(p => p.id === provId);
    const pts  = parsePoints(prov.points);
    if (pts.length <= 3) { showToast('Минимум 3 вершины', 'bad'); return; }
    pushUndo(provId);
    pts.splice(idx, 1);
    prov.points = serializePoints(pts);
    modifiedSet.add(provId);
    selectedVertexIdx = null;
    renderProvinces(); renderLabels(); renderVertexHandles(); renderFrontLine();
    showProvinceProps(provId);
    showToast('Вершина удалена', 'info');
  }

  function insertVertex(provId, afterIdx, pt) {
    const prov = workingProvs.find(p => p.id === provId);
    pushUndo(provId);
    const pts = parsePoints(prov.points);
    pts.splice(afterIdx + 1, 0, pt);
    prov.points = serializePoints(pts);
    modifiedSet.add(provId);
    selectedVertexIdx = afterIdx + 1;
    renderProvinces(); renderLabels(); renderVertexHandles(); renderFrontLine();
    showProvinceProps(provId);
    showToast(`Вершина добавлена (${pt.x},${pt.y})`, 'good');
  }

  // ── City operations ───────────────────────────────────────────────────
  function beginAddCity(provId, x, y) {
    const prov = workingProvs.find(p => p.id === provId);
    if (!prov) return;
    const cityId = genCityId(provId);
    if (!prov.cities) prov.cities = [];
    const newCity = {
      id:         cityId,
      name:       'Новый город',
      x:          Math.round(x),
      y:          Math.round(y),
      population: 100,
      type:       'industrial',
      typeLabel:  'ИНДУСТРИЯ',
      desc:       'Описание нового города.'
    };
    prov.cities.push(newCity);
    modifiedSet.add(provId);
    selectCity(provId, cityId);
    renderCityDots();
    updateTab(currentTab);
    updateStatus();
    showToast('Город добавлен — заполните параметры', 'good');
  }

  // ── New province operations ───────────────────────────────────────────
  function cancelNewProv() {
    newProvPoints = [];
    newProvHover  = null;
    renderNewProvPreview();
    setTool('select');
    showProps(null);
  }

  // ── Public save/delete callbacks ──────────────────────────────────────
  function _saveProvProps(provId) {
    const prov = workingProvs.find(p => p.id === provId);
    if (!prov) return;
    const g = id => document.getElementById(id);
    if (g('ep-name'))      prov.name         = g('ep-name').value;
    if (g('ep-desc'))      prov.desc         = g('ep-desc').value;
    if (g('ep-emoji'))     prov.emoji        = g('ep-emoji').value;
    if (g('ep-type'))      prov.type         = g('ep-type').value;
    if (g('ep-factories')) prov.factories    = parseInt(g('ep-factories').value) || 0;
    if (g('ep-strategic')) prov.strategic    = parseInt(g('ep-strategic').value) || 5;
    if (g('ep-fort'))      prov.fortification= parseInt(g('ep-fort').value)      || 0;
    // side is 0 (government) or 100 (revolution); ep-ctrl removed
    if (prov) prov.control = prov.control; // keep existing value — changed via _setProvSide
    modifiedSet.add(provId);
    renderProvinces(); renderLabels(); renderFrontLine();
    updateTab(currentTab);
    showToast('Провинция сохранена', 'good');
  }

  function _deleteProvince(provId) {
    if (!confirm('Удалить провинцию ' + provId + '?')) return;
    const idx = workingProvs.findIndex(p => p.id === provId);
    if (idx < 0) return;
    workingProvs.splice(idx, 1);
    selectedProvId = null; selectedVertexIdx = null;
    modifiedSet.delete(provId);
    renderAll(); updateTab(currentTab); showProps(null); updateStatus();
    showToast('Провинция удалена', 'info');
  }

  function _saveCityProps(provId, cityId) {
    const prov = workingProvs.find(p => p.id === provId);
    if (!prov) return;
    const city = (prov.cities || []).find(c => c.id === cityId);
    if (!city) return;
    const g = id => document.getElementById(id);
    if (g('ec-name')) city.name       = g('ec-name').value;
    if (g('ec-type')) { city.type = g('ec-type').value; city.typeLabel = city.type.toUpperCase(); }
    if (g('ec-desc')) city.desc       = g('ec-desc').value;
    if (g('ec-pop'))  city.population = parseInt(g('ec-pop').value) || 100;
    modifiedSet.add(provId);
    renderCityDots(); updateTab(currentTab);
    showToast('Город сохранён', 'good');
  }

  function _deleteCity(provId, cityId) {
    if (!confirm('Удалить город?')) return;
    const prov = workingProvs.find(p => p.id === provId);
    if (!prov) return;
    prov.cities = (prov.cities || []).filter(c => c.id !== cityId);
    modifiedSet.add(provId);
    selectedCityRef = null;
    renderCityDots(); updateTab(currentTab); showProps(null); updateStatus();
    showToast('Город удалён', 'info');
  }

  function _finishNewProv() {
    if (newProvPoints.length < 3) {
      showToast('Нужно минимум 3 точки', 'bad');
      return;
    }
    showNewProvForm();
  }

  function _cancelNewProv() { cancelNewProv(); }

  function _createNewProv() {
    if (newProvPoints.length < 3) { showToast('Нужно минимум 3 точки', 'bad'); return; }
    const g = id => document.getElementById(id);
    const rawId = (g('enp-id') && g('enp-id').value.trim()) || genProvId();
    const provId = rawId.replace(/\s+/g, '_').toLowerCase();
    // Check for duplicate
    if (workingProvs.find(p => p.id === provId)) {
      showToast('ID уже существует', 'bad'); return;
    }
    const pts = newProvPoints;
    const bb  = bboxOf(pts);
    const newProv = {
      id:           provId,
      name:         g('enp-name')      ? g('enp-name').value      : 'Новая провинция',
      type:         g('enp-type')      ? g('enp-type').value      : 'agricultural',
      typeLabel:    'РЕГИОН',
      emoji:        g('enp-emoji')     ? g('enp-emoji').value     : '🗺',
      points:       serializePoints(pts),
      cx:           Math.round(bb.cx),
      cy:           Math.round(bb.cy),
      population:   g('enp-pop')       ? parseInt(g('enp-pop').value)       : 200,
      factories:    g('enp-factories') ? parseInt(g('enp-factories').value) : 2,
      food:         3,
      fortification:g('enp-fort')      ? parseInt(g('enp-fort').value)      : 2,
      strategic:    g('enp-strategic') ? parseInt(g('enp-strategic').value) : 5,
      control:      g('enp-ctrl')      ? parseInt(g('enp-ctrl').value)      : 50,
      garrison:     100,
      resources:    { iron: 2, coal: 2, food: 2, goods: 0 },
      buildings:    [],
      desc:         'Новая провинция.',
      cities:       []
    };
    workingProvs.push(newProv);
    modifiedSet.add(provId);
    newProvPoints = [];
    newProvHover  = null;
    setTool('select');
    selectProvince(provId);
    updateTab('provinces'); showTab('provinces');
    updateStatus();
    showToast('Провинция "' + newProv.name + '" создана', 'good');
  }

  // ── Zoom ──────────────────────────────────────────────────────────────
  let zoomInit = false;
  function initZoom() {
    if (zoomInit) return;
    zoomInit = true;
    const wrap = document.getElementById('ed-map-wrap');
    const svg  = document.getElementById('ed-svg');
    if (!wrap || !svg) return;

    function getVB() {
      const vb = svg.viewBox.baseVal;
      return { x: vb.x, y: vb.y, w: vb.width, h: vb.height };
    }
    function setVB(x, y, w, h) {
      w = Math.max(160, Math.min(800, w));
      h = w * (520 / 800);
      x = Math.max(0, Math.min(800 - w, x));
      y = Math.max(0, Math.min(520 - h, y));
      svg.setAttribute('viewBox', `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    }

    wrap.addEventListener('wheel', e => {
      e.preventDefault();
      const rect  = svg.getBoundingClientRect();
      const vb    = getVB();
      const mx    = vb.x + (e.clientX - rect.left) * (vb.w / rect.width);
      const my    = vb.y + (e.clientY - rect.top)  * (vb.h / rect.height);
      const factor= e.deltaY > 0 ? 1.18 : (1 / 1.18);
      const nw    = vb.w * factor;
      const ratio = nw / vb.w;
      setVB(mx - (mx - vb.x) * ratio, my - (my - vb.y) * ratio, nw, nw * (520/800));
    }, { passive: false });

    wrap.addEventListener('dblclick', () => {
      svg.setAttribute('viewBox', '0 0 800 520');
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, type) {
    // Use game UI toast if available, else fallback
    if (window.UI && UI.showToast) { UI.showToast(msg, type); return; }
    let tc = document.getElementById('toast-container');
    if (!tc) {
      tc = document.createElement('div');
      tc.id = 'toast-container';
      document.body.appendChild(tc);
    }
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    tc.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  // ── Public API ────────────────────────────────────────────────────────
  /** Update a front-tab row after a side change. */
  function _updateFrontRow(prov, row) {
    const isRev = (prov.control || 0) >= 50;
    const rBtn = row.querySelector('.ed-side-rev');
    const gBtn = row.querySelector('.ed-side-gov');
    if (rBtn) rBtn.classList.toggle('active', isRev);
    if (gBtn) gBtn.classList.toggle('active', !isRev);
  }

  /** Set province side: side = 100 (revolution) or 0 (government). */
  function _setProvSide(provId, side) {
    const prov = workingProvs.find(p => p.id === provId);
    if (!prov) return;
    prov.control = side ? 100 : 0;
    modifiedSet.add(provId);
    renderFrontLine();
    const rBtn = document.getElementById('ep-side-rev');
    const gBtn = document.getElementById('ep-side-gov');
    if (rBtn) rBtn.classList.toggle('active', side === 100);
    if (gBtn) gBtn.classList.toggle('active', side === 0);
    const row = document.getElementById('ed-frow-' + provId);
    if (row) _updateFrontRow(prov, row);
  }

  return {
    open,
    back,
    apply,
    resetAll,
    setTool,
    showTab,
    // Public callbacks from inline HTML
    _saveProvProps,
    _deleteProvince,
    _saveCityProps,
    _deleteCity,
    _finishNewProv,
    _cancelNewProv,
    _createNewProv,
    _setProvSide
  };
})();
