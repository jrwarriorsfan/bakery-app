// Whole batches needed to cover an order. With no yield on the recipe, each one ordered counts as a batch.
export const batchesFor = (ordered, yieldAmount) => (Number(yieldAmount) > 0 ? Math.ceil(ordered / Number(yieldAmount)) : ordered)

// Units that convert exactly, as [family, size in the family's smallest unit]. Cups to grams depends on the ingredient, so it is never guessed.
const UNITS = {
  tsp: ['spoon', 1], tbsp: ['spoon', 3], cup: ['spoon', 48],
  g: ['gram', 1], kg: ['gram', 1000],
  oz: ['ounce', 1], lb: ['ounce', 16],
  ml: ['liter', 1], l: ['liter', 1000],
  pc: ['count', 1], dozen: ['count', 12],
}
// how to show each family: the first unit whose minimum is reached
const SHOW = {
  spoon: [['cup', 12], ['tbsp', 3], ['tsp', 0]], // 1/4 cup and up reads as cups
  gram: [['kg', 1000], ['g', 0]],
  ounce: [['lb', 16], ['oz', 0]],
  liter: [['l', 1000], ['ml', 0]],
  count: [['pc', 0]],
}
const num = n => String(+n.toFixed(2))

// recipes: [{ batches, ingredients }] -> [{ name, amount }] sorted by name, e.g. { name: 'Butter', amount: '1.5 cup + 200 g' }
export function addUp(recipes) {
  const lines = new Map()
  for (const { batches, ingredients } of recipes) {
    if (!batches) continue
    for (const ing of ingredients) {
      const name = ing.ingredient_name.trim(), key = name.toLowerCase()
      if (!lines.has(key)) lines.set(key, { name, totals: {}, noAmount: false })
      const line = lines.get(key)
      if (ing.quantity == null) { line.noAmount = true; continue }
      const [family, size] = UNITS[ing.unit] || [ing.unit || '', 1]
      line.totals[family] = (line.totals[family] || 0) + ing.quantity * size * batches
    }
  }
  return [...lines.values()].map(({ name, totals, noAmount }) => {
    const parts = Object.entries(totals).map(([family, total]) => {
      const unit = SHOW[family]?.find(([, min]) => total >= min)[0]
      return unit ? `${num(total / UNITS[unit][1])} ${unit}` : `${num(total)} ${family}`.trim()
    })
    if (noAmount) parts.push(parts.length ? 'extra (no amount in recipe)' : 'no amount in recipe')
    return { name, amount: parts.join(' + ') }
  }).sort((a, b) => a.name.localeCompare(b.name))
}
