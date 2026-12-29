// Stateless, bring-your-own-key endpoint. Never pass process.env to the shared
// handler. In particular, even accidental provider variables must be ignored.
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto'
import studio from '../src/api.js'

const actions=new Set(['status','keys','openai','gemini','nuance','nuance/check','simli','faces/new','faces/status',
  'anam','anam/avatars','anam/new','lemon/room','lemon/start','lemon/cue'])
const uploads=new Set(['faces/new','anam/new','lemon/start'])
const fail=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}})
const sessionSeconds=3600
const rememberSeconds=30*24*60*60

// The authenticated scope is either a tab UUID or a remembered credential
// slot. Both the purpose and origin must match. Old tab cookies remain valid.
function sessionCookie(secret,request,scope,purpose) {
  const name='__Host-duplex-'+purpose+'-'+createHash('sha256').update(scope).digest('hex').slice(0,24)
  const aad=Buffer.from(JSON.stringify(['v6',new URL(request.url).origin,scope,purpose]))
  const attrs='; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='
  return {
    read(){
      const value=(request.headers.get('cookie')||'').split(';').map(v=>v.trim())
        .find(v=>v.startsWith(name+'='))?.slice(name.length+1)
      if(!value||value.length>3800||!/^[A-Za-z0-9_-]+$/.test(value))return
      try{
        const bytes=Buffer.from(value,'base64url')
        const decipher=createDecipheriv('aes-256-gcm',secret,bytes.subarray(0,12))
        decipher.setAAD(aad)
        decipher.setAuthTag(bytes.subarray(12,28))
        const payload=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString())
        if(payload.expires>Date.now())return payload
      }catch{} // Rotated, malformed or no longer valid. Never log input.
    },
    write(data,seconds,expires=Date.now()+seconds*1000){
      if(!data)return name+'='+attrs+'0'
      const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret,iv)
      cipher.setAAD(aad)
      const body=Buffer.concat([cipher.update(JSON.stringify({...data,expires})),cipher.final()])
      const value=Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64url')
      if(value.length>3800)return null
      return name+'='+value+attrs+seconds
    }
  }
}

// Each provider expires independently, so editing one never renews the others.
// Only the shared handler's allowlisted fields can reach these methods.
function rememberedKeys(secret,request){
  const cookie=p=>sessionCookie(secret,request,'device.'+p,'remember')
  const values=new Map(),updates=new Map()
  return {
    get(p){
      if(!values.has(p))values.set(p,cookie(p).read())
      return values.get(p)
    },
    set(p,value){
      const expires=Date.now()+rememberSeconds*1000
      const item={value,sid:randomBytes(16).toString('hex'),expires}
      values.set(p,item)
      updates.set(p,cookie(p).write(item,rememberSeconds,expires))
    },
    delete(p){
      values.set(p,undefined)
      updates.set(p,cookie(p).write(null))
    },
    get changed(){return updates.size>0},
    commit(headers){
      for(const update of updates.values()){
        if(!update)throw new Error('Credential is too large.')
        headers.append('Set-Cookie',update)
      }
    }
  }
}

async function handle(request){
  const url=new URL(request.url)
  const domain=process.env.VERCEL_PROJECT_PRODUCTION_URL
  const secret=process.env.STUDIO_SESSION_SECRET
  if(process.env.VERCEL_ENV!=='production'||!domain||!/^[a-f0-9]{64}$/i.test(secret||'')){
    return fail(503,'Live sessions are unavailable on this deployment. Open the production Studio link.')
  }
  if(request.method!=='POST')return fail(405,'Use the Studio app.')
  const tab=request.headers.get('x-studio-tab')||''
  if(url.origin!=='https://'+domain||request.headers.get('origin')!==url.origin||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(tab))return fail(403,'Open the main Studio link and reload.')
  const action=request.headers.get('x-studio-action')
  if(!actions.has(action))return fail(404,'Unknown Studio action.')
  const limit=uploads.has(action)?4300000:110000
  if(Number(request.headers.get('content-length'))>limit)return fail(413,'Request too large.')
  const bytes=await request.arrayBuffer()
  if(bytes.byteLength>limit)return fail(413,'Request too large.')
  const key=Buffer.from(secret,'hex')
  const vault=sessionCookie(key,request,tab,'keys')
  const device=rememberedKeys(key,request)
  const cues=sessionCookie(key,request,tab,'cue')
  const session=vault.read(),direction=cues.read()
  // Nothing in either map is shared with another invocation or browser.
  const store=new Map(),directions=new Map()
  if(session)store.set(tab,session.keys)
  // A new tab may have a remembered LemonSlice key and no temporary session.
  // Keep expression control bound to both this tab and its active credential.
  const sid=action.startsWith('lemon/')?
    (session?.keys.lemon?session.sid:device.get('lemon')?.sid):undefined
  if(sid&&direction?.sid===sid)directions.set(tab,direction.call)
  const input=new Request(new URL('/api/'+action,url.origin),{
    method:'POST',body:bytes,headers:{Origin:url.origin,'X-Studio-Tab':tab,
      'Content-Type':request.headers.get('content-type')||'','Content-Length':String(bytes.byteLength)}
  })
  const result=await studio.fetch(input,{LOCAL_VAULT:store,DIRECTIONS:directions,DEVICE_KEYS:device})
  if(!result.ok)return result
  if(action==='status'&&session)result.headers.set('X-Studio-Remaining',String(Math.max(0,session.expires-Date.now())))
  if(action==='keys'){
    const keys=store.get(tab)
    // Renew a one-hour session only on a temporary save. Removing device
    // entries must not refresh the lifetime of unrelated temporary entries.
    if(!keys||!device.changed||Object.keys(keys).length!==Object.keys(session.keys).length){
      const seconds=keys&&device.changed?Math.max(0,Math.ceil((session.expires-Date.now())/1000)):sessionSeconds
      const value=vault.write(keys?{keys,sid:randomBytes(16).toString('hex')}:null,seconds,
        keys&&device.changed?session.expires:undefined)
      if(!value)return fail(413,'These keys exceed the session limit. Clear the current keys and add only the providers you need.')
      result.headers.append('Set-Cookie',value)
    }
    device.commit(result.headers)
    result.headers.append('Set-Cookie',cues.write(null))
  }else if(action==='lemon/room'||action==='lemon/start'){
    const call=directions.get(tab)
    const seconds=call?Math.max(0,Math.ceil((call.expires-Date.now())/1000)):0
    result.headers.append('Set-Cookie',cues.write(call?{call,sid}:null,seconds))
  }
  return result
}
export default {
  async fetch(request){
    try{return await handle(request)}
    catch{return fail(500,'The session could not be updated. Refresh Studio and try again.')}
  }
}
