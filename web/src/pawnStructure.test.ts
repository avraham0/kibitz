import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  STRUCTURE_KINDS, classify, classifyPawns, primaryStructure, pawnKey, structureName,
  type Pawns, type StructureKind,
} from './pawnStructure.js'

// One typical position per structure (only the pawns matter), from the
// ChessPawnStructures test suite.
const FIXTURES: [StructureKind, string][] = [
  ['isolatedQueenPawn', 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 10'],
  ['hangingPawns', 'r2q1rk1/p3bppp/1p2pn2/8/2PP4/5N2/P2B1PPP/R2QR1K1 b - - 0 14'],
  ['caroKann', 'r2qkb1r/pp1n1ppp/2p1pn2/7P/3P4/3Q1NN1/PPPB1PP1/R3K2R w KQkq - 0 13'],
  ['slav', 'r1bqkb1r/pp1n1ppp/2p1pn2/8/P1BP4/2N1PN2/1P3PPP/R1BQK2R w KQkq - 0 8'],
  ['carlsbad', 'r1bq1rk1/pp1nbppp/2p2n2/3p2B1/3P4/2NBP3/PPQ1NPPP/R3K2R w KQ - 0 9'],
  ['stonewall', 'rnbq1rk1/pp2b1pp/2p1pn2/3p1p2/2PP4/1P3NP1/P3PPBP/RNBQ1RK1 w - - 0 7'],
  ['grunfeldCenter', 'r1bq1rk1/pp2ppbp/2n3p1/2p5/3PP3/2P1BN2/P3BPPP/R2QK2R w KQ - 0 10'],
  ['najdorfI', 'r2q1rk1/1p2bppp/p2p1n2/3Pp3/8/1N6/PPP1BPPP/R2Q1RK1 b - - 0 13'],
  ['najdorfII', 'r2q1rk1/1p2bppp/p2pbn2/4p3/4P3/1NN1B3/PPP1BPPP/R2Q1RK1 w - - 0 11'],
  ['hedgehog', '2rq1rk1/1b1nbppp/pp1ppn2/8/2PNP3/1PN1B3/P3BPPP/2RQ1RK1 w - - 0 14'],
  ['maroczy', 'r1bq1rk1/pp2ppbp/2np1np1/8/2PNP3/2N1B3/PP2BPPP/R2QK2R w KQ - 0 9'],
  ['asymmetricBenoni', 'rnbqr1k1/pp3pbp/3p1np1/2pP4/4P3/2N2N2/PP2BPPP/R1BQK2R w KQ - 0 9'],
  ['symmetricBenoni', 'r1bq1rk1/pp2nppp/3p1n2/2pP4/2P5/2N2N2/PP3PPP/R1BQKB1R w KQ - 0 9'],
  ['kingsIndianI', 'r1bq1rk1/pp1n1pbp/3p1np1/3Pp3/4P3/2N2N2/PP2BPPP/R1BQK2R w KQ - 0 9'],
  ['kingsIndianII', 'r1bq1rk1/pp1n1pbp/3p1np1/2pPp3/2P1P3/2N2N2/PP2BPPP/R1BQK2R w KQ - 0 9'],
  ['kingsIndianIII', 'r1bq1rk1/pppnnpbp/3p2p1/3Pp3/2P1P3/2N5/PP2BPPP/R1BQNRK1 b - - 0 10'],
  ['openKingsIndian', 'r1bq1rk1/pp1n1pbp/2pp1np1/8/2PNP3/2N3P1/PP3PBP/R1BQ1RK1 w - - 0 10'],
  ['kingsIndianComplex', 'r1bq1rk1/pppn1pbp/3p1np1/4p3/2PPP3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 8'],
  ['frenchI', 'r1b2rk1/pp2b1pp/1qn1pn2/2pp4/3P1P2/2P2N2/PP1NB1PP/R1BQ1RK1 w - - 0 11'],
  ['frenchII', 'r1b1kbnr/pp3ppp/1qn1p3/3pP3/3N4/2PB4/PP3PPP/RNBQK2R b KQkq - 0 7'],
  ['frenchIII', 'r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R w KQkq - 0 6'],
  ['threeThreeVersusFourTwo', 'r1b2rk1/pp2bppp/2n1pn2/8/8/2N2N2/PPP1BPPP/R1B2RK1 w - - 0 11'],
  ['panov', 'r1bq1rk1/pp2bppp/2n1pn2/2Pp4/3P4/2N2N2/PP3PPP/R1BQKB1R w KQ - 0 9'],
  ['dragon', 'r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9'],
  ['scheveningen', 'r1bqkb1r/1p3ppp/p1nppn2/8/3NP3/2N1B3/PPP1BPPP/R2QK2R w KQkq - 0 8'],
  ['benko', 'rn1q1rk1/4ppbp/b2p1np1/2pP4/4P3/2N2NP1/PP3P1P/R1BQ1RK1 b - - 0 11'],
  ['closedRuyLopez', 'r1bq1rk1/4bppp/p2p1n2/nppPp3/4P3/2P2N1P/PPB2PP1/RNBQR1K1 b - - 0 12'],
  ['ruyLopezFormation', 'r1bq1rk1/4bppp/p2p1n2/npp1p3/3PP3/2P2N1P/PPB2PP1/RNBQR1K1 b - - 0 12'],
  ['queensideMajority', '8/pp3pkp/6p1/8/8/1P4P1/P1P2PKP/8 w - - 0 30'],
  ['doubledCPawns', 'r1bq1rk1/pp3ppp/2np1n2/2p1p3/2PP4/P1PBPN2/5PPP/R1BQK2R w KQ - 0 9'],
  ['berlin', 'r1bk1b1r/ppp2ppp/2p5/4Pn2/8/5N2/PPP2PPP/RNB2RK1 w - - 0 9'],
  ['londonColle', 'rn1qkb1r/pp3ppp/4pn2/2pp1b2/3P1B2/2P1PN2/PP3PPP/RN1QKB1R w KQkq - 0 5'],
]

// Swap colours at text level: ranks in reverse order, case flipped.
function reversedColors(fen: string): string {
  const [placement, ...rest] = fen.split(' ')
  const rows = placement.split('/').reverse().map((row) =>
    [...row].map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase())).join(''))
  return [rows.join('/'), ...rest].join(' ')
}

