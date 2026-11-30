import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const html = fs.readFileSync(path.join(root, 'd20_d_d_5e_2014.html'), 'utf8')

const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/)
if (!styleMatch) throw new Error('style not found')
const css = styleMatch[1].replace(/^ {4}/gm, '').trim() + '\n'

const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/)
if (!bodyMatch) throw new Error('body not found')
const bodyInner = bodyMatch[1].replace(/\s*<script>[\s\S]*<\/script>\s*$/, '\n').trim()

const scriptMatch = html.match(/<script>\s*([\s\S]*?)\s*<\/script>\s*<\/body>/)
if (!scriptMatch) throw new Error('script not found')
const script = scriptMatch[1].replace(/^ {4}/gm, '')

const FILE_OF = {
  soundEnabled: 'src/ui/audio.js',
  audioCtx: 'src/ui/audio.js',
  playSfx: 'src/ui/audio.js',
  toggleSound: 'src/ui/audio.js',

  toggleRulesModal: 'src/ui/modals.js',
  bindLongPress: 'src/ui/modals.js',
  openSkillDetailModal: 'src/ui/modals.js',
  closeSkillDetailModal: 'src/ui/modals.js',

  showToast: 'src/ui/hudView.js',
  formatStatusDuration: 'src/ui/hudView.js',
  updateD20Display: 'src/ui/hudView.js',
  spawnFloatingText: 'src/ui/hudView.js',
  addCombatLog: 'src/ui/hudView.js',
  renderInitiativeBar: 'src/ui/hudView.js',
  updateInspector: 'src/ui/hudView.js',
  renderActiveUnitPanel: 'src/ui/hudView.js',
  renderAllBattleUI: 'src/ui/hudView.js',
  initGameUI: 'src/ui/hudView.js',

  BOARD_SIZE: 'src/data/constants.js',
  DIFFICULTY_PRESETS: 'src/data/constants.js',
  PILLAR_PRESETS: 'src/data/constants.js',

  HERO_TEMPLATES: 'src/data/heroes.js',
  ENEMY_ROSTER: 'src/data/enemies.js',

  prepState: 'src/core/state.js',
  battleState: 'src/core/state.js',
  getCurrentUnit: 'src/core/state.js',
  isPillar: 'src/core/state.js',
  getUnitAt: 'src/core/state.js',
  getDownedHeroAt: 'src/core/state.js',

  rollDie: 'src/core/dice.js',
  rollDiceSet: 'src/core/dice.js',
  sleep: 'src/core/dice.js',

  chebyshevDist: 'src/core/geometry.js',
  formatMove: 'src/core/geometry.js',
  computeReachableTiles: 'src/core/geometry.js',
  getPathOpportunityAttackers: 'src/core/geometry.js',
  getLinePoints: 'src/core/geometry.js',
  hasLineOfSight: 'src/core/geometry.js',
  evaluateLineAndCover: 'src/core/geometry.js',
  getAoeShapeLabel: 'src/core/geometry.js',
  getAffectedTilesForAoe: 'src/core/geometry.js',

  selectDifficulty: 'src/ui/prepView.js',
  renderDifficultyButtons: 'src/ui/prepView.js',
  applyRecommendedBuild: 'src/ui/prepView.js',
  toggleHeroSelection: 'src/ui/prepView.js',
  toggleSkillSelection: 'src/ui/prepView.js',
  renderPrepCards: 'src/ui/prepView.js',
  returnToPrep: 'src/ui/prepView.js',

  advanceTurnIndex: 'src/core/combat.js',
  endCurrentUnitTurn: 'src/core/combat.js',
  checkBattleOutcome: 'src/core/combat.js',
  triggerZoneEffectsOnUnit: 'src/core/combat.js',
  startUnitTurn: 'src/core/combat.js',
  startBattle: 'src/core/combat.js',
  canUseSkill: 'src/core/combat.js',
  computeValidTargetTiles: 'src/core/combat.js',
  selectActionMode: 'src/core/combat.js',
  undoPlayerMove: 'src/core/combat.js',
  consumeSkillResources: 'src/core/combat.js',
  finishPlayerStep: 'src/core/combat.js',
  applyDamageToUnit: 'src/core/combat.js',
  applyHealToUnit: 'src/core/combat.js',
  resolveSingleAttack: 'src/core/combat.js',
  applySavingEffectOnTarget: 'src/core/combat.js',
  skillOrName: 'src/core/combat.js',
  executePlayerAbilityOnTile: 'src/core/combat.js',
  promptPlayerOpportunityAttack: 'src/core/combat.js',

  handleTileClick: 'src/ui/boardView.js',
  getUnitStatusAuraClass: 'src/ui/boardView.js',
  renderBoard: 'src/ui/boardView.js',
  updateAoeHoverPreview: 'src/ui/boardView.js',

  runGoblinAI: 'src/core/ai.js',
}

