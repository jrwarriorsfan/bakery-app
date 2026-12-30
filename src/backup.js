import { supabase } from './supabase'
import { readPages } from './orders.js'

// Every table the app reads. Add new tables here so they get backed up too.
// calendar_links is left out on purpose: it holds only the secret calendar link, which can be remade.
const TABLES = [
  'orders', 'order_items', 'order_item_photos', 'order_supplies',
  'customers', 'recipes', 'recipe_ingredients', 'categories',
  'projects', 'notes', 'cake_builds', 'cake_tiers',
  'subcategories', 'subcategory_options', 'settings',
]

// every row of a table, or throws; the database's own count proves none are missing
async function readAll(table) {
  const { data, count, error } = await readPages(() => supabase.from(table).select('*', { count: 'exact' }).order('id'))
  if (error) throw new Error(`${table}: ${error.message}`)
  if (new Set(data.map(r => r.id)).size !== count) throw new Error(`${table}: read ${data.length} of ${count} records`)
  return data
}

// Hands the browser a file to save
export function saveFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000) // iPhone Safari needs the link alive briefly
}

// Downloads one JSON file with every row. Photos stay in storage; their links are in the rows.
export async function downloadBackup() {
  const tables = {}
  for (const t of TABLES) tables[t] = await readAll(t) // throws, so a failed table never yields a partial file
  const backup = { app: 'The Bake Book', made: new Date().toISOString(), tables }
  saveFile(`bake-book-backup-${new Date().toLocaleDateString('en-CA')}.json`, JSON.stringify(backup, null, 2), 'application/json')
  return Object.values(tables).reduce((n, rows) => n + rows.length, 0)
}
