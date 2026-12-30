// Run: node scripts/check-notebook.mjs
import assert from 'node:assert'
import { itemWords } from '../src/notebook.js'

const words = (o) => { const w = itemWords(o); return [w.text, w.under] }
assert.deepEqual(words({ name: 'cake', size: '8"', flavor: 'almond' }), ['8" almond cake', ''])
assert.deepEqual(words({ name: 'Cupcakes', flavor: 'vanilla ' }), ['Vanilla Cupcakes', ''])
assert.deepEqual(words({ name: 'Mini cupcakes', flavor: 'almond, spice', notes: 'dipped' }), ['Mini cupcakes', 'almond, spice · dipped'])
assert.deepEqual(words({ name: 'Rich Chocolate Cake', size: '6"', flavor: 'chocolate' }), ['6" Rich Chocolate Cake', ''])
assert.deepEqual(words({ name: 'Brownies', message: 'Just Married' }), ['Brownies', 'Message: “Just Married”'])
assert.equal(itemWords({ name: 'Candy bars', flavor: 'brandy' }).text, 'Brandy Candy bars') // "and" inside a word is not a list
console.log('notebook ok')
