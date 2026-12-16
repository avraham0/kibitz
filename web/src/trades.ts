import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { StructureId } from './pawnStructure.js'
import { plansFor } from './structurePlans.js'

// Trade decisions: when exchanging pieces was the mistake, and what in the
// position argues for or against exchanging. Everything here is read off the
// board; the reasons are rules of thumb and may point opposite ways.

// Pieces are "the same class" when a trade of one for the other is even:
// knight and bishop count alike.
const CLASS: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function tryMove(fen: string, san: string): { chess: Chess; move: ReturnType<Chess['move']> } | null {
  try {
    const chess = new Chess(fen)
    return { chess, move: chess.move(san) }
  } catch { return null }
}

// An exchange of like for like: a piece takes a piece of the same class and can
// be taken back on that square. Pawn captures change the structure, not the
// piece count, and a capture nobody can answer simply wins material. Returns
// the piece given and the piece taken, or null when the move is no such exchange.
export function tradeOf(fen: string, san: string): { gave: PieceSymbol; took: PieceSymbol } | null {
  const played = tryMove(fen, san)
  if (!played) return null
  const { chess, move } = played
  if (!move.captured || move.piece === 'p' || move.captured === 'p' || move.piece === 'k') return null
  if (CLASS[move.piece] !== CLASS[move.captured]) return null
  const takenBack = chess.moves({ verbose: true }).some((reply) => reply.to === move.to && reply.captured !== undefined)
  return takenBack ? { gave: move.piece, took: move.captured } : null
}

export function isEvenTrade(fen: string, san: string): boolean {
  return tradeOf(fen, san) !== null
}

// How a mistake relates to exchanging:
//   traded  - you exchanged, the engine kept the pieces on
//   missed  - the engine exchanged, you did not
//   allowed - your move let the opponent exchange; the engine's would not have
export type TradeKind = 'traded' | 'missed' | 'allowed'

// `reply` is the opponent's actual next move, when the game went on.
export function tradeKind(fenBefore: string, san: string, bestSan: string, reply?: string): TradeKind | null {
  const played = isEvenTrade(fenBefore, san)
  const best = isEvenTrade(fenBefore, bestSan)
  if (played !== best) return played ? 'traded' : 'missed'
  if (played || !reply) return null
  const afterPlayed = tryMove(fenBefore, san)
  const afterBest = tryMove(fenBefore, bestSan)
  if (!afterPlayed || !afterBest) return null
  if (!isEvenTrade(afterPlayed.chess.fen(), reply)) return null
  return isEvenTrade(afterBest.chess.fen(), reply) ? null : 'allowed'
}

// One reason for or against exchanging pieces, from the mover's point of view.
export type TradeAdvice = { id: string; lean: 'trade' | 'keep'; text: string }

// Thresholds are judgement calls, kept loose enough that a reason only shows
// when the feature is plain on the board.
const MATERIAL_EDGE = 2 // pawns' worth
const SPACE_EDGE = 3 // ranks of central pawn advance
const ATTACKERS = 3 // pieces bearing on the king's squares
const BAD_BISHOP_PAWNS = 3 // own centre pawns on the bishop's colour

type Piece = { square: Square; type: PieceSymbol; color: Color }

const isLight = (sq: string) => (sq.charCodeAt(0) - 96 + Number(sq[1])) % 2 === 1

function kingZone(pieces: Piece[], color: Color): Square[] {
  const king = pieces.find((p) => p.type === 'k' && p.color === color)
  if (!king) return []
  const file = king.square.charCodeAt(0) - 97
  const rank = Number(king.square[1])
  const out: Square[] = []
  for (let f = file - 1; f <= file + 1; f++) {
    for (let r = rank - 1; r <= rank + 1; r++) {
      if (f >= 0 && f < 8 && r >= 1 && r <= 8) out.push((String.fromCharCode(97 + f) + r) as Square)
    }
  }
  return out
}

// Pieces (not pawns, not the king) of `by` that attack a square next to the other king.
function attackersOfKing(chess: Chess, pieces: Piece[], by: Color): number {
  const target: Color = by === 'w' ? 'b' : 'w'
  const found = new Set<string>()
  for (const sq of kingZone(pieces, target)) {
    for (const from of chess.attackers(sq, by)) {
      const type = chess.get(from)?.type
      if (type && type !== 'p' && type !== 'k') found.add(from)
    }
  }
  return found.size
}

