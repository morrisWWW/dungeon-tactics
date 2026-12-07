import { CLASS_SKILL_POOLS, SKILLS_DB, getSkillById } from './skillsAndSpells.js';

export const ARCANE_TRICKSTER_SCHOOLS = new Set(['enchantment', 'illusion']);

export const SPELL_SCHOOL_LABELS = Object.freeze({
  abjuration: '防護',
  conjuration: '咒法',
  divination: '預言',
  enchantment: '惑控',
  evocation: '塑能',
  illusion: '幻術',
  necromancy: '死靈',
  transmutation: '變化'
});

const subclass = (id, name, feature) => ({ id, name, feature });

export const CLASS_SUBCLASSES = {
  barbarian: [
    subclass('berserker', '狂戰士道途', 'Lv.3 狂亂：狂暴期間可用附贈動作進行 1 次近戰武器攻擊；狂暴結束時承受 1 級力竭。'),
    subclass('totem_warrior', '圖騰武士道途', 'Lv.3 圖騰之靈（熊／鷹／狼三選一）：熊獲除心靈外全傷害抗性；鷹使敵方借機劣勢且可附贈疾走；狼使 5 呎內敵軍受盟友近戰攻擊具優勢。')
  ],
  bard: [
    subclass('lore', '逸聞學院', 'Lv.3 語出驚人：60 呎內可見生物攻擊或傷害擲骰時，消耗反應與 1 顆激勵骰從對方結果中減去該數值（免疫魅惑者無效）。'),
    subclass('valor', '勇氣學院', 'Lv.3 額外熟練項（中甲、盾牌、軍用武器）與戰鬥激勵（持激勵骰友軍可加武器傷害，或被命中時反應加 AC）。')
  ],
  cleric: [
    subclass('life', '生命領域', '重甲熟練；Lv.1 生命門徒（1 環以上治療額外恢復 2 + 法術環階 HP）；Lv.2 引導神力：生命保存。'),
    subclass('light', '光明領域', 'Lv.1 守禦閃光（反應令 30 呎內攻擊者劣勢）；Lv.2 引導神力：黎明之光（30 呎敵軍體質豁免 2d10 + 牧師等級 光耀傷）。'),
    subclass('nature', '自然領域', '重甲熟練；Lv.1 自然侍僧（習得 1 個德魯伊戲法）；Lv.2 引導神力：魅惑動植物。'),
    subclass('tempest', '風暴領域', '軍用武器與重甲熟練；Lv.1 風暴之怒（反應迫使 5 呎內命中者過敏捷豁免受 2d8 閃電／雷鳴傷）；Lv.2 引導神力：毀滅狂怒（閃電／雷鳴骰取最大值）。'),
    subclass('war', '戰爭領域', '軍用武器與重甲熟練；Lv.1 戰爭祭司（攻擊動作後附贈追加 1 次武器攻擊）；Lv.2 引導神力：導引打擊（攻擊檢定 +10）。')
  ],
  druid: [
    subclass('land', '大地結社', 'Lv.2 額外戲法與自然恢復（每日 1 次短休恢復法術位）；Lv.3 & Lv.5 結社法術（八大地形八選一）。'),
    subclass('moon', '月亮結社', 'Lv.2 戰鬥荒野形態（附贈動作變身，變身中可用附贈動作消耗法術位每環回 1d8 HP）與結社形態（最高 CR 1 野獸）。')
  ],
  fighter: [
    subclass('champion', '勇士', 'Lv.3 精通重擊：武器攻擊檢定擲出 19 或 20 皆視為重擊。'),
    subclass('battle_master', '戰鬥大師', 'Lv.3 戰鬥優勢：獲得 4 顆 d8 戰技骰（短休／長休恢復）與 3 種戰技（移除繳械攻擊）。'),
    subclass('eldritch_knight', '奧法騎士', 'Lv.3 施法：智力施法，習得 2 個法師戲法與 3 個 1 環法師法術（主要限防護與塑能學派）。')
  ],
  monk: [
    subclass('open_hand', '散打宗', 'Lv.3 散打技法：《疾風連擊》命中可附加敏捷豁免倒地、力量豁免推離 15 呎，或下回合結束前無法執行反應。'),
    subclass('shadow', '暗影宗', 'Lv.3 暗影之術：消耗主要動作與 2 點氣施放《黑暗術》或《沉默術》。'),
    subclass('four_elements', '四象宗', 'Lv.3 元素門徒：從 6 項戰鬥元素法門中習得 1 項（Lv.3–4 最多 2 氣，Lv.5 增至 3 氣）。')
  ],
  paladin: [
    subclass('devotion', '奉獻誓言', 'Lv.3 誓言法術《庇護術》（Lv.5《次級復原術》）；引導神力：神聖武器（攻擊 +魅力調整值）、驅散邪惡（驅散 30 呎邪魔與不死生物）。'),
    subclass('ancients', '古賢誓言', 'Lv.3 誓言法術《誘捕打擊》（Lv.5《月華之光》《迷蹤步》）；引導神力：自然之怒（10 呎藤蔓束縛）、驅散背信者（驅散 30 呎精類與邪魔）。'),
    subclass('vengeance', '復仇誓言', 'Lv.3 誓言法術《災禍術》《獵人印記》（Lv.5《人類定身術》《迷蹤步》）；引導神力：仇敵誓約（附贈鎖定目標全攻擊優勢）、放逐仇敵（60 呎恐懼定身）。')
  ],
  ranger: [
    subclass('hunter', '獵人', 'Lv.3 獵人之掠（三選一）：巨像殺手（對受傷目標每回合 +1d8）、巨人殺手（大型敵軍攻擊時反應反擊）、群體破壞者（攻擊後免費追擊 5 呎內另一名敵軍）。'),
    subclass('beast_master', '馴獸師', 'Lv.3 遊俠夥伴：從 8 種 CR ≤ 1/4 野獸中擇一並肩作戰（HP 取原值或 4×遊俠等級較高者，AC、命中與傷害皆加熟練加值）。')
  ],
  rogue: [
    subclass('thief', '竊賊', 'Lv.3 快手（附贈動作快速使用藥水與物件）與飛簷走壁（攀爬無額外消耗、跳躍與機動 +1 格）。'),
    subclass('arcane_trickster', '詭術師', 'Lv.3 智力施法（保留專屬《法師之手巧技》＋自選 2 個保留法師戲法與 3 個保留 1 環法術，嚴格限定惑控／幻術學派）與法師之手巧技（附贈隱形干擾賦予優勢）。')
  ],
  sorcerer: [
    subclass('draconic', '龍族血脈', 'Lv.1 龍族先祖（選擇龍類與元素屬性）與龍族強韌（每術士等級最大 HP +1；未穿護甲時基礎 AC = 13 + 敏捷調整值）。'),
    subclass('wild_magic', '狂野魔法', 'Lv.1 狂野魔法浪湧（施放 1 環以上法術擲 d20，出 1 則觸發 d100 浪湧表 50 條隨機效應）與混沌之潮（主動取得檢定優勢，浪湧或長休重置）。')
  ],
  warlock: [
    subclass('archfey', '至高妖精', 'Lv.1 精類風采（主要動作使 10 呎內生物感知豁免失敗陷入魅惑或恐懼，1 次／短休或長休）；擴展法術：《妖火》《睡眠術》《魅影之力》《閃現術》。'),
    subclass('fiend', '魔鬼宗主', 'Lv.1 黑暗之主祝福（將敵對生物 HP 降至 0 時獲得 魅力調整值 + 邪術師等級 暫時生命值）；擴展法術：《燃燒之手》《目盲／耳聾術》《灼熱射線》《火球術》《臭雲術》。')
  ],
  wizard: [
    subclass('abjuration', '防護學派', 'Lv.2 奧術守衛：施放 1 環以上防護法術創造結界（最大 HP = 2 × 法師等級 + 智力調整值），受傷優先承受；後續防護法術為結界恢復 2 × 環階 HP。'),
    subclass('enchantment', '惑控學派', 'Lv.2 催眠凝視：主要動作使 5 呎內可見生物過感知豁免，失敗陷入魅惑、失能且速度降為 0 至你下回合結束（離開 5 呎或目標受傷終止）。'),
    subclass('evocation', '塑能學派', 'Lv.2 塑形法術：施放塑能範圍法術時，保護最多 1 + 法術環階 名友軍自動豁免成功且不受任何傷害。'),
    subclass('necromancy', '死靈學派', 'Lv.2 冷酷收割：每回合限一次，使用 1 環以上法術擊殺非不死／非構裝敵軍時恢復 2 × 環階 HP（死靈法術恢復 3 × 環階 HP）。')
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
  rogue: 'thief',
  sorcerer: 'draconic',
  warlock: 'fiend',
  wizard: 'evocation'
};

/** 術士 7 種保留超魔（嚴格由 SKILLS_DB 單一資料源載入） */
export const SORCERER_METAMAGICS = CLASS_SKILL_POOLS.sorcerer.metamagicIds.map(id => getSkillById(id));

/** 德魯伊大地結社八大地形（嚴格由 SKILLS_DB 單一資料源載入） */
export const DRUID_LAND_CIRCLE_TERRAINS = CLASS_SKILL_POOLS.druid.subclassChoiceIds.land.map(id => getSkillById(id));

export function getLandCircleSpells(terrainId = 'forest') {
  const terrain = DRUID_LAND_CIRCLE_TERRAINS.find(item => item.terrainId === terrainId) || DRUID_LAND_CIRCLE_TERRAINS[3];
  return (terrain?.spells || []).map(spellId => getSkillById(spellId, {
    isDomainSpell: true,
    isCoreFeature: true,
    subclassId: 'land',
    landTerrain: terrain.terrainId
  }));
}

export function getWizardThirdLevelSpellChoices() {
  return CLASS_SKILL_POOLS.wizard.spellIds
    .filter(id => SKILLS_DB[id]?.level === 3)
    .map(id => getSkillById(id));
}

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
  if (classId === 'fighter' || classId === 'paladin') return 'style_defense';
  if (classId === 'ranger') return 'style_archery';
  return null;
}

