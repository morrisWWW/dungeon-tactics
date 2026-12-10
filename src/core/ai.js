/** 敵軍回合行動（支援多格體型、多重攻擊、吐息、眼魔射線、法師頭目施法與怪物特性）。 */
import {
  advanceTurnIndex,
  applyDamageToUnit,
  applyHealToUnit,
  applySavingEffectOnTarget,
  checkBattleOutcome,
  formatDamageModifierNote,
  isUnitSilenced,
  promptPlayerOpportunityAttack,
  resolveSingleAttack,
  triggerZoneEffectsOnUnit
} from './combat.js';
import { getEffectiveSpeed, hasCondition, isIncapacitated, isMovementDisabled, isProhibitedHarmfulTarget } from './conditions.js';
import { rollDiceSet, rollDie, sleep } from './dice.js';
import {
  canMakeFiveFootMeleeAttack,
  computeReachableTiles,
  getAffectedTilesForAoe,
  getFootprintDistance,
  getPathOpportunityAttackers,
  getUnitDistance,
  hasLineOfSight,
  hasLineOfSightBetweenUnits
} from './geometry.js';
import { battleState, getFootprintTiles, getUnitAt } from './state.js';
import { playSfx } from '../ui/audio.js';
import { addCombatLog, renderAllBattleUI, spawnFloatingText, updateD20Display } from '../ui/hudView.js';
import { playAoeSpellVfx, playProjectileVfx } from '../ui/vfxEngine.js';

function getUniqueTargetsInArea(caster, area, targetFaction) {
  const seen = new Set();
  const victims = [];
  for (const pt of area) {
    const unit = getUnitAt(pt.x, pt.y);
    if (!unit || unit.uid === caster.uid || unit.isDead || unit.hp <= 0) continue;
    if (targetFaction && unit.faction !== targetFaction) continue;
    if (seen.has(unit.uid)) continue;
    seen.add(unit.uid);
    victims.push(unit);
  }
  return victims;
}

async function resolveOnHitMonsterSave(attacker, target, atkSpec) {
  const saveCfg = atkSpec?.onHitSave;
  if (!saveCfg || !target || target.hp <= 0 || target.isDead) return;
  if (saveCfg.skipElvesAndUndead &&
    (target.creatureType === 'undead' || /精靈|elf/i.test(target.raceName || target.name || ''))) {
    return;
  }
  await applySavingEffectOnTarget(attacker, target, {
    name: saveCfg.name || atkSpec.name,
    saveStat: saveCfg.saveStat || 'con',
    saveDc: saveCfg.saveDc || 11,
    diceCount: 0,
    applyStatus: saveCfg.applyStatus
  });
}

function isEnemyVerbalSpellAttack(atkSpec) {
  return Boolean(atkSpec && (atkSpec.isSpell || atkSpec.isRangedSpell));
}

function isFootprintInSilenceZone(x, y, size = 'medium') {
  if (!battleState.activeZones?.length) return false;
  const footprint = getFootprintTiles(x, y, size);
  return battleState.activeZones.some(z =>
    z.type === 'silence' &&
    footprint.some(fp => z.tiles.some(pt => pt.x === fp.x && pt.y === fp.y))
  );
}

