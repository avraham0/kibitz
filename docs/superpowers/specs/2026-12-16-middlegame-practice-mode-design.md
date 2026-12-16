# Middlegame practice mode (stage 1 of middlegame plan training)

Date: 2026-12-16. Status: approved in conversation.
Background research: `reports/Chess middlegame plan training.md`.

## Intent

The Coaching cards say most mistakes are in the middlegame (65%) and that
"positional" is the most common type (46%), but neither leads to useful
practice. The middlegame card has no button. The positional card's button opens
the Puzzles queue, which holds only blunders (≥ 300 cp) from all phases and
accepts only the engine's single best move. Most middlegame mistakes are never
drilled, and reasonable alternative moves are marked wrong.

Stage 1 makes the user's own middlegame mistakes drillable, with grading that
accepts any move close to the engine's best. It uses data the app already has:
no new analysis pass, no LLM, no backend.

## Goals

- A third Practice mode, "Middlegame", beside Puzzles and Openings.
- It drills the user's middlegame mistakes and blunders, not only blunders.
- A move that is nearly as good as the engine's best counts as correct.
- Both Coaching cards (middlegame, positional) link into this mode.
- The misleading "(0 you missed, N you allowed)" text no longer appears on the
  positional card.

## Non-goals (later stages)

- Pawn-structure tagging, plan cards, "pick the plan" questions (stage 2).
- Play-out against a strength-limited engine, drift detection (stage 3).
- General training content that works without the user's games (stage 4).
- Any runtime LLM call. Plan explanations will be pre-written static content,
  arriving with stage 2.
- Changes to the Puzzles and Openings modes, or to their position selection.

## Anti-goals

- Must not require a server: the GitHub Pages deployment is static and browser
  analysis is the default.
- Must not grow `kibitz:lastResult` in `localStorage` (no stored PVs or
  multi-PV lines).

## Constraints

- Browser-only: logic lives in `web/src`, using the existing singleton engine
  worker (`web/src/useStockfish.ts`).
- The singleton worker sends `stop` before each search, so a grading search and
  any other engine use on the same screen must not run at the same time.
- CI does not run tests or `tsc`; run both locally before pushing. A push to
  `main` deploys.
- Mobile layout and tap-to-move must work, as in the other Practice modes.

## Approaches

1. **New Middlegame mode with on-demand tolerant grading (chosen).** A new
   panel modelled on `web/src/panels/OpeningMistakes.tsx`. When the user's move
   is not the stored best move, the engine evaluates the user's move once and
   accepts it if it is close enough. Small, no re-analysis, no storage growth.
2. **Add a phase filter to the existing Puzzles mode.** Less code, but Puzzles
   is blunder-only with exact-match grading, so the two real problems remain.
3. **Re-analyse with MultiPV and store alternatives.** Gives instant grading,
   but slows analysis, grows `localStorage`, and needs a storage version bump.
   Not needed to grade a single move.

## Design

### Position set

Player moves across all analysed games where:

- `phase === 'middlegame'`
- `severity` is `mistake` or `blunder` (loss ≥ 100 cp). Inaccuracies
  (50–99 cp) are excluded: at browser depth 12 the engine's preference among
  quiet moves is too noisy at that margin.
- the position was not already lost: eval before the move, from the mover's
  side, is above −200 cp. `GameMove.evalCp` is white-POV and clamped to ±1500,
  so convert by the game's `color`. Do not rely on `type === 'lost_position'`;
  that value is no longer assigned.

Items use the existing `BlunderRef` shape and are sorted by `cpLoss`
descending before SRS ordering, as in the opening drill.

Selection is a pure function in its own module with table-driven tests.

### Panel

`web/src/panels/MiddlegameMistakes.tsx`, modelled on `OpeningMistakes.tsx`:
header row with title "Middlegame mistakes" and a dropdown, the puzzle board,
feedback, prev/next/reset/reveal/try again, "walk the line", and the review
link. The dropdown filters by mistake type (as in Puzzles) and shows counts;
"positional" is one option. The panel accepts an initial type filter.

Empty states: no middlegame mistakes at all; none for the selected type.

### Tolerant grading

- If the user's move equals the stored `bestSan`: correct, as today.
- Otherwise the engine evaluates the position after the user's move. The move
  is accepted if its win percentage is within 2 points of the best move's win
  percentage (Lichess's "learn from mistakes" tolerance of 0.04 on a −1..1
  winning-chances scale). Use the existing win-percentage curve in
  `src/report/accuracy.ts`.
- An accepted alternative is shown as "Also good. Engine prefers X." and counts
  as solved for spaced repetition.
- A rejected move behaves as a wrong move does today.
- While the check runs, the board is locked and a short "checking…" state is
  shown. If the engine does not answer (existing 6 s timeout), fall back to
  exact-match grading for that move.

The grading rule (two evals in, accept or reject out) is a pure function with
table-driven tests. The engine call is injected so the panel logic can be
tested with a fake.

`PuzzleBoard` gains an optional way to supply this check; without it,
behaviour is unchanged, so Puzzles and Openings are unaffected.

### Wiring

- `PracticeTab`: add mode `middlegame`.
- `SuggestionAction`: add a middlegame action carrying an optional mistake
  type.
- Coaching rules, in both `src/report/coach.ts` and `web/src/coach.ts`:
  - the middlegame phase card gets an action opening Middlegame mode with type
    "all";
  - the positional type card's action opens Middlegame mode with type
    "positional";
  - the "(N you missed, M you allowed)" split is omitted for `positional`.
- Other mistake-type cards and the recurring-mistakes panel keep their current
  targets.

### Reused unchanged

Leitner spaced repetition (`web/src/puzzleSrs.ts`, same `${url}#${ply}` keys,
so progress is shared with Puzzles for the same position),
`BestLineWalkthrough`, `PuzzleFeedback`, the review link.

## Testing

- Position selection: table-driven tests (phase, severity, lost-position by
  colour, clamped evals).
- Grading rule: table-driven tests around the 2-point boundary, including
  mate-level evals.
- Coach rules: middlegame and positional cards carry the new actions; no
  missed/allowed split for positional. Both copies.
- Run both vitest suites and `tsc` locally.

Known: some existing web tests fail because `Worker` does not exist in jsdom
(`GameReview.test.tsx`, 6 of 6, before this work). New tests must not depend
on the real worker.

## Left to the builder

- Exact engine depth for the grading search (12 matches other on-demand
  searches in the app).
- How the best move's reference eval is obtained: from the stored `evalCp`, or
  from a fresh search at the same depth as the user's move so the two numbers
  are comparable. Prefer whichever gives consistent verdicts in testing.
- Exact prop shape for the `PuzzleBoard` extension and for the new
  `SuggestionAction` variant.
- Wording of empty states and the "checking…" indicator.
