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

test('Long GPT calls keep LemonSlice controls until the selected duration plus startup allowance',async t=>{
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const a=profile()
  await a('keys',{storage:'remember',lemon:'sample',lkKey:'dev',lkSecret:'dev',lkUrl:'wss://demo.livekit.cloud'})
  const room='duplex-'+randomUUID(),form=new FormData()
  for(const [k,v] of Object.entries({room,face:'demo',faceMode:'match',limit:'1800'}))form.append(k,v)
  t.mock.method(globalThis,'fetch',async url=>url.endsWith('/sessions')
    ?Response.json({session_id:'private-id',websocket_address:'wss://example.invalid'})
    :Response.json({success:true}))
  const start=await a('lemon/start',form)
  assert.equal(start.body.promptControl,true)
  assert.match(start.cookies[0],/Max-Age=1860$/)
  now+=1799*1000
  assert.equal((await a('lemon/cue',{room,tag:'curious'})).code,200)
  now+=62*1000
  assert.equal((await a('lemon/cue',{room,tag:'curious'})).code,409)
  form.set('limit','3600')
  assert.equal((await a('lemon/start',form)).code,400)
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

// Emulate a private browser cookie jar shared by tabs. Keep expired ciphertext
// in the jar in clock tests to check that the server enforces the deadline too.
function profile(){
  const jar=new Map()
  return async(action,body={},id=tab)=>{
    const result=await post(action,body,[...jar.values()].join('; '),{tab:id})
    for(const line of result.cookies){
      const pair=line.split(';')[0],name=pair.split('=')[0]
      if(line.endsWith('Max-Age=0'))jar.delete(name)
      else jar.set(name,pair)
    }
    return result
  }
}
const thirtyDays=30*86400*1000
test('Nuance checks and sessions use the same remembered key, including after rotation',async t=>{
  const a=profile(),otherTab=randomUUID(),seen=[]
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    seen.push(new Headers(init.headers).get('authorization'))
    if(url==='https://api.nuancelabs.ai/usage'){
      assert.equal(init.method,'GET')
      return Response.json({limits:{concurrent_sessions:1},active_sessions:0,private:'do not return'})
    }
    assert.equal(url,'https://api.nuancelabs.ai/session-tokens')
    return Response.json({error:{code:'instructions_refused',message:'do not return'}},{status:400})
  })
  assert.equal((await a('nuance/check',{limit:120})).code,428)
  await a('keys',{nuance:'before',storage:'remember'})
  const check=await a('nuance/check',{limit:120},otherTab)
  assert.deepEqual(check.body,{accepted:true,issue:null})
  assert.deepEqual(check.cookies,[])
  await a('keys',{nuance:'after',storage:'remember'})
  const refused=await a('nuance',{prompt:'fixture'},otherTab)
  assert.deepEqual(seen,['Bearer before','Bearer after'])
  assert.match(refused.body.error,/instructions_refused/)
  assert.doesNotMatch(refused.body.error,/do not return|Bearer/)
  assert.deepEqual(refused.cookies,[])
  assert.equal((await a('status')).body.present.nuance,true)
})
const fields=['openai','gemini','simli','nuance','anam','lemon','lkUrl','lkKey','lkSecret']
test('opt-in remembers every field across tabs without exposing credentials or touching another profile',async t=>{
  const now=Date.now(),a=profile(),b=profile()
  t.mock.method(Date,'now',()=>now)
  const values=Object.fromEntries(fields.map(k=>[k,'placeholder-'+k+'-'.repeat(1000)]))
  const r=await a('keys',{...values,storage:'remember'})
  assert.equal(r.code,200)
  assert(!JSON.stringify(r).includes('placeholder-'))
  assert.equal(r.body.keychain,false)
  assert.equal(r.cookies.filter(c=>c.startsWith('__Host-duplex-remember-')).length,fields.length)
  for(const c of r.cookies.filter(c=>c.startsWith('__Host-duplex-remember-'))){
    assert.match(c,/; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000$/)
    assert(c.length<4096)
  }
  const next=await a('status',{},randomUUID())
  assert.equal(next.remaining,null)
  assert.equal(next.cookies.length,0)
  for(const p of fields){
    assert.equal(next.body.remembered[p],now+thirtyDays)
    assert.equal(next.body.present[p],true)
    assert.equal(next.body.temporary[p],false)
  }
  assert(!JSON.stringify(next).includes('placeholder-'))
  assert.deepEqual((await b('status')).body.remembered,{})
  assert.equal((await a('keys',{storage:'forgetDevice',provider:'constructor'})).code,400)
  await a('keys',{storage:'forgetDevice',provider:'anam'},randomUUID())
  const after=await a('status')
  assert.equal(after.body.present.anam,false)
  assert.equal(after.body.present.openai,true)
  await a('keys',{storage:'forgetDevice',provider:'all'})
  assert.deepEqual((await a('status',{},randomUUID())).body.remembered,{})
  assert.equal((await a('openai',{prompt:'Test',sdp:'v=0'})).code,428)
})

