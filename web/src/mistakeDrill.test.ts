import { describe, it, expect } from 'vitest'
import type { GameMove, GameSummary } from './api-types.js'
import { selectMistakes, isAcceptable, checkMove, gradeAlternative } from './mistakeDrill.js'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function mv(over: Partial<GameMove> = {}): GameMove {
  return {
    ply: 31, san: 'Nf3', bestSan: 'e4', evalCp: 0, cpLoss: 150, isPlayerMove: true,
    severity: 'mistake', type: 'positional', missed: false, fenBefore: START,
    phase: 'middlegame', clockSeconds: null, ...over,
  }
}

function game(moves: GameMove[], color: 'white' | 'black' = 'white'): GameSummary {
  return {
    gameId: 'g1', url: 'https://example.test/g1', playedAt: '2026-01-01T00:00:00Z', color,
    result: 'loss', eco: 'C50', openingName: 'Italian Game: Giuoco Piano', family: 'Italian Game',
    accuracy: 80, accuracyStrict: 75, accuracyByPhase: { opening: 90, middlegame: 70, endgame: 80 },
    playerRating: 1500, opponentRating: 1500, wasWinning: false, turningPointIdx: null, moves,
  }
}

const pick = (moves: GameMove[], color: 'white' | 'black' = 'white') => selectMistakes([game(moves, color)])

describe('selectMistakes', () => {
  it('keeps player mistakes and blunders', () => {
    expect(pick([mv({ severity: 'mistake' })])).toHaveLength(1)
    expect(pick([mv({ severity: 'blunder' })])).toHaveLength(1)
  })

  it('covers every phase and says which phase each one is from', () => {
    const out = pick([
      mv({ ply: 9, phase: 'opening', cpLoss: 300, severity: 'blunder' }),
      mv({ ply: 31, phase: 'middlegame', cpLoss: 200 }),
      mv({ ply: 81, phase: 'endgame', cpLoss: 100 }),
    ])
    expect(out.map((b) => b.phase)).toEqual(['opening', 'middlegame', 'endgame'])
  })

  it('drops inaccuracies, opponent moves and moves made in an already lost game', () => {
    expect(pick([mv({ severity: 'inaccuracy' })])).toHaveLength(0)
    expect(pick([mv({ severity: 'ok' })])).toHaveLength(0)
    expect(pick([mv({ type: 'lost_position', severity: 'blunder' })])).toHaveLength(0)
    expect(pick([mv({ isPlayerMove: false, severity: 'blunder' })])).toHaveLength(0)
  })

  it('drops positions already lost for the mover (evalCp is white-POV)', () => {
    expect(pick([mv({ evalCp: -250 })], 'white')).toHaveLength(0)
    expect(pick([mv({ evalCp: -200 })], 'white')).toHaveLength(0)
    expect(pick([mv({ evalCp: -199 })], 'white')).toHaveLength(1)
    expect(pick([mv({ evalCp: 250 })], 'black')).toHaveLength(0)
    expect(pick([mv({ evalCp: -250 })], 'black')).toHaveLength(1)
    expect(pick([mv({ evalCp: 1500 })], 'black')).toHaveLength(0)
  })

  it('drops mistakes that tolerant grading would accept anyway (far ahead, win-% barely moves)', () => {
    // Up 15 pawns, a 300 cp slip costs under 1 win-% point: replaying it would pass.
    expect(pick([mv({ evalCp: 1500, cpLoss: 300, severity: 'blunder' })], 'white')).toHaveLength(0)
    expect(pick([mv({ evalCp: -1500, cpLoss: 300, severity: 'blunder' })], 'black')).toHaveLength(0)
    // From a modest edge the same slip is a real swing.
    expect(pick([mv({ evalCp: 150, cpLoss: 300, severity: 'blunder' })], 'white')).toHaveLength(1)
  })

  it('sorts by cpLoss descending and carries game context', () => {
    const moves = [
      mv({ ply: 31, san: 'a3', cpLoss: 120 }),
      mv({ ply: 32, san: 'a6', isPlayerMove: false, severity: 'ok', cpLoss: 0 }),
      mv({ ply: 33, san: 'b3', cpLoss: 400, severity: 'blunder', type: 'fork' }),
      mv({ ply: 34, san: 'b6', isPlayerMove: false, severity: 'ok', cpLoss: 0 }),
      mv({ ply: 35, san: 'c3', severity: 'ok', cpLoss: 0 }),
      mv({ ply: 36, san: 'c6', isPlayerMove: false, severity: 'ok', cpLoss: 0 }),
      mv({ ply: 37, san: 'd3', severity: 'ok', cpLoss: 0 }),
    ]
    const out = pick(moves)
    expect(out.map((b) => b.ply)).toEqual([33, 31])
    expect(out[0]).toMatchObject({
      url: 'https://example.test/g1', san: 'b3', bestSan: 'e4', fenBefore: START, cpLoss: 400,
      type: 'fork', missed: false, openingName: 'Italian Game: Giuoco Piano', family: 'Italian Game',
    })
    expect(out[0].movesAfter).toEqual(['b6', 'c3', 'c6', 'd3'])
    expect(out[1].movesAfter).toEqual(['a6', 'b3', 'b6', 'c3'])
  })
})

