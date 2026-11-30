import './style.css'
import { toggleSound } from './ui/audio.js'
import { confirmMultiBuffSelection, endCurrentUnitTurn, undoPlayerMove } from './core/combat.js'
import { initGameUI } from './ui/hudView.js'
import { closeSkillDetailModal, toggleRulesModal } from './ui/modals.js'
import { applyRecommendedBuild, returnToPrep, selectDifficulty, startCampaign, toggleHeroSelection } from './ui/prepView.js'
import {
  claimCampaignReward,
  endCampaign,
  initializeCampaignMapUI,
  leaveCampaignShop,
  renderCampaignMap,
  returnToPreparation,
  returnToCampaignMap,
  startNewExpedition
} from './ui/mapView.js'

window.toggleSound = toggleSound
window.toggleRulesModal = toggleRulesModal
window.selectDifficulty = selectDifficulty
window.applyRecommendedBuild = applyRecommendedBuild
window.startBattle = startCampaign
window.returnToPrep = returnToPrep
window.undoPlayerMove = undoPlayerMove
window.endCurrentUnitTurn = endCurrentUnitTurn
window.confirmMultiBuffSelection = confirmMultiBuffSelection
window.closeSkillDetailModal = closeSkillDetailModal
window.toggleHeroSelection = toggleHeroSelection
window.renderCampaignMap = renderCampaignMap
window.claimCampaignReward = claimCampaignReward
window.returnToCampaignMap = returnToCampaignMap
window.startNewExpedition = startNewExpedition
window.leaveCampaignShop = leaveCampaignShop
window.returnToPreparation = returnToPreparation
window.endCampaign = endCampaign

initGameUI()
initializeCampaignMapUI()
