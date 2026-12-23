import { createApi, type CallApi, type Schemas } from '../api/client'
import { apiBaseUrlFromEnv } from '../lib/apiBase'
import { connectAssistants, type AssistantKey, type AssistantsServer } from '../store/useAssistants'

const keyFromApi = (k: Schemas['KeyResponse']): AssistantKey => ({
  id: k.id,
  name: k.name,
  expiresAt: k.expiresAt,
  lastUsedAt: k.lastUsedAt ?? undefined,
})

export function apiAssistants(call: CallApi): AssistantsServer {
  return {
    list: async () =>
      (await call<Schemas['KeyResponse'][]>('GET', '/api/assistant-keys')).map(keyFromApi),
    make: async (name) => {
      const body: Schemas['MakeKeyRequest'] = { name }
      const made = await call<Schemas['NewKeyResponse']>('POST', '/api/assistant-keys', body)
      return { key: keyFromApi(made.key), secret: made.secret }
    },
    switchOff: (id) =>
      call('DELETE', '/api/assistant-keys/{key_id}', undefined, { params: { key_id: id } }),
  }
}

/** Called once from main.tsx. */
export function startAssistantsFromEnv(): void {
  const baseUrl = apiBaseUrlFromEnv()
  if (baseUrl !== null) connectAssistants(apiAssistants(createApi(baseUrl)))
}