const KEYWORDS = new Set(`if else return const let var function async await new true false null undefined this for while of in try catch throw typeof instanceof switch case break continue default class export import from void yield do finally debugger with super delete`.split(/\s+/))

function scanStatementEnd(code, i) {
  const isFn = /^(?:async\s+function|function)\b/.test(code.slice(i))
  const frames = [{ kind: 'code', depth: 0 }]
  let braceSeen = false
  let k = i
  while (k < code.length && frames.length) {
    const frame = frames[frames.length - 1]
    const c = code[k]
    const n = code[k + 1]
    if (frame.kind === 'line') {
      if (c === '\n') frames.pop()
      k++
      continue
    }
    if (frame.kind === 'block') {
      if (c === '*' && n === '/') { frames.pop(); k += 2; continue }
      k++
      continue
    }
    if (frame.kind === 'str') {
      if (c === '\\') { k += 2; continue }
      if (c === frame.quote) frames.pop()
      k++
      continue
    }
    if (frame.kind === 'tpl') {
      if (c === '\\') { k += 2; continue }
      if (c === '`') { frames.pop(); k++; continue }
      if (c === '$' && n === '{') {
        frames.push({ kind: 'code', depth: 0, interp: true })
        k += 2
        continue
      }
      k++
      continue
    }
    if (c === '/' && n === '/') { frames.push({ kind: 'line' }); k += 2; continue }
    if (c === '/' && n === '*') { frames.push({ kind: 'block' }); k += 2; continue }
    if (c === "'" || c === '"') { frames.push({ kind: 'str', quote: c }); k++; continue }
    if (c === '`') { frames.push({ kind: 'tpl' }); k++; continue }
    if (c === '(' || c === '[' || c === '{') {
      if (c === '{') braceSeen = true
      frame.depth++
      k++
      continue
    }
    if (c === ')' || c === ']' || c === '}') {
      if (frame.interp && frame.depth === 0 && c === '}') {
        frames.pop()
        k++
        continue
      }
      frame.depth--
      k++
      if (isFn && braceSeen && frames.length === 1 && frames[0].depth === 0) return k
      continue
    }
    if (!isFn && c === ';' && frames.length === 1 && frame.depth === 0) return k + 1
    k++
  }
  return k
}

function parseTopLevel(code) {
  const stmts = []
  let i = 0
  let pending = ''
  while (i < code.length) {
    let j = i
    while (j < code.length && /\s/.test(code[j])) j++
    if (j >= code.length) break
    if (code.startsWith('//', j) || code.startsWith('/*', j)) {
      const end = code.startsWith('//', j)
        ? (code.indexOf('\n', j) < 0 ? code.length : code.indexOf('\n', j) + 1)
        : (code.indexOf('*/', j + 2) < 0 ? code.length : code.indexOf('*/', j + 2) + 2)
      pending += code.slice(i, end)
      i = end
      continue
    }
    const header = code.slice(j, j + 48)
    let name = null
    const asyncFn = /^async\s+function\s+([A-Za-z0-9_$]+)/.exec(header)
    const fn = /^function\s+([A-Za-z0-9_$]+)/.exec(header)
    const decl = /^(?:const|let|var)\s+([A-Za-z0-9_$]+)/.exec(header)
    if (asyncFn) name = asyncFn[1]
    else if (fn) name = fn[1]
    else if (decl) name = decl[1]
    const end = scanStatementEnd(code, j)
    const text = (pending + code.slice(i, end)).trim()
    pending = ''
    stmts.push({ name, text })
    i = end
  }
  return stmts.filter(s => s.text)
}

