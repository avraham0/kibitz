import { useState, useRef, useEffect, useMemo } from 'react'
import type { CoachableType, GameSummary } from '../api-types.js'
import { PuzzleBoard, PuzzleFeedback, type PuzzleState } from './PuzzleBoard.js'
import { BestLineWalkthrough } from './BestLineWalkthrough.js'
import { loadSrs, saveSrs, recordResult, orderByCalibrated, puzzleKey, type SrsStore } from '../puzzleSrs.js'
import { selectMiddlegameMistakes, gradeAlternative, type EvalFen } from '../middlegame.js'
import { evalPosition } from '../useStockfish.js'
import { TYPE_NAME } from '../lessons.js'

const navBtn = { fontSize: 13, padding: '5px 9px', whiteSpace: 'nowrap' as const }
const engineEval: EvalFen = (fen) => evalPosition(fen, 12)
const typeName = (t: string) => TYPE_NAME[t as CoachableType] ?? t

// Drill the middlegame positions where YOU went wrong (mistakes and blunders, not
// only blunders). Quiet middlegame positions often have several good moves, so a
// move the engine rates nearly as high as its own choice also counts as solved.
export function MiddlegameMistakes({ games, initialType, onOpenGame, evalFen = engineEval }: {
  games: GameSummary[]
  initialType?: CoachableType
  onOpenGame?: (id: string, ply?: number) => void
  // Injected in tests; defaults to the browser engine.
  evalFen?: EvalFen
}) {
  const gameById = useMemo(() => {
    const m = new Map<string, string>()
    for (const g of games) m.set(g.url, g.gameId)
    return m
  }, [games])

  const items = useMemo(() => selectMiddlegameMistakes(games), [games])

  const [type, setType] = useState<string>(initialType ?? 'all')
  const [srs, setSrs] = useState<SrsStore>(() => loadSrs())
  const srsRef = useRef(srs)
  srsRef.current = srs
  const [cur, setCur] = useState(0)
  const [epoch, setEpoch] = useState(0)
  const [puzzleState, setPuzzleState] = useState<PuzzleState>({ solved: false, revealed: false, wrong: 0, lastWrongSan: null })
  const [forceReveal, setForceReveal] = useState(false)
  const [reviewIdx, setReviewIdx] = useState<number | null>(null)
  const [showLine, setShowLine] = useState(false)

  useEffect(() => { setType(initialType ?? 'all'); setCur(0) }, [initialType])
  useEffect(() => { setReviewIdx(null); setShowLine(false) }, [cur, epoch])

  // Types present, most frequent first. The selected type is always listed, even
  // with no positions, so a filter routed in from a coaching card stays visible.
  const types = useMemo(() => {
    const c: Record<string, number> = {}
    for (const b of items) c[b.type] = (c[b.type] ?? 0) + 1
    if (type !== 'all' && !(type in c)) c[type] = 0
    return Object.entries(c).sort((a, b) => b[1] - a[1])
  }, [items, type])

  const filtered = useMemo(() => items.filter((b) => type === 'all' || b.type === type), [items, type])
  const queue = useMemo(() => orderByCalibrated(filtered, srsRef.current, Date.now()), [filtered])
  const idx = filtered.length === 0 ? 0 : Math.min(cur, queue.length - 1)
  const b = queue[idx]
  const key = b ? puzzleKey(b) : ''
  // Identity of the puzzle attempt on screen. A check started for an earlier
  // attempt sees a different value here and stops instead of searching on.
  const attempt = `${key}-${epoch}`
  const attemptRef = useRef(attempt)
  attemptRef.current = attempt

  function reset() {
    setEpoch((e) => e + 1)
    setPuzzleState({ solved: false, revealed: false, wrong: 0, lastWrongSan: null })
    setForceReveal(false)
  }
  function advance() { setCur(Math.min(queue.length - 1, idx + 1)); reset() }
  function goPrev() { setCur(Math.max(0, idx - 1)); reset() }
  function changeType(t: string) { setType(t); setCur(0); reset() }

  function handleResult(correct: boolean) {
    setSrs((prev) => { const next = recordResult(prev, key, correct, Date.now()); saveSrs(next); return next })
  }

  // ← / → step the line once answered.
  useEffect(() => {
    const reviewing = puzzleState.solved || puzzleState.revealed
    const reviewLen = puzzleState.reviewLen ?? 1
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return
      if (e.key === 'ArrowLeft' && reviewing) { e.preventDefault(); setReviewIdx((i) => Math.max(0, (i ?? 0) - 1)) }
      else if (e.key === 'ArrowRight' && reviewing) { e.preventDefault(); setReviewIdx((i) => Math.min(reviewLen - 1, (i ?? 0) + 1)) }
      else if (e.key === 'Enter' && reviewing && idx < queue.length - 1) { e.preventDefault(); advance() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzleState.solved, puzzleState.revealed, puzzleState.reviewLen, idx, queue.length])

  if (items.length === 0) {
    return <p style={{ color: 'var(--muted)' }}>No middlegame mistakes found — your middlegames are clean, or there aren't enough games yet.</p>
  }

  const header = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
      <h2 style={{ margin: 0 }}>Middlegame mistakes</h2>
      <select value={type} onChange={(e) => changeType(e.target.value)} aria-label="Mistake type" style={{ fontSize: 13, maxWidth: 'min(240px, 100%)' }}>
        <option value="all">all types ({items.length})</option>
        {types.map(([t, n]) => <option key={t} value={t}>{typeName(t)} ({n})</option>)}
      </select>
    </div>
  )

  if (!b) {
    return (
      <div>
        {header}
        <p style={{ color: 'var(--muted)' }}>No middlegame mistakes of this type.</p>
      </div>
    )
  }

  const answered = puzzleState.solved || puzzleState.revealed
  const colorLabel = b.fenBefore.split(' ')[1] === 'w' ? '♙ White' : '♟ Black'

  return (
    <div>
      {header}
      <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 380px', minWidth: 0, maxWidth: 380 }}>
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Find a good move for {colorLabel}</div>
          <div style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 6 }}>{idx + 1} / {queue.length} middlegame mistakes</div>
          <PuzzleBoard
            key={attempt}
            blunder={b}
            onResult={handleResult}
            boardWidth={380}
            onStateChange={setPuzzleState}
            forceReveal={forceReveal}
            reviewIdx={reviewIdx}
            acceptMove={(san) => gradeAlternative(b, san, evalFen, () => attemptRef.current !== attempt)}
          />
        </div>
        <div style={{ minWidth: 200, flex: '1 1 200px' }}>
          <div style={{ minHeight: 40, marginBottom: 12 }}>
            <PuzzleFeedback
              state={puzzleState}
              blunder={b}
              onReview={(() => { const gid = gameById.get(b.url); return onOpenGame && gid ? () => onOpenGame(gid, b.ply - 1) : undefined })()}
            />
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" style={navBtn} onClick={goPrev} disabled={idx === 0}>‹ prev</button>
            <button type="button" style={navBtn} onClick={advance} disabled={idx >= queue.length - 1}>next ›</button>
            {answered && <button type="button" style={navBtn} onClick={reset}>reset</button>}
            {answered && <button type="button" style={navBtn} onClick={() => setShowLine((v) => !v)}>{showLine ? 'hide line' : 'walk the line'}</button>}
            {!answered && !puzzleState.checking && puzzleState.committed && <button type="button" style={navBtn} onClick={reset}>try again</button>}
            {!answered && !puzzleState.checking && <button type="button" style={navBtn} onClick={() => setForceReveal(true)}>reveal</button>}
          </div>
          {showLine && answered && (
            <BestLineWalkthrough key={key} fenBefore={b.fenBefore} bestSan={b.bestSan} />
          )}
        </div>
      </div>
    </div>
  )
}
