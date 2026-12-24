// Read-only scan for HTML sinks: every ${…} inside template literals that contain markup, plus direct
// innerHTML / outerHTML / insertAdjacentHTML / this.html assignments. Output: one TSV row per interpolation:
// file:line, context (attr / content / tag), escaped (escapeHTML at the sink), expression.
// Usage: node html-sink-scan.mjs [--unescaped] <dir|file> […]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { writeFileSync } from 'node:fs'
const repo = process.env.DCN_REPO || process.cwd() // paths in the output are shown relative to the website checkout
const args = process.argv.slice(2)
const onlyUnescaped = args.includes('--unescaped')
const outArg = args.find(arg => arg.startsWith('--out='))
const out = []
const log = line => outArg ? out.push(line) : console.log(line)
process.on('exit', () => { if (outArg) writeFileSync(outArg.slice(6), out.join('\n') + '\n') })
const targets = args.filter(arg => !arg.startsWith('--'))
// constant-ish expressions: no data in them (string literal branches, booleans, tag name getters, numbers, nested
// templates / maps whose own interpolations are listed separately)
const stripStrings = expr => expr.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''").replace(/`(?:\\.|[^`\\$]|\$(?!\{))*`/g, "''")
const isNoise = expr => {
  const s = stripStrings(expr).trim()
  if (!s) return true
  if (/^[^?]+\?\s*''\s*:\s*''$/.test(s)) return true // cond ? 'a' : 'b'
  if (/^[^?]+\?\s*''\s*:\s*[^?:]+\?\s*''\s*:\s*''$/.test(s)) return true // nested ternary of literals
  if (/^this\.(hTagName|linkTagName|cssSelector|tagName|namespace)$/.test(s)) return true
  if (/^(Number|parseInt|Math\.\w+)\(/.test(s) || /^-?\d+$/.test(s) || /^(i|index|order|count|counter)$/.test(s)) return true
  if (/`/.test(expr) && /\$\{/.test(expr)) return 'nested'
  return false
}
const skipDirs = new Set(['node_modules', '.git', 'dist', 'build', 'default-'])

const walk = (path, out = []) => {
  const stat = statSync(path)
  if (stat.isFile()) return out.concat(path)
  for (const name of readdirSync(path)) {
    if (skipDirs.has(name)) continue
    const child = join(path, name)
    const childStat = statSync(child)
    if (childStat.isDirectory()) walk(child, out)
    else if (/\.m?js$/.test(name) && !/\.min\.js$/.test(name) && !/^default-/.test(name) && childStat.size < 400000) out.push(child)
  }
  return out
}

// tokenizer: finds template literals (with nesting) and their top-level interpolations
const scanTemplates = src => {
  const templates = []
  let i = 0
  const readTemplate = start => { // src[start] === '`'
    const tpl = { start, quasis: [], exprs: [] }
    let j = start + 1
    let quasi = ''
    while (j < src.length) {
      const c = src[j]
      if (c === '\\') { quasi += src.slice(j, j + 2); j += 2; continue }
      if (c === '`') { tpl.quasis.push(quasi); tpl.end = j; templates.push(tpl); return j + 1 }
      if (c === '$' && src[j + 1] === '{') {
        tpl.quasis.push(quasi); quasi = ''
        const exprStart = j + 2
        j = readCode(exprStart, '}')
        tpl.exprs.push({ text: src.slice(exprStart, j), pos: exprStart })
        j++ // skip }
        continue
      }
      quasi += c; j++
    }
    return j
  }
  // reads JS code until the matching closer at depth 0; handles strings, comments, nested templates
  const readCode = (start, closer) => {
    let j = start
    let depth = 0
    while (j < src.length) {
      const c = src[j]
      if (c === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j); if (j < 0) return src.length; continue }
      if (c === '/' && src[j + 1] === '*') { j = src.indexOf('*/', j + 2) + 2; if (j < 2) return src.length; continue }
      if (c === '"' || c === "'") { j++; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++ } j++; continue }
      if (c === '`') { j = readTemplate(j); continue }
      if (c === '{' || c === '(' || c === '[') depth++
      if (c === '}' || c === ')' || c === ']') {
        if (depth === 0 && c === closer) return j
        depth--
      }
      j++
    }
    return j
  }
  readCode(0, null)
  return templates
}

const lineOf = (src, pos) => src.slice(0, pos).split('\n').length
const isMarkup = tpl => tpl.quasis.some(q => /<\/?[a-z][\w-]*[\s>/]/i.test(q)) || /html\s*\*\/\s*$/.test(tpl.before)
const isEscaped = expr => /^\s*(escapeHTML|this\.escapeHTML|Helpers\.escapeHTML|encodeURIComponent|JSON\.stringify\([^)]*\)\s*$)/.test(expr) && /^\s*(escapeHTML|this\.escapeHTML|Helpers\.escapeHTML)\(/.test(expr)

for (const target of targets) {
  for (const file of walk(target)) {
    const src = readFileSync(file, 'utf8')
    let templates
    try { templates = scanTemplates(src) } catch (error) { console.error('parse error', file, error.message); continue }
    for (const tpl of templates) {
      tpl.before = src.slice(Math.max(0, tpl.start - 60), tpl.start)
      if (!isMarkup(tpl)) continue
      if (/^\s*$/.test(tpl.quasis.join('')) ) continue
      tpl.exprs.forEach((expr, k) => {
        const prev = tpl.quasis[k]
        const context = /=\s*["']?$/.test(prev) ? 'attr' : /<[\w-]*$/.test(prev) || /\s$/.test(prev) && /<[a-z][^>]*$/i.test(prev) ? 'tag' : 'content'
        const escaped = isEscaped(expr.text)
        // nested markup templates are listed on their own
        const text = expr.text.replace(/\s+/g, ' ').trim()
        if (onlyUnescaped && escaped) return
        const noise = isNoise(expr.text)
        if (onlyUnescaped && noise) return
        log(`${file.replace(repo + '/', '')}:${lineOf(src, expr.pos)}\t${context}\t${escaped ? 'esc' : 'RAW'}\t${text.slice(0, 160)}`)
      })
    }
  }
}