function collectRefs(code, ownNames) {
  const refs = new Set()
  const frames = [{ kind: 'code', depth: 0 }]
  let i = 0
  while (i < code.length && frames.length) {
    const frame = frames[frames.length - 1]
    const c = code[i]
    const n = code[i + 1]
    if (frame.kind === 'line') {
      if (c === '\n') frames.pop()
      i++
      continue
    }
    if (frame.kind === 'block') {
      if (c === '*' && n === '/') { frames.pop(); i += 2; continue }
      i++
      continue
    }
    if (frame.kind === 'str') {
      if (c === '\\') { i += 2; continue }
      if (c === frame.quote) frames.pop()
      i++
      continue
    }
    if (frame.kind === 'tpl') {
      if (c === '\\') { i += 2; continue }
      if (c === '`') { frames.pop(); i++; continue }
      if (c === '$' && n === '{') {
        frames.push({ kind: 'code', depth: 0, interp: true })
        i += 2
        continue
      }
      i++
      continue
    }
    if (c === '/' && n === '/') { frames.push({ kind: 'line' }); i += 2; continue }
    if (c === '/' && n === '*') { frames.push({ kind: 'block' }); i += 2; continue }
    if (c === "'" || c === '"') { frames.push({ kind: 'str', quote: c }); i++; continue }
    if (c === '`') { frames.push({ kind: 'tpl' }); i++; continue }
    if (c === '(' || c === '[' || c === '{') { frame.depth++; i++; continue }
    if (c === ')' || c === ']' || c === '}') {
      if (frame.interp && frame.depth === 0 && c === '}') { frames.pop(); i++; continue }
      frame.depth--
      i++
      continue
    }
    if (frame.kind === 'code' && /[A-Za-z_$]/.test(c)) {
      let j = i + 1
      while (j < code.length && /[A-Za-z0-9_$]/.test(code[j])) j++
      const name = code.slice(i, j)
      let b = i - 1
      while (b >= 0 && /[ \t]/.test(code[b])) b--
      let a = j
      while (a < code.length && /[ \t]/.test(code[a])) a++
      const before = code[b]
      const after = code[a]
      if (before !== '.' && after !== ':' && !KEYWORDS.has(name) && FILE_OF[name] && !ownNames.has(name)) {
        refs.add(name)
      }
      i = j
      continue
    }
    i++
  }
  return refs
}

const stmts = parseTopLevel(script)
const unknown = stmts.filter(s => !s.name || !FILE_OF[s.name])
console.log('statements', stmts.length)
console.log('unknown', unknown.map(s => (s.name || s.text.slice(0, 80).replace(/\s+/g, ' '))))

const byFile = new Map()
for (const [name, file] of Object.entries(FILE_OF)) {
  if (!byFile.has(file)) byFile.set(file, [])
  const stmt = stmts.find(s => s.name === name)
  if (!stmt) throw new Error('missing statement ' + name)
  byFile.get(file).push(stmt)
}

const headers = {
  'src/data/constants.js': '棋盤尺寸、難度編制與石柱佈局。',
  'src/data/heroes.js': '十二職業 Lv.3 英雄模板（PHB 射程、幾何與效果）。',
  'src/data/enemies.js': '普通難度哥布林敵軍編制。',
  'src/core/state.js': '整備與戰鬥的共享可變狀態，以及棋盤佔位查詢。',
  'src/core/dice.js': 'D&D 5e 擲骰與短暫等待。',
  'src/core/geometry.js': '距離、視線、掩體、移動範圍與法術作用幾何。',
  'src/core/combat.js': '動作經濟、攻擊、豁免、傷害與玩家技能結算。',
  'src/core/ai.js': '敵軍回合行動。',
  'src/ui/audio.js': 'Web Audio 合成音效。',
  'src/ui/prepView.js': '戰前組隊與難度選擇畫面。',
  'src/ui/boardView.js': '16×16 棋盤渲染、範圍預覽與格子點擊。',
  'src/ui/hudView.js': '先攻條、骰盅、檢視器、行動面板與戰鬥日誌。',
  'src/ui/modals.js': '規則手冊、技能典籍與長按互動。',
}

for (const [file, parts] of byFile) {
  const own = new Set(parts.map(p => p.name))
  const body = parts.map(p => {
    const exported = p.text.replace(
      /^(\s*)(async\s+function|function|const|let|var)\b/m,
      '$1export $2'
    )
    return exported.trim()
  }).join('\n\n')
  const refs = collectRefs(body, own)
  const grouped = new Map()
  for (const name of refs) {
    const target = FILE_OF[name]
    if (!grouped.has(target)) grouped.set(target, [])
    grouped.get(target).push(name)
  }
  const fromDir = path.dirname(file)
  const imports = [...grouped.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([target, names]) => {
      let rel = path.relative(fromDir, target).split(path.sep).join('/')
      if (!rel.startsWith('.')) rel = './' + rel
      names.sort()
      return `import { ${names.join(', ')} } from '${rel}';`
    })
    .join('\n')
  const out = `/** ${headers[file]} */\n${imports ? imports + '\n\n' : ''}${body}\n`
  const abs = path.join(root, file)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, out)
  console.log('wrote', file, 'exports', parts.length, 'imports', refs.size)
}

fs.writeFileSync(path.join(root, 'src/style.css'), css)

const index = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>暗影地牢：D20 戰棋試煉 (D&D 5e Lv.3)</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=Noto+Sans+TC:wght@400;500;700;900&display=swap" rel="stylesheet" />
</head>
<body class="min-h-screen flex flex-col">
${bodyInner}
  <script type="module" src="/src/main.js"></script>
</body>
</html>
`
fs.writeFileSync(path.join(root, 'index.html'), index)
console.log('index + css written')
