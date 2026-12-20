// Reality Strike V12 — Between-Wave "Deva Boon" Roguelite Upgrade System & Elemental Combo Rules.

export const DEVA_BOONS = [
  {
    id: 'agni_wrath',
    deity: 'AGNI DEVA',
    name: "Agni's Wrath",
    icon: '🔥',
    color: '#ff6420',
    desc: '+40% Agni & Brahmastra blast radius, +1.5s burn duration'
  },
  {
    id: 'vayu_swift',
    deity: 'VAYU DEVA',
    name: "Vayu's Swiftness",
    icon: '🌪',
    color: '#4bf3d4',
    desc: '+25% faster bow draw speed & quicker quiver refill'
  },
  {
    id: 'indra_chain',
    deity: 'INDRA DEVA',
    name: "Indra's Chain",
    icon: '⚡',
    color: '#9c8cff',
    desc: '+2 extra chain lightning targets & +2.5m lightning reach'
  },
  {
    id: 'gandiva_quiver',
    deity: 'GANDIVA',
    name: 'Gandiva Blessing',
    icon: '🏹',
    color: '#ffd27a',
    desc: '+4 max arrows & +35% faster Tapasya energy recharge'
  },
  {
    id: 'dhyana_mastery',
    deity: 'YOGA SHAKTI',
    name: 'Dhyana Mastery',
    icon: '👁',
    color: '#7cd8ff',
    desc: 'Dhyana slow-motion lasts 50% longer & +1 critical headshot damage'
  },
  {
    id: 'amrita_vitality',
    deity: 'AMRITA',
    name: 'Amrita Vitality',
    icon: '🛡',
    color: '#6de0a8',
    desc: 'Restore +35 Health immediately & raise Max Health by +20'
  },
  {
    id: 'surya_precision',
    deity: 'SURYA DEVA',
    name: 'Surya Precision',
    icon: '☀',
    color: '#ffe878',
    desc: '+1 bonus damage on every Steel & Divya Astra arrow'
  }
];

export function defaultModifiers() {
  return {
    aoeMult: 1.0,
    burnBonusSec: 0,
    drawSpeedMult: 1.0,
    reloadSpeedMult: 1.0,
    extraChains: 0,
    extraChainRange: 0,
    bonusAmmo: 0,
    energyGainMult: 1.0,
    dhyanaDrainMult: 1.0,
    bonusCritDamage: 0,
    bonusDamage: 0,
    maxHealth: 100,
    picked: []
  };
}

export function applyBoon(mods, boonId, run = null) {
  const m = mods || defaultModifiers();
  m.picked = [...(m.picked || []), boonId];
  switch (boonId) {
    case 'agni_wrath':
      m.aoeMult = +(m.aoeMult + 0.4).toFixed(2);
      m.burnBonusSec += 1.5;
      break;
    case 'vayu_swift':
      m.drawSpeedMult = +(m.drawSpeedMult + 0.25).toFixed(2);
      m.reloadSpeedMult = +(m.reloadSpeedMult + 0.25).toFixed(2);
      break;
    case 'indra_chain':
      m.extraChains += 2;
      m.extraChainRange += 2.5;
      break;
    case 'gandiva_quiver':
      m.bonusAmmo += 4;
      m.energyGainMult = +(m.energyGainMult + 0.35).toFixed(2);
      if (run) run.ammo += 4;
      break;
    case 'dhyana_mastery':
      m.dhyanaDrainMult = Math.max(0.35, +(m.dhyanaDrainMult * 0.65).toFixed(2));
      m.bonusCritDamage += 1;
      break;
    case 'amrita_vitality':
      m.maxHealth += 20;
      if (run) run.health = Math.min(m.maxHealth, run.health + 35);
      break;
    case 'surya_precision':
      m.bonusDamage += 1;
      break;
    default:
      break;
  }
  return m;
}

export function pickBoons(count = 3, rng = Math.random) {
  const pool = [...DEVA_BOONS];
  const out = [];
  while (out.length < count && pool.length) {
    const idx = Math.floor(rng() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

// Detect Mahabharat Elemental Astra Combos on impact!
export function detectElementalCombo(astraId, targetState) {
  if (!astraId || astraId === 'steel' || !targetState) return null;
  if (astraId === 'vayu' && targetState.burning) {
    return { id: 'firestorm', name: 'FIRESTORM', icon: '🔥🌪', bonusDamage: 4, radius: 7.0, score: 120, color: 0xff7b22 };
  }
  if ((astraId === 'vajra' && targetState.burning) || (astraId === 'agni' && targetState.stunned)) {
    return { id: 'overload', name: 'AGNI-VAJRA OVERLOAD', icon: '⚡🔥', bonusDamage: 3, radius: 5.5, score: 100, color: 0xd088ff };
  }
  if (astraId === 'vajra' && targetState.gale) {
    return { id: 'tempest', name: 'TEMPEST STORM', icon: '🌪⚡', bonusDamage: 2, radius: 12.0, score: 100, color: 0x70f8ff };
  }
  return null;
}
