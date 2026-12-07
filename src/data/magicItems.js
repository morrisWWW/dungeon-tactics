/**
 * D&D 5e (2014) DMG 第 7 章魔法裝備、藥水與法術捲軸庫（最終平衡版）
 * 嚴格對齊 docs/rules/05_equipment_and_magic_items.md 第五章：
 * 1. 每位角色 5 裝備欄：mainHand / offHand / armor / accessory1 / accessory2（同調上限 3 件，不可裝備同名魔法物品）
 * 2. Frost Brand 統一正名為《冰霜烙印》
 * 3. 《抗性護甲》生成時從 10 種元素隨機指定一種並顯示於名稱中
 * 4. 《火球項鍊》固定 3 顆火球珠（不可充能）；《火球魔杖》固定 3 發充能（每次長休恢復 1 發）
 * 5. 所有裝備充能統一於長休（Long Rest）重置／恢復
 */

export const RARITY_LABELS = Object.freeze({
  common: '普通 (Common)',
  uncommon: '非普通 (Uncommon)',
  rare: '稀有 (Rare)',
  very_rare: '極稀有 (Very Rare)',
  legendary: '傳說 (Legendary)'
});

export const RARITY_BADGE_CLASSES = Object.freeze({
  common: 'border-slate-500/45 bg-slate-800/80 text-slate-200',
  uncommon: 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200',
  rare: 'border-sky-400/55 bg-sky-950/60 text-sky-200',
  very_rare: 'border-fuchsia-400/60 bg-fuchsia-950/60 text-fuchsia-200',
  legendary: 'border-amber-400/70 bg-amber-950/60 text-amber-200'
});

/** 《抗性護甲》10 種隨機元素抗性池 */
export const RESISTANCE_ARMOR_ELEMENTS = Object.freeze([
  '強酸', '冷凍', '火焰', '力場', '閃電', '暗蝕', '毒素', '心靈', '光耀', '雷鳴'
]);

/** 標準 5 格角色魔法裝備欄 */
export const EQUIPMENT_SLOT_KEYS = Object.freeze([
  'mainHand', 'offHand', 'armor', 'accessory1', 'accessory2'
]);

