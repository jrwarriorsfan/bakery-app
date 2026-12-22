// Run: node scripts/check-baking-time.mjs
import assert from 'node:assert/strict'
import { stepMinutes } from '../src/bakingTime.js'

assert.equal(stepMinutes('Bake 10-12 minutes until golden'), 10)
assert.equal(stepMinutes('Chill for 1 hr 15 min'), 75)
assert.equal(stepMinutes('Proof 1.5 hours'), 90)
assert.equal(stepMinutes('Rest 2 hours and 30 minutes'), 150)
assert.equal(stepMinutes('Bake 20 to 25 mins, then cool 10 minutes'), 20)
assert.equal(stepMinutes('Bake until set', 12), 12)
assert.equal(stepMinutes('Bake until set'), null)
assert.equal(stepMinutes('Add 2 cups flour'), null)
assert.equal(stepMinutes('Preheat oven to 350'), null)
console.log('stepMinutes: all checks pass')
