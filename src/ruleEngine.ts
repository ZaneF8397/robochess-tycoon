import { Chess, type Move } from 'chess.js'
import type { LogicChip, RuleChoice } from './types'

export const logicChips: LogicChip[] = [
  { id: 'mate', name: 'Deliver Checkmate in 1', category: 'TIER 01 · CORE INSTINCTS', description: 'Finish the game whenever a forced mate is on the board.', cost: 250, tier: 1, color: '#ff7676' },
  { id: 'capture', name: 'Capture Any Piece', category: 'TIER 01 · CORE INSTINCTS', description: 'Take the first available enemy piece.', cost: 180, tier: 1, color: '#ffb000' },
  { id: 'hanging', name: 'Capture Undefended Piece', category: 'TIER 01 · CORE INSTINCTS', description: 'Prefer captures the opponent cannot immediately reclaim.', cost: 320, tier: 1, color: '#ffb000' },
  { id: 'promote', name: 'Promote Pawn to Queen', category: 'TIER 01 · CORE INSTINCTS', description: 'Turn a pawn reaching the final rank into a queen.', cost: 220, tier: 1, color: '#ffb000' },
  { id: 'mvv', name: 'Capture Highest-Value Piece', category: 'TIER 02 · TACTICAL SUITE', description: 'Use most-valuable-victim capture ordering.', cost: 850, tier: 2, color: '#71d5ff' },
  { id: 'escape', name: 'Escape Attacked Piece', category: 'TIER 02 · TACTICAL SUITE', description: 'Move a threatened piece to a safer square.', cost: 950, tier: 2, color: '#71d5ff' },
  { id: 'develop', name: 'Develop Minor Pieces', category: 'TIER 02 · TACTICAL SUITE', description: 'Bring knights and bishops off their starting squares.', cost: 650, tier: 2, color: '#71d5ff' },
  { id: 'castle', name: 'Castle Early', category: 'TIER 02 · TACTICAL SUITE', description: 'Castle kingside or queenside when it is legal.', cost: 800, tier: 2, color: '#71d5ff' },
  { id: 'italian', name: 'Italian Game Opening Book', category: 'TIER 03 · OPENINGS & CHAOS', description: 'Play 1.e4 e5 2.Nf3 Nc6 3.Bc4 when the position allows.', cost: 6500, tier: 3, color: '#bc91ff' },
  { id: 'scholar', name: "Scholar's Mate Attempt", category: 'TIER 03 · OPENINGS & CHAOS', description: 'Aim for the quick queen-and-bishop mating pattern.', cost: 5500, tier: 3, color: '#bc91ff' },
  { id: 'check', name: 'Aggressive Check', category: 'TIER 03 · OPENINGS & CHAOS', description: 'Give check whenever a legal checking move exists.', cost: 4800, tier: 3, color: '#bc91ff' },
  { id: 'storm', name: 'Pawn Storm', category: 'TIER 03 · OPENINGS & CHAOS', description: 'Prioritize forward pawn pushes and promotions.', cost: 1800, tier: 3, color: '#bc91ff' },
  { id: 'bongcloud', name: 'Bongcloud Protocol', category: 'TIER 03 · OPENINGS & CHAOS', description: 'Play 1.e4 e5 2.Ke2. Style points grant +25% match credits.', cost: 1600, tier: 3, color: '#39ff14' },
  { id: 'queen-hunt', name: 'Queen Hunter', category: 'TIER 04 · NEURAL TACTICS', description: 'Never miss a legal capture of the enemy queen.', cost: 18000, tier: 4, color: '#ff7676' },
  { id: 'fork', name: 'Forking Engine', category: 'TIER 04 · NEURAL TACTICS', description: 'Seek a single move that attacks two major enemy pieces.', cost: 24000, tier: 4, color: '#ff7676' },
  { id: 'center', name: 'Center-Control Matrix', category: 'TIER 04 · NEURAL TACTICS', description: 'Plant pawns and minor pieces on the four central squares.', cost: 16000, tier: 4, color: '#ff7676' },
  { id: 'safe', name: 'Threat-Scan Predictor', category: 'TIER 04 · NEURAL TACTICS', description: 'Prefer moves that do not leave the moved piece en prise.', cost: 32000, tier: 4, color: '#ff7676' },
  { id: 'trade-up', name: 'Positive-Trade Evaluator', category: 'TIER 04 · NEURAL TACTICS', description: 'Take favorable material trades before lesser captures.', cost: 28000, tier: 4, color: '#ff7676' },
  { id: 'endgame', name: 'Endgame Oracle', category: 'TIER 05 · MASTER SYSTEMS', description: 'Activate your king toward the center after queens leave play.', cost: 120000, tier: 5, color: '#39ff14' },
  { id: 'rook-file', name: 'Open-File Rook Drive', category: 'TIER 05 · MASTER SYSTEMS', description: 'Route rooks onto files cleared of every pawn.', cost: 90000, tier: 5, color: '#39ff14' },
  { id: 'passed-pawn', name: 'Passed-Pawn Protocol', category: 'TIER 05 · MASTER SYSTEMS', description: 'Advance passed pawns when no enemy pawn can stop them.', cost: 150000, tier: 5, color: '#39ff14' },
]

