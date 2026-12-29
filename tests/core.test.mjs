import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import studio from '../worker/index.js'
import {ramVault,makeAdapter,macKeychain} from '../server.mjs'
import {Session,Captions,finishCommand,nuanceConnectError,StudioRequestError,callOptions,liveEstimate,CallTimer} from '../src/transport.js'
import {GestureFilter,LiveView,reserveView} from '../src/vision.js'
import {composeViews,drawPair} from '../src/composite.js'
import {GapMeter,matchDelay,median} from '../src/media.js'
import {FACES} from '../src/faces.js'
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const site='http://127.0.0.1:4173'
const tab=crypto.randomUUID()
const env={LOCAL_VAULT:ramVault(),OPENAI_API_KEY:'test-oa',GEMINI_API_KEY:'test-google',SIMLI_API_KEY:'test-simli',NUANCE_API_KEY:'test-nuance'}
const prompt='You are Alex.'
const sdp='v=0\r\nm=audio 9 RTP/AVP 0\r\n'
const answer='v=0\r\ns=answer\r\n'
async function api(path,data={},opts={}) {
  const multi=data instanceof FormData
  const request=new Request(site+'/api/'+path,{
    method:'POST',headers:{Origin:opts.origin||site,'X-Studio-Tab':opts.tab||tab,...(opts.launch?{'X-Studio-Launch':opts.launch}:{}),...(multi?{}:{'content-type':'application/json'})},
    body:multi?data:JSON.stringify(data)
  })
  const r=await studio.fetch(request,opts.env||env)
  return {code:r.status,body:await r.json()}
}
const simulate=async (responses,fn)=>{
  const original=globalThis.fetch,log=[]
  globalThis.fetch=async(url,init)=>{
    log.push({url,headers:new Headers(init.headers),body:init.body instanceof FormData?init.body:init.body&&JSON.parse(init.body),method:init.method})
    const x=responses[log.length-1]
    if(x instanceof Error)throw x
    return x instanceof Response?x:Response.json(x)
  }
  try {await fn(log)}finally{globalThis.fetch=original}
}

