import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BlunderList } from './BlunderList.js'
import type { BlunderRef } from '../api-types.js'

const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const blunders: BlunderRef[] = [
  { url: 'u', ply: 20, san: 'Qd5', bestSan: 'Nf3', fenBefore: 'rnbqkbnr/pp1ppppp/2p5/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', cpLoss: 400, type: 'hung_piece', missed: false, openingName: '', movesAfter: [] },
  { url: 'u2', ply: 22, san: 'a4', bestSan: 'b4', fenBefore: start, cpLoss: 300, type: 'fork', missed: true, openingName: '', movesAfter: [] },
]

describe('BlunderList', () => {
  beforeAll(() => {
    if (!('ResizeObserver' in globalThis)) {
      vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
    }
  })

  it('renders a caption per blunder', () => {
    render(<BlunderList blunders={blunders} />)
    expect(screen.getByText(/Played Qd5/)).toBeTruthy()
    expect(screen.getByText(/Played a4/)).toBeTruthy()
  })

  it('filters the shown blunders by mistake type', () => {
    render(<BlunderList blunders={blunders} />)
    fireEvent.change(screen.getByLabelText(/filter by type/), { target: { value: 'fork' } })
    expect(screen.queryByText(/Played Qd5/)).toBeNull() // hung_piece hidden
    expect(screen.getByText(/Played a4/)).toBeTruthy()   // fork shown
  })

  it('is for browsing only: solving lives in Practice', () => {
    render(<BlunderList blunders={blunders} />)
    expect(screen.queryByLabelText(/mode/)).toBeNull()
  })
})