async function tryMageBossSpell(mage, targets) {
  const cfg = mage.mageSpellcaster;
  if (!cfg || !targets.length) return false;
  if (isUnitSilenced(mage)) return false;

  /* 1. 若有 2 名以上玩家聚集，優先施放《火球術》或《冰風暴》 */
  if ((cfg.fireballUses || 0) > 0 || (cfg.iceStormUses || 0) > 0) {
    let bestCenter = null;
    let bestArea = [];
    let bestVictims = [];
    for (const t of targets) {
      if (getUnitDistance(mage, t) > 20 || !hasLineOfSightBetweenUnits(mage, t)) continue;
      const area = getAffectedTilesForAoe(mage, { aoeShape: 'radius3' }, t.x, t.y);
      const hits = getUniqueTargetsInArea(mage, area, 'player');
      if (hits.length > bestVictims.length) {
        bestVictims = hits;
        bestCenter = t;
        bestArea = area;
      }
    }
    if (bestCenter && bestVictims.length >= 2) {
      const useFireball = (cfg.fireballUses || 0) > 0;
      if (useFireball) cfg.fireballUses -= 1;
      else cfg.iceStormUses -= 1;

      const spellSpec = useFireball
        ? {
            name: `${mage.name}：火球術`,
            aoeShape: 'radius3',
            saveStat: 'dex',
            saveDc: cfg.saveDc || 14,
            diceCount: 8,
            diceSides: 6,
            dmgType: '火焰',
            halfOnSave: true,
            isSpell: true,
            spellLevel: 3
          }
        : {
            name: `${mage.name}：冰風暴`,
            aoeShape: 'radius3',
            saveStat: 'dex',
            saveDc: cfg.saveDc || 14,
            diceCount: 4,
            diceSides: 6,
            dmgType: '冷凍',
            halfOnSave: true,
            isSpell: true,
            spellLevel: 4
          };
      const sharedDamage = rollDiceSet(spellSpec.diceCount, spellSpec.diceSides);
      playAoeSpellVfx({
        casterX: mage.x,
        casterY: mage.y,
        targetX: bestCenter.x,
        targetY: bestCenter.y,
        affectedTiles: bestArea,
        dmgType: spellSpec.dmgType,
        aoeShape: spellSpec.aoeShape,
        skillName: spellSpec.name
      });
      addCombatLog(
        `<span class="text-rose-400 font-black">🔥【${mage.name}】</span>詠唱《${spellSpec.name}》轟擊 ${bestVictims.length} 名冒險者（DC ${spellSpec.saveDc} 敏捷豁免）！`,
        'border-rose-500 bg-rose-950/35'
      );
      for (const victim of bestVictims) {
        if (!battleState.active || victim.hp <= 0 || victim.isDead) continue;
        await applySavingEffectOnTarget(mage, victim, spellSpec, 0, sharedDamage);
      }
      mage.hasAction = false;
      renderAllBattleUI();
      await sleep(420);
      return true;
    }
  }

  /* 2. 否則施放《魔法飛彈》必中打擊低血量冒險者 */
  if ((cfg.magicMissileUses || 0) > 0) {
    const visible = targets
      .filter(t => getUnitDistance(mage, t) <= 24 && hasLineOfSightBetweenUnits(mage, t))
      .sort((a, b) => a.hp - b.hp);
    const victim = visible[0];
    if (victim) {
      cfg.magicMissileUses -= 1;
      let total = 0;
      const rolls = [];
      for (let i = 0; i < 4; i++) {
        const r = rollDie(4) + 1;
        total += r;
        rolls.push(r);
      }
      const applied = applyDamageToUnit(mage, victim, total, '力場', false, `《${mage.name}：魔法飛彈》`, { spellLevel: 2, suppressResistLog: true });
      playProjectileVfx({
        fromX: mage.x,
        fromY: mage.y,
        toX: victim.x,
        toY: victim.y,
        dmgType: '力場',
        skillName: '魔法飛彈',
        style: 'missile',
        volleyCount: 4
      });
      const mmNote = formatDamageModifierNote(battleState.lastDamageInfo);
      updateD20Display(
        applied,
        `${mage.name} · 魔法飛彈 (2環)`,
        `4 枚必中飛彈 (${rolls.join('+')}) ➔ ${victim.name}`,
        `必中造成 ${applied} 點力場傷害${mmNote}`,
        false,
        true
      );
      addCombatLog(
        `<span class="text-rose-400 font-bold">✨【${mage.name}】</span>施放 2 環《魔法飛彈》（${rolls.join('+')}），對【${victim.name}】造成 <b>${applied}</b> 點必中力場傷害${mmNote}！`,
        'border-rose-500 bg-rose-950/30'
      );
      mage.hasAction = false;
      renderAllBattleUI();
      await sleep(420);
      return true;
    }
  }
  return false;
}

