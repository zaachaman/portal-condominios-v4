import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext({})

export function AuthProvider({ children }) {
  // Load profile from localStorage immediately - no flash, no spinner on F5
  const [profile, setProfile] = useState(() => {
    try {
      const p = localStorage.getItem('cdv2_profile')
      return p ? JSON.parse(p) : null
    } catch { return null }
  })
  const [user, setUser] = useState(() => {
    try {
      const u = localStorage.getItem('cdv2_user')
      return u ? JSON.parse(u) : null
    } catch { return null }
  })
  // Start as NOT loading if we already have data in localStorage
  const [loading, setLoading] = useState(!localStorage.getItem('cdv2_profile'))

  function persistProfile(data) {
    if (data) localStorage.setItem('cdv2_profile', JSON.stringify(data))
    else localStorage.removeItem('cdv2_profile')
    setProfile(data)
  }

  function persistUser(data) {
    if (data) localStorage.setItem('cdv2_user', JSON.stringify(data))
    else localStorage.removeItem('cdv2_user')
    setUser(data)
  }

  async function fetchAndCacheProfile(userId) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()
      if (!error && data) persistProfile(data)
    } catch (e) {
      console.error('fetchProfile error:', e)
    }
  }

  useEffect(() => {
    // Validate existing session silently in background
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (error || !session) {
        // No valid session - clear everything
        persistUser(null)
        persistProfile(null)
        setLoading(false)
        return
      }
      persistUser(session.user)
      // Refresh profile in background (don't block UI)
      fetchAndCacheProfile(session.user.id).finally(() => setLoading(false))
    })

    // Listen for auth changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        persistUser(null)
        persistProfile(null)
        setLoading(false)
        return
      }
      if (event === 'SIGNED_IN' && session?.user) {
        persistUser(session.user)
        fetchAndCacheProfile(session.user.id)
        setLoading(false)
      }
      if (event === 'TOKEN_REFRESHED' && session?.user) {
        persistUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (!error && data?.user) {
      persistUser(data.user)
      await fetchAndCacheProfile(data.user.id)
    }
    return { data, error }
  }

  async function signOut() {
    persistUser(null)
    persistProfile(null)
    await supabase.auth.signOut()
  }

  async function updatePassword(password) {
    return await supabase.auth.updateUser({ password })
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signOut, updatePassword }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
