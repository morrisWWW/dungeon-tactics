/**
 * 自動規則核對與單一資料源（SSOT）完整性檢測引擎
 * 嚴格比對 docs/rules/07_roster_decisions.md 白名單、SKILLS_DB、戰前整備與進場實例化技能是否 100% 一致。
 */
import {
  ARCANE_TRICKSTER_SCHOOLS,
  CLASS_SUBCLASSES,
  getClassSkillOptions,
  getDefaultFightingStyleId,
  getDefaultMultiChoiceIds,
  getDefaultSubclassChoiceIds,
  instantiateHeroSkills
} from '../data/classRules.js';
import { HIGH_ELF_CANTRIP_IDS, STARTING_WEAPONS } from '../data/characterOptions.js';
import { HERO_TEMPLATES } from '../data/heroes.js';
import { CLASS_SKILL_POOLS, SKILLS_DB } from '../data/skillsAndSpells.js';

const REQUIRED_SKILL_FIELDS = [
  'id', 'name', 'school', 'level', 'actionType',
  'range', 'aoeShape', 'saveStat', 'dice', 'duration', 'desc'
];

/** 依 docs/rules/07_roster_decisions.md 審定之 12 職業完整白名單 */
export const ROSTER_WHITELIST = Object.freeze({
  barbarian: {
    subclasses: ['berserker', 'totem_warrior'],
    cantrips: [],
    spells: []
  },
  bard: {
    subclasses: ['lore', 'valor'],
    cantrips: ['blade_ward', 'true_strike', 'vicious_mockery'],
    spells: [
      'bane', 'dissonant_whispers', 'faerie_fire',
      'healing_word', 'cure_wounds', 'heroism', 'sleep', 'tashas_laughter',
      'blindness_deafness', 'cloud_of_daggers', 'crown_of_madness', 'heat_metal',
      'hold_person', 'invisibility', 'lesser_restoration', 'see_invisibility', 'shatter', 'silence',
      'dispel_magic', 'fear', 'hypnotic_pattern', 'stinking_cloud'
    ]
  },
  cleric: {
    subclasses: ['life', 'light', 'nature', 'tempest', 'war'],
    cantrips: ['resistance', 'sacred_flame', 'spare_the_dying'],
    spells: [
      'bane', 'bless', 'cure_wounds', 'guiding_bolt', 'healing_word', 'inflict_wounds', 'sanctuary', 'shield_of_faith',
      'aid', 'blindness_deafness', 'hold_person', 'lesser_restoration',
      'protection_from_poison', 'silence', 'spiritual_weapon', 'warding_bond',
      'animate_dead', 'beacon_of_hope', 'bestow_curse', 'dispel_magic', 'mass_healing_word',
      'protection_from_energy', 'remove_curse', 'revivify', 'spirit_guardians'
    ]
  },
  druid: {
    subclasses: ['land', 'moon'],
    cantrips: ['poison_spray', 'produce_flame', 'resistance', 'shillelagh', 'thorn_whip'],
    spells: [
      'cure_wounds', 'entangle', 'faerie_fire', 'fog_cloud', 'healing_word', 'longstrider', 'thunderwave',
      'barkskin', 'flame_blade', 'flaming_sphere', 'gust_of_wind',
      'heat_metal', 'hold_person', 'lesser_restoration', 'moonbeam', 'spike_growth',
      'call_lightning', 'conjure_animals', 'dispel_magic', 'protection_from_energy', 'sleet_storm', 'wind_wall'
    ]
  },
  fighter: {
    subclasses: ['champion', 'battle_master', 'eldritch_knight'],
    cantrips: [],
    spells: [],
    maneuverCount: 15
  },
  monk: {
    subclasses: ['open_hand', 'shadow', 'four_elements'],
    cantrips: [],
    spells: [],
    elementalDisciplineCount: 6
  },
  paladin: {
    subclasses: ['devotion', 'ancients', 'vengeance'],
    cantrips: [],
    spells: [
      'bless', 'compelled_duel', 'cure_wounds', 'divine_favor', 'heroism',
      'searing_smite', 'shield_of_faith', 'thunderous_smite', 'wrathful_smite',
      'aid', 'branding_smite', 'lesser_restoration', 'magic_weapon', 'protection_from_poison'
    ]
  },
  ranger: {
    subclasses: ['hunter', 'beast_master'],
    cantrips: [],
    spells: [
      'cure_wounds', 'ensnaring_strike', 'fog_cloud',
      'hail_of_thorns', 'hunters_mark', 'longstrider',
      'barkskin', 'lesser_restoration', 'protection_from_poison', 'silence', 'spike_growth'
    ],
    beastCompanionCount: 8
  },
  rogue: {
    subclasses: ['thief', 'arcane_trickster'],
    cantrips: [],
    spells: []
  },
  sorcerer: {
    subclasses: ['draconic', 'wild_magic'],
    cantrips: [
      'acid_splash', 'blade_ward', 'chill_touch', 'fire_bolt',
      'poison_spray', 'ray_of_frost', 'shocking_grasp', 'true_strike'
    ],
    spells: [
      'burning_hands', 'chromatic_orb', 'color_spray', 'expeditious_retreat',
      'fog_cloud', 'mage_armor', 'magic_missile', 'ray_of_sickness',
      'shield', 'sleep', 'thunderwave', 'witch_bolt',
      'blindness_deafness', 'blur', 'cloud_of_daggers', 'crown_of_madness', 'darkness',
      'enlarge_reduce', 'gust_of_wind', 'hold_person', 'invisibility',
      'mirror_image', 'misty_step', 'phantasmal_force', 'scorching_ray',
      'see_invisibility', 'shatter', 'web',
      'blink', 'counterspell', 'dispel_magic', 'fear', 'fireball', 'fly', 'haste',
      'hypnotic_pattern', 'lightning_bolt', 'protection_from_energy', 'sleet_storm', 'slow', 'stinking_cloud'
    ],
    metamagicCount: 7
  },
  warlock: {
    subclasses: ['archfey', 'fiend'],
    cantrips: ['blade_ward', 'chill_touch', 'eldritch_blast', 'poison_spray', 'true_strike'],
    spells: [
      'armor_of_agathys', 'arms_of_hadar', 'expeditious_retreat',
      'hellish_rebuke', 'hex', 'witch_bolt',
      'cloud_of_daggers', 'crown_of_madness', 'darkness', 'hold_person', 'invisibility',
      'mirror_image', 'misty_step', 'ray_of_enfeeblement', 'shatter',
      'counterspell', 'dispel_magic', 'fear', 'fly', 'hunger_of_hadar', 'hypnotic_pattern', 'vampiric_touch'
    ],
    invocationCount: 9
  },
  wizard: {
    subclasses: ['abjuration', 'enchantment', 'evocation', 'necromancy'],
    cantrips: [
      'acid_splash', 'blade_ward', 'chill_touch', 'fire_bolt',
      'poison_spray', 'ray_of_frost', 'shocking_grasp', 'true_strike'
    ],
    spells: [
      'burning_hands', 'chromatic_orb', 'color_spray', 'expeditious_retreat',
      'find_familiar', 'fog_cloud', 'grease', 'longstrider', 'mage_armor', 'magic_missile',
      'ray_of_sickness', 'shield', 'sleep', 'tashas_laughter', 'thunderwave', 'witch_bolt',
      'blindness_deafness', 'blur', 'cloud_of_daggers', 'crown_of_madness', 'darkness',
      'enlarge_reduce', 'flaming_sphere', 'gust_of_wind', 'hold_person', 'invisibility',
      'magic_weapon', 'melf_acid_arrow', 'mirror_image', 'misty_step',
      'phantasmal_force', 'ray_of_enfeeblement', 'scorching_ray', 'see_invisibility', 'shatter', 'web',
      'animate_dead', 'bestow_curse', 'blink', 'counterspell', 'dispel_magic', 'fear', 'fireball',
      'fly', 'haste', 'lightning_bolt', 'protection_from_energy', 'sleet_storm', 'slow', 'stinking_cloud', 'vampiric_touch'
    ]
  }
});