async function tryDragonBreath(dragon, targets) {
  const bw = dragon.breathWeapon;
  if (!bw) return false;
  if (bw.needsRecharge) {
    const r = rollDie(6);
    if (r >= (bw.rechargeMin || 5)) {
      bw.needsRecharge = false;
      addCombatLog(`<span class="text-orange-300 font-bold">🔥【${dragon.name}】</span>的《${bw.name}》已完成充能（d6=${r}）！`, 'border-orange-500 bg-rose-950/30');
    } else {
      return false;
    }
  }

  let bestTarget = null;
  let bestArea = [];
  let bestVictims = [];
  for (const t of targets) {
    if (getUnitDistance(dragon, t) > (bw.range || 3) + 1) continue;
    const area = getAffectedTilesForAoe(dragon, { aoeShape: bw.aoeShape || 'cone15' }, t.x, t.y);
    const hits = getUniqueTargetsInArea(dragon, area, 'player');
    if (hits.length > bestVictims.length) {
      bestVictims = hits;
      bestTarget = t;
      bestArea = area;
    }
  }
  if (!bestTarget || bestVictims.length === 0) return false;

  bw.needsRecharge = true;
  const sharedDamage = rollDiceSet(bw.diceCount || 7, bw.diceSides || 6);
  playAoeSpellVfx({
    casterX: dragon.x,
    casterY: dragon.y,
    targetX: bestTarget.x,
    targetY: bestTarget.y,
    affectedTiles: bestArea,
    dmgType: bw.dmgType || '火焰',
    aoeShape: bw.aoeShape || 'cone15',
    skillName: bw.name
  });
  const shapeLabel = bw.aoeShape === 'line30' ? '30 呎直線' : bw.aoeShape === 'radius1' ? '5 呎半徑' : '15 呎錐形';
  const saveLabel = bw.saveStat === 'con' ? '體質' : bw.saveStat === 'wis' ? '感知' : bw.saveStat === 'str' ? '力量' : '敏捷';
  addCombatLog(
    `<span class="text-orange-400 font-black">🐉【${dragon.name}】</span>發動《${bw.name}》（${shapeLabel}，${bw.diceCount}d${bw.diceSides} ${bw.dmgType}傷，DC ${bw.saveDc} ${saveLabel}豁免）！`,
    'border-orange-500 bg-rose-950/40'
  );
  for (const victim of bestVictims) {
    if (!battleState.active || victim.hp <= 0 || victim.isDead) continue;
    await applySavingEffectOnTarget(dragon, victim, {
      name: bw.name,
      saveStat: bw.saveStat || 'dex',
      saveDc: bw.saveDc || 13,
      diceCount: bw.diceCount,
      diceSides: bw.diceSides,
      dmgType: bw.dmgType || '火焰',
      halfOnSave: true
    }, 0, sharedDamage);
  }
  dragon.hasAction = false;
  renderAllBattleUI();
  await sleep(450);
  return true;
}

