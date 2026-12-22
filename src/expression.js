// Timed cues describe a desired performance, not a measurement of pixels.
// This local matcher sees only the agent's transcript. The renderer never
// needs to receive the transcript or a new copy of the caller's audio.
const intents=[
  ['concerned',/\b(?:i(?:'m| am) sorry|sorry to hear|unfortunately|that sounds (?:hard|frustrating|painful)|that must (?:hurt|be)|that's frustrating|i understand your concern|the bad news|i apologize|i'm afraid|out of stock|no longer available|that's disappointing)\b|很抱歉|对不起|真遗憾|很遗憾|可惜|让你失望|很难受|不舒服|没货了/giu],
  ['supportive',/\b(?:i can help|let's (?:find|fix|try|work|figure)|we can (?:help|still|fix|replace)|you're covered|don't worry|no worries|i understand|you can return|that makes sense|here's (?:how|what)|i'd recommend|the trade[- ]?off)\b|没关系|别担心|不用担心|可以退|我们可以|我能帮|我建议|我明白|我理解/giu],
  ['happy',/\b(?:good news|great news|that(?:'s| is) (?:great|wonderful|fantastic|excellent|amazing)|congratulations|perfect choice|great choice|glad to hear|i'm delighted|that's perfect|you(?:'ll| will) love)\b|好消息|太好了|太棒了|真不错|恭喜|很高兴/giu],
  ['curious',/\b(?:may i ask|can i ask|do you (?:prefer|want|need)|how (?:much|often|long|important|about)|which (?:one|would|do)|would you (?:like|prefer)|what(?:'s| is| matters| kind| do you)|is (?:this|it) (?:a|for)|could you tell me)\b|请问|您喜欢|你喜欢|你更在意|你希望|您的预算|哪一种|您更|你更喜欢|[?？]/giu],
  ['warm',/\b(?:welcome|hello|hi there|good (?:morning|afternoon|evening)|happy to help|thanks for|thank you|you're welcome|my pleasure|of course)\b|你好|您好|欢迎|谢谢|不客气/giu],
  ['surprised',/\b(?:wow|oh really|really\?|that's unexpected|what a surprise)\b|真的吗|没想到|哇[，！]/giu]
]
export function phraseCue(input,previous=0){
  const text=input.toLowerCase().replaceAll('’',"'")
  let tag=null,position=-1,strong=false
  for(const [name,re] of intents){
    for(const m of text.matchAll(re)){
      const emotional=['concerned','happy','surprised'].includes(name)
      if(m.index+m[0].length<=previous||strong&&!emotional||m.index<=position&&emotional===strong)continue
      if(/(?:\b(?:not|isn't|is not|no|isn’t) (?:exactly |really |such |very )?|不是|没有|并非)$/.test(text.slice(0,m.index)))continue
      // Suppress a second cue on the question mark ending an already
      // classified question.
      if(/^[?？]$/.test(m[0])&&tag)continue
      tag=name;position=m.index;strong=emotional
    }
  }
  return tag
}
export const scenarios={
  relief:{name:'Concern → relief',first:'concerned',second:'happy',
    line:'“I’m sorry those hurt.” Pause. “Good news, you can return them!”'},
  discovery:{name:'Curiosity → warmth',first:'curious',second:'warm',
    line:'“Is it a gift?” Pause. “Oh, that’s so thoughtful.”'},
  lips:{name:'Lip closure',line:'“Maybe Bob picked a pair of blue headphones.” Pause and repeat.'}
}

// A pause between two spoken clauses supplies a proposed cut. The user can
// correct it by ear. This does not try to infer a mood from volume.
export function phraseTiming(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const levels=[]
  for(let p=0;p+640<=bytes.length;p+=640){
    let sum=0
    for(let i=0;i<640;i+=2)sum+=(v.getInt16(p+i,true)/32768)**2
    levels.push(Math.sqrt(sum/320))
  }
  const gate=Math.max(.006,Math.max(0,...levels)*.075)
  const loud=levels.map(x=>x>gate)
  const first=loud.indexOf(true),last=loud.lastIndexOf(true)
  const middle=Math.max(.1,Math.round(bytes.length/640)/100)
  if(first<0||last-first<20)return {start:0,shift:middle,detected:false}
  let shift=(first+last)/2,score=0,quiet=0
  for(let i=first;i<=last;i++){
    if(!loud[i]){quiet++;continue}
    if(quiet>=8&&i-quiet-first>=10&&last-i>=10){
      const quality=quiet-.18*Math.abs((i-quiet/2)-(first+last)/2)
      if(quality>score){score=quality;shift=i}
    }
    quiet=0
  }
  return {start:first*.02,shift:Math.round(shift*2)/100,detected:score>0}
}
export function phrasePlan(id,timing){
  const scenario=scenarios[id]
  if(!scenario?.first)return []
  return [{tag:scenario.first,at:Math.max(0,Math.min(timing.start-.06,timing.shift-.15))},
    {tag:scenario.second,at:timing.shift}].map(c=>({...c,at:+c.at.toFixed(2)}))
}
export const actionFor={warm:'smile',happy:'excited',curious:'raise_eyebrow',
  concerned:'lean_slow',supportive:'explain',surprised:'raise_eyebrow'}

// The session clock and the audio-sequence clock have different origins.
// Cues for live speech use the actual turn boundaries from the PCM bridge.
// Samples use precomputed offsets. No extra model call is in the audio path.
export class FaceDirector {
  constructor(session,port={},now=()=>performance.now()){
    this.s=session;this.port=port;this.now=now
    this.enabled=session.cfg.faceMode==='match'
    this.history=[]
    this.talking=false;this.micOn=false
    this.lastText=-Infinity;this.blockUntil=-Infinity
    this.text='';this.turn=0;this.elapsed=0;this.lastTime=-Infinity
    this.failures=0
  }
  setPort(port){this.port=port}
  // The live camera suggests reactions only in listening gaps. Protect
  // current speech, imminent words, pauses and the tail of the returned voice.
  visual(gesture){
    if(!this.enabled||this.s.stopped||this.s.cfg.mode!=='openai'||!this.port.listen||this.talking)return
    const now=this.now()
    if(now<this.blockUntil||now-this.lastText<950||now-(this.lastPlayback??-Infinity)<450||now-(this.ended??-Infinity)<950||
       now-(this.lastVisual??-Infinity)<2300)return
    const map={smile:'warm',brows:'curious',nod:'supportive'}
    if(!Object.hasOwn(map,gesture))return
    const tag=map[gesture]
    this.lastVisual=now
    this.listeningCue=true
    if(this.history.length<200)this.history.push({tag,source:'camera',at:+Math.max(0,(now-(this.s.ready??now))/1000).toFixed(2)})
    this.attempt(()=>this.port.listen(tag))
    clearTimeout(this.resetTimer)
    this.resetTimer=setTimeout(()=>this.resetView(),2600)
    return tag
  }
  resetView(){
    clearTimeout(this.resetTimer)
    if(this.listeningCue&&this.port.release)this.attempt(()=>this.port.release())
    this.listeningCue=false
  }
  attempt(fn){
    if(this.s.stopped||!this.enabled)return
    try{Promise.resolve(fn()).catch(()=>{if(!this.s.stopped)this.failures++})}
    catch{this.failures++}
  }
  send(tag,at,source){
    if(!this.enabled||this.s.stopped||!Object.hasOwn(actionFor,tag)||!Number.isFinite(at))return
    if(!this.port.cue){this.failures++;return}
    const time=+Math.max(0,at).toFixed(2)
    if(this.history.length<200)this.history.push({tag,turn:this.turn,at:time,source})
    this.attempt(()=>this.port.cue(tag,time,source))
  }
  // Only accepted assistant deltas enter this method. Captions sometimes
  // precede the first decoded packet. Retain a cue briefly for that case.
  transcript(delta,id,startMs){
    if(this.s.stopped||this.s.sample||this.s.mirror||typeof delta!=='string')return
    const now=this.now()
    if(now<this.blockUntil)return
    if(Number.isFinite(startMs)){
      if(this.lastStamp!=null&&startMs<this.lastStamp-450)return
      this.lastStamp=startMs
    }
    if((id!=null&&id!==this.textId)||now-this.lastText>1500)this.text=''
    const before=this.text.length
    this.text+=delta
    const tag=phraseCue(this.text,before)
    this.text=this.text.slice(-110)
    this.textId=id;this.lastText=now
    if(!tag)return
    this.s.h?.captureCue?.(tag)
    if(!this.talking){
      if(this.ended!=null&&now-this.ended<200)return
      this.pending={tag,now};return
    }
    this.request(tag,now)
  }
  request(tag,now){
    if(this.lastTag===tag||now-this.lastTime<720)return
    this.lastTime=now;this.lastTag=tag
    this.send(tag,this.elapsed/1000,'caption')
  }
  begin(leadMs=0){
    this.resetView()
    if(this.port.neutral&&this.lastTag&&!this.pending)this.attempt(()=>this.port.neutral())
    this.turn++;this.talking=true
    this.lastTag=null;this.lastTime=-Infinity
    this.elapsed=leadMs
    const now=this.now()
    if(this.pending&&now-this.pending.now<800)this.request(this.pending.tag,now)
    this.pending=null
  }
  progress(ms){this.elapsed=ms}
  finish(){
    this.talking=false;this.ended=this.now();this.pending=null
    this.text=''
  }
  cancel(){
    this.finish();this.blockUntil=this.now()+250
    if(this.port.clear)this.attempt(()=>this.port.clear())
  }
  // The CWM room receives only "speaking" / "idle" transitions.
  mic(level){
    if(!this.enabled||!this.port.state||this.s.mirror||this.s.sample||this.s.stopped)return
    const now=this.now()
    if(level>.022){
      this.lastVoice=now
      this.voiceSince??=now
      if(!this.micOn&&now-this.voiceSince>=120){
        this.micOn=true;this.attempt(()=>this.port.state('speaking'))
      }
    }else{
      this.voiceSince=null
      if(this.micOn&&now-this.lastVoice>=360){
        this.micOn=false;this.attempt(()=>this.port.state('idle'))
      }
    }
  }
  report(){
    return {requests:this.history.map(c=>({...c})),failures:this.failures}
  }
}
