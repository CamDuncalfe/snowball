// What-if helpers for generated tools: a spending limit stated earlier in this call, the agenda
// section a result belongs to, and the line that goes into the recap. Pure functions, no model.
import {keys,stems} from './playbook.mjs'

const amount=/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(?:\s?(k|thousand|grand)\b)?|\b(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s?(k|thousand|grand)?\s?(?:dollars|bucks|usd)\b/gi
const cue=/\b(?:budget(?:ed)?|left to spend|to spend|cap(?:ped)?|ceiling|limit|can(?:['’]t|not) (?:go|spend) (?:over|above|more than)|no more than|at most|up to|max(?:imum)?)\b/i
const remaining=/\b(?:left|remain(?:s|ing)?|to spare|available|unspent)\b/i
const hedge=/\b(?:maybe|might|not sure|no idea|probably|roughly guessing|if we had)\b/i
const clip=t=>{const x=t.trim().replace(/\s+/g,' ');return x.length>96?x.slice(0,93).replace(/\s+\S*$/,'')+'…':x}
export function amounts(text){
 const out=[]
 for(const m of String(text).matchAll(amount)){
  const n=Number((m[1]||m[4]).replace(/,/g,'')+(m[2]||m[5]||''))*((m[3]||m[6])?1000:1)
  if(Number.isFinite(n)&&n>0&&n<1e9)out.push({n,at:m.index,end:m.index+m[0].length})
 }
 return out
}
// The latest plain statement of a budget or spending cap in this call. Questions, hedges and the
// request that made the tool are never the source. A wrong figure stays visible and editable.
export function budgetFact(turns,skip=''){
 for(let i=turns.length-1;i>=0;i--){
  const {text,source,at}=turns[i]
  if(!text||/\?\s*$/.test(text.trim())||hedge.test(text)||(skip&&skip.includes(text)))continue
  const c=text.match(cue)
  if(!c)continue
  const found=amounts(text)
  if(!found.length)continue
  // With several figures in one sentence, take the one nearest "left" or the budget word.
  const anchor=text.match(remaining)||c,from=anchor.index,to=from+anchor[0].length
  const gap=x=>x.at>=to?x.at-to:Math.max(0,from-x.end)
  const pick=found.reduce((a,b)=>gap(b)<gap(a)?b:a)
  return {amount:pick.n,left:remaining.test(text),quote:clip(text),source:source||'',at:at??null}
 }
 return null
}
// How a total sits against the limit. A remaining amount gives fits or over. A whole budget gives a share.
export function headroom(total,cap){
 if(!(total>=0)||!(cap>0))return null
 const diff=Math.round((cap-total)*100)/100
 return {state:diff<0?'over':diff===0?'exact':'fits',diff:Math.abs(diff),share:total/cap}
}
// Never fit a budget by lowering the rate. The model can put the rate before the quantity.
export function quantityIndex(plan){
 const inputs=plan.parts.filter(p=>p.kind==='NUM')
 if(inputs.length!==2)return -1
 return inputs.find(p=>p.unit!=='$')?.i??-1
}
// Largest whole quantity that keeps a two-input product inside the limit.
export function fit(part,values,cap,index=0){
 if(part?.kind!=='MATH'||part.op!=='*'||!(cap>0))return null
 const other=Number(values[part.l===index?part.r:part.l])
 if(part.l!==index&&part.r!==index||!(other>0))return null
 const n=Math.floor(cap/other+1e-9)
 return n>=1?String(n):null
}
// Where a saved result belongs: the section whose title and checklist best match the request,
// finished or not. A money result leans to the section about budget. The current section wins a tie
// and keeps anything with no better home.
export function route(items,text,current,money=false){
 const said=new Set(stems(text))
 const score=item=>{
  const own=keys([item.title,...(item.checks||[]).map(c=>c.text)].join(' '))
  let n=0
  for(const k of own)if(said.has(k))n++
  return n+(stems(item.title).some(w=>said.has(w))?2:0)+(money&&['budget','cost','price','fee'].some(w=>own.has(w))?4:0)
 }
 let best=current,top=items[current]?score(items[current]):0
 items.forEach((item,i)=>{const n=score(item);if(n>top){top=n;best=i}})
 return best
}
// A request often lands as two transcript segments: what it is about, then the figures. Join a
// speaker's segments that follow closely. A segment that already became a tool was a request of its
// own and is never carried into the next one.
export function joined(previous,who,text,now,done='',gap=9000){
 if(!previous||previous.who!==who||now-previous.time>gap||previous.text===text||(done&&previous.text.slice(-650)===done))return text
 return (previous.text+' '+text).slice(-650)
}
const money=n=>'$'+n.toLocaleString('en-US',{maximumFractionDigits:2})
const show=(v,u)=>u==='$'?money(Number(v)):Number(v).toLocaleString('en-US',{maximumFractionDigits:4})+' '+u
// One readable line for the recap when the tool is a single sum of two inputs: what, the sum, and
// how it sits against the limit. Other tool shapes keep their plain summary.
export function equation(plan,values){
 const sums=plan.parts.filter(p=>p.kind==='MATH')
 if(sums.length!==1||plan.fields.length!==2||plan.parts.some(p=>!['NUM','MATH'].includes(p.kind)))return null
 const p=sums[0],unit=i=>plan.parts.find(x=>x.kind==='NUM'&&x.i===i)?.unit||''
 // "20 hours × $150", never "$150 × 20 hours": for a product or a sum the quantity leads.
 const swap=(p.op==='*'||p.op==='+')&&unit(p.l)==='$'&&unit(p.r)!=='$'
 const [l,r]=swap?[p.r,p.l]:[p.l,p.r],[a,b]=[l,r].map(i=>values[i])
 if(![a,b].every(x=>/^\d{1,8}(\.\d{1,4})?$/.test(x)))return null
 const n=({'*':()=>a*b,'/':()=>a/b,'+':()=>+a + +b,'-':()=>a-b})[p.op]()
 if(!Number.isFinite(n)||Math.abs(n)>=1e12)return null
 const op={'*':'×','/':'÷','+':'+','-':'−'}[p.op]
 return {total:n,unit:p.unit,text:show(a,unit(l))+' '+op+' '+show(b,unit(r))+' = '+show(n,p.unit)}
}
export function verdict(total,cap){
 const h=cap&&headroom(total,cap.amount)
 if(!h)return ''
 const name=cap.left?'the '+money(cap.amount)+' left in the budget':'the '+money(cap.amount)+' budget'
 if(h.state==='over')return money(h.diff)+' over '+name
 if(cap.left)return h.state==='exact'?'uses '+name:'within '+name+', '+money(h.diff)+' to spare'
 return Math.round(h.share*100)+'% of '+name
}
