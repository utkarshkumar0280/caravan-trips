import { Shield } from 'lucide-react'
import type { Role } from '../lib/roles'
import { Badge } from './ui/Card'

/** "Admin" or "Crew", the same everywhere a person is shown (ADR-0020). */
export function RoleBadge({ role }: { role: Role }) {
  return role === 'admin' ? (
    <Badge tone="bonfire">
      <Shield size={11} />
      Admin
    </Badge>
  ) : (
    <Badge tone="neutral">Crew</Badge>
  )
}
