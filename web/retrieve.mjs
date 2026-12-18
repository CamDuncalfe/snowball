// Read-only lookup over a chosen folder of .eml files and this Mac's saved meetings.
// Extractive only: an answer is a verbatim passage with its source and date, or no match.
import {stems} from './playbook.mjs'
const decodeWord=h=>h.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g,(_,cs,kind,body)=>{
 try{
  const bytes=kind.toLowerCase()==='b'?Uint8Array.from(atob(body),c=>c.charCodeAt(0)):Uint8Array.from(body.replace(/_/g,' ').replace(/=([0-9A-F]{2})/gi,(_,x)=>String.fromCharCode(parseInt(x,16))),c=>c.charCodeAt(0))
  return new TextDecoder(/utf-?8/i.test(cs)?'utf-8':'latin1').decode(bytes)
 }catch{return body}
}).replace(/\?=\s+=\?/g,'')
function body(text,encoding,charset){
 const enc=(encoding||'').toLowerCase().trim()
 try{
  if(enc==='base64')return new TextDecoder(/utf-?8/i.test(charset)?'utf-8':'latin1').decode(Uint8Array.from(atob(text.replace(/\s+/g,'')),c=>c.charCodeAt(0)))
  if(enc==='quoted-printable'){
   const raw=text.replace(/=\r?\n/g,'').replace(/=([0-9A-F]{2})/gi,(_,x)=>String.fromCharCode(parseInt(x,16)))
   return new TextDecoder(/utf-?8/i.test(charset)||!charset?'utf-8':'latin1').decode(Uint8Array.from(raw,c=>c.charCodeAt(0)&255))
  }
 }catch{}
 return text
}
function split(raw){
 const at=raw.search(/\r?\n\r?\n/)
 const head=(at<0?raw:raw.slice(0,at)).replace(/\r?\n[ \t]+/g,' '),h={}
 for(const line of head.split(/\r?\n/)){const m=line.match(/^([\w-]+):\s*(.*)$/);if(m&&!(m[1].toLowerCase() in h))h[m[1].toLowerCase()]=m[2]}
 return [h,at<0?'':raw.slice(at).replace(/^\r?\n\r?\n/,'')]
}
function plain(h,text,depth=0){
 const type=h['content-type']||'text/plain',charset=type.match(/charset="?([^";]+)/i)?.[1]||''
 const boundary=type.match(/boundary="?([^";]+)"?/i)?.[1]
 if(/^multipart\//i.test(type)&&boundary&&depth<3){
  const parts=text.split('--'+boundary).slice(1).filter(p=>!p.startsWith('--')).map(p=>split(p.replace(/^\r?\n/,'')))
  const pick=parts.find(([ph])=>/^text\/plain/i.test(ph['content-type']||'text/plain'))||parts.find(([ph])=>/^multipart\//i.test(ph['content-type']||''))||parts.find(([ph])=>/^text\/html/i.test(ph['content-type']||''))
  return pick?plain(pick[0],pick[1],depth+1):''
 }
 if(/^(?:image|audio|video|application)\//i.test(type))return ''
 let out=body(text,h['content-transfer-encoding'],charset)
 if(/^text\/html/i.test(type))out=out.replace(/<(style|script)[\s\S]*?<\/\1>/gi,' ').replace(/<br\s*\/?>|<\/p>|<\/div>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
 return out
}
export function parseEml(raw,file=''){
 if(typeof raw!=='string'||!/^[\w-]+:/m.test(raw.slice(0,2000)))return null
 const [h,rest]=split(raw)
 const date=Date.parse(h.date||'')
 const who=decodeWord(h.from||'').replace(/<[^>]*>/g,'').replace(/"/g,'').trim()||(h.from||'').replace(/[<>]/g,'')
 // Quoted replies, forwarded headers and signatures belong to another message or to nobody.
 const lines=[]
 for(const l of plain(h,rest).replace(/\r\n?/g,'\n').split('\n')){
  if(/^-- ?$/.test(l)||/^On .{6,80} wrote:$/.test(l.trim())||/^-{2,}\s*(?:Original|Forwarded) Message/i.test(l.trim()))break
  if(!/^\s*>/.test(l))lines.push(l)
 }
 const text=lines.join('\n').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim()
 if(!text&&!h.subject)return null
 return {kind:'mail',title:decodeWord(h.subject||'(no subject)').trim(),from:who,to:decodeWord(h.to||''),addr:((h.from||'')+' '+(h.to||'')+' '+(h.cc||'')).toLowerCase(),date:Number.isFinite(date)?date:0,text:text.slice(0,20000),file}
}
export function meetingDocs(meetings,skip=''){
 return meetings.filter(m=>m.id!==skip&&!m.live).map(m=>({kind:'meeting',title:m.title,project:m.project,people:m.people,from:'',date:m.start||0,
  text:(m.lines||[]).length?m.lines.map(l=>l.text).join('\n'):m.summary||''}))
}
const sentences=t=>t.split(/(?<=[.!?])\s+(?=[\p{Lu}\d“"$])|\n+/u).map(x=>x.trim()).filter(x=>x.length>11&&x.length<420)
// A question from the other side that a document could answer, as opposed to small talk.
export function asks(text){
 const t=text.trim()
 if(t.length<14||t.length>260)return null
 const q=/\?\s*$/.test(t)||/^(?:what|when|where|who|which|how|did|do you|does|have you|has|is there|are there|can you remind|remind me|could you remind)\b/i.test(t)
 if(!q)return null
 const terms=stems(t).filter(w=>!/^(?:remind|remember|recall|tell|mention|again|ever|still|already|actually|thing|stuff|kind|sort)$/.test(w))
 if(terms.length<2)return null
 const lookup=/\b(?:did (?:you|we|i|they)|have (?:you|we)|what (?:was|were|did)|when (?:was|were|did|is|are)|where (?:was|is|did)|who (?:was|is|did)|which|how (?:much|many|long)|last (?:time|week|month|call|year)|earlier|previous(?:ly)?|sent|send over|email(?:ed)?|quote[ds]?|invoice[ds]?|agreed?|remind|(?:remember|recall) (?:when|where|what|which|who|how))\b/i.test(t)
 return {query:t,terms,lookup}
}
// Never widen a named call to unrelated clients just because there are no hits.
const generic=new Set('discovery call intro introduction kickoff review meeting sync weekly check checkin catch quick with from about project studio design website call'.split(' '))
export function scope(docs,{people=[],project=''}={}){
 const names=[...people.map(x=>String(x||'').toLowerCase().trim()).filter(x=>x.length>2),
  ...(String(project).toLowerCase().match(/[\p{L}\d]{4,}/gu)||[]).filter(w=>!generic.has(w))]
 if(!names.length)return {docs,scoped:false}
 const near=docs.filter(d=>{
  const context=d.kind==='mail'?[d.from,d.addr,d.title,d.text.slice(0,4000)]:[d.title,d.project,...(d.people||[])]
  const haystack=context.join(' ').toLowerCase()
  return names.some(n=>haystack.includes(n))
 })
 return {docs:near,scoped:true}
}
// Newest message in scope, first full sentence after the greeting. Context, not an answer.
export function newest(docs){
 const d=docs.filter(x=>x.kind==='mail'&&x.date).sort((a,b)=>b.date-a.date)[0]
 const s=d&&sentences(d.text).find(x=>x.split(/\s+/).length>=6)
 return s?{text:s,kind:d.kind,title:d.title,from:d.from,date:d.date}:null
}
export function search(question,docs){
 const terms=asks(question)?.terms||stems(question)
 const counts={mail:docs.filter(d=>d.kind==='mail').length,meetings:docs.filter(d=>d.kind==='meeting').length}
 if(!terms.length||!docs.length)return {match:null,counts}
 const units=[]
 for(const d of docs){
  const title=new Set(stems(d.title))
  const list=sentences(d.text)
  list.forEach((s,i)=>units.push({d,s,next:list[i+1],set:new Set(stems(s)),title}))
 }
 const df=t=>units.reduce((n,u)=>n+(u.set.has(t)?1:0),0)
 const weight=Object.fromEntries(terms.map(t=>[t,Math.log(1+units.length/(1+df(t)))]))
 const total=terms.reduce((n,t)=>n+weight[t],0)
 let best=null
 for(const u of units){
  if(/\?\s*$/.test(u.s))continue
  const hit=terms.filter(t=>u.set.has(t)),soft=terms.filter(t=>!u.set.has(t)&&u.title.has(t))
  const score=hit.reduce((n,t)=>n+weight[t],0)+soft.reduce((n,t)=>n+weight[t]*.5,0)
  const fact=/\d|\$|\b(?:monday|tuesday|wednesday|thursday|friday|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(u.s)?1.12:1
  const value=score*fact
  if(hit.length>=Math.min(2,terms.length)&&score/total>=.5&&(!best||value>best.value||value===best.value&&u.d.date>best.u.d.date))best={u,value,share:score/total}
 }
 if(!best)return {match:null,counts}
 const {d,s}=best.u
 const text=s
 return {match:{text,kind:d.kind,title:d.title,from:d.from,date:d.date,confidence:Math.round(best.share*100)/100},counts}
}
export const when=ms=>ms?new Date(ms).toLocaleDateString('en-US',{day:'numeric',month:'short',year:'numeric'}):'Undated'