test('build contains current sources, private assets and 12 valid face IDs',async()=>{
  const html=read('src/index.html')
  for(const match of read('src/app.js').matchAll(/\$\('([\w-]+)'\)/g))assert.ok(html.includes('id="'+match[1]+'"'),match[1])
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(x=>x[1])
  assert.equal(new Set(ids).size,ids.length)
  assert.equal(FACES.length,12)
  for(const f of FACES)assert.ok(f.src.includes(f.id))
  for(const name of ['index.html','practice.html','style.css','app.js','media.js','transport.js','pcm.js','faces.js','review.js','avatars.js','expression.js','vision.js','composite.js','gesture-worker.js']){
    const r=await studio.fetch(new Request(site+'/'+(name==='index.html'?'':name)),env)
    assert.equal(r.status,200)
    assert.equal(r.headers.get('cache-control'),'no-store')
    assert.equal(await r.text(),read('src/'+name))
  }
  assert.ok(read('worker/index.js').endsWith(read('src/api.js')))
  for(const path of ['/.env','/server.mjs','/src/api.js','/api/keys','/package.json']){
    const r=await studio.fetch(new Request(site+path),env)
    assert.ok(r.status===404||r.status===403)
  }
})
test('loopback adapter rejects a foreign host, serves same-origin POST without a network listener',async()=>{
  async function attempt(host) {
    const req={headers:{host,origin:site,'x-studio-tab':tab,'content-type':'application/json'},url:'/api/status',method:'POST',async *[Symbol.asyncIterator](){yield Buffer.from('{}')}}
    const res={writeHead(c){this.code=c;return this},end(b){this.data=b}}
    await makeAdapter(4173,env)(req,res)
    return res
  }
  assert.equal((await attempt('another.example')).code,403)
  const r=await attempt('127.0.0.1:4173')
  assert.equal(r.code,200)
  assert.equal(JSON.parse(r.data).present.simli,true)
})
test('credentials are origin-checked, per tab, masked and expire',async()=>{
  let now=1
  const e={LOCAL_VAULT:ramVault(()=>now)}
  const a=(path,data={},opts={})=>api(path,data,{env:e,...opts})
  assert.equal((await a('keys',{openai:'private'},{origin:'https://elsewhere.invalid'})).code,403)
  const r=await a('keys',{openai:'private'})
  assert.equal(r.body.present.openai,true)
  assert.ok(!JSON.stringify(r).includes('private'))
  assert.equal((await a('status',{},{tab:crypto.randomUUID()})).body.present.openai,false)
  now+=3600100
  assert.equal((await a('status')).body.present.openai,false)
  assert.equal((await a('openai',{sdp,prompt})).code,428)
  assert.equal((await api('keys',{openai:'x'},{env:{}})).code,403)
  assert.equal((await a('keys',{gemini:'bad\nkey'})).code,400)
})
function syntheticStore(){
  const items=new Map(),reads=[],edits=[]
  const store={
    async has(p){return items.has(p)},
    async read(p){reads.push(p);return items.get(p)||null},
    async write(p,v){edits.push(p);items.set(p,v)},
    async remove(p){edits.push(p);items.delete(p)}
  }
  const server=(extra={})=>({LOCAL_VAULT:ramVault(),LOCAL_KEYCHAIN:store,LOCAL_LAUNCH:crypto.randomUUID(),...extra})
  const connect=env=>(path,data={},opts={})=>api(path,data,{env,launch:env.LOCAL_LAUNCH,...opts})
  return {items,store,reads,edits,server,connect}
}
test('local Keychain requires a current launch, correct origin and server support',async()=>{
  const f=syntheticStore(),local=f.server(),a=f.connect(local)
  const secret={openai:'example-placeholder',storage:'save'}
  assert.equal((await api('keys',secret,{env:local})).code,403)
  assert.equal((await a('keys',secret,{launch:crypto.randomUUID()})).code,403)
  assert.equal((await a('keys',secret,{origin:'https://other.invalid'})).code,403)
  assert.equal((await a('status',{},{launch:'old'})).code,403)
  assert.equal((await api('keys',secret,{env:{LOCAL_VAULT:ramVault()}})).code,403)
  assert.equal((await a('keys',{...secret,anam:'bad\nvalue'})).code,400)
  assert.equal((await a('keys',{storage:'forget',provider:'constructor'})).code,400)
  assert.deepEqual(f.edits,[])
  assert.deepEqual(f.reads,[])
})
test('saved keys survive new tabs and server restarts without sending secret values in status',async()=>{
  const f=syntheticStore(),e=f.server(),a=f.connect(e)
  const saved=await a('keys',{storage:'save',openai:'sample-provider-credential',anam:'sample-other-credential'})
  assert.equal(saved.code,200)
  assert.equal(saved.body.saved.openai,true)
  assert.equal(saved.body.temporary.anam,false)
  assert.equal(e.LOCAL_VAULT.get(tab),undefined)
  const b=f.connect(f.server())
  const later=await b('status',{},{tab:crypto.randomUUID()})
  assert.equal(later.body.present.openai,true)
  assert.equal(later.body.present.anam,true)
  assert.doesNotMatch(JSON.stringify([saved,later]),/sample-|credential|Authorization/)
  assert.deepEqual(f.reads,[])
  await simulate([{transport:{sdp:answer}}],async calls=>{
    assert.deepEqual((await b('openai',{sdp,prompt})).body,{answer})
    assert.equal(calls[0].headers.get('authorization'),'Bearer sample-provider-credential')
  })
  assert.deepEqual(f.reads,['openai'])
  assert.equal((await b('keys',{storage:'save',openai:'new-value',anam:''})).code,200)
  assert.equal(f.items.get('anam'),'sample-other-credential')
  assert.equal(f.items.get('openai'),'new-value')
  assert.equal((await b('keys',{storage:'forget',provider:'openai'})).body.present.openai,false)
  assert.equal((await a('status')).body.saved.openai,false)
  assert.equal((await a('status')).body.present.anam,true)
})
test('temporary overrides clear independently, can be promoted without copying server defaults',async()=>{
  const f=syntheticStore(),e=f.server({GEMINI_API_KEY:'env-key'}),a=f.connect(e)
  await a('keys',{storage:'save',openai:'old-value'})
  const temp=await a('keys',{storage:'temporary',openai:'temporary-value',anam:'once-only'})
  assert.equal(temp.body.temporary.anam,true)
  assert.equal((await a('status')).body.temporary.anam,true)
  assert.equal((await a('status',{},{tab:crypto.randomUUID()})).body.present.anam,false)
  assert.equal((await a('status')).body.saved.openai,true)
  await simulate([{transport:{sdp:answer}}],async calls=>{
    await a('openai',{sdp,prompt})
    assert.equal(calls[0].headers.get('authorization'),'Bearer temporary-value')
  })
  const clear=await a('keys',{storage:'temporary',openai:''})
  assert.equal(clear.body.temporary.openai,false)
  assert.equal(clear.body.present.openai,true)
  assert.equal((await a('keys',{storage:'promote'})).body.saved.anam,true)
  assert.equal(e.LOCAL_VAULT.get(tab),undefined)
  assert.deepEqual(Object.fromEntries(f.items),{openai:'old-value',anam:'once-only'})
  assert.equal((await a('keys',{storage:'promote'})).code,400)
})
test('locked Keychain fails clearly, preserves temporary values, and never reflects internal error text',async()=>{
  const f=syntheticStore(),a=f.connect(f.server())
  const fail=async()=>{throw new Error('INTERNAL-example-sensitive-text')}
  f.store.write=f.store.has=f.store.read=f.store.remove=fail
  const t=await a('keys',{openai:'dummy-session-value'})
  const blocked=await a('keys',{storage:'promote'})
  assert.equal(t.body.locked,true)
  assert.equal(blocked.code,503)
  assert.equal((await a('status')).body.temporary.openai,true)
  const err=await a('keys',{storage:'forget',provider:'anam'})
  const read=await a('anam/avatars')
  assert.equal(err.code,503)
  assert.equal(read.code,503)
  assert.doesNotMatch(JSON.stringify([t,blocked,err,read]),/INTERNAL|dummy-session-value/)
  await simulate([{transport:{sdp:answer}}],async calls=>{
    await a('openai',{sdp,prompt})
    assert.equal(calls[0].headers.get('authorization'),'Bearer dummy-session-value')
  })
})
test('Keychain adapter uses fixed argv, hex stdin, named slots, verified updates and removal',async()=>{
  let saved=null
  const sample='dummy/"-$&!++%_SECRET'+ 'Z'.repeat(960)
  const tool=async(args,input)=>{
    assert.ok(!args.join(' ').includes(sample))
    if(input){
      assert.deepEqual(args,['-i'])
      assert.ok(input.length<2200)
      assert.ok(!input.includes(sample))
      assert.match(input,/^add-generic-password -U -s com\.duplex-studio\.local\.credentials\.v1 -a openai -l "Duplex Studio - OpenAI" -X [0-9a-f]+\n$/)
      saved=Buffer.from(input.trim().split(' ').at(-1),'hex').toString('ascii')
    }else{
      assert.deepEqual(args.slice(1,5),['-s','com.duplex-studio.local.credentials.v1','-a','openai'])
      if(args[0]==='delete-generic-password')saved=null
      if(args[0]==='find-generic-password')return saved===null?null:args.includes('-w')?saved:'metadata'
    }
    return ''
  }
  const m=macKeychain(tool)
  assert.equal(await m.has('openai'),false)
  await m.write('openai',sample)
  assert.equal(await m.has('openai'),true)
  assert.equal(await m.read('openai'),sample)
  await m.write('openai','replacement')
  await m.remove('openai')
  assert.equal(await m.has('openai'),false)
  await assert.rejects(m.write('constructor',sample))
  await assert.rejects(m.write('openai','line\nline'))
  await assert.rejects(macKeychain(async()=>null).write('openai',sample),/verify/)
})
test('OpenAI Live exchanges SDP with the exact requested model and returns only an answer',async()=>{
  await simulate([{transport:{sdp:answer},session:{key:'redacted'}}],async calls=>{
    const r=await api('openai',{sdp,prompt})
    assert.deepEqual(r,{code:200,body:{answer}})
    const c=calls[0]
    assert.equal(c.url,'https://api.openai.com/v1/live/sessions')
    assert.equal(c.headers.get('authorization'),'Bearer test-oa')
    assert.deepEqual(c.body,{session:{model:'gpt-live-1.2',instructions:prompt,audio:{output:{voice:'marin'}}},transport:{type:'webrtc',sdp}})
  })
})
test('Gemini creates nonstored Duplex interaction and exchanges a scoped token for WebRTC',async()=>{
  await simulate([{id:'test123'},{auth_token:'auth_tokens/abc'},{answer_sdp:answer}],async calls=>{
    assert.deepEqual((await api('gemini',{prompt,sdp})).body,{answer})
    const [a,b,c]=calls
    assert.equal(a.body.model,'gemini-live-duplex-1')
    assert.equal(a.body.store,false)
    assert.equal(a.body.system_instruction,prompt)
    assert.equal(a.body.generation_config.speech_config[0].voice,'Fola')
    assert.ok(b.url.endsWith('/test123/auth_tokens'))
    assert.equal(b.headers.get('x-goog-api-key'),'test-google')
    assert.ok(c.url.endsWith('/test123:webrtc?auth_token=auth_tokens%2Fabc'))
    assert.equal(c.headers.get('x-goog-api-key'),null)
    assert.deepEqual(c.body,{offer_sdp:sdp})
  })
})
test('Simli face and ICE flow uses fresh token with bounded duration and continuous audio',async()=>{
  const ice=[{urls:'stun:example.test'}]
  await simulate([{session_token:'short'},ice],async calls=>{
    const face=FACES[2].id
    assert.deepEqual((await api('simli',{face})).body,{token:'short',ice})
    assert.equal(calls[0].headers.get('x-simli-api-key'),'test-simli')
    assert.equal(calls[0].body.faceId,face)
    assert.equal(calls[0].body.handleSilence,false)
    assert.equal(calls[0].body.maxSessionLength,180)
    assert.equal(calls[1].method,'GET')
  })
  await simulate([{session_token:'short'},new Error('no ice')],async()=>{
    assert.ok((await api('simli',{face:FACES[0].id})).body.ice[0].urls[0].startsWith('stun:'))
  })
})
test('portrait generation requires rights and forwards image with a neutral filename',async()=>{
  await simulate([{face_id:'face-test'},{status:'completed'}],async calls=>{
    const f=new FormData()
    f.set('name','Portrait')
    f.set('image',new Blob(['sample'],{type:'image/png'}),'my-real-name.png')
    assert.equal((await api('faces/new',f)).code,400)
    assert.equal(calls.length,0)
    f.set('rights','confirmed')
    assert.equal((await api('faces/new',f)).body.id,'face-test')
    assert.equal(calls[0].body.get('image').name,'portrait.png')
    assert.equal((await api('faces/status',{face:'face-test'})).body.status,'completed')
    assert.equal(calls[1].method,'GET')
  })
})
test('Nuance uses the same brief and disables camera',async()=>{
  await simulate([{token:'temporary'}],async c=>{
    assert.equal((await api('nuance',{prompt})).body.token,'temporary')
    assert.equal(c[0].body.personality.system_prompt,prompt)
    assert.equal(c[0].body.personality.persona_id,'mira')
    assert.equal(c[0].body.interface_setup.video.input.camera,false)
    assert.equal(c[0].headers.get('authorization'),'Bearer test-nuance')
  })
})
test('Nuance brief check runs the same review and only returns acceptance and warning count',async()=>{
  const response={token:'only-for-real-calls',warnings:['private warning'],other:'private'}
  await simulate([response,response,{},Response.json({error:{code:'instructions_refused'}},{status:400})],async calls=>{
    const result=await api('nuance',{prompt,checkBrief:true})
    assert.deepEqual(result.body,{accepted:true,warnings:1})
    assert.equal(calls.length,1)
    assert.equal(calls[0].url,'https://api.nuancelabs.ai/session-tokens')
    assert.equal((await api('nuance',{prompt})).body.token,response.token)
    assert.deepEqual(calls[0].body,calls[1].body)
    assert.equal((await api('nuance',{prompt,checkBrief:true})).code,502)
    assert.match((await api('nuance',{prompt,checkBrief:true})).body.error,/instructions_refused/)
  })
})
test('Nuance distinguishes token refusals and HTTP failures without returning any raw provider text',async()=>{
  const secret='test-nuance-private'
  const cases=[
    [400,{error:{code:'instructions_refused',message:secret}},/instructions_refused.*English/],
    [400,{code:'app_review_held'},/app_review_held.*reviewing/],
    [401,{code:'api_key_revoked'},/api_key_revoked.*revoked/],
    [403,{code:'legal_required'},/legal_required.*agreements/],
    [422,{code:'interface_setup'},/interface_setup.*media/],
    [429,{code:'credits_spent'},/credits_spent.*minute/],
    [429,{code:'start_limit',retry_after_seconds:5},/start_limit.*Retry in 5 seconds/],
    [403,{code:'__proto__',retry_after_seconds:secret},/denied access/],
    [503,{code:secret,error:{code:secret}},/try again later/]
  ]
  const replies=cases.map(([status,data])=>Response.json({...data,detail:secret},{status}))
  await simulate([...replies,new Response(secret,{status:401}),new Error(secret)],async calls=>{
    for(const [status,,expected] of cases){
      const r=await api('nuance',{prompt})
      assert.equal(r.code,502)
      assert.match(r.body.error,new RegExp('session token .*HTTP '+status))
      assert.match(r.body.error,expected)
      assert.doesNotMatch(JSON.stringify(r),/test-nuance|__proto__/)
    }
    const invalid=await api('nuance',{prompt})
    assert.match(invalid.body.error,/HTTP 401.*nk_/)
    assert.ok(!invalid.body.error.includes(secret))
    const down=await api('nuance',{prompt})
    assert.match(down.body.error,/could not reach Nuance/)
    assert.ok(!down.body.error.includes(secret))
    assert.equal(calls.length,cases.length+2)
  })
})
test('Nuance key check distinguishes balance and call limits with just a read-only usage request',async()=>{
  const usage=(available,active_sessions=0)=>({active_sessions,limits:{concurrent_sessions:1},
    billing:{available,per_hour:6000000,spent_cents:12345},other:'private'})
  await simulate([usage(200000),usage(199999),usage(99999),usage(300000,1),{},Response.json({code:'not_authenticated'},{status:401})],async calls=>{
    assert.equal((await api('nuance/check',{limit:180})).code,400)
    for(const issue of [null,'duration','credits','concurrency']){
      const r=await api('nuance/check',{limit:120})
      assert.deepEqual(r.body,{accepted:true,issue})
    }
    assert.equal((await api('nuance/check',{limit:60})).code,502)
    assert.match((await api('nuance/check',{limit:60})).body.error,/key check .*401.*not_authenticated/)
    assert.equal(calls.length,6)
    for(const c of calls){
      assert.equal(c.url,'https://api.nuancelabs.ai/usage')
      assert.equal(c.method,'GET')
      assert.equal(c.headers.get('authorization'),'Bearer test-nuance')
      assert.equal(c.body,undefined)
    }
  })
})
test('failed provider requests never echo provider bodies, keys, or URLs',async()=>{
  await simulate([new Response('test-oa',{status:401}),new Error('test-oa')],async()=>{
    for(let i=0;i<2;i++){
      const r=await api('openai',{sdp,prompt})
      assert.equal(r.code,502)
      assert.doesNotMatch(JSON.stringify(r),/test-oa/)
    }
    assert.equal((await api('simli',{face:'../etc'})).code,400)
    assert.equal((await api('openai',{sdp:'invalid',prompt})).code,400)
  })
})
test('captions preserve spacing, roles and ignore interim Gemini text',()=>{
  const text=[]
  const c=new Captions((who,s)=>text.push([who,s]))
  c.ingest({type:'session.input_transcript.delta',delta:'Hi'})
  c.ingest({type:'session.output_transcript.delta',delta:' Hello'})
  c.ingest({event_type:'output.transcript.start',source:'user',transcript_id:5})
  c.ingest({event_type:'output.transcript.delta',transcript_id:5,text:'remove',transcription_type:'interim'})
  c.ingest({event_type:'output.transcript.delta',transcript_id:5,text:' a test'})
  c.ingest({event_type:'output.transcript.stop',transcript_id:5})
  assert.deepEqual(text,[['You','Hi'],['Agent',' Hello'],['You',' a test']])
  assert.equal(c.ids.size,0)
})
for(const rate of [44100,48000,96000]){
  test('worklet converts '+rate+' Hz input to 16 kHz little-endian PCM in exact 40 ms frames',()=>{
    let Factory
    const messages=[]
    class Processor {port={postMessage:b=>messages.push(b)}}
    vm.runInNewContext(read('src/pcm.js'),{AudioWorkletProcessor:Processor,sampleRate:rate,registerProcessor:(n,f)=>{Factory=f}})
    const dsp=new Factory()
    for(let i=0;i<rate;i+=128){
      const v=new Float32Array(Math.min(128,rate-i)).fill(.5)
      const out=new Float32Array(v.length)
      dsp.process([[v,v]],[[out]])
      assert.ok(out.every(x=>x===0))
    }
    assert.equal(messages.length,25)
    assert.ok(messages.every(b=>b.byteLength===1280))
    assert.equal(new DataView(messages[4]).getInt16(80,true),16384)
    for(let i=0;i<rate;i+=128)dsp.process([[]],[[new Float32Array(Math.min(128,rate-i))]])
    assert.equal(messages.length,50)
    assert.equal(new DataView(messages[49]).getInt16(80,true),0)
  })
}
test('energy correlation finds 380 ms of synthetic delay and suppresses silence',()=>{
  const a=Array.from({length:500},(_,i)=>Math.sin(i*.593+i*i*.129)+1)
  assert.equal(matchDelay(a.map((x,i)=>[20*i,x,a[i-19]||0])),380)
  assert.equal(matchDelay(a.map((_,i)=>[20*i,0,0])),null)
  assert.equal(median([]),null)
  assert.equal(median([75,25,55,45]),50)
  const g=new GapMeter()
  for(let t=0;t<=1800;t+=20)g.step(t,t<=600?.1:0,t>=1040?.07:0)
  assert.deepEqual(g.gaps,[440])
})

