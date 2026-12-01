import { HERO_TEMPLATES } from './heroes.js';

const subclass = (id, name, feature) => ({ id, name, feature });

export const CLASS_SUBCLASSES = {
  barbarian: [
    subclass('berserker', '狂戰士道途', '狂暴時可用附贈動作狂亂攻擊；狂暴後承受力竭。'),
    subclass('totem_warrior', '圖騰戰士道途', '選擇動物圖騰並獲得相應靈性能力。')
  ],
  bard: [
    subclass('lore', '逸聞學院', '獲得額外技能熟練，並可用反制之語削弱敵人。'),
    subclass('valor', '勇氣學院', '獲得軍事訓練，並可用戰鬥激勵強化攻防。')
  ],
  cleric: [
    subclass('knowledge', '知識領域', '精通知識技能，並可讀取思想與短暫支配技能。'),
    subclass('life', '生命領域', '重甲熟練；治療法術額外恢復 2 + 法術環級 HP。'),
    subclass('light', '光明領域', '獲得光明領域法術，並可用守禦之光干擾攻擊。'),
    subclass('nature', '自然領域', '重甲熟練並習得自然能力。'),
    subclass('tempest', '風暴領域', '重甲與軍用武器熟練；可反擊近身攻擊者。'),
    subclass('trickery', '詭術領域', '獲得詭術領域法術及欺瞞、隱匿支援。'),
    subclass('war', '戰爭領域', '重甲與軍用武器熟練；可用附贈動作追加武器攻擊。')
  ],
  druid: [
    subclass('land', '大地結社', '選擇地形；獲得額外結社法術及自然回復。'),
    subclass('moon', '月亮結社', '強化荒野形態，並可用附贈動作變形。')
  ],
  fighter: [
    subclass('champion', '勇士', '武器攻擊擲出 19 或 20 時造成重擊。'),
    subclass('battle_master', '戰鬥大師', '使用戰技與卓越骰改變攻擊結果。'),
    subclass('eldritch_knight', '魔武士', '習得防護、塑能學派法術並以武器結合魔法。')
  ],
  monk: [
    subclass('open_hand', '開掌宗', '疾風連擊可推倒、推開或阻止敵人反應。'),
    subclass('shadow', '暗影宗', '習得暗影法術，並可在昏暗處瞬移。'),
    subclass('four_elements', '四元素宗', '以氣點施展元素秘法。')
  ],
  paladin: [
    subclass('devotion', '奉獻誓言', '神聖武器可強化武器命中；獲得奉獻誓言法術。'),
    subclass('ancients', '古賢誓言', '可用自然之怒束縛敵人，並獲得古賢誓言法術。'),
    subclass('vengeance', '復仇誓言', '可宣誓復仇以取得對目標的戰鬥優勢。')
  ],
  ranger: [
    subclass('hunter', '獵人', '選擇獵手優勢；巨像殺手可傷害已受傷目標。'),
    subclass('beast_master', '馭獸使', '與野獸夥伴並肩作戰。')
  ],
  rogue: [
    subclass('thief', '盜賊', '熟練使用巧手與攀爬，並可快速使用物件。'),
    subclass('assassin', '刺客', '對尚未行動的敵人取得優勢，並可偷襲受驚目標。'),
    subclass('arcane_trickster', '秘法騙術師', '習得幻術、惑控法術並以魔法戲弄敵人。')
  ],
  sorcerer: [
    subclass('draconic', '龍脈血統', '獲得龍族韌性、額外生命及龍語。'),
    subclass('wild_magic', '狂野魔法', '施法可能引發狂野魔法浪潮，並可操控命運。')
  ],
  warlock: [
    subclass('archfey', '妖精宗主', '可魅惑或驚懼附近生物，並獲得妖精宗主法術。'),
    subclass('fiend', '邪魔宗主', '擊殺敵人時獲得暫時生命，並獲得邪魔宗主法術。'),
    subclass('great_old_one', '大遠古者宗主', '可心靈感應，並獲得大遠古者宗主法術。')
  ],
  wizard: [
    subclass('abjuration', '防護學派', '以奧術守禦吸收傷害。'),
    subclass('conjuration', '咒法學派', '強化咒法，並可短距離傳送。'),
    subclass('divination', '預言學派', '預兆骰可替換攻擊、豁免或檢定結果。'),
    subclass('enchantment', '惑控學派', '以催眠凝視魅惑生物。'),
    subclass('evocation', '塑能學派', '熟練塑能法術並保護範圍內的盟友。'),
    subclass('illusion', '幻術學派', '強化幻術，並可改變幻象的一部分。'),
    subclass('necromancy', '死靈學派', '擊殺生物時汲取生命力。'),
    subclass('transmutation', '變化學派', '製作變化之石並取得對應增益。')
  ]
};