export function getDefaultSubclassChoiceIds(classId, subclassId) {
  if (classId === 'barbarian' && subclassId === 'totem_warrior') return ['b_totem_bear'];
  if (classId === 'cleric' && subclassId === 'nature') return ['thorn_whip'];
  if (classId === 'druid' && subclassId === 'land') return ['dr_land_forest'];
  if (classId === 'monk' && subclassId === 'four_elements') return ['mk_elem_unbroken_air'];
  if (classId === 'ranger' && subclassId === 'hunter') return ['rn_prey_colossus'];
  if (classId === 'ranger' && subclassId === 'beast_master') return ['rn_companion_wolf'];
  if (classId === 'sorcerer' && subclassId === 'draconic') return ['sr_dragon_fire'];
  if (classId === 'warlock') return ['wl_pact_chain'];
  return [];
}

export function getDefaultMultiChoiceIds(classId, subclassId) {
  if (classId === 'fighter' && subclassId === 'battle_master') {
    return ['f_maneuver_trip', 'f_maneuver_precision', 'f_maneuver_riposte'];
  }
  if (classId === 'sorcerer') {
    return ['sr_meta_quickened', 'sr_meta_twinned'];
  }
  if (classId === 'warlock') {
    return ['wl_inv_agonizing', 'wl_inv_repelling'];
  }
  return [];
}

