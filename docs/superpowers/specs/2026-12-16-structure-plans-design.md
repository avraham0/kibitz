# Pawn-structure tags and plan cards (stage 2)

## Intent

The practice drill replays positions where the player went wrong, but says
nothing about what the position called for. Stage 2 names the pawn structure of
each drill position, shows the typical plans for both sides, and has the player
name a plan before moving. Recognising the structure is how a plan gets attached
to a position; saying the reason before the reveal is what the one relevant
experiment (de Bruin, Rikers and Schmidt 2007) found to teach more than guessing
the move alone.

## Decided on the way

Practice had three overlapping drills (Puzzles, Openings, Middlegame) and the
Blunders tab had a fourth as its solve mode. They are now one drill over every
mistake and blunder, with filters for phase, mistake type and opening plus the
hung-piece chip, and near-best moves accepted in every phase. The Blunders tab
keeps only its browse grid. Stage 2 is built on that single drill.

## Goals

- Tag each drill position with a named pawn structure where one fits.
- Filter the drill by structure, with counts, so the player sees where their
  mistakes cluster.
- Show a card for tagged positions: structure name, what defines it, and before
  the move a "Which plan are you following?" choice among the mover's plans.
- After the move, show both sides' plans with the player's pick marked.
- Everything runs in the browser from data already stored. No new analysis, no
  network, no LLM.

## Non-goals

- Grading the plan pick. One move often serves several plans, and deciding which
  plan an engine move serves would need hand-written rules for some 190 plans.
- Multi-PV analysis, scheduling repetition by structure, an LLM.
- Structure statistics on the overview, and general (non-personal) training.

## Approaches

1. **Port the rules and texts of ChessPawnStructures (chosen).** An MIT-licensed
   Swift package encodes the 28 structures of Flores Rios' "Chess Structures"
   plus four generic ones as per-side pawn rules, and ships English plan texts
   written for the package. It also ships fixtures and a 3,734-position reference
   sample, so the port can be checked for parity. Cost: a port, and the limits of
   pawn-only rules.
2. Author rules and plan texts by hand. Full control, weeks of content work, no
   reference to test against.
3. LLM explanations per position. Needs a key or a backend, which the static
   deployment rules out, and grounding to keep it from inventing plans.

## Design

- `web/src/pawnStructure.ts`: the rule table, `classify(fen)` (every match in
  both colour orientations, most specific first), `primaryStructure(fen)` and
  `pawnKey(fen)`. Ranking follows the package: book structures before generic,
  then more required pawns, then more required empty files, then book
  orientation before reversed, then catalogue order.
- `web/src/structurePlans.ts`: rule line and two or three plans per side for each
  structure. With colours reversed the sides swap and squares are mirrored, so
  "White" in the text always means White on the board.
- `selectMistakes` tags each item with its primary structure, but only when the
  pawn placement is the same as two plies earlier. A position in the middle of a
  pawn trade fits some structure by accident for one move.
- `MistakeDrill` gains a "Pawn structure" filter (named structures by count, then
  "no named structure") and renders `StructureCard` for tagged positions. The
  pick is per attempt and is not stored.

## Known limits

Pawn-only rules are approximate. A position can fit several structures (the most
specific is shown) or none, and the label says nothing about pieces. How many of
the player's positions get a tag has not been measured.

## Testing

Every structure's fixture in both orientations, the overlap and precedence
cases, and parity with the package's reference sample; plan texts for all 32
structures in both orientations; tagging with settled and unsettled pawns; the
filter, the card before and after the move, and the pick resetting between
positions.
