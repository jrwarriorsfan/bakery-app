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
