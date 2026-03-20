import React, { createContext, useContext, useEffect, useState, ReactNode, useRef } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase, Profile } from '../lib/supabase'

interface AuthContextType {
  // Auth State
  user: User | null
  session: Session | null
  profile: Profile | null
  loading: boolean

  // Auth Actions
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
  clearAuthCache: () => Promise<void>

  // Profile Actions
  updateProfile: (updates: Partial<Profile>) => Promise<{ error: Error | null }>
  refreshProfile: () => Promise<void>

  // Helper
  isAuthenticated: boolean
  isPremium: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  // Guard to prevent duplicate profile fetches
  const profileFetchedFor = useRef<string | null>(null)

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        if ((error as any).code !== 'PGRST116') {
          console.error('Error fetching profile:', error)
        }
        return
      }

      setProfile(data as any)
    } catch (error) {
      console.error('Unexpected error fetching profile:', error)
    }
  }

  const clearAuthCache = async () => {
    try {
      await supabase.auth.signOut()
    } catch (e) {
      console.warn('Sign out failed, clearing storage manually', e)
    }

    if (typeof localStorage !== 'undefined') {
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('sb-')) localStorage.removeItem(key)
      })
    }

    if (typeof sessionStorage !== 'undefined') {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith('sb-')) sessionStorage.removeItem(key)
      })
    }

    window.location.reload()
  }

  useEffect(() => {
    let mounted = true

    // Get initial session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return

      console.log('Initial session check:', session ? 'Found' : 'None')

      setSession(session)
      setUser(session?.user ?? null)

      // Fetch profile if user exists and not already fetched
      if (session?.user && profileFetchedFor.current !== session.user.id) {
        console.log('Fetching profile for:', session.user.email)

        const { data: profileData, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle()

        if (error && (error as any).code !== 'PGRST116') {
          console.error('Error fetching profile:', error)
        }

        if (profileData) {
          setProfile(profileData as any)
          console.log('✅ Profile loaded on initial session')
        } else {
          console.log('⚠️ No profile found on initial session')
        }

        profileFetchedFor.current = session.user.id
      }

      setLoading(false)
    })

    // Listen for changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return

      console.log('Auth event:', event)

      setSession(session)
      setUser(session?.user ?? null)

      if (event === 'SIGNED_IN') {
        console.log('🔵 Setting loading = false immediately')
        setLoading(false)

        if (session?.user && profileFetchedFor.current !== session.user.id) {
          console.log('🔵 SIGNED_IN event for:', session.user.email)
          console.log('🔵 User ID:', session.user.id)

          setTimeout(async () => {
            try {
              console.log('🔍 Starting profile query...')

              const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .limit(1)
                .single()

              console.log('🔍 Profile query completed')
              console.log('🔍 Data:', profileData ? 'Found' : 'Not found')
              console.log('🔍 Error:', profileError ? (profileError as any).message : 'None')

              if (profileError && (profileError as any).code !== 'PGRST116') {
                console.error('🔴 Profile query error:', profileError)
              }

              if (profileData) {
                console.log('🟢 Profile found:', (profileData as any).email)
                console.log('🟢 Has birth data:', !!(profileData as any).birth_date)
                setProfile(profileData as any)
                profileFetchedFor.current = session.user.id
                return
              }

              console.log('🟡 No profile found, creating...')

              const newProfile = {
                id: session.user.id,
                email: session.user.email!,
                full_name:
                  session.user.user_metadata?.full_name ||
                  session.user.user_metadata?.name ||
                  session.user.email?.split('@')[0] ||
                  'User',
                subscription_tier: 'free' as const,
                subscription_status: 'active' as const,
                messages_used: 0,
                message_limit: 20,
                reset_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              }

              console.log('🟡 Inserting new profile...')

              const { error: createError } = await supabase
                .from('profiles')
                .insert(newProfile)

              console.log('🟡 Insert completed')

              if (createError) {
                console.error('🔴 Error creating profile:', createError)
              } else {
                console.log('✅ Profile created successfully')
              }

              setProfile(newProfile as any)
              profileFetchedFor.current = session.user.id
            } catch (error) {
              console.error('🔴 Profile handling error:', error)

              const fallbackProfile = {
                id: session.user.id,
                email: session.user.email!,
                full_name: session.user.email?.split('@')[0] || 'User',
                subscription_tier: 'free',
                subscription_status: 'active',
                messages_used: 0,
                message_limit: 20,
                reset_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
              }

              setProfile(fallbackProfile as any)
            }
          }, 100)
        } else {
          console.log('🔵 Skipping profile load - already loaded for this user')
        }
      }

      if (event === 'SIGNED_OUT') {
        setProfile(null)
        profileFetchedFor.current = null
        setLoading(false)
      }

      if (event === 'TOKEN_REFRESHED') {
        console.log('Token refreshed, keeping existing profile')
        setLoading(false)
      }

      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'TOKEN_REFRESHED') {
        setLoading(false)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      return { error: error as any }
    } catch (error: any) {
      return { error }
    }
  }

  const signUp = async (email: string, password: string, fullName: string) => {
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
        },
      })

      if (authError) return { error: authError as any }

      if (authData.user) {
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', authData.user.id)
          .single()

        if (!existingProfile) {
          const { error: profileError } = await supabase
            .from('profiles')
            .insert({
              id: authData.user.id,
              email: email,
              full_name: fullName,
              subscription_tier: 'free',
              subscription_status: 'active',
              messages_used: 0,
              message_limit: 20,
              reset_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            })

          if (profileError) console.error('Error creating profile:', profileError)
        }
      }

      return { error: null }
    } catch (error: any) {
      return { error }
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setProfile(null)
    setUser(null)
    setSession(null)
    profileFetchedFor.current = null
  }

  const updateProfile = async (updates: Partial<Profile>) => {
    if (!user) return { error: new Error('No user logged in') }

    try {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id)

      if (error) return { error: error as any }

      await fetchProfile(user.id)
      return { error: null }
    } catch (error: any) {
      return { error }
    }
  }

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id)
    }
  }

  /**
   * Refresh profilo su ritorno da Stripe:
   * - /?checkout=success|cancelled
   * - /?portal=return
   */
  useEffect(() => {
    const run = async () => {
      if (!user) return

      const params = new URLSearchParams(window.location.search)
      const checkout = params.get('checkout')
      const portal = params.get('portal')

      const shouldRefresh =
        checkout === 'success' || checkout === 'cancelled' || portal === 'return'

      if (!shouldRefresh) return

      try {
        // 1) refresh session token (utile)
        await supabase.auth.refreshSession()

        // 2) reset guard per NON saltare refetch
        profileFetchedFor.current = null

        // 3) refetch profile
        await fetchProfile(user.id)
      } finally {
        // 4) pulisci URL
        params.delete('checkout')
        params.delete('portal')

        const next =
          window.location.pathname +
          (params.toString() ? `?${params.toString()}` : '') +
          window.location.hash

        window.history.replaceState({}, '', next)
      }
    }

    run()
  }, [user])

  // Helpers
  const isAuthenticated = !!user
  const isPremium =
    (profile?.subscription_status === 'active' || profile?.subscription_status === 'trialing') &&
    (profile?.subscription_tier === 'monthly' || profile?.subscription_tier === 'annual')

  const value: AuthContextType = {
    user,
    session,
    profile,
    loading,
    signIn,
    signUp,
    signOut,
    clearAuthCache,
    updateProfile,
    refreshProfile,
    isAuthenticated,
    isPremium,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}