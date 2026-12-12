export type Result = 'win' | 'draw' | 'loss'
export type PlayMode = 'idle' | 'human'

export interface LogicChip {
  id: string
  name: string
  category: string
  description: string
  cost: number
  tier: number
  color: string
}

export interface MatchRecord {
  id: string
  opponent: string
  result: Result
  reason: string
  moves: number
  pgn: string
  credits: number
  date: number
}

export interface GameStats {
  wins: number
  draws: number
  losses: number
}

export interface SaveData {
  version: 1
  credits: number
  memorySlots: number
  autoPlayLevel: number
  yieldCoreLevel: number
  opponentId: string
  unlockedOpponents: string[]
  unlockedChips: string[]
  activeRules: string[]
  stats: GameStats
  matches: MatchRecord[]
  lastActiveTimestamp: number
  averageCreditsPerSecond: number
}

export interface ThoughtEntry {
  id: number
  turn: number
  rule: string
  san: string
  note?: string
}

export interface RuleChoice {
  move: string
  ruleId: string
}
