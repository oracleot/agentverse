/**
 * Strict, bounded JSON reading for learning reports. Hand-written because the platform
 * parsers silently accept what this contract rejects (duplicate members, lone
 * surrogate escapes, negative zero, fractional or exponent spellings) or lose precision.
 *
 * Accepted: RFC 8259 JSON whose numbers are plain decimal nonnegative safe integers.
 * Everything the report schema never uses (fractions, exponents, negatives) is a lexical
 * error here, so no integer "spelling" other than canonical decimal can reach a hash.
 */
import type { ErrorCode } from './errors.ts'

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

export const MAX_INPUT_BYTES = 262_144
export const MAX_DEPTH = 20
export const MAX_SAFE_INTEGER = Number.MAX_SAFE_INTEGER

export interface JsonFault {
  readonly code: ErrorCode
  /** UTF-16 offset into the decoded text where the fault was detected. Diagnostic only. */
  readonly offset: number
}

export type JsonResult = { readonly ok: true; readonly value: JsonValue } | { readonly ok: false; readonly fault: JsonFault }

class Fault extends Error {
  readonly code: ErrorCode
  readonly offset: number
  constructor(code: ErrorCode, offset: number) {
    super(code)
    this.code = code
    this.offset = offset
  }
}

const isDigit = (c: number) => c >= 0x30 && c <= 0x39

/**
 * Parse one complete JSON document from decoded text. Whitespace around the single
 * top-level value (space, tab, LF, CR) is allowed; anything else is trailing data.
 */
