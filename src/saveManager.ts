import type { SaveData } from './types'
import { compressToBase64, decompressFromBase64 } from 'lz-string'

const STORAGE_KEY = 'robochess-tycoon-save-v1'

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    credits: 160,
    memorySlots: 2,
    autoPlayLevel: 0,
    yieldCoreLevel: 0,
    opponentId: 'random',
    unlockedOpponents: ['random'],
    unlockedChips: [],
    activeRules: [],
    stats: { wins: 0, draws: 0, losses: 0 },
    matches: [],
    lastActiveTimestamp: Date.now(),
    averageCreditsPerSecond: 0,
  }
}

function validateSave(value: unknown): SaveData {
  if (!value || typeof value !== 'object') throw new Error('Save data is not a valid object.')
  const data = value as Partial<SaveData>
  if (data.version !== 1 || typeof data.credits !== 'number' || typeof data.memorySlots !== 'number' ||
      !Array.isArray(data.unlockedChips) || !Array.isArray(data.activeRules) ||
      !data.stats || !Array.isArray(data.matches)) {
    throw new Error('Save data is incomplete or from an unsupported version.')
  }
  const unlockedOpponents = Array.isArray(data.unlockedOpponents)
    ? data.unlockedOpponents.filter((id): id is string => typeof id === 'string')
    : ['random', typeof data.opponentId === 'string' ? data.opponentId : 'random']
  if (!unlockedOpponents.includes('random')) unlockedOpponents.push('random')
  const opponentId = typeof data.opponentId === 'string' && unlockedOpponents.includes(data.opponentId)
    ? data.opponentId
    : 'random'
  return {
    ...createDefaultSave(),
    ...data,
    memorySlots: Math.max(2, Math.min(12, Math.floor(Number(data.memorySlots) || 2))),
    autoPlayLevel: Math.max(0, Math.min(4, Math.floor(Number(data.autoPlayLevel) || 0))),
    yieldCoreLevel: Math.max(0, Math.min(5, Math.floor(Number(data.yieldCoreLevel) || 0))),
    opponentId,
    unlockedOpponents,
    stats: {
      wins: Number(data.stats.wins) || 0,
      draws: Number(data.stats.draws) || 0,
      losses: Number(data.stats.losses) || 0,
    },
    unlockedChips: data.unlockedChips.filter((id): id is string => typeof id === 'string'),
    activeRules: data.activeRules.filter((id): id is string => typeof id === 'string'),
    matches: data.matches.slice(0, 50),
  } as SaveData
}

export function loadSave(): SaveData {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return createDefaultSave()
  try {
    return validateSave(JSON.parse(raw) as unknown)
  } catch (error) {
    console.error('Unable to load RoboChess save:', error)
    return createDefaultSave()
  }
}

export function saveGame(data: SaveData): void {
  const snapshot = { ...data, lastActiveTimestamp: Date.now() }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
}

export function encodeSave(data: SaveData): string {
  return compressToBase64(JSON.stringify({ ...data, lastActiveTimestamp: Date.now() }))
}

export function decodeSave(encoded: string): SaveData {
  try {
    const decompressed = decompressFromBase64(encoded.trim())
    if (!decompressed) throw new Error('Save string is empty or corrupted.')
    return validateSave(JSON.parse(decompressed) as unknown)
  } catch (error) {
    throw new Error(`Could not import save string: ${error instanceof Error ? error.message : 'invalid data'}`)
  }
}

export function getOfflineEarnings(data: SaveData, now = Date.now()): { seconds: number; credits: number } {
  const seconds = Math.min(8 * 60 * 60, Math.max(0, (now - data.lastActiveTimestamp) / 1000))
  const credits = data.autoPlayLevel > 0 ? Math.floor(seconds * data.averageCreditsPerSecond) : 0
  return { seconds, credits }
}

export function resetSave(): void {
  localStorage.removeItem(STORAGE_KEY)
}
