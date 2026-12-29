import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,cpSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import hosted from '../api/studio.js'

const host='studio.example',origin='https://'+host,tab=randomUUID()
Object.assign(process.env,{
  STUDIO_SESSION_SECRET:randomBytes(32).toString('hex'),VERCEL_ENV:'production',
  VERCEL_PROJECT_PRODUCTION_URL:host,OPENAI_API_KEY:'never-use-host-openai',ANAM_API_KEY:'never-use-host-anam'
})
async function post(action,body={},cookie='',opts={}){
  const multi=body instanceof FormData
  const request=new Request((opts.site||origin)+'/api/studio',{method:'POST',headers:{
    'Origin':opts.origin||origin,'X-Studio-Action':action,'X-Studio-Tab':opts.tab??tab,
    cookie,...(multi?{}:{'content-type':'application/json'}),...opts.headers
  },body:multi?body:JSON.stringify(body)})
  const result=await hosted.fetch(request)
  const cookies=result.headers.getSetCookie()
  assert.equal(result.headers.get('cache-control'),'no-store')
  return {code:result.status,body:await result.json(),cookies,
    cookie:cookies.map(line=>line.split(';')[0]).join('; '),remaining:result.headers.get('x-studio-remaining')}
}

test('production only, exact origin, no credentials inherited from host or headers',async t=>{
  const empty=await post('status')
  assert.equal(empty.code,200)
  assert.equal(empty.body.keychain,false)
  assert(!Object.values(empty.body.present).some(Boolean))
  assert.equal((await post('anam',{face:'x'},'',{headers:{'oai-authenticated-user-id':'abc'}})).code,428)
  assert.equal((await post('keys',{storage:'save'})).code,403)
  assert.equal((await post('status',{},'',{tab:''})).code,403)
  assert.equal((await post('status',{},'',{origin:'https://other.example'})).code,403)
  assert.equal((await post('status',{},'',{origin:'https://other.example',site:'https://other.example'})).code,403)
  assert.equal((await post('status',{},'',{headers:{'content-length':'150000'}})).code,413)
  assert.equal((await post('../../index.html')).code,404)
  assert.equal((await hosted.fetch(new Request(origin+'/api/studio'))).status,405)
  const original=process.env.STUDIO_SESSION_SECRET
  t.after(()=>{process.env.STUDIO_SESSION_SECRET=original;process.env.VERCEL_ENV='production'})
  process.env.VERCEL_ENV='preview'
  assert.equal((await post('status')).code,503)
  process.env.VERCEL_ENV='production'
  delete process.env.STUDIO_SESSION_SECRET
  assert.equal((await post('keys',{anam:'test'})).code,503)
})

test('tab cookie survives refresh, masks keys, handles updates and enforces server expiry',async t=>{
  const saved=await post('keys',{openai:'example-only-openai',anam:'example-only-anam'})
  assert.equal(saved.code,200)
  assert(!JSON.stringify(saved).includes('example-only'))
  assert.match(saved.cookies[0],/^__Host-duplex-keys-.*; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600$/)
  const refresh=await post('status',{},saved.cookie)
  assert.equal(refresh.body.temporary.openai,true)
  assert(Number(refresh.remaining)>0)
  assert.equal((await post('status',{},saved.cookie,{tab:randomUUID()})).body.present.openai,false)
  assert.equal((await post('status',{},saved.cookie.replace(/=./,'=!!'))).body.present.anam,false)
  const more=await post('keys',{gemini:'example-only-gemini'},saved.cookie)
  assert.equal((await post('status',{},more.cookie)).body.present.anam,true)
  assert.equal((await post('status',{},more.cookie)).body.present.gemini,true)
  const clear=await post('keys',{openai:'',anam:'',gemini:''},more.cookie)
  assert(clear.cookies.every(c=>c.endsWith('Max-Age=0')))
  assert.equal((await post('status',{},clear.cookie)).body.present.anam,false)
  const long='z'.repeat(1024)
  assert.equal((await post('keys',{openai:long,gemini:long,anam:long})).code,413)
  const now=Date.now()
  t.mock.method(Date,'now',()=>now+3600001)
  assert.equal((await post('status',{},saved.cookie)).body.present.openai,false)
})

