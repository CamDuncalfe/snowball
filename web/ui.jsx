import {missing,mayShare} from './health.mjs'
document.documentElement.style.setProperty('--beats','url(./beats.webp)')
import {Mark} from './Mark.jsx'
import {fallback,cleanTurn} from './local.mjs'
import {quickDecision,normalize} from './decisions.mjs'
import {compose} from './compose.mjs'
import Tool from './Tool.jsx'
import {budgetFact,route,joined} from './whatif.mjs'
import {fresh,hear,plan,draft as nextDraft} from './moments.mjs'
import React from 'react'
import {createRoot} from 'react-dom/client'
import {createLibrary,defineComponent,Renderer} from '@openuidev/react-lang'
import {z} from 'zod'
import {merge,recap,topics} from './agenda.mjs'
import './style.css'
import './track.css'
import {topicTime} from './timing.mjs'
import {pack,carry,extract} from './memory.mjs'
import {Settings} from './session.jsx'
import Day from './Day.jsx'
import Library from './Library.jsx'
import {HaloRow,haloBody} from './Halo.jsx'
let halo={state:'off',note:''}
import {defaults,build,format,cover,progress,log,unlog,latest,blank} from './playbook.mjs'
import {parseEml,asks,search,scope,meetingDocs,newest,when} from './retrieve.mjs'
import {mount} from './surface.jsx'
let meetings=[],windows=[],prefs={follow:'',progress:false,retention:0,rule:'',autoShare:false,playbooks:'',full:false},mail={name:'',count:0},wide=1200
// Quiet call is the default: one small card at a time, the agenda folded into a pill. The full guide is a preference.
const calm=()=>!prefs.full&&!window.FULL_GUIDE
function setPrefs(x){Object.assign(prefs,x);send('prefs',prefs);draw()}
function openLibrary(id='',tab='Recap'){
  focus();send('library');s.select=typeof id==='string'?id:'';s.tab=tab;go('library')
}
function today(){focus();send('library');send('upcoming');go('board')}
function save(row,share=false,pictures=false){const {movie,status,result,...data}=row;send('save',{id:row.id,row:data,share,pictures,rule:prefs.rule})}
function checkpoint(){if(s.running&&s.id)save(pack(s))}
function restore(){s=init();draw()}