export const DEFAULT_SUBCLASSES = {
  barbarian: 'berserker',
  bard: 'lore',
  cleric: 'life',
  druid: 'moon',
  fighter: 'champion',
  monk: 'open_hand',
  paladin: 'devotion',
  ranger: 'hunter',
  rogue: 'assassin',
  sorcerer: 'draconic',
  warlock: 'fiend',
  wizard: 'evocation'
};

const WIZARD_CANTRIPS = [
  {
    id: 'w_blade_ward', name: '劍刃防護 (Blade Ward)', icon: 'fa-shield',
    isCantrip: true, isSpell: true, spellSchool: 'abjuration',
    type: 'buff', range: 0, targetSelfOnly: true, durationText: '持續至下回合結束',
    applyStatus: { id: 'blade_ward', name: '劍刃防護', duration: 1, physResist: true },
    desc: '【防護戲法 · 動作】直到你下回合結束前，對揮砍、穿刺與鈍擊傷害具有抗性。'
  },
  {
    id: 'w_dancing_lights', name: '舞光術 (Dancing Lights)', icon: 'fa-wand-magic-sparkles',
    isCantrip: true, isSpell: true, spellSchool: 'evocation',
    type: 'buff', range: 24, targetSelfOnly: true, concentration: true, durationText: '專注，最長 1 分鐘',
    applyStatus: { id: 'dancing_lights', name: '舞光術', duration: 10 },
    desc: '【塑能戲法 · 射程 120 呎 · 專注】創造最多四個光源；棋戰中作為照明效果。'
  },
  {
    id: 'w_fire_bolt', name: '火焰箭 (Fire Bolt)', icon: 'fa-fire',
    isCantrip: true, isSpell: true, isRangedSpell: true, isSpellAttack: true,
    spellSchool: 'evocation', type: 'attack', range: 24, atkMod: 0,
    diceCount: 1, diceSides: 10, dmgType: '火焰', durationText: '即時',
    desc: '【塑能戲法 · 射程 120 呎】遠程法術攻擊，命中造成 1d10 火焰傷害。'
  },
  {
    id: 'w_light', name: '光亮術 (Light)', icon: 'fa-lightbulb',
    isCantrip: true, isSpell: true, spellSchool: 'evocation',
    type: 'buff', range: 1, targetSelfOrAlly: true, durationText: '1 小時',
    applyStatus: { id: 'light', name: '光亮術', duration: 99 },
    desc: '【塑能戲法 · 觸碰】使一個物件發出明亮光線；棋戰中作為照明效果。'
  },
  {
    id: 'w_ray_of_frost', name: '寒霜射線 (Ray of Frost)', icon: 'fa-snowflake',
    isCantrip: true, isSpell: true, isRangedSpell: true, isSpellAttack: true,
    spellSchool: 'evocation', type: 'attack', range: 12, atkMod: 0,
    diceCount: 1, diceSides: 8, dmgType: '冷凍',
    applyStatusOnHit: { id: 'ray_of_frost', name: '寒霜遲滯', duration: 1, movePenalty: 2 },
    desc: '【塑能戲法 · 射程 60 呎】遠程法術攻擊，命中造成 1d8 冷凍傷害，並使目標速度降低 10 呎至你下回合開始。'
  },
  {
    id: 'w_shocking_grasp', name: '電爪 (Shocking Grasp)', icon: 'fa-bolt',
    isCantrip: true, isSpell: true, isSpellAttack: true, spellSchool: 'evocation',
    type: 'attack', range: 1, atkMod: 0, diceCount: 1, diceSides: 8, dmgType: '閃電',
    applyStatusOnHit: { id: 'shocking_grasp', name: '失去反應', duration: 1 },
    desc: '【塑能戲法 · 觸碰】近戰法術攻擊，命中造成 1d8 閃電傷害，目標直到其下回合開始前不能使用反應。'
  }
];

