// Reality Strike V11 — Mythic Divya Astra (Celestial Arrow) definitions, mantras & Tapasya energy rules.
export const MAX_ASTRA_ENERGY = 100;

export const ASTRAS = [
  {
    id: 'steel',
    key: '1',
    name: 'Loha Baan',
    shortName: 'STEEL',
    icon: '➳',
    cost: 0,
    color: 0xffd27a,
    cssColor: '#ffd27a',
    trailColor: 0xe0bc8c,
    skyHex: 0x111722,
    fogHex: 0x141b24,
    speedMult: 1.0,
    bonusDamage: 0,
    aoeRadius: 0,
    knockback: 0,
    pierce: false,
    burnDuration: 0,
    stunDuration: 0,
    chainRange: 0,
    chainMax: 0,
    boltClearRadius: 0.38,
    mantra: 'FORGED STEEL',
    invocation: '',
    desc: 'Precision arrow · restores Tapasya energy on hit'
  },
  {
    id: 'agni',
    key: '2',
    name: 'Agni Astra',
    shortName: 'AGNI',
    icon: '🔥',
    cost: 20,
    color: 0xff4e12,
    cssColor: '#ff6420',
    trailColor: 0xffaa33,
    skyHex: 0x26100a,
    fogHex: 0x2c130c,
    speedMult: 1.08,
    bonusDamage: 2,
    aoeRadius: 3.6,
    knockback: 0.9,
    pierce: false,
    burnDuration: 4.5,
    stunDuration: 0,
    chainRange: 0,
    chainMax: 0,
    boltClearRadius: 0.55,
    mantra: 'AGNI ASTRA · INFERNO',
    invocation: 'ॐ अग्नये नमः · AGNI ASTRA',
    desc: 'Blazing fire arrow · engulfs & burns rakshas in flames'
  },
  {
    id: 'vayu',
    key: '3',
    name: 'Vayu Astra',
    shortName: 'VAYU',
    icon: '🌪',
    cost: 18,
    color: 0x2cf2d2,
    cssColor: '#4bf3d4',
    trailColor: 0xa6fff4,
    skyHex: 0x0b1f22,
    fogHex: 0x10282b,
    speedMult: 1.38,
    bonusDamage: 1,
    aoeRadius: 4.6,
    knockback: 3.4,
    pierce: true,
    burnDuration: 0,
    stunDuration: 0.8,
    chainRange: 0,
    chainMax: 0,
    boltClearRadius: 3.6,
    mantra: 'VAYU ASTRA · TEMPEST',
    invocation: 'ॐ वायवे नमः · VAYU ASTRA',
    desc: 'Piercing cyclone gale · hurls foes back & shatters bolts'
  },
  {
    id: 'vajra',
    key: '4',
    name: 'Indra Vajra',
    shortName: 'VAJRA',
    icon: '⚡',
    cost: 25,
    color: 0x8678ff,
    cssColor: '#9c8cff',
    trailColor: 0xb8dcff,
    skyHex: 0x11102a,
    fogHex: 0x171436,
    speedMult: 1.24,
    bonusDamage: 2,
    aoeRadius: 0,
    knockback: 0.5,
    pierce: false,
    burnDuration: 0,
    stunDuration: 2.2,
    chainRange: 7.2,
    chainMax: 3,
    boltClearRadius: 0.68,
    mantra: 'INDRA VAJRA · THUNDER',
    invocation: 'ॐ इन्द्राय नमः · INDRA VAJRA',
    desc: 'Forked chain lightning · electrocutes & stuns up to 3 foes'
  },
  {
    id: 'brahma',
    key: '5',
    name: 'Brahmastra',
    shortName: 'BRAHMA',
    icon: '☀',
    cost: 60,
    color: 0xfff09c,
    cssColor: '#ffe878',
    trailColor: 0xffd54a,
    skyHex: 0x241a08,
    fogHex: 0x2c200b,
    speedMult: 1.2,
    bonusDamage: 6,
    aoeRadius: 6.8,
    knockback: 2.8,
    pierce: false,
    burnDuration: 3.5,
    stunDuration: 1.8,
    chainRange: 0,
    chainMax: 0,
    boltClearRadius: 18.0,
    mantra: 'BRAHMASTRA · COSMIC NOVA',
    invocation: 'ॐ ब्रह्मणे नमः · BRAHMASTRA',
    desc: 'Supreme solar pillar · celestial fire & cosmic nova'
  }
];

export const ASTRA_MAP = Object.fromEntries(ASTRAS.map(a => [a.id, a]));

export function getAstra(id) {
  return ASTRA_MAP[id] || ASTRAS[0];
}

export function canInvokeAstra(energy, id) {
  const a = getAstra(id);
  return energy >= a.cost;
}

export function spendAstraEnergy(energy, id) {
  const a = getAstra(id);
  if (a.cost > 0 && energy >= a.cost) {
    return { energy: Math.max(0, energy - a.cost), astra: a, fellBack: false };
  }
  return { energy: Math.max(0, energy), astra: ASTRAS[0], fellBack: a.cost > 0 };
}

export function gainAstraEnergy(energy, amount) {
  return Math.max(0, Math.min(MAX_ASTRA_ENERGY, energy + Math.max(0, amount)));
}
