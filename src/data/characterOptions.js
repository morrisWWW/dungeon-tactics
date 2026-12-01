export const ABILITIES = [
  { key: 'str', label: '力量' },
  { key: 'dex', label: '敏捷' },
  { key: 'con', label: '體質' },
  { key: 'int', label: '智力' },
  { key: 'wis', label: '感知' },
  { key: 'cha', label: '魅力' }
];

export const RACES = [
  {
    id: 'human_variant', name: '變體人類', abilityBonuses: {},
    chooseAbilityBonuses: 2, bonusFeat: true, bonusSkillChoice: true,
    features: ['任選兩項不同屬性各 +1', '額外專長', '額外技能熟練']
  },
  {
    id: 'high_elf', name: '高精靈', abilityBonuses: { dex: 2, int: 1 },
    features: ['黑暗視覺', '精靈血統']
  },
  {
    id: 'mountain_dwarf', name: '山地矮人', abilityBonuses: { str: 2, con: 2 },
    features: ['矮人韌性', '矮人武器訓練']
  },
  {
    id: 'lightfoot_halfling', name: '輕足半身人', abilityBonuses: { dex: 2, cha: 1 },
    halflingLuck: true, features: ['半身人幸運：擲出自然 1 時重骰', '勇敢', '輕足身形']
  },
  {
    id: 'dragonborn', name: '龍裔', abilityBonuses: { str: 2, cha: 1 },
    fireResist: true,
    features: ['火焰抗性', '龍族血統'],
    bonusSkill: {
      id: 'racial_dragon_breath', name: '龍息噴吐 (Breath Weapon)', icon: 'fa-dragon',
      type: 'aoe_save', range: 3, aoeShape: 'cone15', saveStat: 'dex',
      halfOnSave: true, diceCount: 2, diceSides: 6, dmgType: '火焰',
      durationText: '即時 · 15 呎錐形',
      desc: '【種族能力 · 15 呎錐形】範圍內生物進行敏捷豁免（DC = 8 + 熟練加值 + 體質調整值），失敗受 2d6 火焰傷害，成功減半。'
    }
  },
  {
    id: 'tiefling', name: '提夫林', abilityBonuses: { int: 1, cha: 2 },
    fireResist: true, features: ['火焰抗性', '地獄血統']
  }
];

export const BACKGROUNDS = [
  { id: 'soldier', name: '士兵', bonuses: { hp: 2 }, description: '軍旅訓練：最大 HP +2。' },
  { id: 'sage', name: '智者', bonuses: { spellDc: 1 }, description: '學術研究：法術豁免 DC +1。' },
  { id: 'criminal', name: '罪犯', bonuses: { initiative: 1, gold: 10 }, description: '地下人脈：先攻 +1，遠征起始金幣 +10。' },
  { id: 'acolyte', name: '侍僧', bonuses: { healing: 2 }, description: '神殿侍奉：治療量 +2。' },
  { id: 'folk_hero', name: '平民英雄', bonuses: { hp: 1, gold: 15 }, description: '民眾支持：最大 HP +1，遠征起始金幣 +15。' }
];

