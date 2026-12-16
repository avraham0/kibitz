// Named pawn structures, recognised from pawn placement alone.
//
// The rule table, the matching and ranking logic and the test fixtures are a
// TypeScript port of ChessPawnStructures 0.1.1 by NSStudent
// (https://github.com/NSStudent/ChessPawnStructures), used under the MIT License:
//
//   MIT License — Copyright (c) 2026 NSStudent
//
//   Permission is hereby granted, free of charge, to any person obtaining a copy
//   of this software and associated documentation files (the "Software"), to deal
//   in the Software without restriction, including without limitation the rights
//   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
//   copies of the Software, and to permit persons to whom the Software is
//   furnished to do so, subject to the following conditions:
//
//   The above copyright notice and this permission notice shall be included in all
//   copies or substantial portions of the Software.
//
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
//   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
//   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
//   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
//   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
//   SOFTWARE.
//
// The catalogue is the 28 structures of Flores Rios' "Chess Structures" plus four
// generic ones. Pawn-only rules are approximate: a position can fit several
// structures, or none, and a structure in the middle of a pawn trade is not yet
// the one it is about to become.

export type StructureKind =
  | 'isolatedQueenPawn' | 'hangingPawns' | 'caroKann' | 'slav' | 'carlsbad' | 'stonewall' | 'grunfeldCenter'
  | 'najdorfI' | 'najdorfII' | 'hedgehog' | 'maroczy'
  | 'asymmetricBenoni' | 'symmetricBenoni'
  | 'kingsIndianI' | 'kingsIndianII' | 'kingsIndianIII' | 'openKingsIndian' | 'kingsIndianComplex'
  | 'frenchI' | 'frenchII' | 'frenchIII'
  | 'threeThreeVersusFourTwo' | 'panov' | 'dragon' | 'scheveningen' | 'benko' | 'closedRuyLopez' | 'ruyLopezFormation'
  | 'queensideMajority' | 'doubledCPawns' | 'berlin' | 'londonColle'

// A structure as it stands on the board. `reversed` is the same structure with
// colours swapped (the Carlsbad of the Caro-Kann Exchange, say): Black holds
// what the rule calls White's pawns.
export type StructureId = { kind: StructureKind; reversed: boolean }

// Pawn squares by colour, as square names ("d4").
export type Pawns = { white: Set<string>; black: Set<string> }

// What a rule asks of one side's pawns: `required` squares all occupied, one
// square of each `anyOf` group occupied, no pawn on the `empty` files and at
// least one on each of the `occupied` files.
type Side = { required: string[]; anyOf: string[][]; empty: string; occupied: string }

// "d4 c2|c3|c4": squares that must hold a pawn; `|` separates alternatives.
function side(squares = '', empty = '', occupied = ''): Side {
  const required: string[] = []
  const anyOf: string[][] = []
  for (const token of squares.split(' ').filter(Boolean)) {
    if (token.includes('|')) anyOf.push(token.split('|'))
    else required.push(token)
  }
  return { required, anyOf, empty, occupied }
}

type Definition = { kind: StructureKind; name: string; generic: boolean; white: Side; black: Side }

const def = (kind: StructureKind, name: string, white: Side, black: Side = side(), generic = false): Definition =>
  ({ kind, name, generic, white, black })

