/** 裝備與戰鬥消耗品資料。 */
export const EQUIPMENT_ITEMS = [
  {
    id: 'keen_silver_blade', type: 'weapon', rarity: 'common', minAct: 1, price: 28,
    name: '銀刃長劍', icon: 'fa-sword', description: '經過細緻研磨的銀刃長劍。',
    atkBonus: 1
  },
  {
    id: 'runed_quarterstaff', type: 'weapon', rarity: 'common', minAct: 1, price: 32,
    name: '符文短杖', icon: 'fa-wand-sparkles', description: '杖身符文能穩定施法者的法術。',
    atkBonus: 1, spellDcBonus: 1
  },
  {
    id: 'balanced_spear', type: 'weapon', rarity: 'common', minAct: 1, price: 30,
    name: '平衡長矛', icon: 'fa-bullseye', description: '重心均勻，適合精準突刺。',
    atkBonus: 1, dmgBonus: 1
  },
  {
    id: 'ironbark_mail', type: 'armor', rarity: 'common', minAct: 1, price: 36,
    name: '鐵樹鏈甲', icon: 'fa-shield-halved', description: '以鐵樹纖維編織，兼顧防護與靈活。',
    acBonus: 1
  },
  {
    id: 'trailblazer_boots', type: 'armor', rarity: 'common', minAct: 1, price: 30,
    name: '拓路者長靴', icon: 'fa-boot', description: '鞋底刻有助於長途奔行的耐磨紋路。',
    moveBonus: 1
  },
  {
    id: 'emberward_charm', type: 'relic', rarity: 'common', minAct: 1, price: 35,
    name: '餘燼護符', icon: 'fa-fire-flame-curved', description: '微光護符能削弱火焰的侵襲。',
    fireResist: true
  },
  {
    id: 'frostbrand', type: 'weapon', rarity: 'rare', minAct: 2, price: 68,
    name: '霜噬魔刃', icon: 'fa-snowflake', description: '命中時迸發寒霜，冰冷骰傷加倍於重擊。',
    atkBonus: 2, dmgBonus: 1, extraElemDice: { count: 1, sides: 4, dmgType: '冷凍' }
  },
  {
    id: 'thunderstrike_bow', type: 'weapon', rarity: 'rare', minAct: 2, price: 72,
    name: '雷鳴長弓', icon: 'fa-bolt', description: '弓弦震動時會將雷鳴灌入箭矢。',
    atkBonus: 2, extraElemDice: { count: 1, sides: 4, dmgType: '雷鳴' }
  },
  {
    id: 'gravewarden_plate', type: 'armor', rarity: 'rare', minAct: 2, price: 76,
    name: '守墓者板甲', icon: 'fa-shield', description: '刻有守護符印的厚重板甲。',
    acBonus: 2, fireResist: true
  },
  {
    id: 'swiftwind_greaves', type: 'armor', rarity: 'rare', minAct: 2, price: 66,
    name: '迅風護脛', icon: 'fa-person-running', description: '護脛上的風紋讓步伐更加迅捷。',
    acBonus: 1, moveBonus: 2
  },
  {
    id: 'prismatic_focus', type: 'relic', rarity: 'rare', minAct: 2, price: 74,
    name: '稜彩法器', icon: 'fa-gem', description: '稜彩核心令法術更難抵抗。',
    spellDcBonus: 1, acBonus: 1
  },
  {
    id: 'vampiric_signet', type: 'relic', rarity: 'rare', minAct: 2, price: 70,
    name: '吸命印戒', icon: 'fa-ring', description: '擊倒敵人時汲取少量生命。',
    hpOnKill: 3
  },
  {
    id: 'dragonfang', type: 'weapon', rarity: 'legendary', minAct: 3, price: 132,
    name: '龍牙巨刃', icon: 'fa-dragon', description: '以古龍之牙鍛成，附帶熾焰傷害。',
    atkBonus: 3, dmgBonus: 2, extraElemDice: { count: 1, sides: 6, dmgType: '火焰' }
  },
  {
    id: 'starfall_staff', type: 'weapon', rarity: 'legendary', minAct: 3, price: 138,
    name: '星墜法杖', icon: 'fa-wand-sparkles', description: '星辰之力強化法術命中與豁免難度。',
    atkBonus: 2, spellDcBonus: 2, extraElemDice: { count: 1, sides: 6, dmgType: '力場' }
  },
  {
    id: 'aegis_of_the_dawn', type: 'armor', rarity: 'legendary', minAct: 3, price: 140,
    name: '黎明神盾甲', icon: 'fa-shield-halved', description: '龍炎亦難以穿透的神聖護甲。',
    acBonus: 3, fireResist: true
  },
  {
    id: 'phoenix_mantle', type: 'armor', rarity: 'legendary', minAct: 3, price: 128,
    name: '鳳凰披風', icon: 'fa-feather', description: '披風帶來迅捷步伐，並抵禦火焰。',
    acBonus: 1, moveBonus: 2, fireResist: true
  },
  {
    id: 'archmage_amulet', type: 'relic', rarity: 'legendary', minAct: 3, price: 145,
    name: '大法師護符', icon: 'fa-star', description: '古老護符顯著提升法術威能。',
    spellDcBonus: 2, acBonus: 1
  },
  {
    id: 'soulharvest_medallion', type: 'relic', rarity: 'legendary', minAct: 3, price: 136,
    name: '收魂聖徽', icon: 'fa-skull', description: '敵人倒下時，聖徽會回饋生命。',
    hpOnKill: 6, fireResist: true
  }
];

