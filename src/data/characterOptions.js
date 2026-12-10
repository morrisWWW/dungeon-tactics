export const ABILITIES = [
  { key: 'str', label: '力量' },
  { key: 'dex', label: '敏捷' },
  { key: 'con', label: '體質' },
  { key: 'int', label: '智力' },
  { key: 'wis', label: '感知' },
  { key: 'cha', label: '魅力' }
];

export const HIGH_ELF_CANTRIP_IDS = [
  'acid_splash', 'blade_ward', 'chill_touch', 'fire_bolt',
  'poison_spray', 'ray_of_frost', 'shocking_grasp', 'true_strike'
];

export const DRAGONBORN_ANCESTRIES = [
  { id: 'gold', name: '金龍 (Gold)', dmgType: '火焰', aoeShape: 'cone15', range: 3, saveStat: 'dex', shapeLabel: '15 呎錐形', saveLabel: '敏捷豁免' },
  { id: 'red', name: '紅龍 (Red)', dmgType: '火焰', aoeShape: 'cone15', range: 3, saveStat: 'dex', shapeLabel: '15 呎錐形', saveLabel: '敏捷豁免' },
  { id: 'brass', name: '黃銅龍 (Brass)', dmgType: '火焰', aoeShape: 'line30', range: 6, saveStat: 'dex', shapeLabel: '30 呎直線', saveLabel: '敏捷豁免' },
  { id: 'silver', name: '銀龍 (Silver)', dmgType: '冷凍', aoeShape: 'cone15', range: 3, saveStat: 'con', shapeLabel: '15 呎錐形', saveLabel: '體質豁免' },
  { id: 'white', name: '白龍 (White)', dmgType: '冷凍', aoeShape: 'cone15', range: 3, saveStat: 'con', shapeLabel: '15 呎錐形', saveLabel: '體質豁免' },
  { id: 'blue', name: '藍龍 (Blue)', dmgType: '閃電', aoeShape: 'line30', range: 6, saveStat: 'dex', shapeLabel: '30 呎直線', saveLabel: '敏捷豁免' },
  { id: 'bronze', name: '青銅龍 (Bronze)', dmgType: '閃電', aoeShape: 'line30', range: 6, saveStat: 'dex', shapeLabel: '30 呎直線', saveLabel: '敏捷豁免' },
  { id: 'black', name: '黑龍 (Black)', dmgType: '強酸', aoeShape: 'line30', range: 6, saveStat: 'dex', shapeLabel: '30 呎直線', saveLabel: '敏捷豁免' },
  { id: 'copper', name: '銅龍 (Copper)', dmgType: '強酸', aoeShape: 'line30', range: 6, saveStat: 'dex', shapeLabel: '30 呎直線', saveLabel: '敏捷豁免' },
  { id: 'green', name: '綠龍 (Green)', dmgType: '毒素', aoeShape: 'cone15', range: 3, saveStat: 'con', shapeLabel: '15 呎錐形', saveLabel: '體質豁免' }
];

export function getDragonbornAncestry(ancestryId = 'gold') {
  return DRAGONBORN_ANCESTRIES.find(a => a.id === ancestryId) || DRAGONBORN_ANCESTRIES[0];
}

export function buildDragonBreathSkill(ancestryId = 'gold', profBonus = 2, conMod = 2) {
  const anc = getDragonbornAncestry(ancestryId);
  const saveDc = 8 + profBonus + conMod;
  return {
    id: 'racial_dragon_breath',
    name: `龍息噴吐：${anc.dmgType} (${anc.shapeLabel})`,
    icon: 'fa-dragon',
    school: 'racial',
    level: 0,
    isRacial: true,
    costType: 'encounter',
    actionType: 'action',
    type: 'aoe_save',
    range: anc.range,
    aoeShape: anc.aoeShape,
    saveStat: anc.saveStat,
    saveDc,
    halfOnSave: true,
    diceCount: 2,
    diceSides: 6,
    dice: { count: 2, sides: 6, dmgType: anc.dmgType },
    dmgType: anc.dmgType,
    duration: 0,
    durationText: `每場／短休 1 次 · ${anc.shapeLabel}`,
    desc: `【龍裔種族能力 · ${anc.name} · ${anc.shapeLabel} · 1 次／短休】呼出毀滅龍息，區域內所有生物須過 DC ${saveDc} ${anc.saveLabel}（8 + 熟練 + 體質），失敗受 2d6 ${anc.dmgType}傷害，成功減半。`
  };
}

