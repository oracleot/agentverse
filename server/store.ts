import { Redis } from '@upstash/redis'

/**
 * Small JSON records with an expiry, shared by every server instance: sessions now, access codes and
 * run records later. Vercel uses Upstash Redis; the local runtime and the tests keep them in memory.
 */
export type Store = {
  get<T>(key: string): Promise<T | undefined>
  /** Saves a record for `seconds`, replacing any earlier one. */
  set(key: string, value: unknown, seconds: number): Promise<void>
  delete(key: string): Promise<void>
  /** Live records, where counting is cheap (memory only); lets the local runtime cap its sessions. */
  size?: () => number
}

/** Keeps records in this process. Values are copied in and out, as Redis would, so a change counts only once saved. */
export function memoryStore(): Store {
  const records = new Map<string, { value: unknown; expires: number }>()
  const live = (key: string) => {
    const record = records.get(key)
    if (record && record.expires <= Date.now()) records.delete(key)
    return records.get(key)
  }
  return {
    async get<T>(key: string) { const record = live(key); return record ? structuredClone(record.value) as T : undefined },
    async set(key, value, seconds) { records.set(key, { value: structuredClone(value), expires: Date.now() + seconds * 1000 }) },
    async delete(key) { records.delete(key) },
    size: () => { for (const key of records.keys()) live(key); return records.size },
  }
}

/** Keeps records in Upstash Redis over its REST API, which suits short-lived functions. Every key starts with `prefix`. */
export function redisStore({ url, token, prefix }: { url: string; token: string; prefix: string }): Store {
  const redis = new Redis({ url, token })
  return {
    async get<T>(key: string) { return (await redis.get<T>(prefix + key)) ?? undefined },
    async set(key, value, seconds) { await redis.set(prefix + key, value, { ex: Math.max(1, Math.ceil(seconds)) }) },
    async delete(key) { await redis.del(prefix + key) },
  }
}

/**
 * Redis when the Vercel integration's variables are set (on Vercel, or locally after `vercel env pull`), otherwise memory.
 * Keys are prefixed with the environment, so production, previews and local development never share sessions or codes.
 */
export function createStore(environment: Record<string, string | undefined>): Store {
  const url = environment.KV_REST_API_URL?.trim()
  const token = environment.KV_REST_API_TOKEN?.trim()
  if (!url || !token) return memoryStore()
  return redisStore({ url, token, prefix: `agentverse:${environment.VERCEL_ENV || 'local'}:` })
}
