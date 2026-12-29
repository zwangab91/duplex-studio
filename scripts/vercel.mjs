// Only browser assets go in the public output. The API runs as a Node function.
import {mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const out='dist/vercel'
rmSync(out,{force:true,recursive:true})
mkdirSync(out,{recursive:true})
const html=readFileSync('src/index.html','utf8')
assert(html.includes('<html lang="en">'))
writeFileSync(out+'/index.html',html.replace('<html lang="en">','<html lang="en" data-hosted>'))
for(const asset of ['practice.html','style.css','app.js','media.js','faces.js','pcm.js','review.js',
  'avatars.js','expression.js','transport.js','vision.js','composite.js','gesture-worker.js']){
  copyFileSync('src/'+asset,out+'/'+asset)
}
console.log('Built the hosted Studio client.')
