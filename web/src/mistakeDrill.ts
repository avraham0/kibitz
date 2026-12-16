import { Chess } from 'chess.js'
import type { BlunderRef, GameSummary, Phase } from './api-types.js'
import { winPct } from '../../src/report/accuracy.js'
import { pawnKey, primaryStructure, type StructureId } from './pawnStructure.js'
import { tradeKind, type TradeKind } from './trades.js'

// A position already worse than this for the mover is not a useful drill: the
// "mistake" there is mostly damage control, not a plan gone wrong.
export const LOST_CP = -200
// A move within this many win-% points of the engine's best counts as correct
// (Lichess "learn from your mistakes" tolerance). Quiet middlegame positions
// often have several good moves; demanding the single top choice mis-grades them.
export const ACCEPT_WIN_PCT = 2

const MATE_CP = 9900

// `structure` is the named pawn structure of the position, when it has one.
// `trade` says how the mistake turned on exchanging pieces, when it did.
export type DrillItem = BlunderRef & { phase: Phase; structure: StructureId | null; trade: TradeKind | null }

// A structure is only named once the pawns have stood still for this many plies:
// in the middle of a pawn trade the placement fits whatever it happens to look
// like for one move, not the structure the game is heading for.
const SETTLED_PLIES = 2

function settledStructure(g: GameSummary, mi: number): StructureId | null {
  const earlier = g.moves[mi - SETTLED_PLIES]
  if (!earlier) return null
  // Pawns never return to a square they left, so equal placements at both ends
  // mean no pawn moved or was taken in between.
  const fen = g.moves[mi].fenBefore
  return pawnKey(earlier.fenBefore) === pawnKey(fen) ? primaryStructure(fen) : null
}

// The player's mistakes and blunders from every phase, as drill items, worst first.
export function selectMistakes(games: GameSummary[]): DrillItem[] {
  const out: DrillItem[] = []
  for (const g of games) {
    for (let mi = 0; mi < g.moves.length; mi++) {
      const m = g.moves[mi]
      if (!m.isPlayerMove || m.type === 'lost_position') continue
      if (m.severity !== 'blunder' && m.severity !== 'mistake') continue
      // evalCp is white-POV; the mover of a player move is the game's colour.
      const moverCp = g.color === 'white' ? m.evalCp : -m.evalCp
      if (moverCp <= LOST_CP) continue
      // Far ahead, the win-% curve is flat: the mistake itself would pass tolerant
      // grading, so the position cannot tell a good move from the one played.
      if (isAcceptable(moverCp, moverCp - m.cpLoss)) continue
      out.push({
        url: g.url, ply: m.ply, san: m.san, bestSan: m.bestSan, fenBefore: m.fenBefore, cpLoss: m.cpLoss,
        type: m.type, missed: m.missed, openingName: g.openingName, family: g.family, phase: m.phase,
        structure: settledStructure(g, mi),
        trade: tradeKind(m.fenBefore, m.san, m.bestSan, g.moves[mi + 1]?.san),
        movesAfter: g.moves.slice(mi + 1, mi + 5).map((x) => x.san),
      })
    }
  }
  return out.sort((a, b) => b.cpLoss - a.cpLoss)
}

// Both evals are centipawns from the mover's point of view.
export function isAcceptable(bestCp: number, userCp: number): boolean {
  return winPct(bestCp) - winPct(userCp) <= ACCEPT_WIN_PCT
}

// Centipawns for the side to move in `fen`, or null when the engine gave no answer.
export type EvalFen = (fen: string) => Promise<number | null>

// Mover's eval after playing `san`. A move that ends the game is scored directly:
// the engine reports no score for a finished position.
async function evalAfter(fenBefore: string, san: string, evalFen: EvalFen): Promise<number | null> {
  let c: Chess
  try { c = new Chess(fenBefore); c.move(san) } catch { return null }
  if (c.isCheckmate()) return MATE_CP
  if (c.isGameOver()) return 0
  const cp = await evalFen(c.fen())
  return cp === null ? null : -cp
}

// Is the user's move close enough to the engine's best? Searches run one after
// another (the app's engine worker handles a single search at a time). No engine
// answer means "not accepted", which leaves the caller on exact-match grading.
// `abandoned` lets the caller call off a check nobody is waiting for any more (the
// user moved on), so it does not start a second search behind the next puzzle's.
export async function checkMove(
  fenBefore: string, bestSan: string, userSan: string, evalFen: EvalFen, abandoned: () => boolean = () => false,
): Promise<boolean> {
  const bestCp = await evalAfter(fenBefore, bestSan, evalFen)
  if (bestCp === null || abandoned()) return false
  const userCp = await evalAfter(fenBefore, userSan, evalFen)
  if (userCp === null) return false
  return isAcceptable(bestCp, userCp)
}

// Grade a move other than the stored best one for a drill item. The move that was
// the original mistake is never accepted, whatever the engine thinks of it today:
// the drill exists because that move was worse.
export function gradeAlternative(
  item: Pick<BlunderRef, 'fenBefore' | 'bestSan' | 'san'>, userSan: string, evalFen: EvalFen, abandoned?: () => boolean,
): Promise<boolean> {
  if (userSan === item.san) return Promise.resolve(false)
  return checkMove(item.fenBefore, item.bestSan, userSan, evalFen, abandoned)
}