test('isolated concurrent credentials and simulated OpenAI + Anam handshakes',async t=>{
  const one=await post('keys',{openai:'visitor-A',anam:'visitor-Anam'})
  const otherTab=randomUUID()
  const two=await post('keys',{openai:'visitor-B'},'',{tab:otherTab})
  const cookie=one.cookie+'; '+two.cookie
  const upstream=[]
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(new Headers(init.headers).has('Cookie'),false)
    const token=new Headers(init.headers).get('authorization')
    upstream.push(token)
    if(url==='https://api.openai.com/v1/live/sessions'){
      assert.equal(JSON.parse(init.body).session.model,'gpt-live-1.2')
      return Response.json({transport:{sdp:'v=0'},key:token})
    }
    assert.equal(url,'https://api.anam.ai/v1/auth/session-token')
    assert.equal(JSON.parse(init.body).personaConfig.enableAudioPassthrough,true)
    return Response.json({sessionToken:'limited',private:token})
  })
  const offer={prompt:'Practice.',sdp:'v=0\r\n'}
  const results=await Promise.all([post('openai',offer,cookie),post('openai',offer,cookie,{tab:otherTab}),
    post('anam',{face:randomUUID()},cookie)])
  assert.deepEqual(results.map(r=>r.body),[{answer:'v=0'},{answer:'v=0'},{token:'limited'}])
  assert.deepEqual(upstream.sort(),['Bearer visitor-A','Bearer visitor-Anam','Bearer visitor-B'])
})

test('LemonSlice control survives a fresh invocation and remains bound to the session',async t=>{
  const {cookie}=await post('keys',{lemon:'example',lkUrl:'wss://demo.livekit.cloud',lkKey:'demo',lkSecret:'demo'})
  const room='duplex-'+randomUUID(),form=new FormData()
  for(const [k,v] of Object.entries({room,face:'demo',faceMode:'match'}))form.append(k,v)
  t.mock.method(globalThis,'fetch',async url=>url.endsWith('/sessions')
    ?Response.json({session_id:'private-id',websocket_address:'wss://example.invalid'})
    :Response.json({success:url.endsWith('/private-id/control')}))
  const start=await post('lemon/start',form,cookie)
  assert.equal(start.body.promptControl,true)
  assert(!JSON.stringify(start).includes('private-id'))
  const combined=cookie.split(';')[0]+'; '+start.cookie
  assert.equal((await post('lemon/cue',{room,tag:'curious'},combined)).code,200)
  assert.equal((await post('lemon/cue',{room,tag:'curious'},cookie)).code,409)
  const replace=await post('keys',{lemon:'replacement'},cookie)
  assert.equal((await post('lemon/cue',{room,tag:'curious'},replace.cookie.split(';')[0]+'; '+start.cookie)).code,409)
})

test('Vercel output is an allowlist that excludes server, secrets, and other builds',t=>{
  const dir=mkdtempSync(join(tmpdir(),'duplex-hosted-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const path of ['src','scripts'])cpSync(new URL('../'+path,import.meta.url),join(dir,path),{recursive:true})
  writeFileSync(join(dir,'src','.env.local'),'ignore')
  execFileSync(process.execPath,['scripts/vercel.mjs'],{cwd:dir})
  const out=join(dir,'dist/vercel'),html=readFileSync(join(out,'index.html'),'utf8')
  assert.match(html,/data-hosted/)
  assert.doesNotMatch(html,/data-preview|Codespaces/)
  assert.deepEqual(readdirSync(out).sort(),['index.html','app.js','avatars.js','expression.js','composite.js',
    'gesture-worker.js','practice.html','vision.js','style.css','review.js','pcm.js','media.js','faces.js','transport.js'].sort())
})
