import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Stand-in for the Stockfish worker: records what the app sends and lets a test
// play the engine's side of the UCI conversation.
class FakeWorker {
  static last: FakeWorker
  posted: string[] = []
  onmessage: ((e: { data: string }) => void) | null = null
  onerror: unknown = null
  constructor() { FakeWorker.last = this }
  postMessage(m: string) { this.posted.push(m) }
  emit(line: string) { this.onmessage?.({ data: line }) }
  // Messages sent since the last call.
  private seen = 0
  take(): string[] { const out = this.posted.slice(this.seen); this.seen = this.posted.length; return out }
}

const FEN_A = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const FEN_B = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1'
const tick = () => new Promise<void>((r) => setTimeout(r, 0))

describe('evalPosition', () => {
  let evalPosition: (fen: string, depth?: number) => Promise<number | null>
  let getBestMove: (fen: string, depth?: number) => Promise<string | null>
  let w: FakeWorker

  beforeEach(async () => {
    vi.resetModules()
    vi.stubGlobal('Worker', FakeWorker)
    ;({ evalPosition, getBestMove } = await import('./useStockfish.js'))
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  // Start a call and bring the engine to the point where it has begun the search.
  async function startSearch(fen: string) {
    const p = evalPosition(fen, 12)
    await tick()
    w = FakeWorker.last
    w.emit('readyok') // engine finished booting
    return p
  }

  it('returns the last score once the search ends', async () => {
    const p = startSearch(FEN_A)
    await tick()
    expect(w.posted).toContain(`position fen ${FEN_A}`)
    expect(w.posted).toContain('go depth 12')
    w.emit('info depth 5 score cp 12 pv e7e5')
    w.emit('info depth 12 score cp -35 pv c7c5')
    w.emit('bestmove c7c5')
    expect(await p).toBe(-35)
  })

  it('ignores the bestmove of a search it interrupted', async () => {
    // Another search is running when ours starts. Every search reports one
    // bestmove, even when stopped — and this engine build can report it after
    // acknowledging later commands, so only counting tells the two apart.
    const other = getBestMove(FEN_B, 30)
    await tick()
    w = FakeWorker.last
    w.emit('readyok') // booted
    const p = evalPosition(FEN_A, 12)
    await tick()
    expect(w.posted).toContain(`position fen ${FEN_A}`)
    w.emit('info depth 9 score cp 400 pv a2a3')
    w.emit('bestmove a2a3') // the interrupted search
    expect(await other).toBe('a2a3')
    let settled = false
    void p.then(() => { settled = true })
    await tick()
    expect(settled).toBe(false)
    w.emit('info depth 12 score cp 20 pv e7e5')
    w.emit('bestmove e7e5')
    expect(await p).toBe(20)
  })

  it('does not report a score left over from the interrupted search', async () => {
    const other = getBestMove(FEN_B, 30)
    await tick()
    w = FakeWorker.last
    w.emit('readyok')
    const p = evalPosition(FEN_A, 12)
    await tick()
    w.emit('info depth 9 score cp 400 pv a2a3')
    w.emit('bestmove a2a3')
    await other
    w.emit('bestmove (none)') // ours ends without any score line
    expect(await p).toBeNull()
  })

  it('maps mate scores to ±9900 for the side to move', async () => {
    const p = startSearch(FEN_A)
    await tick()
    w.emit('info depth 12 score mate -3 pv e7e5')
    w.emit('bestmove e7e5')
    expect(await p).toBe(-9900)
  })

  it('runs calls one at a time, in order', async () => {
    const a = startSearch(FEN_A)
    const b = evalPosition(FEN_B, 12)
    await tick()
    expect(w.posted).not.toContain(`position fen ${FEN_B}`)
    w.emit('info depth 12 score cp 10 pv e7e5')
    w.emit('bestmove e7e5')
    expect(await a).toBe(10)
    await tick()
    expect(w.posted).toContain(`position fen ${FEN_B}`)
    w.emit('info depth 12 score cp -60 pv d7d5')
    w.emit('bestmove d7d5')
    expect(await b).toBe(-60)
  })

  it('gives up with null when the engine does not answer', async () => {
    vi.useFakeTimers()
    const p = evalPosition(FEN_A, 12)
    await vi.advanceTimersByTimeAsync(6000)
    expect(await p).toBeNull()
  })
})
