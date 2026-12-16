import { describe, it, expect } from 'vitest'
import { coach } from './coach.js'
import type { Stats } from './api-types.js'

const base = {
  gamesAnalyzed: 10,
  record: { wins: 3, losses: 6, draws: 1 },
  mistakeCount: 10,
  byPhase: { opening: 1, middlegame: 3, endgame: 6 },
  byType: {
    hung_piece: { count: 6, avgCpLoss: 350, missed: 4, allowed: 2 },
    missed_tactic: { count: 2, avgCpLoss: 200, missed: 1, allowed: 1 },
    bad_trade: { count: 1, avgCpLoss: 150, missed: 0, allowed: 1 },
    king_safety: { count: 1, avgCpLoss: 120, missed: 1, allowed: 0 },
    positional: { count: 0, avgCpLoss: 0, missed: 0, allowed: 0 },
    fork: { count: 0, avgCpLoss: 0, missed: 0, allowed: 0 },
    pin: { count: 0, avgCpLoss: 0, missed: 0, allowed: 0 },
    skewer: { count: 0, avgCpLoss: 0, missed: 0, allowed: 0 },
    discovered_attack: { count: 0, avgCpLoss: 0, missed: 0, allowed: 0 },
    trapped_piece: { count: 0, avgCpLoss: 0, missed: 0, allowed: 0 },
    back_rank: { count: 0, avgCpLoss: 0, missed: 0, allowed: 0 },
  },
  openings: [
    { eco: 'B20', name: 'Sicilian', games: 4, wins: 1, winPct: 25, avgMistakes: 2.5 },
    { eco: 'C50', name: 'Italian', games: 6, wins: 2, winPct: 33, avgMistakes: 1.0 },
  ],
  topBlunders: [
    { url: 'u1', ply: 20, san: 'Qd5', bestSan: 'Nf3', fenBefore: 'f1', cpLoss: 500, type: 'hung_piece' },
  ],
  lostPositionMoves: 0,
  byTimeBucket: {
    '<10s': { moves: 0, mistakes: 0, blunders: 0, avgCpLoss: 0 },
    '10-30s': { moves: 0, mistakes: 0, blunders: 0, avgCpLoss: 0 },
    '30-60s': { moves: 0, mistakes: 0, blunders: 0, avgCpLoss: 0 },
    '60s+': { moves: 0, mistakes: 0, blunders: 0, avgCpLoss: 0 },
  },
  gamesWithClock: 0,
  accuracy: 90,
} as unknown as Stats

describe('coach (browser copy)', () => {
  describe('practice routing', () => {
    const positionalHeavy = {
      ...base,
      mistakeCount: 12,
      byType: { ...base.byType, positional: { count: 6, avgCpLoss: 160, missed: 0, allowed: 6 } },
    } as Stats
    const find = (s: ReturnType<typeof coach>, word: string) => s.find((x) => x.title.toLowerCase().includes(word))!

    it('sends the positional card to middlegame practice filtered to positional', () => {
      expect(find(coach(positionalHeavy), 'positional').action).toEqual({ practice: 'middlegame', type: 'positional' })
    })

    it('does not show a missed/allowed split for positional errors', () => {
      const why = find(coach(positionalHeavy), 'positional').why
      expect(why).not.toContain('you missed')
      expect(why).not.toContain('you allowed')
      expect(why).toBe('They account for 6 of 12 mistakes, averaging 160 centipawns lost each.')
    })

    it('keeps tactical cards on the puzzle queue with their split', () => {
      const hung = find(coach(base), 'hung')
      expect(hung.action).toEqual({ practice: 'tactics', type: 'hung_piece' })
      expect(hung.why).toContain('(4 you missed, 2 you allowed)')
    })

    it('gives the middlegame phase card a middlegame practice action', () => {
      const s = coach({ ...base, byPhase: { opening: 1, middlegame: 6, endgame: 3 } } as Stats)
      expect(find(s, 'in the middlegame').action).toEqual({ practice: 'middlegame' })
    })

    it('leaves the opening and endgame phase cards advice-only', () => {
      expect(find(coach(base), 'in the endgame').action).toBeUndefined()
      const s = coach({ ...base, byPhase: { opening: 6, middlegame: 1, endgame: 3 } } as Stats)
      expect(find(s, 'in the opening').action).toBeUndefined()
    })
  })
})
