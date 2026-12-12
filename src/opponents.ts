import { Chess, type Move } from 'chess.js'

export interface Opponent {
  id: string
  level: number
  name: string
  style: string
  payout: number
  unlockCost: number
  color: string
}

export const opponents: Opponent[] = [
  { id: 'random', level: 1, name: 'Random Toaster', style: 'Unfiltered chaos', payout: 36, unlockCost: 0, color: '#a5b4fc' },
  { id: 'pawn', level: 2, name: 'Pawn Pusher', style: 'Forward is a strategy', payout: 100, unlockCost: 350, color: '#ffb000' },
  { id: 'greedy', level: 3, name: 'Greedy Capturer', style: 'Material first', payout: 280, unlockCost: 1800, color: '#ff7676' },
  { id: 'italian', level: 4, name: 'Italian Club Bot', style: 'Old-school development', payout: 800, unlockCost: 9000, color: '#71d5ff' },
  { id: 'tactical', level: 5, name: 'Tactical Menace', style: 'Checks. Captures. Pressure.', payout: 2400, unlockCost: 45000, color: '#39ff14' },
]

const pieceValue: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

export function chooseOpponentMove(game: Chess, opponentId: string): Move {
  const moves = game.moves({ verbose: true })
  if (moves.length === 0) throw new Error('No legal moves are available.')
  if (opponentId === 'pawn') {
    const pawns = moves.filter((move) => move.piece === 'p')
    return pick(pawns.length ? pawns : moves)
  }
  if (opponentId === 'greedy' || opponentId === 'tactical') {
    const captures = moves.filter((move) => move.captured)
    if (captures.length) return captures.sort((a, b) => (pieceValue[b.captured ?? 'p'] ?? 0) - (pieceValue[a.captured ?? 'p'] ?? 0))[0]
  }
  if (opponentId === 'italian') {
    const expected = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
    const history = game.history()
    const next = expected[history.length]
    const bookMove = moves.find((move) => move.san === next)
    if (bookMove) return bookMove
    const develop = moves.filter((move) => (move.piece === 'n' || move.piece === 'b') && move.from !== 'a1' && move.from !== 'h1')
    if (develop.length) return pick(develop)
  }
  if (opponentId === 'tactical') {
    for (const move of moves) {
      game.move(move)
      const check = game.isCheck()
      game.undo()
      if (check) return move
    }
  }
  return pick(moves)
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}
