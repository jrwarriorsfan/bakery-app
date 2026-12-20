import { useState } from 'react'
import { supabase } from './supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const signIn = async () => {
    if (!email || !password) return
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError(error.message)
    setLoading(false)
  }

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'var(--font-ui)',
      background: 'var(--paper)'
    }}>
      <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '32px 28px', animation: 'pageIn 320ms var(--ease) both', width: '100%', maxWidth: 380, boxShadow: '0 8px 24px -16px rgba(47,51,41,.16)' }}>
        <h1 style={{ fontFamily: 'var(--font-title)', fontSize: 48, fontWeight: 700, lineHeight: 1, margin: 0, color: 'var(--ink)' }}>
          The Bake Book
        </h1>
        <p style={{ fontFamily: 'var(--font-hand)', fontSize: 20, color: 'var(--accent)', margin: '0 0 4px' }}>Baking Up Joy</p>
        <p style={{ color: 'var(--ink-soft)', fontSize: 14, margin: '0 0 24px' }}>Sign in to see your orders</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@email.com"
              style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 8, padding: '10px 12px', outline: 'none', color: 'var(--ink)' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && signIn()}
              placeholder="••••••••"
              style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 8, padding: '10px 12px', outline: 'none', color: 'var(--ink)' }}
            />
          </div>
          {error && <div style={{ fontSize: 13, color: 'var(--berry)', fontWeight: 600 }}>{error}</div>}
          <button
            onClick={signIn}
            disabled={loading}
            className="btn-primary"
            style={{ padding: 12, marginTop: 4, opacity: loading ? 0.6 : 1 }}
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </div>
    </div>
  )
}