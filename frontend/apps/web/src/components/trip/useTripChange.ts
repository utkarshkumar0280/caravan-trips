import { useState } from 'react'
import type { TripsServer } from '../../sync/tripsServer'
import { changeTrip, type SavedTrip } from '../../store/useTripsStore'

/** Ask the server for one change at a time, and keep what went wrong so the page can say it. */
export function useTripChange() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const change = async (
    work: (server: TripsServer) => Promise<SavedTrip>,
  ): Promise<SavedTrip | null> => {
    setBusy(true)
    setProblem(null)
    const result = await changeTrip(work)
    setBusy(false)
    if (result.ok) return result.trip
    setProblem(result.problem)
    return null
  }
  return { change, busy, problem }
}
