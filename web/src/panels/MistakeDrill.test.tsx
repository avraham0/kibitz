import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MistakeDrill } from './MistakeDrill.js'
import type { GameMove, GameSummary, MistakeType } from '../api-types.js'

// The real board needs layout APIs jsdom lacks; these tests are about which
// positions are offered and how the filters behave, not about moving pieces.
vi.mock('../ThemedBoard.js', () => ({ ThemedBoard: () => <div data-testid="board" /> }))

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function mv(ply: number, type: MistakeType, over: Partial<GameMove> = {}): GameMove {
  return {
    ply, san: 'a3', bestSan: 'e4', evalCp: 0, cpLoss: 150, isPlayerMove: true, severity: 'mistake',
    type, missed: false, fenBefore: START, phase: 'middlegame', clockSeconds: null, ...over,
  }
}

function game(moves: GameMove[], family = 'Italian Game', id = 'g1'): GameSummary {
  return {
    gameId: id, url: `https://example.test/${id}`, playedAt: '2026-01-01T00:00:00Z', color: 'white',
    result: 'loss', eco: 'C50', openingName: family, family,
    accuracy: 80, accuracyStrict: 75, accuracyByPhase: { opening: 90, middlegame: 70, endgame: 80 },
    playerRating: 1500, opponentRating: 1500, wasWinning: false, turningPointIdx: null, moves,
  }
}

const noEngine = async () => null
const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement
const labels = (label: string) => Array.from(select(label).options).map((o) => o.textContent)