const value: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const pick = <T,>(moves: T[]): T | undefined => moves[Math.floor(Math.random() * moves.length)]
const centerSquares = ['d4', 'e4', 'd5', 'e5']

function isFork(game: Chess, move: Move): boolean {
  const color = game.turn()
  game.move(move)
  const fen = game.fen().split(' ')
  fen[1] = color
  const attackingPosition = new Chess(fen.join(' '))
  const targets = attackingPosition.moves({ verbose: true })
    .filter((candidate) => candidate.from === move.to && candidate.captured && (value[candidate.captured] ?? 0) >= 5)
  game.undo()
  return new Set(targets.map((target) => target.to)).size >= 2
}

function isPassedPawn(game: Chess, square: string, color: 'w' | 'b'): boolean {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1])
  return !game.board().some((row, rowIndex) => row.some((piece, fileIndex) => {
    if (piece?.type !== 'p' || piece.color === color || Math.abs(fileIndex - file) > 1) return false
    const enemyRank = 8 - rowIndex
    return color === 'w' ? enemyRank > rank : enemyRank < rank
  }))
}

function centerDistance(square: string): number {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1])
  return Math.min(...centerSquares.map((center) =>
    Math.abs(file - (center.charCodeAt(0) - 97)) + Math.abs(rank - Number(center[1]))))
}

function withMove(game: Chess, move: Move, predicate: (game: Chess) => boolean): boolean {
  game.move(move)
  const result = predicate(game)
  game.undo()
  return result
}

function isAttackedByOpponent(game: Chess, square: string, opponentColor: 'w' | 'b'): boolean {
  const fen = game.fen().split(' ')
  fen[1] = opponentColor
  const enemyTurn = new Chess(fen.join(' '))
  return enemyTurn.moves({ verbose: true }).some((move) => move.to === square && Boolean(move.captured))
}

