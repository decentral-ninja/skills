// Read-only scan: selectors built from runtime values (template literals, concatenation) in querySelector(All) /
// matches / closest, without CSS.escape. Prints file:line and the trimmed line.
// Usage: node css-escape-scan.mjs <dir> [<dir> …]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const skipDirs = new Set(['node_modules', '.git', 'dist', 'build'])
// the call's argument starts with a template literal containing ${…}, or a string / identifier concatenated with +
const selectorCall = /\b(querySelector|querySelectorAll|matches|closest)\s*\(\s*(`[^`]*\$\{|['"][^'"]*['"]\s*\+|[\w$.]+\s*\+)/
const dynamic = /./
// this.cssSelector is the element's own tag name (constant per class)
const boilerplate = /cssSelector\}\s*>\s*style\[_css\]|\(\s*this\.cssSelector\s*\+\s*['"][^'"$]*['"]\s*\)|\(\s*`\$\{this\.cssSelector\}[^`$]*`\s*\)/

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) walk(path, out)
    else if (/\.(m?js)$/.test(name) && !/\.min\.js$/.test(name) && stat.size < 400000) out.push(path)
  }
  return out
}

for (const dir of process.argv.slice(2)) {
  for (const file of walk(dir)) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (!selectorCall.test(line) || !dynamic.test(line)) return
      if (line.includes('CSS.escape') || boilerplate.test(line)) return
      console.log(`${file}:${i + 1}: ${line.trim().slice(0, 220)}`)
    })
  }
}
