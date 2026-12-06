import { Link } from 'react-router-dom'
import { SignOutButton } from '../GoogleSignIn'
import { FitnessWidget } from './FitnessWidget'

type ActivePage = 'dashboard' | 'runs' | 'engine'

interface Props {
  active?: ActivePage
  onFitnessUpdated?: () => void
}

export function MainNavigation({ active, onFitnessUpdated }: Props) {
  return (
    <nav className="dash__nav" aria-label="Main navigation">
      <Link to="/" aria-current={active === 'dashboard' ? 'page' : undefined}>
        Dashboard
      </Link>
      <FitnessWidget onUpdated={onFitnessUpdated} />
      <Link to="/runs" aria-current={active === 'runs' ? 'page' : undefined}>
        Garmin runs
      </Link>
      <Link to="/engine" aria-current={active === 'engine' ? 'page' : undefined}>
        Engine
      </Link>
      <SignOutButton />
    </nav>
  )
}