export const MAGIC_EQUIPMENT_ITEMS = [
  /* ==================== 1. 魔法武器（mainHand，輕型亦可放 offHand） ==================== */
  {
    id: 'moon_touched_sword',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'sword',
    rarity: 'common',
    minAct: 1,
    maxAct: 2,
    price: 45,
    attunement: false,
    name: '月觸之劍 (Moon-Touched Sword)',
    icon: 'fa-moon',
    description: '劍刃發出 15 呎強光與 15 呎微光，攻擊視為魔法武器傷害，命中 +1。',
    atkBonus: 1,
    magicalWeapon: true
  },
  {
    id: 'weapon_plus_1',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'weapon',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 2,
    price: 85,
    attunement: false,
    name: '+1 魔法武器 (Weapon, +1)',
    icon: 'fa-sword',
    description: '附魔精良武器：攻擊檢定與傷害擲骰獲得 +1 加值。',
    atkBonus: 1,
    dmgBonus: 1,
    magicalWeapon: true
  },
  {
    id: 'weapon_of_warning',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'weapon',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 2,
    price: 95,
    attunement: true,
    name: '警戒武器 (Weapon of Warning)',
    icon: 'fa-bell',
    description: '需同調：持有者不會被突襲，先攻檢定獲得優勢，武器命中 +1。',
    atkBonus: 1,
    initiativeAdvantage: true,
    magicalWeapon: true
  },
  {
    id: 'javelin_of_lightning',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'javelin',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 105,
    attunement: false,
    name: '閃電標槍 (Javelin of Lightning)',
    icon: 'fa-bolt',
    description: '消耗主要動作化作 30 呎（6 格）閃電直線：路徑上生物過 DC 13 敏捷豁免，失敗受 4d6 閃電傷（成功減半）。每長休恢復 1 次。',
    atkBonus: 1,
    magicalWeapon: true,
    maxCharges: 1,
    charges: 1,
    rechargeRule: 'full_on_long_rest',
    activeAbility: {
      id: 'item_javelin_of_lightning',
      name: '閃電標槍：雷霆貫穿',
      icon: 'fa-bolt',
      kind: 'aoe_save',
      actionType: 'action',
      range: 6,
      aoeShape: 'line30',
      saveStat: 'dex',
      saveDc: 13,
      halfOnSave: true,
      diceCount: 4,
      diceSides: 6,
      dmgType: '閃電',
      chargeCost: 1
    }
  },
  {
    id: 'radiant_blade',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'sword',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 115,
    attunement: true,
    name: '破邪之刃 (Radiant Blade)',
    icon: 'fa-sun',
    description: '需同調：攻擊與傷害 +1，命中不死生物或邪魔時額外造成 1d6 光耀傷害。',
    atkBonus: 1,
    dmgBonus: 1,
    radiantVsUndeadFiend: { count: 1, sides: 6, dmgType: '光耀' },
    magicalWeapon: true
  },
  {
    id: 'vicious_weapon',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'weapon',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 150,
    attunement: false,
    name: '惡毒武器 (Vicious Weapon)',
    icon: 'fa-khanda',
    description: '嗜血魔刃：攻擊檢定擲出自然 20 時，額外造成 +7 點武器傷害（+1 命中）。',
    atkBonus: 1,
    viciousCritBonus: 7,
    magicalWeapon: true
  },
  {
    id: 'weapon_plus_2',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'weapon',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 180,
    attunement: false,
    name: '+2 魔法武器 (Weapon, +2)',
    icon: 'fa-swords',
    description: '大師級附魔神兵：攻擊檢定與傷害擲骰獲得 +2 加值。',
    atkBonus: 2,
    dmgBonus: 2,
    magicalWeapon: true
  },
  {
    id: 'sword_of_life_stealing',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'sword',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 195,
    attunement: true,
    name: '奪命劍 (Sword of Life Stealing)',
    icon: 'fa-droplet',
    description: '需同調：命中 +1；攻擊擲出自然 20 時，對非不死／非構裝目標額外造成 10 點暗蝕傷害，且持有者獲得 10 點暫時生命值。',
    atkBonus: 1,
    lifeStealing: 10,
    magicalWeapon: true
  },
  {
    id: 'dragon_slayer',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'sword',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 210,
    attunement: false,
    name: '屠龍武器 (Dragon Slayer)',
    icon: 'fa-dragon',
    description: '攻擊與傷害 +1；命中龍類生物時額外造成 3d6 傷害！',
    atkBonus: 1,
    dmgBonus: 1,
    dragonSlayer: true,
    magicalWeapon: true
  },
  {
    id: 'flame_tongue',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'sword',
    rarity: 'rare',
    minAct: 3,
    maxAct: 3,
    price: 225,
    attunement: true,
    name: '烈焰舌 (Flame Tongue)',
    icon: 'fa-fire',
    description: '需同調：點燃熾熱火刃，武器命中時額外造成 2d6 火焰傷害（重擊翻倍）！',
    extraElemDice: { count: 2, sides: 6, dmgType: '火焰' },
    magicalWeapon: true
  },
  {
    id: 'frost_brand',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'sword',
    rarity: 'very_rare',
    minAct: 3,
    maxAct: 3,
    price: 255,
    attunement: true,
    name: '冰霜烙印 (Frost Brand)',
    icon: 'fa-snowflake',
    description: '極稀有 · 需同調：命中時額外造成 1d6 冷凍傷害，且持有者獲得火焰傷害抗性。',
    atkBonus: 1,
    extraElemDice: { count: 1, sides: 6, dmgType: '冷凍' },
    fireResist: true,
    damageResistances: ['火焰'],
    magicalWeapon: true
  },
  {
    id: 'nine_lives_stealer',
    type: 'weapon',
    slotType: 'mainHand',
    subType: 'sword',
    rarity: 'very_rare',
    minAct: 3,
    maxAct: 3,
    price: 280,
    attunement: true,
    name: '九命竊魂刃 (Nine Lives Stealer)',
    icon: 'fa-skull',
    description: '極稀有 · 需同調：+2 魔法武器（3 發充能）；對 HP < 100 生物打出重擊迫使 DC 15 體質豁免，失敗立即承受致命竊魂傷（4d10 暗蝕／即死判定）並消耗 1 充能。',
    atkBonus: 2,
    dmgBonus: 2,
    maxCharges: 3,
    charges: 3,
    nonRechargeable: true,
    nineLivesStealer: true,
    magicalWeapon: true
  },

  /* ==================== 2. 魔法護甲與盾牌（armor / offHand） ==================== */
  {
    id: 'mithral_armor',
    type: 'armor',
    slotType: 'armor',
    subType: 'armor',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 2,
    price: 75,
    attunement: false,
    name: '秘銀護甲 (Mithral Armor)',
    icon: 'fa-shield-halved',
    description: '輕盈堅固的秘銀鍛造：忽略原護甲的力量需求與隱匿劣勢，移動速度 +1 格。',
    moveBonus: 1,
    ignoreArmorPenalty: true
  },
  {
    id: 'adamantine_armor',
    type: 'armor',
    slotType: 'armor',
    subType: 'armor',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 95,
    attunement: false,
    name: '精金護甲 (Adamantine Armor)',
    icon: 'fa-shield',
    description: '極致堅硬的精金裝甲：任何對你命中的重擊（Critical Hit）皆轉為普通命中。',
    critImmune: true
  },
  {
    id: 'shield_plus_1',
    type: 'shield',
    slotType: 'offHand',
    subType: 'shield',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 95,
    attunement: false,
    name: '+1 魔法盾牌 (Shield, +1)',
    icon: 'fa-shield-halved',
    description: '副手魔法護盾：除基礎盾牌效果外，額外提供 +1 AC。',
    acBonus: 1
  },
  {
    id: 'elven_chain',
    type: 'armor',
    slotType: 'armor',
    subType: 'armor',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 155,
    attunement: false,
    name: '精靈鎖子甲 (Elven Chain)',
    icon: 'fa-shirt',
    description: '稀有精靈鍊甲衫：基礎 AC 設為 14 + 敏捷調整值（上限 +2），無需中甲熟練亦可穿戴並正常施法。',
    elvenChain: true
  },
  {
    id: 'shield_plus_2',
    type: 'shield',
    slotType: 'offHand',
    subType: 'shield',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 170,
    attunement: false,
    name: '+2 魔法盾牌 (Shield, +2)',
    icon: 'fa-shield',
    description: '副手高階魔法護盾：額外提供 +2 AC（裝備於副手／盾牌欄）。',
    acBonus: 2
  },
  {
    id: 'shield_of_missile_attraction',
    type: 'shield',
    slotType: 'offHand',
    subType: 'shield',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 155,
    attunement: true,
    name: '引箭盾牌 (Shield of Missile Attraction)',
    icon: 'fa-bullseye',
    description: '需同調（副手／盾牌欄）：獲得對遠程武器攻擊傷害的抗性（AC +1）。',
    acBonus: 1,
    rangedWeaponResist: true
  },
  {
    id: 'armor_plus_1',
    type: 'armor',
    slotType: 'armor',
    subType: 'armor',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 165,
    attunement: false,
    name: '+1 魔法護甲 (Armor, +1)',
    icon: 'fa-shield-halved',
    description: '附魔精鍛護甲：基礎 AC 額外獲得 +1 加值。',
    acBonus: 1
  },
  {
    id: 'armor_of_resistance',
    type: 'armor',
    slotType: 'armor',
    subType: 'armor',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 175,
    attunement: true,
    randomResistanceElement: true,
    name: '抗性護甲 (Armor of Resistance)',
    icon: 'fa-fire-flame-curved',
    description: '需同調：生成時從 10 種元素屬性中隨機指定一種，穿戴時獲得該屬性傷害抗性並 +1 AC。',
    acBonus: 1
  },

  /* ==================== 3. 飾品：戒指、護符、斗篷、靴子、護腕、魔杖（accessory1 / accessory2） ==================== */
  {
    id: 'boots_of_elvenkind',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'boots',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 2,
    price: 65,
    attunement: false,
    name: '精靈靴 (Boots of Elvenkind)',
    icon: 'fa-boot',
    description: '無聲疾行，隱匿檢定優勢且戰場移動速度 +1 格（+5 呎）。',
    moveBonus: 1
  },
  {
    id: 'boots_of_striding_springing',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'boots',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 85,
    attunement: true,
    name: '飛馬之靴 (Boots of Striding and Springing)',
    icon: 'fa-shoe-prints',
    description: '需同調：移動速度最低變為 30 呎（6 格，不受重甲減速），並額外提升跳躍機動 +1 格。',
    minMoveSpeed: 6,
    moveBonus: 1
  },
  {
    id: 'cloak_of_elvenkind',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'cloak',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 2,
    price: 90,
    attunement: true,
    name: '精靈斗篷 (Cloak of Elvenkind)',
    icon: 'fa-user-secret',
    description: '需同調：隱匿優勢且難以察覺，先攻 +2、閃避敵方遠程視線更從容。',
    initiativeBonus: 2,
    acBonus: 1
  },
  {
    id: 'brooch_of_shielding',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'amulet',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 90,
    attunement: true,
    name: '魔導胸針 (Brooch of Shielding)',
    icon: 'fa-gem',
    description: '需同調：獲得力場傷害抗性，且完全免疫《魔法飛彈 (Magic Missile)》傷害！',
    damageResistances: ['力場'],
    magicMissileImmune: true
  },
  {
    id: 'pearl_of_power',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'wondrous',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 95,
    attunement: true,
    casterOnly: true,
    name: '珍珠魔力石 (Pearl of Power)',
    icon: 'fa-circle-dot',
    description: '需同調（限施法者）：消耗主要動作恢復 1 個已消耗的 3 環或更低環階法術位（長休重置）。',
    maxCharges: 1,
    charges: 1,
    rechargeRule: 'full_on_long_rest',
    activeAbility: {
      id: 'item_pearl_of_power',
      name: '珍珠魔力石：恢復法術位',
      icon: 'fa-circle-dot',
      kind: 'restore_slot',
      actionType: 'action',
      maxSlotLevel: 3,
      chargeCost: 1
    }
  },
  {
    id: 'wand_war_mage_1',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'wand',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 100,
    attunement: true,
    casterOnly: true,
    name: '戰爭法師魔杖 +1 (Wand of the War Mage, +1)',
    icon: 'fa-wand-sparkles',
    description: '需同調（限施法者）：法術攻擊檢定 +1，且法術攻擊忽略目標半掩體。',
    spellAtkBonus: 1,
    ignoreHalfCoverSpell: true
  },
  {
    id: 'cloak_of_protection',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'cloak',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 105,
    attunement: true,
    name: '防護斗篷 (Cloak of Protection)',
    icon: 'fa-shirt',
    description: '需同調：穿戴時獲得 +1 AC 以及所有豁免檢定 +1 加值（可與守護戒指疊加）。',
    acBonus: 1,
    saveBonus: 1
  },
  {
    id: 'wand_magic_missiles',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'wand',
    rarity: 'uncommon',
    minAct: 1,
    maxAct: 3,
    price: 115,
    attunement: false,
    name: '魔法飛彈魔杖 (Wand of Magic Missiles)',
    icon: 'fa-wand-magic-sparkles',
    description: '7 發充能（長休恢復 1d6+1 發）：主要動作耗 1 發施放 1 環《魔法飛彈》（3 枚必中 1d4+1 力場傷），每多耗 1 發多 1 枚飛彈。',
    maxCharges: 7,
    charges: 7,
    rechargeRule: '1d6+1_on_long_rest',
    activeAbility: {
      id: 'item_wand_magic_missiles',
      name: '魔法飛彈魔杖：必中飛彈',
      icon: 'fa-wand-magic-sparkles',
      kind: 'magic_missile_wand',
      actionType: 'action',
      range: 24,
      baseMissiles: 3,
      chargeCost: 1
    }
  },
  {
    id: 'gauntlets_of_ogre_power',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'wondrous',
    rarity: 'uncommon',
    minAct: 2,
    maxAct: 3,
    price: 120,
    attunement: true,
    name: '食人魔力量護手 (Gauntlets of Ogre Power)',
    icon: 'fa-hand-fist',
    description: '需同調：穿戴時力量屬性總分變為 19（調整值 +4；若原本已 ≥19 則無效）。',
    setAbility: { stat: 'str', score: 19 }
  },
  {
    id: 'headband_of_intellect',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'wondrous',
    rarity: 'uncommon',
    minAct: 2,
    maxAct: 3,
    price: 120,
    attunement: true,
    name: '頭腦頭環 (Headband of Intellect)',
    icon: 'fa-crown',
    description: '需同調：穿戴時智力屬性總分變為 19（調整值 +4；若原本已 ≥19 則無效）。',
    setAbility: { stat: 'int', score: 19 }
  },
  {
    id: 'winged_boots',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'boots',
    rarity: 'uncommon',
    minAct: 2,
    maxAct: 3,
    price: 130,
    attunement: true,
    name: '有翼之靴 (Winged Boots)',
    icon: 'fa-feather',
    description: '需同調：獲得飛翼機動加速，移動速度 +2 格（+10 呎）。',
    moveBonus: 2
  },
  {
    id: 'ring_of_protection',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'ring',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 145,
    attunement: true,
    name: '守護戒指 (Ring of Protection)',
    icon: 'fa-ring',
    description: '需同調：佩戴時獲得 +1 AC 以及所有豁免檢定 +1 加值（可與防護斗篷分佔兩飾品欄並疊加）。',
    acBonus: 1,
    saveBonus: 1
  },
  {
    id: 'periapt_proof_poison',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'amulet',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 150,
    attunement: false,
    name: '防毒護符 (Periapt of Proof against Poison)',
    icon: 'fa-shield-virus',
    description: '佩戴時完全免疫毒素傷害與中毒（Poisoned）狀態（無需同調）。',
    poisonImmune: true,
    damageImmunities: ['毒素']
  },
  {
    id: 'bracers_of_defense',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'bracers',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 175,
    attunement: true,
    name: '法師護腕 (Bracers of Defense)',
    icon: 'fa-hand-sparkles',
    description: '需同調：未穿戴護甲且未持用盾牌時，獲得 +2 AC 加值（極適合武僧、野蠻人、法師與術士）。',
    bracersOfDefense: 2
  },
  {
    id: 'necklace_of_fireballs',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'amulet',
    rarity: 'rare',
    minAct: 2,
    maxAct: 3,
    price: 185,
    attunement: false,
    name: '火球項鍊 (Necklace of Fireballs)',
    icon: 'fa-fire',
    description: '固定鑲有 3 顆火球珠（消耗品，不可充能）：主要動作摘下 1 顆投向 12 格內施放 3 環《火球術》（DC 15 敏捷豁免，8d6 火焰傷）。',
    maxCharges: 3,
    charges: 3,
    nonRechargeable: true,
    activeAbility: {
      id: 'item_necklace_of_fireballs',
      name: '火球項鍊：投擲火球珠',
      icon: 'fa-fire',
      kind: 'aoe_save',
      actionType: 'action',
      range: 12,
      aoeShape: 'radius20',
      saveStat: 'dex',
      saveDc: 15,
      halfOnSave: true,
      diceCount: 8,
      diceSides: 6,
      dmgType: '火焰',
      chargeCost: 1
    }
  },
  {
    id: 'amulet_of_health',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'amulet',
    rarity: 'rare',
    minAct: 3,
    maxAct: 3,
    price: 215,
    attunement: true,
    name: '健康護符 (Amulet of Health)',
    icon: 'fa-heart-pulse',
    description: '需同調：佩戴時體質屬性總分變為 19（調整值 +4），同步大幅提升最大 HP 與體質豁免。',
    setAbility: { stat: 'con', score: 19 }
  },
  {
    id: 'wand_of_fireballs',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'wand',
    rarity: 'rare',
    minAct: 3,
    maxAct: 3,
    price: 235,
    attunement: true,
    casterOnly: true,
    name: '火球魔杖 (Wand of Fireballs)',
    icon: 'fa-burst',
    description: '需同調（限施法者）：固定 3 發充能（每次長休恢復 1 發）；主要動作耗 1 發施放 3 環《火球術》（DC 15，8d6 火焰傷）。',
    maxCharges: 3,
    charges: 3,
    rechargeRule: 'plus_1_on_long_rest',
    activeAbility: {
      id: 'item_wand_of_fireballs',
      name: '火球魔杖：熾焰轟擊',
      icon: 'fa-burst',
      kind: 'aoe_save',
      actionType: 'action',
      range: 24,
      aoeShape: 'radius20',
      saveStat: 'dex',
      saveDc: 15,
      halfOnSave: true,
      diceCount: 8,
      diceSides: 6,
      dmgType: '火焰',
      chargeCost: 1
    }
  },
  {
    id: 'belt_hill_giant',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'belt',
    rarity: 'rare',
    minAct: 3,
    maxAct: 3,
    price: 245,
    attunement: true,
    name: '巨人力量腰帶：山丘巨人 (Belt of Hill Giant Strength)',
    icon: 'fa-dumbbell',
    description: '需同調：穿戴時力量屬性總分直接變為 21（調整值 +5）！',
    setAbility: { stat: 'str', score: 21 }
  },
  {
    id: 'cloak_of_displacement',
    type: 'accessory',
    slotType: 'accessory',
    subType: 'cloak',
    rarity: 'rare',
    minAct: 3,
    maxAct: 3,
    price: 255,
    attunement: true,
    name: '閃避斗篷 (Cloak of Displacement)',
    icon: 'fa-ghost',
    description: '需同調：投射幻象使敵方對你的攻擊檢定承受劣勢（受傷害後暫時失效至你下回合開始）。',
    displacement: true
  }
];

