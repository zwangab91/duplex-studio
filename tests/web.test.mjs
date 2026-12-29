import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync,cpSync,readFileSync,existsSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {codespaceAdapter,forwardedOrigin} from '../.devcontainer/studio.mjs'

const env={CODESPACES:'true',CODESPACE_NAME:'quiet-studio-abc123',GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:'app.github.dev',
  OPENAI_API_KEY:'not-for-use',ANAM_API_KEY:'not-for-use'}
const root=fileURLToPath(new URL('../',import.meta.url))
const origin='https://quiet-studio-abc123-4173.app.github.dev'

test('Codespace origin comes from a verified deployment shape and a fixed port',()=>{
  assert.equal(forwardedOrigin(env),origin)
  for(const change of [{CODESPACES:'false'},{CODESPACE_NAME:undefined},{CODESPACE_NAME:'external.example/'},
    {GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:'attacker.example'}]){
    assert.throws(()=>forwardedOrigin({...env,...change}))
  }
  const spec=JSON.parse(readFileSync(join(root,'.devcontainer/devcontainer.json')))
  assert.deepEqual(spec.forwardPorts,[4173])
  assert.equal(spec.portsAttributes[4173].onAutoForward,'openBrowser')
  assert.equal(spec.postAttachCommand.studio,'node .devcontainer/studio.mjs')
})

test('private forwarded adapter rejects other origins and isolates temporary credentials, even with provider env vars',async t=>{
  const server=createServer(codespaceAdapter(env))
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
  t.after(()=>server.close())
  const address='http://127.0.0.1:'+server.address().port
  const tab=crypto.randomUUID(),host=new URL(origin).host
  // The HTTP client must send the forwarding host, not the random test port.
  const {request}=await import('node:http')
  function run(path,body,headers={}){
    return new Promise((ok,fail)=>{
      const req=request(address+path,{method:body?'POST':'GET',headers:{host,origin,'x-studio-tab':tab,'content-type':'application/json',...headers}},res=>{
        let data=''
        res.setEncoding('utf8').on('data',s=>data+=s).on('end',()=>ok({status:res.statusCode,data,headers:res.headers}))
      })
      req.on('error',fail)
      req.end(body?JSON.stringify(body):undefined)
    })
  }
  const page=await run('/')
  assert.equal(page.status,200)
  assert.match(page.data,/Duplex Studio · v6/)
  assert.doesNotMatch(page.data,/data-pages|data-preview/)
  assert.equal((await run('/api/status',{}, {host:'localhost:4173'})).status,200)
  assert.equal((await run('/api/status',{}, {host:'foreign.invalid','x-forwarded-host':host})).status,403)
  assert.equal((await run('/api/keys',{openai:'dummy'},{origin:'https://elsewhere.example'})).status,403)
  assert.equal((await run('/api/keys',{openai:'dummy'},{'x-studio-tab':''})).status,403)
  const state=async(h={})=>JSON.parse((await run('/api/status',{},h)).data)
  const start=await state()
  assert.equal(start.codespace,true)
  assert.equal(start.keychain,false)
  assert(!Object.values(start.present).some(Boolean))
  assert.equal((await run('/api/anam',{face:'invalid'})).status,428)
  const update=await run('/api/keys',{openai:'sample-placeholder',storage:'temporary'})
  assert.equal(update.status,200)
  assert.equal(update.headers['cache-control'],'no-store')
  assert(!update.data.includes('sample-placeholder'))
  assert.equal((await state()).temporary.openai,true)
  assert.equal((await state({'x-studio-tab':crypto.randomUUID()})).present.openai,false)
  assert.equal((await run('/api/keys',{openai:'',storage:'temporary'})).status,200)
  assert.equal((await state()).present.openai,false)
})

test('GitHub Pages build includes the working client, relative asset links and both research tools, without server files',t=>{
  const dir=mkdtempSync(join(tmpdir(),'duplex-pages-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const folder of ['scripts','src','research'])cpSync(join(root,folder),join(dir,folder),{recursive:true})
  writeFileSync(join(dir,'src','.env'),'private placeholder')
  execFileSync(process.execPath,['scripts/pages.mjs'],{cwd:dir})
  const out=join(dir,'dist/pages'),read=file=>readFileSync(join(out,file),'utf8')
  const html=read('studio/index.html')
  assert.match(html,/data-preview data-pages/)
  assert.match(html,/connect-src 'none'/)
  assert.match(html,/href="https:\/\/duplex-studio\.vercel\.app\/"/)
  assert.doesNotMatch(html,/codespaces\.new|Open in GitHub Codespaces/)
  assert.match(read('index.html'),/https:\/\/duplex-studio\.vercel\.app\//)
  assert(!/(href|src)="\//.test(html))
  for(const [,file] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g))assert(existsSync(join(out,'studio',file)),file)
  assert.match(read('index.html'),/href="\.\/studio\/"/)
  for(const file of ['Digital-Human-Economics.html','Duplex-Decision-Lab.html'])assert.equal(read(file),readFileSync(join(root,'research',file),'utf8'))
  for(const item of ['studio/.env','studio/api.js','server.mjs','worker','.openai'])assert(!existsSync(join(out,item)),item)
})
