export const median = v=> {
  if(!v.length)return null
  const a=[...v].sort((x,y)=>x-y),mid=a.length>>1
  return a.length%2 ? a[mid]:Math.round((a[mid-1]+a[mid])/2)
}
// Approximate positive gaps at the receiving browser. Backchannels and
// overlapping talk aren't well represented by this measure.
export class GapMeter {
  start=null;last=null;talking=false;answering=false;gaps=[];candidate=null
  step(ms,me,out) {
    if(me>0.022) {
      if(!this.talking)this.start=ms
      this.talking=true
      this.last=ms
      this.candidate=null
    } else if(this.talking && ms-this.last>=100) {
      this.talking=false
      if(this.last-this.start>=140&&!this.answering)this.candidate=this.last
    }
    if(out>0.011) {
      if(!this.answering && this.candidate!==null){
        const gap=Math.round(ms-this.candidate)
        if(gap>=100 && gap<=5000)this.gaps.push(gap)
      }
      this.answering=true
      this.candidate=null
      this.outEnd=ms
    } else if(this.answering && ms-this.outEnd>=140)this.answering=false
  }
}
// Match the last few seconds of speech energy before and after the avatar.
// Suppress flat, ambiguous and noisy matches instead of displaying a guess.
export function matchDelay(samples) {
  if(samples.length<250)return null
  const n=samples.length
  let best=-1,offset=0, scores=[]
  for(let lag=0;lag<=100;lag++) {
    let sx=0,sy=0,sxy=0,sxx=0,syy=0,count=0,speech=0
    for(let i=100;i<n;i++){
      const x=samples[i-lag][1],y=samples[i][2]
      if(x>0.2 && y>0.2)speech++
      sx+=x;sy+=y;sxy+=x*y;sxx+=x*x;syy+=y*y;count++
    }
    const denom=Math.sqrt((count*sxx-sx*sx)*(count*syy-sy*sy))
    const score=speech<18 || !(denom>0.001)?0:(count*sxy-sx*sy)/denom
    scores.push(score)
    if(score>best){best=score;offset=lag}
  }
  if(best<.72 || offset===0 || offset===100 || scores.some((s,i)=>Math.abs(i-offset)>5 && s>best-.045))return null
  const gaps=[]
  for(let i=100;i<n;i+=3)gaps.push(samples[i][0]-samples[i-offset][0])
  return Math.round(median(gaps))
}
export class AudioLab {
  constructor(ctx,onFrame){
    this.ctx=ctx
    this.sensors={}
    this.meter=new GapMeter()
    this.onFrame=onFrame
    this.delays=[]
    this.history=[]
    this.count=0
    this.sink=ctx.createGain()
    this.sink.gain.value=0
    this.sink.connect(ctx.destination)
  }
  async bridge(emit) {
    await this.ctx.audioWorklet.addModule('/pcm.js')
    if(this.ctx.state==='closed')return
    this.work=new AudioWorkletNode(this.ctx,'simli-pcm',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]})
    this.work.port.onmessage=e=>emit(e.data)
    this.work.connect(this.sink)
  }
  unmonitor(name){
    const previous=this.sensors[name]
    previous?.source.disconnect()
    previous?.node.disconnect()
    delete this.sensors[name]
  }
  monitor(name,track,bridge=false) {
    if(!track||this.sensors[name]?.track===track||this.ctx.state==='closed')return
    this.unmonitor(name)
    const source=this.ctx.createMediaStreamSource(new MediaStream([track]))
    const node=this.ctx.createAnalyser()
    node.fftSize=1024
    source.connect(node).connect(this.sink)
    if(bridge)source.connect(this.work)
    this.sensors[name]={node,source,track,samples:new Float32Array(node.fftSize)}
  }
  rms(name) {
    const s=this.sensors[name]
    if(!s || s.track.muted || !s.track.enabled)return 0
    s.node.getFloatTimeDomainData(s.samples)
    let sum=0
    for(const x of s.samples)sum+=x*x
    return Math.sqrt(sum/s.samples.length)
  }
  start(mirror,avatar){
    this.timer=setInterval(()=>{
      const ms=performance.now(),mic=this.rms('mic'),out=this.rms('out')
      const raw=mirror?mic:this.rms('raw')
      if(!mirror)this.meter.step(ms,mic,out)
      if(avatar){
        const envelope=v=>Math.log1p(100*Math.max(0,v-.002))
        if(this.history.length && ms-this.history.at(-1)[0]>120)this.history=[]
        this.history.push([ms,envelope(raw),envelope(out)])
        if(this.history.length>600)this.history.shift()
        if(++this.count%50===0){
          const d=matchDelay(this.history)
          if(d!==null)this.delays.push(d)
        }
      }
      this.onFrame(mic,out)
    },20)
  }
  results(){
    return {gap:median(this.meter.gaps),samples:this.meter.gaps.length,delay:median(this.delays)}
  }
  close() {
    clearInterval(this.timer)
    if(this.work){this.work.port.onmessage=null;this.work.disconnect();this.work.port.close()}
    for(const {source,node} of Object.values(this.sensors)){source.disconnect();node.disconnect()}
    this.sink.disconnect()
    if(this.ctx.state!=='closed')this.ctx.close().catch(()=>{})
  }
}