export function isSpellSkill(skill) {
  return Number.isInteger(skill?.spellLevel) && skill.spellLevel > 0 && !skill?.isDomainSpell && !skill?.isInvocationFeature;
}

export function isCantripSkill(skill) {
  return Boolean(skill?.isCantrip) && !skill?.isDomainSpell && skill?.choiceGroup !== 'natureCantrip';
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

/**
 * 單一資料源：完全透過 SKILLS_DB[id] 與 CLASS_SKILL_POOLS 組裝某職業＋子職業的所有合法技能選項
 */
export function getClassSkillOptions(classId, subclassId, _classSkills = [], additionalSkills = [], selectedSkillIds = []) {
  const pool = CLASS_SKILL_POOLS[classId];
  if (!pool) return [...additionalSkills];

  const hasWizardSpellcasting =
    (classId === 'fighter' && subclassId === 'eldritch_knight') ||
    (classId === 'rogue' && subclassId === 'arcane_trickster');

  const options = [];
  const seen = new Set();
  const pushSkill = (skill) => {
    if (!skill || seen.has(skill.id)) return;
    seen.add(skill.id);
    options.push(skill);
  };
  const pushById = (id, contextOverrides = null) => {
    if (seen.has(id)) return;
    pushSkill(getSkillById(id, contextOverrides));
  };

  // 1. 基礎核心職業特性
  (pool.coreIds || []).forEach(id => {
    if (classId === 'druid' && id === 'dr_wild_shape') {
      const isMoon = subclassId === 'moon';
      pushById(id, { isCoreFeature: true, isBonusAction: isMoon, actionType: isMoon ? 'bonus' : 'action' });
    } else {
      pushById(id, { isCoreFeature: true });
    }
  });

  // 2. 子職業核心特性
  (pool.subclassCoreIds?.[subclassId] || []).forEach(id => {
    pushById(id, { isCoreFeature: true, subclassId });
  });

  // 3. 戰鬥風格（戰士／聖武士／遊俠共用唯一 style_* 條目）
  (pool.fightingStyleIds || []).forEach(id => pushById(id));

  // 4. 術士超魔（7 種保留）
  (pool.metamagicIds || []).forEach(id => pushById(id));

  // 5. 邪術師魔契恩賜、魔典／鎖鏈專屬特性與 9 項魔能祈喚
  if (classId === 'warlock') {
    const pickedBoonEntry = (pool.pactBoonIds || [])
      .map(id => SKILLS_DB[id])
      .find(entry => selectedSkillIds.includes(entry.id));
    const pickedBoon = pickedBoonEntry?.pactBoon || 'chain';

    (pool.pactBoonIds || []).forEach(id => pushById(id));
    if (pickedBoon === 'chain') {
      pushById('wl_chain_find_familiar', { isCoreFeature: true, isDomainSpell: true, requiresPactBoon: 'chain' });
    } else if (pickedBoon === 'tome') {
      (pool.tomeCantripIds || []).forEach(id => pushById(id, {
        isCoreFeature: true,
        isDomainSpell: true,
        requiresPactBoon: 'tome'
      }));
    }
    (pool.invocationIds || []).forEach(id => {
      const base = SKILLS_DB[id];
      if (!base.requiresPactBoon || base.requiresPactBoon === pickedBoon) {
        pushById(id);
      }
    });
  }

  // 6. 子職業單選／多選組（圖騰之靈、大地結社地形、戰鬥大師戰技、四象宗法門、獵人之掠、馴獸師野獸夥伴、龍族先祖）
  (pool.subclassChoiceIds?.[subclassId] || []).forEach(id => pushById(id));

  // 7. 永遠準備的領域／誓言／大地結社法術（優先推入以確保去重後保留 isDomainSpell 與 isCoreFeature）
  (pool.domainSpellIds?.[subclassId] || []).forEach(id => {
    const base = SKILLS_DB[id];
    const halfCasterLock = pool.halfCasterSecondLevel && base.level === 2 ? { minLevel: 5 } : {};
    pushById(id, { isDomainSpell: true, isCoreFeature: true, subclassId, ...halfCasterLock });
  });

  if (classId === 'druid' && subclassId === 'land') {
    const pickedTerrain = DRUID_LAND_CIRCLE_TERRAINS.find(t => selectedSkillIds.includes(t.id));
    getLandCircleSpells(pickedTerrain?.terrainId || 'forest').forEach(pushSkill);
  }

  // 8. 牧師自然領域：自然侍僧額外德魯伊戲法（排除牧師原有之抗性術以避免 ID 衝突）
  if (classId === 'cleric' && subclassId === 'nature') {
    const clericCantripSet = new Set(pool.cantripIds || []);
    (pool.natureCantripChoiceIds || [])
      .filter(id => !clericCantripSet.has(id))
      .forEach(id => pushById(id, { choiceGroup: 'natureCantrip', subclassId: 'nature' }));
  }

  // 9. 職業戲法與法術保留池
  (pool.cantripIds || []).forEach(id => pushById(id));
  (pool.spellIds || []).forEach(id => {
    const base = SKILLS_DB[id];
    const halfCasterLock = pool.halfCasterSecondLevel && base.level === 2 ? { minLevel: 5 } : {};
    pushById(id, halfCasterLock);
  });

  // 10. 邪術師宗主擴展法術（加入可選法術池）
  (pool.patronSpellIds?.[subclassId] || []).forEach(id => pushById(id, { subclassId }));

  // 11. 奧法騎士／詭術師：引用法師戲法與 1 環保留法術池（詭術師嚴格限定惑控與幻術學派）
  if (hasWizardSpellcasting) {
    const wizPool = CLASS_SKILL_POOLS.wizard;
    const isArcaneTrickster = classId === 'rogue' && subclassId === 'arcane_trickster';
    (wizPool.cantripIds || []).forEach(id => pushById(id, { subclassSpellAccess: true }));
    (wizPool.spellIds || [])
      .filter(id => {
        const entry = SKILLS_DB[id];
        if (!entry || entry.level !== 1) return false;
        if (isArcaneTrickster) {
          return ARCANE_TRICKSTER_SCHOOLS.has(entry.school || entry.spellSchool);
        }
        return true;
      })
      .forEach(id => pushById(id, { subclassSpellAccess: true }));
  }

  // 12. 額外技能（如種族龍息噴吐）
  additionalSkills.forEach(skill => {
    if (!skill) return;
    if (SKILLS_DB[skill.id]) pushById(skill.id);
    else pushSkill(structuredClone(skill));
  });

  return options.filter(skill => !(hasWizardSpellcasting && skill.spellLevel > 1));
}

/**
 * 統一進場實例化器：依據「職業＋子職業＋戰前勾選的 ID 陣列＋等級」，
 * 100% 透過 SKILLS_DB[id] 載入最終進場技能物件，禁止任何寫死覆蓋或重複定義。
 */
export function instantiateHeroSkills(classId, subclassId, selectedSkillIds = [], level = 3, additionalSkills = []) {
  const effectiveSubclass = subclassId || getDefaultSubclassId(classId);
  const options = getClassSkillOptions(classId, effectiveSubclass, [], additionalSkills, selectedSkillIds);
  const selectedSet = new Set(selectedSkillIds);
  const hasTotemEagle = selectedSet.has('b_totem_eagle');
  const additionalIds = new Set(additionalSkills.filter(Boolean).map(s => s.id));

  const instantiated = [];
  const seen = new Set();

  options.forEach(option => {
    if ((option.minLevel || 1) > level) return;
    if (option.requiresTotemSpirit === 'eagle' && !hasTotemEagle) return;

    const shouldInclude =
      option.isCoreFeature ||
      selectedSet.has(option.id) ||
      additionalIds.has(option.id);

    if (!shouldInclude || seen.has(option.id)) return;
    seen.add(option.id);

    // 強制從 SKILLS_DB[id] 載入深拷貝（額外種族技除外）
    if (SKILLS_DB[option.id]) {
      const fresh = getSkillById(option.id);
      const merged = {
        ...fresh,
        isCoreFeature: Boolean(option.isCoreFeature),
        isDomainSpell: Boolean(option.isDomainSpell),
        subclassId: option.subclassId ?? fresh.subclassId ?? null,
        subclassSpellAccess: Boolean(option.subclassSpellAccess),
        choiceGroup: option.choiceGroup ?? fresh.choiceGroup,
        minLevel: option.minLevel ?? fresh.minLevel ?? 1,
        isBonusAction: option.isBonusAction ?? fresh.isBonusAction,
        actionType: option.actionType ?? fresh.actionType
      };
      instantiated.push(merged);
    } else {
      instantiated.push(structuredClone(option));
    }
  });

  return instantiated;
}

export function getFighterSelectionValidation(classId, subclassId, selectedSkillIds) {
  const options = getClassSkillOptions(classId, subclassId, [], [], selectedSkillIds);
  if (['fighter', 'paladin', 'ranger'].includes(classId)) {
    const styles = options.filter(skill => skill.fighterChoiceGroup === 'fightingStyle');
    const selectedStyles = selectedSkillIds.filter(id => styles.some(skill => skill.id === id));
    const classLabel = { fighter: '戰士', paladin: '聖武士', ranger: '遊俠' }[classId];
    if (selectedStyles.length !== 1) return `${classLabel}必須選擇一項戰鬥風格。`;
    if (classId === 'fighter' && subclassId === 'battle_master') {
      const maneuvers = options.filter(skill => skill.fighterChoiceGroup === 'battleMasterManeuver');
      const selectedManeuvers = selectedSkillIds.filter(id => maneuvers.some(skill => skill.id === id));
      if (selectedManeuvers.length !== 3) return '戰鬥大師必須選擇三項戰技。';
    }
  }
  if (classId === 'barbarian' && subclassId === 'totem_warrior') {
    const spirits = options.filter(skill => skill.choiceGroup === 'totemSpirit');
    const selectedSpirits = selectedSkillIds.filter(id => spirits.some(skill => skill.id === id));
    if (selectedSpirits.length !== 1) return '圖騰武士道途必須選擇一項圖騰之靈（熊／鷹／狼）。';
  }
  if (classId === 'druid' && subclassId === 'land') {
    const terrains = options.filter(skill => skill.choiceGroup === 'landTerrain');
    const selectedTerrains = selectedSkillIds.filter(id => terrains.some(skill => skill.id === id));
    if (selectedTerrains.length !== 1) return '大地結社必須選擇一項結社地形。';
  }
  if (classId === 'monk' && subclassId === 'four_elements') {
    const disciplines = options.filter(skill => skill.choiceGroup === 'monkElementalDiscipline');
    const selectedDisciplines = selectedSkillIds.filter(id => disciplines.some(skill => skill.id === id));
    if (selectedDisciplines.length !== 1) return '四象宗 Lv.3 必須從 6 項元素法門中選擇 1 項。';
  }
  if (classId === 'cleric' && subclassId === 'nature') {
    const natureCantrips = options.filter(skill => skill.choiceGroup === 'natureCantrip');
    const selectedNatureCantrips = selectedSkillIds.filter(id => natureCantrips.some(skill => skill.id === id));
    if (selectedNatureCantrips.length !== 1) return '自然領域（自然侍僧）必須選擇 1 個德魯伊戲法。';
  }
  if (classId === 'ranger' && subclassId === 'hunter') {
    const preys = options.filter(skill => skill.choiceGroup === 'hunterPrey');
    const selectedPreys = selectedSkillIds.filter(id => preys.some(skill => skill.id === id));
    if (selectedPreys.length !== 1) return '獵人遊俠必須選擇一項獵人之掠（巨像殺手／巨人殺手／群體破壞者）。';
  }
  if (classId === 'ranger' && subclassId === 'beast_master') {
    const companions = options.filter(skill => skill.choiceGroup === 'rangerCompanion');
    const selectedCompanions = selectedSkillIds.filter(id => companions.some(skill => skill.id === id));
    if (selectedCompanions.length !== 1) return '馴獸師遊俠必須選擇 1 種 CR ≤ 1/4 野獸夥伴。';
  }
  if (classId === 'sorcerer') {
    const metas = options.filter(skill => skill.sorcererChoiceGroup === 'metamagic');
    const selectedMetas = selectedSkillIds.filter(id => metas.some(skill => skill.id === id));
    if (selectedMetas.length !== 2) return '術士 Lv.3 必須從 7 種保留超魔中選擇 2 項。';
    if (subclassId === 'draconic') {
      const ancestries = options.filter(skill => skill.choiceGroup === 'draconicAncestry');
      const selectedAncestries = selectedSkillIds.filter(id => ancestries.some(skill => skill.id === id));
      if (selectedAncestries.length !== 1) return '龍族血脈術士必須選擇 1 項龍族先祖。';
    }
  }
  if (classId === 'warlock') {
    const boons = options.filter(skill => skill.choiceGroup === 'warlockPactBoon');
    const selectedBoons = selectedSkillIds.filter(id => boons.some(skill => skill.id === id));
    if (selectedBoons.length !== 1) return '邪術師 Lv.3 必須選擇 1 項魔契恩賜（鎖鏈／刃契／魔典）。';
    const invs = options.filter(skill => skill.warlockChoiceGroup === 'invocation');
    const selectedInvs = selectedSkillIds.filter(id => invs.some(skill => skill.id === id));
    if (selectedInvs.length !== 2) return '邪術師 Lv.3 必須從魔能祈喚中選擇 2 項。';
  }
  return '';
}

export function getSubclassResourcePool(classId, subclassId) {
  if (classId === 'fighter' && subclassId === 'battle_master') {
    return { name: '戰技骰 (d8)', current: 4, max: 4, diceSides: 8, shortRest: true };
  }
  if (classId === 'cleric') {
    return { name: '引導神力', current: 1, max: 1, shortRest: true };
  }
  return null;
}

export function getCantripSelectionLimit(classId, subclassId = null) {
  if (classId === 'wizard') return 3;
  if (classId === 'sorcerer') return 4;
  if (classId === 'warlock') return 2;
  if (classId === 'bard') return 2;
  if (classId === 'cleric') return 3;
  if (classId === 'druid') return subclassId === 'land' ? 3 : 2;
  if (classId === 'fighter' && subclassId === 'eldritch_knight') return 2;
  if (classId === 'rogue' && subclassId === 'arcane_trickster') return 2;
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
    return { 1: level <= 4 ? 2 : 3 };
  }
  return null;
}

