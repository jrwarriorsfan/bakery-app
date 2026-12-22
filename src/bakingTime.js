// Finds the timer length in a recipe step, in minutes, or null.
// "Bake 10-12 minutes" -> 10 (the low end, so she checks early), "1 hr 15 min" -> 75.
// A step that says "bake" with no time uses the recipe's bake time.
export function stepMinutes(text, bakeMinutes) {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:(?:-|–|to)\s*\d+(?:\.\d+)?\s*)?(hours?|hrs?|minutes?|mins?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?)\b)?/i)
  if (m) {
    const n = Number(m[1])
    return /^h/i.test(m[2]) ? Math.round(n * 60 + Number(m[3] || 0)) : Math.round(n)
  }
  return /\bbake\b/i.test(text) && bakeMinutes ? bakeMinutes : null
}
