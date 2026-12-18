import React,{useContext,useEffect,useState} from 'react'
import {createLibrary,defineComponent,Renderer} from '@openuidev/react-lang'
import {z} from 'zod'
import {result} from './compose.mjs'
import {headroom,fit,quantityIndex,equation,verdict} from './whatif.mjs'
import './tool.css'

const State=React.createContext(null)
const names={NUM:'AmountField',MATH:'LiveTotal',DATE:'DayField',GAP:'DurationReadout',OPTION:'CompareRows',SCREENS:'FramePicker',SLOTS:'Availability'}
const nodes=Object.values(names).map(name=>defineComponent({name,description:name,props:z.object({index:z.number()}),component:({props})=><Control index={props.index}/>}))
const lib=createLibrary({id:'SnowballParts',root:'AmountField',components:nodes})
const money=n=>'$'+n.toLocaleString('en-US',{maximumFractionDigits:2})
const format=(n,u)=>n==null?'—':(u==='$'?'$':'')+n.toLocaleString('en-US',{maximumFractionDigits:2})+(u==='$'?'':' '+u)
function Control({index}){
 const {plan,values,dates,update,focus,outputs,choose,selection,images,frames,calendar}=useContext(State)
 const p=plan.parts[index]
 const pick=(key,content)=><button key={key} aria-pressed={selection[index]===key} onClick={()=>choose(index,key)}>{content}</button>
 switch(p.kind){
 case 'NUM':case 'DATE':{
  const day=p.kind==='DATE',v=(day?dates:values)[p.i]
  const slider=!day&&p.i===quantityIndex(plan)&&Number.isInteger(+plan.fields[p.i])&&+plan.fields[p.i]>1
  return <><label><span>{p.name}</span><span>{p.unit==='$'?'$':''}<input aria-label={p.name} onFocus={focus} type={day?'date':'number'} min={day?'2000-01-01':0} max={day?'2099-12-31':99999999} placeholder={p.unit==='$'?'Enter $':'Enter value'} step={day?1:'any'} value={v} onChange={e=>update(day,p.i,e.target.value)}/></span></label>
   {slider&&<input type="range" aria-label={'Adjust '+p.name} min="0" max={Math.max(10,plan.fields[p.i]*2,+v||0)} value={v||0} onChange={e=>update(false,p.i,e.target.value)}/>}</>
 }
 case 'MATH':case 'GAP':{
  const op={'*':'×','/':'÷','+':'+','-':'−'}[p.op]
  return <div className="result"><span>{p.name}{op&&<small>{values[p.l]||'?'} {op} {values[p.r]||'?'}</small>}</span><output>{outputs[index]}</output></div>
 }
 case 'OPTION':return <div className="opts">{plan.choices.map(x=>pick(x.name,<><b>{x.name}</b> {x.detail}</>))}</div>
 case 'SLOTS':return <div className="opts"><small>Next week · 30 min · Your local time</small>{!calendar?'Checking calendar…':!calendar.allowed?'Calendar access is off.':!calendar.slots.length?'No openings found from 9 to 5.':calendar.slots.map(x=>pick(x,x))}</div>
 case 'SCREENS':return frames.length<2?<small>Two highlights from this call are needed.</small>:<div className="frames">{frames.map(({key,at},i)=>images[key]?pick((i?'Latest':'Previous')+' · '+Math.floor(at)+'s',<><img src={images[key]} alt={i?'Latest':'Previous'}/>{i?'Latest':'Previous'} · {Math.floor(at)}s</>):<small key={key}>Loading…</small>)}</div>
 }
}
export default function Tool({card,frames=[],id,send,focus,save,close,sections=[],current=-1}){
 const {plan,token}=card.options
 const [values,setValues]=useState(plan.fields),[dates,setDates]=useState(plan.dates),[selection,select]=useState({}),[images,setImages]=useState({}),[calendar,setCalendar]=useState(null)
 // A limit stated earlier in the call. The person can correct the figure or drop the check.
 const [cap,setCap]=useState(()=>card.options.cap?{...card.options.cap,text:String(card.options.cap.amount)}:null)
 const [target,setTarget]=useState(card.options.target??current)
 const has=k=>plan.parts.some(p=>p.kind===k)
 const [pair,setPair]=useState([])
 useEffect(()=>{if(has('SCREENS')&&!pair.length&&frames.length===2)setPair(frames)},[frames])
 useEffect(()=>{
  const onImage=({detail:x})=>{if(x.id===id&&pair.some(f=>f.key===x.key))setImages(old=>({...old,[x.key]:x.url}))}
  window.addEventListener('snow-image',onImage)
  pair.forEach(f=>send('image',{id,key:f.key}))
  return ()=>window.removeEventListener('snow-image',onImage)
 },[pair])
 useEffect(()=>{
  const onSlots=({detail:x})=>{if(x.token===token)setCalendar(x)}
  window.addEventListener('snow-slots',onSlots)
  if(has('SLOTS'))send('slots',{token})
  return ()=>window.removeEventListener('snow-slots',onSlots)
 },[])
 const touch=()=>{card.touched=true}
 const update=(day,i,v)=>{touch();(day?setDates:setValues)(old=>old.map((x,j)=>i===j?v:x))}
 const outputs=plan.parts.map((p,i)=>{
  switch(p.kind){
  case 'MATH':return format(result(p,values),p.unit)
  case 'GAP':return format(result(p,dates),'days')
  case 'NUM':return values[p.i]?p.unit==='$'?format(Number(values[p.i]),p.unit):values[p.i]:null
  case 'DATE':return dates[p.i]
  case 'OPTION':return plan.choices.find(c=>c.name===selection[i])?.name && [selection[i],plan.choices.find(c=>c.name===selection[i]).detail].join(' ')
  default:return selection[i]
  }
 })
 const valid=outputs.every(x=>x&&x!=='—')
 const summary=plan.parts.map((p,i)=>(p.name?p.name+' ':'')+outputs[i]).join(' · ')
 const sum=plan.parts.find(p=>p.kind==='MATH'),eq=equation(plan,values)
 const checks=cap&&plan.parts.filter(p=>p.kind==='MATH').length===1&&sum.unit==='$'
 const limit=checks&&/^\d{1,9}(\.\d{1,2})?$/.test(cap.text)&&+cap.text>0?{...cap,amount:+cap.text}:null
 const total=checks?result(sum,values):undefined
 const room=limit&&total!=null?headroom(total,limit.amount):null
 const quantity=quantityIndex(plan)
 const best=room?.state==='over'?fit(sum,values,limit.amount,quantity):null
 const first=plan.parts.find(p=>p.kind==='NUM'&&p.i===quantity)
 const said=room?verdict(total,limit):''
 const text=plan.title+': '+(eq?eq.text:summary)+(said?', '+said:'')
 const dest=sections[target]
 const record={title:plan.title,rows:plan.parts.map((p,i)=>({name:p.name||'',value:outputs[i]||''})).filter(r=>r.name),sum:eq?.text||'',
  asked:card.options.asked||null,limit:room?{amount:limit.amount,left:!!limit.left,verdict:said,quote:limit.edited?'':limit.quote,from:limit.edited?'':limit.from}:null}
 const scale=room?Math.max(total,limit.amount):1
 const status=!room?'Enter the amounts to check':room.state==='over'?money(room.diff)+' over':!limit.left?Math.round(room.share*100)+'% of the budget':room.state==='exact'?'Uses all of it':money(room.diff)+' to spare'
 const ctx={plan,values,dates,update,focus,outputs,selection,choose:(i,x)=>{touch();select({...selection,[i]:x})},frames:pair,images,calendar}
 return <State.Provider value={ctx}><section className="card tool">
  <header><b>{plan.title}</b><button className="icon" aria-label="Dismiss" onClick={close}>×</button></header>
  {plan.parts.map((p,i)=><Renderer key={i} library={lib} response={'root = '+names[p.kind]+'('+i+')'} isStreaming={false}/>)}
  {checks&&<div className={'limit '+(room?.state||'')}>
   <div className="line"><b role="status">{status}</b>
    <label><span>{cap.left?'Left':'Budget'}</span><span>$<input aria-label={cap.left?'Budget left':'Budget'} type="number" min="0" max="999999999" step="any" value={cap.text} onFocus={focus} onChange={e=>{touch();setCap({...cap,text:e.target.value,edited:true})}}/></span></label>
    <button className="icon" aria-label="Remove budget check" title="Remove budget check" onClick={()=>{touch();setCap(null)}}>×</button></div>
   <div className="meter" role="img" aria-label={room?status+', '+format(total,'$')+' against '+format(limit.amount,'$'):'No total yet'}>
    <i style={{width:(room?Math.min(total,limit.amount)/scale*100:0)+'%'}}/><u style={{width:(room?.state==='over'?(total-limit.amount)/scale*100:0)+'%'}}/></div>
   <small>{cap.edited?'Figure changed by you':<>“{cap.quote}” {cap.from&&<time>{cap.from}</time>}</>}</small>
   {best&&first&&<button onClick={()=>update(false,quantity,best)}>Fit the budget · {best} {first.unit}</button>}
  </div>}
  <div className="saverow"><button className="primary" disabled={!valid} onClick={()=>save(text,{target,record})}>{dest?'Save to '+dest:'Save to recap'}</button>
   {sections.length>1&&<label className="dest">Change<select aria-label="Save under" value={target} onChange={e=>{touch();setTarget(+e.target.value)}}>{sections.map((t,i)=><option key={i} value={i}>{t}</option>)}</select></label>}</div>
 </section></State.Provider>
}
