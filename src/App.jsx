import { useState, useEffect, lazy, Suspense } from 'react'
import { supabase } from './supabase'
import { clearKept } from './kept.js'
import Login from './Login.jsx'
// each page loads only when it is first opened, so the app starts faster
const PAGES = {
  home: () => import('./Dashboard.jsx'),
  orders: () => import('./SweetSchedule.jsx'),
  customers: () => import('./Customers.jsx'),
  recipes: () => import('./Recipes.jsx'),
  projects: () => import('./Projects.jsx'),
  notes: () => import('./Notes.jsx'),
  finances: () => import('./Finances.jsx'),
  cakebuilder: () => import('./CakeBuilder.jsx'),
}
const Dashboard = lazy(PAGES.home)
const SweetSchedule = lazy(PAGES.orders)
const Customers = lazy(PAGES.customers)
const Recipes = lazy(PAGES.recipes)
const Projects = lazy(PAGES.projects)
const Notes = lazy(PAGES.notes)
const Finances = lazy(PAGES.finances)
const CakeBuilder = lazy(PAGES.cakebuilder)
import Logo from './assets/Logo.jsx'
import IconHome from './assets/icons/IconRecipes.jsx' // placeholder, see note below
import IconRecipes from './assets/icons/IconRecipes.jsx'
import IconCakeBuilder from './assets/icons/IconCakeBuilder.jsx'
import IconCustomers from './assets/icons/IconCustomers.jsx'
import IconProjects from './assets/icons/IconProjects.jsx'
import IconNotes from './assets/icons/IconNotes.jsx'
import IconFinances from './assets/icons/IconFinances.jsx'
import IconOrders from './assets/icons/IconOrders.jsx'
import Icon from './Icon.jsx'
import CalendarLink from './CalendarLink.jsx'
import { downloadBackup } from './backup.js'

// The open tab lives in the address (#orders), so the phone's back button and swipe-back move between tabs
const TABS = ['home', 'orders', 'customers', 'recipes', 'cakebuilder', 'projects', 'notes', 'finances']
const tabFromHash = () => TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'
// a failed early download is harmless: opening the page tries again
const preload = (t) => PAGES[t]().catch(() => {})
preload(tabFromHash()) // start on the first page now instead of after the sign-in check

