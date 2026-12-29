import {AudioLab} from './media.js'
import {openAnam,openLemon,playLemonTake} from './avatars.js'
import {FaceDirector} from './expression.js'
import {reserveView,LiveView} from './vision.js'

export const microphone = ()=>navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function deferred(){
  let ok,fail
  const promise=new Promise((r,j)=>{ok=r;fail=j})
  return {promise,ok,fail}
}
export async function localOffer(pc) {
  await pc.setLocalDescription(await pc.createOffer())
  if(pc.iceGatheringState!=='complete') {
    await new Promise(resolve=>{
      let quiet,limit
      const done=()=>{
        clearTimeout(quiet);clearTimeout(limit)
        pc.removeEventListener('icecandidate',candidate)
        resolve()
      }
      const candidate=ev=>{
        if(!ev.candidate)return done()
        clearTimeout(quiet)
        quiet=setTimeout(done,350)
      }
      limit=setTimeout(done,2800)
      pc.addEventListener('icecandidate',candidate)
    })
  }
  if(!pc.localDescription)throw new Error('The browser did not produce an audio offer.')
  return pc.localDescription.sdp
}
export class Captions {
  constructor(emit){this.emit=emit;this.ids=new Map()}
  ingest(e) {
    const t=e.event_type||e.type
    if(t==='output.transcript.start')this.ids.set(e.transcript_id,e.source==='user'?'You':'Agent')
    if(t==='output.transcript.stop')this.ids.delete(e.transcript_id)
    if(t==='output.transcript.delta' && e.transcription_type!=='interim' && e.text)
      this.emit(this.ids.get(e.transcript_id)||(e.source==='user'?'You':'Agent'),e.text,e.transcript_id)
    if(t==='session.output_transcript.delta' || t==='session.input_transcript.delta'){
      if(typeof e.delta==='string')this.emit(t.includes('input_')?'You':'Agent',e.delta,e.item_id||e.response_id,e.start_ms)
    }
  }
}
export const finishCommand=mode=>mode==='gemini'?{event_type:'interaction.complete'}:{type:'session.close'}
// Only the Studio API adapter can supply a displayable server error. Never
// expose arbitrary SDK messages, response bodies, tokens or signed URLs.
export class StudioRequestError extends Error {}
export function nuanceConnectError(sdk,error){
  const is=name=>typeof sdk[name]==='function'&&error instanceof sdk[name]
  const seconds=error?.retryAfterSeconds
  const wait=Number.isSafeInteger(seconds)&&seconds>0&&seconds<=86400?' Retry in '+seconds+' seconds.':''
  if(is('MediaAccessError'))return 'Nuance could not open your microphone. Allow microphone access and try Test mic.'
  if(is('WebRTCUnavailableError'))return 'WebRTC is unavailable. Enable it or try a current Chrome or Safari window.'
  if(is('JoinTimeoutError'))return 'Nuplex timed out joining the call. Check whether your network or VPN blocks WebRTC.'
  if(is('ActiveSessionError'))return 'Nuance has reached its concurrent call limit. End another active call first.'
  if(is('MaintenanceError'))return 'Nuance is under maintenance. Try again later.'
  if(is('PolicyCurfewError'))return 'Nuance paused new calls for this user.'+wait
  if(is('LegalRequiredError'))return 'Check agreements and verification on the Nuance account that created this key.'
  if(is('ApiError')){
    const tips={
      not_authenticated:'The single-use session token expired or was rejected. Start a fresh call.',
      api_key_revoked:'Nuance reports the key was revoked. Replace it in API keys.',
      api_not_open:'Nuance has temporarily paused API access.',
      legal_required:'Check agreements and verification in the Nuance dashboard.',
      legal_blocked:'Nuance is unavailable in this region.',
      organization_paused:'Nuance has paused calls for this organization.',
      organization_suspended:'The Nuance organization is suspended. Contact Nuance support.',
      policy_curfew:'Nuance paused new calls. Wait for the pause to end.',
      credits_spent:'Nuance cannot reserve enough credit. Try one minute, end other calls or check Nuance Billing.',
      concurrency_limit:'End another active Nuance conversation first.',
      start_limit:'The hourly Nuance start limit has been reached.',
      capacity_unavailable:'Nuance has no capacity for another call right now. Try again later.',
      session_too_long:'Choose a shorter call limit.',
      unknown_persona:'Nuance did not recognize Mira.',
      persona_unavailable:'Nuance has retired this persona.',
      persona_not_served:'Mira is temporarily unavailable.',
      not_served:'Nuance cannot serve this configuration right now.',
      prompt_too_long:'Shorten the conversation brief.',
      instructions_refused:'Check your conversation brief. Nuplex supports English only.',
      app_review_refused:'Nuance declined this conversation brief in review.',
      app_review_held:'Nuance is still reviewing this conversation brief.',
      busy:'Nuance is busy. Try again later.',
      maintenance:'Nuance is under maintenance. Try again later.',
      unavailable:'Nuance is temporarily unavailable.'
    }
    const status=Number.isInteger(error.status)&&error.status>=400&&error.status<600?error.status:null
    const code=[error.code,error.body?.error?.code].find(c=>typeof c==='string'&&Object.hasOwn(tips,c))
    const info=[status&&'HTTP '+status,code].filter(Boolean).join(' · ')
    return 'Nuplex call setup'+(info?' ('+info+')':'')+'. '+(tips[code]||'Nuance could not start the conversation. Try again later.')+wait
  }
  return 'Nuplex could not join the call. Check your network and try again.'
}
// These are selectable Studio ceilings. A plan or a credit balance can end a
// session sooner. Keep a voice-only choice separate from a paid avatar route.
export function callOptions(mode,renderer){
  const avatar=mode==='nuance'?null:renderer
  const max=mode!=='openai'?150:avatar==='simli'?600:avatar==='lemon'?1800:3600
  const choices=[60,120,150,180,300,600,900,1800,3600].filter(s=>s<=max)
  const key='duplex.v6.seconds.'+mode+'.'+(avatar||'voice')
  return {key,choices,read:value=>choices.find(s=>String(s)===String(value))??120}
}

