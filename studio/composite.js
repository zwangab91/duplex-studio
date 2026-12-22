// Draw both complete sources. Never crop the screen or hide a corner under a
// picture-in-picture tile. Keep size fixed even if a shared window resizes.
export function drawPair(ctx,desktop,camera){
  const {width,height}=ctx.canvas
  const split=Math.round(width*.75)
  ctx.fillStyle='#111b24'
  ctx.fillRect(0,0,width,height)
  ctx.fillStyle='#2a454c'
  ctx.fillRect(split-2,0,4,height)
  function fit(source,x,w){
    const sw=source?.displayWidth||source?.videoWidth,sh=source?.displayHeight||source?.videoHeight
    if(!sw||!sh||source.readyState<2)return false
    const scale=Math.min(w/sw,height/sh)
    const dw=Math.round(sw*scale),dh=Math.round(sh*scale)
    ctx.drawImage(source,x+Math.floor((w-dw)/2),Math.floor((height-dh)/2),dw,dh)
    return true
  }
  const left=fit(desktop,0,split-4)
  const right=fit(camera,split+4,width-split-4)
  return left&&right
}

// Use decoded frames as the clock when the browser exposes them. In
// particular, requestAnimationFrame alone pauses when the user switches tabs.
// Only the latest frame is kept. HTML video is the fallback for other engines.
function readFrames(input,refresh){
  let reader,latest,done=false
  const clear=()=>{latest?.close();latest=null}
  async function pump(){
    try{
      while(!done){
        const frame=await reader.read()
        if(done||frame.done){frame.value?.close();break}
        clear()
        if(input.track.muted)frame.value.close()
        else latest=frame.value
        refresh()
      }
    }catch{}finally{clear()}
  }
  if(typeof MediaStreamTrackProcessor==='function'){
    try{
      reader=new MediaStreamTrackProcessor({track:input.track,maxBufferSize:1}).readable.getReader()
      pump()
    }catch{}
  }
  return {
    frame(){
      if(input.track.readyState==='ended'||input.track.muted||!input.track.enabled){clear();return null}
      return latest||input.video
    },
    close(){done=true;clear();reader?.cancel().catch(()=>{})}
  }
}

export function composeViews({canvas,camera,screen,onFailure}){
  if(!canvas?.captureStream)throw new Error('No canvas capture')
  canvas.width=1600;canvas.height=800
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)throw new Error('No 2D renderer')
  let closed=false,timer,track,last=-Infinity,missingSince=null
  function paint(){
    const now=performance.now()
    if(closed||now-last<80)return
    last=now
    try{
      if(drawPair(ctx,left.frame(),right.frame()))missingSince=null
      else{
        missingSince??=now
        if(now-missingSince>6500)fail()
      }
    }catch{fail()}
  }
  function close(){
    if(closed)return
    closed=true
    clearInterval(timer)
    if(track){track.onended=null;track.enabled=false;track.stop()}
    left.close();right.close()
    ctx.clearRect(0,0,canvas.width,canvas.height)
  }
  function fail(){
    if(closed)return
    close()
    onFailure()
  }
  const left=readFrames(screen,paint),right=readFrames(camera,paint)
  try{
    track=canvas.captureStream(12).getVideoTracks()[0]
    if(!track||track.readyState==='ended')throw new Error('No outgoing canvas track')
    track.onended=fail
    if('contentHint' in track)track.contentHint='detail'
    timer=setInterval(paint,100)
    paint()
    if(closed)throw new Error('Composition unavailable')
    return {track,close}
  }catch(e){close();throw e}
}