export const RACES = [
  {
    id: 'human_variant', name: '變體人類 (Variant Human)', abilityBonuses: {},
    speedTiles: 6, darkvision: 0,
    chooseAbilityBonuses: 2, bonusFeat: true,
    features: ['任選兩項不同屬性各 +1', '額外 1 項自選專長']
  },
  {
    id: 'human_standard', name: '標準人類 (Human)', abilityBonuses: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
    speedTiles: 6, darkvision: 0,
    features: ['全部 6 項屬性各 +1', '速度 30 呎（6 格）']
  },
  {
    id: 'hill_dwarf', name: '丘陵矮人 (Hill Dwarf)', abilityBonuses: { con: 2, wis: 1 },
    speedTiles: 5, darkvision: 60, poisonResist: true, dwarvenToughness: true,
    features: ['速度 25 呎（5 格）', '黑暗視覺 60 呎', '矮人韌性（毒素抗性＋抗毒豁免優勢）', '矮人堅韌（每級最大 HP +1）']
  },
  {
    id: 'mountain_dwarf', name: '山地矮人 (Mountain Dwarf)', abilityBonuses: { str: 2, con: 2 },
    speedTiles: 5, darkvision: 60, poisonResist: true,
    features: ['速度 25 呎（5 格）', '黑暗視覺 60 呎', '矮人韌性（毒素抗性＋抗毒豁免優勢）', '矮人護甲與武器訓練']
  },
  {
    id: 'high_elf', name: '高等精靈 (High Elf)', abilityBonuses: { dex: 2, int: 1 },
    speedTiles: 6, darkvision: 60, feyAncestry: true, highElfCantrip: true,
    features: ['黑暗視覺 60 呎', '精類血統（抗魅惑優勢＋免疫魔法睡眠）', '精靈武器訓練', '高等精靈戲法（額外習得 1 個法師戲法，智力施法）']
  },
  {
    id: 'wood_elf', name: '木精靈 (Wood Elf)', abilityBonuses: { dex: 2, wis: 1 },
    speedTiles: 7, darkvision: 60, feyAncestry: true,
    features: ['疾步（速度 35 呎／7 格）', '黑暗視覺 60 呎', '精類血統（抗魅惑優勢＋免疫魔法睡眠）']
  },
  {
    id: 'drow_elf', name: '卓爾精靈 (Dark Elf / Drow)', abilityBonuses: { dex: 2, cha: 1 },
    speedTiles: 6, darkvision: 120, feyAncestry: true, drowMagic: true,
    features: ['優越黑暗視覺 120 呎', '精類血統（抗魅惑優勢＋免疫魔法睡眠）', '卓爾魔法（妖火／黑暗術）']
  },
  {
    id: 'lightfoot_halfling', name: '輕足半身人 (Lightfoot Halfling)', abilityBonuses: { dex: 2, cha: 1 },
    speedTiles: 5, darkvision: 0, halflingLuck: true, brave: true,
    features: ['速度 25 呎（5 格）', '半身人幸運（擲出自然 1 重骰）', '勇敢（對抗恐懼豁免優勢）', '天生隱蔽']
  },
  {
    id: 'stout_halfling', name: '敦實半身人 (Stout Halfling)', abilityBonuses: { dex: 2, con: 1 },
    speedTiles: 5, darkvision: 0, halflingLuck: true, brave: true, poisonResist: true,
    features: ['速度 25 呎（5 格）', '半身人幸運（擲出自然 1 重骰）', '勇敢（抗恐懼優勢）', '敦實韌性（毒素抗性＋抗毒優勢）']
  },
  {
    id: 'dragonborn', name: '龍裔 (Dragonborn)', abilityBonuses: { str: 2, cha: 1 },
    speedTiles: 6, darkvision: 0, chooseDragonAncestry: true,
    features: ['龍族先祖（自選 10 種龍類血脈，決定抗性與吐息屬性／形狀）', '吐息武器（2d6 傷害，1 次／短休，DC = 8 + 熟練 + 體質）']
  },
  {
    id: 'forest_gnome', name: '森林侏儒 (Forest Gnome)', abilityBonuses: { int: 2, dex: 1 },
    speedTiles: 5, darkvision: 60, gnomeCunning: true,
    features: ['速度 25 呎（5 格）', '黑暗視覺 60 呎', '侏儒狡黠（對抗魔法的智／感／魅豁免優勢）', '天生幻術師']
  },
  {
    id: 'rock_gnome', name: '岩侏儒 (Rock Gnome)', abilityBonuses: { int: 2, con: 1 },
    speedTiles: 5, darkvision: 60, gnomeCunning: true,
    features: ['速度 25 呎（5 格）', '黑暗視覺 60 呎', '侏儒狡黠（對抗魔法的智／感／魅豁免優勢）', '工匠學識']
  },
  {
    id: 'half_elf', name: '半精靈 (Half-Elf)', abilityBonuses: { cha: 2 },
    speedTiles: 6, darkvision: 60, feyAncestry: true,
    chooseAbilityBonuses: 2, excludeAbilityBonus: 'cha',
    features: ['魅力 +2，另任選兩項非魅力不同屬性各 +1', '黑暗視覺 60 呎', '精類血統（抗魅惑優勢＋免疫魔法睡眠）']
  },
  {
    id: 'half_orc', name: '半獸人 (Half-Orc)', abilityBonuses: { str: 2, con: 1 },
    speedTiles: 6, darkvision: 60, relentlessEndurance: true, savageAttacks: true,
    features: ['黑暗視覺 60 呎', '堅韌不屈（HP 降至 0 時改留 1 HP，1 次／長休）', '兇猛攻擊（近戰武器重擊額外 +1 顆武器傷害骰）']
  },
  {
    id: 'tiefling', name: '提夫林 (Tiefling)', abilityBonuses: { int: 1, cha: 2 },
    speedTiles: 6, darkvision: 60, fireResist: true, infernalLegacy: true,
    features: ['黑暗視覺 60 呎', '地獄抗性（火焰傷害抗性）', '煉獄遺澤（Lv.3 起每長休／每場試煉可免費反應施放 1 次 2 環《地獄叱喝》3d10 火焰，魅力 DC）']
  }
];

