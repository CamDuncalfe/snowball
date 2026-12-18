// Call playbooks: plain text the person owns. A section is a bare line, "- " is something to say
// or ask, "[ ] " is something to find out, "@ " is a lookup in their own history and mail.
// Coverage only records what was heard. Nothing here writes a fact about the person or the client.
export const defaults=[
 {id:'discovery',name:'Discovery call',minutes:30,text:`Intros
- Who you are and where you work
- One relevant project for this client
@ what they have told us so far
Goals
- What is prompting this now?
- What does a good outcome look like?
- Who else is involved in the decision?
Budget, timeline, scope
[ ] Budget
[ ] Timeline
[ ] Scope
[ ] Decision maker
Next steps
- Agree who sends what, and by when`},
 {id:'kickoff',name:'Project kickoff',minutes:45,text:`Intros
- Who is in the room and what each person owns
Goals
- What does success look like at launch?
[ ] Success measure
Scope and schedule
[ ] Deliverables
[ ] Milestones
[ ] Feedback rounds
Working together
- Where updates go and how often
[ ] Main contact
Next steps
- First deliverable and its date`},
 {id:'review',name:'Design review',minutes:30,text:`Recap
- What changed since the last call
@ open promises from the last call
Walkthrough
- Show the work before asking for feedback
Feedback
[ ] What works
[ ] What to change
[ ] Sign-off owner
Next steps
- Next round date`}
]
export function parse(text){
 const sections=[]
 for(const raw of String(text||'').replace(/\r\n?/g,'\n').split('\n')){
  const line=raw.trim()
  if(!line||/^#\s/.test(line))continue
  const row=line.match(/^(-|\*|•|@|\[[ xX]?\])\s+(.+)$/)
  if(!row){
   const m=line.replace(/^#+\s*/,'').match(/^(.*?)(?:\s*[·(]\s*(\d{1,3})\s*min\)?)?$/)
   const title=m[1].replace(/^\(?\d{1,3}[.)]\s*/,'').trim()
   if(title&&!sections.some(s=>s.title.toLowerCase()===title.toLowerCase()))sections.push({title,minutes:+m[2]||0,prompts:[],checks:[],lookups:[]})
   continue
  }
  if(!sections.length)sections.push({title:'Agenda',minutes:0,prompts:[],checks:[],lookups:[]})
  const s=sections[sections.length-1],t=row[2].trim()
  const list=row[1]==='@'?s.lookups:row[1].startsWith('[')?s.checks:s.prompts
  if(list.length<8&&!list.includes(t))list.push(t.slice(0,90))
 }
 return sections.slice(0,12)
}
export function build(text){
 return parse(text).map(s=>({title:s.title,done:false,minutes:s.minutes,
  prompts:s.prompts.map(text=>({text,done:false})),
  checks:s.checks.map(text=>({text,done:false})),
  lookups:s.lookups.map(text=>({text,status:'wait'})),
  log:blank()}))
}
export const blank=()=>({notes:[],decisions:[],tasks:[]})
export function format(items){
 return items.map(i=>[i.title+(i.minutes?' · '+i.minutes+' min':''),...(i.prompts||[]).map(p=>'- '+p.text),...(i.lookups||[]).map(p=>'@ '+p.text),...(i.checks||[]).map(p=>'[ ] '+p.text)].join('\n')).join('\n')
}
const stop=new Set('a an the and or of to in on for with my your our their is are was be i im we you it this that at by from as do does did what when how who whom which will can could should would have has had about one any some me us them they he she so if not no yes each else there here its into than then also just like get got going go want need know think say said look looks good great okay ok well right let lets us'.split(' '))
export const stems=t=>[...new Set((String(t).toLowerCase().replace(/[’']/g,'').match(/[\p{L}\d$]+/gu)||[]).filter(w=>!stop.has(w)).map(w=>w.length>4?w.replace(/(?:ing|ed|es|s)$/,''):w))]
// Everyday words for common checklist lines. Additions only widen what counts as "came up".
const related={
 budget:'budget cost price pricing spend spending afford invest investment quote fee fees rate $',
 timeline:'timeline deadline launch schedule timing date dates week weeks month months quarter',
 scope:'scope pages deliverable deliverables feature features include includes included phase',
 decision:'decision decide decides sign signoff approve approves approval stakeholder stakeholders board',
 deliverables:'deliverable deliverables handoff files assets',
 milestones:'milestone milestones checkpoint phase phases',
 feedback:'feedback round rounds revision revisions review',
 contact:'contact point person reach',
 success:'success goal goals outcome metric metrics measure'
}
export function keys(text){
 const own=stems(text),all=new Set(own)
 for(const w of own)for(const [k,v] of Object.entries(related))if(stems(k)[0]===w||(k==='decision'&&w==='maker'))for(const x of stems(v))all.add(x)
 return all
}
const question=t=>/\?\s*$/.test(t.trim())||/^(?:what|when|where|who|which|how|why|do you|does|did|is there|are there|can you|could you|have you|has)\b/i.test(t.trim())
const quote=t=>{const x=t.trim().replace(/\s+/g,' ');return x.length>96?x.slice(0,93).replace(/\s+\S*$/,'')+'…':x}
// A checklist line is covered by a statement that names it, or by the other side's reply to my own
// question about it. Their questions and my promises cover nothing.
// Mutates items. Returns what this turn newly covered, with the words that count as evidence.
function relevantAnswer(check,text){
 // “On launch day” describes an event, not when it will happen.
 if(/\b(?:timeline|deadline|launch date)\b/i.test(check))
   text=text.replace(/\b(?:launch|release|opening|delivery|go[- ]live) (?:day|week|month)\b/gi,'')
 // Do not use a reply about dates as the amount, or vice versa.
 if(/\b(?:budget|price|cost|fee)\b/i.test(check))
   return /[$€£]|\b(?:hundred|thousand|million|dollars?|euros?|pounds?|free|unlimited|flexible|uncapped|no cap)\b|\b\d[\d,.]*(?:k|m|usd|cad|eur|gbp)\b|\b\d{3,}\b/i.test(text)
 if(/\b(?:timeline|deadline|launch date)\b/i.test(check))
   return /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|spring|summer|fall|autumn|winter|days?|weeks?|months?|quarters?|years?|q[1-4]|asap|immediately|flexible)\b|\d+[./-]\d+|\b20\d\d\b/i.test(text)
 return true
}
export function cover(items,turn,focus){
 const out=[],said=new Set(stems(turn.text)),ask=question(turn.text),words=turn.text.trim().split(/\s+/).length
 const ev={quote:quote(turn.text),source:turn.source,at:turn.at}
 // A reply counts as the answer to a question just asked only when it carries something.
 const answer=(words>=3||/\d|hundred|thousand|million/i.test(turn.text))&&!/^(?:sure|sorry|one (?:sec|second|moment)|hold on|let me|good question|hmm+|um+|okay|ok|right)\b/i.test(turn.text.trim())
 const deferral=/\b(?:not sure|no idea|not (?:set|confirmed|known)|don[’']?t know|haven[’']?t|tbd|later|undecided|not yet|circle back|let me check|still working on)\b/i.test(turn.text)
 const promise=turn.source==='You'&&/\b(?:i|we)(?:[’']ll| will| can| shall|[’']m going to| are going to)\b/i.test(turn.text)
 const evidence=!ask&&!deferral&&!promise
 items.forEach((item,index)=>{
  for(const c of item.checks||[]){
   if(c.done)continue
   const hit=[...keys(c.text)].some(k=>said.has(k))
   if(hit&&ask){if(turn.source==='You')c.asked={source:turn.source,n:0};continue}
   const reply=c.asked&&turn.source!=='You'&&answer&&c.asked.n<2
   const detail=said.size>1&&(words>=4||/\d/.test(turn.text))
   if(evidence&&((hit&&detail)||reply)&&relevantAnswer(c.text,turn.text)){
    c.done=true;c.ev=ev;delete c.asked;out.push({index,kind:'check',entry:c})
   }else if(c.asked&&++c.asked.n>2)delete c.asked
  }
  if(index!==focus||turn.source!=='You')return
  for(const p of item.prompts||[]){
   if(p.done)continue
   const want=stems(p.text).slice(0,6),got=want.filter(k=>said.has(k)).length
   if(want.length&&got>=Math.max(1,Math.ceil(want.length/2))){p.done=true;p.ev=ev;out.push({index,kind:'prompt',entry:p})}
  }
 })
 return out
}
export function progress(item){
 const all=[...(item.prompts||[]),...(item.checks||[])]
 return {done:all.filter(x=>x.done).length,total:all.length,checks:(item.checks||[]).length,checked:(item.checks||[]).filter(x=>x.done).length}
}
export function log(item,kind,text,meta={}){
 item.log??=blank()
 const t=String(text||'').trim()
 if(!t||!item.log[kind]||item.log[kind].some(x=>x.text.toLowerCase()===t.toLowerCase()))return false
 item.log[kind].push({text:t,...meta});return true
}
export function unlog(items,kind,text){
 for(const i of items)if(i.log?.[kind])i.log[kind]=i.log[kind].filter(x=>x.text!==text)
}
export const count=item=>item.log?item.log.notes.length+item.log.decisions.length+item.log.tasks.length:0
export function latest(item){
 if(!item.log)return null
 const all=[...item.log.notes.map(x=>({...x,kind:'Note'})),...item.log.decisions.map(x=>({...x,kind:'Decision'})),...item.log.tasks.map(x=>({...x,kind:'Next step'}))]
 return all.sort((a,b)=>(b.n||0)-(a.n||0))[0]||null
}
// Notes kept per section, and what a checklist still misses. Empty for a plain agenda.
export function sections(items){
 const rows=[]
 for(const i of items){
  const open=(i.checks||[]).filter(c=>!c.done).map(c=>c.text),notes=i.log?.notes||[]
  if(!notes.length&&!(open.length&&(i.checks||[]).some(c=>c.done||i.done)))continue
  rows.push('\n'+i.title)
  for(const x of notes)rows.push('• '+x.text+(x.from?' ('+x.from+')':''))
  if(open.length)rows.push('• Not covered: '+open.join(', '))
 }
 return rows.length?'\n\nNotes by section\n'+rows.join('\n'):''
}
