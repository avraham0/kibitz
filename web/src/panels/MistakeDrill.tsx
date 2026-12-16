import { useState, useRef, useEffect, useMemo } from 'react'
import type { CoachableType, GameSummary, Phase } from '../api-types.js'
import { PuzzleBoard, PuzzleFeedback, type PuzzleState } from './PuzzleBoard.js'
import { BestLineWalkthrough } from './BestLineWalkthrough.js'
import { loadSrs, saveSrs, recordResult, orderByCalibrated, puzzleKey, type SrsStore } from '../puzzleSrs.js'
import { selectMistakes, gradeAlternative, type DrillItem, type EvalFen } from '../mistakeDrill.js'
import { evalPosition } from '../useStockfish.js'
import { hangingAfter } from '../explainBlunder.js'
import { TYPE_NAME } from '../lessons.js'
import { structureName, type StructureKind } from '../pawnStructure.js'
import { StructureCard } from './StructureCard.js'
import { TradeCard } from './TradeCard.js'
import type { TradeKind } from '../trades.js'

const navBtn = { fontSize: 13, padding: '5px 9px', whiteSpace: 'nowrap' as const }
const selectStyle = { fontSize: 13, maxWidth: 'min(220px, 100%)' }
const engineEval: EvalFen = (fen) => evalPosition(fen, 12)
const typeName = (t: string) => TYPE_NAME[t as CoachableType] ?? t
const PHASES: Phase[] = ['opening', 'middlegame', 'endgame']
const PHASE_NAME: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' }
const TRADE_NAME: Record<TradeKind, string> = {
  traded: 'You traded, engine kept pieces', missed: 'Engine traded, you kept pieces', allowed: 'You allowed a trade',
}
const TRADES = Object.keys(TRADE_NAME) as TradeKind[]
const PIECE_LABEL: Record<string, string> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

// Which mistakes to drill. A coaching card or hung-piece tile routes in with one of these.
export type DrillFilter = { phase?: Phase; type?: CoachableType; family?: string; hungPiece?: string }

// Counts per key, most frequent first. `keep` is always listed, even at zero, so
// a filter routed in from a coaching card stays visible when nothing matches it.
function tally(items: DrillItem[], keyOf: (b: DrillItem) => string, keep: string): [string, number][] {
  const c: Record<string, number> = {}
  for (const b of items) { const k = keyOf(b); if (k) c[k] = (c[k] ?? 0) + 1 }
  if (keep !== 'all' && !(keep in c)) c[keep] = 0
  return Object.entries(c).sort((a, b) => b[1] - a[1])
}

