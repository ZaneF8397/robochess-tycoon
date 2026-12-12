import { Chess, type Move } from 'chess.js'
import type { LogicChip, RuleChoice } from './types'

export const logicChips: LogicChip[] = [
  { id: 'mate', name: 'Deliver Checkmate in 1', category: 'Basic Instincts', description: 'Finish the game whenever a forced mate is on the board.', cost: 60, tier: 1, color: '#ff7676' },
  { id: 'capture', name: 'Capture Any Piece', category: 'Basic Instincts', description: 'Take the first available enemy piece.', cost: 45, tier: 1, color: '#ffb000' },
  { id: 'hanging', name: 'Capture Undefended Piece', category: 'Basic Instincts', description: 'Prefer captures the opponent cannot immediately reclaim.', cost: 85, tier: 1, color: '#ffb000' },
  { id: 'promote', name: 'Promote Pawn to Queen', category: 'Basic Instincts', description: 'Turn a pawn reaching the final rank into a queen.', cost: 70, tier: 1, color: '#ffb000' },
  { id: 'mvv', name: 'Capture Highest-Value Piece', category: 'Tactical Chips', description: 'Use most-valuable-victim capture ordering.', cost: 135, tier: 2, color: '#71d5ff' },
  { id: 'escape', name: 'Escape Attacked Piece', category: 'Tactical Chips', description: 'Move a threatened piece to a safer square.', cost: 150, tier: 2, color: '#71d5ff' },
  { id: 'develop', name: 'Develop Minor Pieces', category: 'Tactical Chips', description: 'Bring knights and bishops off their starting squares.', cost: 100, tier: 2, color: '#71d5ff' },
  { id: 'castle', name: 'Castle Early', category: 'Tactical Chips', description: 'Castle kingside or queenside when it is legal.', cost: 125, tier: 2, color: '#71d5ff' },
  { id: 'italian', name: 'Italian Game Opening Book', category: 'Opening & Chaos', description: 'Play 1.e4 e5 2.Nf3 Nc6 3.Bc4 when the position allows.', cost: 190, tier: 3, color: '#bc91ff' },
  { id: 'scholar', name: "Scholar's Mate Attempt", category: 'Opening & Chaos', description: 'Aim for the quick queen-and-bishop mating pattern.', cost: 165, tier: 3, color: '#bc91ff' },
  { id: 'check', name: 'Aggressive Check', category: 'Opening & Chaos', description: 'Give check whenever a legal checking move exists.', cost: 180, tier: 3, color: '#bc91ff' },
  { id: 'storm', name: 'Pawn Storm', category: 'Opening & Chaos', description: 'Prioritize forward pawn pushes and promotions.', cost: 95, tier: 3, color: '#bc91ff' },
  { id: 'bongcloud', name: 'Bongcloud Protocol', category: 'Opening & Chaos', description: 'Play 1.e4 e5 2.Ke2. Style points grant +25% match credits.', cost: 80, tier: 3, color: '#39ff14' },
]

const value: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const pick = <T,>(moves: T[]): T | undefined => moves[Math.floor(Math.random() * moves.length)]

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
