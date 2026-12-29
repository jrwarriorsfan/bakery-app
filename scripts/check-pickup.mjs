// Run: node scripts/check-pickup.mjs
import assert from 'node:assert/strict'
import { fmtTime, withTime } from '../src/pickup.js'

assert.equal(fmtTime('16:30:00'), '4:30 PM')
assert.equal(fmtTime('09:00'), '9 AM')
assert.equal(fmtTime('12:00'), '12 PM') // noon
assert.equal(fmtTime('00:05'), '12:05 AM') // just after midnight
assert.equal(fmtTime(null), '')
assert.equal(withTime('Friday, Jan 15', '16:00:00'), 'Friday, Jan 15 at 4 PM')
assert.equal(withTime('Friday, Jan 15', null), 'Friday, Jan 15')
console.log('pickup: all checks pass')
