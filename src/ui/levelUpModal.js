/** 通關升級結算頁面（第 1 幕➔第 2 幕 Lv.3→4；第 2 幕➔第 3 幕 Lv.4→5）。 */
import { campaignState } from '../core/campaignState.js';
import {
  advancePartyLevelWithDecisions,
  getEligibleFeatsForMember,
  getHeroSelectableSpellsAtLevel,
  getLv5MilestoneUnlocks,
  getMemberAbilityScores,
  previewMemberLevelUp
} from '../core/levelUp.js';
import { ABILITIES } from '../data/characterOptions.js';
import { ARCANE_TRICKSTER_SCHOOLS, SPELL_SCHOOL_LABELS, isCantripSkill, isSpellSkill } from '../data/classRules.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';

const PRIMARY_STAT_BY_CLASS = {
  fighter: 'str',
  wizard: 'int',
  cleric: 'wis',
  rogue: 'dex',
  barbarian: 'str',
  warlock: 'cha',
  bard: 'cha',
  ranger: 'dex',
  druid: 'wis',
  monk: 'dex',
  paladin: 'str',
  sorcerer: 'cha'
};

const SECONDARY_STAT_BY_CLASS = {
  fighter: 'con',
  wizard: 'con',
  cleric: 'con',
  rogue: 'con',
  barbarian: 'con',
  warlock: 'con',
  bard: 'dex',
  ranger: 'wis',
  druid: 'con',
  monk: 'wis',
  paladin: 'cha',
  sorcerer: 'con'
};

let levelUpSession = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function getAbilityEn(key) {
  return key.toUpperCase();
}

