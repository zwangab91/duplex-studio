// For the visitor's own private GitHub Codespace. This path is deliberately
// separate from the desktop launch link and ignores ALL provider env vars.
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {ramVault,serveStudio} from '../server.mjs'

const port=4173
export function forwardedOrigin(env) {
  const {CODESPACES,CODESPACE_NAME:name,GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:domain}=env
  if(CODESPACES!=='true'||typeof name!=='string'||!/^[a-z0-9][a-z0-9-]{0,57}$/.test(name)
    ||domain!=='app.github.dev')throw new Error('Open the project in GitHub Codespaces on github.com or use npm start locally.')
  return 'https://'+name+'-'+port+'.'+domain
}

export function codespaceAdapter(env){
  const origin=forwardedOrigin(env)
  // The tunnel can preserve the public Host or rewrite it to the loopback
  // listener. The browser must still post from the exact forwarded origin.
  const hosts=new Set([new URL(origin).host,'127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port])
  return serveStudio(origin,hosts,{LOCAL_VAULT:ramVault(),CODESPACE:true})
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=createServer(codespaceAdapter(process.env))
  server.on('error',err=>{
    if(err.code==='EADDRINUSE')console.log('Port 4173 is already in use. Check the Ports panel before starting another copy.')
    else throw err
  })
  server.listen(port,'127.0.0.1',()=>{
    console.log('Duplex Studio v6 is ready. Keep port 4173 private.')
    console.log('Open in Browser from the Ports panel or visit '+forwardedOrigin(process.env)+'/')
  })
}
