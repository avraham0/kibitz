import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MiddlegameMistakes } from './MiddlegameMistakes.js'
import type { GameMove, GameSummary, MistakeType } from '../api-types.js'

// The real board needs layout APIs jsdom lacks; these tests are about which
// positions are offered and how the filter behaves, not about moving pieces.
vi.mock('../ThemedBoard.js', () => ({ ThemedBoard: () => <div data-testid="board" /> }))

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function mv(ply: number, type: MistakeType, over: Partial<GameMove> = {}): GameMove {
  return {
    ply, san: 'a3', bestSan: 'e4', evalCp: 0, cpLoss: 150, isPlayerMove: true, severity: 'mistake',
    type, missed: false, fenBefore: START, phase: 'middlegame', clockSeconds: null, ...over,
  }
}

function game(moves: GameMove[]): GameSummary {
  return {
    gameId: 'g1', url: 'https://example.test/g1', playedAt: '2026-01-01T00:00:00Z', color: 'white',
    result: 'loss', eco: 'C50', openingName: 'Italian Game', family: 'Italian Game',
    accuracy: 80, accuracyStrict: 75, accuracyByPhase: { opening: 90, middlegame: 70, endgame: 80 },
    playerRating: 1500, opponentRating: 1500, wasWinning: false, turningPointIdx: null, moves,
  }
}

const noEngine = async () => null
const select = () => screen.getByLabelText('Mistake type') as HTMLSelectElement

describe('MiddlegameMistakes', () => {
  beforeAll(() => {
    if (!('ResizeObserver' in globalThis)) {
      vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
    }
  })
  afterEach(() => { cleanup(); localStorage.clear() })

  it('says so when there are no middlegame mistakes', () => {
    render(<MiddlegameMistakes games={[game([mv(5, 'positional', { phase: 'opening' })])]} evalFen={noEngine} />)
    expect(screen.getByText(/No middlegame mistakes found/)).toBeTruthy()
  })

  it('lists each mistake type present with its count', () => {
    const games = [game([mv(31, 'positional'), mv(33, 'positional'), mv(35, 'fork')])]
    render(<MiddlegameMistakes games={games} evalFen={noEngine} />)
    const labels = Array.from(select().options).map((o) => o.textContent)
    expect(labels).toEqual(['all types (3)', 'Positional slips (2)', 'Forks (1)'])
    expect(select().value).toBe('all')
    expect(screen.getByText('1 / 3 middlegame mistakes')).toBeTruthy()
  })

  it('opens filtered to the requested type', () => {
    const games = [game([mv(31, 'positional'), mv(33, 'positional'), mv(35, 'fork')])]
    render(<MiddlegameMistakes games={games} initialType="positional" evalFen={noEngine} />)
    expect(select().value).toBe('positional')
    expect(screen.getByText('1 / 2 middlegame mistakes')).toBeTruthy()
  })

  it('keeps the filter usable when the requested type has no positions', () => {
    render(<MiddlegameMistakes games={[game([mv(35, 'fork')])]} initialType="positional" evalFen={noEngine} />)
    expect(screen.getByText('No middlegame mistakes of this type.')).toBeTruthy()
    expect(select().value).toBe('positional')
    expect(Array.from(select().options).map((o) => o.value)).toContain('all')
  })

  it('re-targets the filter when a new type is routed in', () => {
    const games = [game([mv(31, 'positional'), mv(35, 'fork')])]
    const view = render(<MiddlegameMistakes games={games} initialType="positional" evalFen={noEngine} />)
    view.rerender(<MiddlegameMistakes games={games} initialType="fork" evalFen={noEngine} />)
    expect(select().value).toBe('fork')
    view.rerender(<MiddlegameMistakes games={games} evalFen={noEngine} />)
    expect(select().value).toBe('all')
  })
})
