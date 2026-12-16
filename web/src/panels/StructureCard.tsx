import { useId } from 'react'
import type { StructureId } from '../pawnStructure.js'
import { structureText, plansFor } from '../structurePlans.js'

export const NO_PLAN = 'None of these'

const box = { border: '1px solid var(--border)', background: 'var(--surface-2)', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 13 }
const list = { margin: '4px 0 0', paddingLeft: 18 }

// The pawn structure on the board and what it asks for. Before the move it asks
// which plan you are following (naming a reason is what makes the drill teach;
// guessing a move alone does not). The pick is not graded: one move can serve
// several plans. After the move it shows both sides' plans, with yours marked.
export function StructureCard({ structure, sideToMove, answered, pick, onPick }: {
  structure: StructureId
  sideToMove: 'w' | 'b'
  answered: boolean
  pick: string | null
  onPick: (plan: string) => void
}) {
  const group = useId()
  const text = structureText(structure)
  const { mine, theirs } = plansFor(structure, sideToMove)
  const [me, them] = sideToMove === 'w' ? ['White', 'Black'] : ['Black', 'White']

  return (
    <div style={box}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{text.name}</div>
      <div style={{ color: 'var(--muted)', marginBottom: 6 }}>{text.rule}</div>
      {!answered ? (
        <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600, padding: 0 }}>Which plan are you following?</legend>
          {[...mine, NO_PLAN].map((plan) => (
            <label key={plan} style={{ display: 'flex', gap: 6, alignItems: 'baseline', marginTop: 4, cursor: 'pointer' }}>
              <input type="radio" name={group} checked={pick === plan} onChange={() => onPick(plan)} />
              <span>{plan}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <>
          <div style={{ fontWeight: 600 }}>{me}'s plans</div>
          <ul style={list}>
            {mine.map((plan) => (
              <li key={plan} style={pick === plan ? { fontWeight: 600 } : undefined}>
                <span>{plan}</span>{pick === plan && <span style={{ color: 'var(--muted)', fontWeight: 400 }}> — your pick</span>}
              </li>
            ))}
          </ul>
          {pick === NO_PLAN && <div style={{ color: 'var(--muted)', marginTop: 4 }}>Your pick: none of these.</div>}
          <div style={{ fontWeight: 600, marginTop: 8 }}>{them}'s plans</div>
          <ul style={list}>{theirs.map((plan) => <li key={plan}>{plan}</li>)}</ul>
        </>
      )}
    </div>
  )
}