const pawns = (white: string, black: string): Pawns => ({
  white: new Set(white.split(' ').filter(Boolean)), black: new Set(black.split(' ').filter(Boolean)),
})
const kindsOf = (fen: string) => classify(fen).map((s) => s.kind)

describe('structure catalogue', () => {
  it('has 32 structures, each with a fixture and an English name', () => {
    expect(STRUCTURE_KINDS).toHaveLength(32)
    expect(new Set(FIXTURES.map(([k]) => k))).toEqual(new Set(STRUCTURE_KINDS))
    expect(structureName('isolatedQueenPawn')).toBe("Isolated queen's pawn")
    expect(structureName('carlsbad')).toBe('Carlsbad')
  })

  it.each(FIXTURES)('%s: matched and primary in book orientation', (kind, fen) => {
    expect(classify(fen)).toContainEqual({ kind, reversed: false })
    expect(primaryStructure(fen)).toEqual({ kind, reversed: false })
  })

  it.each(FIXTURES)('%s: matched and primary with colours reversed', (kind, fen) => {
    const flipped = reversedColors(fen)
    expect(classify(flipped)).toContainEqual({ kind, reversed: true })
    expect(primaryStructure(flipped)).toEqual({ kind, reversed: true })
  })

  it('finds no structure in the starting position', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(classify(start)).toEqual([])
    expect(primaryStructure(start)).toBeNull()
  })

  it('prefers the more specific structure when several match', () => {
    const fen = (k: StructureKind) => FIXTURES.find(([kind]) => kind === k)![1]
    // A Maróczy with ...g6 also fits the Dragon rule.
    expect(kindsOf(fen('maroczy'))).toEqual(expect.arrayContaining(['maroczy', 'dragon']))
    // 3-3 vs 4-2 is also a queenside majority; generic structures rank last.
    expect(classify(fen('threeThreeVersusFourTwo'))).toContainEqual({ kind: 'queensideMajority', reversed: false })
    // Berlin: Black holds the queenside majority.
    expect(classify(fen('berlin'))).toContainEqual({ kind: 'queensideMajority', reversed: true })
  })

  it('ranks book orientation before reversed at equal specificity', () => {
    const ranked = classifyPawns(pawns('a2 b2 c3 d4 e3 f4 g2 h2', 'a7 b7 c6 d5 e6 f5 g7 h7'))
    const book = ranked.findIndex((s) => s.kind === 'stonewall' && !s.reversed)
    const rev = ranked.findIndex((s) => s.kind === 'stonewall' && s.reversed)
    expect(book).toBeGreaterThanOrEqual(0)
    expect(rev).toBeGreaterThan(book)
  })

  it('tells the two Ruy Lopez structures and the King\'s Indian complex apart', () => {
    const primary = (w: string, b: string) => classifyPawns(pawns(w, b))[0]?.kind
    expect(primary('a2 b2 c3 d5 e4 f2 g2 h3', 'a6 b7 c4 d6 e5 f7 g7 h7')).toBe('closedRuyLopez')
    expect(classifyPawns(pawns('a2 b2 c3 d5 e4 f2 g2 h3', 'a6 b5 c7 d6 e5 f7 g7 h7')).map((s) => s.kind))
      .not.toContain('closedRuyLopez')
    for (const c of ['c5', 'c6', 'c7']) {
      expect(primary('a2 b2 c3 d4 e4 f2 g2 h3', `a6 b5 ${c} d6 e5 f7 g7 h7`)).toBe('ruyLopezFormation')
    }
    expect(primary('a2 b2 c4 d4 e4 f2 g2 h2', 'a7 b7 c7 d6 e5 f7 g7 h7')).toBe('kingsIndianComplex')
  })
})

