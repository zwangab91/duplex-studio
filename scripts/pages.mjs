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
const live='https://duplex-studio.vercel.app/'
const docs='https://github.com/zwangab91/duplex-studio#developer-options'
const launch=`<a class="outlined primary" href="${live}" rel="noopener noreferrer" target="_blank">Open live Studio ↗</a>`
const connection=`<p>Use your own keys in live Studio. Vercel processes your keys. Keep them for an hour in one tab or remember them for 30 days in this browser.</p>
  <p class="launchOptions">${launch} <a href="${docs}" rel="noopener noreferrer" target="_blank">Developer setup</a></p>`
const banner=`<section class="webNote" aria-label="Browser preview">
  <div><strong>Browser preview</strong> Rehearse a phrase here. For live calls and animation, open Studio with your own keys.</div>
  <div class="launchOptions"><button id="liveHelp" type="button">How it works</button>${launch}</div>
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
