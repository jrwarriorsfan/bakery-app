// "Recent" starts on the first of last month, so this month's income is always complete
export function recentStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
