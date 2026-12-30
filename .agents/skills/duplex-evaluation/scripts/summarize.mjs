// One local v6 export at a time. Never include arbitrary strings from an export.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const pick = (x, choices) => choices.includes(x) ? x : 'other'
const modes = ['openai','gemini','nuance','emma','sync','mirror']
const fields = ['Voice','Interruptions','Lip sync','Eyes & brows','Cheeks & head',
  'Meaning','Timing','Listening','Uses view','Waits for you','Usefulness','Engagement','Trust']
const checks = ['Correct','Partly correct','Incorrect','No answer']
const positive = n => Number.isFinite(n) && n>0
const rating = x => Number.isInteger(x) && x>=1 && x<=5
function median(values, valid = positive) {
  const sorted=values.filter(valid).sort((a,b)=>a-b)
  const n=sorted.length
  if (!n) return {n:0,median:null}
  const i=Math.floor(n/2)
  return {n,median:n%2 ? sorted[i] : sorted[i-1]/2+sorted[i]/2}
}
function view(r) {
  const v=r.vision
  if (!v) return r.mode==='openai'?'unreported':'none'
  if (positive(v.both)) return positive(v.seconds?.both)?'together':'overlap unconfirmed'
  if (positive(v.camera)&&positive(v.screen)) return 'separate'
  return positive(v.camera)?'camera':positive(v.screen)?'screen':'none'
}
// Keep the analyzer standalone. Never echo unrecognized settings from a file.
const durations=[60,120,150,180,300,600,900,1800,3600]
function handoff(r) {
  return r.mode==='openai' && r.renderer==='anam' && r.voiceOnly!==true &&
    Number.isInteger(r.voiceFrom) && r.voiceFrom>=0 && r.voiceFrom<=3600
}
function condition(r) {
  const initial=r.mode==='nuance'||r.mode==='emma'?'native':
    r.voiceOnly===true?'voice':pick(r.renderer,['anam','lemon','simli'])
  const output=handoff(r)?'anam-to-voice':initial
  const limitSeconds=durations.includes(r.limit)?r.limit:null
  const split=initial==='anam' && r.mode==='openai' && limitSeconds>150 &&
    durations.includes(r.anamLimit) && r.anamLimit!==150 && r.anamLimit<limitSeconds
  return {
    mode:pick(r.mode,modes), output, view:view(r),
    limitSeconds, anamLimitSeconds:split?r.anamLimit:null,
    brief:r.briefPreset==null?null:pick(r.briefPreset,['open','desk','character','shop','custom']),
    voice:r.voice?pick(r.voice,['marin','Fola']):null,
    model:r.avatarModel?pick(r.avatarModel,['cara-4','cara-4.1-express','cwm-1','cwm-1-lite','default','Trinity-2','Simli ID']):null,
    timing:r.eagerness?pick(r.eagerness,['low','medium','high']):null,
    direction:r.faceMode?pick(r.faceMode,['match','default','audio-driven']):null,
    intensity:r.intensity?pick(r.intensity,['subtle','natural','strong']):null,
    gestures:r.gestures===true,
    simliRoute:output==='simli'?(r.direct===true?'direct':'relay'):null,
    size:output==='simli'?pick(r.size,[768,1024]):null
  }
}
export function summarize(data) {
  if (data?.version!==6 || !Array.isArray(data.results)) throw new Error('Expected v6 results')
  const groups=new Map()
  for (const r of data.results) {
    if (!r || typeof r!=='object' || Array.isArray(r) || !modes.includes(r.mode)) throw new Error('Unknown result')
    const key=JSON.stringify(condition(r))
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key).push(r)
  }
  return {version:6, rows:data.results.length, groups:[...groups].map(([key,rows])=>{
    const checked=rows.filter(r=>checks.includes(r.verification))
    const trustKnown=checked.filter(r=>rating(r.ratings?.Trust))
    const high=trustKnown.filter(r=>r.ratings.Trust>=4)
    return {
      condition:JSON.parse(key), calls:rows.length,
      voiceFromSeconds:median(rows.filter(handoff).map(r=>r.voiceFrom),n=>n>=0),
      startupMs:median(rows.map(r=>r.startup)),
      callMedianGapMs:median(rows.filter(r=>positive(r.samples)).map(r=>r.gap),n=>Number.isFinite(n)&&n>=100&&n<=5000),
      audioDelayMs:median(rows.map(r=>r.delay)),
      overlapSeconds:median(rows.map(r=>r.vision?.seconds?.both),n=>Number.isFinite(n)&&n>=0),
      ratings:Object.fromEntries(fields.map(f=>[f,median(rows.map(r=>r.ratings?.[f]),rating)]).filter(([,v])=>v.n)),
      checked:checked.length, checkedWithTrust:trustKnown.length,
      answers:Object.fromEntries(checks.map(v=>[v,checked.filter(r=>r.verification===v).length])),
      highTrustChecked:high.length,
      highTrustIncorrect:high.filter(r=>r.verification==='Incorrect').length
    }
  })}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length!==3) throw new Error('One file required')
    console.log(JSON.stringify(summarize(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2))
  } catch {
    console.error('Provide one readable Duplex Studio v6 JSON export. Input details withheld.')
    process.exitCode=1
  }
}
