/** Removes the given secrets, and anything shaped like an API key or bearer token, from text shown to the user. */
export function createRedactor(...secrets: string[]) {
  return (text: string) => {
    const scrubbed = secrets.reduce((value, secret) => secret ? value.split(secret).join('[REDACTED]') : value, text)
    return scrubbed.replace(/\bsk-[a-zA-Z0-9_-]{8,}/g, '[REDACTED]').replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, 'Bearer [REDACTED]')
  }
}
