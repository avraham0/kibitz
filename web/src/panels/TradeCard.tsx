import type { DrillItem } from '../mistakeDrill.js'
import { tradeAdvice } from '../trades.js'

const box = { border: '1px solid var(--border)', background: 'var(--surface-2)', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 13 }
const tag = (lean: 'trade' | 'keep') => ({
  fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 4, marginRight: 6, whiteSpace: 'nowrap' as const,
  border: '1px solid var(--border)', color: lean === 'trade' ? '#7bc47f' : 'rgb(224,170,107)',
})

type Item = Pick<DrillItem, 'fenBefore' | 'san' | 'bestSan' | 'structure' | 'movesAfter'> & { trade: NonNullable<DrillItem['trade']> }

function verdict(item: Item): string {
  if (item.trade === 'traded') return `You exchanged (${item.san}); the engine kept the pieces on (${item.bestSan}).`
  if (item.trade === 'missed') return `The engine exchanged (${item.bestSan}); you kept the pieces on (${item.san}).`
  return `Your ${item.san} let them exchange (${item.movesAfter[0]}); the engine's ${item.bestSan} did not.`
}

// Shown on positions where exchanging pieces was the question. Before the move:
// what on the board speaks for exchanging and what against, as rules of thumb
// (they can disagree; the engine's move settles it). After: who exchanged.
export function TradeCard({ item, answered }: { item: Item; answered: boolean }) {
  const advice = tradeAdvice(item.fenBefore, item.structure)
  return (
    <div style={box}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>Trade decision</div>
      {answered && <div style={{ margin: '4px 0 6px' }}>{verdict(item)}</div>}
      {advice.length === 0 ? (
        <div style={{ color: 'var(--muted)' }}>No rule of thumb settles this one: calculate the exchange.</div>
      ) : (
        <>
          <div style={{ color: 'var(--muted)' }}>Exchange pieces or keep them on? What the position says:</div>
          <ul style={{ margin: '4px 0 0', paddingLeft: 0, listStyle: 'none' }}>
            {advice.map((a, i) => (
              <li key={i} style={{ marginTop: 4 }}><span style={tag(a.lean)}>{a.lean}</span><span>{a.text}</span></li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