// The one practice drill: the positions where YOU went wrong (mistakes and
// blunders, any phase), narrowed by phase, mistake type, opening and pawn
// structure and trade decision. Where exchanging pieces was the question, a card
// lists what speaks for and against it. Where the structure has a name, a card says what it asks for and has
// you name your plan before you move. A position
// often has several good moves, so a move the engine rates nearly as high as its
// own choice also counts as solved.
export function MistakeDrill({ games, filter, onOpenGame, evalFen = engineEval }: {
  games: GameSummary[]
  filter?: DrillFilter
  onOpenGame?: (id: string, ply?: number) => void
  // Injected in tests; defaults to the browser engine.
  evalFen?: EvalFen
}) {
  const gameById = useMemo(() => {
    const m = new Map<string, string>()
    for (const g of games) m.set(g.url, g.gameId)
    return m
  }, [games])

  const items = useMemo(() => selectMistakes(games), [games])

  const [phase, setPhase] = useState<string>(filter?.phase ?? 'all')
  const [type, setType] = useState<string>(filter?.type ?? 'all')
  const [family, setFamily] = useState<string>(filter?.family ?? 'all')
  const [hungPiece, setHungPiece] = useState<string | undefined>(filter?.hungPiece)
  // A structure kind, 'none' for positions that fit no named structure, or 'all'.
  const [structure, setStructure] = useState<string>('all')
  const [trade, setTrade] = useState<string>('all')
  const [planPick, setPlanPick] = useState<string | null>(null)
  const [srs, setSrs] = useState<SrsStore>(() => loadSrs())
  const srsRef = useRef(srs)
  srsRef.current = srs
  const [cur, setCur] = useState(0)
  const [epoch, setEpoch] = useState(0)
  const [puzzleState, setPuzzleState] = useState<PuzzleState>({ solved: false, revealed: false, wrong: 0, lastWrongSan: null })
  const [forceReveal, setForceReveal] = useState(false)
  const [reviewIdx, setReviewIdx] = useState<number | null>(null)
  const [showLine, setShowLine] = useState(false)

  useEffect(() => {
    setPhase(filter?.phase ?? 'all'); setType(filter?.type ?? 'all'); setFamily(filter?.family ?? 'all')
    setHungPiece(filter?.hungPiece); setStructure('all'); setTrade('all'); setCur(0)
  }, [filter])
  useEffect(() => { setReviewIdx(null); setShowLine(false); setPlanPick(null) }, [cur, epoch])

  // Each dropdown counts what its options would show with the other filters applied.
  const hangs = useMemo(
    () => (hungPiece ? items.filter((b) => hangingAfter(b.fenBefore, b.san)?.piece === hungPiece) : items),
    [items, hungPiece],
  )
  const structureOf = (b: DrillItem) => b.structure?.kind ?? 'none'
  const tests: Record<string, (b: DrillItem) => boolean> = {
    phase: (b) => phase === 'all' || b.phase === phase,
    type: (b) => type === 'all' || b.type === type,
    family: (b) => family === 'all' || b.family === family,
    structure: (b) => structure === 'all' || structureOf(b) === structure,
    trade: (b) => trade === 'all' || b.trade === trade,
  }
  const allBut = (skip: string) => hangs.filter((b) => Object.entries(tests).every(([name, test]) => name === skip || test(b)))
  const deps = [hangs, phase, type, family, structure, trade]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const forPhase = useMemo(() => allBut('phase'), deps)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const forType = useMemo(() => allBut('type'), deps)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const forFamily = useMemo(() => allBut('family'), deps)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const forStructure = useMemo(() => allBut('structure'), deps)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const forTrade = useMemo(() => allBut('trade'), deps)
  const types = useMemo(() => tally(forType, (b) => b.type, type), [forType, type])
  const families = useMemo(() => tally(forFamily, (b) => b.family, family), [forFamily, family])
  // Named structures by frequency; the unnamed rest is listed after them.
  const structures = useMemo(
    () => tally(forStructure, (b) => b.structure?.kind ?? '', structure === 'none' ? 'all' : structure),
    [forStructure, structure],
  )
  const unnamed = forStructure.filter((b) => !b.structure).length

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const filtered = useMemo(() => forPhase.filter(tests.phase), deps)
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
  // A different set of games (the dashboard's time-control filter, a new
  // analysis) is a different queue: start it from the top, unanswered. Done while
  // rendering, not in an effect, so the next board never mounts with the previous
  // position's "reveal" still pending and gets recorded as failed.
  const [seenGames, setSeenGames] = useState(games)
  if (seenGames !== games) { setSeenGames(games); setCur(0); reset() }

  function advance() { setCur(Math.min(queue.length - 1, idx + 1)); reset() }
  function goPrev() { setCur(Math.max(0, idx - 1)); reset() }
  function refilter(apply: () => void) { apply(); setCur(0); reset() }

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
    return <p style={{ color: 'var(--muted)' }}>No mistakes found — your games are clean, or there aren't enough games yet.</p>
  }

  const header = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
      <h2 style={{ margin: 0 }}>Your mistakes</h2>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
        {hungPiece && (
          <button type="button" onClick={() => refilter(() => setHungPiece(undefined))} style={{ fontSize: 13 }} title="Clear piece filter">
            {PIECE_LABEL[hungPiece] ?? hungPiece} hangs ✕
          </button>
        )}
        <select value={phase} onChange={(e) => refilter(() => setPhase(e.target.value))} aria-label="Phase" style={selectStyle}>
          <option value="all">all phases ({forPhase.length})</option>
          {PHASES.map((p) => <option key={p} value={p}>{PHASE_NAME[p]} ({forPhase.filter((b) => b.phase === p).length})</option>)}
        </select>
        <select value={type} onChange={(e) => refilter(() => setType(e.target.value))} aria-label="Mistake type" style={selectStyle}>
          <option value="all">all types ({forType.length})</option>
          {types.map(([t, n]) => <option key={t} value={t}>{typeName(t)} ({n})</option>)}
        </select>
        <select value={family} onChange={(e) => refilter(() => setFamily(e.target.value))} aria-label="Opening" style={selectStyle}>
          <option value="all">all openings ({forFamily.length})</option>
          {families.map(([f, n]) => <option key={f} value={f}>{f} ({n})</option>)}
        </select>
        <select value={structure} onChange={(e) => refilter(() => setStructure(e.target.value))} aria-label="Pawn structure" style={selectStyle}>
          <option value="all">all structures ({forStructure.length})</option>
          {structures.map(([k, n]) => <option key={k} value={k}>{structureName(k as StructureKind)} ({n})</option>)}
          <option value="none">no named structure ({unnamed})</option>
        </select>
        <select value={trade} onChange={(e) => refilter(() => setTrade(e.target.value))} aria-label="Trade decision" style={selectStyle}>
          <option value="all">all positions ({forTrade.length})</option>
          {TRADES.map((k) => <option key={k} value={k}>{TRADE_NAME[k]} ({forTrade.filter((b) => b.trade === k).length})</option>)}
        </select>
      </div>
    </div>
  )

  if (!b) {
    return (
      <div>
        {header}
        <p style={{ color: 'var(--muted)' }}>No mistakes match these filters.</p>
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
          <div style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 6 }}>{idx + 1} / {queue.length} mistakes</div>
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
          {b.trade && <TradeCard item={{ ...b, trade: b.trade }} answered={answered} />}
          {b.structure && (
            <StructureCard
              structure={b.structure}
              sideToMove={b.fenBefore.split(' ')[1] === 'w' ? 'w' : 'b'}
              answered={answered}
              pick={planPick}
              onPick={setPlanPick}
            />
          )}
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
