# Middlegame Practice Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Middlegame" Practice mode that drills the user's own middlegame mistakes and accepts any move within 2 win-percentage points of the engine's best.

**Architecture:** Pure selection and grading logic lives in one new module with table tests. `PuzzleBoard` gains an optional async "is this other move acceptable?" hook, so existing modes are untouched. A new panel modelled on `OpeningMistakes.tsx` wires the two together, and the coaching rules route into it.

**Tech Stack:** TypeScript, React 19, chess.js, Stockfish 18 lite in a Web Worker, vitest (jsdom for `web/`, node for `src/`).

**Spec:** `docs/superpowers/specs/2026-12-16-middlegame-practice-mode-design.md`

## Global Constraints

- Browser-only. No server route, no LLM, no new dependency.
- Do not grow `kibitz:lastResult`: no new fields on `GameMove` / `GameSummary`, no `STORAGE_VERSION` bump.
- Puzzles and Openings modes must behave exactly as before. `PuzzleBoard` without the new prop is unchanged.
- The engine worker in `web/src/useStockfish.ts` is a singleton that sends `stop` before each search. Engine calls made for grading must run one after another, never in parallel.
- Relative imports use `.js` extensions. Inline `style={{}}` with the existing CSS variables. 13 px secondary text.
- Tests must not touch the real `Worker` (it does not exist in jsdom). Inject fakes.
- Commit locally after each task. **Do not push**: a push to `main` deploys to GitHub Pages.
- Run from `web/`: `npx vitest run <file>` and `npx tsc --noEmit -p .`. Run from repo root: `npx vitest run src/report/coach.test.ts`.
- Known before this work: `web/src/panels/GameReview.test.tsx` fails 6 of 6 (`Worker is not defined`). Other web tests may be stale. Record the baseline before Task 1 (`cd web && npx vitest run`) and do not make it worse; do not fix unrelated failures.

## Review Focus

- The user's alternative move ends the game (checkmate or stalemate): the engine returns no score for such a position. Expected: checkmate is accepted, a drawn end is graded as eval 0, with no engine call. Pinned in Task 1.
- The engine does not answer (6 s timeout, returns `null`): expected the move is treated as wrong (exact-match fallback) and the board leaves the "checking" state. Pinned in Tasks 1 and 2.
- The user presses next, prev, reset or reveal while a check is pending: expected the late verdict is ignored, and no spaced-repetition result is recorded against another puzzle. Pinned in Task 2.
- Black-to-move games and clamped evals in the "already lost" filter (`evalCp` is white-POV, clamped to ±1500): expected the filter uses the mover's side. Pinned in Task 1.
- Arriving from a coaching card with a type that has no middlegame items (for example positional with zero): expected an empty-state message with the dropdown still usable, not a crash. Pinned in Task 4.

---

### Task 1: Selection and grading logic

**Files:**
- Create: `web/src/middlegame.ts`
- Test: `web/src/middlegame.test.ts`

