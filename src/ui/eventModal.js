/**
 * 羊皮紙 DM 事件卡、戰前偵察突襲檢定與頭目大廳確認介面
 * 支援：六大屬性＋職業天生擅長 PB 自動推薦隊員、手動切換隊員、即時勝率計算、
 * 職業專屬金色免擲骰選項、D20 擲骰結果展示與 XP／警戒度／戰利品即時結算。
 */
import {
  addItemToBag,
  adjustAlertness,
  awardPartyXp,
  campaignState,
  ensureMemberHitDice,
  getAlertnessTier,
  getXpProgressInfo
} from '../core/campaignState.js';
import { getEffectiveMaxHp } from '../core/conditions.js';
import { rollDiceSet, rollDie } from '../core/dice.js';
import {
  ABILITY_CHECK_META,
  CLASS_DISPLAY_NAMES,
  calculateCheckWinChance,
  findMatchingClassMember,
  getDungeonEventById,
  getMemberAbilityCheckInfo,
  getPreCombatEncounterById,
  getRecommendedMemberForCheck,
  pickDungeonEvent,
  pickPreCombatEncounter
} from '../data/dungeonEvents.js';
import { CONSUMABLES, createItemInstance, rollLootPool } from '../data/items.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';

let activeModalState = null;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function formatSigned(val) {
  return val >= 0 ? `+${val}` : `${val}`;
}

function getWinChanceBadgeClass(chance) {
  if (chance >= 70) return 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200';
  if (chance >= 45) return 'border-amber-400/50 bg-amber-950/60 text-amber-200';
  return 'border-rose-400/50 bg-rose-950/60 text-rose-200';
}

function getAlivePartyMembers() {
  const alive = (campaignState.party || []).filter(m => (m.hp ?? 1) > 0 && !m.isDead);
  return alive.length ? alive : (campaignState.party || []);
}

function mergePendingBattleEffect(effect, sourceTitle) {
  if (!effect) return;
  const cur = campaignState.pendingBattleModifiers || {
    labels: [],
    enemySurprised: false,
    partyInitBonus: 0,
    enemyFrightenedCount: 0,
    enemyAcPenalty: 0,
    partyBlessRounds: 0,
    partyTempHp: 0
  };
  if (effect.label && !cur.labels.includes(effect.label)) {
    cur.labels.push(effect.label);
  } else if (sourceTitle && !cur.labels.includes(sourceTitle)) {
    cur.labels.push(sourceTitle);
  }
  if (effect.enemySurprised) cur.enemySurprised = true;
  if (effect.partyInitBonus) cur.partyInitBonus += effect.partyInitBonus;
  if (effect.enemyFrightenedCount) cur.enemyFrightenedCount = Math.max(cur.enemyFrightenedCount, effect.enemyFrightenedCount);
  if (effect.enemyAcPenalty) cur.enemyAcPenalty = Math.max(cur.enemyAcPenalty, effect.enemyAcPenalty);
  if (effect.partyBlessRounds) cur.partyBlessRounds = Math.max(cur.partyBlessRounds, effect.partyBlessRounds);
  if (effect.partyTempHp) cur.partyTempHp = Math.max(cur.partyTempHp, effect.partyTempHp);
  campaignState.pendingBattleModifiers = cur;
}

