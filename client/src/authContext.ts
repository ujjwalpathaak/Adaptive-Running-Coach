import { createContext, useContext } from 'react'

export interface AuthContextValue {
  signedIn: boolean
  signIn: (idToken: string) => void
  signOut: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
