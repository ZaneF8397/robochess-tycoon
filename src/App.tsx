import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import {
  AudioLines, BatteryCharging, Bot, ChevronDown, ChevronUp, CircleHelp, Cpu,
  Download, FileClock, History, Layers3, MousePointerClick, Play, Plus,
  RotateCcw, Save, ShoppingCart, Sparkles, Timer, Volume2, VolumeX, X,
} from 'lucide-react'
import { chooseBotMove, getChip, logicChips } from './ruleEngine'
import { chooseOpponentMove, opponents } from './opponents'
import { createDefaultSave, decodeSave, encodeSave, getOfflineEarnings, loadSave, resetSave, saveGame } from './saveManager'
import { playSound } from './soundEffects'
import type { MatchRecord, PlayMode, Result, SaveData, ThoughtEntry } from './types'
import './App.css'

const pieceGlyph: Record<string, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟\uFE0E',
}
const autoPlayCosts = [250, 1000, 4000, 16000] as const
const autoPlayIntervals = [0, 12, 8, 5, 3] as const
const yieldCoreCosts = [800, 6000, 45000, 350000, 2800000] as const
const yieldCoreMultipliers = [1, 1.1, 1.25, 1.45, 1.75, 2.15] as const
const memorySlotsMax = 12
const chipCategories = [...new Set(logicChips.map((chip) => chip.category))]

function memorySlotCost(currentSlots: number): number {
  return Math.round(400 * 2.15 ** (currentSlots - 2))
}

function formatNumber(number: number): string {
  return Math.floor(number).toLocaleString('en-US')
}

function gameReason(game: Chess): string {
  if (game.isCheckmate()) return 'Checkmate'
  if (game.isStalemate()) return 'Stalemate'
  if (game.isThreefoldRepetition()) return 'Threefold repetition'
  if (game.isInsufficientMaterial()) return 'Insufficient material'
  if (game.isDraw()) return '50-move rule / draw'
  return 'Move limit'
}

function makeRecord(game: Chess, opponent: string, result: Result, credits: number): MatchRecord {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    opponent, result, reason: gameReason(game), moves: game.history().length,
    pgn: game.pgn(), credits, date: Date.now(),
  }
}

function outcome(game: Chess, botColor: 'w' | 'b' = 'w'): Result {
  if (!game.isGameOver()) return 'draw'
  if (!game.isCheckmate()) return 'draw'
  return game.turn() === botColor ? 'loss' : 'win'
}

function rollingCreditsPerSecond(matches: MatchRecord[], opponentPayout: number, autoPlayLevel: number, yieldCoreLevel: number): number {
  if (autoPlayLevel <= 0) return 0
  const recent = matches.filter((match) => match.opponent !== 'YOU (TEST)').slice(0, 10)
  const recordedCredits = recent.reduce((sum, match) => sum + match.credits, 0)
  const recordedMoves = recent.reduce((sum, match) => sum + match.moves, 0)
  const priorMatches = 3
  const expectedCreditsPerMatch = opponentPayout * (0.85 * 0.25 + 0.077 + 0.073 * 0.1) * yieldCoreMultipliers[yieldCoreLevel]
  const creditsPerMove = (recordedCredits + expectedCreditsPerMatch * priorMatches) / (recordedMoves + 120 * priorMatches)
  return Math.max(0, creditsPerMove / autoPlayIntervals[autoPlayLevel])
}

function RobotAvatar({ level }: { level: number }) {
  return (
    <svg className={`robot-avatar robot-level-${Math.min(level, 4)}`} viewBox="0 0 48 48" role="img" aria-label="RoboChess pixel robot">
      <path d="M22 3h4v5h-4zM11 12h26v23H11zM7 17h4v13H7zM37 17h4v13h-4zM16 35h5v7h-5zM27 35h5v7h-5z" fill="#75808f" />
      <path d="M15 16h18v14H15z" fill="#202630" />
      <path d="M18 20h4v4h-4zM27 20h4v4h-4z" className="robot-eye" />
      <path d="M20 27h8v2h-8z" fill="#10151b" />
      {level > 1 && <path d="M8 10h6v4H8zM34 10h6v4h-6zM20 7h8v3h-8z" fill="#d89a40" />}
      {level > 2 && <path d="M4 35h8v4H4zM36 35h8v4h-8z" fill="#39ff14" />}
      {level > 3 && <path d="M18 3h12v3H18zM2 21h5v4H2zM41 21h5v4h-5z" fill="#71d5ff" />}
    </svg>
  )
}

function ChessBoard({
  fen, selected, targets, lastMove, flipped, onSquareClick,
}: {
  fen: string
  selected: string | null
  targets: string[]
  lastMove: string[]
  flipped: boolean
  onSquareClick: (square: Square) => void
}) {
  const game = useMemo(() => new Chess(fen), [fen])
  const board = game.board()
  const ranks = flipped ? [...board].reverse() : board
  return (
    <div className="board-frame">
      <div className="board-files board-files-top">{(flipped ? 'hgfedcba' : 'abcdefgh').split('').map((file) => <span key={file}>{file}</span>)}</div>
      <div className="board-row">
        <div className="board-ranks">{(flipped ? '12345678' : '87654321').split('').map((rank) => <span key={rank}>{rank}</span>)}</div>
        <div className="chessboard">
          {ranks.map((row, rowIndex) => {
            const cells = flipped ? [...row].reverse() : row
            return cells.map((piece, colIndex) => {
              const file = flipped ? 7 - colIndex : colIndex
              const rank = flipped ? rowIndex + 1 : 8 - rowIndex
              const square = `${'abcdefgh'[file]}${rank}` as Square
              const isLight = (file + rank) % 2 === 0
              const isTarget = targets.includes(square)
              const isLast = lastMove.includes(square)
              return (
                <button
                  type="button"
                  aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
                  key={square}
                  className={`square ${isLight ? 'light' : 'dark'} ${selected === square ? 'selected' : ''} ${isTarget ? 'target' : ''} ${isLast ? 'last-move' : ''}`}
                  onClick={() => onSquareClick(square)}
                >
                  {piece && <span className={`chess-piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`}>{pieceGlyph[`${piece.color}${piece.type}`]}</span>}
                  {isTarget && !piece && <i className="move-dot" />}
                  {isTarget && piece && <i className="capture-ring" />}
                </button>
              )
            })
          })}
        </div>
        <div className="board-ranks">{(flipped ? '12345678' : '87654321').split('').map((rank) => <span key={rank}>{rank}</span>)}</div>
      </div>
      <div className="board-files">{(flipped ? 'hgfedcba' : 'abcdefgh').split('').map((file) => <span key={file}>{file}</span>)}</div>
    </div>
  )
}

