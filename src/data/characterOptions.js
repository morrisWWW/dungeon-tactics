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
  { id: 'longsword', name: '長劍', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '揮砍', description: '近戰武器，1d8 揮砍。' },
  { id: 'greatsword', name: '巨劍', icon: 'fa-khanda', ability: 'str', range: 1, diceCount: 2, diceSides: 6, damageType: '揮砍', heavy: true, description: '重型近戰武器，2d6 揮砍。' },
  { id: 'rapier', name: '細劍', icon: 'fa-sword', ability: 'dex', range: 1, diceCount: 1, diceSides: 8, damageType: '穿刺', finesse: true, description: '靈巧近戰武器，1d8 穿刺。' },
  { id: 'warhammer', name: '戰錘', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '鈍擊', description: '近戰武器，1d8 鈍擊。' },
  { id: 'longbow', name: '長弓', icon: 'fa-bullseye', ability: 'dex', range: 30, diceCount: 1, diceSides: 8, damageType: '穿刺', ranged: true, description: '遠程武器，射程 150/600 呎，1d8 穿刺。' },
  { id: 'arcane_staff', name: '奧術法杖', icon: 'fa-wand-sparkles', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '鈍擊', description: '簡易近戰武器，1d6 鈍擊。' }
];

export const STARTING_ARMORS = [
  { id: 'robe', name: '法師長袍', slot: 'armor', armorBase: 10, dexCap: null, description: '未著甲 AC = 10 + 敏捷調整值。' },
  { id: 'studded_leather', name: '鑲釘皮甲', slot: 'armor', armorBase: 12, dexCap: null, description: '輕甲，AC = 12 + 敏捷調整值。' },
  { id: 'scale_mail', name: '鱗甲中甲', slot: 'armor', armorBase: 14, dexCap: 2, description: '中甲，AC = 14 + 敏捷調整值（最多 +2）。' },
  { id: 'chain_mail', name: '鏈甲重甲', slot: 'armor', armorBase: 16, dexCap: 0, description: '重甲，AC 16。' },
  { id: 'steel_shield', name: '精鋼盾牌副手', slot: 'shield', acBonus: 2, description: '盾牌，AC +2。' }
];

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