function applyOutcomeEffects(outcome, actor, eventTitle) {
  const pills = [];
  let unlockedLevel = null;

  if (!outcome) return { pills, unlockedLevel };

  if (outcome.xp && outcome.xp > 0) {
    const xpRes = awardPartyXp(outcome.xp);
    pills.push({ text: `+${xpRes.gained} XP`, cls: 'border-indigo-400/50 bg-indigo-950/60 text-indigo-200' });
    if (xpRes.justUnlockedLevel) {
      unlockedLevel = xpRes.justUnlockedLevel;
    }
  }

  if (typeof outcome.gold === 'number' && outcome.gold !== 0) {
    if (outcome.gold > 0) {
      campaignState.gold += outcome.gold;
      pills.push({ text: `+${outcome.gold} G`, cls: 'border-amber-400/50 bg-amber-950/60 text-amber-200' });
    } else {
      const lost = Math.min(campaignState.gold, Math.abs(outcome.gold));
      campaignState.gold = Math.max(0, campaignState.gold - lost);
      if (lost > 0) {
        pills.push({ text: `-${lost} G`, cls: 'border-rose-400/50 bg-rose-950/60 text-rose-200' });
      }
    }
  }

  if (typeof outcome.alertness === 'number' && outcome.alertness !== 0) {
    const alertRes = adjustAlertness(outcome.alertness);
    if (alertRes.delta > 0) {
      pills.push({
        text: `👁️ 警戒度 +${alertRes.delta} (${alertRes.after}/6 ${alertRes.tier.shortLabel})`,
        cls: 'border-rose-400/60 bg-rose-950/60 text-rose-200'
      });
    } else if (alertRes.delta < 0) {
      pills.push({
        text: `👁️ 警戒度 ${alertRes.delta} (${alertRes.after}/6 ${alertRes.tier.shortLabel})`,
        cls: 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200'
      });
    } else if (outcome.alertness < 0) {
      pills.push({
        text: `👁️ 警戒度維持 0/6 (平靜)`,
        cls: 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
      });
    }
  }

  if (outcome.healParty && outcome.healParty > 0) {
    campaignState.party.forEach(member => {
      if ((member.hp ?? 0) <= 0 || member.isDead) return;
      const maxHp = getEffectiveMaxHp(member);
      member.hp = Math.min(maxHp, member.hp + outcome.healParty);
    });
    pills.push({ text: `💚 全隊恢復 +${outcome.healParty} HP`, cls: 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200' });
  }

  if (outcome.healActor && outcome.healActor > 0 && actor) {
    const maxHp = getEffectiveMaxHp(actor);
    actor.hp = Math.min(maxHp, actor.hp + outcome.healActor);
    pills.push({ text: `💚 ${actor.name.split(' · ')[0]} 恢復 +${outcome.healActor} HP`, cls: 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200' });
  }

  if (outcome.tempHpParty && outcome.tempHpParty > 0) {
    campaignState.party.forEach(member => {
      if ((member.hp ?? 0) <= 0 || member.isDead) return;
      member.tempHp = Math.max(member.tempHp || 0, outcome.tempHpParty);
    });
    pills.push({ text: `🛡️ 全隊 +${outcome.tempHpParty} 暫時 HP`, cls: 'border-cyan-400/50 bg-cyan-950/60 text-cyan-200' });
  }

  if (outcome.restoreHitDieParty) {
    campaignState.party.forEach(member => {
      const hd = ensureMemberHitDice(member);
      hd.current = Math.min(hd.max, hd.current + 1);
    });
    pills.push({ text: '🎲 全隊恢復 1 顆生命骰', cls: 'border-orange-400/50 bg-orange-950/60 text-orange-200' });
  }

  if (outcome.damageActor && actor) {
    let dmg = 0;
    if (typeof outcome.damageActor === 'number') {
      dmg = outcome.damageActor;
    } else if (outcome.damageActor.count && outcome.damageActor.sides) {
      dmg = rollDiceSet(outcome.damageActor.count, outcome.damageActor.sides).total;
    }
    if (dmg > 0) {
      const before = actor.hp;
      actor.hp = Math.max(1, actor.hp - dmg);
      const actual = before - actor.hp;
      pills.push({
        text: `💔 ${actor.name.split(' · ')[0]} 受到 ${dmg} 傷害${actual < dmg ? '（保留 1 HP）' : ''}`,
        cls: 'border-rose-500/60 bg-rose-950/65 text-rose-200'
      });
    }
  }

  if (outcome.damageParty && outcome.damageParty > 0) {
    campaignState.party.forEach(member => {
      if ((member.hp ?? 0) <= 0 || member.isDead) return;
      member.hp = Math.max(1, member.hp - outcome.damageParty);
    });
    pills.push({ text: `💔 全隊受到 ${outcome.damageParty} 點傷害（最低保留 1 HP）`, cls: 'border-rose-500/60 bg-rose-950/65 text-rose-200' });
  }

  if (outcome.consumable && CONSUMABLES[outcome.consumable]) {
    const item = CONSUMABLES[outcome.consumable];
    campaignState.consumables[outcome.consumable] = (campaignState.consumables[outcome.consumable] || 0) + 1;
    pills.push({ text: `🧪 獲得《${item.name}》`, cls: 'border-teal-400/50 bg-teal-950/60 text-teal-200' });
  }

  if (outcome.randomLoot) {
    const pool = rollLootPool(campaignState.act, campaignState.act >= 3 ? 'rare' : 'uncommon', 1);
    if (pool.length > 0) {
      const instance = createItemInstance(pool[0], 'event');
      addItemToBag(instance);
      pills.push({ text: `✨ 獲得裝備《${instance.name}》（已入背包）`, cls: 'border-amber-400/70 bg-amber-950/70 text-amber-200' });
    }
  }

  if (outcome.nextBattleBuff) {
    mergePendingBattleEffect(outcome.nextBattleBuff, eventTitle);
    pills.push({
      text: `⚔️ 下場戰鬥增益：${outcome.nextBattleBuff.label || '戰前優勢'}`,
      cls: 'border-sky-400/60 bg-sky-950/60 text-sky-200'
    });
  }

  if (outcome.battleEffect) {
    mergePendingBattleEffect(outcome.battleEffect, eventTitle);
    pills.push({
      text: `⚡ 戰場開局效果：${outcome.battleEffect.label || '戰術優勢'}`,
      cls: 'border-amber-400/70 bg-amber-950/70 text-amber-200'
    });
  }

  return { pills, unlockedLevel };
}

function getModalEl() {
  return document.getElementById('dungeon-event-modal');
}

export function closeDungeonEventModal() {
  const modal = getModalEl();
  if (modal) modal.classList.add('hidden');
  activeModalState = null;
}

/**
 * 開啟羊皮紙 DM 事件房檢定彈窗
 */
export function openDungeonEventModal(room, onDone) {
  let eventCard = room.eventId ? getDungeonEventById(room.eventId) : null;
  if (!eventCard) {
    eventCard = pickDungeonEvent(campaignState.act, campaignState.usedEventIds || []);
    room.eventId = eventCard.id;
    campaignState.usedEventIds ||= [];
    if (!campaignState.usedEventIds.includes(eventCard.id)) {
      campaignState.usedEventIds.push(eventCard.id);
    }
  }

  const selectedActors = {};
  (eventCard.options || []).forEach(opt => {
    if (opt.type === 'check') {
      const rec = getRecommendedMemberForCheck(campaignState.party, opt.ability, campaignState.level);
      selectedActors[opt.id] = rec?.id || campaignState.party[0]?.id || '';
    }
  });

  activeModalState = {
    mode: 'event',
    room,
    card: eventCard,
    selectedActors,
    resolution: null,
    onDone: typeof onDone === 'function' ? onDone : null
  };

  renderEventModal();
  getModalEl()?.classList.remove('hidden');
  playSfx('click');
}

/**
 * 開啟戰前 DM 偵察／突襲檢定彈窗（進入 14×12 戰鬥前）
 */
export function openPreCombatModal(room, onStartBattle, onRetreat) {
  let encounterCard = room.preCombatId ? getPreCombatEncounterById(room.preCombatId) : null;
  if (!encounterCard) {
    encounterCard = pickPreCombatEncounter(campaignState.act, room.type, campaignState.usedPreCombatIds || []);
    room.preCombatId = encounterCard.id;
    campaignState.usedPreCombatIds ||= [];
    if (!campaignState.usedPreCombatIds.includes(encounterCard.id)) {
      campaignState.usedPreCombatIds.push(encounterCard.id);
    }
  }

  const selectedActors = {};
  (encounterCard.options || []).forEach(opt => {
    if (opt.type === 'check') {
      const rec = getRecommendedMemberForCheck(campaignState.party, opt.ability, campaignState.level);
      selectedActors[opt.id] = rec?.id || campaignState.party[0]?.id || '';
    }
  });

  activeModalState = {
    mode: 'precombat',
    room,
    card: encounterCard,
    selectedActors,
    resolution: null,
    onStartBattle: typeof onStartBattle === 'function' ? onStartBattle : null,
    onRetreat: typeof onRetreat === 'function' ? onRetreat : null
  };

  renderEventModal();
  getModalEl()?.classList.remove('hidden');
  playSfx('click');
}

/**
 * 開啟頭目大廳確認彈窗（可自由選擇先去支線搜刮或直接開戰）
 */
export function openBossChamberModal(room, onChallengeBoss, onRetreat) {
  activeModalState = {
    mode: 'boss_prompt',
    room,
    onChallengeBoss: typeof onChallengeBoss === 'function' ? onChallengeBoss : null,
    onRetreat: typeof onRetreat === 'function' ? onRetreat : null
  };
  renderEventModal();
  getModalEl()?.classList.remove('hidden');
  playSfx('click');
}

function executeOption(optionId) {
  if (!activeModalState || activeModalState.resolution) return;
  const { mode, room, card, selectedActors } = activeModalState;
  const option = card.options.find(o => o.id === optionId);
  if (!option) return;

  if (option.type === 'class_auto') {
    const actor = findMatchingClassMember(campaignState.party, option.requiredClasses);
    if (!actor) return;
    playSfx('heal');
    const applied = applyOutcomeEffects(option.success, actor, card.title);
    if (mode === 'event') {
      room.eventResolved = true;
      room.cleared = true;
    } else if (mode === 'precombat') {
      room.preCombatResolved = true;
    }
    activeModalState.resolution = {
      isClassAuto: true,
      success: true,
      actorName: actor.name,
      actorClassName: CLASS_DISPLAY_NAMES[actor.classId || actor.id] || '',
      optionLabel: option.label,
      text: option.success.text,
      pills: applied.pills,
      unlockedLevel: applied.unlockedLevel
    };
    renderEventModal();
    if (applied.unlockedLevel) {
      showToast(`⬆️ 經驗值達標！小隊已可升級至 Lv.${applied.unlockedLevel}！`);
    }
    return;
  }

  // D20 屬性檢定
  const alive = getAlivePartyMembers();
  const actor = alive.find(m => m.id === selectedActors[option.id]) ||
    getRecommendedMemberForCheck(campaignState.party, option.ability, campaignState.level) ||
    campaignState.party[0];
  const checkInfo = getMemberAbilityCheckInfo(actor, option.ability, campaignState.level);
  const rawRoll = rollDie(20);
  const total = rawRoll + checkInfo.totalBonus;
  const success = total >= option.dc;

  playSfx(success ? 'heal' : 'hit');
  const outcome = success ? option.success : option.failure;
  const applied = applyOutcomeEffects(outcome, actor, card.title);

  if (mode === 'event') {
    room.eventResolved = true;
    room.cleared = true;
  } else if (mode === 'precombat') {
    room.preCombatResolved = true;
  }

  activeModalState.resolution = {
    isClassAuto: false,
    success,
    ability: option.ability,
    dc: option.dc,
    rawRoll,
    total,
    checkInfo,
    actorName: actor?.name || '冒險者',
    optionLabel: option.label,
    text: outcome?.text || (success ? '檢定成功！' : '檢定失敗。'),
    pills: applied.pills,
    unlockedLevel: applied.unlockedLevel
  };
  renderEventModal();
  if (applied.unlockedLevel) {
    showToast(`⬆️ 經驗值達標！小隊已可升級至 Lv.${applied.unlockedLevel}！`);
  }
}

function renderBossPrompt(container) {
  const { room } = activeModalState;
  const alertTier = getAlertnessTier();
  const xpInfo = getXpProgressInfo();
  const isFinalBoss = campaignState.act === 3;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex items-start gap-3 pb-3 border-b border-amber-500/25">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-700 to-red-950 border-2 border-amber-400/70 flex items-center justify-center text-amber-200 text-xl shrink-0 shadow-lg">
          <i class="fa-solid fa-skull"></i>
        </div>
        <div class="min-w-0 flex-1">
          <span class="text-[10px] font-black tracking-widest uppercase text-rose-300">BOSS CHAMBER · 第 ${campaignState.act} 幕首領大廳</span>
          <h2 class="font-fantasy text-xl sm:text-2xl font-black text-amber-100 mt-0.5">${escapeHtml(room.name)}</h2>
          <p class="text-xs text-stone-300 mt-1 leading-relaxed">${escapeHtml(room.desc)}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div class="rounded-xl border ${alertTier.colorClass} p-3">
          <div class="font-black">👁️ 目前地城警戒度：${alertTier.value} / 6（${alertTier.label}）</div>
          <p class="text-[11px] opacity-90 mt-1">${escapeHtml(alertTier.summary)}</p>
        </div>
        <div class="rounded-xl border border-indigo-400/40 bg-indigo-950/35 p-3 text-indigo-100">
          <div class="font-black">⭐ 小隊等級與 XP：Lv.${xpInfo.level}${xpInfo.isMax ? ' (MAX)' : ` (${xpInfo.xp} / ${xpInfo.nextThreshold} XP)`}</div>
          <p class="text-[11px] text-indigo-200/85 mt-1">
            ${xpInfo.canLevelUp
              ? `⚠️ 小隊已達升級門檻！建議先返回地城頂部升級至 Lv.${xpInfo.unlockableLevel} 再戰！`
              : isFinalBoss
                ? '擊敗最終首領即可征服三幕暗影地牢並保存傳承神器！'
                : '無須清空所有房間即可直接挑戰；通關將觸發長休（回滿 HP／法術位與一半生命骰）並進入下一幕。'}
          </p>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row gap-2.5 pt-2">
        <button type="button" id="btn-boss-retreat" class="sm:w-1/2 px-4 py-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-amber-500/35 text-amber-100 text-xs sm:text-sm font-bold transition">
          🔙 暫不挑戰，先去支線搜刮 XP 與裝備
        </button>
        <button type="button" id="btn-boss-fight" class="sm:w-1/2 px-4 py-3 rounded-xl bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-xs sm:text-sm font-black shadow-lg transition active:scale-95">
          💀 推開大門，挑戰區域頭目！
        </button>
      </div>
    </div>
  `;

  container.querySelector('#btn-boss-retreat')?.addEventListener('click', () => {
    const cb = activeModalState?.onRetreat;
    closeDungeonEventModal();
    if (cb) cb();
  });
  container.querySelector('#btn-boss-fight')?.addEventListener('click', () => {
    const cb = activeModalState?.onChallengeBoss;
    closeDungeonEventModal();
    if (cb) cb();
  });
}

function renderEventModal() {
  const container = document.getElementById('dungeon-event-content');
  if (!container || !activeModalState) return;

  if (activeModalState.mode === 'boss_prompt') {
    renderBossPrompt(container);
    return;
  }

  const { mode, room, card, selectedActors, resolution } = activeModalState;
  const aliveParty = getAlivePartyMembers();
  const isPreCombat = mode === 'precombat';

  // 已擲骰／結算結果畫面
  if (resolution) {
    const meta = resolution.ability ? ABILITY_CHECK_META[resolution.ability] : null;
    const formulaHtml = resolution.isClassAuto
      ? `<span class="text-amber-200 font-bold">✨ 職業專精（${escapeHtml(resolution.actorClassName)}）· 免擲骰自動成功</span>`
      : `1d20(<b>${resolution.rawRoll}</b>) ${formatSigned(resolution.checkInfo.abilityMod)} 屬性${
          resolution.checkInfo.isProficient ? ` ${formatSigned(resolution.checkInfo.profBonus)} 職業熟練` : ''
        } = <b class="text-white text-sm">${resolution.total}</b> <span class="text-slate-400">vs DC ${resolution.dc}</span>`;

    const pillsHtml = resolution.pills.length
      ? `<div class="flex flex-wrap gap-1.5 pt-1">${resolution.pills.map(p =>
          `<span class="px-2.5 py-1 rounded-lg border text-[11px] font-bold ${p.cls}">${escapeHtml(p.text)}</span>`
        ).join('')}</div>`
      : '';

    const levelBannerHtml = resolution.unlockedLevel
      ? `<div class="rounded-xl border-2 border-amber-400 bg-amber-950/55 px-3.5 py-2.5 text-xs font-black text-amber-200 flex items-center gap-2 animate-pulse">
          <i class="fa-solid fa-circle-arrow-up text-base"></i>
          <span>小隊累積經驗值已達標！返回地城後可點擊頂部按鈕立即升級至 Lv.${resolution.unlockedLevel}！</span>
        </div>`
      : '';

    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex items-start gap-3 pb-3 border-b border-amber-500/25">
          <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${resolution.success ? 'from-amber-500/35 to-emerald-950 border-emerald-400/70 text-emerald-200' : 'from-rose-700/40 to-slate-950 border-rose-400/70 text-rose-200'} border-2 flex items-center justify-center text-xl shrink-0">
            <i class="fa-solid ${escapeHtml(card.icon || 'fa-scroll')}"></i>
          </div>
          <div class="min-w-0 flex-1">
            <span class="text-[10px] font-black tracking-widest text-amber-300">${escapeHtml(card.tag)} · ${escapeHtml(room.name)}</span>
            <h2 class="font-fantasy text-xl font-black text-amber-100 mt-0.5">${escapeHtml(card.title)}</h2>
            <p class="text-[11px] text-stone-400 mt-0.5">執行：${escapeHtml(resolution.actorName)} — ${escapeHtml(resolution.optionLabel)}</p>
          </div>
        </div>

        <div class="rounded-2xl border-2 ${resolution.isClassAuto ? 'border-amber-400 bg-amber-950/35' : resolution.success ? 'border-emerald-400/70 bg-emerald-950/30' : 'border-rose-500/70 bg-rose-950/30'} p-4 flex flex-col sm:flex-row items-center gap-4">
          <div class="w-20 h-20 rounded-2xl border-2 ${resolution.isClassAuto ? 'border-amber-300 bg-amber-500/25 text-amber-200' : resolution.success ? 'border-emerald-300 bg-emerald-500/20 text-emerald-200' : 'border-rose-400 bg-rose-500/20 text-rose-200'} flex flex-col items-center justify-center shrink-0 shadow-inner dice-pop">
            <span class="text-[10px] font-black tracking-wider opacity-85">${resolution.isClassAuto ? 'CLASS' : (meta?.short || 'D20')}</span>
            <span class="font-fantasy text-3xl font-black leading-none mt-0.5">${resolution.isClassAuto ? '★' : resolution.rawRoll}</span>
          </div>
          <div class="flex-1 text-center sm:text-left space-y-1.5">
            <div class="text-base font-black ${resolution.isClassAuto ? 'text-amber-300' : resolution.success ? 'text-emerald-300' : 'text-rose-300'}">
              ${resolution.isClassAuto ? '🌟 職業專精 · 完美化解！' : resolution.success ? '✅ D20 檢定成功！' : '❌ D20 檢定失敗！'}
            </div>
            <div class="text-xs text-slate-200">${formulaHtml}</div>
            <p class="text-xs sm:text-sm text-stone-200 leading-relaxed pt-1">${escapeHtml(resolution.text)}</p>
          </div>
        </div>

        ${pillsHtml}
        ${levelBannerHtml}

        <div class="pt-2 flex justify-end">
          <button type="button" id="btn-event-finish" class="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-sm shadow-lg transition active:scale-95">
            ${isPreCombat ? '⚔️ 帶著戰果踏入 14×12 六角格戰場' : '🗺️ 收好戰果並返回地城平面圖'}
          </button>
        </div>
      </div>
    `;

    container.querySelector('#btn-event-finish')?.addEventListener('click', () => {
      const state = activeModalState;
      closeDungeonEventModal();
      if (state?.mode === 'precombat' && state.onStartBattle) {
        state.onStartBattle();
      } else if (state?.onDone) {
        state.onDone();
      }
    });
    return;
  }

  // 尚未擲骰：顯示選項卡片（職業金色彩蛋 + 六屬性檢定選項）
  const optionsHtml = (card.options || []).map(opt => {
    if (opt.type === 'class_auto') {
      const match = findMatchingClassMember(campaignState.party, opt.requiredClasses);
      if (!match) return '';
      const classTags = opt.requiredClasses.map(cid => CLASS_DISPLAY_NAMES[cid] || cid).join('／');
      return `
        <article class="rounded-2xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-950/65 via-yellow-950/35 to-slate-950/90 p-3.5 shadow-lg shadow-amber-500/10">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black">
                  ✨ ${escapeHtml(classTags)} 專屬免擲骰
                </span>
                <span class="text-[11px] font-bold text-amber-200">由【${escapeHtml(match.name.split(' · ')[0])}】發動</span>
              </div>
              <div class="text-sm font-black text-amber-100">${escapeHtml(opt.label)}</div>
              <p class="text-[11px] text-amber-200/85 leading-relaxed">${escapeHtml(opt.hint)}</p>
            </div>
            <button type="button" data-exec-option="${escapeHtml(opt.id)}" class="shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-black text-xs shadow-md transition active:scale-95 whitespace-nowrap">
              ★ 直接執行（100%）
            </button>
          </div>
        </article>
      `;
    }

    const meta = ABILITY_CHECK_META[opt.ability] || ABILITY_CHECK_META.str;
    const chosenId = selectedActors[opt.id];
    const actor = aliveParty.find(m => m.id === chosenId) || aliveParty[0];
    const bestMember = getRecommendedMemberForCheck(campaignState.party, opt.ability, campaignState.level);
    const info = getMemberAbilityCheckInfo(actor, opt.ability, campaignState.level);
    const winChance = calculateCheckWinChance(info.totalBonus, opt.dc);
    const chanceCls = getWinChanceBadgeClass(winChance);

    const memberOptions = aliveParty.map(m => {
      const mInfo = getMemberAbilityCheckInfo(m, opt.ability, campaignState.level);
      const isRec = bestMember && m.id === bestMember.id;
      const profTag = mInfo.isProficient ? '★擅長' : '';
      return `<option value="${escapeHtml(m.id)}" ${m.id === actor?.id ? 'selected' : ''}>${isRec ? '⭐ ' : ''}${escapeHtml(m.name.split(' · ')[0])}（${formatSigned(mInfo.totalBonus)}${profTag ? ` · ${profTag}` : ''}）</option>`;
    }).join('');

    return `
      <article class="rounded-2xl border border-amber-500/30 bg-slate-950/85 hover:border-amber-400/55 p-3.5 transition space-y-2.5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="space-y-1 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md border text-[10px] font-black ${meta.badgeClass}">
                <i class="fa-solid ${meta.icon} mr-1"></i>${meta.label} ${meta.short}
              </span>
              <span class="px-2 py-0.5 rounded-md border border-slate-600 bg-slate-900 text-amber-200 text-[10px] font-black">
                DC ${opt.dc}
              </span>
              <span class="px-2 py-0.5 rounded-md border text-[10px] font-black ${chanceCls}">
                成功率 ${winChance}%
              </span>
              ${info.isProficient ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">職業擅長 +${info.profBonus}</span>` : ''}
            </div>
            <div class="text-sm font-black text-white">${escapeHtml(opt.label)}</div>
            <p class="text-[11px] text-slate-400 leading-relaxed">${escapeHtml(opt.hint)}</p>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
          <div class="flex flex-wrap items-center gap-2 text-[11px]">
            <label class="text-slate-400 font-bold flex items-center gap-1.5">
              <span>指派隊員：</span>
              <select data-select-actor="${escapeHtml(opt.id)}" class="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-amber-100 font-bold">
                ${memberOptions}
              </select>
            </label>
            <span class="text-slate-300">
              加值 <b class="text-amber-300">${formatSigned(info.totalBonus)}</b>
              <span class="text-[10px] text-slate-500">(${meta.label}${formatSigned(info.abilityMod)}${info.isProficient ? `＋熟練+${info.profBonus}` : ''})</span>
            </span>
          </div>
          <button type="button" data-exec-option="${escapeHtml(opt.id)}" class="shrink-0 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs shadow transition active:scale-95 whitespace-nowrap">
            <i class="fa-solid fa-dice-d20 mr-1"></i>擲骰檢定
          </button>
        </div>
      </article>
    `;
  }).filter(Boolean).join('');

  const footerHtml = isPreCombat
    ? `
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-500/20">
        <button type="button" id="btn-precombat-retreat" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold transition">
          🔙 暫緩進攻，返回地城
        </button>
        <button type="button" id="btn-precombat-direct" class="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-black transition shadow">
          ⚔️ 不做偵察，直接推門開戰
        </button>
      </div>
    `
    : `
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-500/20">
        <span class="text-[11px] text-stone-400">可現在處理，或先離開稍後隨時回頭再來。</span>
        <button type="button" id="btn-event-leave" class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/30 text-amber-200 text-xs font-bold transition">
          🚪 暫時離開（保留此房間）
        </button>
      </div>
    `;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex items-start gap-3 pb-3 border-b border-amber-500/25">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${isPreCombat ? 'from-rose-700/70 to-amber-950 border-rose-400/60 text-amber-200' : 'from-amber-700/60 to-stone-900 border-amber-400/60 text-amber-200'} border-2 flex items-center justify-center text-xl shrink-0 shadow">
          <i class="fa-solid ${escapeHtml(card.icon || 'fa-scroll')}"></i>
        </div>
        <div class="min-w-0 flex-1">
          <span class="text-[10px] font-black tracking-widest text-amber-300">${escapeHtml(card.tag)} · ${escapeHtml(room.name)}</span>
          <h2 class="font-fantasy text-xl sm:text-2xl font-black text-amber-100 mt-0.5">${escapeHtml(card.title)}</h2>
          <p class="text-xs sm:text-sm text-stone-300 mt-1.5 leading-relaxed">${escapeHtml(card.description)}</p>
        </div>
      </div>

      <div class="space-y-2.5">
        ${optionsHtml}
      </div>

      ${footerHtml}
    </div>
  `;

  container.querySelectorAll('[data-select-actor]').forEach(select => {
    select.addEventListener('change', () => {
      activeModalState.selectedActors[select.dataset.selectActor] = select.value;
      playSfx('click');
      renderEventModal();
    });
  });

  container.querySelectorAll('[data-exec-option]').forEach(btn => {
    btn.addEventListener('click', () => executeOption(btn.dataset.execOption));
  });

  container.querySelector('#btn-event-leave')?.addEventListener('click', () => {
    const cb = activeModalState?.onDone;
    closeDungeonEventModal();
    if (cb) cb();
  });

  container.querySelector('#btn-precombat-retreat')?.addEventListener('click', () => {
    const cb = activeModalState?.onRetreat;
    closeDungeonEventModal();
    if (cb) cb();
  });

  container.querySelector('#btn-precombat-direct')?.addEventListener('click', () => {
    const state = activeModalState;
    if (state?.room) state.room.preCombatResolved = true;
    closeDungeonEventModal();
    if (state?.onStartBattle) state.onStartBattle();
  });
}
