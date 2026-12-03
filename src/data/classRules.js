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
    subclass('abjuration', '防護學派', '2級：防護專精（抄錄防護法術金幣時間減半）；奧術守護（每長休一次，施放1環或更高防護法術時獲得 2×法師等級＋INT 臨時生命護盾；之後施放1環以上防護法術可恢復 2×環級 護盾值）。'),
    subclass('conjuration', '咒法學派', '2級：咒法專精（抄錄咒法法術金幣時間減半）；微型召喚（主要動作在 10 呎內召喚中型障礙物，阻擋移動並提供半掩體）。'),
    subclass('enchantment', '惑控學派', '2級：惑控專精（抄錄惑控法術金幣時間減半）；催眠凝視（專有技能，非消耗法術：5呎內主要動作，WIS豁免失敗則魅惑、失能、速度為0）。'),
    subclass('evocation', '塑能學派', '2級：塑能專精（抄錄塑能法術金幣時間減半）；塑形法術（塑能法術中選擇 1＋法術環級 名生物自動豁免成功且不受傷害）。'),
    subclass('necromancy', '死靈學派', '2級：死靈專精（抄錄死靈法術金幣時間減半）；收割生命（以1環或更高法術擊殺生物時，每回合一次恢復 2×法術環級 HP，死靈學派法術則為 3×）。'),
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
    id: 'w_fire_bolt', name: '火焰箭 (Fire Bolt)', icon: 'fa-fire',
    isCantrip: true, isSpell: true, isRangedSpell: true, isSpellAttack: true,
    spellSchool: 'evocation', type: 'attack', range: 24, atkMod: 0,
    diceCount: 1, diceSides: 10, dmgType: '火焰', durationText: '即時',
    desc: '【塑能戲法 · 射程 120 呎】遠程法術攻擊，命中造成 1d10 火焰傷害。'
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
  },
  {
    id: 'w_acid_splash', name: '酸液飛濺 (Acid Splash)', icon: 'fa-flask',
    isCantrip: true, isSpell: true, spellSchool: 'conjuration',
    type: 'aoe_save', range: 12, aoeShape: 'radius5', saveStat: 'dex', saveDc: 13,
    diceCount: 1, diceSides: 6, dmgType: '酸蝕',
    desc: '【咒法戲法 · 射程 60 呎】目標及其 5 呎內另一生物進行敏捷豁免，失敗受 1d6 酸蝕傷害。'
  },
  {
    id: 'w_chill_touch', name: '冷觸術 (Chill Touch)', icon: 'fa-hand-sparkles',
    isCantrip: true, isSpell: true, isRangedSpell: true, isSpellAttack: true,
    spellSchool: 'necromancy', type: 'attack', range: 24, atkMod: 0,
    diceCount: 1, diceSides: 8, dmgType: '死靈',
    applyStatusOnHit: { id: 'chill_touch', name: '無法恢復生命值', duration: 1, noHealing: true },
    desc: '【死靈戲法 · 射程 120 呎】遠程法術攻擊，命中造成 1d8 死靈傷害；目標直到你下回合開始前不能恢復生命值。'
  },
  {
    id: 'w_poison_spray', name: '毒氣噴濺 (Poison Spray)', icon: 'fa-skull',
    isCantrip: true, isSpell: true, spellSchool: 'conjuration',
    type: 'save_dmg', range: 2, saveStat: 'con', saveDc: 13,
    diceCount: 1, diceSides: 12, dmgType: '毒素',
    desc: '【咒法戲法 · 射程 10 呎】目標進行體質豁免，失敗受 1d12 毒素傷害。'
  },
  {
    id: 'w_true_strike', name: '克敵先機 (True Strike)', icon: 'fa-eye',
    isCantrip: true, isSpell: true, spellSchool: 'divination',
    type: 'buff', range: 0, targetSelfOnly: true, concentration: true,
    applyStatus: { id: 'true_strike', name: '克敵先機', duration: 2, nextAttackAdvantage: true },
    desc: '【預言戲法 · 動作 · 專注】棋戰簡化效果：下一次攻擊檢定具有優勢。'
  },
  {
    id: 'w_minor_illusion', name: '微型幻象 (Minor Illusion)', icon: 'fa-mask',
    isCantrip: true, isSpell: true, spellSchool: 'illusion',
    type: 'buff', range: 6, targetSelfOnly: false, durationText: '持續 1 分鐘',
    desc: '【幻術戲法 · 射程 30 呎 · 即時】創造一個聲音或影像的幻象；幻術學派 2 級「強化微型幻象」可同時創造聲音與影像。'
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
    id: 'w_darkness', name: '黑暗術 (Darkness)', icon: 'fa-moon',
    spellLevel: 2, minLevel: 7, isSpell: true, spellSchool: 'evocation',
    type: 'aoe_save', range: 12, aoeShape: 'radius15', saveStat: 'con', saveDc: 13,
    diceCount: 0, concentration: true, persistentZone: 'darkness', zoneDuration: 3,
    applyStatus: { id: 'darkness', name: '黑暗遮蔽', duration: 3, blinded: true },
    durationText: '專注，最長 10 分鐘',
    desc: '【2 環塑能 · 射程 60 呎 · 專注】創造魔法黑暗區域；魔武士須達 Lv.7 才能選擇。'
  },
  {
    id: 'w_gust_of_wind', name: '強風術 (Gust of Wind)', icon: 'fa-wind',
    spellLevel: 2, minLevel: 7, isSpell: true, spellSchool: 'evocation', concentration: true,
    type: 'aoe_save', range: 6, aoeShape: 'line60', saveStat: 'str', saveDc: 13,
    diceCount: 0, pushDistance: 2, durationText: '專注，最長 1 分鐘',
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
    type: 'multi_attack', range: 24, atkMod: 0, rays: 3, diceCount: 2, diceSides: 6, dmgType: '火焰',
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
    range: 6,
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
    range: 6,
    saveStat: 'wis',
    saveDc: 13,
    durationText: '專注，目標回合結束時重複豁免',
    applyStatus: {
      id: 'tashas_laughter',
      name: '塔莎狂笑術：倒地失能',
      duration: 99,
      incapacitated: true,
      rooted: true,
      prone: true,
      attackDisadvantage: true,
      repeatSave: 'wis',
      saveOnDamage: true
    },
    desc: '【1 環惑控 · 射程 60 呎 · 專注】目標進行感知豁免；失敗時倒地並陷入失能。目標在每回合結束及受傷時可重複豁免。'
  }
];