export function getSubclassSpellValidation(classId, subclassId, spellSkills, spellLimit) {
  const cantrips = spellSkills.filter(isCantripSkill);
  const leveledSpells = spellSkills.filter(isSpellSkill);
  const unavailableSpell = spellSkills.find(skill => (skill.minLevel || 1) > 3);
  if (unavailableSpell) return `《${unavailableSpell.name}》須達 Lv.${unavailableSpell.minLevel} 才能選擇。`;
  const cantripLimit = getCantripSelectionLimit(classId, subclassId);
  if (cantripLimit !== null && cantrips.length > cantripLimit) {
    const label = classId === 'fighter' && subclassId === 'eldritch_knight'
      ? '奧法騎士'
      : classId === 'rogue' && subclassId === 'arcane_trickster'
        ? '詭術師（除專屬法師之手巧技外）'
        : classId === 'druid' && subclassId === 'land'
          ? '大地結社德魯伊'
          : { wizard: '法師', sorcerer: '術士', warlock: '邪術師', bard: '吟遊詩人', cleric: '牧師', druid: '德魯伊' }[classId] || '此職業';
    return `${label} Lv.3 最多選擇 ${cantripLimit} 個戲法。`;
  }
  if (classId === 'fighter' && subclassId === 'eldritch_knight') {
    if (leveledSpells.length > spellLimit) {
      return `奧法騎士最多選擇 ${spellLimit} 個環階法術。`;
    }
  } else if (classId === 'rogue' && subclassId === 'arcane_trickster') {
    if (leveledSpells.length > spellLimit) {
      return `詭術師最多選擇 ${spellLimit} 個環階法術。`;
    }
  } else if (spellLimit > 0 && leveledSpells.length > spellLimit) {
    return `此職業最多選擇 ${spellLimit} 個已知／準備法術。`;
  }
  if (classId === 'rogue' && subclassId === 'arcane_trickster') {
    const invalidSchoolSpell = leveledSpells.find(skill => !ARCANE_TRICKSTER_SCHOOLS.has(skill.school || skill.spellSchool));
    if (invalidSchoolSpell) {
      return `詭術師僅能學習惑控（Enchantment）或幻術（Illusion）學派法術，《${invalidSchoolSpell.name}》不符規定。`;
    }
  }
  const requiredSchools = classId === 'fighter' && subclassId === 'eldritch_knight'
    ? new Set(['abjuration', 'evocation'])
    : null;
  if (requiredSchools && leveledSpells.length >= spellLimit) {
    const compliantCount = leveledSpells.filter(skill => requiredSchools.has(skill.school || skill.spellSchool)).length;
    if (compliantCount < 2) {
      return '此子職業的法術中至少兩個須屬於防護或塑能學派。';
    }
  }
  return '';
}
