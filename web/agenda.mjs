import {sections} from './playbook.mjs'
export function topics(raw) {
  const out=[]
  for(const line of raw.replace(/\r\n?/g,'\n').split(/\n|\s+•\s+/)){
    const title=line.trim().replace(/^(?:[-+*•‣▪◦–—✓✔☐☑]+|\(?\d{1,3}[.):](?!\d))\s*/u,'').replace(/^\[[ xX]?\]\s*/,'').trim()
    if(!title||/^(?:meeting )?agenda\s*:?$|^(?:https?:\/\/|join (?:zoom|with google meet)|meeting id:|passcode:)/i.test(title))continue
    if(!out.some(x=>x.toLowerCase()===title.toLowerCase()))out.push(title)
  }
  return out
}
export function merge(previous,raw) {
  return [...previous,...topics(raw).filter(t=>!previous.some(x=>x.title.toLowerCase()===t.toLowerCase())).map(title=>({title,done:false}))]
}
// full adds the notes kept per section. The follow-up draft leaves them out: they are for the person, not the client.
export function recap(s,full=true){
  const group=(title,arr)=>arr.length?'\n\n'+title+'\n'+arr.map(t=>'• '+t).join('\n'):''
  const where=new Map()
  for(const i of s.items)for(const k of ['decisions','tasks'])for(const x of i.log?.[k]||[])where.set(x.text,i.title)
  const tag=t=>where.has(t)?t+' ('+where.get(t)+')':t
  return s.title+group('Decisions',s.decisions.map(tag))+group('Next steps',s.tasks.map(tag))+group('Parked',s.parked)+group('Covered',s.items.filter(x=>x.done).map(x=>x.title))+group('Still open',s.items.filter(x=>!x.done).map(x=>x.title))+(full?sections(s.items):'')
}
