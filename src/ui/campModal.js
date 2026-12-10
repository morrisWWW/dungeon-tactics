/** 隨時營地短休與整備頁面（無次數上限 · 生命骰回血 / 短休職業資源 / 整備施法與藥水）。 */
import {
  adjustAlertness,
  campaignState,
  castCampArmorOfAgathys,
  castCampFindFamiliar,
  castCampMageArmor,
  completeCampShortRest,
  ensureMemberHitDice,
  getAlertnessTier,
  getHeroCampSpellCapabilities,
  isHeroUnarmored,
  spendHeroHitDie,
  useCampPotion
} from '../core/campaignState.js';
import { getEffectiveMaxHp } from '../core/conditions.js';
import { getAvailableFamiliars } from '../data/companionsAndFamiliars.js';
import { CONSUMABLES } from '../data/items.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';
import { closeCampaignCampModal, openCampaignCampModal } from './modals.js';

let campSession = null;
let onCampUpdatedCallback = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function getShortRestRecoveryDescription(member) {
  const classId = member.classId || member.id;
  const level = member.level || 3;
  switch (classId) {
    case 'fighter':
      return member.subclassId === 'battle_master'
        ? '回氣、動作如潮、全部 4 顆戰技骰'
        : '回氣、動作如潮';
    case 'monk':
      return `全部真氣 (${member.maxResourcePool || level} 點)`;
    case 'warlock':
      return member.subclassId === 'archfey'
        ? '全部契約法術位、精類風采'
        : '全部契約法術位';
    case 'cleric':
      return '引導神力 (1 次)';
    case 'paladin':
      return '引導神力 (1 次)';
    case 'druid':
      return member.subclassId === 'land'
        ? `荒野形態 (2 次)${!member.naturalRecoveryUsed ? ` ＋ 自然恢復 (≤${Math.ceil(level / 2)} 環階)` : '（本幕自然恢復已用）'}`
        : '荒野形態 (2 次)';
    case 'wizard':
      return !member.arcaneRecoveryUsed
        ? `奧術回想（本幕 1 次，可自選恢復 ≤${Math.ceil(level / 2)} 環階法術位）`
        : '本幕奧術回想已使用';
    case 'bard':
      return level >= 5
        ? `法術泉源：全部激勵骰 (${member.maxResourcePool || 3} 顆)`
        : 'Lv.3–4 激勵骰需長休恢復（Lv.5 解鎖短休恢復）';
    default:
      return '僅生命骰回血（無額外短休職業資源）';
  }
}

function canUseSlotRecovery(member) {
  const classId = member.classId || member.id;
  if (!member.spellSlots || !member.maxSpellSlots) return false;
  if (classId === 'wizard' && !member.arcaneRecoveryUsed) return true;
  if (classId === 'druid' && member.subclassId === 'land' && !member.naturalRecoveryUsed) return true;
  return false;
}

function getSelectedRecoverySlots(heroId) {
  campSession.recoverySlots[heroId] ||= [];
  return campSession.recoverySlots[heroId];
}

function getSelectedRecoveryBudgetUsed(heroId) {
  return getSelectedRecoverySlots(heroId).reduce((sum, lvl) => sum + lvl, 0);
}

function pushCampLog(text, tone = 'text-slate-200') {
  campSession.logs.unshift({ text, tone });
  if (campSession.logs.length > 25) campSession.logs.pop();
}

export function openCampShortRestModal(onUpdated) {
  onCampUpdatedCallback = typeof onUpdated === 'function' ? onUpdated : null;
  campSession = {
    spentHitDice: {},
    songOfRestUsed: new Set(),
    recoverySlots: {},
    familiarChoice: {},
    mageArmorTarget: {},
    logs: []
  };
  campaignState.party.forEach(member => {
    ensureMemberHitDice(member);
    campSession.spentHitDice[member.id] = 0;
    campSession.recoverySlots[member.id] = [];
  });
  renderCampModal();
  openCampaignCampModal();
}