describe('reference parity', () => {
  // 3734 pawn placements with the classification of the package's reference
  // implementation: "<white hex> <black hex> <mask hex>", square bit = rank * 8 + file,
  // mask bit = catalogue index * 2 + reversed, book structures only (first 28).
  const lines = readFileSync(join(process.cwd(), 'src/fixtures/pawn-structure-reference.txt'), 'utf8')
    .split('\n').filter((l) => l && !l.startsWith('#'))

  function squares(hex: string): Set<string> {
    const bits = BigInt('0x' + hex)
    const out = new Set<string>()
    for (let i = 0n; i < 64n; i++) {
      if (bits & (1n << i)) out.add('abcdefgh'[Number(i % 8n)] + String(Number(i / 8n) + 1))
    }
    return out
  }

  it('classifies every sampled placement like the reference', () => {
    expect(lines.length).toBeGreaterThan(3000)
    const wrong: string[] = []
    for (const line of lines) {
      const [w, b, mask] = line.split(' ')
      let got = 0n
      for (const s of classifyPawns({ white: squares(w), black: squares(b) })) {
        const i = STRUCTURE_KINDS.indexOf(s.kind)
        if (i < 28) got |= 1n << BigInt(i * 2 + (s.reversed ? 1 : 0))
      }
      if (got !== BigInt('0x' + mask)) wrong.push(line)
    }
    expect(wrong).toEqual([])
  })
})

describe('pawnKey', () => {
  it('is the same for positions that differ only in pieces', () => {
    expect(pawnKey('r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQ1RK1 w - - 0 10'))
      .toBe(pawnKey('r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2N2N2/PP2BPPP/R1BQ1RK1 b - - 1 10'))
  })
  it('changes when a pawn moves', () => {
    expect(pawnKey('8/8/8/8/3P4/8/8/8 w - - 0 1')).not.toBe(pawnKey('8/8/8/3P4/8/8/8/8 w - - 0 1'))
  })
})
