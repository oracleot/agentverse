import { spawn } from 'node:child_process'

const children = [
  spawn(process.execPath, ['--env-file-if-exists=.env', '--env-file-if-exists=.env.local', 'server/index.ts'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { stdio: 'inherit' }),
]
let stopping = false
const stop = code => {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill('SIGTERM')
  process.exitCode = code
}
for (const child of children) {
  child.once('error', error => { console.error(error.message); stop(1) })
  child.once('exit', code => stop(code || 0))
}
process.once('SIGINT', () => stop(0))
process.once('SIGTERM', () => stop(0))