const ADDITIONAL_WIZARD_SPELLS = [
  {
    id: 'w_chromatic_orb', name: '繁彩球 (Chromatic Orb)', icon: 'fa-circle',
    spellLevel: 1, isSpell: true, isSpellAttack: true, isRangedSpell: true, spellSchool: 'evocation',
    type: 'attack', range: 18, atkMod: 0, diceCount: 3, diceSides: 8, dmgType: '酸蝕',
    damageChoices: ['酸蝕', '冷凍', '火焰', '閃電', '雷鳴'],
    desc: '【1 環塑能 · 射程 90 呎】遠程法術攻擊，命中造成 3d8 可選類型的傷害。'
  },
  {
    id: 'w_shield', name: '護盾術 (Shield)', icon: 'fa-shield-halved',
    spellLevel: 1, isSpell: true, spellSchool: 'abjuration',
    type: 'buff', range: 0, targetSelfOnly: true, isReaction: true, durationText: '持續至下回合開始',
    applyStatus: { id: 'shield_spell', name: '護盾術', duration: 1, acBonus: 5 },
    desc: '【1 環防護 · 反應】受到攻擊命中或魔法飛彈指定時施放；AC +5 至你下回合開始，並免疫魔法飛彈。'
  },
  {
    id: 'w_witch_bolt', name: '巫術箭 (Witch Bolt)', icon: 'fa-bolt',
    spellLevel: 1, isSpell: true, isSpellAttack: true, isRangedSpell: true, spellSchool: 'evocation',
    type: 'attack', range: 6, atkMod: 0, diceCount: 1, diceSides: 12, dmgType: '閃電',
    concentration: true, durationText: '專注，最長 1 分鐘',
    desc: '【1 環塑能 · 射程 30 呎 · 專注】遠程法術攻擊，命中造成 1d12 閃電傷害。'
  },
  {
    id: 'w_arcane_lock', name: '秘法鎖 (Arcane Lock)', icon: 'fa-lock',
    spellLevel: 2, minLevel: 7, isSpell: true, spellSchool: 'abjuration',
    type: 'buff', range: 1, targetSelfOnly: true, durationText: '直到解除',
    applyStatus: { id: 'arcane_lock', name: '秘法鎖', duration: 99 },
    desc: '【2 環防護 · 觸碰】以魔法封鎖門窗；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_continual_flame', name: '不滅明焰 (Continual Flame)', icon: 'fa-fire',
    spellLevel: 2, minLevel: 7, isSpell: true, spellSchool: 'evocation',
    type: 'buff', range: 1, targetSelfOnly: true, durationText: '直到解除',
    applyStatus: { id: 'continual_flame', name: '不滅明焰', duration: 99 },
    desc: '【2 環塑能 · 觸碰】創造不會熄滅的魔法火焰；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_darkness', name: '黑暗術 (Darkness)', icon: 'fa-moon',
    spellLevel: 2, minLevel: 7, isSpell: true, spellSchool: 'evocation', concentration: true,
    type: 'aoe_save', range: 12, aoeShape: 'radius15', saveStat: 'con', saveDc: 13,
    diceCount: 0, durationText: '專注，最長 10 分鐘',
    desc: '【2 環塑能 · 射程 60 呎 · 專注】創造魔法黑暗區域；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_gust_of_wind', name: '強風術 (Gust of Wind)', icon: 'fa-wind',
    spellLevel: 2, minLevel: 7, isSpell: true, spellSchool: 'evocation', concentration: true,
    type: 'aoe_save', range: 6, aoeShape: 'line60', saveStat: 'str', saveDc: 13,
    diceCount: 0, durationText: '專注，最長 1 分鐘',
    desc: '【2 環塑能 · 自身發出 60 呎長線 · 專注】強風迫使生物進行力量豁免；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_melf_acid_arrow', name: '梅夫酸液箭 (Melf’s Acid Arrow)', icon: 'fa-vial',
    spellLevel: 2, minLevel: 7, isSpell: true, isSpellAttack: true, isRangedSpell: true, spellSchool: 'evocation',
    type: 'attack', range: 18, atkMod: 0, diceCount: 4, diceSides: 4, dmgType: '酸蝕',
    desc: '【2 環塑能 · 射程 90 呎】遠程法術攻擊；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_scorching_ray', name: '灼熱射線 (Scorching Ray)', icon: 'fa-sun',
    spellLevel: 2, minLevel: 7, isSpell: true, isSpellAttack: true, isRangedSpell: true, spellSchool: 'evocation',
    type: 'attack', range: 24, atkMod: 0, rays: 3, diceCount: 2, diceSides: 6, dmgType: '火焰',
    desc: '【2 環塑能 · 射程 120 呎】發射三道射線；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_shatter', name: '粉碎音波 (Shatter)', icon: 'fa-burst',
    spellLevel: 2, minLevel: 7, isSpell: true, spellSchool: 'evocation',
    type: 'aoe_save', range: 12, aoeShape: 'radius10', saveStat: 'con', saveDc: 13,
    halfOnSave: true, diceCount: 3, diceSides: 8, dmgType: '雷鳴',
    desc: '【2 環塑能 · 射程 60 呎 · 10 呎半徑】體質豁免失敗受 3d8 雷鳴傷害，成功減半；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_charm_person',
    name: '魅惑人類 (Charm Person)',
    icon: 'fa-heart',
    spellLevel: 1,
    isSpell: true,
    spellSchool: 'enchantment',
    type: 'save_status',
    range: 12,
    saveStat: 'wis',
    saveDc: 13,
    targetCreatureType: 'humanoid',
    durationText: '持續至戰鬥結束',
    applyStatus: {
      id: 'charmed',
      name: '魅惑人類',
      duration: 99,
      charmed: true
    },
    desc: '【1 環惑控 · 射程 30 呎 · 人形生物】目標進行感知豁免；失敗時被你魅惑，戰鬥中不會以你為攻擊目標。'
  },
  {
    id: 'w_tashas_laughter',
    name: '塔莎狂笑術 (Tasha\'s Hideous Laughter)',
    icon: 'fa-face-laugh-squint',
    spellLevel: 1,
    isSpell: true,
    spellSchool: 'enchantment',
    concentration: true,
    type: 'save_status',
    range: 12,
    saveStat: 'wis',
    saveDc: 13,
    durationText: '專注，目標回合結束時重複豁免',
    applyStatus: {
      id: 'tashas_laughter',
      name: '塔莎狂笑術：倒地失能',
      duration: 99,
      incapacitated: true,
      rooted: true,
      meleeAdvantage: true,
      rangedAttackDisadvantage: true,
      repeatSave: 'wis',
      saveOnDamage: true
    },
    desc: '【1 環惑控 · 射程 60 呎 · 專注】目標進行感知豁免；失敗時倒地並陷入失能。目標在每回合結束及受傷時可重複豁免。'
  }
];

