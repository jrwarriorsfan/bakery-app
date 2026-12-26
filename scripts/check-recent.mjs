// run: node scripts/check-recent.mjs
import assert from 'node:assert'
import { recentStart } from '../src/recent.js'

assert.equal(recentStart(new Date(2026, 11, 31, 23, 30)), '2026-11-01') // late on the last day stays in this month
assert.equal(recentStart(new Date(2027, 0, 1)), '2026-12-01') // January goes back a year
assert.equal(recentStart(new Date(2026, 2, 31)), '2026-02-01') // a 31st doesn't skip short months
console.log('recentStart: all checks pass')