// Full controller tests with in-memory WebRTC/WebSocket and media devices.
// These test signal ordering, graph routing, interruption and cleanup.
function devices(t){
  const pcList=[],wsList=[],nodes=[],tracks=[]
  function mock(o,k,v){
    const old=Object.getOwnPropertyDescriptor(o,k)
    Object.defineProperty(o,k,{configurable:true,value:v})
    t.after(()=>{if(old)Object.defineProperty(o,k,old);else delete o[k]})
  }
  const makeTrack=(kind,source)=>{const t={kind,source,enabled:true,muted:false,stop(){this.stopped=true}};tracks.push(t);return t}
  class Stream{
    constructor(t=[]){this.t=t}
    getTracks(){return this.t}
    getAudioTracks(){return this.t.filter(t=>t.kind==='audio')}
    getVideoTracks(){return this.t.filter(t=>t.kind==='video')}
    addTrack(t){this.t.push(t)}
  }
  class Channel{
    sent=[];readyState='connecting'
    send(x){
      const parsed=JSON.parse(x)
      this.sent.push(parsed)
      if(parsed.type==='session.instructions.append')return
      queueMicrotask(()=>this.onmessage({data:JSON.stringify(this.label==='events'?{event_type:'interaction.completed'}:{type:'session.closed'})}))
    }
    close(){this.readyState='closed';this.onclose?.()}
  }
  class Peer{
    trans=[];iceGatheringState='complete'
    constructor(){pcList.push(this)}
    addTransceiver(k,o){
      this.trans.push([k,o.direction])
      if(k==='video'&&o.direction==='sendonly'){
        const sender={changes:[],async replaceTrack(t){this.track=t;this.changes.push(t)}}
        this.tx={sender,currentDirection:null}
        return this.tx
      }
    }
    createDataChannel(label){this.dc=new Channel();this.dc.label=label;return this.dc}
    addTrack(t){this.local=t}
    async createOffer(){return {sdp:this.tx?sdp+'m=video 9 UDP/TLS/RTP/SAVPF 100\r\na=sendonly\r\na=rtpmap:100 H264/90000\r\n':sdp,type:'offer'}}
    async setLocalDescription(d){this.localDescription=d}
    async setRemoteDescription(d){
      this.remoteDescription=d
      if(this.tx)this.tx.currentDirection='sendonly'
      if(this.dc){
        this.ontrack({track:makeTrack('audio','model')})
        this.dc.readyState='open'
        this.dc.onopen()
        this.dc.onmessage({data:JSON.stringify({type:'session.started'})})
      }else {
        this.ontrack({track:makeTrack('audio','avatar')})
        this.ontrack({track:makeTrack('video','avatar')})
      }
    }
    close(){this.closed=true}
  }
  class Socket {
    readyState=1;bufferedAmount=0;sent=[]
    constructor(url){this.url=url;wsList.push(this);queueMicrotask(()=>this.onopen())}
    send(x){
      this.sent.push(x)
      if(this.sent.length===1)queueMicrotask(async()=>{
        await this.onmessage({data:JSON.stringify({type:'answer',sdp:answer})})
        await this.onmessage({data:'START'})
      })
    }
    close(){this.readyState=3;this.onclose?.()}
  }
  class Unit{gain={value:1};connect(n){this.connections??=[];this.connections.push(n);return n}disconnect(){}getFloatTimeDomainData(){}}
  class Work extends Unit{
    port={close(){}}
    constructor(){super();nodes.push(this)}
  }
  class Context{
    audioWorklet={addModule:async path=>{this.path=path}}
    createMediaStreamSource(stream){const u=new Unit();u.stream=stream;return u}
    createGain(){return new Unit()}
    createAnalyser(){return new Unit()}
    async resume(){this.state='running'}
    async close(){this.state='closed'}
  }
  mock(globalThis,'window',globalThis)
  mock(globalThis,'isSecureContext',true)
  mock(globalThis,'RTCPeerConnection',Peer)
  mock(globalThis,'WebSocket',Socket)
  mock(globalThis,'AudioWorkletNode',Work)
  mock(globalThis,'AudioContext',Context)
  mock(globalThis,'MediaStream',Stream)
  mock(globalThis,'navigator',{mediaDevices:{getUserMedia:async options=>{
    assert.equal(options.video,false)
    return new Stream([makeTrack('audio','mic')])
  }}})
  const media=()=>({play:async()=>{},pause(){}})
  const calls=[],events=[]
  const hooks={sound:media(),video:media(),pull:media(),frame(){},unlock(){},progress(){},
    async api(path,payload){calls.push({path,payload});return path==='anam'?{token:'once'}:path==='simli'?{token:'once',ice:[]}:path==='nuance'?{token:'nuance-once'}:{answer}},
    live:()=>events.push('live'),end:msg=>events.push(msg),caption(){}}
  return {hooks,events,nodes,pcList,wsList,calls,tracks,makeTrack}
}
for(const [mode,voiceOnly] of [['openai',false],['gemini',false],['openai',true],['gemini',true],['mirror',false]]){
  test('mock browser call lifecycle · '+mode+(voiceOnly?' voice':' with avatar'),async t=>{
    const d=devices(t),s=new Session({mode,voiceOnly,face:FACES[0].id,prompt,limit:120},d.hooks)
    t.after(()=>s.stop(true))
    await s.start()
    assert.deepEqual(d.events,['live'])
    assert.equal(!!s.view,mode==='openai')
    assert.equal(!!d.pcList.find(pc=>pc.tx),mode==='openai')
    assert.equal(d.tracks.some(t=>t.source==='camera'),false)
    assert.deepEqual(d.calls.map(c=>c.path),[...(!voiceOnly?['simli']:[]),...(mode==='mirror'?[]:[mode])])
    const mic=d.tracks.find(t=>t.source==='mic')
    await s.mute(true);assert.equal(mic.enabled,false)
    await s.mute(false);assert.equal(mic.enabled,true)
    if(!voiceOnly){
      const ws=d.wsList[0]
      assert.deepEqual(JSON.parse(ws.sent[0]),{type:'offer',sdp})
      assert.deepEqual(d.pcList[0].trans,[['audio','recvonly'],['video','recvonly']])
      assert.equal(d.hooks.video.srcObject.getTracks().length,2)
      assert.equal(d.hooks.video.muted,false)
      const input=mode==='mirror'?'mic':'raw'
      assert.ok(s.lab.sensors[input].source.connections.includes(d.nodes[0]))
      if(mode!=='mirror'){
        assert.equal(d.hooks.pull.muted,true)
        assert.ok(!s.lab.sensors.mic.source.connections.includes(d.nodes[0]))
      }
      const pcm=new ArrayBuffer(1280)
      d.nodes[0].port.onmessage({data:pcm})
      assert.equal(ws.sent[1],pcm)
      s.flush()
      assert.equal(ws.sent[2],'SKIP')
      assert.equal(s.results().skips,1)
    }else{
      assert.equal(d.hooks.sound.muted,false)
      assert.equal(d.wsList.length,0)
    }
    if(mode!=='mirror'){
      assert.equal(s.channel.label,mode==='openai'?'oai-events':'events')
      assert.equal(s.channel.sent.length,0)
      assert.equal(d.pcList.at(-1).local.source,'mic')
    }
    await s.stop()
    await s.stop()
    assert.ok(d.pcList.every(p=>p.closed))
    assert.ok(d.wsList.every(w=>w.readyState===3))
    assert.ok(mic.stopped)
    assert.equal(s.ctx.state,'closed')
    if(mode!=='mirror')assert.deepEqual(s.channel.sent,[finishCommand(mode)])
  })
}
test('Nuance SDK lifecycle uses native camera-off connection with the same prompt',async t=>{
  const d=devices(t)
  let disconnected=false,options
  const conv={user:{audioTrack:{mediaStreamTrack:d.makeTrack('audio','mic')},muteAudio(){this.muted=true},unmuteAudio(){this.muted=false}},
    avatar:{videoTrack:{attach(v){v.srcObject=new MediaStream([d.makeTrack('video','nuance')])}},
      audioTrack:{attach(a){a.srcObject=new MediaStream([d.makeTrack('audio','nuance')])}}},
    onChange(f){this.change=f},onInterfaceEvent(f){this.inter=f},
    async connect(){assert.equal(await options.token(),'nuance-once');this.change({type:'tracks-changed'});this.change({type:'avatar-presented'})},
    async disconnect(){disconnected=true}}
  d.hooks.nuanceSDK={createNuanceConversation(o){options=o;return conv}}
  const s=new Session({mode:'nuance',prompt,limit:120},d.hooks)
  t.after(()=>s.stop(true));await s.start()
  assert.equal(options.mediaDevices.cameraEnabled,false)
  assert.equal(options.maxSessionSeconds,120)
  assert.deepEqual(d.calls,[{path:'nuance',payload:{prompt}}])
  assert.deepEqual(d.events,['live'])
  assert.equal(d.hooks.video.muted,true)
  await s.mute(true)
  assert.equal(conv.user.muted,true)
  assert.ok(s.lab.sensors.mic&&s.lab.sensors.out)
  await s.stop()
  assert.ok(disconnected)
})
test('Nuance preserves the safe server diagnosis even when connect wraps the rejection',async t=>{
  const d=devices(t)
  const msg='Nuance session token (HTTP 400 · instructions_refused). Check the brief.'
  d.hooks.api=async()=>{throw new StudioRequestError(msg)}
  d.hooks.nuanceSDK={createNuanceConversation(o){
    assert.equal(o.maxSessionSeconds,60)
    return {onChange(){},onInterfaceEvent(){},disconnect(){},async connect(){
      try{await o.token()}catch{throw new Error('private SDK response')}
    }}
  }}
  const s=new Session({mode:'nuance',prompt,limit:60},d.hooks)
  t.after(()=>s.stop(true))
  await assert.rejects(s.start(),{message:msg})
  assert.deepEqual(d.events,[])
})
test('Nuance maps typed SDK failures without exposing provider error messages',()=>{
  class ApiError extends Error {}
  class MediaAccessError extends Error {}
  class JoinTimeoutError extends Error {}
  class LegalRequiredError extends Error {}
  const sdk={ApiError,MediaAccessError,JoinTimeoutError,LegalRequiredError}
  for(const [e,expected] of [
    [new MediaAccessError('private'),/microphone/],
    [new JoinTimeoutError('private'),/WebRTC/],
    [new LegalRequiredError('private'),/agreements/],
    [Object.assign(new ApiError('private'),{status:401,code:'not_authenticated'}),/single-use session token/],
    [Object.assign(new ApiError('private'),{status:429,code:'credits_spent'}),/credits_spent.*one minute/],
    [Object.assign(new ApiError('private'),{status:429,code:'capacity_unavailable',retryAfterSeconds:4}),/Retry in 4 seconds/],
    [Object.assign(new ApiError('private'),{status:503,code:'private',body:{detail:'private'}}),/HTTP 503/],
    [new Error('private'),/network/]
  ]){
    const message=nuanceConnectError(sdk,e)
    assert.match(message,expected)
    assert.doesNotMatch(message,/private/)
  }
})
test('Nuance ignores a token that arrives after cancellation',async t=>{
  const d=devices(t)
  let respond,started,joined=false
  const waitForToken=new Promise(r=>started=r)
  d.hooks.api=async()=>{started();return new Promise(r=>respond=r)}
  d.hooks.nuanceSDK={createNuanceConversation(o){
    assert.equal(o.maxSessionSeconds,150)
    return {onChange(){},onInterfaceEvent(){},disconnect(){},async connect(){await o.token();joined=true}}
  }}
  const s=new Session({mode:'nuance',prompt,limit:150},d.hooks)
  t.after(()=>s.stop(true))
  const start=assert.rejects(s.start(),{name:'AbortError'})
  await waitForToken
  await s.stop(true)
  respond({token:'discard'})
  await start
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(joined,false)
  assert.deepEqual(d.events,[])
})
test('cancelled Simli startup releases mic and does not open a model session',async t=>{
  const d=devices(t)
  let release,requested
  const trigger=new Promise(r=>requested=r)
  d.hooks.api=async path=>{assert.equal(path,'simli');requested();return new Promise(r=>release=r)}
  const s=new Session({mode:'openai',prompt,face:FACES[0].id,limit:120},d.hooks)
  const call=s.start()
  await trigger
  await s.stop(true)
  release({token:'late',ice:[]})
  await assert.rejects(call,{name:'AbortError'})
  assert.equal(d.pcList.length,0)
  assert.ok(d.tracks[0].stopped)
})