const FIGHTER_CORE_FEATURE_IDS = new Set(['f_surge', 'f_second_wind']);

const FIGHTER_FIGHTING_STYLES = [
  {
    id: 'f_archery_style', name: '戰鬥風格：射箭', icon: 'fa-bullseye',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'archery',
    desc: '使用遠程武器攻擊時，攻擊檢定 +2。'
  },
  {
    id: 'f_defense_style', name: '戰鬥風格：防禦', icon: 'fa-shield-halved',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'defense',
    desc: '穿著護甲時，AC +1。'
  },
  {
    id: 'f_dueling_style', name: '戰鬥風格：決鬥', icon: 'fa-sword',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'dueling',
    desc: '單手持用近戰武器且未持用其他武器時，傷害 +2。'
  },
  {
    id: 'f_great_weapon_style', name: '戰鬥風格：巨武器戰鬥', icon: 'fa-khanda',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'great_weapon',
    desc: '雙手持用近戰武器造成傷害時，武器傷害骰擲出 1 或 2 可重擲一次。'
  },
  {
    id: 'f_protection_style', name: '戰鬥風格：防護', icon: 'fa-shield',
    type: 'passive', isReaction: true, fighterChoiceGroup: 'fightingStyle', fighterStyle: 'protection',
    desc: '持盾且相鄰盟友遭攻擊時，可用反應令該次攻擊具有劣勢。'
  },
  {
    id: 'f_two_weapon_style', name: '戰鬥風格：雙武器戰鬥', icon: 'fa-khanda',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'two_weapon',
    desc: '雙武器戰鬥時，可將你的屬性調整值加入副手武器傷害。'
  }
];

