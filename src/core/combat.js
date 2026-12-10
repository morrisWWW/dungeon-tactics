/** 動作經濟、攻擊、豁免、傷害與玩家技能結算。 */
import { runGoblinAI } from './ai.js';
import {
  campaignState,
  getAlertnessTier,
  getCurrentCampaignRoom,
  getNextUnlockableLevel,
  rollBattleGoldReward,
  rollBattleXpReward,
  SHORT_REST_ENCOUNTER_SKILL_IDS
} from './campaignState.js';
import { getEffectiveMaxHp, getEffectiveSpeed, hasCondition, isIncapacitated, isMovementDisabled, isProhibitedHarmfulTarget } from './conditions.js';
import { getDiceRollCount, rollDiceSet, rollDie } from './dice.js';
import { getLevelCombatBonuses, getLevelUpSkills, getLevelUpSummary } from './levelUp.js';
import { canMakeFiveFootMeleeAttack, canPlaceFootprint, computeHexPullDestination, computeHexPushDestination, computeReachableTiles, evaluateLineAndCover, evaluateLineAndCoverBetweenUnits, findFreeFootprintNear, formatMove, getAffectedTilesForAoe, getAoeShapeLabel, getHexNeighbors, getPointToUnitDistance, getUnitDistance, hasLineOfSight, hasLineOfSightBetweenUnits, hasLineOfSightFromUnit, hexDistance, isInsideBoard, isRotatableAoeShape } from './geometry.js';
import { battleState, buildObstacleTileSet, getCurrentUnit, getFootprintTiles, getObstacleOccupiedTiles, getOccupyingUnitAt, getUnitAt, getUnitOccupiedTiles, isPillar, prepState, unitOccupiesTile } from './state.js';
import { BATTLEFIELD_TEMPLATES, BOARD_COLS, BOARD_ROWS, DIFFICULTY_PRESETS, PILLAR_PRESETS } from '../data/constants.js';
import {
  SORCERER_METAMAGICS,
  getClassSkillOptions,
  getDefaultFightingStyleId,
  getDefaultMultiChoiceIds,
  getDefaultSubclassChoiceIds,
  getDefaultSubclassId,
  getSubclassResourcePool,
  getSpellcastingAbility,
  getSubclass,
  getSubclassSpellSlots,
  instantiateHeroSkills
} from '../data/classRules.js';
import { getAvailableWildShapeBeasts } from '../data/wildShapeBeasts.js';
import {
  buildScaledRangerCompanion,
  getAvailableFamiliars,
  getRangerCompanionById
} from '../data/companionsAndFamiliars.js';
import { lookupWildMagicSurge } from '../data/wildMagicTable.js';
import { CR2_SUMMON_BEASTS, MONSTER_DB, generateEncounterForNode } from '../data/enemies.js';
import {
  STARTING_ARMORS,
  STARTING_WEAPONS,
  buildDragonBreathSkill,
  calculateArmorClass,
  getDefaultArmorId,
  getDefaultWeaponLoadout,
  getDragonbornAncestry,
  getShieldsForClass
} from '../data/characterOptions.js';
import { SKILLS_DB } from '../data/skillsAndSpells.js';
import { CONSUMABLES, createItemInstance, getEquipmentBonuses, normalizeEquipmentSlots, rollLootPool } from '../data/items.js';
import { getHeroTemplate } from './customHeroes.js';
import { playSfx } from '../ui/audio.js';
import { addCombatLog, formatStatusDuration, renderAllBattleUI, renderD20ResolutionPanel, showToast, spawnFloatingText, updateD20Display } from '../ui/hudView.js';
import { renderLootChoices } from '../ui/modals.js';
import {
  playAoeSpellVfx,
  playAttackSpecVfx,
  playBuffVfx,
  playCritBurstVfx,
  playDebuffVfx,
  playHealVfx,
  playProjectileVfx,
  spawnPixelFloatingText
} from '../ui/vfxEngine.js';

let activePendingRollResolver = null;

/** 取消任何等待中的 D20 結算或反應確認（例如撤退或重新開戰時）。 */
export function cancelPendingRollResolution(fallbackValue = false) {
  battleState.pendingRollResolution = null;
  battleState.lockedAoeTarget = null;
  battleState.lockedMoveTarget = null;
  if (activePendingRollResolver) {
    const resolver = activePendingRollResolver;
    activePendingRollResolver = null;
    resolver(fallbackValue);
  }
  renderD20ResolutionPanel();
}

/** 在技能面板的常駐「D20 擲骰與反應結算區」內顯示二選一／反應介入確認（取代所有彈窗）。 */
function promptInlineReaction({
  badgeText = '等待反應介入',
  dieLabel = '反應',
  dieValue = '⚡',
  dieTone = 'neutral',
  title = '觸發反應動作！',
  bodyHtml = '',
  outcomeText = '請決定是否消耗反應／資源介入',
  confirmLabel = '確認發動',
  cancelLabel = '放棄／保留',
  accent = 'amber'
}) {
  return new Promise(resolve => {
    cancelPendingRollResolution(false);
    const finish = (answer) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(answer);
    };
    activePendingRollResolver = finish;
    battleState.pendingRollResolution = {
      kind: 'reaction_choice',
      badgeText,
      dieLabel,
      dieValue,
      dieTone,
      title,
      formulaHtml: bodyHtml,
      outcomeText,
      outcomeTone: 'neutral',
      actions: [],
      confirmButtons: [
        {
          id: 'inline-confirm',
          label: confirmLabel,
          tone: accent === 'sky' ? 'sky' : 'amber',
          onClick: () => {
            playSfx('click');
            finish(true);
          }
        },
        {
          id: 'inline-cancel',
          label: cancelLabel,
          tone: 'cancel',
          onClick: () => {
            playSfx('click');
            finish(false);
          }
        }
      ]
    };
    renderAllBattleUI();
  });
}

/**
 * 在頂部「🎲 D20 擲骰與反應結算區 (#d20-resolution-panel)」內顯示可點選單選按鈕與確認／取消控制，
 * 全面取代 window.prompt 系統彈窗。
 */
function promptInlineChoice({
  badgeText = '技能選項確認',
  dieLabel = '選項',
  dieValue = '✨',
  dieTone = 'neutral',
  title = '請選擇技能效果',
  bodyHtml = '',
  actionsHeading = '🎯 請點選選項並按確認：',
  options = [],
  defaultValue = undefined,
  confirmLabel = '✅ 確認施放',
  cancelLabel = '↩️ 取消／返回'
}) {
  if (!options.length) return Promise.resolve(null);
  return new Promise(resolve => {
    cancelPendingRollResolution(null);
    let selectedIdx = defaultValue !== undefined
      ? Math.max(0, options.findIndex(opt => opt.value === defaultValue))
      : 0;
    const finish = (val) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(val);
    };
    activePendingRollResolver = finish;

    const rebuild = () => {
      const curr = options[selectedIdx] || options[0];
      const confirmText = typeof confirmLabel === 'function' ? confirmLabel(curr) : confirmLabel;
      battleState.pendingRollResolution = {
        kind: 'inline_choice',
        badgeText,
        dieLabel,
        dieValue: curr.dieValue ?? dieValue,
        dieTone,
        title,
        formulaHtml: bodyHtml,
        outcomeText: curr.detail || `目前選擇：${curr.label}，按「${confirmText}」確認執行。`,
        outcomeTone: 'positive',
        actionsHeading,
        actions: options.map((opt, idx) => {
          const isSel = idx === selectedIdx;
          return {
            id: `inline-opt-${idx}`,
            label: `${isSel ? '✅ ' : ''}${opt.label}`,
            tone: isSel ? (opt.tone || 'emerald') : 'slate',
            active: isSel,
            disabled: Boolean(opt.disabled),
            onClick: () => {
              selectedIdx = idx;
              playSfx('click');
              rebuild();
            }
          };
        }),
        confirmButtons: [
          {
            id: 'inline-choice-confirm',
            label: confirmText,
            tone: 'confirm',
            onClick: () => {
              playSfx('click');
              finish(curr.value);
            }
          },
          {
            id: 'inline-choice-cancel',
            label: cancelLabel,
            tone: 'cancel',
            onClick: () => {
              playSfx('click');
              finish(null);
            }
          }
        ]
      };
      renderAllBattleUI();
    };

    rebuild();
  });
}

/** 頂部結算區內嵌《水鞭》多組選項（氣點消耗＋豁免失敗附加效果） */
function promptInlineWaterWhip(unit, skill, target) {
  const canUpcast = (unit.level || 3) >= 5 && (unit.resourcePool?.current || 0) >= 3;
  return new Promise(resolve => {
    cancelPendingRollResolution(null);
    let extraKi = 0;
    let effectChoice = 'prone';
    const finish = (val) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(val);
    };
    activePendingRollResolver = finish;

    const rebuild = () => {
      const kiCost = (skill.diceCost || 2) + extraKi;
      const diceCount = (skill.diceCount || 3) + extraKi;
      const effectDesc = effectChoice === 'prone' ? '擊倒在地 (Prone)' : '拉近最多 25 呎（5 格）';
      const groups = [];
      if (canUpcast) {
        groups.push({
          heading: `💧 1. 選擇消耗真氣點數（當前剩餘 ${unit.resourcePool?.current || 0}/${unit.resourcePool?.max || 0} 氣）：`,
          actions: [
            {
              id: 'ww-ki-2',
              label: `${extraKi === 0 ? '✅ ' : ''}消耗 2 氣（3d10 鈍擊）`,
              tone: extraKi === 0 ? 'sky' : 'slate',
              active: extraKi === 0,
              onClick: () => { extraKi = 0; playSfx('click'); rebuild(); }
            },
            {
              id: 'ww-ki-3',
              label: `${extraKi === 1 ? '✅ ' : ''}消耗 3 氣（4d10 鈍擊）`,
              tone: extraKi === 1 ? 'sky' : 'slate',
              active: extraKi === 1,
              onClick: () => { extraKi = 1; playSfx('click'); rebuild(); }
            }
          ]
        });
      }
      groups.push({
        heading: '🌊 2. 選擇敏捷豁免失敗時的附加效果：',
        actions: [
          {
            id: 'ww-eff-prone',
            label: `${effectChoice === 'prone' ? '✅ ' : ''}⬇️ 擊倒在地 (Prone)`,
            tone: effectChoice === 'prone' ? 'amber' : 'slate',
            active: effectChoice === 'prone',
            onClick: () => { effectChoice = 'prone'; playSfx('click'); rebuild(); }
          },
          {
            id: 'ww-eff-pull',
            label: `${effectChoice === 'pull' ? '✅ ' : ''}🪝 拉近最多 25 呎 (5 格)`,
            tone: effectChoice === 'pull' ? 'emerald' : 'slate',
            active: effectChoice === 'pull',
            onClick: () => { effectChoice = 'pull'; playSfx('click'); rebuild(); }
          }
        ]
      });
      battleState.pendingRollResolution = {
        kind: 'inline_water_whip',
        badgeText: '🌊 四象秘術：水鞭設定',
        dieLabel: `${diceCount}D10`,
        dieValue: `${kiCost}氣`,
        dieTone: 'neutral',
        title: `${unit.name} · 《水鞭》➔【${target.name}】`,
        formulaHtml: `<span class="text-sky-200">敏捷豁免 DC ${skill.saveDc || 13}（成功傷害減半且無附加效果）</span>`,
        outcomeText: `確認後將消耗 ${kiCost} 氣，造成 ${diceCount}d10 鈍擊傷，豁免失敗則「${effectDesc}」。`,
        outcomeTone: 'positive',
        actionGroups: groups,
        confirmButtons: [
          {
            id: 'ww-confirm',
            label: `✅ 確認施放《水鞭》（${kiCost} 氣 · ${diceCount}d10）`,
            tone: 'confirm',
            onClick: () => { playSfx('click'); finish({ extraKi, effectChoice }); }
          },
          {
            id: 'ww-cancel',
            label: '↩️ 取消／返回',
            tone: 'cancel',
            onClick: () => { playSfx('click'); finish(null); }
          }
        ]
      };
      renderAllBattleUI();
    };

    rebuild();
  });
}

/** 頂部結算區內嵌《聖療術》點數選擇器 */
function promptInlineLayOnHands(unit, ally) {
  const pool = unit.resourcePool?.current || 0;
  if (pool < 1) return Promise.resolve(null);
  const maxHp = getEffectiveMaxHp(ally);
  const missing = Math.max(1, maxHp - ally.hp);
  let chosenHp = Math.min(pool, Math.min(missing, 5));
  return new Promise(resolve => {
    cancelPendingRollResolution(null);
    const finish = (val) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(val);
    };
    activePendingRollResolver = finish;

    const rebuild = () => {
      const presets = Array.from(new Set([
        1,
        Math.min(5, pool),
        Math.min(10, pool),
        Math.min(missing, pool),
        pool
      ])).filter(v => v >= 1 && v <= pool).sort((a, b) => a - b);

      const presetActions = presets.map(val => {
        const isFull = val === Math.min(missing, pool) && missing <= pool;
        const isAll = val === pool && val > 1;
        const tag = isFull ? `（補滿）` : isAll ? `（全池）` : '';
        return {
          id: `loh-preset-${val}`,
          label: `${chosenHp === val ? '✅ ' : ''}${val} HP${tag}`,
          tone: chosenHp === val ? 'emerald' : 'slate',
          active: chosenHp === val,
          onClick: () => { chosenHp = val; playSfx('click'); rebuild(); }
        };
      });

      const adjustActions = [
        {
          id: 'loh-minus-5',
          label: '-5',
          tone: 'slate',
          disabled: chosenHp <= 1,
          onClick: () => { chosenHp = Math.max(1, chosenHp - 5); playSfx('click'); rebuild(); }
        },
        {
          id: 'loh-minus-1',
          label: '-1',
          tone: 'slate',
          disabled: chosenHp <= 1,
          onClick: () => { chosenHp = Math.max(1, chosenHp - 1); playSfx('click'); rebuild(); }
        },
        {
          id: 'loh-plus-1',
          label: '+1',
          tone: 'sky',
          disabled: chosenHp >= pool,
          onClick: () => { chosenHp = Math.min(pool, chosenHp + 1); playSfx('click'); rebuild(); }
        },
        {
          id: 'loh-plus-5',
          label: '+5',
          tone: 'sky',
          disabled: chosenHp >= pool,
          onClick: () => { chosenHp = Math.min(pool, chosenHp + 5); playSfx('click'); rebuild(); }
        }
      ];

      const projectedHp = Math.min(maxHp, ally.hp + chosenHp);
      battleState.pendingRollResolution = {
        kind: 'inline_lay_on_hands',
        badgeText: '💚 聖武士《聖療術》點數選擇',
        dieLabel: '聖療池',
        dieValue: `${chosenHp}`,
        dieTone: 'positive',
        title: `${unit.name} · 治療【${ally.name}】（${ally.hp}/${maxHp} HP）`,
        formulaHtml: `<span class="text-emerald-200">聖療池剩餘 <b>${pool}</b> 點 · 預計治療後 HP：<b>${projectedHp}/${maxHp}</b>（剩餘聖療池：${pool - chosenHp} 點）</span>`,
        outcomeText: `點選快捷數值或微調後，按下「✅ 確認治療」即消耗主要動作與 ${chosenHp} 點聖療池。`,
        outcomeTone: 'positive',
        actionGroups: [
          { heading: '💚 快捷治療點數：', actions: presetActions },
          { heading: '🔧 精細微調：', actions: adjustActions }
        ],
        confirmButtons: [
          {
            id: 'loh-confirm',
            label: `✅ 確認治療 ${chosenHp} HP`,
            tone: 'confirm',
            onClick: () => { playSfx('click'); finish(chosenHp); }
          },
          {
            id: 'loh-cancel',
            label: '↩️ 取消／返回',
            tone: 'cancel',
            onClick: () => { playSfx('click'); finish(null); }
          }
        ]
      };
      renderAllBattleUI();
    };

    rebuild();
  });
}

/** 詢問目標是否消耗反應施放《護盾術》以完全抵消來襲《魔法飛彈》（內嵌於技能面板）。 */
async function promptInlineShieldForMagicMissile(target, attacker, incomingDmg) {
  const avail = getShieldReactionAvailability(target);
  if (!avail) return false;
  const { skill, slotLevel } = avail;
  const wants = await promptInlineReaction({
    badgeText: '魔法飛彈反應',
    dieLabel: '必中',
    dieValue: '🛡️',
    dieTone: 'negative',
    title: `【${target.name}】成為《魔法飛彈》目標！`,
    bodyHtml: `<b>${attacker?.name || '敵軍'}</b> 射出必中《魔法飛彈》（預計造成 <b>${incomingDmg}</b> 點力場傷害）。是否消耗反應與 <b>${slotLevel} 環法術位</b> 施放《護盾術》，AC +5 並完全抵消本次魔法飛彈？`,
    outcomeText: '施放《護盾術》將令本次魔法飛彈傷害歸零！',
    confirmLabel: `🛡️ 施放護盾術 (消耗 ${slotLevel} 環)`,
    cancelLabel: '✅ 確認承受傷害',
    accent: 'sky'
  });
  if (!wants || !battleState.active) return false;
  applyShieldReactionCast(target, skill, slotLevel);
  return true;
}

function getClassId(unit) {
  return unit.classId || unit.id;
}

function getExhaustionLevel(unit) {
  return unit?.exhaustion ?? unit?.exhaustionLevel ?? 0;
}

function isLightMeleeWeaponAttack(atk) {
  return Boolean(atk && atk.isWeaponAttack && atk.lightWeapon && !atk.isRangedWeapon && !atk.isRangedSpell);
}

function canUseOffhandAttack(unit) {
  return Boolean(
    unit &&
    unit.mainHandLightAttackUsedThisTurn &&
    unit.offhandAttackPending &&
    unit.hasBonusAction &&
    isLightMeleeWeaponAttack(unit.offhandAttack)
  );
}

function triggerArcaneWardOnCast(caster, spell, castLevel = null) {
  if (!caster || caster.classId !== 'wizard' || caster.subclassId !== 'abjuration') return;
  if (spell?.isCantrip) return;
  const spellLevel = castLevel ?? spell?.slotLevel ?? spell?.spellLevel ?? 0;
  if (spell?.spellSchool !== 'abjuration' || !Number.isInteger(spellLevel) || spellLevel < 1) return;
  const wardMax = Math.max(1, 2 * (caster.level || 3) + (caster.stats?.int || 0));
  if (!caster.arcaneWard?.created) {
    caster.arcaneWard = { current: wardMax, max: wardMax, created: true };
    caster.tempHp = Math.max(caster.tempHp || 0, wardMax);
    spawnFloatingText(caster.x, caster.y, `+${wardMax} 臨時 HP`, 'text-sky-300');
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️【${caster.name}】</span>觸發「奧術守護」，獲得 <b>${wardMax}</b> 點臨時生命（2×等級＋智力；持續至長休，每次長休僅可建立一次）。`,
      'border-sky-400 bg-slate-900/75'
    );
  } else {
    caster.arcaneWard.max = wardMax;
    const prevWard = Math.max(0, Math.min(wardMax, caster.arcaneWard.current ?? 0));
    const regain = 2 * spellLevel;
    const nextWard = Math.min(wardMax, prevWard + regain);
    const actualRegain = nextWard - prevWard;
    caster.arcaneWard.current = nextWard;
    caster.tempHp = Math.max(caster.tempHp || 0, nextWard);
    if (actualRegain > 0) {
      spawnFloatingText(caster.x, caster.y, `+${actualRegain} 奧術守護`, 'text-sky-300');
    }
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️【${caster.name}】</span>施放 ${spellLevel} 環防護法術，奧術守護恢復 <b>${actualRegain}</b> 點臨時生命（護盾 ${nextWard}/${wardMax}）。`,
      'border-sky-400 bg-slate-900/75'
    );
  }
}

function endRage(unit, reason = '狂暴結束') {
  if (!unit || !unit.statuses?.some(status => status.id === 'raging')) return false;
  unit.statuses = unit.statuses.filter(status => status.id !== 'raging');
  if (unit.frenzyExhaustionPending) {
    unit.frenzyExhaustionPending = false;
    const nextExhaustion = Math.min(6, getExhaustionLevel(unit) + 1);
    unit.exhaustion = nextExhaustion;
    unit.exhaustionLevel = nextExhaustion;
    unit.hp = Math.min(unit.hp, getEffectiveMaxHp(unit));
    addCombatLog(
      `<span class="text-amber-300 font-bold">🔥【${unit.name}】</span>狂暴結束（${reason}），因《狂亂追擊》附加 1 層力竭狀態（目前第 ${nextExhaustion} 級，屬性檢定承受劣勢，直至長休消除）。`,
      'border-amber-500 bg-amber-950/35'
    );
    if (nextExhaustion >= 6) {
      unit.hp = 0;
      unit.isDead = true;
      addCombatLog(`<span class="text-rose-500 font-black">⚰️【${unit.name}】</span>力竭達到第 6 級，死亡！`, 'border-rose-600 bg-rose-950/50');
    }
  } else {
    addCombatLog(
      `<span class="text-amber-300 font-bold">🔥【${unit.name}】</span>狂暴結束（${reason}）。`,
      'border-amber-400 bg-slate-900/75'
    );
  }
  return true;
}

function applyProneCondition(unit) {
  if (!unit || (unit.faction === 'player' && unit.hp <= 0) ||
    (unit.statuses || []).some(status => ['prone', 'grease_prone'].includes(status.id))) return;
  unit.statuses.push({
    id: 'prone',
    name: '倒地',
    duration: 99,
    prone: true,
    attackDisadvantage: true
  });
}

function hasVisibleFrightener(unit) {
  if (!hasCondition(unit, 'frightened')) return false;
  return (unit.statuses || []).some(status => {
    if (!status.frightened && !['frightened', 'fear'].includes(status.id)) return false;
    const source = battleState.units.find(candidate => candidate.uid === status.sourceUid);
    return source && !source.isDead && source.hp > 0 &&
      hasLineOfSight(unit.x, unit.y, source.x, source.y);
  });
}

function rollAbilityCheckD20(unit, label, statKey = null) {
  const first = rollD20ForUnit(unit, label);
  const hasAdvantage = statKey === 'str' && (unit?.statuses || []).some(status => status.id === 'raging');
  const hasDisadvantage = getExhaustionLevel(unit) >= 1 ||
    hasCondition(unit, 'poisoned') ||
    hasVisibleFrightener(unit) ||
    (unit?.statuses || []).some(status => status.abilityCheckDisadvantage);
  if (hasAdvantage && !hasDisadvantage) return Math.max(first, rollD20ForUnit(unit, label));
  if (hasDisadvantage && !hasAdvantage) return Math.min(first, rollD20ForUnit(unit, label));
  return first;
}

function getAvailableManeuverReaction(unit, skillId) {
  const skill = unit?.skills?.find(candidate => candidate.id === skillId);
  const cost = skill?.diceCost || 1;
  return skill && unit.hasReaction && !isIncapacitated(unit) && unit.resourcePool?.current >= cost ? skill : null;
}

function spendManeuverReaction(unit, skill) {
  unit.hasReaction = false;
  unit.resourcePool.current = Math.max(0, unit.resourcePool.current - (skill.diceCost || 1));
}

function spendManeuverDie(unit, skill) {
  const cost = skill.diceCost || 1;
  if (!unit.resourcePool || unit.resourcePool.current < cost) return false;
  unit.resourcePool.current -= cost;
  return true;
}

function getAvailableShieldSpellSlot(unit, skill) {
  const minLevel = skill.spellLevel || 1;
  const availableLevels = Object.entries(unit?.spellSlots || {})
    .filter(([level, count]) => Number(level) >= minLevel && count > 0)
    .map(([level]) => Number(level));
  if (!availableLevels.length) return null;
  return getClassId(unit) === 'warlock'
    ? Math.max(...availableLevels)
    : Math.min(...availableLevels);
}

function getShieldReactionAvailability(unit) {
  if (!unit || unit.faction !== 'player' || !unit.hasReaction || isIncapacitated(unit)) return null;
  if (unit.statuses?.some(status => status.id === 'shield' || status.id === 'shield_spell')) return null;
  const skill = unit.skills?.find(candidate => candidate.id === 'shield' || candidate.spellKey === 'shield');
  if (!skill) return null;
  if (unit.bonusActionSpellCastThisTurn && getCurrentUnit()?.uid === unit.uid) return null;
  const slotLevel = getAvailableShieldSpellSlot(unit, skill);
  if (!slotLevel || !unit.spellSlots || (unit.spellSlots[slotLevel] || 0) <= 0) return null;
  return { skill, slotLevel };
}

export function getEffectiveSpellRange(unit, skill) {
  let range = skill?.range || 0;
  const hasDistant = unit?.classId === 'sorcerer' &&
    (unit.activeMetamagic === 'distant' || unit.lastCastMetamagic === 'distant') &&
    (skill?.isSpell || skill?.spellLevel || skill?.isCantrip) &&
    !skill?.targetSelfOnly &&
    range >= 1;
  if (hasDistant) {
    range = range <= 1 ? 6 : range * 2;
  }
  return range;
}

function getMetamagicSpCost(metamagicId, skill) {
  if (metamagicId === 'quickened') return 2;
  if (metamagicId === 'heightened') return 3;
  if (metamagicId === 'twinned') return Math.max(1, skill?.spellLevel || 1);
  return 1;
}

export function isMetamagicApplicableToSkill(metamagicId, skill) {
  if (!metamagicId || !skill) return false;
  const isSpell = Boolean((skill.isSpell || skill.isCantrip || (skill.spellLevel || 0) > 0) && !skill.isKiSpell);
  if (!isSpell) return false;
  switch (metamagicId) {
    case 'quickened':
      return !skill.isBonusAction && !skill.isReaction && !skill.isFreeAction;
    case 'twinned':
      return !skill.aoeShape && !skill.targetSelfOnly && !skill.dualAdjacentTarget &&
        ['attack', 'attack_save', 'save_dmg', 'save_status', 'buff', 'heal', 'dispel_magic'].includes(skill.type);
    case 'careful':
      return Boolean(skill.saveStat) && (Boolean(skill.aoeShape) || skill.type === 'aoe_save');
    case 'distant':
      return !skill.targetSelfOnly && (skill.range || 0) >= 1;
    case 'empowered':
      return !skill.noDamage && (
        (skill.diceCount || 0) > 0 ||
        (skill.dice?.count || 0) > 0 ||
        skill.type === 'auto_hit'
      );
    case 'extended':
      return (skill.duration || 0) >= 10 ||
        (skill.zoneDuration || 0) >= 10 ||
        (skill.applyStatus?.duration || 0) >= 10 ||
        (skill.applyStatusOnFail?.duration || 0) >= 10;
    case 'heightened':
      return Boolean(skill.saveStat || ['aoe_save', 'save_dmg', 'save_status', 'attack_save'].includes(skill.type));
    default:
      return false;
  }
}

export function isQuickenedSpellCast(unit, skill) {
  if (!unit || !skill || !(skill.isSpell || skill.isCantrip || (skill.spellLevel || 0) > 0) || skill.isKiSpell) return false;
  if (skill.isBonusAction || skill.isReaction || skill.isFreeAction) return false;
  const surgeBonus = unit.statuses?.some(s => s.allSpellsBonusAction);
  if (surgeBonus) return true;
  return unit.classId === 'sorcerer' &&
    unit.activeMetamagic === 'quickened' &&
    (unit.resourcePool?.current || 0) >= 2;
}

const NO_VERBAL_SPELLS = new Set(['hypnotic_pattern', 'true_strike', 'counterspell']);

function isUnitEthereal(unit) {
  return Boolean(unit?.statuses?.some(s => s.ethereal));
}

export function isUnitSilenced(unit) {
  if (!unit) return false;
  /* 非沉默領域來源的沉默狀態（如狂野魔法粉紅泡泡）一律生效 */
  if (unit.statuses?.some(s => s.silenced && !s.fromSilenceZone && !(s.id === 'silenced' && s.sourceUid))) {
    return true;
  }
  if (!battleState.activeZones?.length) return false;
  const footprint = getUnitOccupiedTiles(unit);
  return battleState.activeZones.some(z =>
    z.type === 'silence' &&
    footprint.some(fp => z.tiles.some(pt => pt.x === fp.x && pt.y === fp.y))
  );
}

function isSightTargetSpell(skill) {
  if (!skill) return false;
  const isSpell = Boolean(skill.isSpell || skill.spellLevel || skill.isCantrip);
  if (!isSpell || skill.targetSelfOnly || (skill.range || 0) <= 1) return false;
  if (['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(skill.aoeShape)) return false;
  if (['attack', 'attack_save', 'multi_attack', 'eldritch_blast'].includes(skill.type)) return false;
  return skill.requiresSight !== false;
}

export function getAdjacentSleepyAllies(unit) {
  if (!unit || unit.isDead || unit.hp <= 0) return [];
  return battleState.units.filter(ally =>
    ally.uid !== unit.uid &&
    ally.faction === unit.faction &&
    !ally.isDead &&
    ally.hp > 0 &&
    getUnitDistance(unit, ally) <= 1 &&
    (ally.statuses || []).some(s => ['sleep', 'hypnotic_pattern'].includes(s.id))
  );
}

function wakeSleepyAlly(waker, ally) {
  if (!waker || !ally) return;
  const hadSleep = (ally.statuses || []).some(s => s.id === 'sleep');
  const hadHypnotic = (ally.statuses || []).some(s => s.id === 'hypnotic_pattern');
  ally.statuses = (ally.statuses || []).filter(s => !['sleep', 'hypnotic_pattern'].includes(s.id));
  if (hadSleep) applyProneCondition(ally);
  const label = hadSleep && hadHypnotic ? '沉睡與催眠圖紋' : hadSleep ? '沉睡' : '催眠圖紋';
  playSfx('heal');
  spawnFloatingText(ally.x, ally.y, '👋 已搖醒！', 'text-emerald-300');
  addCombatLog(
    `<span class="text-emerald-300 font-bold">👋【${waker.name}】</span>消耗主要動作搖醒相鄰隊友【${ally.name}】，立即解除《${label}》！`,
    'border-emerald-400 bg-emerald-950/25'
  );
}

function maybeIgniteWebZonesAtTiles(attacker, tiles, dmgType) {
  if (dmgType !== '火焰' || !Array.isArray(tiles) || !tiles.length) return;
  const hitWebZones = battleState.activeZones.filter(z =>
    z.type === 'web' &&
    z.tiles.some(zt => tiles.some(pt => pt.x === zt.x && pt.y === zt.y))
  );
  if (!hitWebZones.length) return;
  for (const webZone of hitWebZones) {
    battleState.activeZones = battleState.activeZones.filter(z => z.id !== webZone.id);
    const affectedUids = new Set();
    const victims = [];
    battleState.units.forEach(u => {
      if (u.isDead || u.hp <= 0 || isUnitEthereal(u)) return;
      const fp = getUnitOccupiedTiles(u);
      const inWeb = fp.some(tile => webZone.tiles.some(wt => wt.x === tile.x && wt.y === tile.y));
      if (inWeb && !affectedUids.has(u.uid)) {
        affectedUids.add(u.uid);
        victims.push(u);
      }
      u.statuses = (u.statuses || []).filter(s => !(s.id === 'webbed' && s.sourceUid === webZone.casterUid));
    });
    const burnRoll = rollDiceSet(2, 4);
    const burnedNames = [];
    victims.forEach(v => {
      const dealt = applyDamageToUnit(attacker, v, burnRoll.total, '火焰', false, '《蛛網術燃燒》', { isWebBurn: true, suppressResistLog: true });
      const note = formatDamageModifierNote(battleState.lastDamageInfo);
      burnedNames.push(`${v.name.split(' · ')[0]}(-${dealt}${note})`);
    });
    addCombatLog(
      `<span class="text-orange-300 font-bold">🔥 火焰點燃了《${webZone.name}》！</span>蛛網瞬間化為灰燼並解除網內束縛${burnedNames.length ? `，網內生物承受 2d4(${burnRoll.rolls.join('+')}) = <b>${burnRoll.total}</b> 點火焰傷：${burnedNames.join('、')}` : ''}！`,
      'border-orange-500 bg-orange-950/35'
    );
  }
}

function enforceSlowActionLimit(unit, usedType) {
  if (!unit?.statuses?.some(s => s.slowActionLimit)) return;
  if (usedType === 'action') {
    unit.hasBonusAction = false;
  } else if (usedType === 'bonus') {
    unit.hasAction = false;
  }
}

function applyHasteLethargy(target) {
  if (!target || target.isDead || target.hp <= 0) return;
  target.statuses = target.statuses.filter(s => s.id !== 'haste_lethargy');
  target.statuses.push({
    id: 'haste_lethargy',
    name: '加速昏睡 (1輪無法移動/動作)',
    duration: 1,
    incapacitated: true,
    rooted: true
  });
  spawnFloatingText(target.x, target.y, '⏳加速昏睡 1 輪', 'text-amber-300');
  addCombatLog(
    `<span class="text-amber-300 font-bold">⏳【${target.name}】</span>的《加速術》結束，陷入 1 輪昏睡（下回合無法移動或執行任何動作）！`,
    'border-amber-400 bg-amber-950/30'
  );
}

async function promptEmpoweredSpellReroll(caster, rolls, diceSides, spellName) {
  if (!Array.isArray(rolls) || rolls.length === 0) {
    return { rolls: [], total: 0, rerolled: false };
  }
  const baseTotal = rolls.reduce((a, b) => a + b, 0);
  if (!caster || caster.faction !== 'player' || caster.classId !== 'sorcerer' ||
    !(caster.metamagicIds || []).includes('empowered') ||
    (caster.resourcePool?.current || 0) < 1 ||
    caster._empoweredUsedThisCast) {
    return { rolls, total: baseTotal, rerolled: false };
  }
  const maxReroll = Math.max(1, caster.stats?.cha || 1);
  const diceChips = rolls.map(v => {
    const tone = v <= Math.ceil(diceSides / 2) ? 'text-rose-300 border-rose-500/60 bg-rose-950/40' : 'text-emerald-200 border-emerald-500/40 bg-emerald-950/30';
    return `<span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded border text-[11px] font-black ${tone}">${v}</span>`;
  }).join(' ');
  const wantsEmpower = await new Promise(resolve => {
    cancelPendingRollResolution(false);
    const finish = (ok) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(Boolean(ok));
    };
    activePendingRollResolver = finish;
    battleState.pendingRollResolution = {
      kind: 'empowered_spell',
      badgeText: '✨ 術士超魔：強效法術 · 傷害重骰決策',
      dieLabel: `d${diceSides}×${rolls.length}`,
      dieValue: baseTotal,
      dieTone: 'neutral',
      title: `${caster.name} · 《${spellName}》原始傷害骰總計 ${baseTotal}`,
      formulaHtml: `<div class="flex flex-wrap items-center gap-1 mt-0.5">${diceChips} <span class="text-slate-300 text-[11px] ml-1">= <b class="text-amber-200">${baseTotal}</b>（剩餘術法點：${caster.resourcePool.current}/${caster.resourcePool.max}）</span></div>`,
      outcomeText: `可消耗 1 術法點重骰最多 ${maxReroll} 顆（魅力調整值）最低點數傷害骰並取新結果。`,
      outcomeTone: 'neutral',
      actions: [],
      confirmButtons: [
        {
          id: 'empowered_trigger',
          label: `✨ 發動強效超魔（消耗 1 術法點，重骰最多 ${maxReroll} 顆低點數傷害骰）`,
          tone: 'amber',
          onClick: () => {
            playSfx('dice');
            finish(true);
          }
        },
        {
          id: 'empowered_skip',
          label: '✅ 保留原始傷害（不消耗術法點）',
          tone: 'confirm',
          onClick: () => {
            playSfx('click');
            finish(false);
          }
        }
      ]
    };
    renderAllBattleUI({ popD20Die: true });
  });

  if (!wantsEmpower || !battleState.active || (caster.resourcePool?.current || 0) < 1) {
    return { rolls, total: baseTotal, rerolled: false };
  }
  caster.resourcePool.current = Math.max(0, caster.resourcePool.current - 1);
  caster._empoweredUsedThisCast = true;
  const oldRolls = [...rolls];
  const newRolls = [...rolls];
  const indexed = oldRolls.map((val, idx) => ({ val, idx })).sort((a, b) => a.val - b.val);
  const rerollCount = Math.min(maxReroll, indexed.length);
  const details = [];
  for (let i = 0; i < rerollCount; i++) {
    const item = indexed[i];
    const rerolledVal = rollDie(diceSides);
    newRolls[item.idx] = rerolledVal;
    details.push(`第${item.idx + 1}顆:${item.val}➔${rerolledVal}`);
  }
  const newTotal = newRolls.reduce((a, b) => a + b, 0);
  const diff = newTotal - baseTotal;
  const diffStr = diff >= 0 ? `+${diff}` : `${diff}`;
  addCombatLog(
    `<span class="text-rose-300 font-bold">✨ 強效超魔重骰明細</span>（【${caster.name}】消耗 1 術法點增幅《${spellName}》，重骰 ${details.length}/${maxReroll} 顆）：原 [${oldRolls.join('+')}=${baseTotal}] ➔ (${details.join('、')}) ➔ 新 [<b>${newRolls.join('+')}=${newTotal}</b>]（${diffStr}）！`,
    'border-rose-400 bg-rose-950/30'
  );
  return { rolls: newRolls, total: newTotal, rerolled: true };
}

async function promptCarefulSpellAllies(caster, alliesInArea, spellName) {
  const maxProtect = Math.max(1, caster.stats?.cha || 1);
  if (!alliesInArea.length) return new Set();
  const selectedUids = new Set(alliesInArea.slice(0, maxProtect).map(a => a.uid));
  const confirmed = await new Promise(resolve => {
    cancelPendingRollResolution(false);
    const finish = (ok) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(Boolean(ok));
    };
    activePendingRollResolver = finish;
    const buildCarefulView = () => {
      const actions = alliesInArea.map(ally => {
        const isSel = selectedUids.has(ally.uid);
        return {
          id: `careful_ally_${ally.uid}`,
          label: `${isSel ? '🛡️ 庇護中 ✅' : '⬜ 未庇護'} · ${ally.name.split(' · ')[0]} (${ally.hp}/${getEffectiveMaxHp(ally)} HP)`,
          tone: isSel ? 'emerald' : 'slate',
          active: isSel,
          onClick: () => {
            if (isSel) {
              selectedUids.delete(ally.uid);
            } else if (selectedUids.size >= maxProtect) {
              showToast(`謹慎超魔最多庇護 ${maxProtect} 名友軍（魅力調整值），請先取消一名再勾選。`);
              return;
            } else {
              selectedUids.add(ally.uid);
            }
            playSfx('click');
            buildCarefulView();
          }
        };
      });
      battleState.pendingRollResolution = {
        kind: 'careful_spell_select',
        badgeText: '🛡️ 謹慎超魔 · 自選庇護友軍',
        dieLabel: '庇護名額',
        dieValue: `${selectedUids.size}/${maxProtect}`,
        dieTone: 'positive',
        title: `${caster.name} · 《${spellName}》謹慎法術庇護名單`,
        formulaHtml: `<span class="text-emerald-200">請點選最多 <b>${maxProtect}</b> 名範圍內友軍（魅力調整值），被庇護友軍將自動通過本次豁免檢定：</span>`,
        outcomeText: `已選擇庇護 ${selectedUids.size}/${maxProtect} 名友軍，按下「✅ 確認結算」立即生效。`,
        outcomeTone: 'positive',
        actions,
        confirmButtons: [
          {
            id: 'confirm_careful_allies',
            label: '✅ 確認結算',
            tone: 'confirm',
            onClick: () => {
              playSfx('click');
              finish(true);
            }
          }
        ]
      };
      renderAllBattleUI();
    };
    buildCarefulView();
  });
  return confirmed ? selectedUids : new Set(alliesInArea.slice(0, maxProtect).map(a => a.uid));
}

async function promptHeightenedSpellTarget(caster, enemiesInArea, defaultUid, spellName) {
  if (!enemiesInArea.length) return null;
  if (enemiesInArea.length === 1) return enemiesInArea[0].uid;
  let chosenUid = enemiesInArea.some(e => e.uid === defaultUid) ? defaultUid : enemiesInArea[0].uid;
  const confirmed = await new Promise(resolve => {
    cancelPendingRollResolution(false);
    const finish = (ok) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(Boolean(ok));
    };
    activePendingRollResolver = finish;
    const buildHeightenedView = () => {
      const chosenUnit = enemiesInArea.find(e => e.uid === chosenUid) || enemiesInArea[0];
      const actions = enemiesInArea.map(enemy => {
        const isSel = enemy.uid === chosenUid;
        return {
          id: `heightened_target_${enemy.uid}`,
          label: `${isSel ? '🔮 劣勢目標 ✅' : '⬜ 選擇目標'} · ${enemy.name.split(' · ')[0]} (${enemy.hp}/${enemy.maxHp} HP)`,
          tone: isSel ? 'purple' : 'slate',
          active: isSel,
          onClick: () => {
            chosenUid = enemy.uid;
            playSfx('click');
            buildHeightenedView();
          }
        };
      });
      battleState.pendingRollResolution = {
        kind: 'heightened_spell_select',
        badgeText: '🔮 高階超魔 · 指定豁免劣勢目標',
        dieLabel: '2d20取低',
        dieValue: '🔮',
        dieTone: 'negative',
        title: `${caster.name} · 《${spellName}》高階法術目標選擇`,
        formulaHtml: `<span class="text-fuchsia-200">請點選 <b>1 名敵軍目標</b>，令其對抗《${spellName}》的首次豁免檢定承受劣勢 [2d20 取低]：</span>`,
        outcomeText: `目前指定目標：【${chosenUnit.name}】將承受首次豁免劣勢 [2d20 取低]。`,
        outcomeTone: 'positive',
        actions,
        confirmButtons: [
          {
            id: 'confirm_heightened_target',
            label: '✅ 確認目標並結算',
            tone: 'confirm',
            onClick: () => {
              playSfx('click');
              finish(true);
            }
          }
        ]
      };
      renderAllBattleUI();
    };
    buildHeightenedView();
  });
  return confirmed ? chosenUid : defaultUid;
}

function getExtendedSpellDuration(caster, duration, spellName) {
  if (typeof duration !== 'number') return duration;
  if (caster?.classId !== 'sorcerer' || caster.lastCastMetamagic !== 'extended' || duration < 10) {
    return duration;
  }
  const doubled = duration < 50 ? duration * 2 : 198;
  if (!caster._extendedLoggedForCast) {
    caster._extendedLoggedForCast = true;
    addCombatLog(
      `<span class="text-rose-300 font-bold">⏳ 延時超魔</span>：【${caster.name}】《${spellName}》持續時間翻倍（${duration < 50 ? `${duration} ➔ ${doubled} 輪` : '整場長效翻倍'}）！`,
      'border-rose-400 bg-rose-950/25'
    );
  }
  return doubled;
}

export function toggleSorcererMetamagic(metamagicId) {
  const unit = getCurrentUnit();
  if (!unit || unit.faction !== 'player' || unit.classId !== 'sorcerer') return;
  if (!(unit.metamagicIds || []).includes(metamagicId)) return;
  const meta = SORCERER_METAMAGICS.find(m => m.metamagicId === metamagicId);
  if (metamagicId === 'empowered') {
    showToast('✨《強效法術》無需預先開啟！施放傷害法術擲出傷害骰後，頂部 D20 結算區會自動詢問是否消耗 1 術法點重骰低點數傷害骰（可與其他超魔並用）。');
    return;
  }
  if (unit.activeMetamagic === metamagicId) {
    unit.activeMetamagic = null;
    showToast(`已關閉超魔【${meta?.name || metamagicId}】。`);
  } else {
    const minCost = meta?.spCost || 1;
    if ((unit.resourcePool?.current || 0) < minCost) {
      showToast(`術法點不足（需要至少 ${minCost} SP）。`);
      return;
    }
    unit.activeMetamagic = metamagicId;
    showToast(`已啟用超魔【${meta?.name || metamagicId}】：下一個符合條件的法術將自動套用！`);
  }
  if (battleState.selectedActionMode?.startsWith('skill:')) {
    battleState.validTargetTiles = computeValidTargetTiles(unit, battleState.selectedActionMode);
  }
  renderAllBattleUI();
}

function findFreeTileNear(cx, cy, maxRadius = 2) {
  for (let r = 1; r <= maxRadius; r++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      for (let y = 0; y < BOARD_ROWS; y++) {
        if (hexDistance(cx, cy, x, y) === r && !isPillar(x, y) && !getOccupyingUnitAt(x, y)) {
          return { x, y };
        }
      }
    }
  }
  return null;
}

function buildSummonStandardSkills(isFamiliar = false) {
  const skills = [
    {
      id: 'summon_help',
      name: '協助 (Help)',
      icon: 'fa-handshake-angle',
      type: 'help_action',
      range: 1,
      durationText: '主要動作 · 賦予下次攻擊優勢',
      desc: '【主要動作 · 觸及 5 呎】干擾相鄰敵軍，使我方下一次對該目標的攻擊檢定獲得優勢。'
    },
    {
      id: 'summon_dodge',
      name: '閃避 (Dodge)',
      icon: 'fa-shield',
      type: 'dodge',
      range: 0,
      targetSelfOnly: true,
      durationText: '主要動作 · 受攻劣勢 1 輪',
      desc: '【主要動作】專注閃避，直到下回合開始前敵軍攻擊承受劣勢。'
    },
    {
      id: 'summon_disengage',
      name: '撤離 (Disengage)',
      icon: 'fa-person-running',
      type: 'disengage',
      range: 0,
      targetSelfOnly: true,
      durationText: '主要動作 · 不觸發借機攻擊',
      desc: '【主要動作】本回合移動不會觸發借機攻擊。'
    },
    {
      id: 'summon_dash',
      name: '疾走 (Dash)',
      icon: 'fa-wind',
      type: 'dash',
      range: 0,
      targetSelfOnly: true,
      durationText: '主要動作 · 額外移動力',
      desc: '【主要動作】本回合獲得額外等同速度的移動力。'
    }
  ];
  if (isFamiliar) {
    skills[0].desc = '【主要動作 · 觸及 5 呎】魔寵干擾相鄰敵軍，使我方下一次對該目標的攻擊檢定獲得優勢（貓頭鷹具備《飛掠》特性，協助後可無傷撤離！）。';
  }
  return skills;
}

function insertSummonIntoBattle(owner, summonUnit) {
  const currentUid = getCurrentUnit()?.uid;
  battleState.units.push(summonUnit);
  battleState.units.sort((a, b) => b.initiative - a.initiative);
  if (currentUid) {
    const idx = battleState.units.findIndex(u => u.uid === currentUid);
    if (idx >= 0) battleState.turnIndex = idx;
  }
}

function createBeastCompanionUnit(owner, spawnX, spawnY) {
  const template = getRangerCompanionById(owner.companionId || 'wolf');
  const scaled = buildScaledRangerCompanion(template, owner.level || 3, owner.profBonus || 2);
  const skills = [
    ...buildSummonStandardSkills(false),
    ...(scaled.extraSkills || []).map(s => ({ ...s, isBeastSkill: true }))
  ];
  return {
    id: `companion_${scaled.id}`,
    uid: `summon_companion_${owner.uid}_${Date.now()}`,
    faction: 'player',
    isSummon: true,
    summonType: 'beast_companion',
    summonerUid: owner.uid,
    name: `${owner.name.split(' · ')[0]}的${scaled.name.split(' ')[0]}`,
    className: `野獸夥伴 (${scaled.crLabel})`,
    icon: scaled.icon || 'fa-paw',
    tokenBg: 'from-lime-700 to-emerald-950 border-lime-300',
    creatureType: 'beast',
    maxHp: scaled.maxHp,
    hp: scaled.maxHp,
    ac: scaled.ac,
    move: scaled.move,
    remainingMove: scaled.move,
    movedTilesThisTurn: 0,
    stats: { ...scaled.stats },
    flyby: Boolean(scaled.flyby),
    packTactics: Boolean(scaled.packTactics),
    wildShapeBeast: scaled,
    basicAttack: scaled.basicAttack,
    skills,
    commandedToAttack: false,
    hasAction: true,
    hasBonusAction: true,
    hasReaction: true,
    isDisengaged: false,
    statuses: [],
    tempHp: 0,
    isDead: false,
    deathSaves: { success: 0, failure: 0 },
    isStabilized: false,
    x: spawnX,
    y: spawnY,
    initiative: Math.max(1, (owner.initiative || 10) - 0.1)
  };
}

function createFamiliarUnit(owner, template, spawnX, spawnY) {
  const skills = [
    ...buildSummonStandardSkills(true),
    ...(template.extraSkills || []).map(s => structuredClone(s))
  ];
  return {
    id: `familiar_${template.id}`,
    familiarTemplateId: template.id,
    uid: `summon_familiar_${owner.uid}_${Date.now()}`,
    faction: 'player',
    isSummon: true,
    summonType: template.isChainFamiliar ? 'chain_familiar' : 'familiar',
    summonerUid: owner.uid,
    name: `${owner.name.split(' · ')[0]}的${template.name.split(' ')[0]}`,
    className: template.isChainFamiliar ? '鎖鏈進階魔寵' : '尋獲魔寵',
    icon: template.icon || 'fa-feather',
    tokenBg: template.isChainFamiliar
      ? 'from-fuchsia-700 to-purple-950 border-fuchsia-300'
      : 'from-indigo-600 to-sky-950 border-sky-300',
    creatureType: template.creatureType || 'fey',
    maxHp: template.maxHp,
    hp: template.maxHp,
    ac: template.ac,
    move: template.move,
    remainingMove: template.move,
    movedTilesThisTurn: 0,
    stats: { ...template.stats },
    flyby: Boolean(template.flyby),
    cannotAttack: Boolean(template.cannotAttack),
    fireImmune: Boolean(template.fireImmune),
    poisonImmune: Boolean(template.poisonImmune),
    coldResist: Boolean(template.coldResist),
    fireResist: Boolean(template.fireResist),
    lightningResist: Boolean(template.lightningResist),
    physResist: Boolean(template.physResist),
    magicResistance: Boolean(template.magicResistance),
    basicAttack: template.cannotAttack ? null : structuredClone(template.basicAttack),
    skills,
    hasAction: true,
    hasBonusAction: true,
    hasReaction: true,
    isDisengaged: false,
    statuses: [],
    tempHp: 0,
    isDead: false,
    deathSaves: { success: 0, failure: 0 },
    isStabilized: false,
    x: spawnX,
    y: spawnY,
    initiative: rollDie(20) + (template.stats?.dex || 0)
  };
}

async function executeWildMagicSurge(caster, ignoreLoop = false) {
  if (!caster || caster.isDead || caster.hp <= 0) return;
  let d100 = rollDie(100);
  if (ignoreLoop && d100 <= 2) d100 = rollDie(98) + 2;
  const entry = lookupWildMagicSurge(d100);
  const rollLabel = String(d100).padStart(2, '0');
  spawnFloatingText(caster.x, caster.y, `狂野浪湧 ${rollLabel}！`, 'text-fuchsia-300');
  addCombatLog(
    `<span class="text-fuchsia-300 font-black">🌀【${caster.name}】觸發狂野魔法浪湧（d100 = ${rollLabel}）！</span>${entry.text}`,
    'border-fuchsia-500 bg-fuchsia-950/35'
  );

  const nearbyEnemies = battleState.units.filter(u =>
    u.faction !== caster.faction && !u.isDead && u.hp > 0
  ).sort((a, b) => getUnitDistance(caster, a) - getUnitDistance(caster, b));
  const livingWithin = (dist) => battleState.units.filter(u =>
    !u.isDead && u.hp > 0 && getUnitDistance(caster, u) <= dist
  );

  switch (entry.effect) {
    case 'surge_every_turn':
      caster.wildMagicSurgeEveryTurn = 10;
      break;
    case 'see_invisibility':
      caster.statuses.push({ id: 'see_invisibility', name: '識破隱形 (浪湧)', duration: 10, seeInvisibility: true });
      break;
    case 'self_fireball': {
      const shared = rollDiceSet(8, 6);
      for (const victim of livingWithin(4)) {
        await applySavingEffectOnTarget(caster, victim, {
          name: '狂野浪湧：火球術',
          saveStat: 'dex',
          saveDc: 8 + (caster.profBonus || 2) + (caster.stats?.cha || 0),
          diceCount: 8,
          diceSides: 6,
          dmgType: '火焰',
          halfOnSave: true
        }, 0, shared);
      }
      break;
    }
    case 'magic_missile_5': {
      const target = nearbyEnemies[0];
      if (target) {
        let sum = 0;
        for (let i = 0; i < 7; i++) sum += rollDie(4) + 1;
        applyDamageToUnit(caster, target, sum, '力場', false, '《狂野浪湧：5 環魔法飛彈》');
      }
      break;
    }
    case 'self_confusion':
      for (const victim of livingWithin(2)) {
        await applySavingEffectOnTarget(caster, victim, {
          name: '狂野浪湧：困惑術',
          saveStat: 'wis',
          saveDc: 8 + (caster.profBonus || 2) + (caster.stats?.cha || 0),
          diceCount: 0,
          applyStatus: { id: 'confused', name: '困惑 (失能)', duration: 3, incapacitated: true, repeatSave: 'wis' }
        });
      }
      break;
    case 'regen_5':
      caster.statuses.push({ id: 'wild_regen', name: '狂野再生 (每輪+5 HP)', duration: 10, regenHp: 5 });
      break;
    case 'self_grease':
      for (const victim of livingWithin(1)) {
        await applySavingEffectOnTarget(caster, victim, {
          name: '狂野浪湧：油膩術',
          saveStat: 'dex',
          saveDc: 8 + (caster.profBonus || 2) + (caster.stats?.cha || 0),
          diceCount: 0,
          applyStatus: { id: 'grease_prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
        });
      }
      break;
    case 'spell_attack_disadv':
      caster.statuses.push({ id: 'wild_spell_ward', name: '法術干擾 (受法攻劣勢)', duration: 10, incomingDisadvantage: true });
      break;
    case 'all_spells_bonus':
      caster.statuses.push({ id: 'wild_quicken_all', name: '狂野極速施法 (動作法術變附贈)', duration: 10, allSpellsBonusAction: true });
      break;
    case 'teleport_60': {
      const tile = findFreeTileNear(caster.x, caster.y, 6);
      if (tile) {
        caster.x = tile.x;
        caster.y = tile.y;
      }
      break;
    }
    case 'astral_banish':
      caster.statuses.push({ id: 'astral_banish', name: '星界放逐 (暫離戰場)', duration: 1, incapacitated: true, incomingDisadvantage: true });
      break;
    case 'maximize_next_spell':
      caster.maximizeNextSpell = true;
      caster.statuses.push({ id: 'wild_max_spell', name: '狂野極大化 (下次傷害法術取滿值)', duration: 10 });
      break;
    case 'heal_2d10':
      applyHealToUnit(caster, caster, rollDiceSet(2, 10).total, '狂野魔法自癒');
      break;
    case 'potted_plant':
      caster.statuses.push({ id: 'potted_plant', name: '🪴盆栽變形 (失能/全易傷)', duration: 1, incapacitated: true, allVulnerable: true });
      break;
    case 'bonus_teleport_20':
      caster.statuses.push({ id: 'wild_blink_step', name: '狂野閃步 (+4 格機動)', duration: 10, moveBonus: 4 });
      break;
    case 'self_levitate':
      caster.statuses.push({ id: 'levitate', name: '浮空 (離地 10 呎)', duration: 10, elevation: 10 });
      break;
    case 'summon_unicorn':
    case 'summon_modron': {
      const tile = findFreeTileNear(caster.x, caster.y, 2);
      if (tile) {
        const isUnicorn = entry.effect === 'summon_unicorn';
        const allySummon = {
          id: isUnicorn ? 'wild_unicorn' : 'wild_modron',
          uid: `summon_wild_${Date.now()}`,
          faction: 'player',
          isSummon: true,
          summonType: 'wild_magic',
          summonerUid: caster.uid,
          name: isUnicorn ? '狂野獨角獸 (Unicorn)' : '狂野魔冢 (Modron)',
          className: '狂野魔法召喚物',
          icon: isUnicorn ? 'fa-horse' : 'fa-robot',
          tokenBg: 'from-fuchsia-600 to-indigo-900 border-fuchsia-300',
          creatureType: isUnicorn ? 'celestial' : 'construct',
          maxHp: isUnicorn ? 30 : 12,
          hp: isUnicorn ? 30 : 12,
          ac: isUnicorn ? 12 : 15,
          move: isUnicorn ? 10 : 6,
          remainingMove: isUnicorn ? 10 : 6,
          stats: { str: 2, dex: 1, con: 2, int: 0, wis: 2, cha: 2 },
          basicAttack: {
            id: 'wild_summon_atk',
            name: isUnicorn ? '獨角獸衝角' : '魔冢拳擊',
            type: 'attack',
            range: 1,
            atkMod: isUnicorn ? 7 : 3,
            diceCount: 1,
            diceSides: isUnicorn ? 8 : 6,
            dmgMod: isUnicorn ? 4 : 1,
            dmgType: '穿刺',
            isWeaponAttack: true
          },
          skills: buildSummonStandardSkills(false),
          hasAction: true,
          hasBonusAction: true,
          hasReaction: true,
          statuses: [],
          tempHp: 0,
          isDead: false,
          x: tile.x,
          y: tile.y,
          initiative: Math.max(1, (caster.initiative || 10) - 0.2)
        };
        insertSummonIntoBattle(caster, allySummon);
      }
      break;
    }
    case 'pink_bubbles':
      caster.statuses.push({ id: 'silenced', name: '粉紅泡泡 (無法言語施法)', duration: 10, silenced: true });
      break;
    case 'spectral_shield':
      caster.statuses.push({ id: 'spectral_shield', name: '虛靈盾牌 (AC+2/免疫飛彈)', duration: 10, acBonus: 2, magicMissileImmune: true });
      break;
    case 'regain_lowest_slot':
      if (caster.spellSlots) {
        const maxSlots = campaignState.party.find(m => m.id === caster.id)?.maxSpellSlots || { 1: 4, 2: 2, 3: 2 };
        for (const lvl of [1, 2, 3]) {
          if ((maxSlots[lvl] || 0) > (caster.spellSlots[lvl] || 0)) {
            caster.spellSlots[lvl] = (caster.spellSlots[lvl] || 0) + 1;
            addCombatLog(`<span class="text-fuchsia-300 font-bold">✨【${caster.name}】</span>因狂野浪湧恢復了 1 個 ${lvl} 環法術位！`, 'border-fuchsia-400 bg-slate-900/75');
            break;
          }
        }
      }
      break;
    case 'self_fog_cloud':
      battleState.activeZones.push({
        id: `zone_wild_fog_${Date.now()}`,
        type: 'fog_cloud',
        name: '狂野雲霧術',
        casterUid: caster.uid,
        casterName: caster.name,
        casterFaction: caster.faction,
        duration: 10,
        tiles: getAffectedTilesForAoe(caster, { aoeShape: 'radius3' }, caster.x, caster.y).filter(pt => !isPillar(pt.x, pt.y)),
        triggeredThisRound: {}
      });
      break;
    case 'lightning_3_targets': {
      const targets = nearbyEnemies.filter(u => getUnitDistance(caster, u) <= 6).slice(0, 3);
      targets.forEach(target => {
        const dmg = rollDiceSet(4, 10).total;
        applyDamageToUnit(caster, target, dmg, '閃電', false, '《狂野浪湧：閃電》');
      });
      break;
    }
    case 'frightened_nearest': {
      const nearest = battleState.units
        .filter(u => u.uid !== caster.uid && !u.isDead && u.hp > 0)
        .sort((a, b) => getUnitDistance(caster, a) - getUnitDistance(caster, b))[0];
      if (nearest) {
        caster.statuses.push({ id: 'frightened', name: '恐懼 (狂野浪湧)', duration: 2, frightened: true, sourceUid: nearest.uid });
      }
      break;
    }
    case 'aoe_invisibility':
      livingWithin(6).forEach(u => {
        u.statuses.push({ id: 'invisibility', name: '隱形 (狂野浪湧)', duration: 10, invisible: true, incomingDisadvantage: true });
      });
      break;
    case 'all_damage_resistance':
      caster.statuses.push({ id: 'wild_all_resist', name: '全傷害抗性 (狂野浪湧)', duration: 10, allResist: true });
      break;
    case 'poison_random': {
      const pool = livingWithin(12).filter(u => u.uid !== caster.uid);
      if (pool.length) {
        const victim = pool[Math.floor(Math.random() * pool.length)];
        victim.statuses.push({ id: 'poisoned', name: '中毒 (狂野浪湧)', duration: 99, poisoned: true, attackDisadvantage: true });
      }
      break;
    }
    case 'blinding_light':
      livingWithin(1).filter(u => u.uid !== caster.uid).forEach(u => {
        u.statuses.push({ id: 'blinded', name: '強光目盲', duration: 2, blinded: true });
      });
      break;
    case 'polymorph_sheep': {
      const saveRes = await applySavingEffectOnTarget(caster, caster, {
        name: '狂野浪湧：綿羊變形',
        saveStat: 'wis',
        saveDc: 8 + (caster.profBonus || 2) + (caster.stats?.cha || 0),
        diceCount: 0,
        applyStatus: { id: 'sheep_form', name: '🐑綿羊變形 (失能)', duration: 2, incapacitated: true, endsOnDamage: true }
      });
      if (saveRes.saved) {
        addCombatLog(`<span class="text-emerald-300">✨【${caster.name}】</span>成功抵抗綿羊變形！`, 'border-emerald-400 bg-slate-900/75');
      }
      break;
    }
    case 'extra_action':
      caster.hasAction = true;
      break;
    case 'necrotic_drain': {
      let drained = 0;
      livingWithin(6).filter(u => u.uid !== caster.uid).forEach(u => {
        const dmg = rollDie(10);
        drained += applyDamageToUnit(caster, u, dmg, '暗蝕', false, '《狂野浪湧：暗蝕汲取》');
      });
      if (drained > 0) applyHealToUnit(caster, caster, drained, '狂野暗蝕汲取');
      break;
    }
    case 'self_mirror_image':
      caster.statuses = caster.statuses.filter(s => s.id !== 'mirror_image');
      caster.statuses.push({ id: 'mirror_image', name: '鏡影術 (3 分身 · 狂野浪湧)', duration: 10, mirrorImages: 3 });
      break;
    case 'random_fly': {
      const pool = livingWithin(12);
      if (pool.length) {
        const target = pool[Math.floor(Math.random() * pool.length)];
        target.statuses.push({ id: 'fly', name: '飛行 (狂野浪湧)', duration: 10, moveBonus: 6, elevation: 10 });
      }
      break;
    }
    case 'silent_invisibility':
      caster.statuses.push({ id: 'invisibility', name: '無聲隱形 (狂野浪湧)', duration: 10, invisible: true, incomingDisadvantage: true });
      break;
    case 'reincarnate_ward':
      caster.statuses.push({ id: 'reincarnate_ward', name: '轉生守護 (1 分鐘內復活)', duration: 10, reincarnateWard: true });
      break;
    case 'enlarge_self':
      caster.statuses.push({ id: 'enlarge_reduce', name: '體型增大 (狂野浪湧)', duration: 10, weaponDmgBonus: 2 });
      break;
    case 'piercing_vulnerability':
      livingWithin(6).forEach(u => {
        u.statuses.push({ id: 'piercing_vuln', name: '穿刺易傷 (狂野浪湧)', duration: 10, piercingVulnerable: true });
      });
      break;
    case 'regain_all_sp':
      if (caster.resourcePool) {
        caster.resourcePool.current = caster.resourcePool.max;
        addCombatLog(`<span class="text-fuchsia-300 font-bold">✨【${caster.name}】</span>術法點完全回滿（${caster.resourcePool.current}/${caster.resourcePool.max}）！`, 'border-fuchsia-400 bg-slate-900/75');
      }
      break;
    default:
      break;
  }
}

function maybeTriggerWildMagicSurge(caster, skill) {
  if (!caster || caster.classId !== 'sorcerer' || caster.subclassId !== 'wild_magic') return;
  if (!skill || skill.isCantrip || !(skill.spellLevel > 0 || skill.slotLevel > 0)) return;
  if (!caster.tidesOfChaosAvailable) {
    caster.tidesOfChaosAvailable = true;
    addCombatLog(`<span class="text-fuchsia-300 font-bold">🌀【${caster.name}】</span>因曾釋放《混沌之潮》，施法必定引發狂野魔法浪湧並重置混沌之潮！`, 'border-fuchsia-400 bg-fuchsia-950/25');
    executeWildMagicSurge(caster);
    return;
  }
  const surgeCheck = rollDie(20);
  if (surgeCheck === 1) {
    executeWildMagicSurge(caster);
  }
}

function applyShieldReactionCast(unit, skill, slotLevel) {
  unit.hasReaction = false;
  unit.spellSlots[slotLevel] = Math.max(0, (unit.spellSlots[slotLevel] || 0) - 1);
  unit.statuses = unit.statuses.filter(status => status.id !== 'shield' && status.id !== 'shield_spell');
  unit.statuses.push({ id: 'shield', name: '護盾術 (AC+5)', duration: 1, acBonus: 5, sourceUid: unit.uid });
  triggerArcaneWardOnCast(unit, skill, slotLevel);
  addCombatLog(
    `<span class="text-sky-300 font-bold">🛡️【${unit.name}】</span>消耗反應與 ${slotLevel} 環法術位施放《護盾術》，AC +5 至下回合開始。`,
    'border-sky-400 bg-slate-900/75'
  );
}

function triggerShieldReaction() {
  /* 護盾術反應已全面整合至技能面板內的 D20 擲骰與反應結算區（不再彈出 window.confirm）。 */
  return false;
}

function getManeuveringAllies(unit) {
  return battleState.units.filter(ally =>
    ally.faction === unit.faction && ally.uid !== unit.uid &&
    !ally.isDead && ally.hp > 0 && ally.hasReaction &&
    !isIncapacitated(ally) &&
    computeReachableTiles(ally, Math.floor(ally.move / 2)).length > 0
  );
}

function getSweepingAttackTargets(unit, primaryTargetOrX, primaryY, reach) {
  const primaryUnit = (primaryTargetOrX && typeof primaryTargetOrX === 'object') ? primaryTargetOrX : null;
  return battleState.units
    .filter(target =>
      target.faction !== unit.faction && target.hp > 0 && !target.isDead &&
      (!primaryUnit || target.uid !== primaryUnit.uid) &&
      !isProhibitedHarmfulTarget(unit, target) &&
      (primaryUnit
        ? getUnitDistance(primaryUnit, target) <= 1
        : getPointToUnitDistance(primaryTargetOrX, primaryY, target) <= 1) &&
      getUnitDistance(unit, target) <= reach
    )
    .flatMap(target => getUnitOccupiedTiles(target));
}

function rollD20ForUnit(unit, label = '檢定') {
  const result = rollDie(20);
  if (result !== 1 || !unit?.halflingLuck) return result;
  const reroll = rollDie(20);
  addCombatLog(
    `<span class="text-amber-300 font-bold">🍀【${unit.name}】</span>觸發半身人幸運重骰（${label}：自然 1 → ${reroll}）。`,
    'border-amber-400 bg-amber-950/25'
  );
  return reroll;
}

function adjustSavingStatus(status, bonus) {
  if (!status || !bonus || !Number.isFinite(status.saveDc)) return status;
  return { ...status, saveDc: status.saveDc + bonus };
}

function replaceSavingStatusDc(status, saveDc) {
  if (!status || !Number.isFinite(status.saveDc)) return status;
  return { ...status, saveDc };
}

function setSpellSaveDc(skill, saveDc) {
  return {
    ...skill,
    saveDc: Number.isFinite(skill.saveDc) ? saveDc : skill.saveDc,
    applyStatus: replaceSavingStatusDc(skill.applyStatus, saveDc),
    applyStatusOnHit: replaceSavingStatusDc(skill.applyStatusOnHit, saveDc),
    applyStatusOnFail: replaceSavingStatusDc(skill.applyStatusOnFail, saveDc)
  };
}

function scaleSkillForLevel(skill, levelBonuses) {
  const isSpell = Boolean(skill.isSpell || skill.spellLevel || skill.isRangedSpell);
  const dcBonus = skill.usesSpellSaveDc
    ? 0
    : isSpell
      ? levelBonuses.spellSaveDcBonus
      : levelBonuses.proficiencyBonus - 2;
  return {
    ...skill,
    atkMod: Number.isFinite(skill.atkMod)
      ? skill.atkMod + (isSpell ? levelBonuses.spellAttackBonus : levelBonuses.weaponAttackBonus)
      : skill.atkMod,
    saveDc: Number.isFinite(skill.saveDc) ? skill.saveDc + dcBonus : skill.saveDc,
    applyStatus: adjustSavingStatus(skill.applyStatus, dcBonus),
    applyStatusOnHit: adjustSavingStatus(skill.applyStatusOnHit, dcBonus),
    applyStatusOnFail: adjustSavingStatus(skill.applyStatusOnFail, dcBonus)
  };
}

function addEquipmentSpellBonus(skill, bonuses) {
  const isSpell = Boolean(skill.isSpell || skill.spellLevel || skill.isRangedSpell);
  if (!isSpell || !bonuses.spellDcBonus) return skill;
  return {
    ...skill,
    saveDc: Number.isFinite(skill.saveDc) ? skill.saveDc + bonuses.spellDcBonus : skill.saveDc,
    applyStatus: adjustSavingStatus(skill.applyStatus, bonuses.spellDcBonus),
    applyStatusOnHit: adjustSavingStatus(skill.applyStatusOnHit, bonuses.spellDcBonus),
    applyStatusOnFail: adjustSavingStatus(skill.applyStatusOnFail, bonuses.spellDcBonus)
  };
}

function addCharacterSkillBonuses(skill, hero) {
  const level = hero.level || 3;
  const profBonus = level >= 5 ? 3 : 2;
  const isSpell = !skill.isRacial && Boolean(
    skill.isSpell || skill.spellLevel || skill.isRangedSpell ||
    (hero.spellcastingStat && Number.isFinite(skill.saveDc))
  );
  const spellDcBonus = isSpell ? hero.spellDcBonus || 0 : 0;
  const healingBonus = Number.isFinite(skill.healMod) ? hero.healBonus || 0 : 0;
  let healMod = skill.healMod;
  const spellStat = getSpellcastingAbility(hero.classId, hero.subclassId);
  if (['heal', 'mass_heal'].includes(skill.type) && spellStat) {
    const lifeDomainBonus = hero.classId === 'cleric' && hero.subclassId === 'life' && (skill.spellLevel || 0) >= 1
      ? 2 + (skill.spellLevel || (skill.type === 'mass_heal' ? 3 : 1))
      : 0;
    healMod = (hero.stats?.[spellStat] || 0) + lifeDomainBonus;
  }
  const diceCount = skill.cantripScaling && level >= 5
    ? (skill.diceCount || 1) * 2
    : skill.diceCount;
  const isMonkUnarmed = hero.classId === 'monk' && (skill.isUnarmedStrike || ['mk_martial_arts', 'mk_flurry'].includes(skill.id));
  const monkDieSides = level >= 5 ? 6 : 4;
  const monkDexMod = hero.stats?.dex || 0;
  const kiSaveDc = hero.classId === 'monk' ? 8 + profBonus + (hero.stats?.wis || 0) : null;
  const resolvedSaveDc = skill.usesKiSaveDc && kiSaveDc
    ? kiSaveDc
    : Number.isFinite(skill.saveDc)
      ? skill.saveDc + spellDcBonus
      : skill.saveDc;
  const resolvedAtkMod = isMonkUnarmed
    ? profBonus + monkDexMod
    : (skill.isSpellAttack && spellStat && !skill.subclassSpellAccess)
      ? profBonus + (hero.stats?.[spellStat] || 0)
      : skill.atkMod;
  const resolvedDmgMod = isMonkUnarmed
    ? monkDexMod
    : skill.type === 'spiritual_weapon' && spellStat
      ? (hero.stats?.[spellStat] || 0)
      : skill.dmgMod;
  return {
    ...skill,
    atkMod: resolvedAtkMod,
    dmgMod: resolvedDmgMod,
    diceCount,
    diceSides: isMonkUnarmed ? monkDieSides : skill.diceSides,
    saveDc: resolvedSaveDc,
    applyStatus: adjustSavingStatus(skill.applyStatus, spellDcBonus),
    applyStatusOnHit: adjustSavingStatus(skill.applyStatusOnHit, spellDcBonus),
    applyStatusOnFail: adjustSavingStatus(skill.applyStatusOnFail, spellDcBonus),
    healMod: Number.isFinite(skill.healMod) ? healMod + healingBonus : skill.healMod
  };
}

function applyFighterStyle(skill, style) {
  if (!style || !skill) return skill;
  const isSpell = Boolean(skill.isSpell || skill.spellLevel || skill.isRangedSpell);
  const isWeaponAttack = Boolean(skill.isWeaponAttack || (!isSpell && skill.type === 'attack'));
  const isRangedWeapon = isWeaponAttack &&
    Boolean(skill.isRangedWeapon || (!skill.reachWeapon && (skill.range || 1) > 1));
  if (style === 'archery' && isRangedWeapon) {
    return { ...skill, atkMod: (skill.atkMod || 0) + 2 };
  }
  if (style === 'dueling' && isWeaponAttack && skill.duelingEligible) {
    return { ...skill, dmgMod: (skill.dmgMod || 0) + 2 };
  }
  if (style === 'great_weapon' && isWeaponAttack && skill.twoHanded && !isRangedWeapon) {
    return { ...skill, greatWeaponFighting: true };
  }
  if (style === 'two_weapon' && skill.weaponHand === 'off' && isWeaponAttack) {
    return { ...skill, dmgMod: skill.abilityModifier || 0 };
  }
  return skill;
}

function createMonkMartialArtsAttack(stats, proficiencyBonus, level = 3) {
  const dexMod = stats.dex || 0;
  const dieSides = level >= 5 ? 6 : 4;
  const atkMod = dexMod + proficiencyBonus;
  const dmgModStr = dexMod >= 0 ? `+${dexMod}` : `${dexMod}`;
  return {
    id: 'mk_unarmed_strike',
    weaponId: 'unarmed_strike',
    name: '👊 武術徒手打擊',
    type: 'attack',
    range: 1,
    normalRangeTiles: null,
    maxRangeTiles: null,
    thrown: false,
    isThrownAttack: false,
    netRestrain: false,
    noDamage: false,
    atkMod,
    diceCount: 1,
    diceSides: dieSides,
    dmgMod: dexMod,
    abilityModifier: dexMod,
    dmgType: '鈍擊',
    isWeaponAttack: true,
    isUnarmedStrike: true,
    isMartialArtsStrike: true,
    isRangedWeapon: false,
    reachWeapon: false,
    finesse: true,
    lightWeapon: false,
    heavyWeapon: false,
    twoHanded: false,
    weaponHand: 'main',
    duelingEligible: false,
    proficiencyBonus,
    strengthModifier: stats.str || 0,
    dexterityModifier: dexMod,
    desc: `【武術徒手打擊 · 主要動作 · PHB p.78】無需持有武器，使用敏捷調整值進行命中（+${atkMod}）與傷害檢定，自動套用武術骰（1d${dieSides}${dmgModStr} 鈍擊傷害；Lv.5 升為 1d6 且額外攻擊可打 2 次；攻擊動作後可銜接附贈徒手打擊或疾風連擊！）。`
  };
}

function createWeaponAttack(
  weapon, classId, stats, proficiencyBonus, hand, offhandWeapon, offhandOccupied, style, level = 3, isThrowMode = false
) {
  if (weapon?.id === 'unarmed_strike' || (classId === 'monk' && weapon?.unarmed)) {
    return createMonkMartialArtsAttack(stats, proficiencyBonus, level);
  }
  const isMonkWeapon = classId === 'monk' && !weapon.ranged && !weapon.heavy &&
    (weapon.category === 'simple' || weapon.id === 'shortsword');
  // PHB p.147：投擲近戰武器使用力量（若具靈巧或武僧武器則取力／敏較高者）；具靈巧的遠程投擲武器（飛鏢）亦取力／敏較高者
  const attackModifier = weapon.finesse
    ? Math.max(stats.str || 0, stats.dex || 0)
    : weapon.ranged
      ? stats.dex || 0
      : isMonkWeapon
        ? Math.max(stats.str || 0, stats.dex || 0)
        : stats.str || 0;
  const effectiveRanged = Boolean(weapon.ranged || isThrowMode);
  const twoHanded = !isThrowMode && (
    weapon.handedness === 'two' ||
    (weapon.handedness === 'versatile' && hand === 'main' && !offhandOccupied)
  );
  const rawDiceSides = twoHanded && weapon.versatileDiceSides
    ? weapon.versatileDiceSides
    : weapon.diceSides;
  const martialArtsDie = level >= 5 ? 6 : 4;
  const diceSides = isMonkWeapon && !weapon.netRestrain ? Math.max(rawDiceSides, martialArtsDie) : rawDiceSides;
  const sneakEligible = classId === 'rogue' && (weapon.finesse || weapon.ranged);
  const effectiveRange = effectiveRanged && weapon.maxRangeTiles
    ? weapon.maxRangeTiles
    : (weapon.range || 1);
  const hasSplitRange = effectiveRanged && weapon.normalRangeTiles && weapon.maxRangeTiles && weapon.maxRangeTiles > weapon.normalRangeTiles;
  const spec = {
    id: isThrowMode ? `${weapon.id}_${hand}_throw` : `${weapon.id}_${hand}_attack`,
    weaponId: weapon.id,
    name: isThrowMode
      ? `投擲${weapon.name} (${weapon.normalRangeTiles}/${weapon.maxRangeTiles}格)`
      : hasSplitRange
        ? `${weapon.name} (${weapon.normalRangeTiles}/${weapon.maxRangeTiles}格)`
        : `${weapon.name}攻擊`,
    type: sneakEligible ? 'sneak_attack' : 'attack',
    range: effectiveRange,
    normalRangeTiles: (effectiveRanged && (weapon.thrown || weapon.normalRangeTiles)) ? (weapon.normalRangeTiles || effectiveRange) : null,
    maxRangeTiles: (effectiveRanged && (weapon.thrown || weapon.maxRangeTiles)) ? (weapon.maxRangeTiles || effectiveRange) : null,
    thrown: Boolean(weapon.thrown),
    isThrownAttack: Boolean(isThrowMode || (weapon.ranged && weapon.thrown)),
    netRestrain: Boolean(weapon.netRestrain),
    noDamage: Boolean(weapon.netRestrain),
    atkMod: attackModifier + proficiencyBonus,
    diceCount: weapon.netRestrain ? 0 : weapon.diceCount,
    diceSides: weapon.netRestrain ? 0 : diceSides,
    dmgMod: weapon.netRestrain ? 0 : (hand === 'main' ? attackModifier : Math.min(0, attackModifier)),
    abilityModifier: attackModifier,
    dmgType: weapon.damageType,
    isWeaponAttack: true,
    isRangedWeapon: effectiveRanged,
    reachWeapon: !isThrowMode && Boolean(weapon.reach),
    finesse: Boolean(weapon.finesse),
    lightWeapon: Boolean(weapon.light),
    heavyWeapon: Boolean(weapon.heavy),
    twoHanded,
    weaponHand: hand,
    duelingEligible: hand === 'main' && !effectiveRanged && !twoHanded && !offhandWeapon,
    proficiencyBonus,
    strengthModifier: stats.str || 0,
    dexterityModifier: stats.dex || 0,
    desc: isThrowMode
      ? `【投擲攻擊 · 正常 ${weapon.normalRangeTiles} 格／最大 ${weapon.maxRangeTiles} 格】以${weapon.finesse ? '力量或敏捷' : '力量'}投擲（+${attackModifier + proficiencyBonus} 命中，${weapon.diceCount}d${diceSides}${attackModifier >= 0 ? `+${attackModifier}` : attackModifier} ${weapon.damageType}）。超過 ${weapon.normalRangeTiles} 格或 1 格內有敵人時承受劣勢。`
      : weapon.description
  };
  return applyFighterStyle(spec, style);
}

function canGrantExtraAttack(unit) {
  return Boolean(unit?.extraAttack && !unit.wildShapeOriginal && !unit.statuses?.some(s => s.maxOneAttack));
}

function syncAttacksRemaining(unit) {
  if (!unit) return 0;
  unit.attacksRemaining = unit.hasAction
    ? (canGrantExtraAttack(unit) ? 2 : 1)
    : (unit.extraAttackPending || 0);
  return unit.attacksRemaining;
}

function grantExtraAttackIfEligible(unit) {
  if (canGrantExtraAttack(unit)) {
    unit.extraAttackPending = (unit.extraAttackPending || 0) + 1;
  }
  syncAttacksRemaining(unit);
}

export function getHeroAttacksRemaining(unit) {
  if (!unit) return 0;
  if (unit.hasAction) return canGrantExtraAttack(unit) ? 2 : 1;
  return unit.extraAttackPending || 0;
}

export function hasSharpshooterFeat(unit) {
  return Boolean(unit && (unit.sharpshooter || unit.ignoreCoverFeat || (unit.feats || []).includes('sharpshooter')));
}

export function hasGreatWeaponMasterFeat(unit) {
  return Boolean(unit && (unit.greatWeaponMaster || (unit.feats || []).includes('great_weapon_master')));
}

function createManeuverAttack(skill, basicAttack) {
  if (['reckless_attack', 'frenzy_attack'].includes(skill.type) && basicAttack && !basicAttack.isRangedWeapon) {
    return {
      ...skill,
      atkMod: basicAttack.atkMod,
      diceCount: basicAttack.diceCount,
      diceSides: basicAttack.diceSides,
      dmgMod: basicAttack.dmgMod,
      dmgType: basicAttack.dmgType,
      range: basicAttack.range || 1,
      isWeaponAttack: true,
      isRangedWeapon: false,
      reachWeapon: Boolean(basicAttack.reachWeapon),
      heavyWeapon: Boolean(basicAttack.heavyWeapon),
      twoHanded: Boolean(basicAttack.twoHanded),
      finesse: Boolean(basicAttack.finesse),
      lightWeapon: Boolean(basicAttack.lightWeapon),
      duelingEligible: Boolean(basicAttack.duelingEligible),
      weaponId: basicAttack.weaponId || skill.weaponId
    };
  }
  if (!skill.isBattleMasterManeuver || !['attack', 'attack_save'].includes(skill.type) || !basicAttack) return skill;
  const maneuverStat = Math.max(basicAttack.strengthModifier || 0, basicAttack.dexterityModifier || 0);
  return {
    ...skill,
    atkMod: basicAttack.atkMod,
    diceCount: basicAttack.diceCount,
    diceSides: basicAttack.diceSides,
    dmgMod: basicAttack.dmgMod,
    dmgType: basicAttack.dmgType,
    range: (basicAttack.range || 1) + (skill.maneuverRangeBonus || 0),
    isWeaponAttack: true,
    isRangedWeapon: basicAttack.isRangedWeapon,
    reachWeapon: basicAttack.reachWeapon,
    heavyWeapon: basicAttack.heavyWeapon,
    twoHanded: basicAttack.twoHanded,
    duelingEligible: basicAttack.duelingEligible,
    extraDice: skill.maneuverAttackBonusDie || skill.maneuverSweep
      ? null
      : { count: 1, sides: 8 },
    superiorityDieSides: 8,
    saveDc: skill.saveStat
      ? 8 + (basicAttack.proficiencyBonus || 2) + maneuverStat
      : skill.saveDc,
    applyStatus: skill.applyStatus
  };
}

function rollDamageDice(count, sides, rerollLow = false) {
  const rolled = rollDiceSet(count, sides);
  if (!rerollLow || !rolled.rolls.some(value => value <= 2)) return rolled;
  const rolls = rolled.rolls.map(value => value <= 2 ? rollDie(sides) : value);
  return { rolls, total: rolls.reduce((sum, value) => sum + value, 0) };
}

function createConjuredBeastUnit(owner, beastTpl, spawnX, spawnY) {
  const uid = `conjured_${beastTpl.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const extraSkills = (beastTpl.extraSkills || []).map(sk => structuredClone(sk));
  return {
    id: `conjured_${beastTpl.id}`,
    uid,
    name: `${beastTpl.name}（召喚）`,
    classId: 'summon',
    className: `CR ${beastTpl.cr} 召喚野獸 · ${beastTpl.size === 'huge' ? '巨型 7 格' : beastTpl.size === 'large' ? '大型 3 格' : '中型 1 格'}`,
    faction: owner.faction || 'player',
    isSummon: true,
    summonType: 'conjure_animals',
    summonerUid: owner.uid,
    creatureType: 'beast',
    size: beastTpl.size || 'large',
    icon: beastTpl.icon || 'fa-paw',
    tokenBg: beastTpl.tokenBg || 'from-emerald-700 to-teal-950 border-emerald-300',
    level: owner.level || 5,
    profBonus: 2,
    stats: { ...beastTpl.stats },
    ac: beastTpl.ac,
    maxHp: beastTpl.maxHp,
    hp: beastTpl.maxHp,
    tempHp: 0,
    move: beastTpl.move,
    remainingMove: beastTpl.move,
    movedTilesThisTurn: 0,
    basicAttack: structuredClone(beastTpl.basicAttack),
    wildShapeBeast: structuredClone(beastTpl),
    relentlessUsed: false,
    extraAttackPending: 0,
    beastSecondaryAttackPending: false,
    skills: extraSkills,
    statuses: [],
    deathSaves: { success: 0, failure: 0 },
    isStabilized: false,
    isDead: false,
    hasAction: true,
    hasHasteAction: false,
    hasBonusAction: true,
    hasReaction: true,
    isDisengaged: false,
    concentratingOn: null,
    x: spawnX,
    y: spawnY,
    initiative: rollDie(20) + (beastTpl.stats?.dex || 0)
  };
}

/** 回傳單位目前維持中且可在自己回合以 0 法術位重複啟動的所有法術按鈕定義 */
export function getSustainableSpellActions(unit) {
  if (!unit || unit.faction !== 'player' || unit.isDead || unit.hp <= 0 || isIncapacitated(unit)) return [];
  const actions = [];
  const conc = unit.concentratingOn;

  /* 1. 《獵人印記》轉移（原目標 0 HP，附贈動作，0 法術位） */
  if (conc?.id === 'hunters_mark') {
    const markedDeadOrDown = conc.needsTransfer || battleState.units.some(u =>
      u.hp <= 0 && u.statuses?.some(s => s.id === 'marked' && s.sourceUid === unit.uid)
    );
    const hasLivingMarked = battleState.units.some(u =>
      !u.isDead && u.hp > 0 && u.statuses?.some(s => s.id === 'marked' && s.sourceUid === unit.uid)
    );
    if (markedDeadOrDown && !hasLivingMarked) {
      actions.push({
        mode: 'sustain:transfer_hunters_mark',
        label: '🎯 轉移獵人印記（附贈動作，0 法術位）',
        actionTag: '附贈 · 0環',
        usable: Boolean(unit.hasBonusAction),
        tone: 'emerald'
      });
    }
  }

  /* 2. 《脆弱詛咒》轉移（原目標 0 HP，附贈動作，0 法術位） */
  if (conc?.id === 'hex') {
    const hexedDeadOrDown = conc.needsTransfer || battleState.units.some(u =>
      u.hp <= 0 && u.statuses?.some(s => s.id === 'hexed' && s.sourceUid === unit.uid)
    );
    const hasLivingHexed = battleState.units.some(u =>
      !u.isDead && u.hp > 0 && u.statuses?.some(s => s.id === 'hexed' && s.sourceUid === unit.uid)
    );
    if (hexedDeadOrDown && !hasLivingHexed) {
      actions.push({
        mode: 'sustain:transfer_hex',
        label: '💀 轉移脆弱詛咒（附贈動作，0 法術位）',
        actionTag: '附贈 · 0環',
        usable: Boolean(unit.hasBonusAction),
        tone: 'purple'
      });
    }
  }

  /* 3. 《召雷術》（主要動作再次劈雷 3d10 閃電，0 法術位） */
  if (conc?.id === 'call_lightning') {
    actions.push({
      mode: 'sustain:call_lightning',
      label: `⛈️ 召雷術：再次劈雷（主要動作 · ${conc.diceCount || 3}d10 閃電 · 0 法術位）`,
      actionTag: '主要 · 0環',
      usable: Boolean(unit.hasAction),
      tone: 'sky'
    });
  }

  /* 4. 《月華之光》（主要動作移動光柱最多 12 格，0 法術位） */
  if (conc?.id === 'moonbeam' && battleState.activeZones.some(z => z.type === 'moonbeam' && z.casterUid === unit.uid)) {
    actions.push({
      mode: 'sustain:move_moonbeam',
      label: '🌙 月華之光：移動光柱（主要動作 · 最多 12 格 · 0 法術位）',
      actionTag: '主要 · 0環',
      usable: Boolean(unit.hasAction),
      tone: 'sky'
    });
  }

  /* 5. 《熾焰法球》（附贈動作移動火球撞擊 2d6 火焰，0 法術位） */
  if (conc?.id === 'flaming_sphere' && battleState.activeZones.some(z => z.type === 'flaming_sphere' && z.casterUid === unit.uid)) {
    actions.push({
      mode: 'sustain:move_flaming_sphere',
      label: '🔥 熾焰法球：移動火球撞擊（附贈動作 · 2d6 火焰 · 0 法術位）',
      actionTag: '附贈 · 0環',
      usable: Boolean(unit.hasBonusAction),
      tone: 'amber'
    });
  }

  /* 6. 《燃焰刀》（主要動作近程法術攻擊 3d6 火焰，0 法術位） */
  if (conc?.id === 'flame_blade') {
    actions.push({
      mode: 'sustain:flame_blade',
      label: '🗡️ 燃焰刀：火焰斬擊（主要動作 · 3d6 火焰 · 0 法術位）',
      actionTag: '主要 · 0環',
      usable: Boolean(unit.hasAction),
      tone: 'amber'
    });
  }

  /* 7. 《巫術箭》（目標仍在 6 格內無全掩體時，主要動作自動造成 1d12 閃電傷，0 法術位） */
  if (conc?.id === 'witch_bolt' && conc.targetUid) {
    const wbTarget = battleState.units.find(u => u.uid === conc.targetUid && !u.isDead && u.hp > 0);
    if (wbTarget && getUnitDistance(unit, wbTarget) <= 6 && hasLineOfSightBetweenUnits(unit, wbTarget)) {
      actions.push({
        mode: 'sustain:witch_bolt',
        label: `⚡ 巫術箭：自動電擊【${wbTarget.name.split(' · ')[0]}】（主要動作 · 1d12 閃電 · 0 法術位）`,
        actionTag: '主要 · 0環',
        usable: Boolean(unit.hasAction),
        tone: 'sky'
      });
    }
  }

  /* 8. 《吸血鬼之觸》（主要動作再次近程攻擊 3d6 暗蝕並回半血，0 法術位） */
  if (conc?.id === 'vampiric_touch') {
    actions.push({
      mode: 'sustain:vampiric_touch',
      label: '🩸 吸血鬼之觸：再次吸取（主要動作 · 3d6 暗蝕回半血 · 0 法術位）',
      actionTag: '主要 · 0環',
      usable: Boolean(unit.hasAction),
      tone: 'purple'
    });
  }

  /* 9. 《灼熱金屬》（附贈動作再次造成 2d8 火焰傷，0 法術位） */
  if (conc?.id === 'heat_metal' && conc.targetUid) {
    const hmTarget = battleState.units.find(u => u.uid === conc.targetUid && !u.isDead && u.hp > 0);
    if (hmTarget) {
      actions.push({
        mode: 'sustain:heat_metal',
        label: `🔥 灼熱金屬：再次灼燒【${hmTarget.name.split(' · ')[0]}】（附贈動作 · 2d8 火焰 · 0 法術位）`,
        actionTag: '附贈 · 0環',
        usable: Boolean(unit.hasBonusAction),
        tone: 'amber'
      });
    }
  }

  /* 10. 《靈體武器》（非專注，附贈動作再次攻擊 1d8+感知，0 法術位） */
  const activeSW = unit.statuses?.find(s => s.id === 'spiritual_weapon');
  if (activeSW) {
    const wisMod = unit.stats?.wis || 0;
    const swModStr = wisMod >= 0 ? `+${wisMod}` : `${wisMod}`;
    actions.push({
      mode: 'spiritual_weapon_strike',
      label: `🔨 靈體武器：再次揮擊（附贈動作 · 1d8${swModStr} 力場 · 12格 · 0 法術位）`,
      actionTag: formatStatusDuration(activeSW) || '附贈 · 0環',
      usable: Boolean(unit.hasBonusAction),
      tone: 'amber'
    });
  }

  return actions;
}

/** 回傳單位已裝備之所有主動充能魔法裝備按鈕 */
export function getActiveMagicItemActions(unit) {
  if (!unit || unit.faction !== 'player' || unit.isDead || unit.hp <= 0 || isIncapacitated(unit)) return [];
  const slots = normalizeEquipmentSlots(unit.equipment);
  const items = [];
  Object.entries(slots).forEach(([slotKey, item]) => {
    if (!item || !item.activeAbility) return;
    const charges = item.charges ?? item.maxCharges ?? 0;
    const maxCharges = item.maxCharges ?? 1;
    const cost = item.activeAbility.chargeCost || 1;
    const needsAction = item.activeAbility.actionType !== 'bonus';
    const hasEconomy = needsAction ? Boolean(unit.hasAction) : Boolean(unit.hasBonusAction);
    items.push({
      slotKey,
      item,
      mode: `magicitem:${item.uid}`,
      label: `${item.activeAbility.name} (${charges}/${maxCharges})`,
      icon: item.activeAbility.icon || item.icon || 'fa-wand-sparkles',
      usable: hasEconomy && charges >= cost
    });
  });
  return items;
}

/** 檢查單位是否處於加速狀態且尚有加速額外有限動作可用 */
export function hasUsableHasteAction(unit) {
  return Boolean(unit && !isIncapacitated(unit) && unit.hasHasteAction);
}

function isRangedOrCasterEnemy(enemy) {
  return Boolean(
    enemy?.mageSpellcaster ||
    enemy?.healSpell ||
    enemy?.beholderRays ||
    enemy?.attack?.isRangedWeapon ||
    enemy?.attack?.isRangedSpell ||
    (enemy?.attack?.range || 1) >= 4
  );
}

function buildLayeredSpawnCells(colOrder, rowOrder) {
  const cells = [];
  for (const x of colOrder) {
    if (x < 0 || x >= BOARD_COLS) continue;
    for (const y of rowOrder) {
      if (y < 0 || y >= BOARD_ROWS) continue;
      cells.push({ x, y });
    }
  }
  return cells;
}

function getEnemySpawnCellsForRole(enemy) {
  const size = enemy?.size || 'medium';
  const centerRows = [5, 6, 4, 7, 3, 8, 2, 9, 1, 10, 0, 11];
  const spreadRows = [2, 9, 4, 7, 1, 10, 5, 6, 3, 8, 0, 11];
  const meleeRows = [4, 7, 3, 8, 5, 6, 2, 9, 1, 10, 0, 11];

  if (size === 'huge') {
    // 巨型 7 格中心位於 x=11..12、y=1..10 時，全部 7 個佔據格必完整落於棋盤內（x: 10..13）
    const hugeInnerRows = [5, 6, 4, 7, 3, 8, 2, 9, 1, 10];
    return buildLayeredSpawnCells([12, 11, 10], hugeInnerRows);
  }
  if (enemy?.isBoss) {
    // 頭目置於右側中後陣核心（x: 11..12），大型 3 格佔 x: 11..13
    const bossRows = size === 'large' ? [5, 6, 4, 7, 3, 8, 2, 9, 1, 10, 0] : centerRows;
    return buildLayeredSpawnCells(size === 'large' ? [11, 12, 10] : [12, 11, 13, 10], bossRows);
  }
  if (isRangedOrCasterEnemy(enemy)) {
    // 遠程射手與施法者置於後排（x: 12..13）
    return buildLayeredSpawnCells(size === 'large' ? [12, 11, 10] : [13, 12, 11, 10], spreadRows);
  }
  // 近戰前鋒置於敵陣前排（x: 10..11）
  return buildLayeredSpawnCells([10, 11, 12, 13], meleeRows);
}

function placeEnemiesWithoutOverlap(enemies, heroSpawns, pillars) {
  const pillarSet = buildObstacleTileSet(pillars);
  const occupied = new Set([
    ...heroSpawns.map(point => `${point.x},${point.y}`),
    ...pillarSet
  ]);
  const sizeOrder = { huge: 0, large: 1, medium: 2 };
  const indexed = enemies.map((enemy, idx) => ({ enemy, idx }))
    .sort((a, b) => {
      const sDiff = (sizeOrder[a.enemy.size || 'medium'] ?? 2) - (sizeOrder[b.enemy.size || 'medium'] ?? 2);
      if (sDiff !== 0) return sDiff;
      const bossDiff = (b.enemy.isBoss ? 1 : 0) - (a.enemy.isBoss ? 1 : 0);
      if (bossDiff !== 0) return bossDiff;
      return (isRangedOrCasterEnemy(a.enemy) ? 1 : 0) - (isRangedOrCasterEnemy(b.enemy) ? 1 : 0);
    });
  const placed = new Array(enemies.length);
  const maxBoardRadius = BOARD_COLS + BOARD_ROWS;

  for (const { enemy, idx } of indexed) {
    let size = enemy.size || 'medium';
    const preferredCells = getEnemySpawnCellsForRole(enemy);
    const hasValidOriginal = Number.isInteger(enemy.x) && Number.isInteger(enemy.y) &&
      enemy.x >= 10 &&
      canPlaceFootprint(enemy.x, enemy.y, size, { pillarSet, occupiedSet: occupied });
    let spawn = hasValidOriginal
      ? { x: enemy.x, y: enemy.y }
      : preferredCells.find(pt => canPlaceFootprint(pt.x, pt.y, size, { pillarSet, occupiedSet: occupied }));
    if (!spawn) {
      spawn = findFreeFootprintNear(11, 5, size, maxBoardRadius, { pillarSet, occupiedSet: occupied });
    }
    if (!spawn && size !== 'medium') {
      size = 'medium';
      spawn = findFreeFootprintNear(11, 5, 'medium', maxBoardRadius, { pillarSet, occupiedSet: occupied });
    }
    if (!spawn) {
      for (let x = BOARD_COLS - 1; x >= 0 && !spawn; x--) {
        for (let y = 0; y < BOARD_ROWS && !spawn; y++) {
          if (!occupied.has(`${x},${y}`)) spawn = { x, y };
        }
      }
      spawn ||= { x: BOARD_COLS - 2, y: Math.min(BOARD_ROWS - 1, idx) };
    }
    getFootprintTiles(spawn.x, spawn.y, size).forEach(fp => occupied.add(`${fp.x},${fp.y}`));
    placed[idx] = { ...enemy, size, ...spawn };
  }
  return placed;
}

function getSpellSlotLevel(unit, skill) {
  const requestedLevel = skill.slotLevel || skill.spellLevel;
  if (!requestedLevel) return null;
  if (getClassId(unit) !== 'warlock') return requestedLevel;
  return Math.max(
    requestedLevel,
    ...Object.entries(unit.spellSlots || {})
      .filter(([, count]) => count > 0)
      .map(([level]) => Number(level))
  );
}

function applyWarlockUpcast(unit, skill) {
  if (getClassId(unit) !== 'warlock' || !skill.spellLevel) return skill;
  const slotLevel = getSpellSlotLevel(unit, skill);
  const upcastLevels = Math.max(0, slotLevel - skill.spellLevel);
  if (upcastLevels === 0) return skill;
  if (skill.id === 'scorching_ray') {
    return { ...skill, rays: (skill.rays || 3) + upcastLevels };
  }
  if (skill.id === 'shatter' || skill.id === 'burning_hands' || skill.id === 'arms_of_hadar') {
    return { ...skill, diceCount: (skill.diceCount || 2) + upcastLevels };
  }
  if (skill.id === 'armor_of_agathys') {
    return {
      ...skill,
      applyStatus: {
        ...skill.applyStatus,
        tempHp: (skill.applyStatus.tempHp || 0) + upcastLevels * 5,
        thornsDmg: (skill.applyStatus.thornsDmg || 0) + upcastLevels * 5
      }
    };
  }
  return skill;
}

export function beginActionUndoCapture() {
  const diceRollCount = getDiceRollCount();
  if (battleState.lastUndoDiceRollCount !== diceRollCount) {
    battleState.undoHistory = [];
  }
  battleState.lastUndoDiceRollCount = diceRollCount;
  const log = document.getElementById('combat-log-list');
  battleState.undoHistory.push({
    diceRollCount,
    units: structuredClone(battleState.units),
    pillars: structuredClone(battleState.pillars),
    activeZones: structuredClone(battleState.activeZones),
    active: battleState.active,
    round: battleState.round,
    turnIndex: battleState.turnIndex,
    selectedActionMode: battleState.selectedActionMode,
    aoeRotationIndex: battleState.aoeRotationIndex || 0,
    reachableTiles: structuredClone(battleState.reachableTiles),
    validTargetTiles: structuredClone(battleState.validTargetTiles),
    multiSelectState: structuredClone(battleState.multiSelectState),
    hoverTile: structuredClone(battleState.hoverTile),
    moveAnchorPos: structuredClone(battleState.moveAnchorPos),
    moveAnchorMove: battleState.moveAnchorMove,
    pendingReward: structuredClone(campaignState.pendingReward),
    boardHintHtml: document.getElementById('board-hint')?.innerHTML || '',
    combatLogCount: log?.children.length || 0
  });
  return diceRollCount;
}

export function finishActionUndoCapture(startDiceRollCount) {
  const diceRollCount = getDiceRollCount();
  if (diceRollCount !== startDiceRollCount || !battleState.active) {
    battleState.undoHistory = [];
  }
  battleState.lastUndoDiceRollCount = diceRollCount;
}

export function hasUndoableAction() {
  return battleState.undoHistory.at(-1)?.diceRollCount === getDiceRollCount();
}

export async function advanceTurnIndex() {
  if (!battleState.active || battleState._advancingTurn) return;
  const sessionId = battleState.sessionId;
  battleState._advancingTurn = true;
  let shouldStartNext = false;
  try {
    battleState.undoHistory = [];
    const endingUnit = getCurrentUnit();
    if (endingUnit) {
      endingUnit.statuses = endingUnit.statuses.filter(status => status.id !== 'evasive_footwork');
    }
    if (endingUnit && endingUnit.hp > 0 && !endingUnit.isDead) {
      /* 1. 回合結束重複豁免（人類定身術、塔莎狂笑術、緩慢術、衰弱射線等） */
      resolveRepeatSaves(endingUnit);

      /* 2. 回合結束持續傷害（如《馬友強酸箭》下回合結束 2d4 酸蝕傷害） */
      const eotStatuses = endingUnit.statuses.filter(s => s.endOfTurnDamage);
      for (const st of eotStatuses) {
        if (!battleState.active || endingUnit.hp <= 0 || endingUnit.isDead) break;
        const dmgRoll = rollDiceSet(st.endOfTurnDamage.count || 2, st.endOfTurnDamage.sides || 4);
        const caster = battleState.units.find(u => u.uid === st.sourceUid) || endingUnit;
        const appliedEot = applyDamageToUnit(caster, endingUnit, dmgRoll.total, st.endOfTurnDamage.type || '酸蝕', false, `《${st.name}》`, { suppressResistLog: true });
        const eotNote = formatDamageModifierNote(battleState.lastDamageInfo);
        addCombatLog(
          `<span class="text-lime-300 font-bold">🧪【${endingUnit.name}】</span>回合結束時承受《${st.name}》後續傷害：<b>${appliedEot}</b> 點${st.endOfTurnDamage.type || '酸蝕'}傷害${eotNote}！`,
          'border-lime-500 bg-slate-900/75'
        );
        endingUnit.statuses = endingUnit.statuses.filter(current => current !== st);
      }

      /* 3. 《熾焰法球》：任何生物在火球 1 格（5 呎）內結束回合時，觸發敏捷豁免（2d6 火焰，成功減半） */
      const nearbySpheres = battleState.activeZones.filter(z =>
        z.type === 'flaming_sphere' && z.center &&
        getPointToUnitDistance(z.center.x, z.center.y, endingUnit) <= 1
      );
      for (const sphere of nearbySpheres) {
        if (!battleState.active || endingUnit.hp <= 0 || endingUnit.isDead) break;
        const caster = battleState.units.find(u => u.uid === sphere.casterUid) ||
          { uid: sphere.casterUid, name: sphere.casterName, faction: sphere.casterFaction || 'player' };
        await applySavingEffectOnTarget(caster, endingUnit, {
          name: `${sphere.name}（回合結束灼燒）`,
          saveStat: 'dex',
          saveDc: sphere.saveDc || 13,
          diceCount: sphere.diceCount || 2,
          diceSides: sphere.diceSides || 6,
          dmgType: sphere.dmgType || '火焰',
          halfOnSave: true,
          spellLevel: sphere.spellLevel || 2,
          spellSchool: 'conjuration'
        });
      }

      /* 4. 《哈達之飢渴》：區域內結束回合觸發敏捷豁免（失敗受 2d6 強酸傷，成功免傷） */
      if (battleState.active && endingUnit.hp > 0 && !endingUnit.isDead) {
        const footprint = getUnitOccupiedTiles(endingUnit);
        const hadarZones = battleState.activeZones.filter(z =>
          z.type === 'hunger_of_hadar' &&
          footprint.some(fp => z.tiles.some(pt => pt.x === fp.x && pt.y === fp.y))
        );
        for (const z of hadarZones) {
          if (!battleState.active || endingUnit.hp <= 0 || endingUnit.isDead) break;
          const caster = battleState.units.find(u => u.uid === z.casterUid) ||
            { uid: z.casterUid, name: z.casterName, faction: z.casterFaction || 'player' };
          await applySavingEffectOnTarget(caster, endingUnit, {
            name: `${z.name}（回合結束酸蝕觸鬚）`,
            saveStat: 'dex',
            saveDc: z.saveDc || 13,
            diceCount: 2,
            diceSides: 6,
            dmgType: '強酸',
            halfOnSave: false,
            spellLevel: 3,
            spellSchool: 'conjuration'
          });
        }
      }

      /* 5. 《閃現術 (Blink)》：施法者每回合結束擲 1d20，11+ 閃入以太位面免疫攻擊直至下回合開始 */
      if (battleState.active && endingUnit.hp > 0 && !endingUnit.isDead &&
        endingUnit.statuses.some(s => s.blinkActive)) {
        const blinkRoll = rollD20ForUnit(endingUnit, '閃現術以太檢定');
        if (blinkRoll >= 11) {
          endingUnit.statuses = endingUnit.statuses.filter(s => s.id !== 'ethereal');
          endingUnit.statuses.push({
            id: 'ethereal',
            name: '🌌以太位面 (免疫攻擊)',
            duration: 2,
            ethereal: true
          });
          spawnFloatingText(endingUnit.x, endingUnit.y, `🌌閃現以太 (${blinkRoll})`, 'text-cyan-300');
          addCombatLog(
            `<span class="text-cyan-300 font-bold">🌌【${endingUnit.name}】</span>回合結束觸發《閃現術》擲出 <b>${blinkRoll}</b>（≥11），消失進入以太位面，直到下回合開始前免疫主物質位面攻擊！`,
            'border-cyan-400 bg-cyan-950/30'
          );
        } else {
          addCombatLog(
            `<span class="text-slate-300">✨【${endingUnit.name}】</span>回合結束觸發《閃現術》擲出 <b>${blinkRoll}</b>（<11），留在主物質位面。`,
            'border-slate-700 bg-slate-900/60'
          );
        }
      }
    }

    const rageStatus = endingUnit?.statuses.find(status => status.id === 'raging');
    if (rageStatus && !endingUnit.attackedOrDamagedThisTurn) {
      endRage(endingUnit, '本回合既未攻擊敵人也未受傷，提前結束');
    }
    if (endingUnit) {
      endingUnit.attackedOrDamagedThisTurn = false;
    }
    if (!battleState.active || battleState.sessionId !== sessionId) return;
    if (checkBattleOutcome()) return;
    battleState.turnIndex++;
    if (battleState.turnIndex >= battleState.units.length) {
      battleState.turnIndex = 0;
      battleState.round++;
      const roundEl = document.getElementById('round-number');
      if (roundEl) roundEl.textContent = battleState.round;
    }
    shouldStartNext = true;
  } finally {
    battleState._advancingTurn = false;
  }
  if (shouldStartNext && battleState.active && battleState.sessionId === sessionId) {
    startUnitTurn();
  }
}

export function endCurrentUnitTurn() {
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  const curr = getCurrentUnit();
  if (!curr || curr.faction !== 'player') return;
  curr.extraAttackPending = 0;
  curr.flurryAttacksPending = 0;
  playSfx('click');
  battleState.reachableTiles = [];
  battleState.validTargetTiles = [];
  battleState.multiSelectState = null;
  battleState.lockedAoeTarget = null;
  battleState.lockedMoveTarget = null;
  battleState.endTurnConfirmArmedUid = null;
  battleState.endTurnConfirmArmedUntil = 0;
  advanceTurnIndex();
}

export function requestEndCurrentUnitTurn() {
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  const curr = getCurrentUnit();
  if (!curr || curr.faction !== 'player') return;
  const now = Date.now();
  const hasPendingTwinned = Boolean(battleState.multiSelectState?.isTwinnedSecondTarget);
  const hasPendingFlurry = (curr.flurryAttacksPending || 0) > 0;
  const hasUnusedPrimary = Boolean(
    curr.hp > 0 &&
    !isIncapacitated(curr) &&
    curr.summonType !== 'beast_companion' &&
    (curr.hasAction || curr.hasHasteAction || (curr.extraAttackPending || 0) > 0 || hasPendingTwinned || hasPendingFlurry)
  );
  if (hasUnusedPrimary) {
    const isArmed = battleState.endTurnConfirmArmedUid === curr.uid && battleState.endTurnConfirmArmedUntil > now;
    if (!isArmed) {
      battleState.endTurnConfirmArmedUid = curr.uid;
      battleState.endTurnConfirmArmedUntil = now + 3500;
      playSfx('click');
      const pendingReason = hasPendingTwinned
        ? `尚未選擇《${battleState.multiSelectState?.skillName || '孿生法術'}》的第 2 個目標`
        : hasPendingFlurry
          ? '尚有《疾風連擊》第 2 拳尚未揮出'
          : '尚有主要動作未用';
      showToast(`⚠️ ${curr.name.split(' · ')[0]} ${pendingReason}！再按一次「結束本回合」確認跳過。`);
      renderAllBattleUI();
      const armedSession = battleState.sessionId;
      const armedUid = curr.uid;
      setTimeout(() => {
        if (battleState.active && battleState.sessionId === armedSession &&
          battleState.endTurnConfirmArmedUid === armedUid && Date.now() >= battleState.endTurnConfirmArmedUntil) {
          battleState.endTurnConfirmArmedUid = null;
          battleState.endTurnConfirmArmedUntil = 0;
          renderAllBattleUI();
        }
      }, 3600);
      return;
    }
  }
  endCurrentUnitTurn();
}

export function toggleAutoResolveSimpleRolls() {
  battleState.autoResolveSimpleRolls = !battleState.autoResolveSimpleRolls;
  try {
    window.localStorage?.setItem('sdt_auto_resolve_rolls', battleState.autoResolveSimpleRolls ? '1' : '0');
  } catch { /* ignore storage restrictions */ }
  playSfx('click');
  showToast(battleState.autoResolveSimpleRolls
    ? '⚡ 已開啟「自動結算無反應擲骰」：無可介入反應時將自動確認，遇到反應／偷襲／至聖斬仍會暫停。'
    : '🎲 已切回「全手動確認擲骰」：每次攻防擲骰皆暫停等待點擊確認。');
  renderAllBattleUI();
}

export function cancelCurrentConcentration() {
  const unit = getCurrentUnit();
  if (!battleState.active || !unit || unit.faction !== 'player' || !unit.concentratingOn) return false;
  const spellName = unit.concentratingOn.name;
  endConcentration(unit);
  addCombatLog(
    `<span class="text-cyan-300 font-bold">⚡【${unit.name}】</span>主動結束《${spellName}》的專注。`,
    'border-cyan-400 bg-slate-900/75'
  );
  renderAllBattleUI();
  return true;
}

export function skipExtraAttack() {
  const unit = getCurrentUnit();
  if (!battleState.active || !unit || unit.faction !== 'player' || !unit.extraAttackPending) return;
  unit.extraAttackPending = 0;
  battleState.validTargetTiles = [];
  showToast('已略過額外攻擊。');
  if (unit.remainingMove >= 1 && !unit.statuses.some(status => status.rooted)) {
    selectActionMode('move', true);
  } else {
    finishPlayerStep(unit);
  }
}

export function checkBattleOutcome() {
  if (!battleState.active) return false;
  const aliveEnemies = battleState.units.filter(u => u.faction === 'enemy' && u.hp > 0);
  const activeHeroes = battleState.units.filter(u =>
    u.faction === 'player' && !u.isSummon && !u.isDead && (u.hp > 0 || !u.isStabilized)
  );

  if (aliveEnemies.length === 0) {
    battleState.units.forEach(u => endRage(u, '戰鬥結束'));
    battleState.active = false;
    playSfx('heal');
    document.getElementById('result-icon').innerHTML = '<i class="fa-solid fa-trophy"></i>';
    document.getElementById('result-loot-choices').classList.add('hidden');
    document.getElementById('result-loot-choices').innerHTML = '';
    document.getElementById('result-legacy-choices').classList.add('hidden');
    document.getElementById('result-legacy-choices').innerHTML = '';
    document.getElementById('result-primary-button').classList.remove('hidden');
    document.getElementById('result-secondary-button').classList.remove('hidden');
    const node = getCurrentCampaignRoom();
    if (campaignState.isCampaignMode && node) {
      const gold = rollBattleGoldReward(node.type);
      const xp = rollBattleXpReward(node.type, campaignState.act);
      const lootOptions = ['elite', 'boss'].includes(node.type)
        ? rollLootPool(campaignState.act, node.type === 'boss' ? 'legendary' : 'rare', 3)
          .map(item => createItemInstance(item, 'chest'))
        : [];
      campaignState.pendingReward = { nodeId: node.id, gold, xp, lootOptions };
      const projectedUnlockLevel = getNextUnlockableLevel(campaignState.level, (campaignState.xp || 0) + xp);
      const primary = document.getElementById('result-primary-button');
      if (node.type === 'boss' && campaignState.act < 3) {
        document.getElementById('result-title').textContent = `第 ${campaignState.act} 幕通關！`;
        if (projectedUnlockLevel) {
          const abilities = getLevelUpSummary(campaignState.party, projectedUnlockLevel);
          document.getElementById('result-desc').textContent =
            `獲得 ${gold} G 與 +${xp} XP！小隊經驗已達標，領取獎勵後將開啟「Lv.${projectedUnlockLevel} 升級結算頁面」並完成幕間長休（警戒度歸零）踏入第 ${campaignState.act + 1} 幕！預覽成長：${abilities.join('；')}。`;
          primary.textContent = `前往 Lv.${projectedUnlockLevel} 升級並進入第 ${campaignState.act + 1} 幕`;
        } else {
          document.getElementById('result-desc').textContent =
            `獲得 ${gold} G 與 +${xp} XP！領取獎勵後將完成幕間長休（HP／法術位全滿、恢復一半生命骰、警戒度歸零）並踏入第 ${campaignState.act + 1} 幕！`;
          primary.textContent = `完成幕間長休並進入第 ${campaignState.act + 1} 幕`;
        }
      } else if (node.type === 'boss') {
        document.getElementById('result-title').textContent = '榮耀大通關！';
        document.getElementById('result-desc').textContent =
          `征服暗影地牢三幕試煉，獲得 ${gold} G 與 +${xp} XP！領取獎勵後完成遠征。`;
        primary.textContent = '領取獎勵並完成戰役';
      } else {
        document.getElementById('result-title').textContent = '戰鬥勝利！';
        document.getElementById('result-desc').textContent =
          `你的冒險小隊成功擊潰敵軍，獲得 ${gold} G 與 +${xp} XP。${
            projectedUnlockLevel
              ? `✨ 累積經驗值已達標！返回地城後可點擊頂部按鈕立即升級至 Lv.${projectedUnlockLevel}！`
              : '領取獎勵後可返回地城平面圖繼續探索。'
          }`;
        primary.textContent = '領取獎勵並返回地城';
      }
      primary.setAttribute('onclick', 'claimCampaignReward()');
      document.getElementById('result-secondary-button').classList.add('hidden');
      if (lootOptions.length) {
        primary.classList.add('hidden');
        const finalVaultText = node.type === 'boss' && campaignState.act === 3
          ? ' 選取寶箱物品後，還可從本局所有裝備中保存最多 2 件至公會傳承寶庫。'
          : '';
        document.getElementById('result-desc').textContent +=
          ` 金幣獎勵 ${gold} G · +${xp} XP；請從三件戰利品中選擇一件。${finalVaultText}`;
        renderLootChoices(lootOptions, uid => {
          if (typeof window.claimCampaignLoot !== 'function') {
            throw new Error('戰利品領取介面尚未初始化。');
          }
          window.claimCampaignLoot(uid);
        });
      }
    } else {
      document.getElementById('result-title').textContent = '試煉勝利！';
      document.getElementById('result-desc').textContent = '你的冒險小隊成功擊潰了地牢中的敵軍，凱旋而歸！';
    }
    document.getElementById('result-modal').classList.remove('hidden');
    return true;
  }

  if (activeHeroes.length === 0) {
    battleState.units.forEach(u => endRage(u, '戰鬥結束'));
    battleState.active = false;
    playSfx('hit');
    document.getElementById('result-icon').innerHTML = '<i class="fa-solid fa-skull-crossbones text-rose-400"></i>';
    document.getElementById('result-title').textContent = '全軍覆沒';
    if (campaignState.isCampaignMode && campaignState.currentNodeId) {
      document.getElementById('result-desc').textContent = '冒險小隊全員倒下；保存目前隊伍狀態後可返回路線圖重新挑戰。';
      const primary = document.getElementById('result-primary-button');
      primary.textContent = '保存隊伍並返回路線圖';
      primary.setAttribute('onclick', 'returnToCampaignMap()');
      document.getElementById('result-secondary-button').classList.remove('hidden');
    } else {
      document.getElementById('result-desc').textContent = '冒險小隊倒在了暗影地牢深處，調整戰術或陣容後再試一次吧！';
    }
    document.getElementById('result-modal').classList.remove('hidden');
    return true;
  }

  return false;
}

function resolveRepeatSaves(unit) {
  if (unit.hp <= 0 || unit.isDead) return;
  unit.statuses.filter(status => status.repeatSave).forEach(status => {
    const firstDie = rollD20ForUnit(unit, '重複豁免');
    const die = (unit.exhaustion || 0) >= 3
      ? Math.min(firstDie, rollD20ForUnit(unit, '重複豁免'))
      : firstDie;
    const statMod = unit.stats?.[status.repeatSave] || 0;
    const flatBonus = unit.statuses.reduce((sum, s) =>
      sum + (s.saveBonus || 0) + (status.repeatSave === 'dex' ? (s.dexSaveBonus || 0) : 0), 0
    ) + (unit.equipmentBonuses?.saveBonus || 0);
    const blessVal = unit.statuses.some(current => current.blessDice) ? rollDie(4) : 0;
    const total = die + statMod + flatBonus + blessVal;
    if (total >= status.saveDc) {
      unit.statuses = unit.statuses.filter(current => current !== status);
      if (status.prone) applyProneCondition(unit);
      const caster = battleState.units.find(candidate => candidate.uid === status.sourceUid);
      if (caster) endConcentration(caster);
      addCombatLog(
        `<span class="text-emerald-300 font-bold">✨【${unit.name}】</span>回合結束時 ${status.repeatSave.toUpperCase()} 豁免 ${total} 成功，終止《${status.name}》。`,
        'border-emerald-400 bg-slate-900/75'
      );
    } else {
      addCombatLog(
        `<span class="text-purple-300 font-bold">✨【${unit.name}】</span>回合結束時 ${status.repeatSave.toUpperCase()} 豁免 ${total} 失敗，仍受《${status.name}》影響。`,
        'border-purple-400 bg-slate-900/75'
      );
    }
  });
}

/* 持續地形領域觸發判定（單位踏入或於領域內開始回合時，支援多格生物任意佔據格觸發且單次去重；荊棘叢生依實際路徑格數計算 2d4/格） */
export async function triggerZoneEffectsOnUnit(unit, triggerLabel = '處於領域中', movePath = null) {
  if (!unit || unit.isDead || unit.hp <= 0) return;
  const footprint = getUnitOccupiedTiles(unit);
  /* 離開《沉默術》領域時即時解除領域型沉默狀態（保留狂野魔法等非領域沉默） */
  const inSilenceZoneNow = battleState.activeZones.some(z =>
    z.type === 'silence' &&
    footprint.some(fp => z.tiles.some(pt => pt.x === fp.x && pt.y === fp.y))
  );
  if (!inSilenceZoneNow && unit.statuses?.length) {
    unit.statuses = unit.statuses.filter(status =>
      !(status.fromSilenceZone || (status.id === 'silenced' && status.sourceUid))
    );
  }
  if (!battleState.activeZones.length) return;
  if (isUnitEthereal(unit)) return;
  const zonesHere = battleState.activeZones.filter(z => {
    if (z.type === 'spike_growth' && Array.isArray(movePath) && movePath.length > 1) {
      return movePath.slice(1).some(step => z.tiles.some(pt => pt.x === step.x && pt.y === step.y));
    }
    return footprint.some(fp => z.tiles.some(pt => pt.x === fp.x && pt.y === fp.y));
  });
  for (const z of zonesHere) {
    if (!battleState.active || unit.isDead || unit.hp <= 0) break;
    if (z.type === 'darkness' || z.type === 'fog_cloud') {
      const alreadyBlinded = unit.statuses.some(status =>
        status.id === z.type && status.sourceUid === z.casterUid
      );
      if (!alreadyBlinded) {
        unit.statuses.push({
          id: z.type,
          name: z.name,
          duration: 1,
          blinded: true,
          sourceUid: z.casterUid
        });
      }
      continue;
    }
    if (z.type === 'silence') {
      const alreadySilenced = unit.statuses.some(status =>
        status.id === 'silenced' && status.sourceUid === z.casterUid
      );
      if (!alreadySilenced) {
        unit.statuses.push({
          id: 'silenced',
          name: '沉默 (耳聾/禁言法術)',
          duration: 1,
          deafened: true,
          silenced: true,
          fromSilenceZone: true,
          sourceUid: z.casterUid
        });
      }
      continue;
    }
    if (z.type === 'spike_growth' && triggerLabel.includes('移動')) {
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: z.casterFaction || 'player' };
      const stepsInZone = Array.isArray(movePath) && movePath.length > 1
        ? Math.max(1, movePath.slice(1).filter(step => z.tiles.some(pt => pt.x === step.x && pt.y === step.y)).length)
        : 1;
      const diceCount = stepsInZone * 2;
      const dmgRoll = rollDiceSet(diceCount, 4);
      const appliedSpike = applyDamageToUnit(caster, unit, dmgRoll.total, '穿刺', false, `《${z.name}》`, { suppressResistLog: true });
      const spikeNote = formatDamageModifierNote(battleState.lastDamageInfo);
      addCombatLog(
        `<span class="text-emerald-300 font-bold">🌿【${unit.name}】</span>在《${z.name}》尖刺地形中移動 <b>${stepsInZone}</b> 格（${stepsInZone * 5} 呎），受 ${diceCount}d4(${dmgRoll.rolls.join('+')}) = <b>${appliedSpike}</b> 點穿刺傷害${spikeNote}！`,
        'border-emerald-400 bg-slate-900/75'
      );
      continue;
    }
    if (z.type === 'spirit_guardians') {
      if (z.casterFaction === unit.faction) continue;
      if (z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
      z.triggeredThisRound ||= {};
      z.triggeredThisRound[unit.uid] = battleState.round;
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: z.casterFaction || 'player' };
      await applySavingEffectOnTarget(caster, unit, {
        name: z.name,
        saveStat: 'wis',
        saveDc: z.saveDc || 13,
        diceCount: 3,
        diceSides: 8,
        dmgType: '光耀',
        halfOnSave: true,
        spellLevel: 3,
        spellSchool: 'conjuration'
      });
      continue;
    }
    if (z.type === 'hunger_of_hadar') {
      if (!unit.statuses.some(status => status.id === 'hunger_of_hadar' && status.sourceUid === z.casterUid)) {
        unit.statuses.push({
          id: 'hunger_of_hadar',
          name: '哈達黑暗目盲',
          duration: 1,
          blinded: true,
          sourceUid: z.casterUid
        });
      }
      if (triggerLabel.includes('開始回合')) {
        if (z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
        z.triggeredThisRound ||= {};
        z.triggeredThisRound[unit.uid] = battleState.round;
        const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
          { uid: z.casterUid, name: z.casterName, faction: z.casterFaction || 'player' };
        const coldRoll = rollDiceSet(2, 6);
        const appliedCold = applyDamageToUnit(caster, unit, coldRoll.total, '冷凍', false, `《${z.name}》`, { spellLevel: 3, spellSchool: 'conjuration', suppressResistLog: true });
        const coldNote = formatDamageModifierNote(battleState.lastDamageInfo);
        addCombatLog(
          `<span class="text-purple-300 font-bold">🌌【${unit.name}】</span>在《${z.name}》寒冷虛空中開始回合，自動受到 2d6(${coldRoll.rolls.join('+')}) = <b>${appliedCold}</b> 點冷凍傷${coldNote}！（回合結束時將觸發酸蝕敏豁）`,
          'border-purple-400 bg-slate-900/75'
        );
      }
      continue;
    }
    if (z.type === 'stinking_cloud' && triggerLabel.includes('開始回合')) {
      if (z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
      z.triggeredThisRound ||= {};
      z.triggeredThisRound[unit.uid] = battleState.round;
      if (unit.poisonImmune || unit.equipmentBonuses?.poisonImmune || ['undead', 'construct'].includes(unit.creatureType)) {
        addCombatLog(
          `<span class="text-slate-300">💨【${unit.name}】</span>免疫毒素，自動抵抗《${z.name}》！`,
          'border-slate-700 bg-slate-900/60'
        );
        continue;
      }
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: z.casterFaction || 'player' };
      await applySavingEffectOnTarget(caster, unit, {
        name: z.name,
        saveStat: 'con',
        saveDc: z.saveDc || 13,
        diceCount: 0,
        isPoisonSave: true,
        applyStatus: { id: 'stinking_cloud', name: '噁心失能', duration: 1, incapacitated: true }
      });
      continue;
    }
    if (z.type === 'cloud_daggers') {
      if (z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
      z.triggeredThisRound ||= {};
      z.triggeredThisRound[unit.uid] = battleState.round;
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: unit.faction === 'player' ? 'enemy' : 'player' };
      const dmgRoll = rollDiceSet(z.diceCount || 4, z.diceSides || 4);
      const appliedDaggers = applyDamageToUnit(caster, unit, dmgRoll.total, z.dmgType || '揮砍', false, `《${z.name}》`, {
        spellLevel: z.spellLevel || 2,
        spellSchool: z.spellSchool || 'conjuration',
        suppressResistLog: true
      });
      const daggersNote = formatDamageModifierNote(battleState.lastDamageInfo);
      addCombatLog(
        `<span class="text-purple-300 font-bold">🗡️【${unit.name}】</span>${triggerLabel}受到《${z.name}》（無豁免）造成 ${z.diceCount || 4}d${z.diceSides || 4}(${dmgRoll.rolls.join('+')}) = <b>${appliedDaggers}</b> 點${z.dmgType || '揮砍'}傷害${daggersNote}！`,
        'border-purple-400 bg-slate-900/75'
      );
      continue;
    }
    if (z.type === 'web') {
      const alreadyWebbed = unit.statuses.some(status => status.id === 'webbed' && status.sourceUid === z.casterUid);
      if (alreadyWebbed || z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
      z.triggeredThisRound ||= {};
      z.triggeredThisRound[unit.uid] = battleState.round;
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: z.casterFaction || 'player' };
      const webDc = z.saveDc || 13;
      await applySavingEffectOnTarget(caster, unit, {
        name: `${z.name}（${triggerLabel}）`,
        isSpell: true,
        spellLevel: z.spellLevel || 2,
        spellSchool: 'conjuration',
        saveStat: 'dex',
        saveDc: webDc,
        concentration: true,
        diceCount: 0,
        applyStatus: {
          id: 'webbed',
          name: '蛛網束縛',
          duration: 10,
          restrained: true,
          rooted: true,
          incomingAdvantage: true,
          attackDisadvantage: true,
          dexSaveDisadvantage: true,
          escapeDc: webDc
        }
      });
      continue;
    }
    if (z.type === 'moonbeam') {
      if (z.triggeredThisRound?.[unit.uid] === battleState.round) continue;
      z.triggeredThisRound ||= {};
      z.triggeredThisRound[unit.uid] = battleState.round;
      const caster = battleState.units.find(candidate => candidate.uid === z.casterUid) ||
        { uid: z.casterUid, name: z.casterName, faction: unit.faction === 'player' ? 'enemy' : 'player' };
      const isShapechanger = Boolean(unit.isShapechanger || unit.wildShapeOriginal);
      await applySavingEffectOnTarget(caster, unit, {
        name: `${z.name}（${triggerLabel}${isShapechanger ? '·變形生物劣勢' : ''}）`,
        saveStat: 'con',
        saveDc: z.saveDc || 13,
        saveDisadvantage: isShapechanger,
        diceCount: 2,
        diceSides: 10,
        dmgType: '光耀',
        halfOnSave: true,
        spellLevel: z.spellLevel || 2,
        spellSchool: z.spellSchool || 'evocation'
      });
    }
  }
}

export async function startUnitTurn() {
  if (!battleState.active) return;
  const sessionId = battleState.sessionId;
  const unit = getCurrentUnit();
  if (!unit) return;

  if (unit.isDead || (unit.faction === 'enemy' && unit.hp <= 0)) {
    advanceTurnIndex();
    return;
  }

  battleState.isAnimating = false;
  unit.remainingMove = unit.move;
  unit.hasAction = true;
  unit.hasBonusAction = true;
  unit.hasHasteAction = false;
  unit.extraAttackPending = 0;
  unit.flurryAttacksPending = 0;
  unit.beastSecondaryAttackPending = false;
  unit.mainHandLightAttackUsedThisTurn = false;
  unit.offhandAttackPending = false;
  unit.hasReaction = true;
  unit.isDisengaged = false;
  unit.displacementDisabledUntilTurn = false;
  unit.gwmBonusTriggeredThisTurn = false;
  unit.gwmBonusAttackAvailable = false;
  unit.martialAdvantageUsedThisTurn = false;
  unit.leveledSpellCastThisTurn = false;
  unit.bonusActionSpellCastThisTurn = false;
  unit.attackActionUsedThisTurn = false;
  unit.sneakAttackUsedThisTurn = false;
  unit.colossusUsedThisTurn = false;
  unit.hordeBreakerUsedThisTurn = false;
  unit.grimHarvestUsedThisTurn = false;
  unit.activeMetamagic = null;
  unit.movedTilesThisTurn = 0;
  unit.pounceBitePending = false;
  unit.rampagePending = false;
  unit.beastSecondaryAttackPending = false;
  unit.hasTakenTurnThisCombat = true;
  battleState.multiSelectState = null;

  (unit.skills || []).forEach(skill => {
    if (skill.rechargeMin && skill.needsRecharge && rollDie(6) >= skill.rechargeMin) {
      skill.needsRecharge = false;
      addCombatLog(
        `<span class="text-teal-300 font-bold">🔄【${unit.name}】</span>《${skill.name}》已完成充能！`,
        'border-teal-400 bg-slate-900/70'
      );
    }
  });

  /* 閃現術返回主物質位面 */
  if (unit.statuses.some(s => s.ethereal)) {
    unit.statuses = unit.statuses.filter(s => !s.ethereal && s.id !== 'ethereal');
    addCombatLog(
      `<span class="text-cyan-300 font-bold">✨【${unit.name}】</span>回合開始，自以太位面閃現返回主物質位面！`,
      'border-cyan-400 bg-slate-900/70'
    );
  }

  const expiringProne = unit.statuses.some(status =>
    status.prone && !['prone', 'grease_prone'].includes(status.id) &&
    typeof status.duration === 'number' && status.duration <= 1
  );
  const expiringRage = unit.statuses.some(status =>
    status.id === 'raging' && typeof status.duration === 'number' && status.duration <= 1
  );
  const expiringHaste = unit.statuses.some(status =>
    status.id === 'haste' && typeof status.duration === 'number' && status.duration <= 1
  );
  unit.statuses.forEach(status => {
    if (typeof status.duration === 'number' && !['prone', 'grease_prone'].includes(status.id)) {
      status.duration -= 1;
    }
  });
  if (expiringRage) endRage(unit, '狂暴持續時間結束');
  unit.statuses = unit.statuses.filter(s => typeof s.duration !== 'number' || s.duration > 0);
  if (expiringHaste) applyHasteLethargy(unit);
  if (expiringProne) applyProneCondition(unit);
  unit.remainingMove = getEffectiveSpeed(unit);
  const hasHasteStatus = unit.statuses.some(status => status.hasteAction || ['haste', 'potion_speed'].includes(status.id));
  unit.hasHasteAction = hasHasteStatus && !isIncapacitated(unit);
  if (isIncapacitated(unit)) {
    unit.hasAction = false;
    unit.hasBonusAction = false;
    unit.hasHasteAction = false;
    unit.extraAttackPending = 0;
    unit.flurryAttacksPending = 0;
  }
  syncAttacksRemaining(unit);
  if (isIncapacitated(unit) || unit.statuses.some(status => status.noReactions)) {
    unit.hasReaction = false;
  }

  /* 巨魔／吸血鬼衍體《再生》：若上輪未受火焰／強酸／光耀抑制，回合開始自動恢復 HP */
  if (unit.regeneration && unit.hp > 0 && !unit.isDead) {
    if (unit.regenSuppressedUntilTurn) {
      unit.regenSuppressedUntilTurn = false;
      addCombatLog(
        `<span class="text-orange-300 font-bold">🔥【${unit.name}】</span>的《再生》遭${(unit.regeneration.stoppedBy || []).join('／')}傷害抑止，本回合無法恢復生命值！`,
        'border-orange-500 bg-slate-900/75'
      );
    } else if (unit.hp < getEffectiveMaxHp(unit)) {
      applyHealToUnit(unit, unit, unit.regeneration.amount || 10, '怪物再生');
    }
  }

  /* 美杜莎／石化蜥蜴《石化凝視》：玩家單位在 30 呎內且有視線開始回合時過體質豁免 */
  if (unit.faction === 'player' && unit.hp > 0 && !unit.isDead && !hasCondition(unit, 'petrified')) {
    const gazers = battleState.units.filter(enemy =>
      enemy.faction === 'enemy' && !enemy.isDead && enemy.hp > 0 &&
      enemy.petrifyingGaze && !isIncapacitated(enemy) &&
      getUnitDistance(unit, enemy) <= (enemy.petrifyingGaze.range || 6) &&
      hasLineOfSightBetweenUnits(unit, enemy)
    );
    for (const gazer of gazers) {
      if (!battleState.active || battleState.sessionId !== sessionId || unit.hp <= 0 || unit.isDead || hasCondition(unit, 'petrified')) break;
      const gazeCfg = gazer.petrifyingGaze;
      const alreadyRestrainedByGaze = unit.statuses.some(s => s.id === 'petrifying_gaze_stage1');
      const saveRes = await applySavingEffectOnTarget(gazer, unit, {
        name: `${gazer.name}：石化凝視`,
        saveStat: 'con',
        saveDc: gazeCfg.saveDc || 14,
        diceCount: 0
      });
      if (!battleState.active || battleState.sessionId !== sessionId) return;
      if (!saveRes.saved) {
        const margin = (gazeCfg.saveDc || 14) - (saveRes.total || 0);
        if (alreadyRestrainedByGaze || margin >= (gazeCfg.instantMargin || 5)) {
          unit.statuses = unit.statuses.filter(s => s.id !== 'petrifying_gaze_stage1');
          unit.statuses.push({
            id: 'petrified',
            name: '🗿石化',
            duration: 99,
            petrified: true,
            incapacitated: true,
            rooted: true,
            incomingAdvantage: true
          });
          addCombatLog(
            `<span class="text-stone-300 font-black">🗿【${unit.name}】</span>在《石化凝視》體質豁免慘敗，全身化為石像（石化）！`,
            'border-stone-400 bg-stone-950/50'
          );
        } else {
          unit.statuses = unit.statuses.filter(s => s.id !== 'petrifying_gaze_stage1');
          unit.statuses.push({
            id: 'petrifying_gaze_stage1',
            name: '🗿石化侵蝕 (束縛·下回合再豁免)',
            duration: 2,
            restrained: true,
            rooted: true,
            incomingAdvantage: true,
            attackDisadvantage: true,
            dexSaveDisadvantage: true
          });
          addCombatLog(
            `<span class="text-amber-300 font-bold">👁️【${unit.name}】</span>遭《石化凝視》侵蝕而陷入束縛（下回合若再次豁免失敗將完全石化）！`,
            'border-amber-400 bg-slate-900/75'
          );
        }
      } else if (alreadyRestrainedByGaze) {
        unit.statuses = unit.statuses.filter(s => s.id !== 'petrifying_gaze_stage1');
      }
    }
  }

  /* 巫術箭專注距離與視線檢查：若鎖定目標超出 6 格、失去視線或已陣亡則自動結束 */
  if (unit.concentratingOn?.id === 'witch_bolt' && unit.concentratingOn.targetUid) {
    const wbTarget = battleState.units.find(u => u.uid === unit.concentratingOn.targetUid);
    if (!wbTarget || wbTarget.isDead || wbTarget.hp <= 0 ||
      getUnitDistance(unit, wbTarget) > 6 || !hasLineOfSightBetweenUnits(unit, wbTarget)) {
      endConcentration(unit);
      addCombatLog(
        `<span class="text-slate-400">⚡【${unit.name}】</span>與《巫術箭》目標的電弧連結中斷，專注結束。`,
        'border-slate-700 bg-slate-900/60'
      );
    }
  }

  const heroismStatus = unit.statuses.find(status => status.heroismTempHp);
  if (heroismStatus && unit.hp > 0 && !unit.isDead) {
    const grant = heroismStatus.heroismAmount || 3;
    unit.tempHp = Math.max(unit.tempHp || 0, grant);
  }
  const regenStatus = unit.statuses.find(status => status.regenHp);
  if (regenStatus && unit.hp > 0 && !unit.isDead) {
    applyHealToUnit(unit, unit, regenStatus.regenHp, '狂野魔法再生');
  }
  if ((unit.wildMagicSurgeEveryTurn || 0) > 0 && unit.hp > 0 && !unit.isDead) {
    unit.wildMagicSurgeEveryTurn -= 1;
    executeWildMagicSurge(unit, true);
  }

  for (const status of unit.statuses.filter(current => current.periodicDamage)) {
    const source = battleState.units.find(candidate => candidate.uid === status.sourceUid) || { name: status.name };
    const roll = rollDiceSet(status.periodicDamage.count, status.periodicDamage.sides);
    const appliedDot = applyDamageToUnit(source, unit, roll.total, status.periodicDamage.type, false, status.name, { suppressResistLog: true });
    const dotNote = formatDamageModifierNote(battleState.lastDamageInfo);
    addCombatLog(
      `<span class="text-emerald-300 font-bold">🌿【${unit.name}】</span>因《${status.name}》在回合開始時受到 <b>${appliedDot}</b> 點${status.periodicDamage.type}傷害${dotNote}。`,
      'border-emerald-400 bg-slate-900/75'
    );
    if (unit.hp <= 0 || unit.isDead) break;
  }
  if (unit.isDead || (unit.faction === 'enemy' && unit.hp <= 0)) {
    if (checkBattleOutcome()) return;
    advanceTurnIndex();
    return;
  }

  battleState.activeZones.forEach(z => {
    if (z.casterUid === unit.uid) z.duration -= 1;
  });
  const expiredZones = battleState.activeZones.filter(z => z.duration <= 0);
  if (expiredZones.length > 0) {
    expiredZones.forEach(z => {
      addCombatLog(`<span class="text-slate-400">⏳【${z.casterName}】施放的持續領域《${z.name}》持續時間結束已消散。</span>`, 'border-slate-700 bg-slate-900/60');
    });
    battleState.activeZones = battleState.activeZones.filter(z => z.duration > 0);
  }

  if (unit.hp > 0 && !unit.isDead) {
    battleState.isAnimating = true;
    await triggerZoneEffectsOnUnit(unit, '在領域內開始回合');
    if (battleState.sessionId !== sessionId) return;
    battleState.isAnimating = false;
    if (!battleState.active || checkBattleOutcome()) return;
  }

  if (unit.faction === 'player' && unit.hp <= 0) {
    if (unit.isStabilized) {
      addCombatLog(`<span class="text-sky-300 font-bold">🩺【${unit.name}】</span>傷勢穩定，維持昏迷狀態。`, 'border-sky-500/60 bg-slate-900/70');
      if (checkBattleOutcome()) return;
      renderAllBattleUI();
      setTimeout(() => { if (battleState.active && battleState.sessionId === sessionId && getCurrentUnit()?.uid === unit.uid) advanceTurnIndex(); }, 500);
      return;
    }

    const firstDeathDie = rollD20ForUnit(unit, '死亡豁免');
    const dsDie = (unit.exhaustion || 0) >= 3
      ? Math.min(firstDeathDie, rollD20ForUnit(unit, '死亡豁免'))
      : firstDeathDie;
    const total = dsDie;

    if (dsDie === 20) {
      unit.hp = 1;
      applyProneCondition(unit);
      unit.deathSaves = { success: 0, failure: 0 };
      unit.isStabilized = false;
      playSfx('heal');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(20) 自然大成功！`, `奇蹟甦醒，恢復 1 HP！`, true, false);
      spawnFloatingText(unit.x, unit.y, '奇蹟甦醒 +1 HP！', 'text-emerald-300');
      addCombatLog(`<span class="text-emerald-300 font-black">🌟 死亡豁免大成功！【${unit.name}】擲出自然 20，奇蹟恢復 1 HP 並可立即行動！</span>`, 'border-emerald-400 bg-emerald-950/30');
      battleState.moveAnchorPos = { x: unit.x, y: unit.y };
      battleState.moveAnchorMove = unit.remainingMove;
      selectActionMode('move');
      return;
    } else if (dsDie === 1) {
      unit.deathSaves.failure += 2;
      playSfx('hit');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(1) 自然大失敗！`, `累積 2 次死亡豁免失敗 (${unit.deathSaves.failure}/3)`, false, true);
      addCombatLog(`<span class="text-rose-400 font-bold">💀 死亡豁免大失敗！【${unit.name}】擲出 1，累積 2 次失敗（${unit.deathSaves.failure}/3）！</span>`, 'border-rose-500 bg-rose-950/35');
    } else if (total >= 10) {
      unit.deathSaves.success += 1;
      playSfx('click');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(${dsDie}) = ${total} (≥10)`, `死亡豁免成功 (${unit.deathSaves.success}/3)`, true, false);
      addCombatLog(`<span class="text-sky-300 font-bold">🎲【${unit.name}】死亡豁免成功（${total}），進度：${unit.deathSaves.success}/3 成功。</span>`, 'border-sky-500 bg-slate-900/75');
    } else {
      unit.deathSaves.failure += 1;
      playSfx('hit');
      updateD20Display(dsDie, `${unit.name} · 死亡豁免`, `1d20(${dsDie}) = ${total} (<10)`, `死亡豁免失敗 (${unit.deathSaves.failure}/3)`, false, true);
      addCombatLog(`<span class="text-rose-400 font-bold">🎲【${unit.name}】死亡豁免失敗（${total}），進度：${unit.deathSaves.failure}/3 失敗。</span>`, 'border-rose-500 bg-rose-950/30');
    }

    if (unit.deathSaves.success >= 3) {
      unit.isStabilized = true;
      addCombatLog(`<span class="text-emerald-300 font-bold">🩺【${unit.name}】累積 3 次死亡豁免成功，傷勢已穩定！</span>`, 'border-emerald-500 bg-slate-900/75');
    } else if (unit.deathSaves.failure >= 3) {
      unit.isDead = true;
      addCombatLog(`<span class="text-rose-500 font-black">⚰️【${unit.name}】累積 3 次死亡豁免失敗，正式陣亡！</span>`, 'border-rose-600 bg-rose-950/50');
    }

    renderAllBattleUI();
    if (checkBattleOutcome()) return;
    setTimeout(() => { if (battleState.active && battleState.sessionId === sessionId && getCurrentUnit()?.uid === unit.uid) advanceTurnIndex(); }, 650);
    return;
  }

  if (unit.statuses.some(s => s.surprised || s.id === 'surprised')) {
    unit.statuses = unit.statuses.filter(s => !s.surprised && s.id !== 'surprised');
    addCombatLog(`<span class="text-amber-300 font-bold">⚡【${unit.name}】</span>陷入突襲驚訝（Surprised），首輪無法行動！`, 'border-amber-400 bg-amber-950/35');
    renderAllBattleUI();
    setTimeout(() => {
      if (battleState.active && battleState.sessionId === sessionId && getCurrentUnit()?.uid === unit.uid) {
        advanceTurnIndex();
      }
    }, 450);
    return;
  }

  if (hasCondition(unit, 'paralyzed') ||
    hasCondition(unit, 'stunned') ||
    hasCondition(unit, 'petrified') ||
    hasCondition(unit, 'unconscious')) {
    addCombatLog(`<span class="text-purple-300 font-bold">💫【${unit.name}】</span>受控制狀態影響，本回合無法行動。`, 'border-purple-500 bg-slate-900/75');
    renderAllBattleUI();
    setTimeout(() => {
      if (battleState.active && battleState.sessionId === sessionId && getCurrentUnit()?.uid === unit.uid) {
        advanceTurnIndex();
      }
    }, 550);
    return;
  }

  battleState.moveAnchorPos = { x: unit.x, y: unit.y };
  battleState.moveAnchorMove = unit.remainingMove;

  if (unit.faction === 'player') {
    battleState.selectedActionMode = 'move';
    battleState.reachableTiles = computeReachableTiles(unit, unit.remainingMove);
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-shoe-prints"></i> <b>${unit.name}</b> 的回合：剩餘 <b>${formatMove(unit.remainingMove)}</b> 格可移動，或選擇下方技能／攻擊`;
    renderAllBattleUI();
  } else {
    battleState.selectedActionMode = null;
    battleState.reachableTiles = [];
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-skull text-rose-400"></i> 敵軍 <b>${unit.name}</b> 正在行動中...`;
    renderAllBattleUI();
    runGoblinAI(unit);
  }
}

export function startBattle() {
  const expectedPartySize = campaignState.isCampaignMode && campaignState.party.length
    ? campaignState.partySize
    : prepState.partySize;
  if (prepState.activeHeroIds.length !== expectedPartySize) {
    showToast(`請先選擇滿 ${expectedPartySize} 名冒險者再進入地牢！`);
    return;
  }

  cancelPendingRollResolution(false);
  battleState.sessionId = (battleState.sessionId || 0) + 1;
  const currentSessionId = battleState.sessionId;
  battleState.lastD20Summary = null;

  playSfx('dice');
  if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  document.getElementById('result-modal').classList.add('hidden');
  document.getElementById('screen-title')?.classList.add('hidden');
  document.getElementById('screen-prep').classList.add('hidden');
  document.getElementById('screen-map').classList.add('hidden');
  document.getElementById('screen-battle').classList.remove('hidden');
  const combatLogEl = document.getElementById('combat-log-list');
  if (combatLogEl) {
    combatLogEl.innerHTML = '';
    combatLogEl.scrollTop = 0;
  }
  const actionGridEl = document.getElementById('action-buttons-grid');
  if (actionGridEl) {
    actionGridEl.scrollTop = 0;
    delete actionGridEl.dataset.activeUnitUid;
  }
  const inspectorEl = document.getElementById('inspector-panel');
  if (inspectorEl) {
    inspectorEl.scrollTop = 0;
    delete inspectorEl.dataset.lastTileKey;
  }
  const resetBattleScrollToTop = () => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  };
  resetBattleScrollToTop();

  const terrainTemplate = BATTLEFIELD_TEMPLATES[Math.floor(Math.random() * BATTLEFIELD_TEMPLATES.length)];
  const pillarPreset = terrainTemplate.pillars;
  const pillarTileSet = buildObstacleTileSet(pillarPreset);
  const heroFrontSpawns = [
    { x: 3, y: 4 }, { x: 3, y: 7 }, { x: 3, y: 2 }, { x: 3, y: 9 }, { x: 3, y: 5 }, { x: 3, y: 6 }
  ];
  const heroMidSpawns = [
    { x: 2, y: 5 }, { x: 2, y: 6 }, { x: 2, y: 3 }, { x: 2, y: 8 }, { x: 2, y: 4 }, { x: 2, y: 7 }
  ];
  const heroRearSpawns = [
    { x: 1, y: 4 }, { x: 1, y: 7 }, { x: 1, y: 2 }, { x: 1, y: 9 }, { x: 1, y: 5 }, { x: 1, y: 6 }
  ];
  const usedHeroSpawnKeys = new Set();
  const pickHeroSpawn = (classId) => {
    const frontClasses = new Set(['fighter', 'barbarian', 'paladin', 'monk', 'cleric']);
    const rearClasses = new Set(['wizard', 'sorcerer', 'warlock', 'bard']);
    const orderedPools = frontClasses.has(classId)
      ? [...heroFrontSpawns, ...heroMidSpawns, ...heroRearSpawns]
      : rearClasses.has(classId)
        ? [...heroRearSpawns, ...heroMidSpawns, ...heroFrontSpawns]
        : [...heroMidSpawns, ...heroFrontSpawns, ...heroRearSpawns];
    const chosen = orderedPools.find(pt =>
      !pillarTileSet.has(`${pt.x},${pt.y}`) && !usedHeroSpawnKeys.has(`${pt.x},${pt.y}`)
    ) || { x: 2, y: Math.min(BOARD_ROWS - 1, usedHeroSpawnKeys.size + 2) };
    usedHeroSpawnKeys.add(`${chosen.x},${chosen.y}`);
    return chosen;
  };

  const units = [];
  prepState.activeHeroIds.forEach((heroId, idx) => {
    const tpl = getHeroTemplate(heroId);
    if (!tpl) throw new RangeError(`找不到英雄模板：${heroId}`);
    const campaignMember = campaignState.isCampaignMode
      ? campaignState.party.find(member => member.id === heroId)
      : null;
    const level = campaignMember?.level || 3;
    const classId = tpl.classId || tpl.id;
    const subclassId = campaignMember?.subclassId || prepState.selectedSubclasses[heroId] ||
      tpl.subclassId || getDefaultSubclassId(classId);
    const selectedSubclass = getSubclass(classId, subclassId);
    const levelBonuses = getLevelCombatBonuses(classId, level);
    const subclassSpellSlots = getSubclassSpellSlots(classId, subclassId, level);
    const spellcastingStat = getSpellcastingAbility(classId, subclassId);
    const armorId = campaignMember?.armorId || prepState.equipmentChoices[heroId]?.armorId ||
      getDefaultArmorId(classId, subclassId);
    const defaultWeaponLoadout = getDefaultWeaponLoadout(classId);
    const weaponLoadout = campaignMember?.weaponLoadout ||
      prepState.equipmentChoices[heroId] || defaultWeaponLoadout;
    const shield = getShieldsForClass(classId, subclassId)
      .find(option => option.id === weaponLoadout.offHand);
    const armorDefEarly = STARTING_ARMORS.find(item => item.id === armorId);
    const wearsBaseArmor = Boolean(armorDefEarly && armorDefEarly.category !== 'none');
    const equipment = normalizeEquipmentSlots(campaignMember?.equipment);
    const equipmentBonuses = getEquipmentBonuses(equipment, {
      wearsArmor: wearsBaseArmor,
      hasShield: Boolean(shield || campaignMember?.hasShield)
    });
    const rawLevelStats = campaignMember?.stats ? { ...campaignMember.stats } : { ...tpl.stats };
    const levelStats = { ...rawLevelStats };
    let equipmentConHpBonus = 0;
    Object.entries(equipmentBonuses.setAbilities || {}).forEach(([statKey, minScore]) => {
      const targetMod = Math.floor((minScore - 10) / 2);
      if (targetMod > (levelStats[statKey] ?? 0)) {
        if (statKey === 'con') {
          equipmentConHpBonus += (targetMod - (levelStats.con ?? 0)) * level;
        }
        levelStats[statKey] = targetMod;
      }
    });
    const spellSaveDc = spellcastingStat
      ? 8 + levelBonuses.proficiencyBonus + (levelStats[spellcastingStat] || 0)
      : null;
    const mainWeapon = STARTING_WEAPONS.find(weapon => weapon.id === weaponLoadout.mainHand);
    const offhandWeapon = STARTING_WEAPONS.find(weapon => weapon.id === weaponLoadout.offHand);
    const pickedIds = [...(campaignMember?.selectedSkills || prepState.selectedSkills[heroId] || tpl.defaultSkills)];
    const defaultStyleId = getDefaultFightingStyleId(classId);
    if (defaultStyleId) {
      const probeOptions = getClassSkillOptions(classId, subclassId, tpl.skills || [], getLevelUpSkills(classId), pickedIds);
      if (!pickedIds.some(id => probeOptions.some(skill => skill.id === id && skill.fighterChoiceGroup === 'fightingStyle'))) {
        pickedIds.push(defaultStyleId);
      }
    }
    getDefaultSubclassChoiceIds(classId, subclassId).forEach(defaultId => {
      const probeOptions = getClassSkillOptions(classId, subclassId, tpl.skills || [], getLevelUpSkills(classId), pickedIds);
      const choiceSkill = probeOptions.find(skill => skill.id === defaultId);
      if (choiceSkill?.choiceGroup && !pickedIds.some(id =>
        probeOptions.some(skill => skill.id === id && skill.choiceGroup === choiceSkill.choiceGroup)
      )) {
        pickedIds.push(defaultId);
      }
    });
    const defaultMultiIds = getDefaultMultiChoiceIds(classId, subclassId);
    if (defaultMultiIds.length) {
      const probeOptions = getClassSkillOptions(classId, subclassId, tpl.skills || [], getLevelUpSkills(classId), pickedIds);
      const groupKey = classId === 'fighter'
        ? 'fighterChoiceGroup'
        : classId === 'sorcerer'
          ? 'sorcererChoiceGroup'
          : 'warlockChoiceGroup';
      const groupName = classId === 'fighter'
        ? 'battleMasterManeuver'
        : classId === 'sorcerer'
          ? 'metamagic'
          : 'invocation';
      if (!pickedIds.some(id => probeOptions.some(skill => skill.id === id && skill[groupKey] === groupName))) {
        defaultMultiIds.forEach(choiceId => {
          if (probeOptions.some(skill => skill.id === choiceId) && !pickedIds.includes(choiceId)) {
            pickedIds.push(choiceId);
          }
        });
      }
    }
    const skillHero = { ...tpl, classId, subclassId, level, stats: levelStats };
    const classSkillOptions = getClassSkillOptions(
      classId, subclassId, tpl.skills || [], getLevelUpSkills(classId), pickedIds
    );
    const totemSpirit = classId === 'barbarian' && subclassId === 'totem_warrior'
      ? (classSkillOptions.find(skill => pickedIds.includes(skill.id) && skill.totemSpirit)?.totemSpirit || 'bear')
      : null;
    const hunterPrey = classId === 'ranger' && subclassId === 'hunter'
      ? (classSkillOptions.find(skill => pickedIds.includes(skill.id) && skill.hunterPrey)?.hunterPrey || 'colossus_slayer')
      : null;
    const companionId = classId === 'ranger' && subclassId === 'beast_master'
      ? (classSkillOptions.find(skill => pickedIds.includes(skill.id) && skill.companionId)?.companionId || 'wolf')
      : null;
    const metamagicIds = classId === 'sorcerer'
      ? classSkillOptions.filter(skill => pickedIds.includes(skill.id) && skill.metamagicId).map(skill => skill.metamagicId)
      : [];
    const dragonElement = classId === 'sorcerer' && subclassId === 'draconic'
      ? (classSkillOptions.find(skill => pickedIds.includes(skill.id) && skill.dragonElement)?.dragonElement || '火焰')
      : null;
    const pactBoon = classId === 'warlock'
      ? (classSkillOptions.find(skill => pickedIds.includes(skill.id) && skill.pactBoon)?.pactBoon || 'chain')
      : null;
    const invocationIds = classId === 'warlock'
      ? classSkillOptions.filter(skill => pickedIds.includes(skill.id) && skill.invocationId).map(skill => skill.invocationId)
      : [];
    const armorDef = STARTING_ARMORS.find(item => item.id === armorId);
    const wearsHeavyArmor = armorDef?.category === 'heavy';
    const fighterStyle = ['fighter', 'paladin', 'ranger'].includes(classId)
      ? classSkillOptions.find(skill =>
        pickedIds.includes(skill.id) && skill.fighterChoiceGroup === 'fightingStyle'
      )?.fighterStyle
      : null;
    const basicAttack = mainWeapon
      ? createWeaponAttack(
          mainWeapon, classId, levelStats, levelBonuses.proficiencyBonus,
          'main', offhandWeapon, Boolean(weaponLoadout.offHand), fighterStyle, level, false
        )
      : tpl.basicAttack;
    const unarmedAttack = classId === 'monk'
      ? createMonkMartialArtsAttack(levelStats, levelBonuses.proficiencyBonus, level)
      : null;
    if (basicAttack && mainWeapon && !basicAttack.isMartialArtsStrike) {
      basicAttack.name = mainWeapon.thrown && mainWeapon.ranged
        ? `${mainWeapon.name}投擲 (${mainWeapon.normalRangeTiles}/${mainWeapon.maxRangeTiles}格)`
        : `${mainWeapon.name}攻擊`;
    }
    const thrownAttack = mainWeapon && mainWeapon.thrown && !mainWeapon.ranged
      ? createWeaponAttack(
          mainWeapon, classId, levelStats, levelBonuses.proficiencyBonus,
          'main', offhandWeapon, Boolean(weaponLoadout.offHand), fighterStyle, level, true
        )
      : null;
    const offhandAttack = offhandWeapon
      ? createWeaponAttack(
          offhandWeapon, classId, levelStats, levelBonuses.proficiencyBonus,
          'off', offhandWeapon, true, fighterStyle, level, false
        )
      : null;
    const dragonAncestryId = campaignMember?.dragonAncestryId || tpl.dragonAncestryId || (tpl.raceId === 'dragonborn' ? 'gold' : null);
    const dragonAncestry = dragonAncestryId ? getDragonbornAncestry(dragonAncestryId) : null;
    const highElfCantripId = campaignMember?.highElfCantripId || tpl.highElfCantripId || null;
    const baseRacialSkills = (tpl.skills || []).filter(skill => skill.isRacial && skill.id !== 'racial_dragon_breath');
    const racialSkills = [...baseRacialSkills];
    if (dragonAncestry) {
      racialSkills.push(buildDragonBreathSkill(dragonAncestry.id, levelBonuses.proficiencyBonus, levelStats.con || 0));
    }
    if (highElfCantripId && SKILLS_DB[highElfCantripId] && !pickedIds.includes(highElfCantripId)) {
      const heTpl = structuredClone(SKILLS_DB[highElfCantripId]);
      const intMod = levelStats.int || 0;
      const intDc = 8 + levelBonuses.proficiencyBonus + intMod;
      const intAtk = levelBonuses.proficiencyBonus + intMod;
      racialSkills.push({
        ...heTpl,
        isRacial: true,
        isHighElfCantrip: true,
        isCantrip: true,
        isSpell: true,
        atkMod: Number.isFinite(heTpl.atkMod) || heTpl.isSpellAttack ? intAtk : heTpl.atkMod,
        saveDc: Number.isFinite(heTpl.saveDc) || heTpl.saveStat ? intDc : heTpl.saveDc,
        desc: `【高等精靈種族戲法 · 智力施法】${heTpl.desc}`
      });
    }
    const instantiatedRaw = instantiateHeroSkills(classId, subclassId, pickedIds, level, racialSkills);
    const skills = instantiatedRaw
      .filter(skill => !skill.requiresTotemSpirit || skill.requiresTotemSpirit === totemSpirit)
      .filter(skill => !skill.requiresPactBoon || skill.requiresPactBoon === pactBoon)
      .filter(skill => skill.type !== 'passive' || skill.maneuverReaction || skill.id === 'shield' || skill.id === 'hellish_rebuke')
      .map(skill => {
        const maneuverSkill = createManeuverAttack(skill, {
          ...basicAttack,
          proficiencyBonus: levelBonuses.proficiencyBonus,
          strengthModifier: levelStats.str || 0,
          dexterityModifier: levelStats.dex || 0
        });
        const dcAdjustedSkill = spellSaveDc && !skill.isRacial && !skill.usesKiSaveDc && Number.isFinite(skill.saveDc)
          ? setSpellSaveDc(maneuverSkill, spellSaveDc)
          : maneuverSkill;
        const leveledSkill = skill.isHighElfCantrip
          ? {
              ...scaleSkillForLevel(dcAdjustedSkill, levelBonuses),
              ...(Number.isFinite(dcAdjustedSkill.atkMod) || dcAdjustedSkill.isSpellAttack
                ? { atkMod: levelBonuses.proficiencyBonus + (levelStats.int || 0) }
                : {}),
              ...(Number.isFinite(dcAdjustedSkill.saveDc) || dcAdjustedSkill.saveStat
                ? { saveDc: 8 + levelBonuses.proficiencyBonus + (levelStats.int || 0) }
                : {})
            }
          : (skill.isSpellAttack || (skill.isSpell && Number.isFinite(skill.atkMod))) && spellcastingStat
            ? {
                ...scaleSkillForLevel(dcAdjustedSkill, levelBonuses),
                atkMod: levelBonuses.proficiencyBonus + (levelStats[spellcastingStat] || 0)
              }
            : scaleSkillForLevel(dcAdjustedSkill, levelBonuses);
        let adjustedSkill = addEquipmentSpellBonus(
          addCharacterSkillBonuses(leveledSkill, skillHero),
          equipmentBonuses
        );
        if (adjustedSkill.id === 'eldritch_blast' || adjustedSkill.type === 'eldritch_blast') {
          const hasAgonizing = invocationIds.includes('agonizing_blast');
          const hasRepelling = invocationIds.includes('repelling_blast');
          const hasSpear = invocationIds.includes('eldritch_spear');
          adjustedSkill = {
            ...adjustedSkill,
            range: hasSpear ? 60 : adjustedSkill.range,
            dmgMod: hasAgonizing ? (levelStats.cha || 0) : 0,
            repellingBlast: hasRepelling
          };
        }
        return {
          ...(skill.isBattleMasterManeuver
            ? adjustedSkill
            : applyFighterStyle(adjustedSkill, fighterStyle)),
          usedInEncounter: SHORT_REST_ENCOUNTER_SKILL_IDS.has(skill.id)
            ? Boolean(campaignMember?.shortRestSkillUsed?.[skill.id])
            : false
        };
      });
    const spawn = pickHeroSpawn(classId);
    const thiefMoveBonus = !campaignMember && classId === 'rogue' && subclassId === 'thief' ? 1 : 0;
    const baseMove = (campaignMember?.move ?? tpl.move) + thiefMoveBonus +
      (classId === 'barbarian' && level >= 5 && !wearsHeavyArmor && !campaignMember?.fastMovementApplied ? 2 : 0) -
      (classId === 'monk' && (armorDef?.category !== 'none' || shield) ? 2 : 0) +
      equipmentBonuses.moveBonus;
    const draconicHpBonus = !campaignMember && !tpl.isCustom && classId === 'sorcerer' && subclassId === 'draconic' ? level : 0;
    const resolvedMaxHp = (campaignMember?.maxHp ?? (tpl.maxHp + draconicHpBonus)) + equipmentConHpBonus;
    const resolvedHp = Math.min(resolvedMaxHp, (campaignMember?.hp ?? resolvedMaxHp) + equipmentConHpBonus);
    const jackOfAllTradesBonus = classId === 'bard' ? Math.floor(levelBonuses.proficiencyBonus / 2) : 0;
    const wisDomainUses = Math.max(1, levelStats.wis || 0);
    const defaultResourcePool = getSubclassResourcePool(classId, subclassId) ||
      (tpl.resourcePool ? { ...tpl.resourcePool } : null);
    const resolvedResourcePool = campaignMember?.resourcePool
      ? { ...campaignMember.resourcePool }
      : defaultResourcePool && classId === 'bard'
        ? {
            ...defaultResourcePool,
            name: `詩人激勵骰 (d${level >= 5 ? 8 : 6})`,
            current: Math.max(1, levelStats.cha ?? 3),
            max: Math.max(1, levelStats.cha ?? 3),
            diceSides: level >= 5 ? 8 : 6,
            shortRest: level >= 5
          }
        : defaultResourcePool;

    const heroUnit = {
      ...tpl,
      uid: `hero_${tpl.id}_${idx}`,
      faction: 'player',
      classId,
      subclassId,
      portraitConfig: campaignMember?.portraitConfig || tpl.portraitConfig || null,
      equippedMainHand: mainWeapon?.id || '',
      equippedOffHand: offhandWeapon?.id || shield?.id || '',
      equippedArmorId: armorId || '',
      totemSpirit,
      hunterPrey,
      companionId,
      metamagicIds,
      activeMetamagic: null,
      dragonElement,
      pactBoon,
      invocationIds,
      wearsHeavyArmor: Boolean(wearsHeavyArmor),
      fighterStyle,
      subclassName: selectedSubclass?.name || '',
      classFeatures: selectedSubclass ? [`${selectedSubclass.name}：${selectedSubclass.feature}`] : [],
      className: campaignMember?.className || `${tpl.className.split(' Lv.')[0]} Lv.${level}（${selectedSubclass?.name || ''}）`,
      critMin: subclassId === 'champion' ? 19 : 20,
      colossusSlayer: classId === 'ranger' && subclassId === 'hunter' && hunterPrey === 'colossus_slayer',
      hasUncannyDodge: classId === 'rogue' && level >= 5,
      draconicResilience: classId === 'sorcerer' && subclassId === 'draconic',
      tidesOfChaosAvailable: campaignMember?.tidesOfChaosAvailable ?? (classId === 'sorcerer' && subclassId === 'wild_magic'),
      tidesOfChaosActive: false,
      wildMagicSurgeEveryTurn: 0,
      maximizeNextSpell: false,
      channelDivinityRemaining: campaignMember?.channelDivinityRemaining ?? (classId === 'paladin' ? 1 : 0),
      jackOfAllTrades: classId === 'bard',
      destroyUndeadCr: classId === 'cleric' && level >= 5 ? 0.5 : 0,
      martialArtsDie: classId === 'monk' && level >= 5 ? 6 : 4,
      hasStunningStrike: classId === 'monk' && level >= 5,
      wardingFlareRemaining: classId === 'cleric' && subclassId === 'light'
        ? Math.max(0, wisDomainUses - (campaignMember?.wardingFlareUsed || 0))
        : 0,
      wrathOfStormRemaining: classId === 'cleric' && subclassId === 'tempest'
        ? Math.max(0, wisDomainUses - (campaignMember?.wrathOfStormUsed || 0))
        : 0,
      warPriestRemaining: classId === 'cleric' && subclassId === 'war'
        ? Math.max(0, wisDomainUses - (campaignMember?.warPriestUsed || 0))
        : 0,
      level,
      profBonus: levelBonuses.proficiencyBonus,
      stats: levelStats,
      basicAttack,
      unarmedAttack,
      thrownAttack,
      extraAttack: Boolean(
        campaignMember?.extraAttack ||
        (level >= 5 && ['fighter', 'barbarian', 'paladin', 'ranger', 'monk'].includes(classId)) ||
        (classId === 'warlock' && level >= 5 && pactBoon === 'blade' && invocationIds.includes('thirsting_blade'))
      ),
      extraAttackPending: 0,
      attacksRemaining: (
        campaignMember?.extraAttack ||
        (level >= 5 && ['fighter', 'barbarian', 'paladin', 'ranger', 'monk'].includes(classId)) ||
        (classId === 'warlock' && level >= 5 && pactBoon === 'blade' && invocationIds.includes('thirsting_blade'))
      ) ? 2 : 1,
      offhandAttack,
      mainHandLightAttackUsedThisTurn: false,
      offhandAttackPending: false,
      weaponLoadout: { ...weaponLoadout },
      attackSequence: 0,
      lastAttackSequence: 0,
      lastAttackCanSmite: false,
      divineSmiteUsedAttackSequence: 0,
      greatWeaponMasterMode: false,
      sharpshooterMode: false,
      sneakDiceCount: campaignMember?.sneakDiceCount ?? tpl.sneakDiceCount,
      equipment: structuredClone(equipment),
      equipmentBonuses,
      hasShield: Boolean(shield || campaignMember?.hasShield),
      greatWeaponFighting: fighterStyle === 'great_weapon',
      x: spawn.x,
      y: spawn.y,
      hp: resolvedHp,
      maxHp: resolvedMaxHp,
      exhaustion: campaignMember?.exhaustion ?? tpl.exhaustion ?? 0,
      exhaustionLevel: campaignMember?.exhaustion ?? tpl.exhaustion ?? 0,
      ac: (() => {
        const baseAc = campaignMember?.ac ?? calculateArmorClass(
          classId, levelStats, armorId, shield?.id || '', subclassId,
          fighterStyle === 'defense'
        );
        if (equipmentBonuses.elvenChain) {
          return Math.max(baseAc, 14 + Math.min(2, levelStats.dex || 0));
        }
        return baseAc;
      })(),
      size: 'medium',
      move: baseMove,
      remainingMove: baseMove,
      movedTilesThisTurn: 0,
      wildShapeBeast: null,
      relentlessUsed: false,
      pounceBitePending: false,
      rampagePending: false,
      beastSecondaryAttackPending: false,
      fireResist: Boolean(campaignMember?.fireResist || tpl.fireResist || dragonAncestry?.dmgType === '火焰' || dragonElement === '火焰' || equipmentBonuses.fireResist),
      coldResist: Boolean(campaignMember?.coldResist || tpl.coldResist || dragonAncestry?.dmgType === '冷凍' || dragonElement === '冷凍' || equipmentBonuses.coldResist),
      lightningResist: Boolean(campaignMember?.lightningResist || tpl.lightningResist || dragonAncestry?.dmgType === '閃電' || dragonElement === '閃電' || equipmentBonuses.lightningResist),
      acidResist: Boolean(campaignMember?.acidResist || tpl.acidResist || dragonAncestry?.dmgType === '強酸' || dragonElement === '酸蝕' || dragonElement === '強酸' || equipmentBonuses.acidResist),
      poisonResist: Boolean(campaignMember?.poisonResist || tpl.poisonResist || dragonAncestry?.dmgType === '毒素' || dragonElement === '毒素' || equipmentBonuses.poisonResist),
      poisonImmune: Boolean(tpl.poisonImmune || equipmentBonuses.poisonImmune),
      feyAncestry: Boolean(campaignMember?.feyAncestry || tpl.feyAncestry),
      brave: Boolean(campaignMember?.brave || tpl.brave),
      gnomeCunning: Boolean(campaignMember?.gnomeCunning || tpl.gnomeCunning),
      relentlessEndurance: Boolean(campaignMember?.relentlessEndurance || tpl.relentlessEndurance),
      relentlessEnduranceUsed: Boolean(campaignMember?.relentlessEnduranceUsed),
      savageAttacks: Boolean(campaignMember?.savageAttacks || tpl.savageAttacks),
      dwarvenToughness: Boolean(campaignMember?.dwarvenToughness || tpl.dwarvenToughness),
      halflingLuck: Boolean(campaignMember?.halflingLuck || tpl.halflingLuck),
      infernalLegacy: Boolean(campaignMember?.infernalLegacy || tpl.infernalLegacy),
      infernalRebukeRemaining: campaignMember?.infernalRebukeRemaining ?? ((campaignMember?.infernalLegacy || tpl.infernalLegacy) ? 1 : 0),
      dragonAncestryId,
      highElfCantripId,
      magicMissileImmune: Boolean(equipmentBonuses.magicMissileImmune),
      damageResistances: [...new Set([
        ...(campaignMember?.damageResistances || []),
        ...(tpl.damageResistances || []),
        ...(dragonAncestry ? [dragonAncestry.dmgType] : []),
        ...(dragonElement ? [dragonElement === '酸蝕' ? '強酸' : dragonElement] : []),
        ...(equipmentBonuses.damageResistances || [])
      ])],
      damageImmunities: [...(equipmentBonuses.damageImmunities || [])],
      feats: [...new Set([
        ...(campaignMember?.feats || []),
        ...(tpl.feats || []),
        ...(tpl.featId ? [tpl.featId] : [])
      ])],
      hasHasteAction: false,
      gwmBonusAttackAvailable: false,
      alertFeat: Boolean(campaignMember?.alertFeat || tpl.alertFeat || (campaignMember?.feats || []).includes('alert') || tpl.featId === 'alert'),
      greatWeaponMaster: Boolean(campaignMember?.greatWeaponMaster || tpl.greatWeaponMaster || (campaignMember?.feats || []).includes('great_weapon_master') || tpl.featId === 'great_weapon_master'),
      ignoreCoverFeat: Boolean(campaignMember?.ignoreCoverFeat || campaignMember?.sharpshooter || tpl.ignoreCoverFeat || tpl.sharpshooter || (campaignMember?.feats || []).includes('sharpshooter') || tpl.featId === 'sharpshooter'),
      sharpshooter: Boolean(campaignMember?.sharpshooter || campaignMember?.ignoreCoverFeat || tpl.sharpshooter || tpl.ignoreCoverFeat || (campaignMember?.feats || []).includes('sharpshooter') || tpl.featId === 'sharpshooter'),
      warCaster: Boolean(campaignMember?.warCaster || tpl.warCaster),
      toughFeat: Boolean(campaignMember?.toughFeat || tpl.toughFeat),
      heavyArmorMaster: Boolean(campaignMember?.heavyArmorMaster || tpl.heavyArmorMaster),
      dualWielder: Boolean(campaignMember?.dualWielder || tpl.dualWielder),
      luckyFeat: Boolean(campaignMember?.luckyFeat || tpl.luckyFeat),
      luckyPoints: campaignMember?.luckyPoints ?? (campaignMember?.luckyFeat || tpl.luckyFeat ? 3 : 0),
      mageSlayer: Boolean(campaignMember?.mageSlayer || tpl.mageSlayer),
      sentinel: Boolean(campaignMember?.sentinel || tpl.sentinel),
      mobileFeat: Boolean(campaignMember?.mobileFeat || tpl.mobileFeat),
      initiativeBonus: campaignMember?.initiativeBonus ?? tpl.initiativeBonus ?? 0,
      spellDcBonus: campaignMember?.spellDcBonus ?? tpl.spellDcBonus ?? 0,
      healBonus: campaignMember?.healBonus ?? tpl.healBonus ?? 0,
      displacementDisabledUntilTurn: false,
      hasAction: true,
      hasBonusAction: true,
      hasReaction: true,
      isDisengaged: false,
      leveledSpellCastThisTurn: false,
      colossusUsedThisTurn: false,
      hordeBreakerUsedThisTurn: false,
      concentratingOn: null,
      statuses: [
        ...(campaignMember?.campBuffs?.mageArmor
          ? [{ id: 'mage_armor', name: '法師護甲 (13+敏)', duration: 99, mageArmor: true, sourceUid: `hero_${tpl.id}_${idx}` }]
          : []),
        ...(campaignMember?.campBuffs?.armorOfAgathys
          ? [{
              id: 'agathys',
              name: `艾嘉西斯寒冰護鎧 (${campaignMember.campBuffs.armorOfAgathys.amount}反傷)`,
              duration: 99,
              tempHp: campaignMember.campBuffs.armorOfAgathys.amount,
              thornsDmg: campaignMember.campBuffs.armorOfAgathys.amount,
              sourceUid: `hero_${tpl.id}_${idx}`
            }]
          : []),
        ...(campaignMember?.campBuffs?.longstrider
          ? [{ id: 'longstrider', name: '大步奔行 (+2 格速度)', duration: 99, moveBonus: 2, sourceUid: `hero_${tpl.id}_${idx}` }]
          : []),
        ...(campaignMember?.campBuffs?.aid > 0
          ? [{ id: 'aid', name: `援助術 (HP上限+${campaignMember.campBuffs.aid})`, duration: 99, maxHpBonus: campaignMember.campBuffs.aid, sourceUid: `hero_${tpl.id}_${idx}` }]
          : []),
        ...(campaignMember?.campBuffs?.protectionFromPoison
          ? [{ id: 'prot_poison', name: '防護毒素 (毒素抗性)', duration: 99, poisonResist: true, sourceUid: `hero_${tpl.id}_${idx}` }]
          : [])
      ],
      deathSaves: { success: 0, failure: 0 },
      isStabilized: false,
      isDead: false,
      arcaneWard: campaignMember?.arcaneWard ? { ...campaignMember.arcaneWard } : null,
      tempHp: Math.max(
        campaignMember?.arcaneWard?.current || 0,
        campaignMember?.tempHp || 0,
        campaignMember?.campBuffs?.armorOfAgathys?.amount || 0
      ),
      hypnoticGazeAttemptedUids: [...(campaignMember?.hypnoticGazeAttemptedUids || [])],
      attackActionUsedThisTurn: false,
      bonusActionSpellCastThisTurn: false,
      hasTakenTurnThisCombat: false,
      attackedOrDamagedThisTurn: false,
      frenzyExhaustionPending: false,
      spellSlots: campaignMember?.spellSlots
        ? { ...campaignMember.spellSlots }
        : subclassSpellSlots || (tpl.spellSlots ? { ...tpl.spellSlots } : null),
      maxSpellSlots: campaignMember?.maxSpellSlots
        ? { ...campaignMember.maxSpellSlots }
        : subclassSpellSlots
          ? { ...subclassSpellSlots }
          : (tpl.spellSlots ? { ...tpl.spellSlots } : null),
      resourcePool: resolvedResourcePool,
      skills,
      initiative: (() => {
        const roll1 = rollAbilityCheckD20({
          ...tpl,
          exhaustion: campaignMember?.exhaustion ?? tpl.exhaustion ?? 0
        }, '先攻');
        const initDie = equipmentBonuses.initiativeAdvantage
          ? Math.max(roll1, rollAbilityCheckD20({ ...tpl, exhaustion: campaignMember?.exhaustion ?? tpl.exhaustion ?? 0 }, '警戒武器先攻'))
          : roll1;
        return initDie + (levelStats.dex || 0) + (campaignMember?.initiativeBonus ?? tpl.initiativeBonus ?? 0) + (equipmentBonuses.initiativeBonus || 0) + jackOfAllTradesBonus;
      })()
    };
    units.push(heroUnit);
  });

  // 馴獸師遊俠開戰時自動於身旁部署野獸夥伴
  const beastMasters = units.filter(u => u.faction === 'player' && u.classId === 'ranger' && u.subclassId === 'beast_master');
  beastMasters.forEach(ranger => {
    const occupied = new Set([
      ...pillarTileSet,
      ...units.map(u => `${u.x},${u.y}`)
    ]);
    let spot = null;
    for (let r = 1; r <= 3 && !spot; r++) {
      for (let x = 0; x <= 4 && !spot; x++) {
        for (let y = 0; y < BOARD_ROWS && !spot; y++) {
          if (hexDistance(ranger.x, ranger.y, x, y) === r && !occupied.has(`${x},${y}`)) {
            spot = { x, y };
          }
        }
      }
    }
    if (spot) {
      units.push(createBeastCompanionUnit(ranger, spot.x, spot.y));
    }
  });

  // 營地短休已召喚的魔寵（《尋獲魔寵》）開戰時自動隨行部署於主人身旁
  units.filter(u => u.faction === 'player' && !u.isSummon).forEach(owner => {
    const campMember = campaignState.isCampaignMode
      ? campaignState.party.find(m => m.id === owner.id)
      : null;
    if (!campMember?.campFamiliarId) return;
    const isChain = owner.classId === 'warlock' && owner.pactBoon === 'chain';
    const famTpl = getAvailableFamiliars(isChain).find(f => f.id === campMember.campFamiliarId);
    if (!famTpl) return;
    const occupied = new Set([
      ...pillarTileSet,
      ...units.map(u => `${u.x},${u.y}`)
    ]);
    let spot = null;
    for (let r = 1; r <= 3 && !spot; r++) {
      for (let x = 0; x <= 4 && !spot; x++) {
        for (let y = 0; y < BOARD_ROWS && !spot; y++) {
          if (hexDistance(owner.x, owner.y, x, y) === r && !occupied.has(`${x},${y}`)) {
            spot = { x, y };
          }
        }
      }
    }
    if (spot) {
      units.push(createFamiliarUnit(owner, famTpl, spot.x, spot.y));
    }
  });

  const diffMeta = DIFFICULTY_PRESETS[prepState.difficulty] || DIFFICULTY_PRESETS.normal;
  const campaignNode = getCurrentCampaignRoom();
  const isCampaignEncounter = Boolean(campaignState.isCampaignMode && campaignNode && ['combat', 'elite', 'boss'].includes(campaignNode.type));
  const alertTier = isCampaignEncounter ? getAlertnessTier() : null;
  const preMods = isCampaignEncounter && campaignState.pendingBattleModifiers
    ? structuredClone(campaignState.pendingBattleModifiers)
    : null;
  if (isCampaignEncounter) {
    campaignState.pendingBattleModifiers = null;
  }

  const activeDifficulty = ['easy', 'normal', 'hard'].includes(campaignState.difficulty)
    ? campaignState.difficulty
    : (['easy', 'normal', 'hard'].includes(prepState.difficulty) ? prepState.difficulty : 'normal');
  const preferredBossTheme = isCampaignEncounter && campaignNode.type === 'boss'
    ? (campaignNode.bossEncounterTheme || campaignState.actBoss?.bossEncounterTheme || null)
    : null;
  const encounterTemplates = isCampaignEncounter
    ? generateEncounterForNode(campaignState.act, campaignNode.type, campaignState.partySize, preferredBossTheme, activeDifficulty)
    : diffMeta.enemies;

  let addedAlertScoutName = '';
  if (isCampaignEncounter && alertTier?.extraScout && campaignNode.type === 'combat' && encounterTemplates.length < 8) {
    const scoutId = campaignState.act === 1 ? 'kobold' : campaignState.act === 2 ? 'skeleton' : 'hobgoblin_archer';
    const baseScout = MONSTER_DB[scoutId];
    if (baseScout) {
      const scoutClone = structuredClone(baseScout);
      scoutClone.size = scoutClone.size || 'medium';
      scoutClone.templateId = `${scoutClone.templateId}_alert_scout`;
      scoutClone.name = `${scoutClone.name}（警戒斥候）`;
      scoutClone.encounterTheme = encounterTemplates[0]?.encounterTheme || '';
      encounterTemplates.push(scoutClone);
      addedAlertScoutName = scoutClone.name;
    }
  }

  const enemies = placeEnemiesWithoutOverlap(
    encounterTemplates,
    units.filter(u => u.faction === 'player').map(u => ({ x: u.x, y: u.y })),
    pillarPreset
  );
  const enemyAlertInitBonus = alertTier?.enemyInitBonus || 0;
  const enemyAlertTempHp = alertTier?.enemyTempHp || 0;
  enemies.forEach((en, idx) => {
    units.push({
      ...en,
      uid: `enemy_${en.templateId}_${idx}`,
      faction: 'enemy',
      hp: en.maxHp,
      remainingMove: en.move,
      hasAction: true,
      hasBonusAction: true,
      hasReaction: true,
      isDisengaged: false,
      concentratingOn: null,
      statuses: [],
      isDead: false,
      tempHp: enemyAlertTempHp,
      attackedOrDamagedThisTurn: false,
      creatureType: en.creatureType || 'humanoid',
      initiative: rollDie(20) + (en.stats?.dex || 0) + enemyAlertInitBonus + (en.difficultyInitBonus || 0)
    });
  });

  // 套用戰前 DM 偵察／突襲與地城事件增益至開局單位狀態
  const preCombatLogParts = [];
  if (preMods) {
    const playerUnits = units.filter(u => u.faction === 'player' && !u.isSummon && u.hp > 0 && !u.isDead);
    const enemyUnits = units.filter(u => u.faction === 'enemy' && u.hp > 0 && !u.isDead);

    if (preMods.partyInitBonus) {
      playerUnits.forEach(u => { u.initiative += preMods.partyInitBonus; });
      preCombatLogParts.push(`我方全體先攻 +${preMods.partyInitBonus}`);
    }
    if (preMods.partyTempHp) {
      playerUnits.forEach(u => { u.tempHp = Math.max(u.tempHp || 0, preMods.partyTempHp); });
      preCombatLogParts.push(`我方全體獲得 +${preMods.partyTempHp} 暫時 HP`);
    }
    if (preMods.partyBlessRounds) {
      playerUnits.forEach(u => {
        u.statuses.push({
          id: 'bless',
          name: '✨戰前祝禱 (+1d4 攻/豁)',
          duration: preMods.partyBlessRounds + 1,
          blessDice: true
        });
      });
      preCombatLogParts.push(`我方全體獲得【祝福 (+1d4 攻/豁，${preMods.partyBlessRounds} 輪)】`);
    }
    if (preMods.enemySurprised) {
      enemyUnits.forEach(u => {
        u.statuses.push({
          id: 'surprised',
          name: '⚡突襲驚訝（首輪失能）',
          duration: 2,
          surprised: true,
          incapacitated: true,
          noReactions: true
        });
      });
      preCombatLogParts.push('全體敵軍第 1 輪陷入【驚訝】失能');
    }
    if (preMods.enemyAcPenalty) {
      enemyUnits.forEach(u => {
        u.statuses.push({
          id: 'ward_broken',
          name: `🔮結界破碎 (AC-${preMods.enemyAcPenalty})`,
          duration: 2,
          acBonus: -preMods.enemyAcPenalty
        });
      });
      preCombatLogParts.push(`全體敵軍首輪 AC -${preMods.enemyAcPenalty}`);
    }
    if (preMods.enemyFrightenedCount > 0) {
      const leadHero = playerUnits[0] || null;
      const nearestEnemies = [...enemyUnits].sort((a, b) => a.x - b.x).slice(0, preMods.enemyFrightenedCount);
      nearestEnemies.forEach(u => {
        u.statuses.push({
          id: 'frightened',
          name: '😱開局恐懼（威嚇）',
          duration: 2,
          frightened: true,
          sourceUid: leadHero?.uid || null
        });
      });
      if (nearestEnemies.length) {
        preCombatLogParts.push(`前排 ${nearestEnemies.map(e => e.name).join('、')} 開局陷入【恐懼】1 輪`);
      }
    }
  }

  units.forEach(unit => {
    unit.hp = Math.min(unit.hp, getEffectiveMaxHp(unit));
    if ((unit.exhaustion || 0) >= 6) {
      unit.hp = 0;
      unit.isDead = true;
    }
  });
  units.sort((a, b) => b.initiative - a.initiative);

  battleState.active = true;
  battleState.isAnimating = false;
  battleState.round = 1;
  battleState.turnIndex = 0;
  battleState.units = units;
  battleState.pillars = pillarPreset.map(p => ({ ...p }));
  battleState.terrainName = terrainTemplate.name;
  battleState.encounterTheme = enemies[0]?.encounterTheme || '';
  battleState.activeZones = [];
  battleState.selectedActionMode = 'move';
  battleState.aoeRotationIndex = 0;
  battleState.reachableTiles = [];
  battleState.validTargetTiles = [];
  battleState.multiSelectState = null;
  battleState.lockedAoeTarget = null;
  battleState.lockedMoveTarget = null;
  battleState.endTurnConfirmArmedUid = null;
  battleState.endTurnConfirmArmedUntil = 0;
  battleState.undoHistory = [];
  battleState.lastUndoDiceRollCount = getDiceRollCount();
  battleState.hoverTile = null;
  battleState.inspectedTile = null;

  document.getElementById('round-number').textContent = '1';
  const encounterLabel = isCampaignEncounter
    ? `${campaignNode.type === 'combat' ? '普通戰鬥' : campaignNode.type === 'elite' ? '精英戰' : '首領戰'} · 第 ${campaignState.act} 幕`
    : diffMeta.label;
  const partyName = `${expectedPartySize} 名冒險者`;
  const themeTag = battleState.encounterTheme ? `【${battleState.encounterTheme}】` : '';
  addCombatLog(
    `<span class="text-amber-300 font-bold">⚔️ 戰鬥開始（${encounterLabel}）${themeTag}！</span>戰場地形：<b>${terrainTemplate.name}</b>（${terrainTemplate.desc}）。${isCampaignEncounter ? `本場敵軍：${enemies.map(enemy => enemy.name).join('、')}。` : diffMeta.desc}，${partyName}對陣 ${enemies.length} 隻敵軍。`,
    'border-amber-400 bg-amber-950/25'
  );
  if (isCampaignEncounter && alertTier && alertTier.value >= 3) {
    const alertDetails = [`敵軍先攻 +${alertTier.enemyInitBonus}`];
    if (alertTier.enemyTempHp > 0) alertDetails.push(`全體敵軍 +${alertTier.enemyTempHp} 暫時 HP`);
    if (addedAlertScoutName) alertDetails.push(`額外增援【${addedAlertScoutName}】`);
    addCombatLog(
      `<span class="${alertTier.tier === 'high' ? 'text-rose-300' : 'text-amber-300'} font-bold">👁️ 地城警戒度生效（${alertTier.value}/6 · ${alertTier.label}）：</span>${alertDetails.join('、')}！`,
      alertTier.tier === 'high' ? 'border-rose-500 bg-rose-950/35' : 'border-amber-500 bg-amber-950/30'
    );
  }
  if (preCombatLogParts.length > 0) {
    const labelStr = preMods?.labels?.length ? `【${preMods.labels.join('／')}】` : '';
    addCombatLog(
      `<span class="text-sky-300 font-bold">🎯 戰前偵察／探索檢定生效${labelStr}：</span>${preCombatLogParts.join('；')}！`,
      'border-sky-400 bg-sky-950/35'
    );
  }

  if (!checkBattleOutcome()) startUnitTurn();
  resetBattleScrollToTop();
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => {
      if (battleState.active && battleState.sessionId === currentSessionId) {
        resetBattleScrollToTop();
      }
    });
  }
}

/* =====================================================================
   四、動作模式切換、目標篩選與棋盤互動
   ===================================================================== */
export function canUseSkill(unit, skill) {
  if (!unit || !skill) return false;
  if (skill.type === 'passive') return false;
  if (isIncapacitated(unit)) return false;
  if (unit.summonType === 'beast_companion') {
    return skill.type === 'dodge';
  }
  if (skill.type === 'command_companion') {
    return Boolean(unit.hasAction || (unit.extraAttackPending || 0) > 0);
  }
  if (skill.type === 'monk_flurry' && (unit.flurryAttacksPending || 0) > 0) {
    return true;
  }
  if (skill.isReaction && !unit.hasReaction) return false;
  if (skill.type === 'action_surge' && unit.hasAction) return false;
  if (skill.requiresAttackAction && !unit.attackActionUsedThisTurn) return false;
  if (skill.requiresHit && !unit.lastAttackHitTargetUid) return false;
  if (skill.type === 'divine_smite') {
    if (!unit.lastAttackCanSmite || unit.divineSmiteUsedAttackSequence === unit.lastAttackSequence) return false;
    const hasSmiteSlot = Object.entries(unit.spellSlots || {}).some(([lvl, count]) => Number(lvl) >= 1 && count > 0);
    if (!hasSmiteSlot) return false;
  }
  if (skill.costType === 'channel_divinity' && (unit.channelDivinityRemaining || 0) <= 0) return false;
  if (skill.type === 'tides_of_chaos' && (!unit.tidesOfChaosAvailable || unit.tidesOfChaosActive)) return false;
  if (skill.type === 'font_of_magic') {
    const hasSpForSlot = (unit.resourcePool?.current || 0) >= 2;
    const hasAnySlot = Object.values(unit.spellSlots || {}).some(c => c > 0);
    if (!hasSpForSlot && !hasAnySlot) return false;
  }
  if (skill.type === 'wild_shape' && unit.wildShapeOriginal) {
    return unit.hasBonusAction;
  }
  if (skill.requiresWildShape && !unit.wildShapeOriginal) return false;
  if (skill.type === 'moon_wild_heal') {
    const hasAnySlot = Object.values(unit.spellSlots || {}).some(count => count > 0);
    if (!unit.wildShapeOriginal || !hasAnySlot || unit.hp >= getEffectiveMaxHp(unit)) return false;
  }
  if (unit.wildShapeOriginal && !['wild_shape', 'moon_wild_heal', 'wolf_bite'].includes(skill.type) && !skill.isBeastSkill) return false;
  if (skill.id === 'b_rage' && unit.wearsHeavyArmor) return false;
  if (skill.requiresRage && !unit.statuses.some(s => s.id === 'raging' || s.raging)) return false;
  if (skill.id === 'b_eagle_dash' && unit.wearsHeavyArmor) return false;
  if (skill.type === 'war_priest_attack' && (unit.warPriestRemaining || 0) <= 0) return false;
  if (skill.rechargeMin && skill.needsRecharge) return false;
  if ((skill.isSpell || skill.spellLevel || skill.isCantrip) && !skill.isKiSpell && !NO_VERBAL_SPELLS.has(skill.id) && isUnitSilenced(unit)) return false;
  if (skill.isFreeAction && skill.costType === 'encounter' && skill.usedInEncounter) return false;
  const quickenedCast = isQuickenedSpellCast(unit, skill);
  if (!skill.isFreeAction && !skill.isReaction) {
    if (skill.requiresActionAndBonusAction && (!unit.hasAction || !unit.hasBonusAction)) return false;
    if (skill.isBonusAction || quickenedCast) {
      if (!unit.hasBonusAction) return false;
    } else if (!unit.hasAction) return false;
  }

  if (skill.type === 'frenzy_attack' && !unit.statuses.some(s => s.id === 'raging' || s.raging)) return false;
  if (skill.type === 'wolf_bite' && !unit.statuses.some(s => s.id === 'wild_wolf' || s.wolfForm)) return false;

  if (skill.costType === 'encounter' && skill.usedInEncounter) return false;
  if (skill.costType === 'superiority') {
    const cost = skill.diceCost || 1;
    if (!unit.resourcePool || unit.resourcePool.current < cost) return false;
  }
  if (skill.maneuverSweep &&
    (unit.basicAttack?.isRangedWeapon || (unit.basicAttack?.range || 1) > 1)) return false;
  if (skill.costType === 'pool' && (!unit.resourcePool || unit.resourcePool.current <= 0)) return false;
  const spiritualWeaponActive = skill.type === 'spiritual_weapon' &&
    unit.statuses.some(s => s.id === 'spiritual_weapon');
  const canTransferCurse = skill.type === 'hex_curse' &&
    unit.concentratingOn?.name === skill.name &&
    battleState.units.some(target =>
      target.hp <= 0 && target.statuses.some(status => status.hexTarget && status.sourceUid === unit.uid)
    );
  if (skill.spellLevel && !spiritualWeaponActive && !canTransferCurse) {
    const slotLevel = skill.id === 'shield'
      ? getAvailableShieldSpellSlot(unit, skill)
      : getSpellSlotLevel(unit, skill);
    if (!unit.spellSlots || (unit.spellSlots[slotLevel] || 0) <= 0) return false;
    if (unit.bonusActionSpellCastThisTurn &&
      !(skill.isReaction && getCurrentUnit()?.uid !== unit.uid)) return false;
    if ((skill.isBonusAction || quickenedCast) && unit.leveledSpellCastThisTurn) return false;
  }
  if (skill.slotLevel && !skill.spellLevel && skill.type !== 'divine_smite') {
    const slotLevel = getSpellSlotLevel(unit, skill);
    if (!unit.spellSlots || (unit.spellSlots[slotLevel] || 0) <= 0) return false;
  }
  return true;
}

export function canUseCampaignConsumable(unit, itemId) {
  const item = CONSUMABLES[itemId];
  if (!unit || !item || !battleState.active || unit.faction !== 'player') return false;
  if (!campaignState.isCampaignMode || !campaignState.party.length ||
    (campaignState.consumables[itemId] || 0) <= 0) return false;
  if (item.effectType === 'heal') return unit.hasBonusAction && unit.hp < getEffectiveMaxHp(unit);
  if (item.effectType === 'buff') return unit.hasBonusAction;
  return unit.hasAction && !unit.bonusActionSpellCastThisTurn && !unit.leveledSpellCastThisTurn;
}

export function toggleGreatWeaponMasterMode() {
  const unit = getCurrentUnit();
  if (!unit || unit.faction !== 'player' || !hasGreatWeaponMasterFeat(unit) ||
    !unit.basicAttack?.heavyWeapon || unit.basicAttack.isRangedWeapon) {
    showToast('巨武器大師需要持用熟練的重型近戰武器。');
    return;
  }
  unit.greatWeaponMasterMode = !unit.greatWeaponMasterMode;
  playSfx('click');
  showToast(unit.greatWeaponMasterMode
    ? '⚔️ 巨武器大師已啟用：重型近戰攻擊命中 -5、傷害 +10！'
    : '巨武器大師已關閉（恢復正常命中與傷害）。');
  renderAllBattleUI();
}

export function toggleSharpshooterMode() {
  const unit = getCurrentUnit();
  const hasRangedWeapon = Boolean(unit?.basicAttack?.isRangedWeapon || unit?.offhandAttack?.isRangedWeapon);
  if (!unit || unit.faction !== 'player' || !hasSharpshooterFeat(unit) || !hasRangedWeapon) {
    showToast('神射手需要持用熟練的遠程武器。');
    return;
  }
  unit.sharpshooterMode = !unit.sharpshooterMode;
  playSfx('click');
  showToast(unit.sharpshooterMode
    ? '🎯 神射手已啟用：遠程武器攻擊命中 -5、傷害 +10！'
    : '神射手已關閉（保留無視掩體與遠距無劣勢）。');
  renderAllBattleUI();
}

export function useCampaignConsumable(itemId) {
  const unit = getCurrentUnit();
  const item = CONSUMABLES[itemId];
  if (!canUseCampaignConsumable(unit, itemId)) {
    showToast('目前沒有可用的這種消耗品，或本回合動作已用盡。');
    return;
  }
  if (item.kind === 'scroll') {
    selectActionMode(`consumable:${itemId}`);
    return;
  }

  const undoDiceCount = beginActionUndoCapture();
  campaignState.consumables[itemId] -= 1;
  unit.hasBonusAction = false;
  if (item.effectType === 'heal') {
    const healing = rollDiceSet(item.diceCount, item.diceSides).total + item.healBonus;
    applyHealToUnit(unit, unit, healing, item.name);
  } else if (item.buffId === 'potion_resistance') {
    unit.statuses = unit.statuses.filter(s => s.id !== 'potion_resistance');
    unit.statuses.push({ id: 'potion_resistance', name: '抗性藥水 (全元素抗性)', duration: 99, elementResist: true });
    playSfx('heal');
    spawnFloatingText(unit.x, unit.y, '全元素抗性！', 'text-teal-300');
    addCombatLog(`<span class="text-teal-300 font-bold">🧪【${unit.name}】</span>飲用《${item.name}》，獲得火焰、冷凍、閃電、強酸與雷鳴傷害抗性！`, 'border-teal-400 bg-teal-950/25');
  } else if (item.buffId === 'potion_heroism') {
    unit.tempHp = Math.max(unit.tempHp || 0, 10);
    unit.statuses = unit.statuses.filter(s => s.id !== 'potion_heroism');
    unit.statuses.push({ id: 'potion_heroism', name: '英雄氣概 (+1d4 攻/豁)', duration: 99, blessDice: true });
    playSfx('heal');
    spawnFloatingText(unit.x, unit.y, '+10 暫時HP & 祝福！', 'text-amber-300');
    addCombatLog(`<span class="text-amber-300 font-bold">🧪【${unit.name}】</span>飲用《${item.name}》，獲得 10 點暫時 HP 與等同《祝福術》(+1d4 攻擊與豁免，無需專注)！`, 'border-amber-400 bg-amber-950/25');
  } else if (item.buffId === 'potion_speed') {
    unit.statuses = unit.statuses.filter(s => s.id !== 'potion_speed');
    unit.statuses.push({
      id: 'potion_speed',
      name: '加速藥水 (+2AC/敏豁優/雙倍速/加速動作)',
      duration: 10,
      acBonus: 2,
      dexSaveAdvantage: true,
      speedMultiplier: 2,
      hasteAction: true
    });
    unit.remainingMove = Math.max(unit.remainingMove * 2, getEffectiveSpeed(unit));
    unit.hasHasteAction = true;
    playSfx('heal');
    spawnFloatingText(unit.x, unit.y, '極速爆發！+加速動作', 'text-sky-300');
    addCombatLog(`<span class="text-sky-300 font-bold">⚡【${unit.name}】</span>飲用《${item.name}》，10 輪內獲得等同《加速術》（速度翻倍、+2 AC、敏捷豁免優勢、每回合額外 1 個加速有限動作）且無需專注！`, 'border-sky-400 bg-sky-950/25');
  }
  finishPlayerStep(unit);
  finishActionUndoCapture(undoDiceCount);
}

export function computeValidTargetTiles(unit, mode) {
  if (!unit) return [];
  const tiles = [];
  const canHarmTarget = target => !isProhibitedHarmfulTarget(unit, target) && !isUnitEthereal(target);

  if (mode === 'move') return [];

  if (mode === 'spiritual_weapon_strike') {
    if (!unit.hasBonusAction || !unit.statuses.some(s => s.id === 'spiritual_weapon')) return [];
    for (let x = 0; x < BOARD_COLS; x++) {
      for (let y = 0; y < BOARD_ROWS; y++) {
        const target = getUnitAt(x, y);
        if (target && target.faction !== unit.faction && canHarmTarget(target) &&
          getUnitDistance(unit, target) <= 12) {
          tiles.push({ x, y });
        }
      }
    }
    return tiles;
  }

  /* 專注／持續法術 0 法術位重複啟動模式 */
  if (mode?.startsWith('sustain:')) {
    const sustainKey = mode.slice('sustain:'.length);
    const conc = unit.concentratingOn;
    if (!conc) return [];

    if (sustainKey === 'transfer_hunters_mark' || sustainKey === 'transfer_hex') {
      if (!unit.hasBonusAction) return [];
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const target = getUnitAt(x, y);
          if (target && target.faction !== unit.faction && canHarmTarget(target) &&
            getUnitDistance(unit, target) <= 18 && hasLineOfSightBetweenUnits(unit, target)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (sustainKey === 'call_lightning') {
      if (!unit.hasAction || conc.id !== 'call_lightning') return [];
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (getPointToUnitDistance(x, y, unit) <= 24) tiles.push({ x, y });
        }
      }
      return tiles;
    }

    if (sustainKey === 'move_moonbeam') {
      if (!unit.hasAction || conc.id !== 'moonbeam') return [];
      const zone = battleState.activeZones.find(z => z.type === 'moonbeam' && z.casterUid === unit.uid);
      if (!zone) return [];
      const origin = zone.center || zone.tiles[0] || { x: unit.x, y: unit.y };
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (hexDistance(origin.x, origin.y, x, y) <= 12) tiles.push({ x, y });
        }
      }
      return tiles;
    }

    if (sustainKey === 'move_flaming_sphere') {
      if (!unit.hasBonusAction || conc.id !== 'flaming_sphere') return [];
      const zone = battleState.activeZones.find(z => z.type === 'flaming_sphere' && z.casterUid === unit.uid);
      if (!zone) return [];
      const origin = zone.center || zone.tiles[0] || { x: unit.x, y: unit.y };
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (!isPillar(x, y) && hexDistance(origin.x, origin.y, x, y) <= 6) tiles.push({ x, y });
        }
      }
      return tiles;
    }

    if (sustainKey === 'flame_blade' || sustainKey === 'vampiric_touch') {
      if (!unit.hasAction || conc.id !== sustainKey) return [];
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const target = getUnitAt(x, y);
          if (target && target.faction !== unit.faction && canHarmTarget(target) &&
            getUnitDistance(unit, target) <= 1) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }
    return [];
  }

  /* 魔法裝備主動技能（閃電標槍／火球項鍊／火球魔杖／魔法飛彈魔杖） */
  if (mode?.startsWith('magicitem:')) {
    const uid = mode.slice('magicitem:'.length);
    const activeEntry = getActiveMagicItemActions(unit).find(a => a.item.uid === uid);
    if (!activeEntry || !activeEntry.usable) return [];
    const ab = activeEntry.item.activeAbility;
    const range = ab.range || 12;
    for (let x = 0; x < BOARD_COLS; x++) {
      for (let y = 0; y < BOARD_ROWS; y++) {
        if (ab.kind === 'aoe_save') {
          if (unitOccupiesTile(unit, x, y) && ab.aoeShape === 'line30') continue;
          if (getPointToUnitDistance(x, y, unit) <= range &&
            (ab.aoeShape === 'line30' || hasLineOfSightFromUnit(unit, x, y))) {
            tiles.push({ x, y });
          }
        } else if (ab.kind === 'magic_missile_wand') {
          const target = getUnitAt(x, y);
          if (target && target.faction !== unit.faction && canHarmTarget(target) &&
            getUnitDistance(unit, target) <= range && hasLineOfSightBetweenUnits(unit, target)) {
            tiles.push({ x, y });
          }
        }
      }
    }
    return tiles;
  }

  if (mode === 'basic' || mode === 'monk_unarmed' || mode === 'extra_attack' || mode === 'offhand_attack' || mode === 'thrown_attack' || mode === 'gwm_bonus_attack') {
    const atk = mode === 'monk_unarmed'
      ? unit.unarmedAttack
      : mode === 'offhand_attack'
        ? unit.offhandAttack
        : mode === 'thrown_attack'
          ? unit.thrownAttack
          : unit.basicAttack;
    if (!atk) return [];
    if ((mode === 'basic' || mode === 'thrown_attack') && !unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) return [];
    if (mode === 'monk_unarmed' && !unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) return [];
    if (mode === 'gwm_bonus_attack' && (!unit.gwmBonusAttackAvailable || !unit.hasBonusAction)) return [];
    if (mode === 'offhand_attack' && !canUseOffhandAttack(unit)) return [];
    const fireSnakeExtra = (atk.isUnarmedStrike || ['mk_martial_arts', 'mk_flurry'].includes(atk.id)) &&
      unit.statuses.some(status => status.fireSnakeReach)
      ? 2
      : 0;
    const effectiveAtkRange = (atk.range || 1) + fireSnakeExtra;
    const effectiveAtkSpec = fireSnakeExtra > 0 ? { ...atk, range: effectiveAtkRange } : atk;
    for (let x = 0; x < BOARD_COLS; x++) {
      for (let y = 0; y < BOARD_ROWS; y++) {
        const target = getUnitAt(x, y);
        if (!target || target.faction === unit.faction) continue;
        if (!canHarmTarget(target)) continue;
        if (fireSnakeExtra === 0 && !canMakeFiveFootMeleeAttack(unit, target, effectiveAtkSpec)) continue;
        if (getUnitDistance(unit, target) <= effectiveAtkRange) {
          if (effectiveAtkRange <= 1 || atk.ignoreCover || hasLineOfSightBetweenUnits(unit, target)) {
            tiles.push({ x, y });
          }
        }
      }
    }
    return tiles;
  }

  if (mode?.startsWith('consumable:')) {
    const itemId = mode.slice('consumable:'.length);
    const item = CONSUMABLES[itemId];
    if (!item || item.kind !== 'scroll' || !canUseCampaignConsumable(unit, item.id)) return [];
    const scrollRange = item.range || 12;
    for (let x = 0; x < BOARD_COLS; x++) {
      for (let y = 0; y < BOARD_ROWS; y++) {
        const target = getUnitAt(x, y);
        if (item.effectType === 'scroll_aoe_save') {
          if (target && !canHarmTarget(target)) continue;
          if (getPointToUnitDistance(x, y, unit) <= scrollRange && hasLineOfSightFromUnit(unit, x, y)) {
            tiles.push({ x, y });
          }
        } else {
          if (target && target.faction !== unit.faction && canHarmTarget(target) &&
            getUnitDistance(unit, target) <= scrollRange && hasLineOfSightBetweenUnits(unit, target)) {
            tiles.push({ x, y });
          }
        }
      }
    }
    return tiles;
  }

  if (mode === 'std_wake_ally') {
    if (!unit.hasAction || isIncapacitated(unit)) return [];
    return getAdjacentSleepyAllies(unit).flatMap(ally => getUnitOccupiedTiles(ally));
  }

  if (mode && mode.startsWith('skill:')) {
    const skillId = mode.slice(6);
    const skill = unit.skills.find(s => s.id === skillId);
    const continuingMultiSelect = battleState.multiSelectState?.skillId === skillId;
    if (!skill || (!canUseSkill(unit, skill) && !continuingMultiSelect)) return [];

    if (skill.type === 'command_companion') {
      const companion = battleState.units.find(u =>
        u.isSummon && u.summonType === 'beast_companion' && u.summonerUid === unit.uid && !u.isDead && u.hp > 0
      );
      if (!companion || !companion.basicAttack) return [];
      const compReach = companion.basicAttack.range || 1;
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const target = getUnitAt(x, y);
          if (!target || target.faction === unit.faction) continue;
          if (!canHarmTarget(target)) continue;
          if (!canMakeFiveFootMeleeAttack(companion, target, companion.basicAttack)) continue;
          if (getUnitDistance(companion, target) <= compReach) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.dualAdjacentTarget && battleState.multiSelectState?.mode === 'acid_splash' &&
      battleState.multiSelectState.skillId === skill.id) {
      const effRange = Math.max(1, getEffectiveSpellRange(unit, skill));
      const { firstTargetUid, firstTile } = battleState.multiSelectState;
      const firstTarget = battleState.units.find(u => u.uid === firstTargetUid);
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const target = getUnitAt(x, y);
          if (!target || target.faction === unit.faction || target.uid === firstTargetUid) continue;
          if (!canHarmTarget(target)) continue;
          const adjDist = firstTarget
            ? getUnitDistance(firstTarget, target)
            : getPointToUnitDistance(firstTile.x, firstTile.y, target);
          if (adjDist <= 1 &&
            getUnitDistance(unit, target) <= effRange &&
            hasLineOfSightBetweenUnits(unit, target)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'divine_smite') {
      const target = battleState.units.find(candidate =>
        candidate.uid === unit.lastAttackHitTargetUid && candidate.hp > 0 && !candidate.isDead
      );
      return target && getUnitDistance(unit, target) <= skill.range
        && canHarmTarget(target)
        ? getUnitOccupiedTiles(target)
        : [];
    }

    if (skill.type === 'teleport') {
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (!canPlaceFootprint(x, y, unit.size, { ignoreUid: unit.uid })) continue;
          if (getPointToUnitDistance(x, y, unit) <= skill.range) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'conjure_animals') {
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (!isPillar(x, y) && !getOccupyingUnitAt(x, y) &&
            getPointToUnitDistance(x, y, unit) <= (skill.range || 12)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'summon_familiar') {
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (isPillar(x, y) || getOccupyingUnitAt(x, y)) continue;
          if (getPointToUnitDistance(x, y, unit) <= (skill.range || 2)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'fast_hands_heal') {
      return battleState.units
        .filter(ally =>
          ally.faction === 'player' && !ally.isDead &&
          getUnitDistance(unit, ally) <= 1 &&
          ally.hp < getEffectiveMaxHp(ally)
        )
        .flatMap(ally => getUnitOccupiedTiles(ally));
    }

    if (skill.type === 'minor_conjuration') {
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (isPillar(x, y) || getOccupyingUnitAt(x, y)) continue;
          if (getPointToUnitDistance(x, y, unit) <= skill.range &&
            hasLineOfSightFromUnit(unit, x, y)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'evasive_footwork') {
      return getUnitOccupiedTiles(unit);
    }

    if (skill.type === 'rally') {
      return battleState.units
        .filter(ally =>
          ally.faction === unit.faction && ally.uid !== unit.uid &&
          !ally.isDead && ally.hp > 0 &&
          getUnitDistance(unit, ally) <= skill.range &&
          hasLineOfSightBetweenUnits(unit, ally)
        )
        .flatMap(ally => getUnitOccupiedTiles(ally));
    }

    if (skill.type === 'dispel_magic') {
      const dispelRange = getEffectiveSpellRange(unit, skill);
      return battleState.units
        .filter(target => {
          if (target.isDead || target.hp <= 0) return false;
          if (skill.targetEnemy && !canHarmTarget(target)) return false;
          if (skill.targetEnemy && target.faction === unit.faction) return false;
          if (skill.targetSelfOrAlly && target.faction !== unit.faction) return false;
          if (!skill.targetAny && !skill.targetEnemy && !skill.targetSelfOrAlly &&
            target.faction !== unit.faction) return false;
          return getUnitDistance(unit, target) <= dispelRange &&
            (target.uid === unit.uid || hasLineOfSightBetweenUnits(unit, target));
        })
        .flatMap(target => getUnitOccupiedTiles(target));
    }

    if (skill.maneuverAllyMove && battleState.multiSelectState?.skillId === skillId) {
      if (battleState.multiSelectState.phase === 'ally') {
        return getManeuveringAllies(unit).flatMap(ally => getUnitOccupiedTiles(ally));
      }
      if (battleState.multiSelectState.phase === 'move') return [];
    }

    if (skill.maneuverSweep && battleState.multiSelectState?.skillId === skillId &&
      battleState.multiSelectState.phase === 'sweep') {
      const primaryUnit = battleState.multiSelectState.primaryUid
        ? battleState.units.find(u => u.uid === battleState.multiSelectState.primaryUid)
        : null;
      return getSweepingAttackTargets(
        unit,
        primaryUnit || battleState.multiSelectState.primaryX,
        battleState.multiSelectState.primaryY,
        skill.range || 1
      );
    }

    if (skill.maneuverAllyMove && getManeuveringAllies(unit).length === 0) return [];

    if (skill.type === 'stabilize') {
      return battleState.units
        .filter(ally =>
          ally.faction === 'player' && !ally.isDead && ally.hp <= 0 && !ally.isStabilized &&
          getUnitDistance(unit, ally) <= skill.range
        )
        .flatMap(ally => getUnitOccupiedTiles(ally));
    }

    if (skill.type === 'revivify') {
      return battleState.units
        .filter(ally =>
          ally.faction === 'player' && (ally.hp <= 0 || ally.isDead) &&
          getUnitDistance(unit, ally) <= skill.range
        )
        .flatMap(ally => getUnitOccupiedTiles(ally));
    }

    if (skill.type === 'lesser_restoration') {
      return battleState.units
        .filter(ally =>
          ally.faction === unit.faction && !ally.isDead && ally.hp > 0 &&
          getUnitDistance(unit, ally) <= skill.range
        )
        .flatMap(ally => getUnitOccupiedTiles(ally));
    }

    if (skill.type === 'feinting_attack') {
      return battleState.units
        .filter(target =>
          target.faction !== unit.faction && !target.isDead && target.hp > 0 && canHarmTarget(target) &&
          getUnitDistance(unit, target) <= 1
        )
        .flatMap(target => getUnitOccupiedTiles(target));
    }

    if (skill.type === 'war_priest_attack') {
      const atk = unit.basicAttack;
      if (!atk) return [];
      return battleState.units
        .filter(target =>
          target.faction !== unit.faction && !target.isDead && target.hp > 0 && canHarmTarget(target) &&
          canMakeFiveFootMeleeAttack(unit, target, atk) &&
          getUnitDistance(unit, target) <= (atk.range || 1) &&
          ((atk.range || 1) <= 1 || hasLineOfSightBetweenUnits(unit, target))
        )
        .flatMap(target => getUnitOccupiedTiles(target));
    }

    if (skill.type === 'heal' || skill.type === 'flat_heal' || skill.type === 'lay_on_hands') {
      const effRange = getEffectiveSpellRange(unit, skill);
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const hero = battleState.units.find(u => u.faction === 'player' && !u.isDead && unitOccupiesTile(u, x, y));
          if (!hero || getUnitDistance(unit, hero) > effRange) continue;
          const canCurePoison = skill.type === 'lay_on_hands' && (unit.resourcePool?.current || 0) >= 5 && hasCondition(hero, 'poisoned');
          if (hero.hp < getEffectiveMaxHp(hero) || canCurePoison) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'multi_buff') {
      const selectedUids = battleState.multiSelectState?.skillId === skillId
        ? battleState.multiSelectState.targetUids
        : [];
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const ally = getUnitAt(x, y);
          if (!ally || ally.faction !== unit.faction) continue;
          if (selectedUids.includes(ally.uid)) continue;
          if (getUnitDistance(unit, ally) <= skill.range && hasLineOfSightBetweenUnits(unit, ally)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.maneuverAllyAttack) {
      const selectedAllyUid = battleState.multiSelectState?.skillId === skillId
        ? battleState.multiSelectState.allyUid
        : null;
      if (selectedAllyUid) {
        const ally = battleState.units.find(candidate => candidate.uid === selectedAllyUid);
        const allyAttack = ally?.basicAttack;
        if (!ally || ally.faction !== unit.faction || !ally.hasReaction ||
          isIncapacitated(ally) ||
          !allyAttack || allyAttack.type !== 'attack' || allyAttack.isSpell ||
          allyAttack.isRangedSpell || allyAttack.isRangedWeapon || (allyAttack.range || 1) > 1) {
          return [];
        }
        return battleState.units
          .filter(target => target.faction !== unit.faction && !target.isDead && target.hp > 0 && canHarmTarget(target))
          .filter(target => canMakeFiveFootMeleeAttack(ally, target, allyAttack))
          .filter(target => getUnitDistance(ally, target) <= (allyAttack.range || 1))
          .flatMap(target => getUnitOccupiedTiles(target));
      }

      return battleState.units
        .filter(ally =>
          ally.faction === unit.faction && ally.uid !== unit.uid &&
          !ally.isDead && ally.hp > 0 && ally.hasReaction &&
          !isIncapacitated(ally) &&
          ally.basicAttack?.type === 'attack' && !ally.basicAttack.isSpell &&
          !ally.basicAttack.isRangedSpell && !ally.basicAttack.isRangedWeapon &&
          (ally.basicAttack.range || 1) <= 1 &&
          battleState.units.some(target =>
            target.faction !== unit.faction && !target.isDead && target.hp > 0 && canHarmTarget(target) &&
            canMakeFiveFootMeleeAttack(ally, target, ally.basicAttack) &&
            getUnitDistance(ally, target) <= (ally.basicAttack.range || 1)
          ) &&
          getUnitDistance(unit, ally) <= skill.range &&
          hasLineOfSightBetweenUnits(unit, ally)
        )
        .flatMap(ally => getUnitOccupiedTiles(ally));
    }

    if (skill.type === 'spiritual_weapon' && unit.statuses.some(s => s.id === 'spiritual_weapon')) {
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const target = getUnitAt(x, y);
          if (target && target.faction !== unit.faction && canHarmTarget(target) &&
            getUnitDistance(unit, target) <= skill.range) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'buff') {
      const effRange = getEffectiveSpellRange(unit, skill);
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          const target = getUnitAt(x, y);
          if (!target) continue;
          if (skill.targetSelfOrEnemy) {
            if (target.uid !== unit.uid && target.faction === unit.faction) continue;
          } else if (target.faction !== unit.faction) continue;
          if (skill.targetOtherOnly && target.uid === unit.uid) continue;
          if (skill.targetSelfOnly && target.uid !== unit.uid) continue;
          if (!skill.targetSelfOnly && target.uid !== unit.uid &&
            getUnitDistance(unit, target) > effRange) continue;
          if (target.uid !== unit.uid && skill.requiresLineOfSight !== false &&
            !hasLineOfSightBetweenUnits(unit, target)) continue;
          tiles.push({ x, y });
        }
      }
      return tiles;
    }

    if (skill.type === 'flaming_sphere') {
      const effRange = getEffectiveSpellRange(unit, skill);
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (isPillar(x, y) || getOccupyingUnitAt(x, y)) continue;
          if (getPointToUnitDistance(x, y, unit) <= effRange && hasLineOfSightFromUnit(unit, x, y)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'aoe_save' || skill.type === 'aoe_buff' ||
      skill.type === 'sleep_pool' || skill.type === 'color_spray_pool') {
      const effRange = getEffectiveSpellRange(unit, skill);
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (getUnitAt(x, y) && !canHarmTarget(getUnitAt(x, y))) continue;
          if (unitOccupiesTile(unit, x, y) &&
            ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(skill.aoeShape)) continue;
          if (getPointToUnitDistance(x, y, unit) <= effRange) {
            if (effRange <= 1 || skill.ignoreCover ||
              ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(skill.aoeShape) ||
              hasLineOfSightFromUnit(unit, x, y)) {
              tiles.push({ x, y });
            }
          }
        }
      }
      return tiles;
    }

    if (skill.type === 'aoe_attack') {
      for (let x = 0; x < BOARD_COLS; x++) {
        for (let y = 0; y < BOARD_ROWS; y++) {
          if (getUnitAt(x, y) && !canHarmTarget(getUnitAt(x, y))) continue;
          if (getPointToUnitDistance(x, y, unit) <= (skill.range || 1)) {
            tiles.push({ x, y });
          }
        }
      }
      return tiles;
    }

    const fireSnakeExtra = (skill.isUnarmedStrike || ['mk_martial_arts', 'mk_flurry'].includes(skill.id)) &&
      unit.statuses.some(status => status.fireSnakeReach)
      ? 2
      : 0;
    const effectiveRange = Math.max(1, getEffectiveSpellRange(unit, skill)) + fireSnakeExtra;
    const rangeAdjustedSkill = effectiveRange !== (skill.range || 0) ? { ...skill, range: effectiveRange } : skill;
    for (let x = 0; x < BOARD_COLS; x++) {
      for (let y = 0; y < BOARD_ROWS; y++) {
        const target = getUnitAt(x, y);
        if (!target || target.faction === unit.faction) continue;
        if (!canHarmTarget(target)) continue;
        if (fireSnakeExtra === 0 && !canMakeFiveFootMeleeAttack(unit, target, rangeAdjustedSkill)) continue;
        if (skill.requiresTargetProne && !hasCondition(target, 'prone')) continue;
        if (skill.targetCreatureType === 'humanoid' &&
          target.faction !== 'player' && target.creatureType !== 'humanoid') continue;
        if (skill.targetCreatureType === 'beast' && target.creatureType !== 'beast') continue;
        if (getUnitDistance(unit, target) <= effectiveRange) {
          if (effectiveRange <= 1 || skill.ignoreCover || skill.type === 'shadow_strike' || hasLineOfSightBetweenUnits(unit, target)) {
            tiles.push({ x, y });
          }
        }
      }
    }
    return tiles;
  }

  return tiles;
}

export function selectActionMode(mode, allowDuringAnimation = false) {
  if (!battleState.active || battleState.pendingRollResolution || (battleState.isAnimating && !allowDuringAnimation)) return;
  const unit = getCurrentUnit();
  if (!unit || unit.faction !== 'player') return;
  if (unit.summonType === 'beast_companion' && !['move', 'std_dodge', 'std_escape', 'std_stand'].includes(mode)) {
    showToast('PHB p.93：野獸夥伴在自己回合僅能移動與閃避，無法自行攻擊！請於遊俠回合發動《命令野獸夥伴攻擊》。');
    return;
  }
  if (mode === 'extra_attack' && !unit.extraAttackPending) return;
  if (mode === 'offhand_attack' && !canUseOffhandAttack(unit)) return;
  if (mode === 'gwm_bonus_attack' && (!unit.gwmBonusAttackAvailable || !unit.hasBonusAction)) return;
  if (mode === 'thrown_attack' && (!unit.thrownAttack || (!unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)))) return;
  if (mode === 'basic' && (!unit.basicAttack || (!unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)))) return;
  if (mode === 'spiritual_weapon_strike' && (!unit.hasBonusAction || !unit.statuses.some(s => s.id === 'spiritual_weapon'))) {
    showToast('本回合附贈動作已用盡或場上沒有靈體武器！');
    return;
  }

  /* 專注法術即刻觸發按鈕（《巫術箭》自動電擊、《灼熱金屬》再次灼燒）與《珍珠魔力石》 */
  if (mode === 'sustain:witch_bolt') {
    const conc = unit.concentratingOn;
    const wbTarget = conc?.id === 'witch_bolt'
      ? battleState.units.find(u => u.uid === conc.targetUid && !u.isDead && u.hp > 0)
      : null;
    if (!unit.hasAction || !wbTarget || getUnitDistance(unit, wbTarget) > 6 || !hasLineOfSightBetweenUnits(unit, wbTarget)) {
      showToast('無法維持《巫術箭》：主要動作不足，或目標已超出 6 格／被掩體阻擋！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    const roll = rollDiceSet(1, 12);
    const applied = applyDamageToUnit(unit, wbTarget, roll.total, '閃電', false, '《巫術箭：持續電擊》', { spellLevel: conc.spellLevel || 1, spellSchool: 'evocation', suppressResistLog: true });
    const wbNote = formatDamageModifierNote(battleState.lastDamageInfo);
    updateD20Display(
      applied,
      `${unit.name} · 巫術箭（持續電擊）`,
      `1d12(${roll.total}) 自動命中【${wbTarget.name}】`,
      `造成 ${applied} 點閃電傷害${wbNote}`,
      true,
      false
    );
    addCombatLog(
      `<span class="text-sky-300 font-bold">⚡【${unit.name}】</span>消耗主要動作（0 法術位）維持《巫術箭》，電弧自動對【${wbTarget.name}】造成 <b>${applied}</b> 點閃電傷害（1d12=${roll.total}）${wbNote}！`,
      'border-sky-400 bg-sky-950/30'
    );
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'sustain:heat_metal') {
    const conc = unit.concentratingOn;
    const hmTarget = conc?.id === 'heat_metal'
      ? battleState.units.find(u => u.uid === conc.targetUid && !u.isDead && u.hp > 0)
      : null;
    if (!unit.hasBonusAction || !hmTarget) {
      showToast('無法發動《灼熱金屬》再灼燒：附贈動作已用盡或目標已陣亡！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    unit.hasBonusAction = false;
    enforceSlowActionLimit(unit, 'bonus');
    const roll = rollDiceSet(2, 8);
    const applied = applyDamageToUnit(unit, hmTarget, roll.total, '火焰', false, '《灼熱金屬：再灼燒》', { spellLevel: conc.spellLevel || 2, spellSchool: 'transmutation', suppressResistLog: true });
    const hmNote = formatDamageModifierNote(battleState.lastDamageInfo);
    addCombatLog(
      `<span class="text-orange-300 font-bold">🔥【${unit.name}】</span>消耗附贈動作（0 法術位）再次催動《灼熱金屬》，對【${hmTarget.name}】造成 <b>${applied}</b> 點火焰傷害（2d8=${roll.rolls.join('+')}）${hmNote}！`,
      'border-orange-400 bg-orange-950/30'
    );
    (async () => {
      battleState.isAnimating = true;
      try {
        if (battleState.active && hmTarget.hp > 0 && !hmTarget.isDead) {
          await applySavingEffectOnTarget(unit, hmTarget, {
            name: '灼熱金屬（再灼燒體質豁免）',
            isSpell: true,
            spellLevel: conc.spellLevel || 2,
            spellSchool: 'transmutation',
            concentration: true,
            saveStat: 'con',
            saveDc: conc.saveDc || 13,
            diceCount: 0,
            applyStatus: {
              id: 'heat_metal',
              name: '灼熱金屬 (攻擊與屬性檢定劣勢)',
              duration: 10,
              attackDisadvantage: true,
              abilityCheckDisadvantage: true,
              heatMetalTarget: true
            }
          });
        }
      } finally {
        battleState.isAnimating = false;
        finishPlayerStep(unit);
        finishActionUndoCapture(undoDiceCount);
      }
    })();
    return;
  }

  if (mode?.startsWith('magicitem:')) {
    const uid = mode.slice('magicitem:'.length);
    const activeEntry = getActiveMagicItemActions(unit).find(a => a.item.uid === uid);
    if (!activeEntry || !activeEntry.usable) {
      showToast('此魔法裝備充能不足或本回合動作已用盡！');
      return;
    }
    if (activeEntry.item.activeAbility.kind === 'restore_slot') {
      const member = campaignState.isCampaignMode ? campaignState.party.find(m => m.id === unit.id) : null;
      const maxSlots = member?.maxSpellSlots || unit.maxSpellSlots || {};
      const missingLevels = [3, 2, 1].filter(lvl => (maxSlots[lvl] || 0) > (unit.spellSlots?.[lvl] || 0));
      if (!missingLevels.length) {
        showToast('目前沒有已消耗的 1–3 環法術位可恢復！');
        return;
      }
      const chosenLvl = missingLevels[0];
      const undoDiceCount = beginActionUndoCapture();
      unit.hasAction = false;
      activeEntry.item.charges = Math.max(0, (activeEntry.item.charges ?? 1) - 1);
      unit.spellSlots[chosenLvl] = (unit.spellSlots[chosenLvl] || 0) + 1;
      playSfx('heal');
      spawnFloatingText(unit.x, unit.y, `+1 個 ${chosenLvl} 環法術位`, 'text-indigo-300');
      addCombatLog(
        `<span class="text-indigo-300 font-bold">💎【${unit.name}】</span>啟動《珍珠魔力石》，恢復 1 個已消耗的 <b>${chosenLvl} 環</b>法術位（長休重置）！`,
        'border-indigo-400 bg-indigo-950/30'
      );
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }
  }

  playSfx('click');
  battleState.multiSelectState = null;
  battleState.lockedAoeTarget = null;
  battleState.lockedMoveTarget = null;
  battleState.endTurnConfirmArmedUid = null;
  battleState.endTurnConfirmArmedUntil = 0;

  if (mode === 'std_dodge') {
    if (!unit.hasAction) {
      showToast('本回合主要動作已用盡，無法執行標準閃避！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    unit.statuses = unit.statuses.filter(s => s.id !== 'dodging');
    unit.statuses.push({ id: 'dodging', name: '閃避姿態 (受攻劣勢)', duration: 1, incomingDisadvantage: true, dexSaveAdvantage: true });
    playSfx('click');
    spawnFloatingText(unit.x, unit.y, '閃避姿態！', 'text-amber-300');
    addCombatLog(`<span class="text-amber-300 font-bold">🛡️【${unit.name}】</span>消耗主要動作執行<b>閃避 (Dodge)</b>，持續 1 輪敵人攻擊皆承受劣勢。`, 'border-amber-400 bg-slate-900/75');
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_dash') {
    if (!unit.hasAction && !unit.hasHasteAction) {
      showToast('本回合主要動作與加速動作皆已用盡，無法執行疾走！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    const usedHaste = !unit.hasAction && unit.hasHasteAction;
    if (usedHaste) unit.hasHasteAction = false;
    else unit.hasAction = false;
    const dashBonus = getEffectiveSpeed(unit);
    unit.remainingMove += dashBonus;
    playSfx('click');
    spawnFloatingText(unit.x, unit.y, `疾走 +${dashBonus}格`, 'text-sky-300');
    addCombatLog(`<span class="text-sky-300 font-bold">💨【${unit.name}】</span>消耗${usedHaste ? '<b>[加速額外動作]</b>' : '主要動作'}執行<b>疾走 (Dash)</b>，額外獲得 <b>+${dashBonus}</b> 格移動力。`, 'border-sky-400 bg-slate-900/75');
    selectActionMode('move');
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_disengage') {
    if (!unit.hasAction && !unit.hasHasteAction) {
      showToast('本回合主要動作與加速動作皆已用盡，無法執行撤離！');
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    const usedHaste = !unit.hasAction && unit.hasHasteAction;
    if (usedHaste) unit.hasHasteAction = false;
    else unit.hasAction = false;
    unit.isDisengaged = true;
    playSfx('click');
    spawnFloatingText(unit.x, unit.y, '安全撤離', 'text-teal-300');
    addCombatLog(`<span class="text-teal-300 font-bold">🏃【${unit.name}】</span>消耗${usedHaste ? '<b>[加速額外動作]</b>' : '主要動作'}執行<b>撤離 (Disengage)</b>，本回合移動不會觸發敵人借機攻擊。`, 'border-teal-400 bg-slate-900/75');
    selectActionMode('move');
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_escape') {
    const restrained = unit.statuses.find(status => (status.restrained || status.grappled || status.rooted) && status.escapeDc);
    if (!unit.hasAction || isIncapacitated(unit) || !restrained) return;
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    enforceSlowActionLimit(unit, 'action');
    const die = rollAbilityCheckD20(unit, '力量檢定', 'str');
    const joat = unit.jackOfAllTrades ? Math.floor((unit.profBonus || 2) / 2) : 0;
    const total = die + (unit.stats?.str || 0) + joat;
    if (total >= restrained.escapeDc) {
      unit.statuses = unit.statuses.filter(status => status !== restrained);
      spawnFloatingText(unit.x, unit.y, '⛓️ 掙脫成功！', 'text-emerald-300');
      addCombatLog(`<span class="text-emerald-300 font-bold">⛓️【${unit.name}】</span>以力量檢定 ${total} 成功掙脫《${restrained.name}》（DC ${restrained.escapeDc}）。`, 'border-emerald-400 bg-slate-900/75');
    } else {
      spawnFloatingText(unit.x, unit.y, '⛓️ 掙脫失敗', 'text-rose-300');
      addCombatLog(`<span class="text-rose-300 font-bold">⛓️【${unit.name}】</span>力量檢定 ${total} 未能掙脫《${restrained.name}》（DC ${restrained.escapeDc}）。`, 'border-rose-400 bg-slate-900/75');
    }
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'std_wake_ally') {
    if (!unit.hasAction || isIncapacitated(unit)) return;
    const sleepy = getAdjacentSleepyAllies(unit);
    if (!sleepy.length) {
      showToast('周圍 1 格內沒有處於沉睡或催眠圖紋狀態的友軍。');
      return;
    }
    if (sleepy.length === 1) {
      const undoDiceCount = beginActionUndoCapture();
      unit.hasAction = false;
      enforceSlowActionLimit(unit, 'action');
      wakeSleepyAlly(unit, sleepy[0]);
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }
  }

  if (mode === 'std_stand') {
    const prone = unit.statuses.find(status => status.id === 'prone' || status.prone);
    const maxSpeed = getEffectiveSpeed(unit);
    const standCost = Math.floor(maxSpeed / 2);
    if (!prone || isIncapacitated(unit)) return;
    if (isMovementDisabled(unit) || maxSpeed <= 0 || standCost <= 0 || unit.remainingMove < standCost) {
      showToast(maxSpeed <= 0 || isMovementDisabled(unit)
        ? '目前速度為 0（或被束縛／擒抱），無法站起身！'
        : `剩餘移動力不足！站起身需消耗一半最大速度（${standCost} 格），目前剩餘 ${formatMove(unit.remainingMove)} 格。`);
      return;
    }
    const undoDiceCount = beginActionUndoCapture();
    unit.remainingMove = Math.max(0, Math.round((unit.remainingMove - standCost) * 10) / 10);
    if (['prone', 'grease_prone'].includes(prone.id)) {
      unit.statuses = unit.statuses.filter(status => status !== prone);
    } else {
      prone.prone = false;
      prone.attackDisadvantage = false;
    }
    spawnFloatingText(unit.x, unit.y, '🧍 站起身', 'text-sky-300');
    addCombatLog(`<span class="text-sky-300 font-bold">🧍【${unit.name}】</span>消耗一半最大速度（${standCost} 格移動力）站起身。`, 'border-sky-400 bg-slate-900/75');
    selectActionMode('move');
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode.startsWith('skill:')) {
    const skillId = mode.slice(6);
    const skill = unit.skills.find(s => s.id === skillId);
    if (!skill) return;
    if (skill.isReaction) {
      showToast(`《${skill.name}》只能在觸發條件發生時使用。`);
      return;
    }

    if (!canUseSkill(unit, skill)) {
      if ((skill.isSpell || skill.spellLevel || skill.isCantrip) && !skill.isKiSpell && !NO_VERBAL_SPELLS.has(skill.id) && isUnitSilenced(unit)) {
        showToast(`🔇 處於《沉默》狀態／領域內，無法施放需要言語（V）成分的法術《${skill.name}》！`);
      } else if (skill.type === 'frenzy_attack' && !unit.statuses.some(s => s.id === 'raging' || s.raging)) {
        showToast('需先發動《進入狂暴》，先可使用《狂亂追擊》！');
      } else if (skill.type === 'wolf_bite' && !unit.statuses.some(s => s.id === 'wild_wolf' || s.wolfForm)) {
        showToast('需先發動《荒野形態：恐狼》，先可使用《恐狼撲咬》！');
      } else if (skill.spellLevel && unit.leveledSpellCastThisTurn) {
        showToast('5e 規則：同一回合最多只能施放 1 個環階法術（仍可用戲法或武器攻擊）！');
      } else {
        showToast('目前動作或資源不足，無法使用此技能！');
      }
      return;
    }

    if (skill.type === 'mass_heal') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const healing = rollDiceSet(skill.diceCount || 1, skill.diceSides || 4).total + (skill.healMod || 4);
      battleState.units
        .filter(ally =>
          ally.faction === 'player' && !ally.isDead &&
          getUnitDistance(unit, ally) <= skill.range
        )
        .forEach(ally => applyHealToUnit(unit, ally, healing, skill.name));
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'action_surge') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.hasAction = true;
      playSfx('heal');
      spawnFloatingText(unit.x, unit.y, '動作如潮！+1 主要動作', 'text-amber-300');
      addCombatLog(`<span class="text-amber-300 font-bold">⚡【${unit.name}】</span>發動《${skill.name}》，立即額外獲得 1 個主要動作！`, 'border-amber-400 bg-amber-950/30');
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'self_heal') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const rolled = rollDiceSet(skill.diceCount || 1, skill.diceSides || 10);
      const mod = skill.healByLevel ? (unit.level || 3) : (skill.healMod || 3);
      applyHealToUnit(unit, unit, rolled.total + mod, skill.name);
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'preserve_life') {
      const injuredAllies = battleState.units.filter(ally =>
        ally.faction === 'player' && !ally.isDead &&
        getUnitDistance(unit, ally) <= (skill.range || 6) &&
        ally.hp < Math.floor(getEffectiveMaxHp(ally) / 2)
      );
      if (!injuredAllies.length) {
        showToast('30 呎內沒有生命值低於一半的受傷友軍！');
        return;
      }
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      let pool = 5 * (unit.level || 3);
      injuredAllies.sort((a, b) => a.hp - b.hp);
      for (const ally of injuredAllies) {
        if (pool <= 0) break;
        const halfCap = Math.floor(getEffectiveMaxHp(ally) / 2);
        const need = Math.max(0, halfCap - ally.hp);
        const healAmt = Math.min(pool, need);
        if (healAmt > 0) {
          pool -= healAmt;
          applyHealToUnit(unit, ally, healAmt, skill.name);
        }
      }
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'turn_creature_types') {
      const targetTypes = skill.targetTypes || ['fiend', 'undead'];
      const validTargets = battleState.units.filter(target =>
        target.faction !== unit.faction && !target.isDead && target.hp > 0 &&
        targetTypes.includes(target.creatureType) &&
        getUnitDistance(unit, target) <= 6
      );
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      (async () => {
        battleState.isAnimating = true;
        try {
          if (!validTargets.length) {
            addCombatLog(`<span class="text-amber-300 font-bold">✝️【${unit.name}】</span>發動《${skill.name}》，30 呎內沒有符合條件的目標。`, 'border-amber-400 bg-slate-900/75');
          } else {
            for (const target of validTargets) {
              if (!battleState.active || target.isDead || target.hp <= 0) continue;
              await applySavingEffectOnTarget(unit, target, {
                name: skill.name,
                saveStat: 'wis',
                saveDc: skill.saveDc || 13,
                diceCount: 0,
                applyStatus: {
                  id: 'turned',
                  name: '驅散逃離',
                  duration: 10,
                  frightened: true,
                  noReactions: true,
                  endsOnDamage: true
                }
              });
            }
          }
        } finally {
          battleState.isAnimating = false;
          finishPlayerStep(unit);
          finishActionUndoCapture(undoDiceCount);
        }
      })();
      return;
    }

    if (skill.type === 'command_companion') {
      let companion = battleState.units.find(u =>
        u.isSummon && u.summonType === 'beast_companion' && u.summonerUid === unit.uid && !u.isDead && u.hp > 0
      );
      if (!companion) {
        const spot = findFreeTileNear(unit.x, unit.y, 2);
        if (!spot) {
          showToast('周圍沒有空位可召喚野獸夥伴！');
          return;
        }
        companion = createBeastCompanionUnit(unit, spot.x, spot.y);
        insertSummonIntoBattle(unit, companion);
        addCombatLog(
          `<span class="text-lime-300 font-bold">🐾【${unit.name}】</span>呼喚並部署野獸夥伴【${companion.name}】於 (${spot.x + 1}, ${spot.y + 1})！`,
          'border-lime-400 bg-slate-900/75'
        );
      }
      const compTargets = computeValidTargetTiles(unit, mode);
      if (compTargets.length === 0) {
        showToast(`野獸夥伴【${companion.name}】觸及範圍內沒有敵軍！請先在夥伴回合移動至敵軍身旁。`);
        renderAllBattleUI();
        return;
      }
      battleState.selectedActionMode = mode;
      battleState.reachableTiles = [];
      battleState.validTargetTiles = compTargets;
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-paw text-lime-300"></i> <b>命令【${companion.name}】攻擊</b>：請點選夥伴觸及範圍內的高亮敵軍，立即由【${companion.name}】發動攻擊（命中/傷害含熟練加值）！`;
      renderAllBattleUI();
      return;
    }

    if (skill.type === 'font_of_magic') {
      const sp = unit.resourcePool?.current || 0;
      const maxSp = unit.resourcePool?.max || unit.level || 3;
      const slots = unit.spellSlots || {};
      const options = [];
      const createDefs = [
        { lvl: 1, spCost: 2, allowed: true },
        { lvl: 2, spCost: 3, allowed: true },
        { lvl: 3, spCost: 5, allowed: (unit.level || 3) >= 5 }
      ];
      createDefs.forEach(({ lvl, spCost, allowed }) => {
        if (!allowed || sp < spCost) return;
        options.push({
          value: { dir: 'create', lvl, spCost },
          label: `✨ 創造 ${lvl} 環法術位（耗 ${spCost} SP）`,
          tone: 'purple',
          dieValue: `+${lvl}環`,
          detail: `消耗附贈動作與 ${spCost} 點術法點（剩 ${sp - spCost}/${maxSp}），創造 1 個 ${lvl} 環法術位。`
        });
      });
      [1, 2, 3].forEach(lvl => {
        if ((slots[lvl] || 0) <= 0) return;
        const gained = Math.min(maxSp - sp, lvl);
        options.push({
          value: { dir: 'convert', lvl },
          label: `🔄 拆解 ${lvl} 環法術位（+${gained} SP · 剩 ${slots[lvl]} 格）`,
          tone: 'amber',
          dieValue: `+${gained}SP`,
          detail: `消耗附贈動作與 1 個 ${lvl} 環法術位，恢復 ${gained} 點術法點（${Math.min(maxSp, sp + lvl)}/${maxSp}）。`
        });
      });
      if (!options.length) {
        showToast('術法點不足 2 點且沒有剩餘法術位可轉化！');
        return;
      }
      (async () => {
        battleState.isAnimating = true;
        try {
          const picked = await promptInlineChoice({
            badgeText: '✨ 術士：魔力泉源',
            dieLabel: 'SP轉化',
            dieValue: `${sp}SP`,
            title: `${unit.name} · 《魔力泉源 (Font of Magic)》`,
            bodyHtml: `<span class="text-rose-200">當前術法點 <b>${sp}/${maxSp}</b> · 法術位：1環 <b>${slots[1] || 0}</b> / 2環 <b>${slots[2] || 0}</b> / 3環 <b>${slots[3] || 0}</b></span>`,
            actionsHeading: '✨ 選擇創造法術位或拆解轉化為術法點（消耗附贈動作）：',
            options,
            confirmLabel: opt => `✅ 確認執行：${opt.label}`,
            cancelLabel: '↩️ 取消／返回'
          });
          if (!picked || !battleState.active) return;
          const undoDiceCount = beginActionUndoCapture();
          if (picked.dir === 'create') {
            unit.hasBonusAction = false;
            unit.resourcePool.current -= picked.spCost;
            unit.spellSlots[picked.lvl] = (unit.spellSlots[picked.lvl] || 0) + 1;
            spawnFloatingText(unit.x, unit.y, `+1個${picked.lvl}環法術位`, 'text-rose-300');
            addCombatLog(`<span class="text-rose-300 font-bold">✨【${unit.name}】</span>發動《魔力泉源》消耗 ${picked.spCost} 術法點，創造了 1 個 ${picked.lvl} 環法術位！`, 'border-rose-400 bg-slate-900/75');
          } else {
            unit.hasBonusAction = false;
            unit.spellSlots[picked.lvl] -= 1;
            const gained = Math.min(maxSp - sp, picked.lvl);
            unit.resourcePool.current = Math.min(maxSp, sp + picked.lvl);
            spawnFloatingText(unit.x, unit.y, `+${gained} 術法點`, 'text-amber-300');
            addCombatLog(`<span class="text-amber-300 font-bold">✨【${unit.name}】</span>發動《魔力泉源》拆解 1 個 ${picked.lvl} 環法術位，恢復 ${gained} 點術法點（${unit.resourcePool.current}/${maxSp}）！`, 'border-amber-400 bg-slate-900/75');
          }
          finishPlayerStep(unit);
          finishActionUndoCapture(undoDiceCount);
        } finally {
          battleState.isAnimating = false;
          if (battleState.active) renderAllBattleUI();
        }
      })();
      return;
    }

    if (skill.type === 'tides_of_chaos') {
      const undoDiceCount = beginActionUndoCapture();
      unit.tidesOfChaosAvailable = false;
      unit.tidesOfChaosActive = true;
      unit.statuses = unit.statuses.filter(s => s.id !== 'tides_of_chaos');
      unit.statuses.push({ id: 'tides_of_chaos', name: '🌀混沌之潮 (下次檢定優勢)', duration: 99, nextAttackAdvantage: true });
      spawnFloatingText(unit.x, unit.y, '混沌之潮！', 'text-fuchsia-300');
      addCombatLog(`<span class="text-fuchsia-300 font-bold">🌀【${unit.name}】</span>發動《混沌之潮》，下一次攻擊或豁免檢定獲得優勢（下次施放 1 環以上法術將觸發狂野魔法浪湧並重置）！`, 'border-fuchsia-400 bg-fuchsia-950/25');
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'armor_of_agathys') {
      const undoDiceCount = beginActionUndoCapture();
      const slotLevel = getSpellSlotLevel(unit, skill) || 1;
      consumeSkillResources(unit, skill);
      const amount = 5 * slotLevel;
      unit.statuses = unit.statuses.filter(s => s.id !== 'agathys');
      unit.statuses.push({
        id: 'agathys',
        name: `艾嘉西斯寒冰護鎧 (${amount}反傷)`,
        duration: 99,
        tempHp: amount,
        thornsDmg: amount,
        sourceUid: unit.uid
      });
      unit.tempHp = Math.max(unit.tempHp || 0, amount);
      playSfx('heal');
      spawnFloatingText(unit.x, unit.y, `+${amount} 寒冰護鎧`, 'text-cyan-300');
      addCombatLog(`<span class="text-cyan-300 font-bold">❄️【${unit.name}】</span>以 ${slotLevel} 環施放《${skill.name}》，獲得 <b>${amount}</b> 點暫時生命值與等量近戰冷凍反傷！`, 'border-cyan-400 bg-slate-900/75');
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'false_life') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const tempHp = rollDie(4) + 4;
      unit.tempHp = Math.max(unit.tempHp || 0, tempHp);
      playSfx('heal');
      spawnFloatingText(unit.x, unit.y, `+${tempHp} 暫時 HP`, 'text-cyan-300');
      addCombatLog(`<span class="text-fuchsia-300 font-bold">💀【${unit.name}】</span>發動《${skill.name}》，獲得 <b>${tempHp}</b> 點暫時生命值！`, 'border-fuchsia-400 bg-slate-900/75');
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'fey_presence') {
      const targets = battleState.units.filter(t =>
        t.faction !== unit.faction && !t.isDead && t.hp > 0 &&
        getUnitDistance(unit, t) <= 2
      );
      (async () => {
        battleState.isAnimating = true;
        try {
          const choice = await promptInlineChoice({
            badgeText: '🧚 至高妖精：精類風采',
            dieLabel: '感豁',
            dieValue: '🧚',
            title: `${unit.name} · 《精類風采 (Fey Presence)》`,
            bodyHtml: `<span class="text-pink-200">自身 10 呎（2 格）內目前有 <b>${targets.length}</b> 名敵軍（DC ${skill.saveDc || 13} 感知豁免）</span>`,
            actionsHeading: '🧚 請選擇對範圍內敵軍施加的狀態：',
            options: [
              {
                value: 'frightened',
                label: '😱 恐懼 (Frightened)',
                tone: 'rose',
                dieValue: '😱',
                detail: '豁免失敗者陷入「恐懼」直到你下回合結束（視線內檢定承受劣勢且無法靠近你）。'
              },
              {
                value: 'charmed',
                label: '💗 魅惑 (Charmed)',
                tone: 'purple',
                dieValue: '💗',
                detail: '豁免失敗者陷入「魅惑」直到你下回合結束（無法以你為攻擊或有害效果目標）。'
              }
            ],
            defaultValue: 'frightened',
            confirmLabel: opt => `✅ 確認發動：${opt.label}`,
            cancelLabel: '↩️ 取消／返回'
          });
          if (!choice || !battleState.active) return;
          const undoDiceCount = beginActionUndoCapture();
          consumeSkillResources(unit, skill);
          const status = choice === 'charmed'
            ? { id: 'charmed', name: '精類魅惑', duration: 2, charmed: true }
            : { id: 'frightened', name: '精類恐懼', duration: 2, frightened: true };
          try {
            if (!targets.length) {
              addCombatLog(`<span class="text-pink-300 font-bold">✨【${unit.name}】</span>發動《精類風采》，10 呎內沒有敵軍。`, 'border-pink-400 bg-slate-900/75');
            } else {
              for (const t of targets) {
                if (!battleState.active || t.isDead || t.hp <= 0) continue;
                await applySavingEffectOnTarget(unit, t, {
                  name: skill.name,
                  saveStat: 'wis',
                  saveDc: skill.saveDc || 13,
                  diceCount: 0,
                  applyStatus: status
                });
              }
            }
          } finally {
            finishPlayerStep(unit);
            finishActionUndoCapture(undoDiceCount);
          }
        } finally {
          battleState.isAnimating = false;
          if (battleState.active) renderAllBattleUI();
        }
      })();
      return;
    }

    if (skill.type === 'turn_undead') {
      const undeadTargets = battleState.units.filter(target =>
        target.faction !== unit.faction && !target.isDead && target.hp > 0 &&
        target.creatureType === 'undead' &&
        getUnitDistance(unit, target) <= 6
      );
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      (async () => {
        battleState.isAnimating = true;
        try {
          if (!undeadTargets.length) {
            addCombatLog(`<span class="text-amber-300 font-bold">✝️【${unit.name}】</span>發動《${skill.name}》，但 30 呎內沒有不死生物。`, 'border-amber-400 bg-slate-900/75');
          } else {
            for (const target of undeadTargets) {
              if (!battleState.active || target.isDead || target.hp <= 0) continue;
              const res = await applySavingEffectOnTarget(unit, target, {
                name: skill.name,
                saveStat: 'wis',
                saveDc: skill.saveDc || 13,
                diceCount: 0,
                applyStatus: {
                  id: 'turned',
                  name: '驅散逃離',
                  duration: 10,
                  frightened: true,
                  noReactions: true,
                  endsOnDamage: true
                }
              });
              if (!res.saved && (unit.destroyUndeadCr || 0) >= (target.cr ?? 0.5) && target.hp > 0) {
                target.hp = 0;
                target.isDead = true;
                spawnFloatingText(target.x, target.y, '神聖摧毀！', 'text-amber-300');
                addCombatLog(
                  `<span class="text-amber-300 font-black">☀️【${unit.name}】</span>觸發 Lv.5《摧毀不死生物》，直接消滅【${target.name}】！`,
                  'border-amber-400 bg-amber-950/35'
                );
              }
            }
          }
        } finally {
          battleState.isAnimating = false;
          finishPlayerStep(unit);
          finishActionUndoCapture(undoDiceCount);
        }
      })();
      return;
    }

    if (skill.type === 'radiance_of_dawn') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      battleState.activeZones = battleState.activeZones.filter(z =>
        z.type !== 'darkness' || !z.tiles.some(pt => getPointToUnitDistance(pt.x, pt.y, unit) <= 6)
      );
      const sharedDamage = rollDiceSet(skill.diceCount || 2, skill.diceSides || 10);
      const levelDmgSkill = { ...skill, dmgMod: unit.level || 3 };
      const enemies = battleState.units.filter(target =>
        target.faction !== unit.faction && !target.isDead && target.hp > 0 &&
        getUnitDistance(unit, target) <= 6
      );
      addCombatLog(`<span class="text-amber-300 font-bold">☀️【${unit.name}】</span>發動光明領域引導神力《${skill.name}》，驅散黑暗並照耀 30 呎內所有敵軍！`, 'border-amber-400 bg-amber-950/30');
      (async () => {
        battleState.isAnimating = true;
        try {
          for (const target of enemies) {
            if (!battleState.active || target.isDead || target.hp <= 0) continue;
            await applySavingEffectOnTarget(unit, target, levelDmgSkill, 0, sharedDamage);
          }
        } finally {
          battleState.isAnimating = false;
          finishPlayerStep(unit);
          finishActionUndoCapture(undoDiceCount);
        }
      })();
      return;
    }

    if (skill.type === 'charm_animals_plants') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const validTargets = battleState.units.filter(target =>
        target.faction !== unit.faction && !target.isDead && target.hp > 0 &&
        ['beast', 'plant'].includes(target.creatureType) &&
        getUnitDistance(unit, target) <= 6
      );
      (async () => {
        battleState.isAnimating = true;
        try {
          if (!validTargets.length) {
            addCombatLog(`<span class="text-emerald-300 font-bold">🌿【${unit.name}】</span>發動《${skill.name}》，30 呎內沒有野獸或植物生物。`, 'border-emerald-400 bg-slate-900/75');
          } else {
            for (const target of validTargets) {
              if (!battleState.active || target.isDead || target.hp <= 0) continue;
              await applySavingEffectOnTarget(unit, target, {
                name: skill.name,
                saveStat: 'wis',
                saveDc: skill.saveDc || 13,
                diceCount: 0,
                applyStatus: { id: 'charmed', name: '自然魅惑', duration: 10, charmed: true, endsOnDamage: true }
              });
            }
          }
        } finally {
          battleState.isAnimating = false;
          finishPlayerStep(unit);
          finishActionUndoCapture(undoDiceCount);
        }
      })();
      return;
    }

    if (skill.type === 'moon_wild_heal') {
      const availableLevels = Object.entries(unit.spellSlots || {})
        .filter(([, count]) => count > 0)
        .map(([lvl]) => Number(lvl))
        .sort((a, b) => a - b);
      if (!availableLevels.length) {
        showToast('沒有剩餘法術位可用於戰鬥荒野自癒！');
        return;
      }
      const executeMoonHeal = (chosen) => {
        const undoDiceCount = beginActionUndoCapture();
        unit.hasBonusAction = false;
        unit.spellSlots[chosen] = Math.max(0, (unit.spellSlots[chosen] || 0) - 1);
        const healAmount = rollDiceSet(chosen, 8).total;
        applyHealToUnit(unit, unit, healAmount, `${skill.name}（${chosen}環）`);
        finishPlayerStep(unit);
        finishActionUndoCapture(undoDiceCount);
      };
      if (availableLevels.length === 1) {
        executeMoonHeal(availableLevels[0]);
        return;
      }
      (async () => {
        battleState.isAnimating = true;
        try {
          const chosen = await promptInlineChoice({
            badgeText: '🌙 月亮結社：荒野自癒',
            dieLabel: '治療',
            dieValue: '🌿',
            dieTone: 'positive',
            title: `${unit.name} · 《戰鬥荒野自癒》法術位選擇`,
            bodyHtml: `<span class="text-emerald-200">目前生命值 <b>${unit.hp}/${getEffectiveMaxHp(unit)}</b> · 消耗附贈動作與 1 個法術位，每環階恢復 <b>1d8</b> HP。</span>`,
            actionsHeading: '🌙 選擇要消耗的法術位環階：',
            options: availableLevels.map(lvl => ({
              value: lvl,
              label: `🌿 ${lvl} 環法術位（恢復 ${lvl}d8 HP · 剩 ${unit.spellSlots[lvl]} 格）`,
              tone: 'emerald',
              dieValue: `${lvl}d8`,
              detail: `消耗 1 個 ${lvl} 環法術位與附贈動作，立即擲 ${lvl}d8 恢復生命值。`
            })),
            defaultValue: availableLevels[0],
            confirmLabel: opt => `✅ 確認自癒（消耗 ${opt.value} 環 · ${opt.value}d8）`,
            cancelLabel: '↩️ 取消／返回'
          });
          if (!chosen || !availableLevels.includes(chosen) || !battleState.active) return;
          executeMoonHeal(chosen);
        } finally {
          battleState.isAnimating = false;
          if (battleState.active) renderAllBattleUI();
        }
      })();
      return;
    }

    if (skill.type === 'disengage') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.isDisengaged = true;
      playSfx('click');
      spawnFloatingText(unit.x, unit.y, '靈巧撤離', 'text-teal-300');
      addCombatLog(`<span class="text-teal-300 font-bold">🏃【${unit.name}】</span>發動《${skill.name}》，本回合移動不會觸發敵人借機攻擊！`, 'border-teal-400 bg-slate-900/75');
      selectActionMode('move', true);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'dash') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.remainingMove += unit.move;
      playSfx('click');
      spawnFloatingText(unit.x, unit.y, `疾走 +${unit.move}格`, 'text-sky-300');
      addCombatLog(`<span class="text-sky-300 font-bold">💨【${unit.name}】</span>發動《${skill.name}》，額外獲得 +${unit.move} 格移動力！`, 'border-sky-400 bg-slate-900/75');
      selectActionMode('move', true);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'monk_step') {
      const stepBonus = getEffectiveSpeed(unit);
      (async () => {
        battleState.isAnimating = true;
        try {
          const option = await promptInlineChoice({
            badgeText: '🌪️ 武僧：踏風步',
            dieLabel: '1真氣',
            dieValue: '🌪️',
            title: `${unit.name} · 《踏風步 (Step of the Wind)》`,
            bodyHtml: `<span class="text-amber-200">消耗附贈動作與 1 點真氣，選擇本回合執行<b>疾走</b>或<b>撤離</b>：</span>`,
            actionsHeading: '🌪️ 選擇踏風步效果：',
            options: [
              {
                value: 'dash',
                label: `💨 疾走 (Dash · 額外 +${stepBonus} 格移動力)`,
                tone: 'sky',
                dieValue: `+${stepBonus}格`,
                detail: `立即獲得額外 +${stepBonus} 格移動力（當前速度翻倍）。`
              },
              {
                value: 'disengage',
                label: '🏃 撤離 (Disengage · 本回合不觸發借機攻擊)',
                tone: 'emerald',
                dieValue: '撤離',
                detail: '本回合你的移動不會觸發敵人的近戰借機攻擊。'
              }
            ],
            defaultValue: 'dash',
            confirmLabel: opt => `✅ 確認發動：${opt.value === 'dash' ? '疾走' : '撤離'}`,
            cancelLabel: '↩️ 取消／返回'
          });
          if (!option || !battleState.active) return;
          const undoDiceCount = beginActionUndoCapture();
          consumeSkillResources(unit, skill);
          if (option === 'dash') unit.remainingMove += stepBonus;
          else unit.isDisengaged = true;
          playSfx('click');
          spawnFloatingText(unit.x, unit.y, option === 'dash' ? `踏風步 +${stepBonus}格` : '踏風步：撤離', 'text-orange-300');
          addCombatLog(`<span class="text-orange-300 font-bold">🌪️【${unit.name}】</span>發動《${skill.name}》，選擇${option === 'dash' ? '疾走' : '撤離'}。`, 'border-orange-400 bg-slate-900/75');
          selectActionMode('move', true);
          finishActionUndoCapture(undoDiceCount);
        } finally {
          battleState.isAnimating = false;
          if (battleState.active) renderAllBattleUI();
        }
      })();
      return;
    }

    if (skill.type === 'dodge') {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      unit.statuses = unit.statuses.filter(s => s.id !== 'dodging');
      unit.statuses.push({ id: 'dodging', name: '閃避姿態 (受攻劣勢)', duration: 1, incomingDisadvantage: true, dexSaveAdvantage: true });
      playSfx('click');
      spawnFloatingText(unit.x, unit.y, '戒備閃避！', 'text-amber-300');
      addCombatLog(`<span class="text-amber-300 font-bold">🛡️【${unit.name}】</span>發動《${skill.name}》，持續 1 輪敵人攻擊皆承受劣勢。`, 'border-amber-400 bg-slate-900/75');
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (skill.type === 'wild_shape' || (skill.type === 'buff' && skill.targetSelfOnly && skill.id === 'dr_wild_shape')) {
      if (unit.wildShapeOriginal) {
        const undoDiceCount = beginActionUndoCapture();
        const original = unit.wildShapeOriginal;
        unit.hp = original.hp;
        unit.maxHp = original.maxHp;
        unit.ac = original.ac;
        unit.move = original.move;
        unit.remainingMove = Math.min(unit.remainingMove, original.move);
        unit.stats = original.stats;
        unit.basicAttack = original.basicAttack;
        unit.creatureType = original.creatureType;
        unit.size = original.size || 'medium';
        unit.icon = original.icon;
        unit.skills = (unit.skills || []).filter(s => !s.isBeastSkill);
        unit.wildShapeOriginal = null;
        unit.wildShapeBeast = null;
        unit.relentlessUsed = false;
        unit.statuses = unit.statuses.filter(status => !['wild_wolf', 'wild_shape'].includes(status.id));
        unit.hasBonusAction = false;
        addCombatLog(`<span class="text-teal-300 font-bold">🐾【${unit.name}】</span>解除荒野形態，恢復原本德魯伊形態（中型 1 格）。`, 'border-teal-400 bg-slate-900/75');
        finishPlayerStep(unit);
        finishActionUndoCapture(undoDiceCount);
        return;
      }
      const beasts = getAvailableWildShapeBeasts(unit.level || 3, unit.subclassId);
      const defaultBeast = beasts.find(b => b.id === 'dire_wolf') || beasts[0];
      (async () => {
        battleState.isAnimating = true;
        try {
          const beastId = await promptInlineChoice({
            badgeText: '🐾 德魯伊：荒野形態變身',
            dieLabel: '變身',
            dieValue: '🐾',
            dieTone: 'positive',
            title: `${unit.name} · 選擇《荒野形態 (Wild Shape)》變身野獸`,
            bodyHtml: `<span class="text-teal-200">變身後繼承野獸 HP、AC、體型與攻擊（HP 歸零時自動恢復德魯伊形態；保留既有專注）。</span>`,
            actionsHeading: '🐾 請點選要變身的野獸形態：',
            options: beasts.map(b => {
              const szText = b.size === 'huge' ? '巨型 7 格' : b.size === 'large' ? '大型 3 格' : '中型 1 格';
              const atkDesc = b.basicAttack
                ? `${b.basicAttack.name} (${b.basicAttack.diceCount}d${b.basicAttack.diceSides}${b.basicAttack.dmgMod >= 0 ? `+${b.basicAttack.dmgMod}` : b.basicAttack.dmgMod})`
                : '';
              return {
                value: b.id,
                label: `${b.name.split(' (')[0]}（${b.crLabel} · ${szText} · HP ${b.maxHp} · AC ${b.ac}）`,
                tone: 'emerald',
                dieValue: `HP${b.maxHp}`,
                detail: `${b.name}｜${b.crLabel} · ${szText} · AC ${b.ac} · HP ${b.maxHp} · ${b.speedText}${atkDesc ? ` · 主攻：${atkDesc}` : ''}`
              };
            }),
            defaultValue: defaultBeast?.id,
            confirmLabel: opt => `✅ 確認變身：${opt.label.split('（')[0]}`,
            cancelLabel: '↩️ 取消／返回'
          });
          if (!beastId || !battleState.active) return;
          const beast = beasts.find(b => b.id === beastId);
          if (!beast) return;
          const targetSize = beast.size || 'medium';
          let nextAnchor = { x: unit.x, y: unit.y };
          let shiftedForSize = false;
          if (targetSize !== 'medium' && !canPlaceFootprint(unit.x, unit.y, targetSize, { ignoreUid: unit.uid })) {
            const freeSpot = findFreeFootprintNear(unit.x, unit.y, targetSize, 4, { ignoreUid: unit.uid });
            if (!freeSpot) {
              const sizeDesc = targetSize === 'huge' ? '巨型（7 格）' : '大型（3 格）';
              showToast(`周圍沒有足夠容納${sizeDesc}野獸的空地，請先移動至較開闊區域再變身！`);
              return;
            }
            nextAnchor = freeSpot;
            shiftedForSize = nextAnchor.x !== unit.x || nextAnchor.y !== unit.y;
          }
          const undoDiceCount = beginActionUndoCapture();
          consumeSkillResources(unit, skill);
          unit.wildShapeOriginal = {
            hp: unit.hp,
            maxHp: unit.maxHp,
            ac: unit.ac,
            move: unit.move,
            stats: { ...unit.stats },
            basicAttack: unit.basicAttack,
            creatureType: unit.creatureType,
            size: unit.size || 'medium',
            icon: unit.icon
          };
          unit.wildShapeBeast = structuredClone(beast);
          unit.relentlessUsed = false;
          unit.creatureType = 'beast';
          unit.size = targetSize;
          unit.x = nextAnchor.x;
          unit.y = nextAnchor.y;
          unit.icon = beast.icon || 'fa-paw';
          unit.maxHp = beast.maxHp;
          unit.hp = Math.min(beast.maxHp, getEffectiveMaxHp(unit));
          unit.ac = beast.ac;
          unit.move = beast.move;
          unit.remainingMove = Math.max(unit.remainingMove, beast.move);
          unit.stats = {
            ...unit.stats,
            str: beast.stats.str,
            dex: beast.stats.dex,
            con: beast.stats.con
          };
          unit.basicAttack = structuredClone(beast.basicAttack);
          unit.skills = (unit.skills || []).filter(s => !s.isBeastSkill);
          (beast.extraSkills || []).forEach(extra => {
            unit.skills.push({ ...structuredClone(extra), isBeastSkill: true });
          });
          unit.statuses = unit.statuses.filter(status => !['wild_wolf', 'wild_shape'].includes(status.id));
          unit.statuses.push({
            id: 'wild_shape',
            name: `🐾${beast.name.split(' ')[0]}形態`,
            duration: 99,
            wolfForm: Boolean(beast.packTactics),
            sourceUid: unit.uid
          });
          const sizeText = targetSize === 'huge' ? '巨型 7 格' : targetSize === 'large' ? '大型 3 格' : '中型 1 格';
          const shiftNote = shiftedForSize ? `，並自動展開至 (${nextAnchor.x + 1}, ${nextAnchor.y + 1})` : '';
          addCombatLog(
            `<span class="text-teal-300 font-bold">🐾【${unit.name}】</span>發動《荒野形態》變身為 <b>${beast.name}</b>（${beast.crLabel} · ${sizeText} · AC ${beast.ac} · HP ${beast.maxHp} · ${beast.speedText}）${shiftNote}！`,
            'border-teal-400 bg-teal-950/30'
          );
          finishPlayerStep(unit);
          finishActionUndoCapture(undoDiceCount);
        } finally {
          battleState.isAnimating = false;
          if (battleState.active) renderAllBattleUI();
        }
      })();
      return;
    }

    if (skill.type === 'buff' && skill.targetSelfOnly) {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      if (skill.applyStatus) {
        if (skill.applyStatus.id === 'raging' && unit.concentratingOn) {
          const lostSpell = unit.concentratingOn.name;
          endConcentration(unit);
          addCombatLog(
            `<span class="text-amber-400 font-bold">🔥【${unit.name}】</span>進入狂暴，自動中斷《${lostSpell}》的專注！`,
            'border-amber-500 bg-slate-900/75'
          );
        }
        unit.statuses = unit.statuses.filter(s => s.id !== skill.applyStatus.id);
        const selfBuffDuration = getExtendedSpellDuration(unit, skill.applyStatus.duration, skill.name);
        unit.statuses.push({
          ...skill.applyStatus,
          duration: selfBuffDuration,
          concentration: Boolean(skill.concentration),
          sourceUid: unit.uid
        });
        if (skill.applyStatus.tempHp) {
          unit.tempHp = Math.max(unit.tempHp || 0, skill.applyStatus.tempHp);
        }
        if (skill.applyStatus.moveBonus) {
          unit.remainingMove = Math.min(
            unit.move + skill.applyStatus.moveBonus,
            (unit.remainingMove || 0) + skill.applyStatus.moveBonus
          );
        }
        triggerArcaneWardOnCast(unit, skill);
        playSfx('heal');
        playBuffVfx(unit.x, unit.y, skill.applyStatus.id === 'raging' ? 'crimson' : 'gold');
        spawnFloatingText(unit.x, unit.y, skill.applyStatus.name, 'text-amber-300');
        const logIcon = skill.applyStatus.id === 'raging' ? '🔥' : '✨';
        addCombatLog(`<span class="text-amber-300 font-bold">${logIcon}【${unit.name}】</span>發動《${skill.name}》（${skill.applyStatus.name}，${formatStatusDuration(skill.applyStatus)}）！`, 'border-amber-400 bg-amber-950/30');
      }
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }

    if (['hail_of_thorns', 'ensnaring_strike', 'thunderous_smite', 'smite_spell'].includes(skill.type)) {
      const undoDiceCount = beginActionUndoCapture();
      consumeSkillResources(unit, skill);
      const preparedStatus = ['thunderous_smite', 'smite_spell'].includes(skill.type)
        ? skill.applyStatus
        : {
            id: `${skill.type}_ready`,
            name: `${skill.name}（待觸發）`,
            duration: 99,
            preparedSkillId: skill.id,
            saveStat: skill.saveStat,
            saveDc: skill.saveDc,
            aoeShape: skill.aoeShape,
            diceCount: skill.diceCount,
            diceSides: skill.diceSides,
            dmgType: skill.dmgType,
            halfOnSave: skill.halfOnSave,
            applyStatus: skill.applyStatus
          };
      unit.statuses = unit.statuses.filter(status => status.id !== preparedStatus.id);
      unit.statuses.push({ ...preparedStatus, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
      spawnFloatingText(unit.x, unit.y, preparedStatus.name, 'text-amber-300');
      addCombatLog(
        `<span class="text-amber-300 font-bold">✨【${unit.name}】</span>準備《${skill.name}》；效果將於下次符合條件的武器命中時觸發。`,
        'border-amber-400 bg-amber-950/25'
      );
      finishPlayerStep(unit);
      finishActionUndoCapture(undoDiceCount);
      return;
    }
  }

  if (mode === 'basic' && !unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) {
    showToast('本回合主要動作、額外攻擊與加速動作皆已用盡！');
    return;
  }
  if (mode === 'thrown_attack' && !unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) {
    showToast('本回合主要動作、額外攻擊與加速動作皆已用盡！');
    return;
  }
  if (mode === 'monk_unarmed' && !unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) {
    showToast('本回合主要動作、額外攻擊與加速動作皆已用盡！');
    return;
  }

  battleState.selectedActionMode = mode;
  if (mode === 'move') {
    battleState.reachableTiles = computeReachableTiles(unit, unit.remainingMove);
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-shoe-prints"></i> <b>${unit.name}</b>：點擊藍色高亮格子移動（剩餘 <b>${formatMove(unit.remainingMove)}</b> 格），懸停可預覽路徑與借機警告`;
  } else {
    battleState.reachableTiles = [];
    let validTiles = computeValidTargetTiles(unit, mode);
    const skillObj = mode.startsWith('skill:') ? unit.skills.find(s => `skill:${s.id}` === mode) : null;
    if (skillObj && hasCondition(unit, 'blinded') && isSightTargetSpell(skillObj)) {
      validTiles = validTiles.filter(pt => {
        const occ = getUnitAt(pt.x, pt.y);
        return occ ? getUnitDistance(unit, occ) <= 1 : getPointToUnitDistance(pt.x, pt.y, unit) <= 1;
      });
    }
    battleState.validTargetTiles = validTiles;
    const consumableObj = mode.startsWith('consumable:')
      ? CONSUMABLES[mode.slice('consumable:'.length)]
      : null;
    const magicItemObj = mode.startsWith('magicitem:')
      ? getActiveMagicItemActions(unit).find(a => a.mode === mode)?.item
      : null;
    const sustainObj = mode.startsWith('sustain:')
      ? getSustainableSpellActions(unit).find(a => a.mode === mode)
      : null;
    const label = mode === 'std_wake_ally'
      ? '👋 搖醒沉睡／催眠隊友（主要動作）'
      : mode === 'spiritual_weapon_strike'
        ? '靈體武器揮擊（附贈動作）'
        : mode === 'gwm_bonus_attack'
          ? `巨武器大師附贈追擊：${unit.basicAttack?.name || '近戰攻擊'}`
          : mode === 'monk_unarmed'
            ? (unit.extraAttackPending > 0 && !unit.hasAction
              ? '👊 武術徒手打擊（額外攻擊）'
              : unit.hasAction
                ? '👊 武術徒手打擊（主要動作）'
                : '👊 武術徒手打擊 [加速動作]')
            : mode === 'basic'
              ? (unit.extraAttackPending > 0 && !unit.hasAction
                ? `⚔️ ${unit.basicAttack.name}（額外攻擊）`
                : unit.hasAction ? unit.basicAttack.name : `${unit.basicAttack.name} [加速額外動作]`)
              : mode === 'thrown_attack'
                ? (unit.extraAttackPending > 0 && !unit.hasAction
                  ? `🎯 ${unit.thrownAttack.name}（額外攻擊）`
                  : unit.hasAction ? unit.thrownAttack.name : `${unit.thrownAttack.name} [加速額外動作]`)
                : mode === 'offhand_attack'
                ? `副手：${unit.offhandAttack.name}`
                : mode === 'extra_attack'
                  ? `額外攻擊：${unit.basicAttack.name}`
                  : (sustainObj?.label || magicItemObj?.activeAbility?.name || skillObj?.name || consumableObj?.name || '技能');
    const shape = skillObj?.aoeShape || consumableObj?.aoeShape || magicItemObj?.activeAbility?.aoeShape ||
      (mode === 'sustain:call_lightning' || mode === 'sustain:move_moonbeam' ? 'radius5' : null);
    const shapeTag = shape ? `（${getAoeShapeLabel(shape)}）` : '';
    if (battleState.validTargetTiles.length === 0) {
      if (skillObj && hasCondition(unit, 'blinded') && isSightTargetSpell(skillObj)) {
        showToast(`👁️ 目盲狀態無法指定距離超過 1 格且需要視覺目標的法術《${skillObj.name}》！`);
      } else {
        showToast(`【${label}】目前射程與視線內沒有合法目標！`);
      }
    }
    const isAoeMode = Boolean(
      shape ||
      (skillObj && ['aoe_save', 'aoe_buff', 'aoe_attack', 'sleep_pool', 'color_spray_pool'].includes(skillObj.type))
    );
    const isSelfCenteredSingleTileAoe = Boolean(
      isAoeMode &&
      battleState.validTargetTiles.length === 1 &&
      battleState.validTargetTiles[0].x === unit.x &&
      battleState.validTargetTiles[0].y === unit.y
    );
    if (isSelfCenteredSingleTileAoe) {
      battleState.lockedAoeTarget = { x: unit.x, y: unit.y, mode };
    }
    const rotateTip = isRotatableAoeShape(shape) ? '，按 R 或按鈕旋轉方向' : '';
    const activeWeaponAtk = mode === 'basic' || mode === 'extra_attack'
      ? unit.basicAttack
      : mode === 'thrown_attack'
        ? unit.thrownAttack
        : mode === 'offhand_attack'
          ? unit.offhandAttack
          : null;
    const splitRangeHint = activeWeaponAtk &&
      (activeWeaponAtk.isRangedWeapon || activeWeaponAtk.isThrownAttack || activeWeaponAtk.thrown) &&
      activeWeaponAtk.normalRangeTiles &&
      activeWeaponAtk.maxRangeTiles &&
      activeWeaponAtk.maxRangeTiles > activeWeaponAtk.normalRangeTiles &&
      !(activeWeaponAtk.isRangedWeapon && !activeWeaponAtk.isThrownAttack && hasSharpshooterFeat(unit))
      ? `（<span class="text-rose-300">紅格 ≤${activeWeaponAtk.normalRangeTiles} 格正常</span> · <span class="text-amber-300">橘黃格 ${activeWeaponAtk.normalRangeTiles + 1}–${activeWeaponAtk.maxRangeTiles} 格超距劣勢</span>）`
      : '';
    document.getElementById('board-hint').innerHTML = isSelfCenteredSingleTileAoe
      ? `<i class="fa-solid fa-crosshairs text-amber-300"></i> <b>${label}</b>${shapeTag}：已鎖定自身範圍預覽，請於頂部結算區按「✅ 確認施放」或「↩️ 取消／重選」`
      : isAoeMode
        ? `<i class="fa-solid fa-crosshairs text-rose-400"></i> <b>${label}</b>${shapeTag}：點擊高亮格鎖定並預覽範圍${rotateTip}，再於頂部結算區確認施放`
        : `<i class="fa-solid fa-crosshairs text-rose-400"></i> <b>${label}</b>${splitRangeHint}：點擊高亮目標施放`;
  }
  renderAllBattleUI();
}

export function undoPlayerMove() {
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  const unit = getCurrentUnit();
  const snapshot = battleState.undoHistory.at(-1);
  if (!unit || unit.faction !== 'player' || !snapshot) return;
  if (snapshot.diceRollCount !== getDiceRollCount()) {
    battleState.undoHistory = [];
    renderAllBattleUI();
    return;
  }

  playSfx('click');
  battleState.undoHistory.pop();
  battleState.units = structuredClone(snapshot.units);
  battleState.pillars = structuredClone(snapshot.pillars);
  battleState.activeZones = structuredClone(snapshot.activeZones);
  battleState.active = snapshot.active;
  battleState.round = snapshot.round;
  battleState.turnIndex = snapshot.turnIndex;
  battleState.selectedActionMode = snapshot.selectedActionMode;
  battleState.aoeRotationIndex = snapshot.aoeRotationIndex || 0;
  battleState.lockedAoeTarget = null;
  battleState.lockedMoveTarget = null;
  battleState.endTurnConfirmArmedUid = null;
  battleState.endTurnConfirmArmedUntil = 0;
  battleState.reachableTiles = structuredClone(snapshot.reachableTiles);
  battleState.validTargetTiles = structuredClone(snapshot.validTargetTiles);
  battleState.multiSelectState = structuredClone(snapshot.multiSelectState);
  battleState.hoverTile = structuredClone(snapshot.hoverTile);
  battleState.moveAnchorPos = structuredClone(snapshot.moveAnchorPos);
  battleState.moveAnchorMove = snapshot.moveAnchorMove;
  battleState.isAnimating = false;
  campaignState.pendingReward = structuredClone(snapshot.pendingReward);
  battleState.lastUndoDiceRollCount = getDiceRollCount();

  const boardHint = document.getElementById('board-hint');
  if (boardHint) boardHint.innerHTML = snapshot.boardHintHtml;

  const log = document.getElementById('combat-log-list');
  while (log && log.children.length > snapshot.combatLogCount) {
    log.lastElementChild?.remove();
  }
  if (log) {
    log.scrollTop = log.scrollHeight;
  }
  renderAllBattleUI();
  showToast('已還原上一個未擲骰行動；動作與資源已恢復。');
}

export function consumeSkillResources(unit, skill, { deferSuperiority = false } = {}) {
  if (!unit || !skill) return;
  const isSpell = skill.isSpell || skill.isCantrip || skill.spellLevel > 0 || skill.slotLevel > 0;
  const makesAnAttackRoll = [
    'attack', 'attack_save', 'multi_attack', 'twinned_attack'
  ].includes(skill.type);
  if (isSpell && !makesAnAttackRoll && endInvisibility(unit)) {
    addCombatLog(
      `<span class="text-violet-300 font-bold">👁️【${unit.name}】</span>施放法術時現身，《隱形術》對自身的效果結束。`,
      'border-violet-400 bg-violet-950/25'
    );
  }
  const quickenedCast = isQuickenedSpellCast(unit, skill);
  unit._carefulProtectedRemaining = 0;
  unit._carefulProtectedMax = 0;
  unit._carefulProtectedUids = null;
  unit._heightenedTargetUid = null;
  unit._empoweredUsedThisCast = false;
  unit._empoweredRerollsRemaining = 0;
  unit._extendedLoggedForCast = false;
  const usedActiveMetamagic = isSpell && !skill.isKiSpell && unit.classId === 'sorcerer' && unit.activeMetamagic
    ? unit.activeMetamagic
    : null;
  if (usedActiveMetamagic && unit.resourcePool) {
    const metaLabel = SORCERER_METAMAGICS.find(m => m.metamagicId === usedActiveMetamagic)?.name || usedActiveMetamagic;
    if (!isMetamagicApplicableToSkill(usedActiveMetamagic, skill)) {
      unit.lastCastMetamagic = null;
      showToast(`超魔【${metaLabel.replace(/^超魔：/, '')}】不適用於《${skill.name}》，未消耗術法點（已保留待發）。`);
    } else {
      const spCost = getMetamagicSpCost(usedActiveMetamagic, skill);
      if (unit.resourcePool.current >= spCost) {
        unit.resourcePool.current -= spCost;
        unit.lastCastMetamagic = usedActiveMetamagic;
        if (usedActiveMetamagic === 'careful') {
          const maxProtect = Math.max(1, unit.stats?.cha || 1);
          unit._carefulProtectedRemaining = maxProtect;
          unit._carefulProtectedMax = maxProtect;
        } else if (usedActiveMetamagic === 'empowered') {
          unit._empoweredRerollsRemaining = Math.max(1, unit.stats?.cha || 1);
        }
        addCombatLog(
          `<span class="text-rose-300 font-bold">✨【${unit.name}】</span>消耗 ${spCost} 術法點發動《${metaLabel}》增幅《${skill.name}》！`,
          'border-rose-400 bg-rose-950/25'
        );
      } else {
        unit.lastCastMetamagic = null;
        showToast(`術法點不足（《${metaLabel.replace(/^超魔：/, '')}》需要 ${spCost} SP），本次以一般法術施放。`);
      }
      unit.activeMetamagic = null;
    }
  } else {
    unit.lastCastMetamagic = null;
  }
  if (skill.isReaction) {
    unit.hasReaction = false;
  } else if (!skill.isFreeAction) {
    if (skill.requiresActionAndBonusAction) {
      unit.hasAction = false;
      unit.hasBonusAction = false;
    } else if (skill.isBonusAction || quickenedCast) {
      unit.hasBonusAction = false;
      enforceSlowActionLimit(unit, 'bonus');
    } else {
      unit.hasAction = false;
      enforceSlowActionLimit(unit, 'action');
    }
  }
  if (skill.costType === 'encounter') {
    skill.usedInEncounter = true;
  }
  if (skill.costType === 'channel_divinity') {
    unit.channelDivinityRemaining = Math.max(0, (unit.channelDivinityRemaining || 0) - 1);
  }
  if (skill.costType === 'superiority' && unit.resourcePool && !deferSuperiority) {
    unit.resourcePool.current = Math.max(0, unit.resourcePool.current - (skill.diceCost || 1));
  }
  if (skill.costType === 'pool' && unit.resourcePool) {
    unit.resourcePool.current = Math.max(0, unit.resourcePool.current - (skill.poolCost || 1));
  }
  if ((skill.spellLevel || skill.slotLevel) && unit.spellSlots) {
    const slotLevel = skill._overrideSlotLevel || getSpellSlotLevel(unit, skill);
    unit.spellSlots[slotLevel] = Math.max(0, (unit.spellSlots[slotLevel] || 0) - 1);
  }
  if (skill.spellLevel && !skill.isReaction) {
    unit.leveledSpellCastThisTurn = true;
  }
  if (skill.isSpell && (skill.isBonusAction || quickenedCast)) unit.bonusActionSpellCastThisTurn = true;
  if (skill.concentration) {
    endConcentration(unit);
    unit.concentratingOn = {
      id: skill.id,
      name: skill.name,
      spellLevel: skill._overrideSlotLevel || skill.slotLevel || skill.spellLevel || 1,
      saveDc: skill.saveDc || 13,
      atkMod: skill.atkMod || 5,
      diceCount: skill.diceCount || skill.dice?.count || 0,
      diceSides: skill.diceSides || skill.dice?.sides || 6,
      dmgType: skill.dmgType || skill.dice?.dmgType || '物理',
      targetUid: null,
      needsTransfer: false
    };
  }
  if (!skill.isReaction) {
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
  }
  maybeTriggerWildMagicSurge(unit, skill);
}

function endInvisibility(unit) {
  const invisibleStatuses = unit.statuses.filter(status => status.id === 'invisibility');
  if (!invisibleStatuses.length) return false;

  unit.statuses = unit.statuses.filter(status => status.id !== 'invisibility');
  if (invisibleStatuses.some(status =>
    status.sourceUid === unit.uid && status.concentration &&
    unit.concentratingOn?.name === status.name
  )) {
    unit.concentratingOn = null;
  }
  return true;
}

export function finishPlayerStep(unit) {
  if (!battleState.active || !unit) return;
  unit.lastCastMetamagic = null;
  unit._carefulProtectedRemaining = 0;
  unit._carefulProtectedMax = 0;
  unit._carefulProtectedUids = null;
  unit._heightenedTargetUid = null;
  unit._empoweredUsedThisCast = false;
  unit._empoweredRerollsRemaining = 0;
  unit._extendedLoggedForCast = false;
  if (checkBattleOutcome()) return;
  if (unit.hp <= 0 || unit.isDead) {
    const advanceDownedUnit = () => {
      if (battleState.active && getCurrentUnit()?.uid === unit.uid) endCurrentUnitTurn();
    };
    if (battleState.isAnimating) setTimeout(advanceDownedUnit, 0);
    else advanceDownedUnit();
    return;
  }
  battleState.multiSelectState = null;
  battleState.lockedAoeTarget = null;
  battleState.lockedMoveTarget = null;
  battleState.endTurnConfirmArmedUid = null;
  battleState.endTurnConfirmArmedUntil = 0;

  /* 戰鬥大師《機動打擊》命中後直接引導選擇可反應移動之盟友 */
  if (unit._pendingManeuverAllyContext) {
    const ctx = unit._pendingManeuverAllyContext;
    unit._pendingManeuverAllyContext = null;
    const allies = getManeuveringAllies(unit);
    if (allies.length > 0) {
      battleState.selectedActionMode = `skill:${ctx.skillId}`;
      battleState.multiSelectState = {
        skillId: ctx.skillId,
        phase: 'ally',
        targetUid: ctx.targetUid,
        targetName: ctx.targetName
      };
      battleState.reachableTiles = [];
      battleState.validTargetTiles = allies.map(a => ({ x: a.x, y: a.y }));
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-person-walking-arrow-right text-amber-300"></i> <b>機動打擊</b>：請點選一名可反應的盟友，讓其移動最多半速且不觸發【${ctx.targetName}】借機攻擊！`;
      renderAllBattleUI();
      return;
    }
  }

  const usableBonusSkills = (unit.skills || []).filter(sk => sk.isBonusAction && canUseSkill(unit, sk));
  const usableFreeSkills = (unit.skills || []).filter(sk => sk.isFreeAction && canUseSkill(unit, sk));
  const usableMainSkills = unit.hasAction ? (unit.skills || []).filter(sk => !sk.isBonusAction && !sk.isFreeAction && canUseSkill(unit, sk)) : [];
  const canStillMove = unit.remainingMove >= 1 && !isMovementDisabled(unit);
  if (unit.summonType === 'beast_companion') {
    if (canStillMove) {
      selectActionMode('move', true);
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-paw text-lime-300"></i> <b>${unit.name}</b>：剩餘 <b>${formatMove(unit.remainingMove)}</b> 格可移動，或執行閃避／手動結束本回合`;
    } else {
      battleState.selectedActionMode = null;
      battleState.reachableTiles = [];
      battleState.validTargetTiles = [];
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i> <b>${unit.name}</b> 行動已完成，請手動點擊「結束本回合」。`;
      renderAllBattleUI();
    }
    return;
  }
  const isInstantSelfSkill = (sk) => sk.targetSelfOnly || ['action_surge', 'self_heal', 'disengage', 'dash', 'monk_step', 'dodge', 'wild_shape', 'moon_wild_heal', 'preserve_life', 'turn_undead', 'turn_creature_types', 'radiance_of_dawn', 'charm_animals_plants', 'font_of_magic', 'tides_of_chaos', 'armor_of_agathys', 'false_life', 'fey_presence', 'smite_spell'].includes(sk.type);

  const targetedCandidates = [];
  if (unit.hasAction || unit.hasHasteAction) {
    if (unit.hasAction) {
      usableMainSkills.forEach(sk => {
        if (!isInstantSelfSkill(sk)) targetedCandidates.push({ mode: `skill:${sk.id}`, name: sk.name });
      });
    }
    if (unit.basicAttack) {
      targetedCandidates.push({ mode: 'basic', name: unit.hasAction ? unit.basicAttack.name : `${unit.basicAttack.name} [加速額外動作]` });
    }
  }
  if (unit.gwmBonusAttackAvailable && unit.hasBonusAction && unit.basicAttack) {
    targetedCandidates.push({ mode: 'gwm_bonus_attack', name: `巨武器大師追擊：${unit.basicAttack.name}` });
  }
  if (canUseOffhandAttack(unit)) {
    targetedCandidates.push({ mode: 'offhand_attack', name: `副手：${unit.offhandAttack.name}` });
  }
  getSustainableSpellActions(unit).filter(a => a.usable).forEach(act => {
    if (!['sustain:witch_bolt', 'sustain:heat_metal'].includes(act.mode)) {
      targetedCandidates.push({ mode: act.mode, name: act.label });
    }
  });
  usableBonusSkills.forEach(sk => {
    if (!isInstantSelfSkill(sk)) targetedCandidates.push({ mode: `skill:${sk.id}`, name: sk.name });
  });
  usableFreeSkills.forEach(sk => {
    if (!isInstantSelfSkill(sk)) targetedCandidates.push({ mode: `skill:${sk.id}`, name: sk.name });
  });

  for (const cand of targetedCandidates) {
    const targets = computeValidTargetTiles(unit, cand.mode);
    if (targets.length > 0) {
      battleState.selectedActionMode = cand.mode;
      battleState.reachableTiles = [];
      battleState.validTargetTiles = targets;
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-bolt text-amber-300"></i> 自動切換至可用行動 <b>${cand.name}</b>：點擊高亮目標施放，或切換移動／結束回合`;
      renderAllBattleUI();
      return;
    }
  }

  syncAttacksRemaining(unit);
  if (unit.extraAttackPending > 0) {
    const extraTargets = computeValidTargetTiles(unit, 'extra_attack');
    if (extraTargets.length > 0) {
      battleState.selectedActionMode = 'extra_attack';
      battleState.reachableTiles = [];
      battleState.validTargetTiles = extraTargets;
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-swords text-amber-300"></i> <b>${unit.name}</b> 尚有 <b>${unit.extraAttackPending}</b> 次額外攻擊（第 2 擊）：請選擇高亮敵人目標，或先移動／投擲／略過。`;
      renderAllBattleUI();
      return;
    }
    const thrownExtraTargets = unit.thrownAttack ? computeValidTargetTiles(unit, 'thrown_attack') : [];
    if (thrownExtraTargets.length > 0) {
      battleState.selectedActionMode = 'thrown_attack';
      battleState.reachableTiles = [];
      battleState.validTargetTiles = thrownExtraTargets;
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-bullseye text-amber-300"></i> <b>${unit.name}</b> 尚有 <b>${unit.extraAttackPending}</b> 次額外攻擊：近戰無目標，可切換移動靠近或直接投擲武器！`;
      renderAllBattleUI();
      return;
    }
    if (canStillMove) {
      selectActionMode('move', true);
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-shoe-prints text-amber-300"></i> <b>${unit.name}</b> 尚有 <b>${unit.extraAttackPending}</b> 次額外攻擊！可先移動（剩 ${formatMove(unit.remainingMove)} 格）靠近下一個敵人再發動第 2 次攻擊`;
      return;
    }
  }

  const instantSelfCandidates = [
    ...(unit.hasAction ? usableMainSkills.filter(isInstantSelfSkill) : []),
    ...usableBonusSkills.filter(isInstantSelfSkill),
    ...usableFreeSkills.filter(isInstantSelfSkill)
  ];
  if (instantSelfCandidates.length > 0) {
    const nextSelf = instantSelfCandidates[0];
    if (canStillMove) {
      selectActionMode('move', true);
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-sparkles text-amber-300"></i> 剩餘 <b>${formatMove(unit.remainingMove)}</b> 格可移動，或點擊下方可用技能 <b>${nextSelf.name}</b>`;
    } else {
      battleState.selectedActionMode = null;
      battleState.reachableTiles = [];
      battleState.validTargetTiles = [];
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-sparkles text-amber-300"></i> 尚可點擊發動 <b>${nextSelf.name}</b>，或按「結束本回合」`;
      renderAllBattleUI();
    }
    return;
  }

  if (canStillMove) {
    selectActionMode('move', true);
    return;
  }

  if (hasUndoableAction()) {
    battleState.selectedActionMode = null;
    battleState.reachableTiles = [];
    battleState.validTargetTiles = [];
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-rotate-left text-sky-300"></i> <b>${unit.name}</b> 本回合可悔棋還原未擲骰行動，或按「結束本回合」繼續。`;
    renderAllBattleUI();
    return;
  }

  battleState.selectedActionMode = null;
  battleState.reachableTiles = [];
  battleState.validTargetTiles = [];
  if (unit.hasAction || unit.hasHasteAction) {
    const actionName = unit.hasAction ? '主要動作' : '加速額外動作';
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-bolt text-amber-300"></i> <b>${unit.name}</b> 尚有 <b>${actionName}</b> 可用（如閃避／疾走／撤離），或手動點擊「結束本回合」。`;
  } else {
    document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i> <b>${unit.name}</b> 本回合主要行動已完成，請手動點擊「結束本回合」進入下一位行動者。`;
  }
  renderAllBattleUI();
}

export function normalizeDamageType(dmgType = '物理') {
  if (dmgType === '死靈') return '暗蝕';
  if (dmgType === '酸蝕') return '強酸';
  return dmgType || '物理';
}

export function formatDamageModifierNote(dmgInfo) {
  if (!dmgInfo) return '';
  if (dmgInfo.immune && dmgInfo.rawDmg > 0) {
    return `（免疫：原傷 ${dmgInfo.rawDmg} → 0）`;
  }
  if (dmgInfo.vulnerable && dmgInfo.resisted && dmgInfo.rawDmg > 0) {
    return `（易傷×2＋抗性÷2：原傷 ${dmgInfo.rawDmg} → ${dmgInfo.finalDmg}）`;
  }
  if (dmgInfo.vulnerable && dmgInfo.rawDmg > 0) {
    return `（易傷加倍：原傷 ${dmgInfo.beforeVuln ?? dmgInfo.rawDmg} → ${dmgInfo.finalDmg}）`;
  }
  if (dmgInfo.resisted && dmgInfo.beforeResist > 0) {
    return `（抗性減半：原傷 ${dmgInfo.beforeResist} → ${dmgInfo.finalDmg}）`;
  }
  return '';
}

export function applyDamageToUnit(attacker, target, rawDmg, dmgType = '物理', isCrit = false, sourceLabel = '', spellMeta = {}) {
  battleState.lastDamageInfo = null;
  if (!target || target.isDead) return 0;
  if (isUnitEthereal(target) && attacker?.uid !== target.uid) {
    addCombatLog(
      `<span class="text-cyan-300 font-bold">🌌【${target.name}】</span>正處於以太位面，完全免疫主物質位面的 ${sourceLabel || '傷害'}！`,
      'border-cyan-400 bg-slate-900/70'
    );
    return 0;
  }
  if (attacker?.faction !== target.faction &&
    sourceLabel.includes('魔法飛彈') &&
    (target.magicMissileImmune || target.equipmentBonuses?.magicMissileImmune ||
      target.statuses?.some(status => status.id === 'shield' || status.id === 'shield_spell' || status.magicMissileImmune) ||
      (target.faction === 'player' && triggerShieldReaction(target, '被魔法飛彈指定')))) {
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️《護盾術／魔導胸針／虛靈盾牌》</span>使《魔法飛彈》對【${target.name}】無效。`,
      'border-sky-400 bg-slate-900/75'
    );
    return 0;
  }
  const targetWasAlive = target.hp > 0;
  const initialDmg = Math.max(0, Math.floor(rawDmg));
  let finalDmg = initialDmg;

  if (finalDmg > 0) {
    target.attackedOrDamagedThisTurn = true;
    if (target.equipmentBonuses?.displacement) {
      target.displacementDisabledUntilTurn = true;
    }
  }
  if (finalDmg > 0 && attacker?.statuses?.some(status => status.endsOnDealDamage)) {
    const expiredOnDeal = attacker.statuses.filter(status => status.endsOnDealDamage);
    attacker.statuses = attacker.statuses.filter(status => !status.endsOnDealDamage);
    expiredOnDeal.forEach(status => {
      addCombatLog(
        `<span class="text-slate-400">✨【${attacker.name}】造成傷害，《${status.name}》隨之消散。</span>`,
        'border-slate-700 bg-slate-900/60'
      );
    });
  }

  const physTypes = ['揮砍', '穿刺', '鈍擊', '物理'];
  const elemTypes = ['強酸', '酸蝕', '冷凍', '火焰', '閃電', '雷鳴'];
  const normalizedDmgType = normalizeDamageType(dmgType);
  const statuses = Array.isArray(target.statuses) ? target.statuses : [];
  const isPetrified = hasCondition(target, 'petrified');
  const immList = [
    ...(target.damageImmunities || []),
    ...(target.equipmentBonuses?.damageImmunities || [])
  ].map(normalizeDamageType);
  const isImmune = Boolean(
    (isPetrified && normalizedDmgType === '毒素') ||
    (normalizedDmgType === '火焰' && (target.fireImmune || target.equipmentBonuses?.fireImmune)) ||
    (normalizedDmgType === '毒素' && (target.poisonImmune || target.equipmentBonuses?.poisonImmune)) ||
    immList.includes(normalizedDmgType)
  );
  if (isImmune) {
    finalDmg = 0;
  }

  /* PHB p.197 結算順序：免疫 → 固定減傷（重甲大師 -3） → 易傷（×2） → 抗性（向下取整 ÷2，同源抗性不疊加） */
  if (!isImmune && target.heavyArmorMaster && target.wearsHeavyArmor && physTypes.includes(normalizedDmgType) && finalDmg > 0) {
    finalDmg = Math.max(0, finalDmg - 3);
  }

  const vulnList = (target.damageVulnerabilities || []).map(normalizeDamageType);
  const hasVulnerability = !isImmune && (
    statuses.some(status => status.allVulnerable) ||
    (normalizedDmgType === '穿刺' && statuses.some(status => status.piercingVulnerable)) ||
    vulnList.includes(normalizedDmgType)
  );
  const beforeVuln = finalDmg;
  if (hasVulnerability) {
    finalDmg = finalDmg * 2;
  }

  const statusResList = statuses.flatMap(status => [
    ...(Array.isArray(status.damageResistances) ? status.damageResistances : []),
    ...(status.resistElement ? [status.resistElement] : [])
  ]);
  const resList = [
    ...(target.damageResistances || []),
    ...(target.equipmentBonuses?.damageResistances || []),
    ...statusResList
  ].map(normalizeDamageType);

  const resistSources = [];
  if (isPetrified) resistSources.push('石化全抗性');
  const allResistStatus = statuses.find(status => status.allResist);
  if (allResistStatus) resistSources.push(allResistStatus.name || '全傷害抗性');
  if (target.subclassId === 'totem_warrior' &&
    target.totemSpirit === 'bear' &&
    statuses.some(status => status.id === 'raging' || status.raging) &&
    normalizedDmgType !== '心靈') {
    resistSources.push('熊圖騰狂暴全抗性');
  }
  if (physTypes.includes(normalizedDmgType)) {
    const physResistStatus = statuses.find(status => status.physResist);
    if (physResistStatus) resistSources.push(physResistStatus.name || '物理抗性');
    else if (target.physResist) resistSources.push('物理抗性');
  }
  if ((spellMeta?.isRangedWeapon || spellMeta?.isThrownAttack) && target.equipmentBonuses?.rangedWeaponResist) {
    resistSources.push('引箭盾牌遠程抗性');
  }
  if (elemTypes.includes(normalizedDmgType)) {
    const elemResistStatus = statuses.find(status => status.elementResist);
    if (elemResistStatus) resistSources.push(elemResistStatus.name || '元素抗性');
  }
  if (normalizedDmgType === '火焰' && (target.fireResist || target.equipmentBonuses?.fireResist)) {
    resistSources.push('火焰抗性');
  }
  if (normalizedDmgType === '冷凍' && (target.coldResist || target.equipmentBonuses?.coldResist)) {
    resistSources.push('冷凍抗性');
  }
  if (normalizedDmgType === '閃電' && (target.lightningResist || target.equipmentBonuses?.lightningResist)) {
    resistSources.push('閃電抗性');
  }
  if (normalizedDmgType === '強酸' && (target.acidResist || target.equipmentBonuses?.acidResist)) {
    resistSources.push('強酸抗性');
  }
  if (normalizedDmgType === '毒素' && (target.poisonResist || target.equipmentBonuses?.poisonResist || statuses.some(status => status.poisonResist))) {
    resistSources.push('毒素抗性');
  }
  if (normalizedDmgType === '暗蝕' && statuses.some(status => status.necroticResist)) {
    resistSources.push('暗蝕抗性');
  }
  if (target.dragonElement && normalizeDamageType(target.dragonElement) === normalizedDmgType) {
    resistSources.push(`龍脈${normalizedDmgType}抗性`);
  }
  if (resList.includes(normalizedDmgType)) {
    resistSources.push(`${normalizedDmgType}抗性`);
  }

  const hasResistance = !isImmune && resistSources.length > 0;
  const beforeResist = finalDmg;
  if (hasResistance) {
    finalDmg = Math.floor(finalDmg / 2);
  }
  const resisted = Boolean(hasResistance && beforeResist > 0);
  const immuneTriggered = Boolean(isImmune && initialDmg > 0);
  const vulnerableTriggered = Boolean(hasVulnerability && beforeVuln > 0);
  const resistLabel = resistSources[0] || `${normalizedDmgType}抗性`;
  const primaryDamageInfo = {
    targetUid: target.uid,
    rawDmg: initialDmg,
    beforeVuln,
    beforeResist,
    finalDmg,
    dmgType: normalizedDmgType,
    resisted,
    immune: immuneTriggered,
    vulnerable: vulnerableTriggered,
    resistLabel
  };
  battleState.lastDamageInfo = primaryDamageInfo;

  if (!spellMeta?.suppressResistLog) {
    if (immuneTriggered) {
      addCombatLog(
        `<span class="text-cyan-300 font-bold">🛡️【${target.name}】</span>對${normalizedDmgType}傷害免疫（免疫：原傷 <b>${initialDmg}</b> → <b>0</b>）！`,
        'border-cyan-400 bg-slate-900/75'
      );
    } else if (vulnerableTriggered && resisted) {
      addCombatLog(
        `<span class="text-amber-300 font-bold">⚡【${target.name}】</span>同時觸發${normalizedDmgType}易傷（×2）與${resistLabel}（÷2），傷害抵銷為 <b>${finalDmg}</b>！`,
        'border-amber-400 bg-amber-950/25'
      );
    } else if (vulnerableTriggered) {
      addCombatLog(
        `<span class="text-rose-300 font-bold">💥【${target.name}】</span>觸發${normalizedDmgType}易傷（易傷加倍：原傷 <b>${beforeVuln}</b> → <b>${finalDmg}</b>）！`,
        'border-rose-400 bg-rose-950/30'
      );
    } else if (resisted) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>觸發${resistLabel}（抗性減半：原傷 <b>${beforeResist}</b> → <b>${finalDmg}</b>）！`,
        'border-sky-400 bg-sky-950/25'
      );
    }
  }

  if (finalDmg > 0 && target.regeneration?.stoppedBy) {
    const stoppedTypes = target.regeneration.stoppedBy.map(normalizeDamageType);
    if (stoppedTypes.includes(normalizedDmgType)) {
      target.regenSuppressedUntilTurn = true;
    }
  }

  if (target.faction === 'player' && target.hp <= 0) {
    const failAdd = isCrit ? 2 : 1;
    target.deathSaves.failure += failAdd;
    playSfx('hit');
    spawnFloatingText(target.x, target.y, `瀕死受擊 +${failAdd} 失敗`, 'text-rose-500');
    addCombatLog(`<span class="text-rose-400 font-bold">💀【${target.name}】</span>在瀕死狀態下受擊，累積 ${failAdd} 次死亡豁免失敗（${target.deathSaves.failure}/3）！`, 'border-rose-500 bg-rose-950/35');
    if (target.deathSaves.failure >= 3) {
      target.isDead = true;
      addCombatLog(`<span class="text-rose-500 font-black">⚰️【${target.name}】已陣亡！</span>`, 'border-rose-600 bg-rose-950/50');
    }
    return finalDmg;
  }

  const absorbedByTempHp = Math.min(target.tempHp || 0, finalDmg);
  target.tempHp = Math.max(0, (target.tempHp || 0) - absorbedByTempHp);
  if (target.arcaneWard?.created && absorbedByTempHp > 0 && target.arcaneWard.current > 0) {
    const wardAbsorbed = Math.min(target.arcaneWard.current, absorbedByTempHp);
    target.arcaneWard.current = Math.max(0, target.arcaneWard.current - wardAbsorbed);
    if (wardAbsorbed > 0) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>奧術守護（臨時生命）吸收了 ${wardAbsorbed} 點傷害（護盾剩餘 ${target.arcaneWard.current}/${target.arcaneWard.max}）。`,
        'border-sky-400 bg-slate-900/75'
      );
      if (target.arcaneWard.current <= 0) {
        addCombatLog(
          `<span class="text-rose-400 font-bold">💥【${target.name}】</span>奧術守護臨時生命已歸零（再次施放 1 環以上防護法術可恢復護盾）。`,
          'border-rose-500 bg-rose-950/50'
        );
      }
    }
  }
  const hpDamage = finalDmg - absorbedByTempHp;
  const hpBeforeDamage = target.hp;
  target.hp = Math.max(0, target.hp - hpDamage);
  /* 半獸人種族特性：《堅韌不屈 (Relentless Endurance)》：降至 0 HP 時改留 1 HP（1 次／長休） */
  if (target.hp <= 0 && target.relentlessEndurance && !target.relentlessEnduranceUsed && !target.wildShapeOriginal) {
    target.hp = 1;
    target.relentlessEnduranceUsed = true;
    spawnFloatingText(target.x, target.y, '💪堅韌不屈 1 HP！', 'text-amber-300');
    addCombatLog(
      `<span class="text-amber-300 font-bold">💪【${target.name}】</span>觸發半獸人特性《堅韌不屈》，生命值未歸零並硬撐保留 <b>1 HP</b>！`,
      'border-amber-400 bg-amber-950/30'
    );
  }
  /* 野豬荒野形態：堅韌（HP 降至 0 且傷害 ≤ 7 或 10 時改留 1 HP，1 次／休） */
  if (target.hp <= 0 && target.wildShapeBeast?.relentlessMaxDmg && !target.relentlessUsed &&
    finalDmg <= target.wildShapeBeast.relentlessMaxDmg) {
    target.hp = 1;
    target.relentlessUsed = true;
    spawnFloatingText(target.x, target.y, '堅韌 1 HP！', 'text-amber-300');
    addCombatLog(
      `<span class="text-amber-300 font-bold">🐗【${target.name}】</span>觸發特性《堅韌》（傷害 ${finalDmg} ≤ ${target.wildShapeBeast.relentlessMaxDmg}），硬撐保留 1 點生命值！`,
      'border-amber-400 bg-amber-950/30'
    );
  }
  /* 喪屍／眼魔殭屍《不死堅韌》：非光耀、非重擊傷害降至 0 HP 時過體質豁免（DC = 5 + 傷害）留 1 HP */
  if (target.hp <= 0 && target.undeadFortitude && !isCrit && dmgType !== '光耀' && finalDmg > 0) {
    const ufDc = 5 + finalDmg;
    const ufRoll = rollDie(20) + (target.stats?.con || 3);
    if (ufRoll >= ufDc) {
      target.hp = 1;
      spawnFloatingText(target.x, target.y, '不死堅韌 1HP！', 'text-lime-300');
      addCombatLog(
        `<span class="text-lime-300 font-bold">🧟【${target.name}】</span>觸發《不死堅韌》（體質豁免 ${ufRoll} ≥ DC ${ufDc}），拒絕倒下並保留 <b>1 HP</b>！（光耀或重擊可破除）`,
        'border-lime-500 bg-slate-900/80'
      );
    }
  }
  /* 巨魔《再生》瀕死抑止保護：若本輪未受火焰或強酸傷害，首次降至 0 HP 頑強再生 1 HP（若再遭致命打擊或火／酸則徹底陣亡，防止無火酸隊伍死鎖） */
  if (target.hp <= 0 && target.regeneration && !target.regenSuppressedUntilTurn && !target.regenCheatDeathUsed) {
    target.hp = 1;
    target.regenCheatDeathUsed = true;
    spawnFloatingText(target.x, target.y, '再生頑抗 1HP！', 'text-emerald-300');
    addCombatLog(
      `<span class="text-emerald-300 font-bold">🧌【${target.name}】</span>未受${(target.regeneration.stoppedBy || ['火焰', '強酸']).join('／')}傷害抑止，《再生》組織瘋狂癒合硬撐留 <b>1 HP</b>！請以火焰或強酸徹底終結！`,
      'border-emerald-500 bg-emerald-950/30'
    );
  }
  /* 守護之鏈（Warding Bond）：分擔等量傷害予施法者 */
  const wardingBondStatus = !spellMeta?.isWardingBondSplit && finalDmg > 0
    ? target.statuses.find(status => status.id === 'warding_bond' && status.sourceUid && status.sourceUid !== target.uid)
    : null;
  if (wardingBondStatus) {
    const bondedCaster = battleState.units.find(u => u.uid === wardingBondStatus.sourceUid && !u.isDead && u.hp > 0);
    if (bondedCaster) {
      applyDamageToUnit(attacker, bondedCaster, finalDmg, dmgType, false, '《守護之鏈分擔》', { isWardingBondSplit: true });
      battleState.lastDamageInfo = primaryDamageInfo;
    }
  }
  if (finalDmg > 0 && normalizedDmgType === '火焰' && !spellMeta?.isWebBurn) {
    maybeIgniteWebZonesAtTiles(attacker, getUnitOccupiedTiles(target), dmgType);
    battleState.lastDamageInfo = primaryDamageInfo;
  }
  const wokeFromSleep = finalDmg > 0 && target.statuses.some(status => status.id === 'sleep');
  if (finalDmg > 0) {
    target.statuses = target.statuses.filter(status =>
      !status.endsOnDamage && !['sleep', 'hypnotic_pattern'].includes(status.id)
    );
  }
  if (wokeFromSleep) applyProneCondition(target);
  if (target.hp <= 0 && target.wildShapeOriginal) {
    const excessDamage = Math.max(0, hpDamage - hpBeforeDamage);
    const beastLabel = target.wildShapeBeast?.name || '野獸';
    const original = target.wildShapeOriginal;
    target.maxHp = original.maxHp;
    target.ac = original.ac;
    target.move = original.move;
    target.stats = original.stats;
    target.basicAttack = original.basicAttack;
    target.creatureType = original.creatureType;
    target.size = original.size || 'medium';
    target.icon = original.icon;
    target.skills = (target.skills || []).filter(s => !s.isBeastSkill);
    target.wildShapeOriginal = null;
    target.wildShapeBeast = null;
    target.relentlessUsed = false;
    target.hp = Math.max(0, original.hp - excessDamage);
    target.statuses = target.statuses.filter(status => !['wild_wolf', 'wild_shape'].includes(status.id));
    addCombatLog(`<span class="text-teal-300 font-bold">🐾【${target.name}】</span>${beastLabel}形態生命值歸零，恢復原本形態；${excessDamage ? `剩餘 ${excessDamage} 傷害傳遞至本體。` : ''}`, 'border-teal-400 bg-slate-900/75');
  }
  playSfx(isCrit ? 'crit' : 'hit');
  if (immuneTriggered) {
    spawnPixelFloatingText(target.x, target.y, '免疫 0', { variant: 'immune' });
  } else if (vulnerableTriggered && !resisted) {
    spawnPixelFloatingText(target.x, target.y, `${isCrit ? 'CRIT ' : ''}-${finalDmg} (易傷!)`, { variant: 'vulnerable' });
  } else if (resisted) {
    spawnPixelFloatingText(target.x, target.y, `${isCrit ? 'CRIT ' : ''}-${finalDmg} (抗性)`, { variant: 'resist' });
  } else if (isCrit) {
    spawnPixelFloatingText(target.x, target.y, `CRIT -${finalDmg}!`, { variant: 'crit' });
  } else {
    spawnPixelFloatingText(target.x, target.y, `-${finalDmg}`, { variant: 'damage' });
  }

  if (target.hp > 0 && target.concentratingOn) {
    const conDc = Math.max(10, Math.floor(finalDmg / 2));
    const conDie = rollD20ForUnit(target, '專注豁免');
    const concDisadv = (target.exhaustion || 0) >= 3 || Boolean(attacker?.mageSlayer);
    const concAdv = Boolean(target.warCaster);
    const conSecondDie = concAdv !== concDisadv
      ? rollD20ForUnit(target, concAdv ? '戰地施法者專注豁免' : '法師殺手／力竭專注劣勢')
      : conDie;
    const conMod = (target.stats?.con || 0) + (target.equipmentBonuses?.saveBonus || 0);
    const conBless = target.statuses.some(s => s.blessDice) ? rollDie(4) : 0;
    const conInspireIdx = target.statuses.findIndex(s => s.inspireDice);
    const conInspireSides = conInspireIdx >= 0 ? (target.statuses[conInspireIdx].inspireSides || 6) : 6;
    const conInspire = conInspireIdx >= 0 ? rollDie(conInspireSides) : 0;
    if (conInspireIdx >= 0) target.statuses.splice(conInspireIdx, 1);
    const chosenConDie = concAdv && !concDisadv
      ? Math.max(conDie, conSecondDie)
      : concDisadv && !concAdv
        ? Math.min(conDie, conSecondDie)
        : conDie;
    const conTotal = chosenConDie + conMod + conBless + conInspire;
    if (conTotal < conDc) {
      const lostSpell = target.concentratingOn.name;
      endConcentration(target);
      addCombatLog(`<span class="text-amber-400 font-bold">💔【${target.name}】</span>體質專注檢定失敗（${conTotal} vs DC ${conDc}），中斷了《${lostSpell}》！`, 'border-amber-500 bg-slate-900/80');
    } else {
      addCombatLog(`<span class="text-sky-300">🛡️【${target.name}】</span>通過體質專注檢定（${conTotal} vs DC ${conDc}），維持《${target.concentratingOn.name}》。`, 'border-slate-700 bg-slate-900/60');
    }
  }

  if (target.hp > 0) {
    const damageSaveStatus = target.statuses.find(status => status.saveOnDamage);
    if (damageSaveStatus) {
      const firstDie = rollD20ForUnit(target, '受傷後豁免');
      const hasDisadvantage = (target.exhaustion || 0) >= 3;
      const secondDie = hasDisadvantage ? firstDie : rollD20ForUnit(target, '受傷後豁免');
      const die = hasDisadvantage ? firstDie : Math.max(firstDie, secondDie);
      const statMod = target.stats?.[damageSaveStatus.repeatSave] || 0;
      const blessVal = target.statuses.some(status => status.blessDice) ? rollDie(4) : 0;
      const inspireIdx = target.statuses.findIndex(status => status.inspireDice);
      const inspireSides = inspireIdx >= 0 ? (target.statuses[inspireIdx].inspireSides || 6) : 6;
      const inspireVal = inspireIdx >= 0 ? rollDie(inspireSides) : 0;
      if (inspireIdx >= 0) target.statuses.splice(inspireIdx, 1);
      const total = die + statMod + blessVal + inspireVal;
      if (total >= damageSaveStatus.saveDc) {
        target.statuses = target.statuses.filter(status => status !== damageSaveStatus);
        if (damageSaveStatus.prone) applyProneCondition(target);
        const caster = battleState.units.find(unit => unit.uid === damageSaveStatus.sourceUid);
        if (caster) endConcentration(caster);
        addCombatLog(`<span class="text-emerald-300 font-bold">✨【${target.name}】</span>受傷後以優勢進行感知豁免（${total} vs DC ${damageSaveStatus.saveDc}），成功終止《${damageSaveStatus.name}》。`, 'border-emerald-400 bg-slate-900/75');
      }
    }
  }

  if (target.hp <= 0) {
    if (target.statuses.some(s => s.id === 'potted_plant')) {
      target.statuses = target.statuses.filter(s => s.id !== 'potted_plant');
      target.hp = 1;
      addCombatLog(`<span class="text-fuchsia-300 font-bold">🪴【${target.name}】</span>盆栽破碎並變回原形（保留 1 HP）！`, 'border-fuchsia-400 bg-slate-900/75');
      return finalDmg;
    }
    if (target.statuses.some(s => s.reincarnateWard)) {
      target.statuses = target.statuses.filter(s => !s.reincarnateWard);
      target.hp = Math.max(1, Math.floor(getEffectiveMaxHp(target) / 2));
      addCombatLog(`<span class="text-fuchsia-300 font-black">🌟【${target.name}】</span>觸發狂野浪湧《轉生守護》，立即奇蹟復活並恢復半數生命值！`, 'border-fuchsia-400 bg-fuchsia-950/35');
      return finalDmg;
    }
    endConcentration(target);
    endRage(target, '生命值歸零');
    if (target.isSummon) {
      target.isDead = true;
      addCombatLog(`<span class="text-amber-300 font-bold">✨【${target.name}】</span>生命值歸零，已退場消散！`, 'border-amber-500 bg-slate-900/80');
    } else if (target.faction === 'player') {
      target.deathSaves = { success: 0, failure: 0 };
      target.isStabilized = false;
      addCombatLog(`<span class="text-rose-400 font-black">🩸【${target.name}】生命值歸零倒地瀕死！</span>（每回合需進行死亡豁免，或由隊友治療拉起）`, 'border-rose-500 bg-rose-950/40');
    } else {
      target.isDead = true;
      addCombatLog(`<span class="text-emerald-300 font-bold">💀【${target.name}】</span>被${sourceLabel}擊倒並退場！`, 'border-emerald-500 bg-slate-900/80');
    }
    /* 若被擊倒目標身上帶有《獵人印記》或《脆弱詛咒》，通知施法者後續回合可 0 法術位轉移 */
    (target.statuses || []).forEach(st => {
      if (st.hexTarget && st.sourceUid) {
        const marker = battleState.units.find(u => u.uid === st.sourceUid);
        if (marker?.concentratingOn && ['hunters_mark', 'hex'].includes(marker.concentratingOn.id)) {
          marker.concentratingOn.needsTransfer = true;
        }
      }
    });
  }
  const hpOnKill = attacker?.faction === 'player' && target.faction === 'enemy' && targetWasAlive
    ? attacker.equipmentBonuses?.hpOnKill || 0
    : 0;
  if (target.hp <= 0 && hpOnKill > 0) {
    applyHealToUnit(attacker, attacker, hpOnKill, '擊殺回生裝備');
  }
  if (target.hp <= 0 && target.faction === 'enemy' && targetWasAlive &&
    attacker?.faction === 'player' && attacker.classId === 'warlock' &&
    attacker.subclassId === 'fiend') {
    const tempHp = Math.max(1, attacker.level + (attacker.stats?.cha || 0));
    if (tempHp > (attacker.tempHp || 0)) {
      attacker.tempHp = tempHp;
      spawnFloatingText(attacker.x, attacker.y, `+${tempHp} 暫時 HP`, 'text-fuchsia-300');
      addCombatLog(
        `<span class="text-fuchsia-300 font-bold">🔥【${attacker.name}】</span>觸發邪魔宗主「黑暗祝福」，獲得 ${tempHp} 點暫時生命值。`,
        'border-fuchsia-400 bg-slate-900/70'
      );
    }
  }

  /* 死靈學派 Grim Harvest：僅以 1 環或以上法術擊殺非不死／非構裝敵人時觸發（戲法不觸發） */
  const spellLevel = Number(spellMeta?.spellLevel || 0);
  const spellSchool = spellMeta?.spellSchool || null;
  if (
    target.hp <= 0 && target.faction === 'enemy' && targetWasAlive &&
    !['undead', 'construct'].includes(target.creatureType) &&
    attacker?.faction === 'player' && attacker.classId === 'wizard' &&
    attacker.subclassId === 'necromancy' &&
    attacker.grimHarvestUsedThisTurn !== true &&
    spellLevel >= 1
  ) {
    const healAmount = spellSchool === 'necromancy' ? spellLevel * 3 : spellLevel * 2;
    attacker.grimHarvestUsedThisTurn = true;
    applyHealToUnit(attacker, attacker, healAmount, '冷酷收割');
    addCombatLog(
      `<span class="text-rose-400 font-bold">💀【${attacker.name}】</span>觸發死靈學派「冷酷收割」，從 ${spellLevel} 環${spellSchool === 'necromancy' ? '死靈' : ''}法術擊殺中汲取 ${healAmount} 點生命值！`,
      'border-rose-500 bg-rose-950/50'
    );
  }
  /* 巨鬣狗荒野形態：狂怒（自己回合擊殺敵人時，附贈動作移動半速並追加 1 次啃咬） */
  if (target.hp <= 0 && target.faction === 'enemy' && targetWasAlive &&
    attacker?.wildShapeBeast?.rampage && attacker.hasBonusAction &&
    getCurrentUnit()?.uid === attacker.uid) {
    attacker.hasBonusAction = false;
    attacker.remainingMove += Math.floor((attacker.move || 10) / 2);
    attacker.extraAttackPending = (attacker.extraAttackPending || 0) + 1;
    spawnFloatingText(attacker.x, attacker.y, '狂怒追擊！', 'text-amber-300');
    addCombatLog(
      `<span class="text-amber-300 font-bold">🦴【${attacker.name}】</span>觸發巨鬣狗《狂怒》，消耗附贈動作獲得 +${Math.floor((attacker.move || 10) / 2)} 格移動並追加 1 次啃咬！`,
      'border-amber-400 bg-amber-950/30'
    );
  }
  return finalDmg;
}

export function applyHealToUnit(healer, target, amount, skillName = '治療') {
  if (!target || target.isDead) return 0;
  if (target.statuses.some(status => status.noHealing)) {
    addCombatLog(
      `<span class="text-rose-300 font-bold">🚫【${target.name}】</span>受《${skillName}》的禁療效果影響，無法恢復生命值。`,
      'border-rose-400 bg-slate-900/75'
    );
    return 0;
  }
  const healVal = Math.max(1, Math.floor(amount));
  const wasDowned = target.faction === 'player' && target.hp <= 0;
  target.hp = Math.min(getEffectiveMaxHp(target), target.hp + healVal);
  if (wasDowned) {
    applyProneCondition(target);
    target.deathSaves = { success: 0, failure: 0 };
    target.isStabilized = false;
  }
  playSfx('heal');
  playHealVfx(target.x, target.y);
  spawnPixelFloatingText(target.x, target.y, `+${healVal}`, { variant: 'heal' });
  addCombatLog(
    `<span class="text-emerald-300 font-bold">💚【${healer.name}】</span>施放《${skillName}》，為【${target.name}】恢復 <b>${healVal}</b> 點生命值${wasDowned ? '並使其重返戰鬥' : ''}（${target.hp}/${getEffectiveMaxHp(target)}）！`,
    'border-emerald-400 bg-emerald-950/25'
  );
  return healVal;
}

async function applyOpenHandTechnique(caster, target, skill) {
  const choice = await promptInlineChoice({
    badgeText: '🥋 散打宗：散打技法',
    dieLabel: '技法',
    dieValue: '🥋',
    title: `${caster.name} · 《散打技法》➔【${target.name}】`,
    bodyHtml: `<span class="text-orange-200">請選擇附加於本次《疾風連擊》命中的散打宗效果（DC ${skill.saveDc || 13}）：</span>`,
    actionsHeading: '🥋 選擇散打技法效果：',
    options: [
      { value: 'prone', label: '⬇️ 敏捷豁免：倒地 (Prone)', tone: 'amber', detail: '目標須通過敏捷豁免，失敗則倒地。' },
      { value: 'push', label: '💨 力量豁免：推離 15 呎 (3 格)', tone: 'sky', detail: '目標須通過力量豁免，失敗則被推離最多 3 格。' },
      { value: 'no_react', label: '🚫 封鎖反應（免豁免）', tone: 'purple', detail: '直到你下回合結束前，目標無法執行任何反應動作。' }
    ],
    defaultValue: 'prone',
    confirmLabel: opt => `✅ 確認發動：${opt.label}`,
    cancelLabel: '跳過技法'
  });
  if (!choice) return;
  if (choice === 'no_react') {
    target.statuses = target.statuses.filter(status => status.id !== 'no_reactions');
    target.statuses.push({ id: 'no_reactions', name: '無法使用反應', duration: 2, noReactions: true, sourceUid: caster.uid });
    target.hasReaction = false;
    addCombatLog(`<span class="text-orange-300 font-bold">🥋【${caster.name}】</span>散打技法使【${target.name}】至下回合結束前無法執行反應！`, 'border-orange-400 bg-slate-900/75');
    return;
  }
  const effect = choice === 'prone'
    ? {
        saveStat: 'dex',
        applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
      }
    : { saveStat: 'str', pushDistance: 3 };
  await applySavingEffectOnTarget(caster, target, {
    name: '散打技法',
    ...effect,
    saveDc: skill.saveDc,
    diceCount: 0
  });
}

export async function resolveSingleAttack(attacker, target, spec, forceAdv = false, isSneakEligible = false) {
  if (!attacker || !target || target.isDead || target.hp <= 0) return { hit: false, crit: false, dmg: 0 };
  if (isIncapacitated(attacker)) return { hit: false, crit: false, dmg: 0 };
  if (isProhibitedHarmfulTarget(attacker, target)) {
    addCombatLog(`<span class="text-pink-300 font-bold">💗【${attacker.name}】</span>受魅惑影響，不能以攻擊傷害魅惑者【${target.name}】。`, 'border-pink-400 bg-slate-900/75');
    return { hit: false, crit: false, dmg: 0 };
  }
  if (!canMakeFiveFootMeleeAttack(attacker, target, spec)) {
    addCombatLog(
      `<span class="text-sky-300 font-bold">↟【${attacker.name}】</span>對【${target.name}】的 5 呎近戰攻擊因浮空而無效。`,
      'border-sky-400 bg-slate-900/75'
    );
    return { hit: false, crit: false, dmg: 0 };
  }
  if (attacker.faction === 'player') {
    attacker.attackSequence = (attacker.attackSequence || 0) + 1;
    attacker.lastAttackSequence = attacker.attackSequence;
    attacker.lastAttackHitTargetUid = null;
    attacker.lastAttackWasCrit = false;
    attacker.lastAttackCanSmite = false;
  }
  if (target.faction !== attacker.faction) {
    attacker.attackedOrDamagedThisTurn = true;
  }

  const dist = getUnitDistance(attacker, target);
  const isSpellAttack = Boolean(spec.isSpell || spec.spellLevel || spec.isRangedSpell || spec.isSpellAttack);
  const isWeaponAttack = spec.isWeaponAttack ??
    (!isSpellAttack && !['auto_hit', 'multi_attack', 'twinned_attack', 'aoe_save', 'aoe_attack', 'save_dmg', 'save_status'].includes(spec.type));
  const isRangedWeaponAttack = isWeaponAttack &&
    Boolean(spec.isRangedWeapon || (!spec.reachWeapon && (spec.range || 1) > 1));
  const isMelee = isWeaponAttack && !isRangedWeaponAttack && dist <= (spec.range || 1);
  const isWithinFiveFeet = dist <= 1;
  const canSmiteThisAttack = isWeaponAttack && isMelee;
  const ignoresCover = spec.ignoreCover || (hasSharpshooterFeat(attacker) && isRangedWeaponAttack);
  const rawCov = (isMelee || ignoresCover) ? { coverBonus: 0, coverName: '無掩體' } : evaluateLineAndCoverBetweenUnits(attacker, target);
  const cov = (isSpellAttack && attacker.equipmentBonuses?.ignoreHalfCoverSpell && rawCov.coverBonus === 2)
    ? { coverBonus: 0, coverName: '無掩體（戰爭法師魔杖穿透）' }
    : rawCov;

  let effectiveAC = getEffectiveAC(target) + cov.coverBonus;

  let hasAdv = Boolean(forceAdv || spec.maneuverAdvantage);
  let hasDisadv = false;
  const attackerWasInvisible = attacker.statuses.some(status => status.id === 'invisibility');

  const protector = attacker.faction === 'enemy' && target.faction === 'player'
    ? battleState.units.find(unit =>
      unit.uid !== target.uid && unit.faction === 'player' && !unit.isDead && unit.hp > 0 &&
      unit.fighterStyle === 'protection' && unit.hasShield && unit.hasReaction &&
      !isIncapacitated(unit) &&
      getUnitDistance(unit, target) <= 1
    )
    : null;
  if (protector) {
    protector.hasReaction = false;
    hasDisadv = true;
    addCombatLog(
      `<span class="text-sky-300 font-bold">🛡️【${protector.name}】</span>使用防護戰鬥風格，以反應干擾對【${target.name}】的攻擊。`,
      'border-sky-400 bg-slate-900/75'
    );
  }

  /* 光明領域牧師《守禦閃光》將於擲骰後的內嵌反應結算區提供按鈕介入（令對方劣勢重骰） */

  /* 圖騰武士道途（鷹）：狂暴且未穿重甲時，敵方借機攻擊承受劣勢 */
  if (spec.isOpportunityAttack && target.subclassId === 'totem_warrior' &&
    target.totemSpirit === 'eagle' && !target.wearsHeavyArmor &&
    target.statuses.some(s => s.id === 'raging')) {
    hasDisadv = true;
  }

  /* 挑釁攻擊：攻擊除挑釁者以外的目標承受劣勢 */
  if (attacker.statuses.some(s => s.goaded && s.sourceUid && s.sourceUid !== target.uid)) {
    hasDisadv = true;
  }

  /* 佯攻（Feinting Attack）：對指定目標下次攻擊具優勢並加 1d8 戰技骰傷害 */
  const feintingIdx = attacker.statuses.findIndex(s => s.id === 'feinting_ready' && s.targetUid === target.uid);
  const feintBonusDie = feintingIdx >= 0 ? (attacker.statuses[feintingIdx].feintBonusDie || 8) : 0;
  if (feintingIdx >= 0) {
    hasAdv = true;
    attacker.statuses.splice(feintingIdx, 1);
  }

  /* 圖騰武士道途（狼）：狂暴期間，5 呎內敵對生物受盟友近戰攻擊時，該盟友獲得優勢 */
  if (isMelee && battleState.units.some(ally =>
    ally.uid !== attacker.uid && ally.faction === attacker.faction && !ally.isDead && ally.hp > 0 &&
    ally.subclassId === 'totem_warrior' && ally.totemSpirit === 'wolf' &&
    ally.statuses.some(s => s.id === 'raging') &&
    getUnitDistance(ally, target) <= 1
  )) {
    hasAdv = true;
  }

  if (attacker.statuses.some(s => s.attackDisadvantage) ||
    hasCondition(attacker, 'blinded') ||
    hasCondition(attacker, 'poisoned') ||
    hasCondition(attacker, 'restrained') ||
    hasCondition(attacker, 'prone') ||
    ((attacker.exhaustion || 0) >= 3) ||
    hasVisibleFrightener(attacker)) hasDisadv = true;
  const isLongRangeThrownDisadv = Boolean(
    (isRangedWeaponAttack || spec.isThrownAttack) &&
    spec.normalRangeTiles &&
    dist > spec.normalRangeTiles &&
    !(isRangedWeaponAttack && hasSharpshooterFeat(attacker))
  );
  if (isLongRangeThrownDisadv) hasDisadv = true;
  if ((isRangedWeaponAttack || spec.isThrownAttack) && battleState.units.some(unit =>
    unit.faction !== attacker.faction && !unit.isDead && unit.hp > 0 &&
    getUnitDistance(attacker, unit) <= 1
  )) hasDisadv = true;
  if (attackerWasInvisible && !target.alertFeat) hasAdv = true;
  if (target.statuses.some(s => s.incomingDisadvantage)) hasDisadv = true;
  if (target.equipmentBonuses?.displacement && !target.displacementDisabledUntilTurn && !isIncapacitated(target) && getEffectiveSpeed(target) > 0) {
    hasDisadv = true;
  }
  if (target.statuses.some(s => s.incomingAdvantage)) hasAdv = true;
  if (hasCondition(target, 'blinded') ||
    hasCondition(target, 'restrained') ||
    hasCondition(target, 'paralyzed') ||
    hasCondition(target, 'petrified') ||
    hasCondition(target, 'stunned') ||
    hasCondition(target, 'unconscious')) hasAdv = true;
  if (hasCondition(target, 'invisible') && !attacker.statuses?.some(s => s.seeInvisibility)) {
    hasDisadv = true;
  }
  if (hasCondition(target, 'prone')) {
    if (isWithinFiveFeet) hasAdv = true;
    else hasDisadv = true;
  }
  if (isMelee && attacker.statuses.some(s => s.recklessAdvantage)) hasAdv = true;
  if ((attacker.wildShapeBeast?.packTactics || attacker.packTactics || attacker.statuses.some(status => status.id === 'wild_wolf')) &&
    battleState.units.some(ally =>
      ally.uid !== attacker.uid && ally.faction === attacker.faction && !ally.isDead && ally.hp > 0 &&
      getUnitDistance(ally, target) <= 1
    )) hasAdv = true;
  if (target.statuses.some(s => s.vowEnmityTarget && s.sourceUid === attacker.uid)) hasAdv = true;
  if (attacker.tidesOfChaosActive) {
    hasAdv = true;
    attacker.tidesOfChaosActive = false;
    attacker.statuses = attacker.statuses.filter(s => s.id !== 'tides_of_chaos');
  }
  const nextAtkDisadvIdx = attacker.statuses.findIndex(s => s.nextAttackDisadvantage);
  if (nextAtkDisadvIdx >= 0) {
    hasDisadv = true;
    attacker.statuses.splice(nextAtkDisadvIdx, 1);
  }

  const guidedIdx = target.statuses.findIndex(s => s.nextAttackAdvantage);
  if (guidedIdx >= 0) {
    hasAdv = true;
    target.statuses.splice(guidedIdx, 1);
  }
  const selfAdvantageIdx = attacker.statuses.findIndex(s => s.nextAttackAdvantage);
  if (selfAdvantageIdx >= 0) {
    hasAdv = true;
    attacker.statuses.splice(selfAdvantageIdx, 1);
  }
  if (attackerWasInvisible) {
    endInvisibility(attacker);
    addCombatLog(
      `<span class="text-violet-300 font-bold">👁️【${attacker.name}】</span>攻擊時現身，《隱形術》對自身的效果結束。`,
      'border-violet-400 bg-violet-950/25'
    );
  }

  let d1 = rollDie(20);
  let d2 = rollDie(20);
  let chosenDie = d1;
  let advNote = '';
  const recomputeChosenDie = () => {
    if (hasAdv && !hasDisadv) {
      chosenDie = Math.max(d1, d2);
      advNote = ` [優勢:${d1},${d2}]`;
    } else if (hasDisadv && !hasAdv) {
      chosenDie = Math.min(d1, d2);
      advNote = ` [劣勢:${d1},${d2}${isLongRangeThrownDisadv ? `·超距${dist}/${spec.normalRangeTiles}格` : ''}]`;
    } else {
      chosenDie = d1;
      advNote = hasAdv && hasDisadv ? ' [優劣抵消]' : '';
    }
  };
  recomputeChosenDie();

  const shillelaghActive = isWeaponAttack &&
    ['club', 'quarterstaff', 'dr_quarterstaff'].includes(spec.weaponId || spec.id) &&
    attacker.statuses.some(s => s.shillelagh);
  const effectiveAtkMod = shillelaghActive
    ? (attacker.profBonus || 2) + (attacker.stats?.wis || 0)
    : (spec.atkMod || 0);
  const effectiveDmgMod = shillelaghActive
    ? (attacker.stats?.wis || 0)
    : (spec.dmgMod || 0);
  const effectiveDiceSides = shillelaghActive ? 8 : (spec.diceSides || 6);
  const effectiveDmgType = (spec.isUnarmedStrike || ['mk_martial_arts', 'mk_flurry'].includes(spec.id)) &&
    attacker.statuses.some(s => s.fireSnakeReach)
    ? '火焰'
    : (spec.dmgType || '物理');

  const atkBonusStatus = attacker.statuses.reduce((acc, s) =>
    acc + (s.atkBonus || 0) + (isWeaponAttack ? s.weaponAtkBonus || 0 : 0) +
    (s.atkBonusFromCha ? (attacker.stats?.cha || 0) : 0), 0);
  const equipmentAttackBonus = isWeaponAttack
    ? attacker.equipmentBonuses?.atkBonus || 0
    : isSpellAttack
      ? (attacker.equipmentBonuses?.spellAtkBonus || attacker.equipmentBonuses?.spellDcBonus || 0)
      : 0;
  const greatWeaponMasterActive = Boolean(
    isWeaponAttack && spec.heavyWeapon && !isRangedWeaponAttack &&
    hasGreatWeaponMasterFeat(attacker) && attacker.greatWeaponMasterMode
  );
  const sharpshooterActive = Boolean(
    isWeaponAttack && isRangedWeaponAttack && !spec.noDamage &&
    hasSharpshooterFeat(attacker) && attacker.sharpshooterMode
  );
  const featAttackPenalty = (greatWeaponMasterActive ? -5 : 0) + (sharpshooterActive ? -5 : 0);
  const blessVal = attacker.statuses.some(s => s.blessDice) ? rollDie(4) : 0;
  const baneVal = attacker.statuses.some(s => s.baneDice) ? rollDie(4) : 0;
  const maneuverAttackBonus = spec.maneuverAttackBonusDie
    ? rollDie(spec.superiorityDieSides || 8)
    : 0;

  let inspireVal = 0;
  let inspireSides = 6;
  let precisionBonus = 0;
  let guidedStrikeBonus = 0;
  let cuttingWordsPenalty = 0;
  let combatInspireAcBonus = 0;
  let shieldDeflected = false;
  let shieldUsedInPanel = false;
  let wardingFlareApplied = false;
  let halflingRerolled = false;
  let parryReduction = 0;
  let parryDetailNote = '';
  let repellingEnabled = Boolean(spec.repellingBlast);
  let pullEnabled = Boolean(spec.pullDistance > 0);
  let selectedSmiteSlot = null;
  let selectedOpenHand = 'none';
  let stunningStrikeEnabled = false;
  let fireSnakeBonusEnabled = false;
  let selectedOnHitManeuverId = null;
  let sneakAttackEnabled = true;
  let hordeBreakerTargetUid = null;
  let hordeBreakerInitialized = false;
  let totalAtk = 0;
  let isCrit = false;
  let isHit = false;
  let bonusBreakdown = '';

  const isUnarmedAttackSpec = Boolean(spec.isUnarmedStrike || ['mk_martial_arts', 'mk_flurry'].includes(spec.id) || spec.type === 'monk_flurry');
  const allyAdjacentToTarget = battleState.units.some(u =>
    u.faction === attacker.faction && u.uid !== attacker.uid && !u.isDead && u.hp > 0 &&
    getUnitDistance(u, target) <= 1
  );
  const sneakWeaponEligible = Boolean(
    spec.type === 'sneak_attack' || spec.type === 'shadow_strike' ||
    spec.finesse || isRangedWeaponAttack || spec.isThrownAttack
  );
  const ON_HIT_MANEUVER_META = {
    f_maneuver_push: { short: '推撞（力豁推離3格）', icon: '💨' },
    f_maneuver_trip: { short: '摔絆（力豁倒地）', icon: '⬇️' },
    f_maneuver_menacing: { short: '威嚇（感豁恐懼）', icon: '😱' },
    f_maneuver_goading: { short: '挑釁（感豁攻他劣勢）', icon: '📢' },
    f_maneuver_maneuvering: { short: '機動（盟友反應移半速）', icon: '🏃' },
    f_maneuver_distracting: { short: '擾亂（下次受攻優勢）', icon: '👁️' }
  };
  const learnedOnHitManeuvers = attacker.faction === 'player' && isWeaponAttack && !spec.isBattleMasterManeuver &&
    attacker.subclassId === 'battle_master'
    ? (attacker.skills || []).filter(sk => Boolean(ON_HIT_MANEUVER_META[sk.id]))
    : [];
  const hordeBreakerCandidates = isWeaponAttack && !spec.isHordeBreakerAttack && attacker.faction === 'player' &&
    attacker.classId === 'ranger' && attacker.subclassId === 'hunter' &&
    attacker.hunterPrey === 'horde_breaker' && !attacker.hordeBreakerUsedThisTurn &&
    getCurrentUnit()?.uid === attacker.uid
    ? battleState.units.filter(other =>
      other.faction !== attacker.faction && other.uid !== target.uid &&
      !other.isDead && other.hp > 0 &&
      getUnitDistance(target, other) <= 1 &&
      getUnitDistance(attacker, other) <= (spec.range || 1) &&
      ((spec.range || 1) <= 1 || hasLineOfSightBetweenUnits(attacker, other))
    )
    : [];
  if (hordeBreakerCandidates.length > 0 && !hordeBreakerInitialized) {
    hordeBreakerTargetUid = hordeBreakerCandidates[0].uid;
    hordeBreakerInitialized = true;
  }

  /* 敵方法師頭目（Mage）被攻擊命中且 +5 AC 可偏轉時自動反應施放《護盾術》（需言語成分，沉默時無法施放） */
  if (target.faction === 'enemy' && target.mageSpellcaster && (target.mageSpellcaster.shieldUses || 0) > 0 &&
    target.hasReaction && !isIncapacitated(target) && !isUnitSilenced(target) && chosenDie !== 1 && chosenDie < (attacker.critMin || 20)) {
    const preTotal = chosenDie + (effectiveAtkMod + atkBonusStatus + equipmentAttackBonus + featAttackPenalty) + blessVal - baneVal + maneuverAttackBonus;
    if (preTotal >= effectiveAC && preTotal < effectiveAC + 5) {
      target.hasReaction = false;
      target.mageSpellcaster.shieldUses -= 1;
      target.statuses = target.statuses.filter(s => s.id !== 'shield_spell');
      target.statuses.push({ id: 'shield_spell', name: '護盾術 (+5 AC)', duration: 1, acBonus: 5, magicMissileImmune: true });
      effectiveAC += 5;
      shieldUsedInPanel = true;
      addCombatLog(
        `<span class="text-rose-400 font-bold">🛡️【${target.name}】</span>反應施放《護盾術》，AC 臨時 +5 至 <b>${effectiveAC}</b>！`,
        'border-rose-500 bg-rose-950/30'
      );
    }
  }

  const critThreshold = attacker.critMin || 20;
  const baseAtkModWithoutFeat = effectiveAtkMod + atkBonusStatus + equipmentAttackBonus;
  const totalMod = baseAtkModWithoutFeat + featAttackPenalty;
  const isPlayerAttacker = attacker.faction === 'player';

  const recalcAttackState = () => {
    recomputeChosenDie();
    totalAtk = chosenDie + totalMod + blessVal - baneVal + inspireVal + maneuverAttackBonus + precisionBonus + guidedStrikeBonus - cuttingWordsPenalty;
    const rawCrit = chosenDie >= critThreshold ||
      (isWithinFiveFeet && (target.statuses.some(status => status.meleeAutoCrit) ||
        hasCondition(target, 'paralyzed') || hasCondition(target, 'unconscious')));
    isCrit = rawCrit && !target.equipmentBonuses?.critImmune;
    isHit = chosenDie !== 1 && (rawCrit || totalAtk >= effectiveAC);
    shieldDeflected = shieldUsedInPanel && !isHit;
    bonusBreakdown = [
      `1d20(${chosenDie})${advNote}`,
      baseAtkModWithoutFeat >= 0 ? `+${baseAtkModWithoutFeat}` : `${baseAtkModWithoutFeat}`,
      greatWeaponMasterActive ? '-5(巨武器大師)' : '',
      sharpshooterActive ? '-5(神射手)' : '',
      blessVal ? `+祝福1d4(${blessVal})` : '',
      baneVal ? `-災禍1d4(${baneVal})` : '',
      inspireVal ? `+激勵1d${inspireSides}(${inspireVal})` : '',
      maneuverAttackBonus ? `+戰技骰(${maneuverAttackBonus})` : '',
      precisionBonus ? `+精準攻擊1d${attacker.resourcePool?.diceSides || 8}(${precisionBonus})` : '',
      guidedStrikeBonus ? '+導引打擊(+10)' : '',
      cuttingWordsPenalty ? `-語出驚人(-${cuttingWordsPenalty})` : ''
    ].filter(Boolean).join(' ');
  };
  recalcAttackState();

  /* 兩段式內嵌擲骰確認流程：先暫停在技能面板「D20 擲骰與反應結算區」，開放所有合法反應與骰子技能介入 */
  const confirmed = await new Promise(resolve => {
    cancelPendingRollResolution(false);
    const finish = (ok) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(ok);
    };
    activePendingRollResolver = finish;

    const buildPendingView = (popDie = false) => {
      recalcAttackState();
      const actions = [];

      /* 1. 半身人《幸運》：擲出自然 1 重骰（限一次） */
      if (attacker.faction === 'player' && attacker.halflingLuck && chosenDie === 1 && !halflingRerolled) {
        actions.push({
          id: 'halfling_luck',
          label: '🍀 半身人幸運：重骰自然 1',
          tone: 'emerald',
          onClick: () => {
            halflingRerolled = true;
            const reroll = rollDie(20);
            if (hasAdv && !hasDisadv) {
              if (d1 === 1) d1 = reroll; else d2 = reroll;
            } else if (hasDisadv && !hasAdv) {
              if (d1 === 1) d1 = reroll; else d2 = reroll;
            } else {
              d1 = reroll;
            }
            playSfx('dice');
            addCombatLog(
              `<span class="text-amber-300 font-bold">🍀【${attacker.name}】</span>發動半身人《幸運》，重骰自然 1 ➔ <b>${reroll}</b>！`,
              'border-amber-400 bg-amber-950/25'
            );
            buildPendingView(true);
          }
        });
      }

      /* 1.5. 幸運專長（Lucky）：攻擊方重骰擇優，或防禦方重骰迫使敵軍擇劣 */
      if (isPlayerAttacker && attacker.luckyFeat && (attacker.luckyPoints || 0) > 0) {
        actions.push({
          id: 'lucky_attack_reroll',
          label: `🍀 幸運專長：加擲 d20 擇優（剩 ${attacker.luckyPoints}/3）`,
          tone: 'emerald',
          onClick: () => {
            attacker.luckyPoints = Math.max(0, (attacker.luckyPoints || 0) - 1);
            const luckyRoll = rollDie(20);
            if (luckyRoll > chosenDie) {
              d1 = luckyRoll;
              d2 = luckyRoll;
            }
            playSfx('dice');
            addCombatLog(
              `<span class="text-emerald-300 font-bold">🍀【${attacker.name}】</span>消耗 1 點幸運點（剩 ${attacker.luckyPoints}/3），額外擲出 <b>${luckyRoll}</b>！`,
              'border-emerald-400 bg-emerald-950/25'
            );
            buildPendingView(true);
          }
        });
      }
      if (!isPlayerAttacker && target.faction === 'player' && target.luckyFeat && (target.luckyPoints || 0) > 0 && isHit) {
        actions.push({
          id: 'lucky_defense_reroll',
          label: `🍀 幸運專長：干擾敵軍重骰（剩 ${target.luckyPoints}/3）`,
          tone: 'emerald',
          onClick: () => {
            target.luckyPoints = Math.max(0, (target.luckyPoints || 0) - 1);
            const luckyRoll = rollDie(20);
            if (luckyRoll < chosenDie) {
              d1 = luckyRoll;
              d2 = luckyRoll;
            }
            playSfx('dice');
            addCombatLog(
              `<span class="text-emerald-300 font-bold">🍀【${target.name}】</span>消耗 1 點幸運點（剩 ${target.luckyPoints}/3）干擾【${attacker.name}】，額外擲出 <b>${luckyRoll}</b>！`,
              'border-emerald-400 bg-emerald-950/25'
            );
            buildPendingView(true);
          }
        });
      }

      /* 2. 光明領域牧師《守禦閃光》：反應使敵方攻擊承受劣勢重骰 */
      if (!wardingFlareApplied && attacker.faction !== target.faction && target.faction === 'player' &&
        target.classId === 'cleric' && target.subclassId === 'light' &&
        (target.wardingFlareRemaining || 0) > 0 && target.hasReaction && !isIncapacitated(target) &&
        getUnitDistance(attacker, target) <= 6 &&
        hasLineOfSightBetweenUnits(attacker, target)) {
        actions.push({
          id: 'warding_flare',
          label: `☀️ 守禦閃光（反應 · 劣勢重骰，剩 ${target.wardingFlareRemaining} 次）`,
          tone: 'amber',
          onClick: () => {
            wardingFlareApplied = true;
            target.hasReaction = false;
            target.wardingFlareRemaining -= 1;
            if (!hasDisadv) {
              d2 = rollDie(20);
            }
            hasDisadv = true;
            playSfx('dice');
            addCombatLog(
              `<span class="text-amber-300 font-bold">☀️【${target.name}】</span>消耗反應發動《守禦閃光》，使【${attacker.name}】本次攻擊承受劣勢（重骰：${d1}, ${d2}）！`,
              'border-amber-400 bg-amber-950/25'
            );
            buildPendingView(true);
          }
        });
      }

      /* 3. 《吟遊詩人激勵》：攻擊者持有激勵骰時可點擊加骰 */
      const attackerInspireIdx = attacker.faction === 'player'
        ? attacker.statuses.findIndex(s => s.inspireDice)
        : -1;
      if (attackerInspireIdx >= 0 && inspireVal === 0) {
        const sides = attacker.statuses[attackerInspireIdx].inspireSides || 6;
        actions.push({
          id: 'bardic_inspiration_atk',
          label: `🎵 吟遊詩人激勵（+1d${sides} 命中）`,
          tone: 'purple',
          onClick: () => {
            attacker.statuses.splice(attackerInspireIdx, 1);
            inspireSides = sides;
            inspireVal = rollDie(sides);
            playSfx('dice');
            addCombatLog(
              `<span class="text-purple-300 font-bold">🎵【${attacker.name}】</span>消耗《吟遊詩人激勵》，擲出 1d${sides}(+${inspireVal}) 加入命中檢定！`,
              'border-purple-400 bg-purple-950/25'
            );
            buildPendingView(true);
          }
        });
      }

      /* 4. 戰鬥大師《精準攻擊》：消耗 1 顆戰技骰 +1d8 命中 */
      const precisionSkill = attacker.skills?.find(s => s.id === 'f_maneuver_precision');
      const hasSuperiorityDice = attacker.faction === 'player' && isWeaponAttack &&
        !spec.maneuverAttackBonusDie && precisionBonus === 0 &&
        attacker.resourcePool && attacker.resourcePool.current >= 1 &&
        (precisionSkill || (attacker.subclassId === 'battle_master' && attacker.resourcePool.name?.includes('戰技骰')));
      if (hasSuperiorityDice) {
        const dieSides = attacker.resourcePool.diceSides || 8;
        actions.push({
          id: 'precision_attack',
          label: `🎯 精準攻擊（+1d${dieSides} 戰技骰，剩 ${attacker.resourcePool.current} 顆）`,
          tone: 'amber',
          onClick: () => {
            attacker.resourcePool.current = Math.max(0, attacker.resourcePool.current - 1);
            precisionBonus = rollDie(dieSides);
            playSfx('dice');
            addCombatLog(
              `<span class="text-amber-300 font-bold">🎯【${attacker.name}】</span>消耗 1 顆戰技骰發動《精準攻擊》，擲出 1d${dieSides}(+${precisionBonus})！`,
              'border-amber-400 bg-amber-950/25'
            );
            buildPendingView(true);
          }
        });
      }

      /* 5. 戰爭牧師《導引打擊》：消耗引導神力 +10 命中 */
      if (attacker.faction === 'player' && attacker.classId === 'cleric' &&
        attacker.subclassId === 'war' && guidedStrikeBonus === 0 &&
        (attacker.resourcePool?.current || 0) >= 1) {
        actions.push({
          id: 'guided_strike',
          label: '⚔️ 導引打擊（引導神力 +10 命中）',
          tone: 'amber',
          onClick: () => {
            attacker.resourcePool.current = Math.max(0, attacker.resourcePool.current - 1);
            guidedStrikeBonus = 10;
            playSfx('click');
            addCombatLog(
              `<span class="text-amber-300 font-bold">⚔️【${attacker.name}】</span>消耗引導神力發動《導引打擊》，攻擊檢定 +10！`,
              'border-amber-400 bg-amber-950/30'
            );
            buildPendingView(false);
          }
        });
      }

      /* 6. 逸聞學院《語出驚人》：敵軍攻擊時，吟遊詩人用反應 + 1 激勵骰減去對方檢定結果 */
      if (attacker.faction === 'enemy' && cuttingWordsPenalty === 0 && !isCrit) {
        const loreBard = battleState.units.find(u =>
          u.faction === 'player' && !u.isDead && u.hp > 0 &&
          u.classId === 'bard' && u.subclassId === 'lore' &&
          u.hasReaction && !isIncapacitated(u) &&
          (u.resourcePool?.current || 0) >= 1 &&
          getUnitDistance(u, attacker) <= 12 &&
          hasLineOfSightBetweenUnits(u, attacker)
        );
        if (loreBard) {
          const cwSides = loreBard.resourcePool?.diceSides || (loreBard.level >= 5 ? 8 : 6);
          actions.push({
            id: 'cutting_words',
            label: `🗣️ ${loreBard.name.split(' · ')[0]} 語出驚人（反應 -1d${cwSides}）`,
            tone: 'purple',
            onClick: () => {
              loreBard.hasReaction = false;
              loreBard.resourcePool.current = Math.max(0, loreBard.resourcePool.current - 1);
              cuttingWordsPenalty = rollDie(cwSides);
              playSfx('dice');
              addCombatLog(
                `<span class="text-pink-300 font-bold">🎵【${loreBard.name}】</span>發動《語出驚人》擲出 1d${cwSides}(-${cuttingWordsPenalty})，削弱【${attacker.name}】命中檢定！`,
                'border-pink-400 bg-slate-900/75'
              );
              buildPendingView(true);
            }
          });
        }
      }

      /* 7. 勇氣學院《戰鬥激勵》：持有激勵骰被命中時反應加入 AC */
      if (isHit && !isCrit && combatInspireAcBonus === 0 && target.faction === 'player' &&
        target.hasReaction && !isIncapacitated(target)) {
        const ciIdx = target.statuses.findIndex(s => s.inspireDice && s.combatInspiration);
        if (ciIdx >= 0) {
          const ciSides = target.statuses[ciIdx].inspireSides || 6;
          actions.push({
            id: 'combat_inspiration_ac',
            label: `🛡️ 戰鬥激勵（反應 +1d${ciSides} AC）`,
            tone: 'amber',
            onClick: () => {
              target.hasReaction = false;
              target.statuses.splice(ciIdx, 1);
              combatInspireAcBonus = rollDie(ciSides);
              effectiveAC += combatInspireAcBonus;
              playSfx('dice');
              addCombatLog(
                `<span class="text-amber-300 font-bold">🛡️【${target.name}】</span>消耗《戰鬥激勵》1d${ciSides}(+${combatInspireAcBonus})，本次對抗 AC 升至 <b>${effectiveAC}</b>！`,
                'border-amber-400 bg-amber-950/25'
              );
              buildPendingView(true);
            }
          });
        }
      }

      /* 8. 《護盾術 Shield》：自身被攻擊命中時，消耗反應與法術位 AC +5 */
      const shieldAvail = isHit && !shieldUsedInPanel ? getShieldReactionAvailability(target) : null;
      if (shieldAvail) {
        actions.push({
          id: 'shield_spell',
          label: `🛡️ 護盾術（反應 + ${shieldAvail.slotLevel} 環，AC +5 → ${effectiveAC + 5}）`,
          tone: 'sky',
          onClick: () => {
            shieldUsedInPanel = true;
            applyShieldReactionCast(target, shieldAvail.skill, shieldAvail.slotLevel);
            effectiveAC = getEffectiveAC(target) + cov.coverBonus + combatInspireAcBonus;
            playSfx('heal');
            buildPendingView(false);
          }
        });
      }

      /* 9. 戰鬥大師《格擋 Parry》：受近戰攻擊命中時消耗反應 + 戰技骰減傷 1d8 + 敏捷 */
      const parrySkill = isHit && isMelee && parryReduction === 0 && target.faction === 'player'
        ? getAvailableManeuverReaction(target, 'f_maneuver_parry')
        : null;
      if (parrySkill) {
        const dexMod = target.stats?.dex || 0;
        actions.push({
          id: 'parry_maneuver',
          label: `🛡️ 格擋 Parry（反應 + 戰技骰，減傷 1d${parrySkill.diceSides || 8}${dexMod >= 0 ? `+${dexMod}` : dexMod}）`,
          tone: 'sky',
          onClick: () => {
            spendManeuverReaction(target, parrySkill);
            const parryDie = rollDie(parrySkill.diceSides || 8);
            parryReduction = Math.max(0, parryDie + dexMod);
            parryDetailNote = `-格擋(${parryDie}${dexMod >= 0 ? '+' : ''}${dexMod})`;
            playSfx('dice');
            addCombatLog(
              `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>發動《格擋》，消耗反應與戰技骰擲出 d${parrySkill.diceSides || 8}(${parryDie})${dexMod >= 0 ? `+${dexMod}` : dexMod}，預計減免 <b>${parryReduction}</b> 點近戰傷害！`,
              'border-sky-400 bg-slate-900/75'
            );
            buildPendingView(true);
          }
        });
      }

      /* 10. 統一「命中後可選觸發（Optional On-Hit）」開關與按鈕（命中時於確認結算前自選） */
      const onHitNotes = [];

      /* 10-1. 德魯伊《荊棘之鞭》拉近目標 2 格（預設開） */
      if (isPlayerAttacker && spec.pullDistance > 0 && isHit) {
        actions.push({
          id: 'thorn_whip_pull_toggle',
          label: `🌿 拉近目標 ${spec.pullDistance} 格（${pullEnabled ? '開 ✅' : '關 ✕'}）`,
          tone: pullEnabled ? 'emerald' : 'slate',
          active: pullEnabled,
          onClick: () => {
            pullEnabled = !pullEnabled;
            playSfx('click');
            buildPendingView(false);
          }
        });
        onHitNotes.push(`🌿拉近${spec.pullDistance}格:${pullEnabled ? '開' : '關'}`);
      }

      /* 10-2. 邪術師《斥力魔爆》推離目標 2 格 */
      if (isPlayerAttacker && spec.repellingBlast && isHit) {
        actions.push({
          id: 'repelling_blast_toggle',
          label: `💨 推離目標 2 格（${repellingEnabled ? '開 ✅' : '關 ✕'}）`,
          tone: repellingEnabled ? 'purple' : 'slate',
          active: repellingEnabled,
          onClick: () => {
            repellingEnabled = !repellingEnabled;
            playSfx('click');
            buildPendingView(false);
          }
        });
        onHitNotes.push(`💨推離2格:${repellingEnabled ? '開' : '關'}`);
      }

      /* 10-3. 聖武士《至聖斬》：近戰武器命中（含重擊）顯示 1 環 +2d8 / 2 環 +3d8（不死邪魔再 +1d8） */
      if (isPlayerAttacker && attacker.classId === 'paladin' && canSmiteThisAttack && isHit) {
        const smiteSlots = [1, 2, 3].filter(lvl => (attacker.spellSlots?.[lvl] || 0) > 0);
        const bonusUndeadFiend = ['undead', 'fiend'].includes(target.creatureType);
        smiteSlots.forEach(lvl => {
          const baseDice = 1 + lvl;
          const isSelected = selectedSmiteSlot === lvl;
          actions.push({
            id: `divine_smite_slot_${lvl}`,
            label: `✨ 至聖斬 ${lvl} 環 (+${baseDice}d8${bonusUndeadFiend ? '+1d8不死/邪魔' : ''}${isCrit ? ' ×2重擊' : ''} · 剩${attacker.spellSlots[lvl]})${isSelected ? ' ✅' : ''}`,
            tone: isSelected ? 'amber' : 'slate',
            active: isSelected,
            onClick: () => {
              selectedSmiteSlot = isSelected ? null : lvl;
              playSfx('click');
              buildPendingView(false);
            }
          });
        });
        if (selectedSmiteSlot) {
          onHitNotes.push(`✨至聖斬(${selectedSmiteSlot}環)`);
        }
      }

      /* 10-4. 武僧（散打宗）《散打技法》：疾風連擊命中 4 選 1 */
      if (isPlayerAttacker && spec.type === 'monk_flurry' && attacker.subclassId === 'open_hand' && isHit) {
        const ohOptions = [
          { val: 'prone', label: '🥋 散打：倒地（敏捷豁免）' },
          { val: 'push', label: '🥋 散打：推離 3 格（力量豁免）' },
          { val: 'no_react', label: '🥋 散打：封鎖反應' },
          { val: 'none', label: '🥋 散打：不附加' }
        ];
        ohOptions.forEach(opt => {
          const isSel = selectedOpenHand === opt.val;
          actions.push({
            id: `open_hand_${opt.val}`,
            label: `${opt.label}${isSel ? ' ✅' : ''}`,
            tone: isSel ? 'amber' : 'slate',
            active: isSel,
            onClick: () => {
              selectedOpenHand = opt.val;
              playSfx('click');
              buildPendingView(false);
            }
          });
        });
        if (selectedOpenHand !== 'none') {
          const mapName = { prone: '倒地', push: '推離3格', no_react: '封鎖反應' }[selectedOpenHand];
          onHitNotes.push(`🥋散打:${mapName}`);
        }
      }

      /* 10-5. 武僧《震懾拳 (Lv.5)》 & 四象宗《火蛇之牙》追加火焰傷 */
      if (isPlayerAttacker && attacker.classId === 'monk' && isHit) {
        const kiTotal = attacker.resourcePool?.current || 0;
        const kiUsedByPending = (stunningStrikeEnabled ? 1 : 0) + (fireSnakeBonusEnabled ? 1 : 0);
        const kiRem = kiTotal - kiUsedByPending;

        if (isMelee && (attacker.level || 3) >= 5 && !hasCondition(target, 'stunned') &&
          (stunningStrikeEnabled || kiRem >= 1)) {
          const kiDc = 8 + (attacker.profBonus || 3) + (attacker.stats?.wis || 0);
          actions.push({
            id: 'stunning_strike_toggle',
            label: `💫 震懾拳（1 氣 · DC ${kiDc} 體質豁免 · ${stunningStrikeEnabled ? '開 ✅' : '關 ✕'}）`,
            tone: stunningStrikeEnabled ? 'sky' : 'slate',
            active: stunningStrikeEnabled,
            onClick: () => {
              stunningStrikeEnabled = !stunningStrikeEnabled;
              playSfx('click');
              buildPendingView(false);
            }
          });
          if (stunningStrikeEnabled) onHitNotes.push('💫震懾拳(1氣)');
        }

        if (isUnarmedAttackSpec && attacker.statuses.some(s => s.fireSnakeReach) &&
          (fireSnakeBonusEnabled || kiRem >= 1)) {
          actions.push({
            id: 'fire_snake_bonus_toggle',
            label: `🔥 火蛇追加傷（1 氣 +${isCrit ? 2 : 1}d10 火焰 · ${fireSnakeBonusEnabled ? '開 ✅' : '關 ✕'}）`,
            tone: fireSnakeBonusEnabled ? 'amber' : 'slate',
            active: fireSnakeBonusEnabled,
            onClick: () => {
              fireSnakeBonusEnabled = !fireSnakeBonusEnabled;
              playSfx('click');
              buildPendingView(false);
            }
          });
          if (fireSnakeBonusEnabled) onHitNotes.push('🔥火蛇+1d10(1氣)');
        }
      }

      /* 10-6. 戰鬥大師《戰技附加》：武器命中後可選消耗 1 戰技骰附加（推撞／摔絆／威嚇／挑釁／機動／擾亂打擊） */
      if (learnedOnHitManeuvers.length > 0 && isHit && (attacker.resourcePool?.current || 0) >= 1) {
        const dieSides = attacker.resourcePool?.diceSides || 8;
        learnedOnHitManeuvers.forEach(maneuver => {
          const meta = ON_HIT_MANEUVER_META[maneuver.id];
          const isSel = selectedOnHitManeuverId === maneuver.id;
          actions.push({
            id: `onhit_maneuver_${maneuver.id}`,
            label: `${meta.icon} 戰技：${meta.short}（1 骰 +1d${dieSides}）${isSel ? ' ✅' : ''}`,
            tone: isSel ? 'amber' : 'slate',
            active: isSel,
            onClick: () => {
              selectedOnHitManeuverId = isSel ? null : maneuver.id;
              playSfx('click');
              buildPendingView(false);
            }
          });
        });
        if (selectedOnHitManeuverId) {
          onHitNotes.push(`⚔️戰技:${ON_HIT_MANEUVER_META[selectedOnHitManeuverId].short.split('（')[0]}`);
        }
      }

      /* 10-7. 遊俠（獵人）《群體破壞者》：命中後免費追加攻擊相鄰敵軍 */
      if (hordeBreakerCandidates.length > 0 && isHit) {
        const activeHbTarget = hordeBreakerCandidates.find(c => c.uid === hordeBreakerTargetUid) || null;
        actions.push({
          id: 'horde_breaker_toggle',
          label: activeHbTarget
            ? `🏹 群體破壞者：免費追擊【${activeHbTarget.name.split(' · ')[0]}】（開 ✅）`
            : `🏹 群體破壞者：免費追擊【${hordeBreakerCandidates[0].name.split(' · ')[0]}】（關 ✕）`,
          tone: activeHbTarget ? 'emerald' : 'slate',
          active: Boolean(activeHbTarget),
          onClick: () => {
            if (!activeHbTarget) {
              hordeBreakerTargetUid = hordeBreakerCandidates[0].uid;
            } else if (hordeBreakerCandidates.length > 1) {
              const idx = hordeBreakerCandidates.findIndex(c => c.uid === hordeBreakerTargetUid);
              hordeBreakerTargetUid = idx + 1 < hordeBreakerCandidates.length
                ? hordeBreakerCandidates[idx + 1].uid
                : null;
            } else {
              hordeBreakerTargetUid = null;
            }
            playSfx('click');
            buildPendingView(false);
          }
        });
        if (activeHbTarget) onHitNotes.push(`🏹群體破壞者➔${activeHbTarget.name.split(' · ')[0]}`);
      }

      /* 10-8. 盜賊《偷襲》：符合條件且命中時預設勾選，可取消以保留給本回合後續攻擊 */
      const canTriggerSneakNow = isPlayerAttacker && attacker.classId === 'rogue' &&
        sneakWeaponEligible && !attacker.sneakAttackUsedThisTurn &&
        !hasDisadv && (isSneakEligible || hasAdv || allyAdjacentToTarget) && isHit;
      if (canTriggerSneakNow) {
        const snkDice = attacker.sneakDiceCount || ((attacker.level || 3) >= 5 ? 3 : 2);
        actions.push({
          id: 'sneak_attack_toggle',
          label: `🗡️ 附加偷襲傷害（+${snkDice}d6${isCrit ? ' ×2重擊' : ''} · ${sneakAttackEnabled ? '開 ✅' : '關 ✕ 保留'}）`,
          tone: sneakAttackEnabled ? 'rose' : 'slate',
          active: sneakAttackEnabled,
          onClick: () => {
            sneakAttackEnabled = !sneakAttackEnabled;
            playSfx('click');
            buildPendingView(false);
          }
        });
        onHitNotes.push(`🗡️偷襲+${snkDice}d6:${sneakAttackEnabled ? '開' : '保留'}`);
      }

      const coverNote = cov.coverBonus > 0 ? `（含${cov.coverName} +${cov.coverBonus}）` : '';
      const parryNoteHtml = parryReduction > 0
        ? ` <span class="text-sky-300 font-bold">· 已發動格擋減傷 -${parryReduction}</span>`
        : '';
      const repelNoteHtml = onHitNotes.length > 0
        ? ` <span class="text-fuchsia-300 font-bold">· ${onHitNotes.join(' · ')}</span>`
        : '';
      const outcomeText = isCrit
        ? `💥 暫定重擊暴擊！（${totalAtk} vs AC ${effectiveAC}）`
        : isHit
          ? `✅ 暫定命中！（${totalAtk} ≥ AC ${effectiveAC}）`
          : shieldDeflected
            ? `🛡️ 暫定被護盾術偏轉未命中！（${totalAtk} < AC ${effectiveAC}）`
            : chosenDie === 1
              ? `❌ 自然 1 必失手！（vs AC ${effectiveAC}）`
              : `❌ 暫定未命中！（${totalAtk} < AC ${effectiveAC}）`;

      battleState.pendingRollResolution = {
        kind: 'attack_roll',
        badgeText: isPlayerAttacker ? '我方攻擊檢定 · 待確認' : '敵方攻擊檢定 · 待確認',
        dieLabel: '1D20',
        dieValue: chosenDie,
        dieTone: isCrit ? 'crit' : chosenDie === 1 ? 'fumble' : isHit ? 'positive' : 'negative',
        title: `${attacker.name} · ${spec.name} ➔ ${target.name}`,
        formulaHtml: `<code class="text-amber-200">${bonusBreakdown}</code> = <b class="text-white">${totalAtk}</b> vs 目標 AC <b class="text-sky-300">${effectiveAC}</b>${coverNote}${parryNoteHtml}${repelNoteHtml}`,
        outcomeText,
        outcomeTone: isHit ? (isPlayerAttacker ? 'positive' : 'negative') : (isPlayerAttacker ? 'negative' : 'positive'),
        actions,
        confirmButtons: [
          {
            id: 'confirm-roll',
            label: '✅ 確認結算',
            tone: 'confirm',
            onClick: () => {
              playSfx('click');
              finish(true);
            }
          }
        ]
      };
      renderAllBattleUI({ popD20Die: popDie });
      if (battleState.autoResolveSimpleRolls && actions.length === 0) {
        const pendingRef = battleState.pendingRollResolution;
        const autoSession = battleState.sessionId;
        setTimeout(() => {
          if (battleState.active && battleState.sessionId === autoSession && battleState.pendingRollResolution === pendingRef) {
            finish(true);
          }
        }, 450);
      }
    };

    buildPendingView(true);
  });

  if (!confirmed || !battleState.active) {
    return { hit: false, crit: false, dmg: 0 };
  }

  recalcAttackState();

  /* 《鏡影術 (Mirror Image)》：PHB 原版分身轉移（3 分身 6+、2 分身 8+、1 分身 11+，分身 AC = 10 + 敏） */
  const mirrorStatus = target.statuses?.find(s => s.id === 'mirror_image' && (s.mirrorImages || 0) > 0);
  if (mirrorStatus && !hasCondition(attacker, 'blinded') && !attacker.statuses?.some(s => s.seeInvisibility)) {
    const dupes = mirrorStatus.mirrorImages;
    const threshold = dupes >= 3 ? 6 : dupes === 2 ? 8 : 11;
    const redirectRoll = rollDie(20);
    if (redirectRoll >= threshold) {
      const dupeAC = 10 + (target.stats?.dex || 0);
      const hitDupe = chosenDie !== 1 && (isCrit || totalAtk >= dupeAC);
      if (hitDupe) {
        mirrorStatus.mirrorImages = Math.max(0, dupes - 1);
        if (mirrorStatus.mirrorImages <= 0) {
          target.statuses = target.statuses.filter(s => s !== mirrorStatus);
        } else {
          mirrorStatus.name = `鏡影術 (${mirrorStatus.mirrorImages} 分身)`;
        }
        playSfx('click');
        spawnFloatingText(target.x, target.y, `🪞分身碎裂 (剩${mirrorStatus.mirrorImages})`, 'text-sky-300');
        addCombatLog(
          `<span class="text-sky-300 font-bold">🪞【${target.name}】</span>《鏡影術》轉移檢定 1d20(${redirectRoll} ≥ ${threshold})！攻擊轉向幻象分身（命中 ${totalAtk} vs 分身 AC ${dupeAC}），擊碎 1 個分身（剩餘 <b>${mirrorStatus.mirrorImages}</b> 個），本體毫髮無傷！`,
          'border-sky-400 bg-sky-950/30'
        );
      } else {
        playSfx('click');
        spawnFloatingText(target.x, target.y, '🪞分身閃避', 'text-sky-300');
        addCombatLog(
          `<span class="text-sky-300 font-bold">🪞【${target.name}】</span>《鏡影術》轉移檢定 1d20(${redirectRoll} ≥ ${threshold})！攻擊轉向幻象分身（${totalAtk} vs 分身 AC ${dupeAC}），未擊中分身且本體無傷！`,
          'border-sky-400 bg-slate-900/75'
        );
      }
      return { hit: false, crit: false, dmg: 0, attackRoll: { natural: chosenDie, total: totalAtk } };
    }
  }

  if (!isHit) {
    if (attacker.faction === 'player') {
      attacker.lastAttackHitTargetUid = null;
      attacker.lastAttackWasCrit = false;
      attacker.lastAttackCanSmite = false;
    }
    playSfx('click');
    const missOutcome = shieldDeflected
      ? '護盾術偏轉未命中'
      : spec.halfDamageOnMiss
        ? '未命中（飛濺仍受半傷）'
        : `未命中（${cov.coverName}）`;
    updateD20Display(
      isPlayerAttacker ? chosenDie : totalAtk,
      `${attacker.name} · ${spec.name}`,
      isPlayerAttacker ? `${bonusBreakdown} = ${totalAtk} vs AC ${effectiveAC}` : `最終命中檢定：${totalAtk} vs AC ${effectiveAC}`,
      missOutcome,
      false,
      true
    );
    if (spec.halfDamageOnMiss && !spec.noDamage) {
      let splashRoll = rollDiceSet(spec.diceCount || 4, effectiveDiceSides);
      if (isSpellAttack) {
        const empSplash = await promptEmpoweredSpellReroll(attacker, splashRoll.rolls, effectiveDiceSides, `${spec.name}（飛濺半傷）`);
        splashRoll = { rolls: empSplash.rolls, total: empSplash.total };
      }
      const splashDmg = Math.floor(splashRoll.total / 2);
      let splashApplied = 0;
      let splashNote = '';
      if (splashDmg > 0) {
        splashApplied = applyDamageToUnit(attacker, target, splashDmg, effectiveDmgType, false, `《${spec.name}·飛濺半傷》`, {
          spellLevel: spec.slotLevel || spec.spellLevel || 2,
          spellSchool: spec.spellSchool || 'evocation',
          suppressResistLog: true
        });
        splashNote = formatDamageModifierNote(battleState.lastDamageInfo);
      }
      if (splashNote) {
        updateD20Display(
          isPlayerAttacker ? chosenDie : totalAtk,
          `${attacker.name} · ${spec.name}`,
          isPlayerAttacker ? `${bonusBreakdown} = ${totalAtk} vs AC ${effectiveAC}` : `最終命中檢定：${totalAtk} vs AC ${effectiveAC}`,
          `${missOutcome}｜飛濺造成 ${splashApplied} 點${effectiveDmgType}傷害${splashNote}`,
          false,
          true
        );
      }
      addCombatLog(
        `<span class="text-lime-300 font-bold">🧪【${attacker.name}】</span>《${spec.name}》未直接命中【${target.name}】（${totalAtk} vs AC ${effectiveAC}），但飛濺強酸仍造成初始傷害的一半：<code class="text-amber-200">${spec.diceCount}d${effectiveDiceSides}(${splashRoll.rolls.join('+')})÷2</code> = <b>${splashApplied}</b> 點${effectiveDmgType}傷害${splashNote}（無後續灼燒）！`,
        'border-lime-400 bg-slate-900/75'
      );
      return { hit: false, crit: false, dmg: splashApplied, attackRoll: { natural: chosenDie, total: totalAtk } };
    }
    playAttackSpecVfx({ attacker, target, spec, isHit: false, isCrit: false });
    spawnPixelFloatingText(
      target.x,
      target.y,
      shieldDeflected ? '護盾偏轉' : 'MISS',
      { variant: 'miss', colorClass: shieldDeflected ? 'text-sky-300' : '' }
    );
    if (shieldDeflected) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>的《護盾術》將【${attacker.name}】《${spec.name}》攻擊偏轉（${totalAtk} vs AC ${effectiveAC}），護盾術偏轉未命中！`,
        'border-sky-400 bg-slate-900/75'
      );
    } else if (isPlayerAttacker) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">⚔️【${attacker.name}】</span>《${spec.name}》攻擊【${target.name}】：<code class="text-amber-200">${bonusBreakdown}</code> = <b>${totalAtk}</b>（vs AC ${effectiveAC}${cov.coverBonus ? `含${cov.coverName}+${cov.coverBonus}` : ''}），未命中。`,
        'border-slate-700 bg-slate-900/60'
      );
    } else {
      addCombatLog(
        `<span class="text-slate-300">⚔️【${attacker.name}】</span>使用《${spec.name}》攻擊【${target.name}】，命中檢定結果 <b>${totalAtk}</b>（vs AC ${effectiveAC}${cov.coverBonus ? `含${cov.coverName}+${cov.coverBonus}` : ''}），未命中。`,
        'border-slate-700 bg-slate-900/60'
      );
    }
    const riposte = attacker.faction === 'enemy' && target.faction === 'player' && isMelee
      ? getAvailableManeuverReaction(target, 'f_maneuver_riposte')
      : null;
    if (riposte && target.basicAttack && !target.basicAttack.isSpell &&
      !target.basicAttack.isRangedSpell && !target.basicAttack.isRangedWeapon &&
      (target.basicAttack.range || 1) <= 1 &&
      await promptInlineReaction({
        dieValue: '⚔️',
        accent: 'amber',
        title: '觸發戰技：《反擊 (Riposte)》',
        bodyHtml: `敵軍 <b class="text-rose-300">${attacker.name}</b> 的近戰攻擊未能命中 <b class="text-sky-300">${target.name}</b>！是否消耗反應與 1 顆戰技骰立即反擊？`,
        confirmLabel: '⚔️ 發動反擊',
        cancelLabel: '保留反應'
      })) {
      spendManeuverReaction(target, riposte);
      addCombatLog(
        `<span class="text-amber-300 font-bold">⚔️【${target.name}】</span>消耗反應與戰技骰發動《反擊》！`,
        'border-amber-400 bg-amber-950/25'
      );
      await resolveSingleAttack(target, attacker, {
        ...target.basicAttack,
        name: `${target.basicAttack.name}（反擊）`,
        extraDice: { count: 1, sides: riposte.diceSides || 8 }
      }, false, false);
    }
    /* 獵人遊俠：巨人殺手（5 呎內大型／精英／頭目生物攻擊你時，無論命中與否消耗反應反擊） */
    if (attacker.faction === 'enemy' && target.faction === 'player' &&
      target.classId === 'ranger' && target.subclassId === 'hunter' &&
      target.hunterPrey === 'giant_killer' && target.hasReaction && !isIncapacitated(target) &&
      target.hp > 0 && !target.isDead && attacker.hp > 0 && !attacker.isDead &&
      getUnitDistance(attacker, target) <= 1 &&
      (attacker.size === 'large' || attacker.size === 'huge' || attacker.isBoss || attacker.isElite || (attacker.maxHp || 0) >= 35) &&
      target.basicAttack &&
      await promptInlineReaction({
        dieValue: '⚔️',
        accent: 'amber',
        title: '獵人反應：《巨人殺手 (Giant Killer)》',
        bodyHtml: `大型／強大敵軍 <b class="text-rose-300">${attacker.name}</b> 在 5 呎內攻擊 <b class="text-sky-300">${target.name}</b>！是否消耗反應立即回敬 1 次武器攻擊？`,
        confirmLabel: '⚔️ 發動巨人殺手反擊',
        cancelLabel: '保留反應'
      })) {
      target.hasReaction = false;
      await resolveSingleAttack(target, attacker, { ...target.basicAttack, name: `${target.basicAttack.name}（巨人殺手）` }, false, false);
    }
    return { hit: false, crit: false, dmg: 0, attackRoll: { natural: chosenDie, total: totalAtk } };
  }

  const mult = isCrit ? 2 : 1;
  /* 風暴領域牧師 Lv.2 引導神力：毀滅狂怒（閃電或雷鳴傷害骰直接取最大值） */
  let maximizeLightningThunder = false;
  if (!spec.noDamage && ['閃電', '雷鳴'].includes(effectiveDmgType) &&
    attacker.faction === 'player' && attacker.classId === 'cleric' &&
    attacker.subclassId === 'tempest' && (attacker.resourcePool?.current || 0) >= 1) {
    const wantsDestructive = await promptInlineReaction({
      dieValue: '⚡',
      accent: 'amber',
      title: '風暴領域引導神力：《毀滅狂怒 (Destructive Wrath)》',
      bodyHtml: `<b class="text-sky-300">${attacker.name}</b> 即將造成 ${(spec.diceCount || 1) * mult}d${effectiveDiceSides} ${effectiveDmgType}傷害，是否消耗 1 次引導神力使傷害骰直接取最大值（<b>${(spec.diceCount || 1) * mult * effectiveDiceSides}</b>）？`,
      confirmLabel: '⚡ 發動毀滅狂怒',
      cancelLabel: '正常擲骰'
    });
    if (wantsDestructive) {
      attacker.resourcePool.current = Math.max(0, attacker.resourcePool.current - 1);
      maximizeLightningThunder = true;
      addCombatLog(`<span class="text-sky-300 font-bold">⚡【${attacker.name}】</span>發動《毀滅狂怒》，${effectiveDmgType}傷害骰直接取最大值！`, 'border-sky-400 bg-slate-900/75');
    }
  }
  const maximizeWildMagic = isSpellAttack && !spec.noDamage && attacker.maximizeNextSpell;
  if (maximizeWildMagic) {
    attacker.maximizeNextSpell = false;
    attacker.statuses = attacker.statuses.filter(s => s.id !== 'wild_max_spell');
    addCombatLog(`<span class="text-fuchsia-300 font-bold">🌀【${attacker.name}】</span>狂野浪湧極大化生效，本次法術傷害骰全部取最大值！`, 'border-fuchsia-400 bg-slate-900/75');
  }
  let baseRoll = spec.noDamage
    ? { total: 0, rolls: [] }
    : (maximizeLightningThunder || maximizeWildMagic)
      ? {
          rolls: Array((spec.diceCount || 1) * mult).fill(effectiveDiceSides),
          total: (spec.diceCount || 1) * mult * effectiveDiceSides
        }
      : rollDamageDice(
          (spec.diceCount || 1) * mult,
          effectiveDiceSides,
          Boolean(spec.greatWeaponFighting && isMelee)
        );
  if (isSpellAttack && !spec.noDamage && baseRoll.rolls.length > 0) {
    const empRes = await promptEmpoweredSpellReroll(attacker, baseRoll.rolls, effectiveDiceSides, spec.name || '法術攻擊');
    baseRoll = { rolls: empRes.rolls, total: empRes.total };
  }
  let extraDmg = 0;
  let hexDamage = 0;
  const dmgParts = spec.noDamage
    ? []
    : [`${(spec.diceCount || 1) * mult}d${effectiveDiceSides}(${baseRoll.rolls.join('+')})`];

  /* 半獸人種族特性：《兇猛攻擊 (Savage Attacks)》：近戰武器重擊額外多擲 1 顆武器傷害骰 */
  if (isCrit && isMelee && isWeaponAttack && attacker.savageAttacks && !spec.noDamage) {
    const savageRoll = rollDie(effectiveDiceSides);
    extraDmg += savageRoll;
    dmgParts.push(`+兇猛重擊1d${effectiveDiceSides}(${savageRoll})`);
  }

  if (spec.extraDice) {
    const exR = rollDiceSet(spec.extraDice.count * mult, spec.extraDice.sides);
    extraDmg += exR.total;
    dmgParts.push(`+${spec.extraDice.count * mult}d${spec.extraDice.sides}(${exR.rolls.join('+')})${spec.extraDmgType || ''}`);
  }
  if (feintBonusDie > 0) {
    const feintRoll = rollDiceSet(1 * mult, feintBonusDie);
    extraDmg += feintRoll.total;
    dmgParts.push(`+佯攻戰技骰${1 * mult}d${feintBonusDie}(${feintRoll.rolls.join('+')})`);
  }
  /* 神恩 / 十字軍披風等附帶武器額外傷害骰 */
  if (isWeaponAttack) {
    attacker.statuses.filter(s => s.extraWeaponDice).forEach(status => {
      const extraRoll = rollDiceSet(status.extraWeaponDice.count * mult, status.extraWeaponDice.sides);
      extraDmg += extraRoll.total;
      dmgParts.push(`+${status.extraWeaponDice.count * mult}d${status.extraWeaponDice.sides}(${extraRoll.rolls.join('+')})${status.extraWeaponDice.dmgType || ''}`);
    });
  }
  /* 降咒（Bestow Curse）：目標受額外 1d8 暗蝕傷害 */
  if (target.statuses.some(s => s.cursedExtraDmg && s.sourceUid === attacker.uid)) {
    const curseRoll = rollDiceSet(1 * mult, 8);
    extraDmg += curseRoll.total;
    dmgParts.push(`+降咒${1 * mult}d8(${curseRoll.rolls.join('+')})暗蝕`);
  }
  /* 野豬／巨山羊荒野形態：衝鋒（本回合移動 ≥ 4 格命中附加傷害） */
  let triggeredCharge = false;
  if (isMelee && attacker.wildShapeBeast?.charge &&
    (attacker.movedTilesThisTurn || 0) >= attacker.wildShapeBeast.charge.minMove) {
    triggeredCharge = true;
    const ch = attacker.wildShapeBeast.charge;
    const chargeRoll = rollDiceSet(ch.extraDice.count * mult, ch.extraDice.sides);
    extraDmg += chargeRoll.total;
    dmgParts.push(`+衝鋒${ch.extraDice.count * mult}d${ch.extraDice.sides}(${chargeRoll.rolls.join('+')})`);
  }
  /* 四象宗火蛇之牙：依頂部 D20 結算區選擇消耗 1 氣額外造成 1d10 火焰傷害 */
  if (fireSnakeBonusEnabled && (attacker.resourcePool?.current || 0) >= 1) {
    attacker.resourcePool.current = Math.max(0, attacker.resourcePool.current - 1);
    const fsRoll = rollDiceSet(1 * mult, 10);
    extraDmg += fsRoll.total;
    dmgParts.push(`+火蛇${1 * mult}d10(${fsRoll.rolls.join('+')})火焰`);
  }

  /* 戰鬥大師命中附加戰技：依頂部 D20 結算區選擇消耗 1 戰技骰加傷 */
  let appliedOnHitManeuver = null;
  if (selectedOnHitManeuverId && (attacker.resourcePool?.current || 0) >= 1) {
    const manSkill = learnedOnHitManeuvers.find(m => m.id === selectedOnHitManeuverId);
    if (manSkill) {
      attacker.resourcePool.current = Math.max(0, attacker.resourcePool.current - 1);
      const dieSides = attacker.resourcePool.diceSides || 8;
      const manRoll = rollDiceSet(1 * mult, dieSides);
      extraDmg += manRoll.total;
      dmgParts.push(`+${manSkill.name.replace(/^戰技：/, '')}${1 * mult}d${dieSides}(${manRoll.rolls.join('+')})`);
      appliedOnHitManeuver = manSkill;
    }
  }

  /* 破邪之刃（Radiant Blade）：命中不死生物或邪魔額外造成 1d6 光耀傷害 */
  const radiantBonuses = isWeaponAttack && ['undead', 'fiend'].includes(target.creatureType)
    ? (attacker.equipmentBonuses?.radiantVsUndeadFiend || []).map(r => ({
        ...r,
        roll: rollDiceSet(r.count * mult, r.sides)
      }))
    : [];
  radiantBonuses.forEach(rb => {
    dmgParts.push(`+破邪${rb.count * mult}d${rb.sides}(${rb.roll.rolls.join('+')})光耀`);
  });

  /* 大地精／大地精隊長《軍陣優勢 (Martial Advantage)》：目標 1 格內有敵方未失能盟友額外 +2d6 / +3d6 */
  if (attacker.faction === 'enemy' && isWeaponAttack && (attacker.martialAdvantageDice || 0) > 0 &&
    !attacker.martialAdvantageUsedThisTurn && allyAdjacentToTarget) {
    attacker.martialAdvantageUsedThisTurn = true;
    const maRoll = rollDiceSet(attacker.martialAdvantageDice * mult, 6);
    extraDmg += maRoll.total;
    dmgParts.push(`+軍陣優勢${attacker.martialAdvantageDice * mult}d6(${maRoll.rolls.join('+')})`);
  }

  const elementalRolls = isWeaponAttack
    ? (attacker.equipmentBonuses?.extraElemDice || []).map(extra => ({
        ...extra,
        roll: rollDiceSet(extra.count * mult, extra.sides)
      }))
    : [];
  elementalRolls.forEach(extra => {
    dmgParts.push(`+裝備${extra.count * mult}d${extra.sides}(${extra.roll.rolls.join('+')})${extra.dmgType}`);
  });

  /* 盜賊《偷襲》：依頂部 D20 結算區開關決定是否本次附加，取消則保留給本回合後續攻擊 */
  if (isPlayerAttacker && attacker.classId === 'rogue' && sneakWeaponEligible && sneakAttackEnabled) {
    if (!attacker.sneakAttackUsedThisTurn && !hasDisadv && (isSneakEligible || hasAdv || allyAdjacentToTarget)) {
      const snkDice = attacker.sneakDiceCount || ((attacker.level || 3) >= 5 ? 3 : 2);
      const snkR = rollDiceSet(snkDice * mult, 6);
      extraDmg += snkR.total;
      dmgParts.push(`+偷襲${snkDice * mult}d6(${snkR.rolls.join('+')})`);
      attacker.sneakAttackUsedThisTurn = true;
    }
  }

  if (attacker.colossusSlayer && !attacker.colossusUsedThisTurn && target.hp < getEffectiveMaxHp(target)) {
    attacker.colossusUsedThisTurn = true;
    const colR = rollDiceSet(1 * mult, 8);
    extraDmg += colR.total;
    dmgParts.push(`+巨像${1 * mult}d8(${colR.rolls.join('+')})`);
  }

  if (target.statuses.some(s =>
    s.hexTarget && s.sourceUid === attacker.uid && (!s.weaponOnly || isWeaponAttack)
  )) {
    const hexR = rollDiceSet(1 * mult, 6);
    if (target.statuses.some(status => status.id === 'hexed' && status.sourceUid === attacker.uid)) {
      hexDamage += hexR.total;
    } else {
      extraDmg += hexR.total;
    }
    dmgParts.push(`+印記${1 * mult}d6(${hexR.rolls.join('+')})`);
  }

  const rageBonus = isMelee ? attacker.statuses.reduce((acc, s) => acc + (s.rageDmgBonus || 0), 0) : 0;
  const statusDamageBonus = attacker.statuses.reduce((sum, status) =>
    sum + (status.dmgBonus || 0) + (isWeaponAttack ? status.weaponDmgBonus || 0 : 0), 0);
  const equipmentDamageBonus = isWeaponAttack ? attacker.equipmentBonuses?.dmgBonus || 0 : 0;
  const viciousBonus = isWeaponAttack && isCrit && chosenDie === 20 ? (attacker.equipmentBonuses?.viciousCritBonus || 0) : 0;
  let dragonSlayerDmg = 0;
  if (isWeaponAttack && attacker.equipmentBonuses?.dragonSlayer &&
    (target.creatureType === 'dragon' || /龍|dragon/i.test(target.name || ''))) {
    const dsRoll = rollDiceSet(3 * mult, 6);
    dragonSlayerDmg = dsRoll.total;
    dmgParts.push(`+屠龍${3 * mult}d6(${dsRoll.rolls.join('+')})`);
  }
  const featDamageBonus = (sharpshooterActive ? 10 : 0) +
    (greatWeaponMasterActive ? 10 : 0);
  if (effectiveDmgMod) dmgParts.push(effectiveDmgMod > 0 ? `+${effectiveDmgMod}` : `${effectiveDmgMod}`);
  if (rageBonus) dmgParts.push(`+狂暴${rageBonus}`);
  if (statusDamageBonus) dmgParts.push(`+魔法增傷${statusDamageBonus}`);
  if (equipmentDamageBonus) dmgParts.push(`+裝備${equipmentDamageBonus}`);
  if (viciousBonus) dmgParts.push(`+惡毒重擊${viciousBonus}`);
  if (sharpshooterActive) dmgParts.push('+神射手10');
  if (greatWeaponMasterActive) dmgParts.push('+巨武器大師10');

  let rawTotal = baseRoll.total + extraDmg + effectiveDmgMod + rageBonus +
    statusDamageBonus + equipmentDamageBonus + viciousBonus + dragonSlayerDmg + featDamageBonus;

  /* 《衰弱射線 (Ray of Enfeeblement)》：目標以力量進行的武器攻擊傷害減半 */
  const isStrBasedWeaponAttack = isWeaponAttack && !isRangedWeaponAttack && !spec.finesse && !spec.isMartialArtsStrike;
  if (isStrBasedWeaponAttack && attacker.statuses?.some(s => s.halfStrWeaponDamage) && rawTotal > 0) {
    rawTotal = Math.max(1, Math.floor(rawTotal / 2));
    dmgParts.push('÷2(衰弱射線)');
  }

  /* 勇氣學院戰鬥激勵：若武器命中後仍持有戰鬥激勵骰，可消耗並加入武器傷害 */
  if (isWeaponAttack && attacker.faction === 'player') {
    const ciDmgIdx = attacker.statuses.findIndex(s => s.inspireDice && s.combatInspiration);
    if (ciDmgIdx >= 0) {
      const ciSides = attacker.statuses[ciDmgIdx].inspireSides || 6;
      const wantsCiDmg = await promptInlineReaction({
        dieValue: '🎵',
        accent: 'amber',
        title: '勇氣學院：《戰鬥激勵》追加武器傷害',
        bodyHtml: `<b class="text-sky-300">${attacker.name}</b> 武器攻擊命中！是否消耗激勵骰額外追加 <b>1d${ciSides}</b> 武器傷害？`,
        confirmLabel: `🎵 消耗激勵 (+1d${ciSides} 傷)`,
        cancelLabel: '保留激勵骰'
      });
      if (wantsCiDmg) {
        attacker.statuses.splice(ciDmgIdx, 1);
        const ciRoll = rollDie(ciSides);
        rawTotal += ciRoll;
        dmgParts.push(`+戰鬥激勵1d${ciSides}(${ciRoll})`);
      }
    }
  }

  /* 戰鬥大師：格擋（Parry）— 若已於擲骰結算區發動則立即套用減傷 */
  if (parryReduction > 0) {
    rawTotal = Math.max(0, rawTotal - parryReduction);
    if (parryDetailNote) dmgParts.push(parryDetailNote);
  }

  /* 盜賊 Lv.5：直覺閃避（Uncanny Dodge — 反應令可見攻擊者命中傷害減半） */
  if (target.faction === 'player' && target.classId === 'rogue' &&
    (target.level || 3) >= 5 && target.hasReaction && !isIncapacitated(target) &&
    rawTotal > 0 && !hasCondition(attacker, 'invisible') &&
    await promptInlineReaction({
      dieValue: '🥷',
      accent: 'sky',
      title: '盜賊 Lv.5 反應：《直覺閃避 (Uncanny Dodge)》',
      bodyHtml: `<b class="text-rose-300">${attacker.name}</b> 命中 <b class="text-sky-300">${target.name}</b>（原傷害 <b>${rawTotal}</b> 點）。是否消耗反應使本次傷害減半（降至 <b>${Math.floor(rawTotal / 2)}</b> 點）？`,
      confirmLabel: '🛡️ 發動直覺閃避 (傷害減半)',
      cancelLabel: '保留反應'
    })) {
    target.hasReaction = false;
    rawTotal = Math.floor(rawTotal / 2);
    dmgParts.push('÷2(直覺閃避)');
    addCombatLog(
      `<span class="text-sky-300 font-bold">🥷【${target.name}】</span>發動 Lv.5《直覺閃避》，消耗反應將本次傷害減半為 <b>${rawTotal}</b> 點！`,
      'border-sky-400 bg-slate-900/75'
    );
  }

  /* 武僧 Lv.3：撥擋飛箭（Deflect Missiles） */
  let deflectedToZero = false;
  if (isRangedWeaponAttack && target.faction === 'player' && target.classId === 'monk' &&
    (target.level || 3) >= 3 && target.hasReaction && !isIncapacitated(target) && rawTotal > 0 &&
    await promptInlineReaction({
      dieValue: '🖐️',
      accent: 'amber',
      title: '武僧反應：《撥擋飛箭 (Deflect Missiles)》',
      bodyHtml: `<b class="text-sky-300">${target.name}</b> 被遠程武器命中（原傷害 <b>${rawTotal}</b> 點）。是否消耗反應減傷 <b>1d10 + 敏捷 + 武僧等級</b>？`,
      confirmLabel: '🖐️ 撥擋飛箭',
      cancelLabel: '保留反應'
    })) {
    target.hasReaction = false;
    const deflectRoll = rollDie(10);
    const deflectReduce = Math.max(0, deflectRoll + (target.stats?.dex || 0) + (target.level || 3));
    rawTotal = Math.max(0, rawTotal - deflectReduce);
    dmgParts.push(`-撥擋飛箭(${deflectReduce})`);
    addCombatLog(
      `<span class="text-orange-300 font-bold">🖐️【${target.name}】</span>發動《撥擋飛箭》，擲出 1d10(${deflectRoll}) + 敏 + 等級，減少 <b>${deflectReduce}</b> 點遠程傷害（剩餘 ${rawTotal} 點）！`,
      'border-orange-400 bg-slate-900/75'
    );
    if (rawTotal === 0) deflectedToZero = true;
  }

  const hadAgathysTempHp = (target.tempHp || 0) > 0 &&
    target.statuses.some(s => s.id === 'agathys' && s.thornsDmg);
  const spellMeta = {
    ...(isSpellAttack && !spec.isCantrip
      ? { spellLevel: spec.slotLevel || spec.spellLevel || 0, spellSchool: spec.spellSchool || null }
      : {}),
    isRangedWeapon: Boolean(isRangedWeaponAttack),
    isThrownAttack: Boolean(spec.isThrownAttack),
    suppressResistLog: true
  };
  playAttackSpecVfx({ attacker, target, spec, isHit: true, isCrit });
  let applied = spec.noDamage
    ? 0
    : applyDamageToUnit(attacker, target, rawTotal, effectiveDmgType, isCrit, `《${skillOrName(spec)}》`, spellMeta);
  const mainDmgInfo = spec.noDamage ? null : battleState.lastDamageInfo;
  const attackResistNotes = [];
  const extraDamageTypes = [];
  const recordExtraDmgType = (typeLabel) => {
    const norm = normalizeDamageType(typeLabel);
    const baseNorm = normalizeDamageType(effectiveDmgType || spec.dmgType || '物理');
    if (norm && norm !== baseNorm && !extraDamageTypes.includes(norm)) {
      extraDamageTypes.push(norm);
    }
  };
  const mainResistNote = formatDamageModifierNote(mainDmgInfo);
  if (mainResistNote) attackResistNotes.push(mainResistNote);

  /* 聖武士《至聖斬》：依頂部 D20 結算區所選法術位一併結算光耀傷害 */
  if (selectedSmiteSlot && attacker.spellSlots && (attacker.spellSlots[selectedSmiteSlot] || 0) > 0 && target.hp > 0 && !target.isDead) {
    attacker.spellSlots[selectedSmiteSlot] = Math.max(0, attacker.spellSlots[selectedSmiteSlot] - 1);
    attacker.divineSmiteUsedAttackSequence = attacker.lastAttackSequence;
    const baseSmiteDice = 1 + selectedSmiteSlot;
    const bonusUndeadOrFiend = ['undead', 'fiend'].includes(target.creatureType) ? 1 : 0;
    const smiteDiceTotal = (baseSmiteDice + bonusUndeadOrFiend) * mult;
    const smiteRoll = rollDiceSet(smiteDiceTotal, 8);
    const smiteApplied = applyDamageToUnit(attacker, target, smiteRoll.total, '光耀', isCrit, '《至聖斬》', { suppressResistLog: true });
    const smiteNote = formatDamageModifierNote(battleState.lastDamageInfo);
    if (smiteNote) attackResistNotes.push(`至聖斬${smiteNote}`);
    if (smiteApplied > 0) recordExtraDmgType('光耀');
    applied += smiteApplied;
    dmgParts.push(`+至聖斬${smiteDiceTotal}d8(${smiteRoll.rolls.join('+')})光耀`);
    addCombatLog(
      `<span class="text-amber-300 font-bold">✨【${attacker.name}】</span>消耗 ${selectedSmiteSlot} 環法術位發動《至聖斬》（${smiteDiceTotal}d8${bonusUndeadOrFiend ? ' 含不死/邪魔+1d8' : ''}），追加 <b>${smiteApplied}</b> 點光耀傷害${smiteNote}！`,
      'border-amber-400 bg-amber-950/30'
    );
  }

  /* 破邪之刃額外光耀傷 */
  radiantBonuses.forEach(rb => {
    if (target.hp > 0 && !target.isDead) {
      const rbApplied = applyDamageToUnit(attacker, target, rb.roll.total, '光耀', isCrit, '《破邪之刃》');
      if (rbApplied > 0) recordExtraDmgType('光耀');
      applied += rbApplied;
      const rbNote = formatDamageModifierNote(battleState.lastDamageInfo);
      if (rbNote) attackResistNotes.push(`光耀${rbNote}`);
    }
  });

  /* 奪命劍（Sword of Life Stealing）：自然 20 對非不死／非構裝目標額外 +10 暗蝕並獲得 10 暫時 HP */
  if (isWeaponAttack && chosenDie === 20 && (attacker.equipmentBonuses?.lifeStealing || 0) > 0 &&
    !['undead', 'construct'].includes(target.creatureType) && target.hp > 0 && !target.isDead) {
    const stealAmt = attacker.equipmentBonuses.lifeStealing;
    const stealApplied = applyDamageToUnit(attacker, target, stealAmt, '暗蝕', false, '《奪命劍》', { suppressResistLog: true });
    const stealNote = formatDamageModifierNote(battleState.lastDamageInfo);
    if (stealNote) attackResistNotes.push(`奪命劍${stealNote}`);
    if (stealApplied > 0) recordExtraDmgType('暗蝕');
    applied += stealApplied;
    attacker.tempHp = Math.max(attacker.tempHp || 0, stealAmt);
    dmgParts.push(`+奪命劍${stealAmt}暗蝕`);
    spawnFloatingText(attacker.x, attacker.y, `+${stealAmt} 暫時HP`, 'text-fuchsia-300');
    addCombatLog(
      `<span class="text-fuchsia-300 font-bold">🩸【${attacker.name}】</span>《奪命劍》自然 20 汲魂，額外造成 <b>${stealApplied}</b> 點暗蝕傷害${stealNote}並獲得 <b>${stealAmt}</b> 點暫時生命值！`,
      'border-fuchsia-400 bg-fuchsia-950/30'
    );
  }

  /* 火元素《火焰形態》：近戰受擊時對 5 呎內攻擊者反彈 1d10 火焰傷 */
  if (isMelee && isWithinFiveFeet && target.fireFormThorns && attacker.hp > 0 && !attacker.isDead) {
    const thornsRoll = rollDiceSet(target.fireFormThorns.count || 1, target.fireFormThorns.sides || 10);
    const thornsApplied = applyDamageToUnit(target, attacker, thornsRoll.total, '火焰', false, '《火焰形態反傷》', { suppressResistLog: true });
    const thornsNote = formatDamageModifierNote(battleState.lastDamageInfo);
    addCombatLog(
      `<span class="text-orange-400 font-bold">🔥【${target.name}】</span>的《火焰形態》灼燒近身攻擊的【${attacker.name}】，反傷 <b>${thornsApplied}</b> 點火焰傷害${thornsNote}！`,
      'border-orange-500 bg-rose-950/30'
    );
  }

  /* 特殊投擲武器：捕網（Net）— 命中大型或更小生物使其陷入束縛（DC 10 力量檢定掙脫） */
  if (spec.netRestrain && target.hp > 0 && !target.isDead) {
    if (target.size === 'huge' || target.size === 'gargantuan') {
      addCombatLog(`<span class="text-slate-400">🕸️【${target.name}】</span>體型過大，免疫《捕網》束縛！`, 'border-slate-600 bg-slate-900/75');
    } else {
      target.statuses = target.statuses.filter(s => s.id !== 'net_restrained');
      target.statuses.push({
        id: 'net_restrained',
        name: '🕸️捕網束縛 (DC 10 力量掙脫)',
        duration: 99,
        restrained: true,
        rooted: true,
        escapeDc: 10,
        incomingAdvantage: true,
        attackDisadvantage: true,
        dexSaveDisadvantage: true
      });
      spawnFloatingText(target.x, target.y, '捕網束縛！', 'text-amber-300');
      addCombatLog(
        `<span class="text-amber-300 font-bold">🕸️【${attacker.name}】</span>投擲《捕網》命中【${target.name}】，目標陷入<b>束縛（Restrained）</b>（主要動作過 DC 10 力量檢定可掙脫）！`,
        'border-amber-400 bg-amber-950/25'
      );
    }
  }

  /* 撥擋飛箭傷害歸零：可花 1 氣反擲回去 */
  if (deflectedToZero && (target.resourcePool?.current || 0) >= 1 &&
    attacker.hp > 0 && !attacker.isDead &&
    getUnitDistance(target, attacker) <= 12 &&
    await promptInlineReaction({
      dieValue: '🏹',
      accent: 'amber',
      title: '撥擋飛箭：反擲飛箭（消耗 1 氣）',
      bodyHtml: `飛箭傷害已降至 0！是否由 <b class="text-sky-300">${target.name}</b> 消耗 1 點真氣將飛箭反擲回 <b class="text-rose-300">${attacker.name}</b>？`,
      confirmLabel: '🏹 消耗 1 氣反擲',
      cancelLabel: '不反擲'
    })) {
    target.resourcePool.current = Math.max(0, target.resourcePool.current - 1);
    await resolveSingleAttack(target, attacker, {
      id: 'mk_deflect_throw',
      name: '撥擋反擲',
      type: 'attack',
      range: 12,
      isWeaponAttack: true,
      isRangedWeapon: true,
      atkMod: (target.profBonus || 2) + (target.stats?.dex || 0),
      diceCount: 1,
      diceSides: target.martialArtsDie || (target.level >= 5 ? 6 : 4),
      dmgMod: target.stats?.dex || 0,
      dmgType: '穿刺'
    }, false, false);
  }
  elementalRolls.forEach(extra => {
    const elemApplied = applyDamageToUnit(
      attacker,
      target,
      extra.roll.total,
      extra.dmgType,
      isCrit,
      `《${skillOrName(spec)}／裝備附傷》`
    );
    if (elemApplied > 0) recordExtraDmgType(extra.dmgType);
    applied += elemApplied;
    const elemNote = formatDamageModifierNote(battleState.lastDamageInfo);
    if (elemNote) attackResistNotes.push(`${extra.dmgType}${elemNote}`);
  });
  if (hexDamage > 0 && target.hp > 0 && !target.isDead) {
    const hexApplied = applyDamageToUnit(attacker, target, hexDamage, '死靈', false, '《妖火詛咒》');
    if (hexApplied > 0) recordExtraDmgType('暗蝕');
    applied += hexApplied;
    const hexNote = formatDamageModifierNote(battleState.lastDamageInfo);
    if (hexNote) attackResistNotes.push(`暗蝕${hexNote}`);
  }
  if (spec.healOnHitFraction && applied > 0 && attacker.hp > 0 && !attacker.isDead) {
    applyHealToUnit(attacker, attacker, Math.floor(applied * spec.healOnHitFraction), spec.name);
  }
  if (attacker.faction === 'player') {
    attacker.lastAttackHitTargetUid = target.uid;
    attacker.lastAttackWasCrit = isCrit;
    attacker.lastAttackCanSmite = canSmiteThisAttack;
  }

  if (spec.applyStatusOnHit && target.hp > 0 && !target.isDead) {
    target.statuses = target.statuses.filter(s => s.id !== spec.applyStatusOnHit.id);
    target.statuses.push({ ...spec.applyStatusOnHit, sourceUid: attacker.uid });
  }

  /* 斥力魔爆（Repelling Blast）：依玩家於擲骰結算區設定之開關，推離最多 10 呎（2 格，受石柱與單位阻擋，支援多格生物） */
  if (spec.repellingBlast && repellingEnabled && target.hp > 0 && !target.isDead) {
    const pushed = computeHexPushDestination(attacker.x, attacker.y, target.x, target.y, 2, target);
    if (pushed.pushedSteps > 0) {
      target.x = pushed.x;
      target.y = pushed.y;
      spawnFloatingText(target.x, target.y, `斥力擊退 ${pushed.pushedSteps} 格`, 'text-fuchsia-300');
      addCombatLog(
        `<span class="text-fuchsia-300 font-bold">💥【${attacker.name}】</span>《斥力魔爆》將【${target.name}】擊退 ${pushed.pushedSteps} 格！`,
        'border-fuchsia-400 bg-slate-900/75'
      );
      await triggerZoneEffectsOnUnit(target, '被斥力魔爆擊退踏入領域');
    }
  }

  /* 提夫林種族反應：《煉獄遺澤：2 環地獄叱喝 (0 法術位，3d10 火焰，每長休 1 次)》 */
  if (applied > 0 && attacker.faction === 'enemy' && target.faction === 'player' &&
    target.infernalLegacy && (target.infernalRebukeRemaining || 0) > 0 &&
    target.hp > 0 && !target.isDead && attacker.hp > 0 && !attacker.isDead &&
    target.hasReaction && !isIncapacitated(target) &&
    getUnitDistance(target, attacker) <= 12 &&
    hasLineOfSightBetweenUnits(target, attacker)) {
    const infernalDc = 8 + (target.profBonus || 2) + (target.stats?.cha || 0);
    if (await promptInlineReaction({
      dieValue: '🔥',
      accent: 'amber',
      title: '提夫林種族反應：《煉獄遺澤 · 2 環地獄叱喝》',
      bodyHtml: `<b class="text-rose-300">${attacker.name}</b> 傷害了 <b class="text-sky-300">${target.name}</b>！是否消耗反應發動《煉獄遺澤》（<b>0 法術位</b>，每長休 1 次），免費施放 2 環《地獄叱喝》迫使對方過 DC ${infernalDc} 敏捷豁免受 <b>3d10</b> 火焰傷害（成功減半）？`,
      confirmLabel: '🔥 免費施放 2 環地獄叱喝 (3d10 火)',
      cancelLabel: '保留反應'
    })) {
      target.hasReaction = false;
      target.infernalRebukeRemaining = Math.max(0, (target.infernalRebukeRemaining || 1) - 1);
      await applySavingEffectOnTarget(target, attacker, {
        name: '地獄叱喝（提夫林煉獄遺澤 · 2環）',
        isSpell: true,
        saveStat: 'dex',
        saveDc: infernalDc,
        diceCount: 3,
        diceSides: 10,
        dmgType: '火焰',
        halfOnSave: true,
        spellLevel: 2,
        spellSchool: 'evocation'
      });
    }
  }

  /* 邪術師反應：《地獄叱喝 (Hellish Rebuke)》— 被 60 呎內可見敵軍傷害時以反應反擊 */
  if (applied > 0 && attacker.faction === 'enemy' && target.faction === 'player' &&
    target.hp > 0 && !target.isDead && attacker.hp > 0 && !attacker.isDead &&
    target.hasReaction && !isIncapacitated(target) &&
    getUnitDistance(target, attacker) <= 12 &&
    hasLineOfSightBetweenUnits(target, attacker)) {
    const hrSkill = target.skills?.find(s => s.id === 'hellish_rebuke' || s.spellKey === 'hellish_rebuke');
    const hrSlotLevel = hrSkill ? getAvailableShieldSpellSlot(target, hrSkill) : null;
    if (hrSkill && hrSlotLevel && await promptInlineReaction({
      dieValue: '🔥',
      accent: 'amber',
      title: '邪術師反應：《地獄叱喝 (Hellish Rebuke)》',
      bodyHtml: `<b class="text-rose-300">${attacker.name}</b> 傷害了 <b class="text-sky-300">${target.name}</b>！是否消耗反應與 <b>${hrSlotLevel} 環契約法術位</b> 施放《地獄叱喝》，迫使對方過敏捷豁免受 <b>${1 + hrSlotLevel}d10</b> 火焰傷害（成功減半）？`,
      confirmLabel: `🔥 施放地獄叱喝 (${1 + hrSlotLevel}d10 火)`,
      cancelLabel: '保留反應'
    })) {
      target.hasReaction = false;
      target.spellSlots[hrSlotLevel] = Math.max(0, (target.spellSlots[hrSlotLevel] || 0) - 1);
      await applySavingEffectOnTarget(target, attacker, {
        name: '地獄叱喝',
        saveStat: 'dex',
        saveDc: hrSkill.saveDc || (8 + (target.profBonus || 2) + (target.stats?.cha || 0)),
        diceCount: 1 + hrSlotLevel,
        diceSides: 10,
        dmgType: '火焰',
        halfOnSave: true,
        spellLevel: hrSlotLevel,
        spellSchool: 'evocation'
      });
    }
  }

  /* 獵人遊俠：巨人殺手（被 5 呎內大型／精英／頭目生物命中後消耗反應反擊） */
  if (attacker.faction === 'enemy' && target.faction === 'player' &&
    target.classId === 'ranger' && target.subclassId === 'hunter' &&
    target.hunterPrey === 'giant_killer' && target.hasReaction && !isIncapacitated(target) &&
    target.hp > 0 && !target.isDead && attacker.hp > 0 && !attacker.isDead &&
    getUnitDistance(attacker, target) <= 1 &&
    (attacker.size === 'large' || attacker.size === 'huge' || attacker.isBoss || attacker.isElite || (attacker.maxHp || 0) >= 35) &&
    target.basicAttack &&
    await promptInlineReaction({
      dieValue: '⚔️',
      accent: 'amber',
      title: '獵人反應：《巨人殺手 (Giant Killer)》',
      bodyHtml: `大型／強大敵軍 <b class="text-rose-300">${attacker.name}</b> 在 5 呎內攻擊 <b class="text-sky-300">${target.name}</b>！是否消耗反應立即回敬 1 次武器攻擊？`,
      confirmLabel: '⚔️ 發動巨人殺手反擊',
      cancelLabel: '保留反應'
    })) {
    target.hasReaction = false;
    await resolveSingleAttack(target, attacker, { ...target.basicAttack, name: `${target.basicAttack.name}（巨人殺手）` }, false, false);
  }

  /* 荊棘之鞭等拉近位移效果（依頂部 D20 結算區開關決定，支援多格生物） */
  if (spec.pullDistance > 0 && pullEnabled && target.hp > 0 && !target.isDead) {
    if (target.size === 'huge') {
      addCombatLog(`<span class="text-slate-400">🌿【${target.name}】</span>為巨型生物，不受《${spec.name}》拉近位移影響。`, 'border-slate-700 bg-slate-900/60');
    } else {
      const pulled = computeHexPullDestination(attacker.x, attacker.y, target.x, target.y, spec.pullDistance, target);
      if (pulled.pulledSteps > 0) {
        target.x = pulled.x;
        target.y = pulled.y;
        spawnFloatingText(target.x, target.y, `拉近 ${pulled.pulledSteps} 格`, 'text-emerald-300');
        addCombatLog(
          `<span class="text-emerald-300 font-bold">🌿【${target.name}】</span>被《${spec.name}》拉近 ${pulled.pulledSteps} 格！`,
          'border-emerald-400 bg-slate-900/75'
        );
        await triggerZoneEffectsOnUnit(target, '被拉近踏入領域');
      }
    }
  }

  /* 武僧（散打宗）《散打技法》：依頂部 D20 結算區選擇直接執行 */
  if (selectedOpenHand !== 'none' && target.hp > 0 && !target.isDead) {
    const kiDc = spec.saveDc || (8 + (attacker.profBonus || 2) + (attacker.stats?.wis || 0));
    if (selectedOpenHand === 'no_react') {
      target.statuses = target.statuses.filter(status => status.id !== 'no_reactions');
      target.statuses.push({ id: 'no_reactions', name: '無法使用反應', duration: 2, noReactions: true, sourceUid: attacker.uid });
      target.hasReaction = false;
      addCombatLog(`<span class="text-orange-300 font-bold">🥋【${attacker.name}】</span>散打技法使【${target.name}】至下回合結束前無法執行反應！`, 'border-orange-400 bg-slate-900/75');
    } else if (selectedOpenHand === 'prone') {
      await applySavingEffectOnTarget(attacker, target, {
        name: '散打技法：倒地',
        saveStat: 'dex',
        saveDc: kiDc,
        diceCount: 0,
        applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
      });
    } else if (selectedOpenHand === 'push') {
      await applySavingEffectOnTarget(attacker, target, {
        name: '散打技法：推離',
        saveStat: 'str',
        saveDc: kiDc,
        diceCount: 0,
        pushDistance: 3
      });
    }
  }

  /* 戰鬥大師《戰技附加》：依頂部 D20 結算區所選戰技結算控制／位移／狀態效果 */
  if (appliedOnHitManeuver && target.hp > 0 && !target.isDead) {
    const manDc = appliedOnHitManeuver.saveDc ||
      (8 + (attacker.profBonus || 2) + Math.max(attacker.stats?.str || 0, attacker.stats?.dex || 0));
    if (appliedOnHitManeuver.id === 'f_maneuver_distracting') {
      target.statuses = target.statuses.filter(s => s.id !== 'distracted');
      target.statuses.push({ id: 'distracted', name: '擾亂 (下次被攻優勢)', duration: 2, nextAttackAdvantage: true, sourceUid: attacker.uid });
      addCombatLog(`<span class="text-amber-300 font-bold">👁️【${attacker.name}】</span>《擾亂打擊》生效，下一次對【${target.name}】的攻擊檢定獲得優勢！`, 'border-amber-400 bg-slate-900/75');
    } else if (appliedOnHitManeuver.id === 'f_maneuver_push') {
      await applySavingEffectOnTarget(attacker, target, { name: '推撞攻擊', saveStat: 'str', saveDc: manDc, diceCount: 0, pushDistance: 3 });
    } else if (appliedOnHitManeuver.id === 'f_maneuver_trip') {
      await applySavingEffectOnTarget(attacker, target, {
        name: '摔絆攻擊', saveStat: 'str', saveDc: manDc, diceCount: 0,
        applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
      });
    } else if (appliedOnHitManeuver.id === 'f_maneuver_menacing') {
      await applySavingEffectOnTarget(attacker, target, {
        name: '威嚇攻擊', saveStat: 'wis', saveDc: manDc, diceCount: 0,
        applyStatus: { id: 'frightened', name: '恐懼', duration: 2, frightened: true }
      });
    } else if (appliedOnHitManeuver.id === 'f_maneuver_goading') {
      await applySavingEffectOnTarget(attacker, target, {
        name: '挑釁攻擊', saveStat: 'wis', saveDc: manDc, diceCount: 0,
        applyStatus: { id: 'goaded', name: '受挑釁 (攻他者劣勢)', duration: 2, goaded: true }
      });
    } else if (appliedOnHitManeuver.id === 'f_maneuver_maneuvering') {
      const allies = getManeuveringAllies(attacker);
      if (allies.length > 0) {
        attacker._pendingManeuverAllyContext = {
          skillId: appliedOnHitManeuver.id,
          targetUid: target.uid,
          targetName: target.name
        };
      }
    }
  }

  /* 野豬／巨山羊衝鋒倒地豁免 */
  if (triggeredCharge && target.hp > 0 && !target.isDead) {
    await applySavingEffectOnTarget(attacker, target, {
      name: '野獸衝鋒',
      saveStat: 'str',
      saveDc: attacker.wildShapeBeast.charge.saveDc || 11,
      diceCount: 0,
      applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
    });
  }

  /* 豹／獅撲擊（移動 20 呎後利爪命中 -> 力量豁免倒地並可附贈追加啃咬） */
  if (spec.isPounceClaw && attacker.wildShapeBeast?.pounce &&
    (attacker.movedTilesThisTurn || 0) >= attacker.wildShapeBeast.pounce.minMove &&
    target.hp > 0 && !target.isDead) {
    const pounceRes = await applySavingEffectOnTarget(attacker, target, {
      name: '野獸撲擊',
      saveStat: 'str',
      saveDc: attacker.wildShapeBeast.pounce.saveDc || 12,
      diceCount: 0,
      applyStatus: { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
    });
    if (!pounceRes.saved && attacker.hasBonusAction && target.hp > 0 && !target.isDead) {
      const biteSkill = (attacker.skills || []).find(s => s.id === 'ws_panther_bite' || s.id === 'ws_lion_bite' || s.id === 'comp_panther_bite');
      if (biteSkill && await promptInlineReaction({
        dieValue: '🐾',
        accent: 'amber',
        title: '野獸特性：《撲擊》附贈啃咬',
        bodyHtml: `<b class="text-rose-300">${target.name}</b> 被撲倒在地！是否消耗附贈動作立即追加 1 次《${biteSkill.name}》？`,
        confirmLabel: '🐾 追加啃咬',
        cancelLabel: '保留附贈動作'
      })) {
        attacker.hasBonusAction = false;
        await resolveSingleAttack(attacker, target, biteSkill, false, false);
      }
    }
  }

  /* 巨毒蛇／巨黃蜂／巨蜘蛛命中毒素豁免傷害 */
  if (spec.saveExtraDamage && target.hp > 0 && !target.isDead) {
    await applySavingEffectOnTarget(attacker, target, {
      name: `${spec.name}（毒素）`,
      saveStat: spec.saveStat || 'con',
      saveDc: spec.saveDc || 11,
      diceCount: spec.saveExtraDamage.diceCount,
      diceSides: spec.saveExtraDamage.diceSides,
      dmgType: spec.saveExtraDamage.dmgType || '毒素',
      halfOnSave: Boolean(spec.saveExtraDamage.halfOnSave)
    });
  }

  /* 風暴領域牧師 Lv.1 反應：風暴之怒（5 呎內被命中時迫使對方敏捷豁免受 2d8 閃電／雷鳴傷） */
  if (attacker.faction !== target.faction && target.faction === 'player' &&
    target.classId === 'cleric' && target.subclassId === 'tempest' &&
    (target.wrathOfStormRemaining || 0) > 0 && target.hasReaction && !isIncapacitated(target) &&
    target.hp > 0 && !target.isDead && attacker.hp > 0 && !attacker.isDead &&
    getUnitDistance(attacker, target) <= 1 &&
    await promptInlineReaction({
      dieValue: '⚡',
      accent: 'sky',
      title: '風暴領域反應：《風暴之怒 (Wrath of the Storm)》',
      bodyHtml: `<b class="text-rose-300">${attacker.name}</b> 在 5 呎內命中 <b class="text-sky-300">${target.name}</b>！是否消耗反應與 1 次風暴之怒（剩餘 ${target.wrathOfStormRemaining} 次），迫使對方過敏捷豁免受 <b>2d8</b> 閃電傷害（成功減半）？`,
      confirmLabel: '⚡ 發動風暴之怒',
      cancelLabel: '保留反應'
    })) {
    target.hasReaction = false;
    target.wrathOfStormRemaining -= 1;
    await applySavingEffectOnTarget(target, attacker, {
      name: '風暴之怒',
      saveStat: 'dex',
      saveDc: 8 + (target.profBonus || 2) + (target.stats?.wis || 0),
      diceCount: 2,
      diceSides: 8,
      dmgType: '閃電',
      halfOnSave: true
    });
  }

  /* 武僧 Lv.5：震懾拳（依頂部 D20 結算區選擇消耗 1 氣迫使目標過體質豁免，失敗震懾） */
  if (stunningStrikeEnabled && (attacker.resourcePool?.current || 0) >= 1 &&
    target.hp > 0 && !target.isDead && !hasCondition(target, 'stunned')) {
    attacker.resourcePool.current = Math.max(0, attacker.resourcePool.current - 1);
    await applySavingEffectOnTarget(attacker, target, {
      name: '震懾拳',
      saveStat: 'con',
      saveDc: 8 + (attacker.profBonus || 3) + (attacker.stats?.wis || 0),
      diceCount: 0,
      applyStatus: {
        id: 'stunned',
        name: '⚡震懾',
        duration: 2,
        stunned: true,
        incapacitated: true,
        rooted: true,
        incomingAdvantage: true,
        strSaveAutoFail: true,
        dexSaveAutoFail: true
      }
    });
  }

  if (isWeaponAttack) {
    const preparedEnsnaring = attacker.statuses.find(status => status.id === 'ensnaring_strike_ready');
    if (preparedEnsnaring) {
      attacker.statuses = attacker.statuses.filter(status => status.id !== preparedEnsnaring.id);
      if (target.hp > 0 && !target.isDead) {
        const saveResult = await applySavingEffectOnTarget(attacker, target, {
          name: '誘捕打擊',
          saveStat: 'str',
          saveDc: preparedEnsnaring.saveDc,
          diceCount: 0,
          concentration: true,
          applyStatus: {
            ...preparedEnsnaring.applyStatus,
            incomingAdvantage: true,
            dexSaveDisadvantage: true,
            periodicDamage: { count: 1, sides: 6, type: '穿刺' }
          }
        });
        if (saveResult.saved) endConcentration(attacker);
      }
    }

    const preparedSmite = isMelee && attacker.statuses.find(status => status.id === 'thunderous_smite_ready');
    if (preparedSmite) {
      attacker.statuses = attacker.statuses.filter(status => status.id !== preparedSmite.id);
      if (target.hp > 0 && !target.isDead) {
        const smiteRoll = rollDiceSet(preparedSmite.extraDice.count * mult, preparedSmite.extraDice.sides);
        applyDamageToUnit(attacker, target, smiteRoll.total, '雷鳴', isCrit, '《雷鳴斬》');
        await applySavingEffectOnTarget(attacker, target, {
          name: '雷鳴斬',
          saveStat: preparedSmite.saveStat,
          saveDc: preparedSmite.saveDc,
          diceCount: 0,
          applyStatus: { id: 'prone', name: '倒地', duration: 1, prone: true, attackDisadvantage: true, pushDistance: 2 }
        });
        endConcentration(attacker);
      }
    }

    /* 聖武士熾焰斬／憤怒斬／烙印斬 */
    const preparedOtherSmite = attacker.statuses.find(status =>
      ['searing_smite_ready', 'wrathful_smite_ready', 'branding_smite_ready'].includes(status.id) &&
      (status.id === 'branding_smite_ready' || isMelee)
    );
    if (preparedOtherSmite) {
      attacker.statuses = attacker.statuses.filter(status => status.id !== preparedOtherSmite.id);
      if (target.hp > 0 && !target.isDead) {
        const smiteRoll = rollDiceSet(preparedOtherSmite.extraDice.count * mult, preparedOtherSmite.extraDice.sides);
        applyDamageToUnit(attacker, target, smiteRoll.total, preparedOtherSmite.dmgType, isCrit, `《${preparedOtherSmite.name.split('蓄勢')[0]}》`);
        if (preparedOtherSmite.smiteKind === 'searing') {
          target.statuses.push({
            id: 'searing_burn',
            name: '🔥熾焰灼燒 (每輪 1d6 火)',
            duration: 10,
            periodicDamage: { count: 1, sides: 6, type: '火焰' },
            repeatSave: 'con',
            saveDc: preparedOtherSmite.saveDc || 13,
            concentration: true,
            sourceUid: attacker.uid
          });
        } else if (preparedOtherSmite.smiteKind === 'wrathful') {
          const saveRes = await applySavingEffectOnTarget(attacker, target, {
            name: '憤怒斬',
            saveStat: 'wis',
            saveDc: preparedOtherSmite.saveDc || 13,
            diceCount: 0,
            concentration: true,
            applyStatus: { id: 'frightened', name: '恐懼 (憤怒斬)', duration: 10, frightened: true }
          });
          if (saveRes.saved) endConcentration(attacker);
        } else if (preparedOtherSmite.smiteKind === 'branding') {
          target.statuses = target.statuses.filter(s => s.id !== 'invisibility' && !s.invisible);
          target.statuses.push({
            id: 'branded_glow',
            name: '✨聖光烙印 (現形無法隱形)',
            duration: 10,
            revealsInvisibility: true,
            concentration: true,
            sourceUid: attacker.uid
          });
        }
      }
    }

    const preparedThorns = !isMelee && attacker.statuses.find(status => status.id === 'hail_of_thorns_ready');
    if (preparedThorns) {
      attacker.statuses = attacker.statuses.filter(status => status.id !== preparedThorns.id);
      const sharedDamage = rollDiceSet(preparedThorns.diceCount, preparedThorns.diceSides);
      const thornVictims = battleState.units.filter(victim =>
        victim.uid !== attacker.uid && !victim.isDead && victim.hp > 0 &&
        getUnitDistance(target, victim) <= 1
      );
      for (const victim of thornVictims) {
        await applySavingEffectOnTarget(attacker, victim, {
          name: '荊棘之雹',
          saveStat: preparedThorns.saveStat,
          saveDc: preparedThorns.saveDc,
          diceCount: preparedThorns.diceCount,
          diceSides: preparedThorns.diceSides,
          dmgType: preparedThorns.dmgType,
          halfOnSave: preparedThorns.halfOnSave
        }, 0, sharedDamage);
      }
      endConcentration(attacker);
    }
  }

  if (isMelee && hadAgathysTempHp) {
    const thorns = target.statuses.reduce((acc, s) => acc + (s.thornsDmg || 0), 0);
    if (thorns > 0) {
      const agathysApplied = applyDamageToUnit(target, attacker, thorns, '冷凍', false, '《阿加西斯之鎧反傷》', { suppressResistLog: true });
      const agathysNote = formatDamageModifierNote(battleState.lastDamageInfo);
      addCombatLog(`<span class="text-cyan-300 font-bold">❄️【${target.name}】</span>的寒冰護鎧反彈 <b>${agathysApplied}</b> 點冷凍傷害${agathysNote}予【${attacker.name}】！`, 'border-cyan-400 bg-slate-900/75');
    }
  }

  const resistSummaryText = attackResistNotes.join(' ');
  const baseDmgLabel = normalizeDamageType(effectiveDmgType || spec.dmgType || '物理');
  const combinedDmgLabel = extraDamageTypes.length > 0
    ? `合計傷害（${[baseDmgLabel, ...extraDamageTypes].join('＋')}）`
    : `${baseDmgLabel}傷害`;
  updateD20Display(
    isPlayerAttacker ? chosenDie : totalAtk,
    `${attacker.name} · ${spec.name}`,
    isPlayerAttacker ? `${bonusBreakdown} = ${totalAtk} vs AC ${effectiveAC}` : `最終命中檢定：${totalAtk} vs AC ${effectiveAC}`,
    `${isCrit ? '自然暴擊！' : '命中！'}造成 ${applied} 點${combinedDmgLabel}${resistSummaryText}`,
    true,
    false
  );

  if (isPlayerAttacker) {
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${attacker.name}】</span>《${spec.name}》${isCrit ? '<span class="text-amber-300 font-black">暴擊</span>' : '命中'}【${target.name}】！命中：<code class="text-sky-200">${bonusBreakdown}</code> = <b>${totalAtk}</b>（vs AC ${effectiveAC}）；傷害：<code class="text-amber-200">${dmgParts.join('')}</code> = <b>${applied}</b> 點${combinedDmgLabel}${resistSummaryText}！`,
      'border-amber-400 bg-slate-900/80'
    );
  } else {
    addCombatLog(
      `<span class="text-rose-400 font-bold">⚔️【${attacker.name}】</span>《${spec.name}》${isCrit ? '<span class="text-amber-300 font-black">暴擊</span>' : '命中'}【${target.name}】（檢定結果 <b>${totalAtk}</b> vs AC ${effectiveAC}），造成 <b>${applied}</b> 點${combinedDmgLabel}${resistSummaryText}！`,
      'border-rose-500 bg-rose-950/25'
    );
  }

  /* 獵人遊俠：群體破壞者（依頂部 D20 結算區選擇，免費追加攻擊相鄰敵軍） */
  if (hordeBreakerTargetUid && !attacker.hordeBreakerUsedThisTurn && battleState.active) {
    const adjacentEnemy = battleState.units.find(other =>
      other.uid === hordeBreakerTargetUid && !other.isDead && other.hp > 0
    );
    if (adjacentEnemy) {
      attacker.hordeBreakerUsedThisTurn = true;
      addCombatLog(
        `<span class="text-emerald-300 font-bold">🏹【${attacker.name}】</span>觸發《群體破壞者》，免費追加攻擊相鄰的【${adjacentEnemy.name}】！`,
        'border-emerald-400 bg-emerald-950/25'
      );
      await resolveSingleAttack(attacker, adjacentEnemy, {
        ...spec,
        name: `${spec.name}（群體破壞者）`,
        isHordeBreakerAttack: true
      }, false, false);
    }
  }

  /* 哨兵專長（Sentinel）：借機攻擊命中敵人時，使其本回合剩餘移動力歸 0 */
  if (spec.isOpportunityAttack && attacker.sentinel && target.hp > 0 && !target.isDead) {
    target.remainingMove = 0;
    addCombatLog(
      `<span class="text-amber-300 font-bold">🛡️【${attacker.name}】</span>觸發《哨兵》專長，借機命中令【${target.name}】本回合移動速度降至 0！`,
      'border-amber-400 bg-amber-950/25'
    );
  }

  /* 九命竊魂刃（Nine Lives Stealer）：重擊對 HP < 100 目標迫使 DC 15 體質豁免並消耗 1 充能 */
  if (isWeaponAttack && isCrit && attacker.equipmentBonuses?.nineLivesStealer && target.hp > 0 && target.hp < 100 && !target.isDead) {
    const nlsItem = Object.values(normalizeEquipmentSlots(attacker.equipment)).find(i => i?.nineLivesStealer);
    if (!nlsItem || (nlsItem.charges ?? 1) > 0) {
      if (nlsItem && typeof nlsItem.charges === 'number') nlsItem.charges = Math.max(0, nlsItem.charges - 1);
      await applySavingEffectOnTarget(attacker, target, {
        name: '九命竊魂刃 · 竊魂重擊',
        saveStat: 'con',
        saveDc: 15,
        diceCount: 4,
        diceSides: 10,
        dmgType: '暗蝕',
        halfOnSave: false
      });
    }
  }

  /* 巨武器大師（Great Weapon Master）：自己回合近戰打出重擊或擊殺時，解鎖「附贈近戰追擊」按鈕於行動面板 */
  if (attacker.faction === 'player' && attacker.greatWeaponMaster && isMelee &&
    getCurrentUnit()?.uid === attacker.uid && attacker.hasBonusAction &&
    (isCrit || target.hp <= 0 || target.isDead) && !attacker.gwmBonusTriggeredThisTurn) {
    attacker.gwmBonusTriggeredThisTurn = true;
    attacker.gwmBonusAttackAvailable = true;
    spawnFloatingText(attacker.x, attacker.y, '巨武器大師追擊解鎖！', 'text-amber-300');
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${attacker.name}】</span>觸發《巨武器大師》斬殺／重擊連擊，已解鎖 1 次附贈動作近戰追擊（請點選技能面板「巨武器大師追擊」）！`,
      'border-amber-400 bg-amber-950/25'
    );
  }

  return { hit: true, crit: isCrit, dmg: applied, attackRoll: { natural: chosenDie, total: totalAtk } };
}

export async function applySavingEffectOnTarget(caster, target, skill, coverBonus = 0, sharedDamage = null) {
  if (!skill.aoeShape && isProhibitedHarmfulTarget(caster, target)) {
    return { saved: true, total: 0, dc: skill.saveDc || 13, damage: 0 };
  }

  /* 塑能學派 Sculpt Spells：塑能法術中，友軍目標自動豁免成功且不受傷害 */
  if (
    caster.classId === 'wizard' &&
    caster.subclassId === 'evocation' &&
    skill.spellSchool === 'evocation' &&
    target.faction === caster.faction
  ) {
    addCombatLog(
      `<span class="text-orange-300 font-bold">🔥【${caster.name}】</span>塑形法術：【${target.name}】自動豁免成功，不受《${skill.name}》影響。`,
      'border-orange-400 bg-slate-900/75'
    );
    return { saved: true, total: 99, dc: skill.saveDc || 13, damage: 0 };
  }

  if (isUnitEthereal(target) && caster?.uid !== target.uid) {
    addCombatLog(
      `<span class="text-cyan-300 font-bold">🌌【${target.name}】</span>正處於以太位面，不受《${skill.name}》影響！`,
      'border-cyan-400 bg-slate-900/70'
    );
    return { saved: true, total: 99, dc: skill.saveDc || 13, damage: 0 };
  }

  /* 耳聾狀態不受依賴聽覺的法術影響（《惡言相加》《不諧低語》） */
  if (['vicious_mockery', 'dissonant_whispers'].includes(skill.id) && hasCondition(target, 'deafened')) {
    addCombatLog(
      `<span class="text-slate-300">🔇【${target.name}】</span>處於耳聾狀態，聽不見《${skill.name}》而不受影響！`,
      'border-slate-700 bg-slate-900/60'
    );
    return { saved: true, total: 99, dc: skill.saveDc || 13, damage: 0 };
  }

  /* 《塔莎狂笑術》：對智力 ≤ 4 的生物無效 */
  if (skill.minTargetInt) {
    const targetIntScore = target.abilityScores?.int ?? (10 + (target.stats?.int || 0) * 2);
    if (targetIntScore < skill.minTargetInt) {
      addCombatLog(
        `<span class="text-slate-300">✨【${target.name}】</span>智力過低（${targetIntScore} < ${skill.minTargetInt}），不受《${skill.name}》影響。`,
        'border-slate-700 bg-slate-900/60'
      );
      return { saved: true, total: 99, dc: skill.saveDc || 13, damage: 0 };
    }
  }

  /* 術士超魔：謹慎法術（Careful Spell）— 優先依頂部 D20 結算區玩家自選庇護名單自動通過豁免 */
  const carefulSelectedByUi = caster._carefulProtectedUids instanceof Set;
  const carefulProtectsTarget = caster.classId === 'sorcerer' &&
    caster.lastCastMetamagic === 'careful' &&
    target.faction === caster.faction &&
    (carefulSelectedByUi
      ? caster._carefulProtectedUids.has(target.uid)
      : (caster._carefulProtectedRemaining ?? Math.max(1, caster.stats?.cha || 1)) > 0);
  if (carefulProtectsTarget) {
    const maxProtect = caster._carefulProtectedMax || Math.max(1, caster.stats?.cha || 1);
    const curRemaining = caster._carefulProtectedRemaining ?? maxProtect;
    caster._carefulProtectedRemaining = Math.max(0, curRemaining - 1);
    const rolled = (skill.diceCount || 0) > 0
      ? (sharedDamage || rollDiceSet(skill.diceCount, skill.diceSides || 6)).total + (skill.dmgMod || 0)
      : 0;
    const halfDmg = skill.halfOnSave ? Math.floor(rolled / 2) : 0;
    const appliedHalf = halfDmg > 0
      ? applyDamageToUnit(caster, target, halfDmg, skill.dmgType || '法術', false, `《${skill.name}》`, { suppressResistLog: true })
      : 0;
    const carefulNote = halfDmg > 0 ? formatDamageModifierNote(battleState.lastDamageInfo) : '';
    spawnFloatingText(target.x, target.y, '🛡️ 謹慎超魔庇護', 'text-rose-300');
    addCombatLog(
      `<span class="text-rose-300 font-bold">🛡️ 謹慎超魔庇護：友軍自動通過豁免</span>（【${caster.name}】庇護【${target.name}】${halfDmg > 0 ? `，減半受 ${appliedHalf} 傷${carefulNote}` : '，不受負面影響'}）。`,
      'border-rose-400 bg-rose-950/30'
    );
    return { saved: true, total: 99, dc: skill.saveDc || 13, damage: appliedHalf };
  }

  let statKey = skill.saveStat || 'dex';
  if (skill.bestOfStrOrDex) {
    statKey = (target.stats?.dex || 0) > (target.stats?.str || 0) ? 'dex' : 'str';
  }
  const dc = skill.saveDc || 13;
  const tidesAdv = target.tidesOfChaosActive;
  if (tidesAdv) {
    target.tidesOfChaosActive = false;
    target.statuses = target.statuses.filter(s => s.id !== 'tides_of_chaos');
  }
  const isMagicalSave = Boolean(skill.isSpell || skill.spellLevel || skill.isCantrip || skill.spellSchool);
  const statusPreview = skill.applyStatusOnFail || skill.applyStatus;
  const isCharmSave = Boolean(statusPreview?.charmed || statusPreview?.id === 'charmed');
  const isFearSave = Boolean(statusPreview?.frightened || ['fear', 'frightened'].includes(statusPreview?.id));
  const isPoisonSave = Boolean(skill.isPoisonSave || skill.dmgType === '毒素' || statusPreview?.poisoned || statusPreview?.id === 'poisoned');
  const hasSaveAdvantage = Boolean(tidesAdv) ||
    Boolean(target.magicResistance && isMagicalSave) ||
    Boolean(target.gnomeCunning && isMagicalSave && ['int', 'wis', 'cha'].includes(statKey)) ||
    Boolean(target.feyAncestry && isCharmSave) ||
    Boolean(target.brave && isFearSave) ||
    Boolean((target.poisonResist || target.statuses?.some(s => s.poisonResist)) && isPoisonSave) ||
    Boolean(target.mageSlayer && caster && getUnitDistance(caster, target) <= 1 && isMagicalSave) ||
    (statKey === 'str' && target.statuses.some(s => s.id === 'raging')) ||
    (statKey === 'wis' && target.statuses.some(s => s.wisSaveAdvantage)) ||
    (statKey === 'dex' && (
      target.statuses.some(s => s.dexSaveAdvantage) ||
      (target.dangerSense && !hasCondition(target, 'blinded') &&
        !hasCondition(target, 'deafened') && !isIncapacitated(target))
    ));
  const heightenedDisadv = caster.classId === 'sorcerer' &&
    caster.lastCastMetamagic === 'heightened' &&
    target.faction !== caster.faction &&
    (!caster._heightenedTargetUid || caster._heightenedTargetUid === target.uid);
  if (heightenedDisadv) {
    caster.lastCastMetamagic = null;
    caster._heightenedTargetUid = null;
  }
  const shatterConstructDisadv = (skill.id === 'shatter' || /粉碎音波|shatter/i.test(skill.name || '')) &&
    (target.creatureType === 'construct' || /魔像|石像|石巨人|構裝|雕像|土元素|golem|gargoyle|construct|statue|animated/i.test(target.name || ''));
  const hasSaveDisadvantage = ((statKey === 'dex' && (
      target.statuses.some(s => s.dexSaveDisadvantage) ||
      hasCondition(target, 'restrained')
    )) ||
    (target.exhaustion || 0) >= 3) ||
    Boolean(skill.saveDisadvantage) ||
    Boolean(shatterConstructDisadv) ||
    Boolean(heightenedDisadv);

  let firstDie = rollDie(20);
  let secondDie = hasSaveAdvantage !== hasSaveDisadvantage ? rollDie(20) : firstDie;
  const statMod = (target.stats && typeof target.stats[statKey] === 'number') ? target.stats[statKey] : 0;
  const blessVal = target.statuses.some(s => s.blessDice) ? rollDie(4) : 0;
  const baneVal = target.statuses.some(s => s.baneDice) ? rollDie(4) : 0;
  const resIdx = target.statuses.findIndex(s => s.saveBonusDie);
  const resVal = resIdx >= 0 ? rollDie(target.statuses[resIdx].saveBonusDie || 4) : 0;
  if (resIdx >= 0) target.statuses.splice(resIdx, 1);
  const flatSaveBonus = target.statuses.reduce((sum, s) =>
    sum + (s.saveBonus || 0) + (statKey === 'dex' ? (s.dexSaveBonus || 0) : 0), 0
  ) + (target.equipmentBonuses?.saveBonus || 0);
  const effectiveCover = statKey === 'dex' ? coverBonus : 0;
  const autoFail = (statKey === 'str' || statKey === 'dex') &&
    (hasCondition(target, 'paralyzed') ||
      hasCondition(target, 'petrified') ||
      hasCondition(target, 'stunned') ||
      hasCondition(target, 'unconscious') ||
      target.statuses.some(status => status[`${statKey}SaveAutoFail`]));

  let die = firstDie;
  let advNote = '';
  let inspireSides = 6;
  let inspireVal = 0;
  let halflingRerolled = false;
  let total = 0;
  let saved = false;
  let targetSaveBreakdown = '';
  const isPlayerTarget = target.faction === 'player';
  const isPlayerCaster = caster.faction === 'player';

  const recalcSaveState = () => {
    if (hasSaveAdvantage && !hasSaveDisadvantage) {
      die = Math.max(firstDie, secondDie);
      advNote = ` [優勢:${firstDie},${secondDie}]`;
    } else if (hasSaveDisadvantage && !hasSaveAdvantage) {
      die = Math.min(firstDie, secondDie);
      advNote = ` [劣勢:${firstDie},${secondDie}]`;
    } else {
      die = firstDie;
      advNote = '';
    }
    total = die + statMod + effectiveCover + flatSaveBonus + blessVal - baneVal + resVal + inspireVal;
    saved = !autoFail && total >= dc;
    targetSaveBreakdown = [
      `1d20(${die})${advNote}`,
      statMod >= 0 ? `+${statMod}` : `${statMod}`,
      effectiveCover ? `+掩體(${effectiveCover})` : '',
      flatSaveBonus ? `+守護(${flatSaveBonus})` : '',
      blessVal ? `+祝福1d4(${blessVal})` : '',
      baneVal ? `-災禍1d4(${baneVal})` : '',
      resVal ? `+抗性1d4(${resVal})` : '',
      inspireVal ? `+激勵1d${inspireSides}(${inspireVal})` : ''
    ].filter(Boolean).join(' ');
  };
  recalcSaveState();

  /* 豁免檢定兩段式確認：暫停於技能面板「D20 擲骰與反應結算區」，允許半身人幸運與詩人激勵介入 */
  const saveConfirmed = await new Promise(resolve => {
    cancelPendingRollResolution(false);
    const finish = (ok) => {
      activePendingRollResolver = null;
      battleState.pendingRollResolution = null;
      renderD20ResolutionPanel();
      resolve(ok);
    };
    activePendingRollResolver = finish;

    const buildSavePendingView = (popDie = false) => {
      recalcSaveState();
      const actions = [];

      if (isPlayerTarget && target.halflingLuck && die === 1 && !halflingRerolled && !autoFail) {
        actions.push({
          id: 'save_halfling_luck',
          label: '🍀 半身人幸運：重骰自然 1',
          tone: 'emerald',
          onClick: () => {
            halflingRerolled = true;
            const reroll = rollDie(20);
            if (hasSaveAdvantage !== hasSaveDisadvantage) {
              if (firstDie === 1) firstDie = reroll; else secondDie = reroll;
            } else {
              firstDie = reroll;
            }
            playSfx('dice');
            addCombatLog(
              `<span class="text-amber-300 font-bold">🍀【${target.name}】</span>發動半身人《幸運》，重骰 ${statKey.toUpperCase()} 豁免自然 1 ➔ <b>${reroll}</b>！`,
              'border-amber-400 bg-amber-950/25'
            );
            buildSavePendingView(true);
          }
        });
      }

      if (isPlayerTarget && target.luckyFeat && (target.luckyPoints || 0) > 0 && !autoFail) {
        actions.push({
          id: 'save_lucky_reroll',
          label: `🍀 幸運專長：加擲 d20 擇優（剩 ${target.luckyPoints}/3）`,
          tone: 'emerald',
          onClick: () => {
            target.luckyPoints = Math.max(0, (target.luckyPoints || 0) - 1);
            const luckyRoll = rollDie(20);
            if (luckyRoll > die) {
              firstDie = luckyRoll;
              secondDie = luckyRoll;
            }
            playSfx('dice');
            addCombatLog(
              `<span class="text-emerald-300 font-bold">🍀【${target.name}】</span>消耗 1 點幸運點（剩 ${target.luckyPoints}/3）重骰 ${statKey.toUpperCase()} 豁免 ➔ <b>${luckyRoll}</b>！`,
              'border-emerald-400 bg-emerald-950/25'
            );
            buildSavePendingView(true);
          }
        });
      }

      const saveInspireIdx = isPlayerTarget && !autoFail && inspireVal === 0
        ? target.statuses.findIndex(s => s.inspireDice)
        : -1;
      if (saveInspireIdx >= 0) {
        const sides = target.statuses[saveInspireIdx].inspireSides || 6;
        actions.push({
          id: 'save_bardic_inspiration',
          label: `🎵 吟遊詩人激勵（+1d${sides} 豁免）`,
          tone: 'purple',
          onClick: () => {
            target.statuses.splice(saveInspireIdx, 1);
            inspireSides = sides;
            inspireVal = rollDie(sides);
            playSfx('dice');
            addCombatLog(
              `<span class="text-purple-300 font-bold">🎵【${target.name}】</span>消耗《吟遊詩人激勵》，擲出 1d${sides}(+${inspireVal}) 加入 ${statKey.toUpperCase()} 豁免！`,
              'border-purple-400 bg-purple-950/25'
            );
            buildSavePendingView(true);
          }
        });
      }

      const heightenedBannerHtml = heightenedDisadv
        ? `<div class="text-[11px] font-black text-fuchsia-300 mb-0.5">🔮 高階超魔：目標豁免承受劣勢 [2d20 取低${hasSaveAdvantage ? ' · 與優勢抵消' : `：${firstDie}, ${secondDie} ➔ ${die}`}]</div>`
        : '';
      const outcomeText = (autoFail
        ? `⚠️ 因麻痺／震懾／昏迷，${statKey.toUpperCase()} 豁免自動失敗！`
        : saved
          ? `✅ 暫定豁免成功（${total} ≥ DC ${dc}${skill.halfOnSave && (skill.diceCount || 0) > 0 ? '，傷害減半' : '，完全閃避'}）`
          : `❌ 暫定豁免失敗！（${total} < DC ${dc}）`) +
        (heightenedDisadv ? ' ｜ 🔮 高階超魔：目標豁免承受劣勢 [2d20 取低]' : '');

      battleState.pendingRollResolution = {
        kind: 'saving_throw',
        badgeText: heightenedDisadv
          ? '🔮 高階超魔 · 豁免劣勢 [2d20 取低]'
          : isPlayerTarget ? '我方豁免檢定 · 待確認' : '敵方豁免檢定 · 待確認',
        dieLabel: `${statKey.toUpperCase()}豁免`,
        dieValue: autoFail ? '✕' : die,
        dieTone: autoFail ? 'fumble' : saved ? 'positive' : 'negative',
        title: `${target.name} · ${statKey.toUpperCase()} 豁免 (DC ${dc}) — ${skill.name}`,
        formulaHtml: autoFail
          ? `${heightenedBannerHtml}<span class="text-rose-300">目標處於失能／麻痺狀態，${statKey.toUpperCase()} 豁免自動失敗（DC ${dc}）</span>`
          : `${heightenedBannerHtml}<code class="text-sky-200">${targetSaveBreakdown}</code> = <b class="text-white">${total}</b> vs 豁免難度 <b class="text-amber-300">DC ${dc}</b>`,
        outcomeText,
        outcomeTone: saved ? (isPlayerTarget ? 'positive' : 'negative') : (isPlayerTarget ? 'negative' : 'positive'),
        actions,
        confirmButtons: [
          {
            id: 'confirm-save',
            label: '✅ 確認結算',
            tone: 'confirm',
            onClick: () => {
              playSfx('click');
              finish(true);
            }
          }
        ]
      };
      renderAllBattleUI({ popD20Die: popDie });
      if (battleState.autoResolveSimpleRolls && actions.length === 0) {
        const pendingRef = battleState.pendingRollResolution;
        const autoSession = battleState.sessionId;
        setTimeout(() => {
          if (battleState.active && battleState.sessionId === autoSession && battleState.pendingRollResolution === pendingRef) {
            finish(true);
          }
        }, 450);
      }
    };

    buildSavePendingView(true);
  });

  if (!saveConfirmed || !battleState.active) {
    return { saved: true, total, dc, damage: 0 };
  }

  recalcSaveState();

  if (!skill.aoeShape && !sharedDamage && caster && target && caster.uid !== target.uid) {
    playProjectileVfx({
      fromX: caster.x,
      fromY: caster.y,
      toX: target.x,
      toY: target.y,
      dmgType: skill.dmgType || (isPoisonSave ? '毒素' : '力場'),
      skillName: skill.name || ''
    });
  }

  let dmg = 0;
  let appliedDmg = 0;
  let saveDmgInfo = null;
  let dmgFormula = '';
  if ((skill.diceCount || 0) > 0) {
    let diceRes = sharedDamage || rollDiceSet(skill.diceCount, skill.diceSides || 6);
    if (!sharedDamage && isMagicalSave) {
      const empRes = await promptEmpoweredSpellReroll(caster, diceRes.rolls, skill.diceSides || 6, skill.name);
      diceRes = { rolls: empRes.rolls, total: empRes.total };
    }
    const rolled = diceRes.total + (skill.dmgMod || 0);
    dmgFormula = `${skill.diceCount}d${skill.diceSides || 6}(${diceRes.rolls.join('+')})${skill.dmgMod ? `+${skill.dmgMod}` : ''}`;
    dmg = saved ? (skill.halfOnSave ? Math.floor(rolled / 2) : 0) : rolled;
    if (dmg > 0) {
      const spellMeta = {
        ...(!skill.isCantrip
          ? { spellLevel: skill.slotLevel || skill.spellLevel || 0, spellSchool: skill.spellSchool || null }
          : {}),
        suppressResistLog: true
      };
      appliedDmg = applyDamageToUnit(caster, target, dmg, skill.dmgType || '法術', false, `《${skill.name}》`, spellMeta);
      saveDmgInfo = battleState.lastDamageInfo;
    }
  }

  const statusToApply = skill.applyStatusOnFail || skill.applyStatus;
  if (!saved && statusToApply && target.hp > 0 && !target.isDead) {
    const resolvedDuration = getExtendedSpellDuration(caster, statusToApply.duration, skill.name);
    target.statuses = target.statuses.filter(s => s.id !== statusToApply.id);
    const resolvedEscapeDc = (statusToApply.restrained || statusToApply.grappled || statusToApply.escapeDc)
      ? ((skill.isSpell || skill.spellLevel || skill.isChannelDivinity) ? dc : (statusToApply.escapeDc || dc))
      : undefined;
    target.statuses.push({
      ...statusToApply,
      duration: resolvedDuration,
      saveDc: dc,
      saveStat: statKey,
      ...(resolvedEscapeDc ? { escapeDc: resolvedEscapeDc } : {}),
      concentration: Boolean(skill.concentration),
      sourceUid: caster.uid
    });
    if ((skill.failByFiveUnconscious && (dc - total) >= 5) ||
      (skill.resultFiveOrLessUnconscious && total <= 5)) {
      target.statuses.push({
        id: 'unconscious',
        name: '昏迷 (魔寵劇毒)',
        duration: 10,
        unconscious: true,
        incapacitated: true,
        prone: true,
        rooted: true,
        endsOnDamage: true,
        sourceUid: caster.uid
      });
      addCombatLog(`<span class="text-fuchsia-300 font-bold">💤【${target.name}】</span>豁免慘敗，受魔寵劇毒陷入昏迷！`, 'border-fuchsia-400 bg-slate-900/75');
    }
    if (statusToApply.revealsInvisibility && target.statuses.some(s => s.id === 'invisibility' || s.invisible)) {
      target.statuses = target.statuses.filter(s => s.id !== 'invisibility' && !s.invisible);
      addCombatLog(
        `<span class="text-amber-300 font-bold">✨【${target.name}】</span>被《${skill.name}》微光標記，隱形狀態立即破除！`,
        'border-amber-400 bg-amber-950/25'
      );
    }
    if (isIncapacitated(target)) endConcentration(target);
    playDebuffVfx(target.x, target.y, isPoisonSave ? 'poison' : 'control');
    spawnFloatingText(target.x, target.y, statusToApply.name, 'text-purple-300');
  } else if (saved && dmg === 0) {
    spawnPixelFloatingText(target.x, target.y, '抵抗', { variant: 'miss' });
  }
  if (!saved && target.hp > 0 && !target.isDead) {
    const pushDistance = statusToApply?.pushDistance || skill.pushDistance || 0;
    if (pushDistance > 0) {
      const pushed = computeHexPushDestination(caster.x, caster.y, target.x, target.y, pushDistance);
      target.x = pushed.x;
      target.y = pushed.y;
      if (pushed.pushedSteps > 0) {
        spawnFloatingText(target.x, target.y, `擊退 ${pushed.pushedSteps} 格`, 'text-amber-300');
        addCombatLog(
          `<span class="text-amber-300 font-bold">💨【${target.name}】</span>豁免失敗，被沿直線擊退 ${pushed.pushedSteps} 格！`,
          'border-amber-400 bg-slate-900/75'
        );
        await triggerZoneEffectsOnUnit(target, '被擊退踏入領域');
      }
    }
    const pullDistance = skill.pullDistance || 0;
    if (pullDistance > 0) {
      const pulled = computeHexPullDestination(caster.x, caster.y, target.x, target.y, pullDistance);
      target.x = pulled.x;
      target.y = pulled.y;
      if (pulled.pulledSteps > 0) {
        spawnFloatingText(target.x, target.y, `拉近 ${pulled.pulledSteps} 格`, 'text-sky-300');
        addCombatLog(
          `<span class="text-sky-300 font-bold">🌊【${target.name}】</span>豁免失敗，被拉近 ${pulled.pulledSteps} 格！`,
          'border-sky-400 bg-slate-900/75'
        );
        await triggerZoneEffectsOnUnit(target, '被拉近踏入領域');
      }
    }
  }

  const heightenedTag = heightenedDisadv
    ? ` <span class="text-fuchsia-300 font-bold">【🔮 高階超魔：目標豁免承受劣勢 [2d20 取低：${firstDie},${secondDie} ➔ ${die}]】</span>`
    : shatterConstructDisadv
      ? ` <span class="text-amber-300 font-bold">【💥 構裝／石造生物對粉碎音波豁免承受劣勢 [2d20 取低]】</span>`
      : '';
  const saveResistNote = formatDamageModifierNote(saveDmgInfo);
  updateD20Display(
    isPlayerTarget ? die : total,
    `${target.name} · ${statKey.toUpperCase()} 豁免 (DC ${dc})${heightenedDisadv ? ' · 🔮高階超魔劣勢' : ''}`,
    (isPlayerTarget || heightenedDisadv) ? `${targetSaveBreakdown} = ${total}` : `豁免總和結果：${total} vs DC ${dc}`,
    `${saved ? `豁免成功${dmg > 0 ? `（減半受 ${appliedDmg} 傷${saveResistNote}）` : '（完全閃過）'}` : `豁免失敗！${dmg > 0 ? `受 ${appliedDmg} 傷${saveResistNote}` : '陷入負面狀態'}`}${heightenedDisadv ? '｜🔮 高階超魔：目標豁免承受劣勢 [2d20 取低]' : ''}`,
    !saved,
    saved
  );

  const saveText = (isPlayerTarget || heightenedDisadv)
    ? `<code class="text-sky-200">${targetSaveBreakdown}</code> = <b>${total}</b>`
    : `豁免結果 <b>${total}</b>`;
  const dmgText = dmg > 0
    ? (isPlayerCaster && dmgFormula
      ? `，傷害：<code class="text-amber-200">${dmgFormula}</code>${saved ? '÷2' : ''} = <b>${appliedDmg}</b> 點${skill.dmgType || ''}傷${saveResistNote}`
      : `，造成 <b>${appliedDmg}</b> 點${skill.dmgType || ''}傷${saveResistNote}`)
    : '';

  addCombatLog(
    `<span class="text-purple-300 font-bold">✨【${caster.name}】</span>《${skill.name}》➔【${target.name}】${statKey.toUpperCase()}豁免 ${saveText} vs DC ${dc}（${saved ? '成功' : '失敗'}）${dmgText}${heightenedTag}。`,
    heightenedDisadv ? 'border-fuchsia-400 bg-fuchsia-950/30' : 'border-purple-400 bg-slate-900/75'
  );

  return { saved, total, dc, damage: appliedDmg };
}

export function skillOrName(spec) {
  return spec && spec.name ? spec.name : '攻擊';
}

function endConcentration(unit) {
  const endedSpell = unit.concentratingOn;
  unit.concentratingOn = null;
  battleState.units.forEach(other => {
    const losesProne = other.statuses.some(status =>
      status.sourceUid === unit.uid && status.concentration && status.prone
    );
    const losesHaste = other.statuses.some(status =>
      status.sourceUid === unit.uid && status.concentration && status.id === 'haste'
    );
    other.statuses = other.statuses.filter(status => status.sourceUid !== unit.uid || !status.concentration);
    if (losesProne) applyProneCondition(other);
    if (losesHaste) applyHasteLethargy(other);
    /* 若結束《召喚動物》專注，召喚出的 CR 2 野獸同步退場消散 */
    if (endedSpell?.id === 'conjure_animals' && other.isSummon && other.summonType === 'conjure_animals' && other.summonerUid === unit.uid && !other.isDead) {
      other.hp = 0;
      other.isDead = true;
      addCombatLog(`<span class="text-emerald-300">🐾 專注結束，召喚野獸【${other.name}】化作精類光點退場。</span>`, 'border-slate-700 bg-slate-900/60');
    }
  });
  battleState.activeZones = battleState.activeZones.filter(zone => zone.casterUid !== unit.uid);
}

export function getEffectiveAC(unit) {
  if (!unit) return 0;
  const acBonus = unit.statuses.reduce((sum, status) => sum + (status.acBonus || 0), 0);
  const mageArmorAC = unit.statuses.some(status => status.mageArmor) || unit.draconicResilience
    ? 13 + (unit.stats?.dex || 0)
    : unit.ac;
  const computed = Math.max(unit.ac, mageArmorAC) + (unit.equipmentBonuses?.acBonus || 0) + acBonus;
  const minAc = unit.statuses.reduce((best, status) => Math.max(best, status.minAc || 0), 0);
  return Math.max(computed, minAc);
}

export async function executePlayerAbilityOnTile(unit, tx, ty) {
  const mode = battleState.selectedActionMode;
  if (!mode) return;

  if (mode === 'std_wake_ally') {
    const ally = getUnitAt(tx, ty);
    if (!unit.hasAction || isIncapacitated(unit) || !ally ||
      !getAdjacentSleepyAllies(unit).some(c => c.uid === ally.uid)) return;
    const undoDiceCount = beginActionUndoCapture();
    unit.hasAction = false;
    enforceSlowActionLimit(unit, 'action');
    wakeSleepyAlly(unit, ally);
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'spiritual_weapon_strike') {
    const target = getUnitAt(tx, ty);
    if (!unit.hasBonusAction || !unit.statuses.some(s => s.id === 'spiritual_weapon') ||
      !target || target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    unit.hasBonusAction = false;
    enforceSlowActionLimit(unit, 'bonus');
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    const wisMod = unit.stats?.wis || 0;
    const strikeSpec = {
      id: 'spiritual_weapon_strike',
      name: '靈體武器揮擊',
      type: 'spiritual_weapon',
      range: 12,
      isSpellAttack: true,
      isRangedSpell: false,
      ignoreCover: true,
      atkMod: (unit.profBonus || 2) + wisMod,
      diceCount: 1,
      diceSides: 8,
      dmgMod: wisMod,
      dmgType: '力場'
    };
    await resolveSingleAttack(unit, target, strikeSpec, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (mode === 'extra_attack') {
    const target = getUnitAt(tx, ty);
    if (!unit.extraAttackPending || !target || target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    unit.extraAttackPending = Math.max(0, (unit.extraAttackPending || 0) - 1);
    const useBeastSecondary = Boolean(unit.beastSecondaryAttackPending && unit.wildShapeBeast?.secondaryAttack);
    const atkSpec = useBeastSecondary
      ? unit.wildShapeBeast.secondaryAttack
      : { ...unit.basicAttack, name: `${unit.basicAttack.name}（額外攻擊）` };
    if (useBeastSecondary) unit.beastSecondaryAttackPending = false;
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>發動${useBeastSecondary ? '《野獸多重攻擊》' : '《額外攻擊》'}，對【${target.name}】進行追加攻擊。`,
      'border-amber-400 bg-amber-950/25'
    );
    await resolveSingleAttack(unit, target, atkSpec, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (mode === 'offhand_attack') {
    const target = getUnitAt(tx, ty);
    if (!canUseOffhandAttack(unit) || !target ||
      target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    unit.hasBonusAction = false;
    enforceSlowActionLimit(unit, 'bonus');
    unit.offhandAttackPending = false;
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>消耗附贈動作以副手《${unit.offhandAttack.name}》攻擊【${target.name}】。`,
      'border-amber-400 bg-amber-950/25'
    );
    await resolveSingleAttack(unit, target, unit.offhandAttack, false, false);
    finishPlayerStep(unit);
    return;
  }

  /* 專注／持續法術 0 法術位重複啟動（棋盤目標類） */
  if (mode.startsWith('sustain:')) {
    const sustainKey = mode.slice('sustain:'.length);
    const conc = unit.concentratingOn;
    if (!conc || !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;

    if (sustainKey === 'transfer_hunters_mark' || sustainKey === 'transfer_hex') {
      const target = getUnitAt(tx, ty);
      if (!unit.hasBonusAction || !target || target.faction === unit.faction) return;
      unit.hasBonusAction = false;
      const isHex = sustainKey === 'transfer_hex';
      const statusId = isHex ? 'hexed' : 'marked';
      let hexAbility = conc.hexAbility || 'wis';
      battleState.units.forEach(u => {
        u.statuses = (u.statuses || []).filter(s => !(s.id === statusId && s.sourceUid === unit.uid));
      });
      target.statuses.push(isHex
        ? { id: 'hexed', name: '脆弱詛咒 (+1d6 暗蝕)', duration: 99, hexTarget: true, hexAbilityDisadvantage: true, hexAbility, concentration: true, sourceUid: unit.uid }
        : { id: 'marked', name: '獵人印記 (+1d6 武器傷)', duration: 99, hexTarget: true, weaponOnly: true, concentration: true, sourceUid: unit.uid }
      );
      conc.targetUid = target.uid;
      conc.needsTransfer = false;
      playSfx('click');
      spawnFloatingText(target.x, target.y, isHex ? '💀轉移脆弱詛咒' : '🎯轉移獵人印記', 'text-fuchsia-300');
      addCombatLog(
        `<span class="text-fuchsia-300 font-bold">${isHex ? '💀' : '🎯'}【${unit.name}】</span>消耗附贈動作（0 法術位）將《${isHex ? '脆弱詛咒' : '獵人印記'}》轉移至【${target.name}】！`,
        'border-fuchsia-400 bg-slate-900/75'
      );
      finishPlayerStep(unit);
      return;
    }

    if (sustainKey === 'call_lightning') {
      if (!unit.hasAction) return;
      unit.hasAction = false;
      const area = getAffectedTilesForAoe(unit, { aoeShape: 'radius5' }, tx, ty);
      const diceCount = conc.diceCount || 3;
      const sharedDamage = rollDiceSet(diceCount, 10);
      addCombatLog(
        `<span class="text-sky-300 font-bold">⛈️【${unit.name}】</span>消耗主要動作（0 法術位）再次催動《召雷術》劈下狂雷（${diceCount}d10 閃電，DC ${conc.saveDc || 13} 敏捷豁免）！`,
        'border-sky-400 bg-sky-950/30'
      );
      const seenUids = new Set();
      for (const pt of area) {
        if (!battleState.active) break;
        const victim = getUnitAt(pt.x, pt.y);
        if (!victim || victim.uid === unit.uid || victim.isDead || victim.hp <= 0 || seenUids.has(victim.uid)) continue;
        seenUids.add(victim.uid);
        await applySavingEffectOnTarget(unit, victim, {
          name: '召雷術（再次劈雷）',
          saveStat: 'dex',
          saveDc: conc.saveDc || 13,
          diceCount,
          diceSides: 10,
          dmgType: '閃電',
          halfOnSave: true,
          spellLevel: conc.spellLevel || 3,
          spellSchool: 'conjuration'
        }, 0, sharedDamage);
      }
      finishPlayerStep(unit);
      return;
    }

    if (sustainKey === 'move_moonbeam') {
      if (!unit.hasAction) return;
      const zone = battleState.activeZones.find(z => z.type === 'moonbeam' && z.casterUid === unit.uid);
      if (!zone) return;
      unit.hasAction = false;
      const newArea = getAffectedTilesForAoe(unit, { aoeShape: 'radius5' }, tx, ty);
      zone.center = { x: tx, y: ty };
      zone.tiles = newArea.filter(pt => !isPillar(pt.x, pt.y));
      zone.triggeredThisRound = {};
      playSfx('heal');
      spawnFloatingText(tx, ty, '🌙移動月華光柱', 'text-sky-200');
      addCombatLog(
        `<span class="text-sky-300 font-bold">🌙【${unit.name}】</span>消耗主要動作（0 法術位）將《月華之光》光柱移至 (${tx + 1}, ${ty + 1})！`,
        'border-sky-400 bg-sky-950/25'
      );
      finishPlayerStep(unit);
      return;
    }

    if (sustainKey === 'move_flaming_sphere') {
      if (!unit.hasBonusAction) return;
      const zone = battleState.activeZones.find(z => z.type === 'flaming_sphere' && z.casterUid === unit.uid);
      if (!zone) return;
      const origin = zone.center || zone.tiles[0] || { x: unit.x, y: unit.y };
      const rammedUnit = getUnitAt(tx, ty);
      let destTile = { x: tx, y: ty };
      if (rammedUnit) {
        /* 撞擊敵方或生物格（完整支援大型 3 格／巨型 7 格）：法球停在該目標任意佔據格相鄰且距離原位置 ≤ 6 格的最近無人空格 */
        const adjCandidateMap = new Map();
        getUnitOccupiedTiles(rammedUnit).forEach(occPt => {
          getHexNeighbors(occPt.x, occPt.y).forEach(pt => {
            if (isInsideBoard(pt.x, pt.y) && !isPillar(pt.x, pt.y) && !getOccupyingUnitAt(pt.x, pt.y) &&
              hexDistance(origin.x, origin.y, pt.x, pt.y) <= 6) {
              adjCandidateMap.set(`${pt.x},${pt.y}`, pt);
            }
          });
        });
        const adjEmpty = [...adjCandidateMap.values()]
          .sort((a, b) => hexDistance(origin.x, origin.y, a.x, a.y) - hexDistance(origin.x, origin.y, b.x, b.y));
        if (getPointToUnitDistance(origin.x, origin.y, rammedUnit) <= 1) {
          destTile = { x: origin.x, y: origin.y };
        } else if (adjEmpty.length > 0) {
          destTile = adjEmpty[0];
        } else {
          showToast('目標周圍 6 格移動範圍內沒有空地可供《熾焰法球》停靠撞擊！');
          return;
        }
      }
      unit.hasBonusAction = false;
      enforceSlowActionLimit(unit, 'bonus');
      zone.center = { x: destTile.x, y: destTile.y };
      zone.tiles = [{ x: destTile.x, y: destTile.y }];
      zone.triggeredThisRound = {};
      maybeIgniteWebZonesAtTiles(unit, [{ x: destTile.x, y: destTile.y }], '火焰');
      playSfx('hit');
      if (rammedUnit && !rammedUnit.isDead && rammedUnit.hp > 0) {
        spawnFloatingText(tx, ty, '🔥火球撞擊！', 'text-orange-300');
        addCombatLog(
          `<span class="text-orange-300 font-bold">🔥【${unit.name}】</span>消耗附贈動作（0 法術位）驅動《熾焰法球》移至 (${destTile.x + 1}, ${destTile.y + 1}) 並猛烈撞擊【${rammedUnit.name}】（2d6 火焰，DC ${conc.saveDc || 13} 敏豁）！`,
          'border-orange-400 bg-orange-950/30'
        );
        await applySavingEffectOnTarget(unit, rammedUnit, {
          name: '熾焰法球（附贈衝撞）',
          saveStat: 'dex',
          saveDc: conc.saveDc || 13,
          diceCount: 2,
          diceSides: 6,
          dmgType: '火焰',
          halfOnSave: true,
          spellLevel: conc.spellLevel || 2,
          spellSchool: 'conjuration'
        });
      } else {
        spawnFloatingText(destTile.x, destTile.y, '🔥移動熾焰法球', 'text-orange-300');
        addCombatLog(
          `<span class="text-orange-300 font-bold">🔥【${unit.name}】</span>消耗附贈動作（0 法術位）將《熾焰法球》移動至 (${destTile.x + 1}, ${destTile.y + 1})！（任何生物在其 1 格內結束回合時將自動觸發 2d6 火焰敏捷豁免）`,
          'border-orange-400 bg-orange-950/25'
        );
      }
      finishPlayerStep(unit);
      return;
    }

    if (sustainKey === 'flame_blade' || sustainKey === 'vampiric_touch') {
      const target = getUnitAt(tx, ty);
      if (!unit.hasAction || !target || target.faction === unit.faction) return;
      unit.hasAction = false;
      const isVamp = sustainKey === 'vampiric_touch';
      const spellStat = getSpellcastingAbility(unit.classId, unit.subclassId) || (isVamp ? 'int' : 'wis');
      const atkSpec = {
        id: `sustain_${sustainKey}`,
        name: isVamp ? '吸血鬼之觸（再次吸取）' : '燃焰刀（火焰斬擊）',
        type: 'attack',
        range: 1,
        isSpell: true,
        isSpellAttack: true,
        atkMod: conc.atkMod || ((unit.profBonus || 2) + (unit.stats?.[spellStat] || 0)),
        diceCount: 3,
        diceSides: 6,
        dmgMod: 0,
        dmgType: isVamp ? '暗蝕' : '火焰',
        healOnHitFraction: isVamp ? 0.5 : 0
      };
      await resolveSingleAttack(unit, target, atkSpec, false, false);
      finishPlayerStep(unit);
      return;
    }
    return;
  }

  /* 魔法裝備主動技能（閃電標槍／火球項鍊／火球魔杖／魔法飛彈魔杖） */
  if (mode.startsWith('magicitem:')) {
    const uid = mode.slice('magicitem:'.length);
    const activeEntry = getActiveMagicItemActions(unit).find(a => a.item.uid === uid);
    if (!activeEntry || !activeEntry.usable ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    const item = activeEntry.item;
    const ab = item.activeAbility;
    const undoDiceCount = beginActionUndoCapture();
    if (ab.actionType === 'bonus') unit.hasBonusAction = false;
    else unit.hasAction = false;
    item.charges = Math.max(0, (item.charges ?? item.maxCharges ?? 1) - (ab.chargeCost || 1));
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;

    if (ab.kind === 'aoe_save') {
      const area = getAffectedTilesForAoe(unit, ab, tx, ty);
      const sharedDamage = rollDiceSet(ab.diceCount || 8, ab.diceSides || 6);
      playAoeSpellVfx({
        casterX: unit.x,
        casterY: unit.y,
        targetX: tx,
        targetY: ty,
        affectedTiles: area,
        dmgType: ab.dmgType || '火焰',
        aoeShape: ab.aoeShape || 'radius3',
        skillName: item.name
      });
      addCombatLog(
        `<span class="text-amber-300 font-bold">✨【${unit.name}】</span>啟動魔法裝備《${item.name}》（剩餘 ${item.charges}/${item.maxCharges}），施放 ${ab.diceCount}d${ab.diceSides} ${ab.dmgType}傷害（DC ${ab.saveDc} 敏捷豁免）！`,
        'border-amber-400 bg-amber-950/30'
      );
      const seenUids = new Set();
      for (const pt of area) {
        if (!battleState.active) break;
        const victim = getUnitAt(pt.x, pt.y);
        if (!victim || victim.uid === unit.uid || victim.isDead || victim.hp <= 0 || seenUids.has(victim.uid)) continue;
        seenUids.add(victim.uid);
        await applySavingEffectOnTarget(unit, victim, { ...ab, name: item.name, isSpell: true }, 0, sharedDamage);
      }
    } else if (ab.kind === 'magic_missile_wand') {
      const target = getUnitAt(tx, ty);
      if (target && !target.isDead && target.hp > 0) {
        let totalForce = 0;
        const rolls = [];
        for (let i = 0; i < (ab.baseMissiles || 3); i++) {
          const r = rollDie(4) + 1;
          totalForce += r;
          rolls.push(r);
        }
        playProjectileVfx({
          fromX: unit.x,
          fromY: unit.y,
          toX: target.x,
          toY: target.y,
          dmgType: '力場',
          skillName: '魔法飛彈',
          style: 'missile',
          volleyCount: ab.baseMissiles || 3
        });
        const applied = applyDamageToUnit(unit, target, totalForce, '力場', false, `《${item.name}：魔法飛彈》`, { spellLevel: 1, suppressResistLog: true });
        const wandNote = formatDamageModifierNote(battleState.lastDamageInfo);
        updateD20Display(
          applied,
          `${unit.name} · ${item.name}`,
          `3 枚必中飛彈 (${rolls.join('+')}) ➔ ${target.name}`,
          `必中造成 ${applied} 點力場傷害${wandNote}`,
          true,
          false
        );
        addCombatLog(
          `<span class="text-sky-300 font-bold">🪄【${unit.name}】</span>消耗 1 發《${item.name}》（剩 ${item.charges}/${item.maxCharges}），3 枚必中飛彈 (${rolls.join('+')}) 對【${target.name}】造成 <b>${applied}</b> 點力場傷害${wandNote}！`,
          'border-sky-400 bg-sky-950/25'
        );
      }
    }
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (mode === 'gwm_bonus_attack') {
    const target = getUnitAt(tx, ty);
    if (!unit.gwmBonusAttackAvailable || !unit.hasBonusAction || !target || target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    unit.hasBonusAction = false;
    unit.gwmBonusAttackAvailable = false;
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>消耗附贈動作發動《巨武器大師追擊》，揮舞重型武器斬向【${target.name}】！`,
      'border-amber-400 bg-amber-950/30'
    );
    await resolveSingleAttack(unit, target, { ...unit.basicAttack, name: `${unit.basicAttack.name}（巨武器追擊）` }, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (mode === 'monk_unarmed') {
    const target = getUnitAt(tx, ty);
    if ((!unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) ||
      !unit.unarmedAttack || !target || target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    const usedExtra = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
    const usedHaste = !unit.hasAction && !usedExtra && unit.hasHasteAction;
    if (usedExtra) {
      unit.extraAttackPending = Math.max(0, (unit.extraAttackPending || 0) - 1);
    } else if (usedHaste) {
      unit.hasHasteAction = false;
    } else {
      unit.hasAction = false;
      enforceSlowActionLimit(unit, 'action');
      unit.attackActionUsedThisTurn = true;
      if (unit.extraAttack && !unit.wildShapeOriginal && !unit.statuses.some(s => s.maxOneAttack)) {
        unit.extraAttackPending = (unit.extraAttackPending || 0) + 1;
      }
    }
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    const atkSpec = usedExtra
      ? { ...unit.unarmedAttack, name: `${unit.unarmedAttack.name}（額外攻擊）` }
      : usedHaste
        ? { ...unit.unarmedAttack, name: `${unit.unarmedAttack.name} [加速]` }
        : unit.unarmedAttack;
    await resolveSingleAttack(unit, target, atkSpec, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (mode === 'thrown_attack') {
    const target = getUnitAt(tx, ty);
    if ((!unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) || !unit.thrownAttack || !target || target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    const usedExtra = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
    const usedHaste = !unit.hasAction && !usedExtra && unit.hasHasteAction;
    if (usedExtra) {
      unit.extraAttackPending = Math.max(0, (unit.extraAttackPending || 0) - 1);
    } else if (usedHaste) {
      unit.hasHasteAction = false;
    } else {
      unit.hasAction = false;
      enforceSlowActionLimit(unit, 'action');
      unit.attackActionUsedThisTurn = true;
      grantExtraAttackIfEligible(unit);
    }
    syncAttacksRemaining(unit);
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    const thrownSpec = usedExtra
      ? { ...unit.thrownAttack, name: `${unit.thrownAttack.name}（額外攻擊）` }
      : usedHaste
        ? { ...unit.thrownAttack, name: `${unit.thrownAttack.name} [加速]` }
        : unit.thrownAttack;
    await resolveSingleAttack(unit, target, thrownSpec, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (mode === 'basic') {
    const target = getUnitAt(tx, ty);
    if ((!unit.hasAction && !unit.hasHasteAction && !(unit.extraAttackPending > 0)) || !target || target.faction === unit.faction) return;
    const usedExtra = !unit.hasAction && (unit.extraAttackPending || 0) > 0;
    const usedHaste = !unit.hasAction && !usedExtra && unit.hasHasteAction;
    if (usedExtra) {
      unit.extraAttackPending = Math.max(0, (unit.extraAttackPending || 0) - 1);
    } else if (usedHaste) {
      unit.hasHasteAction = false;
    } else {
      unit.hasAction = false;
      enforceSlowActionLimit(unit, 'action');
      unit.attackActionUsedThisTurn = !unit.basicAttack.isRangedSpell;
      if (isLightMeleeWeaponAttack(unit.basicAttack)) {
        unit.mainHandLightAttackUsedThisTurn = true;
      }
      unit.offhandAttackPending = Boolean(
        unit.mainHandLightAttackUsedThisTurn &&
        isLightMeleeWeaponAttack(unit.offhandAttack) &&
        unit.hasBonusAction
      );
      grantExtraAttackIfEligible(unit);
      if (unit.wildShapeBeast?.beastMultiattack && unit.wildShapeBeast?.secondaryAttack && !unit.statuses.some(s => s.maxOneAttack)) {
        unit.extraAttackPending = (unit.extraAttackPending || 0) + 1;
        unit.beastSecondaryAttackPending = true;
      }
    }
    syncAttacksRemaining(unit);
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    const atkSpec = usedExtra
      ? { ...unit.basicAttack, name: `${unit.basicAttack.name}（額外攻擊）` }
      : usedHaste
        ? { ...unit.basicAttack, name: `${unit.basicAttack.name} [加速]` }
        : unit.basicAttack;
    const result = await resolveSingleAttack(unit, target, atkSpec, false, false);
    if (result.hit && unit.basicAttack.saveStat && unit.basicAttack.applyStatus &&
      !unit.basicAttack.saveExtraDamage && target.hp > 0 && !target.isDead) {
      await applySavingEffectOnTarget(unit, target, {
        name: unit.basicAttack.name,
        saveStat: unit.basicAttack.saveStat,
        saveDc: unit.basicAttack.saveDc || 13,
        diceCount: 0,
        applyStatus: unit.basicAttack.applyStatus
      });
    }
    finishPlayerStep(unit);
    return;
  }

  if (mode.startsWith('consumable:')) {
    const itemId = mode.slice('consumable:'.length);
    const item = CONSUMABLES[itemId];
    if (!item || item.kind !== 'scroll' || !canUseCampaignConsumable(unit, itemId)) return;
    if (!battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    const undoDiceCount = beginActionUndoCapture();
    campaignState.consumables[itemId] -= 1;
    unit.hasAction = false;
    unit.leveledSpellCastThisTurn = true;
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;

    if (item.effectType === 'scroll_aoe_save') {
      const spell = { ...item, type: 'aoe_save', name: item.name, isSpell: true, spellLevel: item.spellLevel || 1, spellSchool: 'evocation' };
      const area = getAffectedTilesForAoe(unit, spell, tx, ty);
      const sharedDamage = rollDiceSet(spell.diceCount, spell.diceSides);
      playAoeSpellVfx({
        casterX: unit.x,
        casterY: unit.y,
        targetX: tx,
        targetY: ty,
        affectedTiles: area,
        dmgType: spell.dmgType || '火焰',
        aoeShape: spell.aoeShape || 'radius3',
        skillName: item.name
      });
      addCombatLog(
        `<span class="text-orange-300 font-bold">📜【${unit.name}】</span>施放《${item.name}》（${spell.diceCount}d${spell.diceSides} ${spell.dmgType}傷害，DC ${spell.saveDc}）！`,
        'border-orange-400 bg-orange-950/25'
      );
      const seenScrollUids = new Set();
      for (const point of area) {
        const target = getUnitAt(point.x, point.y);
        if (target && target.uid !== unit.uid && !target.isDead && target.hp > 0 && !seenScrollUids.has(target.uid)) {
          seenScrollUids.add(target.uid);
          await applySavingEffectOnTarget(unit, target, spell, 0, sharedDamage);
        }
      }
    } else if (item.effectType === 'scroll_auto_hit') {
      const target = getUnitAt(tx, ty);
      if (target && !target.isDead && target.hp > 0) {
        let totalForce = 0;
        const rolls = [];
        for (let i = 0; i < (item.missiles || 3); i++) {
          const r = rollDie(item.diceSides || 4) + (item.dmgBonusPerMissile || 1);
          totalForce += r;
          rolls.push(r);
        }
        playProjectileVfx({
          fromX: unit.x,
          fromY: unit.y,
          toX: target.x,
          toY: target.y,
          dmgType: item.dmgType || '力場',
          skillName: item.name || '魔法飛彈',
          style: 'missile',
          volleyCount: item.missiles || 3
        });
        const applied = applyDamageToUnit(unit, target, totalForce, item.dmgType || '力場', false, `《${item.name}》`, { isSpell: true, spellLevel: 1, suppressResistLog: true });
        const scrollNote = formatDamageModifierNote(battleState.lastDamageInfo);
        updateD20Display(
          applied,
          `${unit.name} · ${item.name}`,
          `3 枚必中飛彈 (${rolls.join('+')}) ➔ ${target.name}`,
          `必中造成 ${applied} 點${item.dmgType || '力場'}傷害${scrollNote}`,
          true,
          false
        );
        addCombatLog(
          `<span class="text-sky-300 font-bold">📜【${unit.name}】</span>施放《${item.name}》，3 枚必中飛彈 (${rolls.join('+')}) 對【${target.name}】造成 <b>${applied}</b> 點${item.dmgType || '力場'}傷害${scrollNote}！`,
          'border-sky-400 bg-sky-950/25'
        );
      }
    } else if (item.effectType === 'scroll_multi_attack') {
      const target = getUnitAt(tx, ty);
      if (target && !target.isDead && target.hp > 0) {
        addCombatLog(
          `<span class="text-orange-300 font-bold">📜【${unit.name}】</span>施放《${item.name}》，朝【${target.name}】射出 ${item.rays || 3} 道火焰射線！`,
          'border-orange-400 bg-orange-950/25'
        );
        for (let i = 1; i <= (item.rays || 3); i++) {
          if (target.isDead || target.hp <= 0) break;
          await resolveSingleAttack(unit, target, {
            id: `${item.id}_ray_${i}`,
            name: `${item.name}（第 ${i} 道）`,
            type: 'attack',
            range: item.range || 24,
            isSpell: true,
            isSpellAttack: true,
            isRangedSpell: true,
            atkMod: item.atkMod || 5,
            diceCount: item.diceCount || 2,
            diceSides: item.diceSides || 6,
            dmgMod: 0,
            dmgType: item.dmgType || '火焰'
          }, false, false);
        }
      }
    }
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (!mode.startsWith('skill:')) return;
  const skillId = mode.slice(6);
  let skill = unit.skills.find(s => s.id === skillId);
  if (!skill) return;
  skill = applyWarlockUpcast(unit, skill);

  if (skill.type === 'command_companion') {
    const companion = battleState.units.find(u =>
      u.isSummon && u.summonType === 'beast_companion' && u.summonerUid === unit.uid && !u.isDead && u.hp > 0
    );
    const target = getUnitAt(tx, ty);
    if (!companion || !companion.basicAttack || !target || target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    if (!unit.hasAction && (unit.extraAttackPending || 0) > 0) {
      unit.extraAttackPending = Math.max(0, unit.extraAttackPending - 1);
    } else if (unit.hasAction) {
      unit.hasAction = false;
      unit.attackActionUsedThisTurn = true;
      if (unit.extraAttack && !unit.wildShapeOriginal) {
        unit.extraAttackPending = (unit.extraAttackPending || 0) + 1;
      }
    } else {
      return;
    }
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    spawnFloatingText(companion.x, companion.y, '奉命出擊！', 'text-lime-300');
    addCombatLog(
      `<span class="text-lime-300 font-bold">🐾【${unit.name}】</span>發動《命令野獸夥伴攻擊》，指揮【${companion.name}】立即攻擊【${target.name}】！`,
      'border-lime-400 bg-lime-950/25'
    );
    const compRes = await resolveSingleAttack(companion, target, companion.basicAttack, false, false);
    if (compRes.hit && companion.basicAttack.saveStat && companion.basicAttack.applyStatus &&
      !companion.basicAttack.saveExtraDamage && target.hp > 0 && !target.isDead) {
      await applySavingEffectOnTarget(companion, target, {
        name: companion.basicAttack.name,
        saveStat: companion.basicAttack.saveStat,
        saveDc: companion.basicAttack.saveDc || 11,
        diceCount: 0,
        applyStatus: companion.basicAttack.applyStatus
      });
    }
    if (companion.wildShapeBeast?.beastMultiattack && companion.wildShapeBeast?.secondaryAttack &&
      target.hp > 0 && !target.isDead && battleState.active) {
      await resolveSingleAttack(companion, target, companion.wildShapeBeast.secondaryAttack, false, false);
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.maneuverAllyAttack) {
    const selection = battleState.multiSelectState?.skillId === skill.id
      ? battleState.multiSelectState
      : null;
    if (!selection) {
      if (!canUseSkill(unit, skill) ||
        !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
      const ally = getUnitAt(tx, ty);
      if (!ally || ally.faction !== unit.faction || ally.uid === unit.uid ||
        !ally.hasReaction || isIncapacitated(ally)) return;
      battleState.multiSelectState = { skillId: skill.id, allyUid: ally.uid };
      battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-people-group text-amber-300"></i> <b>${skill.name}</b>：${ally.name} 已準備以反應攻擊，請選擇其近戰觸及範圍內的敵人。`;
      renderAllBattleUI();
      return;
    }

    const ally = battleState.units.find(candidate => candidate.uid === selection.allyUid);
    const target = getUnitAt(tx, ty);
    if (!canUseSkill(unit, skill) || !ally || !target ||
      target.faction === unit.faction ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;

    battleState.multiSelectState = null;
    ally.hasReaction = false;
    consumeSkillResources(unit, skill);
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    addCombatLog(
      `<span class="text-amber-300 font-bold">📣【${unit.name}】</span>發動《${skill.name}》，消耗一次攻擊、附贈動作及戰技骰，命令【${ally.name}】以反應攻擊【${target.name}】！`,
      'border-amber-400 bg-amber-950/30'
    );
    await resolveSingleAttack(ally, target, {
      ...ally.basicAttack,
      name: `${ally.basicAttack.name}（指揮官打擊）`,
      extraDice: { count: 1, sides: skill.superiorityDieSides || 8 }
    }, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.maneuverAllyMove && battleState.multiSelectState?.skillId === skill.id) {
    const selection = battleState.multiSelectState;
    if (selection.phase === 'ally') {
      const ally = getUnitAt(tx, ty);
      if (!ally || ally.uid === unit.uid || ally.faction !== unit.faction ||
        !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
      const reachableTiles = computeReachableTiles(ally, Math.floor(ally.move / 2));
      if (reachableTiles.length === 0) {
        showToast(`${ally.name} 沒有可移動的空格。`);
        return;
      }
      selection.phase = 'move';
      selection.allyUid = ally.uid;
      battleState.selectedActionMode = 'maneuver_ally_move';
      battleState.reachableTiles = reachableTiles;
      battleState.validTargetTiles = [];
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-person-walking-arrow-right text-amber-300"></i> <b>${ally.name}</b>：選擇移動至藍色格子（最多 ${Math.floor(ally.move / 2)} 格；不會受到【${selection.targetName}】借機攻擊）。`;
      renderAllBattleUI();
      return;
    }
  }

  if (skill.maneuverSweep && battleState.multiSelectState?.skillId === skill.id &&
    battleState.multiSelectState.phase === 'sweep') {
    const selection = battleState.multiSelectState;
    const secondTarget = getUnitAt(tx, ty);
    if (!secondTarget || !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty) ||
      !spendManeuverDie(unit, skill)) return;
    const attackRoll = selection.attackRoll;
    const cover = evaluateLineAndCoverBetweenUnits(unit, secondTarget);
    const targetAc = getEffectiveAC(secondTarget) + cover.coverBonus;
    const hit = attackRoll.natural !== 1 &&
      (attackRoll.natural >= (unit.critMin || 20) || attackRoll.total >= targetAc);
    if (hit) {
      const damage = rollDie(skill.superiorityDieSides || 8);
      const applied = applyDamageToUnit(unit, secondTarget, damage, skill.dmgType || '揮砍', false, `《${skill.name}》`, { suppressResistLog: true });
      const sweepNote = formatDamageModifierNote(battleState.lastDamageInfo);
      addCombatLog(
        `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>《${skill.name}》沿用原攻擊檢定 ${attackRoll.total} 命中【${secondTarget.name}】（AC ${targetAc}），戰技骰造成 <b>${applied}</b> 點${skill.dmgType || '武器'}傷害${sweepNote}。`,
        'border-amber-400 bg-amber-950/25'
      );
    } else {
      addCombatLog(
        `<span class="text-slate-300">【${secondTarget.name}】避開《${skill.name}》的橫掃攻擊（沿用原攻擊檢定 ${attackRoll.total}，AC ${targetAc}）。</span>`,
        'border-slate-700 bg-slate-900/60'
      );
    }
    battleState.multiSelectState = null;
    finishPlayerStep(unit);
    return;
  }

  if (skill.maneuverAllyMove && battleState.multiSelectState?.skillId !== skill.id) {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    consumeSkillResources(unit, skill, { deferSuperiority: true });
    if (!skill.isBonusAction && isLightMeleeWeaponAttack(unit.basicAttack) && skill.isWeaponAttack) {
      unit.mainHandLightAttackUsedThisTurn = true;
      unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
    }
    const result = await resolveSingleAttack(unit, target, skill, false, false);
    if (!result.hit) {
      finishPlayerStep(unit);
      return;
    }
    if (!spendManeuverDie(unit, skill)) {
      finishPlayerStep(unit);
      return;
    }
    battleState.multiSelectState = {
      skillId: skill.id,
      phase: 'ally',
      targetUid: target.uid,
      targetName: target.name
    };
    battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-person-walking-arrow-right text-amber-300"></i> <b>${skill.name}</b>：攻擊命中；選擇一名可反應的盟友，讓其移動最多半速且不受被攻擊目標的借機攻擊。`;
    renderAllBattleUI();
    return;
  }

  if (skill.maneuverSweep && battleState.multiSelectState?.skillId !== skill.id) {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    consumeSkillResources(unit, skill, { deferSuperiority: true });
    if (!skill.isBonusAction && isLightMeleeWeaponAttack(unit.basicAttack) && skill.isWeaponAttack) {
      unit.mainHandLightAttackUsedThisTurn = true;
      unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
    }
    const result = await resolveSingleAttack(unit, target, skill, false, false);
    if (!result.hit) {
      finishPlayerStep(unit);
      return;
    }
    const validTargets = getSweepingAttackTargets(unit, target, target.y, skill.range || 1);
    if (validTargets.length === 0) {
      finishPlayerStep(unit);
      return;
    }
    battleState.multiSelectState = {
      skillId: skill.id,
      phase: 'sweep',
      primaryUid: target.uid,
      primaryX: target.x,
      primaryY: target.y,
      attackRoll: result.attackRoll
    };
    battleState.validTargetTiles = validTargets;
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-arrows-left-right text-amber-300"></i> <b>${skill.name}</b>：攻擊命中；選擇原目標 5 呎內、且在你觸及範圍內的另一名敵人。`;
    renderAllBattleUI();
    return;
  }

  if (skill.type === 'rally') {
    const ally = getUnitAt(tx, ty);
    if (!ally || ally.faction !== unit.faction || ally.uid === unit.uid ||
      ally.hp <= 0 || !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    const undoDiceCount = beginActionUndoCapture();
    consumeSkillResources(unit, skill);
    const roll = rollDie(skill.diceSides || 8);
    const granted = Math.max(0, roll + (unit.stats?.cha || 0));
    const previousTempHp = ally.tempHp || 0;
    ally.tempHp = Math.max(previousTempHp, granted);
    const gained = ally.tempHp - previousTempHp;
    spawnFloatingText(ally.x, ally.y, gained ? `+${gained} 暫時 HP` : `${previousTempHp} 暫時 HP`, 'text-cyan-300');
    addCombatLog(
      `<span class="text-cyan-300 font-bold">💪【${unit.name}】</span>使用《${skill.name}》鼓舞【${ally.name}】，擲出 d8(${roll}) + 魅力調整值 ${(unit.stats?.cha || 0) >= 0 ? '+' : ''}${unit.stats?.cha || 0}，${gained ? `獲得 ${gained} 點暫時 HP` : `保留較高的 ${previousTempHp} 點暫時 HP`}。`,
      'border-cyan-400 bg-cyan-950/25'
    );
    finishPlayerStep(unit);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (skill.type === 'evasive_footwork') {
    if (tx !== unit.x || ty !== unit.y) return;
    const undoDiceCount = beginActionUndoCapture();
    consumeSkillResources(unit, skill);
    const acBonus = rollDie(skill.diceSides || 8);
    unit.statuses = unit.statuses.filter(status => status.id !== 'evasive_footwork');
    unit.statuses.push({
      id: 'evasive_footwork',
      name: '閃避步法',
      duration: 1,
      acBonus,
      expiresAfterMovement: true
    });
    addCombatLog(
      `<span class="text-amber-300 font-bold">🏃【${unit.name}】</span>發動《${skill.name}》，消耗戰技骰擲出 ${acBonus}，本次移動期間 AC +${acBonus}。`,
      'border-amber-400 bg-amber-950/25'
    );
    selectActionMode('move', true);
    finishActionUndoCapture(undoDiceCount);
    return;
  }

  if (skill.type === 'multi_buff' && battleState.multiSelectState?.skillId === skill.id) {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction !== unit.faction) return;
    const selection = battleState.multiSelectState;
    if (selection.targetUids.includes(target.uid)) return;
    selection.targetUids.push(target.uid);
    const selectedNames = selection.targetUids
      .map(uid => battleState.units.find(candidate => candidate.uid === uid)?.name)
      .filter(Boolean);
    const maximum = skill.targetCount || 3;
    if (selection.targetUids.length >= maximum) {
      confirmMultiBuffSelection();
      return;
    }
    battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-hands-praying text-emerald-300"></i> <b>${skill.name}</b>：已選 ${selectedNames.map(name => `【${name}】`).join('、')}（${selection.targetUids.length}/${maximum}）。` +
      `<button type="button" onclick="confirmMultiBuffSelection()" class="ml-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">完成選取</button> 請繼續選擇，或完成施法。`;
    renderAllBattleUI();
    return;
  }

  if (battleState.multiSelectState && battleState.multiSelectState.skillId === skill.id) {
    const multiSelectState = battleState.multiSelectState;
    if (battleState.multiSelectState.dmgType) {
      skill = { ...skill, dmgType: battleState.multiSelectState.dmgType };
    }
    const target2 = getUnitAt(tx, ty);
    if (!target2) return;
    if (multiSelectState.isTwinnedHeal) {
      if (target2.faction !== unit.faction || target2.uid === multiSelectState.firstTargetUid) return;
      battleState.multiSelectState = null;
      const maxHealing = target2.statuses.some(status => status.maxHealingReceived);
      const diceTotal = maxHealing
        ? (skill.diceCount || 1) * (skill.diceSides || 4)
        : rollDiceSet(skill.diceCount || 1, skill.diceSides || 4).total;
      const healAmount = skill.type === 'flat_heal'
        ? (skill.flatHeal || 10)
        : diceTotal + (skill.healMod || 3);
      applyHealToUnit(unit, target2, healAmount, `${skill.name}（孿生第 2 目標）`);
      finishPlayerStep(unit);
      return;
    }
    if (multiSelectState.isTwinnedBuff) {
      const validTwinnedBuffTarget = skill.targetSelfOrEnemy
        ? (target2.uid === unit.uid || target2.faction !== unit.faction)
        : target2.faction === unit.faction;
      if (!validTwinnedBuffTarget || target2.uid === multiSelectState.firstTargetUid) return;
      if (skill.applyStatus?.mageArmor && target2.wearsArmor) {
        showToast('法師護甲只能施放於未穿著護甲的自願生物。');
        return;
      }
      battleState.multiSelectState = null;
      applySingleTargetBuffSpellEffect(unit, target2, skill, '（孿生第 2 目標）');
      finishPlayerStep(unit);
      return;
    }
    if (target2.faction === unit.faction) return;

    /* 魔法飛彈：自由分配 3 枚目標（可重複點選同一目標），點滿 3 枚同時結算 */
    if (multiSelectState.mode === 'magic_missile') {
      multiSelectState.targets.push(target2.uid);
      const totalMissiles = multiSelectState.totalMissiles || skill.missiles || 3;
      if (multiSelectState.targets.length < totalMissiles) {
        const countByName = new Map();
        multiSelectState.targets.forEach(uid => {
          const t = battleState.units.find(u => u.uid === uid);
          const name = t ? t.name.split(' · ')[0] : '敵軍';
          countByName.set(name, (countByName.get(name) || 0) + 1);
        });
        const allocText = [...countByName.entries()].map(([n, c]) => `${n}×${c}`).join('、');
        document.getElementById('board-hint').innerHTML =
          `<i class="fa-solid fa-wand-sparkles text-fuchsia-300"></i> <b>${skill.name}</b>：已分配 ${multiSelectState.targets.length}/${totalMissiles} 枚（${allocText}），請繼續點選射程內敵軍（可重複點選同一目標）！`;
        renderAllBattleUI();
        return;
      }
      const chosenUids = [...multiSelectState.targets];
      battleState.multiSelectState = null;
      await resolveMagicMissileVolley(unit, skill, chosenUids);
      finishPlayerStep(unit);
      return;
    }

    /* 酸液飛濺：點選相鄰第 2 目標，對兩名目標各自結算敏捷豁免 */
    if (multiSelectState.mode === 'acid_splash') {
      const target1 = battleState.units.find(u => u.uid === multiSelectState.firstTargetUid);
      battleState.multiSelectState = null;
      if (!target1 || target1.isDead || target1.hp <= 0) return;
      consumeSkillResources(unit, skill);
      const cov1 = evaluateLineAndCoverBetweenUnits(unit, target1);
      await applySavingEffectOnTarget(unit, target1, skill, cov1.coverBonus || 0);
      if (battleState.active && !target2.isDead && target2.hp > 0) {
        const cov2 = evaluateLineAndCoverBetweenUnits(unit, target2);
        await applySavingEffectOnTarget(unit, target2, skill, cov2.coverBonus || 0);
      }
      finishPlayerStep(unit);
      return;
    }

    battleState.multiSelectState = null;

    if (skill.type === 'twinned_attack') {
      await resolveSingleAttack(unit, target2, { ...skill, name: `${skill.name} (第2球)` }, false, false);
    } else if (skill.type === 'monk_flurry') {
      unit.flurryAttacksPending = 0;
      await resolveSingleAttack(unit, target2, { ...skill, name: `${skill.name} (第 2 拳)` }, false, false);
    } else if (skill.type === 'multi_attack' || skill.type === 'eldritch_blast') {
      const rayIdx = multiSelectState.rayIndex || 2;
      const rayUnit = multiSelectState.rayUnitLabel || (skill.type === 'eldritch_blast' ? '道光束' : '道射線');
      await resolveSingleAttack(unit, target2, { ...skill, name: `${skill.name}（第 ${rayIdx} ${rayUnit}）` }, false, false);
      multiSelectState.remaining -= 1;
      multiSelectState.rayIndex = rayIdx + 1;
      if (multiSelectState.remaining > 0 && !checkBattleOutcome()) {
        battleState.multiSelectState = multiSelectState;
        battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
        document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-burst text-amber-300"></i> <b>${skill.name}</b>：請選擇第 ${multiSelectState.rayIndex} ${rayUnit}目標（剩餘 ${multiSelectState.remaining} 道）。`;
        renderAllBattleUI();
        return;
      }
    } else if (multiSelectState.isTwinnedSecondTarget) {
      const twinnedSkill = multiSelectState.resolvedSkill || skill;
      if (['save_dmg', 'save_status'].includes(twinnedSkill.type)) {
        const cov = twinnedSkill.ignoreCover ? { coverBonus: 0 } : evaluateLineAndCoverBetweenUnits(unit, target2);
        await applySavingEffectOnTarget(unit, target2, { ...twinnedSkill, name: `${twinnedSkill.name}（孿生第 2 目標）` }, cov.coverBonus || 0);
      } else if (twinnedSkill.type === 'attack_save') {
        const res2 = await resolveSingleAttack(unit, target2, { ...twinnedSkill, name: `${twinnedSkill.name}（孿生第 2 目標）` }, false, false);
        if (res2.hit && target2.hp > 0 && !target2.isDead) {
          await applySavingEffectOnTarget(unit, target2, { ...twinnedSkill, diceCount: 0, dmgMod: 0 });
        }
      } else {
        await resolveSingleAttack(unit, target2, { ...twinnedSkill, name: `${twinnedSkill.name}（孿生第 2 目標）` }, false, false);
      }
    }
    battleState.multiSelectState = null;
    finishPlayerStep(unit);
    return;
  }

  if (skill.damageChoices) {
    const elemMeta = {
      '酸蝕': { emoji: '🧪', tone: 'emerald' },
      '強酸': { emoji: '🧪', tone: 'emerald' },
      '冷凍': { emoji: '❄️', tone: 'sky' },
      '火焰': { emoji: '🔥', tone: 'rose' },
      '閃電': { emoji: '⚡', tone: 'amber' },
      '毒素': { emoji: '☠️', tone: 'emerald' },
      '雷鳴': { emoji: '💥', tone: 'purple' }
    };
    const previewTarget = getUnitAt(tx, ty);
    const selectedDamage = await promptInlineChoice({
      badgeText: '🌈 元素傷害屬性選擇',
      dieLabel: '元素',
      dieValue: '🌈',
      title: `${unit.name} · 《${skill.name}》${previewTarget ? ` ➔【${previewTarget.name}】` : ''}`,
      bodyHtml: `<span class="text-sky-200">請選擇本次施放《${skill.name}》的元素傷害類型（避開敵軍抗性／針對弱點）：</span>`,
      actionsHeading: '🌈 點選傷害屬性：',
      options: skill.damageChoices.map(dmgType => {
        const meta = elemMeta[dmgType] || { emoji: '✨', tone: 'amber' };
        return {
          value: dmgType,
          label: `${meta.emoji} ${dmgType}`,
          tone: meta.tone,
          dieValue: meta.emoji,
          detail: `本次《${skill.name}》將造成「${dmgType}」屬性傷害。`
        };
      }),
      defaultValue: skill.damageChoices.includes(skill.dmgType) ? skill.dmgType : skill.damageChoices[0],
      confirmLabel: opt => `✅ 確認以「${opt.value}」屬性施放`,
      cancelLabel: '↩️ 取消／返回'
    });
    if (!selectedDamage || !skill.damageChoices.includes(selectedDamage)) return false;
    skill = { ...skill, dmgType: selectedDamage };
  }

  if (!canUseSkill(unit, skill)) return;

  if (skill.type === 'multi_buff') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction !== unit.faction) return;
    consumeSkillResources(unit, skill);
    battleState.multiSelectState = { skillId: skill.id, targetUids: [target.uid] };
    const maximum = skill.targetCount || 3;
    if (maximum === 1) {
      confirmMultiBuffSelection();
      return;
    }
    battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
    document.getElementById('board-hint').innerHTML =
      `<i class="fa-solid fa-hands-praying text-emerald-300"></i> <b>${skill.name}</b>：已選【${target.name}】（1/${maximum}）。` +
      `<button type="button" onclick="confirmMultiBuffSelection()" class="ml-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">完成選取</button> 請繼續選擇，或完成施法。`;
    renderAllBattleUI();
    return;
  }

  if (skill.type === 'teleport') {
    consumeSkillResources(unit, skill);
    unit.x = tx;
    unit.y = ty;
    battleState.moveAnchorPos = { x: unit.x, y: unit.y };
    battleState.moveAnchorMove = unit.remainingMove;
    playSfx('heal');
    spawnFloatingText(tx, ty, '迷蹤瞬移！', 'text-purple-300');
    addCombatLog(`<span class="text-purple-300 font-bold">🌫️【${unit.name}】</span>施放《${skill.name}》，瞬間移動至 (${tx + 1}, ${ty + 1})！`, 'border-purple-400 bg-slate-900/75');
    await triggerZoneEffectsOnUnit(unit, '瞬移踏入領域');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'conjure_animals') {
    const shuffledBeasts = [...CR2_SUMMON_BEASTS].sort(() => Math.random() - 0.5);
    let chosenBeast = null;
    let spawnPos = null;
    for (const beast of shuffledBeasts) {
      const pos = canPlaceFootprint(tx, ty, beast.size)
        ? { x: tx, y: ty }
        : findFreeFootprintNear(tx, ty, beast.size, 4) || findFreeFootprintNear(unit.x, unit.y, beast.size, 5);
      if (pos) {
        chosenBeast = beast;
        spawnPos = pos;
        break;
      }
    }
    if (!chosenBeast || !spawnPos) {
      showToast('周圍沒有足夠空間容納大型／巨型 CR 2 召喚野獸！');
      return;
    }
    consumeSkillResources(unit, skill);
    const beastUnit = createConjuredBeastUnit(unit, chosenBeast, spawnPos.x, spawnPos.y);
    insertSummonIntoBattle(unit, beastUnit);
    playSfx('heal');
    spawnFloatingText(spawnPos.x, spawnPos.y, `🐾召喚 ${chosenBeast.name.split(' ')[0]}！`, 'text-emerald-300');
    addCombatLog(
      `<span class="text-emerald-300 font-black">🐾【${unit.name}】</span>施放 3 環《${skill.name}》，從 CR 2 野獸池召喚了【${chosenBeast.name}】（${chosenBeast.traitsSummary}，HP ${chosenBeast.maxHp} · AC ${chosenBeast.ac}），以先攻 <b>${beastUnit.initiative}</b> 加入我方作戰！`,
      'border-emerald-400 bg-emerald-950/30'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'summon_familiar') {
    if (isPillar(tx, ty) || getOccupyingUnitAt(tx, ty)) return;
    const isChain = unit.classId === 'warlock' && unit.pactBoon === 'chain';
    const familiars = getAvailableFamiliars(isChain);
    const chosenId = await promptInlineChoice({
      badgeText: '🦉 尋獲魔寵：選擇魔寵形態',
      dieLabel: '魔寵',
      dieValue: '🦉',
      title: `${unit.name} · 《${skill.name}》於 (${tx + 1}, ${ty + 1}) 召喚`,
      bodyHtml: `<span class="text-sky-200">選擇要召喚的動物靈魂魔寵${isChain ? '（含鎖鏈魔契進階魔寵）' : ''}：</span>`,
      actionsHeading: '🦉 請點選要召喚的魔寵：',
      options: familiars.map(f => ({
        value: f.id,
        label: `${f.name.split(' (')[0]}${f.isChainFamiliar ? ' [進階]' : ''}（AC ${f.ac} · HP ${f.maxHp}${f.flyby ? ' · 飛掠' : ''}）`,
        tone: f.isChainFamiliar ? 'purple' : 'sky',
        dieValue: `AC${f.ac}`,
        detail: `${f.name}｜AC ${f.ac} · HP ${f.maxHp} · ${f.speedText}${f.flyby ? ' · 擁有「飛掠 (Flyby)」不觸發借機攻擊' : ''}`
      })),
      defaultValue: familiars[0]?.id,
      confirmLabel: opt => `✅ 確認召喚：${opt.label.split('（')[0]}`,
      cancelLabel: '↩️ 取消／返回'
    });
    if (!chosenId) return false;
    const chosen = familiars.find(f => f.id === chosenId);
    if (!chosen) return false;
    consumeSkillResources(unit, skill);
    // 驅散同施法者先前存在的魔寵
    battleState.units = battleState.units.filter(u =>
      !(u.isSummon && ['familiar', 'chain_familiar'].includes(u.summonType) && u.summonerUid === unit.uid)
    );
    const familiarUnit = createFamiliarUnit(unit, chosen, tx, ty);
    insertSummonIntoBattle(unit, familiarUnit);
    playSfx('heal');
    spawnFloatingText(tx, ty, `召喚 ${chosen.name.split(' ')[0]}！`, 'text-sky-300');
    addCombatLog(
      `<span class="text-sky-300 font-bold">🦉【${unit.name}】</span>施放《${skill.name}》，在 (${tx + 1}, ${ty + 1}) 召喚了【${chosen.name}】（AC ${chosen.ac} · HP ${chosen.maxHp} · ${chosen.speedText}）！`,
      'border-sky-400 bg-slate-900/75'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'help_action' || skill.type === 'mage_hand_legerdemain') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    consumeSkillResources(unit, skill);
    target.statuses = target.statuses.filter(s => s.id !== 'helped_target');
    target.statuses.push({
      id: 'helped_target',
      name: skill.type === 'mage_hand_legerdemain' ? '✋法師之手干擾 (下次被攻優勢)' : '🤝協助干擾 (下次被攻優勢)',
      duration: 2,
      nextAttackAdvantage: true,
      sourceUid: unit.uid
    });
    playSfx('click');
    spawnFloatingText(target.x, target.y, '下次受攻優勢！', 'text-amber-300');
    addCombatLog(
      `<span class="text-amber-300 font-bold">🤝【${unit.name}】</span>對【${target.name}】使用《${skill.name}》，我方下一次對其發動的攻擊檢定獲得優勢！`,
      'border-amber-400 bg-amber-950/25'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'fast_hands_heal') {
    const ally = battleState.units.find(u => u.faction === 'player' && !u.isDead && unitOccupiesTile(u, tx, ty));
    if (!ally) return;
    if ((campaignState.consumables?.potion_greater || 0) > 0) {
      campaignState.consumables.potion_greater -= 1;
      unit.hasBonusAction = false;
      const heal = rollDiceSet(4, 4).total + 4;
      applyHealToUnit(unit, ally, heal, '快手：強效治療藥水');
    } else if ((campaignState.consumables?.potion_heal || 0) > 0) {
      campaignState.consumables.potion_heal -= 1;
      unit.hasBonusAction = false;
      const heal = rollDiceSet(2, 4).total + 2;
      applyHealToUnit(unit, ally, heal, '快手：治療藥水');
    } else {
      if (skill.usedInEncounter) {
        showToast('沒有治療藥水且本場快手急救已使用。');
        return;
      }
      skill.usedInEncounter = true;
      unit.hasBonusAction = false;
      const heal = Math.max(1, rollDie(4) + (unit.stats?.dex || 0));
      applyHealToUnit(unit, ally, heal, '快手：戰地急救包');
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'vow_of_enmity') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    consumeSkillResources(unit, skill);
    target.statuses = target.statuses.filter(s => !(s.vowEnmityTarget && s.sourceUid === unit.uid));
    target.statuses.push({
      ...skill.applyStatus,
      sourceUid: unit.uid
    });
    playSfx('click');
    spawnFloatingText(target.x, target.y, '仇敵誓約！', 'text-amber-300');
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>發動復仇誓言《仇敵誓約》鎖定【${target.name}】，接下來 10 輪對其所有攻擊檢定獲得優勢！`,
      'border-amber-400 bg-amber-950/30'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'abjure_enemy') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    consumeSkillResources(unit, skill);
    const saveDisadv = ['fiend', 'undead'].includes(target.creatureType);
    const res = await applySavingEffectOnTarget(unit, target, {
      name: skill.name,
      saveStat: 'wis',
      saveDc: skill.saveDc || 13,
      saveDisadvantage: saveDisadv,
      diceCount: 0,
      applyStatus: {
        id: 'abjured_enemy',
        name: '放逐仇敵 (恐懼/定身)',
        duration: 10,
        frightened: true,
        rooted: true,
        endsOnDamage: true
      }
    });
    if (res.saved && target.hp > 0 && !target.isDead) {
      target.statuses.push({
        id: 'abjured_slow',
        name: '放逐威懾 (速度減半)',
        duration: 10,
        movePenalty: Math.max(2, Math.floor((target.move || 6) / 2)),
        endsOnDamage: true,
        sourceUid: unit.uid
      });
      addCombatLog(`<span class="text-amber-300">【${target.name}】</span>雖通過豁免，速度仍因《放逐仇敵》減半！`, 'border-amber-400 bg-slate-900/75');
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'minor_conjuration') {
    if (isPillar(tx, ty) || getOccupyingUnitAt(tx, ty) ||
      !battleState.validTargetTiles.some(tile => tile.x === tx && tile.y === ty)) return;
    consumeSkillResources(unit, skill);
    const previous = battleState.pillars.find(p => p.conjuredByUid === unit.uid);
    battleState.pillars = battleState.pillars.filter(p => p.conjuredByUid !== unit.uid);
    battleState.pillars.push({
      x: tx,
      y: ty,
      isConjuredObstacle: true,
      conjuredByUid: unit.uid,
      conjuredByName: unit.name,
      name: '微型召喚障礙物'
    });
    playSfx('heal');
    spawnFloatingText(tx, ty, '召喚掩體！', 'text-sky-300');
    addCombatLog(
      `<span class="text-sky-300 font-bold">🧊【${unit.name}】</span>發動《${skill.name}》，在 (${tx + 1}, ${ty + 1}) 召喚中型障礙物（阻擋移動並提供半掩體 +2 AC）${previous ? '；先前的召喚物已消散' : ''}。`,
      'border-sky-400 bg-slate-900/75'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'stabilize') {
    const ally = battleState.units.find(u => u.faction === 'player' && !u.isDead && u.hp <= 0 && u.x === tx && u.y === ty);
    if (!ally) return;
    consumeSkillResources(unit, skill);
    ally.isStabilized = true;
    ally.deathSaves = { success: 3, failure: ally.deathSaves?.failure || 0 };
    playSfx('heal');
    spawnFloatingText(ally.x, ally.y, '傷勢穩定！', 'text-emerald-300');
    addCombatLog(`<span class="text-emerald-300 font-bold">🩺【${unit.name}】</span>施放《${skill.name}》，使瀕死的【${ally.name}】傷勢立即穩定！`, 'border-emerald-400 bg-emerald-950/25');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'revivify') {
    const ally = battleState.units.find(u => u.faction === 'player' && (u.hp <= 0 || u.isDead) && u.x === tx && u.y === ty);
    if (!ally) return;
    consumeSkillResources(unit, skill);
    ally.isDead = false;
    ally.isStabilized = false;
    ally.hp = 1;
    ally.deathSaves = { success: 0, failure: 0 };
    applyProneCondition(ally);
    playSfx('heal');
    spawnFloatingText(ally.x, ally.y, '復活 +1 HP！', 'text-amber-300');
    addCombatLog(`<span class="text-amber-300 font-black">🌟【${unit.name}】</span>施放《${skill.name}》，令【${ally.name}】重返人世並恢復 1 點生命值！`, 'border-amber-400 bg-amber-950/35');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'lesser_restoration') {
    const ally = getUnitAt(tx, ty);
    if (!ally || ally.faction !== unit.faction) return;
    const clearable = ally.statuses.filter(s =>
      s.blinded || s.deafened || s.paralyzed || s.poisoned ||
      ['blinded', 'deafened', 'paralyzed', 'poisoned'].includes(s.id)
    );
    if (!clearable.length) {
      showToast(`【${ally.name}】目前沒有目盲、耳聾、麻痺或中毒狀態。`);
      return;
    }
    consumeSkillResources(unit, skill);
    const removed = clearable[0];
    ally.statuses = ally.statuses.filter(s => s !== removed);
    playSfx('heal');
    spawnFloatingText(ally.x, ally.y, `解除 ${removed.name}`, 'text-emerald-300');
    addCombatLog(`<span class="text-emerald-300 font-bold">✨【${unit.name}】</span>施放《${skill.name}》，淨化【${ally.name}】身上的《${removed.name}》！`, 'border-emerald-400 bg-emerald-950/25');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'feinting_attack') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction || getUnitDistance(unit, target) > 1) return;
    consumeSkillResources(unit, skill);
    unit.statuses = unit.statuses.filter(s => s.id !== 'feinting_ready');
    unit.statuses.push({
      id: 'feinting_ready',
      name: `佯攻預備 (${target.name.split(' ')[0]})`,
      duration: 1,
      targetUid: target.uid,
      feintBonusDie: skill.diceSides || 8
    });
    spawnFloatingText(unit.x, unit.y, '佯攻蓄勢！', 'text-amber-300');
    addCombatLog(
      `<span class="text-amber-300 font-bold">🎭【${unit.name}】</span>以附贈動作與 1 顆戰技骰對【${target.name}】發動《${skill.name}》，本回合下次對其攻擊獲得優勢並加 1d${skill.diceSides || 8} 傷害！`,
      'border-amber-400 bg-amber-950/25'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'war_priest_attack') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction || !unit.basicAttack || (unit.warPriestRemaining || 0) <= 0) return;
    unit.hasBonusAction = false;
    unit.warPriestRemaining -= 1;
    addCombatLog(
      `<span class="text-amber-300 font-bold">⚔️【${unit.name}】</span>發動戰爭領域《戰爭祭司》（剩餘 ${unit.warPriestRemaining} 次），以附贈動作追加 1 次武器攻擊！`,
      'border-amber-400 bg-amber-950/25'
    );
    await resolveSingleAttack(unit, target, {
      ...unit.basicAttack,
      name: `${unit.basicAttack.name}（戰爭祭司）`
    }, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'heal' || skill.type === 'flat_heal' || skill.type === 'lay_on_hands') {
    const ally = battleState.units.find(u => u.faction === 'player' && !u.isDead && unitOccupiesTile(u, tx, ty));
    if (!ally) return;
    if (skill.type === 'lay_on_hands') {
      const isPoisoned = hasCondition(ally, 'poisoned');
      if (isPoisoned && unit.resourcePool.current >= 5 &&
        await promptInlineReaction({
          dieValue: '🧪',
          accent: 'sky',
          title: '聖療選擇：淨化中毒或恢復 HP？',
          bodyHtml: `<b class="text-sky-300">${ally.name}</b> 正處於中毒狀態。是否花費 <b>5 點聖療池</b> 直接中和毒素？（或改為治療生命值）`,
          confirmLabel: '🧪 消耗 5 點中和毒素',
          cancelLabel: '💚 改為恢復 HP'
        })) {
        unit.resourcePool.current -= 5;
        unit.hasAction = false;
        ally.statuses = ally.statuses.filter(s => !s.poisoned && s.id !== 'poisoned');
        playSfx('heal');
        spawnFloatingText(ally.x, ally.y, '淨化毒素！', 'text-emerald-300');
        addCombatLog(`<span class="text-emerald-300 font-bold">✨【${unit.name}】</span>消耗 5 點聖療池，為【${ally.name}】中和毒素！`, 'border-emerald-400 bg-emerald-950/25');
        finishPlayerStep(unit);
        return;
      }
      const requested = await promptInlineLayOnHands(unit, ally);
      if (!Number.isInteger(requested) || requested < 1 || requested > unit.resourcePool.current) return false;
      unit.resourcePool.current -= requested;
      unit.hasAction = false;
      applyHealToUnit(unit, ally, requested, skill.name);
      finishPlayerStep(unit);
      return;
    }
    consumeSkillResources(unit, skill);
    const maxHealing = ally.statuses.some(status => status.maxHealingReceived);
    const diceTotal = maxHealing
      ? (skill.diceCount || 1) * (skill.diceSides || 4)
      : rollDiceSet(skill.diceCount || 1, skill.diceSides || 4).total;
    const healAmount = skill.type === 'flat_heal'
      ? (skill.flatHeal || 10)
      : diceTotal + (skill.healMod || 3);
    applyHealToUnit(unit, ally, healAmount, skill.name);
    if (tryStartTwinnedSecondTarget(unit, skill, ally, { isBuff: true, isHeal: true })) {
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'buff') {
    const target = getUnitAt(tx, ty);
    const validTarget = skill.targetSelfOrEnemy
      ? target && (target.uid === unit.uid || target.faction !== unit.faction)
      : target && target.faction === unit.faction;
    if (!validTarget) return;
    if (skill.applyStatus?.mageArmor && target.wearsArmor) {
      showToast('法師護甲只能施放於未穿著護甲的自願生物。');
      return;
    }
    consumeSkillResources(unit, skill);
    applySingleTargetBuffSpellEffect(unit, target, skill);

    /* 奧術守護：防護學派施放1環或更高防護法術（buff）時創建/恢復護盾 */
    triggerArcaneWardOnCast(unit, skill);

    /* 術士超魔：孿生法術（Twinned Spell）對單體增益法術（如加速術／飛行術／隱形術／法師護甲）開啟第 2 友軍目標 */
    if (!skill.targetSelfOnly && tryStartTwinnedSecondTarget(unit, skill, target, { isBuff: true })) {
      return;
    }

    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'dispel_magic') {
    const target = getUnitAt(tx, ty);
    if (!target || (!skill.targetAny && !skill.targetEnemy && target.faction !== unit.faction) ||
      (skill.targetEnemy && target.faction === unit.faction) ||
      (skill.targetSelfOrAlly && target.faction !== unit.faction)) return;
    const statusIndex = target.statuses.findIndex(status =>
      status.concentration || status.sourceUid || status.magical
    );
    if (statusIndex < 0) {
      showToast(`【${target.name}】沒有可解除的魔法效果。`);
      return;
    }
    const [removedStatus] = target.statuses.splice(statusIndex, 1);
    const statusCaster = battleState.units.find(candidate => candidate.uid === removedStatus.sourceUid);
    if (statusCaster?.concentratingOn?.name === removedStatus.name) endConcentration(statusCaster);
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    addCombatLog(
      `<span class="text-sky-300 font-bold">✨【${unit.name}】</span>施放《${skill.name}》，解除【${target.name}】身上的《${removedStatus.name}》。`,
      'border-sky-400 bg-slate-900/75'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'spiritual_weapon') {
    const target = getUnitAt(tx, ty);
    if (!target || target.faction === unit.faction) return;
    const active = unit.statuses.some(s => s.id === 'spiritual_weapon');
    if (!active) {
      consumeSkillResources(unit, skill);
      unit.statuses.push({ id: 'spiritual_weapon', name: '靈體武器', duration: 10, sourceUid: unit.uid });
    } else {
      unit.hasBonusAction = false;
      battleState.moveAnchorPos = { x: unit.x, y: unit.y };
      battleState.moveAnchorMove = unit.remainingMove;
    }
    await resolveSingleAttack(unit, target, skill, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'aoe_buff') {
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    const area = getAffectedTilesForAoe(unit, skill, tx, ty);
    const blessedNames = [];
    const seenBuffUids = new Set();
    area.forEach(pt => {
      const ally = getUnitAt(pt.x, pt.y);
      if (ally && ally.faction === unit.faction && skill.applyStatus && !seenBuffUids.has(ally.uid)) {
        seenBuffUids.add(ally.uid);
        ally.statuses = ally.statuses.filter(s => s.id !== skill.applyStatus.id);
        const extendedDur = getExtendedSpellDuration(unit, skill.applyStatus.duration, skill.name);
        ally.statuses.push({ ...skill.applyStatus, duration: extendedDur, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
        playBuffVfx(ally.x, ally.y, 'gold');
        spawnFloatingText(ally.x, ally.y, '祝福 +1d4', 'text-emerald-300');
        blessedNames.push(ally.name);
      }
    });
    playSfx('heal');
    addCombatLog(`<span class="text-emerald-300 font-bold">🌟【${unit.name}】</span>施放《${skill.name}》，為【${blessedNames.join('、') || '範圍內友軍'}】加持祝福（${formatStatusDuration(skill.applyStatus)}）！`, 'border-emerald-400 bg-emerald-950/25');
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'flaming_sphere') {
    if (isPillar(tx, ty) || getOccupyingUnitAt(tx, ty)) {
      showToast('《熾焰法球》必須召喚於射程內的無人空地格！');
      return;
    }
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    const resolvedZoneDuration = getExtendedSpellDuration(unit, skill.zoneDuration || 10, skill.name);
    battleState.activeZones.push({
      id: `zone_${Date.now()}_${Math.random()}`,
      type: 'flaming_sphere',
      name: skill.name,
      casterUid: unit.uid,
      casterName: unit.name,
      casterFaction: unit.faction,
      spellLevel: skill.slotLevel || skill.spellLevel || 2,
      spellSchool: skill.spellSchool || 'conjuration',
      saveDc: skill.saveDc || 13,
      saveStat: 'dex',
      duration: resolvedZoneDuration,
      diceCount: skill.diceCount || 2,
      diceSides: skill.diceSides || 6,
      dmgType: skill.dmgType || '火焰',
      center: { x: tx, y: ty },
      tiles: [{ x: tx, y: ty }],
      triggeredThisRound: {}
    });
    maybeIgniteWebZonesAtTiles(unit, [{ x: tx, y: ty }], '火焰');
    playSfx('hit');
    spawnFloatingText(tx, ty, '🔥召喚熾焰法球！', 'text-orange-300');
    addCombatLog(
      `<span class="text-orange-300 font-bold">🔥【${unit.name}】</span>於 (${tx + 1}, ${ty + 1}) 召喚了一顆《${skill.name}》（持續 ${resolvedZoneDuration} 輪 · 專注）！任何生物在 1 格內結束回合時將過 DC ${skill.saveDc || 13} 敏豁（2d6 火焰，成功減半）；你現在及後續每回合可用<b>附贈動作</b>驅動火球撞擊敵軍！`,
      'border-orange-400 bg-orange-950/30'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'sleep_pool' || skill.type === 'color_spray_pool') {
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    const area = getAffectedTilesForAoe(unit, skill, tx, ty);
    const isSleep = skill.type === 'sleep_pool';
    playAoeSpellVfx({
      casterX: unit.x,
      casterY: unit.y,
      targetX: tx,
      targetY: ty,
      affectedTiles: area,
      dmgType: isSleep ? '心靈' : '光耀',
      aoeShape: skill.aoeShape || 'radius3',
      skillName: skill.name
    });
    const diceCount = skill.diceCount || (isSleep ? 5 : 6);
    const diceSides = skill.diceSides || (isSleep ? 8 : 10);
    const poolRoll = rollDiceSet(diceCount, diceSides);
    let remainingPool = poolRoll.total;
    const seenUids = new Set();
    const candidates = [];
    area.forEach(pt => {
      const victim = getUnitAt(pt.x, pt.y);
      if (!victim || victim.isDead || victim.hp <= 0 || seenUids.has(victim.uid)) return;
      if (isUnitEthereal(victim)) return;
      if (!isSleep && victim.uid === unit.uid) return;
      seenUids.add(victim.uid);
      if (isSleep) {
        if (victim.creatureType === 'undead' || victim.feyAncestry || victim.immuneCharmed || hasCondition(victim, 'unconscious')) return;
      } else {
        if (hasCondition(victim, 'blinded') || hasCondition(victim, 'unconscious')) return;
      }
      candidates.push(victim);
    });
    candidates.sort((a, b) => a.hp - b.hp);
    const affectedNames = [];
    for (const victim of candidates) {
      if (remainingPool < victim.hp) break;
      remainingPool -= victim.hp;
      const statusToApply = skill.applyStatus || (isSleep
        ? { id: 'sleep', name: '沉睡', duration: 10, unconscious: true, incapacitated: true, prone: true, rooted: true, endsOnDamage: true }
        : { id: 'color_spray', name: '七彩目盲', duration: 1, blinded: true });
      const resolvedDuration = getExtendedSpellDuration(unit, statusToApply.duration, skill.name);
      victim.statuses = victim.statuses.filter(s => s.id !== statusToApply.id);
      victim.statuses.push({
        ...statusToApply,
        duration: resolvedDuration,
        sourceUid: unit.uid
      });
      if (isSleep && isIncapacitated(victim)) endConcentration(victim);
      spawnFloatingText(victim.x, victim.y, isSleep ? '💤 沉睡！' : '🌈 目盲！', isSleep ? 'text-indigo-300' : 'text-amber-300');
      affectedNames.push(`${victim.name.split(' · ')[0]}(${victim.hp}HP)`);
    }
    playSfx('heal');
    updateD20Display(
      poolRoll.total,
      `${unit.name} · ${skill.name}`,
      `${diceCount}d${diceSides}(${poolRoll.rolls.join('+')}) = ${poolRoll.total} HP 影響池（無豁免）`,
      affectedNames.length > 0
        ? `${isSleep ? '依序催眠' : '依序致盲'}：${affectedNames.join('、')}（剩餘池 ${remainingPool}）`
        : `範圍內無符合條件或 HP ≤ ${poolRoll.total} 的目標`,
      affectedNames.length > 0,
      false
    );
    addCombatLog(
      `<span class="text-purple-300 font-bold">✨【${unit.name}】</span>施放《${skill.name}》（無豁免 · <code class="text-amber-200">${diceCount}d${diceSides}(${poolRoll.rolls.join('+')}) = ${poolRoll.total} HP 池</code>），按當前 HP 由低至高${isSleep ? '催眠' : '致盲'}：<b>${affectedNames.length ? affectedNames.join('、') : '無目標受影響'}</b>（剩餘 ${remainingPool} HP）！`,
      'border-purple-400 bg-purple-950/30'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'aoe_save') {
    consumeSkillResources(unit, skill);
    triggerArcaneWardOnCast(unit, skill);
    const area = getAffectedTilesForAoe(unit, skill, tx, ty);
    let sharedDamage = skill.diceCount > 0
      ? rollDiceSet(skill.diceCount, skill.diceSides || 6)
      : null;
    if (sharedDamage && (skill.isSpell || skill.spellLevel || skill.isCantrip) &&
      !['cloud_daggers', 'flaming_sphere', 'spike_growth', 'spirit_guardians', 'stinking_cloud', 'moonbeam'].includes(skill.persistentZone)) {
      const empRes = await promptEmpoweredSpellReroll(unit, sharedDamage.rolls, skill.diceSides || 6, skill.name);
      sharedDamage = { rolls: empRes.rolls, total: empRes.total };
    }
    if (sharedDamage && ['閃電', '雷鳴'].includes(skill.dmgType) &&
      unit.faction === 'player' && unit.classId === 'cleric' &&
      unit.subclassId === 'tempest' && (unit.resourcePool?.current || 0) >= 1) {
      const maxTotal = skill.diceCount * (skill.diceSides || 6);
      const wantsDestructive = await promptInlineReaction({
        dieValue: '⚡',
        accent: 'amber',
        title: '風暴領域引導神力：《毀滅狂怒 (Destructive Wrath)》',
        bodyHtml: `<b class="text-sky-300">${unit.name}</b> 施放《${skill.name}》（${skill.diceCount}d${skill.diceSides} ${skill.dmgType}傷）。是否消耗 1 次引導神力使傷害骰直接取最大值（<b>${maxTotal}</b>）？`,
        confirmLabel: `⚡ 發動毀滅狂怒 (${maxTotal} 傷)`,
        cancelLabel: '維持擲骰結果'
      });
      if (wantsDestructive) {
        unit.resourcePool.current = Math.max(0, unit.resourcePool.current - 1);
        sharedDamage = {
          rolls: Array(skill.diceCount).fill(skill.diceSides || 6),
          total: maxTotal
        };
        addCombatLog(`<span class="text-sky-300 font-bold">⚡【${unit.name}】</span>發動《毀滅狂怒》，《${skill.name}》${skill.dmgType}傷害直接取最大值 <b>${maxTotal}</b>！`, 'border-sky-400 bg-slate-900/75');
      }
    }

    let activeZone = null;
    if (skill.persistentZone) {
      const resolvedZoneDuration = getExtendedSpellDuration(unit, skill.zoneDuration || 3, skill.name);
      activeZone = {
        id: `zone_${Date.now()}_${Math.random()}`,
        type: skill.persistentZone,
        name: skill.name,
        casterUid: unit.uid,
        casterName: unit.name,
        casterFaction: unit.faction,
        spellLevel: skill.slotLevel || skill.spellLevel || 0,
        spellSchool: skill.spellSchool || null,
        saveDc: skill.saveDc || 13,
        saveStat: skill.saveStat,
        duration: resolvedZoneDuration,
        diceCount: skill.diceCount,
        diceSides: skill.diceSides,
        dmgType: skill.dmgType,
        applyStatus: skill.applyStatus,
        center: { x: tx, y: ty },
        tiles: area.filter(pt => !isPillar(pt.x, pt.y)),
        triggeredThisRound: {}
      };
      battleState.activeZones.push(activeZone);
    }

    playAoeSpellVfx({
      casterX: unit.x,
      casterY: unit.y,
      targetX: tx,
      targetY: ty,
      affectedTiles: area,
      dmgType: skill.dmgType || (skill.persistentZone === 'web' || skill.persistentZone === 'entangle' ? '毒素' : '火焰'),
      aoeShape: skill.aoeShape || 'radius3',
      skillName: skill.name
    });
    addCombatLog(
      `<span class="text-purple-300 font-bold">🔥【${unit.name}】</span>施放範圍法術《${skill.name}》（${getAoeShapeLabel(skill.aoeShape)}${activeZone ? ` · 地形持續 ${activeZone.duration >= 50 ? '整場戰鬥' : `${activeZone.duration} 輪`}` : ''}）！`,
      'border-purple-400 bg-purple-950/25'
    );
    const orderedArea = [
      ...area.filter(pt => pt.x === tx && pt.y === ty),
      ...area.filter(pt => pt.x !== tx || pt.y !== ty)
    ];
    const skipImmediateSave = skill.persistentZone === 'moonbeam' ||
      ['cloud_daggers', 'flaming_sphere', 'spike_growth', 'spirit_guardians', 'stinking_cloud', 'darkness', 'fog_cloud', 'silence'].includes(skill.persistentZone);
    if (!skipImmediateSave && unit.classId === 'sorcerer') {
      const uniqueVictims = [];
      const tmpSeen = new Set();
      orderedArea.forEach(pt => {
        const v = getUnitAt(pt.x, pt.y);
        if (v && v.uid !== unit.uid && !v.isDead && v.hp > 0 && !isUnitEthereal(v) && !tmpSeen.has(v.uid)) {
          if (!(skill.ignoreAllies && v.faction === unit.faction)) {
            tmpSeen.add(v.uid);
            uniqueVictims.push(v);
          }
        }
      });
      if (unit.lastCastMetamagic === 'careful') {
        const alliesInArea = uniqueVictims.filter(v => v.faction === unit.faction);
        if (alliesInArea.length > 0) {
          unit._carefulProtectedUids = await promptCarefulSpellAllies(unit, alliesInArea, skill.name);
        }
      } else if (unit.lastCastMetamagic === 'heightened') {
        const enemiesInArea = uniqueVictims.filter(v => v.faction !== unit.faction);
        if (enemiesInArea.length > 1) {
          const clickedEnemy = getUnitAt(tx, ty);
          const defaultUid = clickedEnemy && clickedEnemy.faction !== unit.faction ? clickedEnemy.uid : enemiesInArea[0].uid;
          unit._heightenedTargetUid = await promptHeightenedSpellTarget(unit, enemiesInArea, defaultUid, skill.name);
        }
      }
    }
    const seenAoeUids = new Set();
    for (const pt of orderedArea) {
      if (!battleState.active) break;
      const victim = getUnitAt(pt.x, pt.y);
      if (victim && victim.uid !== unit.uid && !victim.isDead && victim.hp > 0 && !isUnitEthereal(victim) && !seenAoeUids.has(victim.uid) &&
        !(skill.ignoreAllies && victim.faction === unit.faction) &&
        skill.persistentZone !== 'moonbeam' &&
        !['cloud_daggers', 'flaming_sphere', 'spike_growth', 'spirit_guardians', 'stinking_cloud'].includes(skill.persistentZone)) {
        seenAoeUids.add(victim.uid);
        if (['darkness', 'fog_cloud', 'silence'].includes(skill.persistentZone)) {
          if (skill.applyStatus && !victim.statuses.some(status =>
            status.id === skill.applyStatus.id && status.sourceUid === unit.uid
          )) {
            victim.statuses.push({
              ...skill.applyStatus,
              duration: 1,
              concentration: true,
              fromSilenceZone: skill.persistentZone === 'silence',
              sourceUid: unit.uid
            });
          }
        } else {
          const cov = (skill.ignoreCover ||
            ['cone15', 'cone30', 'cube15_self', 'line30', 'line60', 'line100'].includes(skill.aoeShape))
            ? { coverBonus: 0 }
            : evaluateLineAndCoverBetweenUnits(unit, victim);
          await applySavingEffectOnTarget(unit, victim, skill, cov.coverBonus || 0, sharedDamage);
        }
      }
    }
    if ((skill.diceCount || 0) > 0 && skill.dmgType === '火焰') {
      maybeIgniteWebZonesAtTiles(unit, area, '火焰');
    }
    if ((skill.diceCount || 0) > 0) {
      const shattered = battleState.pillars.filter(p =>
        p.isConjuredObstacle && getObstacleOccupiedTiles(p).some(opt => area.some(pt => pt.x === opt.x && pt.y === opt.y))
      );
      if (shattered.length > 0) {
        battleState.pillars = battleState.pillars.filter(p => !shattered.includes(p));
        shattered.forEach(obstacle => {
          addCombatLog(
            `<span class="text-slate-400">🧊 位於 (${obstacle.x + 1}, ${obstacle.y + 1}) 的《${obstacle.name}》因承受範圍傷害而消散。</span>`,
            'border-slate-700 bg-slate-900/60'
          );
        });
      }
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'aoe_attack') {
    consumeSkillResources(unit, skill);
    const area = getAffectedTilesForAoe(unit, skill, tx, ty);
    const seenAoeAtkUids = new Set();
    for (const pt of area) {
      const victim = getUnitAt(pt.x, pt.y);
      if (victim && victim.uid !== unit.uid && !seenAoeAtkUids.has(victim.uid)) {
        seenAoeAtkUids.add(victim.uid);
        await resolveSingleAttack(unit, victim, skill, false, false);
      }
    }
    finishPlayerStep(unit);
    return;
  }

  const target = getUnitAt(tx, ty);
  if (!target || target.faction === unit.faction) return;

  if (skill.type === 'divine_smite') {
    if (target.uid !== unit.lastAttackHitTargetUid || !unit.attackActionUsedThisTurn ||
      !unit.lastAttackCanSmite || unit.divineSmiteUsedAttackSequence === unit.lastAttackSequence) return;
    const availableSmiteLevels = [1, 2, 3].filter(lvl => (unit.spellSlots?.[lvl] || 0) > 0);
    if (!availableSmiteLevels.length) return;
    let chosenSlotLevel = availableSmiteLevels[0];
    if (availableSmiteLevels.length > 1) {
      const bonusUndeadOrFiend = target.creatureType === 'undead' || target.creatureType === 'fiend';
      const ans = await promptInlineChoice({
        badgeText: '☀️ 聖武士：至聖斬環階選擇',
        dieLabel: '至聖斬',
        dieValue: '☀️',
        dieTone: 'crit',
        title: `${unit.name} · 《至聖斬》➔【${target.name}】${unit.lastAttackWasCrit ? '（暴擊骰數翻倍！）' : ''}`,
        bodyHtml: `<span class="text-amber-200">選擇要消耗的法術位環階${bonusUndeadOrFiend ? '（對不死／邪魔額外 +1d8 光耀傷害！）' : ''}：</span>`,
        actionsHeading: '☀️ 選擇消耗之法術位環階：',
        options: availableSmiteLevels.map(lvl => {
          const baseDice = 1 + lvl + (bonusUndeadOrFiend ? 1 : 0);
          const totalDice = baseDice * (unit.lastAttackWasCrit ? 2 : 1);
          return {
            value: lvl,
            label: `☀️ ${lvl} 環法術位（+${totalDice}d8 光耀傷 · 剩 ${unit.spellSlots[lvl]} 格）`,
            tone: 'amber',
            dieValue: `${totalDice}d8`,
            detail: `消耗 1 個 ${lvl} 環法術位，對【${target.name}】追加 ${totalDice}d8 光耀傷害。`
          };
        }),
        defaultValue: availableSmiteLevels[0],
        confirmLabel: opt => `✅ 確認發動 ${opt.value} 環《至聖斬》`,
        cancelLabel: '↩️ 取消／返回'
      });
      if (!ans || !availableSmiteLevels.includes(ans)) return false;
      chosenSlotLevel = ans;
    }
    unit.divineSmiteUsedAttackSequence = unit.lastAttackSequence;
    consumeSkillResources(unit, { ...skill, _overrideSlotLevel: chosenSlotLevel });
    const baseSmiteDice = 1 + chosenSlotLevel; // 1環=2d8, 2環=3d8
    const diceCount = baseSmiteDice * (unit.lastAttackWasCrit ? 2 : 1);
    const extraRoll = rollDiceSet(diceCount, skill.extraDice?.sides || 8);
    const bonusUndeadOrFiend = target.creatureType === 'undead' || target.creatureType === 'fiend';
    const bonusRoll = bonusUndeadOrFiend
      ? rollDiceSet(unit.lastAttackWasCrit ? 2 : 1, skill.extraDice?.sides || 8)
      : { total: 0, rolls: [] };
    const radiantDamage = extraRoll.total + bonusRoll.total;
    playCritBurstVfx(target.x, target.y);
    const appliedRadiant = applyDamageToUnit(unit, target, radiantDamage, skill.extraDmgType || '光耀', false, `《${skill.name}》`, { suppressResistLog: true });
    const radiantNote = formatDamageModifierNote(battleState.lastDamageInfo);
    updateD20Display(
      appliedRadiant,
      `${unit.name} · ${skill.name}`,
      `${baseSmiteDice}d8${bonusUndeadOrFiend ? '+1d8' : ''} ➔ ${target.name}`,
      `造成 ${appliedRadiant} 點光耀傷害${radiantNote}`,
      true,
      false
    );
    addCombatLog(
      `<span class="text-amber-300 font-bold">☀️【${unit.name}】</span>消耗 ${chosenSlotLevel} 環法術位發動《${skill.name}》（${baseSmiteDice}d8${bonusUndeadOrFiend ? '+1d8' : ''}），額外造成 <b>${appliedRadiant}</b> 點光耀傷害${radiantNote}！`,
      'border-amber-400 bg-amber-950/25'
    );
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'eldritch_blast') {
    const beamCount = (unit.level || 3) >= 5 ? 2 : 1;
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, {
      ...skill,
      name: beamCount > 1 ? `${skill.name}（第 1 道光束）` : skill.name
    }, false, false);
    const remaining = beamCount - 1;
    if (remaining > 0 && !checkBattleOutcome()) {
      battleState.multiSelectState = { skillId: skill.id, remaining, rayIndex: 2, rayUnitLabel: '道光束' };
      battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-bolt-lightning text-fuchsia-300"></i> <b>${skill.name}</b>：Lv.5 第 2 道力場光束，請點選目標！`;
      renderAllBattleUI();
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'auto_hit') {
    const totalMissiles = skill.missiles || 3;
    if (skill.multiMissileTarget && totalMissiles > 1) {
      battleState.multiSelectState = {
        skillId: skill.id,
        mode: 'magic_missile',
        targets: [target.uid],
        totalMissiles
      };
      battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
      document.getElementById('board-hint').innerHTML =
        `<i class="fa-solid fa-wand-sparkles text-fuchsia-300"></i> <b>${skill.name}</b>：已分配 1/${totalMissiles} 枚（${target.name.split(' · ')[0]}×1），請繼續點選射程內敵軍（可重複點選同一目標或自由分配）！`;
      renderAllBattleUI();
      return;
    }
    await resolveMagicMissileVolley(unit, skill, Array(totalMissiles).fill(target.uid));
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'multi_attack') {
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, { ...skill, name: `${skill.name}（第 1 道射線）` }, false, false);
    const remaining = (skill.rays || 3) - 1;
    if (remaining > 0 && !checkBattleOutcome()) {
      battleState.multiSelectState = { skillId: skill.id, remaining, rayIndex: 2, rayUnitLabel: '道射線' };
      battleState.validTargetTiles = computeValidTargetTiles(unit, mode);
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-burst text-amber-300"></i> <b>${skill.name}</b>：請選擇下一道射線目標（剩餘 ${remaining} 道）。`;
      renderAllBattleUI();
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'twinned_attack') {
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, { ...skill, name: `${skill.name} (第1球)` }, false, false);
    const effRange = Math.max(1, getEffectiveSpellRange(unit, skill));
    const otherTargets = [];
    for (let ox = 0; ox < BOARD_COLS; ox++) {
      for (let oy = 0; oy < BOARD_ROWS; oy++) {
        const cand = getUnitAt(ox, oy);
        if (!cand || cand.faction === unit.faction || cand.uid === target.uid) continue;
        if (isProhibitedHarmfulTarget(unit, cand)) continue;
        if (getUnitDistance(unit, cand) <= effRange && hasLineOfSightBetweenUnits(unit, cand)) {
          otherTargets.push({ x: ox, y: oy });
        }
      }
    }
    if (otherTargets.length > 0 && !checkBattleOutcome()) {
      battleState.multiSelectState = { skillId: skill.id, firstTargetUid: target.uid, dmgType: skill.dmgType };
      battleState.validTargetTiles = otherTargets;
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-circle-nodes text-amber-300"></i> <b>孿生法術第 2 球</b>：請點選另一名高亮敵軍目標！`;
      renderAllBattleUI();
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'monk_flurry') {
    if ((unit.flurryAttacksPending || 0) > 0) {
      unit.flurryAttacksPending = Math.max(0, unit.flurryAttacksPending - 1);
      await resolveSingleAttack(unit, target, { ...skill, name: `${skill.name} (第 2 拳)` }, false, false);
      finishPlayerStep(unit);
      return;
    }
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, { ...skill, name: `${skill.name} (第 1 拳)` }, false, false);
    if (checkBattleOutcome() || unit.hp <= 0 || unit.isDead) {
      unit.flurryAttacksPending = 0;
      finishPlayerStep(unit);
      return;
    }
    const fireSnakeExtra = unit.statuses.some(status => status.fireSnakeReach) ? 2 : 0;
    const flurryRange = (skill.range || 1) + fireSnakeExtra;
    const flurrySpec = fireSnakeExtra > 0 ? { ...skill, range: flurryRange } : skill;
    const adjTargets = [];
    for (let ax = 0; ax < BOARD_COLS; ax++) {
      for (let ay = 0; ay < BOARD_ROWS; ay++) {
        const cand = getUnitAt(ax, ay);
        if (!cand || cand.faction === unit.faction || isProhibitedHarmfulTarget(unit, cand)) continue;
        if (fireSnakeExtra === 0 && !canMakeFiveFootMeleeAttack(unit, cand, flurrySpec)) continue;
        if (getUnitDistance(unit, cand) <= flurryRange) {
          adjTargets.push({ x: ax, y: ay });
        }
      }
    }
    unit.flurryAttacksPending = 1;
    if (adjTargets.length > 0) {
      battleState.selectedActionMode = `skill:${skill.id}`;
      battleState.multiSelectState = { skillId: skill.id, mode: 'monk_flurry_second', skillName: skill.name };
      battleState.validTargetTiles = adjTargets;
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-hands-clapping text-orange-300"></i> <b>疾風連擊第 2 拳待施放</b>：請點選同一位或另一位相鄰敵軍，或先移動靠近下個敵軍再出拳！`;
      renderAllBattleUI();
      return;
    }
    if ((unit.remainingMove || 0) >= 1 && !isMovementDisabled(unit)) {
      battleState.multiSelectState = null;
      selectActionMode('move', true);
      document.getElementById('board-hint').innerHTML = `<i class="fa-solid fa-hands-clapping text-orange-300"></i> <b>疾風連擊尚餘第 2 拳</b>：目前周圍無相鄰敵軍，可先移動（剩 ${formatMove(unit.remainingMove)} 格）靠近敵人後，再點擊「👊 疾風連擊（第 2 拳）」！`;
      renderAllBattleUI();
      return;
    }
    unit.flurryAttacksPending = 0;
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'hex_curse') {
    const cursedTarget = battleState.units.find(candidate =>
      candidate.hp <= 0 && candidate.statuses.some(status => status.hexTarget && status.sourceUid === unit.uid)
    );
    const transferring = unit.concentratingOn?.name === skill.name && Boolean(cursedTarget);
    const previousCurse = battleState.units
      .flatMap(candidate => candidate.statuses)
      .find(status => status.hexTarget && status.sourceUid === unit.uid);
    let hexAbility = previousCurse?.hexAbility;
    if (skill.id === 'hex' && !transferring) {
      const hexOptions = [
        { value: 'str', label: '💪 力量 (STR)', tone: 'rose', dieValue: 'STR', detail: '目標的力量屬性檢定（含運動／掙脫擒抱與推撞）承受劣勢。' },
        { value: 'dex', label: '🏃 敏捷 (DEX)', tone: 'amber', dieValue: 'DEX', detail: '目標的敏捷屬性檢定（含特技／隱匿／掙脫）承受劣勢。' },
        { value: 'con', label: '🛡️ 體質 (CON)', tone: 'sky', dieValue: 'CON', detail: '目標的體質屬性檢定承受劣勢。' },
        { value: 'int', label: '📚 智力 (INT)', tone: 'purple', dieValue: 'INT', detail: '目標的智力屬性檢定（含調查識破幻象）承受劣勢。' },
        { value: 'wis', label: '👁️ 感知 (WIS)', tone: 'emerald', dieValue: 'WIS', detail: '目標的感知屬性檢定（含察覺反隱匿）承受劣勢。' },
        { value: 'cha', label: '✨ 魅力 (CHA)', tone: 'purple', dieValue: 'CHA', detail: '目標的魅力屬性檢定承受劣勢。' }
      ];
      hexAbility = await promptInlineChoice({
        badgeText: '🔮 邪術師：脆弱詛咒 (Hex)',
        dieLabel: '劣勢',
        dieValue: 'WIS',
        title: `${unit.name} · 《脆弱詛咒》➔【${target.name}】`,
        bodyHtml: `<span class="text-fuchsia-200">每次命中額外 +1d6 暗蝕傷害；請指定一項令目標承受<b>屬性檢定劣勢</b>的能力：</span>`,
        actionsHeading: '🔮 選擇施加劣勢之屬性：',
        options: hexOptions,
        defaultValue: 'wis',
        confirmLabel: opt => `✅ 確認詛咒（${opt.value.toUpperCase()} 檢定劣勢）`,
        cancelLabel: '↩️ 取消／返回'
      });
      if (!['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(hexAbility)) return false;
    }
    if (transferring) {
      cursedTarget.statuses = cursedTarget.statuses.filter(status => status.id !== skill.applyStatus.id);
      unit.hasBonusAction = false;
      battleState.moveAnchorPos = { x: unit.x, y: unit.y };
      battleState.moveAnchorMove = unit.remainingMove;
    } else {
      consumeSkillResources(unit, skill);
    }
    if (skill.applyStatus) {
      target.statuses = target.statuses.filter(s => s.id !== skill.applyStatus.id);
      target.statuses.push({
        ...skill.applyStatus,
        ...(hexAbility ? { hexAbility } : {}),
        concentration: Boolean(skill.concentration),
        sourceUid: unit.uid
      });
      if (unit.concentratingOn) {
        unit.concentratingOn.targetUid = target.uid;
        unit.concentratingOn.needsTransfer = false;
        if (hexAbility) unit.concentratingOn.hexAbility = hexAbility;
      }
      playSfx('click');
      playDebuffVfx(target.x, target.y, 'control');
      spawnFloatingText(target.x, target.y, skill.applyStatus.name, 'text-fuchsia-300');
      addCombatLog(`<span class="text-fuchsia-300 font-bold">🔮【${unit.name}】</span>對【${target.name}】施放《${skill.name}》（每次命中額外 +1d6 傷害，${formatStatusDuration(skill.applyStatus)}）！`, 'border-fuchsia-400 bg-slate-900/75');
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'water_whip') {
    const whipPlan = await promptInlineWaterWhip(unit, skill, target);
    if (!whipPlan) return false;
    const { extraKi, effectChoice } = whipPlan;
    consumeSkillResources(unit, { ...skill, diceCost: (skill.diceCost || 2) + extraKi });
    const resolvedSkill = {
      ...skill,
      diceCount: (skill.diceCount || 3) + extraKi,
      pullDistance: effectChoice === 'pull' ? 5 : 0,
      applyStatusOnFail: effectChoice === 'prone'
        ? { id: 'prone', name: '倒地', duration: 99, prone: true, attackDisadvantage: true }
        : null
    };
    await applySavingEffectOnTarget(unit, target, resolvedSkill, 0);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'save_dmg' || skill.type === 'save_status') {
    /* 酸液飛濺（Acid Splash）：點選第 1 名目標後，取第 1 目標全部佔據格到候選敵軍全部佔據格的最短距離 ≤ 1 格 */
    if (skill.dualAdjacentTarget) {
      const effRange = Math.max(1, getEffectiveSpellRange(unit, skill));
      const adjacentEnemies = [];
      for (let ax = 0; ax < BOARD_COLS; ax++) {
        for (let ay = 0; ay < BOARD_ROWS; ay++) {
          const cand = getUnitAt(ax, ay);
          if (!cand || cand.faction === unit.faction || cand.uid === target.uid) continue;
          if (isProhibitedHarmfulTarget(unit, cand)) continue;
          if (getUnitDistance(target, cand) <= 1 &&
            getUnitDistance(unit, cand) <= effRange &&
            hasLineOfSightBetweenUnits(unit, cand)) {
            adjacentEnemies.push({ x: ax, y: ay });
          }
        }
      }
      if (adjacentEnemies.length > 0) {
        battleState.multiSelectState = {
          skillId: skill.id,
          mode: 'acid_splash',
          firstTargetUid: target.uid,
          firstTargetName: target.name,
          firstTile: { x: tx, y: ty }
        };
        battleState.validTargetTiles = adjacentEnemies;
        document.getElementById('board-hint').innerHTML =
          `<i class="fa-solid fa-flask text-lime-300"></i> <b>${skill.name}</b>：已選第 1 目標【${target.name}】；請點選其 1 格（5 呎）相鄰的第 2 名敵軍，或按 ` +
          `<button type="button" onclick="confirmAcidSplashSingle()" class="ml-1 rounded-lg bg-lime-600 hover:bg-lime-500 px-2 py-0.5 text-[10px] font-black text-slate-950">直接施放（單體）</button>`;
        renderAllBattleUI();
        return;
      }
      consumeSkillResources(unit, skill);
      const cov = evaluateLineAndCoverBetweenUnits(unit, target);
      await applySavingEffectOnTarget(unit, target, skill, cov.coverBonus || 0);
      finishPlayerStep(unit);
      return;
    }

    if (skill.kiUpcastDice && (unit.level || 3) >= 5 && (unit.resourcePool?.current || 0) >= (skill.diceCost || 2) + 1) {
      const baseCost = skill.diceCost || 2;
      const baseDice = skill.diceCount || 3;
      const kiChoice = await promptInlineChoice({
        badgeText: '🔥 四象武僧：真氣增幅',
        dieLabel: '真氣',
        dieValue: `${baseCost}氣`,
        title: `${unit.name} · 《${skill.name}》➔【${target.name}】`,
        bodyHtml: `<span class="text-amber-200">目前真氣 <b>${unit.resourcePool.current}/${unit.resourcePool.max}</b>，可選擇額外消耗 1 點真氣強化傷害骰：</span>`,
        actionsHeading: '🔥 選擇消耗真氣量：',
        options: [
          {
            value: baseCost,
            label: `消耗 ${baseCost} 氣（${baseDice}d${skill.diceSides} ${skill.dmgType || ''}傷）`,
            tone: 'sky',
            dieValue: `${baseDice}d${skill.diceSides}`,
            detail: `標準消耗 ${baseCost} 氣，造成 ${baseDice}d${skill.diceSides} 傷害。`
          },
          {
            value: baseCost + 1,
            label: `⚡ 強化消耗 ${baseCost + 1} 氣（${baseDice + 1}d${skill.diceSides} ${skill.dmgType || ''}傷）`,
            tone: 'amber',
            dieValue: `${baseDice + 1}d${skill.diceSides}`,
            detail: `額外消耗 1 氣強化，造成 ${baseDice + 1}d${skill.diceSides} 傷害。`
          }
        ],
        defaultValue: baseCost,
        confirmLabel: opt => `✅ 確認消耗 ${opt.value} 氣施放`,
        cancelLabel: '↩️ 取消／返回'
      });
      if (kiChoice === null) return false;
      if (Number(kiChoice) === baseCost + 1) {
        skill = { ...skill, diceCost: baseCost + 1, diceCount: baseDice + 1 };
      }
    }
    if (skill.id === 'w_hypnotic_gaze') {
      const activeGaze = target.statuses.find(status => status.id === 'hypnotic_gaze' && status.sourceUid === unit.uid);
      if (activeGaze) {
        consumeSkillResources(unit, skill);
        activeGaze.duration = 2;
        spawnFloatingText(target.x, target.y, '維持催眠凝視', 'text-purple-300');
        addCombatLog(
          `<span class="text-purple-300 font-bold">👁️【${unit.name}】</span>消耗主要動作維持對【${target.name}】的《${skill.name}》，魅惑失能持續至下回合結束。`,
          'border-purple-400 bg-slate-900/75'
        );
        finishPlayerStep(unit);
        return;
      }
      unit.hypnoticGazeAttemptedUids ||= [];
      if (unit.hypnoticGazeAttemptedUids.includes(target.uid)) {
        showToast(`本場長休前已對【${target.name}】使用過《${skill.name}》，無法再次指定同一目標。`);
        return;
      }
      unit.hypnoticGazeAttemptedUids.push(target.uid);
    }
    let resolvedSkill = skill;
    if (skill.statusChoices?.length) {
      const chosenIdx = await promptInlineChoice({
        badgeText: '✨ 狀態／效果選擇',
        dieLabel: '效果',
        dieValue: '✨',
        title: `${unit.name} · 《${skill.name}》➔【${target.name}】`,
        bodyHtml: `<span class="text-purple-200">請選擇本次《${skill.name}》豁免失敗時施加的狀態或效果：</span>`,
        actionsHeading: '✨ 點選欲施加之效果：',
        options: skill.statusChoices.map((status, index) => ({
          value: index,
          label: status.name,
          tone: 'purple',
          detail: `目標豁免失敗將受到「${status.name}」效果影響。`
        })),
        defaultValue: 0,
        confirmLabel: opt => `✅ 確認施加：${opt.label}`,
        cancelLabel: '↩️ 取消／返回'
      });
      if (chosenIdx === null || !skill.statusChoices[chosenIdx]) return false;
      resolvedSkill = { ...skill, applyStatus: skill.statusChoices[chosenIdx] };
    }
    consumeSkillResources(unit, skill);
    if (skill.id === 'heat_metal') {
      if (unit.concentratingOn) {
        unit.concentratingOn.targetUid = target.uid;
      }
      triggerArcaneWardOnCast(unit, skill);
      let burnRoll = rollDiceSet(skill.diceCount || 2, skill.diceSides || 8);
      const empBurn = await promptEmpoweredSpellReroll(unit, burnRoll.rolls, skill.diceSides || 8, skill.name);
      burnRoll = { rolls: empBurn.rolls, total: empBurn.total };
      const dealt = applyDamageToUnit(unit, target, burnRoll.total, skill.dmgType || '火焰', false, `《${skill.name}》`, {
        spellLevel: skill.slotLevel || skill.spellLevel || 2,
        spellSchool: skill.spellSchool || 'transmutation',
        suppressResistLog: true
      });
      const heatNote = formatDamageModifierNote(battleState.lastDamageInfo);
      addCombatLog(
        `<span class="text-orange-300 font-bold">🔥【${unit.name}】</span>施放《${skill.name}》燒紅【${target.name}】的金屬裝備，立即造成 <code class="text-amber-200">${skill.diceCount || 2}d${skill.diceSides || 8}(${burnRoll.rolls.join('+')})</code> = <b>${dealt}</b> 點火焰傷害${heatNote}（無豁免），並迫使進行體質豁免！`,
        'border-orange-400 bg-orange-950/30'
      );
      if (battleState.active && target.hp > 0 && !target.isDead) {
        await applySavingEffectOnTarget(unit, target, {
          ...resolvedSkill,
          diceCount: 0,
          dmgMod: 0,
          applyStatus: resolvedSkill.applyStatusOnFail || {
            id: 'heat_metal',
            name: '灼熱金屬 (攻擊與屬性檢定劣勢)',
            duration: 10,
            attackDisadvantage: true,
            abilityCheckDisadvantage: true,
            heatMetalTarget: true
          }
        }, 0);
      }
      finishPlayerStep(unit);
      return;
    }
    triggerArcaneWardOnCast(unit, skill);
    const cov = skill.ignoreCover ? { coverBonus: 0 } : evaluateLineAndCoverBetweenUnits(unit, target);
    await applySavingEffectOnTarget(unit, target, resolvedSkill, cov.coverBonus || 0);
    if (!skill.dualAdjacentTarget && tryStartTwinnedSecondTarget(unit, skill, target, { isBuff: false, resolvedSkill })) {
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'shadow_strike') {
    const adjPool = new Map();
    getUnitOccupiedTiles(target).forEach(occPt => {
      getHexNeighbors(occPt.x, occPt.y).forEach(pt => {
        if (canPlaceFootprint(pt.x, pt.y, unit.size, { ignoreUid: unit.uid })) {
          adjPool.set(`${pt.x},${pt.y}`, pt);
        }
      });
    });
    const dest = [...adjPool.values()][0] || null;
    if (dest) {
      unit.x = dest.x;
      unit.y = dest.y;
    }
    consumeSkillResources(unit, skill);
    await resolveSingleAttack(unit, target, skill, true, true);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'reckless_attack') {
    consumeSkillResources(unit, skill);
    unit.attackActionUsedThisTurn = true;
    if (isLightMeleeWeaponAttack(unit.basicAttack)) {
      unit.mainHandLightAttackUsedThisTurn = true;
      unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
    }
    grantExtraAttackIfEligible(unit);
    unit.statuses = unit.statuses.filter(s => s.id !== 'reckless_vuln');
    unit.statuses.push({ id: 'reckless_vuln', name: '魯莽破綻 (被攻優勢)', duration: 1, incomingAdvantage: true, recklessAdvantage: true });
    await resolveSingleAttack(unit, target, skill, true, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'frenzy_attack') {
    consumeSkillResources(unit, skill);
    unit.frenzyExhaustionPending = true;
    const rageStatus = unit.statuses.find(status => status.id === 'raging');
    if (rageStatus) rageStatus.frenzied = true;
    await resolveSingleAttack(unit, target, skill, false, false);
    finishPlayerStep(unit);
    return;
  }

  if (skill.type === 'attack_save' || skill.type === 'wolf_bite') {
    consumeSkillResources(unit, skill);
    if (!skill.isBonusAction && !skill.isFreeAction && skill.isWeaponAttack) {
      unit.attackActionUsedThisTurn = true;
      if (isLightMeleeWeaponAttack(unit.basicAttack)) {
        unit.mainHandLightAttackUsedThisTurn = true;
        unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
      }
      if (!skill.isSpell && !skill.spellLevel) {
        grantExtraAttackIfEligible(unit);
      }
    }
    const res = await resolveSingleAttack(unit, target, skill, false, false);
    if (res.hit && target.hp > 0 && !target.isDead) {
      await applySavingEffectOnTarget(unit, target, { ...skill, diceCount: 0, dmgMod: 0 });
    }
    if (tryStartTwinnedSecondTarget(unit, skill, target, { isBuff: false, resolvedSkill: skill })) {
      return;
    }
    finishPlayerStep(unit);
    return;
  }

  consumeSkillResources(unit, skill);
  if (skill.rechargeMin) {
    skill.needsRecharge = true;
  }
  triggerArcaneWardOnCast(unit, skill);
  if (!skill.isBonusAction && !skill.isFreeAction && skill.isWeaponAttack) {
    unit.attackActionUsedThisTurn = true;
    if (isLightMeleeWeaponAttack(unit.basicAttack)) {
      unit.mainHandLightAttackUsedThisTurn = true;
      unit.offhandAttackPending = Boolean(isLightMeleeWeaponAttack(unit.offhandAttack) && unit.hasBonusAction);
    }
    if (!skill.isSpell && !skill.spellLevel) {
      grantExtraAttackIfEligible(unit);
    }
  }
  const attackRes = await resolveSingleAttack(unit, target, skill, false, false);
  if (skill.id === 'witch_bolt' && unit.concentratingOn) {
    if (attackRes.hit && target.hp > 0 && !target.isDead) {
      unit.concentratingOn.targetUid = target.uid;
    } else {
      endConcentration(unit);
    }
  }
  /* 術士超魔：孿生法術（Twinned Spell）對單體攻擊法術開啟第 2 目標選取 */
  if (tryStartTwinnedSecondTarget(unit, skill, target, { isBuff: false, resolvedSkill: skill })) {
    return;
  }
  finishPlayerStep(unit);
}

function applySingleTargetBuffSpellEffect(unit, target, skill, nameSuffix = '') {
  if (!skill.applyStatus) return;
  const resolvedDuration = getExtendedSpellDuration(unit, skill.applyStatus.duration, skill.name);
  const statusCopy = {
    ...skill.applyStatus,
    duration: resolvedDuration,
    concentration: Boolean(skill.concentration),
    sourceUid: unit.uid
  };
  if (skill.id === 'bd_inspiration') {
    const sides = unit.resourcePool?.diceSides || (unit.level >= 5 ? 8 : 6);
    statusCopy.inspireSides = sides;
    statusCopy.combatInspiration = unit.subclassId === 'valor';
    statusCopy.name = unit.subclassId === 'valor'
      ? `🎵戰鬥激勵 (+1d${sides})`
      : `🎵詩人激勵 (+1d${sides})`;
  }
  if (statusCopy.heroismTempHp) {
    const spellStat = getSpellcastingAbility(unit.classId, unit.subclassId) || 'cha';
    const amount = Math.max(1, unit.stats?.[spellStat] || 3);
    statusCopy.heroismAmount = amount;
    target.tempHp = Math.max(target.tempHp || 0, amount);
  }
  target.statuses = target.statuses.filter(s => s.id !== statusCopy.id);
  target.statuses.push(statusCopy);
  if (statusCopy.tempHp) {
    target.tempHp = Math.max(target.tempHp || 0, statusCopy.tempHp);
  }
  if (statusCopy.moveBonus) {
    target.remainingMove = Math.min(
      target.move + statusCopy.moveBonus,
      (target.remainingMove || 0) + statusCopy.moveBonus
    );
  }
  if (statusCopy.hasteAction || statusCopy.id === 'haste') {
    target.remainingMove = Math.max(target.remainingMove * 2, getEffectiveSpeed(target));
    if (getCurrentUnit()?.uid === target.uid) {
      target.hasHasteAction = true;
    }
  }
  playSfx('heal');
  playBuffVfx(target.x, target.y, 'gold');
  spawnFloatingText(target.x, target.y, statusCopy.name, 'text-amber-300');
  addCombatLog(`<span class="text-amber-300 font-bold">✨【${unit.name}】</span>對【${target.name}】施放《${skill.name}${nameSuffix}》（${statusCopy.name}，${formatStatusDuration(statusCopy)}）！`, 'border-amber-400 bg-slate-900/75');
}

function tryStartTwinnedSecondTarget(unit, skill, firstTarget, { isBuff = false, isHeal = false, resolvedSkill = null } = {}) {
  if (unit.lastCastMetamagic !== 'twinned' || !(skill.isSpell || skill.spellLevel || skill.isCantrip) || checkBattleOutcome()) {
    return false;
  }
  const effRange = Math.max(1, getEffectiveSpellRange(unit, skill));
  const otherTargets = [];
  for (let ox = 0; ox < BOARD_COLS; ox++) {
    for (let oy = 0; oy < BOARD_ROWS; oy++) {
      const cand = getUnitAt(ox, oy);
      if (!cand || cand.isDead || cand.hp <= 0 || cand.uid === firstTarget.uid) continue;
      if (isBuff || isHeal) {
        const validFaction = skill.targetSelfOrEnemy
          ? (cand.uid === unit.uid || cand.faction !== unit.faction)
          : cand.faction === unit.faction;
        if (!validFaction) continue;
        if (skill.targetOtherOnly && cand.uid === unit.uid) continue;
        if (skill.applyStatus?.mageArmor && cand.wearsArmor) continue;
      } else {
        if (cand.faction === unit.faction) continue;
        if (skill.targetCreatureType === 'humanoid' && cand.faction !== 'player' && cand.creatureType !== 'humanoid') continue;
        if (skill.targetCreatureType === 'beast' && cand.creatureType !== 'beast') continue;
      }
      if (getUnitDistance(unit, cand) <= effRange &&
        (effRange <= 1 || cand.uid === unit.uid || skill.ignoreCover || hasLineOfSightBetweenUnits(unit, cand))) {
        otherTargets.push({ x: ox, y: oy });
      }
    }
  }
  if (otherTargets.length === 0) {
    showToast(`✨ 孿生法術《${skill.name}》：射程內沒有第 2 名其他合法目標。`);
    addCombatLog(
      `<span class="text-rose-300 font-bold">✨【${unit.name}】</span>的《孿生法術》在射程內無第 2 名合法目標，僅作用於【${firstTarget.name}】。`,
      'border-rose-400/50 bg-slate-900/70'
    );
    return false;
  }
  battleState.selectedActionMode = `skill:${skill.id}`;
  battleState.multiSelectState = {
    skillId: skill.id,
    skillName: skill.name,
    isTwinnedSecondTarget: true,
    isTwinnedBuff: isBuff && !isHeal,
    isTwinnedHeal: isHeal,
    firstTargetUid: firstTarget.uid,
    firstTargetName: firstTarget.name,
    dmgType: skill.dmgType,
    resolvedSkill: resolvedSkill || skill
  };
  battleState.validTargetTiles = otherTargets;
  document.getElementById('board-hint').innerHTML = (isBuff || isHeal)
    ? `<i class="fa-solid fa-circle-nodes text-rose-300"></i> <b>✨ 孿生法術（尚未選擇第 2 個目標）</b>：請點選射程內另一名友軍施加《${skill.name}》！`
    : `<i class="fa-solid fa-circle-nodes text-rose-300"></i> <b>✨ 孿生法術（尚未選擇第 2 個目標）</b>：請點選射程內另一名敵軍施放《${skill.name}》！`;
  renderAllBattleUI();
  return true;
}

export function cancelPendingMultiSelect() {
  const unit = getCurrentUnit();
  if (!battleState.active || !unit) return;
  if (battleState.multiSelectState?.isTwinnedSecondTarget) {
    addCombatLog(
      `<span class="text-slate-400">✨【${unit.name}】放棄選擇《${battleState.multiSelectState.skillName || '孿生法術'}》的第 2 個目標。</span>`,
      'border-slate-700 bg-slate-900/60'
    );
  } else if ((unit.flurryAttacksPending || 0) > 0 || battleState.multiSelectState?.mode === 'monk_flurry_second') {
    unit.flurryAttacksPending = 0;
    addCombatLog(
      `<span class="text-slate-400">👊【${unit.name}】略過了《疾風連擊》剩餘的第 2 拳。</span>`,
      'border-slate-700 bg-slate-900/60'
    );
  }
  battleState.multiSelectState = null;
  battleState.validTargetTiles = [];
  finishPlayerStep(unit);
}

export function confirmMultiBuffSelection() {
  const selection = battleState.multiSelectState;
  const unit = getCurrentUnit();
  const skill = unit?.skills.find(candidate => candidate.id === selection?.skillId);
  if (!selection || !unit || !skill || skill.type !== 'multi_buff' || !selection.targetUids.length) return;

  const targets = selection.targetUids
    .map(uid => battleState.units.find(candidate => candidate.uid === uid))
    .filter(target => target && target.faction === unit.faction && !target.isDead && target.hp > 0);
  if (!targets.length) return;

  targets.forEach(ally => {
    const hadMaxHpBonus = ally.statuses.some(status => status.id === skill.applyStatus.id && status.maxHpBonus);
    ally.statuses = ally.statuses.filter(status => status.id !== skill.applyStatus.id);
    ally.statuses.push({ ...skill.applyStatus, concentration: Boolean(skill.concentration), sourceUid: unit.uid });
    if (skill.applyStatus.maxHpBonus && !hadMaxHpBonus) {
      ally.hp = Math.min(getEffectiveMaxHp(ally), ally.hp + skill.applyStatus.maxHpBonus);
    }
    playBuffVfx(ally.x, ally.y, 'gold');
    spawnFloatingText(ally.x, ally.y, skill.applyStatus.name, 'text-emerald-300');
  });
  playSfx('heal');
  addCombatLog(
    `<span class="text-emerald-300 font-bold">【${unit.name}】</span>施放《${skill.name}》，祝福 ${targets.map(ally => `【${ally.name}】`).join('、')}。`,
    'border-emerald-400 bg-emerald-950/25'
  );
  battleState.multiSelectState = null;
  finishPlayerStep(unit);
}

async function resolveMagicMissileVolley(unit, skill, targetUids) {
  consumeSkillResources(unit, skill);
  const grouped = new Map();
  targetUids.forEach(uid => {
    grouped.set(uid, (grouped.get(uid) || 0) + 1);
  });

  const rawDice = targetUids.map(() => rollDie(skill.diceSides || 4));
  const empMissiles = await promptEmpoweredSpellReroll(unit, rawDice, skill.diceSides || 4, skill.name);
  let missileCursor = 0;
  const summarySegments = [];
  let grandTotal = 0;
  for (const [uid, count] of grouped.entries()) {
    const target = battleState.units.find(u => u.uid === uid);
    if (!target || target.isDead) {
      missileCursor += count;
      continue;
    }
    const parts = [];
    let dmgSum = 0;
    for (let i = 0; i < count; i++) {
      const r = (empMissiles.rolls[missileCursor++] || rollDie(skill.diceSides || 4)) + (skill.dmgMod || 1);
      parts.push(r);
      dmgSum += r;
    }

    let blockedByShield = false;
    if (unit.faction !== target.faction && target.faction === 'player') {
      if (target.statuses?.some(s => s.id === 'shield' || s.id === 'shield_spell' || s.magicMissileImmune)) {
        blockedByShield = true;
      } else {
        blockedByShield = await promptInlineShieldForMagicMissile(target, unit, dmgSum);
      }
    }

    if (blockedByShield) {
      addCombatLog(
        `<span class="text-sky-300 font-bold">🛡️【${target.name}】</span>的《護盾術》完全抵消了 ${count} 枚《${skill.name}》！`,
        'border-sky-400 bg-slate-900/75'
      );
      summarySegments.push(`${target.name.split(' · ')[0]}×${count}(護盾抵消)`);
      continue;
    }

    playProjectileVfx({
      fromX: unit.x,
      fromY: unit.y,
      toX: target.x,
      toY: target.y,
      dmgType: skill.dmgType || '力場',
      skillName: skill.name || '魔法飛彈',
      style: 'missile',
      volleyCount: count
    });
    const applied = applyDamageToUnit(unit, target, dmgSum, skill.dmgType || '力場', false, `《${skill.name}》`, {
      spellLevel: skill.slotLevel || skill.spellLevel || 1,
      spellSchool: skill.spellSchool || 'evocation',
      suppressResistLog: true
    });
    const mmNote = formatDamageModifierNote(battleState.lastDamageInfo);
    grandTotal += applied;
    summarySegments.push(`${target.name.split(' · ')[0]}×${count}[${parts.join('+')}=${applied}${mmNote}]`);
  }

  const mmResistOutcome = summarySegments.some(seg => seg.includes('抗性減半') || seg.includes('免疫'))
    ? ` ｜ ${summarySegments.filter(seg => seg.includes('抗性減半') || seg.includes('免疫')).join('、')}`
    : '';
  updateD20Display(
    grandTotal,
    `${unit.name} · ${skill.name}`,
    `同時齊射 ${targetUids.length} 枚必中飛彈：${summarySegments.join(' · ')}`,
    `必中造成總計 ${grandTotal} 點力場傷害${mmResistOutcome}`,
    true,
    false
  );
  addCombatLog(
    `<span class="text-purple-300 font-bold">✨【${unit.name}】</span>施放《${skill.name}》同時齊射 ${targetUids.length} 枚必中力場飛彈：${summarySegments.join('、')}（總傷 <b>${grandTotal}</b> 點力場傷）！`,
    'border-purple-400 bg-slate-900/80'
  );
}

export async function confirmAcidSplashSingle() {
  const selection = battleState.multiSelectState;
  const unit = getCurrentUnit();
  if (!battleState.active || battleState.isAnimating || battleState.pendingRollResolution) return;
  if (!selection || selection.mode !== 'acid_splash' || !unit) return;
  const skill = unit.skills.find(s => s.id === selection.skillId);
  const target = battleState.units.find(u => u.uid === selection.firstTargetUid);
  battleState.multiSelectState = null;
  if (!skill || !target || target.isDead || target.hp <= 0) {
    finishPlayerStep(unit);
    return;
  }
  battleState.isAnimating = true;
  try {
    consumeSkillResources(unit, skill);
    const cov = evaluateLineAndCoverBetweenUnits(unit, target);
    await applySavingEffectOnTarget(unit, target, skill, cov.coverBonus || 0);
    finishPlayerStep(unit);
  } finally {
    battleState.isAnimating = false;
    if (battleState.active) renderAllBattleUI();
  }
}

export function promptPlayerOpportunityAttack(defender, mover) {
  return promptInlineReaction({
    badgeText: '借機攻擊確認',
    dieLabel: '反應',
    dieValue: '⚔️',
    dieTone: 'neutral',
    accent: 'amber',
    title: `觸發近戰借機攻擊！【${defender.name}】➔【${mover.name}】`,
    bodyHtml: `敵軍 <b class="text-rose-400">${mover.name}</b> 正試圖離開 <b class="text-sky-300">${defender.name}</b> 的近戰觸及範圍。是否消耗本輪反應動作發動借機攻擊？`,
    outcomeText: '發動後將進行一次近戰武器攻擊檢定（消耗本輪反應）',
    confirmLabel: '⚔️ 消耗反應發動借機攻擊',
    cancelLabel: '放行（保留反應）'
  });
}
