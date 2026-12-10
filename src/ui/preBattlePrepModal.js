/**
 * 進入戰鬥關卡前的「戰前準備階段（Pre-Battle Preparation Phase）」
 * 讓玩家在踏入戰場前先行施放《法師護甲》《尋獲魔寵》《艾嘉西斯之鎧》《大步奔行》《援助術》《防護毒素》等長效整備法術，或飲用治療藥水。
 */
import {
  campaignState,
  castCampAid,
  castCampArmorOfAgathys,
  castCampFindFamiliar,
  castCampLongstrider,
  castCampMageArmor,
  castCampProtectionFromPoison,
  getHeroCampSpellCapabilities,
  isHeroUnarmored,
  useCampPotion
} from '../core/campaignState.js';
import { getEffectiveMaxHp } from '../core/conditions.js';
import { getAvailableFamiliars } from '../data/companionsAndFamiliars.js';
import { CONSUMABLES } from '../data/items.js';
import { playSfx } from './audio.js';
import { showToast } from './hudView.js';
import { buildLayeredPortraitImgHtml } from './pixelPortraits.js';

let prepSession = null;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function pushPrepLog(text, tone = 'text-amber-200') {
  if (!prepSession) return;
  prepSession.logs.unshift({ text, tone });
  if (prepSession.logs.length > 15) prepSession.logs.pop();
}

export function isPreBattlePrepOpen() {
  const modal = document.getElementById('pre-battle-prep-modal');
  return Boolean(modal && !modal.classList.contains('hidden'));
}

export function closePreBattlePrepModal({ notifyCancel = false } = {}) {
  const modal = document.getElementById('pre-battle-prep-modal');
  modal?.classList.add('hidden');
  const onCancel = prepSession?.onCancel;
  prepSession = null;
  if (notifyCancel && typeof onCancel === 'function') {
    onCancel();
  }
}

export function openPreBattlePrepModal(room, onStartBattle, onCancel) {
  const modal = document.getElementById('pre-battle-prep-modal');
  if (!modal) {
    if (typeof onStartBattle === 'function') onStartBattle();
    return;
  }
  prepSession = {
    room,
    onStartBattle,
    onCancel,
    mageArmorTarget: {},
    familiarChoice: {},
    longstriderTarget: {},
    poisonProtTarget: {},
    logs: []
  };
  renderPreBattlePrepModal();
  modal.classList.remove('hidden');
  playSfx('click');
}