function App() {
  const [bootstrap] = useState(() => {
    const data = loadSave()
    const offline = getOfflineEarnings(data)
    const restored = { ...data, credits: data.credits + offline.credits, lastActiveTimestamp: Date.now() }
    return { data: restored, offline }
  })
  const [save, setSave] = useState<SaveData>(bootstrap.data)
  const [fen, setFen] = useState(() => new Chess().fen())
  const gameRef = useRef<Chess>(new Chess())
  const opponentId = save.opponentId
  const [opponentPreviewId, setOpponentPreviewId] = useState(save.opponentId)
  const [mode, setMode] = useState<PlayMode>('idle')
  const [humanColor, setHumanColor] = useState<'w' | 'b'>('w')
  const [selected, setSelected] = useState<string | null>(null)
  const [lastMove, setLastMove] = useState<string[]>([])
  const [thoughts, setThoughts] = useState<ThoughtEntry[]>([])
  const [turnCount, setTurnCount] = useState(0)
  const [moveRewardCount, setMoveRewardCount] = useState(0)
  const [showOffline, setShowOffline] = useState(bootstrap.offline.credits > 0)
  const [showSave, setShowSave] = useState(false)
  const [historyRecord, setHistoryRecord] = useState<MatchRecord | null>(null)
  const [saveText, setSaveText] = useState('')
  const [saveNotice, setSaveNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const [muted, setMuted] = useState(false)
  const [draggedChip, setDraggedChip] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'shop' | 'matches'>('shop')
  const [notice, setNotice] = useState('')
  const finishTimer = useRef<number | undefined>(undefined)
  const entryId = useRef(0)
  const styleBonus = useRef(false)
  const selectedChip = useMemo(() => new Set(save.unlockedChips), [save.unlockedChips])
  const activeOpponent = opponents.find((item) => item.id === opponentId) ?? opponents[0]
  const previewOpponent = opponents.find((item) => item.id === opponentPreviewId) ?? activeOpponent
  const previewOpponentUnlocked = save.unlockedOpponents.includes(previewOpponent.id)
  const currentGame = useMemo(() => new Chess(fen), [fen])
  const gameMoves = currentGame.moves({ verbose: true })
  const targets = selected ? gameMoves.filter((move) => move.from === selected).map((move) => move.to) : []
  const humanTurn = mode === 'human' && currentGame.turn() === humanColor
  const matchComplete = currentGame.isGameOver() || currentGame.history().length >= 180
  const nextMoveLabel = humanTurn ? 'YOUR MOVE REQUIRED' : mode === 'human' ? 'PLAY BOT RESPONSE' : 'PLAY NEXT MOVE'
  const totalGames = save.stats.wins + save.stats.draws + save.stats.losses
  const winRate = totalGames ? Math.round((save.stats.wins / totalGames) * 100) : 0
  const robotLevel = Math.min(4, Math.floor(save.unlockedChips.length / 3) + Math.max(0, save.memorySlots - 2))
  const clockLabel = mode === 'human'
    ? 'TEST SESSION'
    : save.autoPlayLevel > 0
      ? `AUTO-PRESS · ${autoPlayIntervals[save.autoPlayLevel]} SEC / MOVE`
      : 'MANUAL STEP · CLICK TO PLAY'

  useEffect(() => {
    saveGame(save)
  }, [save])

  useEffect(() => {
    const timer = window.setInterval(() => saveGame(save), 15000)
    return () => window.clearInterval(timer)
  }, [save])

  const addThought = useCallback((rule: string, san: string, note?: string) => {
    const entry: ThoughtEntry = { id: entryId.current++, turn: gameRef.current.history().length, rule, san, note }
    setThoughts((previous) => [...previous.slice(-11), entry])
  }, [])

  const setPosition = useCallback((game: Chess) => {
    setFen(game.fen())
    const previous = game.history({ verbose: true }).at(-1)
    if (previous) setLastMove([previous.from, previous.to])
  }, [])

  const pushRecord = useCallback((game: Chess, result: Result, credits: number, label: string, countStats = true) => {
    const record = makeRecord(game, label, result, credits)
    setSave((previous) => {
      const stats = countStats ? { ...previous.stats, [result === 'win' ? 'wins' : result === 'draw' ? 'draws' : 'losses']: previous.stats[result === 'win' ? 'wins' : result === 'draw' ? 'draws' : 'losses'] + 1 } : previous.stats
      const matches = [record, ...previous.matches].slice(0, 50)
      return {
        ...previous, credits: previous.credits + credits, stats, matches,
        averageCreditsPerSecond: rollingCreditsPerSecond(matches, activeOpponent.payout, save.autoPlayLevel, save.yieldCoreLevel),
      }
    })
    return record
  }, [activeOpponent.payout, save.autoPlayLevel, save.yieldCoreLevel])

  const finishGame = useCallback((game: Chess, testMode: boolean) => {
    const result = outcome(game, testMode ? (humanColor === 'w' ? 'b' : 'w') : 'w')
    const basePayout = result === 'win' ? activeOpponent.payout : result === 'draw' ? activeOpponent.payout * 0.25 : activeOpponent.payout * 0.1
    const earned = testMode ? 0 : Math.floor(basePayout * (styleBonus.current ? 1.25 : 1) * yieldCoreMultipliers[save.yieldCoreLevel])
    const label = testMode ? 'YOU (TEST)' : activeOpponent.name
    pushRecord(game, result, earned, label, true)
    const resultText = testMode ? `${result.toUpperCase()} · TEST` : `${result.toUpperCase()} · +${earned} CC`
    addThought('MATCH END', gameReason(game), resultText)
    if (!muted && (result === 'win' || game.isCheckmate())) playSound('win')
    gameRef.current = game
    setPosition(game)
    if (testMode) {
      setMode('idle')
      setNotice(`Test match complete: ${result}. Idle training resumed.`)
    }
    if (finishTimer.current) window.clearTimeout(finishTimer.current)
    finishTimer.current = window.setTimeout(() => {
      const fresh = new Chess()
      gameRef.current = fresh
      styleBonus.current = false
      setLastMove([])
      setPosition(fresh)
    }, 1200)
  }, [activeOpponent, addThought, humanColor, muted, pushRecord, save.yieldCoreLevel, setPosition])

  const advanceOneMove = useCallback((source: 'manual' | 'auto') => {
    const game = gameRef.current
    if (!game || game.isGameOver() || game.history().length >= 180) return
    if (mode === 'human' && game.turn() === humanColor) return
    if (game.turn() === 'w' || mode === 'human') {
      const choice = chooseBotMove(game, save.activeRules)
      game.move(choice.move)
      const ruleName = choice.ruleId === 'random'
        ? 'Random fallback'
        : `Rule #${save.activeRules.indexOf(choice.ruleId) + 1} · ${getChip(choice.ruleId)?.name ?? choice.ruleId}`
      addThought(ruleName, choice.move)
      if (choice.ruleId === 'bongcloud' && choice.move === 'Ke2') styleBonus.current = true
      if (!muted) {
        playSound('move')
        if (choice.ruleId !== 'random') playSound('rule')
      }
    } else {
      const reply = chooseOpponentMove(game, opponentId)
      game.move({ from: reply.from, to: reply.to, promotion: reply.promotion })
      addThought(activeOpponent.name, reply.san, 'opponent reply')
      if (!muted) playSound('move')
    }
    setTurnCount((count) => count + 1)
    if (source === 'manual') {
      setSave((previous) => ({ ...previous, credits: previous.credits + 1 }))
      setMoveRewardCount((count) => count + 1)
    }
    setPosition(game)
    if (game.isGameOver() || game.history().length >= 180) finishGame(game, mode === 'human')
  }, [activeOpponent.name, addThought, finishGame, humanColor, mode, muted, opponentId, save.activeRules, setPosition])

  useEffect(() => {
    if (mode !== 'idle' || save.autoPlayLevel === 0) return
    const timer = window.setInterval(() => advanceOneMove('auto'), autoPlayIntervals[save.autoPlayLevel] * 1000)
    return () => window.clearInterval(timer)
  }, [advanceOneMove, mode, save.autoPlayLevel])

  useEffect(() => () => {
    if (finishTimer.current) window.clearTimeout(finishTimer.current)
  }, [])

  const movePiece = (from: string, to: string) => {
    const game = gameRef.current
    if (mode !== 'human' || game.turn() !== humanColor) return
    try {
      const played = game.move({ from, to, promotion: 'q' })
      if (!muted) playSound('move')
      addThought('YOU (TEST)', played.san, 'human override')
      setSelected(null)
      setPosition(game)
      if (game.isGameOver() || game.history().length >= 180) finishGame(game, true)
    } catch {
      setSelected(null)
    }
  }

  const handleSquareClick = (square: Square) => {
    const game = gameRef.current
    if (mode !== 'human' || game.turn() !== humanColor) return
    if (selected && targets.includes(square)) {
      movePiece(selected, square)
      return
    }
    const piece = game.get(square)
    if (piece?.color === humanColor) setSelected(square)
    else setSelected(null)
  }

  const startTest = () => {
    if (finishTimer.current) window.clearTimeout(finishTimer.current)
    const game = new Chess()
    gameRef.current = game
    styleBonus.current = false
    setMode('human')
    setSelected(null)
    setLastMove([])
    setThoughts([])
    setPosition(game)
    setNotice(`Idle farming paused. You are playing ${humanColor === 'w' ? 'White' : 'Black'} against your own rule stack.`)
  }

  const resumeIdle = () => {
    if (finishTimer.current) window.clearTimeout(finishTimer.current)
    gameRef.current = new Chess()
    styleBonus.current = false
    setMode('idle')
    setSelected(null)
    setLastMove([])
    setPosition(gameRef.current)
    setNotice('Idle sparring resumed.')
  }

  const buyChip = (id: string) => {
    const chip = getChip(id)
    if (!chip || selectedChip.has(id)) return
    if (save.credits < chip.cost) {
      setNotice('Not enough Compute Credits for that chip.')
      return
    }
    setSave((previous) => ({ ...previous, credits: previous.credits - chip.cost, unlockedChips: [...previous.unlockedChips, id] }))
    if (!muted) playSound('purchase')
    setNotice(`${chip.name} acquired. Add it to the active priority stack.`)
  }

  const upgradeMemory = () => {
    const cost = memorySlotCost(save.memorySlots)
    if (save.memorySlots >= memorySlotsMax) return
    if (save.credits < cost) {
      setNotice(`Memory expansion costs ${cost} CC.`)
      return
    }
    setSave((previous) => ({ ...previous, credits: previous.credits - cost, memorySlots: previous.memorySlots + 1 }))
    if (!muted) playSound('purchase')
    setNotice(`Memory expanded to ${save.memorySlots + 1} priority slots.`)
  }

  const upgradeAutoPlay = () => {
    const level = save.autoPlayLevel
    if (level >= autoPlayCosts.length) return
    const cost = autoPlayCosts[level]
    if (save.credits < cost) {
      setNotice(`Auto-play relay upgrade costs ${cost} CC.`)
      return
    }
    const nextLevel = level + 1
    setSave((previous) => ({
      ...previous,
      credits: previous.credits - cost,
      autoPlayLevel: nextLevel,
      averageCreditsPerSecond: rollingCreditsPerSecond(previous.matches, activeOpponent.payout, nextLevel, previous.yieldCoreLevel),
    }))
    if (!muted) playSound('purchase')
    setNotice(`Auto-press relay installed. One move will play every ${autoPlayIntervals[nextLevel]} seconds.`)
  }

  const upgradeYieldCore = () => {
    const level = save.yieldCoreLevel
    if (level >= yieldCoreCosts.length) return
    const cost = yieldCoreCosts[level]
    if (save.credits < cost) {
      setNotice(`Yield Core MK.${level + 1} costs ${formatNumber(cost)} CC.`)
      return
    }
    const nextLevel = level + 1
    setSave((previous) => ({
      ...previous,
      credits: previous.credits - cost,
      yieldCoreLevel: nextLevel,
      averageCreditsPerSecond: rollingCreditsPerSecond(previous.matches, activeOpponent.payout, previous.autoPlayLevel, nextLevel),
    }))
    if (!muted) playSound('purchase')
    setNotice(`Yield Core MK.${nextLevel} online · match payouts increased.`)
  }

  const changeOpponent = (id: string) => {
    const opponent = opponents.find((item) => item.id === id)
    if (!opponent || !save.unlockedOpponents.includes(id)) return
    setOpponentPreviewId(id)
    setSave((previous) => ({
      ...previous,
      opponentId: id,
      averageCreditsPerSecond: rollingCreditsPerSecond(previous.matches, opponent.payout, previous.autoPlayLevel, previous.yieldCoreLevel),
    }))
  }

  const unlockOrSelectOpponent = () => {
    if (previewOpponentUnlocked) {
      if (previewOpponent.id !== save.opponentId) {
        changeOpponent(previewOpponent.id)
        setNotice(`${previewOpponent.name} selected for training.`)
      }
      return
    }
    if (save.credits < previewOpponent.unlockCost) {
      setNotice(`${previewOpponent.name} requires ${formatNumber(previewOpponent.unlockCost)} CC to unlock.`)
      return
    }
    setSave((previous) => ({
      ...previous,
      credits: previous.credits - previewOpponent.unlockCost,
      opponentId: previewOpponent.id,
      unlockedOpponents: [...previous.unlockedOpponents, previewOpponent.id],
      averageCreditsPerSecond: rollingCreditsPerSecond(
        previous.matches, previewOpponent.payout, previous.autoPlayLevel, previous.yieldCoreLevel,
      ),
    }))
    setOpponentPreviewId(previewOpponent.id)
    if (!muted) playSound('purchase')
    setNotice(`${previewOpponent.name} unlocked and assigned to the training bay.`)
  }
  const addRule = (id: string) => {
    if (save.activeRules.includes(id)) {
      setSave((previous) => ({ ...previous, activeRules: previous.activeRules.filter((rule) => rule !== id) }))
    } else if (save.activeRules.length >= save.memorySlots) {
      setNotice('No free memory slot. Upgrade RAM or remove an active rule first.')
    } else {
      setSave((previous) => ({ ...previous, activeRules: [...previous.activeRules, id] }))
    }
  }

  const reorderRule = (id: string, targetId: string) => {
    if (id === targetId) return
    setSave((previous) => {
      const rules = [...previous.activeRules]
      const from = rules.indexOf(id)
      const to = rules.indexOf(targetId)
      if (from < 0 || to < 0) return previous
      rules.splice(to, 0, rules.splice(from, 1)[0])
      return { ...previous, activeRules: rules }
    })
  }

  const shiftRule = (id: string, delta: number) => {
    setSave((previous) => {
      const rules = [...previous.activeRules]
      const index = rules.indexOf(id)
      const target = index + delta
      if (index < 0 || target < 0 || target >= rules.length) return previous
      ;[rules[index], rules[target]] = [rules[target], rules[index]]
      return { ...previous, activeRules: rules }
    })
  }

  const importSave = () => {
    setSaveError('')
    try {
      const imported = decodeSave(saveText)
      setSave(imported)
      setOpponentPreviewId(imported.opponentId)
      setSaveNotice('Save imported successfully.')
      setSaveText('')
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Invalid save data.')
    }
  }

  const downloadSave = () => {
    const backup = { ...save, lastActiveTimestamp: Date.now() }
    const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(file)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'robochess-tycoon-backup.json'
    anchor.click()
    URL.revokeObjectURL(url)
    setSaveNotice('Backup downloaded.')
  }

  const copySave = async () => {
    try {
      await navigator.clipboard.writeText(encodeSave(save))
      setSaveNotice('Compressed save string copied to clipboard.')
    } catch {
      setSaveText(encodeSave(save))
      setSaveNotice('Clipboard unavailable. Save string selected below for manual copy.')
    }
  }

  const hardReset = () => {
    if (!window.confirm('Erase all RoboChess progress and start over?')) return
    resetSave()
    const fresh = createDefaultSave()
    setSave(fresh)
    setOpponentPreviewId(fresh.opponentId)
    setThoughts([])
    gameRef.current = new Chess()
    setPosition(gameRef.current)
    setSaveNotice('Progress reset. Mk. I is ready.')
  }

  const sortedChips = useMemo(() => logicChips, [])
  const capturesInHistory = save.matches.filter((match) => match.result === 'win').length

  return (
    <main className="workstation">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="avatar-shell"><RobotAvatar level={robotLevel} /></div>
          <div>
            <div className="eyebrow">AUTONOMOUS CHESS RESEARCH DIVISION</div>
            <div className="brand-title">ROBO<span>CHESS</span> <small>TYCOON</small></div>
          </div>
        </div>
        <div className="unit-identity"><span className="status-light" /> UNIT-01 <span className="muted">//</span> MK. {Math.max(1, robotLevel + 1)} <span className="status-tag">ONLINE</span></div>
        <div className="top-stats">
          <div className="credit-readout"><span className="cc-mark">₡</span><strong>{formatNumber(save.credits)}</strong><small>COMPUTE CREDITS</small></div>
          <div className="stat-divider" />
          <div className="win-readout"><strong>{winRate}<small>%</small></strong><small>WIN RATE</small></div>
          <div className="wld-readout"><span className="win-text">W {save.stats.wins}</span><span className="draw-text">D {save.stats.draws}</span><span className="loss-text">L {save.stats.losses}</span></div>
          <button className="icon-button save-button" aria-label="Save and settings" onClick={() => { setShowSave(true); setSaveNotice(''); setSaveError('') }}><Save size={17} /> <span>SAVE</span></button>
        </div>
      </header>

      <div className="subbar">
        <div><span className="sub-icon"><Cpu size={13} /></span> LAB FLOOR <span className="slash">/</span> TRAINING BAY <span className="slash">/</span> <b>{mode === 'human' ? 'TESTING SESSION' : 'AUTONOMOUS TRAINING'}</b></div>
        <div className="system-readout"><span>SYS TEMP</span><b>34°C</b><span className="temp-meter"><i /></span><span>UPTIME</span><b>∞</b></div>
      </div>

      <section className="dashboard">
        <section className="panel arena-panel">
          <div className="panel-heading">
            <div className="heading-title"><span className="section-index">01</span><div><h2>TRAINING ARENA</h2><p>LIVE MATCH SIMULATION</p></div></div>
            <span className={`live-badge ${mode === 'human' ? 'testing' : ''}`}><i /> {mode === 'human' ? 'TEST' : 'LIVE'}</span>
          </div>
          <div className="arena-main-grid">
            <div className="arena-board-column">
              <div className="board-meta"><span><span className="tiny-dot green" /> {clockLabel}</span><span>PLY <b>{turnCount.toString().padStart(3, '0')}</b></span></div>
              <ChessBoard fen={fen} selected={selected} targets={targets} lastMove={lastMove} flipped={mode === 'human' && humanColor === 'b'} onSquareClick={handleSquareClick} />
            </div>
            <aside className="arena-side-column">
              <div className="game-guide-card">
                <div className="guide-kicker"><Bot size={14} /> ROBOCHESS TYCOON</div>
                <h3>BUILD A BETTER BOT</h3>
                <p>Train a chess robot, tune its priority rules, and climb the sparring ladder for bigger payouts.</p>
                <div className="guide-divider" />
                <b className="guide-label">HOW TO PLAY</b>
                <ol>
                  <li><span>01</span>Press <strong>PLAY NEXT MOVE</strong> to advance one move and earn 1 CC.</li>
                  <li><span>02</span>Buy Logic Chips and install them in your priority stack.</li>
                  <li><span>03</span>Unlock tougher opponents for larger match rewards.</li>
                </ol>
                <div className="guide-tip"><Sparkles size={13} /> Automation and offline training are upgradeable.</div>
              </div>
              <div className="move-action-wrap">
                <button className="next-move-button" onClick={() => advanceOneMove('manual')} disabled={humanTurn || matchComplete} aria-label={nextMoveLabel}>
                  <span className="next-move-icon"><MousePointerClick size={23} /></span>
                  <span className="next-move-copy"><b>{matchComplete ? 'MATCH COMPLETE' : nextMoveLabel}</b><small>
                    {humanTurn ? 'MAKE YOUR MOVE ON THE BOARD' : save.autoPlayLevel > 0 && mode === 'idle'
                      ? `AUTO-PRESS · ${autoPlayIntervals[save.autoPlayLevel]} SEC · MANUAL PRESS EARNS +1 CC`
                      : mode === 'human' ? 'BOT MOVE · EARN +1 CC PER PRESS' : 'ONE MOVE PER PRESS · EARN +1 CC'}
                  </small></span>
                  <Play size={21} fill="currentColor" />
                </button>
                {moveRewardCount > 0 && <span key={moveRewardCount} className="move-reward-pop" role="status" aria-live="polite">+1 CC <Sparkles size={14} /></span>}
              </div>
            </aside>
          </div>
          <div className="test-controls">
            {mode === 'idle' && <button className="color-toggle" onClick={() => setHumanColor((color) => color === 'w' ? 'b' : 'w')}>PLAY AS {humanColor === 'w' ? 'WHITE' : 'BLACK'} <ChevronDown size={12} /></button>}
            <button className="test-caption" onClick={mode === 'human' ? resumeIdle : startTest}>
              {mode === 'human' ? `YOU ARE ${humanColor === 'w' ? 'WHITE' : 'BLACK'} · PLAY YOUR MOVE` : 'PLAY VS YOUR AI'} <span>↗</span>
            </button>
          </div>
          <div className="player-strip">
            <div className="player-side"><span className="mini-bot"><Bot size={14} /></span><span><b>UNIT-01</b><small>RULE STACK · {save.activeRules.length} ACTIVE</small></span><i className="side-turn" /></div>
            <div className="vs-mark">VS</div>
            <div className="player-side opponent-side"><span className="opponent-chip" style={{ color: activeOpponent.color }}>◈</span><span><b>{mode === 'human' ? `YOU (${humanColor === 'w' ? 'WHITE' : 'BLACK'})` : activeOpponent.name.toUpperCase()}</b><small>{mode === 'human' ? 'HUMAN OPERATOR' : `LVL ${activeOpponent.level} · ${activeOpponent.style.toUpperCase()}`}</small></span></div>
          </div>
          <div className="terminal">
            <div className="terminal-title"><span><AudioLines size={13} /> BOT THOUGHT TERMINAL</span><span className="terminal-live">● REC</span></div>
            <div className="terminal-lines">
              {thoughts.length === 0 && <div className="terminal-entry dim"><span className="terminal-time">[SYS]</span><span>Awaiting next move protocol...</span></div>}
              {thoughts.slice(-5).map((entry) => (
                <div className="terminal-entry" key={entry.id}>
                  <span className="terminal-time">[PLY {String(entry.turn).padStart(2, '0')}]</span>
                  <span className="terminal-message"><b>{entry.rule === 'Random fallback' ? 'RANDOM' : entry.rule}</b> {entry.note ? `· ${entry.note}` : 'FIRED'} <em>→ {entry.san}</em></span>
                </div>
              ))}
            </div>
            <div className="terminal-cursor">_</div>
          </div>
        </section>

        <section className="panel motherboard-panel">
          <div className="panel-heading">
            <div className="heading-title"><span className="section-index">03</span><div><h2>BOT MOTHERBOARD</h2><p>PRIORITY RULE STACK</p></div></div>
            <span className="board-status"><i /> {mode === 'human' ? 'LIVE TEST' : 'EDITABLE'}</span>
          </div>
          <div className="motherboard">
            <div className="motherboard-top"><span><Layers3 size={14} /> LOGIC ARRAY</span><span className="memory-capacity">{save.activeRules.length}<i>/</i>{save.memorySlots} SLOTS</span></div>
            <div className="stack-flow"><span>MOVE EVALUATION FLOW</span><ChevronDown size={14} /></div>
            <div className="rule-list" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const target = (event.target as HTMLElement).closest<HTMLElement>('[data-rule-id]')?.dataset.ruleId; if (draggedChip && target) reorderRule(draggedChip, target); setDraggedChip(null) }}>
              {Array.from({ length: save.memorySlots }, (_, slot) => {
                const id = save.activeRules[slot]
                const chip = id ? getChip(id) : undefined
                return (
                  <div className={`rule-slot ${chip ? 'filled-slot' : 'empty-slot'}`} key={slot} data-rule-id={id} draggable={Boolean(chip)} onDragStart={() => setDraggedChip(id ?? null)} onDragEnd={() => setDraggedChip(null)}>
                    <span className="slot-index">{String(slot + 1).padStart(2, '0')}</span>
                    {chip ? <>
                      <span className="rule-chip-icon" style={{ color: chip.color }}><Cpu size={15} /></span>
                      <div className="rule-info"><strong>{chip.name}</strong><small>{chip.category.toUpperCase()}</small></div>
                      <div className="rule-order">
                        <button aria-label={`Move ${chip.name} up`} disabled={slot === 0} onClick={() => shiftRule(id, -1)}><ChevronUp size={14} /></button>
                        <button aria-label={`Move ${chip.name} down`} disabled={slot === save.activeRules.length - 1} onClick={() => shiftRule(id, 1)}><ChevronDown size={14} /></button>
                      </div>
                      <button className="remove-rule" aria-label={`Remove ${chip.name}`} onClick={() => addRule(id)}><X size={14} /></button>
                    </> : <>
                      <span className="empty-plus"><Plus size={14} /></span>
                      <div className="rule-info"><strong>EMPTY LOGIC SLOT</strong><small>INSTALL A CHIP FROM THE SHOP</small></div>
                      <span className="slot-empty-tag">OPEN</span>
                    </>}
                  </div>
                )
              })}
              <div className="stack-fallback"><span className="fallback-icon">?</span><span><b>RANDOM LEGAL MOVE</b><small>FALLBACK · ALWAYS ENABLED</small></span><span className="fallback-tag">ROM</span></div>
            </div>
            <div className="logic-foot"><span><span className="tiny-dot green" /> RULES EVALUATED TOP → BOTTOM</span><span>DRAG TO REORDER</span></div>
          </div>
          <div className="memory-card">
            <div className="memory-icon"><BatteryCharging size={20} /></div>
            <div className="memory-copy"><b>MEMORY MODULE · TIER {save.memorySlots - 1}</b><small>{save.memorySlots}/{memorySlotsMax} PRIORITY SLOTS</small><div className="memory-bars">{Array.from({ length: memorySlotsMax }, (_, index) => <i className={index < save.memorySlots ? 'filled' : ''} key={index} />)}</div></div>
            <span className="memory-level">MK.{save.memorySlots - 1}</span>
          </div>
          <div className="board-tip"><CircleHelp size={13} /><span>Rules trigger in order. A chip only fires when its move is legal; otherwise the next rule gets a turn.</span></div>
        </section>

        <aside className="panel shop-panel">
          <div className="panel-heading shop-heading">
            <div className="heading-title"><span className="section-index">02</span><div><h2>UPGRADE BAY</h2><p>CHIPS · HARDWARE · DATA</p></div></div>
            <span className="cart-count"><ShoppingCart size={15} /> {save.unlockedChips.length}</span>
          </div>
          <div className="opponent-picker">
            <div className="subsection-title"><span>SPARRING OPPONENT</span><span className="tiny-dot amber" /> <small>SELECT TIER</small></div>
            <div className="opponent-select-wrap">
              <span className="opponent-select-icon" style={{ color: previewOpponent.color }}>◈</span>
              <select value={opponentPreviewId} onChange={(event) => setOpponentPreviewId(event.target.value)} aria-label="Sparring opponent">
                {opponents.map((opponent) => <option value={opponent.id} key={opponent.id}>
                  LVL {opponent.level} · {opponent.name}{save.unlockedOpponents.includes(opponent.id) ? '' : ` · LOCKED · ${formatNumber(opponent.unlockCost)} CC`}
                </option>)}
              </select>
              <ChevronDown size={15} />
            </div>
            <div className="opponent-detail"><span>{previewOpponent.style}</span><b>WIN PAYOUT <strong>{previewOpponent.payout} CC</strong></b></div>
            <div className="opponent-unlock-row">
              <span>{previewOpponentUnlocked ? previewOpponent.id === opponentId ? 'CURRENT TRAINING BOT' : 'BOT OWNED' : 'LOCKED SPARRING BOT'}</span>
              <button
                disabled={previewOpponentUnlocked ? previewOpponent.id === opponentId : save.credits < previewOpponent.unlockCost}
                onClick={unlockOrSelectOpponent}
              >
                {previewOpponentUnlocked
                  ? previewOpponent.id === opponentId ? 'ACTIVE' : 'SELECT BOT'
                  : `UNLOCK · ${formatNumber(previewOpponent.unlockCost)} CC`}
              </button>
            </div>
          </div>

          <div className="shop-tabs">
            <button className={activeTab === 'shop' ? 'active' : ''} onClick={() => setActiveTab('shop')}><Cpu size={13} /> LOGIC CHIPS</button>
            <button className={activeTab === 'matches' ? 'active' : ''} onClick={() => setActiveTab('matches')}><History size={13} /> MATCH LOG <span>{save.matches.length}</span></button>
          </div>
          {activeTab === 'shop' ? (
            <div className="chip-shop-list">
              {chipCategories.map((category, index) => (
                <div className="chip-tier-group" key={category}>
                  <div className="subsection-title shop-category"><span>{category}</span><i>0{index + 1}</i></div>
                  {sortedChips.filter((chip) => chip.category === category).map((chip) => (
                    <ChipCard key={chip.id} chip={chip} owned={selectedChip.has(chip.id)} active={save.activeRules.includes(chip.id)} credits={save.credits} onBuy={() => buyChip(chip.id)} onActivate={() => addRule(chip.id)} />
                  ))}
                </div>
              ))}
              <div className="subsection-title shop-category hardware-title"><span>HARDWARE UPGRADES</span><i>HW</i></div>
              <div className="hardware-card">
                <div className="hardware-icon"><Layers3 size={17} /></div><div className="hardware-copy"><b>MEMORY EXPANSION · MK.{save.memorySlots - 1}</b><small>+1 RULE SLOT · {save.memorySlots}/{memorySlotsMax} CAPACITY</small></div>
                <button disabled={save.memorySlots >= memorySlotsMax || save.credits < memorySlotCost(save.memorySlots)} onClick={upgradeMemory}>{save.memorySlots >= memorySlotsMax ? 'MAX' : <><Plus size={12} /> {formatNumber(memorySlotCost(save.memorySlots))}</>}</button>
              </div>
              <div className="hardware-card autoplay-card">
                <div className="hardware-icon"><Timer size={17} /></div>
                <div className="hardware-copy"><b>AUTO-PRESS RELAY · MK.{save.autoPlayLevel}</b><small>{save.autoPlayLevel === 0 ? 'UNLOCKS ONE MOVE EVERY 12 SEC' : save.autoPlayLevel >= 4 ? 'MAX OUTPUT · 1 MOVE EVERY 3 SEC' : `ONE MOVE EVERY ${autoPlayIntervals[save.autoPlayLevel]} SEC`}</small></div>
                <button disabled={save.autoPlayLevel >= 4 || save.credits < autoPlayCosts[save.autoPlayLevel]} onClick={upgradeAutoPlay}>
                  {save.autoPlayLevel >= 4 ? 'MAX' : <><Plus size={12} /> {formatNumber(autoPlayCosts[save.autoPlayLevel])}</>}
                </button>
              </div>
              <div className="hardware-card yield-core-card">
                <div className="hardware-icon"><Sparkles size={17} /></div>
                <div className="hardware-copy"><b>COMPUTE YIELD CORE · MK.{save.yieldCoreLevel}</b><small>{Math.round((yieldCoreMultipliers[save.yieldCoreLevel] - 1) * 100)}% BONUS MATCH PAYOUTS</small></div>
                <button disabled={save.yieldCoreLevel >= yieldCoreCosts.length || save.credits < yieldCoreCosts[save.yieldCoreLevel]} onClick={upgradeYieldCore}>
                  {save.yieldCoreLevel >= yieldCoreCosts.length ? 'MAX' : <><Plus size={12} /> {formatNumber(yieldCoreCosts[save.yieldCoreLevel])}</>}
                </button>
              </div>
              <div className="autoplay-footnote">
                {save.autoPlayLevel === 0
                  ? 'Manual play only · no offline credits until the relay is installed.'
                  : `Offline rate: about ${save.averageCreditsPerSecond.toFixed(3)} CC/sec at this opponent tier.`}
              </div>
            </div>
          ) : (
            <div className="match-history-list">
              {save.matches.length === 0 && <div className="empty-history"><FileClock size={23} /><b>NO MATCH DATA</b><span>Finish a match to create a training record.</span></div>}
              {save.matches.map((match) => (
                <button className="history-row" key={match.id} onClick={() => setHistoryRecord(match)}>
                  <span className={`result-mark ${match.result}`}>{match.result === 'win' ? 'W' : match.result === 'draw' ? 'D' : 'L'}</span>
                  <span className="history-info"><b>{match.opponent}</b><small>{match.reason} · {match.moves} ply</small></span>
                  <span className={`history-credits ${match.credits > 0 ? 'earned' : ''}`}>{match.credits > 0 ? `+${match.credits}` : '—'}</span>
                </button>
              ))}
            </div>
          )}
          <div className="shop-footer"><span>TRAINING DATA</span><b><Sparkles size={12} /> {capturesInHistory} WINS</b><span className="footer-divider" /><span>ROLLING LOG</span><b>{save.matches.length}<small>/50</small></b></div>
        </aside>
      </section>

      <footer className="statusbar"><span><i className="status-light" /> ALL SYSTEMS OPERATIONAL</span><span>ROBOCHESS TYCOON <b>·</b> PROTOTYPE BUILD 0.1.0</span><button onClick={() => setMuted((value) => !value)} aria-label={muted ? 'Unmute sound' : 'Mute sound'}>{muted ? <VolumeX size={13} /> : <Volume2 size={13} />} SOUND {muted ? 'OFF' : 'ON'}</button></footer>

      {notice && <button className="toast" onClick={() => setNotice('')}><span>{notice}</span><X size={14} /></button>}

      {showOffline && <div className="modal-backdrop" onClick={() => setShowOffline(false)}><div className="modal offline-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-kicker"><span className="tiny-dot green" /> SYSTEM REPORT · RECOVERED</div><h2>OFFLINE TRAINING<br /><em>COMPLETE</em></h2>
        <p>Auto-press replayed moves at your installed relay cadence. Offline rewards use that pace and stop after 8 hours.</p>
        <div className="offline-stats"><div><small>TIME AWAY</small><b>{Math.floor(bootstrap.offline.seconds / 3600)}h {Math.floor((bootstrap.offline.seconds % 3600) / 60)}m</b></div><div><small>TRAINING CREDITS</small><b className="green-text">+{formatNumber(bootstrap.offline.credits)} CC</b></div></div>
        <div className="modal-footer"><span>OFFLINE PROGRESS CAPPED AT 8 HOURS</span><button className="primary-button" onClick={() => setShowOffline(false)}>ACKNOWLEDGE <ChevronUp size={14} /></button></div>
      </div></div>}

      {showSave && <div className="modal-backdrop" onClick={() => setShowSave(false)}><div className="modal save-modal" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={() => setShowSave(false)} aria-label="Close"><X size={17} /></button>
        <div className="modal-kicker"><Save size={13} /> SAVE MANAGEMENT</div><h2>BACKUP <em>& RESTORE</em></h2>
        <p>Your progress saves locally every 15 seconds and after upgrades. Keep an export as a backup.</p>
        <div className="save-actions"><button onClick={copySave}><span><Save size={15} /> COPY SAVE STRING</span><small>COMPRESSED BASE64 JSON</small></button><button onClick={downloadSave}><span><Download size={15} /> DOWNLOAD BACKUP</span><small>ROBOCHESS-TYCOON.JSON</small></button></div>
        <label className="import-label" htmlFor="save-string">IMPORT SAVE STRING</label><textarea id="save-string" placeholder="Paste a save string here..." value={saveText} onChange={(event) => setSaveText(event.target.value)} />
        <div className="import-controls"><button className="secondary-button" onClick={importSave}>IMPORT STRING</button><button className="danger-button" onClick={hardReset}><RotateCcw size={13} /> HARD RESET</button></div>
        {(saveNotice || saveError) && <div className={saveError ? 'save-message error-message' : 'save-message'}>{saveError || saveNotice}</div>}
      </div></div>}

      {historyRecord && <div className="modal-backdrop" onClick={() => setHistoryRecord(null)}><div className="modal pgn-modal" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={() => setHistoryRecord(null)} aria-label="Close"><X size={17} /></button>
        <div className="modal-kicker"><History size={13} /> MATCH RECORD</div><h2>{historyRecord.opponent.toUpperCase()}</h2>
        <div className="record-summary"><span className={`result-mark ${historyRecord.result}`}>{historyRecord.result.toUpperCase()}</span><span>{historyRecord.reason} · {historyRecord.moves} ply · {new Date(historyRecord.date).toLocaleString()}</span><b>+{historyRecord.credits} CC</b></div>
        <pre className="pgn-content">{historyRecord.pgn || 'No moves recorded.'}</pre>
        <div className="modal-footer"><span>TRAINING LOG · RETAINED IN ROLLING BUFFER</span><button className="primary-button" onClick={() => setHistoryRecord(null)}>CLOSE <X size={13} /></button></div>
      </div></div>}
    </main>
  )
}

function ChipCard({
  chip, owned, active, credits, onBuy, onActivate,
}: {
  chip: (typeof logicChips)[number]
  owned: boolean
  active: boolean
  credits: number
  onBuy: () => void
  onActivate: () => void
}) {
  return (
    <div className={`chip-card ${owned ? 'chip-owned' : ''} ${active ? 'chip-active' : ''}`}>
      <div className="chip-icon" style={{ color: chip.color }}><Cpu size={15} /></div>
      <div className="chip-copy"><b>{chip.name}</b><small>{chip.description}</small></div>
      {owned
        ? <button className={`chip-action ${active ? 'chip-added' : ''}`} onClick={onActivate}>{active ? 'INSTALLED' : 'INSTALL'}</button>
        : <button className="chip-buy" disabled={credits < chip.cost} onClick={onBuy}><Plus size={11} /> {chip.cost}</button>}
    </div>
  )
}

export default App
