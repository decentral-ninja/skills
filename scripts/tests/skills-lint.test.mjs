// skills-lint.mjs: the repo passes, each rule catches its case, the jargon list matches GLOSSARY.md → Plain words.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ROOT, JARGON, skills, lintSkill, card, paths } from '../skills-lint.mjs'

const fixture = (skill, extra = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'skills-lint-'))
  mkdirSync(join(root, 'x', 'scripts'), { recursive: true })
  writeFileSync(join(root, 'x', 'scripts', 'run.mjs'), '')
  for (const [file, text] of Object.entries(extra)) writeFileSync(join(root, file), text)
  writeFileSync(join(root, 'x', 'SKILL.md'), skill)
  return root
}
const skill = ({ desc = 'Does x. Use when y.', body = '## Card\n\n**Run:** `scripts/run.mjs`.\n\n## Details\n\ntext' } = {}) => `---\nname: x\ndescription: ${desc}\n---\n\n# X\n\n${body}\n`

test('the repo passes the lint', () => {
  const errors = skills().flatMap(name => lintSkill(name))
  assert.deepEqual(errors, [])
})

test('a good card passes', () => {
  assert.deepEqual(lintSkill('x', { root: fixture(skill()) }), [])
})

test('each rule catches its case', () => {
  const lint = s => lintSkill('x', { root: fixture(s) })
  assert.match(lint(skill({ desc: 'd'.repeat(301) }))[0], /description 301 characters/)
  assert.match(lint(skill({ body: '## Intro\n\ntext\n\n## Card\n\nok' }))[0], /not the first section/)
  assert.match(lint(skill({ body: `## Card\n${'line\n'.repeat(45)}` }))[0], /card \d+ lines, max 40/)
  assert.match(lint(skill({ body: '## Card\n\nThe test is green.' }))[0], /jargon "green"/)
  assert.match(lint(skill({ body: '## Card\n\nRun `scripts/missing.mjs`.' }))[0], /names "scripts\/missing.mjs", not found/)
})

test('--all wants a card in every skill; without it a skill with no card is skipped', () => {
  const root = fixture(skill({ body: '## Intro\n\ntext' }))
  assert.deepEqual(lintSkill('x', { root }), [])
  assert.match(lintSkill('x', { root, all: true })[0], /no "## Card"/)
})

test('paths: placeholders, URLs, events and plain words are no paths', () => {
  assert.deepEqual(paths('`scripts/a.mjs` `check.sh` `<dir>/x` `https://a.b/c` `chat-add` `{ room }` `~/x/y`'), ['scripts/a.mjs', 'check.sh'])
})

test('card ends at the next ## section', () => {
  assert.equal(card('# T\n\n## Card\n\na\n\n## Details\n\nb'), '## Card\n\na')
})

test('every jargon word is listed in GLOSSARY.md → Plain words', () => {
  const glossary = readFileSync(join(ROOT, 'GLOSSARY.md'), 'utf8')
  const section = glossary.slice(glossary.indexOf('## Plain words'))
  for (const word of JARGON) assert.match(section, new RegExp(`\\b${word}\\b`), word)
})