describe('selectMistakes: pawn structure', () => {
  const IQP = 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 10'
  // Same pawns, a piece placed differently.
  const IQP_EARLIER = 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 9'
  // Before ...cxd4 and the recapture: Black still has a c-pawn, White an e-pawn.
  const BEFORE_TRADE = 'r1bq1rk1/pp2bppp/2n1pn2/2p5/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 9'
  const quiet = (fenBefore: string, ply: number) => mv({ ply, fenBefore, severity: 'ok', cpLoss: 0 })

  it('names the structure when the pawns have stood still for two plies', () => {
    const out = pick([quiet(IQP_EARLIER, 29), quiet(IQP_EARLIER, 30), mv({ ply: 31, fenBefore: IQP })])
    expect(out[0].structure).toEqual({ kind: 'isolatedQueenPawn', reversed: false })
  })

  it('leaves it unnamed while the pawns are still changing', () => {
    const out = pick([quiet(BEFORE_TRADE, 29), quiet(IQP_EARLIER, 30), mv({ ply: 31, fenBefore: IQP })])
    expect(out[0].structure).toBeNull()
  })

  it('leaves it unnamed when the position fits no structure, or the game is too young to tell', () => {
    expect(pick([quiet(START, 29), quiet(START, 30), mv({ ply: 31 })])[0].structure).toBeNull()
    expect(pick([mv({ ply: 31, fenBefore: IQP })])[0].structure).toBeNull()
  })
})

describe('selectMistakes: trade decisions', () => {
  const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'

  it('marks a mistake that was an exchange the engine would not have made', () => {
    expect(pick([mv({ fenBefore: RUY, san: 'Bxc6', bestSan: 'Ba4' })])[0].trade).toBe('traded')
  })
  it('marks an exchange the engine wanted and you did not make', () => {
    expect(pick([mv({ fenBefore: RUY, san: 'Ba4', bestSan: 'Bxc6' })])[0].trade).toBe('missed')
  })
  it("uses the opponent's next move to spot an exchange you allowed", () => {
    const fen = '4k3/4b3/8/8/7P/8/8/2B1K3 w - - 0 1'
    const out = pick([
      mv({ ply: 31, fenBefore: fen, san: 'Bg5', bestSan: 'Kd2' }),
      mv({ ply: 32, san: 'Bxg5', isPlayerMove: false, severity: 'ok', cpLoss: 0 }),
    ])
    expect(out[0].trade).toBe('allowed')
  })
  it('leaves other mistakes unmarked', () => {
    expect(pick([mv()])[0].trade).toBeNull()
  })
})

describe('isAcceptable', () => {
  it('accepts moves within 2 win-% points of best', () => {
    expect(isAcceptable(0, 0)).toBe(true)
    expect(isAcceptable(0, 30)).toBe(true)
    expect(isAcceptable(0, -20)).toBe(true)
    expect(isAcceptable(1000, 900)).toBe(true)
    expect(isAcceptable(9900, 9900)).toBe(true)
  })

  it('rejects moves that give up more than 2 win-% points', () => {
    expect(isAcceptable(0, -25)).toBe(false)
    expect(isAcceptable(500, 400)).toBe(false)
    expect(isAcceptable(9900, 0)).toBe(false)
  })
})

