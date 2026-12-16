import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { StructureCard } from './StructureCard.js'

const IQP = { kind: 'isolatedQueenPawn' as const, reversed: false }

function Harness({ answered, side = 'w' as 'w' | 'b' }: { answered: boolean; side?: 'w' | 'b' }) {
  const [pick, setPick] = useState<string | null>(null)
  return <StructureCard structure={IQP} sideToMove={side} answered={answered} pick={pick} onPick={setPick} />
}

describe('StructureCard', () => {
  afterEach(cleanup)

  it('names the structure and says what defines it', () => {
    render(<Harness answered={false} />)
    expect(screen.getByText("Isolated queen's pawn")).toBeTruthy()
    expect(screen.getByText(/White has an isolated pawn on d4/)).toBeTruthy()
  })

  it("asks which of the mover's plans fits, before the move", () => {
    render(<Harness answered={false} />)
    const options = screen.getAllByRole('radio')
    // White's three plans plus "none of these".
    expect(options).toHaveLength(4)
    expect(screen.getByLabelText(/Prepare the d4-d5 break/)).toBeTruthy()
    expect(screen.getByLabelText('None of these')).toBeTruthy()
    // The opponent's plans stay out of sight until the move is made.
    expect(screen.queryByText(/Blockade the pawn on d5/)).toBeNull()
  })

  it("offers Black's plans when Black is to move", () => {
    render(<Harness answered={false} side="b" />)
    expect(screen.getByLabelText(/Blockade the pawn on d5/)).toBeTruthy()
    expect(screen.queryByLabelText(/Prepare the d4-d5 break/)).toBeNull()
  })

  it('after the move, shows both sides and marks the plan that was picked', () => {
    const view = render(<Harness answered={false} />)
    fireEvent.click(screen.getByLabelText(/Prepare the d4-d5 break/))
    view.rerender(<Harness answered />)
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(screen.getByText(/Blockade the pawn on d5/)).toBeTruthy()
    expect(screen.getByText(/Prepare the d4-d5 break/).closest('li')?.textContent).toMatch(/your pick/)
    expect(screen.getByText(/Use e5 and c5 for the knights/).closest('li')?.textContent).not.toMatch(/your pick/)
  })
})
