import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { TradeCard } from './TradeCard.js'

const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'
const AHEAD = '4k3/pppp4/8/8/8/8/PPPP4/RN2K3 w - - 0 1'
const base = { fenBefore: RUY, san: 'Bxc6', bestSan: 'Ba4', structure: null, movesAfter: ['dxc6'] }

describe('TradeCard', () => {
  afterEach(cleanup)

  it('before the move, lists what speaks for and against exchanging, without the answer', () => {
    render(<TradeCard item={{ ...base, fenBefore: AHEAD, trade: 'traded' }} answered={false} />)
    expect(screen.getByText('Trade decision')).toBeTruthy()
    expect(screen.getByText(/You are ahead in material/)).toBeTruthy()
    expect(screen.getByText('trade')).toBeTruthy()
    expect(screen.queryByText(/the engine kept the pieces on/)).toBeNull()
  })

  it('says so when no rule of thumb applies', () => {
    render(<TradeCard item={{ ...base, trade: 'traded' }} answered={false} />)
    expect(screen.getByText(/No rule of thumb settles this one/)).toBeTruthy()
  })

  it('after the move, says who exchanged and who kept the pieces on', () => {
    const view = render(<TradeCard item={{ ...base, trade: 'traded' }} answered />)
    expect(screen.getByText('You exchanged (Bxc6); the engine kept the pieces on (Ba4).')).toBeTruthy()
    view.rerender(<TradeCard item={{ ...base, san: 'Ba4', bestSan: 'Bxc6', trade: 'missed' }} answered />)
    expect(screen.getByText('The engine exchanged (Bxc6); you kept the pieces on (Ba4).')).toBeTruthy()
    view.rerender(<TradeCard item={{ ...base, san: 'Bg5', bestSan: 'Kd2', movesAfter: ['Bxg5'], trade: 'allowed' }} answered />)
    expect(screen.getByText("Your Bg5 let them exchange (Bxg5); the engine's Kd2 did not.")).toBeTruthy()
  })
})
