// Run: node scripts/check-payment.mjs
import assert from 'node:assert/strict'
import { payLabel, received, isPaidInFull, paidOnFor, madeOn, owed, incomeByMonth, incomeCsv } from '../src/payment.js'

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

assert.equal(paidOnFor(true, null, '2026-12-29'), '2026-12-29') // new order, paid up front
assert.equal(paidOnFor(true, { paid: false }, '2026-12-29'), '2026-12-29')
assert.equal(paidOnFor(true, { paid: true, paidOn: '2026-11-02' }, '2026-12-29'), '2026-11-02') // editing keeps the date
assert.equal(paidOnFor(true, { paid: true, paidOn: null }, '2026-12-29'), null) // paid before dates were saved
assert.equal(paidOnFor(false, { paid: true, paidOn: '2026-11-02' }, '2026-12-29'), null)
assert.equal(owed({ price: 100, amount_paid: 40 }), 60)
assert.equal(owed({ price: null, amount_paid: null }), 0)
const list = [
  { customer_name: 'A', paid: true, paid_on: '2026-12-30', due_date: '2027-01-09', price: 100 },
  { customer_name: '=B "x"', paid: true, paid_on: null, due_date: '2026-11-02', price: 45.5 },
  { customer_name: 'C', paid: false, due_date: '2026-12-01', price: 80, amount_paid: 20 }, // a deposit waits until it's marked paid
  { customer_name: 'D', paid: true, paid_on: '2027-01-01', due_date: '2026-12-31', price: 10 },
]
assert.equal(madeOn(list[2]), null)
assert.deepEqual(incomeByMonth(list, 2026).map(m => [m.month, m.total]), [['2026-12', 100], ['2026-11', 45.5]])
assert.deepEqual(incomeCsv(list, 2026).split('\r\n'), [
  '"Date paid","Order due","Customer","Amount"', '"2026-11-02","2026-11-02","\'=B ""x""","45.50"', '"2026-12-30","2027-01-09","A","100.00"', '"Total","","","145.50"',
])
console.log('payment: all checks pass')