const WIZARD_SUBCLASS_FEATURES = [
  {
    id: 'w_minor_conjuration',
    name: '微型召喚 (Minor Conjuration)',
    icon: 'fa-cube',
    subclassId: 'conjuration',
    isCoreFeature: true,
    type: 'minor_conjuration',
    range: 2,
    durationText: '持續至再次召喚或受範圍傷害',
    desc: '【咒法學派 2 級專有技能 · 主要動作 · 射程 10 呎 (2 格) · 非法術】在 10 呎內可見的無人空地上召喚一個中型障礙物（阻擋移動並提供「半掩體 +2 AC」，不阻擋視線）；同時僅能存在 1 個，受範圍法術傷害或再次召喚時消散。'
  },
  {
    id: 'w_hypnotic_gaze',
    name: '催眠凝視 (Hypnotic Gaze)',
    icon: 'fa-eye',
    subclassId: 'enchantment',
    isCoreFeature: true,
    usesSpellSaveDc: true,
    type: 'save_status',
    range: 1,
    saveStat: 'wis',
    saveDc: 13,
    durationText: '至你下回合結束（可維持）',
    applyStatus: {
      id: 'hypnotic_gaze',
      name: '催眠凝視：魅惑失能',
      duration: 2,
      charmed: true,
      incapacitated: true,
      rooted: true,
      movePenalty: 99,
      endsOnDamage: true
    },
    desc: '【惑控學派 2 級專有技能 · 主要動作 · 非法術 · 觸及 5 呎】選擇一名可見生物進行感知豁免（DC = 8 + 熟練 + 智力）；失敗則被魅惑、陷入失能且速度為 0 至你下回合結束。後續回合可用主要動作繼續維持；若你移動離開 5 呎範圍或目標受傷則結束。長休後才能再次對同一生物使用。'
  }
];

const wizardSpell = spell => ({ isSpell: true, ...spell });