const RANGER_FIGHTING_STYLES = [
  {
    id: 'r_archery_style', name: '戰鬥風格：射箭', icon: 'fa-bullseye',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'archery',
    desc: '使用遠程武器攻擊時，攻擊檢定 +2。'
  },
  {
    id: 'r_defense_style', name: '戰鬥風格：防禦', icon: 'fa-shield-halved',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'defense',
    desc: '穿著護甲時，AC +1。'
  },
  {
    id: 'r_dueling_style', name: '戰鬥風格：決鬥', icon: 'fa-sword',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'dueling',
    desc: '單手持用近戰武器且未持用其他武器時，傷害 +2。'
  },
  {
    id: 'r_two_weapon_style', name: '戰鬥風格：雙武器戰鬥', icon: 'fa-khanda',
    type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'two_weapon',
    desc: '雙武器戰鬥時，可將你的屬性調整值加入副手武器傷害。'
  }
];

const BATTLE_MASTER_MANEUVERS = [
  {
    id: 'f_maneuver_precision', name: '戰技：精準攻擊', icon: 'fa-crosshairs',
    type: 'attack', maneuverAttackBonusDie: true,
    desc: '攻擊檢定可加入一顆卓越骰。'
  },
  {
    id: 'f_maneuver_trip', name: '戰技：絆摔攻擊', icon: 'fa-person-falling',
    type: 'attack_save', saveStat: 'str',
    applyStatus: { id: 'prone', name: '倒地', duration: 1, meleeAdvantage: true, rangedAttackDisadvantage: true },
    desc: '命中後額外造成一顆卓越骰傷害；目標力量豁免失敗則倒地。'
  },
  {
    id: 'f_maneuver_push', name: '戰技：推撞攻擊', icon: 'fa-hand',
    type: 'attack_save', saveStat: 'str', pushDistance: 4,
    desc: '命中後額外造成一顆卓越骰傷害；目標力量豁免失敗則被推離。'
  },
  {
    id: 'f_maneuver_menacing', name: '戰技：威嚇攻擊', icon: 'fa-face-angry',
    type: 'attack_save', saveStat: 'wis',
    applyStatus: { id: 'frightened', name: '恐懼', duration: 1, attackDisadvantage: true },
    desc: '命中後額外造成一顆卓越骰傷害；目標感知豁免失敗則陷入恐懼。'
  },
  {
    id: 'f_maneuver_disarming', name: '戰技：解除武裝攻擊', icon: 'fa-hand',
    type: 'attack_save', saveStat: 'str',
    applyStatus: { id: 'disarmed', name: '解除武裝', duration: 1 },
    desc: '命中後額外造成一顆卓越骰傷害；目標力量豁免失敗則掉落手持物。'
  },
  {
    id: 'f_maneuver_goading', name: '戰技：挑釁攻擊', icon: 'fa-bullhorn',
    type: 'attack_save', saveStat: 'wis',
    applyStatus: { id: 'goaded', name: '受挑釁', duration: 1, attackDisadvantage: true },
    desc: '命中後額外造成一顆卓越骰傷害；目標感知豁免失敗則攻擊其他目標時具有劣勢。'
  },
  {
    id: 'f_maneuver_distracting', name: '戰技：分心攻擊', icon: 'fa-eye-slash',
    type: 'attack', applyStatusOnHit: { id: 'distracted', name: '分心', duration: 1, nextAttackAdvantage: true },
    desc: '命中後額外造成一顆卓越骰傷害；下一名盟友攻擊該目標時具有優勢。'
  },
  {
    id: 'f_maneuver_lunging', name: '戰技：突刺攻擊', icon: 'fa-arrow-right',
    type: 'attack', maneuverRangeBonus: 1,
    desc: '近戰攻擊觸及增加 5 呎，命中後額外造成一顆卓越骰傷害。'
  },
  {
    id: 'f_maneuver_feinting', name: '戰技：佯攻', icon: 'fa-mask',
    type: 'attack', maneuverAdvantage: true,
    desc: '攻擊檢定具有優勢，命中後額外造成一顆卓越骰傷害。'
  },
  {
    id: 'f_maneuver_riposte', name: '戰技：反擊', icon: 'fa-reply',
    type: 'passive', isReaction: true, maneuverReaction: true,
    desc: '敵人近戰攻擊未命中你時，可用反應反擊並額外造成一顆卓越骰傷害。'
  },
  {
    id: 'f_maneuver_parry', name: '戰技：招架', icon: 'fa-shield',
    type: 'passive', isReaction: true, maneuverReaction: true,
    desc: '受到近戰傷害時，可用反應消耗卓越骰並減少傷害。'
  },
  {
    id: 'f_maneuver_evasive', name: '戰技：閃避步法', icon: 'fa-person-running',
    type: 'evasive_footwork', isFreeAction: true, maneuverMovement: true,
    desc: '移動時消耗卓越骰，將擲骰結果加到 AC，直到該次移動結束。'
  },
  {
    id: 'f_maneuver_sweeping', name: '戰技：橫掃攻擊', icon: 'fa-arrows-left-right',
    type: 'attack', maneuverSweep: true,
    desc: '近戰武器命中後，消耗卓越骰；原攻擊檢定若能命中原目標 5 呎內、且在你觸及範圍內的另一名敵人，該敵人受到等同卓越骰結果的傷害。'
  },
  {
    id: 'f_maneuver_rally', name: '戰技：振奮', icon: 'fa-heart',
    type: 'rally', isBonusAction: true, range: 6, diceCount: 1, diceSides: 8,
    desc: '附贈動作消耗卓越骰，令一名盟友獲得卓越骰 + 戰士魅力調整值的臨時生命值。'
  },
  {
    id: 'f_maneuver_maneuvering', name: '戰技：機動攻擊', icon: 'fa-person-walking-arrow-right',
    type: 'attack', maneuverAllyMove: true,
    desc: '武器命中後額外造成一顆卓越骰傷害；選擇一名可反應的盟友，讓其消耗反應移動最多半速，且不會受到被攻擊目標的借機攻擊。'
  },
  {
    id: 'f_maneuver_commanders', name: '戰技：指揮官突擊', icon: 'fa-people-group',
    type: 'commander_strike', maneuverAllyAttack: true, isBonusAction: true,
    requiresActionAndBonusAction: true, range: 6,
    desc: '放棄一次攻擊並消耗附贈動作，讓盟友以反應攻擊並追加卓越骰傷害。'
  }
].map(skill => ({
  ...skill,
  fighterChoiceGroup: 'battleMasterManeuver',
  isBattleMasterManeuver: true,
  costType: 'superiority',
  diceCost: 1,
  superiorityDie: true,
  diceCount: skill.diceCount || 1,
  diceSides: skill.diceSides || 8
}));

