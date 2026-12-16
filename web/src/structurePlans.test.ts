import { describe, it, expect } from 'vitest'
import { STRUCTURE_KINDS } from './pawnStructure.js'
import { structureText, plansFor } from './structurePlans.js'

describe('structureText', () => {
  it('has a rule and two or three plans per side for every structure, in both orientations', () => {
    for (const kind of STRUCTURE_KINDS) {
      for (const reversed of [false, true]) {
        const t = structureText({ kind, reversed })
        const all = [t.name, t.rule, ...t.whitePlans, ...t.blackPlans]
        expect(t.rule.length, kind).toBeGreaterThan(10)
        for (const plans of [t.whitePlans, t.blackPlans]) {
          expect(plans.length, kind).toBeGreaterThanOrEqual(2)
          expect(plans.length, kind).toBeLessThanOrEqual(3)
        }
        for (const line of all) expect(line, kind).not.toMatch(/[{}]/)
      }
    }
  })

  it('describes the book orientation as written', () => {
    const t = structureText({ kind: 'isolatedQueenPawn', reversed: false })
    expect(t.name).toBe("Isolated queen's pawn")
    expect(t.rule).toBe('White has an isolated pawn on d4 with no c- or e-pawns, and Black has no c- or d-pawn.')
    expect(t.whitePlans[1]).toBe('Prepare the d4-d5 break to open the centre once the pieces are active.')
    expect(t.blackPlans[0]).toBe('Blockade the pawn on d5, ideally with a knight.')
  })

  it('swaps the sides and mirrors the squares when colours are reversed', () => {
    const t = structureText({ kind: 'isolatedQueenPawn', reversed: true })
    expect(t.name).toBe("Isolated queen's pawn (colours reversed)")
    expect(t.rule).toBe('Black has an isolated pawn on d5 with no c- or e-pawns, and White has no c- or d-pawn.')
    expect(t.blackPlans[1]).toBe('Prepare the d5-d4 break to open the centre once the pieces are active.')
    expect(t.whitePlans[0]).toBe('Blockade the pawn on d4, ideally with a knight.')
  })
})

describe('plansFor', () => {
  it("gives the mover's plans as `mine` and the other side's as `theirs`", () => {
    const id = { kind: 'isolatedQueenPawn' as const, reversed: false }
    const t = structureText(id)
    expect(plansFor(id, 'w')).toEqual({ mine: t.whitePlans, theirs: t.blackPlans })
    expect(plansFor(id, 'b')).toEqual({ mine: t.blackPlans, theirs: t.whitePlans })
  })
})
