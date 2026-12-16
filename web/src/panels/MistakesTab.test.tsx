import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MistakesTab, filterFor } from './MistakesTab.js'
import type { GameSummary } from '../api-types.js'

vi.mock('../ThemedBoard.js', () => ({ ThemedBoard: () => <div data-testid="board" /> }))

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const games: GameSummary[] = [{
  gameId: 'g1', url: 'https://example.test/g1', playedAt: '2026-01-01T00:00:00Z', color: 'white',
  result: 'loss', eco: 'C50', openingName: 'Italian Game', family: 'Italian Game',
  accuracy: 80, accuracyStrict: 75, accuracyByPhase: { opening: 90, middlegame: 70, endgame: 80 },
  playerRating: 1500, opponentRating: 1500, wasWinning: false, turningPointIdx: null,
  moves: [{
    ply: 31, san: 'a3', bestSan: 'e4', evalCp: 0, cpLoss: 400, isPlayerMove: true, severity: 'blunder',
    type: 'fork', missed: false, fenBefore: START, phase: 'middlegame', clockSeconds: null,
  }],
}]

describe('MistakesTab', () => {
  beforeAll(() => {
    if (!('ResizeObserver' in globalThis)) {
      vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
    }
  })
  afterEach(() => { cleanup(); localStorage.clear() })

  const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed')

  it('opens on the practice drill', () => {
    render(<MistakesTab games={games} blunders={[]} focus={null} />)
    expect(pressed('Solve as puzzles')).toBe('true')
    expect(screen.getByText('Your mistakes')).toBeTruthy()
    expect(screen.queryByText('Blunders')).toBeNull()
  })

  it('switches to the browse grid and back', () => {
    render(<MistakesTab games={games} blunders={[]} focus={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'View with answers' }))
    expect(pressed('View with answers')).toBe('true')
    expect(screen.getByText('Blunders')).toBeTruthy()
    expect(screen.queryByText('Your mistakes')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Solve as puzzles' }))
    expect(screen.getByText('Your mistakes')).toBeTruthy()
  })

  it('goes to the drill when a coaching card routes in while browsing', () => {
    const view = render(<MistakesTab games={games} blunders={[]} focus={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'View with answers' }))
    view.rerender(<MistakesTab games={games} blunders={[]} focus={{ practice: 'tactics', type: 'fork' }} />)
    expect(pressed('Solve as puzzles')).toBe('true')
    expect((screen.getByLabelText('Mistake type') as HTMLSelectElement).value).toBe('fork')
  })
})

describe('filterFor', () => {
  it('has no filter when nothing routed in', () => {
    expect(filterFor(null)).toBeUndefined()
  })
  it('routes a tactic card to its mistake type in every phase', () => {
    expect(filterFor({ practice: 'tactics', type: 'fork' })).toEqual({ type: 'fork' })
  })
  it('routes a hung-piece tile by piece only', () => {
    expect(filterFor({ practice: 'tactics', type: 'hung_piece', hungPiece: 'b' })).toEqual({ hungPiece: 'b' })
  })
  it('routes an opening to opening-phase mistakes in that opening', () => {
    expect(filterFor({ practice: 'opening', family: 'Italian Game' })).toEqual({ phase: 'opening', family: 'Italian Game' })
  })
  it('routes the middlegame cards to the middlegame, with the type when given', () => {
    expect(filterFor({ practice: 'middlegame' })).toEqual({ phase: 'middlegame', type: undefined })
    expect(filterFor({ practice: 'middlegame', type: 'positional' })).toEqual({ phase: 'middlegame', type: 'positional' })
  })
})