export const STARTING_WEAPONS = [
  { id: 'longsword', name: '長劍', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '揮砍', category: 'martial', handedness: 'versatile', versatileDiceSides: 10, description: '軍用近戰武器，單手 1d8／雙手 1d10 揮砍。' },
  { id: 'greatsword', name: '巨劍', icon: 'fa-khanda', ability: 'str', range: 1, diceCount: 2, diceSides: 6, damageType: '揮砍', category: 'martial', handedness: 'two', heavy: true, description: '重型、雙手軍用近戰武器，2d6 揮砍。' },
  { id: 'rapier', name: '細劍', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '穿刺', category: 'martial', handedness: 'one', finesse: true, description: '靈巧軍用近戰武器，1d8 穿刺。' },
  { id: 'shortsword', name: '短劍', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'martial', handedness: 'one', finesse: true, light: true, description: '靈巧、輕型軍用近戰武器，1d6 穿刺。' },
  { id: 'dagger', name: '匕首', icon: 'fa-knife', ability: 'str', range: 1, diceCount: 1, diceSides: 4, damageType: '穿刺', category: 'simple', handedness: 'one', finesse: true, light: true, description: '靈巧、輕型簡易近戰武器，1d4 穿刺。' },
  { id: 'scimitar', name: '彎刀', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '揮砍', category: 'martial', handedness: 'one', finesse: true, light: true, description: '靈巧、輕型軍用近戰武器，1d6 揮砍。' },
  { id: 'mace', name: '硬頭錘', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '鈍擊', category: 'simple', handedness: 'one', description: '簡易近戰武器，1d6 鈍擊。' },
  { id: 'club', name: '木棒', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 4, damageType: '鈍擊', category: 'simple', handedness: 'one', light: true, description: '輕型簡易近戰武器，1d4 鈍擊。' },
  { id: 'sickle', name: '鐮刀', icon: 'fa-sickle', ability: 'str', range: 1, diceCount: 1, diceSides: 4, damageType: '揮砍', category: 'simple', handedness: 'one', light: true, description: '輕型簡易近戰武器，1d4 揮砍。' },
  { id: 'javelin', name: '標槍', icon: 'fa-bullseye', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'simple', handedness: 'one', description: '簡易近戰武器，1d6 穿刺。' },
  { id: 'dart', name: '飛鏢', icon: 'fa-bullseye', ability: 'dex', range: 12, diceCount: 1, diceSides: 4, damageType: '穿刺', category: 'simple', handedness: 'one', ranged: true, finesse: true, description: '靈巧簡易遠程武器，射程 20/60 呎，1d4 穿刺。' },
  { id: 'sling', name: '投石索', icon: 'fa-bullseye', ability: 'dex', range: 12, diceCount: 1, diceSides: 4, damageType: '鈍擊', category: 'simple', handedness: 'one', ranged: true, description: '簡易遠程武器，射程 30/120 呎，1d4 鈍擊。' },
  { id: 'light_crossbow', name: '輕弩', icon: 'fa-bullseye', ability: 'dex', range: 16, diceCount: 1, diceSides: 8, damageType: '穿刺', category: 'simple', handedness: 'two', ranged: true, description: '雙手簡易遠程武器，射程 80/320 呎，1d8 穿刺。' },
  { id: 'battleaxe', name: '戰斧', icon: 'fa-axe', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '揮砍', category: 'martial', handedness: 'versatile', versatileDiceSides: 10, description: '軍用近戰武器，單手 1d8／雙手 1d10 揮砍。' },
  { id: 'warhammer', name: '戰錘', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '鈍擊', category: 'martial', handedness: 'versatile', versatileDiceSides: 10, description: '軍用近戰武器，單手 1d8／雙手 1d10 鈍擊。' },
  { id: 'maul', name: '巨槌', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 2, diceSides: 6, damageType: '鈍擊', category: 'martial', handedness: 'two', heavy: true, description: '重型、雙手軍用近戰武器，2d6 鈍擊。' },
  { id: 'greataxe', name: '巨斧', icon: 'fa-axe', ability: 'str', range: 1, diceCount: 1, diceSides: 12, damageType: '揮砍', category: 'martial', handedness: 'two', heavy: true, description: '重型、雙手軍用近戰武器，1d12 揮砍。' },
  { id: 'glaive', name: '長柄刀', icon: 'fa-staff-snake', ability: 'str', range: 2, diceCount: 1, diceSides: 10, damageType: '揮砍', category: 'martial', handedness: 'two', heavy: true, reach: true, description: '重型、雙手、觸及軍用近戰武器，1d10 揮砍，觸及 10 呎。' },
  { id: 'spear', name: '長矛', icon: 'fa-bullseye', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'simple', handedness: 'versatile', versatileDiceSides: 8, description: '簡易近戰武器，單手 1d6／雙手 1d8 穿刺。' },
  { id: 'quarterstaff', name: '木杖', icon: 'fa-staff-snake', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '鈍擊', category: 'simple', handedness: 'versatile', versatileDiceSides: 8, description: '簡易近戰武器，單手 1d6／雙手 1d8 鈍擊。' },
  { id: 'shortbow', name: '短弓', icon: 'fa-bullseye', ability: 'dex', range: 16, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'simple', handedness: 'two', ranged: true, light: true, description: '雙手簡易遠程武器，射程 80/320 呎，1d6 穿刺。' },
  { id: 'longbow', name: '長弓', icon: 'fa-bullseye', ability: 'dex', range: 30, diceCount: 1, diceSides: 8, damageType: '穿刺', category: 'martial', handedness: 'two', ranged: true, heavy: true, description: '重型、雙手軍用遠程武器，射程 150/600 呎，1d8 穿刺。' },
  { id: 'hand_crossbow', name: '手弩', icon: 'fa-bullseye', ability: 'dex', range: 12, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'martial', handedness: 'one', ranged: true, light: true, description: '輕型軍用遠程武器，射程 30/120 呎，1d6 穿刺。' },
  { id: 'arcane_staff', name: '奧術法杖', icon: 'fa-wand-sparkles', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '鈍擊', category: 'simple', handedness: 'versatile', versatileDiceSides: 8, description: '簡易近戰武器，單手 1d6／雙手 1d8 鈍擊。' }
];

