// Run: node scripts/check-payment.mjs
import assert from 'node:assert/strict'
import { payLabel, received, isPaidInFull } from '../src/payment.js'

assert.equal(payLabel({ paid: true, price: 100, amount_paid: 100 }), 'Paid')
assert.equal(payLabel({ paid: false, price: 100, amountPaid: 40 }), '$60 due')
assert.equal(payLabel({ paid: false, price: 45.5, amount_paid: 20 }), '$25.50 due')
assert.equal(payLabel({ paid: false, price: null, amount_paid: 30 }), '$30 paid')
assert.equal(payLabel({ paid: false, price: 100, amount_paid: null }), 'Unpaid')
assert.equal(received({ paid: true, price: 100, amount_paid: null }), 100) // old paid orders before the column existed
assert.equal(received({ paid: false, price: 100, amount_paid: 40 }), 40)
assert.equal(received({ paid: true, price: null, amount_paid: null }), 0)
assert.equal(isPaidInFull(100, 100), true)
assert.equal(isPaidInFull(100, 99.99), false)
assert.equal(isPaidInFull('', 0, true), true) // no price: keep her manual paid tap
console.log('payment: all checks pass')
