import { describe, it, expect } from 'vitest'
import { isEvenTrade, tradeKind, tradeAdvice } from './trades.js'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// Ruy Lopez after 3...a6: Bxc6 is on offer.
const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'

describe('isEvenTrade', () => {
  it('is a capture of a piece of the same class that can be taken back', () => {
    expect(isEvenTrade(RUY, 'Bxc6')).toBe(true) // bishop for knight
    expect(isEvenTrade('3qk3/8/8/8/8/8/8/3QK3 w - - 0 1', 'Qxd8+')).toBe(true)
    expect(isEvenTrade('8/8/4k3/3r4/8/8/3R4/4K3 w - - 0 1', 'Rxd5')).toBe(true)
  })
  it('is not a pawn capture, a quiet move or an unequal capture', () => {
    expect(isEvenTrade(RUY, 'Nxe5')).toBe(false)
    expect(isEvenTrade(RUY, 'O-O')).toBe(false)
    expect(isEvenTrade('4k3/8/8/3r4/8/5B2/8/4K3 w - - 0 1', 'Bxd5')).toBe(false)
  })
  it('is not a capture nobody can take back: that wins a piece', () => {
    expect(isEvenTrade('4k3/8/8/3r4/8/8/3R4/4K3 w - - 0 1', 'Rxd5')).toBe(false)
  })
  it('is false for a move that is not legal', () => {
    expect(isEvenTrade(START, 'Bxc6')).toBe(false)
  })
})

describe('tradeKind', () => {
  it('traded: you exchanged, the engine kept the pieces on', () => {
    expect(tradeKind(RUY, 'Bxc6', 'Ba4')).toBe('traded')
  })
  it('missed: the engine exchanged, you did not', () => {
    expect(tradeKind(RUY, 'Ba4', 'Bxc6')).toBe('missed')
  })
  it('allowed: your move let them exchange and the engine move would not have', () => {
    // After Bg5 Black takes and the h-pawn takes back; after Kd2 there is nothing to take.
    expect(tradeKind('4k3/4b3/8/8/7P/8/8/2B1K3 w - - 0 1', 'Bg5', 'Kd2', 'Bxg5')).toBe('allowed')
  })
  it('is none when the exchange was there whatever you played', () => {
    expect(tradeKind('4k3/4b3/8/6B1/7P/8/8/4K3 w - - 0 1', 'Kd2', 'Kf2', 'Bxg5')).toBeNull()
  })
  it('is none when both moves exchange, or neither does', () => {
    expect(tradeKind(RUY, 'Bxc6', 'Bxc6')).toBeNull()
    expect(tradeKind(RUY, 'Ba4', 'O-O')).toBeNull()
    expect(tradeKind(RUY, 'Ba4', 'O-O', 'b5')).toBeNull()
  })
})

describe('tradeAdvice', () => {
  const ids = (fen: string) => tradeAdvice(fen).map((a) => a.id)
  const lean = (fen: string, id: string) => tradeAdvice(fen).find((a) => a.id === id)?.lean
  const side = (fen: string, turn: 'w' | 'b') => fen.replace(/ [wb] /, ` ${turn} `)

  it('has nothing to say about a level, unremarkable position', () => {
    expect(tradeAdvice(START)).toEqual([])
  })

  it('material: ahead trades pieces, behind keeps them', () => {
    const fen = '4k3/pppp4/8/8/8/8/PPPP4/RN2K3 w - - 0 1'
    expect(lean(fen, 'ahead')).toBe('trade')
    expect(lean(side(fen, 'b'), 'behind')).toBe('keep')
  })

  it('bishop pair: keep yours, break up theirs', () => {
    const fen = '4k3/pppp4/2n2n2/8/8/8/PPPP4/2B1KB2 w - - 0 1'
    expect(lean(fen, 'bishopPair')).toBe('keep')
    expect(lean(side(fen, 'b'), 'theirBishopPair')).toBe('trade')
  })

  it('bad bishop: one hemmed in by its own centre pawns should be traded', () => {
    // White pawns on c4, d5, e4 are all on light squares, like the e2 bishop.
    const fen = '2b1k3/ppp5/8/3P4/2P1P3/8/4B3/4K3 w - - 0 1'
    expect(lean(fen, 'badBishop')).toBe('trade')
    expect(tradeAdvice(fen).find((a) => a.id === 'badBishop')?.text).toMatch(/light-squared/)
    expect(ids(side(fen, 'b'))).not.toContain('badBishop')
  })

  it('space: the side with more room keeps pieces on, the cramped side trades', () => {
    const fen = '2b1k3/ppp5/8/3P4/2P1P3/8/4B3/4K3 w - - 0 1'
    expect(lean(fen, 'space')).toBe('keep')
    expect(lean(side(fen, 'b'), 'cramped')).toBe('trade')
  })

  it('king: under attack trade the attackers, attacking keep them', () => {
    // Queen, bishop and knight all bear on the squares around the white king.
    const fen = '4k3/8/3b4/8/6nq/8/5PPP/6K1 w - - 0 1'
    expect(lean(fen, 'kingPressure')).toBe('trade')
    expect(lean(side(fen, 'b'), 'attacking')).toBe('keep')
  })

  it("structure: quotes the mover's plans that speak about exchanges", () => {
    const iqp = 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 10'
    const structure = { kind: 'isolatedQueenPawn' as const, reversed: false }
    const white = tradeAdvice(iqp, structure).find((a) => a.id === 'structure')
    expect(white).toMatchObject({ lean: 'keep' })
    expect(white?.text).toMatch(/Avoid exchanges/)
    const black = tradeAdvice(side(iqp, 'b'), structure).find((a) => a.id === 'structure')
    expect(black).toMatchObject({ lean: 'trade' })
    expect(black?.text).toMatch(/Trade pieces towards an endgame/)
  })

  it('structure: leaves out plans about pawn exchanges', () => {
    // King's Indian complex: "Choose the moment to close with d4-d5 or to exchange on e5."
    const fen = 'r1bq1rk1/pppn1pbp/3p1np1/4p3/2PPP3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 8'
    const advice = tradeAdvice(fen, { kind: 'kingsIndianComplex', reversed: false })
    expect(advice.map((a) => a.id)).not.toContain('structure')
  })
})
