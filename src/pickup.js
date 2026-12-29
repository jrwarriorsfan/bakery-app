// "16:30:00" from the database or "16:30" from the form -> "4:30 PM"; empty when there is no time
export function fmtTime(time) {
  if (!time) return ''
  const [h, m] = time.split(':')
  return `${h % 12 || 12}${m === '00' ? '' : ':' + m} ${h < 12 ? 'AM' : 'PM'}`
}

// "Friday, Jan 15" -> "Friday, Jan 15 at 4 PM"; just the day when there is no time
export const withTime = (day, time, joiner = ' at ') => (time ? `${day}${joiner}${fmtTime(time)}` : day)
