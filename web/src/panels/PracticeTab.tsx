import { useState, useEffect } from 'react'
import type { GameSummary, SuggestionAction, CoachableType } from '../api-types.js'
import { TrainingTab } from './TrainingTab.js'
import { OpeningMistakes } from './OpeningMistakes.js'
import { MiddlegameMistakes } from './MiddlegameMistakes.js'

type Mode = 'puzzles' | 'openings' | 'middlegame'

// Merged practice surface. Three modes — blunder puzzles (every mistake type, not just
// tactics), opening drills and middlegame mistakes — but the user normally arrives here via a coaching card,
// which picks the mode and the filter. `focus` is the routed SuggestionAction.
export function PracticeTab({ games, focus, onOpenGame }: {
  games: GameSummary[]
  focus: SuggestionAction | null
  onOpenGame?: (id: string, ply?: number) => void
}) {
  const [mode, setMode] = useState<Mode>(focus?.practice === 'opening' ? 'openings' : focus?.practice === 'middlegame' ? 'middlegame' : 'puzzles')
  // A hung-piece tile filters by piece only (the pattern stays "all") — hanging a
  // bishop is detected geometrically, independent of how the blunder was classified.
  const [typeFilter, setTypeFilter] = useState<CoachableType | undefined>(focus?.practice === 'tactics' && !focus.hungPiece ? focus.type : undefined)
  const [hungPiece, setHungPiece] = useState<string | undefined>(focus?.practice === 'tactics' ? focus.hungPiece : undefined)
  const [family, setFamily] = useState<string | undefined>(focus?.practice === 'opening' ? focus.family : undefined)
  const [middlegameType, setMiddlegameType] = useState<CoachableType | undefined>(focus?.practice === 'middlegame' ? focus.type : undefined)

  // Re-target whenever a new coaching card / hung-piece tile routes in.
  useEffect(() => {
    if (!focus) return
    if (focus.practice === 'tactics') { setMode('puzzles'); setHungPiece(focus.hungPiece); setTypeFilter(focus.hungPiece ? undefined : focus.type) }
    else if (focus.practice === 'opening') { setMode('openings'); setFamily(focus.family) }
    else { setMode('middlegame'); setMiddlegameType(focus.type) }
  }, [focus])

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
        <button type="button" style={tabStyle(mode === 'puzzles')} onClick={() => setMode('puzzles')}>Puzzles</button>
        <button type="button" style={tabStyle(mode === 'openings')} onClick={() => setMode('openings')}>Openings</button>
        <button type="button" style={tabStyle(mode === 'middlegame')} onClick={() => setMode('middlegame')}>Middlegame</button>
      </div>
      {mode === 'puzzles'
        ? <TrainingTab games={games} initialTypeFilter={typeFilter} initialHungPiece={hungPiece} onOpenGame={onOpenGame} />
        : mode === 'openings'
          ? <OpeningMistakes games={games} initialFamily={family} onOpenGame={onOpenGame} />
          : <MiddlegameMistakes games={games} initialType={middlegameType} onOpenGame={onOpenGame} />}
    </section>
  )
}
