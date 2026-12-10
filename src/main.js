import './style.css'
import { confirmAcidSplashSingle, confirmMultiBuffSelection, endCurrentUnitTurn, requestEndCurrentUnitTurn, selectActionMode, toggleAutoResolveSimpleRolls, undoPlayerMove } from './core/combat.js'
import { runRosterDiagnostics } from './core/diagnostics.js'
import {
  dismissIdleD20Banner,
  initGameUI,
  selectHotbarTab,
  showToast,
  toggleCombatLogExpand
} from './ui/hudView.js'
import { initBattleViewportControls, resetBoardView, rotateAoeDirection, toggleBoardZoom } from './ui/boardView.js'
import { closeSkillDetailModal, toggleRulesModal } from './ui/modals.js'
import { toggleClassCompendiumModal } from './ui/classCompendiumModal.js'
import { registerExternalSpritePack } from './ui/pixelSprites.js'
import {
  continueSavedExpedition,
  initDesktopMenus,
  quitDesktopGame,
  showTitleScreen,
  startNewAdventureFromTitle,
  toggleFullscreenMode,
  togglePauseMenu,
  toggleSoundUnified,
  toggleSystemSettingsModal,
  toggleVfxUnified
} from './ui/desktopMenu.js'
import {
  applyRandomBuild,
  applyRandomCurrentParty,
  applyRecommendedBuild,
  closePrepDifficultyVaultModal,
  closePrepSpellPickerModal,
  deleteCustomHeroFromRoster,
  deleteLegacyVaultItem,
  openPrepDifficultyVaultModal,
  openPrepSpellPickerModal,
  renderLegacyVault,
  renderPrepCards,
  returnToPrep,
  selectDifficulty,
  selectLegacyVaultItem,
  selectPartySize,
  selectPrepSlot,
  startCampaign,
  toggleHeroSelection
} from './ui/prepView.js'
import {
  initializeCharacterBuilder,
  openCharacterBuilder
} from './ui/characterBuilderModal.js'
import {
  closePreBattlePrepModal,
  confirmPreBattlePrepAndStart
} from './ui/preBattlePrepModal.js'
import {
  claimCampaignLoot,
  claimCampaignReward,
  closeCampaignInventory,
  endCampaign,
  initializeCampaignMapUI,
  leaveCampaignShop,
  openCampaignInventory,
  renderCampaignMap,
  returnToCampaignMap
} from './ui/mapView.js'

window.toggleSound = toggleSoundUnified
window.toggleVfx = toggleVfxUnified
window.registerExternalSpritePack = registerExternalSpritePack
window.showTitleScreen = showTitleScreen
window.startNewAdventureFromTitle = startNewAdventureFromTitle
window.continueSavedExpedition = continueSavedExpedition
window.togglePauseMenu = togglePauseMenu
window.toggleSystemSettingsModal = toggleSystemSettingsModal
window.toggleFullscreenMode = toggleFullscreenMode
window.quitDesktopGame = quitDesktopGame
window.selectHotbarTab = selectHotbarTab
window.toggleCombatLogExpand = toggleCombatLogExpand
window.dismissIdleD20Banner = dismissIdleD20Banner
window.resetBoardView = resetBoardView
window.toggleRulesModal = toggleRulesModal
window.toggleClassCompendiumModal = toggleClassCompendiumModal
window.selectDifficulty = selectDifficulty
window.selectPartySize = selectPartySize
window.selectPrepSlot = selectPrepSlot
window.applyRecommendedBuild = applyRecommendedBuild
window.applyRandomBuild = applyRandomBuild
window.applyRandomCurrentParty = applyRandomCurrentParty
window.openPrepDifficultyVaultModal = openPrepDifficultyVaultModal
window.closePrepDifficultyVaultModal = closePrepDifficultyVaultModal
window.openPrepSpellPickerModal = openPrepSpellPickerModal
window.closePrepSpellPickerModal = closePrepSpellPickerModal
window.confirmPreBattlePrepAndStart = confirmPreBattlePrepAndStart
window.cancelPreBattlePrep = () => closePreBattlePrepModal({ notifyCancel: true })
window.openCharacterBuilder = openCharacterBuilder
window.deleteCustomHeroFromRoster = deleteCustomHeroFromRoster
window.selectLegacyVaultItem = selectLegacyVaultItem
window.deleteLegacyVaultItem = deleteLegacyVaultItem
window.renderLegacyVault = renderLegacyVault
window.renderPrepCards = renderPrepCards
window.startBattle = startCampaign
window.returnToPrep = returnToPrep
window.undoPlayerMove = undoPlayerMove
window.rotateAoeDirection = rotateAoeDirection
window.toggleBoardZoom = toggleBoardZoom
window.selectActionMode = selectActionMode
window.endCurrentUnitTurn = endCurrentUnitTurn
window.requestEndCurrentUnitTurn = requestEndCurrentUnitTurn
window.toggleAutoResolveSimpleRolls = toggleAutoResolveSimpleRolls
window.scrollToBattleSection = (elId) => {
  const target = document.getElementById(elId)
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
window.confirmMultiBuffSelection = confirmMultiBuffSelection
window.confirmAcidSplashSingle = confirmAcidSplashSingle
window.closeSkillDetailModal = closeSkillDetailModal
window.toggleHeroSelection = toggleHeroSelection
window.renderCampaignMap = renderCampaignMap
window.claimCampaignReward = claimCampaignReward
window.claimCampaignLoot = claimCampaignLoot
window.returnToCampaignMap = returnToCampaignMap
window.leaveCampaignShop = leaveCampaignShop
window.endCampaign = endCampaign
window.openCampaignInventory = openCampaignInventory
window.closeCampaignInventory = closeCampaignInventory
window.runRosterDiagnosticsCheck = () => {
  const report = runRosterDiagnostics()
  if (report.ok) {
    showToast(`✅ 規則自檢通過：${report.checkedClasses} 職業 / ${report.checkedCombinations} 子職業組合 / ${report.totalSkillsInDb} 唯一條目 / ${report.thrownWeaponsVerified} 投擲武器 100% 一致！`)
  } else {
    console.error('[Roster Diagnostics Failed]', report.errors)
    showToast(`❌ 規則自檢發現 ${report.errors.length} 項異常（請查看 Console）`)
  }
  return report
}

initGameUI()
initDesktopMenus()
initBattleViewportControls()
initializeCharacterBuilder()
initializeCampaignMapUI()