export const STARTING_WEAPONS = [
  { id: 'longsword', name: '長劍', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '揮砍', category: 'martial', handedness: 'versatile', versatileDiceSides: 10, description: '軍用近戰武器，單手 1d8／雙手 1d10 揮砍。' },
  { id: 'greatsword', name: '巨劍', icon: 'fa-khanda', ability: 'str', range: 1, diceCount: 2, diceSides: 6, damageType: '揮砍', category: 'martial', handedness: 'two', heavy: true, description: '重型、雙手軍用近戰武器，2d6 揮砍。' },
  { id: 'rapier', name: '細劍', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '穿刺', category: 'martial', handedness: 'one', finesse: true, description: '靈巧軍用近戰武器，1d8 穿刺。' },
  { id: 'shortsword', name: '短劍', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'martial', handedness: 'one', finesse: true, light: true, description: '靈巧、輕型軍用近戰武器，1d6 穿刺。' },
  { id: 'dagger', name: '匕首', icon: 'fa-knife', ability: 'str', range: 1, diceCount: 1, diceSides: 4, damageType: '穿刺', category: 'simple', handedness: 'one', finesse: true, light: true, thrown: true, normalRangeTiles: 4, maxRangeTiles: 12, description: '靈巧、輕型、投擲（20/60 呎）簡易近戰武器，1d4 穿刺。' },
  { id: 'handaxe', name: '手斧', icon: 'fa-axe', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '揮砍', category: 'simple', handedness: 'one', light: true, thrown: true, normalRangeTiles: 4, maxRangeTiles: 12, description: '輕型、投擲（20/60 呎）簡易近戰武器，1d6 揮砍。' },
  { id: 'light_hammer', name: '輕錘', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 4, damageType: '鈍擊', category: 'simple', handedness: 'one', light: true, thrown: true, normalRangeTiles: 4, maxRangeTiles: 12, description: '輕型、投擲（20/60 呎）簡易近戰武器，1d4 鈍擊。' },
  { id: 'scimitar', name: '彎刀', icon: 'fa-sword', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '揮砍', category: 'martial', handedness: 'one', finesse: true, light: true, description: '靈巧、輕型軍用近戰武器，1d6 揮砍。' },
  { id: 'mace', name: '硬頭錘', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '鈍擊', category: 'simple', handedness: 'one', description: '簡易近戰武器，1d6 鈍擊。' },
  { id: 'club', name: '木棒', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 4, damageType: '鈍擊', category: 'simple', handedness: 'one', light: true, description: '輕型簡易近戰武器，1d4 鈍擊。' },
  { id: 'sickle', name: '鐮刀', icon: 'fa-sickle', ability: 'str', range: 1, diceCount: 1, diceSides: 4, damageType: '揮砍', category: 'simple', handedness: 'one', light: true, description: '輕型簡易近戰武器，1d4 揮砍。' },
  { id: 'javelin', name: '標槍', icon: 'fa-bullseye', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'simple', handedness: 'one', thrown: true, normalRangeTiles: 6, maxRangeTiles: 24, description: '投擲（30/120 呎）簡易近戰武器，1d6 穿刺。' },
  { id: 'dart', name: '飛鏢', icon: 'fa-bullseye', ability: 'dex', range: 12, diceCount: 1, diceSides: 4, damageType: '穿刺', category: 'simple', handedness: 'one', ranged: true, finesse: true, thrown: true, normalRangeTiles: 4, maxRangeTiles: 12, description: '靈巧、投擲（20/60 呎）簡易遠程武器，1d4 穿刺（可用力或敏）。' },
  { id: 'net', name: '捕網', icon: 'fa-border-all', ability: 'dex', range: 3, diceCount: 0, diceSides: 0, damageType: '無', category: 'martial', handedness: 'one', ranged: true, thrown: true, normalRangeTiles: 1, maxRangeTiles: 3, special: true, netRestrain: true, description: '特殊、投擲（5/15 呎）軍用遠程武器，命中大型或更小目標使其陷入束縛（DC 10 力量檢定掙脫）。' },
  { id: 'sling', name: '投石索', icon: 'fa-bullseye', ability: 'dex', range: 24, normalRangeTiles: 6, maxRangeTiles: 24, diceCount: 1, diceSides: 4, damageType: '鈍擊', category: 'simple', handedness: 'one', ranged: true, description: '簡易遠程武器，射程 30/120 呎（正常 6 格／長距劣勢 7–24 格），1d4 鈍擊。' },
  { id: 'light_crossbow', name: '輕弩', icon: 'fa-bullseye', ability: 'dex', range: 64, normalRangeTiles: 16, maxRangeTiles: 64, diceCount: 1, diceSides: 8, damageType: '穿刺', category: 'simple', handedness: 'two', ranged: true, description: '雙手簡易遠程武器，射程 80/320 呎（正常 16 格／長距劣勢 17–64 格），1d8 穿刺。' },
  { id: 'battleaxe', name: '戰斧', icon: 'fa-axe', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '揮砍', category: 'martial', handedness: 'versatile', versatileDiceSides: 10, description: '軍用近戰武器，單手 1d8／雙手 1d10 揮砍。' },
  { id: 'warhammer', name: '戰錘', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 1, diceSides: 8, damageType: '鈍擊', category: 'martial', handedness: 'versatile', versatileDiceSides: 10, description: '軍用近戰武器，單手 1d8／雙手 1d10 鈍擊。' },
  { id: 'maul', name: '巨槌', icon: 'fa-hammer', ability: 'str', range: 1, diceCount: 2, diceSides: 6, damageType: '鈍擊', category: 'martial', handedness: 'two', heavy: true, description: '重型、雙手軍用近戰武器，2d6 鈍擊。' },
  { id: 'greataxe', name: '巨斧', icon: 'fa-axe', ability: 'str', range: 1, diceCount: 1, diceSides: 12, damageType: '揮砍', category: 'martial', handedness: 'two', heavy: true, description: '重型、雙手軍用近戰武器，1d12 揮砍。' },
  { id: 'glaive', name: '長柄刀', icon: 'fa-staff-snake', ability: 'str', range: 2, diceCount: 1, diceSides: 10, damageType: '揮砍', category: 'martial', handedness: 'two', heavy: true, reach: true, description: '重型、雙手、觸及軍用近戰武器，1d10 揮砍，觸及 10 呎。' },
  { id: 'spear', name: '長矛', icon: 'fa-bullseye', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'simple', handedness: 'versatile', versatileDiceSides: 8, thrown: true, normalRangeTiles: 4, maxRangeTiles: 12, description: '多用、投擲（20/60 呎）簡易近戰武器，單手 1d6／雙手 1d8 穿刺。' },
  { id: 'trident', name: '三叉戟', icon: 'fa-bullseye', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'martial', handedness: 'versatile', versatileDiceSides: 8, thrown: true, normalRangeTiles: 4, maxRangeTiles: 12, description: '多用、投擲（20/60 呎）軍用近戰武器，單手 1d6／雙手 1d8 穿刺。' },
  { id: 'quarterstaff', name: '木杖', icon: 'fa-staff-snake', ability: 'str', range: 1, diceCount: 1, diceSides: 6, damageType: '鈍擊', category: 'simple', handedness: 'versatile', versatileDiceSides: 8, description: '簡易近戰武器，單手 1d6／雙手 1d8 鈍擊。' },
  { id: 'shortbow', name: '短弓', icon: 'fa-bullseye', ability: 'dex', range: 64, normalRangeTiles: 16, maxRangeTiles: 64, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'simple', handedness: 'two', ranged: true, light: true, description: '雙手簡易遠程武器，射程 80/320 呎（正常 16 格／長距劣勢 17–64 格），1d6 穿刺。' },
  { id: 'longbow', name: '長弓', icon: 'fa-bullseye', ability: 'dex', range: 120, normalRangeTiles: 30, maxRangeTiles: 120, diceCount: 1, diceSides: 8, damageType: '穿刺', category: 'martial', handedness: 'two', ranged: true, heavy: true, description: '重型、雙手軍用遠程武器，射程 150/600 呎（正常 30 格／長距劣勢 31–120 格），1d8 穿刺。' },
  { id: 'hand_crossbow', name: '手弩', icon: 'fa-bullseye', ability: 'dex', range: 24, normalRangeTiles: 6, maxRangeTiles: 24, diceCount: 1, diceSides: 6, damageType: '穿刺', category: 'martial', handedness: 'one', ranged: true, light: true, description: '輕型軍用遠程武器，射程 30/120 呎（正常 6 格／長距劣勢 7–24 格），1d6 穿刺。' },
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
  bard: ['light'],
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
    return (weapon.category === 'simple' && !weapon.ranged) ||
      weapon.id === 'shortsword';
  }
  if (proficiency === 'druid') {
    return ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear', 'arcane_staff'].includes(weapon.id);
  }
  return false;
}

