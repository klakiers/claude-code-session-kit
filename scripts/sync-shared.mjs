// Copies the code both plugins share from status-bar to session-label.
// `--check` changes nothing and fails when the copies differ (CI runs it).
import { readFileSync, writeFileSync } from 'node:fs'

const [source, copy] = ['status-bar', 'session-label'].map(
  plugin => new URL(`../plugins/${plugin}/hooks/project.ts`, import.meta.url),
)
const text = readFileSync(source, 'utf8')

if (!process.argv.includes('--check')) {
  writeFileSync(copy, text)
} else if (readFileSync(copy, 'utf8') !== text) {
  console.error('project.ts differs between the plugins: run `node scripts/sync-shared.mjs`.')
  process.exit(1)
}