describe('MistakeDrill', () => {
  beforeAll(() => {
    if (!('ResizeObserver' in globalThis)) {
      vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
    }
  })
  afterEach(() => { cleanup(); localStorage.clear() })

  it('says so when there are no mistakes', () => {
    render(<MistakeDrill games={[game([mv(5, 'positional', { severity: 'ok' })])]} evalFen={noEngine} />)
    expect(screen.getByText(/No mistakes found/)).toBeTruthy()
  })

  it('lists each mistake type present with its count', () => {
    const games = [game([mv(31, 'positional'), mv(33, 'positional'), mv(35, 'fork')])]
    render(<MistakeDrill games={games} evalFen={noEngine} />)
    expect(labels('Mistake type')).toEqual(['all types (3)', 'Positional slips (2)', 'Forks (1)'])
    expect(select('Mistake type').value).toBe('all')
    expect(screen.getByText('1 / 3 mistakes')).toBeTruthy()
  })

  it('offers every phase, and the other filters count within the chosen phase', () => {
    const games = [game([
      mv(9, 'fork', { phase: 'opening' }), mv(31, 'positional'), mv(33, 'positional'), mv(81, 'fork', { phase: 'endgame' }),
    ])]
    render(<MistakeDrill games={games} evalFen={noEngine} />)
    expect(labels('Phase')).toEqual(['all phases (4)', 'Opening (1)', 'Middlegame (2)', 'Endgame (1)'])
    fireEvent.change(select('Phase'), { target: { value: 'middlegame' } })
    expect(screen.getByText('1 / 2 mistakes')).toBeTruthy()
    expect(labels('Mistake type')).toEqual(['all types (2)', 'Positional slips (2)'])
  })

  it('filters by opening', () => {
    const games = [
      game([mv(31, 'positional'), mv(33, 'fork')], 'Italian Game', 'g1'),
      game([mv(31, 'positional')], 'Sicilian Defense', 'g2'),
    ]
    render(<MistakeDrill games={games} evalFen={noEngine} />)
    expect(labels('Opening')).toEqual(['all openings (3)', 'Italian Game (2)', 'Sicilian Defense (1)'])
    fireEvent.change(select('Opening'), { target: { value: 'Sicilian Defense' } })
    expect(screen.getByText('1 / 1 mistakes')).toBeTruthy()
  })

  it('opens on the filter it is given', () => {
    const games = [game([mv(9, 'positional', { phase: 'opening' }), mv(31, 'positional'), mv(33, 'positional'), mv(35, 'fork')])]
    render(<MistakeDrill games={games} filter={{ phase: 'middlegame', type: 'positional', family: 'Italian Game' }} evalFen={noEngine} />)
    expect(select('Phase').value).toBe('middlegame')
    expect(select('Mistake type').value).toBe('positional')
    expect(select('Opening').value).toBe('Italian Game')
    expect(screen.getByText('1 / 2 mistakes')).toBeTruthy()
  })

  it('keeps the filters usable when nothing matches', () => {
    render(<MistakeDrill games={[game([mv(35, 'fork')])]} filter={{ type: 'positional' }} evalFen={noEngine} />)
    expect(screen.getByText('No mistakes match these filters.')).toBeTruthy()
    expect(select('Mistake type').value).toBe('positional')
    expect(Array.from(select('Mistake type').options).map((o) => o.value)).toContain('all')
  })

  it('re-targets when a new filter is routed in', () => {
    const games = [game([mv(31, 'positional'), mv(35, 'fork')])]
    const view = render(<MistakeDrill games={games} filter={{ type: 'positional' }} evalFen={noEngine} />)
    view.rerender(<MistakeDrill games={games} filter={{ type: 'fork', phase: 'middlegame' }} evalFen={noEngine} />)
    expect(select('Mistake type').value).toBe('fork')
    expect(select('Phase').value).toBe('middlegame')
    view.rerender(<MistakeDrill games={games} evalFen={noEngine} />)
    expect(select('Mistake type').value).toBe('all')
    expect(select('Phase').value).toBe('all')
  })

  it('shows a hung-piece filter as a chip that can be cleared', () => {
    // Nothing hangs after a3 from the starting position, so the piece filter matches nothing.
    render(<MistakeDrill games={[game([mv(31, 'hung_piece')])]} filter={{ hungPiece: 'b' }} evalFen={noEngine} />)
    expect(screen.getByText('No mistakes match these filters.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /bishop hangs/ }))
    expect(screen.getByText('1 / 1 mistakes')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /bishop hangs/ })).toBeNull()
  })

  it('starts fresh when the set of games changes, without revealing the new position', () => {
    const view = render(<MistakeDrill games={[game([mv(31, 'positional')], 'Italian Game', 'g1')]} evalFen={noEngine} />)
    fireEvent.click(screen.getByRole('button', { name: 'reveal' }))
    expect(screen.queryByRole('button', { name: 'reveal' })).toBeNull()
    view.rerender(<MistakeDrill games={[game([mv(41, 'fork')], 'Sicilian Defense', 'g2')]} evalFen={noEngine} />)
    // The new position is unanswered, and only the revealed one was recorded.
    expect(screen.getByRole('button', { name: 'reveal' })).toBeTruthy()
    expect(Object.keys(JSON.parse(localStorage.getItem('kibitz:puzzleSrs') ?? '{}'))).toEqual(['https://example.test/g1#31'])
  })

  describe('pawn structure', () => {
    const IQP = 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 10'
    const quiet = (ply: number, fenBefore: string) => mv(ply, 'positional', { fenBefore, severity: 'ok', cpLoss: 0 })
    // Two IQP mistakes (pawns settled) and one in a position that fits no structure.
    const games = [game([
      quiet(29, IQP), quiet(30, IQP), mv(31, 'positional', { fenBefore: IQP, cpLoss: 300 }),
      quiet(32, IQP), mv(33, 'positional', { fenBefore: IQP, cpLoss: 200 }),
      quiet(34, START), quiet(35, START), mv(36, 'positional', { cpLoss: 100 }),
    ])]

    it('filters by structure, with the unnamed positions as their own group', () => {
      render(<MistakeDrill games={games} evalFen={noEngine} />)
      expect(labels('Pawn structure')).toEqual(['all structures (3)', "Isolated queen's pawn (2)", 'no named structure (1)'])
      fireEvent.change(select('Pawn structure'), { target: { value: 'isolatedQueenPawn' } })
      expect(screen.getByText('1 / 2 mistakes')).toBeTruthy()
      fireEvent.change(select('Pawn structure'), { target: { value: 'none' } })
      expect(screen.getByText('1 / 1 mistakes')).toBeTruthy()
    })

    it('shows the plan card for a position with a named structure, and none without', () => {
      render(<MistakeDrill games={games} evalFen={noEngine} />)
      expect(screen.getByText('Which plan are you following?')).toBeTruthy()
      fireEvent.change(select('Pawn structure'), { target: { value: 'none' } })
      expect(screen.queryByText('Which plan are you following?')).toBeNull()
    })

    it('forgets the picked plan when moving to another position', () => {
      render(<MistakeDrill games={games} evalFen={noEngine} />)
      fireEvent.click(screen.getByLabelText('None of these'))
      expect((screen.getByLabelText('None of these') as HTMLInputElement).checked).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: /next/ }))
      expect((screen.getByLabelText('None of these') as HTMLInputElement).checked).toBe(false)
    })
  })

  describe('trade decisions', () => {
    const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'
    const games = [game([
      mv(31, 'positional', { fenBefore: RUY, san: 'Bxc6', bestSan: 'Ba4', cpLoss: 300 }),
      mv(33, 'positional', { fenBefore: RUY, san: 'Ba4', bestSan: 'Bxc6', cpLoss: 200 }),
      mv(35, 'positional', { cpLoss: 100 }),
    ])]

    it('filters by the kind of trade decision', () => {
      render(<MistakeDrill games={games} evalFen={noEngine} />)
      expect(labels('Trade decision')).toEqual([
        'all positions (3)', 'You traded, engine kept pieces (1)', 'Engine traded, you kept pieces (1)', 'You allowed a trade (0)',
      ])
      fireEvent.change(select('Trade decision'), { target: { value: 'missed' } })
      expect(screen.getByText('1 / 1 mistakes')).toBeTruthy()
    })

    it('shows the trade card only on trade decisions', () => {
      render(<MistakeDrill games={games} evalFen={noEngine} />)
      expect(screen.getByText('Trade decision')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: /next/ }))
      fireEvent.click(screen.getByRole('button', { name: /next/ }))
      expect(screen.queryByText('Trade decision')).toBeNull()
    })
  })
})
