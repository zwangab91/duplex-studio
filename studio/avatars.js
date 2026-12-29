import {actionFor} from './expression.js'

// External speech arrives from a continuous WebRTC track. Anam and LemonSlice
// consume discrete PCM turns. Preserve the attack of a word and finish each
// sequence after a short quiet tail. Simli keeps its own continuous path.
export class SpeechTurns {
  constructor(output,mirror=false,director=null){
    this.out=output
    this.director=director
    this.threshold=mirror ? .014 : .004
    this.reset()
  }
  reset(){this.active=false;this.lead=[];this.quiet=0;this.bytes=0}
  push(chunk){
    const data=new Uint8Array(chunk)
    const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
    let sum=0
    for(let i=0;i<data.byteLength;i+=2){
      const x=view.getInt16(i,true)/32768
      sum+=x*x
    }
    const loud=sum>(data.length/2)*this.threshold**2
    const opening=!this.active
    if(opening){
      if(!loud){this.lead.push(data);if(this.lead.length>2)this.lead.shift();return}
      this.active=true
      for(const part of this.lead){this.out.audio(part);this.bytes+=part.length}
      this.lead=[]
    }
    this.out.audio(data)
    if(opening)this.director?.begin(this.bytes/32)
    this.bytes+=data.length
    this.director?.progress(this.bytes/32)
    this.quiet=loud?0:this.quiet+1
    if(this.quiet>=8){this.out.end();this.director?.finish();this.reset()}
  }
  interrupt(){this.reset();this.director?.cancel();this.out.interrupt()}
  sample(pcm,plan=[]){
    for(let i=0;i<pcm.length;i+=2560){
      this.out.audio(pcm.slice(i,i+2560))
      if(!i&&this.director){
        this.director.begin()
        for(const cue of plan)this.director.send(cue.tag,cue.at,'take')
      }
    }
    this.out.end()
    this.director?.finish()
  }
}
// LemonSlice actions have no timestamp argument. Pace the same PCM bytes
// with a short look-ahead, dispatching a change just before its audio block.
// This pacing is identical for the control and directed conditions.
export function playLemonTake(s,pcm,plan,clock=()=>performance.now(),schedule=setTimeout){
  let i=0,k=0
  const start=clock()
  s.director.begin()
  function pump(){
    if(s.stopped)return
    try{
      const until=(clock()-start+640)*32
      while(i<pcm.length&&i<until){
        while(k<plan.length&&plan[k].at*32000<i+2560){
          const cue=plan[k++]
          s.director.send(cue.tag,cue.at,'take')
        }
        s.turns.out.audio(pcm.slice(i,i+2560))
        i+=2560
      }
      if(i>=pcm.length){s.turns.out.end();s.director.finish();return}
      s.pumpTimer=schedule(pump,40)
    }catch{s.fail('LemonSlice could not play the phrase.')}
  }
  pump()
}
// Serialize REST updates. Keep just the newest pending intent while a
// previous prompt is in flight. The audio pipeline never awaits these calls.
export function promptPort(s,room){
  function queue(idle){
    let queued=null,busy=false
    return async function set(tag){
      queued=tag
      if(busy)return
      busy=true
      try{
        while(queued&&!s.stopped){
          const next=queued;queued=null
          try{await s.api('lemon/cue',{room,tag:next,...(idle?{idle:true}:{})})}
          catch{if(!s.stopped)s.director.failures++}
        }
      }finally{busy=false}
    }
  }
  const set=queue(false),listen=queue(true)
  return {cue:set,clear:()=>set('neutral'),neutral:()=>set('neutral'),listen,release:()=>listen('neutral')}
}
export function lemonCommands(socket){
  let odd=null
  const command=command=>socket.send(JSON.stringify({command}))
  function send(bytes){
    if(socket.readyState!==1||socket.bufferedAmount>44000)throw new Error('Audio connection busy.')
    socket.send(JSON.stringify({command:'audio',audio:btoa(String.fromCharCode(...bytes)),sampleRate:16000,encoding:'PCM16'}))
  }
  return {
    audio(bytes){
      if(odd){
        const data=new Uint8Array(odd.length+bytes.length)
        data.set(odd);data.set(bytes,odd.length);odd=null
        send(data)
      }else if(bytes.length<2560)odd=bytes
      else send(bytes)
    },
    end(){if(odd){send(odd);odd=null}command('audio_end')},
    interrupt(){odd=null;command('interrupt')},
    close(){odd=null;if(socket.readyState===1)command('terminate')}
  }
}
function deferredTrack(){
  let done
  const promise=new Promise(resolve=>{done=resolve})
  return {promise,done}
}
const release=async fn=>{try{await fn()}catch{}}
export async function openAnam(s){
  s.h.progress('Loading Anam')
  let sdk
  try{sdk=s.h.anamSDK||await import('https://esm.sh/@anam-ai/js-sdk@4.31.0?bundle')}
  catch{throw new Error('Could not load the Anam SDK. Allow esm.sh in your browser and retry.')}
  s.check()
  const {token}=await s.api('anam',{face:s.cfg.face,model:s.cfg.avatarModel,faceMode:s.cfg.faceMode,intensity:s.cfg.intensity,
    ...(s.cfg.mode==='openai'&&{limit:s.cfg.anamLimit||s.cfg.limit})})
  s.check()
  const video=s.h.video,events=sdk.AnamEvent,ready=deferredTrack()
  s.h.progress('Connecting to Anam')
  try{
    const client=sdk.createClient(token,{disableInputAudio:true})
    s.releaseAvatar=()=>release(()=>client.stopStreaming())
    client.addListener(events.CONNECTION_CLOSED,()=>{
      if(!s.stopped&&s.avatar&&!s.switchToVoice())s.fail('Anam disconnected. Check the session limit and avatar access.')
    })
    client.addListener(events.SESSION_READY,()=>ready.done())
    client.addListener(events.AUDIO_STREAM_STARTED,stream=>{
      if(s.stopped||!s.avatar)return
      s.avatarAudio=stream?.getAudioTracks?.()[0]
      s.lab.monitor('out',s.avatarAudio)
    })
    client.addListener(events.VIDEO_STREAM_STARTED,stream=>{
      if(!s.stopped&&s.avatar)s.avatarVideo=stream?.getVideoTracks?.()[0]
    })
    // The SDK owns playback. Do not attach an additional audio player.
    video.muted=false
    const connecting=Promise.resolve(client.streamToVideoElement(video.id))
    connecting.then(()=>{if(s.stopped)release(()=>client.stopStreaming())},()=>{})
    await s.wait(Promise.all([connecting,ready.promise]))
    s.check()
    s.lab.monitor('out',s.avatarAudio||video.srcObject?.getAudioTracks?.()[0])
    s.play(video)
    const input=client.createAgentAudioInputStream({encoding:'pcm_s16le',sampleRate:16000,channels:1})
    const cue=(tag,at,source)=>{
      const timing=source==='take'?{at_seconds:at}:{in_seconds:0}
      const accepted=client.sendDataMessage(JSON.stringify({message_type:'director_note_cue',cue:{tag},...timing}))
      if(accepted===false)throw new Error('Cue not sent')
      return accepted
    }
    s.director.setPort({cue,listen:tag=>cue(tag,0,'camera')})
    s.turns=new SpeechTurns({
      audio:data=>input.sendAudioChunk(data),
      end:()=>input.endSequence(),
      interrupt:()=>{client.interruptPersona();input.endSequence()}
    },s.mirror,s.director)
    s.started=true
  }catch{
    s.check()
    throw new Error('Anam could not start. Check avatar access, session quota and browser playback permissions.')
  }
}