export const MAGIC_CONSUMABLES = {
  /* 第 1 幕：治療藥水 25G、高等治療藥水 55G、1 環捲軸 35G */
  potion_heal: {
    id: 'potion_heal',
    name: '治療藥水',
    rarity: 'common',
    kind: 'potion',
    minAct: 1,
    icon: 'fa-flask',
    description: '飲用恢復 2d4 + 2 點生命值（戰鬥中附贈動作／營地與背包皆可用）。',
    action: 'bonus',
    effectType: 'heal',
    diceCount: 2,
    diceSides: 4,
    healBonus: 2,
    price: 25
  },
  potion_greater: {
    id: 'potion_greater',
    name: '高等治療藥水',
    rarity: 'uncommon',
    kind: 'potion',
    minAct: 1,
    icon: 'fa-prescription-bottle',
    description: '飲用恢復 4d4 + 4 點生命值（戰鬥中附贈動作／營地與背包皆可用）。',
    action: 'bonus',
    effectType: 'heal',
    diceCount: 4,
    diceSides: 4,
    healBonus: 4,
    price: 55
  },
  scroll_magic_missile: {
    id: 'scroll_magic_missile',
    name: '1 環捲軸：魔法飛彈',
    rarity: 'common',
    kind: 'scroll',
    spellLevel: 1,
    minAct: 1,
    icon: 'fa-scroll',
    description: '主要動作施放 1 環《魔法飛彈》：射出 3 枚必中力場飛彈，對單一目標造成 3×(1d4+1) 力場傷害。',
    action: 'action',
    effectType: 'scroll_auto_hit',
    range: 24,
    missiles: 3,
    diceCount: 1,
    diceSides: 4,
    dmgBonusPerMissile: 1,
    dmgType: '力場',
    price: 35
  },
  scroll_burning_hands: {
    id: 'scroll_burning_hands',
    name: '1 環捲軸：燃燒之手',
    rarity: 'common',
    kind: 'scroll',
    spellLevel: 1,
    minAct: 1,
    icon: 'fa-fire-flame-simple',
    description: '主要動作施放 1 環《燃燒之手》：15 呎錐形 3d6 火焰傷害，DC 13 敏捷豁免成功減半。',
    action: 'action',
    effectType: 'scroll_aoe_save',
    range: 3,
    aoeShape: 'cone15',
    saveStat: 'dex',
    saveDc: 13,
    halfOnSave: true,
    diceCount: 3,
    diceSides: 6,
    dmgType: '火焰',
    price: 35
  },

  /* 第 2 幕：抗性藥水 65G、2 環捲軸 65G */
  potion_resistance: {
    id: 'potion_resistance',
    name: '抗性藥水',
    rarity: 'uncommon',
    kind: 'potion',
    minAct: 2,
    icon: 'fa-shield-virus',
    description: '附贈動作飲用：整場戰鬥獲得火焰、冷凍、閃電、強酸與雷鳴元素傷害抗性。',
    action: 'bonus',
    effectType: 'buff',
    buffId: 'potion_resistance',
    price: 65
  },
  scroll_shatter: {
    id: 'scroll_shatter',
    name: '2 環捲軸：粉碎音波',
    rarity: 'uncommon',
    kind: 'scroll',
    spellLevel: 2,
    minAct: 2,
    icon: 'fa-volume-high',
    description: '主要動作施放 2 環《粉碎音波》：12 格射程、10 呎半徑 3d8 雷鳴傷害，DC 13 體質豁免成功減半。',
    action: 'action',
    effectType: 'scroll_aoe_save',
    range: 12,
    aoeShape: 'radius10',
    saveStat: 'con',
    saveDc: 13,
    halfOnSave: true,
    diceCount: 3,
    diceSides: 8,
    dmgType: '雷鳴',
    price: 65
  },
  scroll_scorching_ray: {
    id: 'scroll_scorching_ray',
    name: '2 環捲軸：灼熱射線',
    rarity: 'uncommon',
    kind: 'scroll',
    spellLevel: 2,
    minAct: 2,
    icon: 'fa-sun',
    description: '主要動作施放 2 環《灼熱射線》：射出 3 道火焰射線（固定 +5 命中，每道 2d6 火焰傷害）。',
    action: 'action',
    effectType: 'scroll_multi_attack',
    range: 24,
    rays: 3,
    atkMod: 5,
    diceCount: 2,
    diceSides: 6,
    dmgType: '火焰',
    price: 65
  },

  /* 第 3 幕：超強治療藥水 110G、英雄氣概藥水 95G、加速藥水 140G、3 環捲軸 100G */
  potion_superior: {
    id: 'potion_superior',
    name: '超強治療藥水',
    rarity: 'rare',
    kind: 'potion',
    minAct: 3,
    icon: 'fa-heart-circle-plus',
    description: '飲用恢復 8d4 + 8 點生命值（戰鬥中附贈動作／營地與背包皆可用）。',
    action: 'bonus',
    effectType: 'heal',
    diceCount: 8,
    diceSides: 4,
    healBonus: 8,
    price: 110
  },
  potion_heroism: {
    id: 'potion_heroism',
    name: '英雄氣概藥水',
    rarity: 'rare',
    kind: 'potion',
    minAct: 3,
    icon: 'fa-medal',
    description: '附贈動作飲用：獲得 10 點暫時生命值與整場等同《祝福術》（攻擊與豁免 +1d4，無需專注）。',
    action: 'bonus',
    effectType: 'buff',
    buffId: 'potion_heroism',
    price: 95
  },
  potion_speed: {
    id: 'potion_speed',
    name: '加速藥水',
    rarity: 'very_rare',
    kind: 'potion',
    minAct: 3,
    icon: 'fa-bolt-lightning',
    description: '附贈動作飲用：10 輪內獲得等同《加速術》（速度翻倍、+2 AC、敏捷豁免優勢、每回合額外 1 個加速有限動作），無需專注且結束不昏睡。',
    action: 'bonus',
    effectType: 'buff',
    buffId: 'potion_speed',
    price: 140
  },
  scroll_fireball: {
    id: 'scroll_fireball',
    name: '3 環捲軸：火球術',
    rarity: 'uncommon',
    kind: 'scroll',
    spellLevel: 3,
    minAct: 3,
    icon: 'fa-fire',
    description: '主要動作施放 3 環《火球術》：20 呎半徑 8d6 火焰傷害，DC 15 敏捷豁免成功減半。',
    action: 'action',
    effectType: 'scroll_aoe_save',
    range: 24,
    aoeShape: 'radius20',
    saveStat: 'dex',
    saveDc: 15,
    halfOnSave: true,
    diceCount: 8,
    diceSides: 6,
    dmgType: '火焰',
    price: 100
  },
  scroll_lightning_bolt: {
    id: 'scroll_lightning_bolt',
    name: '3 環捲軸：閃電束',
    rarity: 'uncommon',
    kind: 'scroll',
    spellLevel: 3,
    minAct: 3,
    icon: 'fa-bolt',
    description: '主要動作施放 3 環《閃電束》：30 呎直線 8d6 閃電傷害，DC 15 敏捷豁免成功減半。',
    action: 'action',
    effectType: 'scroll_aoe_save',
    range: 6,
    aoeShape: 'line30',
    saveStat: 'dex',
    saveDc: 15,
    halfOnSave: true,
    diceCount: 8,
    diceSides: 6,
    dmgType: '閃電',
    price: 100
  }
};