// Published GPT-Live-1.2 duration rates. Camera + screen share one track.
// Standard WebRTC initialization is credited against the first 15 s.
// This excludes avatar, tools and backend usage.
export function liveEstimate(seconds,video={}){
  const shared=Math.min(seconds,(video.camera||0)+(video.screen||0)+(video.both||0))
  return '$'+((5*Math.max(15,seconds)+2*shared)/6000).toFixed(2)
}

// Use both clocks. Throttled intervals must not add time to a call after sleep.
// Activity can defer the quiet cutoff, never move the selected deadline.
export class CallTimer {
  constructor(seconds,monotonic=performance.now(),wall=Date.now()){
    this.limit=seconds
    this.start=monotonic
    this.wall=wall
    this.lastSound=0
  }
  elapsed(monotonic=performance.now(),wall=Date.now()){
    return Math.max(monotonic-this.start,wall-this.wall,0)/1000
  }
  stay(elapsed=this.elapsed()){
    if(elapsed<this.limit&&elapsed-this.lastSound<90)this.lastSound=elapsed
  }
  audio(mic,out,elapsed){
    if(this.limit>150&&(mic>.022||out>.011))this.stay(elapsed)
  }
  check(elapsed=this.elapsed()){
    const remaining=Math.ceil(this.limit-elapsed)
    const quiet=this.limit>150?Math.ceil(90+this.lastSound-elapsed):Infinity
    if(remaining<=0)return {end:'Time limit reached.'}
    if(quiet<=0)return {end:'Call ended after 90 seconds of quiet.'}
    if(quiet<remaining)return quiet<=20?{idle:true,seconds:quiet}:{}
    if(remaining<=30)return {seconds:remaining}
    return {}
  }
}

