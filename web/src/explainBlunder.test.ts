import { describe, it, expect } from 'vitest'
import { explainBlunder, explainWrongMove, hangingAfter } from './explainBlunder.js'
import type { BlunderRef } from './api-types.js'

const b = (over: Partial<BlunderRef>): BlunderRef => ({
  url: 'u', ply: 10, san: 'Qd5', bestSan: 'Nf3', fenBefore: 'f', cpLoss: 400, type: 'hung_piece', missed: false, openingName: '', movesAfter: [], ...over,
})

describe('explainBlunder', () => {
  it('distinguishes missed vs allowed tactics', () => {
    expect(explainBlunder(b({ type: 'fork', missed: true }))).toMatch(/Missed a fork/)
    expect(explainBlunder(b({ type: 'fork', missed: false }))).toMatch(/Allowed a fork/)
  })
  it('explains a hung piece with the best move (no pawn count)', () => {
    const s = explainBlunder(b({ type: 'hung_piece', bestSan: 'Nf3' }))
    expect(s).toMatch(/undefended/)
    expect(s).toMatch(/Nf3/)
    expect(s).not.toMatch(/pawns/)
  })
})

// White's knight takes a knight on b6 and is taken back: a trade, nothing hangs.
const KNIGHT_TRADE = 'r2qkbnr/pp4pp/1n1p4/3Npp2/4P3/5N2/PPP1QPPP/R1B1K2R w KQkq - 4 11'
const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'

describe('hangingAfter', () => {
  it('does not call an even exchange a hang', () => {
    expect(hangingAfter(KNIGHT_TRADE, 'Nxb6')).toBeNull()
    expect(hangingAfter(RUY, 'Bxc6')).toBeNull()
  })
  it('still sees a piece moved onto an attacked square', () => {
    expect(hangingAfter('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Qg4')).toEqual({ piece: 'q' })
  })
  it('still sees a capture that loses more than it takes', () => {
    // Queen takes a pawn and is taken by the queen behind it.
    expect(hangingAfter('rnbqkbnr/ppp1pppp/8/3p4/8/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2', 'Qxd5')).toEqual({ piece: 'q' })
  })
})

describe('explaining exchanges', () => {
  it('says a trade was a trade, not a hang', () => {
    const s = explainBlunder(b({ fenBefore: KNIGHT_TRADE, san: 'Nxb6', bestSan: 'Be3', type: 'positional' }))
    expect(s).toBe('Nxb6 traded knights; Be3 kept them on.')
    expect(explainWrongMove(KNIGHT_TRADE, 'Nxb6', b({ fenBefore: KNIGHT_TRADE, bestSan: 'Be3', type: 'positional' }))).not.toMatch(/hangs/)
  })
  it('names both pieces when they differ', () => {
    const s = explainBlunder(b({ fenBefore: RUY, san: 'Bxc6', bestSan: 'Ba4', type: 'bad_trade' }))
    expect(s).toBe('Bxc6 gave your bishop for a knight; Ba4 kept the pieces on.')
  })
  it('says when the engine wanted the trade and you passed it up', () => {
    const s = explainBlunder(b({ fenBefore: RUY, san: 'Ba4', bestSan: 'Bxc6', type: 'positional' }))
    expect(s).toBe('Passed up a trade: Bxc6 gave the bishop for a knight.')
    expect(explainBlunder(b({ fenBefore: KNIGHT_TRADE, san: 'Be3', bestSan: 'Nxb6', type: 'positional' })))
      .toBe('Passed up a trade: Nxb6 traded knights.')
  })
  it('leaves tactical explanations alone', () => {
    const s = explainBlunder(b({ fenBefore: RUY, san: 'Bxc6', bestSan: 'Ba4', type: 'fork', missed: true }))
    expect(s).toMatch(/fork/)
  })
})
