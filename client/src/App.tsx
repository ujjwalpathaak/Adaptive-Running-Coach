import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './authContext'
import { GoogleSignIn } from './GoogleSignIn'
import { Dashboard } from './pages/Dashboard'
import { GarminRunDetailPage } from './pages/GarminRunDetail'
import { GarminRuns } from './pages/GarminRuns'

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  )
}

function AuthenticatedApp() {
  const { signedIn } = useAuth()
  if (!signedIn) return <GoogleSignIn />

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/runs" element={<GarminRuns />} />
        <Route path="/runs/:id" element={<GarminRunDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
