import { describe, it, expect } from 'vitest'
import { filterFor } from './PracticeTab.js'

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
