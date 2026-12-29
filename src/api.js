// The Node adapter and the private worker both use this handler.
// Only short-lived session material or an SDP answer leaves the backend.
const VARS = { openai:'OPENAI_API_KEY', gemini:'GEMINI_API_KEY', simli:'SIMLI_API_KEY', nuance:'NUANCE_API_KEY', anam:'ANAM_API_KEY', lemon:'LEMONSLICE_API_KEY', lkUrl:'LIVEKIT_URL', lkKey:'LIVEKIT_API_KEY', lkSecret:'LIVEKIT_API_SECRET' }
const NAME = {openai:'OpenAI',gemini:'Gemini',simli:'Simli',nuance:'Nuance Labs',anam:'Anam',lemon:'LemonSlice',lkUrl:'LiveKit project URL',lkKey:'LiveKit API key',lkSecret:'LiveKit API secret'}
const SIMLI = 'https://api.simli.ai'
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const facePattern = /^[A-Za-z0-9_-]{3,100}$/
const headers = {
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'same-origin',
  'Permissions-Policy':'camera=(self), display-capture=(self), microphone=(self), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' https://esm.sh 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://mintcdn.com https://lab.anam.ai https://6ammc3n5zzf5ljnz.public.blob.vercel-storage.com; connect-src 'self' https://esm.sh https://*.nuancelabs.ai https://*.livekit.cloud https://api.anam.ai https://connect.anam.ai wss:; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'"
}
const json = (obj,status=200) => Response.json(obj,{status,headers})
class PublicError extends Error {
  constructor(message,status=400) { super(message); this.status=status }
}
function requireThat(condition,message,status) { if (!condition) throw new PublicError(message,status) }
function avatarLimit(value=180,max=3600){
  requireThat([60,120,150,180,300,600,900,1800,3600].includes(value)&&value<=max,'Select a supported call limit.')
  return value
}
function needString(s, label) {
  requireThat(typeof s==='string' && s.length>0,label+' was missing in the provider response. Check the current API version.',502)
  return s
}
// Provider details can echo a prompt, bearer credential or signed URL. Only
// recognized codes, a numeric status and a bounded retry interval can leave.
const nuanceTips={
  not_authenticated:'Nuance rejected the API key. Enter the full secret beginning with nk_ in API keys.',
  api_key_required:'Use the full Nuance API key beginning with nk_.',
  api_key_revoked:'Nuance says this key was revoked. Replace it in API keys.',
  api_key_in_browser:'Nuance requires a server request. Reload the live Studio page.',
  credential_not_allowed:'This credential lacks API access. Check your Nuance organization.',
  legal_required:'Sign in to Nuance with the account that created this key. Check the developer agreements and account verification.',
  legal_blocked:'Nuance is unavailable in this region.',
  api_not_open:'Nuance has temporarily paused API access. Check the Nuance platform for updates.',
  organization_paused:'Nuance paused new calls for this organization. Check the Nuance dashboard.',
  organization_suspended:'This Nuance organization is suspended. Contact Nuance support.',
  policy_curfew:'Nuance has paused new calls. Wait for the pause to end.',
  instructions_refused:'Nuance declined the brief. Use English only and remove requests to name the underlying model or provider.',
  app_review_refused:'Nuance declined the brief in review. Check the instructions against its acceptable use policy.',
  app_review_held:'Nuance is reviewing the brief. Wait for review to finish before retrying.',
  prompt_too_long:'Shorten the conversation brief in Edit brief.',
  interface_setup:'Nuance rejected the media settings. Reload Studio and check for an integration update.',
  unknown_interface:'Nuance did not accept this version of the live interface.',
  unknown_persona:'Mira is unavailable to this Nuance account.',
  reserved_persona:'Nuance has reserved this persona for its own app.',
  persona_unavailable:'Nuance has retired this persona.',
  credits_spent:'Nuance requires credit for at least one minute. End other calls or check Billing on the Nuance platform.',
  start_limit:'The hourly Nuance start limit has been reached.',
  concurrency_limit:'End another active Nuance conversation first.',
  maintenance:'Nuance is under maintenance. Try again later.',
  busy:'Nuance is busy. Try again later.',
  unavailable:'Nuance is temporarily unavailable. Try again later.'
}
async function nuanceRejection(res,step){
  const data=await res.json().catch(()=>null)
  const code=[data?.code,data?.error?.code].find(c=>typeof c==='string'&&Object.hasOwn(nuanceTips,c))
  const retry=data?.retry_after_seconds??data?.error?.retry_after_seconds
  const wait=Number.isSafeInteger(retry)&&retry>0&&retry<=86400?' Retry in '+retry+' seconds.':''
  const fallback={
    400:'Nuance rejected the session settings. Check the brief and use English only.',
    401:nuanceTips.not_authenticated,
    402:'Check Billing on the Nuance platform.',
    403:'Nuance denied access. Check organization access and account verification.',
    422:'Nuance rejected the session settings. Check the brief and media configuration.',
    429:'Check Nuance credits and hourly limits.'
  }
  const message=nuanceTips[code]||fallback[res.status]||'Nuance did not accept the request. Check the Nuance platform and try again later.'
  return new PublicError('Nuance '+step+' (HTTP '+res.status+(code?' · '+code:'')+'). '+message+wait,502)
}
async function send(service, step, url, hdr={},data,timeout=29000) {
  const upload = data instanceof FormData
  let res
  try {
    res = await fetch(url,{
      method: data===undefined ? 'GET':'POST',
      headers: {...hdr,...((upload || data===undefined) ? {} : {'Content-Type':'application/json'})},
      body: upload ? data : JSON.stringify(data),
      signal: AbortSignal.timeout(timeout),redirect:'error'
    })
  } catch(err) {
    const cause=err.name==='TimeoutError'?'timed out':'could not connect'
    if(service==='Nuance')throw new PublicError('Studio '+(cause==='timed out'?'timed out contacting':'could not reach')+' Nuance for the '+step+'. Try again later.',502)
    throw new PublicError(service+' '+step+' '+cause+'. Check your connection.'+(upload?' Check the provider dashboard before retrying.':''),502)
  }
  if (!res.ok) {
    if(service==='Nuance')throw await nuanceRejection(res,step)
    const tips = {400:'Check the model, prompt, voice or face settings.',401:'Check your API key.',402:'Check your account balance.',403:'Check model access, plan and account permissions.',404:'Check the model or face ID and your account access.',409:'End other sessions before retrying.',413:'Choose a smaller image.',422:'Check the image, voice or session options.',429:'Check quota or concurrent sessions and retry later.'}
    // An upstream error can contain the key, prompt or a signed URL.
    throw new PublicError(service+' '+step+' failed (HTTP '+res.status+'). '+(tips[res.status]||'Check the provider dashboard.'),502)
  }
  try { return await res.json() } catch { throw new PublicError(service+' returned an unexpected format.',502) }
}
const fromEnv=(env,p)=>env[VARS[p]] || (p==='gemini' && env.GOOGLE_API_KEY)
async function status(env,vault,tab) {
  const mem=vault?.get(tab) || {}
  const store=vault&&env.LOCAL_KEYCHAIN
  const present={},provided={},temporary={},saved={},remembered={}
  let locked=false
  await Promise.all(Object.keys(VARS).map(async p=>{
    provided[p]=!!fromEnv(env,p)
    temporary[p]=!!mem[p]
    saved[p]=false
    // The browser gets presence and expiry only. Never read Keychain text here.
    if(store)try{saved[p]=await store.has(p)}catch{locked=true}
    const entry=env.DEVICE_KEYS?.get(p)
    if(entry)remembered[p]=entry.expires
    present[p]=temporary[p] || saved[p] || !!entry || provided[p]
  }))
  return {present,provided,temporary,saved,local:!!vault,keychain:!!store,locked,codespace:env.CODESPACE===true,
    ...(env.DEVICE_KEYS?{remembered}:{})}
}
async function providerKeys(path,env,vault,tab){
  const mem=vault?.get(tab)||{},store=vault&&env.LOCAL_KEYCHAIN,values={}
  const provider=path.split('/')[2]
  const needed=provider==='lemon'&&path!=='/api/lemon/cue'?['lemon','lkUrl','lkKey','lkSecret']:[provider==='faces'?'simli':provider]
  await Promise.all(needed.filter(p=>Object.hasOwn(VARS,p)).map(async p=>{
    let v=mem[p]
    if(!v&&store){
      try{v=await store.read(p)}
      catch{throw new PublicError('Could not read '+NAME[p]+' from Keychain. Unlock your Mac login keychain or use a temporary key.',503)}
    }
    values[p]=v||env.DEVICE_KEYS?.get(p)?.value||fromEnv(env,p)
  }))
  return p=>{
    const v=values[p]
    requireThat(v,'Add '+NAME[p]+(p.startsWith('lk')?'':' API key')+' before starting.',428)
    return v
  }
}
// A call gets its own private room. Sign separate, short-lived credentials for
// the player and for the provider that publishes the avatar. The player
// can send data only for a directed CWM session. It cannot send media.
const enc=new TextEncoder()
function url64(bytes){
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
async function roomTicket(key,room,publisher,directed=false){
  const now=Math.floor(Date.now()/1000)
  const data={iss:key('lkKey'),sub:publisher?'lemonslice':'viewer',nbf:now-10,iat:now,exp:now+300,
    video:{room,roomJoin:true,canSubscribe:!publisher||directed,canPublish:publisher,canPublishData:publisher||directed}}
  const prefix=[{alg:'HS256',typ:'JWT'},data].map(x=>url64(enc.encode(JSON.stringify(x)))).join('.')
  const credential=await crypto.subtle.importKey('raw',enc.encode(key('lkSecret')),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  return prefix+'.'+url64(new Uint8Array(await crypto.subtle.sign('HMAC',credential,enc.encode(prefix))))
}
const LEMON_DEMO='https://6ammc3n5zzf5ljnz.public.blob.vercel-storage.com/inf2-image-uploads/resized-image-MsYROR20dQfBG4KOLMe0pR7t34TSB0.jpg'
const anamId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
function userPhoto(body){
  const file=body.get('image')
  requireThat(body.get('rights')==='confirmed','Confirm the portrait rights first.')
  requireThat(file&&file.size>0&&file.size<=5242880&&['image/png','image/jpeg','image/webp'].includes(file.type),'Choose a PNG, JPEG or WebP up to 5 MB.')
  return file
}
const lemonPrompts={
  neutral:'Engaged, relaxed conversation. Coordinate eyes, brows, cheeks and small head movements with speech. Let the face settle between ideas.',
  warm:'Warm, understated welcome. A small smile reaches the cheeks and eyes. Maintain soft eye contact.',
  concerned:'Genuine concern. Inner brows lift slightly, smile fades, gaze softens and the head inclines a little.',
  supportive:'Reassuring explanation. Soften the brow, meet the listener’s eyes and make one small affirming nod.',
  happy:'Relief at good news. Let the brow relax, the eyes brighten and the cheeks lift in a gentle smile.',
  curious:'A real question. Lift the brows subtly, tip the head slightly and hold attentive eye contact.',
  surprised:'Brief surprise. A quick eyebrow lift and widened eyes, then settle into a relaxed gaze.'
}
const listeningPrompts={
  neutral:'Listening with relaxed eye contact, soft blinks and an occasional tiny nod. Rest the mouth and let the smile fade.',
  warm:'Listen quietly. Let a slight closed-mouth smile reach the eyes and cheeks, then relax.',
  curious:'Listen with a small eyebrow lift and a subtle head tilt. Keep lips still.',
  supportive:'Give one short, gentle acknowledging nod. Keep attentive eye contact and lips at rest.'
}
// Only a server-issued room in this tab can be directed. The browser
// supplies a known cue, never a control URL, prompt or arbitrary session ID.
const localDirections=new Map()
function pruneDirections(activeDirections){
  for(const [k,v] of activeDirections)if(v.expires<=Date.now())activeDirections.delete(k)
}
async function lemonSession(path,body,key,tab,activeDirections){
  key('lemon')
  pruneDirections(activeDirections)
  if(path==='/api/lemon/cue'){
    const call=activeDirections.get(tab)
    requireThat(call&&call.room===body.room,'This session has no active expression control.',409)
    const idle=body.idle===true
    requireThat(typeof body.tag==='string'&&Object.hasOwn(idle?listeningPrompts:lemonPrompts,body.tag),'Unknown expression.')
    const control=idle?{event:'update-idle-prompt',idle_prompt:listeningPrompts[body.tag]}:{event:'update-agent-prompt',agent_prompt:lemonPrompts[body.tag]}
    const r=await send('LemonSlice','expression','https://lemonslice.com/api/liveai/sessions/'+encodeURIComponent(call.id)+'/control',
      {'X-API-Key':key('lemon')},control,2800)
    requireThat(r.success!==false,'The expression request was declined.',502)
    return json({accepted:true})
  }
  const endpoint=key('lkUrl').replace(/\/$/,'').replace(/^https:/,'wss:')
  requireThat(/^wss:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.livekit\.cloud$/i.test(endpoint),'Enter the wss:// project URL from LiveKit Cloud.')
  if(path==='/api/lemon/room'){
    const room='duplex-'+crypto.randomUUID()
    activeDirections.delete(tab)
    return json({url:endpoint,room,viewer:await roomTicket(key,room,false,body.direction===true&&['cwm-1','cwm-1-lite'].includes(body.model))})
  }
  const room=String(body.get('room'))
  const seconds=avatarLimit(body.has('limit')?Number(body.get('limit')):undefined,1800)
  requireThat(/^duplex-[0-9a-f-]{36}$/.test(room),'Start a fresh room for this test.')
  const face=String(body.get('face')||'')
  let source
  if(face==='upload'){
    const bytes=new Uint8Array(await userPhoto(body).arrayBuffer())
    let binary=''
    for(let i=0;i<bytes.length;i+=24576)binary+=String.fromCharCode(...bytes.subarray(i,i+24576))
    source={agent_image_base64:btoa(binary)}
  }else if(face==='demo')source={agent_image_url:LEMON_DEMO}
  else{
    requireThat(facePattern.test(face),'Enter a LemonSlice avatar ID or use its example portrait.')
    source={agent_id:face}
  }
  const model=body.get('model')
  const match=body.get('faceMode')==='match',cwm=['cwm-1','cwm-1-lite'].includes(model)
  const request={transport_type:'websocket-livekit',...source,
    livekit_properties:{livekit_url:endpoint,livekit_token:await roomTicket(key,room,true,match&&cwm)},
    audio_sample_rate:16000,idle_timeout:45}
  if(!source.agent_id){
    request.edit_image=face==='upload'
    request.aspect_ratio='2x3'
    if(request.edit_image)request.edit_image_variant='bust'
  }
  if(cwm){
    request.model=model
    if(match)request.action_engine='natural'
  }else if(match){
    request.agent_prompt=lemonPrompts.neutral
    request.agent_idle_prompt=listeningPrompts.neutral
  }
  const r=await send('LemonSlice','session','https://lemonslice.com/api/liveai/sessions',{'X-API-Key':key('lemon')},request,48000)
  const socket=needString(r.websocket_address,'LemonSlice socket')
  requireThat(/^wss:\/\/[^\s]+$/i.test(socket),'LemonSlice did not provide a secure audio connection.',502)
  if(match&&!cwm&&typeof r.session_id==='string'&&/^[A-Za-z0-9_:-]{3,150}$/.test(r.session_id)){
    activeDirections.set(tab,{room,id:r.session_id,expires:Date.now()+Math.max(240,seconds+60)*1000})
    return json({socket,promptControl:true})
  }
  return json({socket})
}
async function anamSession(path,body,key){
  const headers={Authorization:'Bearer '+key('anam')}
  if(path==='/api/anam/avatars'){
    const data=await send('Anam','gallery','https://api.anam.ai/v1/avatars',headers)
    const faces=(Array.isArray(data.data)?data.data:[]).filter(x=>x&&anamId.test(x.id)).slice(0,40).map(x=>({
      id:x.id,name:[x.displayName,x.variantName].filter(Boolean).join(' · ').slice(0,62)||'Anam avatar',
      src:typeof x.imageUrl==='string'&&x.imageUrl.startsWith('https://lab.anam.ai/')?x.imageUrl:''
    }))
    return json({faces})
  }
  if(path==='/api/anam/new'){
    const file=userPhoto(body),form=new FormData()
    const name=String(body.get('name')||'')
    requireThat(/^[a-zA-Z0-9_-]{2,40}$/.test(name),'Choose a short name for the face.')
    form.set('displayName',name);form.set('imageFile',file,'portrait.'+file.type.split('/')[1])
    form.set('imageProcessing','auto')
    const r=await send('Anam','avatar creation','https://api.anam.ai/v1/avatars',headers,form,110000)
    return json({id:needString(r.id,'Avatar ID')})
  }
  requireThat(typeof body.face==='string'&&anamId.test(body.face),'Enter an Anam avatar UUID or select Liv.')
  const personaConfig={avatarId:body.face,avatarModel:body.model==='cara-4'?'cara-4':'cara-4.1-express',
    enableAudioPassthrough:true,maxSessionLengthSeconds:avatarLimit(body.limit)}
  if(body.faceMode==='match')personaConfig.directorNotes={
    customStylePrompt:'A warm, attentive conversational partner. Let emphasis animate the eyes, eyebrows and cheeks together with small, purposeful head movements. Relax between thoughts. Smile only when it fits.',
    customIdlingStylePrompt:'Listening attentively, with relaxed lips, soft eye contact, natural blinking and an occasional small nod.',
    expressivity:body.intensity==='subtle' ? .4 : body.intensity==='strong' ? .76 : .58
  }
  const r=await send('Anam','session','https://api.anam.ai/v1/auth/session-token',headers,{personaConfig})
  return json({token:needString(r.sessionToken,'Anam session token')})
}
async function route(request,env,url) {
  const tab=request.headers.get('X-Studio-Tab')||''
  const vault=env.LOCAL_VAULT
  const activeDirections=env.DIRECTIONS||localDirections
  const owner=request.headers.get('oai-authenticated-user-id')
  requireThat(vault || owner,'Open the private app as its owner.',403)
  requireThat(request.method==='POST' && request.headers.get('Origin')===url.origin && /^[a-f0-9-]{36}$/.test(tab),'Open this page in its original browser tab.',403)
  if(vault&&env.LOCAL_LAUNCH)requireThat(request.headers.get('X-Studio-Launch')===env.LOCAL_LAUNCH,'Open the private link in the Duplex Studio v6 Terminal window or start the v6 launcher again.',403)
  const path=url.pathname
  if(path==='/api/status') return json(await status(env,vault,tab))
  const upload=['/api/faces/new','/api/anam/new','/api/lemon/start'].includes(path)
  const cap=upload?5300000:110000
  requireThat(Number(request.headers.get('content-length')||0)<=cap,'Request too large.',413)
  const mime=request.headers.get('content-type')||''
  requireThat(mime.startsWith(upload?'multipart/form-data':'application/json'),'Unexpected content type.',415)
  let body
  try { body=upload?await request.formData():await request.json() }
  catch { throw new PublicError('Invalid request body.') }
  requireThat(body && typeof body==='object','Invalid request.')
  if (path==='/api/keys') {
    requireThat(vault,'Use the private server environment for credentials.',403)
    const keys={...vault.get(tab)},changes={},mode=body.storage??'temporary'
    requireThat(['temporary','save','promote','forget','remember','forgetDevice'].includes(mode),'Unknown storage option.')
    const store=env.LOCAL_KEYCHAIN
    if(mode==='remember'||mode==='forgetDevice')requireThat(env.DEVICE_KEYS,'Use the hosted app to manage remembered keys.',403)
    else requireThat(mode==='temporary'||store,'Use the Mac launcher to access Keychain.',403)
    for(const p of Object.keys(VARS)) {
      if (body[p]===undefined) continue
      requireThat(typeof body[p]==='string' && /^[!-~]{0,1024}$/.test(body[p]),'Check the '+NAME[p]+' key for spaces or newlines.')
      changes[p]=body[p]
    }
    if(mode==='remember'){
      // No implicit promotion. Only the opt-in form asks to include the current
      // tab's temporary entries. Leave all other saved credentials untouched.
      const selected=body.includeTemporary===true?{...keys,...changes}:changes
      const entries=Object.entries(selected).filter(([,v])=>v)
      requireThat(entries.length,'Enter a key or choose an existing temporary key to remember.')
      for(const [p,v] of entries){
        env.DEVICE_KEYS.set(p,v)
        delete keys[p]
      }
    }else if(mode==='forgetDevice'){
      const p=body.provider
      requireThat(typeof p==='string'&&(p==='all'||Object.hasOwn(VARS,p)),'Choose a provider.')
      for(const field of p==='all'?Object.keys(VARS):[p])env.DEVICE_KEYS.delete(field)
    }else if(mode==='forget'){
      const p=body.provider
      requireThat(typeof p==='string'&&Object.hasOwn(VARS,p),'Choose a provider.')
      try{await store.remove(p)}
      catch{throw new PublicError('Could not remove '+NAME[p]+' from Keychain. Unlock your login keychain and retry.',503)}
      if(p==='lemon')activeDirections.delete(tab)
    }else if(mode==='temporary'){
      for(const [p,value] of Object.entries(changes)){
        if(value)keys[p]=value
        else delete keys[p]
      }
    }else{
      // Save only entries explicitly submitted, or the existing temporary
      // entries when the user requests promotion. Never copy environment keys.
      const entries=Object.entries(mode==='promote'?keys:changes).filter(([,v])=>v)
      requireThat(entries.length,'Enter a key to save.')
      for(const [p,value] of entries){
        try{await store.write(p,value)}
        catch{throw new PublicError('Could not verify '+NAME[p]+' in Keychain. Earlier entries may have saved. Unlock your login keychain and retry, or use temporary keys.',503)}
        delete keys[p]
      }
    }
    if('lemon' in changes)activeDirections.delete(tab)
    if(Object.keys(keys).length) vault.set(tab,keys)
    else vault.delete(tab)
    return json(await status(env,vault,tab))
  }
  const key=await providerKeys(path,env,vault,tab)
  if(path==='/api/nuance/check'){
    // Read only. No conversation, token mint, brief, microphone or billing data
    // in the response. Access here does not guarantee a particular prompt passes.
    requireThat([60,120,150].includes(body.limit),'Select a supported call limit.')
    const r=await send('Nuance','key check','https://api.nuancelabs.ai/usage',
      {Authorization:'Bearer '+key('nuance')},undefined,12000)
    requireThat(r?.limits&&typeof r.limits==='object'&&Number.isSafeInteger(r.active_sessions),
      'Nuance returned unexpected usage data. Unable to verify the key.',502)
    const {available,per_hour}=r.billing||{}
    const canEstimate=Number.isSafeInteger(available)&&Number.isSafeInteger(per_hour)&&per_hour>0
    let issue=null
    if(Number.isSafeInteger(r.limits.concurrent_sessions)&&r.active_sessions>=r.limits.concurrent_sessions)issue='concurrency'
    else if(canEstimate&&available*60<per_hour)issue='credits'
    else if(canEstimate&&available*3600<body.limit*per_hour)issue='duration'
    return json({accepted:true,issue})
  }
  if(['/api/anam','/api/anam/new','/api/anam/avatars'].includes(path))return anamSession(path,body,key)
  if(['/api/lemon/room','/api/lemon/start','/api/lemon/cue'].includes(path))return lemonSession(path,body,key,tab,activeDirections)
  const simli = ()=>({'x-simli-api-key':key('simli')})
  if(path==='/api/faces/new') {
    const file=body.get('image'),name=String(body.get('name')||'').trim()
    requireThat(body.get('rights')==='confirmed','Confirm the portrait rights first.')
    requireThat(/^[a-zA-Z0-9_-]{2,40}$/.test(name),'Use a short name with letters, numbers, underscores or hyphens.')
    requireThat(file && file.size>0 && file.size<=5242880 && ['image/png','image/jpeg','image/webp'].includes(file.type),'Choose a PNG, JPEG or WebP up to 5 MB.')
    const f=new FormData()
    f.set('image',file,'portrait.'+file.type.split('/')[1])
    const r=await send('Simli','face creation',SIMLI+'/faces/trinity?face_name='+encodeURIComponent(name),simli(),f,100000)
    return json({id:needString(r.face_id,'Face ID'),status:'pending'})
  }
  if(path==='/api/faces/status' || path==='/api/simli') {
    requireThat(typeof body.face==='string' && facePattern.test(body.face),'Please select a preset or enter a valid Simli face ID.')
    const auth=simli()
    if(path==='/api/faces/status'){
      const r=await send('Simli','face check',SIMLI+'/faces/trinity/generation_status?face_id='+encodeURIComponent(body.face),auth)
      return json({status:['pending','processing','completed','failed','not_found'].includes(r.status)?r.status:'unknown'})
    }
    requireThat(body.size===undefined||[768,1024].includes(body.size),'Choose 768 or 1024 pixels.')
    const size=body.size||768
    const sample=body.sample===true
    const seconds=sample?30:avatarLimit(body.limit,600)
    const [r,ice]=await Promise.all([
      send('Simli','session',SIMLI+'/compose/token',auth,{faceId:body.face,handleSilence:sample,
        maxSessionLength:seconds,maxIdleTime:sample?20:Math.min(seconds,150),streaming_width:size,streaming_height:size}),
      send('Simli','ICE',SIMLI+'/compose/ice',auth,undefined,4000).catch(()=>null)
    ])
    const servers=Array.isArray(ice)?ice:ice?.iceServers
    return json({token:needString(r.session_token,'Simli token'),ice:Array.isArray(servers)&&servers.length?servers:[{urls:['stun:stun.l.google.com:19302']}]})
  }
  requireThat(['/api/nuance','/api/openai','/api/gemini'].includes(path),'Unknown route.',404)
  const prompt=body.prompt
  requireThat(typeof prompt==='string' && prompt.trim() && prompt.length<=4000,'Enter conversation instructions of up to 4,000 characters.')
  if(path==='/api/nuance') {
    const r=await send('Nuance','session token','https://api.nuancelabs.ai/session-tokens',{Authorization:'Bearer '+key('nuance')},{
      end_user_id:vault?'local-duplex-studio':owner,
      personality:{persona_id:'mira',system_prompt:prompt},
      interface_setup:{video:{input:{camera:false}}}
    })
    const token=needString(r?.token,'Nuance token')
    const warnings=Array.isArray(r.warnings)?r.warnings.length:0
    // Check the same request as a call, but discard the single-use token
    // here. Only the normal call path receives a credential for the SDK.
    return body.checkBrief===true?json({accepted:true,warnings}):json({token,warnings})
  }
  const {sdp,voice}=body
  requireThat(typeof sdp==='string' && sdp.startsWith('v=0') && sdp.length<90000,'WebRTC could not create an audio offer.')
  requireThat(!voice || (typeof voice==='string' && /^[\w-]{1,64}$/.test(voice)),'Enter a valid provider voice name.')
  if(path==='/api/openai') {
    requireThat(body.eagerness===undefined||['low','medium','high'].includes(body.eagerness),'Choose a valid reply timing.')
    const r=await send('OpenAI','Live session','https://api.openai.com/v1/live/sessions',{Authorization:'Bearer '+key('openai')},{
      session:{model:'gpt-live-1.2',instructions:prompt,audio:{output:{voice:voice||'marin'}},
        ...(body.eagerness?{speech_eagerness:body.eagerness}:{})},
      transport:{type:'webrtc',sdp}
    })
    return json({answer:needString(r.transport?.sdp,'OpenAI SDP answer')})
  }
  const auth={'x-goog-api-key':key('gemini')}
  const it=await send('Google','Live interaction',GOOGLE,auth,{
    model:'gemini-live-duplex-1',store:false,system_instruction:prompt,
    generation_config:{thinking_level:'medium',speech_config:[{voice:voice||'Fola',language:'en-US'}]}
  })
  const id=needString(it.id,'Interaction ID')
  const endpoint=GOOGLE+'/'+encodeURIComponent(id)
  const r=await send('Google','interaction token',endpoint+'/auth_tokens',auth,{})
  const token=needString(r.auth_token,'Gemini token')
  const resp=await send('Google','WebRTC',endpoint+':webrtc?auth_token='+encodeURIComponent(token),{},{offer_sdp:sdp})
  return json({answer:needString(resp.answer_sdp,'Gemini SDP answer')})
}
export default {
  async fetch(request,env={}) {
    const url=new URL(request.url)
    try {
      if (url.pathname.startsWith('/api/')) return await route(request,env,url)
      const asset=Object.hasOwn(assets,url.pathname) && assets[url.pathname]
      if(!asset||request.method!=='GET')return json({error:'Page not found.'},404)
      const delivery={...headers,'Content-Type':asset[0]+'; charset=utf-8'}
      if(url.pathname==='/gesture-worker.js'){
        // Only the isolated camera worker can load the landmark model.
        const pkg='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/'
        delivery['Content-Security-Policy']="default-src 'none'; script-src 'wasm-unsafe-eval' "+pkg+"; connect-src "+pkg+" https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task; worker-src 'none'"
      }
      return new Response(asset[1],{headers:delivery})
    } catch(err) {
      if(err instanceof PublicError)return json({error:err.message},err.status)
      return json({error:'Could not complete this request. Check your provider settings.'},500)
    }
  }
}
