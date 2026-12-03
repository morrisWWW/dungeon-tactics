/** 敵軍回合行動。 */
import { advanceTurnIndex, applyHealToUnit, checkBattleOutcome, promptPlayerOpportunityAttack, resolveSingleAttack, triggerZoneEffectsOnUnit } from './combat.js';
import { isIncapacitated, isProhibitedHarmfulTarget } from './conditions.js';
import { rollDiceSet, sleep } from './dice.js';
import { canMakeFiveFootMeleeAttack, chebyshevDist, computeReachableTiles, getPathOpportunityAttackers, hasLineOfSight } from './geometry.js';
import { battleState } from './state.js';
import { playSfx } from '../ui/audio.js';
import { renderAllBattleUI } from '../ui/hudView.js';

export async function runGoblinAI(goblin) {
  if (!battleState.active || goblin.hp <= 0 || goblin.isDead) {
    advanceTurnIndex();
    return;
  }

  if (isIncapacitated(goblin) &&
    (goblin.statuses.some(status => status.stunned) || goblin.statuses.some(status => status.rooted))) {
    advanceTurnIndex();
    return;
  }
  const incapacitated = isIncapacitated(goblin);

  battleState.isAnimating = true;
  try {
    await sleep(320);
    if (!battleState.active) return;

    if (goblin.healSpell && !incapacitated) {
      const woundedAlly = battleState.units.find(u =>
        u.faction === 'enemy' && !u.isDead && u.hp > 0 && u.hp <= u.maxHp * 0.55 &&
        chebyshevDist(goblin.x, goblin.y, u.x, u.y) <= goblin.healSpell.range
      );
      if (woundedAlly) {
        const r = rollDiceSet(goblin.healSpell.diceCount || 1, goblin.healSpell.diceSides || 8);
        applyHealToUnit(goblin, woundedAlly, r.total + (goblin.healSpell.dmgMod || 3), goblin.healSpell.name);
        goblin.hasAction = false;
        renderAllBattleUI();
        await sleep(450);
        advanceTurnIndex();
        return;
      }
    }

    const livingTargets = battleState.units.filter(u =>
      u.faction === 'player' && !u.isDead && u.hp > 0
    );
    if (livingTargets.length === 0) {
      if (!checkBattleOutcome()) advanceTurnIndex();
      return;
    }
    const targets = livingTargets.filter(target => !isProhibitedHarmfulTarget(goblin, target));
    if (targets.length === 0) {
      advanceTurnIndex();
      return;
    }

    const atkSpec = goblin.attack || { name: '猛擊', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '物理' };
    const attackableTargets = targets.filter(target =>
      canMakeFiveFootMeleeAttack(goblin, target, atkSpec)
    );
    if (attackableTargets.length === 0) {
      advanceTurnIndex();
      return;
    }

    attackableTargets.sort((a, b) => {
      const da = chebyshevDist(goblin.x, goblin.y, a.x, a.y);
      const db = chebyshevDist(goblin.x, goblin.y, b.x, b.y);
      if (da !== db) return da - db;
      return a.hp - b.hp;
    });

    let chosenTarget = attackableTargets[0];
    let inRange = chebyshevDist(goblin.x, goblin.y, chosenTarget.x, chosenTarget.y) <= atkSpec.range &&
      (atkSpec.range <= 1 || hasLineOfSight(goblin.x, goblin.y, chosenTarget.x, chosenTarget.y));

    if (!inRange && !goblin.statuses.some(s => s.rooted)) {
      const reachable = computeReachableTiles(goblin, goblin.remainingMove);
      let bestStep = null;
      let bestScore = Infinity;

      for (const opt of reachable) {
        for (const t of attackableTargets) {
          const dist = chebyshevDist(opt.x, opt.y, t.x, t.y);
          const canShoot = dist <= atkSpec.range && (atkSpec.range <= 1 || hasLineOfSight(opt.x, opt.y, t.x, t.y));
          const score = (canShoot ? 0 : 100) + dist * 10 + opt.dist * 0.2;
          if (score < bestScore) {
            bestScore = score;
            bestStep = { opt, target: t };
          }
        }
      }

      if (bestStep) {
        const oaAttackers = getPathOpportunityAttackers(goblin, bestStep.opt.path);
        goblin.x = bestStep.opt.x;
        goblin.y = bestStep.opt.y;
        goblin.remainingMove = Math.max(0, Math.round((goblin.remainingMove - bestStep.opt.dist) * 10) / 10);
        chosenTarget = bestStep.target;
        playSfx('click');
        renderAllBattleUI();
        await sleep(260);

        for (const defender of oaAttackers) {
          if (!battleState.active || goblin.hp <= 0 || goblin.isDead) break;
          if (!defender.hasReaction || defender.hp <= 0 || defender.isDead) continue;

          const wantsOa = await promptPlayerOpportunityAttack(defender, goblin);
          if (wantsOa) {
            defender.hasReaction = false;
            const defSpec = defender.basicAttack || defender.meleeAttack || {
              name: '近戰借機', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍'
            };
            await resolveSingleAttack(defender, goblin, { ...defSpec, name: `${defSpec.name} (借機)` }, false, false);
            renderAllBattleUI();
            await sleep(350);
            if (checkBattleOutcome()) return;
            if (goblin.hp <= 0 || goblin.isDead) {
              advanceTurnIndex();
              return;
            }
          }
        }

        if (battleState.active && goblin.hp > 0 && !goblin.isDead) {
          triggerZoneEffectsOnUnit(goblin, '移動踏入領域');
          renderAllBattleUI();
          if (checkBattleOutcome()) return;
          if (goblin.hp <= 0 || goblin.isDead) {
            advanceTurnIndex();
            return;
          }
        }
      }
    }

    if (battleState.active && goblin.hp > 0 && !goblin.isDead && !incapacitated && chosenTarget && chosenTarget.hp > 0 && !chosenTarget.isDead) {
      const distNow = chebyshevDist(goblin.x, goblin.y, chosenTarget.x, chosenTarget.y);
      if (distNow <= atkSpec.range && (atkSpec.range <= 1 || hasLineOfSight(goblin.x, goblin.y, chosenTarget.x, chosenTarget.y))) {
        await resolveSingleAttack(goblin, chosenTarget, atkSpec, false, false);
        renderAllBattleUI();
        await sleep(420);
      }
    }

    if (checkBattleOutcome()) return;
    advanceTurnIndex();
  } finally {
    battleState.isAnimating = false;
  }
}
