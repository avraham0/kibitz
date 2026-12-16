import { useState, useMemo, useEffect } from 'react'
import type { BlunderRef, GameSummary, SuggestionAction } from '../api-types.js'
import { MistakeDrill, type DrillFilter } from './MistakeDrill.js'
import { BlunderList } from './BlunderList.js'

// The filter a coaching card, hung-piece tile or openings row asks for. A
// hung-piece tile filters by piece only (the type stays "all"): hanging a bishop
// is detected geometrically, independent of how the mistake was classified.
export function filterFor(focus: SuggestionAction | null): DrillFilter | undefined {
  if (!focus) return undefined
  if (focus.practice === 'tactics') return focus.hungPiece ? { hungPiece: focus.hungPiece } : { type: focus.type }
  if (focus.practice === 'opening') return { phase: 'opening', family: focus.family }
  return { phase: 'middlegame', type: focus.type }
}

type View = 'practice' | 'browse'

// Everything about your own mistakes, in two views: "Solve as puzzles" drills them (the
// user normally arrives via a coaching card, which picks the filters; `focus` is
// the routed SuggestionAction), "View with answers" lays the blunders out as a grid.
export function MistakesTab({ games, blunders, focus, onOpenGame }: {
  games: GameSummary[]
  blunders: BlunderRef[]
  focus: SuggestionAction | null
  onOpenGame?: (id: string, ply?: number) => void
}) {
  const [view, setView] = useState<View>('practice')
  const filter = useMemo(() => filterFor(focus), [focus])
  // A coaching card asks for a drill, wherever the user was.
  useEffect(() => { if (focus) setView('practice') }, [focus])

  const tabStyle = (active: boolean) => ({
    padding: '6px 14px', borderRadius: 6, cursor: 'pointer', fontSize: 14,
    border: '1px solid var(--border)',
    background: active ? 'var(--accent, #4a7)' : 'var(--surface-2)',
    color: active ? '#fff' : 'var(--text)',
    fontWeight: active ? 600 : 400,
  })

  return (
    <section>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <button type="button" aria-pressed={view === 'practice'} style={tabStyle(view === 'practice')} onClick={() => setView('practice')}>Solve as puzzles</button>
        <button type="button" aria-pressed={view === 'browse'} style={tabStyle(view === 'browse')} onClick={() => setView('browse')}>View with answers</button>
      </div>
      {view === 'practice'
        ? <MistakeDrill games={games} filter={filter} onOpenGame={onOpenGame} />
        : <BlunderList blunders={blunders} games={games} onOpenGame={onOpenGame} />}
    </section>
  )
}
