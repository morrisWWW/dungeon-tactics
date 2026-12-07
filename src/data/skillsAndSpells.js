/**
 * 單一資料源（Single Source of Truth）：全遊戲唯一技能與法術字典（SKILLS_DB）與 12 職業保留池（CLASS_SKILL_POOLS）
 * 嚴格對照 docs/rules/07_roster_decisions.md 建置：
 * - 所有技能、職業特性、戰鬥風格、戰技、超魔、祈喚、戲法與 1–3 環法術皆僅在此定義一次。
 * - 凡列入「明確移除」項目一律不建立。
 */
import { RANGER_BEAST_COMPANIONS } from './companionsAndFamiliars.js';

/**
 * 統一條目建構函式：確保每筆資料皆含標準 SSOT 欄位
 * (id, name, school, level, actionType, range, aoeShape, saveStat, dice, duration, desc)
 * 並同步衍生戰鬥引擎所需旗標，避免各模組重複定義或手動覆蓋。
 */
function defineEntry(id, def) {
  const actionType = def.actionType || (
    def.requiresActionAndBonusAction
      ? 'action_and_bonus'
      : def.isReaction
        ? 'reaction'
        : def.isBonusAction
          ? 'bonus'
          : def.isFreeAction
            ? 'free'
            : def.type === 'passive'
              ? 'passive'
              : 'action'
  );
  const level = Number.isInteger(def.level) ? def.level : (Number.isInteger(def.spellLevel) ? def.spellLevel : 0);
  const isSpell = Boolean(def.isSpell || def.isCantrip || level > 0);
  const school = def.school || def.spellSchool || 'feature';
  const dice = def.dice !== undefined
    ? def.dice
    : (def.diceCount > 0
        ? { count: def.diceCount, sides: def.diceSides || 6, ...(def.dmgMod ? { mod: def.dmgMod } : {}), ...(def.dmgType ? { dmgType: def.dmgType } : {}) }
        : null);
  const duration = Number.isFinite(def.duration) ? def.duration : 0;

  return {
    id,
    name: def.name,
    icon: def.icon || 'fa-sparkles',
    school,
    spellSchool: school === 'feature' ? null : school,
    level,
    spellLevel: isSpell && !def.isCantrip ? level : (def.spellLevel || 0),
    isSpell,
    isCantrip: Boolean(def.isCantrip),
    actionType,
    isBonusAction: actionType === 'bonus' || Boolean(def.isBonusAction),
    isReaction: actionType === 'reaction' || Boolean(def.isReaction),
    isFreeAction: actionType === 'free' || Boolean(def.isFreeAction),
    requiresActionAndBonusAction: actionType === 'action_and_bonus' || Boolean(def.requiresActionAndBonusAction),
    range: def.range ?? 0,
    aoeShape: def.aoeShape ?? null,
    saveStat: def.saveStat ?? null,
    dice,
    diceCount: dice ? dice.count : (def.diceCount || 0),
    diceSides: dice ? dice.sides : (def.diceSides || 0),
    dmgMod: dice?.mod ?? def.dmgMod ?? 0,
    dmgType: dice?.dmgType ?? def.dmgType ?? null,
    duration,
    durationText: def.durationText || (duration === 0 ? '即時' : duration >= 99 ? '整場戰鬥' : `${duration} 輪`),
    desc: def.desc,
    ...def,
    // 確保核心 SSOT 欄位不被展開覆蓋為 undefined
    id,
    school,
    level,
    actionType,
    aoeShape: def.aoeShape ?? null,
    saveStat: def.saveStat ?? null,
    dice,
    duration
  };
}

