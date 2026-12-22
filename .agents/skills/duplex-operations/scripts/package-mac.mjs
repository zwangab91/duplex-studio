// Run from a Duplex Studio checkout. Read only the static release inputs.
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

const read = path => readFileSync(path, 'utf8')
function replaceOnce(source, marker, value) {
  const i = source.indexOf(marker)
  assert(i >= 0 && source.indexOf(marker, i + marker.length) < 0,
    'Package template changed. Inspect the release helper before packaging again.')
  return source.slice(0, i) + value + source.slice(i + marker.length)
}
function check(program, args, input) {
  const result = spawnSync(program, args, {input, encoding:'utf8'})
  if (result.error) throw result.error
  assert.equal(result.status, 0, result.stderr)
}

const server = read('server.mjs')
const worker = read('worker/index.js')
const launcher = read('Start-Duplex.command')
const entry = 'node server.mjs --open'
assert.equal(launcher.split(entry).length, 2)
const prefix = launcher.slice(0, launcher.indexOf(entry))
const handler = replaceOnce(worker, 'export default {', 'const studio = {')
let body = replaceOnce(server, "import studio from './worker/index.js'", handler)
body = replaceOnce(body,
  'if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {', '{')
body = replaceOnce(body,
  "  const filename=fileURLToPath(new URL('./.env',import.meta.url))\n  if(existsSync(filename)) process.loadEnvFile(filename)\n", '')
assert(!body.includes('loadEnvFile') && !/^DUPLEX_STUDIO_END$/m.test(body))
assert(body.includes('Duplex Studio · v6') && body.includes('Duplex Studio v6'))
const command = prefix + "node --input-type=module - --open <<'DUPLEX_STUDIO_END'\n" +
  body + '\nDUPLEX_STUDIO_END\n'
check(process.execPath, ['--input-type=module', '--check'], body)
if (process.platform === 'darwin') check('/bin/zsh', ['-n'], command)

let html = replaceOnce(read('src/index.html'), '<html lang="en">', '<html lang="en" data-preview>')
html = replaceOnce(html, '<title>Duplex Studio · v6</title>', '<title>Duplex Studio · Mic and scorecard</title>')
html = replaceOnce(html, '<link rel="stylesheet" href="/style.css">', '<style>' + read('src/style.css') + '</style>')
html = replaceOnce(html, '<script type="module" src="/app.js"></script>', '')
const modules = ['faces','media','review','expression','avatars','composite','vision','transport','app']
const raw = modules.map(name => read('src/' + name + '.js')
  .replace(/^import .*?$/gm, '').replace(/^export /gm, '')).join('\n;\n')
const script = replaceOnce(raw, "const preview=document.documentElement.hasAttribute('data-preview')", 'const preview=true')
assert(!/<\/script/i.test(script))
check(process.execPath, ['--check'], script)
html = replaceOnce(html, '</body>', '<script>\n"use strict";\n' + script + '\n</script></body>')
html = html.replaceAll('>Start call<', '>How to connect<')
html = replaceOnce(html, '<main>', '<div style="width:min(1180px,94%);margin:16px auto 0;background:#d9f3e9;color:#155b4e;border-radius:14px;padding:12px 18px;font-size:14px"><b>Browser check</b> &nbsp; Test your microphone, browse faces or rate Emma here. For a live agent, open Start-Duplex.command on your Mac.</div><main>')

mkdirSync('dist', {recursive:true})
const path = 'dist/Start-Duplex-v6.command'
writeFileSync(path, command, {mode:0o755})
chmodSync(path, 0o755)
writeFileSync('dist/Duplex-Check-v6.html', html)
console.log('Prepared standalone Mac launcher and browser check in dist/.')