export function finishCampShortRest() {
  if (!campSession) {
    closeCampaignCampModal();
    return;
  }
  const summaries = completeCampShortRest(campSession.spentHitDice, campSession.recoverySlots);
  const totalDiceSpent = Object.values(campSession.spentHitDice).reduce((s, n) => s + n, 0);
  let alertNote = '';
  if (totalDiceSpent > 0) {
    const alertRes = adjustAlertness(1);
    alertNote = `（👁️ 地城警戒度 +1 ➔ ${alertRes.after}/6 ${alertRes.tier.shortLabel}）`;
  }
  campSession = null;
  closeCampaignCampModal();
  if (onCampUpdatedCallback) onCampUpdatedCallback();
  if (summaries.length > 0) {
    playSfx('heal');
    showToast(`⛺ 短休結束！${summaries.join('；')}${alertNote}`);
  } else if (totalDiceSpent > 0) {
    playSfx('heal');
    showToast(`⛺ 短休結束（共花費 ${totalDiceSpent} 顆生命骰）${alertNote}。`);
  } else {
    showToast('⛺ 已離開安全室整備。');
  }
}

export function renderCampModal() {
  const container = document.getElementById('campaign-camp-content');
  if (!container || !campSession) return;

  const hasAliveBard = campaignState.party.some(m => (m.classId || m.id) === 'bard' && m.hp > 0);
  const potionHealStock = campaignState.consumables?.potion_heal || 0;
  const potionGreaterStock = campaignState.consumables?.potion_greater || 0;
  const potionSuperiorStock = campaignState.consumables?.potion_superior || 0;
  const unarmoredHeroes = campaignState.party.filter(isHeroUnarmored);

  const heroCardsHtml = campaignState.party.map(member => {
    const hitDice = ensureMemberHitDice(member);
    const effectiveMaxHp = getEffectiveMaxHp(member);
    const hpPercent = Math.max(0, Math.min(100, Math.round((member.hp / effectiveMaxHp) * 100)));
    const hpColor = hpPercent <= 25 ? 'bg-rose-400' : hpPercent <= 55 ? 'bg-amber-400' : 'bg-emerald-400';
    const conMod = member.stats?.con || 0;
    const conLabel = conMod >= 0 ? `+${conMod}` : `${conMod}`;
    const spentCount = campSession.spentHitDice[member.id] || 0;
    const classId = member.classId || member.id;
    const recoveryLabel = getShortRestRecoveryDescription(member);

    const slotsHtml = member.spellSlots
      ? Object.entries(member.spellSlots)
        .filter(([lvl, cur]) => (member.maxSpellSlots?.[lvl] || cur) > 0)
        .map(([lvl, cur]) => `<span class="px-1.5 py-0.5 rounded bg-indigo-950/70 border border-indigo-400/35 text-indigo-200">${lvl}環 ${cur}/${member.maxSpellSlots?.[lvl] ?? cur}</span>`)
        .join('')
      : '';
    const resourceHtml = member.resourcePool
      ? `<span class="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-400/35 text-amber-200">${escapeHtml(member.resourcePool.name)} ${member.resourcePool.current}/${member.maxResourcePool}</span>`
      : '';
    const cdHtml = classId === 'paladin'
      ? `<span class="px-1.5 py-0.5 rounded bg-yellow-950/70 border border-yellow-400/35 text-yellow-200">引導神力 ${member.channelDivinityRemaining ?? 1}/1</span>`
      : '';
    const buffChips = [];
    if (member.campBuffs?.mageArmor) {
      const maAc = Math.max(member.ac, 13 + (member.stats?.dex || 0));
      buffChips.push(`<span class="px-1.5 py-0.5 rounded bg-sky-950/70 border border-sky-400/40 text-sky-200">🛡️ 法師護甲 (AC ${maAc})</span>`);
    }
    if (member.campBuffs?.armorOfAgathys) {
      buffChips.push(`<span class="px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-400/40 text-cyan-200">❄️ 艾嘉西斯之鎧 (${member.campBuffs.armorOfAgathys.amount} 暫時HP/${member.campBuffs.armorOfAgathys.amount}反傷)</span>`);
    }
    if (member.campFamiliarId) {
      const cap = getHeroCampSpellCapabilities(member);
      const fam = getAvailableFamiliars(cap.isChainWarlock).find(f => f.id === member.campFamiliarId);
      buffChips.push(`<span class="px-1.5 py-0.5 rounded bg-purple-950/70 border border-purple-400/40 text-purple-200">🦉 魔寵：${escapeHtml(fam?.name?.split(' ')[0] || member.campFamiliarId)}</span>`);
    }

    /* 法師奧術回想 / 大地德魯伊自然恢復 選位器 */
    let slotRecoveryHtml = '';
    if (canUseSlotRecovery(member)) {
      const budgetMax = Math.ceil((member.level || 3) / 2);
      const selectedList = getSelectedRecoverySlots(member.id);
      const budgetUsed = getSelectedRecoveryBudgetUsed(member.id);
      const featureName = classId === 'druid' ? '自然恢復' : '奧術回想';
      const missingLevels = [1, 2, 3].filter(lvl => (member.spellSlots?.[lvl] || 0) < (member.maxSpellSlots?.[lvl] || 0));
      if (spentCount <= 0) {
        slotRecoveryHtml = `
          <div class="mt-2 rounded-lg border border-indigo-400/25 bg-indigo-950/20 px-2.5 py-1.5 text-[10px] text-indigo-200">
            ✨ <b>${featureName}</b>（本幕可用 · 上限 ${budgetMax} 環階）：請先花費至少 1 顆生命骰以選擇要恢復的已消耗法術位。
          </div>
        `;
      } else if (missingLevels.length === 0) {
        slotRecoveryHtml = `
          <div class="mt-2 rounded-lg border border-slate-700 bg-slate-900/50 px-2.5 py-1.5 text-[10px] text-slate-400">
            ✨ <b>${featureName}</b>：目前所有法術位皆為全滿，本次不會消耗使用次數。
          </div>
        `;
      } else {
        const levelControls = [1, 2, 3].map(lvl => {
          const maxS = member.maxSpellSlots?.[lvl] || 0;
          const curS = member.spellSlots?.[lvl] || 0;
          const missing = Math.max(0, maxS - curS);
          if (missing === 0) return '';
          const pickedForLevel = selectedList.filter(v => v === lvl).length;
          const canAdd = pickedForLevel < missing && (budgetUsed + lvl) <= budgetMax;
          return `
            <div class="flex items-center justify-between gap-2 text-[10px] bg-slate-900/80 rounded px-2 py-1 border border-slate-700/70">
              <span class="text-indigo-200">${lvl} 環位（缺 ${missing} · 已選恢復 <b>${pickedForLevel}</b>）</span>
              <div class="flex items-center gap-1">
                <button type="button" data-camp-rec-minus="${escapeHtml(member.id)}" data-rec-level="${lvl}" ${pickedForLevel <= 0 ? 'disabled' : ''} class="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-white font-bold">−</button>
                <button type="button" data-camp-rec-plus="${escapeHtml(member.id)}" data-rec-level="${lvl}" ${!canAdd ? 'disabled' : ''} class="w-5 h-5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-35 text-white font-bold">＋</button>
              </div>
            </div>
          `;
        }).filter(Boolean).join('');
        slotRecoveryHtml = `
          <div class="mt-2 rounded-lg border border-indigo-400/40 bg-indigo-950/30 p-2 space-y-1.5">
            <div class="flex items-center justify-between text-[10px] font-bold text-indigo-200">
              <span>✨ ${featureName}（結束短休時恢復）</span>
              <span>已分配環階：${budgetUsed} / ${budgetMax}</span>
            </div>
            <div class="space-y-1">${levelControls}</div>
          </div>
        `;
      }
    }

    /* 整備法術操作區（法師護甲 / 艾嘉西斯之鎧 / 尋獲魔寵） */
    const cap = getHeroCampSpellCapabilities(member);
    const prepActions = [];
    if (cap.canMageArmor) {
      const validTargets = cap.freeMageArmorSelf && !member.selectedSkills?.includes('mage_armor')
        ? (isHeroUnarmored(member) ? [member] : [])
        : unarmoredHeroes;
      if (validTargets.length > 0) {
        const defaultTarget = campSession.mageArmorTarget[member.id] || validTargets[0].id;
        campSession.mageArmorTarget[member.id] = validTargets.some(t => t.id === defaultTarget) ? defaultTarget : validTargets[0].id;
        prepActions.push(`
          <div class="flex flex-wrap items-center gap-1.5">
            <select data-camp-ma-target="${escapeHtml(member.id)}" class="rounded-lg border border-sky-500/40 bg-slate-900 px-2 py-1 text-[10px] text-white">
              ${validTargets.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === campSession.mageArmorTarget[member.id] ? 'selected' : ''}>${escapeHtml(t.name.split(' · ')[0])}${t.campBuffs?.mageArmor ? ' (已有)' : ''}</option>`).join('')}
            </select>
            <button type="button" data-camp-cast-ma="${escapeHtml(member.id)}" class="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-[10px] font-bold transition">
              🛡️ 施放法師護甲${cap.freeMageArmorSelf && !member.selectedSkills?.includes('mage_armor') ? ' (暗影免費)' : ' (1環)'}
            </button>
          </div>
        `);
      }
    }
    if (cap.canArmorOfAgathys) {
      const availSlotLvl = Object.keys(member.spellSlots || {}).map(Number).filter(l => (member.spellSlots[l] || 0) > 0).sort((a, b) => a - b)[0] || 1;
      prepActions.push(`
        <button type="button" data-camp-cast-agathys="${escapeHtml(member.id)}" class="px-2.5 py-1 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-[10px] font-bold transition">
          ❄️ 施放艾嘉西斯之鎧 (${availSlotLvl}環 → +${availSlotLvl * 5} 暫時HP/反傷)
        </button>
      `);
    }
    if (cap.canFindFamiliar) {
      const famOptions = getAvailableFamiliars(cap.isChainWarlock);
      const selectedFam = campSession.familiarChoice[member.id] || member.campFamiliarId || famOptions[0]?.id;
      campSession.familiarChoice[member.id] = selectedFam;
      prepActions.push(`
        <div class="flex flex-wrap items-center gap-1.5">
          <select data-camp-fam-select="${escapeHtml(member.id)}" class="rounded-lg border border-purple-500/40 bg-slate-900 px-2 py-1 text-[10px] text-white">
            ${famOptions.map(f => `<option value="${escapeHtml(f.id)}" ${f.id === selectedFam ? 'selected' : ''}>${escapeHtml(f.name)}${f.isChainFamiliar ? ' [進階]' : ''}${f.flyby ? ' · 飛掠' : ''}</option>`).join('')}
          </select>
          <button type="button" data-camp-cast-familiar="${escapeHtml(member.id)}" class="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-[10px] font-bold transition">
            🦉 ${member.campFamiliarId ? '更換／復活魔寵' : '召喚魔寵'}${cap.isChainWarlock ? ' (鎖鏈免費)' : ' (1環)'}
          </button>
        </div>
      `);
    }

    return `
      <article class="rounded-xl border ${spentCount > 0 ? 'border-emerald-400/55 bg-emerald-950/15' : 'border-slate-700 bg-slate-950/80'} p-3 flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-9 h-9 rounded-lg bg-gradient-to-br ${member.tokenBg} border flex items-center justify-center text-white shrink-0">
              <i class="fa-solid ${member.icon}"></i>
            </div>
            <div class="min-w-0">
              <div class="truncate text-xs font-black text-white">${escapeHtml(member.name)}</div>
              <div class="truncate text-[10px] text-slate-400">${escapeHtml(member.className)}</div>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-xs font-black text-white">HP ${member.hp}/${effectiveMaxHp}${member.tempHp ? ` <span class="text-cyan-300">(+${member.tempHp})</span>` : ''}</div>
            <div class="text-[10px] font-bold text-orange-300">🎲 生命骰 ${hitDice.current}/${hitDice.max} (d${hitDice.sides})</div>
          </div>
        </div>

        <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div class="${hpColor} h-full transition-all" style="width:${hpPercent}%"></div>
        </div>

        <div class="flex flex-wrap gap-1 text-[10px]">
          ${slotsHtml}
          ${resourceHtml}
          ${cdHtml}
          ${buffChips.join('')}
        </div>

        <div class="flex flex-wrap items-center gap-1.5 pt-1">
          <button type="button" data-camp-hitdie="${escapeHtml(member.id)}" ${hitDice.current <= 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[11px] font-black transition shadow">
            🎲 花費 1 顆生命骰 (1d${hitDice.sides}${conLabel})
          </button>
          ${potionHealStock > 0 ? `
            <button type="button" data-camp-potion="${escapeHtml(member.id)}" data-potion-id="potion_heal" ${member.hp >= effectiveMaxHp ? 'disabled' : ''} class="px-2 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-900/60 disabled:opacity-35 text-emerald-200 text-[10px] font-bold transition">
              🧪 治療藥水 ×${potionHealStock}
            </button>
          ` : ''}
          ${potionGreaterStock > 0 ? `
            <button type="button" data-camp-potion="${escapeHtml(member.id)}" data-potion-id="potion_greater" ${member.hp >= effectiveMaxHp ? 'disabled' : ''} class="px-2 py-1.5 rounded-lg border border-teal-400/40 bg-teal-950/40 hover:bg-teal-900/60 disabled:opacity-35 text-teal-200 text-[10px] font-bold transition">
              🧪 高等藥水 ×${potionGreaterStock}
            </button>
          ` : ''}
          ${potionSuperiorStock > 0 ? `
            <button type="button" data-camp-potion="${escapeHtml(member.id)}" data-potion-id="potion_superior" ${member.hp >= effectiveMaxHp ? 'disabled' : ''} class="px-2 py-1.5 rounded-lg border border-sky-400/40 bg-sky-950/40 hover:bg-sky-900/60 disabled:opacity-35 text-sky-200 text-[10px] font-bold transition">
              🧪 超強藥水 ×${potionSuperiorStock}
            </button>
          ` : ''}
        </div>

        <div class="text-[10px] px-2 py-1.5 rounded-lg border ${spentCount > 0 ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' : 'border-slate-800 bg-slate-900/60 text-slate-400'}">
          ${spentCount > 0
            ? `✅ 本次已花費 <b>${spentCount}</b> 顆生命骰 ➔ 結束短休將恢復：<b>${escapeHtml(recoveryLabel)}</b>`
            : `⏳ 消耗至少 1 顆生命骰即可於結束短休時恢復：${escapeHtml(recoveryLabel)}`}
        </div>

        ${slotRecoveryHtml}

        ${prepActions.length > 0 ? `
          <div class="pt-1.5 border-t border-slate-800/80 space-y-1.5">
            <div class="text-[10px] font-bold text-sky-300">✨ 營地整備施法（帶入下場戰鬥）：</div>
            <div class="flex flex-wrap gap-1.5">${prepActions.join('')}</div>
          </div>
        ` : ''}
      </article>
    `;
  }).join('');

  const totalSpent = Object.values(campSession.spentHitDice).reduce((s, n) => s + n, 0);
  const alertTier = getAlertnessTier();

  container.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-400/30 bg-orange-950/20 px-3 py-2 text-[11px]">
      <div class="text-orange-200 space-y-0.5">
        <div>
          ${hasAliveBard
            ? '🎵 隊伍中有吟遊詩人：每位英雄本次短休首次花費生命骰時，自動觸發<b>《休憩之歌》額外恢復 +1d6 HP</b>！'
            : '🔥 安全室營火休整：點擊「花費 1 顆生命骰」逐顆擲骰回血（即使滿血也可花費 1 顆以重置短休資源）。'}
        </div>
        <div class="text-amber-300/90 text-[10px]">
          👁️ <b>警戒提醒</b>：本次若有花費生命骰進行短休，結束時將使地城警戒度 <b>+1</b>（目前 <b>${alertTier.value}/6 ${alertTier.shortLabel}</b>）；僅喝藥水或整備施法不增加警戒度。
        </div>
      </div>
      <div class="text-slate-300 shrink-0">
        藥水存量：治療 ×<b>${potionHealStock}</b> · 高等 ×<b>${potionGreaterStock}</b>${potionSuperiorStock > 0 ? ` · 超強 ×<b>${potionSuperiorStock}</b>` : ''}
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      ${heroCardsHtml}
    </div>

    ${campSession.logs.length > 0 ? `
      <div class="rounded-xl border border-slate-800 bg-slate-950/90 p-3">
        <div class="text-[10px] font-bold text-amber-300 mb-1.5">📜 營地休整與擲骰紀錄</div>
        <div class="max-h-28 overflow-y-auto space-y-1 text-[11px]">
          ${campSession.logs.map(entry => `<div class="${entry.tone}">${escapeHtml(entry.text)}</div>`).join('')}
        </div>
      </div>
    ` : ''}

    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
      <span class="text-xs text-slate-400">
        本次已消耗生命骰：<b>${totalSpent}</b> 顆（幕間長休時將恢復各角色生命骰上限的一半，最少 1 顆）
      </span>
      <button type="button" id="btn-camp-finish" class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg transition active:scale-95">
        ✅ 結束短休${totalSpent > 0 ? '並套用恢復（警戒 +1）' : '並返回地城'}
      </button>
    </div>
  `;

  /* 綁定事件 */
  container.querySelectorAll('[data-camp-hitdie]').forEach(btn => {
    btn.addEventListener('click', () => {
      const heroId = btn.dataset.campHitdie;
      const songEligible = !campSession.songOfRestUsed.has(heroId);
      const res = spendHeroHitDie(heroId, { songOfRestEligible: songEligible });
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      campSession.spentHitDice[heroId] = (campSession.spentHitDice[heroId] || 0) + 1;
      if (res.songBonus > 0) campSession.songOfRestUsed.add(heroId);
      playSfx('heal');
      const conStr = res.conMod >= 0 ? `+${res.conMod}` : `${res.conMod}`;
      const songStr = res.songBonus > 0 ? ` + 休憩之歌 1d6(${res.songBonus})` : '';
      const healSummary = res.wasFullHp
        ? `已滿血，完成短休調息（剩餘生命骰 ${res.remainingDice}/${res.maxDice}）`
        : `恢復 ${res.actualRestored} HP（剩餘生命骰 ${res.remainingDice}/${res.maxDice}）`;
      pushCampLog(
        `🎲【${res.heroName}】花費 1 顆生命骰：1d${res.sides}(${res.dieRoll})${conStr}${songStr} = ${res.totalHeal} ➔ ${healSummary}`,
        'text-emerald-300'
      );
      renderCampModal();
      if (onCampUpdatedCallback) onCampUpdatedCallback();
    });
  });

  container.querySelectorAll('[data-camp-potion]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = useCampPotion(btn.dataset.campPotion, btn.dataset.potionId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      playSfx('heal');
      pushCampLog(`🧪 ${res.message}`, 'text-teal-300');
      renderCampModal();
      if (onCampUpdatedCallback) onCampUpdatedCallback();
    });
  });

  container.querySelectorAll('[data-camp-rec-plus]').forEach(btn => {
    btn.addEventListener('click', () => {
      const heroId = btn.dataset.campRecPlus;
      const lvl = Number(btn.dataset.recLevel);
      const list = getSelectedRecoverySlots(heroId);
      list.push(lvl);
      playSfx('click');
      renderCampModal();
    });
  });

  container.querySelectorAll('[data-camp-rec-minus]').forEach(btn => {
    btn.addEventListener('click', () => {
      const heroId = btn.dataset.campRecMinus;
      const lvl = Number(btn.dataset.recLevel);
      const list = getSelectedRecoverySlots(heroId);
      const idx = list.indexOf(lvl);
      if (idx >= 0) list.splice(idx, 1);
      playSfx('click');
      renderCampModal();
    });
  });

  container.querySelectorAll('[data-camp-ma-target]').forEach(select => {
    select.addEventListener('change', () => {
      campSession.mageArmorTarget[select.dataset.campMaTarget] = select.value;
    });
  });

  container.querySelectorAll('[data-camp-cast-ma]').forEach(btn => {
    btn.addEventListener('click', () => {
      const casterId = btn.dataset.campCastMa;
      const targetId = campSession.mageArmorTarget[casterId] || casterId;
      const res = castCampMageArmor(casterId, targetId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      playSfx('heal');
      pushCampLog(`🛡️ ${res.message}`, 'text-sky-300');
      renderCampModal();
      if (onCampUpdatedCallback) onCampUpdatedCallback();
    });
  });

  container.querySelectorAll('[data-camp-cast-agathys]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = castCampArmorOfAgathys(btn.dataset.campCastAgathys);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      playSfx('heal');
      pushCampLog(`❄️ ${res.message}`, 'text-cyan-300');
      renderCampModal();
      if (onCampUpdatedCallback) onCampUpdatedCallback();
    });
  });

  container.querySelectorAll('[data-camp-fam-select]').forEach(select => {
    select.addEventListener('change', () => {
      campSession.familiarChoice[select.dataset.campFamSelect] = select.value;
    });
  });

  container.querySelectorAll('[data-camp-cast-familiar]').forEach(btn => {
    btn.addEventListener('click', () => {
      const casterId = btn.dataset.campCastFamiliar;
      const famId = campSession.familiarChoice[casterId];
      const res = castCampFindFamiliar(casterId, famId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      playSfx('heal');
      pushCampLog(`🦉 ${res.message}`, 'text-purple-300');
      renderCampModal();
      if (onCampUpdatedCallback) onCampUpdatedCallback();
    });
  });

  container.querySelector('#btn-camp-finish')?.addEventListener('click', finishCampShortRest);
  const closeX = document.getElementById('btn-camp-close-x');
  if (closeX) closeX.onclick = finishCampShortRest;
}