import {SpeechTurns,lemonCommands} from '../src/avatars.js'
import {returningClip,toPCM,wavPreview,frameProbe,joinSpeech} from '../src/review.js'
const liv='071b0286-4cce-4808-bee2-e642f1062de3'
const extras={...env,ANAM_API_KEY:'test-anam',LEMONSLICE_API_KEY:'test-lemon',LIVEKIT_URL:'wss://lab-room.livekit.cloud/',LIVEKIT_API_KEY:'test-pub',LIVEKIT_API_SECRET:'test-secret-no-browser'}
const callExtra=(path,data={})=>api(path,data,{env:extras})
test('GPT choices are route-specific, reject bad stored values and leave other models at their existing limits',()=>{
  const full=callOptions('openai','anam'),voice=callOptions('openai',null)
  assert.notEqual(full.key,voice.key)
  for(const value of [null,undefined,'','-1',0,'30','600.0','3601','Infinity'])assert.equal(full.read(value),120)
  assert.deepEqual(full.choices,[60,120,150,180,300,600,900,1800,3600])
  assert.equal(full.read('600'),600)
  assert.equal(voice.read('3600'),3600)
  assert.equal(callOptions('openai','simli').choices.at(-1),600)
  assert.equal(callOptions('openai','lemon').choices.at(-1),1800)
  for(const other of ['nuance','gemini','mirror']){
    const route=callOptions(other,'anam')
    assert.notEqual(route.key,full.key)
    assert.deepEqual(route.choices,[60,120,150])
  }
})
test('GPT duration estimate counts combined camera and screen time just once',()=>{
  assert.equal(liveEstimate(2),'$0.01')
  assert.equal(liveEstimate(600),'$0.50')
  assert.equal(liveEstimate(600,{both:600}),'$0.70')
  assert.equal(liveEstimate(600,{screen:60,camera:120,both:120}),'$0.60')
  assert.equal(liveEstimate(600,{both:602}),'$0.70')
})
test('Long calls warn for quiet or the final deadline. Audio and stay cannot revive an expired call',()=>{
  const timer=new CallTimer(300,1000,10000)
  assert.equal(timer.elapsed(3000,80000),70)
  assert.equal(timer.elapsed(3000,9000),2)
  assert.deepEqual(timer.check(69),{})
  assert.deepEqual(timer.check(70),{idle:true,seconds:20})
  timer.audio(.03,0,71)
  assert.deepEqual(timer.check(90),{})
  timer.audio(0,.02,150)
  assert.deepEqual(timer.check(223),{idle:true,seconds:17})
  timer.stay(225)
  assert.deepEqual(timer.check(270),{seconds:30})
  timer.stay(299)
  assert.equal(timer.check(300).end,'Time limit reached.')
  const idle=new CallTimer(600)
  idle.audio(.001,.002,60)
  idle.audio(.1,0,90)
  idle.stay(91)
  assert.match(idle.check(92).end,/90 seconds of quiet/)
  assert.deepEqual(new CallTimer(150).check(95),{})
})
test('Avatar providers receive only bounded, allowlisted durations before paid setup',async()=>{
  await simulate([{sessionToken:'once'},{sessionToken:'two'},{session_token:'three'},[]],async calls=>{
    for(const limit of ['600',null,0,-60,601,100000]){
      assert.equal((await callExtra('anam',{face:liv,limit})).code,400)
    }
    assert.equal((await api('simli',{face:FACES[0].id,limit:900})).code,400)
    assert.equal(calls.length,0)
    for(const limit of [60,3600]){
      assert.equal((await callExtra('anam',{face:liv,limit})).code,200)
      assert.equal(calls.at(-1).body.personaConfig.maxSessionLengthSeconds,limit)
    }
    assert.equal((await api('simli',{face:FACES[0].id,limit:600})).code,200)
    assert.equal(calls[2].body.maxSessionLength,600)
    assert.equal(calls[2].body.maxIdleTime,150)
  })
})
test('Anam exchanges only an external audio token and uploads a consented portrait',async()=>{
  await simulate([{sessionToken:'once',private:'no'},{id:liv},{data:[{id:liv,displayName:'Liv',imageUrl:'https://lab.anam.ai/x',videoUrl:'private'}]}],async calls=>{
    assert.equal((await callExtra('anam',{face:'wrong'})).code,400)
    assert.deepEqual((await callExtra('anam',{face:liv})).body,{token:'once'})
    assert.equal(calls[0].url,'https://api.anam.ai/v1/auth/session-token')
    assert.equal(calls[0].headers.get('Authorization'),'Bearer test-anam')
    assert.deepEqual(calls[0].body.personaConfig,{avatarId:liv,avatarModel:'cara-4.1-express',enableAudioPassthrough:true,maxSessionLengthSeconds:180})
    const photo=new FormData()
    photo.set('image',new Blob(['photo'],{type:'image/png'}),'private.png');photo.set('name','Test')
    assert.equal((await callExtra('anam/new',photo)).code,400)
    photo.set('rights','confirmed')
    assert.equal((await callExtra('anam/new',photo)).body.id,liv)
    assert.equal(calls[1].body.get('imageFile').name,'portrait.png')
    assert.equal(calls[1].body.get('displayName'),'Test')
    assert.deepEqual((await callExtra('anam/avatars')).body.faces,[{id:liv,name:'Liv',src:'https://lab.anam.ai/x'}])
  })
})
test('LiveKit issues separate, restricted grants for the same room. No private keys reach the browser',async()=>{
  const auth=(await callExtra('lemon/room')).body
  assert.equal(auth.url,'wss://lab-room.livekit.cloud')
  assert.ok(!JSON.stringify(auth).includes(extras.LIVEKIT_API_SECRET))
  assert.ok(!JSON.stringify(auth).includes(extras.LEMONSLICE_API_KEY))
  const grants=async (ticket,isAvatar)=>{
    const [header,payload,sig]=ticket.split('.')
    const v=JSON.parse(Buffer.from(payload,'base64url').toString())
    assert.equal(v.sub,isAvatar?'lemonslice':'viewer')
    assert.equal(v.iss,extras.LIVEKIT_API_KEY)
    assert.equal(v.exp-v.iat,300)
    assert.deepEqual(v.video,{room:auth.room,roomJoin:true,canSubscribe:!isAvatar,canPublish:isAvatar,canPublishData:isAvatar})
    const key=await crypto.subtle.importKey('raw',Buffer.from(extras.LIVEKIT_API_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify'])
    assert.equal(await crypto.subtle.verify('HMAC',key,Buffer.from(sig,'base64url'),Buffer.from(header+'.'+payload)),true)
  }
  await grants(auth.viewer,false)
  const form=new FormData()
  form.set('face','demo');form.set('room',auth.room)
  await simulate([{websocket_address:'wss://media.example.test/once',control_url:'do-not-forward'},{websocket_address:'wss://media.example.test/two'},{websocket_address:'wss://media.example.test/three'}],async calls=>{
    assert.deepEqual((await callExtra('lemon/start',form)).body,{socket:'wss://media.example.test/once'})
    const {url,headers,body}=calls[0]
    assert.equal(url,'https://lemonslice.com/api/liveai/sessions')
    assert.equal(headers.get('X-API-Key'),extras.LEMONSLICE_API_KEY)
    assert.equal(body.transport_type,'websocket-livekit')
    assert.equal(body.audio_sample_rate,16000)
    assert.ok(body.agent_image_url&&!body.agent_image_base64&&!body.agent_id)
    assert.equal(body.livekit_properties.livekit_url,auth.url)
    await grants(body.livekit_properties.livekit_token,true)
    form.set('face','upload');form.set('image',new Blob(['picture'],{type:'image/png'}),'test.png')
    assert.equal((await callExtra('lemon/start',form)).code,400)
    form.set('rights','confirmed')
    assert.equal((await callExtra('lemon/start',form)).code,200)
    assert.equal(calls[1].body.agent_image_base64,btoa('picture'))
    assert.ok(!calls[1].body.agent_image_url&&!calls[1].body.agent_id)
    form.set('face','agent-name');form.set('model','cwm-1')
    assert.equal((await callExtra('lemon/start',form)).code,200)
    assert.equal(calls[2].body.agent_id,'agent-name')
    assert.equal(calls[2].body.model,'cwm-1')
    assert.ok(!calls[2].body.agent_image_url&&!calls[2].body.agent_image_base64)
  })
  assert.notEqual((await callExtra('lemon/room')).body.room,auth.room)
  assert.equal((await api('lemon/room',{},{env:{...extras,LIVEKIT_URL:'wss://not-cloud.test'}})).code,400)
})
test('Simli high resolution and pre-buffered test request only the intended settings',async()=>{
  await simulate([{session_token:'ok'},[]],async calls=>{
    assert.equal((await api('simli',{face:'face',sample:true,size:123})).code,400)
    assert.equal((await api('simli',{face:'face',sample:true,size:1024})).code,200)
    assert.equal(calls[0].body.handleSilence,true)
    assert.equal(calls[0].body.streaming_width,1024)
    assert.equal(calls[0].body.streaming_height,1024)
    assert.equal(calls[0].body.maxSessionLength,30)
  })
})
test('LemonSlice packages whole 80 ms frames, commits the tail, flushes and terminates',()=>{
  const log=[],commands=lemonCommands({readyState:1,bufferedAmount:0,send:r=>log.push(JSON.parse(r))})
  const gate=new SpeechTurns(commands)
  const silence=new ArrayBuffer(1280),word=new Int16Array(640).fill(5000).buffer
  for(let i=0;i<15;i++)gate.push(silence)
  assert.equal(log.length,0)
  gate.push(word);gate.push(word);gate.push(word)
  for(let i=0;i<14;i++)gate.push(silence)
  assert.equal(log.at(-1).command,'audio_end')
  assert.equal(log.length,8)
  assert.equal(atob(log[0].audio).length,2560)
  assert.equal(atob(log[6].audio).length,1280)
  gate.push(word);gate.interrupt();commands.close()
  assert.deepEqual(log.slice(-2),[{command:'interrupt'},{command:'terminate'}])
  assert.equal(log[0].sampleRate,16000)
})
test('review resamples a mono phrase, exact WAV bytes, excludes silence, bounds memory',async()=>{
  const src={sampleRate:16000,numberOfChannels:2,length:3200,getChannelData:k=>new Float32Array(3200).fill(k?.25:.75)}
  const pcm=toPCM(src)
  assert.equal(pcm.length,6400)
  assert.equal(new DataView(pcm.buffer).getInt16(0,true),16384)
  const wav=Buffer.from(await wavPreview(pcm).arrayBuffer())
  assert.equal(wav.readUInt32LE(24),16000)
  assert.equal(wav.readUInt32LE(40),pcm.length)
  assert.deepEqual(wav.subarray(44),Buffer.from(pcm))
  assert.throws(()=>toPCM({...src,getChannelData:()=>new Float32Array(3200)}))
  assert.equal(joinSpeech([new ArrayBuffer(3200)]),null)
  assert.equal(joinSpeech(Array(70).fill(pcm.buffer)).length,320000)
})
test('clip review finalizes on stop without closing tracks, measures presentation only',async t=>{
  const d=devices(t),original=globalThis.MediaRecorder
  t.after(()=>{if(original)globalThis.MediaRecorder=original;else delete globalThis.MediaRecorder})
  globalThis.MediaRecorder=class{
    state='inactive';mimeType='video/webm'
    start(){this.state='recording'}
    stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob(['clip'])});this.onstop()})}
  }
  const a=d.makeTrack('audio','avatar'),v=d.makeTrack('video','avatar')
  assert.throws(()=>returningClip(new MediaStream([v])))
  const c=returningClip(new MediaStream([a,v]))
  assert.equal(await (await c.stop()).text(),'clip')
  assert.equal((await c.stop()).size,4)
  assert.ok(!a.stopped&&!v.stopped)
  let emit,dropped=5,cancelled
  const q=frameProbe({videoWidth:768,videoHeight:768,getVideoPlaybackQuality:()=>({droppedVideoFrames:dropped}),
    requestVideoFrameCallback:f=>{emit=f;return 123},cancelVideoFrameCallback:i=>{cancelled=i}})
  emit(10,{presentedFrames:10});emit(1010,{presentedFrames:35});dropped=7
  assert.deepEqual(q.read(),{width:768,height:768,fps:25,dropped:2})
  q.stop();assert.equal(cancelled,123)
})

