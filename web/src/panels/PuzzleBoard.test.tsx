import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PuzzleBoard } from './PuzzleBoard.js'
import type { BlunderRef } from '../api-types.js'

const blunder: BlunderRef = {
  url: 'u', ply: 20, san: 'a3', bestSan: 'e4',
  fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  cpLoss: 300, type: 'missed_tactic', missed: true, openingName: '', movesAfter: [],
}

describe('PuzzleBoard', () => {
  it('prompts for the move and hides the answer until revealed', () => {
    render(<PuzzleBoard blunder={blunder} />)
    expect(screen.getByText(/Your move/)).toBeTruthy()
    expect(screen.queryByText(/e4/)).toBeNull() // answer hidden
    fireEvent.click(screen.getByRole('button', { name: /reveal/i }))
    expect(screen.getByText(/Best was e4/)).toBeTruthy()
  })
})

// --- Optional engine check for near-best moves (acceptMove) ---------------------
// The real board needs drag-and-drop and layout APIs jsdom lacks, so these tests
// swap in a plain grid of square buttons that drives the same onSquareClick path.
import { vi, beforeAll, afterEach } from 'vitest'
import { act, cleanup } from '@testing-library/react'
import type { PuzzleState } from './PuzzleBoard.js'

vi.mock('../ThemedBoard.js', () => ({
  ThemedBoard: ({ onSquareClick, arePiecesDraggable }: { onSquareClick?: (s: string) => void; arePiecesDraggable?: boolean }) => (
    <div data-testid="board" data-draggable={String(arePiecesDraggable)}>
      {['e2', 'e4', 'g1', 'f3', 'b1', 'c3'].map((s) => (
        <button key={s} type="button" data-testid={`sq-${s}`} onClick={() => onSquareClick?.(s)} />
      ))}
    </div>
  ),
}))

describe('PuzzleBoard acceptMove', () => {
  beforeAll(() => {
    if (!('ResizeObserver' in globalThis)) {
      vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
    }
  })
  afterEach(cleanup)

  function deferred() {
    let resolve!: (v: boolean) => void
    let reject!: (e: unknown) => void
    const promise = new Promise<boolean>((res, rej) => { resolve = res; reject = rej })
    return { promise, resolve, reject }
  }

  function setup(acceptMove?: (san: string) => Promise<boolean>) {
    const results: boolean[] = []
    let state: PuzzleState | null = null
    const props = {
      blunder,
      onResult: (ok: boolean) => { results.push(ok) },
      onStateChange: (s: PuzzleState) => { state = s },
      acceptMove,
    }
    const view = render(<PuzzleBoard {...props} />)
    const tap = (from: string, to: string) => {
      fireEvent.click(screen.getByTestId(`sq-${from}`))
      fireEvent.click(screen.getByTestId(`sq-${to}`))
    }
    return { results, state: () => state!, tap, view, props }
  }

  it('without acceptMove, a legal non-best move is simply wrong', () => {
    const t = setup()
    t.tap('g1', 'f3')
    expect(t.state()).toMatchObject({ committed: true, lastWrongSan: 'Nf3', wrong: 1, solved: false })
    expect(t.results).toEqual([])
  })

  it('does not count putting a piece back on its own square as an attempt', () => {
    const t = setup()
    t.tap('e2', 'e2')
    expect(t.state()).toMatchObject({ wrong: 0, committed: false, solved: false })
    expect(t.results).toEqual([])
  })

  it('does not count a move that is not legal as an attempt', () => {
    const t = setup()
    t.tap('e2', 'f3')
    expect(t.state()).toMatchObject({ wrong: 0, committed: false, solved: false })
  })

  it('solves on the best move without consulting acceptMove', () => {
    const accept = vi.fn(() => Promise.resolve(true))
    const t = setup(accept)
    t.tap('e2', 'e4')
    expect(t.state()).toMatchObject({ solved: true })
    expect(t.state().altSan ?? null).toBeNull()
    expect(accept).not.toHaveBeenCalled()
    expect(t.results).toEqual([true])
  })

  it('shows a checking state, then solves when the move is accepted', async () => {
    const d = deferred()
    const accept = vi.fn(() => d.promise)
    const t = setup(accept)
    t.tap('g1', 'f3')
    expect(accept).toHaveBeenCalledWith('Nf3')
    expect(t.state()).toMatchObject({ checking: true, solved: false })
    expect(t.results).toEqual([])
    await act(async () => { d.resolve(true) })
    expect(t.state()).toMatchObject({ checking: false, solved: true, altSan: 'Nf3' })
    expect(t.results).toEqual([true])
  })

  it('falls back to the wrong-move path when the move is not accepted', async () => {
    const d = deferred()
    const t = setup(() => d.promise)
    t.tap('g1', 'f3')
    await act(async () => { d.resolve(false) })
    expect(t.state()).toMatchObject({ checking: false, committed: true, lastWrongSan: 'Nf3', wrong: 1, solved: false })
    expect(t.results).toEqual([])
  })

  it('treats a failed check as not accepted', async () => {
    const d = deferred()
    const t = setup(() => d.promise)
    t.tap('g1', 'f3')
    await act(async () => { d.reject(new Error('engine died')) })
    expect(t.state()).toMatchObject({ checking: false, committed: true, lastWrongSan: 'Nf3', solved: false })
    expect(t.results).toEqual([])
  })

  it('locks the board while checking', () => {
    const accept = vi.fn(() => deferred().promise)
    const t = setup(accept)
    t.tap('g1', 'f3')
    t.tap('b1', 'c3')
    expect(accept).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('board').getAttribute('data-draggable')).toBe('false')
  })

  it('ignores a late verdict after the answer was revealed', async () => {
    const d = deferred()
    const t = setup(() => d.promise)
    t.tap('g1', 'f3')
    t.view.rerender(<PuzzleBoard {...t.props} forceReveal />)
    expect(t.state()).toMatchObject({ revealed: true, checking: false })
    await act(async () => { d.resolve(true) })
    expect(t.state()).toMatchObject({ revealed: true, solved: false })
    expect(t.results).toEqual([false])
  })

  it('ignores a late verdict after unmount', async () => {
    const d = deferred()
    const t = setup(() => d.promise)
    t.tap('g1', 'f3')
    t.view.unmount()
    await act(async () => { d.resolve(true) })
    expect(t.results).toEqual([])
  })
})

describe('PuzzleFeedback', () => {
  it('says an accepted alternative is also good and names the engine move', async () => {
    const { PuzzleFeedback } = await import('./PuzzleBoard.js')
    render(<PuzzleFeedback state={{ solved: true, revealed: false, wrong: 0, lastWrongSan: null, altSan: 'Nf3' }} blunder={blunder} />)
    expect(screen.getByText('✓ Also good — Nf3. Engine prefers e4.')).toBeTruthy()
  })

  it('shows a checking note while the engine decides', async () => {
    const { PuzzleFeedback } = await import('./PuzzleBoard.js')
    render(<PuzzleFeedback state={{ solved: false, revealed: false, wrong: 0, lastWrongSan: null, checking: true }} blunder={blunder} />)
    expect(screen.getByText('checking…')).toBeTruthy()
  })
})