export const STARTING_ARMORS = [
  { id: 'robe', name: '無甲／法師長袍', slot: 'armor', category: 'none', armorBase: 10, dexCap: null, description: '未著甲 AC = 10 + 敏捷調整值。' },
  { id: 'leather', name: '皮甲', slot: 'armor', category: 'light', armorBase: 11, dexCap: null, description: '輕甲，AC = 11 + 敏捷調整值。' },
  { id: 'studded_leather', name: '鑲釘皮甲', slot: 'armor', category: 'light', armorBase: 12, dexCap: null, metal: true, description: '輕甲，AC = 12 + 敏捷調整值。' },
  { id: 'hide', name: '獸皮甲', slot: 'armor', category: 'medium', armorBase: 12, dexCap: 2, description: '中甲，AC = 12 + 敏捷調整值（最多 +2）。' },
  { id: 'chain_shirt', name: '鍊甲衫', slot: 'armor', category: 'medium', armorBase: 13, dexCap: 2, metal: true, description: '中甲，AC = 13 + 敏捷調整值（最多 +2）。' },
  { id: 'scale_mail', name: '鱗甲', slot: 'armor', category: 'medium', armorBase: 14, dexCap: 2, metal: true, description: '中甲，AC = 14 + 敏捷調整值（最多 +2）。' },
  { id: 'half_plate', name: '半身板甲', slot: 'armor', category: 'medium', armorBase: 15, dexCap: 2, metal: true, description: '中甲，AC = 15 + 敏捷調整值（最多 +2）。' },
  { id: 'ring_mail', name: '環甲', slot: 'armor', category: 'heavy', armorBase: 14, dexCap: 0, metal: true, description: '重甲，AC 14。' },
  { id: 'chain_mail', name: '鏈甲', slot: 'armor', category: 'heavy', armorBase: 16, dexCap: 0, metal: true, description: '重甲，AC 16。' },
  { id: 'splint', name: '鱗甲板', slot: 'armor', category: 'heavy', armorBase: 17, dexCap: 0, metal: true, description: '重甲，AC 17。' },
  { id: 'plate', name: '板甲', slot: 'armor', category: 'heavy', armorBase: 18, dexCap: 0, metal: true, description: '重甲，AC 18。' },
  { id: 'steel_shield', name: '精鋼盾牌', slot: 'shield', acBonus: 2, description: '盾牌，AC +2；佔用左手。' },
  { id: 'wooden_shield', name: '木盾', slot: 'shield', acBonus: 2, description: '盾牌，AC +2；佔用左手。德魯伊可使用。' }
];

const CLASS_WEAPON_PROFICIENCIES = {
  barbarian: 'martial',
  bard: 'bard',
  cleric: 'simple',
  druid: 'druid',
  fighter: 'martial',
  monk: 'monk',
  paladin: 'martial',
  ranger: 'martial',
  rogue: 'rogue',
  sorcerer: 'arcane_simple',
  warlock: 'simple',
  wizard: 'arcane_simple'
};

const CLASS_ARMOR_PROFICIENCIES = {
  barbarian: ['light', 'medium', 'shield'],
  bard: ['light', 'shield'],
  cleric: ['light', 'medium', 'shield'],
  druid: ['light', 'medium', 'shield'],
  fighter: ['light', 'medium', 'heavy', 'shield'],
  monk: [],
  paladin: ['light', 'medium', 'heavy', 'shield'],
  ranger: ['light', 'medium', 'shield'],
  rogue: ['light'],
  sorcerer: [],
  warlock: ['light'],
  wizard: []
};

function isWeaponProficient(classId, weapon) {
  const proficiency = CLASS_WEAPON_PROFICIENCIES[classId] || 'simple';
  if (proficiency === 'martial') return true;
  if (proficiency === 'simple') return weapon.category === 'simple';
  if (proficiency === 'arcane_simple') {
    return ['dagger', 'dart', 'sling', 'quarterstaff', 'arcane_staff', 'light_crossbow'].includes(weapon.id);
  }
  if (proficiency === 'bard') {
    return weapon.category === 'simple' ||
      ['longsword', 'rapier', 'shortsword', 'hand_crossbow'].includes(weapon.id);
  }
  if (proficiency === 'rogue') {
    return weapon.category === 'simple' ||
      ['longsword', 'rapier', 'shortsword', 'shortbow', 'hand_crossbow'].includes(weapon.id);
  }
  if (proficiency === 'monk') {
    return weapon.category === 'simple' && !weapon.ranged ||
      weapon.id === 'shortsword';
  }
  if (proficiency === 'druid') {
    return weapon.category === 'simple' &&
      ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear', 'arcane_staff'].includes(weapon.id);
  }
  return false;
}

export function getWeaponsForClass(classId, subclassId = null) {
  if (classId === 'cleric' && ['tempest', 'war'].includes(subclassId)) {
    return [...STARTING_WEAPONS];
  }
  return STARTING_WEAPONS.filter(weapon => isWeaponProficient(classId, weapon));
}