describe('checkMove', () => {
  // Scripted evaluator: answers by position, records the order it was asked in.
  function fakeEval(script: Record<string, number | null>) {
    const asked: string[] = []
    let running = 0
    let overlapped = false
    const evalFen = async (fen: string) => {
      asked.push(fen)
      running++
      if (running > 1) overlapped = true
      await Promise.resolve()
      running--
      const key = Object.keys(script).find((k) => fen.startsWith(k))
      return key === undefined ? null : script[key]
    }
    return { evalFen, asked, overlapped: () => overlapped }
  }
  // Placement prefixes of the positions after 1.e4 and after 1.Nf3 from the start.
  const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b'
  const AFTER_NF3 = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b'

  it('accepts a move close to best (scores are for the opponent, so negated)', async () => {
    const f = fakeEval({ [AFTER_E4]: -40, [AFTER_NF3]: -30 })
    expect(await checkMove(START, 'e4', 'Nf3', f.evalFen)).toBe(true)
  })

  it('rejects a move clearly worse than best', async () => {
    const f = fakeEval({ [AFTER_E4]: -40, [AFTER_NF3]: 100 })
    expect(await checkMove(START, 'e4', 'Nf3', f.evalFen)).toBe(false)
  })

  it('evaluates best first, then the user move, one at a time', async () => {
    const f = fakeEval({ [AFTER_E4]: -40, [AFTER_NF3]: -30 })
    await checkMove(START, 'e4', 'Nf3', f.evalFen)
    expect(f.asked).toHaveLength(2)
    expect(f.asked[0].startsWith(AFTER_E4)).toBe(true)
    expect(f.asked[1].startsWith(AFTER_NF3)).toBe(true)
    expect(f.overlapped()).toBe(false)
  })

  it('returns false when the engine gives no answer', async () => {
    expect(await checkMove(START, 'e4', 'Nf3', fakeEval({ [AFTER_NF3]: -30 }).evalFen)).toBe(false)
    expect(await checkMove(START, 'e4', 'Nf3', fakeEval({ [AFTER_E4]: -40 }).evalFen)).toBe(false)
  })

  it('accepts a checkmating move without asking the engine about it', async () => {
    // Best (per the stored analysis) is a slower win; the user mates at once.
    const fen = '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1'
    const f = fakeEval({ '6k1/5ppp/8/8/8/8/8/3RK3 b': -800 })
    expect(await checkMove(fen, 'Rd1', 'Ra8#', f.evalFen)).toBe(true)
    expect(f.asked).toHaveLength(1)
  })

  it('grades a stalemating move as dead equal without asking the engine about it', async () => {
    // White: Kf7, Qg5; Black: Kh8. Qg6 stalemates; best keeps a winning position.
    const fen = '7k/5K2/8/6Q1/8/8/8/8 w - - 0 1'
    const f = fakeEval({ '7k/5K2/8/8/8/8/8/6Q1 b': -9900 })
    expect(await checkMove(fen, 'Qg1', 'Qg6', f.evalFen)).toBe(false)
    expect(f.asked).toHaveLength(1)
  })

  it('skips the second search when the check was abandoned', async () => {
    const f = fakeEval({ [AFTER_E4]: -40, [AFTER_NF3]: -30 })
    expect(await checkMove(START, 'e4', 'Nf3', f.evalFen, () => true)).toBe(false)
    expect(f.asked).toHaveLength(1)
  })

  it('returns false for a move that is not legal in the position', async () => {
    const f = fakeEval({ [AFTER_E4]: -40 })
    expect(await checkMove(START, 'e4', 'Qh5', f.evalFen)).toBe(false)
    expect(await checkMove(START, 'Qh5', 'e4', f.evalFen)).toBe(false)
  })
})

describe('gradeAlternative', () => {
  const item = { fenBefore: START, bestSan: 'e4', san: 'Nf3' }

  it('never accepts the move that was the original mistake, and does not ask the engine', async () => {
    let asked = 0
    const evalFen = async () => { asked++; return 0 }
    expect(await gradeAlternative(item, 'Nf3', evalFen)).toBe(false)
    expect(asked).toBe(0)
  })

  it('grades any other move with the engine', async () => {
    expect(await gradeAlternative(item, 'd4', async () => -30)).toBe(true)
  })
})
