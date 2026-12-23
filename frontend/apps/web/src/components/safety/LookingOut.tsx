import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { formatShortDate } from '../../lib/dates'
import type { LookingOutFor } from '../../sync/tripsServer'
import { useAuthStore } from '../../store/useAuthStore'
import { askServer } from '../../store/useTripsStore'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import { ConfirmDialog } from '../ui/ConfirmDialog'

/** The people whose alerts you get, and the way to stop. Shows nothing when there are none. */
export function LookingOut() {
  const email = useAuthStore((s) => s.account?.email)
  const [people, setPeople] = useState<LookingOutFor[]>([])
  const [stopping, setStopping] = useState<LookingOutFor | null>(null)
  const [problem, setProblem] = useState(false)

  useEffect(() => {
    let current = true
    if (!email) return
    askServer((s) => s.lookingOutFor()).then(
      (found) => current && setPeople(found),
      () => undefined, // Offline. The page says so already.
    )
    return () => {
      current = false
    }
  }, [email])

  if (people.length === 0) return null
  const stop = async (person: LookingOutFor) => {
    setStopping(null)
    setProblem(false)
    try {
      await askServer((s) => s.stopAlerts(person.code))
      setPeople((now) => now.filter((p) => p.code !== person.code))
    } catch {
      setProblem(true)
    }
  }
  return (
    <Card className="mt-6 p-5">
      <SectionHeader
        icon={<ShieldCheck size={18} />}
        title="You look out for"
        subtitle="If they miss a check-in, you get an email."
      />
      <ul className="divide-y divide-alpine-50 dark:divide-slate-800">
        {people.map((p) => (
          <li key={p.code} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{p.traveller}</span>
              {p.destination ? `, ${p.destination}` : ''}, {formatShortDate(p.startDate)} to{' '}
              {formatShortDate(p.endDate)}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setStopping(p)}>
              Stop
            </Button>
          </li>
        ))}
      </ul>
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          That did not reach us. Please try again.
        </p>
      ) : null}
      {stopping ? (
        <ConfirmDialog
          title={`Stop looking out for ${stopping.traveller}?`}
          question="You get no more alerts. We tell them, so they can ask someone else."
          confirmLabel="Yes, stop"
          onConfirm={() => void stop(stopping)}
          onCancel={() => setStopping(null)}
        />
      ) : null}
    </Card>
  )
}
