// Build only the allowlisted files for the public GitHub Pages branch.
// Never copy the worker, local launcher, server configuration or user data.
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const out=join(root,'dist/pages')
const studio=join(out,'studio')
mkdirSync(studio,{recursive:true})
const read=path=>readFileSync(join(root,path),'utf8')
const replace=(page,needle,what)=>{
  assert.equal(page.split(needle).length,2,'Check the Studio template at '+needle)
  return page.replace(needle,()=>what)
}
const docs='https://github.com/zwangab91/duplex-studio#quick-start'
const connection=`<p>Sign in to GitHub and create a Codespace. Studio starts there automatically. Open port <strong>4173</strong> in a browser, keep it private and enter your own keys in that tab. GitHub usage limits and provider charges may apply.</p>
  <p class="launchOptions"><a class="outlined primary" href="https://codespaces.new/zwangab91/duplex-studio" rel="noopener noreferrer" target="_blank">Open in GitHub Codespaces</a>
  <a href="${docs}" rel="noopener noreferrer" target="_blank">Local setup</a></p>`
const banner=`<section class="webNote" aria-label="Browser preview">
  <div><strong>Try Sync test</strong> Record a phrase and replay the expression cues. The portrait stays still until you connect a live renderer.</div>
  <button class="outlined" id="liveHelp" type="button">Live calls</button>
</section>`
const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://mintcdn.com https://lab.anam.ai https://6ammc3n5zzf5ljnz.public.blob.vercel-storage.com; media-src blob:; connect-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'"
let home=read('src/index.html')
for(const [from,to] of [
  ['<html lang="en">','<html lang="en" data-preview data-pages>'],
  ['<meta charset="utf-8">',`<meta charset="utf-8">\n<meta name="referrer" content="no-referrer">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`],
  ['href="/style.css"','href="./style.css"'],
  ['src="/app.js"','src="./app.js"'],
  ['href="/practice.html"','href="./practice.html"'],
  ['</nav></header>','</nav></header>\n'+banner],
  ['<h2>API keys</h2>','<h2>Connect live providers</h2>'],
  ['<div id="fields"></div>',connection+'<div id="fields"></div>'],
  ['<h3>Create from an image</h3>','<h3>Preview a portrait</h3>'],
  ['<span id="callLabel">Start call</span>','<span id="callLabel">Record phrase</span>'],
])home=replace(home,from,to)
writeFileSync(join(studio,'index.html'),home)
for(const file of ['app.js','style.css','practice.html','media.js','faces.js','review.js',
  'avatars.js','expression.js','transport.js','vision.js','composite.js']){
  copyFileSync(join(root,'src',file),join(studio,file))
}
for(const file of ['index.html','Digital-Human-Economics.html','Duplex-Decision-Lab.html']){
  copyFileSync(join(root,'research',file),join(out,file))
}
writeFileSync(join(out,'.nojekyll'),'')
console.log('GitHub Pages files ready in dist/pages/')
