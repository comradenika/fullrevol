/**
 * РЕВОЛЮЦИЯ — Government AI
 *
 * Authoritarian-capitalist regime. Always plays at maximum pressure
 * regardless of the difficulty setting chosen by the player.
 * The AI can perform assault, raids, propaganda, crackdowns, economic
 * blockades, martial law, supply-line attacks, repression and foreign aid —
 * multiple actions per tick whenever their individual cooldowns allow it.
 */

const GovAI = (() => {
  'use strict';

  // ── Government resource pool ─────────────────────────────────────────
  // These represent the regime's internal capacity, separate from the
  // player's resource pool (state.resources).
  let g = {
    military:     450,
    industry:      75,
    support:       55,   // civilian loyalty to the regime
    morale:        80,
    international: 60   // foreign-backer approval
  };

  // Active buffs (national spirits)
  let spirits = [];

  // Per-action cooldowns (in game ticks)
  const CD = {
    assault:          0,
    tacticalRaid:     0,
    crackdown:        0,
    economicBlockade: 0,
    martialLaw:       0,
    foreignAid:       0,
    mediaBlitz:       0,
    supplyPressure:   0,
    repression:       0,
    reinforce:        0,
    construction:     0   // AI building placement
  };

  // ── Init ─────────────────────────────────────────────────────────────
  function init(/* diff — intentionally ignored, AI is always maximum */) {
    g = { military: 450, industry: 75, support: 55, morale: 80, international: 60 };
    spirits = [];
    for (const k in CD) CD[k] = 0;
    // Permanent foreign-adviser spirit gives steady military recovery
    spirits.push({ name: 'Иностранные советники', bonus: { military: 4 }, duration: 99999 });
  }

  // ── Main tick ────────────────────────────────────────────────────────
  // Called every game tick by the game loop (only when NOT paused).
  function tick(state) {
    const r      = state.resources;
    const provs  = state.provinces;
    const revPct = MapRenderer.getRevControlPercent(provs);

    // Tick down cooldowns
    for (const k in CD) if (CD[k] > 0) CD[k]--;

    // ── Natural recovery ──────────────────────────────────────────────
    g.industry = Math.min(100, g.industry + 0.6);
    g.morale   = Math.min(100, g.morale   + 0.3);
    g.support  = Math.min(85,  g.support  + 0.2);

    // Apply national spirits
    spirits.forEach(s => {
      for (const [k, v] of Object.entries(s.bonus || {})) {
        g[k] = Math.min(2000, g[k] + v);
      }
      s.duration--;
    });
    spirits = spirits.filter(s => s.duration > 0);

    // No contested provinces in binary control system — drain removed

    // Crisis penalty — low morale compounds resource drain
    if (g.morale < 35) {
      g.military -= 3;
      g.industry -= 1.5;
    }

    // ── Decision tree (always-hard, multi-action per tick) ─────────────

    // 1. Full military assault — triggered when revolution is spreading
    if (revPct > 50 && g.military > 120 && CD.assault <= 0) {
      doAssault(state);
      CD.assault = 12;
    }

    // 2. Tactical raid — constant low-level pressure on the weakest flank
    if (g.military > 70 && CD.tacticalRaid <= 0) {
      doTacticalRaid(state);
      CD.tacticalRaid = 8;
    }

    // 3. Media blitz — state propaganda when player support is growing
    if (r.support > 60 && g.industry > 15 && CD.mediaBlitz <= 0) {
      doMediaBlitz(state);
      CD.mediaBlitz = 35;
    }

    // 4. Ideological crackdown — suppress leaders when support is very high
    if (r.support > 78 && CD.crackdown <= 0) {
      doCrackdown(state);
      CD.crackdown = 40;
    }

    // 5. Supply-line attack — disrupt player military when it is strong
    if (r.military > 160 && CD.supplyPressure <= 0) {
      doSupplyPressure(state);
      CD.supplyPressure = 25;
    }

    // 6. Economic blockade — sanctions when player treasury is thriving
    if (r.treasury > 5 && CD.economicBlockade <= 0) {
      doEconomicBlockade(state);
      CD.economicBlockade = 40;
    }

    // 7. Political repression — secret police when player morale is high
    if (r.morale > 72 && CD.repression <= 0) {
      doRepression(state);
      CD.repression = 50;
    }

    // 8. Martial law on the most threatened province
    if (revPct > 42 && CD.martialLaw <= 0) {
      doMartialLaw(state);
      CD.martialLaw = 40;
    }

    // 9. Seek foreign aid when own military pool runs low
    if (g.military < 200 && CD.foreignAid <= 0) {
      doForeignAid(state);
      CD.foreignAid = 45;
    }

    // 10. Routine reinforcement — keep government provinces fortified
    if (g.military > 90 && CD.reinforce <= 0) {
      doReinforce(state);
      CD.reinforce = 10;
    }

    // 11. AI construction — build economy/military buildings on government provinces
    if (CD.construction <= 0) {
      doAIBuild(state);
      CD.construction = 45;
    }
  }

  // ── AI BUILDING LOGIC ─────────────────────────────────────────────────
  /**
   * Government AI tries to maintain a healthy economy by building on
   * government-controlled provinces. Priority:
   *  1. Farms if food stock is low
   *  2. Workshops for goods/morale
   *  3. Factories for weapons production when under pressure
   */
  function doAIBuild(state) {
    const eco     = state.economy;
    const govProvs = state.provinces.filter(p => p.control < 50);
    if (!govProvs.length) return;

    // Pick what to build
    let buildType = null;
    let buildMode = null;

    if (eco && eco.food.stock < 80) {
      buildType = 'farm';
      buildMode = 'farming';
    } else if (eco && eco.goods.stock < 50) {
      buildType = 'workshop';
      buildMode = 'goods';
    } else if (g.military < 300) {
      buildType = 'factory';
      buildMode = 'weapons';
    } else {
      buildType = 'workshop';
      buildMode = 'goods';
    }

    const BT = typeof Game !== 'undefined' ? Game.BUILDING_TYPES : null;
    if (!BT || !BT[buildType]) return;

    // Find a suitable province (prefer strategic ones, cap 3 per type)
    const candidates = govProvs
      .filter(p => (p.buildings || []).filter(b => b.type === buildType).length < 3)
      .sort((a, b) => (b.strategic || 0) - (a.strategic || 0));
    if (!candidates.length) return;

    const prov = candidates[0];
    if (!prov.buildings) prov.buildings = [];
    const bt = BT[buildType];
    const id  = `bld_ai_${Date.now()}_${Math.random().toString(36).slice(2,6)}`;
    prov.buildings.push({
      id, type: buildType, mode: buildMode,
      progress: 0, maxProgress: bt.buildTime,
      side: 'government'
    });

    // Deduct from AI industry pool
    g.industry = Math.max(0, g.industry - (bt.cost.treasury ? bt.cost.treasury * 5 : 15));
  }

  // ── Action implementations ────────────────────────────────────────────

  // ── Per-province terrain modifier table (mirrors game.js) ───────────
  const GOV_TERRAIN = {
    mountain:    { govAttackMult: 0.35, defBonus: 1.80 },
    border:      { govAttackMult: 0.58, defBonus: 1.35 },
    fortress:    { govAttackMult: 0.40, defBonus: 1.95 },
    capital:     { govAttackMult: 0.50, defBonus: 1.80 },
    industrial:  { govAttackMult: 0.85, defBonus: 1.15 },
    agricultural:{ govAttackMult: 1.10, defBonus: 0.90 },
    plains:      { govAttackMult: 1.22, defBonus: 0.82 },
  };
  function govTerrainMod(prov) {
    return GOV_TERRAIN[prov.type] || GOV_TERRAIN.agricultural;
  }

  /**
   * Full military assault — heavy push on the most exposed revolutionary
   * sector, accounting for terrain, fortification and garrison.
   */
  function doAssault(state) {
    const r = state.resources;
    // Candidates: revolution provinces (control>=50) adjacent to government province
    const govProvSet = new Set(state.provinces.filter(p => p.control < 50).map(p => p.id));
    const candidates = state.provinces
      .filter(p => {
        if (p.control < 50) return false;
        const Game = typeof window !== 'undefined' && window.Game;
        const getN = Game && Game.getNeighborIds ? Game.getNeighborIds : () => [];
        return getN(p.id).some(id => govProvSet.has(id));
      })
      .map(p => {
        const tm = govTerrainMod(p);
        return { prov: p, tm, score: tm.govAttackMult * (p.strategic + 1) };
      })
      .sort((a, b) => b.score - a.score);

    if (!candidates.length) return;

    const { prov: target, tm } = candidates[0];
    const fortMod  = 1.0 + (target.fortification || 0) * 0.025;
    const garMod   = 1.0 + Math.min(500, target.garrison || 0) * 0.001;
    const milRatio = (g.military + 150) / Math.max(1, r.military + 100);
    const successChance = Math.min(0.85,
      milRatio * tm.govAttackMult / fortMod / garMod * 0.70
    );

    g.military = Math.max(0, g.military - 22);

    if (Math.random() < successChance) {
      const GameRef = typeof window !== 'undefined' && window.Game;
      if (GameRef && GameRef.captureProvince) {
        GameRef.captureProvince(target, 'government');
      }
      // Government breakthrough — cascade to adjacent revolution province
      if (milRatio > 1.5 && Math.random() < tm.govAttackMult * 0.30) {
        const Game2 = typeof window !== 'undefined' && window.Game;
        const getN = Game2 && Game2.getNeighborIds ? Game2.getNeighborIds : () => [];
        getN(target.id)
          .map(id => state.provinces.find(p => p.id === id))
          .filter(p => p && p.control >= 50)
          .slice(0, 1)
          .forEach(adj => {
            if (Game2 && Game2.captureProvince) {
              Game2.captureProvince(adj, 'government');
            }
            MapRenderer.showBattleIcon(adj.id, '💥');
          });
      }
      r.military = Math.max(0, r.military - 6);
      r.morale   = Math.max(0, r.morale   - 3);
      MapRenderer.showBattleIcon(target.id, '🔵');
      if (Math.random() < 0.45) {
        const terrainTag = tm.govAttackMult < 0.6
          ? ` [труднодоступно]` : '';
        UI.addLog(`🔵 Режим захватил ${target.name}${terrainTag}!`, 'bad');
      }
    } else {
      r.morale = Math.min(100, r.morale + 2);
      if (Math.random() < 0.25)
        UI.addLog(`Наступление режима на ${target.name} отражено!`, 'good');
    }

    Audio.playBoom(0.35);
  }

  /**
   * Tactical raid — quick strike on the most exposed, low-fortification
   * contested sectors. Uses terrain to pick soft spots.
   */
  function doTacticalRaid(state) {
    // Targets: revolution provinces (control>=50) adjacent to government territory
    const govProvSetR = new Set(state.provinces.filter(p => p.control < 50).map(p => p.id));
    const raidTargets = state.provinces
      .filter(p => {
        if (p.control < 50) return false;
        const Game = typeof window !== 'undefined' && window.Game;
        const getN = Game && Game.getNeighborIds ? Game.getNeighborIds : () => [];
        return getN(p.id).some(id => govProvSetR.has(id));
      })
      .map(p => {
        const tm = govTerrainMod(p);
        const exposure = tm.govAttackMult / (1 + (p.fortification || 0) * 0.08);
        return { prov: p, tm, exposure };
      })
      .sort((a, b) => b.exposure - a.exposure);

    if (!raidTargets.length) return;

    const raidsCount = g.military > 200 ? 2 : 1;
    raidTargets.slice(0, raidsCount).forEach(({ prov: target, tm }) => {
      const pressure = Math.min(1, g.military / 500) * tm.govAttackMult * (g.morale / 100);
      if (Math.random() < pressure * 0.35) {
        const GameRef = typeof window !== 'undefined' && window.Game;
        if (GameRef && GameRef.captureProvince) {
          GameRef.captureProvince(target, 'government');
        }
        MapRenderer.showBattleIcon(target.id, '⚡');
        if (Math.random() < 0.30) {
          UI.addLog(`⚡ Карательный рейд режима захватил ${target.name}!`, 'bad');
        }
      }
      g.military = Math.max(0, g.military - 9);
    });
  }

  /**
   * State media blitz — regime broadcasts reduce revolutionary support;
   * also softens public will in contested provinces.
   */
  function doMediaBlitz(state) {
    // Media blitz: hurts civilian support and revolution ideology (no direct territorial effect)
    g.industry -= 8;
    state.resources.support = Math.max(0, state.resources.support - (2 + Math.random() * 3));
    state.resources.morale  = Math.max(0, state.resources.morale  - (1 + Math.random() * 2));
    UI.addLog(`Режим развернул медиавойну`, 'bad');
  }

  /**
   * Ideological crackdown — arrests leaders and silences dissent.
   * Damages player support and morale; boosts regime's own loyalty.
   */
  function doCrackdown(state) {
    state.resources.support = Math.max(0, state.resources.support - (3 + Math.random() * 4));
    state.resources.morale  = Math.max(0, state.resources.morale  - (2 + Math.random() * 3));
    g.morale  = Math.min(100, g.morale  + 6);
    g.support = Math.min(100, g.support + 4);
    UI.addLog('Режим проводит идеологические репрессии', 'bad');
  }

  /**
   * Supply-line attack — regime saboteurs disrupt revolutionary logistics,
   * reducing the player's military resource pool.
   */
  function doSupplyPressure(state) {
    const loss = 9 + Math.random() * 13;
    state.resources.military = Math.max(0, state.resources.military - loss);
    g.military = Math.min(2000, g.military + 10);
    UI.addLog('Режим атакует линии снабжения революции', 'bad');
  }

  /**
   * Economic blockade — international sanctions and trade embargo
   * weaken revolutionary industry and foreign support.
   */
  function doEconomicBlockade(state) {
    state.resources.treasury      = Math.max(0, state.resources.treasury      - (0.4 + Math.random() * 0.5));
    state.resources.international = Math.max(0, state.resources.international - (5  + Math.random() * 9));
    g.industry = Math.min(100, g.industry + 5);
    UI.addLog('Режим ввёл экономическую блокаду', 'bad');
  }

  /**
   * Political repression — secret-police operations erode revolutionary
   * morale and civilian support for the movement.
   */
  function doRepression(state) {
    state.resources.support = Math.max(0, state.resources.support - (3 + Math.random() * 4));
    state.resources.morale  = Math.max(0, state.resources.morale  - (3 + Math.random() * 4));
    g.support = Math.min(100, g.support + 5);
    UI.addLog('Тайная полиция режима преследует активистов', 'bad');
  }

  /**
   * Martial law — declares state of emergency in the most threatened sector,
   * massively reinforcing garrison and fortification to slow revolution.
   */
  function doMartialLaw(state) {
    // Martial law: massively fortify the most strategic government province on the front
    const Game = typeof window !== 'undefined' && window.Game;
    const getN = Game && Game.getNeighborIds ? Game.getNeighborIds : () => [];
    const revProvSet = new Set(state.provinces.filter(p => p.control >= 50).map(p => p.id));
    // Pick most strategic government province adjacent to revolution
    const target = state.provinces
      .filter(p => p.control < 50 && getN(p.id).some(id => revProvSet.has(id)))
      .sort((a, b) => b.strategic - a.strategic)[0];
    if (!target) return;

    target.garrison      = Math.min(1500, (target.garrison || 0) + 100 + Math.random() * 80);
    target.fortification = Math.min(10,   (target.fortification || 0) + 2);
    g.military -= 28;
    UI.addLog(`Военное положение в ${target.name} [укреплено: гарнизон, укрепления]`, 'bad');
  }

  /**
   * Foreign military aid — regime lobbies allied authoritarian states
   * for military and industrial support. Has a 75 % success rate.
   */
  function doForeignAid(state) {
    if (Math.random() < 0.75) {
      const milGain = 55 + Math.random() * 55;
      const indGain = 15 + Math.random() * 20;
      g.military = Math.min(2000, g.military + milGain);
      g.industry = Math.min(100,  g.industry + indGain);
      state.resources.international = Math.max(0, state.resources.international - (6 + Math.random() * 6));
      spirits.push({
        name: 'Иностранная военная помощь режиму',
        bonus: { military: 5 },
        duration: 25
      });
      UI.addLog('Режим получил крупную иностранную военную помощь!', 'bad');
      UI.updateGovSpirits(spirits);
    }
  }

  /**
   * Routine reinforcement — fortify the most strategic government province
   * on the front line (adjacent to revolution territory).
   */
  function doReinforce(state) {
    const Game = typeof window !== 'undefined' && window.Game;
    const getN = Game && Game.getNeighborIds ? Game.getNeighborIds : () => [];
    const revProvSet = new Set(state.provinces.filter(p => p.control >= 50).map(p => p.id));
    // Pick the most strategically valuable government province on the front
    const target = state.provinces
      .filter(p => p.control < 50 && getN(p.id).some(id => revProvSet.has(id)))
      .map(p => {
        const tm = govTerrainMod(p);
        return { prov: p, score: tm.defBonus * (p.strategic + 1) };
      })
      .sort((a, b) => b.score - a.score)
      .map(x => x.prov)[0];
    if (!target) return;

    const reinGain = 16 + Math.random() * 22;
    target.garrison = Math.min(1500, (target.garrison || 0) + reinGain);
    g.military = Math.max(0, g.military - 13);
  }

  // ── Reaction to player actions ────────────────────────────────────────

  /**
   * Called by the game engine when the player uses an action,
   * so the regime can respond proportionally.
   */
  function onPlayerAction(actionId, magnitude) {
    const mag = magnitude || 1;
    switch (actionId) {
      case 'sabotage':
        g.industry -= mag * 10;
        g.morale   -= mag * 5;
        break;
      case 'strike':
        g.industry -= mag * 12;
        break;
      case 'propaganda':
        g.support -= mag * 8;
        break;
      case 'assault':
        g.military -= mag * 15;
        g.morale   -= mag * 8;
        break;
      case 'raid':
        g.military -= mag * 8;
        break;
    }
    g.industry  = Math.max(0, g.industry);
    g.military  = Math.max(0, g.military);
    g.morale    = Math.max(0, g.morale);
    g.support   = Math.max(0, g.support);
  }

  // ── Public API ────────────────────────────────────────────────────────

  function getResources() { return { ...g }; }

  function isDefeated() { return g.military < 15 && g.morale < 15; }

  return { init, tick, onPlayerAction, getResources, isDefeated };
})();