// In the book's chapter order; the last four are generic and rank after the rest.
const DEFINITIONS: Definition[] = [
  // d4 against ...d5
  def('isolatedQueenPawn', "Isolated queen's pawn", side('d4', 'ce'), side('', 'cd')),
  def('hangingPawns', 'Hanging pawns', side('c4 d4', 'be'), side('', 'cd')),
  def('caroKann', 'Caro-Kann formation', side('d4 c2|c3|c4', 'e'), side('c6 e6', 'd')),
  def('slav', 'Slav formation', side('d4 e3', 'c'), side('c6 e6', 'd')),
  def('carlsbad', 'Carlsbad', side('d4 e3|e2', 'c'), side('d5 c6|c7', 'e')),
  def('stonewall', 'Stonewall', side('d4'), side('d5 e6 f5')),
  def('grunfeldCenter', 'Grünfeld centre', side('c3 d4 e4'), side('c5|c7', 'd')),
  // Open Sicilian
  def('najdorfI', 'Najdorf type I', side('d5 c2|c3', 'e'), side('d6 e5', 'c')),
  def('najdorfII', 'Najdorf type II', side('e4', 'd'), side('d6 e5', 'c')),
  def('hedgehog', 'Hedgehog', side('c4 e4', 'd'), side('a6 b6 d6 e6', 'c')),
  def('maroczy', 'Maróczy bind', side('c4 e4', 'd'), side('d6|d7 e7', 'c')),
  // Benoni
  def('asymmetricBenoni', 'Asymmetric Benoni', side('d5 e4', 'c'), side('c5 d6', 'e')),
  def('symmetricBenoni', 'Symmetric Benoni', side('c4 d5', 'e'), side('c5 d6', 'e')),
  // King's Indian
  def('kingsIndianI', "King's Indian type I", side('d5 e4', 'c'), side('d6 e5', 'c')),
  def('kingsIndianII', "King's Indian type II", side('c4 d5 e4'), side('c5 d6 e5')),
  def('kingsIndianIII', "King's Indian type III", side('c4 d5 e4'), side('c7 d6 e5')),
  def('openKingsIndian', "Open King's Indian", side('c4 e4', 'd'), side('d6 c6|c7', 'e')),
  def('kingsIndianComplex', "King's Indian complex", side('c4 d4 e4'), side('d6 e5 c6|c7')),
  // French
  def('frenchI', 'French type I', side('d4', 'e'), side('d5 e6', 'f')),
  def('frenchII', 'French type II', side('e5 c3|c2', 'd'), side('d5 e6', 'c')),
  def('frenchIII', 'French type III', side('d4 e5'), side('d5 e6')),
  // Miscellaneous
  def('threeThreeVersusFourTwo', '3–3 vs 4–2', side('', 'de', 'abcfgh'), side('', 'cd', 'abefgh')),
  def('panov', 'Panov', side('c5 d4', 'e'), side('d5 e6|e7', 'c')),
  def('dragon', 'Dragon', side('e4', 'd'), side('d6 g6', 'c')),
  def('scheveningen', 'Scheveningen', side('e4 c2|c3', 'd'), side('d6 e6', 'c')),
  def('benko', 'Benko', side('d5 e4', 'c'), side('c5 d6 e7', 'ab')),
  // Closed Ruy Lopez needs ...c4 or ...c5: with c3 against it, that is what sets
  // it apart from the King's Indian type II.
  def('closedRuyLopez', 'Closed Ruy Lopez', side('c3 d5 e4'), side('d6 e5 c4|c5')),
  def('ruyLopezFormation', 'Ruy Lopez formation', side('c3 d4 e4'), side('d6 e5 c5|c6|c7')),
  // Generic. The queenside majority is not a square pattern; see `queensideMajority`.
  def('queensideMajority', 'Queenside majority', side(), side(), true),
  def('doubledCPawns', 'Doubled c-pawns (Nimzo-Sämisch)', side('c3 c4 d4'), side(), true),
  def('berlin', 'Berlin', side('e5', 'd'), side('c6 c7', 'd'), true),
  def('londonColle', 'London/Colle chain', side('c3 d4 e3'), side('d5'), true),
]

export const STRUCTURE_KINDS: StructureKind[] = DEFINITIONS.map((d) => d.kind)

const BY_KIND = new Map(DEFINITIONS.map((d) => [d.kind, d]))

export function structureName(kind: StructureKind): string {
  return BY_KIND.get(kind)!.name
}

// --- reading pawns --------------------------------------------------------

