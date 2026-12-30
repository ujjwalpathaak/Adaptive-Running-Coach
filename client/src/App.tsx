import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './authContext'
import { GoogleSignIn } from './GoogleSignIn'
import { Dashboard } from './pages/Dashboard'
import { FitnessGate } from './FitnessGate'
import { GarminRunDetailPage } from './pages/GarminRunDetail'
import { GarminRuns } from './pages/GarminRuns'
import { StrategySettings } from './pages/StrategySettings'
import { TrainingEngine } from './pages/TrainingEngine'

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  )
}

function AuthenticatedApp() {
  const { signedIn, sessionChecking, sessionError } = useAuth()
  if (sessionChecking) {
    return (
      <main className="google-signin">
        <p className="dash__loading">Restoring your session…</p>
      </main>
    )
  }
  if (!signedIn) return <GoogleSignIn initialError={sessionError} />

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<FitnessGate><Dashboard /></FitnessGate>} />
        <Route path="/fitness" element={<Navigate to="/" replace />} />
        <Route path="/runs" element={<GarminRuns />} />
        <Route path="/runs/:id" element={<GarminRunDetailPage />} />
        <Route path="/engine" element={<TrainingEngine />} />
        <Route path="/settings" element={<StrategySettings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
