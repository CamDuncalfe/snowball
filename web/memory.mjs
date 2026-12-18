import {fallback} from './local.mjs'
import {recap} from './agenda.mjs'
const norm=t=>t.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
export function extract(lines){
 const actions=[],seen=new Set()
 for(const {source,text,at} of lines){
  const [kind,label]=fallback({turn:text})
  if(kind!=='Task'||seen.has(source+norm(label)))continue
  seen.add(source+norm(label))
  const due=label.match(/\b(?:by|before|on) ((?:(?:this|next) )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today|tonight)\b/i)?.[1]
  actions.push({label,source:/^we\b/i.test(text)?'Group':source,at,due:due||'',done:false})
 }
 return actions
}
export function pack(s){
 const actions=extract(s.turns)
 for(const label of s.tasks){
  const task=actions.find(a=>norm(a.label)===norm(label))
  if(task)task.confirmed=true
  else actions.push({label,source:'Unassigned',confirmed:true,done:false})
 }
 const accepted=recap(s)
 const review=actions.filter(a=>!a.confirmed).map(a=>a.source+' · '+a.label)
 const quotes=s.turns.filter(t=>/\b(approved|agreed|decided|select(ed)?|going with|go with|chose)\b/i.test(t.text)&&!t.text.includes('?')).slice(-4)
 const key=quotes.length?quotes:s.turns.filter(t=>t.text.length>16&&!t.text.endsWith('?')).slice(0,2)
 const summary=accepted+(review.length?'\n\nPromises to review\n'+review.join('\n'):'')+(key.length?'\n\nFrom the call\n'+key.map(x=>'“'+x.text+'”').join('\n'):'')
 return {id:s.id,title:s.title,start:s.start,project:s.project||s.title,people:s.people||[],lines:s.turns,items:s.items,decisions:s.decisions,tools:s.tools||[],parked:s.parked,actions,summary,draft:'Thanks for your time. Here’s where we landed:\n\n'+recap(s,false),live:s.running,duration:Math.floor((Date.now()-s.start)/1000)}
}
export function carry(meetings,project){
 if(!project||project==='Quick meeting')return []
 const state=new Map()
 for(const m of [...meetings].reverse()){
  if(m.project!==project||m.live)continue
  for(const a of m.actions)state.set(norm(a.label),a.done?null:a.label)
 }
 return [...state.values()].filter(Boolean)
}
export function search(m,q){
 return [m.title,m.project,...m.people,m.summary,m.draft,m.result,...m.lines.map(l=>l.text),...m.frames.map(f=>f.text),...m.actions.map(a=>a.label)].join(' ').toLowerCase().includes(q.toLowerCase().trim())
}
export function nearest(lines,t){
 return lines.reduce((p,l)=>l.at!=null&&Math.abs(l.at-t)<Math.min(35,p?Math.abs(p.at-t):Infinity)?l:p,null)
}