/** 07_roster_decisions.md 明確移除之非法殘留黑名單 */
const FORBIDDEN_SUBCLASSES = new Set([
  'knowledge', 'trickery', 'assassin', 'great_old_one',
  'divination', 'illusion', 'transmutation', 'conjuration'
]);

const FORBIDDEN_SKILL_IDS = new Set([
  // 明確移除的職業／子職業能力
  'spirit_seeker', 'expertise', 'f_maneuver_disarm', 'weapon_bond', 'slow_fall',
  'divine_sense', 'favored_enemy', 'natural_explorer', 'primeval_awareness',
  'thieves_cant', 'sr_meta_subtle', 'minor_conjuration',
  'wl_inv_devils_sight', 'wl_inv_mask_of_many_faces', 'wl_inv_misty_visions',
  'wl_inv_beast_speech', 'wl_inv_beast_eyes', 'wl_inv_eldritch_sight',
  'wl_inv_eyes_of_the_rune_keeper', 'wl_inv_gaze_of_two_minds',
  'wl_inv_beguiling_influence', 'wl_inv_one_with_shadows',
  // 全職業皆移除之非戰鬥／低戰棋價值法術（保留 see_invisibility、fly、mage_hand_legerdemain）
  // 戲法
  'friends', 'message', 'thaumaturgy', 'prestidigitation', 'druidcraft',
  'light', 'dancing_lights', 'mending', 'mage_hand', 'minor_illusion', 'guidance',
  // 1 環
  'charm_person', 'speak_with_animals', 'animal_friendship', 'alarm', 'comprehend_languages',
  'detect_evil_and_good', 'detect_magic', 'detect_poison_and_disease', 'disguise_self',
  'identify', 'illusory_script', 'purify_food_and_drink', 'create_or_destroy_water',
  'floating_disk', 'tensers_floating_disk', 'unseen_servant', 'feather_fall', 'jump',
  'silent_image', 'goodberry', 'command', 'protection_from_evil_and_good',
  // 2 環
  'calm_emotions', 'suggestion', 'detect_thoughts', 'zone_of_truth', 'enthrall',
  'animal_messenger', 'arcane_lock', 'knock', 'continual_flame', 'darkvision',
  'find_traps', 'locate_object', 'locate_animals_or_plants', 'magic_mouth',
  'nystuls_magic_aura', 'rope_trick', 'gentle_repose', 'beast_sense', 'spider_climb',
  'alter_self', 'levitate', 'enhance_ability', 'pass_without_trace',
  'augury', 'find_steed', 'cordon_of_arrows', 'prayer_of_healing',
  // 3 環
  'tongues', 'speak_with_dead', 'speak_with_plants', 'sending', 'feign_death',
  'clairvoyance', 'create_food_and_water', 'tiny_hut', 'leomunds_tiny_hut', 'daylight',
  'nondetection', 'meld_into_stone', 'phantom_steed', 'water_walk', 'water_breathing',
  'glyph_of_warding', 'gaseous_form', 'major_image', 'plant_growth', 'magic_circle'
]);