function mockAvatar(d,renderer){
  const audio=d.makeTrack('audio','avatar'),video=d.makeTrack('video','avatar')
  const sent=[],events=[],commands=[]
  d.hooks.video.id='video'
  if(renderer==='anam'){
    const listeners={}
    d.disconnectAnam=()=>listeners.end()
    d.hooks.anamSDK={AnamEvent:{SESSION_READY:'ready',CONNECTION_CLOSED:'end',AUDIO_STREAM_STARTED:'a',VIDEO_STREAM_STARTED:'v'},createClient:(token,flags)=>{
      assert.equal(token,'once')
      assert.equal(flags.disableInputAudio,true)
      return {
        addListener:(k,fn)=>{listeners[k]=fn},
        async streamToVideoElement(id){
          assert.equal(id,'video')
          d.hooks.video.srcObject=new MediaStream([video,audio])
          listeners.a(new MediaStream([audio]));listeners.v({getVideoTracks:()=>[video]});listeners.ready()
        },
        createAgentAudioInputStream(opts){
          assert.deepEqual(opts,{encoding:'pcm_s16le',channels:1,sampleRate:16000})
          return {sendAudioChunk:c=>sent.push(Buffer.from(c)),endSequence:()=>events.push('end')}
        },
        interruptPersona:()=>events.push('interrupt'),
        async stopStreaming(){events.push('stop');listeners.end()}
      }
    }}
  }
  if(renderer==='lemon'){
    d.hooks.liveKitSDK={RoomEvent:{TrackSubscribed:'track',Disconnected:'exit',ParticipantDisconnected:'gone'},Room:class{
      on(k,f){this[k]=f;return this}
      async connect(url,token){
        assert.equal(url,'wss://example.livekit.cloud');assert.equal(token,'viewer')
        this.track({kind:'audio',mediaStreamTrack:d.makeTrack('audio','wrong')},null,{identity:'someone'})
        this.track({kind:'video',mediaStreamTrack:video},null,{identity:'lemonslice'})
        assert.equal(d.hooks.video.srcObject,undefined)
        this.track({kind:'audio',mediaStreamTrack:audio},null,{identity:'lemonslice'})
      }
      async disconnect(){events.push('stop');this.exit()}
    }}
    globalThis.WebSocket=class{
      readyState=1;bufferedAmount=0
      constructor(url){assert.equal(url,'wss://avatar.example.test');queueMicrotask(()=>this.onopen())}
      send(wire){const e=JSON.parse(wire);commands.push(e.command)
        if(e.command==='audio')sent.push(Buffer.from(e.audio,'base64'))
        else events.push(e.command)}
      close(){events.push('close');this.readyState=3;this.onclose()}
    }
    d.hooks.api=async (path,payload)=>{
      d.calls.push({path,payload})
      if(path==='lemon/room')return {room:'room',url:'wss://example.livekit.cloud',viewer:'viewer'}
      if(path==='lemon/start'){
        assert.equal(payload.get('room'),'room');assert.equal(payload.get('face'),'demo')
        return {socket:'wss://avatar.example.test'}
      }
      return {answer}
    }
  }
  return {sent,events,commands}
}
for(const early of [false,true]){
  test('Anam → GPT voice uses the same session and deadline · '+(early?'early close':'video time reached'),async t=>{
    const d=devices(t),out=mockAvatar(d,'anam')
    d.hooks.voiceOnly=()=>d.events.push('voice')
    const s=new Session({mode:'openai',renderer:'anam',face:liv,limit:600,anamLimit:180,prompt,gestures:true},d.hooks)
    t.after(()=>s.stop(true))
    await s.start()
    const mic=s.mic.getAudioTracks()[0],model=s.h.pull.srcObject,peer=s.peers[0],timer=s.timer
    assert.equal(d.calls[0].payload.limit,180)
    assert.deepEqual(d.calls.map(c=>c.path),['anam','openai'])
    const screen=d.makeTrack('video','screen')
    navigator.mediaDevices.getDisplayMedia=async()=>new MediaStream([screen])
    await s.view.start('screen')
    assert.equal(s.view.source,'screen')
    let now=early?148:179
    timer.elapsed=()=>now
    timer.audio(.03,0,80);timer.audio(0,.02,145)
    s.checkTime()
    assert.equal(s.avatar,true)
    if(early)d.disconnectAnam()
    else{now=180;s.checkTime()}
    assert.equal(s.avatar,false)
    assert.equal(s.results().voiceFrom,now)
    assert.equal(s.h.sound.srcObject,model)
    assert.equal(s.h.sound.muted,false)
    assert.equal(s.h.video.srcObject,null)
    assert.equal(s.h.pull.srcObject,null)
    assert.equal(s.lab.sensors.out.track.source,'model')
    assert.equal(s.lab.sensors.raw,undefined)
    assert.equal(s.view.sender.track,screen)
    assert.equal(s.view.trackSignals,false)
    assert.ok(!mic.stopped&&!screen.stopped)
    assert.equal(s.peers[0],peer)
    assert.equal(s.timer,timer)
    d.disconnectAnam()
    d.nodes[0].port.onmessage({data:new Int16Array(640).fill(1700).buffer})
    assert.equal(out.sent.length,0)
    assert.deepEqual(out.events,['stop'])
    assert.deepEqual(d.events,['live','voice'])
    assert.equal(d.calls.length,2)
    now=600;s.checkTime()
    assert.equal(d.events.at(-1),'Time limit reached.')
    await s.stop(true)
    assert.deepEqual(out.events,['stop'])
    assert.ok(mic.stopped&&screen.stopped&&peer.closed)
  })
}
test('Choosing the whole call never silently keeps GPT active after Anam ends',async t=>{
  const d=devices(t)
  mockAvatar(d,'anam')
  const s=new Session({mode:'openai',renderer:'anam',face:liv,limit:600,prompt},d.hooks)
  t.after(()=>s.stop(true));await s.start()
  assert.equal(d.calls[0].payload.limit,600)
  d.disconnectAnam()
  assert.match(d.events.at(-1),/Anam disconnected/)
  assert.equal(s.voiceFrom,undefined)
})
test('Quiet GPT call releases Anam, mic and voice without starting another session',async t=>{
  const d=devices(t),out=mockAvatar(d,'anam'),warnings=[]
  const s=new Session({mode:'openai',renderer:'anam',face:liv,limit:600,prompt},d.hooks)
  d.hooks.end=msg=>{d.events.push(msg);s.stop(true)}
  d.hooks.countdown=status=>warnings.push(status)
  t.after(()=>s.stop(true));await s.start()
  s.timer.elapsed=()=>70;s.checkTime()
  assert.deepEqual(warnings.at(-1),{idle:true,seconds:20})
  s.timer.elapsed=()=>91;s.checkTime()
  assert.match(d.events.at(-1),/90 seconds of quiet/)
  assert.ok(s.stopped&&s.peers[0].closed&&s.mic.getAudioTracks()[0].stopped)
  assert.deepEqual(out.events,['stop'])
  assert.equal(d.calls.length,2)
})
for(const renderer of ['anam','lemon']){
  for(const mode of ['openai','gemini','mirror']){
    test('browser session · '+mode+' → '+renderer+' · receives only avatar tracks, interrupts, stops',async t=>{
      const d=devices(t),out=mockAvatar(d,renderer)
      const s=new Session({renderer,mode,face:renderer==='anam'?liv:'demo',limit:60,prompt},d.hooks)
      t.after(()=>s.stop(true))
      await s.start()
      assert.deepEqual(d.events,['live'])
      assert.deepEqual(s.returnedMedia().getTracks().map(t=>t.source),['avatar','avatar'])
      assert.deepEqual(d.calls.map(c=>c.path),[...(renderer==='anam'?['anam']:['lemon/room','lemon/start']),...(mode==='mirror'?[]:[mode])])
      assert.equal(s.lab.sensors.out.track.source,'avatar')
      if(mode!=='mirror')assert.equal(d.hooks.pull.muted,true)
      for(let i=0;i<3;i++)d.nodes[0].port.onmessage({data:new Int16Array(640).fill(2500).buffer})
      for(let i=0;i<10;i++)d.nodes[0].port.onmessage({data:new ArrayBuffer(1280)})
      assert.equal(Buffer.concat(out.sent).length,11*1280)
      assert.deepEqual(out.events,[renderer==='anam'?'end':'audio_end'])
      s.flush()
      await s.stop()
      assert.deepEqual(out.events,renderer==='anam'?['end','interrupt','end','stop']:['audio_end','interrupt','terminate','close','stop'])
      assert.equal(s.results().skips,1)
      assert.deepEqual(d.events,['live'])
    })
  }
}
for(const renderer of ['simli','lemon','anam']){
  test('sync test · '+renderer+' sends one identical PCM take with microphone and voice models off',async t=>{
    const d=devices(t),out=mockAvatar(d,renderer)
    const pcm=new Uint8Array(15980).map((_,i)=>i%241)
    d.hooks.samplePCM=pcm
    const s=new Session({renderer,mode:'sync',face:renderer==='anam'?liv:renderer==='lemon'?'demo':FACES[0].id,limit:10,direct:true},d.hooks)
    t.after(()=>s.stop(true))
    await s.start()
    assert.ok(!d.tracks.some(k=>k.source==='mic'||k.source==='model'))
    assert.equal(d.nodes.length,0)
    assert.ok(s.returnedMedia())
    await new Promise(r=>setTimeout(r,790))
    const chunks=renderer==='simli'?d.wsList[0].sent.slice(1):out.sent
    assert.deepEqual(Buffer.concat(chunks),Buffer.from(pcm))
    if(renderer==='simli'){
      assert.match(d.wsList[0].url,/enableSFU=false/)
      assert.equal(d.calls[0].payload.sample,true)
    }else assert.deepEqual(out.events,[renderer==='anam'?'end':'audio_end'])
    await s.stop()
  })
}
test('a late LemonSlice session is explicitly terminated after cancellation',async t=>{
  const d=devices(t),out=mockAvatar(d,'lemon')
  const original=d.hooks.api
  let mark,release
  const hold=new Promise(r=>mark=r)
  d.hooks.api=async (path,data)=>{
    if(path!=='lemon/start')return original(path,data)
    mark()
    return new Promise(r=>release=r)
  }
  const s=new Session({renderer:'lemon',mode:'mirror',face:'demo',limit:60},d.hooks)
  const started=s.start()
  await hold
  await s.stop(true)
  release({socket:'wss://avatar.example.test'})
  await assert.rejects(started,{name:'AbortError'})
  assert.deepEqual(out.events,['stop','terminate','close'])
})

import {FaceDirector,phraseCue,phrasePlan,phraseTiming} from '../src/expression.js'
import {playLemonTake,promptPort} from '../src/avatars.js'