export function pawnsFromFen(fen: string): Pawns {
  const white = new Set<string>()
  const black = new Set<string>()
  const rows = fen.split(' ')[0].split('/')
  for (let r = 0; r < rows.length; r++) {
    let file = 0
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') { file += Number(ch); continue }
      const sq = 'abcdefgh'[file] + String(8 - r)
      if (ch === 'P') white.add(sq)
      else if (ch === 'p') black.add(sq)
      file++
    }
  }
  return { white, black }
}

// Identifies the pawn placement, ignoring pieces: equal keys, same pawns.
export function pawnKey(fen: string): string {
  const p = pawnsFromFen(fen)
  return [...p.white].sort().join('') + '/' + [...p.black].sort().join('')
}

const flip = (squares: Set<string>): Set<string> =>
  new Set([...squares].map((sq) => sq[0] + String(9 - Number(sq[1]))))

// The same placement with colours swapped: a white pawn on d4 becomes a black pawn on d5.
const reversedColors = (p: Pawns): Pawns => ({ white: flip(p.black), black: flip(p.white) })

// --- matching -------------------------------------------------------------

const filesOf = (squares: Set<string>): Set<string> => new Set([...squares].map((sq) => sq[0]))

function sideMatches(rule: Side, squares: Set<string>, files: Set<string>): boolean {
  return rule.required.every((sq) => squares.has(sq))
    && rule.anyOf.every((group) => group.some((sq) => squares.has(sq)))
    && [...rule.empty].every((f) => !files.has(f))
    && [...rule.occupied].every((f) => files.has(f))
}

// White has more pawns than Black on the a-, b- and c-files, and neither side has a d-pawn.
function queensideMajority(p: Pawns): boolean {
  const count = (squares: Set<string>, files: string) => [...squares].filter((sq) => files.includes(sq[0])).length
  if (count(p.white, 'd') + count(p.black, 'd') > 0) return false
  return count(p.white, 'abc') > count(p.black, 'abc')
}

function matches(d: Definition, p: Pawns): boolean {
  if (d.kind === 'queensideMajority') return queensideMajority(p)
  return sideMatches(d.white, p.white, filesOf(p.white)) && sideMatches(d.black, p.black, filesOf(p.black))
}

// --- ranking --------------------------------------------------------------

const forcedPawns = (s: Side) => s.required.length + s.anyOf.length + s.occupied.length

// Lower sorts first: book structures before generic ones, then the rule that
// pins down more pawns, then the one that demands more empty files, then book
// orientation before reversed, then catalogue order.
function rank(index: number, reversed: boolean): number[] {
  const d = DEFINITIONS[index]
  const majority = d.kind === 'queensideMajority'
  const specificity = majority ? 1 : forcedPawns(d.white) + forcedPawns(d.black)
  const emptyFiles = majority ? 2 : d.white.empty.length + d.black.empty.length
  return [d.generic ? 1 : 0, -specificity, -emptyFiles, reversed ? 1 : 0, index]
}

function compareRank(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

// Every structure the pawns fit, in either orientation, most specific first.
export function classifyPawns(p: Pawns): StructureId[] {
  const flipped = reversedColors(p)
  const found: { id: StructureId; rank: number[] }[] = []
  DEFINITIONS.forEach((d, i) => {
    if (matches(d, p)) found.push({ id: { kind: d.kind, reversed: false }, rank: rank(i, false) })
    if (matches(d, flipped)) found.push({ id: { kind: d.kind, reversed: true }, rank: rank(i, true) })
  })
  return found.sort((a, b) => compareRank(a.rank, b.rank)).map((f) => f.id)
}

export function classify(fen: string): StructureId[] {
  return classifyPawns(pawnsFromFen(fen))
}

// The most specific structure the position fits, or null when it fits none.
export function primaryStructure(fen: string): StructureId | null {
  return classify(fen)[0] ?? null
}