export function parseJsonText(text: string): JsonResult {
  let i = 0
  const n = text.length
  const fail = (code: ErrorCode, at = i): never => {
    throw new Fault(code, at)
  }
  const skip = () => {
    while (i < n) {
      const c = text.charCodeAt(i)
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) i++
      else break
    }
  }

  const hex4 = (): number => {
    if (i + 4 > n) return fail('json.syntax')
    let v = 0
    for (let k = 0; k < 4; k++) {
      const c = text.charCodeAt(i + k)
      let d: number
      if (c >= 0x30 && c <= 0x39) d = c - 0x30
      else if (c >= 0x41 && c <= 0x46) d = c - 0x41 + 10
      else if (c >= 0x61 && c <= 0x66) d = c - 0x61 + 10
      else return fail('json.syntax', i + k)
      v = v * 16 + d
    }
    i += 4
    return v
  }

  const string = (): string => {
    i++ // opening quote
    let out = ''
    let from = i
    for (;;) {
      if (i >= n) return fail('json.syntax')
      const c = text.charCodeAt(i)
      if (c === 0x22) {
        out += text.slice(from, i)
        i++
        return out
      }
      if (c < 0x20) return fail('json.syntax')
      if (c === 0x5c) {
        out += text.slice(from, i)
        i++
        if (i >= n) return fail('json.syntax')
        const e = text[i]
        i++
        switch (e) {
          case '"': out += '"'; break
          case '\\': out += '\\'; break
          case '/': out += '/'; break
          case 'b': out += '\b'; break
          case 'f': out += '\f'; break
          case 'n': out += '\n'; break
          case 'r': out += '\r'; break
          case 't': out += '\t'; break
          case 'u': {
            const at = i - 2
            const u = hex4()
            if (u >= 0xd800 && u <= 0xdbff) {
              // A high surrogate must be completed by an escaped low surrogate.
              if (text[i] === '\\' && text[i + 1] === 'u') {
                i += 2
                const low = hex4()
                if (low < 0xdc00 || low > 0xdfff) return fail('json.lone-surrogate', at)
                out += String.fromCharCode(u, low)
              } else return fail('json.lone-surrogate', at)
            } else if (u >= 0xdc00 && u <= 0xdfff) return fail('json.lone-surrogate', at)
            else out += String.fromCharCode(u)
            break
          }
          default:
            return fail('json.syntax', i - 1)
        }
        from = i
        continue
      }
      if (c >= 0xd800 && c <= 0xdfff) {
        // Raw surrogate code units: only a well-formed high+low pair is text.
        const next = text.charCodeAt(i + 1)
        if (c <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
          i += 2
          continue
        }
        return fail('json.lone-surrogate')
      }
      i++
    }
  }

  const number = (): number => {
    const start = i
    const negative = text.charCodeAt(i) === 0x2d
    if (negative) i++
    if (i >= n || !isDigit(text.charCodeAt(i))) return fail('json.syntax', start)
    const digitsFrom = i
    if (text.charCodeAt(i) === 0x30) {
      i++
      if (i < n && isDigit(text.charCodeAt(i))) return fail('json.syntax', i) // leading zero
    } else {
      while (i < n && isDigit(text.charCodeAt(i))) i++
    }
    const digitsTo = i
    let fractionOrExponent = false
    if (text.charCodeAt(i) === 0x2e) {
      i++
      if (i >= n || !isDigit(text.charCodeAt(i))) return fail('json.syntax', i)
      while (i < n && isDigit(text.charCodeAt(i))) i++
      fractionOrExponent = true
    }
    const e = text.charCodeAt(i)
    if (e === 0x65 || e === 0x45) {
      i++
      const s = text.charCodeAt(i)
      if (s === 0x2b || s === 0x2d) i++
      if (i >= n || !isDigit(text.charCodeAt(i))) return fail('json.syntax', i)
      while (i < n && isDigit(text.charCodeAt(i))) i++
      fractionOrExponent = true
    }
    // Precedence: not-integer, negative zero, negative, too large.
    if (fractionOrExponent) return fail('json.number-not-integer', start)
    const digits = text.slice(digitsFrom, digitsTo)
    if (negative) return fail(digits === '0' ? 'json.negative-zero' : 'json.number-negative', start)
    if (digits.length > 16 || Number(digits) > MAX_SAFE_INTEGER) return fail('json.number-too-large', start)
    return Number(digits)
  }

  const literal = (word: string, value: JsonValue): JsonValue => {
    if (text.startsWith(word, i)) {
      i += word.length
      return value
    }
    return fail('json.syntax')
  }

  const value = (depth: number): JsonValue => {
    if (i >= n) return fail('json.syntax')
    const c = text.charCodeAt(i)
    switch (c) {
      case 0x7b: { // {
        if (depth + 1 > MAX_DEPTH) return fail('json.depth')
        i++
        const obj: { [key: string]: JsonValue } = {}
        const seen = new Set<string>()
        skip()
        if (text.charCodeAt(i) === 0x7d) {
          i++
          return obj
        }
        for (;;) {
          skip()
          if (text.charCodeAt(i) !== 0x22) return fail('json.syntax')
          const at = i
          const key = string()
          if (seen.has(key)) return fail('json.duplicate-member', at)
          seen.add(key)
          skip()
          if (text.charCodeAt(i) !== 0x3a) return fail('json.syntax')
          i++
          skip()
          const v = value(depth + 1)
          // defineProperty keeps "__proto__" an ordinary own member.
          Object.defineProperty(obj, key, { value: v, enumerable: true, writable: true, configurable: true })
          skip()
          const d = text.charCodeAt(i)
          if (d === 0x2c) {
            i++
            continue
          }
          if (d === 0x7d) {
            i++
            return obj
          }
          return fail('json.syntax')
        }
      }
      case 0x5b: { // [
        if (depth + 1 > MAX_DEPTH) return fail('json.depth')
        i++
        const arr: JsonValue[] = []
        skip()
        if (text.charCodeAt(i) === 0x5d) {
          i++
          return arr
        }
        for (;;) {
          skip()
          arr.push(value(depth + 1))
          skip()
          const d = text.charCodeAt(i)
          if (d === 0x2c) {
            i++
            continue
          }
          if (d === 0x5d) {
            i++
            return arr
          }
          return fail('json.syntax')
        }
      }
      case 0x22:
        return string()
      case 0x74:
        return literal('true', true)
      case 0x66:
        return literal('false', false)
      case 0x6e:
        return literal('null', null)
      default:
        if (c === 0x2d || isDigit(c)) return number()
        return fail('json.syntax')
    }
  }

  try {
    skip()
    const v = value(0)
    skip()
    if (i < n) return { ok: false, fault: { code: 'json.trailing-data', offset: i } }
    return { ok: true, value: v }
  } catch (error) {
    if (error instanceof Fault) return { ok: false, fault: { code: error.code, offset: error.offset } }
    throw error
  }
}

/**
 * Parse a document from bytes. Order of rejection: size (before anything is decoded),
 * byte order mark, UTF-8 validity, then the strict JSON grammar.
 *
 * A UTF-8 BOM is rejected rather than stripped: stripping would make two different byte
 * strings the same document, and the contract says never to repair input silently.
 */
export function parseJsonBytes(bytes: Uint8Array): JsonResult {
  if (bytes.length > MAX_INPUT_BYTES) return { ok: false, fault: { code: 'input.too-large', offset: 0 } }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { ok: false, fault: { code: 'input.bom', offset: 0 } }
  }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    return { ok: false, fault: { code: 'input.invalid-utf8', offset: 0 } }
  }
  return parseJsonText(text)
}