test('device opt-in can promote temporary values and temporary overrides stay private',async t=>{
  const a=profile(),newTab=randomUUID()
  const observed=[]
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    observed.push(new Headers(init.headers).get('authorization'))
    return Response.json({transport:{sdp:'v=0'}})
  })
  const offer={prompt:'Test',sdp:'v=0'}
  await a('keys',{openai:'temporary',anam:'temporary-avatar'})
  assert.deepEqual((await a('status')).body.remembered,{})
  assert.equal((await a('status',{},newTab)).body.present.openai,false)
  await a('keys',{storage:'remember',gemini:'only-this'})
  assert.deepEqual(Object.keys((await a('status',{},newTab)).body.remembered),['gemini'])
  await a('keys',{storage:'remember',includeTemporary:true,openai:'remember-me'})
  const next=await a('status',{},newTab)
  assert(next.body.remembered.anam)
  assert(!Object.values((await a('status')).body.temporary).some(Boolean))
  await a('openai',offer,newTab)
  await a('keys',{openai:'override'})
  await a('openai',offer)
  await a('openai',offer,newTab)
  await a('keys',{openai:''})
  await a('openai',offer)
  assert.deepEqual(observed,['Bearer remember-me','Bearer override','Bearer remember-me','Bearer remember-me'])
  assert.equal((await a('keys',{storage:'remember',includeTemporary:true})).code,400)
  assert.equal((await a('keys',{storage:'remember',anam:'bad key'})).code,400)
})

test('remembered credentials expire independently exactly 30 days after opt-in',async t=>{
  const a=profile(),start=Date.now()
  let now=start
  t.mock.method(Date,'now',()=>now)
  await a('keys',{storage:'remember',openai:'oa',anam:'avatar'})
  now+=86400000
  await a('keys',{storage:'remember',anam:'replacement'})
  now=start+thirtyDays-1
  const near=await a('status',{},randomUUID())
  assert.equal(near.body.remembered.openai,start+thirtyDays)
  assert.equal(near.body.remembered.anam,start+thirtyDays+86400000)
  assert.equal(near.cookies.length,0)
  now++
  const expired=await a('status')
  assert(!expired.body.present.openai)
  assert(expired.body.present.anam)
  now+=86400000
  assert.deepEqual((await a('status')).body.remembered,{})
})

test('a changed cookie, different slot, or rotated server secret cannot restore remembered credentials',async t=>{
  const r=await post('keys',{storage:'remember',anam:'alpha',openai:'beta'})
  const [first,second]=r.cookies.filter(x=>x.includes('remember-')).map(x=>x.split(';')[0].split('='))
  const bad=first[1].startsWith('A')?'B':'A'
  for(const v of [bad+first[1].slice(1),second[1]]){
    assert.deepEqual((await post('status',{},first[0]+'='+v)).body.remembered,{})
  }
  const old=process.env.STUDIO_SESSION_SECRET
  t.after(()=>{process.env.STUDIO_SESSION_SECRET=old})
  process.env.STUDIO_SESSION_SECRET=randomBytes(32).toString('hex')
  assert.deepEqual((await post('status',{},r.cookie)).body.remembered,{})
})

test('remembered LiveKit and LemonSlice credentials can drive controls in a new tab only for its own call',async t=>{
  const a=profile(),other=randomUUID()
  await a('keys',{storage:'remember',lemon:'sample',lkKey:'dev',lkSecret:'dev',lkUrl:'wss://demo.livekit.cloud'})
  const room=(await a('lemon/room',{},other)).body.room
  const form=new FormData()
  for(const [k,v] of Object.entries({room,face:'demo',faceMode:'match'}))form.append(k,v)
  t.mock.method(globalThis,'fetch',async url=>url.endsWith('/sessions')
    ?Response.json({session_id:'sample-session',websocket_address:'wss://example.invalid'})
    :Response.json({success:url.endsWith('/sample-session/control')}))
  assert.equal((await a('lemon/start',form,other)).body.promptControl,true)
  assert.equal((await a('lemon/cue',{room,tag:'curious'},other)).code,200)
  assert.equal((await a('lemon/cue',{room,tag:'curious'})).code,409)
  await a('keys',{storage:'remember',lemon:'updated'})
  assert.equal((await a('lemon/cue',{room,tag:'curious'},other)).code,409)
})