export function getWeaponsForClass(classId, subclassId = null, selectedSkillIds = []) {
  if ((classId === 'cleric' && ['tempest', 'war'].includes(subclassId)) ||
    (classId === 'bard' && subclassId === 'valor')) {
    return [...STARTING_WEAPONS];
  }
  if (classId === 'warlock' && selectedSkillIds.includes('wl_pact_blade')) {
    return STARTING_WEAPONS.filter(weapon =>
      isWeaponProficient(classId, weapon) || (weapon.category === 'martial' && !weapon.ranged)
    );
  }
  return STARTING_WEAPONS.filter(weapon => isWeaponProficient(classId, weapon));
}

function getArmorProficiencies(classId, subclassId) {
  const proficiencies = [...(CLASS_ARMOR_PROFICIENCIES[classId] || [])];
  if (classId === 'cleric' &&
    ['life', 'nature', 'tempest', 'war'].includes(subclassId)) {
    proficiencies.push('heavy');
  }
  if (classId === 'bard' && subclassId === 'valor') {
    proficiencies.push('medium', 'shield');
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
    rogue: 'dagger',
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
    else if (classId === 'monk' && !shield) ac = 10 + dexterity + (stats.wis || 0);
    else if (classId === 'sorcerer' && subclassId === 'draconic') ac = 13 + dexterity;
  }
  ac += shield?.acBonus || 0;
  if (defenseStyle && armor.category !== 'none') ac += 1;
  return ac;
}