export const CONSUMABLES = {
  potion_heal: {
    id: 'potion_heal', name: '治療藥水', icon: 'fa-flask',
    description: '附贈動作飲用，恢復 2d4+4 HP。',
    action: 'bonus', diceCount: 2, diceSides: 4, healBonus: 4, price: 20
  },
  potion_greater: {
    id: 'potion_greater', name: '強效治療藥水', icon: 'fa-prescription-bottle',
    description: '附贈動作飲用，恢復 4d4+8 HP。',
    action: 'bonus', diceCount: 4, diceSides: 4, healBonus: 8, price: 45
  },
  scroll_fireball: {
    id: 'scroll_fireball', name: '火球術捲軸', icon: 'fa-fire',
    description: '主要動作施放 6d6 火焰傷害，敏捷豁免成功減半。',
    action: 'action', range: 24, aoeShape: 'radius20',
    saveStat: 'dex', saveDc: 15, halfOnSave: true, diceCount: 6, diceSides: 6, dmgType: '火焰', price: 70
  }
};

const ACT_RARITY_WEIGHTS = {
  1: { common: 0.9, rare: 0.095, legendary: 0.005 },
  2: { common: 0.58, rare: 0.37, legendary: 0.05 },
  3: { common: 0.3, rare: 0.5, legendary: 0.2 }
};

function getRarityMultiplier(rarity, rarityBias) {
  if (typeof rarityBias === 'string') return rarity === rarityBias ? 4 : 1;
  if (rarityBias && typeof rarityBias === 'object') {
    const multiplier = rarityBias[rarity];
    return Number.isFinite(multiplier) && multiplier >= 0 ? multiplier : 1;
  }
  return 1;
}

function weightedPick(items, weights) {
  const total = items.reduce((sum, item) => sum + weights(item), 0);
  if (total <= 0) return items[Math.floor(Math.random() * items.length)];
  let roll = Math.random() * total;
  for (const item of items) {
    roll -= weights(item);
    if (roll < 0) return item;
  }
  return items.at(-1);
}

export function rollLootPool(act, rarityBias, count = 3) {
  if (!Number.isInteger(act) || !ACT_RARITY_WEIGHTS[act]) {
    throw new RangeError(`無效的戰役幕數：${act}`);
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('戰利品數量必須是非負整數。');
  }

  const available = EQUIPMENT_ITEMS.filter(item => item.minAct <= act);
  const selected = [];
  while (selected.length < count && selected.length < available.length) {
    const item = weightedPick(available, candidate =>
      ACT_RARITY_WEIGHTS[act][candidate.rarity] * getRarityMultiplier(candidate.rarity, rarityBias)
    );
    selected.push(item);
    available.splice(available.indexOf(item), 1);
  }
  return selected;
}

export function createItemInstance(item, source = 'loot') {
  if (!item || !EQUIPMENT_ITEMS.some(candidate => candidate.id === item.id)) {
    throw new RangeError(`無效的裝備物品：${item?.id ?? 'unknown'}`);
  }
  return {
    ...structuredClone(item),
    uid: `${item.id}-${source}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  };
}

export function getEquipmentBonuses(equipment = {}) {
  const bonuses = {
    atkBonus: 0,
    dmgBonus: 0,
    acBonus: 0,
    moveBonus: 0,
    spellDcBonus: 0,
    hpOnKill: 0,
    fireResist: false,
    extraElemDice: []
  };
  Object.values(equipment).filter(Boolean).forEach(item => {
    bonuses.atkBonus += item.atkBonus || 0;
    bonuses.dmgBonus += item.dmgBonus || 0;
    bonuses.acBonus += item.acBonus || 0;
    bonuses.moveBonus += item.moveBonus || 0;
    bonuses.spellDcBonus += item.spellDcBonus || 0;
    bonuses.hpOnKill += item.hpOnKill || 0;
    bonuses.fireResist ||= Boolean(item.fireResist);
    if (item.extraElemDice) bonuses.extraElemDice.push(item.extraElemDice);
  });
  return bonuses;
}

export function formatItemBonuses(item) {
  const parts = [];
  if (item.atkBonus) parts.push(`命中 +${item.atkBonus}`);
  if (item.dmgBonus) parts.push(`傷害 +${item.dmgBonus}`);
  if (item.extraElemDice) {
    parts.push(`額外 ${item.extraElemDice.count}d${item.extraElemDice.sides} ${item.extraElemDice.dmgType}`);
  }
  if (item.acBonus) parts.push(`AC +${item.acBonus}`);
  if (item.moveBonus) parts.push(`移動 +${item.moveBonus}`);
  if (item.spellDcBonus) parts.push(`法術攻擊／DC +${item.spellDcBonus}`);
  if (item.hpOnKill) parts.push(`擊殺回血 ${item.hpOnKill}`);
  if (item.fireResist) parts.push('火焰抗性');
  return parts.join(' · ') || '無額外加成';
}
