import { describe, it, expect } from 'vitest'
import { scrollTopToShow } from './scrollToShow.js'

// A 100px-high view over rows 20px high.
describe('scrollTopToShow', () => {
  it('stays put when the row is already fully in view', () => {
    expect(scrollTopToShow({ top: 40, height: 20 }, { scrollTop: 0, height: 100 })).toBe(0)
    expect(scrollTopToShow({ top: 80, height: 20 }, { scrollTop: 0, height: 100 })).toBe(0)
    expect(scrollTopToShow({ top: 50, height: 20 }, { scrollTop: 50, height: 100 })).toBe(50)
  })
  it('scrolls down just far enough when the row is below the view', () => {
    expect(scrollTopToShow({ top: 100, height: 20 }, { scrollTop: 0, height: 100 })).toBe(20)
    expect(scrollTopToShow({ top: 90, height: 20 }, { scrollTop: 0, height: 100 })).toBe(10)
  })
  it('scrolls up to the row when it is above the view', () => {
    expect(scrollTopToShow({ top: 40, height: 20 }, { scrollTop: 100, height: 100 })).toBe(40)
    expect(scrollTopToShow({ top: 90, height: 20 }, { scrollTop: 100, height: 100 })).toBe(90)
  })
})
