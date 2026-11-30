import './style.css'
import { toggleSound } from './ui/audio.js'
import { endCurrentUnitTurn, startBattle, undoPlayerMove } from './core/combat.js'
import { initGameUI } from './ui/hudView.js'
import { closeSkillDetailModal, toggleRulesModal } from './ui/modals.js'
import { applyRecommendedBuild, returnToPrep, selectDifficulty, toggleHeroSelection } from './ui/prepView.js'

window.toggleSound = toggleSound
window.toggleRulesModal = toggleRulesModal
window.selectDifficulty = selectDifficulty
window.applyRecommendedBuild = applyRecommendedBuild
window.startBattle = startBattle
window.returnToPrep = returnToPrep
window.undoPlayerMove = undoPlayerMove
window.endCurrentUnitTurn = endCurrentUnitTurn
window.closeSkillDetailModal = closeSkillDetailModal
window.toggleHeroSelection = toggleHeroSelection

initGameUI()
