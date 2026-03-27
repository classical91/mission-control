import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const [, , mode = 'dev', host = '127.0.0.1', fallbackPort = '3000'] = process.argv

const normalizedMode = mode === 'start' ? 'start' : 'dev'
const port = String(process.env.PORT || fallbackPort)
const require = createRequire(import.meta.url)
const nextCli = require.resolve('next/dist/bin/next')

const child = spawn(process.execPath, [nextCli, normalizedMode, '--hostname', host, '--port', port], {
  stdio: 'inherit',
  shell: false,
  env: process.env,
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 0)
})

child.on('error', (error) => {
  console.error(`Failed to launch Next.js in ${normalizedMode} mode:`, error.message)
  process.exit(1)
})
