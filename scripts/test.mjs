// Roda os testes de tests/*.test.ts: junta cada um com o esbuild (que o Vite ja traz) e usa o test runner do Node.
import { build } from 'esbuild'
import { readdirSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const out = 'node_modules/.cache/tests'
rmSync(out, { recursive: true, force: true })
const files = readdirSync('tests').filter((f) => f.endsWith('.test.ts'))
await build({
  entryPoints: files.map((f) => `tests/${f}`),
  outdir: out,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  logLevel: 'warning',
})
const run = spawnSync(process.execPath, ['--test', ...files.map((f) => `${out}/${f.replace(/\.ts$/, '.mjs')}`)], {
  stdio: 'inherit',
})
process.exit(run.status ?? 1)