function getArmorProficiencies(classId, subclassId) {
  const proficiencies = [...(CLASS_ARMOR_PROFICIENCIES[classId] || [])];
  if (classId === 'cleric' &&
    ['life', 'nature', 'tempest', 'war'].includes(subclassId)) {
    proficiencies.push('heavy');
  }
  return proficiencies;
}

export function getArmorsForClass(classId, subclassId = null) {
  const proficiencies = getArmorProficiencies(classId, subclassId);
  return STARTING_ARMORS.filter(armor =>
    armor.slot === 'armor' &&
    (armor.category === 'none' || proficiencies.includes(armor.category)) &&
    !(classId === 'druid' && armor.category !== 'none' && armor.metal)
  );
}

export function getShieldsForClass(classId, subclassId = null) {
  return getArmorProficiencies(classId, subclassId).includes('shield')
    ? STARTING_ARMORS.filter(armor =>
        armor.slot === 'shield' && !(classId === 'druid' && armor.id !== 'wooden_shield')
      )
    : [];
}

export function getDefaultWeaponLoadout(classId) {
  const defaults = {
    barbarian: 'greataxe',
    bard: 'rapier',
    cleric: 'mace',
    druid: 'quarterstaff',
    fighter: 'longsword',
    monk: 'quarterstaff',
    paladin: 'longsword',
    ranger: 'longbow',
    rogue: 'rapier',
    sorcerer: 'dagger',
    warlock: 'quarterstaff',
    wizard: 'quarterstaff'
  };
  const weapon = STARTING_WEAPONS.find(option => option.id === defaults[classId]) ||
    getWeaponsForClass(classId)[0];
  return {
    mainHand: weapon?.id || 'dagger',
    offHand: classId === 'fighter' || classId === 'cleric' || classId === 'paladin'
      ? 'steel_shield'
      : ''
  };
}

export function getDefaultArmorId(classId, subclassId = null) {
  const defaults = {
    barbarian: 'robe',
    bard: 'leather',
    cleric: ['life', 'nature', 'tempest', 'war'].includes(subclassId) ? 'chain_mail' : 'scale_mail',
    druid: 'hide',
    fighter: 'chain_mail',
    monk: 'robe',
    paladin: 'chain_mail',
    ranger: 'scale_mail',
    rogue: 'studded_leather',
    sorcerer: 'robe',
    warlock: 'leather',
    wizard: 'robe'
  };
  const options = getArmorsForClass(classId, subclassId);
  return options.some(armor => armor.id === defaults[classId])
    ? defaults[classId]
    : options[0]?.id || 'robe';
}

export function calculateArmorClass(classId, stats, armorId, shieldId = '', subclassId = null, defenseStyle = false) {
  const armor = STARTING_ARMORS.find(option => option.id === armorId && option.slot === 'armor') ||
    STARTING_ARMORS[0];
  const shield = STARTING_ARMORS.find(option => option.id === shieldId && option.slot === 'shield');
  const dexterity = stats.dex || 0;
  let ac = armor.armorBase + (armor.dexCap === null
    ? dexterity
    : armor.dexCap === 0
      ? 0
      : Math.min(dexterity, armor.dexCap));

  if (armor.category === 'none') {
    if (classId === 'barbarian') ac = 10 + dexterity + (stats.con || 0);
    else if (classId === 'monk') ac = 10 + dexterity + (stats.wis || 0);
    else if (classId === 'sorcerer' && subclassId === 'draconic') ac = 13 + dexterity;
  }
  ac += shield?.acBonus || 0;
  if (defenseStyle && armor.category !== 'none') ac += 1;
  return ac;
}

export const FEATS = [
  { id: 'great_weapon_master', name: '巨武器大師', description: '重型近戰武器攻擊可選擇命中 -5、傷害 +10。', greatWeaponMaster: true },
  { id: 'sharpshooter', name: '神射手', description: '遠程武器攻擊無視半掩體與四分之三掩體，傷害 +2。', ignoreCoverFeat: true },
  { id: 'alert', name: '警覺', description: '先攻 +5。', initiativeBonus: 5 },
  { id: 'tough', name: '堅韌', description: '每個角色等級的最大 HP +2。', hpPerLevel: 2 },
  { id: 'war_caster', name: '戰地施法者', description: '維持專注的體質豁免具有優勢。', warCaster: true }
];

export const SKILL_PROFICIENCIES = [
  '特技', '馴獸', '奧秘', '運動', '欺瞞', '歷史', '洞悉', '威嚇', '調查',
  '醫藥', '自然', '察覺', '表演', '說服', '宗教', '巧手', '隱匿', '求生'
];

export const POINT_BUY_COSTS = {
  8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9
};

export function calcAbilityMod(score) {
  if (!Number.isInteger(score)) throw new TypeError('屬性分數必須是整數。');
  return Math.floor((score - 10) / 2);
}
