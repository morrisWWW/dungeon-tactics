import './style.css'
import { toggleSound } from './ui/audio.js'
import { confirmAcidSplashSingle, confirmMultiBuffSelection, endCurrentUnitTurn, requestEndCurrentUnitTurn, selectActionMode, toggleAutoResolveSimpleRolls, undoPlayerMove } from './core/combat.js'
import { runRosterDiagnostics } from './core/diagnostics.js'
import { initGameUI, showToast } from './ui/hudView.js'
import { rotateAoeDirection, toggleBoardZoom } from './ui/boardView.js'
import { closeSkillDetailModal, toggleRulesModal } from './ui/modals.js'
import { toggleClassCompendiumModal } from './ui/classCompendiumModal.js'
import {
  applyRandomBuild,
  applyRecommendedBuild,
  deleteCustomHeroFromRoster,
  deleteLegacyVaultItem,
  renderLegacyVault,
  renderPrepCards,
  returnToPrep,
  selectDifficulty,
  selectLegacyVaultItem,
  selectPartySize,
  startCampaign,
  toggleHeroSelection
} from './ui/prepView.js'
import {
  initializeCharacterBuilder,
  openCharacterBuilder
} from './ui/characterBuilderModal.js'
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

window.toggleSound = toggleSound
window.toggleRulesModal = toggleRulesModal
window.toggleClassCompendiumModal = toggleClassCompendiumModal
window.selectDifficulty = selectDifficulty
window.selectPartySize = selectPartySize
window.applyRecommendedBuild = applyRecommendedBuild
window.applyRandomBuild = applyRandomBuild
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
initializeCharacterBuilder()
initializeCampaignMapUI()