const rawEntries = [
  /* =====================================================================
     一、保留戲法（Cantrips · level: 0 · isCantrip: true）
     ===================================================================== */
  defineEntry('acid_splash', {
    name: '酸液飛濺 (Acid Splash)', icon: 'fa-flask', school: 'conjuration', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'save_dmg', range: 12, aoeShape: null, saveStat: 'dex', saveDc: 13, halfOnSave: false,
    dualAdjacentTarget: true,
    dice: { count: 1, sides: 6, dmgType: '強酸' }, cantripScaling: true, duration: 0, durationText: '即時 · 單體或雙相鄰',
    desc: '【咒法戲法 · 射程 60 呎】點選射程 12 格內第 1 名目標後，可選擇直接施放（單體）或再點選其相鄰 1 格（5 呎）內的第 2 名敵軍（最多 2 人），各自過敏捷豁免，失敗受 1d6（Lv.5 升為 2d6）強酸傷害。'
  }),
  defineEntry('blade_ward', {
    name: '劍刃防護 (Blade Ward)', icon: 'fa-shield', school: 'abjuration', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 1, durationText: '持續 1 輪',
    applyStatus: { id: 'blade_ward', name: '劍刃防護 (物理抗性)', duration: 1, physResist: true },
    desc: '【防護戲法 · 自身 · 1 輪】直到你下回合結束前，獲得對鈍擊、穿刺與揮砍武器傷害的抗性。'
  }),
  defineEntry('chill_touch', {
    name: '寒意之觸 (Chill Touch)', icon: 'fa-hand-sparkles', school: 'necromancy', level: 0, isCantrip: true, isSpell: true,
    isRangedSpell: true, isSpellAttack: true, actionType: 'action', type: 'attack', range: 24, atkMod: 5,
    dice: { count: 1, sides: 8, dmgType: '暗蝕' }, cantripScaling: true, duration: 1, durationText: '禁療持續 1 輪',
    applyStatusOnHit: { id: 'chill_touch', name: '寒意禁療 (無法回血)', duration: 1, noHealing: true },
    desc: '【死靈戲法 · 射程 120 呎】遠程法術攻擊命中造成 1d8（Lv.5 升為 2d8）暗蝕傷害，目標直到你下回合開始前無法恢復生命值。'
  }),
  defineEntry('eldritch_blast', {
    name: '魔能爆 (Eldritch Blast)', icon: 'fa-bolt-lightning', school: 'evocation', level: 0, isCantrip: true, isSpell: true,
    isRangedSpell: true, isSpellAttack: true, actionType: 'action', type: 'eldritch_blast', range: 24, atkMod: 5,
    dice: { count: 1, sides: 10, dmgType: '力場' }, duration: 0, durationText: '即時（Lv.5 升 2 道光束）',
    desc: '【塑能戲法 · 射程 120 呎】發射力場光束進行遠程法術攻擊，命中造成 1d10 力場傷害（Lv.5 升為 2 道光束；可套用苦痛／斥力／魔能長矛祈喚）。'
  }),
  defineEntry('fire_bolt', {
    name: '火焰箭 (Fire Bolt)', icon: 'fa-fire', school: 'evocation', level: 0, isCantrip: true, isSpell: true,
    isRangedSpell: true, isSpellAttack: true, actionType: 'action', type: 'attack', range: 24, atkMod: 5,
    dice: { count: 1, sides: 10, dmgType: '火焰' }, cantripScaling: true, duration: 0, durationText: '即時',
    desc: '【塑能戲法 · 射程 120 呎】遠程法術攻擊，命中造成 1d10（Lv.5 升為 2d10）火焰傷害。'
  }),
  defineEntry('light', {
    name: '光亮術 (Light)', icon: 'fa-sun', school: 'evocation', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '整場戰鬥 (1 小時)',
    applyStatus: { id: 'light_aura', name: '光亮術 (照明)', duration: 99 },
    desc: '【塑能戲法 · 觸碰 · 光明領域贈予】散發 20 呎強光與 20 呎微光，驅散周遭非魔法黑暗。'
  }),
  defineEntry('mage_hand_legerdemain', {
    name: '法師之手巧技 (Mage Hand Legerdemain)', icon: 'fa-hand-sparkles', school: 'conjuration', level: 0, isCantrip: true, isSpell: true,
    actionType: 'bonus', type: 'mage_hand_legerdemain', range: 6, duration: 10, durationText: '附贈動作 · 30 呎隱形巧技干擾',
    desc: '【詭術師 Lv.3 核心戲法 · 附贈動作 · 射程 30 呎】使靈體之手隱形並以靈巧動作附贈操控，於 30 呎內進行巧技擾亂目標（使下次對該敵軍的攻擊檢定獲得優勢）。'
  }),
  defineEntry('poison_spray', {
    name: '毒液噴濺 (Poison Spray)', icon: 'fa-skull', school: 'conjuration', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'save_dmg', range: 2, saveStat: 'con', saveDc: 13, halfOnSave: false,
    dice: { count: 1, sides: 12, dmgType: '毒素' }, cantripScaling: true, duration: 0, durationText: '即時',
    desc: '【咒法戲法 · 射程 10 呎】目標進行體質豁免，失敗受 1d12（Lv.5 升為 2d12）毒素傷害。'
  }),
  defineEntry('produce_flame', {
    name: '燃火術 (Produce Flame)', icon: 'fa-fire', school: 'conjuration', level: 0, isCantrip: true, isSpell: true,
    isRangedSpell: true, isSpellAttack: true, actionType: 'action', type: 'attack', range: 6, atkMod: 5,
    dice: { count: 1, sides: 8, dmgType: '火焰' }, cantripScaling: true, duration: 0, durationText: '即時',
    desc: '【咒法戲法 · 射程 30 呎】遠程法術攻擊，命中造成 1d8（Lv.5 升為 2d8）火焰傷害。'
  }),
  defineEntry('ray_of_frost', {
    name: '冷凍射線 (Ray of Frost)', icon: 'fa-snowflake', school: 'evocation', level: 0, isCantrip: true, isSpell: true,
    isRangedSpell: true, isSpellAttack: true, actionType: 'action', type: 'attack', range: 12, atkMod: 5,
    dice: { count: 1, sides: 8, dmgType: '冷凍' }, cantripScaling: true, duration: 1, durationText: '減速 1 輪',
    applyStatusOnHit: { id: 'ray_of_frost', name: '寒霜遲滯 (-2 格速度)', duration: 1, movePenalty: 2 },
    desc: '【塑能戲法 · 射程 60 呎】遠程法術攻擊命中造成 1d8（Lv.5 升為 2d8）冷凍傷害，目標速度降低 10 呎至你下回合開始。'
  }),
  defineEntry('resistance', {
    name: '抗性術 (Resistance)', icon: 'fa-shield-virus', school: 'abjuration', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, concentration: true, duration: 10, durationText: '專注 · 1 分鐘',
    applyStatus: { id: 'resistance', name: '抗性術 (+1d4 豁免)', duration: 10, saveBonusDie: 4 },
    desc: '【防護戲法 · 觸碰 · 專注】觸碰一名自願生物，其下一次豁免檢定可額外加上 1d4。'
  }),
  defineEntry('sacred_flame', {
    name: '聖火術 (Sacred Flame)', icon: 'fa-fire-flame-curved', school: 'evocation', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'save_dmg', range: 12, saveStat: 'dex', saveDc: 13, halfOnSave: false, ignoreCover: true,
    dice: { count: 1, sides: 8, dmgType: '光耀' }, cantripScaling: true, duration: 0, durationText: '即時無視掩體',
    desc: '【塑能戲法 · 射程 60 呎 · 無視掩體】天降聖火無視半掩體與四分之三掩體，目標敏捷豁免失敗受 1d8（Lv.5 升為 2d8）光耀傷害。'
  }),
  defineEntry('shillelagh', {
    name: '橡棍術 (Shillelagh)', icon: 'fa-staff-snake', school: 'transmutation', level: 0, isCantrip: true, isSpell: true,
    actionType: 'bonus', type: 'buff', range: 0, targetSelfOnly: true, duration: 10, durationText: '1 分鐘 (10 輪)',
    applyStatus: { id: 'shillelagh', name: '橡棍術 (感知 1d8)', duration: 10, shillelagh: true },
    desc: '【變化戲法 · 附贈動作 · 自身 · 10 輪】以感知代替力量進行木棒／木杖攻擊與傷害檢定，且基礎傷害骰提升為 1d8。'
  }),
  defineEntry('shocking_grasp', {
    name: '電爪 (Shocking Grasp)', icon: 'fa-bolt', school: 'evocation', level: 0, isCantrip: true, isSpell: true,
    isSpellAttack: true, actionType: 'action', type: 'attack', range: 1, atkMod: 5,
    dice: { count: 1, sides: 8, dmgType: '閃電' }, cantripScaling: true, duration: 1, durationText: '失去反應 1 輪',
    applyStatusOnHit: { id: 'shocking_grasp', name: '電擊失去反應', duration: 1, noReactions: true },
    desc: '【塑能戲法 · 觸碰】近戰法術攻擊命中造成 1d8（Lv.5 升為 2d8）閃電傷害，目標直到其下回合開始前無法執行反應。'
  }),
  defineEntry('spare_the_dying', {
    name: '恩澤術 (Spare the Dying)', icon: 'fa-heart-circle-check', school: 'necromancy', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'stabilize', range: 1, duration: 0, durationText: '即時穩定',
    desc: '【死靈戲法 · 觸碰】觸碰一名生命值為 0 的瀕死活物，使其傷勢立即穩定。'
  }),
  defineEntry('thorn_whip', {
    name: '荊棘之鞭 (Thorn Whip)', icon: 'fa-spa', school: 'transmutation', level: 0, isCantrip: true, isSpell: true,
    isSpellAttack: true, actionType: 'action', type: 'attack', range: 6, atkMod: 5,
    dice: { count: 1, sides: 6, dmgType: '穿刺' }, cantripScaling: true, pullDistance: 2, duration: 0, durationText: '即時拉近 10 呎',
    desc: '【變化戲法 · 射程 30 呎】近程法術攻擊，命中造成 1d6（Lv.5 升為 2d6）穿刺傷害，並可將大型或更小目標向你拉近最多 10 呎（2 格）。'
  }),
  defineEntry('true_strike', {
    name: '克敵先機 (True Strike)', icon: 'fa-eye', school: 'divination', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, concentration: true, duration: 1, durationText: '專注 · 1 輪',
    applyStatus: { id: 'true_strike', name: '克敵先機 (下次攻擊優勢)', duration: 2, nextAttackAdvantage: true },
    desc: '【預言戲法 · 專注 · 1 輪】洞察破綻，你下一次攻擊檢定獲得優勢。'
  }),
  defineEntry('vicious_mockery', {
    name: '惡言相加 (Vicious Mockery)', icon: 'fa-comment-dots', school: 'enchantment', level: 0, isCantrip: true, isSpell: true,
    actionType: 'action', type: 'save_dmg', range: 12, saveStat: 'wis', saveDc: 13, halfOnSave: false,
    dice: { count: 1, sides: 4, dmgType: '心靈' }, cantripScaling: true, duration: 1, durationText: '劣勢持續 1 輪',
    applyStatusOnFail: { id: 'mocked', name: '精神動搖 (下次攻擊劣勢)', duration: 2, nextAttackDisadvantage: true },
    desc: '【惑控戲法 · 射程 60 呎】目標進行感知豁免，失敗受 1d4（Lv.5 升為 2d4）心靈傷害，且下次攻擊檢定承受劣勢。'
  }),

  /* =====================================================================
     二、保留 1 環法術（1st-Level Spells · level: 1）
     ===================================================================== */
  defineEntry('animal_friendship', {
    name: '化獸為友 (Animal Friendship)', icon: 'fa-paw', school: 'enchantment', level: 1,
    actionType: 'action', type: 'save_status', range: 6, saveStat: 'wis', saveDc: 13, targetCreatureType: 'beast',
    duration: 99, durationText: '整場戰鬥（自然領域）',
    applyStatus: { id: 'charmed', name: '魅惑 (化獸為友)', duration: 99, charmed: true, endsOnDamage: true },
    desc: '【1 環惑控 · 射程 30 呎 · 自然領域法術】野獸感知豁免失敗則被魅惑，受傷時終止。'
  }),
  defineEntry('armor_of_agathys', {
    name: '艾嘉西斯之鎧 (Armor of Agathys)', icon: 'fa-icicles', school: 'abjuration', level: 1,
    actionType: 'action', type: 'armor_of_agathys', range: 0, targetSelfOnly: true, duration: 99, durationText: '整場戰鬥 (1 小時)',
    applyStatus: { id: 'agathys', name: '艾嘉西斯寒冰護鎧', duration: 99, tempHp: 5, thornsDmg: 5 },
    desc: '【1 環防護 · 自身 · 1 小時】獲得 5 × 法術位環階點暫時生命值（2 環 10 點、3 環 15 點）；尚有暫時 HP 時遭近戰命中反彈等量冷凍傷害。'
  }),
  defineEntry('arms_of_hadar', {
    name: '哈達之臂 (Arms of Hadar)', icon: 'fa-burst', school: 'conjuration', level: 1,
    actionType: 'action', type: 'aoe_save', range: 0, aoeShape: 'radius2', saveStat: 'str', saveDc: 13, halfOnSave: true,
    dice: { count: 2, sides: 6, dmgType: '暗蝕' }, duration: 1, durationText: '即時 · 自身 10 呎',
    applyStatus: { id: 'hadar_no_react', name: '哈達纏繞 (無法反應)', duration: 1, noReactions: true },
    desc: '【1 環咒法 · 自身 10 呎半徑】範圍內其他生物進行力量豁免，失敗受 2d6 暗蝕傷害且下回合前無法執行反應，成功減半且可反應。'
  }),
  defineEntry('bane', {
    name: '災禍術 (Bane)', icon: 'fa-cloud-bolt', school: 'enchantment', level: 1, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 6, aoeShape: 'radius1', saveStat: 'cha', saveDc: 13,
    duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'bane', name: '災禍 (-1d4 攻擊/豁免)', duration: 10, baneDice: true },
    desc: '【1 環惑控 · 射程 30 呎 · 專注 · 10 輪】範圍內敵軍進行魅力豁免，失敗者攻擊與豁免檢定須減去 1d4。'
  }),
  defineEntry('bless', {
    name: '祝福術 (Bless)', icon: 'fa-hands-praying', school: 'enchantment', level: 1, concentration: true,
    actionType: 'action', type: 'multi_buff', range: 6, targetCount: 3, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'blessed', name: '祝福 (+1d4 攻擊/豁免)', duration: 10, blessDice: true },
    desc: '【1 環惑控 · 射程 30 呎 · 專注 · 10 輪】選擇最多 3 名友軍，其每次攻擊與豁免檢定加上 1d4。'
  }),
  defineEntry('burning_hands', {
    name: '燃燒之手 (Burning Hands)', icon: 'fa-fire', school: 'evocation', level: 1,
    actionType: 'action', type: 'aoe_save', range: 3, aoeShape: 'cone15', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 6, dmgType: '火焰' }, duration: 0, durationText: '即時 · 15 呎錐形',
    desc: '【1 環塑能 · 自身 15 呎錐形】錐形內生物進行敏捷豁免，失敗受 3d6 火焰傷害，成功減半。'
  }),
  defineEntry('charm_person', {
    name: '魅惑類人 (Charm Person)', icon: 'fa-heart', school: 'enchantment', level: 1,
    actionType: 'action', type: 'save_status', range: 6, saveStat: 'wis', saveDc: 13, targetCreatureType: 'humanoid',
    duration: 99, durationText: '整場戰鬥 (1 小時)',
    applyStatus: { id: 'charmed', name: '魅惑', duration: 99, charmed: true },
    desc: '【1 環惑控 · 射程 30 呎 · 類人生物】類人生物感知豁免失敗則被魅惑，無法以你為有害目標。'
  }),
  defineEntry('chromatic_orb', {
    name: '繁彩球 (Chromatic Orb)', icon: 'fa-gem', school: 'evocation', level: 1, isRangedSpell: true, isSpellAttack: true,
    actionType: 'action', type: 'attack', range: 18, atkMod: 5, dice: { count: 3, sides: 8, dmgType: '火焰' },
    damageChoices: ['酸蝕', '冷凍', '火焰', '閃電', '毒素', '雷鳴'], duration: 0, durationText: '即時單體',
    desc: '【1 環塑能 · 射程 90 呎】遠程法術攻擊，命中造成 3d8 自選元素類型（酸蝕／冷凍／火焰／閃電／毒素／雷鳴）傷害。'
  }),
  defineEntry('color_spray', {
    name: '七彩噴射 (Color Spray)', icon: 'fa-rainbow', school: 'illusion', level: 1,
    actionType: 'action', type: 'color_spray_pool', range: 3, aoeShape: 'cone15', saveStat: null,
    dice: { count: 6, sides: 10, dmgType: '目盲池' },
    duration: 1, durationText: '6d10 HP 池 · 目盲至下回合結束',
    applyStatus: { id: 'color_spray', name: '七彩目盲', duration: 1, blinded: true },
    desc: '【1 環幻術 · 自身 15 呎錐形 · 無豁免】擲 6d10 決定可影響的生命值總量，依當前 HP 由低至高令錐形內生物目盲，持續至你下回合結束。'
  }),
  defineEntry('compelled_duel', {
    name: '強迫決鬥 (Compelled Duel)', icon: 'fa-swords', school: 'enchantment', level: 1, concentration: true,
    actionType: 'bonus', type: 'save_status', range: 6, saveStat: 'wis', saveDc: 13, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'compelled_duel', name: '強迫決鬥 (攻他者劣勢)', duration: 10, goaded: true, repeatSave: 'wis' },
    desc: '【1 環惑控 · 附贈動作 · 射程 30 呎 · 專注】目標感知豁免失敗則被強迫與你單挑，對你以外任何生物的攻擊承受劣勢。'
  }),
  defineEntry('cure_wounds', {
    name: '治療傷勢 (Cure Wounds)', icon: 'fa-hand-holding-medical', school: 'evocation', level: 1,
    actionType: 'action', type: 'heal', range: 1, dice: { count: 1, sides: 8, dmgType: '治療' }, healMod: 3, duration: 0, durationText: '即時治療',
    desc: '【1 環塑能 · 觸碰】觸碰一名友軍恢復 1d8 + 施法屬性調整值 HP（生命領域額外 +3 HP）。'
  }),
  defineEntry('detect_magic', {
    name: '偵測魔法 (Detect Magic)', icon: 'fa-eye', school: 'divination', level: 1, concentration: true,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 99, durationText: '專注 · 10 分鐘',
    applyStatus: { id: 'detect_magic', name: '偵測魔法 (感知 30 呎魔力)', duration: 99, seeInvisibility: true },
    desc: '【1 環預言 · 專注 · 10 分鐘】感知 30 呎內魔法靈光與法術學派，協助識破魔法隱藏或陷阱。'
  }),
  defineEntry('dissonant_whispers', {
    name: '不諧低語 (Dissonant Whispers)', icon: 'fa-ear-listen', school: 'enchantment', level: 1,
    actionType: 'action', type: 'save_dmg', range: 12, saveStat: 'wis', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 6, dmgType: '心靈' }, pushDistance: 3, duration: 0, durationText: '即時心靈擊退',
    desc: '【1 環惑控 · 射程 60 呎】目標進行感知豁免，失敗受 3d6 心靈傷害並被迫消耗反應逃離（推離 3 格），成功減半且不移動。'
  }),
  defineEntry('divine_favor', {
    name: '神恩 (Divine Favor)', icon: 'fa-sun', school: 'evocation', level: 1, concentration: true,
    actionType: 'bonus', type: 'buff', range: 0, targetSelfOnly: true, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'divine_favor', name: '神恩 (+1d4 光耀)', duration: 10, extraWeaponDice: { count: 1, sides: 4, dmgType: '光耀' } },
    desc: '【1 環塑能 · 附贈動作 · 專注 · 10 輪】你的武器攻擊命中時額外造成 1d4 光耀傷害。'
  }),
  defineEntry('ensnaring_strike', {
    name: '誘捕打擊 (Ensnaring Strike)', icon: 'fa-seedling', school: 'conjuration', level: 1, concentration: true,
    actionType: 'bonus', type: 'ensnaring_strike', range: 0, targetSelfOnly: true, saveStat: 'str', saveDc: 13,
    duration: 10, durationText: '專注 · 下次武器命中觸發',
    applyStatus: { id: 'restrained', name: '藤蔓束縛 (每輪 1d6 穿刺)', duration: 10, restrained: true, rooted: true, incomingAdvantage: true, attackDisadvantage: true, dexSaveDisadvantage: true, escapeDc: 13 },
    desc: '【1 環咒法 · 附贈動作 · 專注】下次武器命中時，目標力量豁免失敗被藤蔓束縛且每回合開始受 1d6 穿刺傷害（可用動作力量檢定掙脫）。'
  }),
  defineEntry('entangle', {
    name: '糾纏術 (Entangle)', icon: 'fa-seedling', school: 'conjuration', level: 1, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 18, aoeShape: 'cube20', saveStat: 'str', saveDc: 13, halfOnSave: false,
    persistentZone: 'entangle', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'restrained', name: '藤蔓束縛', duration: 10, restrained: true, rooted: true, incomingAdvantage: true, attackDisadvantage: true, dexSaveDisadvantage: true, escapeDc: 13 },
    desc: '【1 環咒法 · 射程 90 呎 · 20 呎方形 · 專注】區域成為困難地形；生物力量豁免失敗被束縛（可用主要動作力量檢定掙脫）。'
  }),
  defineEntry('expeditious_retreat', {
    name: '腳底抹油 (Expeditious Retreat)', icon: 'fa-person-running', school: 'transmutation', level: 1, concentration: true,
    actionType: 'bonus', type: 'buff', range: 0, targetSelfOnly: true, duration: 99, durationText: '專注 · 10 分鐘',
    applyStatus: { id: 'expeditious_retreat', name: '腳底抹油 (額外疾走移動)', duration: 99, moveBonus: 4 },
    desc: '【1 環變化 · 附贈動作 · 專注】立即並持續提升戰場移動力（等效持續附贈疾走機動）。'
  }),
  defineEntry('faerie_fire', {
    name: '妖火 (Faerie Fire)', icon: 'fa-sparkles', school: 'evocation', level: 1, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 12, aoeShape: 'cube20', saveStat: 'dex', saveDc: 13,
    duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'faerie_fire', name: '妖火標記 (受攻優勢)', duration: 10, incomingAdvantage: true, revealsInvisibility: true },
    desc: '【1 環塑能 · 射程 60 呎 · 20 呎方形 · 專注】範圍內生物敏捷豁免失敗則泛起微光、失去隱形且承受攻擊優勢。'
  }),
  defineEntry('feather_fall', {
    name: '羽落術 (Feather Fall)', icon: 'fa-feather', school: 'transmutation', level: 1,
    actionType: 'bonus', type: 'buff', range: 12, targetSelfOrAlly: true, duration: 10, durationText: '10 輪',
    applyStatus: { id: 'feather_fall', name: '羽落術 (緩降免疫墜落)', duration: 10 },
    desc: '【1 環變化 · 射程 60 呎】使友軍獲得緩降保護，免疫墜落傷害。'
  }),
  defineEntry('find_familiar', {
    name: '尋獲魔寵 (Find Familiar)', icon: 'fa-feather', school: 'conjuration', level: 1,
    actionType: 'action', type: 'summon_familiar', range: 2, duration: 99, durationText: '召喚常駐魔寵',
    desc: '【1 環咒法 · 射程 10 呎】召喚一隻魔寵（含貓頭鷹《飛掠》等標準魔寵；鎖鏈魔契邪術師還可召喚小魔鬼／偽龍／夸塞魔／精類）。標準魔寵獨立先攻可執行協助 Help／閃避／撤離並傳遞觸碰法術。'
  }),
  defineEntry('fog_cloud', {
    name: '雲霧術 (Fog Cloud)', icon: 'fa-cloud', school: 'conjuration', level: 1, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'radius20', saveStat: 'con', saveDc: 13,
    persistentZone: 'fog_cloud', zoneDuration: 99, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'fog_cloud', name: '雲霧遮蔽', duration: 2, blinded: true },
    desc: '【1 環咒法 · 射程 120 呎 · 20 呎半徑 · 專注】濃霧覆蓋區域造成重度遮蔽（目盲）。'
  }),
  defineEntry('grease', {
    name: '油膩術 (Grease)', icon: 'fa-droplet', school: 'conjuration', level: 1,
    actionType: 'action', type: 'aoe_save', range: 12, aoeShape: 'cube10', saveStat: 'dex', saveDc: 13,
    persistentZone: 'entangle', zoneDuration: 10, duration: 10, durationText: '非專注 · 10 輪',
    applyStatus: { id: 'grease_prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true },
    desc: '【1 環咒法 · 射程 60 呎 · 10 呎方形 · 非專注】區域成為困難地形，敏捷豁免失敗者滑倒在地。'
  }),
  defineEntry('guiding_bolt', {
    name: '引導箭 (Guiding Bolt)', icon: 'fa-star', school: 'evocation', level: 1, isRangedSpell: true, isSpellAttack: true,
    actionType: 'action', type: 'attack', range: 24, atkMod: 5, dice: { count: 4, sides: 6, dmgType: '光耀' },
    duration: 1, durationText: '標記持續 1 輪',
    applyStatusOnHit: { id: 'guided', name: '聖光標記 (下次被攻優勢)', duration: 2, nextAttackAdvantage: true },
    desc: '【1 環塑能 · 射程 120 呎】遠程法術攻擊命中造成 4d6 光耀傷害，且下一次對該目標的攻擊檢定獲得優勢。'
  }),
  defineEntry('hail_of_thorns', {
    name: '荊棘之雹 (Hail of Thorns)', icon: 'fa-spa', school: 'conjuration', level: 1, concentration: true,
    actionType: 'bonus', type: 'hail_of_thorns', range: 0, targetSelfOnly: true, aoeShape: 'radius5', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 1, sides: 10, dmgType: '穿刺' }, duration: 10, durationText: '專注 · 下次遠程命中觸發',
    desc: '【1 環咒法 · 附贈動作 · 專注】下次遠程武器命中時，目標與 5 呎內生物過敏捷豁免，失敗受 1d10 穿刺傷害，成功減半。'
  }),
  defineEntry('healing_word', {
    name: '治癒真言 (Healing Word)', icon: 'fa-hand-holding-heart', school: 'evocation', level: 1,
    actionType: 'bonus', type: 'heal', range: 12, dice: { count: 1, sides: 4, dmgType: '治療' }, healMod: 3, duration: 0, durationText: '即時治療',
    desc: '【1 環塑能 · 附贈動作 · 射程 60 呎】恢復射程內友軍 1d4 + 施法屬性調整值 HP（可拉起瀕死隊友）。'
  }),
  defineEntry('hellish_rebuke', {
    name: '地獄叱喝 (Hellish Rebuke)', icon: 'fa-fire-flame-curved', school: 'evocation', level: 1,
    actionType: 'reaction', type: 'passive', range: 12, saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 2, sides: 10, dmgType: '火焰' }, duration: 0, durationText: '反應 · 受傷反擊 2d10 火',
    desc: '【1 環塑能 · 反應 · 射程 60 呎】被 60 呎內可見生物傷害時，消耗反應與法術位迫使其敏捷豁免，失敗受 2d10 火焰傷（每升 1 環 +1d10），成功減半。'
  }),
  defineEntry('heroism', {
    name: '英雄氣概 (Heroism)', icon: 'fa-shield-heart', school: 'enchantment', level: 1, concentration: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'heroism', name: '英雄氣概 (免疫恐懼/每回合暫時HP)', duration: 10, immuneFrightened: true, heroismTempHp: true },
    desc: '【1 環惑控 · 觸碰 · 專注 · 10 輪】目標免疫恐懼，且每回合開始獲得等於你施法屬性調整值的暫時生命值。'
  }),
  defineEntry('hex', {
    name: '脆弱詛咒 (Hex)', icon: 'fa-skull', school: 'enchantment', level: 1, concentration: true,
    actionType: 'bonus', type: 'hex_curse', range: 18, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'hexed', name: '脆弱詛咒 (+1d6 暗蝕)', duration: 99, hexTarget: true, hexAbilityDisadvantage: true },
    desc: '【1 環惑控 · 附贈動作 · 射程 90 呎 · 專注】指定一項屬性令目標該屬性檢定劣勢，且你每次攻擊命中目標額外造成 1d6 暗蝕傷害；目標倒下後可用附贈動作轉移。'
  }),
  defineEntry('hunters_mark', {
    name: '獵人印記 (Hunter\'s Mark)', icon: 'fa-crosshairs', school: 'divination', level: 1, concentration: true,
    actionType: 'bonus', type: 'hex_curse', range: 18, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'marked', name: '獵人印記 (+1d6 武器傷)', duration: 99, hexTarget: true, weaponOnly: true },
    desc: '【1 環預言 · 附贈動作 · 射程 90 呎 · 專注】標記目標；你每次武器攻擊命中額外造成 1d6 武器傷害；目標歸零時可用附贈動作轉移。'
  }),
  defineEntry('inflict_wounds', {
    name: '造成傷害 (Inflict Wounds)', icon: 'fa-skull-crossbones', school: 'necromancy', level: 1, isSpellAttack: true,
    actionType: 'action', type: 'attack', range: 1, atkMod: 5, dice: { count: 3, sides: 10, dmgType: '暗蝕' },
    duration: 0, durationText: '即時',
    desc: '【1 環死靈 · 觸碰】近程法術攻擊，命中造成 3d10 暗蝕傷害。'
  }),
  defineEntry('jump', {
    name: '跳躍術 (Jump)', icon: 'fa-arrow-up-long', school: 'transmutation', level: 1,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 10, durationText: '10 輪',
    applyStatus: { id: 'jump', name: '跳躍術 (機動+1格)', duration: 10, moveBonus: 1 },
    desc: '【1 環變化 · 觸碰 · 10 輪】跳躍距離變為三倍（戰棋中提供 +1 格機動移動力）。'
  }),
  defineEntry('longstrider', {
    name: '大步奔行 (Longstrider)', icon: 'fa-person-walking', school: 'transmutation', level: 1,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '整場戰鬥 (1 小時)',
    applyStatus: { id: 'longstrider', name: '大步奔行 (+2 格速度)', duration: 99, moveBonus: 2 },
    desc: '【1 環變化 · 觸碰 · 非專注 · 1 小時】目標移動速度增加 10 呎（+2 格）。'
  }),
  defineEntry('mage_armor', {
    name: '法師護甲 (Mage Armor)', icon: 'fa-shield', school: 'abjuration', level: 1,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '整場戰鬥 (8 小時)',
    applyStatus: { id: 'mage_armor', name: '法師護甲 (13+敏)', duration: 99, mageArmor: true },
    desc: '【1 環防護 · 觸碰 · 非專注 · 8 小時】未穿護甲的自願目標基礎 AC 變為 13 + 敏捷調整值。'
  }),
  defineEntry('magic_missile', {
    name: '魔法飛彈 (Magic Missile)', icon: 'fa-wand-sparkles', school: 'evocation', level: 1,
    actionType: 'action', type: 'auto_hit', range: 24, missiles: 3, multiMissileTarget: true, dice: { count: 1, sides: 4, mod: 1, dmgType: '力場' },
    duration: 0, durationText: '即時必中 · 自由分配 3 枚',
    desc: '【1 環塑能 · 射程 120 呎】依序點選 3 次射程 24 格內敵軍（可重複點選同一目標或自由分配給最多 3 個目標），點滿 3 枚後同時結算，每枚必中造成 1d4+1 力場傷害（對《護盾術》目標無效）。'
  }),
  defineEntry('ray_of_sickness', {
    name: '致病射線 (Ray of Sickness)', icon: 'fa-biohazard', school: 'necromancy', level: 1, isRangedSpell: true, isSpellAttack: true,
    actionType: 'action', type: 'attack_save', range: 12, atkMod: 5, dice: { count: 2, sides: 8, dmgType: '毒素' },
    saveStat: 'con', saveDc: 13, duration: 1, durationText: '中毒 1 輪',
    applyStatus: { id: 'poisoned', name: '中毒', duration: 1, poisoned: true, attackDisadvantage: true },
    desc: '【1 環死靈 · 射程 60 呎】遠程法術攻擊命中造成 2d8 毒素傷害，目標須過體質豁免，失敗陷入中毒直到你下回合結束。'
  }),
  defineEntry('sanctuary', {
    name: '庇護術 (Sanctuary)', icon: 'fa-dove', school: 'abjuration', level: 1,
    actionType: 'bonus', type: 'buff', range: 6, targetSelfOrAlly: true, duration: 10, durationText: '10 輪',
    applyStatus: { id: 'sanctuary', name: '庇護術 (受攻劣勢)', duration: 10, incomingDisadvantage: true, endsOnDealDamage: true },
    desc: '【1 環防護 · 附贈動作 · 射程 30 呎 · 非專注】敵方攻擊目標時受神聖干擾（戰棋中承受劣勢），目標主動攻擊或造成傷害時結束。'
  }),
  defineEntry('searing_smite', {
    name: '熾焰斬 (Searing Smite)', icon: 'fa-fire', school: 'evocation', level: 1, concentration: true,
    actionType: 'bonus', type: 'smite_spell', smiteKind: 'searing', range: 0, targetSelfOnly: true, saveStat: 'con', saveDc: 13,
    dice: { count: 1, sides: 6, dmgType: '火焰' }, duration: 10, durationText: '專注 · 下次近戰命中觸發',
    applyStatus: { id: 'searing_smite_ready', name: '熾焰斬蓄勢 (+1d6火/點燃)', duration: 10, smiteKind: 'searing', extraDice: { count: 1, sides: 6 }, dmgType: '火焰', saveStat: 'con', saveDc: 13 },
    desc: '【1 環塑能 · 附贈動作 · 專注】下次近戰武器命中額外造成 1d6 火焰傷並點燃目標（每回合開始過體質豁免，失敗受 1d6 火焰傷）。'
  }),
  defineEntry('shield', {
    name: '護盾術 (Shield)', icon: 'fa-shield-halved', school: 'abjuration', level: 1,
    actionType: 'reaction', type: 'passive', range: 0, targetSelfOnly: true, duration: 1, durationText: '反應 · 持續至下回合開始',
    applyStatus: { id: 'shield_spell', name: '護盾術 (AC+5/免疫魔法飛彈)', duration: 1, acBonus: 5, magicMissileImmune: true },
    desc: '【1 環防護 · 反應】被攻擊命中或成為《魔法飛彈》目標時消耗反應與法術位，AC +5 至下回合開始並完全免疫《魔法飛彈》。'
  }),
  defineEntry('shield_of_faith', {
    name: '信仰護盾 (Shield of Faith)', icon: 'fa-shield-halved', school: 'abjuration', level: 1, concentration: true,
    actionType: 'bonus', type: 'buff', range: 12, targetSelfOrAlly: true, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'shield_faith', name: '信仰護盾 (AC+2)', duration: 99, acBonus: 2 },
    desc: '【1 環防護 · 附贈動作 · 射程 60 呎 · 專注】目標獲得 +2 AC 加值。'
  }),
  defineEntry('sleep', {
    name: '睡眠術 (Sleep)', icon: 'fa-bed', school: 'enchantment', level: 1,
    actionType: 'action', type: 'sleep_pool', range: 18, aoeShape: 'radius20', saveStat: null,
    dice: { count: 5, sides: 8, dmgType: '沉睡池' },
    duration: 10, durationText: '5d8 HP 池 · 沉睡 10 輪（受傷甦醒）',
    applyStatus: { id: 'sleep', name: '沉睡', duration: 10, unconscious: true, incapacitated: true, prone: true, rooted: true, endsOnDamage: true },
    desc: '【1 環惑控 · 射程 90 呎 · 20 呎半徑 · 無豁免】擲 5d8 決定可影響的生命值總量，依當前 HP 由低至高依序催眠範圍內生物（無視不死生物與免疫魅惑者；受傷害立即甦醒）。'
  }),
  defineEntry('speak_with_animals', {
    name: '動物交談 (Speak with Animals)', icon: 'fa-comments', school: 'divination', level: 1,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 99, durationText: '整場戰鬥（自然領域）',
    applyStatus: { id: 'speak_animals', name: '動物交談', duration: 99 },
    desc: '【1 環預言 · 自然領域法術】可與野獸溝通理解。'
  }),
  defineEntry('tashas_laughter', {
    name: '塔莎狂笑術 (Tasha\'s Hideous Laughter)', icon: 'fa-face-laugh-squint', school: 'enchantment', level: 1, concentration: true,
    actionType: 'action', type: 'save_status', range: 6, saveStat: 'wis', saveDc: 13, minTargetInt: 5, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'tashas_laughter', name: '狂笑：倒地失能', duration: 10, prone: true, incapacitated: true, rooted: true, attackDisadvantage: true, repeatSave: 'wis', saveOnDamage: true },
    desc: '【1 環惑控 · 射程 30 呎 · 專注】對智力 ≥ 5 生物施放；目標感知豁免失敗倒地並失能，每回合結束及每次受傷時（具優勢）可重骰感知豁免。'
  }),
  defineEntry('thunderous_smite', {
    name: '雷鳴斬 (Thunderous Smite)', icon: 'fa-bolt-lightning', school: 'evocation', level: 1, concentration: true,
    actionType: 'bonus', type: 'thunderous_smite', range: 0, targetSelfOnly: true, saveStat: 'str', saveDc: 13,
    dice: { count: 2, sides: 6, dmgType: '雷鳴' }, duration: 10, durationText: '專注 · 下次近戰命中觸發',
    applyStatus: { id: 'thunderous_smite_ready', name: '雷鳴斬蓄勢 (+2d6雷/擊退倒地)', duration: 10, extraDice: { count: 2, sides: 6 }, saveStat: 'str', saveDc: 13, pushDistance: 2 },
    desc: '【1 環塑能 · 附贈動作 · 專注】下次近戰武器命中額外造成 2d6 雷鳴傷，目標力量豁免失敗被推離 10 呎並倒地。'
  }),
  defineEntry('thunderwave', {
    name: '雷鳴波 (Thunderwave)', icon: 'fa-wave-square', school: 'evocation', level: 1,
    actionType: 'action', type: 'aoe_save', range: 1, aoeShape: 'cube15_self', saveStat: 'con', saveDc: 13, halfOnSave: true,
    pushDistance: 2, dice: { count: 2, sides: 8, dmgType: '雷鳴' }, duration: 0, durationText: '即時 · 15 呎立方',
    desc: '【1 環塑能 · 自身 15 呎立方體】範圍內生物體質豁免失敗受 2d8 雷鳴傷害並被推離 10 呎（2 格），成功減半且不推動。'
  }),
  defineEntry('witch_bolt', {
    name: '巫術箭 (Witch Bolt)', icon: 'fa-bolt', school: 'evocation', level: 1, isRangedSpell: true, isSpellAttack: true, concentration: true,
    actionType: 'action', type: 'attack', range: 6, atkMod: 5, dice: { count: 1, sides: 12, dmgType: '閃電' },
    duration: 10, durationText: '專注 · 10 輪',
    desc: '【1 環塑能 · 射程 30 呎 · 專注】遠程法術攻擊命中造成 1d12 閃電傷害。'
  }),
  defineEntry('wrathful_smite', {
    name: '憤怒斬 (Wrathful Smite)', icon: 'fa-face-angry', school: 'evocation', level: 1, concentration: true,
    actionType: 'bonus', type: 'smite_spell', smiteKind: 'wrathful', range: 0, targetSelfOnly: true, saveStat: 'wis', saveDc: 13,
    dice: { count: 1, sides: 6, dmgType: '心靈' }, duration: 10, durationText: '專注 · 下次近戰命中觸發',
    applyStatus: { id: 'wrathful_smite_ready', name: '憤怒斬蓄勢 (+1d6心靈/恐懼)', duration: 10, smiteKind: 'wrathful', extraDice: { count: 1, sides: 6 }, dmgType: '心靈', saveStat: 'wis', saveDc: 13 },
    desc: '【1 環塑能 · 附贈動作 · 專注】下次近戰武器命中額外造成 1d6 心靈傷害，目標感知豁免失敗陷入恐懼直到專注結束。'
  }),

  /* =====================================================================
     三、保留 2 環法術（2nd-Level Spells · level: 2）
     ===================================================================== */
  defineEntry('aid', {
    name: '援助術 (Aid)', icon: 'fa-heart-circle-plus', school: 'abjuration', level: 2,
    actionType: 'action', type: 'multi_buff', range: 6, targetCount: 3, duration: 99, durationText: '整場戰鬥 (8 小時)',
    applyStatus: { id: 'aid', name: '援助術 (HP上限+5)', duration: 99, maxHpBonus: 5 },
    desc: '【2 環防護 · 射程 30 呎 · 非專注】選擇最多 3 名友軍，其最大 HP 與當前 HP 同時增加 5 點。'
  }),
  defineEntry('barkskin', {
    name: '樹膚術 (Barkskin)', icon: 'fa-tree', school: 'transmutation', level: 2, concentration: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'barkskin', name: '樹膚術 (AC ≥ 16)', duration: 99, minAc: 16 },
    desc: '【2 環變化 · 觸碰 · 專注】目標的護甲等級無論穿戴何種護甲均不會低於 16。'
  }),
  defineEntry('blindness_deafness', {
    name: '目盲／耳聾術 (Blindness/Deafness)', icon: 'fa-eye-slash', school: 'necromancy', level: 2,
    actionType: 'action', type: 'save_status', range: 6, saveStat: 'con', saveDc: 13, duration: 10, durationText: '非專注 · 10 輪',
    statusChoices: [
      { id: 'blinded', name: '目盲', duration: 10, blinded: true, repeatSave: 'con' },
      { id: 'deafened', name: '耳聾', duration: 10, deafened: true, repeatSave: 'con' }
    ],
    desc: '【2 環死靈 · 射程 30 呎 · 非專注】選擇目盲或耳聾；目標體質豁免失敗承受該狀態，回合結束重複豁免。'
  }),
  defineEntry('blur', {
    name: '朦朧術 (Blur)', icon: 'fa-user-secret', school: 'illusion', level: 2, concentration: true,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'blur', name: '朦朧身影 (被攻劣勢)', duration: 10, incomingDisadvantage: true },
    desc: '【2 環幻術 · 自身 · 專注 · 10 輪】身形模糊，敵人對你的攻擊檢定承受劣勢。'
  }),
  defineEntry('branding_smite', {
    name: '烙印斬 (Branding Smite)', icon: 'fa-sun', school: 'evocation', level: 2, concentration: true,
    actionType: 'bonus', type: 'smite_spell', smiteKind: 'branding', range: 0, targetSelfOnly: true,
    dice: { count: 2, sides: 6, dmgType: '光耀' }, duration: 10, durationText: '專注 · 下次武器命中觸發',
    applyStatus: { id: 'branding_smite_ready', name: '烙印斬蓄勢 (+2d6光耀/現形)', duration: 10, smiteKind: 'branding', extraDice: { count: 2, sides: 6 }, dmgType: '光耀' },
    desc: '【2 環塑能 · 附贈動作 · 專注】下次武器命中額外造成 2d6 光耀傷害，目標發光現形且無法隱形。'
  }),
  defineEntry('cloud_of_daggers', {
    name: '匕首之雲 (Cloud of Daggers)', icon: 'fa-khanda', school: 'conjuration', level: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 12, aoeShape: 'cube5', saveStat: null, halfOnSave: false,
    dice: { count: 4, sides: 4, dmgType: '揮砍' }, persistentZone: 'cloud_daggers', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪',
    desc: '【2 環咒法 · 射程 60 呎 · 5 呎立方 · 專注 · 無豁免】在選定格召喚旋轉利刃，生物首次進入該格或於該格開始回合時自動受到 4d4 揮砍傷害。'
  }),
  defineEntry('crown_of_madness', {
    name: '瘋狂冠冕 (Crown of Madness)', icon: 'fa-crown', school: 'enchantment', level: 2, concentration: true,
    actionType: 'action', type: 'save_status', range: 24, saveStat: 'wis', saveDc: 13, targetCreatureType: 'humanoid',
    duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'crown_of_madness', name: '瘋狂魅惑', duration: 10, charmed: true, repeatSave: 'wis' },
    desc: '【2 環惑控 · 射程 120 呎 · 專注】類人生物感知豁免失敗被魅惑，每回合結束可重複豁免。'
  }),
  defineEntry('darkness', {
    name: '黑暗術 (Darkness)', icon: 'fa-moon', school: 'evocation', level: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 12, aoeShape: 'radius15', saveStat: 'con', saveDc: 13,
    persistentZone: 'darkness', zoneDuration: 10, duration: 10, durationText: '專注 · 10 分鐘',
    applyStatus: { id: 'darkness', name: '黑暗遮蔽', duration: 2, blinded: true },
    desc: '【2 環塑能 · 射程 60 呎 · 15 呎半徑 · 專注】創造魔法黑暗區域，區域內生物視為目盲。'
  }),
  defineEntry('enhance_ability', {
    name: '強化屬性 (Enhance Ability)', icon: 'fa-wand-magic-sparkles', school: 'transmutation', level: 2, concentration: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'enhance_ability', name: '強化屬性 (祝福+暫時HP)', duration: 99, blessDice: true, tempHp: 7 },
    desc: '【2 環變化 · 觸碰 · 專注】強化目標屬性檢定並賦予 7 點（2d6 均值）暫時生命值。'
  }),
  defineEntry('enlarge_reduce', {
    name: '放大／縮小術 (Enlarge/Reduce)', icon: 'fa-up-down', school: 'transmutation', level: 2, concentration: true,
    actionType: 'action', type: 'buff', range: 6, targetSelfOrAlly: true, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'enlarge_reduce', name: '放大術 (武器 +1d4)', duration: 10, extraWeaponDice: { count: 1, sides: 4, dmgType: '物理' } },
    desc: '【2 環變化 · 射程 30 呎 · 專注】目標體型增大一級，力量檢定與豁免優勢，且武器攻擊額外造成 1d4 傷害。'
  }),
  defineEntry('flame_blade', {
    name: '燃焰刀 (Flame Blade)', icon: 'fa-fire-flame-curved', school: 'evocation', level: 2, isSpellAttack: true, concentration: true,
    actionType: 'bonus', type: 'buff', range: 0, targetSelfOnly: true, atkMod: 5, dice: { count: 3, sides: 6, dmgType: '火焰' },
    duration: 99, durationText: '附贈動作召喚 · 專注 10 分鐘',
    applyStatus: { id: 'flame_blade', name: '燃焰刀 (主動作3d6火焰)', duration: 99, flameBladeActive: true },
    desc: '【2 環塑能 · 附贈動作召喚 · 專注 · 10 分鐘】以附贈動作在手中凝聚烈焰彎刀；施法當下及後續每回合可用主要動作進行近程法術攻擊，命中造成 3d6 火焰傷害（不加屬性調整值）。'
  }),
  defineEntry('flaming_sphere', {
    name: '熾焰法球 (Flaming Sphere)', icon: 'fa-fire-flame-curved', school: 'conjuration', level: 2, concentration: true,
    actionType: 'action', type: 'flaming_sphere', range: 12, aoeShape: null, saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 2, sides: 6, dmgType: '火焰' }, persistentZone: 'flaming_sphere', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪（附贈動作衝撞）',
    desc: '【2 環咒法 · 射程 60 呎 · 無人空地 · 專注 · 10 輪】召喚一顆佔據 1 格的熾焰法球。任何生物在火球 1 格（5 呎）內結束回合時須過敏捷豁免（失敗受 2d6 火焰傷，成功減半）；施法當下與後續每回合可用附贈動作驅動火球移動最多 6 格並撞擊相鄰目標觸發 2d6 火焰敏豁。'
  }),
  defineEntry('gentle_repose', {
    name: '死靈燕息 (Gentle Repose)', icon: 'fa-cross', school: 'necromancy', level: 2,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '整場戰鬥',
    applyStatus: { id: 'gentle_repose', name: '死靈燕息 (抗暗蝕)', duration: 99, necroticResist: true },
    desc: '【2 環死靈 · 觸碰】保護目標靈軀免於腐化並賦予暗蝕保護。'
  }),
  defineEntry('gust_of_wind', {
    name: '造風術 (Gust of Wind)', icon: 'fa-wind', school: 'evocation', level: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 6, aoeShape: 'line60', saveStat: 'str', saveDc: 13,
    pushDistance: 3, duration: 10, durationText: '專注 · 10 輪',
    desc: '【2 環塑能 · 自身 60 呎直線 · 專注】狂風迫使直線上生物力量豁免，失敗被推離 15 呎（3 格）。'
  }),
  defineEntry('heat_metal', {
    name: '灼熱金屬 (Heat Metal)', icon: 'fa-temperature-high', school: 'transmutation', level: 2, concentration: true,
    actionType: 'action', type: 'save_dmg', range: 12, saveStat: 'con', saveDc: 13, halfOnSave: false,
    dice: { count: 2, sides: 8, dmgType: '火焰' }, duration: 10, durationText: '專注 · 10 輪（後續附贈動作 0 法術位再灼燒）',
    applyStatusOnFail: { id: 'heat_metal', name: '灼熱金屬 (攻擊與屬性檢定劣勢)', duration: 10, attackDisadvantage: true, abilityCheckDisadvantage: true, heatMetalTarget: true },
    desc: '【2 環變化 · 射程 60 呎 · 專注】燒紅目標金屬裝備立即造成 2d8 火焰傷害（無豁免）並迫使體質豁免，失敗者在專注期間攻擊檢定與屬性檢定皆承受劣勢；後續每回合可用附贈動作（0 法術位）再次造成 2d8 火焰傷害並觸發體質豁免。'
  }),
  defineEntry('hold_person', {
    name: '人類定身術 (Hold Person)', icon: 'fa-link', school: 'enchantment', level: 2, concentration: true,
    actionType: 'action', type: 'save_status', range: 12, targetCreatureType: 'humanoid', saveStat: 'wis', saveDc: 13,
    duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'paralyzed', name: '⚡麻痺', duration: 10, paralyzed: true, incapacitated: true, rooted: true, incomingAdvantage: true, meleeAutoCrit: true, strSaveAutoFail: true, dexSaveAutoFail: true, repeatSave: 'wis' },
    desc: '【2 環惑控 · 射程 60 呎 · 類人生物 · 專注】類人生物感知豁免失敗陷入麻痺（5 呎內命中自動重擊），每回合結束重複豁免。'
  }),
  defineEntry('invisibility', {
    name: '隱形術 (Invisibility)', icon: 'fa-eye-slash', school: 'illusion', level: 2, concentration: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'invisibility', name: '隱形', duration: 99, invisible: true, incomingDisadvantage: true },
    desc: '【2 環幻術 · 觸碰 · 專注】目標變為隱形（攻擊具優勢、被攻具劣勢），發動攻擊或施法後結束。'
  }),
  defineEntry('lesser_restoration', {
    name: '次級復原術 (Lesser Restoration)', icon: 'fa-sparkles', school: 'abjuration', level: 2,
    actionType: 'action', type: 'lesser_restoration', range: 1, targetSelfOrAlly: true, duration: 0, durationText: '即時淨化',
    desc: '【2 環防護 · 觸碰】立即終止友軍身上的目盲、耳聾、麻痺或中毒狀態。'
  }),
  defineEntry('levitate', {
    name: '浮空術 (Levitate)', icon: 'fa-feather', school: 'transmutation', level: 2, concentration: true,
    actionType: 'action', type: 'buff', range: 12, targetSelfOrEnemy: true, duration: 99, durationText: '專注 · 10 分鐘',
    applyStatus: { id: 'levitate', name: '浮空 (離地 10 呎)', duration: 99, elevation: 10 },
    desc: '【2 環變化 · 射程 60 呎 · 專注】使目標升空離地 10 呎，無法作出或承受 5 呎近戰攻擊。'
  }),
  defineEntry('magic_weapon', {
    name: '魔化武器 (Magic Weapon)', icon: 'fa-wand-sparkles', school: 'transmutation', level: 2, concentration: true,
    actionType: 'bonus', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'magic_weapon', name: '魔化武器 (+1 命中/傷害)', duration: 99, weaponAtkBonus: 1, weaponDmgBonus: 1 },
    desc: '【2 環變化 · 附贈動作 · 觸碰 · 專注】目標武器成為魔法武器，攻擊與傷害檢定 +1。'
  }),
  defineEntry('melf_acid_arrow', {
    name: '馬友強酸箭 (Melf\'s Acid Arrow)', icon: 'fa-vial', school: 'evocation', level: 2, isRangedSpell: true, isSpellAttack: true,
    actionType: 'action', type: 'attack', range: 18, atkMod: 5, halfDamageOnMiss: true, dice: { count: 4, sides: 4, dmgType: '酸蝕' },
    applyStatusOnHit: { id: 'acid_burn', name: '強酸灼燒 (下回合結束 2d4)', duration: 1, endOfTurnDamage: { count: 2, sides: 4, type: '酸蝕' } },
    duration: 1, durationText: '即時 4d4 + 下回合結束 2d4（未命中減半）',
    desc: '【2 環塑能 · 射程 90 呎】遠程法術攻擊命中立即造成 4d4 強酸傷害，目標下回合結束時再受 2d4 強酸傷害；即使未命中，飛濺強酸仍造成初始傷害的一半（無後續傷害）。'
  }),
  defineEntry('mirror_image', {
    name: '鏡影術 (Mirror Image)', icon: 'fa-clone', school: 'illusion', level: 2,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 10, durationText: '非專注 · 10 輪（3 分身）',
    applyStatus: { id: 'mirror_image', name: '鏡影術 (3 分身)', duration: 10, mirrorImages: 3 },
    desc: '【2 環幻術 · 自身 · 非專注 · 10 輪】創造 3 個幻象分身；敵軍攻擊你時擲 1d20（3 分身 6+、2 分身 8+、1 分身 11+）將攻擊轉移至分身（分身 AC = 10 + 敏捷調整值，被擊中即銷毀）。'
  }),
  defineEntry('misty_step', {
    name: '迷蹤步 (Misty Step)', icon: 'fa-shoe-prints', school: 'conjuration', level: 2,
    actionType: 'bonus', type: 'teleport', range: 6, duration: 0, durationText: '即時傳送',
    desc: '【2 環咒法 · 附贈動作 · 射程 30 呎】瞬間傳送至 6 格內可見空格（不觸發借機攻擊）。'
  }),
  defineEntry('moonbeam', {
    name: '月華之光 (Moonbeam)', icon: 'fa-moon', school: 'evocation', level: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'radius5', saveStat: 'con', saveDc: 13, halfOnSave: true, ignoreCover: true,
    dice: { count: 2, sides: 10, dmgType: '光耀' }, persistentZone: 'moonbeam', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪（主動作移動 12 格）',
    desc: '【2 環塑能 · 射程 120 呎 · 5 呎半徑 · 專注】銀白光柱內生物首次進入或開始回合須過體質豁免，失敗受 2d10 光耀傷，成功減半（變形生物劣勢）；後續回合可用主要動作移動光柱最多 60 呎（12 格）。'
  }),
  defineEntry('phantasmal_force', {
    name: '魅影之力 (Phantasmal Force)', icon: 'fa-ghost', school: 'illusion', level: 2, concentration: true,
    actionType: 'action', type: 'save_status', range: 12, saveStat: 'int', saveDc: 13, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'phantasmal_force', name: '魅影之力 (每輪 1d6 心靈)', duration: 10, incapacitated: true, rooted: true, periodicDamage: { count: 1, sides: 6, type: '心靈' }, repeatSave: 'int' },
    desc: '【2 環幻術 · 射程 60 呎 · 專注】目標智力豁免失敗被幻象牽制並每回合承受 1d6 心靈傷害。'
  }),
  defineEntry('prayer_of_healing', {
    name: '治療禱言 (Prayer of Healing)', icon: 'fa-hands-holding-heart', school: 'evocation', level: 2,
    actionType: 'action', type: 'mass_heal', range: 6, targetSelfOnly: true, dice: { count: 2, sides: 8, dmgType: '治療' }, healMod: 3,
    duration: 0, durationText: '即時群體治療',
    desc: '【2 環塑能 · 射程 30 呎】為 30 呎內友軍恢復 2d8 + 施法屬性調整值 HP（生命領域額外 +4 HP）。'
  }),
  defineEntry('protection_from_poison', {
    name: '防護毒素 (Protection from Poison)', icon: 'fa-flask-vial', school: 'abjuration', level: 2,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '整場戰鬥 (1 小時)',
    applyStatus: { id: 'prot_poison', name: '防護毒素 (毒素抗性)', duration: 99, poisonResist: true },
    desc: '【2 環防護 · 觸碰 · 非專注】中和毒素並使目標獲得毒素傷害抗性與對抗中毒豁免優勢。'
  }),
  defineEntry('ray_of_enfeeblement', {
    name: '衰弱射線 (Ray of Enfeeblement)', icon: 'fa-wand-sparkles', school: 'necromancy', level: 2, isRangedSpell: true, isSpellAttack: true, concentration: true,
    actionType: 'action', type: 'attack', range: 12, atkMod: 5, noDamage: true, duration: 10, durationText: '專注 · 10 輪',
    applyStatusOnHit: { id: 'ray_of_enfeeblement', name: '衰弱 (力量武器傷減半)', duration: 10, halfStrWeaponDamage: true, repeatSave: 'con' },
    desc: '【2 環死靈 · 射程 60 呎 · 專注】遠程法術攻擊命中後，目標以力量進行的武器攻擊傷害減半；每回合結束可過體質豁免終止。'
  }),
  defineEntry('scorching_ray', {
    name: '灼熱射線 (Scorching Ray)', icon: 'fa-fire-burner', school: 'evocation', level: 2, isRangedSpell: true, isSpellAttack: true,
    actionType: 'action', type: 'multi_attack', range: 24, rays: 3, atkMod: 5, dice: { count: 2, sides: 6, dmgType: '火焰' },
    duration: 0, durationText: '即時三道射線',
    desc: '【2 環塑能 · 射程 120 呎】發射 3 道火焰射線，每道獨立進行遠程法術攻擊，命中造成 2d6 火焰傷害。'
  }),
  defineEntry('see_invisibility', {
    name: '識破隱形 (See Invisibility)', icon: 'fa-eye', school: 'divination', level: 2,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 99, durationText: '整場戰鬥 (1 小時)',
    applyStatus: { id: 'see_invisibility', name: '識破隱形', duration: 99, seeInvisibility: true },
    desc: '【2 環預言 · 自身 · 非專注】看穿隱形生物與以太位面目標。'
  }),
  defineEntry('shatter', {
    name: '粉碎音波 (Shatter)', icon: 'fa-burst', school: 'evocation', level: 2,
    actionType: 'action', type: 'aoe_save', range: 12, aoeShape: 'radius10', saveStat: 'con', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 8, dmgType: '雷鳴' }, duration: 0, durationText: '即時 · 10 呎半徑',
    desc: '【2 環塑能 · 射程 60 呎 · 10 呎半徑】範圍內生物體質豁免失敗受 3d8 雷鳴傷害，成功減半。'
  }),
  defineEntry('silence', {
    name: '沉默術 (Silence)', icon: 'fa-volume-xmark', school: 'illusion', level: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'radius20', saveStat: 'con', saveDc: 13,
    persistentZone: 'silence', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'silenced', name: '沉默 (耳聾/禁言法術)', duration: 2, deafened: true, silenced: true },
    desc: '【2 環幻術 · 射程 120 呎 · 20 呎半徑 · 專注】區域內完全無聲，免疫雷鳴傷害且陷入耳聾、無法施放言語法術。'
  }),
  defineEntry('spike_growth', {
    name: '荊棘叢生 (Spike Growth)', icon: 'fa-seedling', school: 'transmutation', level: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 30, aoeShape: 'radius20', saveStat: null, halfOnSave: false,
    dice: { count: 2, sides: 4, dmgType: '穿刺' }, persistentZone: 'spike_growth', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪',
    desc: '【2 環變化 · 射程 150 呎 · 20 呎半徑 · 專注 · 無豁免】困難地形，任何生物在區域內每移動 1 格（5 呎）自動受到 2d4 穿刺傷害。'
  }),
  defineEntry('spiritual_weapon', {
    name: '靈體武器 (Spiritual Weapon)', icon: 'fa-gavel', school: 'evocation', level: 2, isSpellAttack: true,
    actionType: 'bonus', type: 'spiritual_weapon', range: 12, atkMod: 5, dice: { count: 1, sides: 8, mod: 3, dmgType: '力場' },
    duration: 10, durationText: '非專注 · 10 輪',
    desc: '【2 環塑能 · 附贈動作 · 射程 60 呎 · 非專注】召喚浮空力場武器進行近程法術攻擊（1d8 + 感知力場傷），後續回合可用附贈動作再次攻擊。'
  }),
  defineEntry('warding_bond', {
    name: '守護之鏈 (Warding Bond)', icon: 'fa-ring', school: 'abjuration', level: 2,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, targetOtherOnly: true, duration: 99, durationText: '整場戰鬥 (1 小時)',
    applyStatus: { id: 'warding_bond', name: '守護之鏈 (AC+1/豁免+1/全抗性)', duration: 99, acBonus: 1, saveBonus: 1, allResist: true },
    desc: '【2 環防護 · 觸碰 · 非專注】友軍獲得 +1 AC、+1 所有豁免與全部傷害抗性（施法者共同分擔所受傷害）。'
  }),
  defineEntry('web', {
    name: '蛛網術 (Web)', icon: 'fa-spider', school: 'conjuration', level: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 12, aoeShape: 'cube20', saveStat: 'dex', saveDc: 13,
    persistentZone: 'web', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪（遇火燃燒 2d4）',
    applyStatus: { id: 'webbed', name: '蛛網束縛', duration: 10, restrained: true, rooted: true, incomingAdvantage: true, attackDisadvantage: true, dexSaveDisadvantage: true, escapeDc: 13 },
    desc: '【2 環咒法 · 射程 60 呎 · 20 呎立方 · 專注】困難地形；施法當下及生物首次進入或開始回合於網內時過敏捷豁免，失敗被束縛（主要動作過力量檢定掙脫）。蛛網遇火即燃燒消散，並對網內生物造成 2d4 火焰傷害。'
  }),

  /* =====================================================================
     四、保留 3 環法術（3rd-Level Spells · level: 3 · minLevel: 5）
     ===================================================================== */
  defineEntry('animate_dead', {
    name: '操縱死屍 (Animate Dead)', icon: 'fa-skull', school: 'necromancy', level: 3, minLevel: 5,
    actionType: 'action', type: 'buff', range: 2, targetSelfOrAlly: true, duration: 99, durationText: '整場戰鬥',
    applyStatus: { id: 'animated_dead', name: '骷髏守衛 (AC+1)', duration: 99, acBonus: 1 },
    desc: '【3 環死靈 · 射程 10 呎】召來骷髏守衛護衛友軍（提供 +1 AC）。'
  }),
  defineEntry('beacon_of_hope', {
    name: '希望信標 (Beacon of Hope)', icon: 'fa-sun', school: 'abjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_buff', range: 6, aoeShape: 'radius3', duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'beacon_of_hope', name: '希望信標 (感知/死亡豁免優勢·滿額治療)', duration: 10, wisSaveAdvantage: true, maxHealingReceived: true },
    desc: '【3 環防護 · 射程 30 呎 · 專注】範圍內友軍在感知豁免與死亡豁免獲得優勢，且接受治療時取治療骰最大值。'
  }),
  defineEntry('bestow_curse', {
    name: '降咒 (Bestow Curse)', icon: 'fa-skull-crossbones', school: 'necromancy', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'save_status', range: 1, saveStat: 'wis', saveDc: 13, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'bestow_curse', name: '降咒 (攻擊劣勢/額外+1d8暗蝕)', duration: 10, attackDisadvantage: true, cursedExtraDmg: { count: 1, sides: 8, type: '暗蝕' } },
    desc: '【3 環死靈 · 觸碰 · 專注】目標感知豁免失敗承受詛咒：對你攻擊劣勢，且你的攻擊與法術對其額外造成 1d8 暗蝕傷害。'
  }),
  defineEntry('blink', {
    name: '閃現術 (Blink)', icon: 'fa-bolt', school: 'transmutation', level: 3, minLevel: 5,
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 10, durationText: '非專注 · 10 輪（回合結束 d20 ≥ 11）',
    applyStatus: { id: 'blink', name: '閃現術 (回合結束 11+ 以太)', duration: 10, blinkActive: true },
    desc: '【3 環變化 · 自身 · 非專注 · 10 輪】每回合結束時擲 1d20，擲出 11 以上便閃入以太位面，在下次自己回合開始前免疫主物質位面的所有攻擊與法術。'
  }),
  defineEntry('call_lightning', {
    name: '召雷術 (Call Lightning)', icon: 'fa-cloud-bolt', school: 'conjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'radius5', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 10, dmgType: '閃電' }, duration: 10, durationText: '專注 · 10 輪',
    desc: '【3 環咒法 · 射程 120 呎 · 5 呎半徑 · 專注】降下狂雷，落點 5 呎內所有生物敏捷豁免失敗受 3d10 閃電傷害，成功減半。'
  }),
  defineEntry('conjure_animals', {
    name: '召喚動物 (Conjure Animals)', icon: 'fa-paw', school: 'conjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'conjure_animals', range: 12, duration: 99, durationText: '專注 · 整場戰鬥',
    desc: '【3 環咒法 · 射程 60 呎 · 專注】從 CR 2 野獸池隨機召喚 1 隻強力野獸（洞熊／巨野豬／巨蟒／劍齒虎／犀牛／巨麋鹿）依真實體型佔格登場，加入我方陣營並按獨立先攻行動。'
  }),
  defineEntry('counterspell', {
    name: '反制法術 (Counterspell)', icon: 'fa-hand', school: 'abjuration', level: 3, minLevel: 5,
    actionType: 'action', type: 'dispel_magic', range: 12, targetEnemy: true, duration: 0, durationText: '即時反制',
    desc: '【3 環防護 · 射程 60 呎】中斷並解除 60 呎內敵方身上的一項法術效果。'
  }),
  defineEntry('crusaders_mantle', {
    name: '十字軍披風 (Crusader\'s Mantle)', icon: 'fa-shield-halved', school: 'evocation', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_buff', range: 6, aoeShape: 'radius3', duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'crusaders_mantle', name: '十字軍披風 (+1d4 光耀)', duration: 10, extraWeaponDice: { count: 1, sides: 4, dmgType: '光耀' } },
    desc: '【3 環塑能 · 自身 30 呎光環 · 專注 · 戰爭領域】光環內所有友軍武器攻擊命中額外造成 1d4 光耀傷害。'
  }),
  defineEntry('daylight', {
    name: '晝明術 (Daylight)', icon: 'fa-sun', school: 'evocation', level: 3, minLevel: 5,
    actionType: 'action', type: 'aoe_buff', range: 12, aoeShape: 'radius3', duration: 99, durationText: '整場戰鬥（光明領域／草原）',
    applyStatus: { id: 'daylight', name: '晝明強光', duration: 99 },
    desc: '【3 環塑能 · 射程 60 呎】創造強光球體並驅散 3 環以下魔法黑暗。'
  }),
  defineEntry('dispel_magic', {
    name: '解除魔法 (Dispel Magic)', icon: 'fa-wand-magic-sparkles', school: 'abjuration', level: 3, minLevel: 5,
    actionType: 'action', type: 'dispel_magic', range: 24, targetAny: true, duration: 0, durationText: '即時解除',
    desc: '【3 環防護 · 射程 120 呎】解除目標身上 3 環或以下的魔法效果。'
  }),
  defineEntry('fear', {
    name: '恐懼術 (Fear)', icon: 'fa-face-grimace', school: 'illusion', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 6, aoeShape: 'cone30', saveStat: 'wis', saveDc: 13,
    duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'fear', name: '恐懼', duration: 10, frightened: true, repeatSave: 'wis' },
    desc: '【3 環幻術 · 自身 30 呎錐形 · 專注】錐形內生物感知豁免失敗陷入恐懼。'
  }),
  defineEntry('fireball', {
    name: '火球術 (Fireball)', icon: 'fa-fire', school: 'evocation', level: 3, minLevel: 5,
    actionType: 'action', type: 'aoe_save', range: 30, aoeShape: 'radius20', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 8, sides: 6, dmgType: '火焰' }, duration: 0, durationText: '即時 · 20 呎半徑',
    desc: '【3 環塑能 · 射程 150 呎 · 20 呎半徑】敏捷豁免失敗受 8d6 火焰傷害，成功減半。'
  }),
  defineEntry('fly', {
    name: '飛行術 (Fly)', icon: 'fa-feather-pointed', school: 'transmutation', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '專注 · 10 分鐘',
    applyStatus: { id: 'fly', name: '飛行 (60 呎 / 離地 10 呎)', duration: 99, moveBonus: 6, elevation: 10 },
    desc: '【3 環變化 · 觸碰 · 專注】目標獲得 60 呎飛行速度（+6 格移動）並升空免受地面 5 呎近戰威脅。'
  }),
  defineEntry('haste', {
    name: '加速術 (Haste)', icon: 'fa-forward', school: 'transmutation', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'buff', range: 6, targetSelfOrAlly: true, duration: 10, durationText: '專注 · 10 輪（結束昏睡 1 輪）',
    applyStatus: { id: 'haste', name: '加速 (+2AC/敏豁優/雙倍速/額外動作)', duration: 10, acBonus: 2, dexSaveAdvantage: true, speedMultiplier: 2, hasteAction: true },
    desc: '【3 環變化 · 射程 30 呎 · 專注】目標速度翻倍、AC +2、敏捷豁免優勢，每回合額外獲得 1 個有限加速動作（1 次武器攻擊／疾走／撤離）；法術結束時目標將陷入 1 輪昏睡（無法移動或執行動作）。'
  }),
  defineEntry('hunger_of_hadar', {
    name: '哈達之飢渴 (Hunger of Hadar)', icon: 'fa-circle-dot', school: 'conjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 30, aoeShape: 'radius20', saveStat: 'dex', saveDc: 13, halfOnSave: false,
    dice: { count: 2, sides: 6, dmgType: '冷凍' }, persistentZone: 'hunger_of_hadar', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'hunger_of_hadar', name: '哈達黑暗目盲', duration: 2, blinded: true },
    desc: '【3 環咒法 · 射程 150 呎 · 20 呎半徑 · 專注】喚出寒冷虛空球體造成黑暗目盲；其中生物回合開始受 2d6 冷凍傷，回合結束敏捷豁免失敗再受 2d6 酸蝕傷。'
  }),
  defineEntry('hypnotic_pattern', {
    name: '催眠圖紋 (Hypnotic Pattern)', icon: 'fa-eye', school: 'illusion', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'cube20', saveStat: 'wis', saveDc: 13,
    duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'hypnotic_pattern', name: '催眠：魅惑失能', duration: 10, incapacitated: true, charmed: true, rooted: true, endsOnDamage: true },
    desc: '【3 環幻術 · 射程 120 呎 · 專注】範圍內生物感知豁免失敗被魅惑、失能且速度降為 0（受傷終止）。'
  }),
  defineEntry('lightning_bolt', {
    name: '閃電束 (Lightning Bolt)', icon: 'fa-bolt', school: 'evocation', level: 3, minLevel: 5,
    actionType: 'action', type: 'aoe_save', range: 20, aoeShape: 'line100', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 8, sides: 6, dmgType: '閃電' }, duration: 0, durationText: '即時 · 100 呎直線',
    desc: '【3 環塑能 · 自身 100 呎直線】直線上生物敏捷豁免失敗受 8d6 閃電傷害，成功減半。'
  }),
  defineEntry('mass_healing_word', {
    name: '群體治癒真言 (Mass Healing Word)', icon: 'fa-heart-circle-plus', school: 'evocation', level: 3, minLevel: 5,
    actionType: 'bonus', type: 'mass_heal', range: 12, targetSelfOnly: true, dice: { count: 1, sides: 4, dmgType: '治療' }, healMod: 3,
    duration: 0, durationText: '即時群體治療',
    desc: '【3 環塑能 · 附贈動作 · 射程 60 呎】為 60 呎內最多 6 名友軍恢復 1d4 + 施法屬性調整值 HP（生命領域額外 +5 HP）。'
  }),
  defineEntry('plant_growth', {
    name: '植物滋長 (Plant Growth)', icon: 'fa-leaf', school: 'transmutation', level: 3, minLevel: 5,
    actionType: 'action', type: 'aoe_save', range: 30, aoeShape: 'radius20', saveStat: 'str', saveDc: 13,
    persistentZone: 'entangle', zoneDuration: 10, duration: 10, durationText: '非專注 · 困難地形',
    desc: '【3 環變化 · 射程 150 呎 · 非專注】區域植物瘋長成為茂密困難地形，大幅拖緩敵軍移動。'
  }),
  defineEntry('protection_from_energy', {
    name: '防護能量 (Protection from Energy)', icon: 'fa-shield', school: 'abjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'buff', range: 1, targetSelfOrAlly: true, duration: 99, durationText: '專注 · 整場戰鬥',
    applyStatus: { id: 'prot_energy', name: '防護能量 (元素抗性)', duration: 99, elementResist: true },
    desc: '【3 環防護 · 觸碰 · 專注】使目標獲得強酸、冷凍、火焰、閃電或雷鳴傷害的抗性。'
  }),
  defineEntry('remove_curse', {
    name: '移除詛咒 (Remove Curse)', icon: 'fa-hand-sparkles', school: 'abjuration', level: 3, minLevel: 5,
    actionType: 'action', type: 'dispel_magic', range: 1, targetSelfOrAlly: true, duration: 0, durationText: '即時解除',
    desc: '【3 環防護 · 觸碰】移除友軍身上的所有詛咒或負面魔法狀態。'
  }),
  defineEntry('revivify', {
    name: '回生術 (Revivify)', icon: 'fa-heart-pulse', school: 'necromancy', level: 3, minLevel: 5,
    actionType: 'action', type: 'revivify', range: 1, duration: 0, durationText: '即時復活',
    desc: '【3 環死靈 · 觸碰】觸碰剛陣亡或瀕死的隊友，使其立即復活並恢復 1 點生命值。'
  }),
  defineEntry('sleet_storm', {
    name: '雪雨暴 (Sleet Storm)', icon: 'fa-cloud-rain', school: 'conjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 30, aoeShape: 'radius20', saveStat: 'dex', saveDc: 13,
    persistentZone: 'entangle', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true },
    desc: '【3 環咒法 · 射程 150 呎 · 20 呎半徑 · 專注】冰雹風暴造成困難地形，敏捷豁免失敗者倒地。'
  }),
  defineEntry('slow', {
    name: '緩慢術 (Slow)', icon: 'fa-hourglass-half', school: 'transmutation', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'cube40', saveStat: 'wis', saveDc: 13,
    duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'slow', name: '緩慢 (半速/AC與敏豁-2/無反應/單動作/限1攻)', duration: 10, acBonus: -2, dexSaveBonus: -2, speedMultiplier: 0.5, noReactions: true, slowActionLimit: true, maxOneAttack: true, repeatSave: 'wis' },
    desc: '【3 環變化 · 射程 120 呎 · 專注】感知豁免失敗者速度減半、AC 與敏捷豁免 -2、無法反應、每回合「主要動作」與「附贈動作」僅能二選一且最多發動 1 次攻擊（每回合結束可重骰感知豁免）。'
  }),
  defineEntry('spirit_guardians', {
    name: '靈體衛士 (Spirit Guardians)', icon: 'fa-bahai', school: 'conjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 0, aoeShape: 'radius3', saveStat: 'wis', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 8, dmgType: '光耀' }, persistentZone: 'spirit_guardians', zoneDuration: 10, ignoreAllies: true,
    duration: 10, durationText: '專注 · 10 輪',
    desc: '【3 環咒法 · 自身 15 呎半徑 · 專注】守護靈體環繞周身，敵對生物速度減半且感知豁免失敗受 3d8 光耀傷害，成功減半（不傷友軍）。'
  }),
  defineEntry('stinking_cloud', {
    name: '臭雲術 (Stinking Cloud)', icon: 'fa-smog', school: 'conjuration', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 18, aoeShape: 'radius20', saveStat: 'con', saveDc: 13,
    persistentZone: 'stinking_cloud', zoneDuration: 10, duration: 10, durationText: '專注 · 10 輪',
    applyStatus: { id: 'stinking_cloud', name: '噁心失能', duration: 2, incapacitated: true },
    desc: '【3 環咒法 · 射程 90 呎 · 20 呎半徑 · 專注】區域內生物體質豁免失敗劇烈作嘔而失能。'
  }),
  defineEntry('vampiric_touch', {
    name: '吸血鬼之觸 (Vampiric Touch)', icon: 'fa-droplet', school: 'necromancy', level: 3, minLevel: 5, isSpellAttack: true, concentration: true,
    actionType: 'action', type: 'attack', range: 1, atkMod: 5, dice: { count: 3, sides: 6, dmgType: '暗蝕' }, healOnHitFraction: 0.5,
    duration: 10, durationText: '專注 · 10 輪',
    desc: '【3 環死靈 · 觸碰 · 專注】近戰法術攻擊命中造成 3d6 暗蝕傷害，並恢復所造成傷害一半的生命值。'
  }),
  defineEntry('wind_wall', {
    name: '風牆術 (Wind Wall)', icon: 'fa-wind', school: 'evocation', level: 3, minLevel: 5, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'line30', saveStat: 'str', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 8, dmgType: '鈍擊' }, duration: 10, durationText: '專注 · 10 輪',
    desc: '【3 環塑能 · 射程 120 呎 · 專注】召喚狂風牆，區域內生物力量豁免失敗受 3d8 鈍擊傷害，成功減半。'
  }),

  /* =====================================================================
     五、通用戰鬥風格（6 種，只定義一次，由戰士／聖武士／遊俠各自引用）
     ===================================================================== */
  defineEntry('style_archery', {
    name: '戰鬥風格：箭術 (Archery)', icon: 'fa-bullseye', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'archery',
    desc: '使用遠程武器進行的攻擊檢定獲得 +2 加值。'
  }),
  defineEntry('style_defense', {
    name: '戰鬥風格：防禦 (Defense)', icon: 'fa-shield-halved', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'defense',
    desc: '穿著護甲時，AC 獲得 +1 加值。'
  }),
  defineEntry('style_dueling', {
    name: '戰鬥風格：決鬥 (Dueling)', icon: 'fa-sword', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'dueling',
    desc: '單手持用近戰武器且未持用其他武器時，傷害擲骰 +2。'
  }),
  defineEntry('style_great_weapon', {
    name: '戰鬥風格：巨武器戰鬥 (Great Weapon Fighting)', icon: 'fa-khanda', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'great_weapon',
    desc: '雙手持用近戰武器造成傷害時，武器傷害骰擲出 1 或 2 可重骰一次。'
  }),
  defineEntry('style_protection', {
    name: '戰鬥風格：保護 (Protection)', icon: 'fa-shield', school: 'feature', level: 0,
    actionType: 'reaction', type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'protection',
    desc: '持盾且 5 呎內盟友遭攻擊時，消耗反應使該次攻擊檢定承受劣勢。'
  }),
  defineEntry('style_two_weapon', {
    name: '戰鬥風格：雙武器戰鬥 (Two-Weapon Fighting)', icon: 'fa-khanda', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', fighterChoiceGroup: 'fightingStyle', fighterStyle: 'two_weapon',
    desc: '雙武器戰鬥時，可將你的屬性調整值加入副手武器傷害。'
  }),

  /* =====================================================================
     六、職業核心與子職業能力（按 1–12 職業嚴格收錄，無移除殘留）
     ===================================================================== */
  // 1. 野蠻人
  defineEntry('b_rage', {
    name: '狂暴 (Rage)', icon: 'fa-fire-flame-simple', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', costType: 'superiority', diceCost: 1, type: 'buff', range: 0, targetSelfOnly: true,
    duration: 10, durationText: '持續 10 輪 (1 分鐘)',
    applyStatus: { id: 'raging', name: '🔥狂暴 (物理抗性/+2傷)', duration: 10, physResist: true, rageDmgBonus: 2 },
    desc: '【附贈動作 · 3 次／長休 · 10 輪】未穿重甲時進入狂暴：力量檢定與豁免優勢、力量近戰傷害 +2、鈍擊／穿刺／揮砍傷害抗性。'
  }),
  defineEntry('b_reckless', {
    name: '魯莽攻擊 (Reckless Attack)', icon: 'fa-skull-crossbones', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'action', type: 'reckless_attack', range: 1, atkMod: 5, dice: { count: 1, sides: 12, mod: 3, dmgType: '揮砍' },
    duration: 1, durationText: '破綻持續至下回合開始',
    desc: '【攻擊動作的一部分】本回合力量近戰武器攻擊獲得優勢，但直到你下回合開始前，敵人對你的攻擊檢定也獲得優勢。'
  }),
  defineEntry('b_frenzy_strike', {
    name: '狂亂追擊 (Frenzy)', icon: 'fa-khanda', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'berserker',
    actionType: 'bonus', type: 'frenzy_attack', range: 1, atkMod: 5, dice: { count: 1, sides: 12, mod: 3, dmgType: '揮砍' },
    duration: 0, durationText: '需狂暴狀態',
    desc: '【狂戰士道途 Lv.3 · 附贈動作 · 需狂暴】狂暴期間可用附贈動作進行 1 次近戰武器攻擊；狂暴結束時承受 1 級力竭。'
  }),
  defineEntry('b_totem_bear', {
    name: '圖騰之靈：熊 (Bear)', icon: 'fa-paw', school: 'feature', level: 0, subclassId: 'totem_warrior',
    actionType: 'passive', type: 'passive', choiceGroup: 'totemSpirit', totemSpirit: 'bear',
    desc: '【圖騰武士道途 Lv.3】狂暴期間獲得除心靈傷害以外的所有傷害抗性。'
  }),
  defineEntry('b_totem_eagle', {
    name: '圖騰之靈：鷹 (Eagle)', icon: 'fa-feather', school: 'feature', level: 0, subclassId: 'totem_warrior',
    actionType: 'passive', type: 'passive', choiceGroup: 'totemSpirit', totemSpirit: 'eagle',
    desc: '【圖騰武士道途 Lv.3】狂暴且未穿重甲時，敵方對你發動的借機攻擊承受劣勢，且你可用附贈動作執行疾走（Dash）。'
  }),
  defineEntry('b_totem_wolf', {
    name: '圖騰之靈：狼 (Wolf)', icon: 'fa-dog', school: 'feature', level: 0, subclassId: 'totem_warrior',
    actionType: 'passive', type: 'passive', choiceGroup: 'totemSpirit', totemSpirit: 'wolf',
    desc: '【圖騰武士道途 Lv.3】狂暴期間，你 5 呎（1 格）內敵對生物承受你盟友近戰攻擊時，該盟友獲得優勢。'
  }),
  defineEntry('b_eagle_dash', {
    name: '鷹靈疾走 (Eagle Dash)', icon: 'fa-wind', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'totem_warrior',
    requiresTotemSpirit: 'eagle', requiresRage: true, actionType: 'bonus', type: 'dash', range: 0,
    duration: 1, durationText: '需處於狂暴且未穿重甲',
    desc: '【圖騰之靈：鷹 · 附贈動作 · 需狂暴】狂暴且未穿重甲時，消耗附贈動作執行疾走（Dash）。'
  }),

  // 2. 吟遊詩人
  defineEntry('bd_inspiration', {
    name: '吟遊詩人激勵 (Bardic Inspiration)', icon: 'fa-guitar', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', targetOtherOnly: true, requiresLineOfSight: false, costType: 'superiority', diceCost: 1,
    type: 'buff', range: 12, targetSelfOrAlly: true, duration: 99, durationText: '最多 10 分鐘或直到使用',
    applyStatus: { id: 'inspired', name: '🎵詩人激勵', duration: 99, inspireDice: true, inspireSides: 6 },
    desc: '【附贈動作 · 射程 60 呎 · 魅力調整值次】給予射程內一名其他友軍 1 顆激勵骰（Lv.1–4 為 1d6、Lv.5 升為 1d8），用於攻擊／豁免檢定；Lv.5 法術泉源改為短休恢復。'
  }),
  defineEntry('bd_cutting_words', {
    name: '語出驚人 (Cutting Words)', icon: 'fa-comment-slash', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'lore',
    actionType: 'reaction', type: 'passive', range: 12,
    desc: '【逸聞學院 Lv.3 · 反應】60 呎內可見敵軍進行攻擊檢定或傷害擲骰時，消耗反應與 1 顆激勵骰，從對方結果中減去該數值（免疫魅惑者無效）。'
  }),
  defineEntry('bd_combat_inspiration', {
    name: '戰鬥激勵 (Combat Inspiration)', icon: 'fa-shield-halved', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'valor',
    actionType: 'passive', type: 'passive',
    desc: '【勇氣學院 Lv.3】持有你激勵骰的友軍可將該骰加入武器傷害擲骰；或被攻擊命中時消耗反應擲骰加在對抗該次攻擊的 AC 上。'
  }),

  // 3. 牧師
  defineEntry('c_turn_undead', {
    name: '引導神力：驅散不死生物 (Turn Undead)', icon: 'fa-cross', school: 'feature', level: 0, isCoreFeature: true,
    usesSpellSaveDc: true, costType: 'superiority', diceCost: 1, actionType: 'action', type: 'turn_undead',
    range: 0, aoeShape: 'radius3', saveStat: 'wis', saveDc: 13, duration: 10, durationText: '1 分鐘 (10 輪) · 短休／長休恢復',
    desc: '【引導神力 · 主要動作 · 自身 30 呎】30 呎內不死生物須過感知豁免，失敗者被驅散逃離 10 輪（受傷終止）；Lv.5 起豁免失敗的 CR ≤ 1/2 不死生物直接被摧毀。'
  }),
  defineEntry('c_preserve_life', {
    name: '引導神力：生命保存 (Preserve Life)', icon: 'fa-heart-circle-plus', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'life',
    costType: 'superiority', diceCost: 1, actionType: 'action', type: 'preserve_life', range: 6, targetSelfOnly: true,
    duration: 0, durationText: '即時分配 5 × 牧師等級 HP',
    desc: '【生命領域 Lv.2 引導神力 · 主要動作 · 30 呎】將總計 5 × 牧師等級 HP 分配給 30 呎內受傷友軍（單體不超過半血上限）。'
  }),
  defineEntry('c_warding_flare', {
    name: '守禦閃光 (Warding Flare)', icon: 'fa-sun', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'light',
    actionType: 'reaction', type: 'passive', range: 6,
    desc: '【光明領域 Lv.1 · 反應 · 感知調整值次／長休】30 呎內可見敵軍對你發動攻擊時，消耗反應使對方該次攻擊承受劣勢。'
  }),
  defineEntry('c_radiance_of_the_dawn', {
    name: '引導神力：黎明之光 (Radiance of the Dawn)', icon: 'fa-burst', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'light',
    usesSpellSaveDc: true, costType: 'superiority', diceCost: 1, actionType: 'action', type: 'radiance_of_dawn',
    range: 0, aoeShape: 'radius3', saveStat: 'con', saveDc: 13, halfOnSave: true, dice: { count: 2, sides: 10, dmgType: '光耀' },
    ignoreAllies: true, duration: 0, durationText: '即時 30 呎光耀爆發',
    desc: '【光明領域 Lv.2 引導神力 · 主要動作 · 30 呎】驅散 30 呎內魔法黑暗，範圍內敵軍體質豁免失敗受 2d10 + 牧師等級光耀傷，成功減半。'
  }),
  defineEntry('c_charm_animals_plants', {
    name: '引導神力：魅惑動植物 (Charm Animals & Plants)', icon: 'fa-leaf', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'nature',
    usesSpellSaveDc: true, costType: 'superiority', diceCost: 1, actionType: 'action', type: 'charm_animals_plants',
    range: 0, aoeShape: 'radius3', saveStat: 'wis', saveDc: 13, duration: 10, durationText: '10 輪（受傷終止）',
    desc: '【自然領域 Lv.2 引導神力 · 主要動作 · 30 呎】使 30 呎內野獸與植物進行感知豁免，失敗者被你魅惑 1 分鐘（受傷終止）。'
  }),
  defineEntry('c_wrath_of_the_storm', {
    name: '風暴之怒 (Wrath of the Storm)', icon: 'fa-bolt', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'tempest',
    actionType: 'reaction', type: 'passive', range: 1,
    desc: '【風暴領域 Lv.1 · 反應 · 感知調整值次／長休】被 5 呎內敵軍命中時，消耗反應迫使對方敏捷豁免，失敗受 2d8 閃電或雷鳴傷害，成功減半。'
  }),
  defineEntry('c_destructive_wrath', {
    name: '引導神力：毀滅狂怒 (Destructive Wrath)', icon: 'fa-cloud-bolt', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'tempest',
    actionType: 'passive', type: 'passive',
    desc: '【風暴領域 Lv.2 引導神力】造成閃電或雷鳴傷害時，可消耗 1 次引導神力直接將傷害骰取最大值。'
  }),
  defineEntry('c_war_priest', {
    name: '戰爭祭司 (War Priest)', icon: 'fa-sword', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'war',
    actionType: 'bonus', requiresAttackAction: true, type: 'war_priest_attack', range: 1, duration: 0, durationText: '感知調整值次／長休',
    desc: '【戰爭領域 Lv.1 · 附贈動作 · 感知調整值次／長休】執行攻擊動作後，可用附贈動作進行 1 次額外武器攻擊。'
  }),
  defineEntry('c_guided_strike', {
    name: '引導神力：導引打擊 (Guided Strike)', icon: 'fa-crosshairs', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'war',
    actionType: 'passive', type: 'passive',
    desc: '【戰爭領域 Lv.2 引導神力】進行攻擊檢定時，可消耗 1 次引導神力為本次攻擊獲得 +10 命中加值。'
  }),

  // 4. 德魯伊
  defineEntry('dr_wild_shape', {
    name: '荒野形態 (Wild Shape)', icon: 'fa-paw', school: 'feature', level: 0, isCoreFeature: true,
    costType: 'superiority', diceCost: 1, actionType: 'action', type: 'wild_shape', range: 0, targetSelfOnly: true,
    duration: 99, durationText: '整場戰鬥 · 2 次／短休或長休',
    desc: '【荒野形態 · 2 次／短休或長休】變身為可用 CR 上限內的野獸（大地結社主要動作：Lv.2–3 CR 1/4、Lv.4–5 CR 1/2；月亮結社附贈動作：最高 CR 1）。'
  }),
  defineEntry('dr_combat_wild_heal', {
    name: '戰鬥荒野形態：法術自癒', icon: 'fa-heart-pulse', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'moon',
    actionType: 'bonus', requiresWildShape: true, type: 'moon_wild_heal', range: 0, targetSelfOnly: true,
    duration: 0, durationText: '需處於荒野形態 · 附贈動作',
    desc: '【月亮結社 Lv.2 · 附贈動作 · 變身期間】消耗 1 個法術位，每法術環階恢復 1d8 點野獸形態生命值。'
  }),
  defineEntry('dr_land_arctic', {
    name: '大地結社：極地 (Arctic)', icon: 'fa-snowflake', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'arctic',
    spells: ['hold_person', 'spike_growth', 'sleet_storm', 'slow'],
    desc: '【極地地形】Lv.3 永遠準備《人類定身術》《荊棘叢生》；Lv.5 永遠準備《雪雨暴》《緩慢術》。'
  }),
  defineEntry('dr_land_coast', {
    name: '大地結社：海岸 (Coast)', icon: 'fa-water', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'coast',
    spells: ['mirror_image', 'misty_step'],
    desc: '【海岸地形】Lv.3 永遠準備《鏡影術》《迷蹤步》。'
  }),
  defineEntry('dr_land_desert', {
    name: '大地結社：沙漠 (Desert)', icon: 'fa-sun', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'desert',
    spells: ['blur', 'silence', 'protection_from_energy'],
    desc: '【沙漠地形】Lv.3 永遠準備《朦朧術》《沉默術》；Lv.5 永遠準備《防護能量》。'
  }),
  defineEntry('dr_land_forest', {
    name: '大地結社：森林 (Forest)', icon: 'fa-tree', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'forest',
    spells: ['barkskin', 'call_lightning'],
    desc: '【森林地形】Lv.3 永遠準備《樹膚術》；Lv.5 永遠準備《召雷術》。'
  }),
  defineEntry('dr_land_grassland', {
    name: '大地結社：草原 (Grassland)', icon: 'fa-wind', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'grassland',
    spells: ['invisibility', 'daylight', 'haste'],
    desc: '【草原地形】Lv.3 永遠準備《隱形術》；Lv.5 永遠準備《晝明術》《加速術》。'
  }),
  defineEntry('dr_land_mountain', {
    name: '大地結社：山地 (Mountain)', icon: 'fa-mountain', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'mountain',
    spells: ['spike_growth', 'lightning_bolt'],
    desc: '【山地地形】Lv.3 永遠準備《荊棘叢生》；Lv.5 永遠準備《閃電束》。'
  }),
  defineEntry('dr_land_swamp', {
    name: '大地結社：沼澤 (Swamp)', icon: 'fa-droplet', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'swamp',
    spells: ['darkness', 'melf_acid_arrow', 'stinking_cloud'],
    desc: '【沼澤地形】Lv.3 永遠準備《黑暗術》《馬友強酸箭》；Lv.5 永遠準備《臭雲術》。'
  }),
  defineEntry('dr_land_underdark', {
    name: '大地結社：幽暗地域 (Underdark)', icon: 'fa-spider', school: 'feature', level: 0, subclassId: 'land',
    actionType: 'passive', type: 'passive', choiceGroup: 'landTerrain', terrainId: 'underdark',
    spells: ['web', 'stinking_cloud'],
    desc: '【幽暗地域地形】Lv.3 永遠準備《蛛網術》；Lv.5 永遠準備《臭雲術》。'
  }),

  // 5. 戰士核心與 15 項保留戰技（已徹底移除繳械攻擊、武器邦定）
  defineEntry('f_surge', {
    name: '動作如潮 (Action Surge)', icon: 'fa-bolt', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'free', costType: 'encounter', type: 'action_surge', range: 0, duration: 0, durationText: '1 次／短休或長休',
    desc: '【不需動作 · 1 次／短休或長休】在自己回合額外獲得 1 個主要動作。'
  }),
  defineEntry('f_second_wind', {
    name: '回氣 (Second Wind)', icon: 'fa-heart-pulse', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', costType: 'encounter', type: 'self_heal', range: 0, dice: { count: 1, sides: 10, dmgType: '治療' },
    healByLevel: true, healMod: 3, duration: 0, durationText: '1 次／短休或長休',
    desc: '【附贈動作 · 1 次／短休或長休】恢復 1d10 + 戰士等級 HP（不超過生命值上限）。'
  }),
  ...[
    { id: 'f_maneuver_commanders', name: '戰技：指揮官打擊', icon: 'fa-people-group', actionType: 'action_and_bonus', type: 'commander_strike', maneuverAllyAttack: true, range: 6, desc: '放棄 1 次攻擊並用附贈動作，讓一名盟友用反應進行 1 次武器攻擊並加上戰技骰傷害。' },
    { id: 'f_maneuver_distracting', name: '戰技：擾亂打擊', icon: 'fa-eye-slash', actionType: 'action', type: 'attack', applyStatusOnHit: { id: 'distracted', name: '擾亂 (下次被攻優勢)', duration: 2, nextAttackAdvantage: true }, desc: '命中加戰技骰傷害，下一次對該目標的攻擊檢定獲得優勢。' },
    { id: 'f_maneuver_evasive', name: '戰技：閃避步法', icon: 'fa-person-running', actionType: 'free', type: 'evasive_footwork', maneuverMovement: true, desc: '移動時擲戰技骰並加入 AC，直到停止移動。' },
    { id: 'f_maneuver_feinting', name: '戰技：佯攻', icon: 'fa-mask', actionType: 'bonus', type: 'feinting_attack', range: 1, desc: '附贈動作消耗 1 顆戰技骰，使本回合對 5 呎內一名目標下次攻擊獲得優勢並加上戰技骰傷害。' },
    { id: 'f_maneuver_goading', name: '戰技：挑釁攻擊', icon: 'fa-bullhorn', actionType: 'action', type: 'attack_save', saveStat: 'wis', applyStatus: { id: 'goaded', name: '受挑釁 (攻他者劣勢)', duration: 2, goaded: true }, desc: '命中加戰技骰傷害，目標感知豁免失敗則直到你下回合結束前攻擊除你以外目標承受劣勢。' },
    { id: 'f_maneuver_lunging', name: '戰技：突刺攻擊', icon: 'fa-arrow-right', actionType: 'action', type: 'attack', maneuverRangeBonus: 1, desc: '近戰武器攻擊觸及增加 5 呎（變 2 格），命中加戰技骰傷害。' },
    { id: 'f_maneuver_maneuvering', name: '戰技：機動打擊', icon: 'fa-person-walking-arrow-right', actionType: 'action', type: 'attack', maneuverAllyMove: true, desc: '命中加戰技骰傷害，使一名盟友可用反應移動最多一半速度且不觸發原目標借機攻擊。' },
    { id: 'f_maneuver_menacing', name: '戰技：威嚇攻擊', icon: 'fa-face-angry', actionType: 'action', type: 'attack_save', saveStat: 'wis', applyStatus: { id: 'frightened', name: '恐懼', duration: 2, frightened: true }, desc: '命中加戰技骰傷害，目標感知豁免失敗則陷入恐懼（Frightened）直到你下回合結束。' },
    { id: 'f_maneuver_parry', name: '戰技：格擋', icon: 'fa-shield', actionType: 'reaction', type: 'passive', maneuverReaction: true, desc: '被近戰攻擊傷害時消耗反應，減少「戰技骰 + 敏捷調整值」點傷害。' },
    { id: 'f_maneuver_precision', name: '戰技：精準攻擊', icon: 'fa-crosshairs', actionType: 'action', type: 'attack', maneuverAttackBonusDie: true, desc: '進行武器攻擊檢定時，將戰技骰加入攻擊檢定結果（未命中時亦可觸發反應補骰）。' },
    { id: 'f_maneuver_push', name: '戰技：推撞攻擊', icon: 'fa-hand', actionType: 'action', type: 'attack_save', saveStat: 'str', pushDistance: 3, desc: '命中加戰技骰傷害，大型或更小目標力量豁免失敗則被推離最多 15 呎（3 格）。' },
    { id: 'f_maneuver_rally', name: '戰技：集結', icon: 'fa-heart', actionType: 'bonus', type: 'rally', range: 6, desc: '附贈動作使一名盟友獲得「戰技骰 + 魅力調整值」點暫時生命值。' },
    { id: 'f_maneuver_riposte', name: '戰技：反擊', icon: 'fa-reply', actionType: 'reaction', type: 'passive', maneuverReaction: true, desc: '生物對你發動近戰攻擊未命中時，消耗反應進行一次近戰武器攻擊並加上戰技骰傷害。' },
    { id: 'f_maneuver_sweeping', name: '戰技：橫掃攻擊', icon: 'fa-arrows-left-right', actionType: 'action', type: 'attack', maneuverSweep: true, desc: '近戰命中時，對原目標 5 呎內另一名敵軍造成等於戰技骰數值的傷害（若原攻擊檢定亦能命中該敵軍）。' },
    { id: 'f_maneuver_trip', name: '戰技：摔絆攻擊', icon: 'fa-person-falling', actionType: 'action', type: 'attack_save', saveStat: 'str', applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }, desc: '命中加戰技骰傷害，大型或更小目標力量豁免失敗則倒地（Prone）。' }
  ].map(m => defineEntry(m.id, {
    ...m,
    school: 'feature',
    level: 0,
    subclassId: 'battle_master',
    fighterChoiceGroup: 'battleMasterManeuver',
    isBattleMasterManeuver: true,
    costType: 'superiority',
    diceCost: 1,
    superiorityDie: true,
    dice: { count: 1, sides: 8 },
    duration: 0
  })),

  // 6. 武僧核心與宗門（已移除輕身墜落與指定法術）
  defineEntry('mk_martial_arts', {
    name: '武術：徒手打擊 (Martial Arts)', icon: 'fa-hand-back-fist', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', requiresAttackAction: true, type: 'attack', range: 1, atkMod: 5, dice: { count: 1, sides: 4, mod: 3, dmgType: '鈍擊' },
    isUnarmedStrike: true, duration: 0, durationText: '即時追擊',
    desc: '【附贈動作 · 觸及 5 呎】執行攻擊動作後可免費追加 1 次徒手打擊（武術骰 Lv.1–4 為 1d4、Lv.5 升為 1d6）。'
  }),
  defineEntry('mk_flurry', {
    name: '疾風連擊 (Flurry of Blows)', icon: 'fa-hands-clapping', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', requiresAttackAction: true, costType: 'superiority', diceCost: 1, type: 'monk_flurry',
    range: 1, atkMod: 5, dice: { count: 1, sides: 4, mod: 3, dmgType: '鈍擊' }, isUnarmedStrike: true, saveStat: 'dex', saveDc: 13,
    duration: 0, durationText: '即時 2 次徒手打擊',
    applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true },
    desc: '【附贈動作 · 消耗 1 氣 · 攻擊動作後】進行 2 次徒手打擊（Lv.5 升 1d6）；散打宗命中時可附加倒地、推離 15 呎或禁止反應。'
  }),
  defineEntry('mk_patient_defense', {
    name: '專注防禦 (Patient Defense)', icon: 'fa-yin-yang', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', costType: 'superiority', diceCost: 1, type: 'dodge', range: 0, duration: 1, durationText: '持續 1 輪',
    desc: '【附贈動作 · 消耗 1 氣 · 直到下回合開始】執行閃避（Dodge）：可見攻擊者對你承受劣勢，敏捷豁免獲得優勢。'
  }),
  defineEntry('mk_step_wind', {
    name: '踏風步 (Step of the Wind)', icon: 'fa-wind', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', costType: 'superiority', diceCost: 1, type: 'monk_step', range: 0, duration: 1, durationText: '持續本回合',
    desc: '【附贈動作 · 消耗 1 氣 · 本回合】執行撤離（Disengage）或疾走（Dash），本回合跳躍距離翻倍。'
  }),
  defineEntry('mk_deflect_missiles', {
    name: '撥擋飛箭 (Deflect Missiles)', icon: 'fa-hand', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'reaction', type: 'passive',
    desc: '【武僧 Lv.3 · 反應】被遠程武器命中時減傷 1d10 + 敏捷調整值 + 武僧等級；降至 0 傷時可再花 1 氣反擲回去。'
  }),
  defineEntry('mk_stunning_strike', {
    name: '震懾拳 (Stunning Strike)', icon: 'fa-bolt', school: 'feature', level: 0, minLevel: 5, isCoreFeature: true,
    actionType: 'passive', type: 'passive',
    desc: '【武僧 Lv.5 · 命中時消耗 1 氣】近戰武器或徒手命中時可消耗 1 氣，迫使目標過體質豁免，失敗陷入震懾直到你下回合結束。'
  }),
  defineEntry('mk_shadow_darkness', {
    name: '暗影之術：黑暗術 (Darkness)', icon: 'fa-moon', school: 'evocation', level: 0, isCoreFeature: true, subclassId: 'shadow',
    isKiSpell: true, isSpell: true, costType: 'superiority', diceCost: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 12, aoeShape: 'radius15', saveStat: 'con', saveDc: 13,
    persistentZone: 'darkness', zoneDuration: 10, duration: 10, durationText: '專注 · 2 氣',
    applyStatus: { id: 'darkness', name: '黑暗遮蔽', duration: 2, blinded: true },
    desc: '【暗影宗 Lv.3 · 主要動作 · 2 氣 · 專注】消耗 2 點氣施放《黑暗術》（15 呎半徑魔法黑暗區域）。'
  }),
  defineEntry('mk_shadow_silence', {
    name: '暗影之術：沉默術 (Silence)', icon: 'fa-volume-xmark', school: 'illusion', level: 0, isCoreFeature: true, subclassId: 'shadow',
    isKiSpell: true, isSpell: true, costType: 'superiority', diceCost: 2, concentration: true,
    actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'radius20', saveStat: 'con', saveDc: 13,
    persistentZone: 'silence', zoneDuration: 10, duration: 10, durationText: '專注 · 2 氣',
    applyStatus: { id: 'silenced', name: '沉默 (耳聾/禁言法術)', duration: 2, deafened: true, silenced: true },
    desc: '【暗影宗 Lv.3 · 主要動作 · 2 氣 · 專注】消耗 2 點氣施放《沉默術》（20 呎半徑無聲區域）。'
  }),
  defineEntry('mk_elem_fire_snake', {
    name: '火蛇之牙 (Fangs of the Fire Snake)', icon: 'fa-fire', school: 'feature', level: 0, subclassId: 'four_elements',
    choiceGroup: 'monkElementalDiscipline', actionType: 'free', costType: 'superiority', diceCost: 1,
    type: 'buff', range: 0, targetSelfOnly: true, duration: 1, durationText: '本回合 · 1 氣（命中可加 1 氣 +1d10）',
    applyStatus: { id: 'fire_snake', name: '🔥火蛇之牙 (徒手3格/火傷)', duration: 1, fireSnakeReach: 2 },
    desc: '【四象宗元素法門 · 1 氣】本回合徒手打擊觸及增加 10 呎（變 3 格）並改造成火焰傷害；命中後可再花 1 氣額外造成 1d10 火焰傷。'
  }),
  defineEntry('mk_elem_four_thunders', {
    name: '四方風拳 (Fist of Four Thunders)', icon: 'fa-wave-square', school: 'evocation', level: 0, subclassId: 'four_elements',
    choiceGroup: 'monkElementalDiscipline', isKiSpell: true, isSpell: true, usesKiSaveDc: true, costType: 'superiority', diceCost: 2,
    actionType: 'action', type: 'aoe_save', range: 1, aoeShape: 'cube15_self', saveStat: 'con', saveDc: 13, halfOnSave: true,
    pushDistance: 2, dice: { count: 2, sides: 8, dmgType: '雷鳴' }, duration: 0, durationText: '即時 · 2 氣',
    desc: '【四象宗元素法門 · 主要動作 · 2 氣】消耗 2 點氣施放《雷鳴波》（15 呎立方體 2d8 雷鳴傷並推離 10 呎）。'
  }),
  defineEntry('mk_elem_unbroken_air', {
    name: '不破之氣拳 (Fist of Unbroken Air)', icon: 'fa-wind', school: 'feature', level: 0, subclassId: 'four_elements',
    choiceGroup: 'monkElementalDiscipline', usesKiSaveDc: true, costType: 'superiority', diceCost: 2, kiUpcastDice: { sides: 10 },
    actionType: 'action', type: 'save_dmg', range: 6, saveStat: 'str', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 10, dmgType: '鈍擊' }, pushDistance: 4, duration: 0, durationText: '即時 · 2 氣（Lv.5 可花 3 氣升 4d10）',
    applyStatusOnFail: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true },
    desc: '【四象宗元素法門 · 主要動作 · 2 氣 · 射程 30 呎】目標過力量豁免，失敗受 3d10 鈍擊傷、推離最多 20 呎並倒地；成功減半。Lv.5 可加 1 氣 +1d10。'
  }),
  defineEntry('mk_elem_gale_spirits', {
    name: '熾焰迅襲 (Rush of the Gale Spirits)', icon: 'fa-wind', school: 'evocation', level: 0, subclassId: 'four_elements',
    choiceGroup: 'monkElementalDiscipline', isKiSpell: true, isSpell: true, usesKiSaveDc: true, costType: 'superiority', diceCost: 2,
    concentration: true, actionType: 'action', type: 'aoe_save', range: 6, aoeShape: 'line60', saveStat: 'str', saveDc: 13,
    pushDistance: 3, duration: 10, durationText: '專注 · 2 氣',
    desc: '【四象宗元素法門 · 主要動作 · 2 氣 · 專注】消耗 2 點氣施放《造風術》（60 呎狂風直線推離 15 呎）。'
  }),
  defineEntry('mk_elem_cinder_strike', {
    name: '無影火 (Sweeping Cinder Strike)', icon: 'fa-fire', school: 'evocation', level: 0, subclassId: 'four_elements',
    choiceGroup: 'monkElementalDiscipline', isKiSpell: true, isSpell: true, usesKiSaveDc: true, costType: 'superiority', diceCost: 2,
    actionType: 'action', type: 'aoe_save', range: 3, aoeShape: 'cone15', saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 6, dmgType: '火焰' }, duration: 0, durationText: '即時 · 2 氣',
    desc: '【四象宗元素法門 · 主要動作 · 2 氣】消耗 2 點氣施放《燃燒之手》（15 呎錐形 3d6 火焰傷害）。'
  }),
  defineEntry('mk_elem_water_whip', {
    name: '水鞭 (Water Whip)', icon: 'fa-water', school: 'feature', level: 0, subclassId: 'four_elements',
    choiceGroup: 'monkElementalDiscipline', usesKiSaveDc: true, costType: 'superiority', diceCost: 2, kiUpcastDice: { sides: 10 },
    actionType: 'bonus', type: 'water_whip', range: 6, saveStat: 'dex', saveDc: 13, halfOnSave: true,
    dice: { count: 3, sides: 10, dmgType: '鈍擊' }, pullDistance: 5, duration: 0, durationText: '附贈動作 · 2 氣（Lv.5 可花 3 氣升 4d10）',
    desc: '【四象宗元素法門 · 附贈動作 · 2 氣 · 射程 30 呎】目標過敏捷豁免，失敗受 3d10 鈍擊傷並可選擇令其倒地或拉近最多 25 呎；成功減半。Lv.5 可加 1 氣 +1d10。'
  }),

  // 7. 聖武士核心與 3 大誓言引導神力（已移除神聖感知）
  defineEntry('pl_divine_smite', {
    name: '至聖斬 (Divine Smite)', icon: 'fa-sun', school: 'feature', level: 0, isCoreFeature: true,
    slotLevel: 1, actionType: 'free', requiresAttackAction: true, requiresHit: true, type: 'divine_smite', range: 1,
    dice: { count: 2, sides: 8, dmgType: '光耀' }, extraDice: { count: 2, sides: 8 }, extraDmgType: '光耀',
    duration: 0, durationText: '近戰命中時追加',
    desc: '【近戰武器命中時 · 消耗 1 個法術位】額外造成光耀傷害（1 環 2d8、2 環 3d8；目標為不死生物或邪魔額外 +1d8）。'
  }),
  defineEntry('pl_lay_on_hands', {
    name: '聖療 (Lay on Hands)', icon: 'fa-hands-holding-child', school: 'feature', level: 0, isCoreFeature: true,
    costType: 'pool', actionType: 'action', type: 'lay_on_hands', range: 1, duration: 0, durationText: '5×等級治療池（長休恢復）',
    desc: '【主要動作 · 觸碰】消耗聖療池任意點數恢復等量 HP；或花費 5 點淨化中毒／治癒疾病。'
  }),
  defineEntry('pl_sacred_weapon', {
    name: '引導神力：神聖武器 (Sacred Weapon)', icon: 'fa-wand-magic', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'devotion',
    costType: 'channel_divinity', actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true,
    duration: 10, durationText: '10 輪 · 1 次／短休或長休',
    applyStatus: { id: 'sacred_wpn', name: '神聖武器 (+魅力命中)', duration: 10, atkBonusFromCha: true },
    desc: '【奉獻誓言引導神力 · 主要動作 · 1 次／短休或長休】接下來 1 分鐘內，武器攻擊檢定加上你的魅力調整值（最低 +1），且視為魔法武器並散發強光。'
  }),
  defineEntry('pl_turn_unholy', {
    name: '引導神力：驅散邪惡 (Turn the Unholy)', icon: 'fa-cross', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'devotion',
    usesSpellSaveDc: true, costType: 'channel_divinity', actionType: 'action', type: 'turn_creature_types',
    targetTypes: ['fiend', 'undead'], range: 0, aoeShape: 'radius3', saveStat: 'wis', saveDc: 13,
    duration: 10, durationText: '10 輪 · 1 次／短休或長休',
    desc: '【奉獻誓言引導神力 · 主要動作 · 自身 30 呎】30 呎內邪魔與不死生物進行感知豁免，失敗者被驅散逃離 1 分鐘（受傷終止）。'
  }),
  defineEntry('pl_natures_wrath', {
    name: '引導神力：自然之怒 (Nature\'s Wrath)', icon: 'fa-seedling', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'ancients',
    usesSpellSaveDc: true, costType: 'channel_divinity', actionType: 'action', type: 'save_status',
    range: 2, saveStat: 'str', bestOfStrOrDex: true, saveDc: 13, duration: 10, durationText: '10 輪 · 1 次／短休或長休',
    applyStatus: { id: 'restrained', name: '自然之怒束縛', duration: 10, restrained: true, rooted: true, incomingAdvantage: true, attackDisadvantage: true, dexSaveDisadvantage: true, escapeDc: 13, repeatSave: 'str' },
    desc: '【古賢誓言引導神力 · 主要動作 · 射程 10 呎】幽靈藤蔓纏繞目標，其過力量或敏捷豁免（取較高），失敗被束縛 1 分鐘（回合結束可重複豁免）。'
  }),
  defineEntry('pl_turn_faithless', {
    name: '引導神力：驅散背信者 (Turn the Faithless)', icon: 'fa-leaf', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'ancients',
    usesSpellSaveDc: true, costType: 'channel_divinity', actionType: 'action', type: 'turn_creature_types',
    targetTypes: ['fey', 'fiend'], range: 0, aoeShape: 'radius3', saveStat: 'wis', saveDc: 13,
    duration: 10, durationText: '10 輪 · 1 次／短休或長休',
    desc: '【古賢誓言引導神力 · 主要動作 · 自身 30 呎】30 呎內精類與邪魔進行感知豁免，失敗者被驅散逃離 1 分鐘（受傷終止）。'
  }),
  defineEntry('pl_vow_of_enmity', {
    name: '引導神力：仇敵誓約 (Vow of Enmity)', icon: 'fa-crosshairs', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'vengeance',
    costType: 'channel_divinity', actionType: 'bonus', type: 'vow_of_enmity', range: 2,
    duration: 10, durationText: '10 輪 · 1 次／短休或長休',
    applyStatus: { id: 'vow_of_enmity', name: '⚔️仇敵誓約 (受聖武士攻擊優勢)', duration: 10, vowEnmityTarget: true },
    desc: '【復仇誓言引導神力 · 附贈動作 · 射程 10 呎】鎖定一名敵軍為宿敵，接下來 1 分鐘內你對該目標的所有攻擊檢定均獲得優勢。'
  }),
  defineEntry('pl_abjure_enemy', {
    name: '引導神力：放逐仇敵 (Abjure Enemy)', icon: 'fa-gavel', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'vengeance',
    usesSpellSaveDc: true, costType: 'channel_divinity', actionType: 'action', type: 'abjure_enemy',
    range: 12, saveStat: 'wis', saveDc: 13, duration: 10, durationText: '10 輪 · 1 次／短休或長休',
    desc: '【復仇誓言引導神力 · 主要動作 · 射程 60 呎】目標過感知豁免（邪魔與不死生物承受劣勢），失敗陷入恐懼且速度降為 0（受傷終止）；成功則速度減半。'
  }),

  // 8. 遊俠獵人之掠與馴獸師 8 種野獸夥伴（已移除宿敵、自然探索者、原初意識）
  defineEntry('rn_prey_colossus', {
    name: '獵人之掠：巨像殺手 (Colossus Slayer)', icon: 'fa-crosshairs', school: 'feature', level: 0, subclassId: 'hunter',
    actionType: 'passive', type: 'passive', choiceGroup: 'hunterPrey', hunterPrey: 'colossus_slayer',
    desc: '【獵人 Lv.3】每回合限一次，武器攻擊命中當前 HP 低於上限的生物時，額外造成 1d8 武器傷害。'
  }),
  defineEntry('rn_prey_giant_killer', {
    name: '獵人之掠：巨人殺手 (Giant Killer)', icon: 'fa-sword', school: 'feature', level: 0, subclassId: 'hunter',
    actionType: 'reaction', type: 'passive', choiceGroup: 'hunterPrey', hunterPrey: 'giant_killer',
    desc: '【獵人 Lv.3 · 反應】5 呎內大型或更大（含精英／頭目）生物對你發動攻擊（無論命中與否），消耗反應對其發動 1 次武器攻擊。'
  }),
  defineEntry('rn_prey_horde_breaker', {
    name: '獵人之掠：群體破壞者 (Horde Breaker)', icon: 'fa-arrows-split-up-and-left', school: 'feature', level: 0, subclassId: 'hunter',
    actionType: 'passive', type: 'passive', choiceGroup: 'hunterPrey', hunterPrey: 'horde_breaker',
    desc: '【獵人 Lv.3】每回合限一次，武器攻擊後可免費使用同一把武器，對原目標 5 呎內且在你射程內的另一名敵軍發動 1 次額外攻擊。'
  }),
  ...RANGER_BEAST_COMPANIONS.map(beast => defineEntry(beast.choiceId, {
    name: `野獸夥伴：${beast.name}`, icon: beast.icon || 'fa-paw', school: 'feature', level: 0, subclassId: 'beast_master',
    actionType: 'passive', type: 'passive', choiceGroup: 'rangerCompanion', companionId: beast.id,
    desc: `【馴獸師 Lv.3 · ${beast.size} · ${beast.crLabel}】基礎 AC ${beast.baseAc}+熟練 · 基礎 HP ${beast.baseHp}（至少 4×遊俠等級） · ${beast.speedText} · ${beast.traits.join('；')}。`
  })),
  defineEntry('rn_command_companion', {
    name: '命令野獸夥伴攻擊 (Command Companion)', icon: 'fa-paw', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'beast_master',
    actionType: 'action', type: 'command_companion', range: 0, targetSelfOnly: false, duration: 0,
    durationText: '主要動作（或 Lv.5 額外攻擊其中 1 次）· 立即指揮野獸攻擊',
    desc: '【馴獸師 Lv.3 · PHB p.93】野獸夥伴在自己回合僅能移動與閃避。遊俠消耗主要動作（或 Lv.5 額外攻擊其中 1 次）點擊此技能，立即高亮野獸夥伴觸及範圍內的敵軍並由野獸夥伴立刻發動攻擊（命中與傷害皆加上遊俠熟練加值）。'
  }),

  // 9. 盜賊核心與 2 大保留範型（已徹底移除刺客、專精、盜賊黑話）
  defineEntry('r_cunning_disengage', {
    name: '靈巧撤離 (Cunning Disengage)', icon: 'fa-person-running', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', type: 'disengage', range: 0, duration: 1, durationText: '持續本回合',
    desc: '【靈巧動作 · 附贈動作】本回合你的移動不會引發借機攻擊。'
  }),
  defineEntry('r_cunning_dash', {
    name: '靈巧疾走 (Cunning Dash)', icon: 'fa-wind', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', type: 'dash', range: 0, duration: 1, durationText: '持續本回合',
    desc: '【靈巧動作 · 附贈動作】額外獲得等同速度的移動力。'
  }),
  defineEntry('r_cunning_hide', {
    name: '靈巧躲藏 (Cunning Hide)', icon: 'fa-user-secret', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', type: 'buff', range: 0, targetSelfOnly: true, duration: 1, durationText: '隱藏至下次攻擊',
    applyStatus: { id: 'hidden', name: '🥷潛行隱藏 (下次攻擊優勢)', duration: 2, nextAttackAdvantage: true, incomingDisadvantage: true },
    desc: '【靈巧動作 · 附贈動作】潛入暗影躲藏，你下一次攻擊檢定獲得優勢（可直接觸發偷襲），且敵人攻擊承受劣勢直至你現身。'
  }),
  defineEntry('r_uncanny_dodge', {
    name: '直覺閃避 (Uncanny Dodge)', icon: 'fa-shield-halved', school: 'feature', level: 0, minLevel: 5, isCoreFeature: true,
    actionType: 'reaction', type: 'passive',
    desc: '【盜賊 Lv.5 · 反應】被可見攻擊者命中時，消耗反應使該次攻擊造成的傷害減半。'
  }),
  defineEntry('r_fast_hands', {
    name: '快手：急速飲藥／道具 (Fast Hands)', icon: 'fa-flask', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'thief',
    actionType: 'bonus', type: 'fast_hands_heal', range: 1, duration: 0, durationText: '附贈動作 · 使用物件／急救',
    desc: '【竊賊 Lv.3 · 附贈動作】以快手迅速使用物件：可消耗附贈動作對自己或相鄰友軍使用治療藥水（無藥水時可急速包紮恢復 1d4+敏捷調整值 HP，每場 1 次）。'
  }),
  defineEntry('r_second_story_work', {
    name: '飛簷走壁 (Second-Story Work)', icon: 'fa-person-running', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'thief',
    actionType: 'passive', type: 'passive',
    desc: '【竊賊 Lv.3】攀爬不消耗額外移動力，助跑跳遠距離增加敏捷調整值呎數（戰棋中基礎移動速度 +1 格）。'
  }),

  // 10. 術士魔力泉源、7 種保留超魔（已移除精妙法術）與 2 大起源
  defineEntry('sr_font_of_magic', {
    name: '魔力泉源：法術位轉化 (Font of Magic)', icon: 'fa-arrows-rotate', school: 'feature', level: 0, isCoreFeature: true,
    actionType: 'bonus', type: 'font_of_magic', range: 0, targetSelfOnly: true, duration: 0, durationText: '附贈動作 · 術法點 ↔ 法術位',
    desc: '【術士 Lv.2 · 附贈動作】進行術法點與法術位雙向轉化：花費術法點創造法術位（1 環 2 點、2 環 3 點、3 環 5 點），或拆解法術位回復等於環階的術法點。'
  }),
  defineEntry('sr_meta_quickened', {
    name: '超魔：瞬發法術 (Quickened · 2 SP)', icon: 'fa-bolt', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', sorcererChoiceGroup: 'metamagic', metamagicId: 'quickened', spCost: 2,
    desc: '【2 術法點】將施法時間為主要動作的法術改為附贈動作施放。'
  }),
  defineEntry('sr_meta_twinned', {
    name: '超魔：孿生法術 (Twinned · 環階 SP)', icon: 'fa-circle-nodes', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', sorcererChoiceGroup: 'metamagic', metamagicId: 'twinned', spCost: 1,
    desc: '【法術環階點數／戲法 1 點】使單體法術同時指定射程內的第二名目標。'
  }),
  defineEntry('sr_meta_careful', {
    name: '超魔：謹慎法術 (Careful · 1 SP)', icon: 'fa-shield-heart', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', sorcererChoiceGroup: 'metamagic', metamagicId: 'careful', spCost: 1,
    desc: '【1 術法點】施放豁免範圍法術時，保護最多魅力調整值名友軍自動通過豁免。'
  }),
  defineEntry('sr_meta_distant', {
    name: '超魔：遠程法術 (Distant · 1 SP)', icon: 'fa-arrows-left-right', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', sorcererChoiceGroup: 'metamagic', metamagicId: 'distant', spCost: 1,
    desc: '【1 術法點】法術射程翻倍（觸碰法術變為 30 呎／6 格）。'
  }),
  defineEntry('sr_meta_empowered', {
    name: '超魔：強效法術 (Empowered · 1 SP)', icon: 'fa-fire-flame-curved', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', sorcererChoiceGroup: 'metamagic', metamagicId: 'empowered', spCost: 1,
    desc: '【1 術法點】法術造成傷害時，重骰最多魅力調整值顆最低點數的傷害骰並取新結果。'
  }),
  defineEntry('sr_meta_extended', {
    name: '超魔：延時法術 (Extended · 1 SP)', icon: 'fa-hourglass-half', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', sorcererChoiceGroup: 'metamagic', metamagicId: 'extended', spCost: 1,
    desc: '【1 術法點】持續時間 1 分鐘以上的法術持續輪數翻倍。'
  }),
  defineEntry('sr_meta_heightened', {
    name: '超魔：高階法術 (Heightened · 3 SP)', icon: 'fa-skull', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', sorcererChoiceGroup: 'metamagic', metamagicId: 'heightened', spCost: 3,
    desc: '【3 術法點】指定一名目標在對抗該法術的首次豁免檢定承受劣勢。'
  }),
  defineEntry('sr_dragon_fire', {
    name: '龍族先祖：紅龍／金龍（火焰）', icon: 'fa-dragon', school: 'feature', level: 0, subclassId: 'draconic',
    actionType: 'passive', type: 'passive', choiceGroup: 'draconicAncestry', dragonElement: '火焰',
    desc: '【龍族血脈 Lv.1】傳承紅龍或金龍火焰血脈，龍族強韌使最大 HP 每級 +1、無甲 AC = 13 + 敏。'
  }),
  defineEntry('sr_dragon_lightning', {
    name: '龍族先祖：藍龍／青銅龍（閃電）', icon: 'fa-bolt', school: 'feature', level: 0, subclassId: 'draconic',
    actionType: 'passive', type: 'passive', choiceGroup: 'draconicAncestry', dragonElement: '閃電',
    desc: '【龍族血脈 Lv.1】傳承藍龍或青銅龍閃電血脈，龍族強韌使最大 HP 每級 +1、無甲 AC = 13 + 敏。'
  }),
  defineEntry('sr_dragon_cold', {
    name: '龍族先祖：白龍／銀龍（冷凍）', icon: 'fa-snowflake', school: 'feature', level: 0, subclassId: 'draconic',
    actionType: 'passive', type: 'passive', choiceGroup: 'draconicAncestry', dragonElement: '冷凍',
    desc: '【龍族血脈 Lv.1】傳承白龍或銀龍冷凍血脈，龍族強韌使最大 HP 每級 +1、無甲 AC = 13 + 敏。'
  }),
  defineEntry('sr_dragon_acid', {
    name: '龍族先祖：黑龍／銅龍（酸蝕）', icon: 'fa-flask', school: 'feature', level: 0, subclassId: 'draconic',
    actionType: 'passive', type: 'passive', choiceGroup: 'draconicAncestry', dragonElement: '酸蝕',
    desc: '【龍族血脈 Lv.1】傳承黑龍或銅龍酸蝕血脈，龍族強韌使最大 HP 每級 +1、無甲 AC = 13 + 敏。'
  }),
  defineEntry('sr_dragon_poison', {
    name: '龍族先祖：綠龍（毒素）', icon: 'fa-skull', school: 'feature', level: 0, subclassId: 'draconic',
    actionType: 'passive', type: 'passive', choiceGroup: 'draconicAncestry', dragonElement: '毒素',
    desc: '【龍族血脈 Lv.1】傳承綠龍毒素血脈，龍族強韌使最大 HP 每級 +1、無甲 AC = 13 + 敏。'
  }),
  defineEntry('sr_tides_of_chaos', {
    name: '混沌之潮 (Tides of Chaos)', icon: 'fa-dice-d20', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'wild_magic',
    actionType: 'free', type: 'tides_of_chaos', range: 0, targetSelfOnly: true, duration: 99,
    durationText: '自由動作 · 下次攻擊／豁免優勢（浪湧或長休重置）',
    desc: '【狂野魔法 Lv.1 · 自由動作】主動為下一次攻擊檢定或豁免檢定獲得優勢；使用後下一次施放 1 環以上術士法術將立即觸發 d100 狂野魔法浪湧並重置混沌之潮！'
  }),

  // 11. 邪術師 9 項保留魔能祈喚、3 大魔契恩賜與 2 大保留宗主（已移除舊日支配者）
  defineEntry('wl_pact_chain', {
    name: '魔契恩賜：鎖鏈魔契 (Pact of the Chain)', icon: 'fa-link', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', choiceGroup: 'warlockPactBoon', pactBoon: 'chain',
    desc: '【邪術師 Lv.3】習得《尋獲魔寵》，可額外召喚 4 種進階魔寵（小魔鬼、偽龍、夸塞魔、精類），並可放棄一次攻擊指揮魔寵進攻。'
  }),
  defineEntry('wl_pact_blade', {
    name: '魔契恩賜：刃契魔契 (Pact of the Blade)', icon: 'fa-khanda', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', choiceGroup: 'warlockPactBoon', pactBoon: 'blade',
    desc: '【邪術師 Lv.3】凝聚任意軍用近戰魔法契約武器並自動熟練；Lv.5 可選祈喚《飢渴之刃》獲得額外攻擊。'
  }),
  defineEntry('wl_pact_tome', {
    name: '魔契恩賜：魔典魔契 (Pact of the Tome)', icon: 'fa-book-skull', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', choiceGroup: 'warlockPactBoon', pactBoon: 'tome',
    desc: '【邪術師 Lv.3】獲得暗影魔典，額外習得 3 個跨職業戰鬥戲法（《聖火術》《荊棘之鞭》《惡言相加》）。'
  }),
  defineEntry('wl_chain_find_familiar', {
    name: '鎖鏈魔契：尋獲進階魔寵 (Find Familiar)', icon: 'fa-feather', school: 'conjuration', level: 0, isCoreFeature: true,
    isDomainSpell: true, isSpell: true, requiresPactBoon: 'chain', costType: 'encounter',
    actionType: 'action', type: 'summon_familiar', range: 2, duration: 99, durationText: '不消耗法術位 · 召喚進階魔寵',
    desc: '【鎖鏈魔契 Lv.3 · 主要動作 · 不消耗法術位】召喚小魔鬼、偽龍、夸塞魔、精類或任一標準魔寵並肩作戰！'
  }),
  defineEntry('wl_inv_agonizing', {
    name: '祈喚：苦痛魔爆 (Agonizing Blast)', icon: 'fa-bolt', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', warlockChoiceGroup: 'invocation', invocationId: 'agonizing_blast',
    desc: '【魔能祈喚】《魔能爆》每道光束命中時額外加上你的魅力調整值傷害。'
  }),
  defineEntry('wl_inv_repelling', {
    name: '祈喚：斥力魔爆 (Repelling Blast)', icon: 'fa-arrows-up-down-left-right', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', warlockChoiceGroup: 'invocation', invocationId: 'repelling_blast',
    desc: '【魔能祈喚】《魔能爆》命中生物時，可將其推離你最多 10 呎（2 格）。'
  }),
  defineEntry('wl_inv_spear', {
    name: '祈喚：魔能長矛 (Eldritch Spear)', icon: 'fa-crosshairs', school: 'feature', level: 0,
    actionType: 'passive', type: 'passive', warlockChoiceGroup: 'invocation', invocationId: 'eldritch_spear',
    desc: '【魔能祈喚】《魔能爆》射程延長至 300 呎（60 格，覆蓋整個棋盤）。'
  }),
  defineEntry('wl_inv_armor_of_shadows', {
    name: '祈喚：暗影護甲 (Armor of Shadows)', icon: 'fa-shield', school: 'abjuration', level: 0,
    isSpell: true, isInvocationFeature: true, warlockChoiceGroup: 'invocation', invocationId: 'armor_of_shadows',
    actionType: 'action', type: 'buff', range: 0, targetSelfOnly: true, duration: 99, durationText: '隨意施放 · 8 小時',
    applyStatus: { id: 'mage_armor', name: '暗影護甲 (13+敏)', duration: 99, mageArmor: true },
    desc: '【魔能祈喚 · 隨意施放】可隨意對自己施放《法師護甲》（基礎 AC = 13 + 敏），不消耗契約法術位。'
  }),
  defineEntry('wl_inv_fiendish_vigor', {
    name: '祈喚：邪魔活力 (Fiendish Vigor)', icon: 'fa-heart-pulse', school: 'necromancy', level: 0,
    isSpell: true, isInvocationFeature: true, warlockChoiceGroup: 'invocation', invocationId: 'fiendish_vigor',
    actionType: 'action', type: 'false_life', range: 0, targetSelfOnly: true, duration: 99, durationText: '隨意施放 · 1d4+4 暫時 HP',
    desc: '【魔能祈喚 · 隨意施放】可隨意對自己施放 1 環《虛假生命》（獲得 1d4+4 暫時生命值），不消耗契約法術位。'
  }),
  defineEntry('wl_inv_thief_of_five_fates', {
    name: '祈喚：百面竊賊 (Thief of Five Fates)', icon: 'fa-cloud-bolt', school: 'enchantment', level: 1, minLevel: 5,
    isSpell: true, isInvocationFeature: true, warlockChoiceGroup: 'invocation', invocationId: 'thief_of_five_fates',
    costType: 'encounter', concentration: true, actionType: 'action', type: 'aoe_save', range: 6, aoeShape: 'radius1',
    saveStat: 'cha', saveDc: 13, duration: 10, durationText: 'Lv.5 · 1 次／長休（消耗契約位）',
    applyStatus: { id: 'bane', name: '災禍 (-1d4 攻擊/豁免)', duration: 10, baneDice: true },
    desc: '【魔能祈喚 · Lv.5 前置 · 每日一次】消耗一個邪術師契約法術位施放《災禍術》。'
  }),
  defineEntry('wl_inv_mire_the_mind', {
    name: '祈喚：迷惑心智 (Mire the Mind)', icon: 'fa-hourglass-half', school: 'transmutation', level: 3, minLevel: 5,
    isSpell: true, isInvocationFeature: true, warlockChoiceGroup: 'invocation', invocationId: 'mire_the_mind',
    costType: 'encounter', concentration: true, actionType: 'action', type: 'aoe_save', range: 24, aoeShape: 'cube40',
    saveStat: 'wis', saveDc: 13, duration: 10, durationText: 'Lv.5 · 1 次／長休（消耗契約位）',
    applyStatus: { id: 'slow', name: '緩慢 (半速/AC與敏豁-2/無反應/單動作/限1攻)', duration: 10, acBonus: -2, dexSaveBonus: -2, speedMultiplier: 0.5, noReactions: true, slowActionLimit: true, maxOneAttack: true, repeatSave: 'wis' },
    desc: '【魔能祈喚 · Lv.5 前置 · 每日一次】消耗一個邪術師契約法術位施放《緩慢術》。'
  }),
  defineEntry('wl_inv_sign_of_ill_omen', {
    name: '祈喚：惡兆之印 (Sign of Ill Omen)', icon: 'fa-skull-crossbones', school: 'necromancy', level: 3, minLevel: 5,
    isSpell: true, isInvocationFeature: true, warlockChoiceGroup: 'invocation', invocationId: 'sign_of_ill_omen',
    costType: 'encounter', concentration: true, actionType: 'action', type: 'save_status', range: 1,
    saveStat: 'wis', saveDc: 13, duration: 10, durationText: 'Lv.5 · 1 次／長休（消耗契約位）',
    applyStatus: { id: 'bestow_curse', name: '降咒 (攻擊劣勢/額外+1d8暗蝕)', duration: 10, attackDisadvantage: true, cursedExtraDmg: { count: 1, sides: 8, type: '暗蝕' } },
    desc: '【魔能祈喚 · Lv.5 前置 · 每日一次】消耗一個邪術師契約法術位施放《降咒》。'
  }),
  defineEntry('wl_inv_thirsting_blade', {
    name: '祈喚：飢渴之刃 (Thirsting Blade)', icon: 'fa-swords', school: 'feature', level: 0, minLevel: 5,
    actionType: 'passive', type: 'passive', warlockChoiceGroup: 'invocation', invocationId: 'thirsting_blade', requiresPactBoon: 'blade',
    desc: '【魔能祈喚 · Lv.5 前置 · 限刃契魔契】使用契約武器執行攻擊動作時可進行 2 次攻擊。'
  }),
  defineEntry('wl_fey_presence', {
    name: '精類風采 (Fey Presence)', icon: 'fa-sparkles', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'archfey',
    usesSpellSaveDc: true, costType: 'encounter', actionType: 'action', type: 'fey_presence',
    range: 0, aoeShape: 'radius2', saveStat: 'wis', saveDc: 13, duration: 1, durationText: '至下回合結束 · 1 次／短休或長休',
    desc: '【至高妖精 Lv.1 · 主要動作 · 自身 10 呎 · 1 次／短休或長休】周圍敵軍過感知豁免，失敗者被魅惑或陷入恐懼（施放時二選一）直到你下回合結束。'
  }),
  defineEntry('wl_dark_ones_blessing', {
    name: '黑暗之主祝福 (Dark One\'s Blessing)', icon: 'fa-fire', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'fiend',
    actionType: 'passive', type: 'passive',
    desc: '【魔鬼宗主 Lv.1 · 被動】當你將一名敵對生物的 HP 降至 0 時，立即獲得等於「魅力調整值 + 邪術師等級」的暫時生命值（最低 1 點）。'
  }),

  // 12. 法師 4 大保留學派特性（已徹底移除預言、幻術、變化、咒法學派與微型召喚）
  defineEntry('w_arcane_ward', {
    name: '奧術守衛 (Arcane Ward)', icon: 'fa-shield-halved', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'abjuration',
    actionType: 'passive', type: 'passive',
    desc: '【防護學派 Lv.2 · 被動】施放 1 環以上防護法術時建立魔法結界（最大 HP = 2 × 法師等級 + 智力調整值），優先吸收傷害；後續防護法術為結界恢復 2 × 環階 HP。'
  }),
  defineEntry('w_hypnotic_gaze', {
    name: '催眠凝視 (Hypnotic Gaze)', icon: 'fa-eye', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'enchantment',
    usesSpellSaveDc: true, actionType: 'action', type: 'save_status', range: 1, saveStat: 'wis', saveDc: 13,
    duration: 2, durationText: '至你下回合結束（可維持）',
    applyStatus: { id: 'hypnotic_gaze', name: '催眠凝視：魅惑失能', duration: 2, charmed: true, incapacitated: true, rooted: true, movePenalty: 99, endsOnDamage: true },
    desc: '【惑控學派 Lv.2 · 主要動作 · 非法術 · 觸及 5 呎】選擇一名可見生物過感知豁免，失敗陷入魅惑、失能且速度為 0 至你下回合結束（離開 5 呎或目標受傷終止；對同一生物長休前限一次）。'
  }),
  defineEntry('w_sculpt_spells', {
    name: '塑形法術 (Sculpt Spells)', icon: 'fa-wand-sparkles', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'evocation',
    actionType: 'passive', type: 'passive',
    desc: '【塑能學派 Lv.2 · 被動】施放塑能範圍法術時，自動保護最多 1 + 法術環階 名友軍自動豁免成功且不受任何傷害。'
  }),
  defineEntry('w_grim_harvest', {
    name: '冷酷收割 (Grim Harvest)', icon: 'fa-skull', school: 'feature', level: 0, isCoreFeature: true, subclassId: 'necromancy',
    actionType: 'passive', type: 'passive',
    desc: '【死靈學派 Lv.2 · 被動】每回合限一次，使用 1 環以上法術擊殺非不死／非構裝敵軍時恢復 2 × 法術環階 HP（死靈學派法術恢復 3 × 法術環階 HP）。'
  })
];

