import { Link } from 'react-router-dom'
import { SignOutButton } from '../GoogleSignIn'

type ActivePage = 'dashboard' | 'runs' | 'engine'

interface Props {
  active?: ActivePage
}

export function MainNavigation({ active }: Props) {
  return (
    <nav className="dash__nav" aria-label="Main navigation">
      <Link to="/" aria-current={active === 'dashboard' ? 'page' : undefined}>
        Dashboard
      </Link>
      <Link to="/runs" aria-current={active === 'runs' ? 'page' : undefined}>
        Garmin runs
      </Link>
      <SignOutButton />
    </nav>
  )
}
