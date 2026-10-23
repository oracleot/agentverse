import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/** Encrypts API keys before they are saved with a session, so the store never holds them in plain text. */
export type Sealer = { seal: (text: string) => string; open: (sealed: string) => string | undefined }

/**
 * AES-256-GCM with a key derived from `secret`. Without a secret, a random one is used: fine for the local
 * runtime, whose sessions end with it, but sealed keys then cannot be opened by another process.
 * `open` returns undefined for anything it cannot decrypt, such as a key sealed under an older secret.
 */
export function createSealer(secret?: string): Sealer {
  const key = secret ? createHash('sha256').update(secret).digest() : randomBytes(32)
  return {
    seal(text) {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key, iv)
      const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
      return [iv, cipher.getAuthTag(), data].map(part => part.toString('base64url')).join('.')
    },
    open(sealed) {
      const [iv, tag, data] = sealed.split('.').map(part => Buffer.from(part, 'base64url'))
      if (!iv || !tag || !data || iv.length !== 12 || tag.length !== 16) return undefined
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, iv)
        decipher.setAuthTag(tag)
        return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
      } catch { return undefined }
    },
  }
}