const WIZARD_PHB_SPELLS = [
  wizardSpell({
    id: 'w_color_spray', name: '色彩噴射 (Color Spray)', icon: 'fa-rainbow', spellLevel: 1,
    spellSchool: 'illusion', type: 'aoe_save', range: 3, aoeShape: 'cone15',
    saveStat: 'con', saveDc: 13, diceCount: 0,
    applyStatus: { id: 'color_spray', name: '目盲', duration: 1, blinded: true },
    desc: '【1 環幻術 · 自身發出 15 呎錐形】範圍內敵人進行體質豁免；失敗者目盲至你下回合開始。'
  }),
  wizardSpell({
    id: 'w_expeditious_retreat', name: '迅捷撤離 (Expeditious Retreat)', icon: 'fa-person-running',
    spellLevel: 1, isBonusAction: true, spellSchool: 'transmutation',
    type: 'buff', range: 0, targetSelfOnly: true, concentration: true,
    applyStatus: { id: 'expeditious_retreat', name: '迅捷撤離', duration: 10, moveBonus: 2 },
    desc: '【1 環變化 · 附贈動作 · 專注】棋戰中獲得額外移動，並可在後續回合以附贈動作疾走。'
  }),
  wizardSpell({
    id: 'w_false_life', name: '假生命 (False Life)', icon: 'fa-heart-pulse', spellLevel: 1,
    spellSchool: 'necromancy', type: 'buff', range: 0, targetSelfOnly: true,
    applyStatus: { id: 'false_life', name: '假生命', duration: 10, tempHp: 6 },
    desc: '【1 環死靈 · 自身】獲得 6 點暫時生命值（1d4+4 的平均值）。'
  }),
  wizardSpell({
    id: 'w_fog_cloud', name: '雲霧術 (Fog Cloud)', icon: 'fa-cloud', spellLevel: 1,
    spellSchool: 'conjuration', type: 'aoe_save', range: 24, aoeShape: 'radius20',
    saveStat: 'con', saveDc: 13, diceCount: 0, concentration: true,
    persistentZone: 'fog_cloud', zoneDuration: 10,
    applyStatus: { id: 'fog_cloud', name: '雲霧遮蔽', duration: 2, blinded: true },
    durationText: '專注，最長 1 小時',
    desc: '【1 環咒法 · 射程 120 呎 · 20 呎半徑 · 專注】棋戰中以目盲狀態代表區域內的濃霧遮蔽。'
  }),
  wizardSpell({
    id: 'w_grease', name: '油膩術 (Grease)', icon: 'fa-droplet', spellLevel: 1,
    spellSchool: 'conjuration', type: 'aoe_save', range: 12, aoeShape: 'cube10',
    saveStat: 'dex', saveDc: 13, diceCount: 0, persistentZone: 'entangle', zoneDuration: 2,
    applyStatus: { id: 'grease_prone', name: '倒地', duration: 1, prone: true, attackDisadvantage: true },
    desc: '【1 環咒法 · 射程 60 呎 · 10 呎正方形】敏捷豁免失敗者倒地；區域在戰鬥中視為困難地形。'
  }),
  wizardSpell({
    id: 'w_longstrider', name: '長跑者 (Longstrider)', icon: 'fa-person-walking', spellLevel: 1,
    spellSchool: 'transmutation', type: 'buff', range: 1, targetSelfOrAlly: true,
    applyStatus: { id: 'longstrider', name: '長跑者', duration: 10, moveBonus: 2 },
    desc: '【1 環變化 · 觸碰】目標速度增加 10 呎；棋戰中等同每回合增加 2 格移動。'
  }),
  wizardSpell({
    id: 'w_ray_of_sickness', name: '疾病射線 (Ray of Sickness)', icon: 'fa-biohazard',
    spellLevel: 1, spellSchool: 'necromancy', type: 'attack', range: 12, isRangedSpell: true,
    isSpellAttack: true, diceCount: 2, diceSides: 8, dmgType: '毒素',
    applyStatusOnHit: { id: 'poisoned', name: '中毒', duration: 1, attackDisadvantage: true },
    desc: '【1 環死靈 · 射程 60 呎】遠程法術攻擊命中造成 2d8 毒素傷害，並使目標中毒至你下回合開始。'
  }),
  wizardSpell({
    id: 'w_sleep', name: '睡眠術 (Sleep)', icon: 'fa-bed', spellLevel: 1,
    spellSchool: 'enchantment', type: 'aoe_save', range: 18, aoeShape: 'radius20',
    saveStat: 'wis', saveDc: 13, diceCount: 0,
    applyStatus: { id: 'sleep', name: '沉睡', duration: 2, unconscious: true, incapacitated: true, prone: true, rooted: true, endsOnDamage: true },
    desc: '【1 環惑控 · 射程 90 呎 · 20 呎半徑】棋戰簡化效果：範圍內敵人感知豁免失敗時沉睡 2 輪。'
  }),
  wizardSpell({
    id: 'w_blindness_deafness', name: '目盲／耳聾術 (Blindness/Deafness)', icon: 'fa-eye-slash',
    spellLevel: 2, spellSchool: 'necromancy', type: 'save_status', range: 6,
    saveStat: 'con', saveDc: 13, durationText: '目標回合結束時重複豁免',
    statusChoices: [
      { id: 'blinded', name: '目盲', duration: 10, blinded: true, repeatSave: 'con' },
      { id: 'deafened', name: '耳聾', duration: 10, deafened: true, repeatSave: 'con' }
    ],
    desc: '【2 環死靈 · 射程 30 呎】施法時選擇目盲或耳聾。目標進行體質豁免，失敗時受該狀態影響；每回合結束可重複豁免。'
  }),
  wizardSpell({
    id: 'w_blur', name: '模糊術 (Blur)', icon: 'fa-user-secret', spellLevel: 2,
    spellSchool: 'illusion', type: 'buff', range: 0, targetSelfOnly: true, concentration: true,
    applyStatus: { id: 'blur', name: '模糊身影', duration: 10, incomingDisadvantage: true },
    desc: '【2 環幻術 · 自身 · 專注】攻擊者對你進行攻擊檢定時具有劣勢。'
  }),
  wizardSpell({
    id: 'w_cloud_of_daggers', name: '匕首之雲 (Cloud of Daggers)', icon: 'fa-dagger',
    spellLevel: 2, spellSchool: 'conjuration', type: 'aoe_save', range: 12,
    aoeShape: 'cube5', saveStat: 'dex', saveDc: 13, halfOnSave: false,
    diceCount: 4, diceSides: 4, dmgType: '揮砍', persistentZone: 'cloud_daggers', zoneDuration: 2,
    desc: '【2 環咒法 · 射程 60 呎 · 5 呎立方 · 專注】進入匕首雲的生物受到 4d4 揮砍傷害。'
  }),
  wizardSpell({
    id: 'w_crown_of_madness', name: '瘋狂冠冕 (Crown of Madness)', icon: 'fa-crown',
    spellLevel: 2, spellSchool: 'enchantment', type: 'save_status', range: 24,
    saveStat: 'wis', saveDc: 13, concentration: true,
    applyStatus: { id: 'crown_of_madness', name: '魅惑', duration: 2, charmed: true },
    desc: '【2 環惑控 · 射程 120 呎 · 專注】人形生物感知豁免失敗時陷入魅惑與瘋狂，持續 2 輪。'
  }),
  wizardSpell({
    id: 'w_enhance_ability', name: '強化屬性 (Enhance Ability)', icon: 'fa-wand-magic-sparkles',
    spellLevel: 2, spellSchool: 'transmutation', type: 'buff', range: 1,
    targetSelfOrAlly: true, concentration: true,
    applyStatus: { id: 'enhance_ability', name: '強化屬性', duration: 10, blessDice: true },
    desc: '【2 環變化 · 觸碰 · 專注】棋戰中以祝福骰表示目標在能力檢定上的優勢。'
  }),
  wizardSpell({
    id: 'w_enlarge_reduce', name: '縮小術／擴大術 (Enlarge/Reduce)', icon: 'fa-up-down',
    spellLevel: 2, spellSchool: 'transmutation', type: 'buff', range: 6,
    targetSelfOrAlly: true, concentration: true,
    applyStatus: { id: 'enlarge_reduce', name: '擴大術', duration: 10, weaponAtkBonus: 1, weaponDmgBonus: 1 },
    desc: '【2 環變化 · 射程 30 呎 · 專注】棋戰中以攻擊加值表示擴大後的力量增益。'
  }),
  wizardSpell({
    id: 'w_flaming_sphere', name: '熾炎法球 (Flaming Sphere)', icon: 'fa-fire-flame-curved',
    spellLevel: 2, spellSchool: 'conjuration', type: 'aoe_save', range: 12,
    aoeShape: 'radius5', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    diceCount: 2, diceSides: 6, dmgType: '火焰', persistentZone: 'flaming_sphere', zoneDuration: 3,
    desc: '【2 環咒法 · 射程 60 呎 · 5 呎半徑 · 專注】敏捷豁免失敗受 2d6 火焰傷害，成功減半；法球持續 3 輪。'
  }),
  wizardSpell({
    id: 'w_invisibility', name: '隱形術 (Invisibility)', icon: 'fa-eye-slash',
    spellLevel: 2, spellSchool: 'illusion', type: 'buff', range: 1,
    targetSelfOrAlly: true, concentration: true,
    applyStatus: { id: 'invisibility', name: '隱形', duration: 10, incomingDisadvantage: true },
    desc: '【2 環幻術 · 觸碰 · 專注】棋戰中以攻擊者對目標的攻擊優勢模擬隱形優勢，目標攻擊後效果結束。'
  }),
  wizardSpell({
    id: 'w_levitate', name: '浮空術 (Levitate)', icon: 'fa-feather',
    spellLevel: 2, spellSchool: 'transmutation', type: 'buff', range: 12,
    targetSelfOrEnemy: true, concentration: true,
    applyStatus: { id: 'levitate', name: '浮空（離地 10 呎）', duration: 99, elevation: 10 },
    desc: '【2 環變化 · 射程 60 呎 · 專注】使自己或一名敵人離地 10 呎；浮空期間不能作出或承受 5 呎近戰攻擊，專注結束後落回地面。'
  }),
  wizardSpell({
    id: 'w_magic_weapon', name: '魔化武器 (Magic Weapon)', icon: 'fa-wand-sparkles',
    spellLevel: 2, spellSchool: 'transmutation', type: 'buff', range: 1,
    targetSelfOrAlly: true, concentration: true,
    applyStatus: { id: 'magic_weapon', name: '魔化武器', duration: 10, weaponAtkBonus: 1, weaponDmgBonus: 1 },
    desc: '【2 環變化 · 觸碰 · 專注】目標武器獲得 +1 攻擊加值；棋戰簡化版不處理非魔法抗性。'
  }),
  wizardSpell({
    id: 'w_misty_step', name: '迷蹤步 (Misty Step)', icon: 'fa-wind',
    spellLevel: 2, isBonusAction: true, spellSchool: 'conjuration',
    type: 'teleport', range: 6, targetSelfOnly: true,
    desc: '【2 環咒法 · 附贈動作 · 自身】瞬間傳送至 30 呎內可見的空格。'
  }),
  wizardSpell({
    id: 'w_phantasmal_force', name: '幻影力量 (Phantasmal Force)', icon: 'fa-ghost',
    spellLevel: 2, spellSchool: 'illusion', type: 'save_status', range: 12,
    saveStat: 'int', saveDc: 13, concentration: true,
    applyStatus: { id: 'phantasmal_force', name: '幻影束縛', duration: 2, incapacitated: true, rooted: true },
    desc: '【2 環幻術 · 射程 60 呎 · 專注】目標智力豁免失敗時被幻象牽制，棋戰中失能並定身 2 輪。'
  }),
  wizardSpell({
    id: 'w_ray_of_enfeeblement', name: '衰弱射線 (Ray of Enfeeblement)', icon: 'fa-wand-sparkles',
    spellLevel: 2, spellSchool: 'necromancy', type: 'attack', range: 12,
    isRangedSpell: true, isSpellAttack: true, concentration: true, diceCount: 0, noDamage: true,
    applyStatusOnHit: { id: 'ray_of_enfeeblement', name: '力量攻擊劣勢', duration: 2, attackDisadvantage: true },
    desc: '【2 環死靈 · 射程 60 呎 · 專注】遠程法術攻擊命中後，目標攻擊檢定具有劣勢，持續 2 輪。'
  }),
  wizardSpell({
    id: 'w_see_invisibility', name: '識破隱形 (See Invisibility)', icon: 'fa-eye',
    spellLevel: 2, spellSchool: 'divination', type: 'buff', range: 0, targetSelfOnly: true,
    applyStatus: { id: 'see_invisibility', name: '識破隱形', duration: 10 },
    desc: '【2 環預言 · 自身】在戰棋中可識破隱形及以太位面的生物。'
  }),
  wizardSpell({
    id: 'w_web', name: '蛛網術 (Web)', icon: 'fa-spider',
    spellLevel: 2, spellSchool: 'conjuration', type: 'aoe_save', range: 12,
    aoeShape: 'cube20', saveStat: 'dex', saveDc: 13, diceCount: 0,
    concentration: true, persistentZone: 'entangle', zoneDuration: 3,
    applyStatus: { id: 'webbed', name: '蛛網束縛', duration: 2, restrained: true, rooted: true, incomingAdvantage: true, attackDisadvantage: true, dexSaveDisadvantage: true, escapeDc: 13 },
    desc: '【2 環咒法 · 射程 60 呎 · 20 呎立方體 · 專注】敏捷豁免失敗時受縛；蛛網區域視為困難地形。'
  }),
  wizardSpell({
    id: 'w_animate_dead', name: '操縱死屍 (Animate Dead)', icon: 'fa-skull',
    spellLevel: 3, minLevel: 5, spellSchool: 'necromancy', type: 'buff', range: 2,
    targetSelfOrAlly: true,
    applyStatus: { id: 'animated_dead', name: '骷髏守衛', duration: 3, acBonus: 1 },
    desc: '【3 環死靈 · 射程 10 呎】戰棋簡化為召來骷髏守衛，為指定盟友提供 +1 AC，持續 3 輪。'
  }),
  wizardSpell({
    id: 'w_blink', name: '閃現術 (Blink)', icon: 'fa-bolt',
    spellLevel: 3, minLevel: 5, spellSchool: 'transmutation', type: 'buff',
    range: 0, targetSelfOnly: true,
    applyStatus: { id: 'blink', name: '閃現', duration: 3, incomingDisadvantage: true },
    desc: '【3 環變化 · 自身】棋戰簡化為短暫閃爍位面，攻擊者對你攻擊具有劣勢，持續 3 輪。'
  }),
  wizardSpell({
    id: 'w_counterspell', name: '反制法術 (Counterspell)', icon: 'fa-hand',
    spellLevel: 3, minLevel: 5, spellSchool: 'abjuration',
    type: 'dispel_magic', range: 12, targetEnemy: true,
    desc: '【3 環防護 · 射程 60 呎】戰棋沒有敵方施法事件，改以主要動作移除一名敵人身上的一項法術狀態。'
  }),
  wizardSpell({
    id: 'w_dispel_magic', name: '解除魔法 (Dispel Magic)', icon: 'fa-wand-magic-sparkles',
    spellLevel: 3, minLevel: 5, spellSchool: 'abjuration',
    type: 'dispel_magic', range: 24, targetAny: true,
    desc: '【3 環防護 · 射程 120 呎】移除目標身上的一項魔法狀態。'
  }),
  wizardSpell({
    id: 'w_fear', name: '恐懼術 (Fear)', icon: 'fa-face-grimace',
    spellLevel: 3, minLevel: 5, spellSchool: 'illusion', type: 'aoe_save',
    range: 6, aoeShape: 'cone30', saveStat: 'wis', saveDc: 13,
    diceCount: 0, concentration: true,
    applyStatus: { id: 'fear', name: '驚懼', duration: 2, frightened: true },
    desc: '【3 環幻術 · 自身發出 30 呎錐形 · 專注】感知豁免失敗者陷入驚懼，持續 2 輪。'
  }),
  wizardSpell({
    id: 'w_fireball', name: '火球術 (Fireball)', icon: 'fa-fire',
    spellLevel: 3, minLevel: 5, spellSchool: 'evocation', type: 'aoe_save',
    range: 30, aoeShape: 'radius20', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    diceCount: 8, diceSides: 6, dmgType: '火焰', durationText: '即時 · 20 呎半徑',
    desc: '【3 環塑能 · 射程 150 呎 · 20 呎半徑】敏捷豁免失敗受 8d6 火焰傷害，成功減半。'
  }),
  wizardSpell({
    id: 'w_haste', name: '加速術 (Haste)', icon: 'fa-forward',
    spellLevel: 3, minLevel: 5, spellSchool: 'transmutation',
    type: 'buff', range: 6, targetSelfOrAlly: true, concentration: true,
    applyStatus: { id: 'haste', name: '加速', duration: 3, acBonus: 2, moveBonus: 6 },
    desc: '【3 環變化 · 射程 30 呎 · 專注】目標 AC +2 並獲得額外移動；棋戰簡化版不額外提供攻擊動作。'
  }),
  wizardSpell({
    id: 'w_hypnotic_pattern', name: '催眠圖紋 (Hypnotic Pattern)', icon: 'fa-eye',
    spellLevel: 3, minLevel: 5, spellSchool: 'illusion', type: 'aoe_save',
    range: 24, aoeShape: 'cube20', saveStat: 'wis', saveDc: 13,
    diceCount: 0, concentration: true,
    applyStatus: { id: 'hypnotic_pattern', name: '催眠：魅惑失能', duration: 2, incapacitated: true, charmed: true, rooted: true, endsOnDamage: true },
    desc: '【3 環幻術 · 射程 120 呎 · 20 呎立方 · 專注】感知豁免失敗者受魅惑並失能 2 輪。'
  }),
  wizardSpell({
    id: 'w_lightning_bolt', name: '閃電束 (Lightning Bolt)', icon: 'fa-bolt',
    spellLevel: 3, minLevel: 5, spellSchool: 'evocation', type: 'aoe_save',
    range: 20, aoeShape: 'line100', saveStat: 'dex', saveDc: 13,
    halfOnSave: true, diceCount: 8, diceSides: 6, dmgType: '閃電',
    desc: '【3 環塑能 · 自身發出 100 呎長線】敏捷豁免失敗受 8d6 閃電傷害，成功減半。'
  }),
  wizardSpell({
    id: 'w_remove_curse', name: '移除詛咒 (Remove Curse)', icon: 'fa-hand-sparkles',
    spellLevel: 3, minLevel: 5, spellSchool: 'abjuration',
    type: 'dispel_magic', range: 1, targetSelfOrAlly: true,
    desc: '【3 環防護 · 觸碰】移除盟友身上的一項詛咒或負面魔法狀態。'
  }),
  wizardSpell({
    id: 'w_sleet_storm', name: '冰雹風暴 (Sleet Storm)', icon: 'fa-cloud-rain',
    spellLevel: 3, minLevel: 5, spellSchool: 'conjuration', type: 'aoe_save',
    range: 30, aoeShape: 'radius20', saveStat: 'dex', saveDc: 13, diceCount: 0,
    concentration: true, persistentZone: 'entangle', zoneDuration: 3,
    applyStatus: { id: 'prone', name: '倒地', duration: 1, prone: true, attackDisadvantage: true },
    desc: '【3 環咒法 · 射程 150 呎 · 20 呎半徑 · 專注】區域視為困難地形；敏捷豁免失敗者滑倒。'
  }),
  wizardSpell({
    id: 'w_slow', name: '緩慢術 (Slow)', icon: 'fa-hourglass-half',
    spellLevel: 3, minLevel: 5, spellSchool: 'transmutation', type: 'aoe_save',
    range: 24, aoeShape: 'cube40', saveStat: 'wis', saveDc: 13, diceCount: 0,
    concentration: true,
    applyStatus: { id: 'slow', name: '緩慢', duration: 3, movePenalty: 3, attackDisadvantage: true },
    desc: '【3 環變化 · 射程 120 呎 · 40 呎立方 · 專注】感知豁免失敗者速度減半，攻擊檢定具有劣勢。'
  }),
  wizardSpell({
    id: 'w_stinking_cloud', name: '臭雲術 (Stinking Cloud)', icon: 'fa-smog',
    spellLevel: 3, minLevel: 5, spellSchool: 'conjuration', type: 'aoe_save',
    range: 18, aoeShape: 'radius20', saveStat: 'con', saveDc: 13,
    diceCount: 0, concentration: true,
    applyStatus: { id: 'stinking_cloud', name: '噁心失能', duration: 2, incapacitated: true },
    desc: '【3 環咒法 · 射程 90 呎 · 20 呎半徑 · 專注】體質豁免失敗者噁心失能 2 輪。'
  }),
  wizardSpell({
    id: 'w_vampiric_touch', name: '吸血鬼之觸 (Vampiric Touch)', icon: 'fa-droplet',
    spellLevel: 3, minLevel: 5, spellSchool: 'necromancy', type: 'attack',
    range: 1, isSpellAttack: true, isSpell: true, concentration: true,
    diceCount: 3, diceSides: 6, dmgType: '死靈', healOnHitFraction: 0.5,
    desc: '【3 環死靈 · 觸碰 · 專注】近戰法術攻擊命中造成 3d6 死靈傷害，恢復所造成傷害的一半生命值。'
  })
];

