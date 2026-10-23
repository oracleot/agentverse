// Creates, lists and revokes access codes for a hosted AgentVerse, in the Redis store the Vercel project uses.
// Run through npm so .env.local (from `vercel env pull`) provides the Redis credentials:
//   npm run access -- create "Ada Lovelace" [--days 30] [--missions 20] [--env production]
//   npm run access -- list [--env production]
//   npm run access -- revoke <id or label> [--env production]
// --env picks which deployment's codes: production (default), preview or local.
import { createStore } from '../server/store.ts'
import { createCode, defaultMissionsPerDay, listCodes, revokeCode } from '../server/access.ts'

const usage = `Usage:
  npm run access -- create "<name>" [--days N] [--missions N] [--env production|preview|local]
  npm run access -- list [--env production|preview|local]
  npm run access -- revoke <id or name> [--env production|preview|local]`

function parse(argv) {
  const options = { env: 'production' }
  const rest = []
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]
    if (arg.startsWith('--')) options[arg.slice(2)] = argv[++index]
    else rest.push(arg)
  }
  return { command: rest[0], target: rest[1], options }
}

const whole = (value, name, max) => {
  if (value === undefined) return undefined
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1 || number > max) throw new Error(`--${name} must be a whole number from 1 to ${max}.`)
  return number
}

async function main() {
  const { command, target, options } = parse(process.argv.slice(2))
  if (!['production', 'preview', 'local'].includes(options.env)) throw new Error('--env must be production, preview or local.')
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) throw new Error('KV_REST_API_URL and KV_REST_API_TOKEN are not set. Run `npx vercel env pull .env.local` first.')
  const store = createStore({ ...process.env, VERCEL_ENV: options.env === 'local' ? '' : options.env })
  if (command === 'create' && target?.trim()) {
    const { code, record } = await createCode(store, { label: target.trim().slice(0, 80), days: whole(options.days, 'days', 3650), missionsPerDay: whole(options.missions, 'missions', 1000) ?? defaultMissionsPerDay })
    console.log(`Access code for ${record.label} (${options.env}, id ${record.id}):\n\n  ${code}\n`)
    console.log(`${record.missionsPerDay} missions a day${record.expires ? `, expires ${new Date(record.expires).toISOString().slice(0, 10)}` : ', no expiry'}.`)
    console.log('It is shown only now; AgentVerse keeps only a hash. Send it to them privately.')
  } else if (command === 'list') {
    const codes = await listCodes(store)
    if (!codes.length) { console.log(`No access codes for ${options.env}.`); return }
    console.table(codes.map(code => ({ id: code.id, name: code.label, created: code.created.slice(0, 10), expires: code.expires ? new Date(code.expires).toISOString().slice(0, 10) : '—', 'missions/day': code.missionsPerDay, status: code.revoked ? 'revoked' : code.expires && code.expires < Date.now() ? 'expired' : 'active' })))
  } else if (command === 'revoke' && target) {
    const record = await revokeCode(store, target)
    console.log(`Revoked ${record.label}'s code (${record.id}) for ${options.env}. Their sessions lose Live access on their next request.`)
  } else {
    console.log(usage)
    process.exitCode = 1
  }
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1 })
