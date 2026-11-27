// Starts the local speech server. The Python interpreter comes from HUTLINE_PY, or speech/python.path, or plain `python`.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pathFile = join(here, 'python.path')
const py = process.env.HUTLINE_PY || (existsSync(pathFile) ? readFileSync(pathFile, 'utf8').trim() : 'python')
console.log(`HUTline speech server -> http://127.0.0.1:8765  (python: ${py})`)
const child = spawn(py, [join(here, 'server.py')], { stdio: 'inherit' })
child.on('exit', (code) => process.exit(code ?? 0))