const send=(cmd,x={})=>window.webkit.messageHandlers.snow.postMessage({cmd,...x})
const root=createRoot(document.getElementById('root'))
const draw=()=>{
 if(s.running){
   const prev=s.timer
   s.timer=topicTime(order(),s.end,prev)
   if(s.pace&&s.timer&&(prev?.item!==s.timer.item||prev.budget!==s.timer.budget)){
     s.pace=Math.ceil(s.timer.budget/1000);s.until=s.timer.start+s.timer.budget
   }
   const cur=s.items[next()]
   if(cur!==s.shown){s.shown=cur;s.promptOff=false;if(cur)lookups(cur)}
 }
 publish()
 root.render(<App/>)
 // For the proof: the most cards ever on screen at once.
 if(s.running)setTimeout(()=>{const n=document.querySelectorAll('main.live>section,main.live>div').length;window.snowMost=Math.max(window.snowMost||0,n)},0)
}
const init=()=>({seenKeys:new Set(),engine:'Basic',mode:'off',window:0,turns:[],people:[],project:'',count:0,stamp:0,beat:'',pending:[],view:'setup',items:[],title:'Quick meeting',minutes:30,raw:'',tasks:[],decisions:[],parked:[],tools:[],active:[],queue:[],seen:new Set(),lines:[],quiet:false,notice:'',mic:false,app:0,running:false,pace:0,manual:'',edit:false,type:'',answer:null,asking:null,promptOff:false,sheet:false,n:0,brain:fresh(),moment:null,later:[],trail:[],unfold:false})
let s=init(),apps=[],remind=false,events=[],drag
function animate(beat){
  const current=s,stamp=++s.stamp
  s.beat=beat;draw();if(halo.state==='on')send('halo',{action:'beat',beat})
  setTimeout(()=>{if(current===s&&stamp===s.stamp)change({beat:''})},beat==='save'?2750:beat==='think'?1200:2000)
}
function go(view){s.view=view;s.notice='';draw()}
function change(p){Object.assign(s,p);draw()}
function focus(){send('focus')}
function paste(){focus();if(s.view==='invite'){setEvent(s.invite)} s.back=s.running?'agenda':'setup';go('paste')}
function add(){
  s.items=merge(s.items,s.raw)
  s.raw='';go(s.back)
}
function setEvent(e){
  s.type='';s.project=e.title;s.title=e.title;s.minutes=Math.min(240,e.minutes);s.people=e.people||[];s.event=e.event;s.join=e.join
  s.items=merge([],e.notes+'\n'+carry(meetings,e.title).join('\n'));go('setup')
}
function start(){
  s.title=s.title.trim()||'Quick meeting';s.running=true;s.start=Date.now();s.end=s.start+60000*s.minutes;go(s.items.length?'pill':'agenda')
  s.id=crypto.randomUUID();s.share=prefs.autoShare&&!s.private
  for(const k in sent)delete sent[k]
  checkpoint()
  send('start',{mic:s.mic,app:s.app,mode:s.mode,window:s.window,id:s.id,event:s.event||'',bundle:s.bundle||''})
}
function stop(){
  if(s.finishing||!s.running)return
  s.finishing=true;s.saved=null;s.beat='';s.pending=[]
  send('stop');go('finishing')
}
function finish(){
  if(!s.finishing)return
  s.finishing=false;s.running=false;s.entry=pack(s);s.summary=s.entry.summary;s.queue=[];s.moment=null;s.later=[]
  if(calm()){
    // After a quiet call the first screen is the one thing to do next. The recap stays one click away.
    const p=plan({title:s.title,steps:s.brain.steps,waiting:s.brain.waiting,decisions:s.decisions,parked:s.parked,turns:s.turns,facts:s.trail.filter(t=>t.kind==='fact')})
    s.entry.next=p;s.entry.trail=s.trail
    if(p.primary){s.entry.draft=nextDraft(p,{decisions:s.decisions,parked:s.parked});s.entry.summary='Next: '+p.primary.head+'\n\n'+s.entry.summary;s.summary=s.entry.summary}
  }
  const share=mayShare(s)
  // Keep input evidence until the native streams finish draining. A late loss still blocks sharing.
  const absent=missing(s)
  s.active=[]
  save(s.entry,share)
  if(s.interrupted||absent.length||s.share&&!share)s.notice='Check the transcript. '+(s.share&&!share?'Agent handoff paused. ':'')+(absent.length?'Not captured: '+absent.join(', '):s.interrupted?'Capture was interrupted.':'No speech recorded.')
  go(calm()?'next':'recap')
}
function editRecap(summary){
  s.summary=summary;s.copied=false
  s.entry[s.drafted?'draft':'summary']=summary;if(!s.drafted&&!s.items.some(i=>i.log?.notes?.length))s.entry.draft='Thanks for your time. Here’s where we landed:\n\n'+summary;save(s.entry);draw()
}
function update(i,p){Object.assign(s.items[i],p);draw()}
function move(i,n){if(n>=0&&n<s.items.length){s.items.splice(n,0,...s.items.splice(i,1));draw()}}
// The current section is the one the person chose, else the first open one. Order on screen never changes.
function next(){const i=s.items.indexOf(s.at);return i>=0&&!s.items[i].done?i:s.items.findIndex(x=>!x.done)}
function order(){const i=next();return i<0?s.items:[s.items[i],...s.items.filter((x,j)=>j!==i)]}
function pin(i){if(i>=0){s.items[i].done=false;s.at=s.items[i];draw()}}
function remaining(){return Math.max(0,Math.ceil((s.end-Date.now())/1000))}
function clock(t){return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
function control(kind,label,options){
  if(!s.running||!spec[kind]||!label)return
  const key=kind+normalize(label)
  if(s.seen.has(key))return
  if(kind==='Move'&&!s.items.some(x=>!x.done&&x.title===label))return
  s.seen.add(key)
  const card={kind,label,key,options}
  if(s.queue.length>=8)s.seen.delete(s.queue.pop().key)
  // Never replace a control under the pointer.
  if(kind==='Choice'||kind==='Decision'){
    let index=Math.min(1,s.queue.length)
    while(['Choice','Decision'].includes(s.queue[index]?.kind))index++
    s.queue.splice(index,0,card)
  }
  else s.queue.push(card)
  draw()
  return card
}
function line(who,text){
  const turn=cleanTurn(text)
  if(!s.running||!turn)return
  if(!s.lastVoice||Date.now()-s.lastVoice>6500)animate(who)
  s.lines.push(who+': '+turn)
  const at=Math.max(0,((s.voices?.[who]||Date.now())-s.start)/1000)
  if(s.voices)delete s.voices[who]
  s.turns.push({source:who,text:turn,at})
  for(const c of cover(s.items,{source:who,text:turn,at},next()))if(c.kind==='check')log(s.items[c.index],'notes',c.entry.text+': “'+c.entry.ev.quote+'”',{from:who+' '+clock(Math.floor(at)),n:++s.n})
  if(s.mode!=='off'&&/\b(this one|that one|move|button|screen|slide|here|previous|design)\b/i.test(turn))send('mark')
  checkpoint()
  if(s.finishing)return
  // A request can arrive as two transcript segments. The tool reads both.
  const whole=joined(s.lastLine,who,turn,Date.now(),s.tooled);s.lastLine={who,text:whole,time:Date.now()}
  const needsTool=s.engine!=='Basic'&&/\d|cost|budget|compare|previous|earlier|designs|versus|buffer|conference|how (much|many|long)|find a time|next week|available|schedule|split|estimate|price|rate|options|deadline/i.test(turn)
  if(calm())return quietLine(who,turn,at,whole)
  const quick=needsTool&&/find a time|compare|previous design|availability/i.test(turn)?null:quickDecision(turn)
  if(quick){
    control(quick.kind,quick.label,quick.options)
    draw();return
  }
  const q=who==='Call'&&asks(turn)
  if(q){
    const toolRequest=needsTool&&/\b(?:compare|split|calculate|estimate|previous design|availability|find a time)\b|\d.*\d/i.test(turn)
    if(!toolRequest){ask(q,!q.lookup);if(q.lookup){draw();return}}
  }
  const data={agenda:s.items.map(x=>x.title).slice(0,24),current:s.items[next()]?.title,source:who,turn:turn.slice(0,650)}
  const simple=fallback(data)
  if(prefs.progress&&simple[0]==='Move'){
    const target=s.items.findIndex(x=>x.title===simple[1])
    if(next()>=0&&target===next()+1){update(next(),{done:true});checkpoint();return}
  }
  if(s.engine==='Basic'||simple[0]==='Move'){if(simple.length)control(...simple);draw();return}
  data.compose=needsTool&&!simple.length
  // The model answers in order. Small talk waits its turn in a short line; a request with figures gets a longer one.
  if(s.pending.length>=(data.compose?5:3)){if(simple.length)control(...simple);return}
  if(data.compose)data.turn=whole.slice(-650)
  s.pending.push({turn:data.turn,last:turn,at:Date.now(),simple,compose:data.compose,from:who+' '+clock(Math.floor(at))})
  const current=s,stamp=s.stamp
  setTimeout(()=>{if(s===current&&s.stamp===stamp&&s.pending.length)animate('think')},850)
  send('analyze',{data});draw()
}
// Quiet call. Each turn goes through the rules in moments.mjs and yields at most one small card.
// Sections follow the talk without asking, moving on by voice needs no click, and a figure question
// still reaches the model for a generated tool.
function quietLine(who,turn,at,whole){
  const t=s.turns[s.turns.length-1]
  const r=hear(s.brain,s.turns,t,s.items)
  if(r.resolved)settle(r.resolved.key,r.resolved.result,r.resolved.answer==='yes'?'Open to it':'Later',true)
  syncSteps()
  if(r.moment)present(r.moment)
  follow()
  if(!r.moment){
    const quick=quickDecision(turn)
    if(quick?.kind==='Choice')present({kind:'decide',key:'choice-'+normalize(quick.label),head:quick.label,options:quick.options,plain:true,quote:turn,from:who,at})
    else if(quick?.kind==='Decision'&&!s.decisions.some(x=>normalize(x)===normalize(quick.label))){
      s.decisions.push(quick.label);if(s.items[next()])log(s.items[next()],'decisions',quick.label,{n:++s.n})
      present({kind:'step',key:'agreed-'+normalize(quick.label),head:quick.label,tag:'Decision',quote:turn,from:who,at})
    }
  }
  const simple=fallback({agenda:s.items.map(x=>x.title).slice(0,24),current:s.items[next()]?.title,source:who,turn:turn.slice(0,650)})
  if(simple[0]==='Move'){pin(s.items.findIndex(x=>x.title===simple[1]));checkpoint();return}
  if((simple[0]==='Tangent'||simple[0]==='Topic')&&!s.parked.includes(simple[1]))s.parked.push(simple[1])
  // Their question, when this call has no answer: look in the chosen mail folder and saved meetings. Silent unless it finds something.
  const q=!r.moment&&who==='Call'&&asks(turn)
  if(q&&q.lookup)ask(q,true)
  const sum=s.engine!=='Basic'&&/\d/.test(whole)&&/\b(?:how much (?:is|are|would|will|for)|what would .{0,60}\bcost|what does .{0,40}\bcome to|calculate|split (?:it|that|the)|find a time|compare the|previous design)\b/i.test(whole)
  if(sum&&s.pending.length<5){
    s.pending.push({turn:whole.slice(-650),last:turn,at:Date.now(),simple:[],compose:true,from:who+' '+clock(Math.floor(at))})
    const current=s,stamp=s.stamp
    setTimeout(()=>{if(s===current&&s.stamp===stamp&&s.pending.length)animate('think')},850)
    send('analyze',{data:{agenda:s.items.map(x=>x.title).slice(0,24),current:s.items[next()]?.title,source:who,turn:whole.slice(-650),compose:true}})
  }
  draw()
}
// The agenda follows the conversation: a section whose checklist is covered is finished, and the
// current section is the first one that still has something open.
function follow(){
  const cur=s.items[next()]
  if(!cur||s.at&&s.at===cur&&!(cur.checks||[]).length)return
  const open=x=>(x.checks||[]).some(c=>!c.done)
  if((cur.checks||[]).length&&!open(cur)){onward(next());return}
  // Talk has moved on when a later section's checklist starts filling in.
  const i=next(),ahead=s.items.findIndex((x,j)=>j>i&&!x.done&&(x.checks||[]).some(c=>c.done))
  if(ahead>i&&!(cur.checks||[]).length){for(let j=i;j<ahead;j++)if(!(s.items[j].checks||[]).length)s.items[j].done=true;s.at=s.items[ahead]}
}
// Every promise heard is a saved next step, with or without a card. A later, fuller wording replaces the earlier one.
function syncSteps(){
  for(const x of s.brain.steps){
    if(x.savedAs===x.label)continue
    if(x.savedAs){s.tasks=s.tasks.map(t=>t===x.savedAs?x.label:t);for(const i of s.items)for(const row of i.log?.tasks||[])if(row.text===x.savedAs)row.text=x.label}
    else if(!s.tasks.includes(x.label)){s.tasks.push(x.label);if(s.items[next()])log(s.items[next()],'tasks',x.label,{n:++s.n})}
    x.savedAs=x.label
    if(!s.trail.some(t=>t.key===x.key))s.trail.push({kind:'step',key:x.key,head:x.label,figure:'',quote:x.quote||'',from:'You',at:x.at??null,outcome:'saved, counted on another card'})
  }
}
const life={step:3400,fact:10000,decide:16000,hint:9000,done:1700}
// A replayed transcript runs faster than speech. Card lifetimes shrink with it so the queue behaves as it would live.
const lasts=k=>Math.max(60,life[k]/(window.QUIET_SPEED||1))
const rank={decide:3,fact:2,hint:1,step:1,done:0}
const trailOf=m=>s.trail.find(t=>t.key===m.key)
function present(m){
  if(s.seenKeys.has(m.key))return
  s.seenKeys.add(m.key);m.born=Date.now()
  const had=s.trail.find(t=>t.key===m.key)
  if(had)had.outcome=''
  else s.trail.push({kind:m.kind,key:m.key,head:m.head,figure:m.figure||'',quote:m.quote||'',from:m.from||'',at:m.at??null,outcome:''})
  // Promises made back to back share one card: it takes the newest and counts them.
  if(m.kind==='step'&&!m.tag&&s.moment?.kind==='step'&&!s.moment.tag){
    const c=s.moment
    c.count=(c.count||1)+(m.count||1);c.head=m.head;c.key=m.key;c.until=Date.now()+lasts('step');trailOf(m).outcome='shown with the one before';draw();return
  }
  if(!s.moment)return showMoment(m)
  if(rank[m.kind]>rank[s.moment.kind]&&!s.moment.hold){endMoment('',false);showMoment(m)}
  else{s.later.push(m);if(s.later.length>2)s.later.shift()}
}
function showMoment(m){
  s.moment=m;m.until=Date.now()+lasts(m.kind);m.shown=Date.now()
  const current=s
  animate(m.kind==='step'||m.kind==='done'?'save':m.kind==='fact'?'Call':'think')
  const tick=()=>{if(s!==current||s.moment!==m)return;if(m.hold||m.open)return setTimeout(tick,400);const left=m.until-Date.now();if(left<=0)endMoment('');else setTimeout(tick,left+20)}
  setTimeout(tick,lasts(m.kind)+20)
}
function endMoment(outcome,advance=true){
  const m=s.moment
  if(!m)return
  const row=trailOf(m)
  if(row&&!row.outcome)row.outcome=outcome||(m.kind==='decide'?'left open':'shown')
  // A decision nobody answered is not lost. It waits in the recap as something to revisit.
  if(m.kind==='decide'&&!outcome){const label=m.head.replace(/\?$/,'');if(!s.parked.includes(label))s.parked.push(label);if(s.brain.open?.key===m.key)s.brain.open=null}
  s.moment=null
  while(advance&&s.later.length){const n=s.later.shift();if(Date.now()-n.born<25000/(window.QUIET_SPEED||1)){showMoment(n);break}}
  checkpoint();draw()
}
function settle(key,result,said,spoken=false){
  const m=s.moment?.key===key?s.moment:s.later.find(x=>x.key===key),row=s.trail.find(t=>t.key===key)
  const label=m?.plain?result:(row?.head||'').replace(/\?$/,'')+': '+result.toLowerCase()
  if(/later/i.test(result)){const open=(row?.head||'').replace(/\?$/,'');if(open&&!s.parked.includes(open))s.parked.push(open)}
  else if(!s.decisions.some(x=>normalize(x)===normalize(label))){s.decisions.push(label);if(s.items[next()])log(s.items[next()],'decisions',label,{n:++s.n})}
  if(row)row.outcome=(spoken?'answered aloud: ':'chosen: ')+said
  if(s.brain.open?.key===key)s.brain.open=null
  s.later=s.later.filter(x=>x.key!==key)
  if(s.moment?.key===key){s.moment=null;showMoment({kind:'done',key:key+'-done',head:said,spoken})}
  checkpoint();draw()
}
function undoStep(m){
  s.tasks=s.tasks.filter(t=>t!==m.head);unlog(s.items,'tasks',m.head)
  for(const x of s.brain.steps)if(x.key===m.key)s.brain.shown.add(x.key)
  if(m.tag){s.decisions=s.decisions.filter(t=>t!==m.head);unlog(s.items,'decisions',m.head)}
  s.brain.steps=s.brain.steps.filter(x=>x.key!==m.key)
  endMoment('undone')
}
window.snowQuiet=()=>({moment:s.moment?{kind:s.moment.kind,head:s.moment.head}:null,waiting:s.later.length,trail:s.trail.map(t=>({kind:t.kind,key:t.key,outcome:t.outcome})),steps:s.brain.steps.map(x=>x.kind),tasks:s.tasks.length,decisions:s.decisions.length,parked:s.parked.length,current:s.items[next()]?.title||'',unfold:!!s.unfold})
window.fromMac=(name,x)=>{
  switch(name){
    case 'upcoming':events=x;break
    case 'room':document.documentElement.style.setProperty('--room',x+'px');break
    case 'library':meetings=x.map(m=>({...m,frames:m.frames||[]}));break
    case 'prefs':prefs=x;break
    case 'wide':wide=x;break
    case 'mail':mail=x;break
    case 'mailData':mailData(x);return
    case 'act':surfaceAct(x);return
    case 'recentFrames':if(s.running&&s.id===x.id)s.frames=x.frames;break
    case 'slots':window.dispatchEvent(new CustomEvent('snow-slots',{detail:x}));return
    case 'image':window.dispatchEvent(new CustomEvent('snow-image',{detail:x}));return
    case 'count':s.count=x;break
    case 'windows':windows=x;break
    case 'halo':halo=x;haloBody(x);break
    case 'startFailed':s.running=false;s.view='setup';s.storage=x;break
    case 'storeError':s.storage=x;break
    case 'finished':finish();return
    case 'autoEnd':if(s.running)stop();return
    case 'autoStart':
      if(!s.running&&['prompt','invite','setup','recap'].includes(s.view)&&!s.private){
        s=init();setEvent(x);s.app=x.app;s.bundle=x.bundle;s.mic=true;start()
      }return
    case 'import':{
      const v=init();v.id=crypto.randomUUID();v.title=x.title;v.start=x.start
      v.turns=x.text.split(/\n/).filter(t=>t.trim()).map(text=>({source:'Import',text,at:null}))
      const row=pack(v);row.duration=0;save(row);return
    }
    case 'apps':apps=x;break
    case 'remind':remind=x;break
    case 'paste':if(x)s.raw=x;else s.notice='Clipboard is empty. Paste or type your agenda.';break
    case 'notice':s.notice=x;break
    case 'calendar':if(s.running||s.view!=='setup')return;events=x;go('calendar');break
    case 'invite':if(!s.running&&['setup','recap'].includes(s.view)){if(s.view==='recap')s=init();s.invite=x;go('invite')}break
    case 'prompt':if(['setup','recap'].includes(s.view)){if(s.view==='recap')s=init();go('prompt')};break
    case 'active':
      if(s.running&&!s.active.includes(x))s.active.push(x)
      if(s.warnedInput&&!missing(s).length&&s.notice.startsWith('No signal from '))s.notice=''
      break
    case 'lost':s.interrupted=true;s.active=s.active.filter(a=>a!==x);break
    case 'You':case 'Call':line(name,x);break
    case 'voice':if(s.running){s.voices??={};s.voices[x]??=Date.now();s.lastVoice=Date.now();if(s.beat!=='save'&&!s.asking)animate(x)}break
    case 'testInput':s.testInput=true;s.title='Website launch';break
    case 'engine':s.engine=x;break
    case 'card':{
      const basic=s.pending.shift()
      if(basic?.compose){
        const plan=x[0]==='Compose'&&compose(x[1],basic.turn)
        if(plan&&!s.finishing&&Date.now()-basic.at<24000)tool(plan,basic.turn,basic.from)
        // Two sentences can throw a small model. The one with the figures gets one more try on its own.
        else if(!plan&&!basic.retry&&basic.last!==basic.turn&&!s.finishing&&/\d/.test(basic.last)&&s.pending.length<5){
          s.pending.push({...basic,turn:basic.last,retry:true});send('analyze',{data:{compose:true,turn:basic.last}})
        }
      }else{
        const card=x.length===2&&x[0]!=='Compose'?control(...x):basic?.simple?.length?control(...basic.simple):null
        if(card)card.src=basic?.turn
      }
      if(!s.asking&&s.beat==='think'){s.beat='';if(halo.state==='on')send('halo',{action:'beat',beat:'idle'})}
      break
    }
  }
  draw()
}
const spec={
 Compose:['Interactive'],
 Tangent:['New topic','Park it','Add to agenda'],
 Topic:['New agenda item','Add topic','Park it'],
 Task:['Next step','Save task','Edit'],
 Choice:['Quick decision'],
 Decision:['Decision','Confirm','Revisit later'],
 Move:['Moving on?','Switch topic','Finish current'],
 Hint:['Worth asking','Asked','Save for later'],
 Pace:['Time check','Split time','Prioritize'],
 Wrap:['Before you go','Bring it up','Next meeting']
}
// A generated tool card. It carries a budget stated earlier in the call, if any, and the section a
// saved result belongs to. A fuller version of the same request replaces an untouched earlier card.
function tool(plan,turn,from=''){
  const sums=plan.parts.filter(p=>p.kind==='MATH'),money=sums.some(p=>p.unit==='$')
  const fact=sums.length===1&&money?budgetFact(s.turns,turn):null
  const cap=fact&&{...fact,from:[fact.source,fact.at!=null?clock(Math.floor(fact.at)):''].filter(Boolean).join(' ')}
  const target=route(s.items,turn+' '+plan.title,next(),money)
  // One request, one card: an untouched tool or passing suggestion from an earlier part of it gives way.
  const old=s.queue.findIndex(c=>['Compose','Tangent','Topic','Hint'].includes(c.kind)&&c.src&&c.src!==turn&&turn.includes(c.src)&&!c.touched)
  const card=control('Compose',turn,{plan,token:crypto.randomUUID(),cap,target,asked:{text:turn.length>200?turn.slice(0,197).replace(/\s+\S*$/,'')+'…':turn,from}})
  if(!card)return
  card.src=turn;s.tooled=turn
  if(old>=0){s.queue.splice(s.queue.indexOf(card),1);s.seen.delete(s.queue[old].key);s.queue.splice(old,1,card)}
}
function decide(card,result,extra){
  if(card!==s.queue[0])return
  const fresh=!s.decisions.some(x=>normalize(x)===normalize(result))
  const cur=next(),target=s.items[extra?.target]?extra.target:cur
  if(fresh)s.decisions.push(result)
  if(fresh&&s.items[target])log(s.items[target],'decisions',result,{n:++s.n})
  if(fresh&&extra?.record)s.tools.push({...extra.record,line:result,section:s.items[target]?.title||'',at:Math.max(0,Math.floor((Date.now()-s.start)/1000))})
  s.queue.shift()
  const saved={card,result,fresh,topic:s.items[cur],filed:fresh&&target!==cur?s.items[target]:null}
  if(fresh){checkpoint();animate('save')}change({saved})
  setTimeout(()=>{if(s.saved===saved)change({saved:null})},3500)
}
function undo(){
  const {card,result}=s.saved
  s.decisions=s.decisions.filter(x=>x!==result);unlog(s.items,'decisions',result);s.tools=s.tools.filter(t=>t.line!==result)
  s.queue.unshift(card);checkpoint()
  change({saved:null,beat:''})
}
function act(k,t,a){
  if(a==='Confirm')return decide(s.queue[0],t)
  if(a==='Edit'){change({edit:true,editText:t});focus();return}
  if(['Park it','Revisit later','Save for later','Next meeting'].includes(a))s.parked.push(t)
  if(['Add topic','Add to agenda'].includes(a))s.items=merge(s.items,t)
  if(a==='Save task'){s.tasks.push(t);if(s.items[next()])log(s.items[next()],'tasks',t,{n:++s.n});animate('save')}
  if(a==='Split time'){s.timer=null;s.pace=Math.ceil(remaining()/Math.max(1,s.items.filter(x=>!x.done).length));s.until=Date.now()+1000*s.pace;s.view='agenda'}
  if(a==='Prioritize')s.view='agenda'
  if(a==='Finish current'&&next()>=0)s.items[next()].done=true
  if(a==='Switch topic'||a==='Bring it up')pin(s.items.findIndex(x=>x.title===t))
  if(a==='Next meeting')s.items=s.items.filter(x=>x.title!==t)
  s.queue.shift();s.edit=false;s.saved=null;draw()
}
function dragCard(e){if(!e.target.closest('button'))send('drag')}
function Card({k,t}){
  const [title,a,b]=spec[k]
  const card=s.queue[0]
  if(k==='Choice'&&card?.kind==='Choice')return <section className="card choice">
    <div className="line handle" onMouseDown={dragCard}><strong className="blue">Quick decision</strong><button className="icon" aria-label="Dismiss" onClick={()=>act(k,t,'')}>×</button></div>
    <h2>{t}</h2>
    <div className="row equal">{card.options.map(o=><button key={o.text} onClick={()=>decide(card,o.result)}>{o.text}</button>)}</div>
    <button className="link" onClick={()=>act(k,t,'Revisit later')}>Revisit later</button>
  </section>
  return <section className="card">
    <div className="line handle" onMouseDown={dragCard}><strong className="blue">{title}</strong><button aria-label="Dismiss" className="icon" onClick={()=>act(k,t,'')}>×</button></div>
    {s.edit?<input autoFocus value={s.editText} onChange={e=>change({editText:e.target.value})}/>:<h2>{t}</h2>}
    <div className="row"><button className="primary" disabled={s.edit&&!s.editText.trim()} onClick={()=>act(k,s.edit?s.editText:t,a)}>{a}</button>
    {!s.edit&&<button onClick={()=>act(k,t,b)}>{b}</button>}</div></section>
}
const controls=Object.keys(spec).map(k=>defineComponent({name:k,description:spec[k][0],props:z.object({title:z.string()}),component:({props})=><Card k={k} t={props.title}/>}))
const library=createLibrary({id:'snowballMac',root:'Task',components:controls})
function Suggestion(){
  if(s.saved){
    const {fresh,topic,result,filed}=s.saved
    return <section className="saved">
      <div className="line" role="status"><span>{fresh?filed?'Saved to '+filed.title:'Saved':'Already saved'} · {result}</span>{fresh&&<button className="link" onClick={undo}>Undo</button>}</div>
      {topic&&!filed&&!topic.done&&s.items[next()]===topic&&<button className="complete" onClick={()=>{topic.done=true;change({saved:null})}}>✓ Finish {topic.title}</button>}
    </section>
  }
  const c=s.queue[0]
  if(!c)return null
  if(c.kind==='Compose')return <Tool key={c.key} card={c} frames={s.frames} id={s.id} send={send} focus={focus} sections={s.items.map(x=>x.title)} current={next()} save={(v,extra)=>{decide(c,v,extra);checkpoint()}} close={()=>{s.queue.shift();draw()}}/>
  return <Renderer key={c.key} library={library} response={'root = '+c.kind+'('+JSON.stringify(c.label)+')'} isStreaming={false}/>
}
// The one card of a quiet call. Two text styles: a small label and a heading. Nothing else.
function QuietCard({kind}){
  const m=s.moment
  // Held, open and kept live in the card so it redraws itself, and on the moment so its timer knows.
  const [,redraw]=React.useReducer(n=>n+1,0)
  if(!m||m.kind!==kind)return null
  const hold=on=>{if(on&&!m.hold){m.hold=true;m.rest=m.until-Date.now()}else if(!on&&m.hold){m.hold=false;m.until=Date.now()+Math.max(1500,m.rest||0)}redraw()}
  const fuse=<i className="fuse" style={{animationDuration:lasts(m.kind)+'ms',animationPlayState:m.hold||m.open?'paused':'running'}}/>
  if(kind==='done')return <section className="qcard done" role="status"><b className="tick">✓</b><h2>{m.head}</h2>{m.spoken&&<small>Heard you</small>}</section>
  if(kind==='step')return <section className="qcard step" role="status" onPointerEnter={()=>hold(true)} onPointerLeave={()=>hold(false)}>
    <b className="tick">✓</b><div><small>{m.tag||(m.count>1?'Next steps · '+m.count:'Next step')}</small><h2>{m.head}</h2></div><button className="link" onClick={()=>undoStep(m)}>Undo</button>{fuse}</section>
  if(kind==='decide')return <section className="qcard decide" onPointerEnter={()=>hold(true)} onPointerLeave={()=>hold(false)}>
    <h2>{m.head}</h2>
    <div className="row equal">{m.options.map((o,i)=><button key={o.text} className={i===0&&!m.plain?'primary':''} onClick={()=>settle(m.key,o.result,o.text)}>{o.text}</button>)}</div>{fuse}</section>
  if(kind==='hint')return <section className="qcard hint" role="status" onPointerEnter={()=>hold(true)} onPointerLeave={()=>hold(false)}>
    <div><small>{m.label||'Before you go'}</small><h2>{m.head}</h2></div><button className="icon" aria-label="Dismiss" onClick={()=>endMoment('dismissed')}>×</button>{fuse}</section>
  return <section className={'qcard fact'+(m.open?' open':'')} onPointerEnter={()=>hold(true)} onPointerLeave={()=>hold(false)}>
    <button className="body" aria-expanded={!!m.open} title={m.open?'Hide the source':'Show where this comes from'} onClick={()=>{m.open=!m.open;if(!m.open)m.until=Date.now()+4000;const row=trailOf(m);if(row&&m.open)row.outcome='source opened';redraw()}}>
      <small>{m.head}</small><h2>{m.figure}</h2></button>
    {m.open&&<div className="source"><p>“{m.quote}”</p><small>{[m.from,m.at!=null?clock(Math.floor(m.at)):''].filter(Boolean).join(' · ')}</small>
      {m.keep&&<button className="link" disabled={m.kept} onClick={()=>{const cur=s.items[next()];if(cur){log(cur,'notes',m.quote,{from:m.from,n:++s.n});m.kept=true;checkpoint();redraw()}}}>{m.kept?'In notes':'Keep in notes'}</button>}</div>}
    <button className="icon" aria-label="Dismiss" onClick={()=>endMoment('dismissed')}>×</button>{fuse}</section>
}
const quietParts=['step','fact','decide','hint','done'].map(kind=>defineComponent({name:'Quiet'+kind[0].toUpperCase()+kind.slice(1),description:'One small '+kind+' card during a call',props:z.object({title:z.string()}),component:()=><QuietCard kind={kind}/>}))
const quietLibrary=createLibrary({id:'snowballQuiet',root:'QuietStep',components:quietParts})
function Quiet(){
  const m=s.moment
  if(!m)return null
  return <Renderer key={m.key} library={quietLibrary} response={'root = Quiet'+m.kind[0].toUpperCase()+m.kind.slice(1)+'('+JSON.stringify(m.head)+')'} isStreaming={false}/>
}
// After the call: the next step, ready to act on. Everything else is behind one quiet row.
function Next(){
  const p=s.entry.next,[open,setOpen]=React.useState(''),[did,setDid]=React.useState('')
  const more=k=>setOpen(open===k?'':k)
  const text=s.entry.draft
  const run=([a,label])=>{
    if(a==='copy'){send('copy',{text});setDid(label)}
    else if(a==='open'){send('openApp',{app:(label.match(/Open (.+)$/)?.[1]||'').toLowerCase()});setDid(label)}
    else openLibrary(s.entry.id,'Draft')
  }
  if(!p?.primary)return <div className="next">{head(s.title)}
    <small>Saved on this Mac</small><h2>No next step was promised</h2>
    <div className="row"><button className="primary" onClick={()=>openLibrary(s.entry.id)}>Open the recap</button><button onClick={restore}>Done</button></div></div>
  const rows={also:p.also,waiting:p.waiting}
  return <div className="next">{head(s.title)}
    <small>Next step</small>
    <h2>{p.primary.head}</h2>
    {(p.price||p.length)&&p.primary.kind!=='invite'&&<p className="ready">{[p.price,p.length&&p.length.toLowerCase()].filter(Boolean).join(' · ')}</p>}
    {p.primary.kind==='invite'&&<p className="ready">Nothing is sent for you.</p>}
    <div className="row equal">{p.primary.actions.map((a,i)=><button key={a[1]} className={i===0?'primary':''} onClick={()=>run(a)}>{did===a[1]?(a[0]==='copy'?'Copied':'Opened'):a[1]}</button>)}</div>
    <nav className="more" aria-label="More from this call">
      {p.also.length>0&&<button className="link" aria-expanded={open==='also'} onClick={()=>more('also')}>Also promised · {p.also.length}</button>}
      {p.waiting.length>0&&<button className="link" aria-expanded={open==='waiting'} onClick={()=>more('waiting')}>Waiting on them · {p.waiting.length}</button>}
      <button className="link" aria-expanded={open==='why'} onClick={()=>more('why')}>Why</button></nav>
    {rows[open]&&<ul className="list">{rows[open].map(x=><li key={x}>{x}</li>)}</ul>}
    {open==='why'&&<ul className="list why">{p.why.map(x=><li key={x.text}>{x.text}{x.from&&<small> {x.from}</small>}</li>)}
      {s.parked.length>0&&<li>Left open: {s.parked.join(', ')}</li>}</ul>}
    <footer><button className="link" onClick={()=>openLibrary(s.entry.id)}>Recap and transcript ›</button><button onClick={restore}>Done</button></footer>
  </div>
}
function Drag(){return <span className="drag" title="Drag Snowball" onPointerDown={e=>{drag=[e.screenX,e.screenY];e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(drag){send('offset',{x:e.screenX-drag[0],y:e.screenY-drag[1]});drag=[e.screenX,e.screenY]}}} onLostPointerCapture={()=>drag=null}><Mark beat={s.beat} stamp={s.stamp}/></span>}
function head(label,close=()=>send('hide')){return <header><Drag/><b>{label}</b><button className="icon" aria-label="Close" onClick={close}>×</button></header>}
function Rows(){
  return <div className="rows">{s.items.map((x,i)=><div className={'item '+(x.done?'done':s.running&&i===next()?'current':'')} key={i}>
    {s.running?<button className="check" aria-label={x.done?'Reopen':'Complete'} onClick={()=>update(i,{done:!x.done})}>{x.done?'✓':''}</button>:<small>{String(i+1).padStart(2,'0')}</small>}
    <input value={x.title} aria-label={'Topic '+(i+1)} onChange={e=>update(i,{title:e.target.value})} onBlur={()=>{if(!x.title.trim()){s.items.splice(i,1);draw()}}}/>
    <button className="icon up" disabled={i===0} title="Move up" onClick={()=>move(i,i-1)}>↑</button>
    <button className="icon up" disabled={i===s.items.length-1} title="Move down" onClick={()=>move(i,i+1)}>↓</button>
    <button className="icon" title="Remove" onClick={()=>{s.items.splice(i,1);draw()}}>×</button>
  </div>)}</div>
}
function Setup(){
  return <div className="setup">{head('Snowball')}
    <div className="line title"><input aria-label="Meeting title" value={s.title} onChange={e=>change({title:e.target.value})}/><label className="duration"><input aria-label="Minutes" inputMode="numeric" maxLength={3} value={s.minutes} onChange={e=>change({minutes:e.target.value})}/> min</label></div>
    <label className="type">Call type<span><select aria-label="Call type" value={s.type} onChange={e=>pickType(e.target.value)}><option value="">Custom agenda</option>{books().map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="link" onClick={editBook}>{s.type?'Edit':'New'}</button></span></label>
    <div className="row equal"><button onClick={paste}>Paste agenda</button><button onClick={()=>send('calendar')}>Calendar</button></div>
    {s.join&&<button onClick={()=>send('join',{url:s.join})}>Join meeting</button>}
    <Rows/>
    {s.testInput?<p>Audio test · Two synthetic voices</p>:<><div className="settings">
      <label>Microphone<input type="checkbox" checked={s.mic} onChange={()=>change({mic:!s.mic})}/></label>
      <label>Call audio<select onMouseDown={()=>send('apps')} value={s.app} onChange={e=>change({app:+e.target.value})}><option value="0">Off</option>{apps.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Prompt when a call starts<input type="checkbox" checked={remind} onChange={()=>{remind=!remind;send('remind',{on:remind});draw()}}/></label>
    </div>
    <HaloRow halo={halo} send={send}/>
    <p>{s.app||s.mic?'Get consent first. Transcription stays on this Mac.'+(s.app?' All audio in the chosen app is included.':''):'Audio is off. Track topics manually or choose an input above.'}</p></>}
    {!s.testInput&&<><div className="line"><button className="link" onClick={()=>go('settings')}>{s.mode==='off'?'Capture & automation':s.mode==='video'?'Full recording':'Window highlights'} ›</button><button className="link" onClick={today}>Today ›</button><button className="link" onClick={openLibrary}>Library ›</button></div>
    {prefs.autoShare&&<label>Keep this meeting private<input type="checkbox" checked={!!s.private} onChange={()=>change({private:!s.private})}/></label>}</>}
    <button className="primary wide" disabled={s.mode!=='off'&&!s.window||!(s.minutes>=1&&s.minutes<=240)} onClick={start}>Start Snowball</button>
    <footer><button className="link" onClick={()=>send('quit')}>Quit</button><small>⌥ ⇧ S　Show or hide</small></footer>
  </div>
}
function Agenda(){
 return <>{head(s.title,()=>go('pill'))}
 <div className="line"><strong>{clock(remaining())} left</strong><small>{missing(s).length?'Waiting for '+missing(s).join(' + '):s.active.join(' + ')||'Manual'} · {s.engine}{s.pace?' · '+clock(s.pace)+' each':''}</small></div>
 {s.mode!=='off'&&<div className="line"><small>{s.count} highlights</small><button className="link" onClick={()=>send('mark')}>Mark screen</button></div>}
 {s.share&&<button className="link" onClick={()=>change({share:false})}>Cancel agent handoff</button>}
 <Rows/>
 <HaloRow halo={halo} send={send}/>
 <div className="row"><button onClick={paste}>Paste agenda</button><button onClick={()=>go('notes')}>Transcript</button></div>
 <form onSubmit={e=>{e.preventDefault();const q=asks(s.manual);s.quiet=false;if(q||/\?\s*$/.test(s.manual))ask(q||{query:s.manual.trim()},false);else line('You',s.manual);s.manual='';go('pill')}}><input placeholder="Note a line, or ask your mail a question…" aria-label="Note" value={s.manual} onChange={e=>change({manual:e.target.value})}/><button disabled={!s.manual.trim()}>↵</button></form>
 <footer><button className="link" onClick={()=>{s.quiet=!s.quiet;go('pill')}}>{s.quiet?'Resume hints':'Quiet mode'}</button><button onClick={stop}>End meeting</button></footer>
 {s.queue.length>0&&<button className="wide" onClick={()=>{s.quiet=false;go('pill')}}>Review suggestions · {s.queue.length}</button>}</>
}
function Preview(){
 const added=merge(s.items,s.raw).slice(s.items.length)
 const skipped=topics(s.raw).length-added.length
 if(!s.raw.trim())return null
 return <div className="preview">{added.map(x=><div key={x.title}>{x.title}</div>)}{skipped>0&&<small>{skipped} already on the agenda</small>}</div>
}
function Panel(){
 switch(s.view){
 case 'settings':return <Settings {...{s,prefs,send,change,head,go,setPrefs,windows,mail}}/>
 case 'playbook':{
  const b=s.book,made=build(b.text),mine=custom().some(m=>m.id===b.id),stock=defaults.some(d=>d.id===b.id)
  const sum=(k)=>made.reduce((n,x)=>n+x[k].length,0)
  return <>{head(b.name||'New call type',()=>go('setup'))}
  <div className="line title"><input aria-label="Call type name" placeholder="Call type name" value={b.name} onChange={e=>{b.name=e.target.value;draw()}}/><label className="duration"><input aria-label="Minutes" inputMode="numeric" maxLength={3} value={b.minutes} onChange={e=>{b.minutes=e.target.value;draw()}}/> min</label></div>
  <p>A plain line starts a section. Under it, “- ” is a prompt for you, “[ ] ” is something to find out and “@ ” looks in your mail folder and past meetings.</p>
  <textarea className="book" autoFocus spellCheck={false} placeholder={'Intros\n- Who you are\nBudget and timeline\n[ ] Budget\n[ ] Timeline'} value={b.text} onChange={e=>{b.text=e.target.value;draw()}}/>
  <small>{made.length} {made.length===1?'section':'sections'} · {sum('prompts')} prompts · {sum('checks')} to find out{sum('lookups')?' · '+sum('lookups')+(sum('lookups')===1?' lookup':' lookups'):''}</small>
  <div className="row"><button className="primary" disabled={!made.length||!(b.minutes>=1&&b.minutes<=240)} onClick={()=>saveBook(true)}>Save call type</button><button disabled={!made.length||!(b.minutes>=1&&b.minutes<=240)} onClick={()=>saveBook(false)}>Use once</button></div>
  {mine&&<button className="link" onClick={dropBook}>{stock?'Reset to the original':'Delete call type'}</button>}</>
 }
 case 'board':return <Day events={events} meetings={meetings} save={save} open={openLibrary} close={restore} drag={<Drag/>} prepare={e=>{s=init();setEvent(e)}}/>
 case 'library':return <Library today={today} selected={s.select} initial={s.tab} meetings={meetings} send={send} save={save} prefs={prefs} close={restore} drag={<Drag/>} resume={m=>{s=init();s.title=m.title;s.project=m.project;s.people=m.people;s.items=merge([],carry(meetings,m.project).concat(m.parked||[]).join('\n'));draw()}}/>
 case 'finishing':return <p>Saving the last words…</p>
 case 'paste':return <>{head('Paste agenda',()=>go(s.back))}
 <h2>What’s on the agenda?</h2>
 <p>One topic per line. Bullets and numbers are fine.</p>
 <textarea autoFocus placeholder={'Homepage direction\nDevelopment timeline\nLaunch budget'} value={s.raw} onChange={e=>change({raw:e.target.value})}/>
 <Preview/><div className="line"><button onClick={()=>send('paste')}>Paste from clipboard</button><button className="primary" disabled={merge(s.items,s.raw).length===s.items.length} onClick={add}>Add topics{topics(s.raw).length?' · '+(merge(s.items,s.raw).length-s.items.length):''}</button></div>
 {s.items.length>0&&<p>Existing topics and checkmarks are kept.</p>}</>
 case 'calendar':return <>{head('Upcoming meetings',()=>go('setup'))}{events.length?events.map((e,i)=><button className="event" key={i} onClick={()=>setEvent(e)}>{e.title}<small>{e.time}</small></button>):<p>No meetings in the next day.</p>}<button onClick={paste}>Paste agenda</button></>
 case 'prompt':case 'invite':return <>{head('Snowball',()=>{if(s.invite?.event)send('skip',{event:s.invite.event});restore();send('hide')})}<h2>{s.view==='invite'?s.invite.title:'Starting a call?'}</h2>{s.view==='invite'&&<><p>{s.invite.time} · {s.invite.minutes} min</p>{carry(meetings,s.invite.title).slice(0,3).map(t=><p key={t}>{t}</p>)}{s.invite.join&&<button onClick={()=>send('join',{url:s.invite.join})}>Join meeting</button>}</>}<div className="row"><button className="primary" onClick={()=>s.view==='invite'?setEvent(s.invite):go('setup')}>Set up meeting</button><button onClick={paste}>Paste agenda</button></div></>
 case 'agenda':return <Agenda/>
 case 'notes':return <>{head('Transcript',()=>go('agenda'))}<p>Saved on this Mac.</p><div className="notes">{s.lines.map((l,i)=><p key={i}>{l}</p>)}</div><button onClick={()=>go('agenda')}>Back to agenda</button></>
 case 'next':return <Next/>
 case 'recap':return <>{head('Meeting recap')}<textarea className="summary" style={{'--lines':s.summary.split('\n').length+2}} value={s.summary} onChange={e=>editRecap(e.target.value)}/><div className="row"><button className="primary" onClick={()=>{send('copy',{text:s.summary});change({copied:true})}}>{s.copied?'Copied':'Copy recap'}</button><button disabled={s.drafted} onClick={()=>change({drafted:true,summary:s.entry.draft,copied:false})}>{s.drafted?"Draft ready":"Draft follow-up"}</button><button onClick={restore}>Done</button></div><button className="link" onClick={openLibrary}>Open library</button></>
 default:return <Setup/>
 }
}
function App(){
 const pill=s.view==='pill'
 return <main className={pill?'live'+(calm()&&(s.moment||!s.queue.length&&!s.saved)?' calm':''):s.view==='library'?'archive':s.view==='board'?'board':''}>
 {pill?(!s.quiet&&(calm()&&(s.moment||!s.queue.length&&!s.saved)?<Quiet/>:<Suggestion/>)):<Panel/>}
 {s.storage&&<button className="notice" onClick={()=>change({storage:''})}>Storage error: {s.storage} ×</button>}
 {s.notice&&<button className="notice" onClick={()=>change({notice:''})}>{s.notice} ×</button>}</main>
}
// Call types: the stock ones, any the person changed, and their own.
function custom(){try{const x=JSON.parse(prefs.playbooks||'[]');return Array.isArray(x)?x:[]}catch{return []}}
function books(){const mine=custom();return [...defaults.map(d=>mine.find(m=>m.id===d.id)||d),...mine.filter(m=>!defaults.some(d=>d.id===m.id))]}
function pickType(id){
  const b=books().find(x=>x.id===id);s.type=b?id:''
  if(b){s.items=build(b.text);s.minutes=b.minutes||s.minutes}
  else s.items=s.items.map(({title})=>({title,done:false}))
  draw()
}
function editBook(){
  const b=books().find(x=>x.id===s.type)
  s.book=b?{...b}:{id:crypto.randomUUID(),name:'',minutes:+s.minutes||30,text:s.items.length?format(s.items):''}
  focus();go('playbook')
}
function saveBook(reuse){
  const b={...s.book,name:s.book.name.trim()||'My call',minutes:+s.book.minutes}
  if(reuse){setPrefs({playbooks:JSON.stringify([...custom().filter(m=>m.id!==b.id),b])});s.type=b.id}
  s.items=build(b.text);s.minutes=b.minutes;go('setup')
}
function dropBook(){
  const id=s.book.id
  setPrefs({playbooks:JSON.stringify(custom().filter(m=>m.id!==id))})
  pickType(defaults.some(d=>d.id===id)?id:'');go('setup')
}
// Floating surfaces get plain data, and only when it changed.
const sent={}
function put(role,state){
  const json=state?JSON.stringify(state):''
  if(sent[role]===json||!sent[role]&&!json)return
  sent[role]=json;send('surface',{role,state:state||null})
}
function publish(){
  const live=s.running&&!s.finishing
  const folded=calm()&&!s.unfold
  put('dock',live&&dockState());put('prompt',live&&!folded&&!s.promptOff&&!s.quiet&&promptState());put('answer',live&&!calm()&&!s.quiet&&s.answer&&answerState())
}
function dockState(){
  const i=next(),cur=s.items[i],t=s.timer,lg=cur?.log||blank(),last=cur&&latest(cur)
  const text=t&&(t.left<=0?(t.left<0?clock(-t.left)+' over':'Wrap up'):t.wrap?'Wrap in '+t.left+'s':clock(t.left)+' left')
  const rows=k=>lg[k].map(x=>({text:x.text,from:x.from||''}))
  const attached=halo.state==='on',side=attached&&halo.mode==='side'
  return {mini:calm()&&!s.unfold,fold:calm(),dots:s.items.map((x,j)=>x.done?2:j===i?1:0),attached,side,w:side?326:attached?Math.max(320,Math.min(900,halo.width-28)):Math.max(560,Math.min(900,wide-56)),current:cur?.title||'',
    items:s.items.map((x,j)=>{const p=progress(x);return {title:x.title,done:!!x.done,active:j===i,total:p.checks,covered:p.checked,filed:s.saved?.filed===x}}),
    timer:t&&cur?{text,fill:t.fill,over:t.left<0,key:t.start}:null,clock:clock(remaining()),
    status:missing(s).length?'Check input':s.quiet?'Quiet':'',recording:s.active.join(' + '),beat:s.beat,stamp:s.stamp,
    open:!!s.sheet&&!!cur,log:{notes:rows('notes'),decisions:rows('decisions'),tasks:rows('tasks')},latest:s.saved?.filed?{kind:'Saved to '+s.saved.filed.title,text:s.saved.result}:last?{kind:last.kind,text:last.text}:null,
    counts:{notes:lg.notes.length,decisions:lg.decisions.length,tasks:lg.tasks.length}}
}
function promptState(){
  const i=next(),x=s.items[i]
  if(!x||!((x.prompts||[]).length+(x.checks||[]).length+(x.lookups||[]).length))return null
  const after=s.items.slice(i+1).find(y=>!y.done)||s.items.find((y,j)=>!y.done&&j!==i),p=progress(x)
  return {title:x.title,step:(i+1)+' of '+s.items.length,
    prompts:(x.prompts||[]).map(p=>({text:p.text,done:!!p.done})),
    checks:(x.checks||[]).map(c=>({text:c.text,done:!!c.done,asked:!!c.asked,quote:c.ev?.quote||'',from:c.ev?c.ev.source+' '+clock(Math.floor(c.ev.at||0)):''})),
    lookups:(x.lookups||[]).map(l=>({text:l.text,status:l.status,result:l.result||'',source:l.source||''})),
    complete:p.total>0&&p.done===p.total,next:after?.title||''}
}
function answerState(){
  const a=s.answer,m=a.match
  return {section:s.items[next()]?.title,token:a.token,q:a.q,status:a.status,where:a.where,text:m?.text||'',source:m?{kind:m.kind,title:m.title,from:m.from,date:when(m.date)}:null,kept:!!a.kept,hold:!!a.hold,ttl:a.ttl||0}
}
// Answers: read the chosen mail folder and saved meetings when asked, then quote or say there is no match.
function docsFrom(x){
  const docs=[...x.files.map(f=>parseEml(f.text,f.file)).filter(Boolean),...meetingDocs(meetings,s.id)]
  return scope(docs,{people:s.people,project:s.project||s.title})
}
function ask(q,silent){
  if(silent&&!mail.name&&!meetings.some(m=>!m.live&&m.id!==s.id))return
  const a={token:crypto.randomUUID(),q:q.query,status:'search',at:Date.now(),silent,where:mail.name?mail.name+' and past meetings':'past meetings'}
  if(silent&&s.asking&&!s.asking.silent)return
  s.asking=a
  if(!silent){s.answer=a;animate('think')}
  send('mailRead',{token:a.token})
}
function lookups(item){
  if(!(item.lookups||[]).some(l=>l.status==='wait'))return
  s.lookupItem=item;s.lookupToken=crypto.randomUUID();send('mailRead',{token:s.lookupToken})
}
function mailData(x){
  if(!s.running)return
  const {docs,scoped}=docsFrom(x)
  if(x.token===s.lookupToken){
    for(const l of s.lookupItem.lookups){
      if(l.status!=='wait')continue
      const open=/promise|last (?:call|meeting)|follow.?up/i.test(l.text)?carry(meetings,s.project||s.title):[]
      const context=/^(?:latest|what they have told us|recent|last email)/i.test(l.text)
      const hit=context&&scoped?newest(docs):search(l.text,docs).match
      if(open.length){l.status='hit';l.result=open.slice(0,3).join(' · ');l.source='open from earlier calls'}
      else if(hit){l.status='hit';l.result=hit.text;l.source=(hit.kind==='mail'?hit.from||hit.title:hit.title)+' · '+when(hit.date)}
      else l.status='none'
    }
    s.lookupToken='';draw();return
  }
  const a=s.asking
  if(!a||a.token!==x.token)return
  const r=search(a.q,docs),n=r.counts
  const land=()=>{
    if(s.asking!==a)return
    s.asking=null
    if(r.match&&calm()){
      const m=r.match
      s.answer=a;a.status='hit';a.match=m
      present({kind:'fact',key:'file-'+normalize(m.text).slice(0,60),head:m.kind==='mail'?'From your mail':'From a past call',figure:m.text.length>88?m.text.slice(0,85).replace(/\s+\S*$/,'')+'…':m.text,quote:m.text,from:[(m.kind==='mail'?m.from||m.title:m.title),when(m.date)].filter(Boolean).join(' · '),at:null,keep:true})
      return
    }
    if(r.match){a.status='hit';a.match=r.match;a.ttl=18000;s.answer=a}
    else if(a.silent)return
    else if(calm()){present({kind:'hint',key:'none-'+a.token,label:'Looked in '+a.where,head:'No match'});return}
    else{
      a.status='none';a.ttl=9000
      const past=n.meetings?n.meetings+' past '+(n.meetings===1?'meeting':'meetings'):'past meetings'
      a.where=x.name?'Nothing in '+x.name+' ('+n.mail+(n.mail===1?' message':' messages')+') or '+past+' answers that.':'No mail folder is chosen. Nothing in '+past+' answers that.'
    }
    a.until=Date.now()+a.ttl;if(r.match)animate('Call');else {if(halo.state==='on')send('halo',{action:'beat',beat:'idle'});draw()}
  }
  // Hold the searching state long enough to read as one step, never as a flicker.
  if(a.silent)land();else setTimeout(land,Math.max(0,1100-(Date.now()-a.at)))
}
// Finish a section and carry on with the next open one after it, wrapping to any left earlier.
function onward(i){
  s.items[i].done=true
  s.at=s.items.slice(i+1).find(y=>!y.done)||s.items.find(y=>!y.done)
}
function surfaceAct(x){
  if(!s.running||s.finishing)return
  const i=next(),cur=s.items[i],a=s.answer,kinds=['notes','decisions','tasks']
  switch(x.a){
  case 'focus':
    if(x.i===i)s.promptOff=!s.promptOff
    else if(s.items[x.i]){s.items[x.i].done=false;s.at=s.items[x.i]}
    break
  case 'done':
    if(!s.items[x.i])break
    if(x.i===i)onward(i)
    else s.items[x.i].done=!s.items[x.i].done
    break
  case 'finish':if(cur)onward(i);break
  case 'tick':{
    const e=['prompts','checks'].includes(x.kind)&&cur?.[x.kind]?.[x.j]
    if(e){e.done=!e.done;delete e.asked}
    break
  }
  case 'closePrompt':s.promptOff=true;break
  case 'unfold':s.unfold=!s.unfold;if(s.unfold)s.promptOff=false;break
  case 'sheet':s.sheet=!s.sheet;break
  case 'log':{
    const text=String(x.text||'').trim().slice(0,200)
    if(cur&&kinds.includes(x.kind)&&log(cur,x.kind,text,{n:++s.n})){
      if(x.kind==='decisions'&&!s.decisions.includes(text)){s.decisions.push(text);animate('save')}
      if(x.kind==='tasks'&&!s.tasks.includes(text))s.tasks.push(text)
    }
    break
  }
  case 'unlog':
    if(kinds.includes(x.kind)){
      if(!cur)break
      unlog([cur],x.kind,x.text)
      if(s.items.some(item=>item.log?.[x.kind]?.some(row=>row.text===x.text)))break
      if(x.kind==='decisions')s.decisions=s.decisions.filter(t=>t!==x.text)
      if(x.kind==='tasks')s.tasks=s.tasks.filter(t=>t!==x.text)
    }
    break
  case 'controls':focus();s.view='agenda';break
  case 'hold':
    if(a?.until){if(x.on&&!a.hold){a.hold=true;a.rest=a.until-Date.now()}else if(!x.on&&a.hold){a.hold=false;a.until=Date.now()+Math.max(1500,a.rest)}}
    break
  case 'keep':
    if(a?.match&&!a.kept&&cur){
      const m=a.match
      log(cur,'notes',m.text,{from:(m.kind==='mail'?m.from||m.title:m.title)+', '+when(m.date),n:++s.n})
      a.kept=true;a.hold=false;a.ttl=2600;a.until=Date.now()+a.ttl
    }
    break
  case "dismissAnswer":if(s.asking)send("halo",{action:"beat",beat:"idle"});s.answer=null;s.asking=null;break
  default:return
  }
  checkpoint();draw()
}
if(window.SURFACE)mount(window.SURFACE,root)
else{
new ResizeObserver(()=>{const el=document.querySelector('main');if(el)send('resize',{w:Math.ceil(el.getBoundingClientRect().width)+40,h:Math.ceil(el.getBoundingClientRect().height)+40})}).observe(document.getElementById('root'))
setInterval(()=>{
 if(!s.running||s.finishing)return
 if(!s.warnedInput&&Date.now()-s.start>12000&&missing(s).length){
   s.warnedInput=true;s.notice='No signal from '+missing(s).join(' + ')+'. Check Privacy & Security.'
 }
 if(Date.now()-(s.savedAt||0)>5000){s.savedAt=Date.now();checkpoint()}
 if(s.answer?.until&&!s.answer.hold&&Date.now()>=s.answer.until)s.answer=null
 const open=order().filter(x=>!x.done),t=remaining()
 if(calm()){draw();return}
 if(s.until&&Date.now()>=s.until&&open.length>1){s.until=Date.now()+s.pace*1000;control('Move',open[1].title)}
 if(t<=120&&open.length&&!s.wrapped){s.wrapped=true;control('Wrap',open[0].title)}
 else if(t>120&&t<=open.length*180&&open.length>1&&!s.warned){s.warned=true;control('Pace',Math.ceil(t/60)+' min left · '+open.length+' topics')}
 draw()
},1000)
window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(['board','library','settings'].includes(s.view))go('setup');else if(s.view==='paste')go(s.back);else if(s.view==='agenda')go('pill');else send('hide')}})
setInterval(()=>{if(['library','board'].includes(s.view))send('library')},8000)
draw();send('ready')
}
