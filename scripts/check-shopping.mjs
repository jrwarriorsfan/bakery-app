// Run: node scripts/check-shopping.mjs
import assert from 'node:assert/strict'
import { batchesFor, addUp } from '../src/shopping.js'

assert.equal(batchesFor(24, 24), 1)
assert.equal(batchesFor(25, 24), 2)
assert.equal(batchesFor(2, null), 2)

const one = (...ings) => addUp([{ batches: 1, ingredients: ings.map(([ingredient_name, quantity, unit]) => ({ ingredient_name, quantity, unit })) }])
assert.deepEqual(one(['Butter', 1, 'cup'], ['butter ', 8, 'tbsp']), [{ name: 'Butter', amount: '1.5 cup' }])
assert.deepEqual(one(['Butter', 1, 'cup'], ['Butter', 200, 'g']), [{ name: 'Butter', amount: '1 cup + 200 g' }]) // never mixed
assert.deepEqual(one(['Flour', 900, 'g'], ['Flour', 1, 'kg']), [{ name: 'Flour', amount: '1.9 kg' }])
assert.deepEqual(one(['Vanilla', 2, 'tsp']), [{ name: 'Vanilla', amount: '2 tsp' }])
assert.deepEqual(one(['Eggs', 3, '']), [{ name: 'Eggs', amount: '3' }])
assert.deepEqual(one(['Eggs', 1, 'dozen'], ['Eggs', 2, 'pc']), [{ name: 'Eggs', amount: '14 pc' }])
assert.deepEqual(one(['Salt', null, '']), [{ name: 'Salt', amount: 'no amount in recipe' }])
const sugar = [{ ingredient_name: 'Sugar', quantity: 0.75, unit: 'cup' }]
assert.deepEqual(addUp([{ batches: 2, ingredients: sugar }, { batches: 1, ingredients: sugar }]), [{ name: 'Sugar', amount: '2.25 cup' }])
assert.deepEqual(addUp([{ batches: 0, ingredients: sugar }]), [])
console.log('shopping: all checks pass')
