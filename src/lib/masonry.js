// Height of the title + author block relative to the column width.
const FOOTER_WEIGHT = 0.28

export function columnsForWidth(width) {
  if (width < 580) return 2
  if (width < 860) return 3
  if (width < 1180) return 4
  return 5
}

/**
 * Places each item in the currently shortest column, in order. Earlier placements
 * never depend on later items, so appending more items does not reshuffle.
 */
export function distribute(items, columnCount, getRatio) {
  const columns = Array.from({ length: columnCount }, () => [])
  const heights = new Array(columnCount).fill(0)
  items.forEach((item) => {
    let target = 0
    for (let i = 1; i < columnCount; i += 1) {
      // The small tolerance keeps near-equal columns filling left to right.
      if (heights[i] < heights[target] - 0.01) target = i
    }
    columns[target].push(item)
    heights[target] += getRatio(item) + FOOTER_WEIGHT
  })
  return columns
}
