import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtempSync, rmSync, writeFileSync, readFileSync, statSync, cpSync, readdirSync, existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, dirname, resolve, relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {summarize} from '../.agents/skills/duplex-evaluation/scripts/summarize.mjs'

const root = fileURLToPath(new URL('../',import.meta.url))
const skills=join(root,'.agents/skills')
const analyzer=join(skills,'duplex-evaluation/scripts/summarize.mjs')
const packer=join(skills,'duplex-operations/scripts/package-mac.mjs')
const read=path=>readFileSync(path,'utf8')
function temp(t) {
  const folder=mkdtempSync(join(tmpdir(),'duplex-tools-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  return folder
}
const base={mode:'openai',briefPreset:'desk',voiceOnly:true,voice:'marin',
  eagerness:'low',vision:{screen:1,seconds:{screen:14,both:0}}}

test('report separates sharing conditions, unknown overlap, face direction and reply timing',()=>{
  const both={camera:1,screen:1,both:1,seconds:{both:5}}
  const avatar={...base,voiceOnly:false,renderer:'anam',avatarModel:'cara-4',faceMode:'match'}
  const results=[base,{...base,vision:both},{...base,vision:{camera:1,screen:1}},
    {...base,vision:{...both,seconds:{both:0}}},avatar,{...avatar,faceMode:'default'},{...avatar,eagerness:'high'}]
  const {groups}=summarize({version:6,results})
  assert.equal(groups.length,7)
  assert.deepEqual(groups.slice(0,4).map(g=>g.condition.view),['screen','together','separate','overlap unconfirmed'])
  assert.equal(groups[1].overlapSeconds.median,5)
})

test('report keeps missing scores distinct from zeros and uses call medians, not pooled gaps',()=>{
  const results=[
    {...base,ratings:{Trust:5},verification:'Incorrect',samples:1,gap:250},
    {...base,ratings:{Trust:4},verification:'Correct',samples:10,gap:550},
    {...base,ratings:{Trust:0},verification:'Unchecked',samples:0,gap:120},
    {...base,verification:'No answer',ratings:{},samples:0,gap:null}
  ]
  const g=summarize({version:6,results}).groups[0]
  assert.deepEqual(g.callMedianGapMs,{median:400,n:2})
  assert.deepEqual(g.ratings.Trust,{median:4.5,n:2})
  assert.deepEqual(g.audioDelayMs,{median:null,n:0})
  assert.equal(g.checked,3)
  assert.equal(g.checkedWithTrust,2)
  assert.equal(g.highTrustChecked,2)
  assert.equal(g.highTrustIncorrect,1)
  assert.equal(g.answers['No answer'],1)
})

test('report separates continuous Anam, planned video time, actual voice handoffs and total limits',()=>{
  const full={...base,voiceOnly:false,renderer:'anam',limit:600,seconds:240}
  const split={...full,anamLimit:180}
  const {groups}=summarize({version:6,results:[
    full,{...split,seconds:40},{...split,voiceFrom:180},{...split,voiceFrom:140},
    {...split,anamLimit:60,voiceFrom:0},{...split,limit:900,voiceFrom:180},
    {...base,limit:600},{...base,limit:120},{...base,limit:120}
  ]})
  assert.equal(groups.length,7)
  assert.deepEqual(groups.map(g=>g.condition.output),[
    'anam','anam','anam-to-voice','anam-to-voice','anam-to-voice','voice','voice'
  ])
  assert.equal(groups[0].condition.anamLimitSeconds,null)
  assert.equal(groups[1].condition.anamLimitSeconds,180)
  assert.deepEqual(groups[1].voiceFromSeconds,{n:0,median:null})
  assert.deepEqual(groups[2].voiceFromSeconds,{n:2,median:160})
  assert.deepEqual(groups[3].voiceFromSeconds,{n:1,median:0})
  assert.equal(groups[4].condition.limitSeconds,900)
  assert.equal(groups[6].calls,2)
})

test('CLI accepts a single v6 export and withholds arbitrary input fields and error text',t=>{
  const dir=temp(t), marker='PrivateFixtureXYZ'
  const path=join(dir,marker+'.json')
  const run=()=>spawnSync(process.execPath,[analyzer,path],{encoding:'utf8'})
  const privateRow={...base,voice:marker,briefPreset:marker,face:marker,notes:marker,
    prompt:marker,ratings:{[marker]:3},date:marker,portrait:marker,verification:marker}
  const invalidTimes={...privateRow,voiceOnly:false,renderer:'anam',voiceFrom:marker,limit:marker,anamLimit:marker}
  writeFileSync(path,JSON.stringify({version:6,results:[invalidTimes,{mode:'emma'}]}))
  const ok=run()
  assert.equal(ok.status,0)
  assert.equal(JSON.parse(ok.stdout).rows,2)
  assert(![ok.stdout,ok.stderr].join('').includes(marker))
  for (const raw of [marker,JSON.stringify({version:5,results:[]}),JSON.stringify({version:6,results:[{mode:marker}]})]) {
    writeFileSync(path,raw)
    const failed=run()
    assert.equal(failed.status,1)
    assert(![failed.stdout,failed.stderr].join('').includes(marker))
  }
})

test('standalone package uses only checked-in code and can serve v6 in memory without opening a port',t=>{
  const dir=temp(t)
  for (const path of ['src','worker','Start-Duplex.command','server.mjs']) {
    cpSync(join(root,path),join(dir,path),{recursive:true})
  }
  const marker='DoNotBundleThisFixture'
  writeFileSync(join(dir,'.env'),'DUMMY='+marker)
  const build=spawnSync(process.execPath,[packer],{cwd:dir,encoding:'utf8'})
  assert.equal(build.status,0,build.stderr)
  const path=join(dir,'dist/Start-Duplex-v6.command'), launcher=read(path)
  if (process.platform!=='win32') assert(statSync(path).mode & 0o111)
  assert(!launcher.includes(marker) && !launcher.includes('loadEnvFile'))
  const preview=read(join(dir,'dist/Duplex-Check-v6.html'))
  assert(preview.includes('data-preview') && preview.includes('const preview=true'))
  assert(!preview.includes(marker))
  const body=launcher.split("<<'DUPLEX_STUDIO_END'\n")[1].split('\nDUPLEX_STUDIO_END\n')[0]
  assert.equal(body.split('\n  start(port)\n').length,2)
  const input=body.replace('\n  start(port)\n',[
    '',"  const res=await studio.fetch(new Request('http://127.0.0.1:4173/'),env)",
    '  const html=await res.text()',
    '  if(res.status!==200 || !html.includes("Duplex Studio · v6") || !html.includes("combinedView"))process.exitCode=1',''
  ].join('\n'))
  const result=spawnSync(process.execPath,['--input-type=module','-'],{input,cwd:dir,encoding:'utf8',timeout:5000})
  assert.equal(result.status,0,result.stderr?.slice(-300))
})

test('repository skill references, metadata and internal documentation links resolve',()=>{
  const files=[join(root,'README.md')]
  for (const dir of [join(root,'docs'),skills]) {
    for (const name of readdirSync(dir,{recursive:true})) {
      if (name.endsWith('.md')) files.push(join(dir,name))
    }
  }
  for (const name of readdirSync(skills)) {
    const start=join(skills,name,'SKILL.md')
    assert(read(start).startsWith('---\nname: '+name+'\n'))
    assert(read(join(skills,name,'agents/openai.yaml')).includes('$'+name+' '))
    assert(read(join(root,'README.md')).includes('.agents/skills/'+name+'/SKILL.md'))
  }
  for (const path of files) {
    for (const [,target] of read(path).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^<?https?:|^#/.test(target)) continue
      const dest=resolve(dirname(path),target.split('#')[0])
      assert(!relative(root,dest).startsWith('..') && existsSync(dest),path+' → '+target)
    }
  }
})