export const FEATS = [
  {
    id: 'alert',
    name: '警覺 (Alert)',
    description: '先攻檢定 +5；意識清醒時不受突襲；看不見的敵人攻擊你時不會因此獲得優勢。',
    initiativeBonus: 5,
    alertFeat: true
  },
  {
    id: 'great_weapon_master',
    name: '巨武器大師 (Great Weapon Master)',
    description: '重型近戰武器可切換命中 -5 / 傷害 +10；自己回合近戰重擊或擊殺敵人時，獲得 1 次附贈近戰攻擊。',
    greatWeaponMaster: true
  },
  {
    id: 'sharpshooter',
    name: '神射手 (Sharpshooter)',
    description: '遠程武器攻擊無視半掩體與四分之三掩體，遠距離射程不承受劣勢；使用熟練遠程武器攻擊前，可切換命中 -5 / 傷害 +10。',
    ignoreCoverFeat: true,
    sharpshooter: true
  },
  {
    id: 'war_caster',
    name: '戰地施法者 (War Caster)',
    description: '維持法術專注的體質豁免檢定獲得優勢（前置：具備施法能力）。',
    requiresSpellcasting: true,
    warCaster: true
  },
  {
    id: 'tough',
    name: '健壯 (Tough)',
    description: '獲得此專長時最大 HP 立即增加 2 × 當前等級，之後每升 1 級最大 HP 額外 +2。',
    hpPerLevel: 2
  },
  {
    id: 'heavy_armor_master',
    name: '重甲大師 (Heavy Armor Master)',
    description: '力量 +1（上限 20）；穿戴重甲時，來自非魔法武器的鈍擊、穿刺與揮砍傷害減少 3 點（前置：重甲熟練）。',
    requiresHeavyArmor: true,
    abilityBonus: { str: 1 },
    heavyArmorMaster: true
  },
  {
    id: 'dual_wielder',
    name: '雙持客 (Dual Wielder)',
    description: '雙手各持一把近戰武器時獲得 +1 AC，並強化雙武器戰鬥靈活性。',
    dualWielder: true
  },
  {
    id: 'lucky',
    name: '幸運 (Lucky)',
    description: '擁有 3 點幸運點（長休恢復）：攻擊檢定或豁免檢定時可花費 1 點重擲 1 顆 d20 並擇優採用！',
    luckyFeat: true
  },
  {
    id: 'mage_slayer',
    name: '法師殺手 (Mage Slayer)',
    description: '對抗 5 呎內生物所施放法術的豁免檢定獲得優勢；你傷害維持專注的生物時，其專注體質豁免承受劣勢。',
    mageSlayer: true
  },
  {
    id: 'sentinel',
    name: '哨兵 (Sentinel)',
    description: '借機攻擊命中敵人時使其本回合剩餘移動力歸 0；即使敵人執行「撤離」，離開你觸及時仍會觸發借機攻擊。',
    sentinel: true
  },
  {
    id: 'mobile',
    name: '靈活移動 (Mobile)',
    description: '基礎移動速度永久增加 +10 呎（+2 格）。',
    moveBonus: 2,
    mobileFeat: true
  }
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
