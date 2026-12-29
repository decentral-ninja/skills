// Token count of the skills: a rough estimate (characters / 4), the same for before and after, so changes can be compared.
// Prints Markdown: per skill with a card (whole SKILL.md vs card), the fast path a newcomer reads before acting (AGENTS.md +
// the onboarding skills: whole files vs cards, a file without a card counts whole), the sum of all descriptions, and the repo.
// Usage: node scripts/token-count.mjs   No dependencies.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ROOT, skills, card, description } from './skills-lint.mjs'

// what a newcomer reads before acting (AGENTS.md → "Why are you here?", the DCN interface path)
export const FAST_PATH = ['AGENTS.md', 'dcn-platform-runtime/SKILL.md', 'dcn-workflow-agent-room/SKILL.md', 'dcn-playwright/SKILL.md']

export const tokens = text => Math.round(text.length / 4)
// AGENTS.md has no frontmatter: its card is the "## Card" section too, once it has one
const read = file => readFileSync(join(ROOT, file), 'utf8')
const cardOrWhole = text => card(text) || text

const mdFiles = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  if (entry.name === 'node_modules' || entry.name.startsWith('.')) return []
  const path = join(dir, entry.name)
  return entry.isDirectory() ? mdFiles(path) : entry.name.endsWith('.md') ? [path] : []
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = []
  for (const name of skills()) {
    const text = read(`${name}/SKILL.md`)
    const c = card(text)
    if (c) rows.push(`| \`${name}\` | ${tokens(text)} | ${tokens(c)} | ${Math.round(100 * c.length / text.length)}% |`)
  }
  const whole = FAST_PATH.map(file => tokens(read(file))).reduce((a, b) => a + b, 0)
  const cards = FAST_PATH.map(file => tokens(cardOrWhole(read(file)))).reduce((a, b) => a + b, 0)
  const descriptions = skills().map(name => tokens(description(read(`${name}/SKILL.md`)))).reduce((a, b) => a + b, 0)
  const repo = mdFiles(ROOT).map(file => statSync(file).size).reduce((a, b) => a + b, 0)
  console.log([
    '| Skill with a card | SKILL.md tokens | Card tokens | Card / whole |',
    '|---|---:|---:|---:|',
    ...rows,
    '',
    '| Measure | Tokens |',
    '|---|---:|',
    `| Fast path, whole files (${FAST_PATH.join(', ')}) | ${whole} |`,
    `| Fast path, cards (a file without a card counts whole) | ${cards} |`,
    `| All ${skills().length} descriptions (loaded each session by many harnesses) | ${descriptions} |`,
    `| All Markdown in the repo (bytes / 4) | ${Math.round(repo / 4)} |`,
    '',
    'Estimate: characters / 4. Compare runs with each other, not with a model\'s own count.'
  ].join('\n'))
}