function formatMod(mod) {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

function formatSpellSlotsSummary(slots) {
  if (!slots) return '無';
  const parts = Object.entries(slots)
    .filter(([, count]) => count > 0)
    .map(([lvl, count]) => `${lvl}環 ×${count}`);
  return parts.length ? parts.join(' · ') : '無';
}

function createInitialDecision(member, targetLevel) {
  const classId = member.classId || member.id;
  const scores = getMemberAbilityScores(member);
  const primary = PRIMARY_STAT_BY_CLASS[classId] || 'con';
  const secondary = SECONDARY_STAT_BY_CLASS[classId] || 'dex';
  const defaultStat1 = scores[primary] < 20
    ? primary
    : (ABILITIES.find(a => scores[a.key] < 20)?.key || primary);
  const defaultStat2 = secondary !== defaultStat1 && scores[secondary] < 20
    ? secondary
    : (ABILITIES.find(a => a.key !== defaultStat1 && scores[a.key] < 20)?.key || secondary);

  return {
    asiMode: 'asi_plus2',
    asiStat1: defaultStat1,
    asiStat2: defaultStat2,
    featId: getEligibleFeatsForMember(member)[0]?.id || '',
    selectedSkills: [...(member.selectedSkills || [])],
    confirmed: false
  };
}

function validateHeroDecision(member, targetLevel, decision) {
  const classId = member.classId || member.id;
  const preview = previewMemberLevelUp(member, targetLevel, decision);
  const scores = getMemberAbilityScores(member);

  if (targetLevel === 4) {
    if (decision.asiMode === 'asi_plus2') {
      if (!decision.asiStat1) return '請選擇 1 項要提升 +2 的屬性。';
      if ((scores[decision.asiStat1] ?? 10) >= 20) return '該屬性已達上限 20，請改選其他屬性或專長。';
    } else if (decision.asiMode === 'asi_plus1_1') {
      if (!decision.asiStat1 || !decision.asiStat2 || decision.asiStat1 === decision.asiStat2) {
        return '請選擇兩項不同的屬性各 +1。';
      }
      if ((scores[decision.asiStat1] ?? 10) >= 20 || (scores[decision.asiStat2] ?? 10) >= 20) {
        return '所選屬性已達上限 20，請改選未滿 20 的屬性。';
      }
    } else if (decision.asiMode === 'feat') {
      const eligible = getEligibleFeatsForMember(member);
      if (!decision.featId || !eligible.some(f => f.id === decision.featId)) {
        return '請選擇 1 項符合前置條件的核心專長。';
      }
    }
  }

  const { cantrips, spells, maneuvers, invocations } = getHeroSelectableSpellsAtLevel(member, targetLevel);
  const picked = decision.selectedSkills || [];

  if (maneuvers.length > 0) {
    const pickedManeuvers = picked.filter(id => maneuvers.some(m => m.id === id));
    if (pickedManeuvers.length !== 3) {
      return `戰鬥大師必須保持剛好 3 項戰技（目前 ${pickedManeuvers.length}/3）。`;
    }
  }

  if (classId === 'warlock' && invocations.length > 0) {
    const requiredInv = targetLevel >= 5 ? 3 : 2;
    const pickedInv = picked.filter(id => invocations.some(inv => inv.id === id));
    if (pickedInv.length !== requiredInv) {
      return `邪術師 Lv.${targetLevel} 必須選擇 ${requiredInv} 項魔能祈喚（目前 ${pickedInv.length}/${requiredInv}）。`;
    }
  }

  if (preview.cantripLimit !== null && cantrips.length > 0) {
    const pickedCantrips = picked.filter(id => cantrips.some(c => c.id === id));
    if (pickedCantrips.length > preview.cantripLimit) {
      return `戲法數量超出上限（目前 ${pickedCantrips.length}/${preview.cantripLimit}）。`;
    }
  }

  if (preview.spellLimit > 0 && spells.length > 0) {
    const pickedSpellObjs = picked.map(id => spells.find(s => s.id === id)).filter(Boolean);
    if (pickedSpellObjs.length > preview.spellLimit) {
      return `出戰法術數量超出 Lv.${targetLevel} 上限（目前 ${pickedSpellObjs.length}/${preview.spellLimit}）。`;
    }
    if (classId === 'rogue' && member.subclassId === 'arcane_trickster') {
      const invalidSpell = pickedSpellObjs.find(s => !ARCANE_TRICKSTER_SCHOOLS.has(s.school || s.spellSchool));
      if (invalidSpell) {
        return `詭術師僅能學習惑控／幻術學派法術，《${invalidSpell.name}》不符學派限制。`;
      }
    }
  }

  return '';
}

export function openLevelUpModal(targetLevel, onComplete, options = {}) {
  if (![4, 5].includes(targetLevel)) return;
  const decisions = {};
  campaignState.party.forEach(member => {
    decisions[member.id] = createInitialDecision(member, targetLevel);
  });

  levelUpSession = {
    targetLevel,
    isActTransition: Boolean(options?.isActTransition),
    nextActNumber: options?.nextActNumber || null,
    activeHeroId: campaignState.party[0]?.id || null,
    decisions,
    onComplete: typeof onComplete === 'function' ? onComplete : null
  };

  renderLevelUpModal();
  const modal = document.getElementById('level-up-modal');
  if (modal) modal.classList.remove('hidden');
  playSfx('heal');
}

export function closeLevelUpModal() {
  const modal = document.getElementById('level-up-modal');
  if (modal) modal.classList.add('hidden');
  levelUpSession = null;
}

function renderLevelUpModal() {
  if (!levelUpSession) return;
  const { targetLevel, decisions } = levelUpSession;
  const party = campaignState.party;
  const activeMember = party.find(m => m.id === levelUpSession.activeHeroId) || party[0];
  if (!activeMember) return;
  levelUpSession.activeHeroId = activeMember.id;

  const badgeEl = document.getElementById('level-up-badge');
  const titleEl = document.getElementById('level-up-title');
  const subtitleEl = document.getElementById('level-up-subtitle');
  const progressEl = document.getElementById('level-up-progress-badge');
  const contentEl = document.getElementById('level-up-content');
  const footerEl = document.getElementById('level-up-footer');
  if (!contentEl || !footerEl) return;

  const confirmedCount = party.filter(m => decisions[m.id]?.confirmed).length;
  const allConfirmed = confirmedCount === party.length;

  const { isActTransition, nextActNumber } = levelUpSession;
  if (targetLevel === 4) {
    if (badgeEl) badgeEl.textContent = isActTransition ? 'ACT CLEARED · LV.3 ➔ LV.4 升級結算' : 'XP THRESHOLD (300 XP) · LV.3 ➔ LV.4 升級結算';
    if (titleEl) titleEl.textContent = '⬆️ 隊伍升級結算頁面（Lv.3 ➔ Lv.4）';
    if (subtitleEl) {
      subtitleEl.textContent = isActTransition
        ? `累積經驗達標！請為每位英雄分配屬性值提升（ASI）或核心專長，調整法術／戰技後踏入第 ${nextActNumber || 2} 幕。`
        : '小隊累積經驗已達 300 XP！為每位英雄選擇屬性值提升（ASI）或核心專長，並調整新法術後立即生效。';
    }
  } else {
    if (badgeEl) badgeEl.textContent = isActTransition ? 'ACT CLEARED · LV.4 ➔ LV.5 進階里程碑' : 'XP THRESHOLD (700 XP) · LV.4 ➔ LV.5 進階里程碑';
    if (titleEl) titleEl.textContent = '🌟 隊伍升級結算頁面（Lv.4 ➔ Lv.5 · 滿級里程碑）';
    if (subtitleEl) {
      subtitleEl.textContent = isActTransition
        ? `熟練加值升至 +3！檢視 Lv.5 額外攻擊、3 環法術與第 3 項魔能祈喚後踏入第 ${nextActNumber || 3} 幕決戰。`
        : '小隊累積經驗已達 700 XP！熟練加值升至 +3，解鎖額外攻擊與 3 環法術，備戰地城深處強敵！';
    }
  }
  if (progressEl) {
    progressEl.textContent = `${confirmedCount} / ${party.length} 已確認`;
    progressEl.className = `px-3 py-1.5 rounded-xl border text-xs font-black shrink-0 ${
      allConfirmed
        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
        : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
    }`;
  }

  /* 英雄切換頁籤 */
  const heroTabsHtml = party.map(member => {
    const dec = decisions[member.id];
    const isActive = member.id === activeMember.id;
    const isConfirmed = Boolean(dec?.confirmed);
    return `
      <button type="button" data-lvlup-hero="${escapeHtml(member.id)}" class="px-3 py-2 rounded-xl border text-left text-xs flex items-center gap-2 transition ${
        isActive
          ? 'bg-amber-500/20 border-amber-400 text-white ring-1 ring-amber-400/70 shadow'
          : isConfirmed
            ? 'bg-emerald-950/35 border-emerald-500/45 text-emerald-100 hover:bg-emerald-950/55'
            : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:bg-slate-800'
      }">
        <span class="w-7 h-7 rounded-lg bg-gradient-to-br ${member.tokenBg} border flex items-center justify-center text-white text-xs shrink-0">
          <i class="fa-solid ${member.icon}"></i>
        </span>
        <span class="min-w-0">
          <span class="block font-black truncate max-w-[130px]">${escapeHtml(member.name)}</span>
          <span class="block text-[10px] ${isConfirmed ? 'text-emerald-300 font-bold' : 'text-slate-400'}">${isConfirmed ? '✅ 已確認升級' : '⏳ 待設定'}</span>
        </span>
      </button>
    `;
  }).join('');

  const decision = decisions[activeMember.id];
  const preview = previewMemberLevelUp(activeMember, targetLevel, decision);
  const validationError = validateHeroDecision(activeMember, targetLevel, decision);
  const classId = activeMember.classId || activeMember.id;
  const { maxSpellLevel, cantrips, spells, maneuvers, invocations } = getHeroSelectableSpellsAtLevel(activeMember, targetLevel);

  /* 六大屬性即時重算條 */
  const statsGridHtml = ABILITIES.map(ab => {
    const oldScore = preview.baseScores[ab.key];
    const newScore = preview.nextScores[ab.key];
    const oldMod = preview.oldMods[ab.key];
    const newMod = preview.nextMods[ab.key];
    const changed = newScore !== oldScore;
    return `
      <div class="rounded-xl border ${changed ? 'border-emerald-400/70 bg-emerald-950/25' : 'border-slate-800 bg-slate-950/80'} p-2 text-center">
        <div class="text-[10px] font-bold text-slate-400">${ab.label} ${getAbilityEn(ab.key)}</div>
        <div class="text-sm font-black ${changed ? 'text-emerald-300' : 'text-white'} mt-0.5">
          ${changed ? `${oldScore} ➔ ${newScore}` : newScore}
        </div>
        <div class="text-[10px] font-bold ${changed && newMod !== oldMod ? 'text-amber-300' : 'text-slate-400'}">
          ${changed && newMod !== oldMod ? `${formatMod(oldMod)} ➔ ${formatMod(newMod)}` : formatMod(newMod)}
        </div>
      </div>
    `;
  }).join('');

  /* Lv.4 ASI / Feat 選擇區塊 */
  let asiOrMilestoneHtml = '';
  if (targetLevel === 4) {
    const eligibleFeats = getEligibleFeatsForMember(activeMember);
    const mode = decision.asiMode;

    let modeBodyHtml = '';
    if (mode === 'asi_plus2') {
      modeBodyHtml = `
        <p class="text-[11px] text-slate-400 mb-2">選擇 1 項屬性提升 <b>+2</b>（單項上限 20；提升體質將同步追溯增加各級最大 HP）：</p>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          ${ABILITIES.map(ab => {
            const cur = preview.baseScores[ab.key];
            const next = Math.min(20, cur + 2);
            const selected = decision.asiStat1 === ab.key;
            const capped = cur >= 20;
            return `
              <button type="button" data-asi-stat1="${ab.key}" ${capped ? 'disabled' : ''} class="rounded-xl border p-2.5 text-center transition ${
                selected
                  ? 'bg-amber-500/25 border-amber-400 text-white font-black ring-1 ring-amber-400'
                  : capped
                    ? 'bg-slate-950/50 border-slate-800 text-slate-600 cursor-not-allowed'
                    : 'bg-slate-900/90 border-slate-700 text-slate-200 hover:border-amber-400/60'
              }">
                <div class="text-[11px] font-bold">${ab.label} ${getAbilityEn(ab.key)}</div>
                <div class="text-xs mt-1 ${selected ? 'text-amber-200' : 'text-emerald-300'}">${capped ? '已滿 20' : `${cur} ➔ ${next}`}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    } else if (mode === 'asi_plus1_1') {
      modeBodyHtml = `
        <p class="text-[11px] text-slate-400 mb-2">分別選擇 <b>2 項不同屬性</b>各提升 <b>+1</b>（上限 20）：</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
            <div class="text-[10px] font-bold text-amber-300 mb-1.5">第一項屬性 (+1)</div>
            <div class="grid grid-cols-3 gap-1.5">
              ${ABILITIES.map(ab => {
                const cur = preview.baseScores[ab.key];
                const selected = decision.asiStat1 === ab.key;
                const disabled = cur >= 20 || decision.asiStat2 === ab.key;
                return `
                  <button type="button" data-asi-stat1="${ab.key}" ${disabled ? 'disabled' : ''} class="rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                    selected
                      ? 'bg-amber-500/25 border-amber-400 text-white'
                      : disabled
                        ? 'bg-slate-950/50 border-slate-800 text-slate-600 cursor-not-allowed'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-amber-400/50'
                  }">${ab.label} ${cur}→${Math.min(20, cur + 1)}</button>
                `;
              }).join('')}
            </div>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
            <div class="text-[10px] font-bold text-sky-300 mb-1.5">第二項屬性 (+1)</div>
            <div class="grid grid-cols-3 gap-1.5">
              ${ABILITIES.map(ab => {
                const cur = preview.baseScores[ab.key];
                const selected = decision.asiStat2 === ab.key;
                const disabled = cur >= 20 || decision.asiStat1 === ab.key;
                return `
                  <button type="button" data-asi-stat2="${ab.key}" ${disabled ? 'disabled' : ''} class="rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                    selected
                      ? 'bg-sky-500/25 border-sky-400 text-white'
                      : disabled
                        ? 'bg-slate-950/50 border-slate-800 text-slate-600 cursor-not-allowed'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-sky-400/50'
                  }">${ab.label} ${cur}→${Math.min(20, cur + 1)}</button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else {
      modeBodyHtml = `
        <p class="text-[11px] text-slate-400 mb-2">放棄屬性值提升，從以下符合前置條件的核心專長中學習 <b>1 個專長</b>：</p>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
          ${eligibleFeats.map(feat => {
            const selected = decision.featId === feat.id;
            return `
              <button type="button" data-lvlup-feat="${feat.id}" class="rounded-xl border p-2.5 text-left transition ${
                selected
                  ? 'bg-purple-500/25 border-purple-400 text-white ring-1 ring-purple-400'
                  : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-purple-400/60'
              }">
                <div class="text-xs font-black ${selected ? 'text-amber-300' : 'text-white'}">${escapeHtml(feat.name)}</div>
                <div class="text-[10px] text-slate-300 mt-1 leading-relaxed">${escapeHtml(feat.description)}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    asiOrMilestoneHtml = `
      <section class="rounded-2xl border border-amber-400/35 bg-slate-950/80 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-xs sm:text-sm font-black text-amber-300"><i class="fa-solid fa-arrow-up-right-dots mr-1.5"></i>1. Lv.4 屬性值提升（ASI）或核心專長（Feat）</h4>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-asi-mode="asi_plus2" class="px-3 py-1.5 rounded-lg border text-xs font-bold transition ${mode === 'asi_plus2' ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'}">單項 +2</button>
            <button type="button" data-asi-mode="asi_plus1_1" class="px-3 py-1.5 rounded-lg border text-xs font-bold transition ${mode === 'asi_plus1_1' ? 'bg-sky-500 text-slate-950 border-sky-300' : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'}">兩項各 +1</button>
            <button type="button" data-asi-mode="feat" class="px-3 py-1.5 rounded-lg border text-xs font-bold transition ${mode === 'feat' ? 'bg-purple-500 text-white border-purple-300' : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'}">學習專長</button>
          </div>
        </div>
        ${modeBodyHtml}
      </section>
    `;
  } else {
    const unlocks = getLv5MilestoneUnlocks(activeMember);
    asiOrMilestoneHtml = `
      <section class="rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-950/30 to-slate-950/90 p-4 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-xs sm:text-sm font-black text-amber-300"><i class="fa-solid fa-crown mr-1.5"></i>Lv.5 職業進階里程碑解鎖</h4>
          <span class="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-black">熟練加值 +2 ➔ +3</span>
        </div>
        <ul class="space-y-1.5 text-xs text-slate-100">
          ${unlocks.map(text => `<li class="rounded-xl bg-slate-900/80 border border-amber-500/25 px-3 py-2">${escapeHtml(text)}</li>`).join('')}
        </ul>
      </section>
    `;
  }

  /* 法術／戰技／魔能祈喚調整區塊 */
  let spellAndSkillSectionHtml = '';
  const pickedSet = new Set(decision.selectedSkills || []);

  if (classId === 'warlock' && targetLevel === 5 && invocations.length > 0) {
    const pickedInvCount = invocations.filter(i => pickedSet.has(i.id)).length;
    spellAndSkillSectionHtml += `
      <section class="rounded-2xl border border-fuchsia-400/40 bg-slate-950/80 p-4 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-xs sm:text-sm font-black text-fuchsia-300"><i class="fa-solid fa-eye mr-1.5"></i>邪術師 Lv.5 魔能祈喚（可選第 3 項，含 Lv.5 前置祈喚）</h4>
          <span class="text-xs font-black ${pickedInvCount === 3 ? 'text-emerald-300' : 'text-amber-300'}">${pickedInvCount} / 3</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          ${invocations.map(inv => {
            const on = pickedSet.has(inv.id);
            return `
              <button type="button" data-lvlup-toggle-skill="${escapeHtml(inv.id)}" data-skill-group="invocation" class="rounded-xl border p-2.5 text-left transition ${
                on
                  ? 'bg-fuchsia-500/25 border-fuchsia-400 text-white'
                  : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-fuchsia-400/50'
              }">
                <div class="flex items-center justify-between gap-2 text-xs font-black">
                  <span><i class="fa-solid ${escapeHtml(inv.icon)} mr-1.5 text-fuchsia-300"></i>${escapeHtml(inv.name)}</span>
                  ${inv.minLevel >= 5 ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200">Lv.5 新解鎖</span>' : ''}
                </div>
                <p class="text-[10px] text-slate-400 mt-1 leading-relaxed">${escapeHtml(inv.desc)}</p>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  if (maneuvers.length > 0) {
    const pickedManCount = maneuvers.filter(m => pickedSet.has(m.id)).length;
    spellAndSkillSectionHtml += `
      <section class="rounded-2xl border border-amber-400/35 bg-slate-950/80 p-4 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-xs sm:text-sm font-black text-amber-300"><i class="fa-solid fa-swords mr-1.5"></i>戰鬥大師戰技調整（保持 3 項出戰戰技）</h4>
          <span class="text-xs font-black ${pickedManCount === 3 ? 'text-emerald-300' : 'text-rose-300'}">${pickedManCount} / 3</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-1">
          ${maneuvers.map(m => {
            const on = pickedSet.has(m.id);
            return `
              <button type="button" data-lvlup-toggle-skill="${escapeHtml(m.id)}" data-skill-group="maneuver" class="rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                on ? 'bg-amber-500/25 border-amber-400 text-white font-bold' : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
              }">
                <div class="truncate"><i class="fa-solid ${escapeHtml(m.icon)} mr-1 text-amber-300"></i>${escapeHtml(m.name)}</div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  if (spells.length > 0 || cantrips.length > 0) {
    const pickedCantripCount = cantrips.filter(c => pickedSet.has(c.id)).length;
    const pickedSpellCount = spells.filter(s => pickedSet.has(s.id)).length;
    const spellLevels = [3, 2, 1].filter(lvl => spells.some(s => s.spellLevel === lvl));

    spellAndSkillSectionHtml += `
      <section class="rounded-2xl border border-indigo-400/40 bg-slate-950/80 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-xs sm:text-sm font-black text-indigo-300">
            <i class="fa-solid fa-wand-sparkles mr-1.5"></i>學習新法術並調整出戰法術欄${targetLevel === 5 && maxSpellLevel >= 2 ? `（已解鎖 ${maxSpellLevel} 環法術！）` : ''}
          </h4>
          <div class="flex flex-wrap gap-2 text-[11px] font-bold">
            ${preview.cantripLimit !== null && cantrips.length > 0 ? `<span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-sky-300">戲法 ${pickedCantripCount}/${preview.cantripLimit}</span>` : ''}
            ${preview.spellLimit > 0 ? `<span class="px-2 py-0.5 rounded bg-slate-900 border border-indigo-500/40 text-indigo-200">出戰法術 ${pickedSpellCount}/${preview.spellLimit}</span>` : ''}
          </div>
        </div>

        ${cantrips.length > 0 && preview.cantripLimit !== null ? `
          <div class="space-y-1.5">
            <div class="text-[11px] font-bold text-sky-300">保留戲法（上限 ${preview.cantripLimit} 個）</div>
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
              ${cantrips.map(c => {
                const on = pickedSet.has(c.id);
                return `
                  <button type="button" data-lvlup-toggle-skill="${escapeHtml(c.id)}" data-skill-group="cantrip" class="rounded-xl border px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-1 transition ${
                    on ? 'bg-sky-500/25 border-sky-400 text-white font-bold' : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-600'
                  }">
                    <span class="truncate"><i class="fa-solid ${escapeHtml(c.icon)} mr-1 text-sky-300"></i>${escapeHtml(c.name)}</span>
                    <span class="text-[9px] shrink-0">戲法</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${spellLevels.map(lvl => {
          const list = spells.filter(s => s.spellLevel === lvl);
          const isNewlyUnlockedTier = targetLevel === 5 && lvl === maxSpellLevel && lvl >= 2;
          const isArcaneTrickster = classId === 'rogue' && activeMember.subclassId === 'arcane_trickster';
          return `
            <div class="space-y-1.5">
              <div class="flex items-center gap-2 text-[11px] font-bold ${isNewlyUnlockedTier ? 'text-amber-300' : 'text-indigo-200'}">
                <span>${lvl} 環保留法術${isArcaneTrickster ? '（僅限惑控／幻術學派）' : ''}</span>
                ${isNewlyUnlockedTier ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-[9px] text-amber-200">🌟 Lv.5 全新解鎖！強烈推薦學習</span>' : ''}
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1">
                ${list.map(sp => {
                  const on = pickedSet.has(sp.id);
                  const schoolLabel = SPELL_SCHOOL_LABELS[sp.school || sp.spellSchool] || '';
                  return `
                    <button type="button" data-lvlup-toggle-skill="${escapeHtml(sp.id)}" data-skill-group="spell" title="${escapeHtml(sp.desc || '')}" class="rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                      on
                        ? 'bg-indigo-500/25 border-indigo-400 text-white font-bold'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-indigo-400/50'
                    }">
                      <div class="flex items-center justify-between gap-1">
                        <span class="truncate"><i class="fa-solid ${escapeHtml(sp.icon)} mr-1.5 text-amber-300"></i>${escapeHtml(sp.name)}</span>
                        <span class="text-[9px] px-1 rounded bg-slate-950/80 text-indigo-300 shrink-0">${schoolLabel ? `${schoolLabel}·` : ''}${lvl}環</span>
                      </div>
                      <div class="text-[10px] text-slate-400 mt-0.5 line-clamp-1">${escapeHtml(sp.durationText || '')}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </section>
    `;
  }

  contentEl.innerHTML = `
    <div class="flex flex-wrap gap-2" role="tablist" aria-label="隊伍升級成員切換">
      ${heroTabsHtml}
    </div>

    <div class="rounded-2xl border border-slate-700/80 bg-slate-950/85 p-4 space-y-3">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${activeMember.tokenBg} border flex items-center justify-center text-white text-xl shadow shrink-0">
            <i class="fa-solid ${activeMember.icon}"></i>
          </div>
          <div>
            <h3 class="text-base sm:text-lg font-black text-white">${escapeHtml(activeMember.name)}</h3>
            <div class="text-xs text-amber-300 font-bold">
              ${escapeHtml(activeMember.className.replace(/Lv\.\d+/, `Lv.${activeMember.level || 3} ➔ Lv.${targetLevel}`))}
            </div>
          </div>
        </div>
        <div class="flex flex-wrap gap-2 text-xs">
          <span class="px-2.5 py-1 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 font-bold">
            最大 HP：${activeMember.maxHp} ➔ <b>${preview.nextMaxHp}</b> (+${preview.hpGain})
          </span>
          <span class="px-2.5 py-1 rounded-xl bg-sky-950/60 border border-sky-500/40 text-sky-200 font-bold">
            AC：${activeMember.ac}${preview.nextAc !== activeMember.ac ? ` ➔ <b>${preview.nextAc}</b>` : ''}
          </span>
          <span class="px-2.5 py-1 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 font-bold">
            熟練加值：+${preview.nextProf}
          </span>
          ${preview.nextSpellDc ? `<span class="px-2.5 py-1 rounded-xl bg-indigo-950/60 border border-indigo-500/40 text-indigo-200 font-bold">法術 DC ${preview.nextSpellDc} · 命中 +${preview.nextSpellAtk}</span>` : ''}
          ${preview.spellSlots ? `<span class="px-2.5 py-1 rounded-xl bg-purple-950/60 border border-purple-500/40 text-purple-200 font-bold">法術位：${escapeHtml(formatSpellSlotsSummary(preview.spellSlots))}</span>` : ''}
        </div>
      </div>

      <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
        ${statsGridHtml}
      </div>
    </div>

    ${asiOrMilestoneHtml}
    ${spellAndSkillSectionHtml}

    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border ${validationError ? 'border-rose-500/50 bg-rose-950/20' : decision.confirmed ? 'border-emerald-500/50 bg-emerald-950/20' : 'border-slate-700 bg-slate-900/60'} px-4 py-3">
      <div class="text-xs ${validationError ? 'text-rose-300 font-bold' : decision.confirmed ? 'text-emerald-300 font-bold' : 'text-slate-300'}">
        ${validationError
          ? `⚠️ ${escapeHtml(validationError)}`
          : decision.confirmed
            ? `✅【${escapeHtml(activeMember.name)}】的 Lv.${targetLevel} 升級配置已鎖定確認（仍可隨時修改）。`
            : `請檢視並確認【${escapeHtml(activeMember.name)}】的 Lv.${targetLevel} 升級設定。`}
      </div>
      <button type="button" id="btn-confirm-hero-levelup" ${validationError ? 'disabled' : ''} class="px-4 py-2 rounded-xl font-black text-xs transition shadow disabled:opacity-40 disabled:cursor-not-allowed ${
        decision.confirmed
          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
      }">
        ${decision.confirmed ? '✅ 已確認（點擊切換下一位）' : `確認【${escapeHtml(activeMember.name.split(' · ')[0])}】升級`}
      </button>
    </div>
  `;

  const resolvedNextAct = nextActNumber || (campaignState.act + 1);
  const finishBtnLabel = isActTransition
    ? `確認升級並踏入第 ${resolvedNextAct} 幕`
    : `確認升級至 Lv.${targetLevel} 並繼續探索`;

  footerEl.innerHTML = `
    <div class="text-xs text-slate-300">
      ${allConfirmed
        ? `<span class="text-emerald-300 font-bold">✨ 全部 ${party.length} 名冒險者皆已完成升級配置！點擊右側按鈕立即套用升級${isActTransition ? `、完成幕間長休並進入第 ${resolvedNextAct} 幕` : '並返回地城平面圖'}。</span>`
        : `<span>尚有 <b class="text-amber-300">${party.length - confirmedCount}</b> 位英雄尚未確認升級配置。</span>`}
    </div>
    <div class="flex items-center gap-2">
      ${!isActTransition ? `<button type="button" id="btn-defer-levelup" class="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 text-xs font-bold transition">稍後再升</button>` : ''}
      <button type="button" id="btn-finalize-party-levelup" ${allConfirmed ? '' : 'disabled'} class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 font-black text-xs sm:text-sm shadow-lg transition active:scale-95">
        ${targetLevel === 5 ? '🌟 ' : '⬆️ '}${finishBtnLabel}
      </button>
    </div>
  `;

  /* 綁定互動事件 */
  contentEl.querySelectorAll('[data-lvlup-hero]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSfx('click');
      levelUpSession.activeHeroId = btn.dataset.lvlupHero;
      renderLevelUpModal();
    });
  });

  contentEl.querySelectorAll('[data-asi-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSfx('click');
      decision.asiMode = btn.dataset.asiMode;
      decision.confirmed = false;
      renderLevelUpModal();
    });
  });

  contentEl.querySelectorAll('[data-asi-stat1]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSfx('click');
      decision.asiStat1 = btn.dataset.asiStat1;
      if (decision.asiStat2 === decision.asiStat1) {
        decision.asiStat2 = ABILITIES.find(a => a.key !== decision.asiStat1 && preview.baseScores[a.key] < 20)?.key || '';
      }
      decision.confirmed = false;
      renderLevelUpModal();
    });
  });

  contentEl.querySelectorAll('[data-asi-stat2]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSfx('click');
      decision.asiStat2 = btn.dataset.asiStat2;
      decision.confirmed = false;
      renderLevelUpModal();
    });
  });

  contentEl.querySelectorAll('[data-lvlup-feat]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSfx('click');
      decision.featId = btn.dataset.lvlupFeat;
      decision.confirmed = false;
      renderLevelUpModal();
    });
  });

  contentEl.querySelectorAll('[data-lvlup-toggle-skill]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSfx('click');
      const skillId = btn.dataset.lvlupToggleSkill;
      const group = btn.dataset.skillGroup;
      const list = decision.selectedSkills;
      const idx = list.indexOf(skillId);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        if (group === 'cantrip' && preview.cantripLimit !== null) {
          const curCount = list.filter(id => cantrips.some(c => c.id === id)).length;
          if (curCount >= preview.cantripLimit) {
            showToast(`戲法已達上限（${preview.cantripLimit} 個），請先取消一個舊戲法。`);
            return;
          }
        }
        if (group === 'spell' && preview.spellLimit > 0) {
          const curCount = list.filter(id => spells.some(s => s.id === id)).length;
          if (curCount >= preview.spellLimit) {
            showToast(`出戰法術已達 Lv.${targetLevel} 上限（${preview.spellLimit} 個），請先取消一個舊法術再替換！`);
            return;
          }
        }
        if (group === 'maneuver') {
          const curCount = list.filter(id => maneuvers.some(m => m.id === id)).length;
          if (curCount >= 3) {
            showToast('戰鬥大師最多配置 3 項戰技，請先取消一項再替換。');
            return;
          }
        }
        if (group === 'invocation') {
          const limit = targetLevel >= 5 ? 3 : 2;
          const curCount = list.filter(id => invocations.some(i => i.id === id)).length;
          if (curCount >= limit) {
            showToast(`邪術師 Lv.${targetLevel} 最多選擇 ${limit} 項魔能祈喚，請先取消一項再替換。`);
            return;
          }
        }
        list.push(skillId);
      }
      decision.confirmed = false;
      renderLevelUpModal();
    });
  });

  contentEl.querySelector('#btn-confirm-hero-levelup')?.addEventListener('click', () => {
    const err = validateHeroDecision(activeMember, targetLevel, decision);
    if (err) {
      showToast(err);
      return;
    }
    playSfx('heal');
    decision.confirmed = true;
    const nextUnconfirmed = party.find(m => !decisions[m.id]?.confirmed);
    if (nextUnconfirmed) {
      levelUpSession.activeHeroId = nextUnconfirmed.id;
    }
    renderLevelUpModal();
  });

  footerEl.querySelector('#btn-defer-levelup')?.addEventListener('click', () => {
    playSfx('click');
    closeLevelUpModal();
  });

  footerEl.querySelector('#btn-finalize-party-levelup')?.addEventListener('click', () => {
    for (const member of party) {
      const err = validateHeroDecision(member, targetLevel, decisions[member.id]);
      if (err) {
        levelUpSession.activeHeroId = member.id;
        renderLevelUpModal();
        showToast(`${member.name}：${err}`);
        return;
      }
    }
    const cb = levelUpSession.onComplete;
    const summary = advancePartyLevelWithDecisions(party, targetLevel, decisions);
    closeLevelUpModal();
    if (cb) cb(summary);
  });
}
