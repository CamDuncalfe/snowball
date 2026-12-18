import React from 'react'
import {flushSync} from 'react-dom'
import {Mark} from './Mark.jsx'
import './surface.css'
// Views for the floating call surfaces. They hold no meeting logic: the main view sends plain
// data, these draw it and report taps back.
const send=(cmd,x={})=>window.webkit.messageHandlers.snow.postMessage({cmd,...x})
const act=(a,x={})=>send('act',{a,...x})
let drag
const grip={
 onPointerDown:e=>{drag=[e.screenX,e.screenY];e.currentTarget.setPointerCapture(e.pointerId)},
 onPointerMove:e=>{if(drag){send('offset',{x:e.screenX-drag[0],y:e.screenY-drag[1]});drag=[e.screenX,e.screenY]}},
 onLostPointerCapture:()=>{drag=null}
}
const Tick=({on,label,onClick})=><button className="check" aria-pressed={!!on} aria-label={label} onClick={onClick}>{on?'✓':''}</button>
const Chevron=()=><svg width="13" height="8" viewBox="0 0 13 8" aria-hidden="true"><path d="M1 6.5 6.5 1 12 6.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
const Clock=()=><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><circle cx="8" cy="8" r="6.4"/><path d="M8 4.4V8l2.6 1.5"/></svg>

