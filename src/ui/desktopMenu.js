/**
 * 電腦單機遊戲主標題畫面（Title Screen）、ESC 系統暫停選單、系統設定與 Electron 桌面視窗整合。
 */
import { cancelPendingRollResolution } from '../core/combat.js';
import { getSavedCampaignSummary, loadCampaignFromStorage } from '../core/campaignState.js';
import { battleState } from '../core/state.js';
import { playSfx, soundEnabled, toggleSound } from './audio.js';
import { showToast } from './hudView.js';
import { isVfxEnabled, syncVfxToggleButton, toggleVfx } from './vfxEngine.js';

function hideAllPrimaryScreens() {
  ['screen-title', 'screen-prep', 'screen-map', 'screen-battle'].forEach(id => {
    document.getElementById(id)?.classList.add('hidden');
  });
}

export function syncTitleContinueButton() {
  const btn = document.getElementById('btn-title-continue');
  const sub = document.getElementById('title-continue-meta');
  if (!btn) return;
  const summary = getSavedCampaignSummary();
  if (summary) {
    btn.disabled = false;
    btn.classList.remove('opacity-45', 'cursor-not-allowed', 'grayscale');
    if (sub) {
      sub.textContent = `第 ${summary.act} 幕 · Lv.${summary.level} · ${summary.partySize} 人小隊 · ${summary.gold} G`;
    }
  } else {
    btn.disabled = true;
    btn.classList.add('opacity-45', 'cursor-not-allowed', 'grayscale');
    if (sub) {
      sub.textContent = '尚無進行中的遠征存檔';
    }
  }
}

export function syncDesktopTogglesUI() {
  const sndOn = Boolean(soundEnabled);
  const vfxOn = Boolean(isVfxEnabled());

  // 同步戰鬥右上角與標題／設定／暫停選單的所有音效／特效按鈕狀態
  document.querySelectorAll('[data-sync-sound]').forEach(el => {
    el.textContent = sndOn ? '開' : '關';
  });
  document.querySelectorAll('[data-sync-vfx]').forEach(el => {
    el.textContent = vfxOn ? '開' : '關';
  });
  const battleSoundIcon = document.getElementById('battle-sound-icon');
  if (battleSoundIcon) {
    battleSoundIcon.className = sndOn ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
  }
  const battleSoundBtn = document.getElementById('btn-battle-sound');
  if (battleSoundBtn) {
    battleSoundBtn.classList.toggle('retro-icon-active', sndOn);
  }
  const battleVfxBtn = document.getElementById('btn-battle-vfx');
  if (battleVfxBtn) {
    battleVfxBtn.classList.toggle('retro-icon-active', vfxOn);
  }
  syncVfxToggleButton();
}

export function toggleSoundUnified() {
  toggleSound();
  syncDesktopTogglesUI();
}

export function toggleVfxUnified() {
  toggleVfx();
  syncDesktopTogglesUI();
}

export function isDesktopEnvironment() {
  return Boolean(typeof window !== 'undefined' && window.desktopAPI);
}

export function syncDesktopEnvironmentUI() {
  const isDesktop = isDesktopEnvironment();
  document.documentElement?.setAttribute('data-runtime-mode', isDesktop ? 'desktop' : 'web');

  // 瀏覽器網頁版隱藏「離開遊戲」按鈕；Electron 桌面版完整保留
  document.querySelectorAll('[data-desktop-only-quit]').forEach(el => {
    el.classList.toggle('hidden', !isDesktop);
  });

  const fsDesc = document.getElementById('settings-fullscreen-desc');
  if (fsDesc) {
    fsDesc.textContent = isDesktop
      ? '切換獨立全螢幕遊戲視窗'
      : '使用瀏覽器全螢幕 API 切換沉浸模式';
  }
}

export async function toggleFullscreenMode() {
  playSfx('click');
  try {
    if (isDesktopEnvironment() && typeof window.desktopAPI.toggleFullscreen === 'function') {
      const isFull = await window.desktopAPI.toggleFullscreen();
      showToast(isFull ? '🖥️ 已切換為全螢幕模式' : '🖥️ 已恢復視窗模式');
      return;
    }
    const docEl = document.documentElement;
    const isCurrentlyFull = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (!isCurrentlyFull) {
      if (typeof docEl.requestFullscreen === 'function') {
        await docEl.requestFullscreen();
      } else if (typeof docEl.webkitRequestFullscreen === 'function') {
        await docEl.webkitRequestFullscreen();
      } else {
        throw new Error('Fullscreen API unavailable');
      }
      showToast('🖥️ 已切換為全螢幕模式');
    } else {
      if (typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      } else if (typeof document.webkitExitFullscreen === 'function') {
        await document.webkitExitFullscreen();
      }
      showToast('🖥️ 已恢復視窗模式');
    }
  } catch {
    showToast('目前瀏覽器限制全螢幕切換，請按 F11 或使用視窗全螢幕控制。');
  }
}

export function quitDesktopGame() {
  playSfx('click');
  if (isDesktopEnvironment() && typeof window.desktopAPI.quitApp === 'function') {
    window.desktopAPI.quitApp();
    return;
  }
  showTitleScreen();
}

export function showTitleScreen() {
  cancelPendingRollResolution(false);
  battleState.sessionId = (battleState.sessionId || 0) + 1;
  battleState.active = false;
  battleState.isAnimating = false;
  battleState.multiSelectState = null;
  battleState.lockedAoeTarget = null;
  battleState.lockedMoveTarget = null;

  ['pause-menu-modal', 'system-settings-modal', 'result-modal'].forEach(id => {
    document.getElementById(id)?.classList.add('hidden');
  });
  hideAllPrimaryScreens();
  document.getElementById('screen-title')?.classList.remove('hidden');
  syncTitleContinueButton();
  syncDesktopTogglesUI();
}

export function startNewAdventureFromTitle() {
  playSfx('click');
  hideAllPrimaryScreens();
  document.getElementById('screen-prep')?.classList.remove('hidden');
  if (typeof window.renderPrepCards === 'function') {
    window.renderPrepCards();
  }
}

export function continueSavedExpedition() {
  if (!loadCampaignFromStorage()) {
    showToast('目前沒有可繼續的遠征存檔。');
    syncTitleContinueButton();
    return;
  }
  playSfx('click');
  hideAllPrimaryScreens();
  document.getElementById('screen-map')?.classList.remove('hidden');
  if (typeof window.renderCampaignMap === 'function') {
    window.renderCampaignMap();
  }
  showToast('📜 已讀取本地遠征存檔，繼續地城探索！');
}

export function toggleSystemSettingsModal(show) {
  const modal = document.getElementById('system-settings-modal');
  if (!modal) return;
  const next = typeof show === 'boolean' ? show : modal.classList.contains('hidden');
  modal.classList.toggle('hidden', !next);
  if (next) {
    syncDesktopTogglesUI();
    playSfx('click');
  }
}

export function isPauseMenuOpen() {
  const modal = document.getElementById('pause-menu-modal');
  return Boolean(modal && !modal.classList.contains('hidden'));
}

export function togglePauseMenu(show) {
  const modal = document.getElementById('pause-menu-modal');
  if (!modal) return;
  const next = typeof show === 'boolean' ? show : modal.classList.contains('hidden');
  modal.classList.toggle('hidden', !next);
  if (next) {
    syncDesktopTogglesUI();
    playSfx('click');
  }
}

export function initDesktopMenus() {
  syncDesktopEnvironmentUI();
  syncTitleContinueButton();
  syncDesktopTogglesUI();
}