test('whole-face direction follows phrases, including Chinese, and avoids simple negations',()=>{
  for(const [text,cue] of [
    ['I’m sorry those hurt.','concerned'],['Good news, we still have them!','happy'],['Good news, you can return them!','happy'],
    ['Would you prefer noise cancellation?','curious'],['There is no good news.',null],
    ['That is not great.',null],['Model 123 costs $249.',null],
    ['很抱歉，这个没货了。','concerned'],['好消息，还有一个。','happy'],
    ['别担心。','supportive'],['What matters most to you?','curious'],
    ['Thank you for explaining.','warm'],['我建议另外一个。','supportive']
  ])assert.equal(phraseCue(text),cue,text)
  assert.equal(phraseCue('Good news and more details',12),null)
})
test('pause detection times the emotional pivot, permits correction and handles a missing pause',()=>{
  const arr=new Int16Array(6*16000)
  arr.fill(5600,8000,35200);arr.fill(4800,47200,81600)
  const t=phraseTiming(new Uint8Array(arr.buffer))
  assert.equal(t.start,.5);assert.equal(t.detected,true)
  assert.ok(Math.abs(t.shift-47200/16000)<=.02,'within one 20 ms analysis frame of second onset')
  assert.deepEqual(phrasePlan('relief',t),[{tag:'concerned',at:.44},{tag:'happy',at:t.shift}])
  assert.equal(phrasePlan('discovery',{...t,shift:3.15})[1].at,3.15)
  assert.deepEqual(phrasePlan('lips',t),[])
  arr.fill(4400)
  assert.equal(phraseTiming(new Uint8Array(arr.buffer)).detected,false)
})
test('Anam direction sets speaking and idle notes only in the match condition',async()=>{
  await simulate([{sessionToken:'a'},{sessionToken:'b'}],async calls=>{
    await callExtra('anam',{face:liv,faceMode:'match',intensity:'natural'})
    await callExtra('anam',{face:liv,faceMode:'default'})
    const notes=calls[0].body.personaConfig.directorNotes
    assert.equal(notes.expressivity,.58)
    assert.ok(notes.customStylePrompt.includes('eyebrows')&&notes.customIdlingStylePrompt.includes('Listening'))
    assert.ok(!notes.presetStyle&&!calls[1].body.personaConfig.directorNotes)
  })
})
test('agent captions only, split words, delayed speech, interruptions and no stale replay',()=>{
  const cues=[]
  let t=0
  const s=new Session({mode:'openai',renderer:'anam',faceMode:'match'},{caption(){}})
  s.director=new FaceDirector(s,{cue:tag=>cues.push(tag)},()=>t)
  s.captions.ingest({type:'session.input_transcript.delta',delta:"I'm sorry"})
  s.director.begin()
  assert.deepEqual(cues,[])
  s.captions.ingest({type:'session.output_transcript.delta',delta:'I’m so',start_ms:500})
  s.captions.ingest({type:'session.output_transcript.delta',delta:'rry.',start_ms:640})
  assert.deepEqual(cues,['concerned'])
  t=1200
  s.captions.ingest({type:'session.output_transcript.delta',delta:' Good news!',start_ms:1620})
  t=2450
  s.captions.ingest({type:'session.output_transcript.delta',delta:' Hello.',start_ms:5})
  assert.deepEqual(cues,['concerned','happy'])
  s.director.cancel()
  s.captions.ingest({type:'session.output_transcript.delta',delta:' Hello.',start_ms:1800})
  t=3000;s.director.begin()
  assert.deepEqual(cues,['concerned','happy'])
  s.director.finish();t=3400
  s.captions.ingest({event_type:'output.transcript.start',transcript_id:1,source:'model'})
  s.captions.ingest({event_type:'output.transcript.delta',transcript_id:1,text:'Good news!',transcription_type:'interim'})
  s.captions.ingest({event_type:'output.transcript.delta',transcript_id:1,text:'What matters most?'})
  t=3550;s.director.begin()
  assert.deepEqual(cues,['concerned','happy','curious'])
  assert.ok(!JSON.stringify(s.director.report()).includes('Good news'))
})
test('SDK receives timed Anam cues inside one PCM sequence, identical media when disabled',async t=>{
  const d=devices(t),out=mockAvatar(d,'anam'),init=d.hooks.anamSDK.createClient
  const sent=[]
  d.hooks.anamSDK.createClient=(...args)=>({...init(...args),sendDataMessage:m=>sent.push(JSON.parse(m))})
  d.hooks.samplePCM=new Uint8Array(32000).map((_,i)=>i%199)
  const plan=[{tag:'concerned',at:.12},{tag:'happy',at:.65}]
  for(const mode of ['match','default']){
    const s=new Session({mode:'sync',renderer:'anam',face:liv,faceMode:mode,plan,limit:5},d.hooks)
    t.after(()=>s.stop(true))
    await s.start()
    await new Promise(r=>setTimeout(r,800))
    const pcm=Buffer.concat(out.sent.splice(0))
    assert.deepEqual(pcm,Buffer.from(d.hooks.samplePCM))
    assert.equal(s.director.history.length,mode==='match'?2:0)
    await s.stop(true)
  }
  assert.deepEqual(sent,plan.map(({tag,at})=>({message_type:'director_note_cue',cue:{tag},at_seconds:at})))
})
test('Anam requests an immediate cue only when a live agent voice is active',async t=>{
  const d=devices(t),out=mockAvatar(d,'anam'),init=d.hooks.anamSDK.createClient,requests=[]
  d.hooks.anamSDK.createClient=(...args)=>({...init(...args),sendDataMessage:m=>requests.push(JSON.parse(m))})
  const s=new Session({mode:'openai',renderer:'anam',face:liv,faceMode:'match',limit:30},d.hooks)
  t.after(()=>s.stop(true))
  await s.start()
  await s.channel.onmessage({data:JSON.stringify({type:'session.output_transcript.delta',delta:"I'm sorry that hurt."})})
  assert.equal(requests.length,0)
  d.nodes[0].port.onmessage({data:new Int16Array(640).fill(3000).buffer})
  assert.equal(out.sent.length,1)
  assert.deepEqual(requests,[{message_type:'director_note_cue',cue:{tag:'concerned'},in_seconds:0}])
  assert.equal(s.results().cues.failures,0)
})
test('CWM direction enables the action engine and control data only, never viewer media',async()=>{
  const auth=(await callExtra('lemon/room',{direction:true,model:'cwm-1'})).body
  const grants=JSON.parse(Buffer.from(auth.viewer.split('.')[1],'base64url')).video
  assert.ok(grants.canSubscribe&&grants.canPublishData&&!grants.canPublish)
  const form=new FormData()
  form.set('room',auth.room);form.set('face','demo');form.set('faceMode','match');form.set('model','cwm-1')
  await simulate([{websocket_address:'wss://example.test'}],async calls=>{
    assert.equal((await callExtra('lemon/start',form)).code,200)
    assert.equal(calls[0].body.action_engine,'natural')
    assert.equal(calls[0].body.agent_prompt,undefined)
    assert.equal(calls[0].body.agent_idle_prompt,undefined)
  })
})
test('CWM listening messages contain only speech state and approved actions',async t=>{
  const d=devices(t);mockAvatar(d,'lemon')
  const sdk=d.hooks.liveKitSDK,packets=[]
  sdk.Room=class extends sdk.Room{
    localParticipant={publishData:(bytes,opts)=>packets.push({msg:JSON.parse(new TextDecoder().decode(bytes)),opts})}
  }
  const s=new Session({mode:'gemini',renderer:'lemon',face:'demo',avatarModel:'cwm-1',faceMode:'match',limit:60},d.hooks)
  t.after(()=>s.stop(true));await s.start()
  let n=0;s.director.now=()=>n
  s.director.mic(.1);n=140;s.director.mic(.1);n=260;s.director.mic(.12)
  n=500;s.director.mic(0);n=750;s.director.mic(0)
  s.director.begin();s.director.transcript('Would you like a pair?')
  s.flush()
  assert.deepEqual(packets.map(p=>p.msg),[{state:'speaking'},{state:'idle'},{action:'raise_eyebrow'},{action:'clear_action'}])
  assert.deepEqual(packets.map(p=>p.opts.topic),['ls.user-state','ls.user-state','ls.action','ls.action'])
  assert.ok(packets.every(p=>p.opts.reliable&&p.opts.destinationIdentities[0]==='lemonslice'))
  assert.ok(!JSON.stringify(packets).includes('pair'))
})
test('LemonSlice prompt changes stay bound to a short-lived session, tab and fixed vocabulary',async()=>{
  const auth=(await callExtra('lemon/room')).body
  const form=new FormData()
  form.set('room',auth.room);form.set('face','demo');form.set('faceMode','match');form.set('model','default')
  await simulate([{session_id:'direct-test-7',websocket_address:'wss://example.test'},{success:true}],async calls=>{
    const result=await callExtra('lemon/start',form)
    assert.equal(result.body.promptControl,true)
    assert.ok(!JSON.stringify(result).includes('direct-test-7'))
    const body={tag:'concerned',room:auth.room}
    assert.equal((await api('lemon/cue',body,{env:extras,tab:crypto.randomUUID()})).code,409)
    assert.equal((await callExtra('lemon/cue',{...body,tag:'outside the allowed set'})).code,400)
    assert.equal((await callExtra('lemon/cue',body)).body.accepted,true)
    assert.equal(calls[1].url,'https://lemonslice.com/api/liveai/sessions/direct-test-7/control')
    assert.equal(calls[1].body.event,'update-agent-prompt')
    assert.ok(calls[1].body.agent_prompt.includes('brows'))
    await callExtra('lemon/room')
    assert.equal((await callExtra('lemon/cue',body)).code,409)
  })
})
test('motion failures leave the audio stream intact and are reported separately',async()=>{
  const sent=[],s={cfg:{faceMode:'match'}}
  const d=new FaceDirector(s,{cue:()=>{throw new Error('unavailable')}})
  const turn=new SpeechTurns({audio:p=>sent.push(p)},false,d)
  d.transcript('Good news!')
  turn.push(new Int16Array(640).fill(1000).buffer)
  assert.equal(sent.length,1);assert.equal(d.report().failures,1)
  const tags=[],waiters=[]
  const port=promptPort({api:async(_,body)=>{tags.push(body.tag);await new Promise(r=>waiters.push(r))}},'test')
  const pending=port.cue('curious')
  await port.cue('warm');await port.cue('happy')
  waiters.shift()();await new Promise(r=>setImmediate(r));waiters.shift()();await pending
  assert.deepEqual(tags,['curious','happy'])
})
test('LemonSlice schedules each cue near its PCM block and stops queued playback on cancellation',()=>{
  let ms=0,queue=[]
  const events=[],blocks=[],s={cfg:{faceMode:'match'},turns:{out:{audio:p=>blocks.push(p),end:()=>events.push('end')}}}
  s.director=new FaceDirector(s,{cue:tag=>events.push([tag,blocks.length])})
  const pcm=new Uint8Array(96000).map((_,i)=>i%159)
  const run=()=>playLemonTake(s,pcm,[{tag:'concerned',at:0},{tag:'happy',at:1.6}],()=>ms,(f,t)=>queue.push(()=>{ms+=t;f()}))
  run()
  assert.deepEqual(events,[['concerned',0]])
  while(queue.length)queue.shift()()
  assert.deepEqual(events,[['concerned',0],['happy',20],'end'])
  assert.deepEqual(Buffer.concat(blocks),Buffer.from(pcm))
  run();s.stopped=true;const len=blocks.length
  while(queue.length)queue.shift()()
  assert.equal(blocks.length,len)
})

