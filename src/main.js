import './style.css'
import { toggleSound } from './ui/audio.js'
import { confirmMultiBuffSelection, endCurrentUnitTurn, undoPlayerMove } from './core/combat.js'
import { initGameUI } from './ui/hudView.js'
import { closeSkillDetailModal, toggleRulesModal } from './ui/modals.js'
import {
  applyRecommendedBuild,
  deleteLegacyVaultItem,
  renderLegacyVault,
  returnToPrep,
  selectDifficulty,
  selectLegacyVaultItem,
  selectPartySize,
  startCampaign,
  toggleHeroSelection
} from './ui/prepView.js'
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
window.selectDifficulty = selectDifficulty
window.selectPartySize = selectPartySize
window.applyRecommendedBuild = applyRecommendedBuild
window.selectLegacyVaultItem = selectLegacyVaultItem
window.deleteLegacyVaultItem = deleteLegacyVaultItem
window.renderLegacyVault = renderLegacyVault
window.startBattle = startCampaign
window.returnToPrep = returnToPrep
window.undoPlayerMove = undoPlayerMove
window.endCurrentUnitTurn = endCurrentUnitTurn
window.confirmMultiBuffSelection = confirmMultiBuffSelection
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

initGameUI()
initializeCampaignMapUI()
