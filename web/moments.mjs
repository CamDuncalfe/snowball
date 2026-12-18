// Quiet call: what is worth one small card while two people talk, and what the person needs when
// the call ends. Pure rules over the transcript so far. No model, no network, nothing sent.
//
// During the call a turn can produce at most one moment:
//   step    my own spoken promise, kept without a click ("I'll send you an outline proposal")
//   fact    their question, answered by something said earlier in this same call
//   decide  their offer or an either/or that wants a yes, a pick or a later
//   hint    at the wrap-up, what the agenda still has open
// Most turns produce nothing. That is the point.
import {amounts} from './whatif.mjs'
import {stems} from './playbook.mjs'

const filler=/\b(?:um+|uh+|er+|hmm+|you know|i mean|sort of|kind of|kinda|i guess|basically|honestly|literally|actually|obviously)\b[,.]?\s*/gi
// Spoken English repeats itself and drops in "like" and "just". Tidy only for matching and labels.
export function tidy(text){
 return String(text||'').replace(/[’]/g,"'").replace(/…|\.{2,}/g,' ').replace(filler,'')
  .replace(/\b(\w+(?:'\w+)?)[, ]+\1\b/gi,'$1').replace(/,?\s*\blike\b,?\s+(?=(?:just|a|an|the|now|some|this|that|really|hey|okay|ok|i|we|you)\b)/gi,' ')
  .replace(/\bjust\b\s*/gi,'').replace(/\s+/g,' ').replace(/\s+([,.?!])/g,'$1').trim()
}
const cap=t=>t?t[0].toUpperCase()+t.slice(1):t
const short=(t,n=6)=>{const w=t.trim().split(/\s+/);return w.slice(0,n).join(' ').replace(/[,.;:]+$/,'')+(w.length>n?'…':'')}
const clip=(t,n=110)=>{const x=String(t).trim().replace(/\s+/g,' ');return x.length>n?x.slice(0,n-3).replace(/\s+\S*$/,'')+'…':x}

// Kinds of next step a studio promises at the end of a call. The kind picks the after-call screen.
const kinds=[
 ['invite',/\binvit(?:e|ation)\b|\b(?:pull|add|bring|loop) you (?:in|into)\b|\badd you to\b/i],
 ['proposal',/\b(?:proposal|quote|estimate|statement of work|sow|pricing)\b/i],
 ['contract',/\b(?:contract|agreement|payment link|invoice|deposit)\b/i],
 ['list',/\b(?:bullet(?:ed)? list|list (?:out|of)|deliverables|what (?:will|is) and (?:will not|won't|isn't|is not))\b/i],
 ['kickoff',/\bkick ?off\b|\b(?:on|in) the calendar\b|\b(?:another|a follow.?up|next) (?:call|meeting|session)\b|\bfind a time\b/i],
 ['recap',/\b(?:recap|summary|notes from (?:this|the|today))\b/i],
 ['email',/\bfollow up\b|\b(?:an|by|over) email\b|\bemail you\b/i],
 ['files',/\b(?:files|assets|materials?|videos?|references?|logins?|access|links?|logo|brand (?:guide|kit|materials))\b/i]
]
const names={invite:'Send the invite',proposal:'Send the proposal',contract:'Send the contract and payment link',list:'Send the scope list',
 kickoff:'Book the kickoff call',recap:'Send the recap',email:'Follow up by email',files:'Send the files'}
const will="(?:i'll|i will|we'll|we will|i'm (?:going to|gonna)|i am going to|let me|i can go ahead and)"
const act='(?:send|share|email|forward|invite|pull|add|loop|bring|put|get|set up|schedule|book|draft|write|list|scope|follow up|prepare|shoot)'
const promiseAt=new RegExp('\\b(?:what\\s+)?'+will+"(?:\\s+do\\s+is)?\\s+(?:(?:also|then|probably|go ahead and|try to|like)\\s+)*("+act+")\\b([^.?!]*)",'gi')
const habit=/\b(?:normally|typically|usually|sometimes|often|whenever|every time|in general|i'll be like|we'll be like|would|if you(?:'re| are| want| need| like)?|maybe|might|unless|could)\b/i
// Promises in one turn of mine, in the order said. Habits ("what I normally do is…") and
// hypotheticals ("if you want, we'll…") are not promises.
export function promises(text,context=''){
 const out=[]
 for(const sentence of tidy(text).split(/(?<=[.?!])\s+/)){
  if(/\?\s*$/.test(sentence))continue
  // "I'll pull you in and then we'll set up a kickoff" is two promises.
  for(const clause of sentence.split(new RegExp('(?:,|\\b(?:and then|and|then|so))\\s+(?='+will+'\\b)','i')))for(const m of clause.matchAll(promiseAt)){
   const before=sentence.slice(0,sentence.indexOf(clause)+m.index).slice(-60)
   if(habit.test(before)||/\bwhen i(?:'m)?\b/i.test(before))continue
   const verb=m[1].toLowerCase(),rest=m[2].replace(/\bif that (?:works|helps|is (?:ok|okay|fine|good))\b.*$/i,'').trim()
   if(habit.test(rest.split(/\b(?:so that|so|and then|then)\b/i)[0])&&!/\bwould expect\b/i.test(rest))continue
   const phrase=(verb+' '+rest).trim()
   let kind=kinds.find(([k,re])=>re.test(phrase))?.[0]
   if(kind==='files'&&!/^(?:send|share|email|forward|get|shoot)$/.test(verb))kind=null
   if(!kind){
    // "I'll send the wireframes by Friday": a plain send with a named thing still counts.
    const thing=rest.replace(/^(?:you|them|him|her|that|it|this|over|across|out)\b\s*/gi,'').replace(/^(?:you|over|a|an|the|some|our|my)\b\s*/gi,'').trim()
    if(!/^(?:send|share|email|forward)$/.test(verb)||thing.split(/\s+/).filter(Boolean).length<1||/^(?:that|it|this|them|one|something|stuff|things?)\b/i.test(thing)||!thing)continue
    out.push({kind:'send:'+stems(thing).slice(0,3).join('-'),label:cap(verb)+' '+short(rest.replace(/^(?:you|them)\s+/i,''),6),quote:clip(sentence)});continue
   }
   let label=names[kind]
   if(kind==='invite'){
    const where=(phrase+' '+context).match(/\b(slack|teams|discord|notion|figma|basecamp|linear|the (?:dev|test) store|the workspace|the channel)\b/i)?.[1]
    label=where?'Invite them to '+(/^[a-z]+$/.test(where)?cap(where.toLowerCase()):where):'Send the invite'
   }
   if(kind==='proposal'){
    const what=phrase.match(/\b(outline proposal|proposal|quote|estimate|statement of work|pricing)\b/i)[1].toLowerCase()
    label='Send the '+what
   }
   const due=phrase.match(/\b(?:by|before|on) ((?:(?:this|next) )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today|tonight|end of (?:day|week))\b|\b(today|tonight|tomorrow|right now|now)\b/i)
   out.push({kind,label,due:due?(due[1]||due[2]).toLowerCase().replace('right now','now'):'',quote:clip(sentence)})
  }
 }
 // One sentence can promise the same thing twice ("I'll put… I'll put a bullet list out").
 return out.filter((p,i)=>out.findIndex(q=>q.kind===p.kind)===i)
}
// Something the other side says they will send or do for me. Kept quietly for after the call.
export function theirs(text){
 const t=tidy(text)
 const m=t.match(new RegExp("\\b(?:i can|i'll|i will|let me|do you want me to|want me to)\\s+(?:also\\s+)?(send|share|email|invite|get you|forward)\\b([^.?!]*)",'i'))
 if(!m||habit.test(t.slice(Math.max(0,m.index-40),m.index)))return null
 const phrase=m[1]+' '+m[2],kind=kinds.find(([k,re])=>re.test(phrase))?.[0]
 if(!kind)return null
 const label={invite:'An invite from them',files:'Files and materials from them',proposal:'Figures from them',contract:'Paperwork from them',email:'An email from them',list:'A list from them',kickoff:'A time from them',recap:'Notes from them'}[kind]
 return {kind,label,quote:clip(t)}
}
// My own request for their material counts as waiting on them too ("send them over").
export function requested(text){
 const t=tidy(text)
 if(/\b(?:i'll|i will|we'll|we will|i can|let me)\b[^.?!]{0,24}\b(?:send|shoot)\b/i.test(t)||!/\b(?:send me\b|send (?:them|it|that|those) (?:over|across|my way)|you should send|shoot (?:me|them|it) over|(?:can|could) you send)/i.test(t))return null
 return {kind:'files',label:'Files and materials from them',quote:clip(t)}
}

// Figures and durations someone stated plainly. A question or a guess is never a fact.
const pricing=/\b(?:charge|retainer|rate|quote[ds]?|budget|price|pricing|cost|fee|estimate|flat|fixed)\b/i
const numberWord={a:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90}
// loose: a question about a figure rarely repeats the pricing word (“so that would be 5000 for the month?”).
export function money(text,loose=false){
 const found=amounts(text).map(a=>a.n)
 for(const m of String(text).matchAll(/\b(a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|\d{1,3})(?:[- ](one|two|three|four|five|six|seven|eight|nine))?\s+(hundred|thousand|grand|k)\b(?!\s+(?:people|users|pages|hours|clients|customers|homes|views))/gi)){
  const n=((numberWord[m[1].toLowerCase()]??Number(m[1]))+(m[2]?numberWord[m[2].toLowerCase()]:0))*(m[3].toLowerCase()==='hundred'?100:1000)
  if(n>=100&&!found.includes(n))found.push(n)
 }
 // "Our base retainer is 6,000": a bare figure counts only beside a pricing word.
 if(loose||pricing.test(text))for(const m of String(text).matchAll(/(?<![\d$.,])(\d{1,3},\d{3}|\d{4,6})(?![\d,]*\s*(?:people|users|pages|hours|clients|customers|homes|views|%))\b/g)){
  const n=Number(m[1].replace(/,/g,''))
  if(n>=500&&!(n>=1990&&n<=2100&&!m[1].includes(','))&&!found.includes(n))found.push(n)
 }
 return found
}
const dollars=n=>'$'+Math.round(n).toLocaleString('en-US')
const span=/\b(?:(?:a|one|two|three|four|five|six|eight|ten|twelve|\d{1,2}|a couple(?: of)?|a few|couple(?: of)?)\s+(?:more\s+)?(?:days?|weeks?|months?|quarters?))\b/i
const about={money:/\b(?:cost|price|pricing|budget|charge|fee|rate|retainer|afford|spend|pay|dollars?|bucks|grand|how much)\b|\$/i,
 time:/\b(?:how long (?:would|will|does|do|is|until)|timeline|deadline|turnaround|when (?:can|could|would|will|do|does) (?:you|we|it|this|that|the)\b.*\b(?:done|ready|launch|live|finish|start|deliver|see|have)|(?:done|finished|ready|live|launched|complete|delivered)\b.*\b(?:in|by|within) (?:that|a|one|two|the|\d)|in that (?:month|time|window))\b/i}
const work=/\b(?:timeline|deliver|design|launch|build|project|scope|phase|site|website|app|screens?|flows?|brand|ux|ui|retainer|kickoff|contract|proposal)\b/i
const question=t=>/\?\s*$/.test(t.trim())||/\b(?:do you think|can we|could we|would that|is that doable|does that)\b/i.test(t)&&(money(t).length>0||about.time.test(t))||/^(?:(?:so|and|okay|ok|yeah|but|well)[, ]+)*(?:what|when|how|do you think|could we|can we|would (?:it|that|you)|is (?:it|that|there)|are (?:we|you)|does (?:that|it))\b/i.test(tidy(t))
// Their question, answered from what was said earlier in this call. Extractive: the card shows the
// figure and the sentence it came from. No earlier statement means no card.
export function recall(turns,turn){
 if(turn.source!=='Call')return null
 const t=tidy(turn.text)
 // Speech to text often drops the question mark. A figure handed back to me ("so that would be 7000
 // for the month.") counts when it differs from mine. Handed back correctly, it needs no card.
 const explicit=question(turn.text)
 const restated=!explicit&&money(t,true).length>0&&/^(?:(?:okay|ok|so|and|right|yeah|got it|great|cool)[, ]+)*(?:that would be|that's|that is|it's|it would be|it is|we're (?:at|looking at|talking)|you said|you mentioned|we said)\b/i.test(t)
 if(!explicit&&!restated)return null
 const topic=about.money.test(t)||money(t,true).length?'money':about.time.test(t)?'time':null
 if(!topic)return null
 const asked=money(t,true),unit=t.match(/\b(day|week|month|quarter)s?\b/i)?.[1].toLowerCase()
 let fallback=null
 for(let i=turns.length-1;i>=0&&i>=turns.length-400;i--){
  const x=turns[i]
  if(x===turn||!x.text||x.source!=='You'||personal(x.text))continue
  // A turn can end in a question and still state a figure first. Read it sentence by sentence.
  for(const said of x.text.split(/(?<=[.?!])\s+/).reverse()){
   if(/\?\s*$/.test(said)||/\b(?:not sure|no idea|don't know|maybe|might|probably)\b|\byou (?:sent|said|mentioned|were|got|have|had|told)\b/i.test(said))continue
   if(topic==='money'){
    const found=money(said)
    if(!found.length||!pricing.test(said)&&!/\b(?:month|project|total)\b/i.test(said))continue
    const n=found[found.length-1]
    if(restated&&asked.includes(n))return null
    const per=said.match(/\b(?:a|per|each|for (?:a|one|the)) (month|week|year|project|day)\b/i)?.[1]||(/\bmonthly\b/i.test(x.text+' '+(turns[i-1]?.source==='You'?turns[i-1].text:''))?'month':'')
    return {kind:'fact',key:'fact-money-'+n,head:asked.length&&asked.includes(n)?'Matches your figure':'You said '+dollars(n),figure:dollars(n)+(per?' a '+per.toLowerCase():''),quote:clip(said,150),from:'You',at:x.at??null,match:asked.length?asked.includes(n):null,asked:asked[0]??null}
   }
   const d=work.test(x.text)&&turns.length-i<=60&&tidy(said).match(span)
   if(!d)continue
   const fact={kind:'fact',key:'fact-time',head:'You said '+d[0].toLowerCase().replace(/^couple/,'a couple'),figure:cap(d[0].toLowerCase()),quote:clip(said,150),from:'You',at:x.at??null,match:null,asked:null}
   // "In that month?" is best answered by the sentence that named the month.
   if(!unit||d[0].toLowerCase().includes(unit))return fact
   fallback??=fact
  }
 }
 if(fallback)return fallback
 return null
}
// An offer from the other side that changes the deal. Short heading, two answers.
const offers=[
 [/\b(?:equity|rev(?:enue)?[- ]share|ownership|stake|profit[- ]shar(?:e|ing))\b/i,'Equity or rev share?'],
 [/\b(?:referral|refer (?:you|clients|people)|commission)\b/i,'Referral deal?'],
 [/\b(?:retainer|ongoing|month[- ]to[- ]month|monthly)\b/i,'Ongoing retainer?'],
 [/\b(?:discount|reduced (?:rate|cost|price)|cheaper|lower (?:rate|price))\b/i,'A lower rate?'],
 [/\b(?:rush|sooner|faster|expedite|by next week|this week)\b/i,'A faster timeline?'],
 [/\b(?:nda|non[- ]disclosure|exclusiv)/i,'Terms to sign?']
]
export function offer(turn){
 if(turn.source!=='Call')return null
 const t=tidy(turn.text)
 if(!/\b(?:would you be (?:interested|open|willing)|are you (?:open|interested|willing)|would you (?:consider|want to|do)|how would you feel about|what if we|could we do|can we do|do you (?:ever )?(?:do|take|offer))\b/i.test(t))return null
 const hit=offers.find(([re])=>re.test(t))
 if(!hit)return null
 return {kind:'decide',key:'decide-'+hit[1],head:hit[1],options:[{text:'Open to it',result:'Open to it'},{text:'Later',result:'Revisit later'}],quote:clip(t,150),from:'Call',at:turn.at??null}
}
// My spoken answer settles an open decision, so the card never needs the click.
export function settle(text){
 const t=tidy(text).toLowerCase()
 if(/\b(?:not right now|not yet|hold off|park (?:it|that)|come back to|revisit|later|down the (?:road|line)|rather not|i'd pass|no thanks)\b/.test(t)&&!/\bopen to\b/.test(t))return 'later'
 if(/\b(?:open to (?:it|that)|i'm open|that could be cool|sounds good|let's do (?:it|that)|i'm in|for sure|definitely|happy to|love to|that works|we can do that|yes)\b/.test(t))return 'yes'
 return null
}
// The call is winding down in my own words.
export const closing=text=>/\b(?:anything else (?:you|we|i)|is there anything else|i think (?:that's|this is) (?:it|good|everything)|that's everything|before (?:we|i) (?:go|wrap|hop|jump)|nice (?:to meet|meeting) you|good to meet you|thanks for (?:your time|the time|hopping on|jumping on)|let's wrap|we're at time)\b/i.test(tidy(text))
// Personal talk: health, family, travel. Snowball stays out of it entirely.
export const personal=text=>/\b(?:daughter|son|wife|husband|kids?|baby|mom|dad|mother|father|hospital|surgery|illness|diagnos|treatment|funeral|passed away|brother|sister|family|hotel|vacation|flight|dinner|weekend plans|living in|moving to|time zone|where are you (?:located|based|from)|drive (?:to|down|up)|\w+ ago)\b/i.test(text)&&!/\b(?:proposal|invite|contract|kick ?off|deliverables)\b/i.test(text)

// One pass over a live call. state is kept by the caller between turns:
// {steps:[], waiting:[], shown:Set, open:null, closing:false}
export function fresh(){return {steps:[],waiting:[],shown:new Set(),open:null,closing:false,quiet:0}}
export function hear(state,turns,turn,items=[]){
 const out={moment:null,resolved:null}
 if(personal(turn.text)){state.quiet=4;return out}
 if(state.quiet>0){state.quiet--;if(!promises(turn.text).length)return out}
 const once=m=>{if(!m||state.shown.has(m.key))return null;state.shown.add(m.key);return m}
 if(turn.source==='You'){
  // A spoken answer to the card on screen.
  if(state.open){
   const a=settle(turn.text)
   if(a){out.resolved={key:state.open.key,head:state.open.head,answer:a,result:state.open.options[a==='yes'?0:1].result,quote:clip(turn.text)};state.open=null}
  }
  const context=turns.slice(-40).map(t=>t.text).join(' ')
  let added=0
  for(const p of promises(turn.text,context)){
   const old=state.steps.find(s=>s.kind===p.kind)
   // Said again: no second card. The later wording and time win, because the last promise before goodbye is the one that matters.
   if(old){Object.assign(old,{quote:p.quote,at:turn.at??null,n:turns.length,due:p.due||old.due,label:p.label.length>=old.label.length||/them to/.test(p.label)?p.label:old.label,again:(old.again||0)+1})
    // A promise first made in passing, behind another one, gets its card when I come back to it.
    if(!out.moment&&!state.shown.has(old.key))out.moment=once({kind:'step',key:old.key,head:old.label,quote:old.quote,from:'You',at:old.at})
    continue}
   const step={...p,at:turn.at??null,n:turns.length,key:'step-'+p.kind}
   state.steps.push(step);added++
   if(!out.moment)out.moment=once({kind:'step',key:step.key,head:step.label,quote:step.quote,from:'You',at:step.at})
  }
  // Several promises in one breath: one card, and it says how many it kept.
  if(out.moment?.kind==='step'&&added>1)out.moment.count=added
  const r=requested(turn.text)
  if(r&&!state.waiting.some(w=>w.kind===r.kind))state.waiting.push({...r,at:turn.at??null})
  if(!out.moment&&!state.closing&&closing(turn.text)){
   state.closing=true
   const open=items.flatMap(i=>(i.checks||[]).filter(c=>!c.done).map(c=>c.text)).slice(0,2)
   if(open.length)out.moment=once({kind:'hint',key:'hint-open',head:'Not covered: '+open.join(', ').toLowerCase(),quote:'',from:'',at:turn.at??null})
  }
  return out
 }
 const w=theirs(turn.text)
 if(w&&!state.waiting.some(x=>x.kind===w.kind))state.waiting.push({...w,at:turn.at??null})
 // A question often lands as two transcript segments. Read a speaker's last two together.
 const prev=turns[turns.length-2],whole=prev&&prev!==turn&&prev.source===turn.source?{...turn,text:prev.text.replace(/[.?!]*\s*$/,'')+', '+turn.text}:turn
 const d=once(offer(turn)||offer(whole))
 if(d){state.open=d;out.moment=d;return out}
 out.moment=once(recall(turns,turn)||(whole!==turn?recall(turns.slice(0,-2).concat([whole]),whole):null))
 return out
}
// The one thing to do when the call ends: the last promise I made, as long as it was made near the
// end. Otherwise the most recent one. Everything else is "also".
export function nextStep(steps,total){
 if(!steps.length)return null
 const late=steps.filter(s=>s.n>=total-Math.max(12,total*.12))
 const pool=late.length?late:steps
 return pool.reduce((a,b)=>b.n>=a.n?b:a)
}
// What the after-call screen needs. Short lines only. The reasoning is kept for "Why".
export function plan({title='',steps=[],waiting=[],decisions=[],parked=[],turns=[],facts=[]}){
 const first=nextStep(steps,turns.length)
 const also=steps.filter(s=>s!==first).sort((a,b)=>a.n-b.n)
 const fig=[...turns].reverse().flatMap(t=>t.source==='You'?t.text.split(/(?<=[.?!])\s+/).reverse().map(text=>({text,whole:t.text})):[]).find(t=>money(t.text).length&&/\b(?:charge|retainer|my rate|our rate|fixed|flat|within the)\b/i.test(t.text)&&!/\?\s*$/.test(t.text)&&!/\byou (?:sent|said|mentioned|have)\b/i.test(t.text))
 const price=fig?dollars(money(fig.text).pop())+(/\b(?:a|per|for a|for one) month\b|\bmonthly\b/i.test(fig.whole)?' a month':''):''
 const length=[...turns].reverse().map(t=>t.source==='You'&&!/\?\s*$/.test(t.text)&&!personal(t.text)&&/\b(?:timeline|deliver|launch|complete|scope|project|month timeline|within)\b/i.test(t.text)&&tidy(t.text).match(span)).find(Boolean)?.[0]||''
 const who=title.replace(/\b(?:quick|discovery|intro|kickoff|call|meeting|check-?in|with|and|&)\b/gi,' ').replace(/\s+/g,' ').trim()
 if(!first)return {primary:null,also:[],waiting,why:[],price,length,who}
 const prepared={
  proposal:['Outline for '+(who||'the client'),...[price&&'Price: '+price,length&&'Timeline: '+length.toLowerCase(),...also.filter(s=>s.kind==='list').map(()=>'What is and is not included'),...decisions.slice(0,2)].filter(Boolean)],
  invite:[who?'For '+who:'',...waiting.filter(w=>w.kind==='files').map(()=>'A place for their files')].filter(Boolean),
  list:[price&&'Within '+price,length&&'Within '+length.toLowerCase()].filter(Boolean),
  contract:[price&&'Amount: '+price].filter(Boolean)
 }[first.kind]||[]
 const actions={
  proposal:[['draft','Open the outline'],['copy','Copy it']],
  invite:[['open','Open '+(first.label.match(/to (.+)$/)?.[1]||'the app')],['copy','Copy a welcome note']],
  list:[['draft','Open the list'],['copy','Copy it']],
  contract:[['draft','Open the checklist'],['copy','Copy it']],
  kickoff:[['copy','Copy a scheduling note'],['draft','Open the notes']],
  email:[['draft','Open the draft'],['copy','Copy it']],recap:[['draft','Open the recap'],['copy','Copy it']],files:[['draft','Open the list'],['copy','Copy it']]
 }[first.kind]||[['draft','Open the draft'],['copy','Copy it']]
 const stamp=s=>s.at==null?'':Math.floor(s.at/60)+':'+String(Math.floor(s.at%60)).padStart(2,'0')
 const why=[{text:'You said “'+first.quote+'”',from:stamp(first)},...(first.again?[{text:'You came back to it '+(first.again===1?'once more':first.again+' more times')+' before the call ended',from:''}]:[]),
  ...facts.slice(0,2).map(f=>({text:f.head+': “'+f.quote+'”',from:''}))]
 const label=who?first.label.replace(/\bthem\b/,who):first.label
 return {primary:{kind:first.kind,head:label+(first.due&&first.due!=='now'?' '+(/day$/.test(first.due)?'by '+cap(first.due):first.due):''),due:first.due,prepared,actions},also:also.map(s=>s.label),waiting:waiting.map(w=>w.label),why,price,length,who}
}
// The text behind "Open the outline" and "Copy it". Extractive: only what the call established.
export function draft(p,{decisions=[],tasks=[],parked=[]}={}){
 if(!p.primary)return ''
 const lines=[]
 const k=p.primary.kind
 if(k==='invite'){
  lines.push('Hi, good to meet you today.','','I’ve set up a shared channel for the project. The invite is on its way. Drop your files, references and questions there and we’ll pick things up from the channel.')
  if(p.also.length)lines.push('','Next from our side:',...p.also.map(a=>'• '+a.replace(/^Send |^Book /,m=>m==='Send '?'The ':'A time for ').replace(/^The the /,'The ')))
  return lines.join('\n')
 }
 lines.push(k==='proposal'?'Outline proposal'+(p.who?' · '+p.who:''):p.primary.head,'')
 if(p.price)lines.push('Price: '+p.price)
 if(p.length)lines.push('Timeline: '+p.length.toLowerCase())
 if(decisions.length)lines.push('','Agreed on the call',...decisions.map(d=>'• '+d))
 if(p.also.length)lines.push('','Also promised',...p.also.map(a=>'• '+a))
 if(p.waiting.length)lines.push('','Waiting on',...p.waiting.map(a=>'• '+a))
 if(parked.length)lines.push('','To revisit',...parked.map(a=>'• '+a))
 return lines.join('\n')
}
