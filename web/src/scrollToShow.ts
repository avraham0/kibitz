// Where a scrolling view must be to show a row in full, moving as little as
// possible: unchanged when the row is already visible, otherwise just far enough
// to bring its near edge in. `top` is the row's offset inside the scrolled content.
export function scrollTopToShow(
  row: { top: number; height: number }, view: { scrollTop: number; height: number },
): number {
  if (row.top < view.scrollTop) return row.top
  const bottom = row.top + row.height
  if (bottom > view.scrollTop + view.height) return bottom - view.height
  return view.scrollTop
}