// What speaks for or against exchanging pieces, for the side to move.
export function tradeAdvice(fen: string, structure?: StructureId | null): TradeAdvice[] {
  let chess: Chess
  try { chess = new Chess(fen) } catch { return [] }
  const me = chess.turn()
  const them: Color = me === 'w' ? 'b' : 'w'
  const pieces = chess.board().flat().filter((p): p is Piece => p !== null)
  const mine = pieces.filter((p) => p.color === me)
  const theirs = pieces.filter((p) => p.color === them)
  const out: TradeAdvice[] = []

  const material = (side: Piece[]) => side.reduce((sum, p) => sum + CLASS[p.type], 0)
  const edge = material(mine) - material(theirs)
  if (edge >= MATERIAL_EDGE) out.push({ id: 'ahead', lean: 'trade', text: 'You are ahead in material: trade pieces, keep pawns. Each exchange makes the extra material count for more.' })
  if (edge <= -MATERIAL_EDGE) out.push({ id: 'behind', lean: 'keep', text: 'You are behind in material: keep pieces on for counterplay, and trade pawns rather than pieces.' })

  // Space: how far each side's c- to f-pawns have advanced.
  const advance = (side: Piece[], color: Color) => side
    .filter((p) => p.type === 'p' && 'cdef'.includes(p.square[0]))
    .reduce((sum, p) => sum + (color === 'w' ? Number(p.square[1]) - 2 : 7 - Number(p.square[1])), 0)
  const space = advance(mine, me) - advance(theirs, them)
  if (space >= SPACE_EDGE) out.push({ id: 'space', lean: 'keep', text: 'You have more space: avoid exchanges, they give the cramped side room to breathe.' })
  if (space <= -SPACE_EDGE) out.push({ id: 'cramped', lean: 'trade', text: 'You are short of space: exchanges ease a cramped position.' })

  const hasQueen = (side: Piece[]) => side.some((p) => p.type === 'q')
  if (hasQueen(theirs) && attackersOfKing(chess, pieces, them) >= ATTACKERS) {
    out.push({ id: 'kingPressure', lean: 'trade', text: 'Your king is under pressure: trade off the attackers, the queen first.' })
  }
  if (hasQueen(mine) && attackersOfKing(chess, pieces, me) >= ATTACKERS) {
    out.push({ id: 'attacking', lean: 'keep', text: 'You are attacking the king: keep the queens and the attacking pieces on.' })
  }

  const bishops = (side: Piece[]) => side.filter((p) => p.type === 'b')
  const pair = (side: Piece[]) => { const b = bishops(side); return b.some((p) => isLight(p.square)) && b.some((p) => !isLight(p.square)) }
  if (pair(mine) && !pair(theirs)) out.push({ id: 'bishopPair', lean: 'keep', text: 'You have the bishop pair: do not give a bishop for a knight without getting something for it.' })
  if (pair(theirs) && !pair(mine)) out.push({ id: 'theirBishopPair', lean: 'trade', text: 'They have the bishop pair: exchanging one of their bishops takes it away.' })

  const centrePawns = mine.filter((p) => p.type === 'p' && 'cdef'.includes(p.square[0]))
  for (const bishop of bishops(mine)) {
    const light = isLight(bishop.square)
    if (centrePawns.filter((p) => isLight(p.square) === light).length >= BAD_BISHOP_PAWNS) {
      out.push({ id: 'badBishop', lean: 'trade', text: `Your ${light ? 'light' : 'dark'}-squared bishop is hemmed in by your own centre pawns: trade it if you can.` })
      break
    }
  }

  if (structure) {
    for (const plan of plansFor(structure, me).mine) {
      // Piece exchanges only: "exchange on e5" in these texts is a pawn capture.
      if (!/\btrad(e|ing)\b|\b(avoid|look for) exchanges\b/i.test(plan)) continue
      out.push({ id: 'structure', lean: /\bavoid\b/i.test(plan) ? 'keep' : 'trade', text: `This structure: ${plan}` })
    }
  }
  return out
}