export function getSubclassOptions(classId) {
  return CLASS_SUBCLASSES[classId] || [];
}

export function getSubclass(classId, subclassId) {
  return getSubclassOptions(classId).find(option => option.id === subclassId) || null;
}

export function getDefaultSubclassId(classId) {
  return DEFAULT_SUBCLASSES[classId] || null;
}

export function getDefaultFightingStyleId(classId) {
  if (classId === 'fighter') return 'f_defense_style';
  if (classId === 'ranger') return 'r_archery_style';
  return null;
}

export function isSpellSkill(skill) {
  return Number.isInteger(skill?.spellLevel) && skill.spellLevel > 0;
}

export function isCantripSkill(skill) {
  return Boolean(skill?.isCantrip);
}

export function getSpellcastingAbility(classId, subclassId = null) {
  const abilities = {
    wizard: 'int',
    cleric: 'wis',
    warlock: 'cha',
    bard: 'cha',
    ranger: 'wis',
    druid: 'wis',
    paladin: 'cha',
    sorcerer: 'cha'
  };
  if (abilities[classId]) return abilities[classId];
  if ((classId === 'fighter' && subclassId === 'eldritch_knight') ||
    (classId === 'rogue' && subclassId === 'arcane_trickster')) return 'int';
  return null;
}

