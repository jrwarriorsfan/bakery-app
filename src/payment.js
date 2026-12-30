// Payment state for an order row (amount_paid) or React order (amountPaid).
// `paid` stays the "paid in full" flag; amount_paid holds deposits and partial payments.
const money = n => `$${Number(n).toFixed(2).replace(/\.00$/, '')}`

export const amountPaid = o => Number(o.amountPaid ?? o.amount_paid) || 0

// money actually received: the full price once paid in full, otherwise what's been paid so far
export const received = o => (o.paid && Number(o.price) ? Number(o.price) : amountPaid(o))

export function payLabel(o) {
  if (o.paid) return 'Paid'
  const got = amountPaid(o), price = Number(o.price) || 0
  if (got > 0) return price > got ? `${money(price - got)} due` : `${money(got)} paid`
  return 'Unpaid'
}

// the paid-in-full flag to save, from the price and amount entered
export const isPaidInFull = (price, paidSoFar, fallback) => (Number(price) > 0 ? Number(paidSoFar) >= Number(price) : !!fallback)

// The day to save as paid: today when an order becomes paid, unchanged while it stays paid, none when it isn't
export const paidOnFor = (paid, before, today) => (!paid ? null : before?.paid ? before.paidOn ?? null : today)

// The day an order counts as income: when it was marked paid (its due date if paid before that was saved), or null if not paid
export const madeOn = o => (o.paid ? o.paidOn ?? o.paid_on ?? o.due_date : null)

// what's left to pay on an order with a price
export const owed = o => (o.paid ? 0 : Math.max(0, (Number(o.price) || 0) - amountPaid(o)))

// One year's paid orders by month, newest month first: [{ month: '2026-12', total, orders }]
export function incomeByMonth(orders, year) {
  const months = {}
  orders.filter(o => madeOn(o)?.startsWith(`${year}-`)).forEach(o => (months[madeOn(o).slice(0, 7)] ||= []).push(o))
  return Object.keys(months).sort().reverse().map(month => ({
    month,
    total: months[month].reduce((sum, o) => sum + received(o), 0),
    orders: months[month].sort((a, b) => madeOn(b).localeCompare(madeOn(a))),
  }))
}

// A year's paid orders as a spreadsheet file, oldest first, with the total at the bottom
export function incomeCsv(orders, year) {
  const list = incomeByMonth(orders, year).flatMap(m => m.orders).reverse()
  // a leading = + - @ would run as a formula in a spreadsheet
  const cell = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`
  const rows = list.map(o => [madeOn(o), o.due_date, o.customer_name, received(o).toFixed(2)])
  const total = list.reduce((sum, o) => sum + received(o), 0).toFixed(2)
  return [['Date paid', 'Order due', 'Customer', 'Amount'], ...rows, ['Total', '', '', total]].map(r => r.map(cell).join(',')).join('\r\n')
}