async function tryBeholderRay(beholder, targets) {
  if (!beholder.beholderRays) return false;
  const visible = targets.filter(t => getUnitDistance(beholder, t) <= 12 && hasLineOfSightBetweenUnits(beholder, t));
  if (!visible.length) return false;
  const target = visible[Math.floor(Math.random() * visible.length)];
  const rayRoll = rollDie(4);
  const rayDmgTypes = { 1: '閃電', 2: '心靈', 3: '暗蝕', 4: '強酸' };
  playProjectileVfx({
    fromX: beholder.x,
    fromY: beholder.y,
    toX: target.x,
    toY: target.y,
    dmgType: rayDmgTypes[rayRoll] || '力場',
    skillName: '眼魔射線',
    style: 'beam'
  });
  if (rayRoll === 1) {
    addCombatLog(`<span class="text-fuchsia-400 font-bold">👁️【${beholder.name}】</span>發射《麻痺射線》鎖定【${target.name}】（DC 14 體質豁免）！`, 'border-fuchsia-500 bg-rose-950/30');
    await applySavingEffectOnTarget(beholder, target, {
      name: '眼魔麻痺射線', saveStat: 'con', saveDc: 14, diceCount: 0,
      applyStatus: { id: 'paralyzed', name: '⚡麻痺 (眼魔射線)', duration: 10, paralyzed: true, incapacitated: true, rooted: true, incomingAdvantage: true, meleeAutoCrit: true, strSaveAutoFail: true, dexSaveAutoFail: true, repeatSave: 'con', saveDc: 14 }
    });
  } else if (rayRoll === 2) {
    addCombatLog(`<span class="text-purple-400 font-bold">👁️【${beholder.name}】</span>發射《恐懼射線》鎖定【${target.name}】（DC 14 感知豁免）！`, 'border-purple-500 bg-rose-950/30');
    await applySavingEffectOnTarget(beholder, target, {
      name: '眼魔恐懼射線', saveStat: 'wis', saveDc: 14, diceCount: 0,
      applyStatus: { id: 'frightened', name: '恐懼 (眼魔射線)', duration: 10, frightened: true, repeatSave: 'wis', saveDc: 14 }
    });
  } else if (rayRoll === 3) {
    addCombatLog(`<span class="text-rose-400 font-bold">👁️【${beholder.name}】</span>發射《衰弱射線》鎖定【${target.name}】（DC 14 體質豁免，8d8 暗蝕）！`, 'border-rose-500 bg-rose-950/35');
    await applySavingEffectOnTarget(beholder, target, {
      name: '眼魔衰弱射線', saveStat: 'con', saveDc: 14, diceCount: 8, diceSides: 8, dmgType: '暗蝕', halfOnSave: true
    });
  } else {
    addCombatLog(`<span class="text-emerald-400 font-black">👁️【${beholder.name}】</span>發射《解離射線》鎖定【${target.name}】（DC 14 敏捷豁免，10d8 力場）！`, 'border-emerald-500 bg-rose-950/40');
    await applySavingEffectOnTarget(beholder, target, {
      name: '眼魔解離射線', saveStat: 'dex', saveDc: 14, diceCount: 10, diceSides: 8, dmgType: '力場', halfOnSave: false
    });
  }
  beholder.hasAction = false;
  renderAllBattleUI();
  await sleep(420);
  return true;
}