function Sheet({d}){
 const [kind,setKind]=React.useState('notes'),[text,setText]=React.useState('')
 const cols=[['notes','Notes'],['decisions','Decisions'],['tasks','Next steps']]
 return <div className="sheet">
  <div className="cols">{cols.map(([k,label])=><div key={k}><h3>{label}</h3>
   {d.log[k].length?d.log[k].map(x=><p key={x.text}><span>{x.text}{x.from&&<small> {x.from}</small>}</span><button className="icon" aria-label={'Remove '+x.text} onClick={()=>act('unlog',{kind:k,text:x.text})}>×</button></p>):<small>Nothing yet</small>}</div>)}</div>
  <form onSubmit={e=>{e.preventDefault();if(text.trim()){act('log',{kind,text});setText('')}}}>
   <div className="kinds" role="radiogroup" aria-label="Kind">{cols.map(([k,label])=><button type="button" key={k} role="radio" aria-checked={kind===k} onClick={()=>setKind(k)}>{label.replace(/s$/,'')}</button>)}</div>
   <input placeholder={'Add to '+d.current+'…'} aria-label="Add to this section" value={text} onFocus={()=>send('focus')} onChange={e=>setText(e.target.value)}/>
   <button disabled={!text.trim()} aria-label="Add">↵</button></form>
 </div>
}
function alignPrompt(el,follow=false){
 const cur=el.querySelector('.current')
 if(!cur)return
 const left=cur.offsetLeft-el.offsetLeft
 if(follow){
   if(left<el.scrollLeft)el.scrollLeft=left
   else if(left+cur.offsetWidth>el.scrollLeft+el.clientWidth)el.scrollLeft=left+cur.offsetWidth-el.clientWidth
 }
 // Aim at the outer end of a wide chip so a tall guide leaves the middle of the call clear.
 const centre=cur.offsetLeft+cur.offsetWidth/2-el.scrollLeft
 const right=centre>=el.offsetLeft+el.clientWidth/2
 const x=Math.round(centre+(right?1:-1)*Math.max(0,cur.offsetWidth/2-28))
 if(x!==el.sent){el.sent=x;send('anchor',{x})}
}
function Dock({d}){
 const row=React.useRef()
 // Chips take the width their names need. When that shifts them, each eases to its new place, and the
 // prompt window is told where the current section ends up (layout position, so it moves once).
 const was=React.useRef([])
 React.useLayoutEffect(()=>{
  const el=row.current
  if(!el)return
  const chips=[...el.querySelectorAll('.chip')]
  chips.forEach((c,j)=>{
   const x=c.offsetLeft,p=was.current[j]
   if(p!=null&&p!==x&&c.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)c.animate([{transform:'translateX('+(p-x)+'px)'},{transform:'none'}],{duration:420,delay:j*18,easing:'cubic-bezier(.3,0,.2,1)',fill:'backwards'})
   was.current[j]=x
  })
  alignPrompt(el,true)
 },[d.current,d.w,d.items.length,d.status])
 // Quiet call: the agenda folds into a pill. One click opens the full guide, one click folds it again.
 if(d.mini)return <section className={'dock mini'+(d.attached?' attached':'')}>
  <span className="drag" title={(d.recording||'Snowball')+' · drag to move'} {...grip}>{d.recording&&<i className="recording"/>}{d.attached?<span className="handle"/>:<Mark beat={d.beat} stamp={d.stamp}/>}</span>
  <button className="where" title="Open the agenda and guide" aria-expanded="false" onClick={()=>act('unfold')}>
   {d.items.length>0&&<span className="dots" aria-hidden="true">{d.dots.map((x,i)=><i key={i} className={x===2?'done':x===1?'on':''}/>)}</span>}
   <span>{d.current||(d.items.length?'All covered':'No agenda')}</span></button>
  <span className="meeting" title="Meeting time remaining"><Clock/>{d.clock}</span>
  {d.status&&<small className="status">{d.status}</small>}
  <button className="icon more" title="Agenda, transcript and meeting controls" aria-label="Meeting controls" onClick={()=>act('controls')}>⋯</button>
 </section>
 const n=d.counts,total=n.notes+n.decisions+n.tasks
 const plural=(k,one,many)=>k?k+' '+(k===1?one:many):''
 return <section className={'dock'+(d.attached?' attached':'')+(d.side||d.w<550?' narrow':'')} style={{width:d.w}}>
  {d.open&&<Sheet d={d}/>}
  {d.items.length>0&&!d.current&&<div className="logline"><span className="quiet">Every section is covered. End the meeting from the ⋯ menu.</span></div>}
  {d.current&&<button className="logline" aria-expanded={d.open} title={d.open?'Close notes':'Open notes for '+d.current} aria-label={d.open?'Close notes':'Open notes for '+d.current} onClick={()=>act('sheet')}>
   {d.latest?<><b key={d.latest.text}>{d.latest.kind}</b><span key={'t'+d.latest.text}>{d.latest.text}</span></>:<span className="quiet">Notes, decisions and next steps for {d.current} will collect here</span>}
   <small>{[plural(n.notes,'note','notes'),plural(n.decisions,'decision','decisions'),plural(n.tasks,'next step','next steps')].filter(Boolean).join(' · ')||(total?'':'Add')}</small>
   <i className={d.open?'turn':''}><Chevron/></i></button>}
  <div className="bar">
   <div className="chips" ref={row} onScroll={e=>alignPrompt(e.currentTarget)}>{d.items.length?d.items.map((x,i)=><div key={i} className={'chip '+(x.active?'current':x.done?'done':'')+(x.filed?' filed':'')} aria-current={x.active?'step':undefined}>
    <Tick on={x.done} label={(x.done?'Reopen ':'Finish ')+x.title} onClick={()=>act('done',{i})}/>
    <button className="name" title={x.title} onClick={()=>act('focus',{i})}><span>{x.title}</span>
     {x.active&&d.timer?<small className={d.timer.over?'late':''}>{d.timer.text}</small>:x.total>0&&!x.done&&<small className="count">{x.covered}/{x.total}</small>}</button>
    {x.active&&d.timer&&<div className="rail" role="progressbar" aria-label={x.title+' time'} aria-valuenow={Math.round(d.timer.fill*100)} aria-valuetext={d.timer.text}><i key={d.timer.key} style={{width:d.timer.fill*100+'%'}}/></div>}
   </div>):<button className="name add" onClick={()=>act('controls')}>Add an agenda or pick a call type</button>}</div>
   <span className="meeting" title="Meeting time remaining"><Clock/>{d.clock}</span>
   {d.status&&<small className="status">{d.status}</small>}
   <button className="icon more" title="Agenda, transcript and meeting controls" aria-label="Meeting controls" onClick={()=>act('controls')}>⋯</button>
   {d.fold&&<button className="icon fold" title="Fold the agenda away" aria-label="Fold the agenda away" aria-expanded="true" onClick={()=>act('unfold')}><Chevron/></button>}
   <span className="drag" title={(d.recording||'Snowball')+' · drag to move'} {...grip}>{d.recording&&<i className="recording"/>}{d.attached?<span className="handle"/>:<Mark beat={d.beat} stamp={d.stamp}/>}</span>
  </div>
 </section>
}
function Line({x,i,kind,done,sub,onClick}){
 return <li style={{'--i':i}} className={done?'done':''}>
  <Tick on={done} label={(done?'Untick ':'Tick ')+x.text} onClick={onClick}/>
  <div><span>{x.text}</span>{sub}</div></li>
}
function Prompt({d,tail}){
 let i=0
 return <section className="prompt" key={d.title}>
  <header><strong className="blue">{d.title}</strong><small>{d.step}</small><button className="icon" aria-label="Hide prompts" onClick={()=>act('closePrompt')}>×</button></header>
  <div className="cues">
  {d.prompts.length>0&&<ul aria-label="To say or ask">{d.prompts.map((x,j)=><Line key={x.text} x={x} i={i++} done={x.done} onClick={()=>act('tick',{kind:'prompts',j})}/>)}</ul>}
  {d.lookups.map(x=><div key={x.text} className={'onfile '+x.status} style={{'--i':i++}}>
   <small>{x.status==='wait'?'Looking for '+x.text+'…':x.status==='hit'?'On file · '+x.source:'Nothing on file for “'+x.text+'”'}</small>
   {x.status==='hit'&&<p>“{x.result}”</p>}</div>)}
  {d.checks.length>0&&<><h3 style={{'--i':i++}}>Find out <small>{d.checks.filter(c=>c.done).length} of {d.checks.length}</small></h3>
   <ul aria-label="To find out">{d.checks.map((x,j)=><Line key={x.text} x={x} i={i++} done={x.done} onClick={()=>act('tick',{kind:'checks',j})}
    sub={x.quote?<small className="heard">“{x.quote}” <time>{x.from}</time></small>:x.asked&&!x.done?<small className="heard">Asked, waiting for the answer</small>:null}/>)}</ul></>}
  </div>
  <button className={d.complete?'primary wide':'wide'} style={{'--i':i++}} onClick={()=>act('finish')}>{d.next?'Next: '+d.next:'Finish '+d.title}</button>
  {tail>=0&&<i className="tail" style={{left:Math.max(22,Math.min(tail,294))}}/>}
 </section>
}
function Answer({d,tail}){
 const src=d.source
 return <section className={'answer '+d.status+(tail===0?' left':'')} key={d.token} onPointerEnter={()=>act('hold',{on:true})} onPointerLeave={()=>act('hold',{on:false})}>
  <header><strong>{d.status==='search'?'Finding the answer':d.status==='hit'?'From your '+(src.kind==='mail'?'mail':'past meetings'):'No match'}</strong><button className="icon" aria-label="Dismiss" onClick={()=>act('dismissAnswer')}>×</button></header>
  <p className="asked">{d.q}</p>
  {d.status==='search'&&<div className="finding" role="status"><span className="dots"><i/><i/><i/></span><small>Looking in {d.where}</small></div>}
  {d.status==='hit'&&<><blockquote>{d.text}</blockquote>
   <div className="source"><span><b>{src.title}</b><small>{[src.from,src.date].filter(Boolean).join(' · ')}</small></span>
   <button disabled={d.kept||!d.section} title={d.section?"Save to "+d.section:"Select a section first"} onClick={()=>act('keep')}>{d.kept?'In notes':'Keep in notes'}</button></div></>}
  {d.status==='none'&&<small className="none" role="status">{d.where}</small>}
  {d.ttl>0&&<i className="fuse" key={d.ttl+d.status} style={{animationDuration:d.ttl+'ms',animationPlayState:d.hold?'paused':'running'}}/>}
  <i className="puff"/><i className="puff two"/>
 </section>
}
export function mount(role,root){
 let state=null,tail=-1
 document.body.className='surface'
 // Layout size, not the drawn box: an entrance animation must not shrink the window. Measured right
 // after a synchronous render, because a window that is not on screen yet gets no resize callbacks.
 let last=''
 const size=()=>{
  const el=document.querySelector('#root>section'),w=el?el.offsetWidth+32:10,h=el?el.offsetHeight+32:10
  if(last!==w+'x'+h){last=w+'x'+h;send('resize',{w,h})}
 }
 const draw=()=>{
  flushSync(()=>root.render(!state?null:role==='dock'?<Dock d={state}/>:role==='prompt'?<Prompt d={state} tail={tail}/>:<Answer d={state} tail={tail}/>))
  size()
 }
 window.fromMac=(name,x)=>{if(name==='state')state=x;else if(name==='tail')tail=x;else return;draw()}
 new ResizeObserver(size).observe(document.getElementById('root'))
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&role!=='dock')act(role==='prompt'?'closePrompt':'dismissAnswer')})
 send('ready')
}
