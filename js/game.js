/**
 * РЕВОЛЮЦИЯ — Core Game Engine
 * Main game loop, state management, player actions, win/lose conditions
 */

const Game = (() => {
  'use strict';

  // =====================================================================
  // BUILDING TYPES
  // =====================================================================
  // ─── Treasury abstract levels ───
  const TREASURY_LEVELS = [
    'Критически мало',         // 0
    'Очень мало',              // 1
    'Немного',                 // 2
    'Небольшой дефицит',       // 3
    'Среднее кол-во средств',  // 4
    'Неплохой профицит',       // 5
    'Хороший профицит',        // 6
    'Избыток',                 // 7
    'Изобилие средств'         // 8+
  ];
  function getTreasuryLabel(v) {
    const idx = Math.max(0, Math.min(8, Math.floor(v)));
    return TREASURY_LEVELS[idx];
  }

  const BUILDING_TYPES = {
    factory: {
      name: 'Завод', emoji: '🏭', buildTime: 20, cost: { treasury: 3 },
      modes: {
        weapons: { prod: { weapons: 3 }, cons: { iron: 3, coal: 3 } },
        goods:   { prod: { goods:  5 }, cons: { iron: 1, coal: 2 } }
      }
    },
    workshop: {
      name: 'Фабрика', emoji: '🏗', buildTime: 12, cost: { treasury: 2 },
      modes: {
        goods:   { prod: { goods:   4 }, cons: { coal: 1,   iron: 0.5 } },
        weapons: { prod: { weapons: 1 }, cons: { iron: 2,   coal: 1.5 } }
      }
    },
    farm: {
      name: 'Ферма', emoji: '🌾', buildTime: 8, cost: { treasury: 1 },
      modes: {
        farming: { prod: { food: 5 }, cons: { goods: 0.3 } }
      }
    },
    iron_mine: {
      name: 'Железная шахта', emoji: '⛏', buildTime: 14, cost: { treasury: 2 },
      modes: {
        mining: { prod: { iron: 8 }, cons: { coal: 1 } }
      }
    },
    coal_mine: {
      name: 'Угольная шахта', emoji: '🪨', buildTime: 12, cost: { treasury: 2 },
      modes: {
        mining: { prod: { coal: 10 }, cons: {} }
      }
    }
  };

  // =====================================================================
  // GENERALS POOL — available commanders the player can appoint
  // =====================================================================
  const GENERALS_POOL = [
    { id: 'gen_volkov',   name: 'Алексей Волков',   emoji: '🎖', specialty: 'Пехота',     cost: 2,
      bonus: { attackBonus: 0.10 },
      desc: 'Ветеран городских боёв. +10% к силе атаки пехоты.' },
    { id: 'gen_petrov',   name: 'Борис Петров',      emoji: '💣', specialty: 'Артиллерия', cost: 2,
      bonus: { equipmentBonus: 8 },
      desc: 'Специалист по тяжёлому вооружению. +8 к оснащённости армии.' },
    { id: 'gen_ivanova',  name: 'Катерина Иванова',  emoji: '⚡', specialty: 'Кавалерия',  cost: 3,
      bonus: { attackBonus: 0.15, defenseBonus: -0.05 },
      desc: 'Стремительный командир конницы. +15% атака, -5% защита.' },
    { id: 'gen_sokolov',  name: 'Иван Соколов',      emoji: '🛡', specialty: 'Оборона',    cost: 2,
      bonus: { defenseBonus: 0.12 },
      desc: 'Мастер оборонительных построений. +12% к силе защиты.' },
    { id: 'gen_kuznets',  name: 'Степан Кузнецов',   emoji: '🔧', specialty: 'Логистика',  cost: 3,
      bonus: { qualityBonus: 10 },
      desc: 'Организатор тыла и поставок. +10 к качеству армии.' },
    { id: 'gen_romanova', name: 'Надежда Романова',   emoji: '🌟', specialty: 'Стратегия',  cost: 4,
      bonus: { attackBonus: 0.08, defenseBonus: 0.08, qualityBonus: 5 },
      desc: 'Блестящий стратег. +8% атака, +8% защита, +5 качество.' },
  ];

  // =====================================================================
  // MILITARY PRODUCTION TYPES
  // militaryPerTick: армия за тик на один завод в режиме оружия
  // (фабрика даёт половину этого значения)
  // =====================================================================
  const MILITARY_PRODUCTS = {
    rifles:    { name: 'Винтовки',    emoji: '🔫', militaryPerTick: 0.35, desc: 'Лёгкое стрелковое оружие — быстро, надёжно' },
    artillery: { name: 'Артиллерия',  emoji: '💣', militaryPerTick: 0.70, desc: 'Тяжёлое вооружение — медленно, но мощно' },
    ammo:      { name: 'Боеприпасы',  emoji: '📦', militaryPerTick: 0.20, desc: 'Снаряды и боеприпасы' },
    uniforms:  { name: 'Снаряжение',  emoji: '🪖', militaryPerTick: 0.15, stabilityBonus: 0.015, desc: 'Форма и амуниция — укрепляет дух войск' }
  };

  // =====================================================================
  // TERRAIN COMBAT MODIFIERS
  // attackMult:  multiplier on revolution's attack effectiveness
  // defenseMult: multiplier on the defender's resistance
  // variance:    max random combat swing per tick (% control points)
  // =====================================================================
  const TERRAIN_MODIFIERS = {
    mountain:    { attackMult: 0.30, defenseMult: 1.80, variance: 0.25 },
    border:      { attackMult: 0.58, defenseMult: 1.35, variance: 0.45 },
    fortress:    { attackMult: 0.40, defenseMult: 1.95, variance: 0.20 },
    capital:     { attackMult: 0.50, defenseMult: 1.80, variance: 0.20 },
    industrial:  { attackMult: 0.82, defenseMult: 1.15, variance: 0.60 },
    agricultural:{ attackMult: 1.10, defenseMult: 0.90, variance: 0.95 },
    plains:      { attackMult: 1.22, defenseMult: 0.82, variance: 1.15 },
  };

  function getTerrainMod(prov) {
    return TERRAIN_MODIFIERS[prov.type] || TERRAIN_MODIFIERS.agricultural;
  }

  // =====================================================================
  // GAME STATE
  // =====================================================================
  let state = null;
  let tickTimer = null;
  let gameOver = false;
  let eventPaused = false;

  const ACTION_COOLDOWN = 15; // ticks for action cooldowns
  let actionCooldowns = {};

  // =====================================================================
  // INIT
  // =====================================================================
  function init(difficulty) {
    gameOver = false;
    eventPaused = false;
    actionCooldowns = {};
    Audio.setMusicState('calm');

    const diffSettings = DATA.difficulty[difficulty];
    const startRes = { ...diffSettings.startResources };

    // Deep copy provinces
    const provinces = DATA.provinces.map(p => ({ ...p }));
    // Normalise control to binary 0/100 — province ownership is determined
    // solely by prov.control (front-line system).
    // NOTE: strictly > 50 so provinces at exactly 50 start as government.
    provinces.forEach(prov => {
      prov.control = (prov.control || 0) > 50 ? 100 : 0;
      // Provincial capital city side — determines official province ownership
      prov.capitalCitySide = prov.control >= 50 ? 'revolution' : 'government';
    });

    state = {
      difficulty,
      tick: 0,
      speed: 1,
      lastSpeed: 1,
      paused: false,
      activeEvent: null,
      date: { day: 1, month: 0, year: 1920 },
      daysPassed: 0,
      resources: {
        stability: startRes.stability !== undefined ? startRes.stability : 55,
        military: startRes.military,
        treasury: startRes.treasury !== undefined ? startRes.treasury : 4,
        international: startRes.international
      },
      frontX: 380,
      economy: {
        iron:  { production: 0, consumption: 0, stock: 0, maxStock: 200 },
        coal:  { production: 0, consumption: 0, stock: 0, maxStock: 300 },
        food:  { production: 0, consumption: 0, stock: 0, maxStock: 500 },
        goods: { production: 0, consumption: 0, stock: 0, maxStock: 400 }
      },
      mobilizationLaw: 'partial',  // 'volunteer' | 'partial' | 'general'
      militaryDoctrine: 'regular',  // 'guerrilla' | 'regular' | 'shock'
      warEconomy: 'peacetime',      // 'peacetime' | 'war' | 'total'
      armyEquipment: 50,            // 0-100% — weapons/gear availability
      armyQuality:   40,            // 0-100% — training and professionalism
      generals:      [],            // appointed general IDs
      manpower: 0,                  // computed each tick from province populations
      equipmentStocks: {
        rifles:   { amount: 50,  max: 500,  label: 'Винтовки',   emoji: '🔫' },
        ammo:     { amount: 30,  max: 400,  label: 'Боеприпасы', emoji: '📦' },
        uniforms: { amount: 15,  max: 300,  label: 'Снаряжение', emoji: '🪖' },
        heavy:    { amount: 0,   max: 150,  label: 'Тяжёлое вооружение', emoji: '💣' }
      },
      provinces,
      activeEffects: []
    };

    // Init subsystems
    UI.init();
    MapRenderer.render(state.provinces);
    GovAI.init(difficulty);
    EventSystem.initQueue();
    if (typeof MilitarySystem !== 'undefined') { MilitarySystem.reset(); MilitarySystem.spawnFrontlineUnits(); }
    if (typeof DevMode !== 'undefined') DevMode.applyCustomNames();

    // Initial UI update
    UI.updateResourceDisplay();
    UI.updateDate(state.date);
    UI.updateSpeedDisplay(state.speed);
    UI.addLog('Революция началась. Краснов свободен. Враг не дремлет.', 'event');
    UI.addLog('Управляйте провинциями, ресурсами и событиями чтобы победить.', '');

    // Start game loop
    startLoop();
  }

  // =====================================================================
  // GAME LOOP
  // =====================================================================
  function startLoop() {
    stopLoop();
    const interval = DATA.speeds[state.speed] || 1500;
    if (interval === 0) return; // Paused
    tickTimer = setInterval(gameTick, interval);
  }

  function stopLoop() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  // =====================================================================
  // EQUIPMENT RESUPPLY — distribute stockpile to revolution units each tick
  // =====================================================================
  function resupplyDivisions() {
    if (!state || !state.equipmentStocks) return;
    if (typeof MilitarySystem === 'undefined') return;

    const units  = MilitarySystem.units;
    const stocks = state.equipmentStocks;
    // Ensure legacy saves have all keys
    if (!stocks.rifles)   stocks.rifles   = { amount: 0, max: 500, label: 'Винтовки',          emoji: '🔫' };
    if (!stocks.ammo)     stocks.ammo     = { amount: 0, max: 400, label: 'Боеприпасы',        emoji: '📦' };
    if (!stocks.uniforms) stocks.uniforms = { amount: 0, max: 300, label: 'Снаряжение',        emoji: '🪖' };
    if (!stocks.heavy)    stocks.heavy    = { amount: 0, max: 150, label: 'Тяжёлое вооружение', emoji: '💣' };

    Object.values(units).forEach(u => {
      if (u.side !== 'revolution' || u.health <= 0 || u.equipment >= 100) return;
      // Encircled units cannot receive supply — they're cut off from the logistics chain
      if (u.encircled) return;
      const deficit = 100 - u.equipment;

      // Rifles — primary equipment resupply (infantry & artillery)
      if (stocks.rifles.amount > 0) {
        const give = Math.min(deficit * 0.4, stocks.rifles.amount * 0.04, 2.5);
        u.equipment = Math.min(100, u.equipment + give);
        stocks.rifles.amount = Math.max(0, stocks.rifles.amount - give * 0.8);
      }

      // Ammo — secondary combat readiness boost
      if (stocks.ammo.amount > 0 && u.equipment < 100) {
        const give = Math.min((100 - u.equipment) * 0.3, stocks.ammo.amount * 0.03, 1.5);
        u.equipment = Math.min(100, u.equipment + give);
        stocks.ammo.amount = Math.max(0, stocks.ammo.amount - give * 0.6);
      }
    });

    // Uniforms — raise morale of under-motivated revolution units
    if (stocks.uniforms.amount > 5) {
      Object.values(units).forEach(u => {
        if (u.side !== 'revolution' || u.health <= 0 || u.morale >= 72) return;
        u.morale = Math.min(72, u.morale + 0.06);
        stocks.uniforms.amount = Math.max(0, stocks.uniforms.amount - 0.015);
      });
    }

    // Update global armyEquipment as weighted average of active unit equipment
    const revUnits = Object.values(units).filter(u => u.side === 'revolution' && u.health > 0);
    if (revUnits.length > 0) {
      const avg = revUnits.reduce((s, u) => s + u.equipment, 0) / revUnits.length;
      state.armyEquipment = clamp(avg, 0, 100);
    }
  }

  function gameTick() {
    if (gameOver || eventPaused) return;

    state.tick++;
    advanceTime();
    updateResources();
    // Front-line movement is handled exclusively by MilitarySystem.gameTick()
    // updateFrontLine() — DISABLED: province control only changes via unit presence
    updateProvinces();
    processConstruction();
    updateEconomy();
    resupplyDivisions();
    GovAI.tick(state);
    if (typeof MilitarySystem !== 'undefined') MilitarySystem.gameTick();
    checkEvents();
    checkWinConditions();
    updateMusicState();

    // Decrement action cooldowns
    for (const k in actionCooldowns) {
      if (actionCooldowns[k] > 0) actionCooldowns[k]--;
    }

    // Autosave every 50 ticks
    if (state.tick % 50 === 0) saveGame(true, 0); // autosave → slot 0

    // Batch all DOM updates into a single animation frame — avoids
    // layout thrashing and syncs with the browser's vsync cycle.
    const _snap = { resources: state.resources, date: state.date,
                    effects: state.activeEffects, cooldowns: { ...actionCooldowns } };
    requestAnimationFrame(() => {
      UI.updateResourceDisplay();
      UI.updateDate(_snap.date);
      UI.updateActiveEffects(_snap.effects);
      UI.updateActionButtons(_snap.resources, _snap.cooldowns);
    });
  }

  // =====================================================================
  // TIME
  // =====================================================================
  function advanceTime() {
    // Each tick = 3 days
    state.daysPassed++;
    let day = state.date.day + 3;
    let month = state.date.month;
    let year = state.date.year;

    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    while (day > daysInMonth[month]) {
      day -= daysInMonth[month];
      month++;
      if (month > 11) { month = 0; year++; }
    }

    state.date = { day, month, year };
  }

  // =====================================================================
  // RESOURCE TICK UPDATES
  // =====================================================================
  function updateResources() {
    const r = state.resources;
    const provinces = state.provinces;
    const diff = state.difficulty;

    const revProvinces = provinces.filter(p => isRevProv(p));
    const revPct = revProvinces.length / provinces.length;

    // ── Stability drift (very slow — only catastrophic events cause big swings) ──
    let stabilityDrift = 0;
    if (revPct >= 0.50) {
      stabilityDrift = (revPct - 0.5) * 0.04;   // gentle gain when winning
    } else if (revPct >= 0.30) {
      stabilityDrift = (revPct - 0.5) * 0.015;  // very slow drain in contested zone
    } else {
      stabilityDrift = (revPct - 0.5) * 0.03;   // slightly faster drain when losing badly
    }
    if (r.military > 100) stabilityDrift += 0.005;
    if (r.military < 30)  stabilityDrift -= 0.008;

    // ── Military natural drift (attrition / recruitment) ──
    let militaryDrift = -0.08; // attrition
    if (r.stability > 50) militaryDrift += 0.15;
    if (r.treasury >= 4)  militaryDrift += 0.12;

    // ── Treasury income: slow base from provinces + bigger bonus from buildings ──
    let treasuryIncome = 0;
    revProvinces.forEach(p => {
      // Raw industrial base — much slower than before
      treasuryIncome += (p.factories || 0) * 0.003;
    });
    // Completed buildings give a meaningful but measured boost
    provinces.forEach(prov => {
      if (!isRevProv(prov)) return;
      (prov.buildings || []).forEach(bld => {
        if (bld.progress < bld.maxProgress) return;
        if (bld.side !== 'revolution') return;
        const rates = { factory: 0.012, workshop: 0.006, farm: 0.002 };
        treasuryIncome += rates[bld.type] || 0;
      });
    });
    // Treasury drain: military upkeep
    const militaryDrain = r.military * 0.0004;
    const netTreasury = treasuryIncome - militaryDrain;

    // ── International drift ──
    let intlDrift = 0;
    if (r.stability > 55) intlDrift += 0.08;
    if (r.stability < 25) intlDrift -= 0.08;

    // Apply active effects
    state.activeEffects = state.activeEffects.filter(e => e.remaining > 0);
    state.activeEffects.forEach(eff => {
      for (const [k, v] of Object.entries(eff.effects || {})) {
        if (k in r) r[k] += v;
      }
      eff.remaining--;
    });

    // Apply drifts
    r.stability    = clamp(r.stability + stabilityDrift, 0, 100);
    r.military     = clamp(r.military + militaryDrift, 0, 1000);
    r.treasury     = clamp(r.treasury + netTreasury, 0, 10);
    r.international = clamp(r.international + intlDrift, 0, 100);

    // ── Army Equipment drift ──
    // Equipment degrades slowly unless sustained by weapons production
    if (state.armyEquipment === undefined) state.armyEquipment = 50;
    if (state.armyQuality   === undefined) state.armyQuality   = 40;

    let eqDrift = -0.05; // slow natural degradation
    // Weapons buildings contribute to equipment
    let weaponsProdCount = 0;
    state.provinces.forEach(prov => {
      if (!isRevProv(prov)) return;
      (prov.buildings || []).forEach(bld => {
        if (bld.progress >= bld.maxProgress && bld.side === 'revolution' && bld.mode === 'weapons')
          weaponsProdCount++;
      });
    });
    eqDrift += weaponsProdCount * 0.12; // each weapons facility adds to equipment
    // War economy boosts equipment production
    if (state.warEconomy === 'war')   eqDrift += 0.05;
    if (state.warEconomy === 'total') eqDrift += 0.12;
    state.armyEquipment = clamp(state.armyEquipment + eqDrift, 0, 100);

    // ── Army Quality drift ──
    let qualDrift = 0;
    // General with quality bonus
    (state.generals || []).forEach(gid => {
      const gdef = GENERALS_POOL.find(g => g.id === gid);
      if (gdef && gdef.bonus.qualityBonus) qualDrift += gdef.bonus.qualityBonus * 0.002;
    });
    // General mobilization rapidly conscripts untrained troops → quality falls
    if (state.mobilizationLaw === 'general') qualDrift -= 0.04;
    if (state.mobilizationLaw === 'volunteer') qualDrift += 0.02; // small elite
    // War economy strains training
    if (state.warEconomy === 'total') qualDrift -= 0.02;
    state.armyQuality = clamp(state.armyQuality + qualDrift, 0, 100);

    // Hard pressure: regime slowly drains revolution
    if (diff === 'hard') {
      r.stability = clamp(r.stability - 0.008, 0, 100);
      r.treasury  = clamp(r.treasury  - 0.02,  0, 10);
    }

    // ── Mobilization: compute max manpower from revolutionary provinces ──
    const mobilizationRates = { volunteer: 0.15, partial: 0.30, general: 0.55 };
    const mobRate = mobilizationRates[state.mobilizationLaw || 'partial'];
    state.manpower = Math.round(
      revProvinces.reduce((s, p) => s + (p.population || 0), 0) * mobRate * 10
    ); // 10 combat-ready fighters per 1k population at given mobilization rate
    // Military cannot exceed the mobilized manpower pool
    if (state.manpower > 0 && r.military > state.manpower) {
      r.military = clamp(r.military - 0.8, state.manpower, r.military);
    }
    // Stability drain for general mobilization
    if ((state.mobilizationLaw || 'partial') === 'general') {
      r.stability = clamp(r.stability - 0.015, 0, 100);
    }
  }

  // =====================================================================
  // PER-PROVINCE FRONT LINE SYSTEM
  // Each province maintains its own control value (0–100):
  //   100 = fully revolutionary territory
  //     0 = fully government territory
  //    50 = front line runs through the centre
  // Control evolves via sector-level combat simulation each tick.
  // =====================================================================

  /**
   * Returns true when the province is under revolutionary control.
   * Ownership is determined by who controls the provincial capital city.
   * Falls back to prov.control >= 50 for legacy saves.
   */
  function isRevProv(prov) {
    if (prov.capitalCitySide !== undefined) return prov.capitalCitySide === 'revolution';
    return (prov.control || 0) >= 50;
  }

  /**
   * Compute breakthrough probability for a province this tick.
   * Higher chance when: decisive military dominance, open terrain, adjacent fresh capture.
   */
  function computeBreakthroughProb(prov, neighbors, r, gov, tm) {
    const milRatio = r.military / Math.max(1, gov.military + 200);
    // Only activate breakthrough outside the "contested parity" band
    if (milRatio > 0.85 && milRatio < 1.45) return 0;
    const baseProb     = tm.attackMult * 0.022; // 2.2 % for open terrain at parity+
    const recentCapture = neighbors.some(n => isRevProv(n) !== isRevProv(prov)); // front-line neighbour
    const mobileMult   = recentCapture ? 2.0 : 1.0;
    if (milRatio >= 1.45) {
      // Revolutionary breakthrough
      return Math.min(0.13, baseProb * mobileMult * (milRatio - 0.5));
    } else {
      // Government counter-breakthrough
      return Math.min(0.10, baseProb * mobileMult * (1 / milRatio - 0.5));
    }
  }

  /**
   * Capture a province for the given side ('revolution' or 'government').
   * Also flips the provincial capital city to the capturing side.
   */
  function captureProvince(prov, side) {
    const prevSide = prov.capitalCitySide || ((prov.control || 0) >= 50 ? 'revolution' : 'government');
    prov.control = (side === 'revolution') ? 100 : 0;
    prov.capitalCitySide = side;
    if (prevSide !== side) {
      (prov.cities || []).forEach(city => {
        onCityCaptured(city, prov, side);
      });
      // Consolidate neighbouring rev provinces to 100
      if (side === 'revolution') {
        getNeighborIds(prov.id).forEach(nid => {
          const np = state.provinces.find(p => p.id === nid);
          if (np && (np.control || 0) >= 50 && np.control < 100) np.control = 100;
        });
      }
    }
    MapRenderer.updateProvince(prov);
  }

  /**
   * Gradual front-line pressure system — called every game tick.
   * prov.control is a CONTINUOUS 0–100 value:
   *   0   = fully government,  100 = fully revolution,  50 = ownership threshold.
   * Each tick successful attacks push control ±6–24 pts.
   * When control crosses the 50% mark the province changes hands (ownership log).
   * Small incursions (e.g. control pushed from 0 to 25) are visible on the map
   * before a province actually flips — the visual front enters the province.
   */
  function updateFrontLine() {
    if (state.paused) return;
    const r   = state.resources;
    const gov = GovAI.getResources();

    const eqMult  = clamp((state.armyEquipment  ?? 50) / 100, 0.05, 1.0); // 0.05–1.0
    const qualMult = 0.5 + clamp((state.armyQuality ?? 40) / 200, 0, 0.5); // 0.5–1.0

    // Accumulate general bonuses
    let genAtkBonus = 0, genDefBonus = 0;
    (state.generals || []).forEach(gid => {
      const gdef = GENERALS_POOL.find(g => g.id === gid);
      if (gdef) {
        genAtkBonus += gdef.bonus.attackBonus  || 0;
        genDefBonus += gdef.bonus.defenseBonus || 0;
      }
    });

    // Doctrine modifiers
    const doctrineMods = {
      guerrilla: { atk: 1.10, def: 0.90 },
      regular:   { atk: 1.00, def: 1.00 },
      shock:     { atk: 1.20, def: 0.85 }
    };
    const doctrine = doctrineMods[state.militaryDoctrine || 'regular'];

    const revStr = Math.max(0.1, state.resources.military / 250)
                 * (0.65 + state.resources.stability  / 200)
                 * (0.80 + state.resources.treasury / 25)
                 * (0.30 + eqMult * 0.70)
                 * qualMult
                 * (1.0 + genAtkBonus)
                 * doctrine.atk;
    const govStr = Math.max(0.1, (gov.military + 150) / 350)
                 * (0.70 + gov.morale   / 200)
                 * (0.85 + gov.industry / 250);

    const revProvSet = new Set(state.provinces.filter(p => isRevProv(p)).map(p => p.id));
    const govProvSet = new Set(state.provinces.filter(p => !isRevProv(p)).map(p => p.id));

    // Apply gradual control pressure.
    // The provincial capital city (and thus official province ownership) only
    // flips when military control reaches a decisive threshold (60 / 40 buffer).
    function applyPressure(prov, delta) {
      const prev  = prov.control || 0;
      prov.control = clamp(prev + delta, 0, 100);

      const prevSide = prov.capitalCitySide || (prev >= 50 ? 'revolution' : 'government');
      let newSide = prevSide;
      if (prov.control >= 60 && prevSide !== 'revolution') {
        newSide = 'revolution';
      } else if (prov.control <= 40 && prevSide !== 'government') {
        newSide = 'government';
      }

      if (newSide !== prevSide) {
        prov.capitalCitySide = newSide;
        (prov.cities || []).forEach(city => onCityCaptured(city, prov, newSide));
        if (Math.random() < 0.55) {
          const cityName = (prov.cities && prov.cities[0]) ? prov.cities[0].name : prov.name;
          UI.addLog(
            newSide === 'revolution'
              ? `🔴 ${prov.name} — революция захватила ${cityName}! (${prov.control.toFixed(0)}%)`
              : `🔵 ${prov.name} — режим отбил ${cityName}! (${prov.control.toFixed(0)}%)`,
            newSide === 'revolution' ? 'good' : 'bad'
          );
        }
      }
      MapRenderer.updateProvince(prov);
    }

    // Rev attacks: any province not yet 100% rev that borders rev territory
    const revAttackable = state.provinces.filter(p =>
      p.control < 100 && getNeighborIds(p.id).some(id => revProvSet.has(id))
    );
    // Gov attacks: any province not yet 0% gov that borders gov territory
    const govAttackable = state.provinces.filter(p =>
      p.control > 0 && getNeighborIds(p.id).some(id => govProvSet.has(id))
    );

    // Revolution attacks (up to 2 provinces per tick when strong)
    const revShuffled = revAttackable.slice().sort(() => Math.random() - 0.5);
    revShuffled.slice(0, revStr > 1.3 ? 2 : 1).forEach(target => {
      const tm   = getTerrainMod(target);
      const fort = 1.0 + (target.fortification || 0) * 0.05;
      const garr = 1.0 + Math.min(500, target.garrison || 0) * 0.002;
      const atkPow = revStr * tm.attackMult;
      const defPow = govStr * tm.defenseMult * fort * garr;
      const winChance = atkPow / (atkPow + defPow);
      if (Math.random() < 0.08 + winChance * 0.07) {
        if (Math.random() < winChance)
          applyPressure(target, 6 + Math.random() * 18);
      }
    });

    // Government counterattacks (1 province per tick)
    const govShuffled = govAttackable.slice().sort(() => Math.random() - 0.5);
    govShuffled.slice(0, 1).forEach(target => {
      const tm   = getTerrainMod(target);
      const fort = 1.0 + (target.fortification || 0) * 0.03;
      const garr = 1.0 + Math.min(500, target.garrison || 0) * 0.001;
      const atkPow = govStr * tm.attackMult * 0.9;
      const defPow = revStr * tm.defenseMult * fort * garr;
      const winChance = atkPow / (atkPow + defPow);
      if (Math.random() < 0.05 + winChance * 0.05) {
        if (Math.random() < winChance)
          applyPressure(target, -(5 + Math.random() * 14));
      }
    });

    // Update frontX using continuous control values
    let totalW = 0, sumFX = 0;
    state.provinces.forEach(p => {
      const bb = MapRenderer.getProvinceBBox(p.id);
      if (!bb) return;
      sumFX  += (bb.x + (p.control / 100) * bb.width) * bb.width;
      totalW += bb.width;
    });
    if (totalW > 0) state.frontX = sumFX / totalW;
  }

  /**
   * Recalculates the global frontX display value.
   * Province capture is now handled exclusively by military unit presence.
   * Propaganda and similar actions still boost resources but do NOT flip provinces.
   */
  function pushGlobalFront(deltaX) {
    if (!state) return;
    // Boost morale/equipment of any revolution units near the front
    if (deltaX > 0 && typeof MilitarySystem !== 'undefined') {
      Object.values(MilitarySystem.units).forEach(u => {
        if (u.side === 'revolution' && u.health > 0) {
          u.morale    = Math.min(100, u.morale    + 4);
          u.equipment = Math.min(100, u.equipment + 3);
        }
      });
    }
    // Recalculate frontX for HUD display
    let totalW = 0, sumFX = 0;
    state.provinces.forEach(p => {
      const bb = MapRenderer.getProvinceBBox(p.id);
      if (!bb) return;
      sumFX  += (bb.x + (p.control / 100) * bb.width) * bb.width;
      totalW += bb.width;
    });
    if (totalW > 0) state.frontX = sumFX / totalW;
  }

  /**
   * Legacy wrapper: positive delta = revolution gains the province.
   */
  function applyFrontDelta(prov, delta) {
    if (state.paused || !delta) return;
    captureProvince(prov, delta > 0 ? 'revolution' : 'government');
  }

  /**
   * Visual update only — city ownership is already maintained by
   * captureProvince() which fires onCityCaptured whenever the front changes.
   */
  function updateProvinces() {
    // Province territory fill is driven by the shared clip-path in MapRenderer's rAF loop.
    // One sync call per tick is enough — no need to iterate all 25 provinces.
    MapRenderer.updateProvince(state.provinces[0]);
    MapRenderer.updateCityDotColors(state.provinces);
  }

  function onCityCaptured(city, prov, capturedBy) {
    const side = capturedBy === 'revolution' ? '🔴 Революция' : '🔵 Режим';
    const msg = `${side} захватила ${city.name} в провинции ${prov.name}!`;
    UI.addLog(msg, capturedBy === 'revolution' ? 'good' : 'bad');
    UI.showToast(msg, capturedBy === 'revolution' ? 'good' : 'bad');
    MapRenderer.showBattleIcon(prov.id, capturedBy === 'revolution' ? '🔴' : '🔵');

    // Transfer province resources to the capturing side
    const res = prov.resources || {};
    if (capturedBy === 'revolution') {
      // Resource bonuses to revolutionary faction
      state.resources.treasury = clamp(state.resources.treasury + 0.3, 0, 10);
      state.resources.military = clamp(state.resources.military + (city.population || 0) * 0.02, 0, 1000);
      state.resources.stability = clamp(state.resources.stability + 2, 0, 100);
      if ((res.food || 0) >= 6) state.resources.stability = clamp(state.resources.stability + 2, 0, 100);
    } else {
      // Government captures city — hurts revolution
      state.resources.treasury  = clamp(state.resources.treasury  - 0.2, 0, 10);
      state.resources.stability = clamp(state.resources.stability - 1,   0, 100);
    }

    // Fire a city-capture event only when revolution captures a city,
    // not when the regime recaptures one (those choices don't apply to us).
    if (!eventPaused && !gameOver && capturedBy === 'revolution') {
      EventSystem.scheduleEvent('ev_city_captured', 2);
      EventSystem._lastCapturedCity = { city, prov, capturedBy };
    }
  }

  // =====================================================================
  // ECONOMY SYSTEM
  // =====================================================================
  function updateEconomy() {
    const eco = state.economy;
    if (!eco) return;
    const revProvs = state.provinces.filter(p => isRevProv(p));

    // Reset rates each tick
    for (const k of Object.keys(eco)) {
      eco[k].production = 0;
      eco[k].consumption = 0;
    }

    // Province deposit production (raw extraction from controlled land)
    revProvs.forEach(p => {
      const r = p.resources || {};
      eco.iron.production  += (r.iron  || 0) * 0.4;
      eco.coal.production  += (r.coal  || 0) * 0.4;
      eco.food.production  += (r.food  || 0) * 0.4;
      eco.goods.production += (r.goods || 0) * 0.2;
    });

    // Building production and consumption (completed buildings only, revolution side)
    state.provinces.forEach(prov => {
      if (!isRevProv(prov)) return;
      (prov.buildings || []).forEach(bld => {
        if (bld.progress < bld.maxProgress) return;
        if (bld.side !== 'revolution') return;
        const bt = BUILDING_TYPES[bld.type];
        if (!bt) return;
        const mode = bt.modes[bld.mode];
        if (!mode) return;
        for (const [k, v] of Object.entries(mode.cons || {})) {
          if (eco[k] !== undefined) eco[k].consumption += v;
        }
        for (const [k, v] of Object.entries(mode.prod || {})) {
          if (k === 'weapons') {
            // Use assigned military product type for this building
            const prodKey = bld.militaryProduct || 'rifles';
            const prod = MILITARY_PRODUCTS[prodKey] || MILITARY_PRODUCTS.rifles;
            const rate = bld.type === 'factory' ? prod.militaryPerTick : prod.militaryPerTick * 0.5;
            state.resources.military = clamp(state.resources.military + rate, 0, 1000);
            if (prod.stabilityBonus) {
              state.resources.stability = clamp(state.resources.stability + prod.stabilityBonus, 0, 100);
            }
            // Fill equipment stockpile (8× scaled — one factory fills ~500 rifles in ~180 ticks)
            if (!state.equipmentStocks) state.equipmentStocks = {
              rifles:   { amount: 0, max: 500, label: 'Винтовки',          emoji: '🔫' },
              ammo:     { amount: 0, max: 400, label: 'Боеприпасы',        emoji: '📦' },
              uniforms: { amount: 0, max: 300, label: 'Снаряжение',        emoji: '🪖' },
              heavy:    { amount: 0, max: 150, label: 'Тяжёлое вооружение', emoji: '💣' }
            };
            const stockKey = (prodKey === 'artillery') ? 'heavy' : prodKey;
            const stockEntry = state.equipmentStocks[stockKey];
            if (stockEntry) {
              stockEntry.amount = clamp(stockEntry.amount + rate * 8, 0, stockEntry.max);
            }
          } else if (eco[k] !== undefined) {
            eco[k].production += v;
          }
        }
      });
    });

    // Population consumes food and goods each tick
    revProvs.forEach(p => {
      eco.food.consumption  += (p.population || 0) * 0.008;
      eco.goods.consumption += (p.population || 0) * 0.006;
      eco.coal.consumption  += (p.population || 0) * 0.002; // reduced: early-game coal is scarce
    });

    // Update stocks: gradually fill/drain
    for (const k of Object.keys(eco)) {
      const e = eco[k];
      e.stock = clamp(e.stock + (e.production - e.consumption) * 0.1, 0, e.maxStock);
    }

    // Shortage penalties (stability changes slowly — only significant shortages matter)
    const foodShortage  = eco.food.stock < 10  && eco.food.production  < eco.food.consumption  * 0.7;
    const goodsShortage = eco.goods.stock < 8  && eco.goods.production < eco.goods.consumption * 0.7;
    const coalShortage  = eco.coal.stock  < 5  && eco.coal.production  < eco.coal.consumption  * 0.7;

    if (foodShortage) {
      state.resources.stability = clamp(state.resources.stability - 0.12, 0, 100);
      if (state.tick % 15 === 0) UI.addLog('⚠ Голод! Нехватка продовольствия. Стабильность падает.', 'bad');
    }
    if (goodsShortage) {
      state.resources.stability = clamp(state.resources.stability - 0.06, 0, 100);
      if (state.tick % 20 === 0) UI.addLog('⚠ Нехватка ТНП! Население недовольно.', 'bad');
    }
    if (coalShortage) {
      // Coal shortage hurts military production, not stability directly
      state.resources.military = clamp(state.resources.military - 0.1, 0, 1000);
      if (state.tick % 25 === 0) UI.addLog('⚠ Нехватка угля. Заводы работают вполсилы.', 'bad');
    }

    // Surplus bonuses (very gentle stability boost from good supply)
    if (eco.food.stock  > eco.food.maxStock  * 0.7) state.resources.stability = clamp(state.resources.stability + 0.04, 0, 100);
    if (eco.goods.stock > eco.goods.maxStock * 0.7) state.resources.stability = clamp(state.resources.stability + 0.02, 0, 100);

    // Iron & coal surplus gives tiny treasury boost (reduced from before)
    const ironBonus = (eco.iron.stock  / eco.iron.maxStock)  * 1.5;
    const coalBonus = (eco.coal.stock  / eco.coal.maxStock)  * 1.2;
    state.resources.treasury = clamp(state.resources.treasury + (ironBonus + coalBonus) * 0.0015, 0, 10);

    // Update HUD
    UI.updateEconomyDisplay(eco);
  }

  // =====================================================================
  // CONSTRUCTION SYSTEM
  // =====================================================================

  // Advance construction queue each tick
  function processConstruction() {
    state.provinces.forEach(prov => {
      if (!prov.buildings) return;
      prov.buildings.forEach(bld => {
        if (bld.progress >= bld.maxProgress) return;
        bld.progress++;
        if (bld.progress >= bld.maxProgress) {
          const bt = BUILDING_TYPES[bld.type];
          const name = bt ? bt.emoji + ' ' + bt.name : 'Постройка';
          UI.addLog(`✅ ${name} завершена в ${prov.name}!`, 'good');
          UI.showToast(`${name} в ${prov.name} готова!`, 'good');
          MapRenderer.updateBuildingIcons(state.provinces);
        }
      });
    });
  }

  // Start construction in a province (called from UI)
  function startConstruction(provId, type, mode) {
    if (!state) return false;
    const prov = state.provinces.find(p => p.id === provId);
    if (!prov) { UI.showToast('Провинция не найдена', 'bad'); return false; }

    if (!isRevProv(prov)) {
      UI.showToast('Строительство — только в провинциях Революции!', 'bad');
      return false;
    }

    const bt = BUILDING_TYPES[type];
    if (!bt) { UI.showToast('Неизвестный тип постройки', 'bad'); return false; }

    const cost = bt.cost.treasury || 0;
    if (state.resources.treasury < cost) {
      UI.showToast(`Недостаточно средств в казне (нужно ${cost} уровня)`, 'bad');
      return false;
    }

    // Limit: max 12 buildings total per province
    if (!prov.buildings) prov.buildings = [];
    if (prov.buildings.length >= 12) {
      UI.showToast('Максимум 12 построек в одной провинции', 'bad');
      return false;
    }

    state.resources.treasury = clamp(state.resources.treasury - cost, 0, 10);
    const modeKey = mode || Object.keys(bt.modes)[0];

    prov.buildings.push({
      id:          type + '_' + Date.now().toString(36),
      type,
      mode:        modeKey,
      progress:    0,
      maxProgress: bt.buildTime,
      side:        'revolution'
    });

    UI.addLog(`🔨 ${bt.emoji} ${bt.name} — строительство в ${prov.name} (${bt.buildTime} тиков)`, 'good');
    UI.showToast(`Строительство ${bt.emoji} ${bt.name} начато!`, 'good');
    MapRenderer.updateBuildingIcons(state.provinces);
    UI.updateResourceDisplay();
    return true;
  }

  // Switch building mode (weapons ↔ goods) for a completed building
  function setBuildingMode(provId, buildingId, newMode) {
    if (!state) return;
    const prov = state.provinces.find(p => p.id === provId);
    if (!prov) return;
    const bld = (prov.buildings || []).find(b => b.id === buildingId);
    if (!bld) return;
    const bt = BUILDING_TYPES[bld.type];
    if (!bt || !bt.modes[newMode]) return;
    bld.mode = newMode;
    UI.showToast(`Режим производства изменён`, 'good');
  }

  // Assign which military product a weapons-mode building produces
  function setBuildingMilitaryProduct(provId, buildingId, product) {
    if (!state) return;
    const prov = state.provinces.find(p => p.id === provId);
    if (!prov) return;
    const bld = (prov.buildings || []).find(b => b.id === buildingId);
    if (!bld) return;
    if (!MILITARY_PRODUCTS[product]) return;
    bld.militaryProduct = product;
    UI.showToast(`Производство: ${MILITARY_PRODUCTS[product].emoji} ${MILITARY_PRODUCTS[product].name}`, 'good');
  }

  // Province adjacency map — 25 provinces (seamless redesign)
  const adjacency = {
    byelov:         ['nordmark', 'westfeld'],
    nordmark:       ['byelov', 'steinmark', 'westfeld', 'valograd'],
    steinmark:      ['nordmark', 'galtstat', 'valograd', 'dalniya'],
    galtstat:       ['steinmark', 'grenzberg', 'dalniya', 'kiravsk'],
    grenzberg:      ['galtstat', 'ostburg', 'kiravsk', 'aginsk'],
    ostburg:        ['grenzberg', 'aginsk', 'vostochny'],
    westfeld:       ['byelov', 'nordmark', 'valograd', 'bergholm'],
    valograd:       ['nordmark', 'steinmark', 'westfeld', 'dalniya', 'valograd_south', 'krasnov'],
    dalniya:        ['steinmark', 'galtstat', 'valograd', 'kiravsk', 'stepnoye', 'valograd_south', 'polye'],
    kiravsk:        ['galtstat', 'grenzberg', 'dalniya', 'aginsk', 'raiso', 'stepnoye'],
    aginsk:         ['grenzberg', 'ostburg', 'kiravsk', 'vostochny', 'mezhgore', 'ustchye_north'],
    vostochny:      ['ostburg', 'aginsk', 'ustchye_north'],
    bergholm:       ['westfeld', 'krasnov', 'bergholm_south'],
    krasnov:        ['westfeld', 'valograd', 'valograd_south', 'polye', 'bergholm', 'krasnov_south', 'portgrad'],
    valograd_south: ['valograd', 'krasnov', 'polye', 'portgrad', 'portgrad_east'],
    polye:          ['valograd_south', 'dalniya', 'krasnov', 'stepnoye', 'portgrad_east', 'stepnoye_south'],
    stepnoye:       ['dalniya', 'kiravsk', 'polye', 'raiso', 'stepnoye_south'],
    raiso:          ['kiravsk', 'stepnoye', 'mezhgore', 'ustchye_north', 'ustchye'],
    mezhgore:       ['aginsk', 'raiso', 'ustchye_north', 'ustchye'],
    ustchye_north:  ['aginsk', 'vostochny', 'raiso', 'mezhgore', 'ustchye'],
    bergholm_south: ['bergholm', 'krasnov_south'],
    krasnov_south:  ['bergholm_south', 'krasnov', 'portgrad'],
    portgrad:       ['krasnov', 'krasnov_south', 'valograd_south', 'portgrad_east'],
    portgrad_east:  ['portgrad', 'polye', 'stepnoye_south'],
    stepnoye_south: ['polye', 'stepnoye', 'portgrad_east', 'ustchye'],
    ustchye:        ['raiso', 'mezhgore', 'ustchye_north', 'stepnoye_south']
  };

  function getNeighborIds(id) {
    return adjacency[id] || [];
  }

  // =====================================================================
  // EVENTS
  // =====================================================================
  function checkEvents() {
    EventSystem.checkEvents();
  }

  function pauseForEvent() {
    eventPaused = true;
    state.lastSpeed = state.speed;
    stopLoop();
  }

  function resumeAfterEvent() {
    eventPaused = false;
    if (!gameOver) startLoop();
  }

  // =====================================================================
  // PLAYER ACTIONS
  // =====================================================================
  function doAction(actionId) {
    if (gameOver) return;
    if (actionCooldowns[actionId] > 0) {
      UI.showToast('Действие на перезарядке!', 'info');
      return;
    }
    Audio.playClick();

    const r = state.resources;
    let success = false;
    let message = '';

    switch(actionId) {
      case 'recruit': {
        if (r.stability < 20 || r.treasury < 1) {
          UI.showToast('Недостаточно стабильности или средств в казне', 'bad'); return;
        }
        const gain = 15 + Math.random() * 20 + r.stability * 0.1;
        r.stability = clamp(r.stability - 3, 0, 100);
        r.treasury  = clamp(r.treasury - 1, 0, 10);
        r.military  = clamp(r.military + gain, 0, 1000);
        message = `Завербовано +${Math.round(gain)} бойцов`;
        success = true;
        Audio.playCrowd(0.25);
        break;
      }
      case 'propaganda': {
        if (r.treasury < 2) {
          UI.showToast('Недостаточно средств в казне', 'bad'); return;
        }
        const gain = 8 + Math.random() * 8 + r.stability * 0.05;
        r.treasury  = clamp(r.treasury - 2, 0, 10);
        r.stability = clamp(r.stability + gain, 0, 100);
        r.international = clamp(r.international + 3, 0, 100);
        if (!state.paused) {
          pushGlobalFront(4 + Math.random() * 4);
          GovAI.onPlayerAction('propaganda', 0.6);
        }
        message = state.paused
          ? `Пропаганда: +${Math.round(gain)} Стабильности (пауза — фронт не сдвигается)`
          : `Пропаганда: +${Math.round(gain)} Стабильности`;
        success = true;
        Audio.playRadio();
        break;
      }
      case 'raid': {
        if (r.military < 15) {
          UI.showToast('Недостаточно военной силы', 'bad'); return;
        }
        // Raid: pick an accessible government province adjacent to revolution territory
        const revProvSetRaid = new Set(state.provinces.filter(p => isRevProv(p)).map(p => p.id));
        const raidCandidates = state.provinces
          .filter(p => !isRevProv(p) && getNeighborIds(p.id).some(id => revProvSetRaid.has(id)))
          .map(p => {
            const tm = getTerrainMod(p);
            return { prov: p, tm, score: tm.attackMult * (p.strategic + 1) };
          })
          .sort((a, b) => b.score - a.score);

        if (!raidCandidates.length) { UI.showToast('Нет доступных провинций рядом с фронтом', 'info'); return; }

        const { prov: target, tm } = raidCandidates[0];
        const govRes   = GovAI.getResources();
        const milRatio = r.military / Math.max(1, govRes.military + 100);
        const fort     = 1.0 + (target.fortification || 0) * 0.05;
        const garr     = 1.0 + Math.min(500, target.garrison || 0) * 0.002;
        const successChance = clamp(milRatio * tm.attackMult / fort / garr * 0.65, 0.12, 0.82);
        const ml_cost  = 15 + Math.random() * 5;

        r.military = clamp(r.military - ml_cost, 0, 1000);
        r.stability = clamp(r.stability - 2, 0, 100);

        if (!state.paused) {
          const terrainNote = ` [${target.typeLabel || target.type}]`;
          if (Math.random() < successChance) {
            captureProvince(target, 'revolution');
            target.garrison = Math.max(0, (target.garrison || 0) - 20);
            r.stability = clamp(r.stability + 4, 0, 100);
            MapRenderer.showBattleIcon(target.id, '⚔');
            GovAI.onPlayerAction('assault', 0.5);
            Audio.playBoom(0.5);
            message = `⚔ Рейд: захвачена ${target.name}!${terrainNote}`;
            success = true;
          } else {
            r.military = clamp(r.military - 5, 0, 1000);
            r.stability = clamp(r.stability - 2, 0, 100);
            MapRenderer.showBattleIcon(target.id, '💀');
            Audio.playBoom(0.4);
            message = `Рейд на ${target.name} отбит!${terrainNote}`;
            success = false;
          }
        } else {
          message = `Рейд подготовлен (пауза — бой не начался)`;
          success = true;
        }
        break;
      }
      case 'negotiate': {
        if (r.stability < 15) {
          UI.showToast('Недостаточно стабильности', 'bad'); return;
        }
        const int_gain = 8 + Math.random() * 8;
        const sup_gain = 4 + Math.random() * 4;
        r.stability = clamp(r.stability - 5 + sup_gain, 0, 100);
        r.international = clamp(r.international + int_gain, 0, 100);
        message = `Дипломатия: +${Math.round(int_gain)} Международной поддержки`;
        success = true;
        break;
      }
      case 'supply': {
        if (r.international < 12) {
          UI.showToast('Недостаточно Международной поддержки', 'bad'); return;
        }
        const trs_gain = 1.5 + Math.random() * 1;
        const mil_gain = 10 + Math.random() * 10;
        r.international = clamp(r.international - 12, 0, 100);
        r.treasury   = clamp(r.treasury + trs_gain, 0, 10);
        r.military   = clamp(r.military + mil_gain, 0, 1000);
        r.stability  = clamp(r.stability + 2, 0, 100);
        message = `Поставки прибыли: +Казна, +${Math.round(mil_gain)} Армия`;
        success = true;
        Audio.playMarching();
        break;
      }
      case 'sabotage': {
        if (r.military < 10 || r.international < 5) {
          UI.showToast('Недостаточно ресурсов для диверсии', 'bad'); return;
        }
        r.military = clamp(r.military - 10, 0, 1000);
        r.international = clamp(r.international - 5, 0, 100);
        GovAI.onPlayerAction('sabotage', 1);
        const govIndustrial = state.provinces.filter(p => !isRevProv(p) && p.factories >= 4);
        govIndustrial.slice(0, 1).forEach(p => {
          p.factories = Math.max(1, p.factories - 1);
          MapRenderer.showBattleIcon(p.id, '💣');
        });
        r.stability = clamp(r.stability + 3, 0, 100);
        Audio.playBoom(0.6);
        message = 'Диверсия проведена — промышленность режима повреждена';
        success = true;
        break;
      }
      case 'strike': {
        if (r.stability < 25) {
          UI.showToast('Недостаточно стабильности для организации забастовок', 'bad'); return;
        }
        r.stability = clamp(r.stability - 7, 0, 100);
        GovAI.onPlayerAction('strike', 1);
        r.international = clamp(r.international + 8, 0, 100);
        r.stability = clamp(r.stability + 4, 0, 100);
        message = 'Забастовки охватили заводы режима!';
        success = true;
        Audio.playCrowd(0.4);
        break;
      }
      case 'assault': {
        if (r.military < 30 || r.stability < 15) {
          UI.showToast('Недостаточно армии или стабильности', 'bad'); return;
        }
        // Major assault: capture the best government province adjacent to revolution
        const revProvSetA = new Set(state.provinces.filter(p => isRevProv(p)).map(p => p.id));
        const assaultCandidates = state.provinces
          .filter(p => !isRevProv(p) && getNeighborIds(p.id).some(id => revProvSetA.has(id)))
          .map(p => {
            const tm = getTerrainMod(p);
            return { prov: p, tm, score: tm.attackMult * (p.strategic + 1) * 2 };
          })
          .sort((a, b) => b.score - a.score);

        if (!assaultCandidates.length) {
          UI.showToast('Все провинции захвачены!', 'good'); return;
        }

        const { prov: target, tm } = assaultCandidates[0];
        const govRes   = GovAI.getResources();
        const fortMod  = 1.0 + (target.fortification || 0) * 0.04;
        const garMod   = 1.0 + Math.min(500, target.garrison || 0) * 0.0012;
        const milRatio = r.military / Math.max(1, govRes.military + 150);
        const successChance = clamp(
          (r.military / 200) * tm.attackMult / fortMod / garMod,
          0.12, 0.92
        );
        const roll = Math.random();

        r.military = clamp(r.military - 30, 0, 1000);
        r.stability = clamp(r.stability - 5, 0, 100);

        if (state.paused) {
          message = `Наступление подготовлено (пауза — фронт не движется)`;
          success = true;
        } else if (roll < successChance) {
          captureProvince(target, 'revolution');
          MapRenderer.showBattleIcon(target.id, '🔴');
          r.stability = clamp(r.stability + 5, 0, 100);
          GovAI.onPlayerAction('assault', 1);

          // Breakthrough: overwhelm adjacent government provinces
          if (milRatio > 1.3 && roll < successChance * 0.55) {
            const adjGovProvs = getNeighborIds(target.id)
              .map(id => state.provinces.find(p => p.id === id))
              .filter(p => p && !isRevProv(p))
              .sort((a, b) => getTerrainMod(b).attackMult - getTerrainMod(a).attackMult)
              .slice(0, 2);
            const btNames = [];
            adjGovProvs.forEach(adj => {
              const adjTm   = getTerrainMod(adj);
              const adjFort = 1.0 + (adj.fortification || 0) * 0.04;
              if (Math.random() < 0.55 * adjTm.attackMult / adjFort) {
                captureProvince(adj, 'revolution');
                MapRenderer.showBattleIcon(adj.id, '⚡');
                btNames.push(adj.name);
              }
            });
            r.stability = clamp(r.stability + 5, 0, 100);
            const btStr = btNames.length ? ` → ПРОРЫВ: ${btNames.join(', ')}!` : '';
            const terrainTag = tm.attackMult < 0.6 ? ` [тяжёлый рельеф]` : '';
            message = `🔴 Захвачена ${target.name}${terrainTag}!${btStr}`;
            Audio.playBoom(0.9);
            UI.addLog(message, 'good');
          } else {
            const terrainTag = tm.attackMult < 0.6 ? ` (тяжёлый рельеф)` : '';
            message = `🔴 Захвачена ${target.name}${terrainTag}!`;
            Audio.playBoom(0.7);
          }
          success = true;
        } else {
          r.military  = clamp(r.military  - 15, 0, 1000);
          r.stability = clamp(r.stability - 3,  0, 100);
          MapRenderer.showBattleIcon(target.id, '💀');
          Audio.playBoom(0.5);
          const terrainLabel = tm.defenseMult > 1.4
            ? ` — укреплённый ${target.typeLabel || target.type}!` : '';
          message = `Наступление на ${target.name} отбито${terrainLabel}`;
          success = false;
        }
        break;
      }
    }

    if (message) {
      UI.showToast(message, success ? 'good' : 'bad');
      UI.addLog(message, success ? 'good' : 'bad');
    }

    if (success) {
      actionCooldowns[actionId] = ACTION_COOLDOWN;
      UI.updateResourceDisplay();
    }
  }

  // =====================================================================
  // SPEED CONTROL
  // =====================================================================
  function setSpeed(speed) {
    if (gameOver) return;
    state.speed = speed;
    state.paused = (speed === 0);
    state.lastSpeed = speed > 0 ? speed : state.lastSpeed;
    stopLoop();
    if (speed > 0 && !eventPaused) startLoop();
    UI.updateSpeedDisplay(speed);

    // Adjust music intensity
    if (speed >= 3) Audio.setMusicState('tense');
    else Audio.setMusicState('calm');
  }

  // =====================================================================
  // MUSIC STATE BASED ON GAME STATE
  // =====================================================================
  function updateMusicState() {
    const r = state.resources;
    const ctrl = MapRenderer.getRevControlPercent(state.provinces);

    if (ctrl > 70 || r.military > 300) {
      Audio.setMusicState('battle');
    } else if (ctrl < 30 || r.morale < 30) {
      Audio.setMusicState('tense');
    } else {
      Audio.setMusicState('calm');
    }
  }

  // =====================================================================
  // WIN/LOSE CONDITIONS
  // =====================================================================
  function checkWinConditions() {
    if (gameOver) return;

    const r = state.resources;
    const ctrlPct = MapRenderer.getRevControlPercent(state.provinces);

    const context = {
      r,
      provinces: state.provinces,
      controlPercent: ctrlPct,
      daysPassed: state.daysPassed
    };

    // Check if Valograd (capital) is captured — major milestone
    const capital = state.provinces.find(p => p.id === 'valograd');
    if (capital && isRevProv(capital) && !state.capitalWarned) {
      state.capitalWarned = true;
      UI.showToast('⚡ Валоград почти под контролем революции!', 'info');
      Audio.playAlert();
    }

    // ---- Critical warnings (fire once per threshold breach) ----
    if (ctrlPct <= 10 && !state.warnedTerritory) {
      state.warnedTerritory = true;
      UI.addLog('⚠️ Революция теряет последние провинции! Ещё немного — и конец.', 'bad');
      UI.showToast('⚠️ Почти все территории потеряны!', 'bad');
      Audio.playAlert();
    } else if (ctrlPct > 15) {
      state.warnedTerritory = false; // reset if they recover
    }
    if (r.stability <= 8 && !state.warnedStability) {
      state.warnedStability = true;
      UI.addLog('⚠️ Стабильность критически мала! Движение под угрозой распада.', 'bad');
      UI.showToast('⚠️ Стабильность критически мала!', 'bad');
      Audio.playAlert();
    } else if (r.stability > 12) {
      state.warnedStability = false;
    }

    // Check endings
    for (const ending of DATA.endings) {
      if (ending.condition(context)) {
        triggerEnding(ending);
        return;
      }
    }
  }

  function triggerEnding(ending) {
    gameOver = true;
    stopLoop();
    setTimeout(() => {
      UI.showEnding(ending, state);
    }, 1000);
  }

  // =====================================================================
  // SAVE / LOAD
  // =====================================================================
  function saveGame(auto = false, slot = 0) {
    try {
      const key = `revol_save_${slot}`;
      // Sync p.control before serialising (always 0 or 100 as set by captureProvince)
      const saveData = {
        state: JSON.parse(JSON.stringify(state)),
        version: '1.1',
        savedAt: Date.now(),
        name: auto ? 'Автосохранение' : `${new Date().toLocaleDateString('ru-RU')}`
      };
      localStorage.setItem(key, JSON.stringify(saveData));
      if (!auto) UI.showToast('Игра сохранена', 'good');
    } catch(e) {
      UI.showToast('Ошибка сохранения', 'bad');
    }
  }

  function saveToSlot(slotIdx) {
    saveGame(false, slotIdx);
    UI.renderSaveSlots();
  }

  function saveSetup(slotIdx) {
    try {
      const setupData = {
        provinces: JSON.parse(JSON.stringify(state.provinces.map(p => ({
          id: p.id, isRev: isRevProv(p), buildings: p.buildings || []
        })))),
        // legacy: keep control field for old saves
        // control: p.control  ← removed
        difficulty: state.difficulty,
        savedAt: Date.now(),
        name: `Сетап ${new Date().toLocaleDateString('ru-RU')}`
      };
      localStorage.setItem(`revol_setup_${slotIdx}`, JSON.stringify(setupData));
      UI.showToast('Сетап сохранён', 'good');
      UI.renderSaveSlots();
    } catch(e) {
      UI.showToast('Ошибка сохранения сетапа', 'bad');
    }
  }

  function loadFromSlot(slotIdx) {
    const key = `revol_save_${slotIdx}`;
    const saved = localStorage.getItem(key);
    if (!saved) { UI.showToast('Слот пуст', 'info'); return; }
    try {
      const data = JSON.parse(saved);
      const inGame = document.getElementById('game-screen')?.classList.contains('active');
      if (!inGame) {
        UI.showScreen('game-screen');
        Audio.resume();
        setTimeout(() => { Audio.startMusic(); loadState(data); }, 300);
      } else {
        loadState(data);
      }
      UI.hideLoadModal();
    } catch(e) {
      UI.showToast('Ошибка загрузки', 'bad');
    }
  }

  function loadSetup(slotIdx) {
    const key = `revol_setup_${slotIdx}`;
    const saved = localStorage.getItem(key);
    if (!saved) { UI.showToast('Слот пуст', 'info'); return; }
    try {
      const setup = JSON.parse(saved);
      // Apply control/buildings from the setup to DATA.provinces
      setup.provinces.forEach(sp => {
        const prov = DATA.provinces.find(p => p.id === sp.id);
        if (prov) {
          // support both new (isRev) and legacy (control) setup saves
          prov.control   = sp.isRev !== undefined ? (sp.isRev ? 100 : 0)
                         : (sp.control !== undefined ? sp.control : prov.control);
          prov.buildings = sp.buildings || [];
        }
      });
      UI.showToast('Сетап загружен — выберите сложность и начните игру', 'good');
      UI.hideLoadModal();
      UI.showScreen('difficulty-screen');
    } catch(e) {
      UI.showToast('Ошибка загрузки сетапа', 'bad');
    }
  }

  function loadState(data) {
    if (!data || !data.state) throw new Error('Invalid save data');

    gameOver = false;
    eventPaused = false;
    actionCooldowns = {};

    state = data.state;
    state.activeEvent = null;

    // Migrate saves that pre-date the economy system
    if (!state.economy) {
      state.economy = {
        iron:  { production: 0, consumption: 0, stock: 0, maxStock: 200 },
        coal:  { production: 0, consumption: 0, stock: 0, maxStock: 300 },
        food:  { production: 0, consumption: 0, stock: 0, maxStock: 500 },
        goods: { production: 0, consumption: 0, stock: 0, maxStock: 400 }
      };
    }
    // Migrate saves that pre-date the mobilization system
    if (!state.mobilizationLaw) state.mobilizationLaw = 'partial';
    if (state.manpower === undefined) state.manpower = 0;
    // Migrate new army stats
    if (state.armyEquipment === undefined) state.armyEquipment = 50;
    if (state.armyQuality   === undefined) state.armyQuality   = 40;
    if (!state.generals)      state.generals      = [];
    if (!state.militaryDoctrine) state.militaryDoctrine = 'regular';
    if (!state.warEconomy)       state.warEconomy       = 'peacetime';
    // Migrate old industry resource → treasury
    if (state.resources.industry !== undefined && state.resources.treasury === undefined) {
      state.resources.treasury = Math.round(state.resources.industry / 15);
      delete state.resources.industry;
    }
    if (state.resources.treasury === undefined) state.resources.treasury = 4;
    // Migrate support + morale → stability
    if (state.resources.support !== undefined || state.resources.morale !== undefined) {
      const s = state.resources.support || 0;
      const m = state.resources.morale  || 0;
      state.resources.stability = Math.round((s + m) / 2);
      delete state.resources.support;
      delete state.resources.morale;
    }
    if (state.resources.stability === undefined) state.resources.stability = 55;
    // Migrate frontX
    if (state.frontX === undefined) state.frontX = 380;
    // Migrate provinces that lack buildings array
    state.provinces.forEach(p => { if (!p.buildings) p.buildings = []; });
    // Clamp control to valid range — preserve partial values from saves (gradual system).
    state.provinces.forEach(prov => {
      prov.control = Math.max(0, Math.min(100, prov.control || 0));
      // Migrate saves that lack capitalCitySide
      if (!prov.capitalCitySide) {
        prov.capitalCitySide = prov.control >= 50 ? 'revolution' : 'government';
      }
    });

    UI.init();
    MapRenderer.render(state.provinces);
    GovAI.init(state.difficulty);
    EventSystem.initQueue();
    if (typeof MilitarySystem !== 'undefined') { MilitarySystem.reset(); MilitarySystem.spawnFrontlineUnits(); }
    if (typeof DevMode !== 'undefined') DevMode.applyCustomNames();

    UI.updateResourceDisplay();
    UI.updateDate(state.date);
    UI.updateSpeedDisplay(state.speed);
    UI.addLog('Игра загружена. Продолжаем борьбу.', 'event');

    startLoop();
  }

  // =====================================================================
  // MOBILIZATION LAW
  // =====================================================================
  function setMobilizationLaw(law) {
    if (!state || !['volunteer', 'partial', 'general'].includes(law)) return;
    const prev = state.mobilizationLaw || 'partial';
    if (prev === law) return;
    state.mobilizationLaw = law;
    const labels = { volunteer: 'Добровольная', partial: 'Частичная', general: 'Всеобщая' };
    UI.addLog(`🪖 Закон о мобилизации: ${labels[law]}`, 'event');
    UI.showToast(`Мобилизация: ${labels[law]}`, 'good');
    if (law === 'general' && prev !== 'general') {
      state.resources.stability = clamp(state.resources.stability - 5, 0, 100);
      UI.addLog('⚠ Всеобщая мобилизация снижает стабильность!', 'bad');
    } else if (law === 'volunteer' && prev === 'general') {
      state.resources.stability = clamp(state.resources.stability + 3, 0, 100);
      UI.addLog('Мобилизация ослаблена. Часть солдат демобилизована.', 'event');
    }
  }

  function getMobilizationInfo() {
    if (!state) return null;
    return {
      law: state.mobilizationLaw || 'partial',
      manpower: state.manpower || 0,
      military: state.resources ? state.resources.military : 0
    };
  }

  // =====================================================================
  // MILITARY DOCTRINE & WAR ECONOMY
  // =====================================================================
  function setMilitaryDoctrine(doctrine) {
    if (!state || !['guerrilla', 'regular', 'shock'].includes(doctrine)) return;
    state.militaryDoctrine = doctrine;
    const labels = { guerrilla: 'Партизанская', regular: 'Регулярная', shock: 'Ударная' };
    UI.addLog(`⚔ Доктрина изменена: ${labels[doctrine]}`, 'event');
    UI.showToast(`Доктрина: ${labels[doctrine]}`, 'good');
  }

  function setWarEconomy(level) {
    if (!state || !['peacetime', 'war', 'total'].includes(level)) return;
    const prev = state.warEconomy || 'peacetime';
    state.warEconomy = level;
    const labels = { peacetime: 'Мирное время', war: 'Военная экономика', total: 'Тотальная война' };
    if (level === 'total' && prev !== 'total') {
      state.resources.stability = clamp(state.resources.stability - 8, 0, 100);
      UI.addLog('⚠ Тотальная война! Стабильность снижается, производство максимальное.', 'bad');
    } else if (level === 'war' && prev === 'peacetime') {
      state.resources.stability = clamp(state.resources.stability - 3, 0, 100);
      UI.addLog('🏭 Военная экономика! Заводы работают для фронта.', 'event');
    } else if (level === 'peacetime') {
      state.resources.stability = clamp(state.resources.stability + 4, 0, 100);
    }
    UI.showToast(`Экономика: ${labels[level]}`, 'good');
  }

  // =====================================================================
  // GENERALS
  // =====================================================================
  function appointGeneral(generalId) {
    if (!state) return;
    const gdef = GENERALS_POOL.find(g => g.id === generalId);
    if (!gdef) return;
    if (!state.generals) state.generals = [];
    if (state.generals.includes(generalId)) {
      UI.showToast('Генерал уже назначен', 'info'); return;
    }
    if (state.generals.length >= 3) {
      UI.showToast('Максимум 3 генерала одновременно', 'bad'); return;
    }
    if (state.resources.treasury < gdef.cost) {
      UI.showToast(`Недостаточно средств в казне (нужно ${gdef.cost})`, 'bad'); return;
    }
    state.resources.treasury = clamp(state.resources.treasury - gdef.cost, 0, 10);
    state.generals.push(generalId);
    // Apply instant bonuses
    if (gdef.bonus.equipmentBonus) state.armyEquipment = clamp(state.armyEquipment + gdef.bonus.equipmentBonus, 0, 100);
    if (gdef.bonus.qualityBonus)   state.armyQuality   = clamp(state.armyQuality   + gdef.bonus.qualityBonus,   0, 100);
    UI.addLog(`🎖 ${gdef.name} назначен командующим (${gdef.specialty})`, 'good');
    UI.showToast(`Генерал ${gdef.name} назначен!`, 'good');
  }

  function dismissGeneral(generalId) {
    if (!state || !state.generals) return;
    const idx = state.generals.indexOf(generalId);
    if (idx === -1) return;
    state.generals.splice(idx, 1);
    const gdef = GENERALS_POOL.find(g => g.id === generalId);
    const name = gdef ? gdef.name : generalId;
    UI.addLog(`${name} снят с командования.`, 'event');
    UI.showToast(`Генерал ${name} снят`, 'info');
  }

  function reequipArmy() {
    if (!state) return;
    const eco = state.economy;
    if (!eco) { UI.showToast('Нет данных экономики', 'bad'); return; }
    // Spend iron + coal to re-equip
    const ironAvail  = eco.iron.stock  || 0;
    const coalAvail  = eco.coal.stock  || 0;
    if (ironAvail < 10 && coalAvail < 10) {
      UI.showToast('Недостаточно железа и угля для переоснащения', 'bad'); return;
    }
    const spend = Math.min(30, ironAvail, coalAvail);
    eco.iron.stock  = clamp(eco.iron.stock  - spend * 0.5, 0, eco.iron.maxStock);
    eco.coal.stock  = clamp(eco.coal.stock  - spend * 0.5, 0, eco.coal.maxStock);
    const eqGain = 5 + spend * 0.8;
    state.armyEquipment = clamp(state.armyEquipment + eqGain, 0, 100);
    UI.addLog(`🔫 Армия переоснащена (+${eqGain.toFixed(0)}% оснащённости)`, 'good');
    UI.showToast(`Оснащённость +${eqGain.toFixed(0)}%`, 'good');
  }

  function trainArmy() {
    if (!state) return;
    if (state.resources.treasury < 1) {
      UI.showToast('Недостаточно средств для боевой подготовки', 'bad'); return;
    }
    state.resources.treasury = clamp(state.resources.treasury - 1, 0, 10);
    const qGain = 3 + Math.random() * 5;
    state.armyQuality = clamp(state.armyQuality + qGain, 0, 100);
    state.resources.stability = clamp(state.resources.stability + 1, 0, 100);
    UI.addLog(`📋 Боевая подготовка проведена (+${qGain.toFixed(0)}% качества)`, 'good');
    UI.showToast(`Качество армии +${qGain.toFixed(0)}%`, 'good');
  }

  function getGeneralsPool() {
    return GENERALS_POOL;
  }

  // =====================================================================
  // UTILITY
  // =====================================================================
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  // =====================================================================
  // PUBLIC API
  // =====================================================================
  return {
    get state()        { return state; },
    get BUILDING_TYPES(){ return BUILDING_TYPES; },
    get MILITARY_PRODUCTS(){ return MILITARY_PRODUCTS; },
    get GENERALS_POOL(){ return GENERALS_POOL; },
    get economy()      { return state ? state.economy : null; },
    get equipmentStocks() { return state ? state.equipmentStocks : null; },
    getTreasuryLabel,
    pushGlobalFront,
    captureProvince,
    isRevProv,
    getNeighborIds,
    getTerrainMod,
    init,
    gameTick,
    setSpeed,
    doAction,
    pauseForEvent,
    resumeAfterEvent,
    saveGame,
    saveToSlot,
    saveSetup,
    loadState,
    loadFromSlot,
    loadSetup,
    startConstruction,
    setBuildingMode,
    setBuildingMilitaryProduct,
    setMobilizationLaw,
    getMobilizationInfo,
    setMilitaryDoctrine,
    setWarEconomy,
    appointGeneral,
    dismissGeneral,
    reequipArmy,
    trainArmy,
    getGeneralsPool
  };
})();