**Interfaces:**
- Consumes: `GameSummary`, `GameMove`, `BlunderRef` from `web/src/api-types.ts`; `winPct(cp: number): number` from `src/report/accuracy.ts` (import as `'../../src/report/accuracy.js'`, the same cross-package pattern `web/src/clientAnalyze.ts` uses).
- Produces:
  - `LOST_CP = -200`, `ACCEPT_WIN_PCT = 2`
  - `selectMiddlegameMistakes(games: GameSummary[]): BlunderRef[]`
  - `isAcceptable(bestCp: number, userCp: number): boolean` (both from the mover's point of view)
  - `type EvalFen = (fen: string) => Promise<number | null>` (centipawns for the side to move in `fen`)
  - `checkMove(fenBefore: string, bestSan: string, userSan: string, evalFen: EvalFen): Promise<boolean>`

- [ ] **Step 1: Write failing tests for `selectMiddlegameMistakes`**

Build games with a small fixture helper. Assertions:

```ts
// kept: player move, middlegame, mistake or blunder, not lost
expect(pick([mv({ phase: 'middlegame', severity: 'mistake' })])).toHaveLength(1)
expect(pick([mv({ phase: 'middlegame', severity: 'blunder' })])).toHaveLength(1)
// dropped
expect(pick([mv({ phase: 'middlegame', severity: 'inaccuracy' })])).toHaveLength(0)
expect(pick([mv({ phase: 'opening', severity: 'blunder' })])).toHaveLength(0)
expect(pick([mv({ phase: 'endgame', severity: 'blunder' })])).toHaveLength(0)
expect(pick([mv({ isPlayerMove: false, severity: 'blunder' })])).toHaveLength(0)
// already lost, by mover's side (evalCp is white-POV)
expect(pick([mv({ evalCp: -250 })], 'white')).toHaveLength(0)
expect(pick([mv({ evalCp: -200 })], 'white')).toHaveLength(0)   // must be above -200
expect(pick([mv({ evalCp: -199 })], 'white')).toHaveLength(1)
expect(pick([mv({ evalCp: 250 })], 'black')).toHaveLength(0)
expect(pick([mv({ evalCp: -250 })], 'black')).toHaveLength(1)
expect(pick([mv({ evalCp: 1500 })], 'black')).toHaveLength(0)   // clamped value
// sorted by cpLoss descending; movesAfter = next 4 SANs; family/openingName/url copied from the game
```

- [ ] **Step 2: Run and confirm failure**

Run: `cd web && npx vitest run src/middlegame.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `selectMiddlegameMistakes`**

Same item shape and `movesAfter` slice as `web/src/panels/OpeningMistakes.tsx:24-35`. Mover eval is `evalCp` for `color === 'white'`, `-evalCp` for black.

- [ ] **Step 4: Write failing tests for `isAcceptable`**

```ts
expect(isAcceptable(0, 0)).toBe(true)
expect(isAcceptable(0, 30)).toBe(true)      // user's move better than "best"
expect(isAcceptable(0, -20)).toBe(true)     // drop ≈ 1.84 points
expect(isAcceptable(0, -25)).toBe(false)    // drop ≈ 2.30 points
expect(isAcceptable(500, 400)).toBe(false)  // drop ≈ 4.9 points
expect(isAcceptable(1000, 900)).toBe(true)  // drop ≈ 1.05 points: still winning
expect(isAcceptable(9900, 9900)).toBe(true)
expect(isAcceptable(9900, 0)).toBe(false)
```

- [ ] **Step 5: Implement `isAcceptable`**

`winPct(bestCp) - winPct(userCp) <= ACCEPT_WIN_PCT`.

- [ ] **Step 6: Write failing tests for `checkMove`**

Use a fake `evalFen` that records the FENs it was asked for and returns scripted values.

```ts
// evalFen returns the score for the side to move AFTER the move, so checkMove negates it.
// best leaves opponent at -40 (mover +40); user's move leaves opponent at -30 (mover +30) → accepted
// user's move leaves opponent at +100 (mover -100) → rejected
// evalFen returns null for either position → false
// calls are sequential: second call starts only after the first resolved
// user's move is checkmate (fen "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", userSan "Ra8#") → true, evalFen not called for that position
// user's move stalemates or otherwise draws at once → graded as mover cp 0 without calling evalFen for that position
// userSan or bestSan illegal in fenBefore → false
```

- [ ] **Step 7: Implement `checkMove`**

For each of the two moves: play it with chess.js; if the resulting position is checkmate the mover's cp is `9900`; if it is any other game-over state it is `0`; otherwise `-(await evalFen(fenAfter))`. Evaluate the best move first, then the user's move. Return `isAcceptable(bestCp, userCp)`.

- [ ] **Step 8: Run tests, confirm pass, commit**

Run: `cd web && npx vitest run src/middlegame.test.ts`. Expected: PASS.

```bash
git add web/src/middlegame.ts web/src/middlegame.test.ts
git commit -m "Middlegame practice: position selection and tolerant grading rule"
```

---

### Task 2: One-shot engine eval and `PuzzleBoard` alternative-move hook

**Files:**
- Modify: `web/src/useStockfish.ts` (add one export next to `getBestMove`)
- Modify: `web/src/panels/PuzzleBoard.tsx` (`PuzzleState`, `PuzzleFeedback`, `PuzzleBoard`)
- Test: `web/src/panels/PuzzleBoard.test.tsx` (add a new `describe`; leave existing tests as they are)

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces:
  - `evalPosition(fen: string, depth = 12): Promise<number | null>` in `web/src/useStockfish.ts`: centipawns for the side to move in `fen`; mate scores map to `±9900`; resolves when `bestmove` arrives with the last score seen; `null` on the 6 s timeout or when no score line was seen. Same listener and timeout structure as `getBestMove` (`web/src/useStockfish.ts:55-80`).
  - `PuzzleState` gains `checking?: boolean` and `altSan?: string | null`.
  - `PuzzleBoard` gains prop `acceptMove?: (userSan: string) => Promise<boolean>`.

- [ ] **Step 1: Write failing `PuzzleBoard` tests**

Render with a `blunder` whose best move is known, pass `onStateChange` and `onResult` spies, and drive moves through the board's tap-to-move path (two square clicks) or by whatever means the existing tests in this file use.

```ts
// without acceptMove: a legal non-best move → committed: true, onResult not called (unchanged behaviour)
// acceptMove resolves true  → state.checking true while pending, then solved: true, altSan: '<userSan>', onResult(true) once
// acceptMove resolves false → then committed: true, lastWrongSan: '<userSan>', wrong: 1, checking: false, onResult not called
// acceptMove rejects (throws) → same as false
// while checking: a further move is refused (board locked)
// forceReveal set while pending, then acceptMove resolves true → revealed stays true, solved stays false, onResult called once with false
// component unmounted while pending → no state update, onResult not called
// best move itself → solved without calling acceptMove, altSan null
```

- [ ] **Step 2: Run and confirm the new tests fail**

Run: `cd web && npx vitest run src/panels/PuzzleBoard.test.tsx`.

- [ ] **Step 3: Implement the `PuzzleBoard` change**

In the legal-but-not-best branch of `onDrop` (`web/src/panels/PuzzleBoard.tsx:130-141`): when `acceptMove` is given, show the move on the board, set `checking`, and await it. Discard the verdict if the component unmounted, or if the puzzle was revealed or reset meanwhile (use a ref-held token). On `true`: `solved`, `altSan`, `onResult(true)`. On `false` or a thrown error: the existing wrong-move path. Dragging and tap-to-move are disabled while `checking`. `tryAgain` and `reveal` clear `checking`.

- [ ] **Step 4: Implement the feedback copy in `PuzzleFeedback`**

- While `checking`: `checking…` in muted text.
- Solved with `altSan`: first line `✓ Also good — {altSan}. Engine prefers {bestSan}.` in the same green as the solved line; then the principle line. Omit the `explainBlunder` line in this case.
- All other states unchanged.

- [ ] **Step 5: Implement `evalPosition` in `web/src/useStockfish.ts`**

Reuse `parseInfoCp` with `whiteToMove = true` so the value stays side-to-move relative. No unit test (needs the real worker); it is exercised in Task 4's manual check.

- [ ] **Step 6: Run tests and type-check, commit**

Run: `cd web && npx vitest run src/panels/PuzzleBoard.test.tsx && npx tsc --noEmit -p .`. Expected: the new `describe` passes; `tsc` clean; previously failing tests in this file no worse than baseline.

```bash
git add web/src/useStockfish.ts web/src/panels/PuzzleBoard.tsx web/src/panels/PuzzleBoard.test.tsx
git commit -m "Puzzle board: optional engine check that accepts near-best moves"
```

---

### Task 3: Coaching rules route to Middlegame mode

**Files:**
- Modify: `src/report/coach.ts` (`SuggestionAction` at `:9`, rule 1 at `:66-84`, rule 2 at `:86-100`)
- Modify: `web/src/coach.ts` (same two rules, `:44-66`)
- Modify: `web/src/api-types.ts:31-33` (`SuggestionAction`)
- Test: `src/report/coach.test.ts`; create `web/src/coach.test.ts`

**Interfaces:**
- Produces: `SuggestionAction` gains the variant `{ practice: 'middlegame'; type?: CoachableType }` in both `src/report/coach.ts` and `web/src/api-types.ts` (the src copy uses its own coachable-type alias).

- [ ] **Step 1: Write failing tests (same cases in both test files)**

```ts
// positional share ≥ 30%  → action toEqual({ practice: 'middlegame', type: 'positional' })
//                          → why does not contain 'you missed' or 'you allowed'
// hung_piece share ≥ 30%  → action toEqual({ practice: 'tactics', type: 'hung_piece' }), why still contains '(4 you missed, 2 you allowed)'
// middlegame share ≥ 50%  → that suggestion's action toEqual({ practice: 'middlegame' })
// opening or endgame share ≥ 50% → action undefined
```

- [ ] **Step 2: Run and confirm failure**

Run: `npx vitest run src/report/coach.test.ts` (repo root) and `cd web && npx vitest run src/coach.test.ts`.

- [ ] **Step 3: Implement in both `coach` copies and both type definitions**

Rule 1: for `t === 'positional'` the split string is empty and the action is the middlegame variant with `type: 'positional'`. Rule 2: `action: { practice: 'middlegame' }` only when `p === 'middlegame'`. `CoachingCards.tsx` needs no change: its default label "Practice these positions →" applies.

- [ ] **Step 4: Run tests and type-check, commit**

Run both test commands, then `cd web && npx tsc --noEmit -p .` and `npx tsc --noEmit` at the repo root. `PracticeTab.tsx` will not yet handle the new variant; if `tsc` reports that, the `else` branch there currently treats every non-tactics action as an opening. Leave the runtime fix to Task 4, but make the file compile (narrow on `focus.practice === 'opening'`).

```bash
git add src/report/coach.ts src/report/coach.test.ts web/src/coach.ts web/src/coach.test.ts web/src/api-types.ts web/src/panels/PracticeTab.tsx
git commit -m "Coaching: middlegame and positional cards link to middlegame practice"
```

---

### Task 4: Middlegame panel and Practice tab wiring

**Files:**
- Create: `web/src/panels/MiddlegameMistakes.tsx`
- Modify: `web/src/panels/PracticeTab.tsx`
- Test: `web/src/panels/MiddlegameMistakes.test.tsx`

**Interfaces:**
- Consumes: `selectMiddlegameMistakes`, `checkMove` (Task 1); `evalPosition`, `PuzzleBoard` `acceptMove` prop, `PuzzleState.checking` (Task 2); `SuggestionAction` middlegame variant (Task 3).
- Produces: `MiddlegameMistakes({ games, initialType, onOpenGame, evalFen })` where `initialType?: CoachableType`, `onOpenGame?: (id: string, ply?: number) => void`, and `evalFen?: EvalFen` defaulting to `(fen) => evalPosition(fen, 12)` (the prop exists so tests can inject a fake).

- [ ] **Step 1: Write failing panel tests**

```ts
// no middlegame mistakes in games → text 'No middlegame mistakes found'
// two types present → dropdown (aria-label 'Mistake type') lists 'all types (N)' and each type with its count
// initialType 'positional' with positional items → dropdown value 'positional', counter shows 'k / K middlegame mistakes'
// initialType 'positional' with zero positional items → text 'No middlegame mistakes of this type.', dropdown still rendered
// changing initialType prop re-targets the dropdown (as OpeningMistakes does for initialFamily)
```

- [ ] **Step 2: Run and confirm failure**

Run: `cd web && npx vitest run src/panels/MiddlegameMistakes.test.tsx`.

- [ ] **Step 3: Implement `MiddlegameMistakes.tsx`**

Copy the structure of `web/src/panels/OpeningMistakes.tsx` (SRS, queue, keyboard, nav buttons, walkthrough, review link). Differences:
- Items come from `selectMiddlegameMistakes(games)`.
- The dropdown filters by `type` instead of `family`; type labels come from `LESSON`'s sibling label map if one is exported from `web/src/lessons.ts`, otherwise the same labels `TrainingTab.tsx` uses for its type dropdown.
- Title `Middlegame mistakes`; counter `{i} / {n} middlegame mistakes`.
- `PuzzleBoard` gets `acceptMove={(san) => checkMove(b.fenBefore, b.bestSan, san, evalFen)}`.
- Unlike `OpeningMistakes`, keep the header and dropdown visible in the "none of this type" state.
- "reveal" and "try again" are hidden while `puzzleState.checking`.

- [ ] **Step 4: Wire `PracticeTab.tsx`**

`Mode` becomes `'puzzles' | 'openings' | 'middlegame'`. Add a third button labelled `Middlegame` after `Openings`. A `focus` with `practice === 'middlegame'` selects that mode and passes `focus.type` as `initialType` (both in the initial state and in the re-target effect). Render `<MiddlegameMistakes games={games} initialType={...} onOpenGame={onOpenGame} />` for the new mode.

- [ ] **Step 5: Run the whole suite and type-check**

Run: `cd web && npx vitest run && npx tsc --noEmit -p .`, and `npx vitest run` at the repo root. Expected: new tests pass; failures no worse than the recorded baseline; `tsc` clean.

- [ ] **Step 6: Check it in the real app**

Run `cd web && npm run dev`, load an analysis, and confirm in the browser:
1. Overview: the middlegame card and the positional card each show "Practice these positions →"; the positional card no longer shows "(0 you missed, …)".
2. The middlegame card opens Practice → Middlegame with "all types"; the positional card opens it with "positional" selected.
3. Playing the engine's move solves the puzzle at once.
4. Playing a sensible alternative shows "checking…" for a moment, then either "Also good — … Engine prefers …" or the wrong-move feedback.
5. Pressing next during "checking…" moves on cleanly.
6. Puzzles and Openings modes behave as before.
7. Narrow the window to phone width: layout holds and tap-to-move works.

Report what was and was not checked.

- [ ] **Step 7: Commit**

```bash
git add web/src/panels/MiddlegameMistakes.tsx web/src/panels/MiddlegameMistakes.test.tsx web/src/panels/PracticeTab.tsx
git commit -m "Practice: Middlegame mode drilling your middlegame mistakes"
```
