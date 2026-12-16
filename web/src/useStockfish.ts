import { useState, useEffect, useRef } from 'react'

// Singleton UCI worker — one Stockfish engine shared across the app.
let worker: Worker | null = null
let workerReady = false
let pendingSearch: (() => void) | null = null
const messageListeners = new Set<(line: string) => void>()
// Searches started whose `bestmove` has not arrived yet. Every `go` ends in exactly
// one `bestmove`, even when interrupted by `stop`, and this engine build may emit
// that late — after it has already acknowledged later commands. Counting is the
// only reliable way for a new search to tell its own `bestmove` from an older one's.
let searchesInFlight = 0

// Interrupt whatever is running and start a new search.
function startSearch(fen: string, depth: number) {
  worker!.postMessage('stop')
  worker!.postMessage(`position fen ${fen}`)
  worker!.postMessage(`go depth ${depth}`)
  searchesInFlight++
}

function ensureWorker() {
  if (worker) return
  worker = new Worker(`${import.meta.env.BASE_URL}stockfish.js`)
  worker.onerror = (e) => console.error('[stockfish] worker error:', e.message, e)
  worker.onmessage = (e) => {
    const line = typeof e.data === 'string' ? e.data : String(e.data)
    if (line === 'readyok') {
      workerReady = true
      const fn = pendingSearch
      pendingSearch = null
      fn?.()
    }
    messageListeners.forEach((fn) => fn(line))
    // After the listeners, so each sees the count as it was when the line arrived.
    if (line.startsWith('bestmove') && searchesInFlight > 0) searchesInFlight--
  }
  worker.postMessage('uci')
  worker.postMessage('isready')
}

// Queue a search; if engine is ready, fire immediately.
// Any previous pending search is discarded (only the latest matters).
function queueSearch(fen: string, depth: number) {
  const doSearch = () => startSearch(fen, depth)
  if (workerReady) {
    doSearch()
  } else {
    pendingSearch = doSearch
  }
}

function parseInfoCp(line: string, whiteToMove: boolean): number | null {
  const mate = line.match(/score mate (-?\d+)/)
  if (mate) {
    const m = parseInt(mate[1])
    const cp = m > 0 ? 9900 : -9900
    return whiteToMove ? cp : -cp
  }
  const cp = line.match(/score cp (-?\d+)/)
  if (!cp) return null
  const v = parseInt(cp[1])
  return whiteToMove ? v : -v
}

export function getBestMove(fen: string, depth = 12): Promise<string | null> {
  return new Promise((resolve) => {
    ensureWorker()
    let resolved = false
    const timeout = setTimeout(() => {
      if (!resolved) { resolved = true; messageListeners.delete(onLine); resolve(null) }
    }, 6000)
    function onLine(line: string) {
      if (line.startsWith('bestmove') && !resolved) {
        resolved = true
        clearTimeout(timeout)
        messageListeners.delete(onLine)
        const uciMove = line.split(' ')[1]
        resolve(!uciMove || uciMove === '(none)' ? null : uciMove)
      }
    }
    messageListeners.add(onLine)
    const doSearch = () => startSearch(fen, depth)
    if (workerReady) doSearch()
    else pendingSearch = doSearch
  })
}

// One-shot evals run strictly one after another: the worker handles a single search.
let evalQueue: Promise<unknown> = Promise.resolve()

// One-shot eval of a position: centipawns for the side to move (mate = ±9900).
// Resolves with the last score seen once the search ends; null if the engine does
// not answer in time. Calls are queued, so several may be requested at once.
// Output of searches this one interrupted is skipped (see searchesInFlight).
export function evalPosition(fen: string, depth = 12): Promise<number | null> {
  const run = () => new Promise<number | null>((resolve) => {
    ensureWorker()
    let started = false
    let done = false
    let stale = 0 // older searches whose bestmove must pass before ours counts
    let last: number | null = null
    const finish = (v: number | null) => {
      if (done) return
      done = true
      clearTimeout(timeout)
      messageListeners.delete(onLine)
      resolve(v)
    }
    const timeout = setTimeout(() => finish(null), 6000)
    const begin = () => {
      stale = searchesInFlight
      startSearch(fen, depth)
      started = true
    }
    function onLine(line: string) {
      if (!started) {
        if (line === 'readyok') begin()
        return
      }
      if (line.startsWith('bestmove')) {
        if (stale > 0) stale--
        else finish(last)
      } else if (stale === 0 && line.startsWith('info') && line.includes('score')) {
        const cp = parseInfoCp(line, true)
        if (cp !== null) last = cp
      }
    }
    messageListeners.add(onLine)
    if (workerReady) begin()
  })
  const result = evalQueue.then(run, run)
  evalQueue = result
  return result
}

export function useStockfishEval(fen: string | null, depth = 14): number | null {
  return useStockfishAnalysis(fen, depth).evalCp
}

// Live eval plus the engine's current best move (first move of the PV, as UCI) for
// a position. Both refine as the search deepens; null until the first info line.
export function useStockfishAnalysis(fen: string | null, depth = 14): { evalCp: number | null; bestUci: string | null } {
  const [evalCp, setEvalCp] = useState<number | null>(null)
  const [bestUci, setBestUci] = useState<string | null>(null)
  const activeFen = useRef<string | null>(null)

  useEffect(() => { ensureWorker() }, [])

  useEffect(() => {
    if (!fen) { setEvalCp(null); setBestUci(null); return }

    activeFen.current = fen
    setEvalCp(null)
    setBestUci(null)

    const white = fen.split(' ')[1] === 'w'
    const thisFen = fen

    queueSearch(thisFen, depth)

    function onLine(line: string) {
      if (activeFen.current !== thisFen) return
      if (!line.startsWith('info') || !line.includes('score')) return
      const cp = parseInfoCp(line, white)
      if (cp !== null) setEvalCp(cp)
      const pv = line.match(/ pv (\S+)/)
      if (pv) setBestUci(pv[1])
    }

    messageListeners.add(onLine)
    return () => {
      messageListeners.delete(onLine)
      if (activeFen.current === thisFen) {
        worker?.postMessage('stop')
        activeFen.current = null
      }
    }
  }, [fen, depth])

  return { evalCp, bestUci }
}