export const ACT_RARITY_WEIGHTS = {
  1: { common: 0.3, uncommon: 0.7, rare: 0, very_rare: 0 },
  2: { common: 0.05, uncommon: 0.45, rare: 0.5, very_rare: 0 },
  3: { common: 0, uncommon: 0.1, rare: 0.65, very_rare: 0.25 }
};

function weightedPick(items, getWeight) {
  const total = items.reduce((sum, item) => sum + Math.max(0, getWeight(item)), 0);
  if (total <= 0) return items[Math.floor(Math.random() * items.length)];
  let roll = Math.random() * total;
  for (const item of items) {
    roll -= Math.max(0, getWeight(item));
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 將舊版 { weapon, armor, relic } 或新版 5 欄結構統一標準化 */
export function normalizeEquipmentSlots(equipment = {}) {
  const raw = equipment || {};
  const normalized = {
    mainHand: raw.mainHand ?? raw.weapon ?? null,
    offHand: raw.offHand ?? null,
    armor: raw.armor ?? null,
    accessory1: raw.accessory1 ?? raw.relic ?? null,
    accessory2: raw.accessory2 ?? null
  };
  if (normalized.armor && (normalized.armor.slotType === 'offHand' || normalized.armor.subType === 'shield')) {
    if (!normalized.offHand) {
      normalized.offHand = normalized.armor;
      normalized.armor = null;
    }
  }
  return normalized;
}

/** 判斷某件魔法裝備可否裝入指定欄位 */
export function canItemFitInSlot(item, slot) {
  if (!item || !EQUIPMENT_SLOT_KEYS.includes(slot)) return false;
  const slotType = item.slotType || (
    item.subType === 'shield' ? 'offHand'
      : item.type === 'weapon' ? 'mainHand'
        : item.type === 'armor' ? 'armor'
          : 'accessory'
  );
  if (slot === 'mainHand') return slotType === 'mainHand' || item.type === 'weapon';
  if (slot === 'offHand') return slotType === 'offHand' || item.subType === 'shield' || item.type === 'shield';
  if (slot === 'armor') return slotType === 'armor' || (item.type === 'armor' && item.subType !== 'shield');
  if (slot === 'accessory1' || slot === 'accessory2') {
    return slotType === 'accessory' || item.type === 'accessory' || item.type === 'relic';
  }
  return false;
}

/** 計算角色目前裝備中的同調物品件數 */
export function countAttunedItems(equipment = {}) {
  const slots = normalizeEquipmentSlots(equipment);
  return Object.values(slots).filter(item => item && item.attunement).length;
}

/** 為《抗性護甲》隨機指定 10 種元素抗性之一 */
export function instantiateVariantProperties(rawItem) {
  const copy = structuredClone(rawItem);
  if (copy.id === 'armor_of_resistance' || copy.randomResistanceElement) {
    const elem = copy.resistElement ||
      RESISTANCE_ARMOR_ELEMENTS[Math.floor(Math.random() * RESISTANCE_ARMOR_ELEMENTS.length)];
    copy.resistElement = elem;
    copy.name = `抗性護甲（${elem}抗性）`;
    copy.description = `需同調：穿戴時獲得「${elem}」傷害抗性，並提供 +1 AC。`;
    copy.damageResistances = [elem];
    copy.fireResist = elem === '火焰';
    copy.coldResist = elem === '冷凍';
    copy.lightningResist = elem === '閃電';
  }
  if (typeof copy.maxCharges === 'number' && typeof copy.charges !== 'number') {
    copy.charges = copy.maxCharges;
  }
  return copy;
}

/** 長休統一恢復單一裝備的每日充能（不可充能物品如火球項鍊不變） */
export function rechargeItemOnLongRest(item) {
  if (!item || typeof item.maxCharges !== 'number' || item.nonRechargeable) return false;
  const before = item.charges ?? item.maxCharges;
  if (item.rechargeRule === 'full_on_long_rest') {
    item.charges = item.maxCharges;
  } else if (item.rechargeRule === 'plus_1_on_long_rest') {
    item.charges = Math.min(item.maxCharges, before + 1);
  } else if (item.rechargeRule === '1d6+1_on_long_rest') {
    const gain = 1 + Math.floor(Math.random() * 6) + 1;
    item.charges = Math.min(item.maxCharges, before + gain);
  } else {
    item.charges = item.maxCharges;
  }
  return item.charges !== before;
}

export function getRarityLabel(rarity) {
  return RARITY_LABELS[rarity] || rarity;
}

export function getRarityBadgeClass(rarity) {
  return RARITY_BADGE_CLASSES[rarity] || RARITY_BADGE_CLASSES.common;
}

export function rollMagicLootPool(act, rarityBias = null, count = 3) {
  const clampedAct = Math.max(1, Math.min(3, Number(act) || 1));
  const weights = ACT_RARITY_WEIGHTS[clampedAct];
  const pool = MAGIC_EQUIPMENT_ITEMS.filter(item =>
    item.minAct <= clampedAct && (item.maxAct === undefined || item.maxAct >= clampedAct)
  );
  const available = pool.length >= count
    ? [...pool]
    : MAGIC_EQUIPMENT_ITEMS.filter(item => item.minAct <= clampedAct);

  const selected = [];
  while (selected.length < count && available.length > 0) {
    const picked = weightedPick(available, candidate => {
      const base = weights[candidate.rarity] || 0.05;
      const actBoost = candidate.minAct === clampedAct ? 1.8 : 1;
      let bias = 1;
      if (rarityBias === 'rare' && ['rare', 'very_rare'].includes(candidate.rarity)) bias = 2.5;
      if (rarityBias === 'legendary' && ['rare', 'very_rare'].includes(candidate.rarity)) bias = 3.5;
      return base * actBoost * bias;
    });
    selected.push(instantiateVariantProperties(picked));
    available.splice(available.indexOf(picked), 1);
  }
  return selected;
}

/**
 * 生成黑市商人固定貨架：5 件魔法裝備 ＋ 3 款藥水或法術捲軸
 */
export function rollShopInventory(act) {
  const clampedAct = Math.max(1, Math.min(3, Number(act) || 1));

  const actPool = MAGIC_EQUIPMENT_ITEMS.filter(item => {
    if (clampedAct === 1) return item.minAct === 1;
    if (clampedAct === 2) return item.minAct <= 2 && item.price >= 85 && item.price <= 210;
    return item.minAct >= 2 && (item.rarity === 'rare' || item.rarity === 'very_rare');
  });

  const weights = ACT_RARITY_WEIGHTS[clampedAct];
  const remaining = [...actPool];
  const equipment = [];

  const pickByType = (typeFilter) => {
    const candidates = remaining.filter(typeFilter);
    if (!candidates.length) return;
    const item = weightedPick(candidates, c => (weights[c.rarity] || 0.1) * (c.minAct === clampedAct ? 2.2 : 1));
    equipment.push(instantiateVariantProperties(item));
    remaining.splice(remaining.indexOf(item), 1);
  };

  /* 保底包含武器、護甲／盾牌、飾品各 1 件，再補滿至 5 件 */
  pickByType(i => i.type === 'weapon');
  pickByType(i => i.type === 'armor' || i.type === 'shield');
  pickByType(i => i.type === 'accessory' || i.type === 'relic');
  while (equipment.length < 5 && remaining.length > 0) {
    const item = weightedPick(remaining, c => (weights[c.rarity] || 0.1) * (c.minAct === clampedAct ? 2.0 : 1));
    equipment.push(instantiateVariantProperties(item));
    remaining.splice(remaining.indexOf(item), 1);
  }

  /* 3 款藥水或法術捲軸（依幕數嚴格配置） */
  let consumables = [];
  if (clampedAct === 1) {
    const act1Scroll = shuffleArray([MAGIC_CONSUMABLES.scroll_magic_missile, MAGIC_CONSUMABLES.scroll_burning_hands])[0];
    consumables = [
      MAGIC_CONSUMABLES.potion_heal,
      MAGIC_CONSUMABLES.potion_greater,
      act1Scroll
    ];
  } else if (clampedAct === 2) {
    const act2Scroll = shuffleArray([MAGIC_CONSUMABLES.scroll_shatter, MAGIC_CONSUMABLES.scroll_scorching_ray])[0];
    consumables = [
      MAGIC_CONSUMABLES.potion_greater,
      MAGIC_CONSUMABLES.potion_resistance,
      act2Scroll
    ];
  } else {
    const act3Potions = shuffleArray([
      MAGIC_CONSUMABLES.potion_superior,
      MAGIC_CONSUMABLES.potion_heroism,
      MAGIC_CONSUMABLES.potion_speed
    ]).slice(0, 2);
    const act3Scroll = shuffleArray([
      MAGIC_CONSUMABLES.scroll_fireball,
      MAGIC_CONSUMABLES.scroll_lightning_bolt
    ])[0];
    consumables = [...act3Potions, act3Scroll];
  }

  return {
    act: clampedAct,
    equipment,
    consumables,
    sold: new Set()
  };
}

export function createMagicItemInstance(item, source = 'loot') {
  const template = MAGIC_EQUIPMENT_ITEMS.find(candidate => candidate.id === item?.id);
  if (!template) {
    throw new RangeError(`無效的魔法裝備物品：${item?.id ?? 'unknown'}`);
  }
  const merged = instantiateVariantProperties({
    ...structuredClone(template),
    ...(item.resistElement ? { resistElement: item.resistElement } : {})
  });
  return {
    ...merged,
    uid: `${template.id}-${source}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  };
}

export function getMagicEquipmentBonuses(equipment = {}, context = {}) {
  const slots = normalizeEquipmentSlots(equipment);
  const bonuses = {
    atkBonus: 0,
    dmgBonus: 0,
    acBonus: 0,
    saveBonus: 0,
    moveBonus: 0,
    minMoveSpeed: 0,
    initiativeBonus: 0,
    spellAtkBonus: 0,
    spellDcBonus: 0,
    hpOnKill: 0,
    fireResist: false,
    coldResist: false,
    lightningResist: false,
    poisonImmune: false,
    magicMissileImmune: false,
    rangedWeaponResist: false,
    critImmune: false,
    displacement: false,
    initiativeAdvantage: false,
    ignoreHalfCoverSpell: false,
    viciousCritBonus: 0,
    lifeStealing: 0,
    dragonSlayer: false,
    nineLivesStealer: false,
    elvenChain: false,
    bracersOfDefense: 0,
    damageResistances: [],
    damageImmunities: [],
    radiantVsUndeadFiend: [],
    setAbilities: {},
    extraElemDice: []
  };

  const resSet = new Set();
  const immSet = new Set();

  Object.values(slots).filter(Boolean).forEach(item => {
    bonuses.atkBonus += item.atkBonus || 0;
    bonuses.dmgBonus += item.dmgBonus || 0;
    bonuses.acBonus += item.acBonus || 0;
    bonuses.saveBonus += item.saveBonus || 0;
    bonuses.moveBonus += item.moveBonus || 0;
    bonuses.minMoveSpeed = Math.max(bonuses.minMoveSpeed, item.minMoveSpeed || 0);
    bonuses.initiativeBonus += item.initiativeBonus || 0;
    bonuses.spellAtkBonus += (item.spellAtkBonus || 0);
    bonuses.spellDcBonus += (item.spellDcBonus || 0);
    bonuses.hpOnKill += item.hpOnKill || 0;
    bonuses.fireResist ||= Boolean(item.fireResist);
    bonuses.coldResist ||= Boolean(item.coldResist);
    bonuses.lightningResist ||= Boolean(item.lightningResist);
    bonuses.poisonImmune ||= Boolean(item.poisonImmune);
    bonuses.magicMissileImmune ||= Boolean(item.magicMissileImmune);
    bonuses.rangedWeaponResist ||= Boolean(item.rangedWeaponResist);
    bonuses.critImmune ||= Boolean(item.critImmune);
    bonuses.displacement ||= Boolean(item.displacement);
    bonuses.initiativeAdvantage ||= Boolean(item.initiativeAdvantage);
    bonuses.ignoreHalfCoverSpell ||= Boolean(item.ignoreHalfCoverSpell);
    bonuses.viciousCritBonus += item.viciousCritBonus || 0;
    bonuses.lifeStealing = Math.max(bonuses.lifeStealing, item.lifeStealing || 0);
    bonuses.dragonSlayer ||= Boolean(item.dragonSlayer);
    bonuses.nineLivesStealer ||= Boolean(item.nineLivesStealer);
    bonuses.elvenChain ||= Boolean(item.elvenChain);
    bonuses.bracersOfDefense += item.bracersOfDefense || 0;
    if (Array.isArray(item.damageResistances)) {
      item.damageResistances.forEach(r => resSet.add(r));
    }
    if (item.resistElement) resSet.add(item.resistElement);
    if (Array.isArray(item.damageImmunities)) {
      item.damageImmunities.forEach(imm => immSet.add(imm));
    }
    if (item.radiantVsUndeadFiend) bonuses.radiantVsUndeadFiend.push(item.radiantVsUndeadFiend);
    if (item.setAbility?.stat && item.setAbility?.score) {
      const prev = bonuses.setAbilities[item.setAbility.stat] || 0;
      bonuses.setAbilities[item.setAbility.stat] = Math.max(prev, item.setAbility.score);
    }
    if (item.extraElemDice) bonuses.extraElemDice.push(item.extraElemDice);
  });

  if (bonuses.bracersOfDefense > 0) {
    const wearsArmor = Boolean(context.wearsArmor || slots.armor);
    const hasShield = Boolean(context.hasShield || slots.offHand);
    if (!wearsArmor && !hasShield) {
      bonuses.acBonus += bonuses.bracersOfDefense;
    }
  }

  bonuses.damageResistances = [...resSet];
  bonuses.damageImmunities = [...immSet];
  return bonuses;
}

export function formatMagicItemBonuses(item) {
  const parts = [];
  if (item.atkBonus) parts.push(`命中 +${item.atkBonus}`);
  if (item.dmgBonus) parts.push(`傷害 +${item.dmgBonus}`);
  if (item.extraElemDice) {
    parts.push(`額外 ${item.extraElemDice.count}d${item.extraElemDice.sides} ${item.extraElemDice.dmgType}`);
  }
  if (item.radiantVsUndeadFiend) parts.push('對不死/邪魔 +1d6 光耀');
  if (item.viciousCritBonus) parts.push(`自然20重擊 +${item.viciousCritBonus}`);
  if (item.lifeStealing) parts.push(`自然20吸取 +${item.lifeStealing} 暗蝕&暫時HP`);
  if (item.dragonSlayer) parts.push('對龍類 +3d6 傷');
  if (item.nineLivesStealer) parts.push('重擊 DC15 體豁竊魂');
  if (item.acBonus) parts.push(`AC +${item.acBonus}`);
  if (item.elvenChain) parts.push('基礎 AC 14+敏(上限+2)');
  if (item.bracersOfDefense) parts.push(`無甲無盾 AC +${item.bracersOfDefense}`);
  if (item.saveBonus) parts.push(`全豁免 +${item.saveBonus}`);
  if (item.critImmune) parts.push('重擊轉普通命中');
  if (item.displacement) parts.push('敵方攻擊劣勢');
  if (item.rangedWeaponResist) parts.push('遠程武器抗性');
  if (item.magicMissileImmune) parts.push('免疫魔法飛彈');
  if (item.poisonImmune) parts.push('免疫毒素/中毒');
  if (item.initiativeAdvantage) parts.push('先攻優勢');
  if (item.initiativeBonus) parts.push(`先攻 +${item.initiativeBonus}`);
  if (item.moveBonus) parts.push(`移動 +${item.moveBonus}格`);
  if (item.minMoveSpeed) parts.push(`速度至少 ${item.minMoveSpeed} 格`);
  if (item.spellAtkBonus && item.spellDcBonus && item.spellAtkBonus === item.spellDcBonus) {
    parts.push(`法術攻擊／DC +${item.spellDcBonus}`);
  } else {
    if (item.spellAtkBonus) parts.push(`法術攻擊 +${item.spellAtkBonus}`);
    if (item.spellDcBonus) parts.push(`法術 DC +${item.spellDcBonus}`);
  }
  if (item.ignoreHalfCoverSpell) parts.push('無視半掩體');
  if (item.setAbility) {
    const label = { str: '力量', dex: '敏捷', con: '體質', int: '智力', wis: '感知', cha: '魅力' }[item.setAbility.stat] || item.setAbility.stat;
    parts.push(`${label}升至 ${item.setAbility.score}`);
  }
  if (item.resistElement) parts.push(`${item.resistElement}抗性`);
  else if (Array.isArray(item.damageResistances) && item.damageResistances.length) {
    parts.push(`${item.damageResistances.join('/')}抗性`);
  }
  if (typeof item.maxCharges === 'number') {
    const cur = item.charges ?? item.maxCharges;
    const tag = item.nonRechargeable ? '消耗品不可充能' : item.rechargeRule === 'plus_1_on_long_rest' ? '長休+1發' : '長休充能';
    parts.push(`充能 ${cur}/${item.maxCharges} (${tag})`);
  }
  if (item.attunement) parts.push('需同調');
  if (item.casterOnly) parts.push('限施法者');
  return parts.join(' · ') || '魔法裝備';
}