function renderPreBattlePrepModal() {
  const titleEl = document.getElementById('pre-battle-prep-title');
  const badgeEl = document.getElementById('pre-battle-prep-badge');
  const bodyEl = document.getElementById('pre-battle-prep-content');
  if (!bodyEl || !prepSession) return;

  const { room } = prepSession;
  const isBoss = room?.type === 'boss';
  const isElite = room?.type === 'elite';
  if (badgeEl) {
    badgeEl.textContent = isBoss
      ? 'PRE-BATTLE PREP · 幕間頭目戰'
      : isElite
        ? 'PRE-BATTLE PREP · 菁英遭遇戰'
        : 'PRE-BATTLE PREP · 戰前準備階段';
    badgeEl.className = `font-mono-retro text-[10px] font-black tracking-wider ${
      isBoss ? 'text-rose-300' : isElite ? 'text-amber-300' : 'text-sky-300'
    }`;
  }
  if (titleEl) {
    const roomName = isBoss
      ? (campaignState.actBoss?.bossLabel || room?.name || '頭目大廳')
      : (room?.name || '前方關卡');
    titleEl.textContent = `⚔️ 戰前準備：進入【${roomName}】前`;
  }

  const unarmoredHeroes = campaignState.party.filter(m => m.hp > 0 && isHeroUnarmored(m));
  const livingHeroes = campaignState.party.filter(m => m.hp > 0);
  const potionHealStock = campaignState.consumables?.potion_heal || 0;
  const potionGreaterStock = campaignState.consumables?.potion_greater || 0;
  const potionSuperiorStock = campaignState.consumables?.potion_superior || 0;

  let anyPrepSpellAvailable = false;

  const cardsHtml = campaignState.party.map(member => {
    const effectiveMaxHp = getEffectiveMaxHp(member) + (member.campBuffs?.aid || 0);
    const hpPct = Math.max(0, Math.min(100, Math.round((member.hp / Math.max(1, effectiveMaxHp)) * 100)));
    const hpColor = hpPct <= 25 ? 'bg-rose-500' : hpPct <= 55 ? 'bg-amber-400' : 'bg-emerald-500';
    const cap = getHeroCampSpellCapabilities(member);
    const displayAc = member.campBuffs?.mageArmor
      ? Math.max(member.ac, 13 + (member.stats?.dex || 0))
      : member.ac;

    const slotsHtml = member.spellSlots
      ? Object.entries(member.spellSlots)
        .filter(([lvl, cur]) => (member.maxSpellSlots?.[lvl] || cur) > 0)
        .map(([lvl, cur]) => `<span class="px-1.5 py-0.5 bg-indigo-950 border border-indigo-400/50 text-indigo-200 font-mono-retro text-[10px] font-bold">${lvl}環 ${cur}/${member.maxSpellSlots?.[lvl] ?? cur}</span>`)
        .join('')
      : '';

    const activeBuffs = [];
    if (member.campBuffs?.mageArmor) {
      activeBuffs.push(`<span class="px-1.5 py-0.5 bg-sky-950 border border-sky-400/60 text-sky-200 text-[10px] font-bold">🛡️ 法師護甲 (AC ${displayAc})</span>`);
    }
    if (member.campBuffs?.armorOfAgathys) {
      activeBuffs.push(`<span class="px-1.5 py-0.5 bg-cyan-950 border border-cyan-400/60 text-cyan-200 text-[10px] font-bold">❄️ 艾嘉西斯 (+${member.campBuffs.armorOfAgathys.amount}暫時HP)</span>`);
    }
    if (member.campFamiliarId) {
      const fam = getAvailableFamiliars(cap.isChainWarlock).find(f => f.id === member.campFamiliarId);
      activeBuffs.push(`<span class="px-1.5 py-0.5 bg-purple-950 border border-purple-400/60 text-purple-200 text-[10px] font-bold">🦉 魔寵：${escapeHtml(fam?.name?.split(' ')[0] || member.campFamiliarId)}</span>`);
    }
    if (member.campBuffs?.longstrider) {
      activeBuffs.push(`<span class="px-1.5 py-0.5 bg-emerald-950 border border-emerald-400/60 text-emerald-200 text-[10px] font-bold">💨 大步奔行 (+2格)</span>`);
    }
    if (member.campBuffs?.aid > 0) {
      activeBuffs.push(`<span class="px-1.5 py-0.5 bg-rose-950 border border-rose-400/60 text-rose-200 text-[10px] font-bold">❤️ 援助術 (+${member.campBuffs.aid}HP)</span>`);
    }
    if (member.campBuffs?.protectionFromPoison) {
      activeBuffs.push(`<span class="px-1.5 py-0.5 bg-lime-950 border border-lime-400/60 text-lime-200 text-[10px] font-bold">🧪 防護毒素</span>`);
    }

    const actions = [];
    if (member.hp > 0) {
      // 1. 法師護甲
      if (cap.canMageArmor) {
        const validTargets = cap.freeMageArmorSelf && !member.selectedSkills?.includes('mage_armor')
          ? (isHeroUnarmored(member) ? [member] : [])
          : unarmoredHeroes;
        if (validTargets.length > 0) {
          anyPrepSpellAvailable = true;
          const prev = prepSession.mageArmorTarget[member.id];
          prepSession.mageArmorTarget[member.id] = validTargets.some(t => t.id === prev) ? prev : validTargets[0].id;
          actions.push(`
            <div class="flex flex-wrap items-center gap-1.5">
              <select data-prep-ma-target="${escapeHtml(member.id)}" class="prep-retro-select !w-auto !py-1 !px-2 !text-[11px]">
                ${validTargets.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === prepSession.mageArmorTarget[member.id] ? 'selected' : ''}>${escapeHtml(t.name.split(' · ')[0])}${t.campBuffs?.mageArmor ? ' (已有)' : ''}</option>`).join('')}
              </select>
              <button type="button" data-prep-cast-ma="${escapeHtml(member.id)}" class="retro-btn-sm !py-1 !px-2.5 text-[11px] bg-sky-900/90 border-sky-400/70 text-sky-100">
                🛡️ 施放法師護甲${cap.freeMageArmorSelf && !member.selectedSkills?.includes('mage_armor') ? ' (暗影免費)' : ' (1環)'}
              </button>
            </div>
          `);
        }
      }

      // 2. 尋獲魔寵
      if (cap.canFindFamiliar) {
        anyPrepSpellAvailable = true;
        const famOptions = getAvailableFamiliars(cap.isChainWarlock);
        const selectedFam = prepSession.familiarChoice[member.id] || member.campFamiliarId || famOptions[0]?.id;
        prepSession.familiarChoice[member.id] = selectedFam;
        actions.push(`
          <div class="flex flex-wrap items-center gap-1.5">
            <select data-prep-fam-choice="${escapeHtml(member.id)}" class="prep-retro-select !w-auto !py-1 !px-2 !text-[11px]">
              ${famOptions.map(f => `<option value="${escapeHtml(f.id)}" ${f.id === selectedFam ? 'selected' : ''}>${escapeHtml(f.name)}</option>`).join('')}
            </select>
            <button type="button" data-prep-cast-fam="${escapeHtml(member.id)}" class="retro-btn-sm !py-1 !px-2.5 text-[11px] bg-purple-900/90 border-purple-400/70 text-purple-100">
              🦉 ${member.campFamiliarId ? '更換魔寵' : '召喚魔寵'}${cap.isChainWarlock ? ' (鎖鏈免費)' : ' (1環)'}
            </button>
          </div>
        `);
      }

      // 3. 艾嘉西斯之鎧
      if (cap.canArmorOfAgathys) {
        anyPrepSpellAvailable = true;
        const availLvl = Object.keys(member.spellSlots || {}).map(Number).filter(l => (member.spellSlots[l] || 0) > 0).sort((a, b) => a - b)[0] || 1;
        actions.push(`
          <button type="button" data-prep-cast-agathys="${escapeHtml(member.id)}" class="retro-btn-sm !py-1 !px-2.5 text-[11px] bg-cyan-900/90 border-cyan-400/70 text-cyan-100">
            ❄️ 艾嘉西斯之鎧 (${availLvl}環 → +${availLvl * 5}暫時HP/反傷)
          </button>
        `);
      }

      // 4. 大步奔行
      if (cap.canLongstrider && livingHeroes.length > 0) {
        anyPrepSpellAvailable = true;
        const prev = prepSession.longstriderTarget[member.id];
        prepSession.longstriderTarget[member.id] = livingHeroes.some(t => t.id === prev) ? prev : member.id;
        actions.push(`
          <div class="flex flex-wrap items-center gap-1.5">
            <select data-prep-ls-target="${escapeHtml(member.id)}" class="prep-retro-select !w-auto !py-1 !px-2 !text-[11px]">
              ${livingHeroes.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === prepSession.longstriderTarget[member.id] ? 'selected' : ''}>${escapeHtml(t.name.split(' · ')[0])}${t.campBuffs?.longstrider ? ' (已有)' : ''}</option>`).join('')}
            </select>
            <button type="button" data-prep-cast-ls="${escapeHtml(member.id)}" class="retro-btn-sm !py-1 !px-2.5 text-[11px] bg-emerald-900/90 border-emerald-400/70 text-emerald-100">
              💨 大步奔行 (1環 · +2格速)
            </button>
          </div>
        `);
      }

      // 5. 援助術
      if (cap.canAid) {
        anyPrepSpellAvailable = true;
        const availLvl = Object.keys(member.spellSlots || {}).map(Number).filter(l => l >= 2 && (member.spellSlots[l] || 0) > 0).sort((a, b) => a - b)[0] || 2;
        actions.push(`
          <button type="button" data-prep-cast-aid="${escapeHtml(member.id)}" class="retro-btn-sm !py-1 !px-2.5 text-[11px] bg-rose-900/90 border-rose-400/70 text-rose-100">
            ❤️ 施放援助術 (${availLvl}環 · 最多3名隊友 +${5 * Math.max(1, availLvl - 1)}HP)
          </button>
        `);
      }

      // 6. 防護毒素
      if (cap.canProtectionFromPoison && livingHeroes.length > 0) {
        anyPrepSpellAvailable = true;
        const prev = prepSession.poisonProtTarget[member.id];
        prepSession.poisonProtTarget[member.id] = livingHeroes.some(t => t.id === prev) ? prev : member.id;
        actions.push(`
          <div class="flex flex-wrap items-center gap-1.5">
            <select data-prep-pp-target="${escapeHtml(member.id)}" class="prep-retro-select !w-auto !py-1 !px-2 !text-[11px]">
              ${livingHeroes.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === prepSession.poisonProtTarget[member.id] ? 'selected' : ''}>${escapeHtml(t.name.split(' · ')[0])}${t.campBuffs?.protectionFromPoison ? ' (已有)' : ''}</option>`).join('')}
            </select>
            <button type="button" data-prep-cast-pp="${escapeHtml(member.id)}" class="retro-btn-sm !py-1 !px-2.5 text-[11px] bg-lime-900/90 border-lime-400/70 text-lime-100">
              🧪 防護毒素 (2環)
            </button>
          </div>
        `);
      }

      // 7. 治療藥水（受傷時提供快速飲用）
      if (member.hp < effectiveMaxHp) {
        const potBtns = [
          { id: 'potion_heal', stock: potionHealStock, label: '紅藥(2d4+2)' },
          { id: 'potion_greater', stock: potionGreaterStock, label: '強效(4d4+4)' },
          { id: 'potion_superior', stock: potionSuperiorStock, label: '極效(8d4+8)' }
        ].filter(p => p.stock > 0);
        if (potBtns.length > 0) {
          actions.push(`
            <div class="flex flex-wrap items-center gap-1.5">
              ${potBtns.map(p => `
                <button type="button" data-prep-potion-hero="${escapeHtml(member.id)}" data-prep-potion-id="${p.id}" class="retro-btn-sm !py-1 !px-2 text-[10.5px] border-emerald-400/60 text-emerald-200">
                  🧪 ${p.label} ×${p.stock}
                </button>
              `).join('')}
            </div>
          `);
        }
      }
    }

    const avatarHtml = buildLayeredPortraitImgHtml({
      overrideId: member.sourceHeroId || member.classId || member.id,
      raceId: member.raceId || 'human_variant',
      classId: member.classId || member.id,
      dragonAncestryId: member.dragonAncestryId || null,
      portraitConfig: member.portraitConfig || null,
      mainHand: member.weaponLoadout?.mainHand || member.equipmentChoices?.weaponId || '',
      offHand: member.weaponLoadout?.offHand || member.equipmentChoices?.shieldId || '',
      armorId: member.armorId || ''
    }, member.name, 'hud-portrait-crop');

    return `
      <article class="border border-amber-400/35 bg-[#0b1326] p-3 flex flex-col gap-2">
        <div class="flex items-center gap-2.5">
          <div class="w-10 h-10 shrink-0 border-2 border-amber-300/80 bg-slate-950 overflow-hidden">
            ${avatarHtml}
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1.5">
              <span class="font-bold text-xs sm:text-sm text-white truncate">${escapeHtml(member.name)}</span>
              <span class="font-mono-retro text-[11px] font-black text-sky-200 px-1.5 py-0.5 bg-slate-950 border border-sky-400/50 shrink-0">AC ${displayAc}</span>
            </div>
            <div class="flex items-center gap-1.5 mt-1">
              <div class="retro-hp-bar flex-1"><div class="retro-hp-fill ${hpColor}" style="width:${hpPct}%"></div></div>
              <span class="font-mono-retro text-[10.5px] font-bold text-emerald-300 shrink-0">${member.hp}/${effectiveMaxHp}${member.tempHp ? `+${member.tempHp}` : ''}</span>
            </div>
          </div>
        </div>

        ${(slotsHtml || activeBuffs.length) ? `
          <div class="flex flex-wrap items-center gap-1">
            ${slotsHtml}
            ${activeBuffs.join('')}
          </div>
        ` : ''}

        ${actions.length ? `
          <div class="pt-1.5 border-t border-slate-800 flex flex-col gap-1.5">
            ${actions.join('')}
          </div>
        ` : `
          <div class="pt-1 border-t border-slate-800/70 text-[10.5px] text-slate-400">
            無待施放的戰前整備法術，隨時可投入戰鬥。
          </div>
        `}
      </article>
    `;
  }).join('');

  const logsHtml = prepSession.logs.length
    ? `<div class="border border-slate-700 bg-[#080e1d] p-2.5 max-h-24 overflow-y-auto space-y-1 text-[11px]">
        ${prepSession.logs.map(l => `<div class="${l.tone}">• ${escapeHtml(l.text)}</div>`).join('')}
      </div>`
    : '';

  bodyEl.innerHTML = `
    <p class="text-xs text-slate-300 leading-relaxed">
      開戰前可預先施放 <b>《法師護甲》《尋獲魔寵》《艾嘉西斯之鎧》《大步奔行》《援助術》《防護毒素》</b> 等長效法術或飲用藥水，所有增益與魔寵將於第 1 輪自動帶入戰場${!anyPrepSpellAvailable ? '（目前小隊無可施放的戰前整備法術，可直接開戰）' : ''}。
    </p>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${cardsHtml}</div>
    ${logsHtml}
  `;

  // 綁定選擇框與施法按鈕
  bodyEl.querySelectorAll('[data-prep-ma-target]').forEach(sel => {
    sel.addEventListener('change', e => {
      prepSession.mageArmorTarget[e.currentTarget.dataset.prepMaTarget] = e.currentTarget.value;
    });
  });
  bodyEl.querySelectorAll('[data-prep-cast-ma]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.prepCastMa;
      const tid = prepSession.mageArmorTarget[cid] || cid;
      const res = castCampMageArmor(cid, tid);
      if (res.ok) {
        playSfx('heal');
        pushPrepLog(res.message, 'text-sky-200');
      } else {
        showToast(res.reason);
      }
      renderPreBattlePrepModal();
    });
  });

  bodyEl.querySelectorAll('[data-prep-fam-choice]').forEach(sel => {
    sel.addEventListener('change', e => {
      prepSession.familiarChoice[e.currentTarget.dataset.prepFamChoice] = e.currentTarget.value;
    });
  });
  bodyEl.querySelectorAll('[data-prep-cast-fam]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.prepCastFam;
      const fid = prepSession.familiarChoice[cid];
      const res = castCampFindFamiliar(cid, fid);
      if (res.ok) {
        playSfx('heal');
        pushPrepLog(res.message, 'text-purple-200');
      } else {
        showToast(res.reason);
      }
      renderPreBattlePrepModal();
    });
  });

  bodyEl.querySelectorAll('[data-prep-cast-agathys]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = castCampArmorOfAgathys(btn.dataset.prepCastAgathys);
      if (res.ok) {
        playSfx('heal');
        pushPrepLog(res.message, 'text-cyan-200');
      } else {
        showToast(res.reason);
      }
      renderPreBattlePrepModal();
    });
  });

  bodyEl.querySelectorAll('[data-prep-ls-target]').forEach(sel => {
    sel.addEventListener('change', e => {
      prepSession.longstriderTarget[e.currentTarget.dataset.prepLsTarget] = e.currentTarget.value;
    });
  });
  bodyEl.querySelectorAll('[data-prep-cast-ls]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.prepCastLs;
      const tid = prepSession.longstriderTarget[cid] || cid;
      const res = castCampLongstrider(cid, tid);
      if (res.ok) {
        playSfx('heal');
        pushPrepLog(res.message, 'text-emerald-200');
      } else {
        showToast(res.reason);
      }
      renderPreBattlePrepModal();
    });
  });

  bodyEl.querySelectorAll('[data-prep-cast-aid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = castCampAid(btn.dataset.prepCastAid);
      if (res.ok) {
        playSfx('heal');
        pushPrepLog(res.message, 'text-rose-200');
      } else {
        showToast(res.reason);
      }
      renderPreBattlePrepModal();
    });
  });

  bodyEl.querySelectorAll('[data-prep-pp-target]').forEach(sel => {
    sel.addEventListener('change', e => {
      prepSession.poisonProtTarget[e.currentTarget.dataset.prepPpTarget] = e.currentTarget.value;
    });
  });
  bodyEl.querySelectorAll('[data-prep-cast-pp]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.prepCastPp;
      const tid = prepSession.poisonProtTarget[cid] || cid;
      const res = castCampProtectionFromPoison(cid, tid);
      if (res.ok) {
        playSfx('heal');
        pushPrepLog(res.message, 'text-lime-200');
      } else {
        showToast(res.reason);
      }
      renderPreBattlePrepModal();
    });
  });

  bodyEl.querySelectorAll('[data-prep-potion-hero]').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = useCampPotion(btn.dataset.prepPotionHero, btn.dataset.prepPotionId);
      if (res.ok) {
        playSfx('heal');
        pushPrepLog(res.message, 'text-emerald-200');
      } else {
        showToast(res.reason);
      }
      renderPreBattlePrepModal();
    });
  });
}

export function confirmPreBattlePrepAndStart() {
  const onStart = prepSession?.onStartBattle;
  closePreBattlePrepModal({ notifyCancel: false });
  if (typeof onStart === 'function') {
    onStart();
  }
}