export function getClassSkillOptions(classId, subclassId, classSkills = [], additionalSkills = []) {
  const hasWizardSpellcasting =
    (classId === 'fighter' && subclassId === 'eldritch_knight') ||
    (classId === 'rogue' && subclassId === 'arcane_trickster');
  const options = [...classSkills, ...additionalSkills]
    .filter(skill => !skill.subclassSpellAccess || hasWizardSpellcasting)
    .filter(skill => {
      if (skill.id === 'b_frenzy_strike') return subclassId === 'berserker';
      if (['dr_wild_shape', 'dr_wolf_bite'].includes(skill.id)) return subclassId === 'moon';
      if (skill.id === 'pl_sacred_weapon') return subclassId === 'devotion';
      return true;
    });
  if (classId === 'fighter') {
    options.push(
      ...FIGHTER_FIGHTING_STYLES,
      ...(subclassId === 'battle_master' ? BATTLE_MASTER_MANEUVERS : [])
    );
  } else if (classId === 'ranger') {
    options.push(...RANGER_FIGHTING_STYLES);
  }
  if (classId === 'wizard' || hasWizardSpellcasting) {
    const wizard = HERO_TEMPLATES.find(hero => hero.id === 'wizard');
    if (hasWizardSpellcasting) {
      options.push(...WIZARD_CANTRIPS.map(skill => ({ ...skill, subclassSpellAccess: true })));
      if (wizard?.basicAttack) {
        options.push({
          ...wizard.basicAttack,
          id: 'w_fire_bolt',
          spellLevel: 0,
          isCantrip: true,
          isSpell: true,
          isRangedSpell: true,
          isSpellAttack: true,
          spellSchool: 'evocation',
          subclassSpellAccess: true
        });
      }
      options.push(...(wizard?.skills || []).filter(skill => skill.spellLevel === 1)
        .map(skill => ({ ...skill, subclassSpellAccess: true })));
    }
    options.push(...ADDITIONAL_WIZARD_SPELLS.map(skill => ({
      ...skill,
      subclassSpellAccess: classId !== 'wizard'
    })));
  }
  const uniqueOptions = [...new Map(options.map(skill => [
    skill.id,
    classId === 'fighter' && FIGHTER_CORE_FEATURE_IDS.has(skill.id)
      ? { ...skill, isCoreFeature: true }
      : skill
  ])).values()];
  return uniqueOptions.filter(skill => !(
    classId === 'fighter' &&
    subclassId === 'eldritch_knight' &&
    skill.spellLevel > 1
  ));
}

