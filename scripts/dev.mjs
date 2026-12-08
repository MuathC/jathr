// Runs the API server and the Vite dev server together. Ctrl+C stops both.
import { spawn } from 'node:child_process'

const run = (script) => spawn('npm', ['run', script], { stdio: 'inherit', shell: process.platform === 'win32' })
const kids = [run('dev:api'), run('dev:web')]
const stop = () => { kids.forEach((k) => k.kill()); process.exit() }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
kids.forEach((k) => k.on('exit', stop))
