import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { routes } from '../routes'

export function NotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <Compass size={40} className="text-alpine-400" />
      <h1 className="text-xl font-semibold">Off the map</h1>
      <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">
        That page is not part of this trip. Happens on the Malana road too.
      </p>
      <Link to={routes.overview}>
        <Button variant="primary">Back to the overview</Button>
      </Link>
    </div>
  )
}