export function getFighterSelectionValidation(classId, subclassId, selectedSkillIds) {
  if (!['fighter', 'ranger'].includes(classId)) return '';
  const options = getClassSkillOptions(classId, subclassId);
  const styles = options.filter(skill => skill.fighterChoiceGroup === 'fightingStyle');
  const selectedStyles = selectedSkillIds.filter(id => styles.some(skill => skill.id === id));
  if (selectedStyles.length !== 1) return `${classId === 'fighter' ? '戰士' : '遊俠'}必須選擇一項戰鬥風格。`;
  if (subclassId === 'battle_master') {
    const maneuvers = options.filter(skill => skill.fighterChoiceGroup === 'battleMasterManeuver');
    const selectedManeuvers = selectedSkillIds.filter(id => maneuvers.some(skill => skill.id === id));
    if (selectedManeuvers.length !== 3) return '戰鬥大師必須選擇三項戰技。';
  }
  return '';
}

export function getSubclassResourcePool(classId, subclassId) {
  if (classId === 'fighter' && subclassId === 'battle_master') {
    return { name: '卓越骰', current: 4, max: 4, diceSides: 8 };
  }
  return null;
}

export function getSpellSelectionLimit(classId, stats = {}, level = 3, subclassId = null) {
  if (classId === 'bard') return level <= 3 ? 6 : level === 4 ? 7 : 8;
  if (classId === 'sorcerer') return level <= 3 ? 4 : level === 4 ? 5 : 6;
  if (classId === 'warlock') return level <= 3 ? 4 : level === 4 ? 5 : 6;
  if (classId === 'ranger') return level <= 3 ? 3 : 4;
  if (classId === 'fighter' && subclassId === 'eldritch_knight') return level <= 3 ? 3 : 4;
  if (classId === 'rogue' && subclassId === 'arcane_trickster') return level <= 3 ? 3 : 4;
  if (classId === 'wizard') return Math.max(1, level + (stats.int || 0));
  if (classId === 'cleric' || classId === 'druid') return Math.max(1, level + (stats.wis || 0));
  if (classId === 'paladin') return Math.max(1, Math.floor(level / 2) + (stats.cha || 0));
  return 0;
}

export function getSubclassSpellSlots(classId, subclassId, level = 3) {
  if ((classId === 'fighter' && subclassId === 'eldritch_knight') ||
    (classId === 'rogue' && subclassId === 'arcane_trickster')) {
    return { 1: level <= 3 ? 2 : 3 };
  }
  return null;
}

export function getSubclassSpellValidation(classId, subclassId, spellSkills, spellLimit) {
  const cantrips = spellSkills.filter(isCantripSkill);
  const leveledSpells = spellSkills.filter(isSpellSkill);
  if (classId === 'fighter' && subclassId === 'eldritch_knight') {
    const unavailableSpell = spellSkills.find(skill => skill.minLevel > 3);
    if (unavailableSpell) return `《${unavailableSpell.name}》須達 Lv.${unavailableSpell.minLevel} 才能選擇。`;
    if (cantrips.length > 2) return '魔武士 Lv.3 最多選擇兩個戲法。';
    if (leveledSpells.length > spellLimit) {
      return `魔武士最多選擇 ${spellLimit} 個環階法術。`;
    }
  } else if (leveledSpells.length > spellLimit) {
    return `此職業最多選擇 ${spellLimit} 個已知／準備法術。`;
  }
  const requiredSchools = classId === 'fighter' && subclassId === 'eldritch_knight'
    ? new Set(['abjuration', 'evocation'])
    : classId === 'rogue' && subclassId === 'arcane_trickster'
      ? new Set(['illusion', 'enchantment'])
      : null;
  if (requiredSchools && leveledSpells.length >= spellLimit) {
    const compliantCount = leveledSpells.filter(skill => requiredSchools.has(skill.spellSchool)).length;
    if (compliantCount < 2) {
      const schoolNames = classId === 'fighter' ? '防護或塑能' : '幻術或惑控';
      return `此子職業的法術中至少兩個須屬於${schoolNames}學派。`;
    }
  }
  return '';
}