export async function openLemon(s){
  s.h.progress('Loading LiveKit')
  let sdk
  try{sdk=s.h.liveKitSDK||await import('https://esm.sh/livekit-client@2.26.3?bundle')}
  catch{throw new Error('Could not load LiveKit. Allow esm.sh in your browser and retry.')}
  s.check()
  const cwm=['cwm-1','cwm-1-lite'].includes(s.cfg.avatarModel)
  const direction=s.cfg.faceMode==='match'
  const auth=await s.api('lemon/room',{direction,model:s.cfg.avatarModel})
  s.check()
  s.h.progress('Joining LiveKit')
  const room=new sdk.Room({adaptiveStream:false,dynacast:false}),tracks={},paired=deferredTrack()
  let socket,commands
  s.releaseAvatar=()=>{
    try{commands?.close()}catch{}
    if(socket?.readyState===1)try{socket.close()}catch{}
    return release(()=>room.disconnect())
  }
  room.on(sdk.RoomEvent.TrackSubscribed,(track,_publication,participant)=>{
    if(s.stopped||participant?.identity!=='lemonslice')return
    if(!['audio','video'].includes(track.kind))return
    tracks[track.kind]=track.mediaStreamTrack
    if(!tracks.video||!tracks.audio)return
    s.h.video.srcObject=new MediaStream([tracks.audio,tracks.video])
    s.h.video.muted=false
    s.lab.monitor('out',tracks.audio)
    s.play(s.h.video)
    paired.done()
  })
  room.on(sdk.RoomEvent.Disconnected,()=>s.fail('LiveKit disconnected. Check the room connection.'))
  room.on(sdk.RoomEvent.ParticipantDisconnected,p=>{
    if(p.identity==='lemonslice')s.fail('LemonSlice left the room. Check your credits and idle timeout.')
  })
  try{
    const joining=Promise.resolve(room.connect(auth.url,auth.viewer,{autoSubscribe:true}))
    joining.then(()=>{if(s.stopped)release(()=>room.disconnect())},()=>{})
    await s.wait(joining)
  }catch{
    s.check()
    throw new Error('LiveKit could not join. Use a project URL, key and secret from the same LiveKit Cloud project.')
  }
  s.check()
  s.h.progress('Preparing LemonSlice')
  const form=new FormData()
  form.set('room',auth.room);form.set('face',s.cfg.face);form.set('model',s.cfg.avatarModel||'default')
  form.set('faceMode',direction?'match':'default')
  if(s.cfg.mode==='openai')form.set('limit',String(s.cfg.limit))
  if(s.cfg.face==='upload'){
    const p=s.h.portraitFile
    if(!p)throw new Error('Choose the portrait again before starting LemonSlice.')
    form.set('image',p,'portrait.'+p.type.split('/')[1]);form.set('rights','confirmed')
  }
  // Once the creation request has gone out, receive its socket even if the
  // user cancels. The onopen handler then terminates the billable session.
  const {socket:address,promptControl}=await s.h.api('lemon/start',form)
  const opened=deferredTrack()
  try {socket=new WebSocket(address)}
  catch{throw new Error('Invalid LemonSlice connection. Check for an active session in your dashboard.')}
  commands=lemonCommands(socket)
  socket.onopen=()=>{
    if(s.stopped){try{commands.close()}finally{socket.close()}return}
    opened.done()
  }
  socket.onclose=()=>s.fail('LemonSlice closed the link. Check usage, the 45-second idle limit and your connection.')
  socket.onerror=()=>s.fail('LemonSlice could not connect. Check the provider dashboard before retrying.')
  socket.onmessage=({data})=>{
    try{
      const e=JSON.parse(data)
      if(e.command==='error'||e.error)s.fail('LemonSlice rejected the stream. Check the avatar and session in your dashboard.')
      if(e.command==='playback_finished'&&s.sample&&!e.interrupted&&!s.stopped&&s.ready){
        clearTimeout(s.playoutTail)
        s.playoutTail=setTimeout(()=>s.fail('Test complete.'),1200)
      }
    }catch{}
  }
  if(s.stopped)return
  s.h.progress('Waiting for LemonSlice video')
  await s.wait(Promise.all([opened.promise,paired.promise]))
  s.check()
  if(direction&&cwm){
    const send=(topic,obj)=>room.localParticipant.publishData(
      new TextEncoder().encode(JSON.stringify(obj)),{topic,reliable:true,destinationIdentities:['lemonslice']})
    s.director.setPort({
      cue:tag=>send('ls.action',{action:actionFor[tag]}),
      listen:tag=>send('ls.action',{action:tag==='supportive'?'listen':actionFor[tag]}),
      release:()=>send('ls.action',{action:'clear_action'}),
      state:state=>send('ls.user-state',{state}),
      clear:()=>send('ls.action',{action:'clear_action'})
    })
  }else if(direction&&promptControl)s.director.setPort(promptPort(s,auth.room))
  s.turns=new SpeechTurns(commands,s.mirror,s.director)
  s.started=true
}
