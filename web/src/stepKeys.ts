// The app's arrow keys for stepping through a line of moves, the same wherever a
// line is shown: left and right step one move, up jumps to the first move and
// down to the last. Returns the index to show, or null for any other key.
export function stepForKey(key: string, idx: number, last: number): number | null {
  switch (key) {
    case 'ArrowLeft': return Math.max(0, idx - 1)
    case 'ArrowRight': return Math.min(last, idx + 1)
    case 'ArrowUp': return 0
    case 'ArrowDown': return last
    default: return null
  }
}