function chooseRuleMove(game: Chess, ruleId: string): Move | undefined {
  const moves = game.moves({ verbose: true })
  const history = game.history()
  switch (ruleId) {
    case 'mate':
      return moves.find((move) => withMove(game, move, (position) => position.isCheckmate()))
    case 'capture':
      return pick(moves.filter((move) => move.captured))
    case 'hanging': {
      const captures = moves.filter((move) => move.captured)
      return captures.find((move) => !isAttackedByOpponentAfterMove(game, move))
    }
    case 'promote':
      return moves.find((move) => move.promotion === 'q')
    case 'mvv': {
      const captures = moves.filter((move) => move.captured)
      return captures.sort((a, b) => (value[b.captured ?? 'p'] ?? 0) - (value[a.captured ?? 'p'] ?? 0))[0]
    }
    case 'escape': {
      const color = game.turn()
      const threatened: string[] = []
      game.board().forEach((row, rowIndex) => row.forEach((piece, fileIndex) => {
        const square = `${'abcdefgh'[fileIndex]}${8 - rowIndex}`
        if (piece?.color === color && piece.type !== 'k' && isAttackedByOpponent(game, square, color === 'w' ? 'b' : 'w')) threatened.push(square)
      }))
      return moves.find((move) => threatened.includes(move.from) && !isAttackedByOpponentAfterMove(game, move))
    }
    case 'develop':
      return moves.find((move) => (move.piece === 'n' || move.piece === 'b') && ['b1', 'g1', 'c1', 'f1', 'b8', 'g8', 'c8', 'f8'].includes(move.from))
    case 'castle':
      return moves.find((move) => move.flags.includes('k') || move.flags.includes('q'))
    case 'italian': {
      const expected = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
      return history.length < expected.length ? moves.find((move) => move.san === expected[history.length]) : undefined
    }
    case 'scholar': {
      const expected = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7']
      return history.length < expected.length ? moves.find((move) => move.san === expected[history.length]) : undefined
    }
    case 'check':
      return moves.find((move) => withMove(game, move, (position) => position.isCheck()))
    case 'storm':
      return pick(moves.filter((move) => move.piece === 'p'))
    case 'queen-hunt':
      return moves.find((move) => move.captured === 'q')
    case 'fork':
      return moves.find((move) => isFork(game, move))
    case 'center':
      return moves
        .filter((move) => centerSquares.includes(move.to) && ['p', 'n', 'b'].includes(move.piece))
        .sort((a, b) => centerDistance(a.to) - centerDistance(b.to))[0]
    case 'safe':
      return moves.find((move) => !isAttackedByOpponentAfterMove(game, move))
    case 'trade-up':
      return moves
        .filter((move) => move.captured && (value[move.captured] ?? 0) > (value[move.piece] ?? 0))
        .sort((a, b) => (value[b.captured ?? 'p'] ?? 0) - (value[a.captured ?? 'p'] ?? 0))[0]
    case 'endgame': {
      const board = game.board()
      if (board.some((row) => row.some((piece) => piece?.type === 'q'))) return undefined
      return moves
        .filter((move) => move.piece === 'k')
        .sort((a, b) => centerDistance(a.to) - centerDistance(b.to))[0]
    }
    case 'rook-file':
      return moves.find((move) => {
        if (move.piece !== 'r') return false
        const file = move.to.charCodeAt(0) - 97
        const hasPawn = game.board().some((row) => row[file]?.type === 'p')
        return !hasPawn
      })
    case 'passed-pawn': {
      const color = game.turn()
      return moves.find((move) => move.piece === 'p' && isPassedPawn(game, move.from, color))
    }
    case 'bongcloud': {
      const expected = ['e4', 'e5', 'Ke2']
      return history.length < expected.length ? moves.find((move) => move.san === expected[history.length]) : undefined
    }
    default:
      return undefined
  }
}

function isAttackedByOpponentAfterMove(game: Chess, move: Move): boolean {
  game.move(move)
  const fen = game.fen().split(' ')
  const opponentTurn = new Chess(fen.join(' '))
  const attacked = opponentTurn.moves({ verbose: true }).some((candidate) => candidate.to === move.to && Boolean(candidate.captured))
  game.undo()
  return attacked
}

export function chooseBotMove(game: Chess, activeRules: string[]): RuleChoice {
  for (const ruleId of activeRules) {
    const move = chooseRuleMove(game, ruleId)
    if (move) return { move: move.san, ruleId }
  }
  const legalMoves = game.moves()
  if (legalMoves.length === 0) throw new Error('Bot asked to move after the game ended.')
  return { move: legalMoves[Math.floor(Math.random() * legalMoves.length)], ruleId: 'random' }
}

export function getChip(id: string): LogicChip | undefined {
  return logicChips.find((chip) => chip.id === id)
}
