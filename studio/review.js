// The only persistent output is an explicit download. The original session
// owns the tracks. Stopping a recorder must never stop those tracks.
export function returningClip(stream,onFinish,limit=10000) {
  if(!stream||!globalThis.MediaRecorder)throw new Error('Recording unavailable. Check that both tracks are playing in Chrome.')
  const tracks=stream.getTracks()
  if(tracks.length!==2||tracks.filter(t=>t.kind==='audio').length!==1||tracks.filter(t=>t.kind==='video').length!==1)
    throw new Error('Waiting for both voice and video.')
  const mimeType=['video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported?.(t))
  const rec=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:4500000})
  let timer,grace,resolve,finished=false,failed=false
  const ready=new Promise(r=>{resolve=r})
  const parts=[]
  function finish(){
    if(finished)return
    finished=true
    clearTimeout(timer);clearTimeout(grace)
    const blob=!failed&&parts.length?new Blob(parts,{type:rec.mimeType||parts[0].type}):null
    resolve(blob)
    onFinish?.(blob)
  }
  function stop(){
    clearTimeout(timer)
    if(!finished&&!grace){
      grace=setTimeout(()=>{failed=true;finish()},2200)
      if(rec.state!=='inactive')try{rec.stop()}catch{failed=true;finish()}
    }
    return ready
  }
  rec.ondataavailable=e=>{if(!finished&&e.data.size)parts.push(e.data)}
  rec.onerror=()=>{failed=true;stop()}
  rec.onstop=finish
  rec.start()
  timer=setTimeout(stop,limit)
  return {stop,ready}
}

// Convert a mic test to the same mono 16 kHz integer wire format each time.
export function toPCM(buffer){
  if(buffer.sampleRate!==16000||!buffer.numberOfChannels)throw new Error('Unable to convert the recording to 16 kHz.')
  const n=Math.min(buffer.length,160000)
  const channels=Array.from({length:buffer.numberOfChannels},(_,k)=>buffer.getChannelData(k))
  const pcm=new Uint8Array(2*n),view=new DataView(pcm.buffer)
  let peak=0
  for(let i=0;i<n;i++){
    let x=0
    for(const channel of channels)x+=channel[i]
    x/=channels.length
    peak=Math.max(peak,Math.abs(x))
    view.setInt16(i*2,Math.max(-32768,Math.min(32767,Math.round(x*32768))),true)
  }
  if(n<1600||peak<.005)throw new Error('The phrase is silent or too short. Record it again.')
  return pcm
}
export async function readPhrase(blob){
  const ctx=new OfflineAudioContext(1,1,16000)
  return toPCM(await ctx.decodeAudioData(await blob.arrayBuffer()))
}

export function joinSpeech(frames){
  const length=Math.min(320000,frames.reduce((n,v)=>n+v.byteLength,0))
  const bytes=new Uint8Array(length)
  let i=0
  for(const f of frames){
    const v=new Uint8Array(f).subarray(0,length-i)
    bytes.set(v,i);i+=v.length
    if(i>=length)break
  }
  const view=new DataView(bytes.buffer)
  let active=0
  for(let j=0;j+1<length;j+=2)if(Math.abs(view.getInt16(j,true))>300)active++
  return length>=3200&&active>=500?bytes:null
}

// Browser presentation counters are a health check, never a lip-sync score.
export function frameProbe(video){
  const baseline=video.getVideoPlaybackQuality?.()
  let first=null,last=null,callback=null
  const frame=(now,m)=>{
    const value={ms:m.presentationTime??now,frames:m.presentedFrames}
    if(!first)first=value
    last=value
    callback=video.requestVideoFrameCallback(frame)
  }
  if(video.requestVideoFrameCallback)callback=video.requestVideoFrameCallback(frame)
  return {
    read(){
      const q=video.getVideoPlaybackQuality?.()
      const dt=last?last.ms-first.ms:0
      return {
        width:video.videoWidth||null,height:video.videoHeight||null,
        fps:dt>=750?Math.round(10000*(last.frames-first.frames)/dt)/10:null,
        dropped:q&&baseline?Math.max(0,q.droppedVideoFrames-baseline.droppedVideoFrames):null
      }
    },
    stop(){if(callback!=null)video.cancelVideoFrameCallback?.(callback)}
  }
}

// Lossless local preview of the exact wire bytes. No external codec dependency.
export function wavPreview(pcm){
  const head=new ArrayBuffer(44),v=new DataView(head)
  const str=(i,s)=>new Uint8Array(head,i,s.length).set(new TextEncoder().encode(s))
  str(0,'RIFF');v.setUint32(4,36+pcm.length,true);str(8,'WAVEfmt ')
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true)
  v.setUint32(24,16000,true);v.setUint32(28,32000,true)
  v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data')
  v.setUint32(40,pcm.length,true)
  return new Blob([head,pcm],{type:'audio/wav'})
}
