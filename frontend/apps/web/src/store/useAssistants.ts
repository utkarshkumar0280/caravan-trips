import { create } from 'zustand'
import { useAuthStore } from './useAuthStore'

/**
 * Your keys for assistants like Claude and Cursor (ADR-0014). Nothing here is kept on
 * this device. The key itself is shown once, by the page that made it.
 */
export interface AssistantKey {
  id: string
  name: string
  expiresAt: string
  lastUsedAt?: string
}

export interface AssistantsServer {
  list(): Promise<AssistantKey[]>
  make(name: string): Promise<{ key: AssistantKey; secret: string }>
  switchOff(id: string): Promise<void>
}

interface AssistantsState {
  /** False without a server behind the app: then there is nothing an assistant could read. */
  possible: boolean
  /** null until the server has answered. */
  keys: AssistantKey[] | null
  /** In words for the person. */
  problem: string | null
}

const START: AssistantsState = { possible: false, keys: null, problem: null }
export const useAssistants = create<AssistantsState>()(() => START)

let server: AssistantsServer | null = null

/** Do something, and say what went wrong when it does. */
async function trying<T>(work: (from: AssistantsServer) => Promise<T>): Promise<T | null> {
  if (!server) return null
  useAssistants.setState({ problem: null })
  try {
    return await work(server)
  } catch (error) {
    const said = error instanceof TypeError ? null : (error as Error).message
    useAssistants.setState({ problem: said ?? 'No answer came. Your signal may be gone.' })
    return null
  }
}

export async function loadKeys(): Promise<void> {
  const keys = await trying((from) => from.list())
  if (keys) useAssistants.setState({ keys })
}

/** Gives the secret back, for the page to show. It can't be asked for again. */
export async function makeKey(name: string): Promise<string | null> {
  const made = await trying((from) => from.make(name))
  if (!made) return null
  useAssistants.setState((s) => ({ keys: [...(s.keys ?? []), made.key] }))
  return made.secret
}

export async function switchOffKey(id: string): Promise<void> {
  const done = await trying((from) => from.switchOff(id).then(() => true))
  if (done) useAssistants.setState((s) => ({ keys: (s.keys ?? []).filter((k) => k.id !== id) }))
}

/** Returns "disconnect". */
export function connectAssistants(next: AssistantsServer): () => void {
  server = next
  useAssistants.setState({ ...START, possible: true })
  const stopAuth = useAuthStore.subscribe((now, before) => {
    if (now.account?.email !== before.account?.email)
      useAssistants.setState({ keys: null, problem: null })
  })
  return () => {
    stopAuth()
    server = null
    useAssistants.setState(START)
  }
}
