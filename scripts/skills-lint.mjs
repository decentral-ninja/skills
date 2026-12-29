// Skills lint: the card rules (AGENTS.md section 4b → Card first) checked for every SKILL.md.
//   - a skill with a card: description (frontmatter) max 300 characters (many harnesses load every skill's description into
//     each session); `## Card` is its first `##` section, max 40 lines, no jargon (GLOSSARY.md → Plain words),
//     every path it names exists (relative to the skill folder or the repo root);
//   - with --all: every skill must have a card and a short description (for after the rollout).
// Usage: node scripts/skills-lint.mjs [--all]   Exit 1 on any error. No dependencies.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const MAX_DESCRIPTION = 300
export const MAX_CARD_LINES = 40
// keep in sync with GLOSSARY.md → Plain words (the test checks each word is listed there)
export const JARGON = ['green', 'red', 'LGTM', 'flaky', 'WIP']

/** @return {string[]} skill folder names */
export const skills = (root = ROOT) => readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(root, entry.name, 'SKILL.md')))
  .map(entry => entry.name)
  .sort()

/** @param {string} text SKILL.md @return {string} the frontmatter description, '' if none */
export const description = text => /^---\n[\s\S]*?^description:\s*(.*)$[\s\S]*?^---$/m.exec(text)?.[1].trim() || ''

/** @param {string} text SKILL.md @return {string|null} the card section (heading included), null if the skill has none */
export const card = text => {
  const match = /^## Card$[\s\S]*?(?=^## |(?![\s\S]))/m.exec(text)
  return match ? match[0].trimEnd() : null
}

/** @param {string} text SKILL.md @return {string|null} the first `##` heading's text */
export const firstSection = text => /^## (.*)$/m.exec(text)?.[1].trim() || null

/** @param {string} cardText @return {string[]} jargon words found (whole words, case-insensitive) */
export const jargon = cardText => JARGON.filter(word => new RegExp(`\\b${word}\\b`, 'i').test(cardText))

/**
 * Paths named in code spans of the card: tokens with a `/` or a file extension, without placeholders (`<`) or URLs.
 * @param {string} cardText
 * @return {string[]}
 */
export const paths = cardText => [...cardText.matchAll(/`([^`\s]+)`/g)]
  .map(match => match[1].replace(/[),.:;]+$/, ''))
  .filter(token => !token.includes('<') && !token.includes('://') && !token.startsWith('~') && !token.startsWith('@'))
  .filter(token => /^[\w.-]+(\/[\w.-]+)+$/.test(token) || /^[\w-]+\.(mjs|js|sh|md|json|service)$/.test(token))

/**
 * @param {string} name skill folder
 * @param {{ all?: boolean, root?: string }} [options]
 * @return {string[]} errors, each "<skill>: <problem>"
 */
export const lintSkill = (name, { all = false, root = ROOT } = {}) => {
  const errors = []
  const text = readFileSync(join(root, name, 'SKILL.md'), 'utf8')
  const c = card(text)
  if (!c && !all) return errors // not rolled out yet: only --all checks it
  const desc = description(text)
  if (!desc) errors.push(`${name}: no description in the frontmatter`)
  else if (desc.length > MAX_DESCRIPTION) errors.push(`${name}: description ${desc.length} characters, max ${MAX_DESCRIPTION}`)
  if (!c) {
    errors.push(`${name}: no "## Card"`)
    return errors
  }
  if (firstSection(text) !== 'Card') errors.push(`${name}: "## Card" is not the first section`)
  const lines = c.split('\n').length
  if (lines > MAX_CARD_LINES) errors.push(`${name}: card ${lines} lines, max ${MAX_CARD_LINES}`)
  for (const word of jargon(c)) errors.push(`${name}: jargon "${word}" in the card (GLOSSARY.md → Plain words)`)
  for (const path of paths(c)) {
    if (!existsSync(join(root, name, path)) && !existsSync(join(root, path))) errors.push(`${name}: card names "${path}", not found`)
  }
  return errors
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = process.argv.includes('--all')
  const names = skills()
  const errors = names.flatMap(name => lintSkill(name, { all }))
  const withCard = names.filter(name => card(readFileSync(join(ROOT, name, 'SKILL.md'), 'utf8')))
  console.log(`${names.length} skills, ${withCard.length} with a card: ${withCard.join(', ') || 'none'}`)
  for (const error of errors) console.log(`FAIL ${error}`)
  console.log(`${errors.length} errors`)
  process.exit(errors.length ? 1 : 0)
}
