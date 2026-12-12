let audioContext: AudioContext | undefined

export function playSound(kind: 'move' | 'rule' | 'win' | 'purchase'): void {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return
  audioContext ??= new AudioContext()
  const context = audioContext
  if (context.state === 'suspended') void context.resume()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  const now = context.currentTime
  const tones = { move: [330, 240], rule: [660, 880], win: [523, 784], purchase: [440, 660] }[kind]
  oscillator.type = 'square'
  oscillator.frequency.setValueAtTime(tones[0], now)
  oscillator.frequency.setValueAtTime(tones[1], now + 0.055)
  gain.gain.setValueAtTime(0.035, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11)
  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start(now)
  oscillator.stop(now + 0.12)
}
