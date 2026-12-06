import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { setAuthExpiredHandler, setAuthToken } from './api'
import { AuthContext } from './authContext'

export function AuthProvider({ children }: PropsWithChildren) {
  const [signedIn, setSignedIn] = useState(false)

  const signOut = useCallback(() => {
    setAuthToken(null)
    window.google?.accounts.id.disableAutoSelect()
    setSignedIn(false)
  }, [])

  const signIn = useCallback((idToken: string) => {
    setAuthToken(idToken)
    setSignedIn(true)
  }, [])

  useEffect(() => {
    setAuthExpiredHandler(signOut)
    return () => setAuthExpiredHandler(() => {})
  }, [signOut])

  const value = useMemo(() => ({ signedIn, signIn, signOut }), [signedIn, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