test('v6 ships private dual display controls, a separate model worker and a self-contained practice tab',async()=>{
  const home=await studio.fetch(new Request(site+'/'))
  assert.match(home.headers.get('permissions-policy'),/camera=\(self\), display-capture=\(self\)/)
  assert.doesNotMatch(home.headers.get('content-security-policy'),/jsdelivr/)
  const wk=await studio.fetch(new Request(site+'/gesture-worker.js'))
  assert.match(wk.headers.get('content-security-policy'),/default-src 'none'/)
  assert.match(wk.headers.get('content-security-policy'),/tasks-vision@1.5.0/)
  const html=await home.text()
  for(const id of ['selfView','screenView','combinedView','gestures','sharePanel','camera','screen','stopView','stopShare','briefPreset'])assert.ok(html.includes('id="'+id+'"'))
  const practice=await (await studio.fetch(new Request(site+'/practice.html'))).text()
  assert.doesNotMatch(practice,/<script|http[s]?:|src=|api\/|localStorage/i)
  assert.match(practice,/Week 2/)
  assert.doesNotMatch(read('src/app.js'),/Studio v4|v4 Terminal|Week 2|Street scene|Studio shot/)
})
test('GPT-Live receives the H264 offer and allowed eagerness, no automatic Responses calls',async()=>{
  const description=sdp+'m=video 9 UDP/TLS/RTP/SAVPF 110\r\na=rtpmap:110 H264/90000\r\na=sendonly\r\n'
  await simulate([{transport:{sdp:answer}}],async calls=>{
    assert.equal((await api('openai',{prompt,sdp:description,eagerness:'invalid'})).code,400)
    assert.equal((await api('openai',{prompt,sdp:description,eagerness:'low'})).code,200)
    assert.equal(calls.length,1)
    assert.equal(calls[0].body.session.speech_eagerness,'low')
    assert.equal(calls[0].body.session.delegation,undefined)
    assert.equal(calls[0].body.transport.sdp,description)
  })
})
test('camera and screen attach only to GPT after a click, with separate audio, correct instructions and no input in clips',async t=>{
  const d=devices(t)
  mockAvatar(d,'anam')
  const sent=[],setup=d.hooks.anamSDK.createClient
  d.hooks.anamSDK.createClient=(...args)=>({...setup(...args),sendDataMessage:v=>sent.push(JSON.parse(v))})
  let gesture,tracking=false
  d.hooks.selfView={play:async()=>{},pause(){}}
  d.hooks.watchGestures=(element,fn)=>{tracking=true;gesture=fn;return ()=>{tracking=false}}
  const s=new Session({renderer:'anam',mode:'openai',face:liv,faceMode:'match',gestures:true,limit:60,prompt,eagerness:'low'},d.hooks)
  t.after(()=>s.stop(true))
  await s.start()
  const connection=d.pcList.at(-1)
  assert.deepEqual(connection.trans,[['video','sendonly']])
  assert.match(d.calls.at(-1).payload.sdp,/H264/)
  assert.equal(d.calls.at(-1).payload.eagerness,'low')
  assert.equal(s.channel.sent.length,0)
  const camera=d.makeTrack('video','camera'),screen=d.makeTrack('video','screen')
  const extra=d.makeTrack('audio','system')
  let cam=0,desk=0
  navigator.mediaDevices.getUserMedia=async o=>{cam++;assert.equal(o.audio,false);return new MediaStream([camera])}
  navigator.mediaDevices.getDisplayMedia=async o=>{desk++;assert.equal(o.audio,false);return new MediaStream([screen,extra])}
  await s.view.start('camera')
  assert.equal(cam,1)
  assert.ok(tracking)
  assert.equal(connection.tx.sender.track,camera)
  assert.equal(d.hooks.selfView.srcObject.getTracks()[0],camera)
  assert.equal(s.channel.sent[0].type,'session.instructions.append')
  assert.match(s.channel.sent[0].content,/live camera/)
  assert.deepEqual(s.returnedMedia().getTracks().map(t=>t.source),['avatar','avatar'])
  gesture('smile')
  assert.deepEqual(sent,[{message_type:'director_note_cue',cue:{tag:'warm'},in_seconds:0}])
  assert.equal(s.results().cues.requests.at(-1).source,'camera')
  assert.equal(s.results().vision.requested,1)
  await s.view.start('camera')
  assert.equal(cam,1)
  assert.equal(desk,0)
  await s.mute(true)
  assert.equal(camera.enabled,true)
  await s.view.stop()
  assert.equal(camera.stopped,true)
  assert.equal(tracking,false)
  assert.equal(connection.tx.sender.track,null)
  assert.equal(d.hooks.selfView.srcObject,null)
  assert.match(s.channel.sent[1].content,/historical/)
  await s.mute(false)
  await s.view.start('screen')
  assert.equal(extra.stopped,true)
  assert.equal(tracking,false)
  assert.equal(desk,1)
  assert.match(s.channel.sent[2].content,/untrusted data/)
  assert.equal(connection.tx.sender.track,screen)
  gesture('brows')
  assert.equal(sent.length,1)
  assert.equal(s.view.summary.gestures,1)
  screen.onended()
  await new Promise(r=>setImmediate(r))
  assert.equal(screen.stopped,true)
  assert.deepEqual(connection.tx.sender.changes,[camera,null,screen,null])
  assert.equal(s.stopped,false)
  assert.equal(connection.local.enabled,true)
  assert.equal(s.channel.sent.length,4)
  assert.equal(new Set(s.channel.sent.map(e=>e.event_id)).size,4)
  assert.ok(s.channel.sent.every(e=>e.delegation_id===null))
  assert.equal(d.calls.length,2)
  assert.doesNotMatch(JSON.stringify(s.results()),/srcObject|faceLandmarks|pitch|data:image|mouthSmile/)
})
test('a late permission result cannot send frames after cancellation or session end',async t=>{
  const d=devices(t),s=new Session({mode:'openai',voiceOnly:true,limit:30,prompt},d.hooks)
  t.after(()=>s.stop(true));await s.start()
  const sender=d.pcList[0].tx.sender
  for(const kind of ['camera','screen']){
    const track=d.makeTrack('video',kind)
    let decide
    const open=()=>new Promise(resolve=>{decide=()=>resolve(new MediaStream([track]))})
    navigator.mediaDevices.getUserMedia=open
    navigator.mediaDevices.getDisplayMedia=open
    const starting=s.view.start(kind)
    if(kind==='camera')await s.view.stop()
    else await s.stop(true)
    decide()
    await starting
    assert.equal(track.stopped,true)
    assert.deepEqual(sender.changes,[])
  }
})
test('capture failure, user denial and an unnegotiated video sender keep the microphone running',async t=>{
  const d=devices(t),s=new Session({mode:'openai',voiceOnly:true,limit:30,prompt},d.hooks)
  t.after(()=>s.stop(true));await s.start()
  const denied=async()=>{throw Object.assign(new Error('PRIVATE'),{name:'NotAllowedError'})}
  navigator.mediaDevices.getUserMedia=denied
  await s.view.start('camera')
  assert.match(s.view.note,/denied/)
  assert.doesNotMatch(s.view.note,/PRIVATE/)
  const failed=d.makeTrack('video','screen')
  navigator.mediaDevices.getDisplayMedia=async()=>new MediaStream([failed])
  s.view.sender.replaceTrack=async()=>{throw new Error('PRIVATE')}
  await s.view.start('screen')
  assert.equal(failed.stopped,true)
  assert.equal(s.view.source,null)
  assert.equal(s.stopped,false)
  assert.deepEqual(s.channel.sent,[])
  assert.equal(s.mic.getAudioTracks()[0].enabled,true)
  const off=new LiveView(s,{currentDirection:'inactive',sender:s.view.sender})
  assert.equal(off.sender,null)
  assert.equal(reserveView({addTransceiver(){throw new Error()}}),null)
})
test('stopping the call immediately releases an active camera even if network close is delayed',async t=>{
  const d=devices(t),s=new Session({mode:'openai',voiceOnly:true,limit:30,prompt},d.hooks)
  t.after(()=>s.stop(true));await s.start()
  const track=d.makeTrack('video','private')
  navigator.mediaDevices.getUserMedia=async()=>new MediaStream([track])
  await s.view.start('camera')
  const cleanup=s.stop()
  assert.equal(track.stopped,true)
  assert.equal(track.enabled,false)
  await cleanup
  assert.equal(s.view.sender.track,null)
  assert.equal(d.pcList[0].closed,true)
})
test('gesture thresholds reject flicker and held repeats and require a full nod',()=>{
  const filter=new GestureFilter(),signals=[]
  const put=(time,smile=0,brows=0,pitch=.45)=>{const tag=filter.update({smile,brows,pitch},time);if(tag)signals.push(tag)}
  put(0,.9);put(115);put(215,.8);put(330,.8);put(460,.8);put(880,.8);put(990)
  assert.deepEqual(signals,['smile'])
  put(1200,.85);put(1460,.85);put(1820);put(2150);put(2550)
  put(2900,0,.8);put(3180,0,.8);put(3750,0,.9)
  assert.deepEqual(signals,['smile','brows'])
  put(6000);put(6180,0,0,.55);put(6290,0,0,.59);put(6440)
  put(8880);put(8980,0,0,.55);filter.update(null,9170);put(9230)
  assert.deepEqual(signals,['smile','brows','nod'])
})
test('listening reactions yield to captions and speech, support opt-out, and never include user imagery',()=>{
  let time=0
  const tags=[],s={cfg:{mode:'openai',faceMode:'match'},ready:0}
  const dir=new FaceDirector(s,{listen:v=>tags.push(v),release:()=>tags.push('reset'),cue:v=>tags.push(v)},()=>time)
  assert.equal(dir.visual('nod'),'supportive')
  assert.equal(dir.visual('smile'),undefined)
  time=2600
  dir.transcript('Good news!')
  assert.equal(dir.visual('brows'),undefined)
  dir.begin()
  time=4000
  assert.equal(dir.visual('brows'),undefined)
  dir.finish()
  time=4600;assert.equal(dir.visual('smile'),undefined)
  time=5200;assert.equal(dir.visual('brows'),'curious')
  dir.resetView()
  assert.deepEqual(tags,['supportive','reset','happy','curious','reset'])
  s.cfg.mode='gemini';time=8800;assert.equal(dir.visual('smile'),undefined)
  const baseline=new FaceDirector({cfg:{mode:'openai',faceMode:'default'}},{listen:v=>tags.push(v)})
  assert.equal(baseline.visual('smile'),undefined)
  assert.equal(dir.history.length,3)
})
test('worker interface reduces synthetic landmarks to movement values and closes every frame',async()=>{
  const messages=[],urls=[]
  const face=Array.from({length:468},()=>({x:.5,y:.3}))
  face[152].y=.8;face[1].y=.55
  const context={self:{postMessage:x=>messages.push(x)},importScripts:path=>urls.push(path),
    Vision:{FilesetResolver:{forVisionTasks:async path=>urls.push(path)},FaceLandmarker:{createFromOptions:async(_,options)=>{
      assert.equal(options.runningMode,'VIDEO')
      return {detectForVideo:()=>({faceLandmarks:[face],faceBlendshapes:[{categories:[
        {categoryName:'mouthSmileRight',score:.91},{categoryName:'mouthSmileLeft',score:.85}]}]})}
    }}}}
  vm.runInNewContext(read('src/gesture-worker.js'),context)
  await new Promise(r=>setImmediate(r))
  let closed=false
  context.self.onmessage({data:{frame:{close:()=>{closed=true}},time:500}})
  assert.equal(closed,true)
  assert.equal(messages[0].ready,true)
  const result=JSON.parse(JSON.stringify(messages[1]))
  assert.ok(Math.abs(result.sample.pitch-.5)<1e-8)
  assert.deepEqual({...result.sample,pitch:.5},{pitch:.5,smile:.85,brows:0})
  assert.equal(result.time,500)
  assert.equal(urls.length,2)
})
test('flagship idle cues are confined to the current room and use fixed idle prompts',async()=>{
  const auth=(await callExtra('lemon/room')).body
  const form=new FormData()
  form.set('room',auth.room);form.set('face','demo');form.set('faceMode','match');form.set('model','default')
  await simulate([{session_id:'test-control-5',websocket_address:'wss://example.test'},{success:true}],async calls=>{
    await callExtra('lemon/start',form)
    const control={room:auth.room,tag:'supportive',idle:true}
    assert.equal((await callExtra('lemon/cue',{...control,tag:'arbitrary text'})).code,400)
    assert.equal((await callExtra('lemon/cue',control)).code,200)
    assert.equal(calls[1].body.event,'update-idle-prompt')
    assert.match(calls[1].body.idle_prompt,/nod/)
    assert.equal(calls[1].body.agent_prompt,undefined)
  })
})