/** 全遊戲唯一技能與法術字典（鍵值即為唯一 id） */
export const SKILLS_DB = Object.freeze(
  Object.fromEntries(rawEntries.map(item => [item.id, Object.freeze(item)]))
);

/**
 * 12 職業保留池配置表（純 ID 參考，零重複物件定義）
 * 嚴格對照 docs/rules/07_roster_decisions.md
 */
export const CLASS_SKILL_POOLS = Object.freeze({
  barbarian: {
    coreIds: ['b_rage', 'b_reckless'],
    subclassCoreIds: {
      berserker: ['b_frenzy_strike'],
      totem_warrior: ['b_eagle_dash']
    },
    subclassChoiceIds: {
      totem_warrior: ['b_totem_bear', 'b_totem_eagle', 'b_totem_wolf']
    },
    cantripIds: [],
    spellIds: [],
    levelUpIds: []
  },
  bard: {
    coreIds: ['bd_inspiration'],
    subclassCoreIds: {
      lore: ['bd_cutting_words'],
      valor: ['bd_combat_inspiration']
    },
    cantripIds: ['blade_ward', 'true_strike', 'vicious_mockery'],
    spellIds: [
      // 1 環 (10)
      'bane', 'charm_person', 'dissonant_whispers', 'faerie_fire', 'feather_fall',
      'healing_word', 'cure_wounds', 'heroism', 'sleep', 'tashas_laughter',
      // 2 環 (11)
      'blindness_deafness', 'cloud_of_daggers', 'crown_of_madness', 'enhance_ability', 'heat_metal',
      'hold_person', 'invisibility', 'lesser_restoration', 'see_invisibility', 'shatter', 'silence',
      // 3 環 (4)
      'dispel_magic', 'fear', 'hypnotic_pattern', 'stinking_cloud'
    ],
    levelUpIds: ['hypnotic_pattern', 'fear']
  },
  cleric: {
    coreIds: ['c_turn_undead'],
    subclassCoreIds: {
      life: ['c_preserve_life'],
      light: ['c_warding_flare', 'c_radiance_of_the_dawn'],
      nature: ['c_charm_animals_plants'],
      tempest: ['c_wrath_of_the_storm', 'c_destructive_wrath'],
      war: ['c_war_priest', 'c_guided_strike']
    },
    domainSpellIds: {
      life: ['bless', 'cure_wounds', 'lesser_restoration', 'spiritual_weapon', 'beacon_of_hope', 'revivify'],
      light: ['light', 'burning_hands', 'faerie_fire', 'flaming_sphere', 'scorching_ray', 'daylight', 'fireball'],
      nature: ['animal_friendship', 'speak_with_animals', 'barkskin', 'spike_growth', 'plant_growth', 'wind_wall'],
      tempest: ['fog_cloud', 'thunderwave', 'gust_of_wind', 'shatter', 'call_lightning', 'sleet_storm'],
      war: ['divine_favor', 'shield_of_faith', 'magic_weapon', 'spiritual_weapon', 'crusaders_mantle', 'spirit_guardians']
    },
    natureCantripChoiceIds: ['poison_spray', 'produce_flame', 'resistance', 'shillelagh', 'thorn_whip'],
    cantripIds: ['resistance', 'sacred_flame', 'spare_the_dying'],
    spellIds: [
      // 1 環 (8)
      'bane', 'bless', 'cure_wounds', 'guiding_bolt', 'healing_word', 'inflict_wounds', 'sanctuary', 'shield_of_faith',
      // 2 環 (10)
      'aid', 'blindness_deafness', 'gentle_repose', 'hold_person', 'lesser_restoration',
      'prayer_of_healing', 'protection_from_poison', 'silence', 'spiritual_weapon', 'warding_bond',
      // 3 環 (9)
      'animate_dead', 'beacon_of_hope', 'bestow_curse', 'dispel_magic', 'mass_healing_word',
      'protection_from_energy', 'remove_curse', 'revivify', 'spirit_guardians'
    ],
    levelUpIds: ['mass_healing_word', 'spirit_guardians']
  },
  druid: {
    coreIds: ['dr_wild_shape'],
    subclassCoreIds: {
      moon: ['dr_combat_wild_heal'],
      land: []
    },
    subclassChoiceIds: {
      land: [
        'dr_land_arctic', 'dr_land_coast', 'dr_land_desert', 'dr_land_forest',
        'dr_land_grassland', 'dr_land_mountain', 'dr_land_swamp', 'dr_land_underdark'
      ]
    },
    cantripIds: ['poison_spray', 'produce_flame', 'resistance', 'shillelagh', 'thorn_whip'],
    spellIds: [
      // 1 環 (8)
      'cure_wounds', 'entangle', 'faerie_fire', 'fog_cloud', 'healing_word', 'jump', 'longstrider', 'thunderwave',
      // 2 環 (10)
      'barkskin', 'enhance_ability', 'flame_blade', 'flaming_sphere', 'gust_of_wind',
      'heat_metal', 'hold_person', 'lesser_restoration', 'moonbeam', 'spike_growth',
      // 3 環 (6)
      'call_lightning', 'conjure_animals', 'dispel_magic', 'protection_from_energy', 'sleet_storm', 'wind_wall'
    ],
    levelUpIds: ['call_lightning', 'sleet_storm']
  },
  fighter: {
    coreIds: ['f_surge', 'f_second_wind'],
    fightingStyleIds: ['style_archery', 'style_defense', 'style_dueling', 'style_great_weapon', 'style_protection', 'style_two_weapon'],
    subclassChoiceIds: {
      battle_master: [
        'f_maneuver_commanders', 'f_maneuver_distracting', 'f_maneuver_evasive', 'f_maneuver_feinting',
        'f_maneuver_goading', 'f_maneuver_lunging', 'f_maneuver_maneuvering', 'f_maneuver_menacing',
        'f_maneuver_parry', 'f_maneuver_precision', 'f_maneuver_push', 'f_maneuver_rally',
        'f_maneuver_riposte', 'f_maneuver_sweeping', 'f_maneuver_trip'
      ]
    },
    cantripIds: [],
    spellIds: [],
    levelUpIds: []
  },
  monk: {
    coreIds: ['mk_martial_arts', 'mk_flurry', 'mk_patient_defense', 'mk_step_wind', 'mk_deflect_missiles', 'mk_stunning_strike'],
    subclassCoreIds: {
      open_hand: [],
      shadow: ['mk_shadow_darkness', 'mk_shadow_silence'],
      four_elements: []
    },
    subclassChoiceIds: {
      four_elements: [
        'mk_elem_fire_snake', 'mk_elem_four_thunders', 'mk_elem_unbroken_air',
        'mk_elem_gale_spirits', 'mk_elem_cinder_strike', 'mk_elem_water_whip'
      ]
    },
    cantripIds: [],
    spellIds: [],
    levelUpIds: []
  },
  paladin: {
    coreIds: ['pl_divine_smite', 'pl_lay_on_hands'],
    fightingStyleIds: ['style_defense', 'style_dueling', 'style_great_weapon', 'style_protection'],
    subclassCoreIds: {
      devotion: ['pl_sacred_weapon', 'pl_turn_unholy'],
      ancients: ['pl_natures_wrath', 'pl_turn_faithless'],
      vengeance: ['pl_vow_of_enmity', 'pl_abjure_enemy']
    },
    domainSpellIds: {
      devotion: ['sanctuary', 'lesser_restoration'],
      ancients: ['ensnaring_strike', 'moonbeam', 'misty_step'],
      vengeance: ['bane', 'hunters_mark', 'hold_person', 'misty_step']
    },
    cantripIds: [],
    spellIds: [
      // 1 環 (9)
      'bless', 'compelled_duel', 'cure_wounds', 'divine_favor', 'heroism',
      'searing_smite', 'shield_of_faith', 'thunderous_smite', 'wrathful_smite',
      // 2 環 (5 · 半施法者 Lv.5 解鎖)
      'aid', 'branding_smite', 'lesser_restoration', 'magic_weapon', 'protection_from_poison'
    ],
    halfCasterSecondLevel: true,
    levelUpIds: ['branding_smite']
  },
  ranger: {
    coreIds: [],
    fightingStyleIds: ['style_archery', 'style_defense', 'style_dueling', 'style_two_weapon'],
    subclassCoreIds: {
      hunter: [],
      beast_master: ['rn_command_companion']
    },
    subclassChoiceIds: {
      hunter: ['rn_prey_colossus', 'rn_prey_giant_killer', 'rn_prey_horde_breaker'],
      beast_master: RANGER_BEAST_COMPANIONS.map(b => b.choiceId)
    },
    cantripIds: [],
    spellIds: [
      // 1 環 (8)
      'cure_wounds', 'detect_magic', 'ensnaring_strike', 'fog_cloud',
      'hail_of_thorns', 'hunters_mark', 'jump', 'longstrider',
      // 2 環 (5 · 半施法者 Lv.5 解鎖)
      'barkskin', 'lesser_restoration', 'protection_from_poison', 'silence', 'spike_growth'
    ],
    halfCasterSecondLevel: true,
    levelUpIds: ['spike_growth']
  },
  rogue: {
    coreIds: ['r_cunning_disengage', 'r_cunning_dash', 'r_cunning_hide', 'r_uncanny_dodge'],
    subclassCoreIds: {
      thief: ['r_fast_hands', 'r_second_story_work'],
      arcane_trickster: ['mage_hand_legerdemain']
    },
    cantripIds: [],
    spellIds: [],
    levelUpIds: []
  },
  sorcerer: {
    coreIds: ['sr_font_of_magic'],
    metamagicIds: [
      'sr_meta_quickened', 'sr_meta_twinned', 'sr_meta_careful', 'sr_meta_distant',
      'sr_meta_empowered', 'sr_meta_extended', 'sr_meta_heightened'
    ],
    subclassCoreIds: {
      draconic: [],
      wild_magic: ['sr_tides_of_chaos']
    },
    subclassChoiceIds: {
      draconic: ['sr_dragon_fire', 'sr_dragon_lightning', 'sr_dragon_cold', 'sr_dragon_acid', 'sr_dragon_poison']
    },
    cantripIds: [
      'acid_splash', 'blade_ward', 'chill_touch', 'fire_bolt',
      'poison_spray', 'ray_of_frost', 'shocking_grasp', 'true_strike'
    ],
    spellIds: [
      // 1 環 (14)
      'burning_hands', 'charm_person', 'chromatic_orb', 'color_spray', 'expeditious_retreat',
      'fog_cloud', 'jump', 'mage_armor', 'magic_missile', 'ray_of_sickness',
      'shield', 'sleep', 'thunderwave', 'witch_bolt',
      // 2 環 (18)
      'blindness_deafness', 'blur', 'cloud_of_daggers', 'crown_of_madness', 'darkness',
      'enhance_ability', 'enlarge_reduce', 'gust_of_wind', 'hold_person', 'invisibility',
      'levitate', 'mirror_image', 'misty_step', 'phantasmal_force', 'scorching_ray',
      'see_invisibility', 'shatter', 'web',
      // 3 環 (13)
      'blink', 'counterspell', 'dispel_magic', 'fear', 'fireball', 'fly', 'haste',
      'hypnotic_pattern', 'lightning_bolt', 'protection_from_energy', 'sleet_storm', 'slow', 'stinking_cloud'
    ],
    levelUpIds: ['fireball']
  },
  warlock: {
    coreIds: [],
    pactBoonIds: ['wl_pact_chain', 'wl_pact_blade', 'wl_pact_tome'],
    tomeCantripIds: ['sacred_flame', 'thorn_whip', 'vicious_mockery'],
    invocationIds: [
      'wl_inv_agonizing', 'wl_inv_repelling', 'wl_inv_spear',
      'wl_inv_armor_of_shadows', 'wl_inv_fiendish_vigor',
      'wl_inv_thief_of_five_fates', 'wl_inv_mire_the_mind', 'wl_inv_sign_of_ill_omen',
      'wl_inv_thirsting_blade'
    ],
    subclassCoreIds: {
      archfey: ['wl_fey_presence'],
      fiend: ['wl_dark_ones_blessing']
    },
    patronSpellIds: {
      archfey: ['faerie_fire', 'sleep', 'phantasmal_force', 'blink'],
      fiend: ['burning_hands', 'blindness_deafness', 'scorching_ray', 'fireball', 'stinking_cloud']
    },
    cantripIds: ['blade_ward', 'chill_touch', 'eldritch_blast', 'poison_spray', 'true_strike'],
    spellIds: [
      // 1 環 (7)
      'armor_of_agathys', 'arms_of_hadar', 'charm_person', 'expeditious_retreat',
      'hellish_rebuke', 'hex', 'witch_bolt',
      // 2 環 (9)
      'cloud_of_daggers', 'crown_of_madness', 'darkness', 'hold_person', 'invisibility',
      'mirror_image', 'misty_step', 'ray_of_enfeeblement', 'shatter',
      // 3 環 (7)
      'counterspell', 'dispel_magic', 'fear', 'fly', 'hunger_of_hadar', 'hypnotic_pattern', 'vampiric_touch'
    ],
    levelUpIds: ['hunger_of_hadar']
  },
  wizard: {
    coreIds: [],
    subclassCoreIds: {
      abjuration: ['w_arcane_ward'],
      enchantment: ['w_hypnotic_gaze'],
      evocation: ['w_sculpt_spells'],
      necromancy: ['w_grim_harvest']
    },
    cantripIds: [
      'acid_splash', 'blade_ward', 'chill_touch', 'fire_bolt',
      'poison_spray', 'ray_of_frost', 'shocking_grasp', 'true_strike'
    ],
    spellIds: [
      // 1 環 (18)
      'burning_hands', 'charm_person', 'chromatic_orb', 'color_spray', 'expeditious_retreat',
      'find_familiar', 'fog_cloud', 'grease', 'jump', 'longstrider', 'mage_armor', 'magic_missile',
      'ray_of_sickness', 'shield', 'sleep', 'tashas_laughter', 'thunderwave', 'witch_bolt',
      // 2 環 (21)
      'blindness_deafness', 'blur', 'cloud_of_daggers', 'crown_of_madness', 'darkness',
      'enlarge_reduce', 'flaming_sphere', 'gust_of_wind', 'hold_person', 'invisibility',
      'levitate', 'magic_weapon', 'melf_acid_arrow', 'mirror_image', 'misty_step',
      'phantasmal_force', 'ray_of_enfeeblement', 'scorching_ray', 'see_invisibility', 'shatter', 'web',
      // 3 環 (15)
      'animate_dead', 'bestow_curse', 'blink', 'counterspell', 'dispel_magic', 'fear', 'fireball',
      'fly', 'haste', 'lightning_bolt', 'protection_from_energy', 'sleet_storm', 'slow', 'stinking_cloud', 'vampiric_touch'
    ],
    levelUpIds: []
  }
});

/**
 * 透過唯一 ID 從 SKILLS_DB 載入完整物件的深拷貝（嚴格禁止找不到 ID 的靜默失敗）
 */
export function getSkillById(id, contextOverrides = null) {
  const base = SKILLS_DB[id];
  if (!base) {
    throw new ReferenceError(`SKILLS_DB 中找不到技能／法術 ID：「${id}」`);
  }
  const cloned = structuredClone(base);
  return contextOverrides ? { ...cloned, ...contextOverrides } : cloned;
}
