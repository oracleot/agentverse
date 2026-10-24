/**
 * Canonical bytes and content fingerprint for validated learning reports.
 *
 * Version `agentverse.canonical-json/1`:
 * - objects: members sorted by key in UTF-16 code-unit order (every report key is fixed
 *   ASCII, so this equals code-point order, and Python's `sort_keys=True`);
 * - arrays: original order; no whitespace anywhere;
 * - strings: original code points, never normalized; only `"` `\` and U+0000-U+001F are
 *   escaped (`\" \\ \b \f \n \r \t`, others as lowercase `\u00xx`); `/`, U+007F and all
 *   non-ASCII are written as themselves; output is UTF-8;
 * - numbers: nonnegative safe integers in plain decimal; booleans and null as JSON.
 * Equal to Python `json.dumps(v, sort_keys=True, ensure_ascii=False, separators=(',', ':'))`
 * `.encode('utf-8')` on every validated report. Cost strings, diagnoses and Unicode text
 * are bytes of identity, not "equivalent" forms. A fingerprint is a content identity,
 * never authentication.
 *
 * Hashing goes through the {@link Sha256} interface. The default is Web Crypto
 * (`globalThis.crypto.subtle`), which exists in Node and in browsers, so `shared/` can
 * be imported from both; callers can inject another implementation.
 */
import type { JsonValue } from './json.ts'

export const CANONICALIZATION_VERSION = 'agentverse.canonical-json/1'

const escapes: Record<number, string> = { 0x22: '\\"', 0x5c: '\\\\', 0x08: '\\b', 0x0c: '\\f', 0x0a: '\\n', 0x0d: '\\r', 0x09: '\\t' }

function quote(s: string): string {
  let out = '"'
  let from = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdfff) {
      const next = s.charCodeAt(i + 1)
      if (c <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
        i++
        continue
      }
      throw new Error('cannot canonicalize an unpaired surrogate')
    }
    if (c < 0x20 || c === 0x22 || c === 0x5c) {
      out += s.slice(from, i) + (escapes[c] ?? '\\u' + c.toString(16).padStart(4, '0'))
      from = i + 1
    }
  }
  return out + s.slice(from) + '"'
}

/** Canonical JSON text of a value that came from the strict parser (or is shaped like one). */
export function canonicalJson(value: JsonValue): string {
  if (value === null) return 'null'
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false'
    case 'number':
      if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0)) {
        throw new Error('canonical JSON carries only nonnegative safe integers')
      }
      return String(value)
    case 'string':
      return quote(value)
    default:
      if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
      return '{' + Object.keys(value).sort().map((k) => quote(k) + ':' + canonicalJson(value[k])).join(',') + '}'
  }
}

const encoder = new TextEncoder()

export function canonicalBytes(value: JsonValue): Uint8Array {
  return encoder.encode(canonicalJson(value))
}

/** SHA-256 over bytes. Injectable so hashing stays swappable behind one function type. */
export type Sha256 = (bytes: Uint8Array) => Promise<Uint8Array>

export const webCryptoSha256: Sha256 = async (bytes) => new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes as BufferSource))

export function toHex(bytes: Uint8Array): string {
  let out = ''
  for (const b of bytes) out += b.toString(16).padStart(2, '0')
  return out
}

export interface Fingerprint {
  /** Always reported together with the hash; a different version is a different identity space. */
  readonly canonicalization: typeof CANONICALIZATION_VERSION
  readonly sha256: string
  readonly canonicalBytes: number
}

export async function fingerprintBytes(bytes: Uint8Array, sha256: Sha256 = webCryptoSha256): Promise<Fingerprint> {
  return { canonicalization: CANONICALIZATION_VERSION, sha256: toHex(await sha256(bytes)), canonicalBytes: bytes.length }
}

export function fingerprint(value: JsonValue, sha256: Sha256 = webCryptoSha256): Promise<Fingerprint> {
  return fingerprintBytes(canonicalBytes(value), sha256)
}
