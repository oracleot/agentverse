import { createHash, randomBytes } from 'node:crypto'
import type { Store } from './store.ts'

/**
 * Access codes let only invited people use a hosted runtime. Each person gets their own code, which can be
 * revoked; the store keeps only its SHA-256 hash (a code carries 80 random bits, so the hash cannot be reversed).
 * `missionsPerDay` caps the missions started with a code per UTC day.
 */
export type AccessCode = { id: string; label: string; created: string; expires?: number; revoked?: boolean; missionsPerDay: number }

export const defaultMissionsPerDay = 20
/** Wrong codes allowed from one address before it must wait. */
export const accessAttempts = { limit: 10, seconds: 900 }

/** Crockford base32: no I, L, O or U, so codes read aloud and typed by hand stay unambiguous. */
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const forever = 10 * 365 * 86_400
const recordKey = (hash: string) => `access:code:${hash}`
const indexKey = 'access:index'
type IndexEntry = { id: string; hash: string }

/** The 16 characters of a code as typed: case, spaces, dashes and the AV- prefix do not matter, and O, I and L read as 0, 1 and 1. */
export function normalizeCode(code: string) {
  const plain = code.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  const body = plain.length === 18 && plain.startsWith('AV') ? plain.slice(2) : plain
  return /^[0-9A-HJKMNP-TV-Z]{16}$/.test(body) ? body : null
}

export const hashCode = (normalized: string) => createHash('sha256').update(normalized).digest('hex')

/** The code's record when it can be used now: not revoked and not expired. */
export async function usableCode(store: Store, hash: string) {
  const record = await store.get<AccessCode>(recordKey(hash))
  return record && !record.revoked && (!record.expires || record.expires > Date.now()) ? record : undefined
}

/** Checks a code as typed; returns its hash and record when it can be used. */
export async function checkCode(store: Store, code: unknown) {
  const normalized = typeof code === 'string' ? normalizeCode(code) : null
  if (!normalized) return undefined
  const hash = hashCode(normalized)
  const record = await usableCode(store, hash)
  return record ? { hash, record } : undefined
}

/** Creates a code for `label`. The code itself is returned only here; afterwards only its hash exists. */
export async function createCode(store: Store, { label, days, missionsPerDay = defaultMissionsPerDay }: { label: string; days?: number; missionsPerDay?: number }) {
  const bytes = randomBytes(16)
  const body = [...bytes].map(byte => alphabet[byte & 31]).join('')
  const code = `AV-${body.match(/.{4}/g)!.join('-')}`
  const hash = hashCode(body)
  const record: AccessCode = { id: `c_${randomBytes(3).toString('hex')}`, label, created: new Date().toISOString(), missionsPerDay, ...(days ? { expires: Date.now() + days * 86_400_000 } : {}) }
  await store.set(recordKey(hash), record, forever)
  const index = await store.get<IndexEntry[]>(indexKey) ?? []
  await store.set(indexKey, [...index, { id: record.id, hash }], forever)
  return { code, record }
}

export async function listCodes(store: Store) {
  const index = await store.get<IndexEntry[]>(indexKey) ?? []
  const records = await Promise.all(index.map(entry => store.get<AccessCode>(recordKey(entry.hash))))
  return records.filter((record): record is AccessCode => Boolean(record))
}

/** Revokes a code by its id (or its label, when only one code has it). Sessions using it lose access on their next request. */
export async function revokeCode(store: Store, idOrLabel: string) {
  const index = await store.get<IndexEntry[]>(indexKey) ?? []
  const records = await Promise.all(index.map(async entry => ({ ...entry, record: await store.get<AccessCode>(recordKey(entry.hash)) })))
  const byId = records.filter(entry => entry.id === idOrLabel)
  const matches = byId.length ? byId : records.filter(entry => entry.record?.label === idOrLabel)
  if (matches.length !== 1 || !matches[0].record) throw new Error(matches.length > 1 ? `More than one code is labelled "${idOrLabel}"; revoke it by id.` : `No code has the id or label "${idOrLabel}".`)
  const { hash, record } = matches[0]
  await store.set(recordKey(hash), { ...record, revoked: true }, forever)
  return { ...record, revoked: true }
}
