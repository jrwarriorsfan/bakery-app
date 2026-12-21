import { supabase } from './supabase'

// Every table the app reads. Add new tables here so they get backed up too.
const TABLES = [
  'orders', 'order_items', 'order_item_photos', 'order_supplies',
  'customers', 'recipes', 'recipe_ingredients', 'categories',
  'projects', 'notes', 'cake_builds', 'cake_tiers',
  'subcategories', 'subcategory_options', 'settings',
]

// Supabase returns at most 1000 rows per request, so read each table in pages.
async function readAll(table) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + 999)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

// Downloads one JSON file with every row. Photos stay in storage; their links are in the rows.
export async function downloadBackup() {
  const tables = {}
  for (const t of TABLES) tables[t] = await readAll(t) // throws, so a failed table never yields a partial file
  const backup = { app: 'The Bake Book', made: new Date().toISOString(), tables }
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `bake-book-backup-${new Date().toLocaleDateString('en-CA')}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000) // iPhone Safari needs the link alive briefly
  return Object.values(tables).reduce((n, rows) => n + rows.length, 0)
}