function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTabState] = useState(tabFromHash)
  const setTab = (t) => { if (t !== tab) location.hash = t === 'home' ? '' : t }
  const [menuOpen, setMenuOpen] = useState(false)
  const [backingUp, setBackingUp] = useState(false)
  const [showCalendarLink, setShowCalendarLink] = useState(false)
  const settingsLabel = (t) => {
    const labels = { home: 'Home', orders: 'Orders', customers: 'Customers', recipes: 'Recipes', cakebuilder: 'Cake Builder', projects: 'Projects', notes: 'Notes', finances: 'Finances' }
    return labels[t] || ''
  }
  const [pendingOrderView, setPendingOrderView] = useState(null)
  const [pendingProjectView, setPendingProjectView] = useState(null)
  const viewOrder = (orderId) => { setPendingOrderView(orderId); setTab('orders') }
  const viewProject = (projectId) => { setPendingProjectView(projectId); setTab('projects') }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') clearKept()
      setSession(session)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const onHash = () => { setTabState(tabFromHash()); setMenuOpen(false); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // once the first page has had time to load, download the others so they open without a wait
  const signedIn = !!session
  useEffect(() => {
    if (!signedIn) return
    const id = setTimeout(() => TABS.forEach(preload), 1000)
    return () => clearTimeout(id)
  }, [signedIn])

  if (loading) return null
  if (!session) return <Login />

  return (
    <div style={{ paddingBottom: 24 }}>
      <style>{`
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-4px); }
        }
        .menu-dropdown {
          animation: slideDown 180ms var(--ease) forwards;
        }
      `}</style>

      {/* top bar */}
      <div style={{ position: 'sticky', top: 0, zIndex: 150, background: 'var(--card)', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', padding: '12px 16px', gap: 14, minHeight: 76 }}>
        <button
          onClick={() => setMenuOpen(s => !s)}
          style={{ background: 'transparent', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--ink)', padding: 4, lineHeight: 1, flexShrink: 0 }}
          aria-label="Menu"
        >
          <Icon name="menu" size={24} />
        </button>
        <div
          onClick={() => setTab('home')}
          style={{ display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer' }}
        >
          <Logo style={{ height: 62, width: 'auto', color: 'var(--ink)', flexShrink: 0 }} />
          <div style={{ lineHeight: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontFamily: 'var(--font-hand)', fontSize: 17, color: 'var(--ink-soft)', lineHeight: 1, marginBottom: 2 }}>the</div>
            <div style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 38, color: 'var(--ink)', lineHeight: 0.75 }}>BAKE BOOK</div>
          </div>
        </div>
      </div>

      {/* dropdown menu */}
      {menuOpen && (
        <>
          <div onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.4)', zIndex: 140 }} />
          <div className="menu-dropdown" style={{ position: 'fixed', top: 100, left: 12, right: 12, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, zIndex: 145, overflow: 'hidden', boxShadow: '0 12px 32px -8px rgba(47,51,41,0.3)' }}>
            {[
              { key: 'home', label: 'Home', icon: Logo },
              { key: 'orders', label: 'Orders', icon: IconOrders },
              { key: 'customers', label: 'Customers', icon: IconCustomers },
              { key: 'finances', label: 'Finances', icon: IconFinances },
              { key: 'recipes', label: 'Recipes', icon: IconRecipes },
              { key: 'cakebuilder', label: 'Cake Builder', icon: IconCakeBuilder },
              { key: 'projects', label: 'Projects', icon: IconProjects },
              { key: 'notes', label: 'Notes', icon: IconNotes },
            ].map(item => (
              <button
                key={item.key}
                onClick={() => { setTab(item.key); setMenuOpen(false) }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '4px 12px',
                  fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 15,
                  border: 'none', borderBottom: '1px solid var(--line)', cursor: 'pointer',
                  background: tab === item.key ? 'var(--paper)' : 'transparent',
                  color: tab === item.key ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                {item.icon && (
                  <div style={{ width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <item.icon style={{ width: item.key === 'home' ? 28 : 40, height: item.key === 'home' ? 28 : 40, color: 'inherit' }} />
                  </div>
                )}
                {item.label}
              </button>
            ))}
            <button
              onClick={() => { setShowCalendarLink(true); setMenuOpen(false) }}
              style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '14px 18px',
                fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 15,
                border: 'none', borderBottom: '1px solid var(--line)', cursor: 'pointer', background: 'transparent', color: 'var(--ink)',
              }}
            >
              Orders on your calendar
            </button>
            <button
              disabled={backingUp}
              onClick={async () => {
                setBackingUp(true)
                try { const n = await downloadBackup(); alert(`Backup saved: ${n} records. Keep the file somewhere safe, like iCloud or email.`) }
                catch (e) { alert("The backup didn't finish, so no file was saved. Please try again.\n\n" + e.message) }
                setBackingUp(false)
              }}
              style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '14px 18px',
                fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 15,
                border: 'none', borderBottom: '1px solid var(--line)', cursor: 'pointer', background: 'transparent', color: 'var(--ink)',
              }}
            >
              {backingUp ? 'Saving backup…' : 'Download backup'}
            </button>
            <button
              onClick={() => { supabase.auth.signOut(); setMenuOpen(false) }}
              style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '14px 18px',
                fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 15,
                border: 'none', cursor: 'pointer', background: 'transparent', color: 'var(--berry)',
              }}
            >
              Sign out
            </button>
          </div>
        </>
      )}

      {showCalendarLink && <CalendarLink onClose={() => setShowCalendarLink(false)} />}

      <Suspense fallback={null}>
        {tab === 'home' && <div className="tab-content"><Dashboard key={tab} onNavigate={setTab} onViewProject={viewProject} /></div>}
        {tab === 'orders' && <div className="tab-content"><SweetSchedule pendingOrderView={pendingOrderView} onOrderViewed={() => setPendingOrderView(null)} /></div>}
        {tab === 'customers' && <div className="tab-content"><Customers onNavigate={setTab} onViewProject={viewProject} /></div>}
        {tab === 'projects' && <div className="tab-content"><Projects onNavigate={setTab} onViewOrder={viewOrder} pendingProjectView={pendingProjectView} onProjectViewed={() => setPendingProjectView(null)} /></div>}
        {tab === 'finances' && <div className="tab-content"><Finances onViewOrder={viewOrder} /></div>}
        {tab === 'recipes' && <div className="tab-content"><Recipes /></div>}
        {tab === 'notes' && <div className="tab-content"><Notes /></div>}
        {tab === 'cakebuilder' && <div className="tab-content"><CakeBuilder /></div>}
      </Suspense>
    </div>
  )
}

export default App