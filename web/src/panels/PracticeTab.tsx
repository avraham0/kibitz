import { useMemo } from 'react'
import type { GameSummary, SuggestionAction } from '../api-types.js'
import { MistakeDrill, type DrillFilter } from './MistakeDrill.js'

// The filter a coaching card, hung-piece tile or openings row asks for. A
// hung-piece tile filters by piece only (the type stays "all"): hanging a bishop
// is detected geometrically, independent of how the mistake was classified.
export function filterFor(focus: SuggestionAction | null): DrillFilter | undefined {
  if (!focus) return undefined
  if (focus.practice === 'tactics') return focus.hungPiece ? { hungPiece: focus.hungPiece } : { type: focus.type }
  if (focus.practice === 'opening') return { phase: 'opening', family: focus.family }
  return { phase: 'middlegame', type: focus.type }
}

// Practice is one drill over your own mistakes. The user normally arrives via a
// coaching card, which picks the filters; `focus` is the routed SuggestionAction.
export function PracticeTab({ games, focus, onOpenGame }: {
  games: GameSummary[]
  focus: SuggestionAction | null
  onOpenGame?: (id: string, ply?: number) => void
}) {
  const filter = useMemo(() => filterFor(focus), [focus])
  return (
    <section>
      <MistakeDrill games={games} filter={filter} onOpenGame={onOpenGame} />
    </section>
  )
}
