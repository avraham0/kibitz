import { describe, it, expect } from 'vitest'
import { stepForKey } from './stepKeys.js'

describe('stepForKey', () => {
  it('steps one move with left and right, stopping at the ends', () => {
    expect(stepForKey('ArrowRight', 3, 10)).toBe(4)
    expect(stepForKey('ArrowLeft', 3, 10)).toBe(2)
    expect(stepForKey('ArrowRight', 10, 10)).toBe(10)
    expect(stepForKey('ArrowLeft', 0, 10)).toBe(0)
  })
  it('jumps to the first move with up and the last with down', () => {
    expect(stepForKey('ArrowUp', 7, 10)).toBe(0)
    expect(stepForKey('ArrowDown', 7, 10)).toBe(10)
  })
  it('is null for any other key', () => {
    expect(stepForKey('Enter', 3, 10)).toBeNull()
    expect(stepForKey('a', 3, 10)).toBeNull()
  })
})
