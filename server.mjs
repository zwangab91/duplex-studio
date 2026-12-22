// A loopback-only single-user adapter for the same fetch handler used on Sites.
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {existsSync} from 'node:fs'
import {fileURLToPath, pathToFileURL} from 'node:url'
import studio from './worker/index.js'

// One generic password per provider. Neither process arguments nor a shell
// ever see the value. Only the built-in security tool receives it via stdin.
function securityTool(args,input='') {
  return new Promise((resolve,reject)=>{
    const proc=execFile('/usr/bin/security',args,{
      env:{PATH:'/usr/bin:/bin',HOME:process.env.HOME},timeout:45000,maxBuffer:65536
    },(err,stdout)=>{
      if(err?.code===44&&args[0]==='find-generic-password')return resolve(null)
      if(err)return reject(new Error('Keychain operation failed.'))
      resolve(stdout.replace(/\r?\n$/,''))
    })
    proc.stdin.on('error',()=>reject(new Error('Keychain input failed.')))
    proc.stdin.end(input)
  })
}
const keychainLabels={openai:'OpenAI',anam:'Anam',simli:'Simli',gemini:'Gemini',nuance:'Nuance Labs',lemon:'LemonSlice',lkKey:'LiveKit key',lkSecret:'LiveKit secret',lkUrl:'LiveKit URL'}
export function macKeychain(run=securityTool) {
  const service='com.duplex-studio.local.credentials.v1'
  function selector(p){
    if(!Object.hasOwn(keychainLabels,p))throw new Error('Unknown provider.')
    return ['-s',service,'-a',p]
  }
  const has=async p=>(await run(['find-generic-password',...selector(p)]))!==null
  const read=async p=>run(['find-generic-password',...selector(p),'-w'])
  // Serialize edits across tabs. Do not cache retrieved values across calls.
  let queue=Promise.resolve()
  function edit(task){
    const result=queue.then(task)
    queue=result.catch(()=>{})
    return result
  }
  return {has,read,
    write:(p,value)=>edit(async()=>{
      if(typeof value!=='string'||!/^[!-~]{1,1024}$/.test(value))throw new Error('Invalid value.')
      // -X takes hexadecimal data, so quotes or punctuation in the secret
      // cannot be parsed as commands. The longest line is below 2200 bytes.
      const line='add-generic-password -U '+selector(p).join(' ')+' -l "Duplex Studio - '+keychainLabels[p]+'" -X '+Buffer.from(value,'ascii').toString('hex')+'\n'
      await run(['-i'],line)
      if(await read(p)!==value)throw new Error('Keychain could not verify the update.')
    }),
    remove:p=>edit(async()=>{
      if(!await has(p))return
      await run(['delete-generic-password',...selector(p)])
      if(await has(p))throw new Error('Keychain could not verify removal.')
    })
  }
}

export function ramVault(clock=Date.now) {
  const map=new Map()
  function prune() { for(const [id,item] of map) if(clock()-item.at>3600000) map.delete(id) }
  const reaper=setInterval(prune,60000)
  reaper.unref()
  return {
    get(id){prune();const item=map.get(id);if(item)item.at=clock();return item?.keys},
    set(id,keys){prune();if(map.size>=64&&!map.has(id))map.delete(map.keys().next().value);map.set(id,{at:clock(),keys})},
    delete(id){map.delete(id)}
  }
}
export function makeAdapter(port,env) {
  const host='127.0.0.1:'+port
  return serveStudio('http://'+host,new Set([host]),env)
}

// Both adapters pin their origin at startup. Never derive it from request
// headers, including X-Forwarded-Host, or rewrite the browser's Origin.
export function serveStudio(origin,hosts,env) {
  return async (req,res)=>{
    try {
      if(!hosts.has(req.headers.host) || !/^\/(?!\/)/.test(req.url) || req.url.includes('\\'))return res.writeHead(403).end()
      const url=new URL(req.url,origin)
      if(url.origin!==origin)return res.writeHead(403).end()
      const chunks=[]
      let size=0
      for await(const b of req) {
        size+=b.length
        if(size>5300000)return res.writeHead(413).end('Too large')
        chunks.push(b)
      }
      const result=await studio.fetch(new Request(url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),env)
      res.writeHead(result.status,Object.fromEntries(result.headers))
      res.end(Buffer.from(await result.arrayBuffer()))
    } catch {res.writeHead(400).end('Invalid request.')}
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const filename=fileURLToPath(new URL('./.env',import.meta.url))
  if(existsSync(filename)) process.loadEnvFile(filename)
  const env={...process.env,LOCAL_VAULT:ramVault(),
    LOCAL_KEYCHAIN:process.platform==='darwin'&&existsSync('/usr/bin/security')?macKeychain():null,
    LOCAL_LAUNCH:crypto.randomUUID()}
  const port=Number(env.DUPLEX_PORT||4173)
  function start(p) {
    const srv=createServer(makeAdapter(p,env))
    srv.on('error',e=>{
      if(e.code==='EADDRINUSE' && p<port+10)return start(p+1)
      console.error('Could not start the local server ('+e.code+'). Run node server.mjs --open from a regular local terminal.')
      process.exitCode=1
    })
    srv.listen(p,'127.0.0.1',()=>{
      const url='http://127.0.0.1:'+p+'/#studio='+env.LOCAL_LAUNCH
      console.log('\nDuplex Studio v6    '+url+'\nKeep this private link and window on your Mac. Press Control-C to stop.\n')
      if(process.argv.includes('--open') && process.platform==='darwin') execFile('/usr/bin/open',[url],()=>{})
    })
  }
  start(port)
}
