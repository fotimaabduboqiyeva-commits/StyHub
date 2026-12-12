import Avatar from '../ui/Avatar.jsx'
import { useAuth } from '../../context/AuthContext.jsx'

/** A navigation item's icon; the Profile item shows the user's photo once there is one. */
export default function NavIcon({ item, size }) {
  const { user } = useAuth()
  if (item.to === '/profile' && user?.photo) {
    return <Avatar name={user.displayName} src={user.photo} size="2xs" />
  }
  const Icon = item.icon
  return <Icon size={size} aria-hidden="true" />
}
