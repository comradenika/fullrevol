/**
 * РЕВОЛЮЦИЯ — Military System v1
 * Unit management, combat mechanics, army grouping, AI
 *
 * Units (подразделения):
 *   Infantry  🪖  maxHealth 500, speed 55, 1000 бойцов на подразделение
 *   Artillery 💣  maxHealth 300, speed 28
 *
 * Stats per unit:
 *   health     0–500    — текущее здоровье; 0 = уничтожено
 *   equipment  0–100    — боеприпасы; 0 = нет оснащения
 *   armor      0–100    — броня/возможность держать оборону
 *   morale     1–100    — боевой дух
 *   experience 1–1000   — опыт; +2 за каждые 60 боевых тиков (≈1ч)
 *
 * Armor mechanics:
 *   Броня тратится медленнее здоровья.
 *   При armor < 20 подразделение начинает отход.
 *   Чем ниже броня < 20, тем больше урона здоровью.
 *
 * Combat ranges:
 *   Перестрелка (ranged) – 8 хитбоксов = 128 SVG-px
 *   Резня    (melee)   – 2 хитбокса  = 32 SVG-px
 */

const MilitarySystem = (() => {
  'use strict';

  // ─── Constants ────────────────────────────────────────────────────────────
  const HITBOX        = 16;
  const RANGED_RANGE  = 8 * HITBOX;   // 128 px
  const MELEE_RANGE   = 2 * HITBOX;   // 32  px
  const GOV_DETECT    = 340;          // px  — gov AI detection radius
  const GOV_SPAWN_T   = 45;           // ticks between gov reinforcements

  // ─── Unit type definitions ────────────────────────────────────────────────
  const UNIT_TYPES = {
    infantry: {
      name: 'Пехота',      emoji: '🪖', size: 1000,
      maxHealth: 500,      speed: 55,
      attack: 12,          rangedMult: 0.80, meleeMult: 1.00,
      armorStart: 100,     moraleStart: 60
    },
    artillery: {
      name: 'Артиллерия', emoji: '💣', size: 1000,
      maxHealth: 300,      speed: 28,
      attack: 28,          rangedMult: 1.80, meleeMult: 0.20,
      armorStart: 80,      moraleStart: 55
    }
  };

  // ─── State ────────────────────────────────────────────────────────────────
  let _units     = {};        // id → unit object
  let _armies    = {};        // id → army object
  let _sel       = new Set(); // selected revolution unit IDs
  let _uid       = 1;         // unit id counter
  let _aid       = 1;         // army id counter
  let _govTick      = 0;         // spawn counter
  let _indicators   = {};       // provId → {status,count,x,y}
  let _encircleTick = 0;         // counter for encirclement checks (every 5 ticks)

  // ─── Sub-tick interpolation state ────────────────────────────────────────
  let _lastTickMs     = 0;    // performance.now() at end of last gameTick
  let _tickIntervalMs = 1500; // measured ms between consecutive gameTicks

  // ─── Government AI strategic state ────────────────────────────────────────
  let _govPhase   = 'hold';   // hold | push | flank | regroup | blitz
  let _govTarget  = null;     // target province id
  let _govEvalAge = 0;        // ticks since last strategic evaluation
  const AI_EVAL_T = 22;       // re-evaluate every N ticks
  const MAX_GOV   = 72;       // max gov units on map

  // ─── Unit factory ─────────────────────────────────────────────────────────
  function mkUnit(type, side, x, y) {
    const def = UNIT_TYPES[type];
    if (!def) return null;
    const u = {
      id:          'u' + (_uid++),
      type, side,
      x, y,
      health:      def.maxHealth,
      maxHealth:   def.maxHealth,
      equipment:   100,
      armor:       def.armorStart,
      morale:      def.moraleStart + Math.floor(Math.random() * 20),
      experience:  1,
      stance:      'balanced',   // aggressive | balanced | careful
      combatMode:  'ranged',     // ranged | melee
      state:       'idle',       // idle | moving | fighting | retreating
      target:      null,         // enemy unit id
      dest:        null,         // {x,y} movement destination
      armyId:      null,
      combatTicks: 0,
      retreatDir:  null,
      retreatAge:  0,
      lastHitAge:  99,
      encircled:   false   // true when cut off from faction's supply line
    };
    _units[u.id] = u;
    return u;
  }

  function killUnit(id) {
    const u = _units[id];
    if (!u) return;
    if (u.armyId && _armies[u.armyId]) {
      const arr = _armies[u.armyId].unitIds;
      const idx = arr.indexOf(id);
      if (idx !== -1) arr.splice(idx, 1);
    }
    _sel.delete(id);
    delete _units[id];
  }

  // ─── Army factory ─────────────────────────────────────────────────────────
  function mkArmy(side, name) {
    const a = {
      id:             'a' + (_aid++),
      name:           name || ('Армия ' + _aid),
      side,
      generalId:      null,
      unitIds:        [],
      stance:         'balanced',
      combatMode:     'ranged',
      autoControl:    false,
      coherence:      100,
      frontLinePts:   null,   // [{x,y}] — линия обороны
      attackLinePts:  null    // [{x,y}] — линия наступления
    };
    _armies[a.id] = a;
    return a;
  }

  function assignToArmy(uid, aid) {
    const u = _units[uid], a = _armies[aid];
    if (!u || !a) return;
    if (u.armyId && _armies[u.armyId]) {
      const old = _armies[u.armyId].unitIds;
      old.splice(old.indexOf(uid), 1);
    }
    u.armyId = aid;
    if (!a.unitIds.includes(uid)) a.unitIds.push(uid);
  }

  // ─── Deploy from player ───────────────────────────────────────────────────
  function deployUnit(type, x, y) {
    if (typeof Game === 'undefined' || !Game.state) return null;
    const s    = Game.state;
    const cost = { infantry: 1, artillery: 2 }[type] || 1;
    const manp = 30; // армейских единиц на подразделение

    if (s.resources.treasury < cost)
      return { error: 'Недостаточно средств в казне' };
    if ((s.resources.military || 0) < manp)
      return { error: 'Недостаточно людских ресурсов (нужно 30 ед. армии)' };

    s.resources.treasury = Math.max(0, s.resources.treasury - cost);
    s.resources.military = Math.max(0, s.resources.military - manp);

    const u = mkUnit(type, 'revolution', x, y);
    if (typeof UI !== 'undefined') {
      UI.showToast(`${UNIT_TYPES[type].emoji} ${UNIT_TYPES[type].name} развёрнута!`, 'good');
      UI.addLog(`Подразделение ${UNIT_TYPES[type].emoji} ${UNIT_TYPES[type].name} развёрнуто (${Math.round(x)}, ${Math.round(y)}).`, 'good');
    }
    return u;
  }

  // ─── Geometry ─────────────────────────────────────────────────────────────
  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function moveTowards(u, tx, ty) {
    const def    = UNIT_TYPES[u.type];
    const dx = tx - u.x, dy = ty - u.y;
    const d  = Math.hypot(dx, dy);
    if (d < 3) return true;
    const step = Math.min(d, def.speed * 0.0165);
    u.x = Math.max(10, Math.min(790, u.x + (dx / d) * step));
    u.y = Math.max(10, Math.min(510, u.y + (dy / d) * step));
    return false;
  }

  // ─── Combat ───────────────────────────────────────────────────────────────
  function doCombat(att, def) {
    const uDef  = UNIT_TYPES[att.type];
    const eqF   = Math.max(0.1,  att.equipment   / 100);
    const morF  = 0.5 + att.morale        / 200;
    const expF  = 1.0 + (att.experience   / 1000) * 0.5;
    const modeM = att.combatMode === 'ranged' ? uDef.rangedMult : uDef.meleeMult;
    const atkS  = att.stance === 'aggressive' ? 1.30 : att.stance === 'careful' ? 0.70 : 1.00;
    const defS  = def.stance === 'careful'    ? 0.75 : def.stance === 'aggressive' ? 1.20 : 1.00;

    const base      = uDef.attack * modeM * eqF * morF * expF * atkS;

    // Armor absorbs up to 60% of damage while > 0
    const armorAbs  = (def.armor / 100) * 0.60;
    // Extra damage when armor < 20 (armour broken)
    const armorPen  = def.armor < 20 ? (20 - def.armor) * 0.06 : 0;

    const healthDmg = Math.max(0.15, base * (1 - armorAbs) * (1 + armorPen) / defS);
    const armorDmg  = base * 0.10; // armor drains ~10× slower than health

    def.health      = Math.max(0, def.health    - healthDmg);
    def.armor       = Math.max(0, def.armor     - armorDmg);
    def._hitTime    = performance.now(); // used by renderer for time-based flash
    att.equipment   = Math.max(0, att.equipment - 0.80);

    // Morale effects
    if (def.health < def.maxHealth * 0.4)
      def.morale = Math.max(1, def.morale - 0.7);
    att.morale = Math.min(100, att.morale + 0.05);

    // Experience: +2 per 60 ticks in combat
    att.combatTicks++;
    if (att.combatTicks % 60 === 0)
      att.experience = Math.min(1000, att.experience + 2);

    // Retreat trigger
    if (def.armor < 20 && def.state !== 'retreating') startRetreat(def);
  }

  function startRetreat(u) {
    u.state   = 'retreating';
    u.target  = null;
    u.morale  = Math.max(1, u.morale - 12);

    // Direction: away from enemy centroid
    const enemies = Object.values(_units).filter(e => e.side !== u.side && e.health > 0);
    let rx = 0, ry = -1;
    if (enemies.length) {
      let ex = 0, ey = 0;
      enemies.forEach(e => { ex += e.x; ey += e.y; });
      ex /= enemies.length; ey /= enemies.length;
      const len = Math.hypot(u.x - ex, u.y - ey) || 1;
      rx = (u.x - ex) / len;
      ry = (u.y - ey) / len;
    }
    u.retreatDir = { dx: rx, dy: ry };
    u.retreatAge = 0;
  }

  function handleRetreat(u) {
    const def  = UNIT_TYPES[u.type];
    if (u.retreatDir) {
      const step = def.speed * 0.0165 * 1.6;
      u.x = Math.max(10, Math.min(790, u.x + u.retreatDir.dx * step));
      u.y = Math.max(10, Math.min(510, u.y + u.retreatDir.dy * step));
    }
    u.retreatAge++;
    u.armor = Math.min(100, u.armor + 0.13);

    // Pressure from nearby enemies during retreat
    const near = Object.values(_units)
      .filter(e => e.side !== u.side && e.health > 0 && dist(e, u) < RANGED_RANGE * 2);
    if (near.length) {
      u.health = Math.max(0, u.health - 0.35 * near.length);
      u.morale = Math.max(1, u.morale - 0.18);
    }

    // End retreat when safe
    if (u.retreatAge > 30 && !near.length) {
      u.state      = 'idle';
      u.retreatDir = null;
      u.retreatAge = 0;
    }
  }

  function recover(u) {
    const def  = UNIT_TYPES[u.type];
    u.health    = Math.min(def.maxHealth, u.health    + 0.60);
    u.armor     = Math.min(100,           u.armor     + 0.50);
    u.equipment = Math.min(100,           u.equipment + 0.28);
    const base  = 50 + (u.experience / 1000) * 30;
    if (u.morale < base) u.morale = Math.min(base, u.morale + 0.40);
  }

  // ─── Encirclement helpers ─────────────────────────────────────────────────

  /**
   * Returns the province that physically contains unit u (bbox-based).
   * Falls back to null if no province matches.
   */
  function getUnitProvince(u) {
    if (typeof Game === 'undefined' || !Game.state) return null;
    if (typeof MapRenderer === 'undefined') return null;
    for (const prov of Game.state.provinces) {
      const bb = MapRenderer.getProvinceBBox(prov.id);
      if (!bb) continue;
      if (u.x >= bb.x && u.x <= bb.x + bb.width &&
          u.y >= bb.y && u.y <= bb.y + bb.height) return prov;
    }
    return null;
  }

  /**
   * Returns true when the unit is cut off from its side's contiguous territory.
   * Uses province-adjacency BFS: a unit is encircled when neither its province
   * nor any reachable province (through same-side provinces) belongs to the
   * largest connected body of friendly territories.
   */
  function isUnitEncircled(u) {
    if (typeof Game === 'undefined' || !Game.state) return false;
    const getN  = Game.getNeighborIds || (() => []);
    const provs = Game.state.provinces;

    const unitProv = getUnitProvince(u);
    if (!unitProv) return false;

    const friendlyIds = new Set(provs.filter(p => p.capitalCitySide === u.side).map(p => p.id));
    if (!friendlyIds.size) return true;

    // Build connected components among friendly provinces
    const visited  = new Set();
    let   largest  = new Set();
    for (const startId of friendlyIds) {
      if (visited.has(startId)) continue;
      const comp = new Set();
      const q    = [startId];
      while (q.length) {
        const id = q.shift();
        if (comp.has(id)) continue;
        comp.add(id); visited.add(id);
        for (const nid of getN(id)) {
          if (!comp.has(nid) && friendlyIds.has(nid)) q.push(nid);
        }
      }
      if (comp.size > largest.size) largest = comp;
    }

    // Unit in a friendly province → encircled only if that province is an island
    if (friendlyIds.has(unitProv.id)) return !largest.has(unitProv.id);

    // Unit in enemy territory → encircled if no adjacent province is in main body
    for (const nid of getN(unitProv.id)) {
      if (largest.has(nid)) return false;
    }
    return true;
  }

  /**
   * Compute own vs enemy effective strength within `radius` px of unit u.
   * Returns { own, enemy, ratio }.
   */
  function computeLocalStrength(u, radius) {
    let own = 0, enemy = 0;
    Object.values(_units).forEach(e => {
      if (e.health <= 0) return;
      if (dist(u, e) > radius) return;
      const s = (e.health / e.maxHealth) * (e.armor / 100 + 0.05);
      if (e.side === u.side) own += s; else enemy += s;
    });
    return { own, enemy, ratio: own / (enemy + 0.05) };
  }

  // ─── Government AI — STRATEGIC LAYER ─────────────────────────────────────

  // Province strategic value (used when choosing attack targets)
  function _provValue(prov) {
    const typeVal = { capital: 10, fortress: 8, port: 7, industrial: 6, border: 5 };
    return (typeVal[prov.type] || 3) + ((prov.strategic || 0) * 0.25);
  }

  // Sum of unit strength present inside a province bounding-box
  function _provStrength(provId, side) {
    const bb = (typeof MapRenderer !== 'undefined') ? MapRenderer.getProvinceBBox(provId) : null;
    if (!bb) return 0;
    return Object.values(_units).filter(u =>
      u.side === side && u.health > 0 &&
      u.x >= bb.x && u.x <= bb.x + bb.width &&
      u.y >= bb.y && u.y <= bb.y + bb.height
    ).reduce((s, u) => s + (u.health / u.maxHealth) * (u.armor / 100 + 0.05), 0);
  }

  // Total battlefield strength for a side
  function _totalStr(side) {
    return Object.values(_units)
      .filter(u => u.side === side && u.health > 0)
      .reduce((s, u) => s + (u.health / u.maxHealth) * (u.armor / 100 + 0.05), 0);
  }

  // Pick best rev province to attack (mode: 'weakest' | 'highest')
  function _pickAttackTarget(mode) {
    if (typeof Game === 'undefined' || !Game.state) return null;
    const provs   = Game.state.provinces;
    const revIds  = new Set(provs.filter(p => p.control >= 50).map(p => p.id));
    const govIds  = new Set(provs.filter(p => p.control <  50).map(p => p.id));
    const getN    = Game.getNeighborIds || (() => []);

    // Front-line rev provinces: adjacent to at least one gov province
    const cands = provs.filter(p => revIds.has(p.id) && getN(p.id).some(n => govIds.has(n)));
    if (!cands.length) return null;

    if (mode === 'highest') {
      return cands.reduce((b, p) => _provValue(p) > _provValue(b) ? p : b).id;
    }
    // weakest: lowest (revStrength / value) → easiest to crack
    return cands.reduce((b, p) => {
      const s  = _provStrength(p.id, 'revolution') / (_provValue(p) + 0.1);
      const bs = _provStrength(b.id, 'revolution') / (_provValue(b) + 0.1);
      return s < bs ? p : b;
    }).id;
  }

  // Pick most threatened gov province (lowest govStr / value)
  function _pickDefendTarget() {
    if (typeof Game === 'undefined' || !Game.state) return null;
    const provs  = Game.state.provinces;
    const revIds = new Set(provs.filter(p => p.control >= 50).map(p => p.id));
    const govIds = new Set(provs.filter(p => p.control <  50).map(p => p.id));
    const getN   = Game.getNeighborIds || (() => []);

    const at_risk = provs.filter(p => govIds.has(p.id) && getN(p.id).some(n => revIds.has(n)));
    if (!at_risk.length) return null;
    return at_risk.reduce((b, p) => {
      const s  = _provStrength(p.id, 'government') / (_provValue(p) + 0.1);
      const bs = _provStrength(b.id, 'government') / (_provValue(b) + 0.1);
      return s < bs ? p : b;
    }).id;
  }

  // Strategic evaluation — sets phase and target
  function _govStrategicEval() {
    const revStr  = _totalStr('revolution');
    const govStr  = _totalStr('government');
    const ratio   = govStr / (revStr + 0.1);

    const govUnits    = Object.values(_units).filter(u => u.side === 'government' && u.health > 0);
    const batteredPct = govUnits.length
      ? govUnits.filter(u => (u.health / u.maxHealth) < 0.38 || u.armor < 22).length / govUnits.length
      : 0;

    if (batteredPct > 0.55) {
      // Half the army is battered — fall back and heal
      _govPhase  = 'regroup';
      _govTarget = null;

    } else if (ratio > 2.2) {
      // Overwhelming advantage — go all-in
      _govPhase  = 'blitz';
      _govTarget = _pickAttackTarget('highest');

    } else if (ratio > 1.3) {
      // Good advantage — push weakest point or flank
      const r = Math.random();
      if      (r < 0.50) { _govPhase = 'push';  _govTarget = _pickAttackTarget('weakest'); }
      else if (r < 0.75) { _govPhase = 'flank'; _govTarget = _pickAttackTarget('weakest'); }
      else               { _govPhase = 'push';  _govTarget = _pickAttackTarget('highest'); }

    } else if (ratio < 0.70) {
      // Gov is losing — defend key provinces
      _govPhase  = 'hold';
      _govTarget = _pickDefendTarget();

    } else {
      // Roughly balanced — hold + small opportunistic probes
      _govPhase  = Math.random() < 0.35 ? 'push' : 'hold';
      _govTarget = _govPhase === 'push' ? _pickAttackTarget('weakest') : _pickDefendTarget();
    }
  }

  // Find best enemy target in range (prefer wounded)
  function _bestEnemy(u, enemies, range) {
    let best = null, bestScore = Infinity;
    enemies.forEach(e => {
      const d = dist(u, e);
      if (d > range) return;
      const score = d * 0.55 - (1 - e.health / e.maxHealth) * 90;
      if (score < bestScore) { bestScore = score; best = e; }
    });
    return best;
  }

  // Move unit toward a province.
  // For government units targeting a revolution province, redirect them to
  // the nearest government province that borders the target instead of
  // marching into enemy territory.
  function _moveToProvince(u, provId) {
    if (typeof Game === 'undefined' || !Game.state) return;
    const p = Game.state.provinces.find(q => q.id === provId);
    if (!p) return;

    // If gov unit is being told to move to a rev province, redirect to the
    // nearest gov province adjacent to that rev province.
    if (u.side === 'government' && p.control >= 50) {
      const getN  = Game.getNeighborIds || (() => []);
      const govBorder = getN(provId)
        .map(nid => Game.state.provinces.find(q => q.id === nid))
        .filter(q => q && q.control < 50);
      const redirect = govBorder.length
        ? govBorder.reduce((b, q) =>
            Math.hypot(u.x - q.cx, u.y - q.cy) < Math.hypot(u.x - b.cx, u.y - b.cy) ? q : b)
        : null;
      if (redirect) {
        u.dest  = { x: redirect.cx + (Math.random() - 0.5) * 20,
                    y: redirect.cy + (Math.random() - 0.5) * 20 };
        u.state = 'moving';
        u.target = null;
        return;
      }
      // No gov border province found — stay put
      return;
    }

    u.dest  = { x: p.cx + (Math.random() - 0.5) * 20, y: p.cy + (Math.random() - 0.5) * 20 };
    u.state = 'moving';
    u.target = null;
  }

  // Nearest gov province center (for regroup retreat destination)
  function _nearestGovProv(u) {
    if (typeof Game === 'undefined' || !Game.state) return null;
    const govP = Game.state.provinces.filter(p => p.control < 50);
    if (!govP.length) return null;
    return govP.reduce((b, p) => Math.hypot(u.x - p.cx, u.y - p.cy) < Math.hypot(u.x - b.cx, u.y - b.cy) ? p : b);
  }

  // ─── Per-unit government AI (TACTICAL LAYER) ──────────────────────────────
  function govUnitAI(u, all) {
    const revs = all.filter(e => e.side === 'revolution' && e.health > 0);
    const govs = all.filter(e => e.side === 'government' && e.health > 0 && e !== u);

    // ── Local tactical override (precedes phase-based logic) ──────────────
    const localRange = RANGED_RANGE * 2; // 256px
    const lb         = computeLocalStrength(u, localRange);
    const nearRevs   = revs.filter(e => dist(u, e) < localRange);

    // Tactical retreat: local enemy dominance — fall back regardless of phase
    if (lb.ratio < 0.45 && nearRevs.length > 0 && u.state !== 'retreating') {
      startRetreat(u);
      return;
    }
    // Local breakthrough: dominant locally — push aggressively
    if (lb.ratio > 2.0 && nearRevs.length > 0) {
      u.stance = 'aggressive';
      const tgt = _bestEnemy(u, revs, RANGED_RANGE * 3.0);
      if (tgt) { u.target = tgt.id; u.state = 'fighting'; return; }
    }

    // Artillery always uses ranged mode; try to stay ~70px behind nearest infantry ally
    if (u.type === 'artillery') {
      u.combatMode = 'ranged';
      const allies = govs.filter(g => g.type === 'infantry');
      if (allies.length && (u.state === 'idle' || u.state === 'moving')) {
        const near = allies.reduce((a, b) => dist(u, a) < dist(u, b) ? a : b);
        const d = dist(u, near);
        if (d > 85) {
          // Follow nearest infantry, keeping 60px gap
          const dx = near.x - u.x, dy = near.y - u.y;
          const l  = Math.hypot(dx, dy) || 1;
          u.dest  = { x: u.x + (dx / l) * (d - 60), y: u.y + (dy / l) * (d - 60) };
          u.state = 'moving';
          u.target = null;
          return;
        }
      }
    }

    // Infantry can use melee when enemy is very close
    if (u.type === 'infantry') {
      const nearestEnemy = revs.reduce((b, e) => (b === null || dist(u, e) < dist(u, b)) ? e : b, null);
      if (nearestEnemy && dist(u, nearestEnemy) < 40) u.combatMode = 'melee';
      else u.combatMode = 'ranged';
    }

    // Keep valid existing target
    if (u.target) {
      const t = _units[u.target];
      if (t && t.health > 0 && t.side === 'revolution') return;
    }

    // ── Phase-based behaviour ──────────────────────────────────────────────
    switch (_govPhase) {

      case 'regroup': {
        u.stance = 'careful';
        const safe = _nearestGovProv(u);
        if (safe) {
          const d = Math.hypot(u.x - safe.cx, u.y - safe.cy);
          if (d > 30) _moveToProvince(u, safe.id);
          else {
            // At safe province — hold and shoot back only if attacked
            const tgt = _bestEnemy(u, revs, RANGED_RANGE * 0.8);
            if (tgt) { u.target = tgt.id; u.state = 'fighting'; }
          }
        }
        return;
      }

      case 'blitz': {
        u.stance = 'aggressive';
        const tgt = _bestEnemy(u, revs, GOV_DETECT * 1.8);
        if (tgt) { u.target = tgt.id; u.state = 'fighting'; }
        else if (_govTarget) _moveToProvince(u, _govTarget);
        return;
      }

      case 'push': {
        u.stance = 'balanced';
        // Attack enemies within detection, else advance toward target
        const tgt = _bestEnemy(u, revs, GOV_DETECT);
        if (tgt) { u.target = tgt.id; u.state = 'fighting'; }
        else if (_govTarget) {
          // Artillery stays back, infantry pushes
          if (u.type === 'infantry') _moveToProvince(u, _govTarget);
        }
        return;
      }

      case 'flank': {
        u.stance = 'balanced';
        const tgt = _bestEnemy(u, revs, GOV_DETECT);
        if (tgt) { u.target = tgt.id; u.state = 'fighting'; }
        else if (_govTarget) {
          // Each unit angles slightly to one side (jitter makes a natural flanking spread)
          if (u.type === 'infantry') _moveToProvince(u, _govTarget);
        }
        return;
      }

      case 'hold':
      default: {
        // Defend assigned province / near current position
        u.stance = u.type === 'artillery' ? 'careful' : 'balanced';
        const range = u.type === 'artillery' ? RANGED_RANGE : GOV_DETECT;
        const tgt = _bestEnemy(u, revs, range);
        if (tgt) { u.target = tgt.id; u.state = 'fighting'; }
        else if (_govTarget) {
          // Reinforce the most threatened gov province if not already close
          const p = Game && Game.state && Game.state.provinces.find(q => q.id === _govTarget);
          if (p && Math.hypot(u.x - p.cx, u.y - p.cy) > 60) _moveToProvince(u, _govTarget);
        }
        return;
      }
    }
  }

  // ─── Player army auto-control ─────────────────────────────────────────────
  function armyAutoControl(army, all) {
    army.unitIds.forEach(uid => {
      const u = _units[uid];
      if (!u || u.health <= 0 || u.state === 'fighting' || u.state === 'retreating') return;

      if (army.attackLinePts && army.attackLinePts.length) {
        u.dest  = { ...army.attackLinePts[0] };
        u.state = 'moving';
      } else {
        const govs = all.filter(e => e.side === 'government' && e.health > 0);
        if (!govs.length) return;
        const nn = govs.reduce((b, e) => dist(u, e) < dist(u, b) ? e : b);
        if (dist(u, nn) < GOV_DETECT * 1.5) { u.target = nn.id; u.state = 'fighting'; }
      }
    });
  }

  /**
   * Autonomous tactical AI for idle revolution units.
   * Evaluates local strength balance and either:
   *   – advances / creates breakthrough when locally dominant,
   *   – retreats when significantly outnumbered locally.
   * Fires only for idle units; fighting/retreating/moving units are skipped.
   */
  function revUnitTacticalAI(u, enemies) {
    if (!enemies.length) return;
    const localRange = RANGED_RANGE * 2; // 256px tactical awareness radius
    const lb         = computeLocalStrength(u, localRange);
    const nearEnemies = enemies.filter(e => dist(u, e) < localRange);

    if (!nearEnemies.length) {
      // No nearby threat — try to close with the general front if army has no orders
      const nearest = enemies.reduce(
        (b, e) => (b === null || dist(u, e) < dist(u, b)) ? e : b, null
      );
      // Only advance if no army gives orders and there's a target within scouting range
      if (nearest && dist(u, nearest) < GOV_DETECT * 2 && u.armyId === null) {
        const tgt = _bestEnemy(u, enemies, GOV_DETECT * 2);
        if (tgt) { u.target = tgt.id; u.state = 'fighting'; }
      }
      return;
    }

    // ── Tactical retreat: locally outnumbered ──────────────────────────────
    if (lb.ratio < 0.55) {
      startRetreat(u);
      return;
    }

    // ── Breakthrough / advance: locally dominant ───────────────────────────
    const tgtRange = lb.ratio > 1.8 ? RANGED_RANGE * 3.5 : RANGED_RANGE; // breakthrough reach
    const tgt = _bestEnemy(u, enemies, tgtRange);
    if (tgt) {
      u.target = tgt.id;
      u.state  = 'fighting';
      u.stance = lb.ratio > 2.5 ? 'aggressive' : (lb.ratio > 1.5 ? 'balanced' : 'careful');
    }
  }

  // ─── Main tick ────────────────────────────────────────────────────────────
  function gameTick() {
    if (typeof Game === 'undefined' || !Game.state || Game.state.paused) return;

    // ── Measure real tick interval for sub-tick interpolation ────────────
    const _tNow = performance.now();
    if (_lastTickMs > 0) _tickIntervalMs = Math.max(50, _tNow - _lastTickMs);
    _lastTickMs = _tNow;

    const all = Object.values(_units);

    // Snapshot positions BEFORE this tick so rAF can interpolate smoothly
    all.forEach(u => { if (u.health > 0) { u._px = u.x; u._py = u.y; } });

    all.forEach(u => {
      if (u.health <= 0) return;

      switch (u.state) {
        case 'retreating':
          handleRetreat(u);
          return;

        case 'fighting': {
          const tgt = _units[u.target];
          if (!tgt || tgt.health <= 0) { u.state = 'idle'; u.target = null; return; }
          const d     = dist(u, tgt);
          const range = u.combatMode === 'ranged' ? RANGED_RANGE : MELEE_RANGE;
          if (d > range) moveTowards(u, tgt.x, tgt.y);
          else           doCombat(u, tgt);
          return;
        }

        case 'moving':
          if (!u.dest) { u.state = 'idle'; return; }
          if (moveTowards(u, u.dest.x, u.dest.y)) {
            u.dest  = null;
            u.state = 'idle';
          }
          return;

        case 'idle':
        default:
          recover(u);
          if (u.side === 'government') {
            govUnitAI(u, all);
          } else {
            const govEnemies = all.filter(e => e.side === 'government' && e.health > 0);
            revUnitTacticalAI(u, govEnemies);
          }
      }
    });

    // ── Soft separation (no more lastHitAge — flash is now time-based) ──────
    const aliveUnits = all.filter(u => u.health > 0);
    for (let i = 0; i < aliveUnits.length; i++) {
      for (let j = i + 1; j < aliveUnits.length; j++) {
        const a = aliveUnits[i], b = aliveUnits[j];
        if (a.side !== b.side) continue;
        const ddx = a.x - b.x, ddy = a.y - b.y;
        const dd  = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dd < 18 && dd > 0.5) {
          const push = (18 - dd) * 0.22 / dd;
          a.x = Math.max(10, Math.min(790, a.x + ddx * push));
          a.y = Math.max(10, Math.min(510, a.y + ddy * push));
          b.x = Math.max(10, Math.min(790, b.x - ddx * push));
          b.y = Math.max(10, Math.min(510, b.y - ddy * push));
        }
      }
    }

    // Army auto-control
    Object.values(_armies).forEach(army => {
      if (army.autoControl && army.side === 'revolution')
        armyAutoControl(army, all);
    });

    // Remove dead
    all.forEach(u => { if (u.health <= 0) killUnit(u.id); });

    // ── Encirclement detection (every 5 ticks) ───────────────────────────────
    _encircleTick++;
    if (_encircleTick >= 5) {
      _encircleTick = 0;
      const alive = Object.values(_units).filter(u => u.health > 0);
      alive.forEach(u => {
        const wasEncircled = u.encircled;
        u.encircled = isUnitEncircled(u);
        if (u.encircled && !wasEncircled && typeof UI !== 'undefined') {
          const icon = u.side === 'revolution' ? '🔴' : '🔵';
          UI.addLog(
            `${icon} Дивизия окружена — снабжение отрезано!`,
            u.side === 'revolution' ? 'bad' : 'good'
          );
        }
      });
    }

    // ── Encirclement supply penalties (every tick) ───────────────────────────
    // Surrounded units: equipment degrades rapidly, morale collapses,
    // and units suffering extreme shortages bleed health (attrition/starvation).
    Object.values(_units).forEach(u => {
      if (u.health <= 0 || !u.encircled) return;
      u.equipment = Math.max(0, u.equipment - 1.5);   // ~67 ticks to run dry
      u.morale    = Math.max(1, u.morale    - 0.8);   // morale collapses fast
      if (u.equipment < 10) {
        u.health  = Math.max(0, u.health   - 0.35);   // starvation / attrition
        u.armor   = Math.max(0, u.armor    - 0.5);    // can't maintain armour
      }
    });

    // Gov reinforcements
    _govTick++;
    if (_govTick >= GOV_SPAWN_T) { _govTick = 0; spawnGovUnit(); }

    // Province influence and battle indicators
    updateProvinceInfluence();
    updateIndicators();

    // Strategic AI evaluation (every AI_EVAL_T ticks)
    _govEvalAge++;
    if (_govEvalAge >= AI_EVAL_T) { _govEvalAge = 0; _govStrategicEval(); }
  }

  // ─── Gov spawning — near threatened front provinces ───────────────────────
  function spawnGovUnit() {
    if (typeof Game === 'undefined' || !Game.state) return;
    const provs  = Game.state.provinces;
    const govCount = Object.values(_units).filter(u => u.side === 'government').length;
    if (govCount >= MAX_GOV) return;

    // Prefer provinces that are threatened (adjacent to rev) and under-defended
    const revIds = new Set(provs.filter(p => p.control >= 50).map(p => p.id));
    const govIds = new Set(provs.filter(p => p.control <  50).map(p => p.id));
    const getN   = Game.getNeighborIds || (() => []);
    const frontGov = provs.filter(p => govIds.has(p.id) && getN(p.id).some(n => revIds.has(n)));
    const pool   = frontGov.length ? frontGov : provs.filter(p => govIds.has(p.id));
    if (!pool.length) return;

    // Weight toward underpopulated provinces
    const prov = pool.reduce((b, p) => {
      const sB = _provStrength(b.id, 'government');
      const sP = _provStrength(p.id, 'government');
      return sP < sB ? p : b;
    });

    const bb = (typeof MapRenderer !== 'undefined') ? MapRenderer.getProvinceBBox(prov.id) : null;
    if (!bb) return;
    const x = bb.x + bb.width  * (0.25 + Math.random() * 0.5);
    const y = bb.y + bb.height * (0.25 + Math.random() * 0.5);
    const type = Math.random() < 0.70 ? 'infantry' : 'artillery';
    mkUnit(type, 'government', x, y);
  }

  // ─── Province influence (THE ONLY mechanism that moves the front) ──────────
  // Control changes ONLY when military units are physically present in a province.
  // Rates per tick:  uncontested +1.20 | dominant(>1.5×) +0.60 | ahead +0.20
  // Province ownership flips when control reaches 60 (→rev) or 40 (→gov).
  function updateProvinceInfluence() {
    if (typeof Game === 'undefined' || !Game.state) return;
    Game.state.provinces.forEach(prov => {
      const bb = (typeof MapRenderer !== 'undefined') ? MapRenderer.getProvinceBBox(prov.id) : null;
      if (!bb) return;
      const inBox = Object.values(_units).filter(u =>
        u.health > 0 &&
        u.x >= bb.x && u.x <= bb.x + bb.width &&
        u.y >= bb.y && u.y <= bb.y + bb.height
      );
      const revStr = inBox.filter(u => u.side === 'revolution')
        .reduce((s, u) => s + (u.health / u.maxHealth) * ((u.armor / 100) + 0.01), 0);
      const govStr = inBox.filter(u => u.side === 'government')
        .reduce((s, u) => s + (u.health / u.maxHealth) * ((u.armor / 100) + 0.01), 0);

      let delta = 0;
      if      (revStr > 0 && govStr === 0)   delta = +1.20;
      else if (govStr > 0 && revStr === 0)   delta = -1.20;
      else if (revStr > govStr * 1.5)        delta = +0.60;
      else if (govStr > revStr * 1.5)        delta = -0.60;
      else if (revStr > govStr)              delta = +0.20;
      else if (govStr > revStr)              delta = -0.20;
      if (delta === 0) return;

      const prev = prov.control || 0;
      prov.control = Math.max(0, Math.min(100, prev + delta));

      // ── Ownership flip when control crosses 60 / 40 threshold ──────────
      const prevSide = prov.capitalCitySide || (prev >= 50 ? 'revolution' : 'government');
      let newSide = prevSide;
      if      (prov.control >= 60 && prevSide !== 'revolution') newSide = 'revolution';
      else if (prov.control <= 40 && prevSide !== 'government') newSide = 'government';

      if (newSide !== prevSide) {
        prov.capitalCitySide = newSide;
        (prov.cities || []).forEach(city => { city.side = newSide; });

        // Resource effects on ownership change
        if (typeof Game !== 'undefined' && Game.state) {
          const r = Game.state.resources;
          if (newSide === 'revolution') {
            r.stability = Math.min(100, (r.stability || 0) + 3);
            r.treasury  = Math.min(10,  (r.treasury  || 0) + 0.3);
            const pop   = (prov.cities && prov.cities[0]) ? (prov.cities[0].population || 0) : 0;
            r.military  = Math.min(1000, (r.military || 0) + pop * 0.02);
          } else {
            r.stability = Math.max(0, (r.stability || 0) - 1);
            r.treasury  = Math.max(0, (r.treasury  || 0) - 0.2);
          }
        }

        const cityName = (prov.cities && prov.cities[0]) ? prov.cities[0].name : prov.name;
        if (typeof UI !== 'undefined')
          UI.addLog(
            newSide === 'revolution'
              ? `🔴 ${prov.name} — дивизии захватили ${cityName}!`
              : `🔵 ${prov.name} — режим отбил ${cityName}!`,
            newSide === 'revolution' ? 'good' : 'bad'
          );
        if (typeof MapRenderer !== 'undefined')
          MapRenderer.showBattleIcon(prov.id, newSide === 'revolution' ? '🔴' : '🔵');
      }

      if (typeof MapRenderer !== 'undefined') MapRenderer.updateProvince(prov);
    });
  }

  // ─── Battle indicators ────────────────────────────────────────────────────
  function updateIndicators() {
    if (typeof Game === 'undefined' || !Game.state) return;
    const ni = {};
    Game.state.provinces.forEach(prov => {
      const bb = (typeof MapRenderer !== 'undefined') ? MapRenderer.getProvinceBBox(prov.id) : null;
      if (!bb) return;
      const inBox = Object.values(_units).filter(u =>
        u.health > 0 && u.state === 'fighting' &&
        u.x >= bb.x && u.x <= bb.x + bb.width &&
        u.y >= bb.y && u.y <= bb.y + bb.height
      );
      if (!inBox.length) return;
      const rv = inBox.filter(u => u.side === 'revolution').length;
      const gv = inBox.filter(u => u.side === 'government').length;
      const status = rv > gv * 1.3 ? 'rev' : gv > rv * 1.3 ? 'gov' : 'contested';
      ni[prov.id] = {
        status,
        count:  Math.min(3, inBox.length),
        x:      bb.x + bb.width  * 0.5,
        y:      bb.y + bb.height * 0.5,
        provId: prov.id
      };
    });
    _indicators = ni;
  }

  // ─── Selection ────────────────────────────────────────────────────────────
  function selectUnit(id, additive) {
    if (!additive) _sel.clear();
    const u = _units[id];
    if (u && u.side === 'revolution') _sel.add(id);
  }

  function clearSel() { _sel.clear(); }

  function boxSelect(x1, y1, x2, y2) {
    _sel.clear();
    const lx = Math.min(x1, x2), rx = Math.max(x1, x2);
    const ly = Math.min(y1, y2), ry = Math.max(y1, y2);
    Object.values(_units).forEach(u => {
      if (u.side === 'revolution' && u.x >= lx && u.x <= rx && u.y >= ly && u.y <= ry)
        _sel.add(u.id);
    });
  }

  // ─── Commands ─────────────────────────────────────────────────────────────
  function moveSel(tx, ty) {
    const arr = [..._sel];
    arr.forEach((id, i) => {
      const u = _units[id];
      if (!u || u.side !== 'revolution') return;
      const total = arr.length;
      const angle = total > 1 ? (i / total) * Math.PI * 2 : 0;
      const r     = total > 1 ? Math.min(48, total * 10) : 0;
      u.dest  = { x: tx + Math.cos(angle) * r, y: ty + Math.sin(angle) * r };
      u.state = 'moving';
      u.target = null;
    });
  }

  function attackTarget(tid) {
    const tgt = _units[tid];
    if (!tgt || tgt.side === 'revolution') return;
    _sel.forEach(id => {
      const u = _units[id];
      if (!u || u.side !== 'revolution') return;
      u.target = tid;
      u.state  = 'fighting';
      u.dest   = null;
    });
  }

  function setSelStance(s) {
    _sel.forEach(id => {
      const u = _units[id];
      if (u && u.side === 'revolution') u.stance = s;
    });
  }

  function setSelMode(m) {
    _sel.forEach(id => {
      const u = _units[id];
      if (u && u.side === 'revolution') u.combatMode = m;
    });
  }

  function groupSel() {
    if (!_sel.size) return null;
    const army = mkArmy('revolution');
    _sel.forEach(id => assignToArmy(id, army.id));
    if (typeof UI !== 'undefined') UI.showToast(`🪖 Создана ${army.name}`, 'good');
    return army;
  }

  function setArmyGeneral(armyId, generalId) {
    const army = _armies[armyId];
    if (!army) return;
    army.generalId = generalId;
    const gDef = (typeof Game !== 'undefined' && Game.getGeneralsPool)
      ? Game.getGeneralsPool().find(g => g.id === generalId) : null;
    if (!gDef) return;
    army.unitIds.forEach(uid => {
      const u = _units[uid]; if (!u) return;
      if (gDef.bonus.attackBonus)   u.morale     = Math.min(100,  u.morale     + gDef.bonus.attackBonus * 18);
      if (gDef.bonus.equipmentBonus)u.equipment  = Math.min(100,  u.equipment  + gDef.bonus.equipmentBonus);
      if (gDef.bonus.qualityBonus)  u.experience = Math.min(1000, u.experience + gDef.bonus.qualityBonus * 5);
    });
    if (typeof UI !== 'undefined') UI.showToast(`Генерал назначен в ${army.name}`, 'good');
  }

  function setArmyAutoControl(armyId, on) {
    const a = _armies[armyId];
    if (a) a.autoControl = on;
  }

  function setArmyAttackLine(armyId, pts) {
    const a = _armies[armyId];
    if (a) a.attackLinePts = pts;
  }

  // ─── Info ─────────────────────────────────────────────────────────────────
  function getSelInfo() {
    if (!_sel.size) return null;
    const us = [..._sel].map(id => _units[id]).filter(Boolean);
    if (!us.length) return null;
    const first = us[0];
    const army  = first.armyId ? _armies[first.armyId] : null;
    return {
      count:      us.length,
      units:      us,
      army,
      avgHealth:  us.reduce((s, u) => s + u.health / u.maxHealth * 100, 0) / us.length,
      avgEquip:   us.reduce((s, u) => s + u.equipment, 0)   / us.length,
      avgArmor:   us.reduce((s, u) => s + u.armor,     0)   / us.length,
      avgMorale:  us.reduce((s, u) => s + u.morale,    0)   / us.length,
      avgExp:     us.reduce((s, u) => s + u.experience, 0)  / us.length,
      stance:     first.stance,
      combatMode: first.combatMode
    };
  }

  // ─── Reset ────────────────────────────────────────────────────────────────
  function reset() {
    _units  = {};
    _armies = {};
    _sel    = new Set();
    _uid    = 1;
    _aid    = 1;
    _govTick        = 0;
    _encircleTick   = 0;
    _indicators     = {};
    _govPhase       = 'hold';
    _govTarget      = null;
    _govEvalAge     = 0;
    _lastTickMs     = 0;
    _tickIntervalMs = 1500;
  }

  // ─── Spawn initial frontline units ────────────────────────────────────────
  function spawnFrontlineUnits() {
    if (typeof Game === 'undefined' || !Game.state) return;
    const provs   = Game.state.provinces;
    const provMap = {};
    provs.forEach(p => { provMap[p.id] = p; });

    // Province bounding box — from MapRenderer cache or parsed from points string
    function getBBox(prov) {
      if (typeof MapRenderer !== 'undefined' && MapRenderer.getProvinceBBox) {
        const bb = MapRenderer.getProvinceBBox(prov.id);
        if (bb) return bb;
      }
      if (!prov.points) return null;
      const pts = prov.points.trim().split(/\s+/).map(s => {
        const [x, y] = s.split(',').map(Number); return { x, y };
      });
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }

    const MARGIN      = 14;  // px safety margin from bbox edge
    const BORDER_PUSH = 0.78; // fraction of distance to push toward the border
    const SPREAD_STEP = 20;   // px between units along perpendicular axis
    const getNeigh    = Game.getNeighborIds || (() => []);

    const doneRevProvs = new Set();
    const doneGovProvs = new Set();

    provs.forEach(prov => {
      const bb = getBBox(prov);
      if (!bb) return;

      const isRev = prov.control >= 50;

      getNeigh(prov.id).forEach(nid => {
        const nb   = provMap[nid];
        if (!nb) return;
        const nbBB = getBBox(nb);
        if (!nbBB) return;

        const nbIsRev = nb.control >= 50;
        if (isRev === nbIsRev) return; // same political side — skip

        const revProv = isRev ? prov : nb;
        const govProv = isRev ? nb   : prov;
        const bbRev   = isRev ? bb   : nbBB;
        const bbGov   = isRev ? nbBB : bb;

        // Shared helper: spawn SPAWN_COUNT units near the border of a province
        // facing the opposing province. Uses direction vectors so it works
        // regardless of how the bboxes are oriented relative to each other.
        function spawnNearBorder(sourceProv, targetProv, sourceBB, side, count) {
          const cx  = sourceProv.cx, cy = sourceProv.cy;
          const dx  = targetProv.cx - cx;
          const dy  = targetProv.cy - cy;
          const len = Math.hypot(dx, dy) || 1;
          const ndx = dx / len, ndy = dy / len;

          // Max distance we can push inside sourceBB without hitting MARGIN
          const halfW = sourceBB.width  * 0.5;
          const halfH = sourceBB.height * 0.5;
          const tMax  = Math.min(
            ndx !== 0 ? (halfW - MARGIN) / Math.abs(ndx) : Infinity,
            ndy !== 0 ? (halfH - MARGIN) / Math.abs(ndy) : Infinity
          );
          const push = isFinite(tMax) ? tMax * BORDER_PUSH : Math.min(halfW, halfH) * 0.6;

          // Perpendicular axis for unit spread
          const px = -ndy, py = ndx;

          for (let i = 0; i < count; i++) {
            const offset = (i - (count - 1) / 2) * SPREAD_STEP;
            const rx = cx + ndx * push + px * offset;
            const ry = cy + ndy * push + py * offset;
            // Clamp tightly inside the bbox so no unit ends up outside its province
            const sx = Math.max(sourceBB.x + MARGIN, Math.min(sourceBB.x + sourceBB.width  - MARGIN, rx));
            const sy = Math.max(sourceBB.y + MARGIN, Math.min(sourceBB.y + sourceBB.height - MARGIN, ry));
            const type = (i === count - 1 && Math.random() < (side === 'government' ? 0.55 : 0.45))
              ? 'artillery' : 'infantry';
            mkUnit(type, side, sx, sy);
          }
        }

        // ── Revolution units: face the government province ──────────────
        if (!doneRevProvs.has(revProv.id)) {
          doneRevProvs.add(revProv.id);
          spawnNearBorder(revProv, govProv, bbRev, 'revolution', 4);
        }

        // ── Government units: face the revolution province ──────────────
        if (!doneGovProvs.has(govProv.id)) {
          doneGovProvs.add(govProv.id);
          spawnNearBorder(govProv, revProv, bbGov, 'government', 4);
        }
      });
    });

    // Run first strategic evaluation immediately after spawn
    _govStrategicEval();
  }

  // ─── Public API ───────────────────────────────────────────────────────────
  return {
    get units()      { return _units; },
    get armies()     { return _armies; },
    get sel()        { return _sel; },
    get indicators() { return _indicators; },
    UNIT_TYPES,
    RANGED_RANGE,
    MELEE_RANGE,
    gameTick,
    deployUnit,
    mkUnit,
    spawnGovUnit,
    selectUnit,
    clearSel,
    boxSelect,
    moveSel,
    attackTarget,
    setSelStance,
    setSelMode,
    groupSel,
    assignToArmy,
    setArmyGeneral,
    setArmyAutoControl,
    setArmyAttackLine,
    getSelInfo,
    reset,
    spawnFrontlineUnits,
    /** Returns 0→1 fraction through the current game tick for smooth interpolation. */
    getTickAlpha() {
      if (_lastTickMs === 0) return 1;
      return Math.min(1, (performance.now() - _lastTickMs) / _tickIntervalMs);
    }
  };
})();