async function executeEnemyTurnBody(goblin, isSessionActive) {
  const incapacitated = isIncapacitated(goblin);
  await sleep(320);
  if (!isSessionActive()) return false;

  /* 1. 敵軍倒地（Prone）自動站起身（PHB p.190–191：消耗一半最大速度） */
  if (!incapacitated && hasCondition(goblin, 'prone') && !isMovementDisabled(goblin)) {
    const maxSpeed = getEffectiveSpeed(goblin);
    const standCost = Math.floor(maxSpeed / 2);
    if (maxSpeed > 0 && standCost > 0 && goblin.remainingMove >= standCost) {
      goblin.remainingMove = Math.max(0, Math.round((goblin.remainingMove - standCost) * 10) / 10);
      const proneStatus = goblin.statuses.find(s => s.id === 'prone' || s.prone);
      if (proneStatus) {
        if (['prone', 'grease_prone'].includes(proneStatus.id)) {
          goblin.statuses = goblin.statuses.filter(s => s !== proneStatus);
        } else {
          proneStatus.prone = false;
          proneStatus.attackDisadvantage = false;
        }
      }
      spawnFloatingText(goblin.x, goblin.y, '🧍 站起身', 'text-amber-300');
      addCombatLog(
        `<span class="text-rose-300 font-bold">🧍【${goblin.name}】</span>消耗一半速度（${standCost} 格移動力）站起身！`,
        'border-rose-500/60 bg-slate-900/75'
      );
      renderAllBattleUI();
      await sleep(220);
      if (!isSessionActive()) return false;
    }
  }

  /* 1.5 若敵軍施法單位身處《沉默術》領域且可移動，優先嘗試走出沉默範圍 */
  const isEnemySpellcaster = Boolean(goblin.healSpell || goblin.mageSpellcaster || isEnemyVerbalSpellAttack(goblin.attack));
  if (!incapacitated && isEnemySpellcaster && isUnitSilenced(goblin) && !isMovementDisabled(goblin) && (goblin.remainingMove || 0) >= 1) {
    const frightenedSources = hasCondition(goblin, 'frightened')
      ? (goblin.statuses || [])
        .filter(status => status.frightened || ['frightened', 'fear'].includes(status.id))
        .map(status => battleState.units.find(candidate => candidate.uid === status.sourceUid))
        .filter(src => src && !src.isDead && src.hp > 0 && hasLineOfSightBetweenUnits(goblin, src))
      : [];
    const escapeOptions = computeReachableTiles(goblin, goblin.remainingMove).filter(opt =>
      !isFootprintInSilenceZone(opt.x, opt.y, goblin.size) &&
      !frightenedSources.some(src =>
        getFootprintDistance(opt.x, opt.y, goblin.size, src.x, src.y, src.size) <
        getUnitDistance(goblin, src)
      )
    );
    if (escapeOptions.length > 0) {
      escapeOptions.sort((a, b) => a.dist - b.dist);
      const escapeStep = escapeOptions[0];
      const oaAttackers = getPathOpportunityAttackers(goblin, escapeStep.path);
      goblin.x = escapeStep.x;
      goblin.y = escapeStep.y;
      goblin.remainingMove = Math.max(0, Math.round((goblin.remainingMove - escapeStep.dist) * 10) / 10);
      playSfx('click');
      addCombatLog(
        `<span class="text-rose-300 font-bold">🔇【${goblin.name}】</span>嘗試脫離《沉默術》領域以恢復施法！`,
        'border-rose-500/60 bg-slate-900/75'
      );
      renderAllBattleUI();
      await sleep(240);
      if (!isSessionActive()) return false;

      for (const defender of oaAttackers) {
        if (!isSessionActive() || goblin.hp <= 0 || goblin.isDead) break;
        if (!defender.hasReaction || defender.hp <= 0 || defender.isDead) continue;
        const wantsOa = await promptPlayerOpportunityAttack(defender, goblin);
        if (!isSessionActive()) return false;
        if (wantsOa) {
          defender.hasReaction = false;
          const defSpec = defender.basicAttack || defender.meleeAttack || {
            name: '近戰借機', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍'
          };
          await resolveSingleAttack(defender, goblin, { ...defSpec, name: `${defSpec.name} (借機)`, isOpportunityAttack: true }, false, false);
          if (!isSessionActive()) return false;
          renderAllBattleUI();
          await sleep(320);
          if (!isSessionActive()) return false;
          if (checkBattleOutcome()) return false;
          if (goblin.hp <= 0 || goblin.isDead) return true;
        }
      }

      if (isSessionActive() && goblin.hp > 0 && !goblin.isDead) {
        await triggerZoneEffectsOnUnit(goblin, '移動踏入領域', escapeStep.path);
        if (!isSessionActive()) return false;
        renderAllBattleUI();
        if (checkBattleOutcome()) return false;
        if (goblin.hp <= 0 || goblin.isDead) return true;
      }
    }
  }

  if (goblin.healSpell && !incapacitated && !isUnitSilenced(goblin)) {
    const woundedAlly = battleState.units.find(u =>
      u.faction === 'enemy' && !u.isDead && u.hp > 0 && u.hp <= u.maxHp * 0.55 &&
      getUnitDistance(goblin, u) <= goblin.healSpell.range
    );
    if (woundedAlly) {
      const r = rollDiceSet(goblin.healSpell.diceCount || 1, goblin.healSpell.diceSides || 8);
      applyHealToUnit(goblin, woundedAlly, r.total + (goblin.healSpell.dmgMod || 3), goblin.healSpell.name);
      goblin.hasAction = false;
      renderAllBattleUI();
      await sleep(450);
      if (!isSessionActive()) return false;
      return true;
    }
  }

  const livingTargets = battleState.units.filter(u =>
    u.faction === 'player' && !u.isDead && u.hp > 0
  );
  if (livingTargets.length === 0) {
    return !checkBattleOutcome();
  }
  const targets = livingTargets.filter(target =>
    !isProhibitedHarmfulTarget(goblin, target) && !target.statuses?.some(s => s.ethereal)
  );
  if (targets.length === 0) {
    return true;
  }

  if (!incapacitated) {
    if (await tryMageBossSpell(goblin, targets)) {
      if (!isSessionActive()) return false;
      return !checkBattleOutcome();
    }
    if (!isSessionActive()) return false;
    if (await tryDragonBreath(goblin, targets)) {
      if (!isSessionActive()) return false;
      return !checkBattleOutcome();
    }
    if (!isSessionActive()) return false;
    if (await tryBeholderRay(goblin, targets)) {
      if (!isSessionActive()) return false;
      return !checkBattleOutcome();
    }
    if (!isSessionActive()) return false;
  }

  const rawAtkSpec = goblin.attack || { name: '猛擊', range: 1, atkMod: 4, diceCount: 1, diceSides: 6, dmgMod: 2, dmgType: '物理' };
  const silencedSpellBlocked = !incapacitated && isUnitSilenced(goblin) && isEnemyVerbalSpellAttack(rawAtkSpec);
  if (silencedSpellBlocked) {
    spawnFloatingText(goblin.x, goblin.y, '🔇 沉默禁法', 'text-slate-300');
    addCombatLog(
      `<span class="text-slate-300 font-bold">🔇【${goblin.name}】</span>仍處於《沉默術》範圍內，無法施放言語法術《${rawAtkSpec.name}》！`,
      'border-slate-500 bg-slate-900/75'
    );
    renderAllBattleUI();
    await sleep(240);
    if (!isSessionActive()) return false;
  }
  /* 若施法敵人仍無法脫離沉默，改用近戰法杖／短匕自衛（不施放法術） */
  const atkSpec = silencedSpellBlocked
    ? {
        name: '法杖揮擊 (沉默備用)',
        range: 1,
        atkMod: Math.max(1, (goblin.stats?.str || 0) + 2),
        diceCount: 1,
        diceSides: 4,
        dmgMod: Math.max(0, goblin.stats?.str || 0),
        dmgType: '鈍擊',
        isWeaponAttack: true
      }
    : rawAtkSpec;
  const attackableTargets = targets.filter(target =>
    canMakeFiveFootMeleeAttack(goblin, target, atkSpec)
  );
  if (attackableTargets.length === 0) {
    return true;
  }

  attackableTargets.sort((a, b) => {
    const da = getUnitDistance(goblin, a);
    const db = getUnitDistance(goblin, b);
    if (da !== db) return da - db;
    return a.hp - b.hp;
  });

  let chosenTarget = attackableTargets[0];
  let inRange = getUnitDistance(goblin, chosenTarget) <= atkSpec.range &&
    (atkSpec.range <= 1 || hasLineOfSightBetweenUnits(goblin, chosenTarget));

  /* 2. 敵軍被束縛／擒抱且無法攻擊範圍內目標時，消耗主要動作嘗試力量檢定掙脫 */
  const escapeStatus = !incapacitated && !inRange && goblin.hasAction
    ? goblin.statuses.find(s => (s.restrained || s.grappled || s.rooted) && s.escapeDc)
    : null;
  if (escapeStatus) {
    goblin.hasAction = false;
    const roll = rollDie(20);
    const total = roll + (goblin.stats?.str || 0);
    if (total >= escapeStatus.escapeDc) {
      goblin.statuses = goblin.statuses.filter(s => s !== escapeStatus);
      goblin.remainingMove = getEffectiveSpeed(goblin);
      spawnFloatingText(goblin.x, goblin.y, '⛓️ 掙脫成功！', 'text-amber-300');
      addCombatLog(
        `<span class="text-rose-300 font-bold">⛓️【${goblin.name}】</span>消耗主要動作進行力量檢定（${total} ≥ DC ${escapeStatus.escapeDc}），成功掙脫《${escapeStatus.name}》！`,
        'border-rose-400 bg-slate-900/75'
      );
    } else {
      spawnFloatingText(goblin.x, goblin.y, '⛓️ 掙脫失敗', 'text-slate-400');
      addCombatLog(
        `<span class="text-slate-300">⛓️【${goblin.name}】</span>消耗主要動作嘗試掙脫《${escapeStatus.name}》，力量檢定 ${total} < DC ${escapeStatus.escapeDc}，仍遭束縛！`,
        'border-slate-700 bg-slate-900/65'
      );
    }
    renderAllBattleUI();
    await sleep(260);
    if (!isSessionActive()) return false;
  }

  if (!inRange && !isMovementDisabled(goblin)) {
    const moveBudget = goblin.aggressiveDash ? goblin.remainingMove * 2 : goblin.remainingMove;
    const frightenedSources = hasCondition(goblin, 'frightened')
      ? (goblin.statuses || [])
        .filter(status => status.frightened || ['frightened', 'fear'].includes(status.id))
        .map(status => battleState.units.find(candidate => candidate.uid === status.sourceUid))
        .filter(src => src && !src.isDead && src.hp > 0 && hasLineOfSightBetweenUnits(goblin, src))
      : [];
    const reachable = computeReachableTiles(goblin, moveBudget).filter(opt =>
      !frightenedSources.some(src =>
        getFootprintDistance(opt.x, opt.y, goblin.size, src.x, src.y, src.size) <
        getUnitDistance(goblin, src)
      )
    );
    let bestStep = null;
    let bestScore = Infinity;

    for (const opt of reachable) {
      for (const t of attackableTargets) {
        const dist = getFootprintDistance(opt.x, opt.y, goblin.size, t.x, t.y, t.size);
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
      if (goblin.aggressiveDash && bestStep.opt.dist > goblin.remainingMove) {
        goblin.hasBonusAction = false;
        spawnFloatingText(goblin.x, goblin.y, '獸人侵略衝鋒！', 'text-rose-300');
      }
      goblin.remainingMove = Math.max(0, Math.round((goblin.remainingMove - bestStep.opt.dist) * 10) / 10);
      chosenTarget = bestStep.target;
      playSfx('click');
      renderAllBattleUI();
      await sleep(260);
      if (!isSessionActive()) return false;

      for (const defender of oaAttackers) {
        if (!isSessionActive() || goblin.hp <= 0 || goblin.isDead) break;
        if (!defender.hasReaction || defender.hp <= 0 || defender.isDead) continue;

        const wantsOa = await promptPlayerOpportunityAttack(defender, goblin);
        if (!isSessionActive()) return false;
        if (wantsOa) {
          defender.hasReaction = false;
          const defSpec = defender.basicAttack || defender.meleeAttack || {
            name: '近戰借機', range: 1, atkMod: 5, diceCount: 1, diceSides: 8, dmgMod: 3, dmgType: '揮砍'
          };
          await resolveSingleAttack(defender, goblin, { ...defSpec, name: `${defSpec.name} (借機)`, isOpportunityAttack: true }, false, false);
          if (!isSessionActive()) return false;
          renderAllBattleUI();
          await sleep(350);
          if (!isSessionActive()) return false;
          if (checkBattleOutcome()) return false;
          if (goblin.hp <= 0 || goblin.isDead) {
            return true;
          }
        }
      }

      if (isSessionActive() && goblin.hp > 0 && !goblin.isDead) {
        await triggerZoneEffectsOnUnit(goblin, '移動踏入領域', bestStep.opt.path);
        if (!isSessionActive()) return false;
        renderAllBattleUI();
        if (checkBattleOutcome()) return false;
        if (goblin.hp <= 0 || goblin.isDead) {
          return true;
        }
      }
    }
  }

  if (isSessionActive() && goblin.hp > 0 && !goblin.isDead && !incapacitated && goblin.hasAction) {
    const attackCount = goblin.statuses?.some(s => s.maxOneAttack)
      ? 1
      : Math.max(1, goblin.multiattackCount || 1);
    for (let swing = 1; swing <= attackCount; swing++) {
      if (!isSessionActive() || goblin.hp <= 0 || goblin.isDead) break;
      if (!chosenTarget || chosenTarget.hp <= 0 || chosenTarget.isDead) {
        const nextLiving = battleState.units
          .filter(u => u.faction === 'player' && !u.isDead && u.hp > 0 &&
            !isProhibitedHarmfulTarget(goblin, u) &&
            !u.statuses?.some(s => s.ethereal) &&
            getUnitDistance(goblin, u) <= atkSpec.range &&
            (atkSpec.range <= 1 || hasLineOfSightBetweenUnits(goblin, u)))
          .sort((a, b) => a.hp - b.hp)[0];
        if (!nextLiving) break;
        chosenTarget = nextLiving;
      }
      const distNow = getUnitDistance(goblin, chosenTarget);
      if (isEnemyVerbalSpellAttack(atkSpec) && isUnitSilenced(goblin)) {
        spawnFloatingText(goblin.x, goblin.y, '🔇 沉默禁法', 'text-slate-300');
        addCombatLog(
          `<span class="text-slate-300 font-bold">🔇【${goblin.name}】</span>踏入《沉默術》領域，言語法術《${atkSpec.name}》遭到中斷！`,
          'border-slate-500 bg-slate-900/75'
        );
        break;
      }
      if (distNow <= atkSpec.range && (atkSpec.range <= 1 || hasLineOfSightBetweenUnits(goblin, chosenTarget))) {
        const swingSpec = attackCount > 1
          ? { ...atkSpec, name: `${atkSpec.name} (${swing}/${attackCount})` }
          : atkSpec;
        const res = await resolveSingleAttack(goblin, chosenTarget, swingSpec, false, false);
        if (!isSessionActive()) return false;
        if (res.hit && isSessionActive() && chosenTarget.hp > 0 && !chosenTarget.isDead) {
          await resolveOnHitMonsterSave(goblin, chosenTarget, atkSpec);
          if (!isSessionActive()) return false;
        }
        renderAllBattleUI();
        await sleep(360);
        if (!isSessionActive()) return false;
        if (checkBattleOutcome()) return false;
      }
    }
  }

  if (!isSessionActive() || checkBattleOutcome()) return false;
  return true;
}

export async function runGoblinAI(goblin) {
  const sessionId = battleState.sessionId;
  const isSessionActive = () => battleState.active && battleState.sessionId === sessionId;
  if (!isSessionActive() || goblin.hp <= 0 || goblin.isDead) {
    if (isSessionActive()) advanceTurnIndex();
    return;
  }

  if (isIncapacitated(goblin) &&
    (goblin.statuses.some(status => status.stunned) || goblin.statuses.some(status => status.rooted))) {
    advanceTurnIndex();
    return;
  }

  let shouldAdvanceTurn = false;
  battleState.isAnimating = true;
  try {
    shouldAdvanceTurn = await executeEnemyTurnBody(goblin, isSessionActive);
  } catch (err) {
    console.error('[AI] 敵軍回合執行異常，已自動恢復並推進回合：', err);
    if (isSessionActive() && !checkBattleOutcome()) {
      shouldAdvanceTurn = true;
    }
  } finally {
    if (battleState.sessionId === sessionId) {
      battleState.isAnimating = false;
    }
  }
  if (shouldAdvanceTurn && isSessionActive()) {
    advanceTurnIndex();
  }
}