export class Session {
  constructor(cfg,hooks){
    this.cfg=cfg
    this.h=hooks
    this.life=new AbortController()
    this.sig=this.life.signal
    this.director=new FaceDirector(this)
    this.captions=new Captions((who,delta,id,stamp)=>{
      if(who==='Agent'&&this.avatar)this.director.transcript(delta,id,stamp)
      hooks.caption(who,delta,id)
    })
    this.done=deferred()
    this.peers=[]
    this.stopped=false
    this.skips=0
    this.first=performance.now()
    this.mirror=cfg.mode==='mirror'
    this.sample=cfg.mode==='sync'
    this.renderer=cfg.renderer||'simli'
    this.avatar=cfg.mode!=='nuance' && (this.mirror||!cfg.voiceOnly)
  }
  check(){this.sig.throwIfAborted()}
  api(path,obj){return this.h.api(path,obj,this.sig)}
  fail(msg){if(!this.stopped)this.h.end(msg)}
  wait(promise) {
    this.check()
    return new Promise((resolve,reject)=>{
      const cancelled=()=>reject(this.sig.reason)
      this.sig.addEventListener('abort',cancelled,{once:true})
      promise.then(resolve,reject).finally(()=>this.sig.removeEventListener('abort',cancelled))
    })
  }
  peer(iceServers,label){
    const pc=new RTCPeerConnection({iceServers})
    this.peers.push(pc)
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed')this.fail(label+' media failed. Try another network or turn off VPN.')
    }
    return pc
  }
  play(element){
    if(!element.srcObject || this.stopped)return
    element.play().catch(e=>{if(e.name==='NotAllowedError'&&!this.stopped)this.h.unlock(true)})
  }
  async unlock(){
    await this.ctx?.resume()
    this.h.unlock(false)
    for(const a of [this.h.video,this.h.sound,this.h.pull])this.play(a)
  }
  async start(){
    if(!window.isSecureContext||!navigator.mediaDevices||!window.RTCPeerConnection||!window.AudioContext)
      throw new Error('Open in a current Chrome or Safari window on localhost or HTTPS and allow microphone access.')
    this.watchdog=setTimeout(()=>this.fail('Startup timed out. Check provider access and network settings.'),this.renderer==='lemon'?85000:65000)
    this.ctx=new AudioContext({latencyHint:'interactive'})
    this.lab=new AudioLab(this.ctx,(mic,out)=>{
      this.timer?.audio(mic,out)
      this.director.mic(mic)
      if(out>.008)this.director.lastPlayback=this.director.now()
      this.h.frame(mic,out)
    })
    await this.ctx.resume()
    this.check()
    if(this.sample){
      const pcm=this.h.samplePCM
      if(!(pcm instanceof Uint8Array)||pcm.length<3200||pcm.length>320000||pcm.length%2)
        throw new Error('Choose a test phrase first.')
      await this.openRenderer()
    }else if(this.cfg.mode==='nuance'){
      await this.nuance()
    }else{
      this.h.progress('Waiting for microphone')
      this.mic=await microphone()
      if(this.stopped){this.mic.getTracks().forEach(t=>t.stop());this.check()}
      const track=this.mic.getAudioTracks()[0]
      track.onended=()=>this.fail('Microphone disconnected.')
      if(this.avatar) {
        this.h.progress('Preparing audio')
        await this.lab.bridge(chunk=>{
          if(!this.started||this.stopped)return
          try{
            if(this.turns)this.turns.push(chunk)
            else{
              if(this.ws?.readyState!==1)return
              if(this.ws.bufferedAmount>32000)return this.fail('More than a second of speech is queued. Check the connection before retrying.')
              this.ws.send(chunk)
            }
            this.h.sentPCM?.(chunk)
          }catch{this.fail('The avatar could not keep up with the voice. Check the connection and retry.')}
        })
        this.check()
        await this.openRenderer()
      }
      this.check()
      this.lab.monitor('mic',track,this.mirror)
      if(!this.mirror)await this.speech()
    }
    this.check()
    clearTimeout(this.watchdog)
    this.lab.start(this.mirror||this.sample,this.avatar&&!this.sample)
    this.ready=performance.now()
    if(!this.sample)this.timer=new CallTimer(this.cfg.limit,this.ready)
    this.h.live()
    if(this.cfg.limit>150&&!this.sample){
      this.watchTime=setInterval(()=>this.checkTime(),250)
    }
    if(this.sample){
      // Use the identical PCM on every run. Never resume a
      // microphone or open a voice-provider session for a replay.
      this.sampleTimer=setTimeout(()=>{
        if(this.stopped)return
        const pcm=this.h.samplePCM
        try{
          if(this.renderer==='lemon')playLemonTake(this,pcm,this.cfg.plan||[])
          else if(this.turns)this.turns.sample(pcm,this.cfg.plan||[])
          else if(this.ws?.readyState===1)for(let i=0;i<pcm.length;i+=6000)this.ws.send(pcm.subarray(i,i+6000))
        }catch{this.fail('The provider rejected this test phrase.')}
      },750)
    }
    this.budget=setTimeout(()=>this.fail(this.sample?'Test complete.':'Time limit reached.'),this.cfg.limit*1000)
  }
  checkTime(){
    if(this.stopped||!this.timer)return
    const elapsed=this.timer.elapsed(),status=this.timer.check(elapsed)
    if(status.end)return this.fail(status.end)
    if(this.avatar&&this.cfg.anamLimit&&elapsed>=this.cfg.anamLimit&&!this.switchToVoice())
      return this.fail('Anam time reached. The GPT audio track was unavailable.')
    this.h.countdown?.(status)
  }
  // Only an explicit shorter Anam allocation enables continued microphone and
  // GPT usage. Keep the original WebRTC connection, view and total deadline.
  switchToVoice(){
    const {mode,anamLimit,limit}=this.cfg
    if(this.stopped||!this.avatar||!this.ready||mode!=='openai'||this.renderer!=='anam'||
       !(anamLimit>=60&&anamLimit<limit)||this.timer.check().end)return false
    const {pull,video,sound}=this.h
    const track=pull.srcObject?.getAudioTracks().find(t=>t.readyState!=='ended')
    if(!track)return false
    this.avatar=false
    this.started=false
    this.voiceFrom=Math.round(this.timer.elapsed())
    this.capture?.stop()
    this.monitor?.stop()
    this.director.enabled=false
    this.director.setPort({})
    this.view?.setGestures(false)
    this.turns=null
    this.lab.unmonitor('raw')
    this.lab.monitor('out',track)
    video.muted=true
    video.pause()
    video.srcObject=null
    this.avatarAudio=this.avatarVideo=null
    const release=this.releaseAvatar
    this.releaseAvatar=null
    release?.()
    sound.srcObject=pull.srcObject
    pull.pause()
    pull.srcObject=null
    sound.muted=false
    this.play(sound)
    this.h.voiceOnly?.()
    return true
  }
  async openRenderer(){
    if(this.renderer==='anam')return openAnam(this)
    if(this.renderer==='lemon')return openLemon(this)
    if(this.renderer!=='simli')throw new Error('Choose a supported avatar.')
    this.h.progress('Preparing Simli')
    return this.simli()
  }
  async simli(){
    const {token,ice}=await this.api('simli',{face:this.cfg.face,sample:this.sample,size:this.cfg.size||768,
      ...(this.cfg.mode==='openai'&&{limit:this.cfg.limit})})
    this.check()
    const pc=this.peer(ice,'Simli')
    const ready=deferred(),opened=deferred(),paired=deferred()
    const tracks={},sources=new Set()
    const ws=this.ws=new WebSocket('wss://api.simli.ai/compose/webrtc/p2p?session_token='+encodeURIComponent(token)+'&enableSFU='+(!this.cfg.direct))
    ws.onopen=()=>opened.ok()
    ws.onclose=()=>this.fail('Simli closed the connection. Check the face, balance or time limit.')
    ws.onerror=()=>this.fail('Simli signaling failed. Check network access and quota.')
    pc.addTransceiver('audio',{direction:'recvonly'})
    pc.addTransceiver('video',{direction:'recvonly'})
    pc.ontrack=({track,streams=[]})=>{
      if(this.stopped)return
      tracks[track.kind]=track
      for(const s of streams)sources.add(s)
      if(!tracks.audio||!tracks.video)return
      // Retain the original WebRTC stream when both tracks share one.
      // Streamless and split-track senders still get a single playback element.
      const stream=[...sources].find(s=>{
        const all=s.getTracks()
        return all.length===2&&all.includes(tracks.audio)&&all.includes(tracks.video)
      })||new MediaStream([tracks.audio,tracks.video])
      const video=this.h.video
      video.muted=false
      if(video.srcObject!==stream)video.srcObject=stream
      this.lab.monitor('out',tracks.audio)
      this.play(video)
      paired.ok()
    }
    ws.onmessage=async ({data})=>{
      if(this.stopped||typeof data!=='string')return
      if(data.startsWith('{')){
        try{
          const msg=JSON.parse(data)
          if(msg.type==='answer')await pc.setRemoteDescription({type:'answer',sdp:msg.sdp})
        }catch{this.fail('Simli could not negotiate video in this browser.')}
      } else if(data==='START') {
        this.started=true
        ready.ok()
      } else if(/^(ERROR|STOP|CLOSING|ENDFRAME|RATE LIMIT|CLIENT NOT)/.test(data)){
        this.fail(data.startsWith('RATE')?'Simli concurrency limit reached.':'Simli stopped. Check your session limit and the selected face in the dashboard.')
      }
    }
    const [sdp]=await this.wait(Promise.all([localOffer(pc),opened.promise]))
    this.check()
    ws.send(JSON.stringify({type:'offer',sdp}))
    await this.wait(Promise.all([ready.promise,paired.promise]))
  }
  async speech(){
    const {mode,prompt,voice}=this.cfg
    this.h.progress(mode==='openai'?'Connecting to GPT‑Live':'Connecting to Gemini')
    const pc=this.peer([],mode==='openai'?'OpenAI':'Gemini')
    const ready=deferred()
    pc.ontrack=({track})=>{
      if(this.stopped || track.kind!=='audio')return
      const media=this.avatar?this.h.pull:this.h.sound
      media.muted=this.avatar
      media.srcObject=new MediaStream([track])
      this.play(media)
      this.lab.monitor(this.avatar?'raw':'out',track,this.avatar)
    }
    pc.addTrack(this.mic.getAudioTracks()[0],this.mic)
    const transceiver=mode==='openai'?reserveView(pc):null
    const channel=this.channel=pc.createDataChannel(mode==='openai'?'oai-events':'events')
    channel.onopen=()=>{if(mode==='gemini')ready.ok()}
    channel.onclose=()=>this.fail('The voice connection closed.')
    channel.onerror=()=>this.fail('Voice control channel failed.')
    channel.onmessage=async({data})=>{
      let e
      try{
        const s=typeof data==='string'?data:data instanceof Blob?await data.text():new TextDecoder().decode(data)
        e=JSON.parse(s)
      }catch{return}
      const type=e.event_type||e.type
      if(type==='session.started')ready.ok()
      if(type==='session.closed'||type==='interaction.completed'||type==='interaction.failed'){
        this.done.ok(true)
        this.fail(type==='interaction.failed'?'Gemini reported a failed interaction.':'The voice session ended.')
        return
      }
      if(type==='error'||type==='session.error'){
        if(this.view&&String(e.error?.event_id||e.event_id||'').startsWith('view_')){
          this.view.note='The model could not be notified of the view change.'
          this.view.emit()
          return
        }
        return this.fail('The voice provider reported an error. Check your model access, voice and quota.')
      }
      if(!this.stopped)this.captions.ingest(e)
    }
    const sdp=await this.wait(localOffer(pc))
    this.check()
    const {answer}=await this.api(mode,{prompt,voice,sdp,...(mode==='openai'?{eagerness:this.cfg.eagerness}: {})})
    this.check()
    await pc.setRemoteDescription({type:'answer',sdp:answer})
    await this.wait(ready.promise)
    this.check()
    if(mode==='openai')this.view=new LiveView(this,transceiver)
  }
  async nuance(){
    this.h.progress('Loading Nuance Labs')
    let sdk
    try{sdk=this.h.nuanceSDK || await import('https://esm.sh/@nuancelabs/js-sdk@0.44.0')}
    catch{throw new Error('The Nuance SDK could not load. Check esm.sh access or try the public demo.')}
    this.check()
    const ready=deferred()
    // connect() can wrap a rejected token callback in an unrelated SDK error.
    let tokenFailure
    const conv=this.conv=sdk.createNuanceConversation({
      token:async()=>{
        this.check()
        tokenFailure=undefined
        this.h.progress('Requesting a Nuance session')
        try{
          const r=await this.api('nuance',{prompt:this.cfg.prompt})
          this.check()
          this.h.progress(r.warnings?'Nuance returned a setup warning':'Joining Nuplex')
          return r.token
        }catch(e){
          this.check()
          tokenFailure=e instanceof StudioRequestError?e.message:'Studio could not get a Nuance session token. Try Check key.'
          throw new Error('Nuance token unavailable.')
        }
      },
      mediaDevices:{cameraEnabled:false},maxSessionSeconds:this.cfg.limit
    })
    const attach=()=>{
      if(this.stopped)return
      const {videoTrack,audioTrack}=conv.avatar
      if(videoTrack&&this.vTrack!==videoTrack){
        this.h.video.muted=true
        videoTrack.attach(this.h.video);this.vTrack=videoTrack;this.play(this.h.video)
      }
      if(audioTrack&&this.aTrack!==audioTrack){
        audioTrack.attach(this.h.sound);this.aTrack=audioTrack;this.play(this.h.sound)
      }
      this.lab.monitor('out',audioTrack?.mediaStreamTrack||this.h.sound.srcObject?.getAudioTracks?.()[0])
      this.lab.monitor('mic',conv.user.audioTrack?.mediaStreamTrack)
    }
    conv.onChange(e=>{
      if(this.stopped)return
      if(e.type==='tracks-changed'||e.type==='microphone-changed')attach()
      if(e.type==='avatar-preparing')this.h.progress('Preparing Mira')
      if(e.type==='join-slow')this.h.progress('Still joining Nuplex')
      if(e.type==='state-changed'&&conv.state==='queued')this.h.progress('Waiting for Nuance capacity')
      if(e.type==='avatar-presented'){attach();ready.ok()}
      if(e.type==='session-ended')this.fail(tokenFailure||'The Nuance session ended.')
      if(e.type==='media-failed')this.fail('Nuance could not open your microphone. Allow microphone access and try Test mic.')
    })
    conv.onInterfaceEvent(e=>{if(!this.stopped)this.captions.ingest(e)})
    this.h.progress('Connecting to Nuplex')
    try {await this.wait(conv.connect());await this.wait(ready.promise)}
    catch(e){
      this.check()
      throw new Error(tokenFailure||nuanceConnectError(sdk,e))
    }
  }
  async mute(muted) {
    if(this.conv)await (muted?this.conv.user.muteAudio():this.conv.user.unmuteAudio())
    else for(const t of this.mic?.getAudioTracks()||[])t.enabled=!muted
  }
  flush(){
    if(this.sample||!this.started||this.stopped)return
    try{
      if(this.turns)this.turns.interrupt()
      else if(this.ws?.readyState===1)this.ws.send('SKIP')
      else return
      this.skips++
    }catch{this.fail('Could not interrupt the avatar.')}
  }
  returnedMedia(){
    // Never include the microphone, model pull element or a local mix.
    const visual=this.h.video.srcObject
    const sound=this.avatar?visual:this.h.sound.srcObject
    const video=this.avatarVideo||visual?.getTracks().find(t=>t.kind==='video')
    const audio=this.avatarAudio||sound?.getAudioTracks().find(t=>t.readyState!=='ended')
    if(!audio||!video||audio.readyState==='ended'||video.readyState==='ended')return null
    return new MediaStream([video,audio])
  }
  results(){
    return {startup:this.ready?Math.round(this.ready-this.first):null,...this.lab?.results(),skips:this.skips,
      cues:this.cfg.faceMode==='match'?this.director.report():undefined,
      vision:this.view?.report(),voiceFrom:this.voiceFrom}
  }
  async stop(immediate=false) {
    if(this.stopped)return
    this.stopped=true
    this.view?.stop()
    clearTimeout(this.watchdog);clearTimeout(this.budget);clearTimeout(this.sampleTimer)
    clearInterval(this.watchTime)
    clearTimeout(this.playoutTail);clearTimeout(this.pumpTimer)
    this.life.abort()
    const close=[]
    if(this.releaseAvatar)try{close.push(Promise.resolve(this.releaseAvatar()).catch(()=>{}))}catch{}
    if(this.channel?.readyState==='open'){
      try{this.channel.send(JSON.stringify(finishCommand(this.cfg.mode)));close.push(this.done.promise)}catch{}
    }
    if(this.conv){try{close.push(Promise.resolve(this.conv.disconnect()).catch(()=>{}))}catch{}}
    for(const t of this.mic?.getTracks()||[])t.enabled=false
    this.lab?.close()
    if(this.ws)try{this.ws.close()}catch{}
    for(const e of [this.h.video,this.h.sound,this.h.pull]){
      e.pause()
      e.srcObject=null
    }
    if(!immediate && close.length)await Promise.race([Promise.allSettled(close),pause(1900)])
    for(const t of this.mic?.getTracks()||[])t.stop()
    this.channel?.close()
    this.peers.forEach(pc=>pc.close())
  }
}