const EXPECTED_THROWN_WEAPONS = [
  { id: 'dagger', normalRangeTiles: 4, maxRangeTiles: 12 },
  { id: 'handaxe', normalRangeTiles: 4, maxRangeTiles: 12 },
  { id: 'javelin', normalRangeTiles: 6, maxRangeTiles: 24 },
  { id: 'light_hammer', normalRangeTiles: 4, maxRangeTiles: 12 },
  { id: 'spear', normalRangeTiles: 4, maxRangeTiles: 12 },
  { id: 'trident', normalRangeTiles: 4, maxRangeTiles: 12 },
  { id: 'dart', normalRangeTiles: 4, maxRangeTiles: 12 },
  { id: 'net', normalRangeTiles: 1, maxRangeTiles: 3 }
];

function diffSets(expectedArr, actualArr) {
  const expected = new Set(expectedArr);
  const actual = new Set(actualArr);
  const missing = [...expected].filter(x => !actual.has(x));
  const extra = [...actual].filter(x => !expected.has(x));
  return { missing, extra };
}

/**
 * 執行完整規則與 SSOT 一致性自動核對
 * @returns {{ ok: boolean, checkedClasses: number, checkedCombinations: number, totalSkillsInDb: number, errors: string[] }}
 */
export function runRosterDiagnostics() {
  const errors = [];
  const allSkillIds = Object.keys(SKILLS_DB);

  // 1. 檢查 SKILLS_DB 欄位完整性與黑名單零殘留
  allSkillIds.forEach(id => {
    const entry = SKILLS_DB[id];
    if (entry.id !== id) {
      errors.push(`[SKILLS_DB] 鍵名「${id}」與內部 id「${entry.id}」不一致。`);
    }
    REQUIRED_SKILL_FIELDS.forEach(field => {
      if (!(field in entry)) {
        errors.push(`[SKILLS_DB] 技能「${id}」缺少標準欄位「${field}」。`);
      }
    });
    if (FORBIDDEN_SKILL_IDS.has(id)) {
      errors.push(`[黑名單殘留] SKILLS_DB 含已明確移除的非法條目：「${id}」(${entry.name})。`);
    }
  });

  // 2. 檢查 HERO_TEMPLATES 禁止內嵌重複技能，且 defaultSkills 100% 來自 SKILLS_DB
  HERO_TEMPLATES.forEach(hero => {
    if (Array.isArray(hero.skills) && hero.skills.length > 0) {
      errors.push(`[HERO_TEMPLATES] ${hero.id} 仍內嵌 ${hero.skills.length} 筆寫死技能物件，違反單一資料源原則。`);
    }
    (hero.defaultSkills || []).forEach(skillId => {
      if (!SKILLS_DB[skillId]) {
        errors.push(`[HERO_TEMPLATES] ${hero.id}.defaultSkills 參照了不存在於 SKILLS_DB 的 ID：「${skillId}」。`);
      }
    });
  });

  // 3. 逐一比對 12 職業 × 全子職業的白名單、整備清單與進場實例化技能
  let checkedCombinations = 0;
  Object.entries(ROSTER_WHITELIST).forEach(([classId, spec]) => {
    const actualSubclasses = (CLASS_SUBCLASSES[classId] || []).map(s => s.id);
    actualSubclasses.forEach(subId => {
      if (FORBIDDEN_SUBCLASSES.has(subId)) {
        errors.push(`[子職業黑名單] ${classId} 仍包含已移除子職業：「${subId}」。`);
      }
    });
    const subDiff = diffSets(spec.subclasses, actualSubclasses);
    if (subDiff.missing.length) errors.push(`[子職業遺漏] ${classId} 缺少：${subDiff.missing.join(', ')}`);
    if (subDiff.extra.length) errors.push(`[子職業非法殘留] ${classId} 多出：${subDiff.extra.join(', ')}`);

    const pool = CLASS_SKILL_POOLS[classId];
    if (!pool) {
      errors.push(`[CLASS_SKILL_POOLS] 缺少職業「${classId}」的配置池。`);
      return;
    }

    const cantripDiff = diffSets(spec.cantrips, pool.cantripIds || []);
    if (cantripDiff.missing.length) errors.push(`[戲法遺漏] ${classId} 缺少：${cantripDiff.missing.join(', ')}`);
    if (cantripDiff.extra.length) errors.push(`[戲法非法殘留] ${classId} 多出：${cantripDiff.extra.join(', ')}`);

    const spellDiff = diffSets(spec.spells, pool.spellIds || []);
    if (spellDiff.missing.length) errors.push(`[法術遺漏] ${classId} 缺少：${spellDiff.missing.join(', ')}`);
    if (spellDiff.extra.length) errors.push(`[法術非法殘留] ${classId} 多出：${spellDiff.extra.join(', ')}`);

    if (spec.maneuverCount !== undefined) {
      const count = (pool.subclassChoiceIds?.battle_master || []).length;
      if (count !== spec.maneuverCount) {
        errors.push(`[戰技數量] fighter.battle_master 應為 ${spec.maneuverCount} 項，實際為 ${count} 項。`);
      }
    }
    if (spec.elementalDisciplineCount !== undefined) {
      const count = (pool.subclassChoiceIds?.four_elements || []).length;
      if (count !== spec.elementalDisciplineCount) {
        errors.push(`[元素法門數量] monk.four_elements 應為 ${spec.elementalDisciplineCount} 項，實際為 ${count} 項。`);
      }
    }
    if (spec.beastCompanionCount !== undefined) {
      const count = (pool.subclassChoiceIds?.beast_master || []).length;
      if (count !== spec.beastCompanionCount) {
        errors.push(`[野獸夥伴數量] ranger.beast_master 應為 ${spec.beastCompanionCount} 種，實際為 ${count} 種。`);
      }
    }
    if (spec.metamagicCount !== undefined) {
      const count = (pool.metamagicIds || []).length;
      if (count !== spec.metamagicCount) {
        errors.push(`[超魔數量] sorcerer 應為 ${spec.metamagicCount} 種，實際為 ${count} 種。`);
      }
    }
    if (spec.invocationCount !== undefined) {
      const count = (pool.invocationIds || []).length;
      if (count !== spec.invocationCount) {
        errors.push(`[魔能祈喚數量] warlock 應為 ${spec.invocationCount} 項，實際為 ${count} 項。`);
      }
    }

    // 模擬每個子職業的「戰前整備勾選 -> 進場 instantiateHeroSkills」100% 一致性核對
    const heroTpl = HERO_TEMPLATES.find(h => h.id === classId);
    actualSubclasses.forEach(subclassId => {
      checkedCombinations += 1;
      const picked = [...(heroTpl?.defaultSkills || [])];
      const defaultStyle = getDefaultFightingStyleId(classId);
      if (defaultStyle && !picked.includes(defaultStyle)) picked.push(defaultStyle);
      getDefaultSubclassChoiceIds(classId, subclassId).forEach(id => {
        if (!picked.includes(id)) picked.push(id);
      });
      getDefaultMultiChoiceIds(classId, subclassId).forEach(id => {
        if (!picked.includes(id)) picked.push(id);
      });

      const prepOptions = getClassSkillOptions(classId, subclassId, [], [], picked);
      const prepOptionIds = new Set(prepOptions.map(s => s.id));
      const validPicked = picked.filter(id => prepOptionIds.has(id));

      // Lv.3 與 Lv.5 雙重進場驗證
      [3, 5].forEach(level => {
        const battleSkills = instantiateHeroSkills(classId, subclassId, validPicked, level);
        const battleSkillIds = new Set(battleSkills.map(s => s.id));

        // 驗證每筆進場技能皆存在於 SKILLS_DB 且名稱一致、無黑名單殘留
        battleSkills.forEach(skill => {
          const canonical = SKILLS_DB[skill.id];
          if (!canonical) {
            errors.push(`[進場非法技能] ${classId}/${subclassId}(Lv.${level}) 出現不存在於 SKILLS_DB 的「${skill.id}」。`);
          } else if (canonical.name !== skill.name) {
            errors.push(`[進場覆寫異常] ${classId}/${subclassId}(Lv.${level}) 技能「${skill.id}」名稱遭竄改（「${skill.name}」≠「${canonical.name}」）。`);
          }
          if (FORBIDDEN_SKILL_IDS.has(skill.id)) {
            errors.push(`[進場黑名單殘留] ${classId}/${subclassId}(Lv.${level}) 進場含非法技能「${skill.id}」。`);
          }
        });

        // 驗證戰前勾選的每一項（且等級已達標）皆 100% 進入戰鬥實例
        validPicked.forEach(id => {
          const opt = prepOptions.find(s => s.id === id);
          if (opt && (opt.minLevel || 1) <= level && !battleSkillIds.has(id)) {
            errors.push(`[進場遺漏] ${classId}/${subclassId}(Lv.${level}) 戰前已選「${id}」，但進場實例化遺失！`);
          }
        });
      });
    });
  });

  // 4. 驗證 8 大投擲武器屬性與正常／最大射程
  EXPECTED_THROWN_WEAPONS.forEach(expected => {
    const weapon = STARTING_WEAPONS.find(w => w.id === expected.id);
    if (!weapon) {
      errors.push(`[投擲武器遺漏] STARTING_WEAPONS 缺少「${expected.id}」。`);
      return;
    }
    if (weapon.thrown !== true) {
      errors.push(`[投擲屬性遺漏] 武器「${expected.id}」未標記 thrown: true。`);
    }
    if (weapon.normalRangeTiles !== expected.normalRangeTiles || weapon.maxRangeTiles !== expected.maxRangeTiles) {
      errors.push(`[投擲射程錯誤] 武器「${expected.id}」應為 ${expected.normalRangeTiles}/${expected.maxRangeTiles} 格，實際為 ${weapon.normalRangeTiles}/${weapon.maxRangeTiles} 格。`);
    }
  });

  // 5. 驗證詭術師僅能學習惑控與幻術學派之環階法術，且保留專屬法師之手巧技
  const atOptions = getClassSkillOptions('rogue', 'arcane_trickster', [], [], []);
  atOptions
    .filter(sk => (sk.spellLevel || 0) >= 1 && !sk.isCoreFeature)
    .forEach(sk => {
      if (!ARCANE_TRICKSTER_SCHOOLS.has(sk.school || sk.spellSchool)) {
        errors.push(`[詭術師學派越權] 詭術師可選法術包含非惑控/幻術學派：「${sk.id}」(${sk.school})。`);
      }
    });
  if (!atOptions.some(sk => sk.id === 'mage_hand_legerdemain')) {
    errors.push('[詭術師核心遺漏] rogue/arcane_trickster 缺少必留職業能力「mage_hand_legerdemain」。');
  }

  // 6. 驗證高等精靈戲法池、領域／宗主／大地結社地形法術無無效 ID 或黑名單殘留
  HIGH_ELF_CANTRIP_IDS.forEach(id => {
    if (!SKILLS_DB[id]) errors.push(`[HIGH_ELF_CANTRIP_IDS] 參照了不存在於 SKILLS_DB 的 ID：「${id}」。`);
    if (FORBIDDEN_SKILL_IDS.has(id)) errors.push(`[HIGH_ELF_CANTRIP_IDS] 包含黑名單戲法：「${id}」。`);
  });
  Object.entries(CLASS_SKILL_POOLS).forEach(([classId, pool]) => {
    const checkNestedIds = (label, mapObj) => {
      Object.entries(mapObj || {}).forEach(([subKey, ids]) => {
        (ids || []).forEach(id => {
          if (!SKILLS_DB[id]) errors.push(`[${classId}.${label}.${subKey}] 參照了不存在於 SKILLS_DB 的 ID：「${id}」。`);
          if (FORBIDDEN_SKILL_IDS.has(id)) errors.push(`[${classId}.${label}.${subKey}] 包含黑名單法術：「${id}」。`);
        });
      });
    };
    checkNestedIds('domainSpellIds', pool.domainSpellIds);
    checkNestedIds('patronSpellIds', pool.patronSpellIds);
    (pool.levelUpIds || []).forEach(id => {
      if (!SKILLS_DB[id]) errors.push(`[${classId}.levelUpIds] 參照了不存在於 SKILLS_DB 的 ID：「${id}」。`);
      if (FORBIDDEN_SKILL_IDS.has(id)) errors.push(`[${classId}.levelUpIds] 包含黑名單法術：「${id}」。`);
    });
  });
  (CLASS_SKILL_POOLS.druid.subclassChoiceIds?.land || []).forEach(terrainKey => {
    const terrain = SKILLS_DB[terrainKey];
    (terrain?.spells || []).forEach(id => {
      if (!SKILLS_DB[id]) errors.push(`[druid.land.${terrainKey}] 參照了不存在於 SKILLS_DB 的 ID：「${id}」。`);
      if (FORBIDDEN_SKILL_IDS.has(id)) errors.push(`[druid.land.${terrainKey}] 包含黑名單法術：「${id}」。`);
    });
  });

  // 7. 驗證必留項目（see_invisibility、fly、mage_hand_legerdemain）完好存在
  ['see_invisibility', 'fly', 'mage_hand_legerdemain'].forEach(requiredId => {
    if (!SKILLS_DB[requiredId]) {
      errors.push(`[必留項目遺漏] SKILLS_DB 缺少必留項目：「${requiredId}」。`);
    }
    if (FORBIDDEN_SKILL_IDS.has(requiredId)) {
      errors.push(`[必留項目誤入黑名單] FORBIDDEN_SKILL_IDS 不得包含：「${requiredId}」。`);
    }
  });

  return {
    ok: errors.length === 0,
    checkedClasses: Object.keys(ROSTER_WHITELIST).length,
    checkedCombinations,
    totalSkillsInDb: allSkillIds.length,
    thrownWeaponsVerified: EXPECTED_THROWN_WEAPONS.length,
    errors
  };
}