function fakeCanvas(d){
  const draws=[],clears=[],pairs=[]
  const canvas={
    getContext(){return {canvas,fillRect(){},clearRect:(...args)=>clears.push(args),drawImage:(...args)=>draws.push(args)}},
    captureStream(rate){
      assert.equal(rate,12)
      const track=d.makeTrack('video','composite')
      pairs.push(track)
      return new MediaStream([track])
    }
  }
  return {canvas,draws,clears,pairs}
}
function dualRig(t){
  const d=devices(t)
  mockAvatar(d,'anam')
  const cues=[],states=[],captured=[],watched=[]
  const setup=d.hooks.anamSDK.createClient
  d.hooks.anamSDK.createClient=(...args)=>({...setup(...args),sendDataMessage:msg=>cues.push(JSON.parse(msg))})
  const canvas=fakeCanvas(d)
  const video=(width,height)=>({videoWidth:width,videoHeight:height,readyState:4,play:async()=>{},pause(){}})
  d.hooks.combinedView=canvas.canvas
  d.hooks.selfView=video(960,540)
  d.hooks.screenView=video(1440,900)
  d.hooks.viewState=status=>states.push(status)
  d.hooks.watchGestures=(element,cb)=>{
    const watch={element,cb};watched.push(watch)
    return ()=>{watch.closed=true}
  }
  const s=new Session({mode:'openai',face:liv,renderer:'anam',faceMode:'match',gestures:true,limit:60,prompt},d.hooks)
  t.after(()=>s.stop(true))
  const capture=source=>async opts=>{
    assert.equal(opts.audio,false)
    const track=d.makeTrack('video',source)
    captured.push(track)
    return new MediaStream([track])
  }
  const install=()=>{
    navigator.mediaDevices.getUserMedia=capture('camera')
    navigator.mediaDevices.getDisplayMedia=capture('screen')
  }
  return {d,s,states,cues,captured,watched,install,...canvas}
}
for(const first of ['camera','screen']){
  test('dual input from '+first+' preserves gesture tracking, voice and independent browser stop',async t=>{
    const {d,s,states,cues,captured,watched,install,draws,clears,pairs}=dualRig(t)
    await s.start()
    install()
    const second=first==='camera'?'screen':'camera'
    const sender=s.view.sender
    assert.equal(captured.length,0)
    await s.view.start(first)
    assert.equal(sender.track,captured[0])
    await s.view.start(second)
    assert.equal(s.view.source,'both')
    assert.equal(states.at(-1).source,'both')
    assert.equal(sender.track,pairs[0])
    assert.equal(pairs.length,1)
    assert.equal(s.channel.sent.length,2)
    assert.match(s.channel.sent[1].content,/left panel.*screen.*right panel.*camera/i)
    assert.deepEqual(draws.map(x=>x[0]),[d.hooks.screenView,d.hooks.selfView])
    assert.equal(watched.length,1)
    assert.equal(watched[0].element,d.hooks.selfView)
    assert.equal(watched[0].element.srcObject.getTracks()[0].source,'camera')
    watched[0].cb('nod')
    assert.equal(cues[0].cue.tag,'supportive')
    assert.deepEqual(s.returnedMedia().getTracks().map(tr=>tr.source),['avatar','avatar'])
    assert.equal(s.results().vision.both,1)
    assert.equal(s.results().vision.requested,1)
    assert.ok(s.results().vision.seconds.both>=0)
    const mic=s.mic.getAudioTracks()[0]
    assert.equal(mic.enabled,true)
    assert.equal(d.calls.filter(x=>x.path==='openai').length,1)
    assert.ok(captured.every(x=>x.enabled&&!x.stopped))
    captured[0].onended()
    await new Promise(r=>setImmediate(r))
    assert.ok(captured[0].stopped&&pairs[0].stopped)
    assert.ok(!captured[1].stopped)
    assert.equal(sender.track,captured[1])
    assert.equal(s.view.source,second)
    assert.equal(clears.length,1)
    assert.equal(!!watched[0].closed,first==='camera')
    assert.match(s.channel.sent.at(-1).content,/only/)
    await s.view.start(first)
    assert.equal(s.view.source,'both')
    assert.equal(pairs.length,2)
    assert.equal(sender.track,pairs[1])
    assert.equal(s.results().vision.both,2)
    await s.view.stop(first)
    assert.equal(sender.track,captured[1])
    assert.ok(pairs[1].stopped)
    await s.view.stop()
    assert.ok(captured.every(x=>x.stopped))
    assert.ok(watched.every(x=>x.closed))
    assert.equal(sender.track,null)
    assert.equal(s.stopped,false)
    assert.equal(mic.enabled,true)
    assert.equal(d.hooks.selfView.srcObject,null)
    assert.equal(d.hooks.screenView.srcObject,null)
    assert.doesNotMatch(JSON.stringify(s.results()),/srcObject|videoWidth|faceLandmarks|data:image/)
  })
}
test('pair layout always shows both whole inputs regardless of page orientation or size',()=>{
  for(const [width,height] of [[3440,1440],[1440,900],[768,1200],[480,300]]){
    const frames=[]
    const ctx={canvas:{width:1600,height:800},fillRect(){},drawImage:(...args)=>frames.push(args)}
    const screen={displayWidth:width,displayHeight:height},camera={videoWidth:960,videoHeight:540,readyState:2}
    assert.ok(drawPair(ctx,screen,camera))
    assert.equal(frames.length,2)
    const [[left,x,y,w,h],[right,rx,ry,rw,rh]]=frames
    assert.equal(left,screen);assert.equal(right,camera)
    assert.ok(x>=0&&y>=0&&x+w<rx&&y+h<=800)
    assert.ok(rx>=1200&&ry>=0&&rx+rw<=1600&&ry+rh<=800)
    assert.ok(Math.abs(w/h-width/height)<.005)
    assert.ok(Math.abs(rw/rh-960/540)<.005)
    camera.readyState=1
    assert.equal(drawPair(ctx,screen,camera),false)
  }
})
test('declining a second input, failed composition and rejected replacement preserve the original live view',async t=>{
  const {s,d,install,captured,pairs}=dualRig(t)
  await s.start();install()
  await s.view.start('screen')
  const sender=s.view.sender
  navigator.mediaDevices.getUserMedia=async()=>{throw Object.assign(new Error('private'),{name:'NotAllowedError'})}
  await s.view.start('camera')
  assert.match(s.view.note,/denied.*screen is still shared/)
  assert.equal(s.view.source,'screen')
  assert.equal(sender.track,captured[0])
  install()
  d.hooks.composeViews=()=>{throw new Error('unavailable')}
  await s.view.start('camera')
  assert.ok(captured[1].stopped)
  assert.equal(sender.track,captured[0])
  delete d.hooks.composeViews
  const replace=sender.replaceTrack.bind(sender)
  sender.replaceTrack=track=>track?.source==='composite'?Promise.reject(new Error('denied')):replace(track)
  await s.view.start('camera')
  assert.ok(captured[2].stopped&&pairs[0].stopped)
  assert.equal(s.view.source,'screen')
  assert.equal(sender.track,captured[0])
  assert.equal(s.channel.sent.length,1)
  assert.equal(s.results().vision.both,0)
  assert.ok(!captured[0].stopped)
})
test('cancelled second permission and stale OS events cannot re-enable a camera or displace a later share',async t=>{
  const {s,d,captured,install}=dualRig(t)
  await s.start();install()
  await s.view.start('camera')
  let decide
  navigator.mediaDevices.getDisplayMedia=()=>new Promise(resolve=>{decide=resolve})
  const pending=s.view.start('screen')
  const old=captured[0].onended
  await s.view.stop('screen')
  assert.equal(s.view.source,'camera')
  const late=d.makeTrack('video','late')
  install()
  await s.view.start('screen')
  decide(new MediaStream([late]))
  await pending
  assert.ok(late.stopped)
  assert.equal(s.view.source,'both')
  await s.view.stop('camera')
  await s.view.start('camera')
  old()
  assert.equal(s.view.source,'both')
  assert.equal(s.view.sender.track.source,'composite')
})
test('ending a dual call releases all tracks immediately and disconnects the camera detector',async t=>{
  const {s,install,watched,pairs,captured,clears}=dualRig(t)
  await s.start();install()
  await s.view.start('screen');await s.view.start('camera')
  s.view.setGestures(false)
  assert.equal(watched[0].closed,true)
  assert.equal(s.view.source,'both')
  s.view.setGestures(true)
  watched[0].cb('smile')
  assert.equal(s.view.summary.gestures,0)
  const closing=s.stop()
  assert.ok(pairs[0].stopped&&captured.every(track=>track.stopped))
  assert.equal(clears.length,1)
  assert.ok(watched.every(x=>x.closed))
  await closing
  assert.equal(s.view.sender.track,null)
})
test('if restoring a single view fails, release both devices and keep voice',async t=>{
  const {s,install,captured,pairs}=dualRig(t)
  await s.start();install();await s.view.start('camera');await s.view.start('screen')
  const sender=s.view.sender,replace=sender.replaceTrack.bind(sender)
  sender.replaceTrack=track=>track?Promise.reject(new Error('denied')):replace(null)
  await s.view.stop('screen')
  assert.equal(s.view.source,null)
  assert.ok(captured.every(x=>x.stopped)&&pairs[0].stopped)
  assert.equal(s.mic.getTracks()[0].enabled,true)
  assert.equal(s.stopped,false)
})
test('a pair closes its decoded frames and cancels readers without stopping the original inputs',async t=>{
  const d=devices(t),{canvas}=fakeCanvas(d),readers=[],frames=[]
  const previous=Object.getOwnPropertyDescriptor(globalThis,'MediaStreamTrackProcessor')
  Object.defineProperty(globalThis,'MediaStreamTrackProcessor',{configurable:true,value:class{
    constructor(){const r={read(){return new Promise(res=>{r.next=res})},async cancel(){r.cancelled=true;r.next({done:true})}}
      this.readable={getReader:()=>r};readers.push(r)}
  }})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'MediaStreamTrackProcessor',previous);else delete globalThis.MediaStreamTrackProcessor})
  const camera={track:d.makeTrack('video','camera')},screen={track:d.makeTrack('video','screen')}
  const mixed=composeViews({canvas,camera,screen,onFailure:()=>assert.fail('unexpected failure')})
  for(let i=0;i<2;i++){
    for(const r of readers){
      const frame={displayWidth:800,displayHeight:400,close(){this.released=true}}
      frames.push(frame);r.next({value:frame})
    }
    await new Promise(r=>setImmediate(r))
  }
  mixed.close()
  assert.equal(readers.length,2)
  assert.equal(frames.length,4)
  assert.ok(readers.every(r=>r.cancelled)&&frames.every(f=>f.released))
  assert.ok(!camera.track.stopped&&!screen.track.stopped)
})

test('stopping a combined track keeps the first permission and restores its direct stream',async t=>{
  const {s,install,captured,pairs,watched}=dualRig(t)
  await s.start();install()
  await s.view.start('screen');await s.view.start('camera')
  pairs[0].onended()
  await new Promise(r=>setImmediate(r))
  assert.equal(s.view.source,'screen')
  assert.equal(s.view.sender.track,captured[0])
  assert.match(s.view.note,/first source/)
  assert.equal(watched[0].closed,true)
  assert.ok(!captured[0].stopped&&captured[1].stopped&&pairs[0].stopped)
  assert.equal(s.mic.getAudioTracks()[0].enabled,true)
})
test('cancelling a pending track replacement releases the new capture and queues a restore',async t=>{
  const {s,install,captured,pairs}=dualRig(t)
  await s.start();install()
  await s.view.start('camera')
  const sender=s.view.sender,replace=sender.replaceTrack.bind(sender)
  let finish
  const pending=new Promise(resolve=>{finish=resolve})
  const events=[]
  let queue=Promise.resolve()
  sender.replaceTrack=track=>{
    events.push(track?.source)
    queue=queue.then(async()=>{
      if(track?.source==='composite')await pending
      return replace(track)
    })
    return queue
  }
  const start=s.view.start('screen')
  await new Promise(r=>setImmediate(r))
  const stop=s.view.stop('screen')
  assert.ok(captured[1].stopped&&pairs[0].stopped)
  assert.ok(!captured[0].stopped)
  assert.deepEqual(events,['composite','camera'])
  finish()
  await Promise.all([start,stop])
  assert.equal(sender.track,captured[0])
  assert.equal(s.view.source,'camera')
  assert.equal(s.view.summary.both,0)
  assert.equal(s.channel.sent.length,1)
})
test('the four practice sets balance the winners and include decisions that change and hold',()=>{
  const page=read('src/practice.html')
  const winners=[]
  for(const [,html] of page.matchAll(/<article class="(?:first|next) case[1-4]">([\s\S]+?)<\/article>/g)){
    const numbers=[...html.matchAll(/<dd>(.*?)<\/dd>/g)].map(m=>Number(m[1].replace(/[$,]/g,'')))
    const [a,,na,ca,b,,nb,cb]=numbers
    assert.equal(numbers.length,8)
    assert.equal(a/na,ca);assert.equal(b/nb,cb)
    assert.notEqual(ca,cb)
    winners.push(ca<cb?'A':'B')
  }
  assert.equal(winners.join(''),'BAAAABBB')
  for(const label of ['Close-up','Flat lay','Studio shot','Street scene']){
    assert.ok(!read('src/app.js').includes(label))
  }
})