const WIZARD_LEVEL_3_SPELL_IDS = new Set([
  'w_darkness', 'w_gust_of_wind', 'w_melf_acid_arrow', 'w_scorching_ray', 'w_shatter'
]);

export function getWizardThirdLevelSpellChoices() {
  return WIZARD_PHB_SPELLS.filter(skill => skill.spellLevel === 3);
}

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
    applyStatus: { id: 'prone', name: '倒地', duration: 1, prone: true, attackDisadvantage: true },
    desc: '命中後額外造成一顆卓越骰傷害；目標力量豁免失敗則倒地。'
  },
  {
    id: 'f_maneuver_push', name: '戰技：推撞攻擊', icon: 'fa-hand',
    type: 'attack_save', saveStat: 'str', pushDistance: 2,
    desc: '命中後額外造成一顆卓越骰傷害；目標力量豁免失敗將沿直線擊退最多 2 格（遇牆或單位停下）。'
  },
  {
    id: 'f_maneuver_menacing', name: '戰技：威嚇攻擊', icon: 'fa-face-angry',
    type: 'attack_save', saveStat: 'wis',
    applyStatus: { id: 'frightened', name: '恐懼 (攻擊劣勢)', duration: 2, frightened: true, attackDisadvantage: true },
    desc: '命中後額外造成一顆卓越骰傷害；目標感知豁免失敗則陷入恐懼，持續 1 輪攻擊承受劣勢。'
  },
  {
    id: 'f_maneuver_disarming', name: '戰技：解除武裝攻擊', icon: 'fa-hand',
    type: 'attack_save', saveStat: 'str',
    applyStatus: { id: 'disarmed', name: '解除武裝 (攻擊劣勢)', duration: 2, attackDisadvantage: true },
    desc: '命中後額外造成一顆卓越骰傷害；目標力量豁免失敗則被繳械，持續 1 輪攻擊承受劣勢。'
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

export function sortSkillsBySpellLevel(skills) {
  const sortedSkills = [...skills];
  const spellIndexes = [];
  const spells = [];

  sortedSkills.forEach((skill, index) => {
    if (isCantripSkill(skill) || isSpellSkill(skill)) {
      spellIndexes.push(index);
      spells.push(skill);
    }
  });

  spells.sort((first, second) =>
    (isCantripSkill(first) ? 0 : first.spellLevel) -
    (isCantripSkill(second) ? 0 : second.spellLevel)
  );
  spellIndexes.forEach((index, spellIndex) => {
    sortedSkills[index] = spells[spellIndex];
  });

  return sortedSkills;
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
      if (skill.subclassId && skill.subclassId !== subclassId) return false;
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
    options.push(...WIZARD_CANTRIPS.map(skill => ({
      ...skill,
      subclassSpellAccess: classId !== 'wizard'
    })));
    if (hasWizardSpellcasting) {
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
    options.push(...ADDITIONAL_WIZARD_SPELLS.map(skill => {
      const { minLevel, ...wizardSpellData } = skill;
      const wizardMinLevel = classId === 'wizard' && WIZARD_LEVEL_3_SPELL_IDS.has(skill.id)
        ? undefined
        : minLevel;
      const subclassMinLevel = skill.spellLevel >= 3
        ? 13
        : Math.max(minLevel || 0, skill.spellLevel >= 2 ? 7 : 0) || undefined;
      return {
        ...wizardSpellData,
        ...(classId === 'wizard'
          ? wizardMinLevel ? { minLevel: wizardMinLevel } : {}
          : subclassMinLevel ? { minLevel: subclassMinLevel } : {}),
        subclassSpellAccess: classId !== 'wizard'
      };
    }));
    if (classId === 'wizard') {
      options.push(
        ...WIZARD_PHB_SPELLS,
        ...WIZARD_SUBCLASS_FEATURES.filter(skill => skill.subclassId === subclassId)
      );
    }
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
  const unavailableSpell = spellSkills.find(skill => skill.minLevel > 3);
  if (unavailableSpell) return `《${unavailableSpell.name}》須達 Lv.${unavailableSpell.minLevel} 才能選擇。`;
  if (classId === 'wizard' && cantrips.length > 3) {
    return '法師 Lv.3 最多選擇三個戲法。';
  }
  if (classId === 'fighter' && subclassId === 'eldritch_knight') {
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
