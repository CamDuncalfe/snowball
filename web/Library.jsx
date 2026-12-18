import React,{useEffect,useState} from 'react'
import {nearest,search} from './memory.mjs'
import './library.css'
const stamp=t=>t==null?'—':Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const date=x=>new Date(x).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
function Moment({m,f,send}){
 const [src,set]=useState('')
 const ref=React.useRef(null)
 useEffect(()=>{
  const receive=({detail:d})=>{if(m.id===d.id&&d.key===f.key)set(d.url)}
  window.addEventListener('snow-image',receive)
  const observer=new IntersectionObserver(entries=>{if(entries[0].isIntersecting){observer.disconnect();send('image',{key:f.key,id:m.id})}},{rootMargin:'300px'})
  observer.observe(ref.current)
  return ()=>{observer.disconnect();window.removeEventListener('snow-image',receive)}
 },[f.key,m.id])
 const l=nearest(m.lines,f.at)
 return <article ref={ref} className="moment">
 {src&&<img src={src} alt={f.text||'Selected window'}/>}
 <div className="line"><strong>{stamp(f.at)}　{l?.source}</strong>{m.movie&&<button className="link" onClick={()=>send('play',{id:m.id,at:f.at})}>Play here</button>}</div>
 {l&&<p>“{l.text}”</p>}
 {f.text&&<details><summary>Text on screen</summary><p>{f.text}</p></details>}
 </article>
}
function Editor({value,commit}){
 const [text,set]=useState(value)
 return <><textarea value={text} onChange={e=>set(e.target.value)}/><div className="line"><small>{text===value?'On this Mac':'Unsaved changes'}</small><button onClick={()=>commit(text)} disabled={text===value}>Save edits</button></div></>
}
export default function Library({today,selected,initial,meetings,send,save,prefs,close,drag,resume}){
 const [q,find]=useState(''),[id,pick]=useState(selected),[tab,show]=useState(initial||'Recap'),[confirm,ask]=useState(false),[pics,include]=useState(false),[filter,scope]=useState('All')
 const rows=meetings.filter(m=>search(m,q)&&(filter==='All'||(filter==='Open'?m.actions.some(a=>!a.done):filter==='Today'?new Date(m.start).toDateString()===new Date().toDateString():!!m.status)))
 const m=rows.find(r=>r.id===id)||rows[0]
 const select=m=>{pick(m.id);show('Recap');ask(false);include(false)}
 const patch=x=>save({...m,...x})
 const sendID=(cmd,data)=>send(cmd,{id:m.id,...data})
 const match=t=>q.trim()&&t.toLowerCase().includes(q.trim().toLowerCase())
 return <><aside>
 <header>{drag}<b>Meetings</b><button className="link" onClick={today}>Today</button><button className="icon" title="New meeting" onClick={close}>＋</button></header>
 <input type="search" aria-label="Search" placeholder="Search people, words, screens" value={q} onChange={e=>{find(e.target.value);ask(false);include(false)}}/>
 <nav>{['All','Open','Agent'].map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{scope(k);ask(false);include(false)}}>{k}</button>)}</nav>
 <section>{rows.map(r=><button className="entry" aria-pressed={m===r} key={r.id} onClick={()=>select(r)}>
 <b>{r.title}</b><small>{date(r.start)}</small>
 <small>{r.live?'Interrupted':r.status||[r.actions.filter(a=>!a.done).length+' open',r.frames.length?r.frames.length+' highlights':r.lines.length+' turns'].join(' · ')}</small>
 </button>)}</section>
 <footer><button className="link" onClick={()=>send('import')}>Import notes</button><button className="link" onClick={()=>send('folder')}>Agent folder</button></footer>
 </aside>
 <section className="reading" key={m?.id}>
 <header><b>{m?date(m.start)+(m.duration?' · '+stamp(m.duration):''):'Snowball'}</b><button className="icon" aria-label="Close library" onClick={close}>×</button></header>
 {m?.readOnly?<div className="blank"><h2>{m.title}</h2><p>{m.summary}</p></div>:!m?<div className="blank"><h2>{q||meetings.length?'No matches':'Your first meeting'}</h2><p>Search across transcripts, people and text shown on screen. Import a Markdown or text file to start.</p><button onClick={close}>New meeting</button></div>:<>
 <div className="line"><h2>{m.title}</h2>{m.movie&&<button onClick={()=>sendID('play')}>▶ Play</button>}</div>
 <nav>{['Recap','Transcript','Highlights','Draft','Agent'].map(k=><button key={k} aria-pressed={tab===k} onClick={()=>show(k)}>{k}{k==='Highlights'&&m.frames.length?' '+m.frames.length:''}</button>)}</nav>
 <section className="paper" key={tab}>
 {m.live&&<button onClick={()=>patch({live:false})}>Keep interrupted meeting</button>}
 {tab==='Recap'&&<>
 {m.actions.length>0&&<><strong>Follow through</strong>{m.actions.map((a,i)=><div className="action" key={i}><button aria-label="Mark complete" aria-pressed={a.done} onClick={()=>patch({actions:m.actions.map((x,j)=>i===j?{...x,done:!a.done}:x)})}>{a.done?'✓':''}</button><div><b>{a.label}</b><small>{a.source} · {a.confirmed?'Saved':'Detected'}{a.at!=null?' · '+stamp(a.at):''}</small></div></div>)}</>}
 {(m.tools||[]).length>0&&<><strong>Worked out on the call</strong>{m.tools.map((t,i)=><div className="worked" key={i}>
  <div className="line"><b>{t.title}</b><small>{[t.section,stamp(t.at)].filter(Boolean).join(' · ')}</small></div>
  <p className="sum">{t.sum||t.rows.map(r=>r.name+' '+r.value).join(' · ')}</p>
  {t.limit&&<p>{t.limit.verdict.charAt(0).toUpperCase()+t.limit.verdict.slice(1)}.{t.limit.quote&&<> Heard: “{t.limit.quote}” {t.limit.from}</>}</p>}
  {t.asked&&<small>Asked: “{t.asked.text}” {t.asked.from}</small>}</div>)}</>}
 <Editor value={m.summary.startsWith(m.title+'\n')?m.summary.slice(m.title.length).trim():m.summary} commit={summary=>patch({summary})}/>
 <details><summary>Project & people</summary>
 <label>Project<input key={m.project} defaultValue={m.project} onBlur={e=>patch({project:e.target.value.trim()||m.title})}/></label>
 <label>People<input defaultValue={m.people.join(', ')} onBlur={e=>patch({people:e.target.value.split(',').map(t=>t.trim()).filter(Boolean)})}/></label></details>
 </>}
 {tab==='Transcript'&&(m.lines.length?m.lines.map((l,i)=><div className={'turn '+(match(l.text)?'hit':'')} key={i}><button className="link" disabled={!m.movie} onClick={()=>sendID('play',{at:l.at})}>{stamp(l.at)}</button><div><b>{l.source}</b><p>{l.text}</p></div></div>):<p>No speech or notes captured.</p>)}
 {tab==='Highlights'&&(m.frames.length?m.frames.map(f=><Moment m={m} f={f} key={f.key} send={send}/>):<p>Choose a window in Capture & automation before the next meeting to save highlights.</p>)}
 {tab==='Draft'&&<><Editor value={m.draft} commit={draft=>patch({draft,approved:false})}/><button onClick={()=>send('copy',{text:m.draft})}>Copy saved draft</button><button onClick={()=>patch({approved:!m.approved})}>{m.approved?'Reopen review':'Mark reviewed'}</button></>}
 {tab==='Agent'&&<><h2>{m.status||'Private meeting'}</h2>
 {m.result&&<p className="reply">{m.result}</p>}
 <p>Agents can read the notes, names, draft and transcript. Video stays private.</p>
 {prefs.rule&&<p>Brief: {prefs.rule}</p>}
 {!!m.frames.length&&<label>Include highlights and screen text<input type="checkbox" checked={pics} onChange={()=>include(!pics)}/></label>}
 <button className="primary agentbtn" disabled={m.live} onClick={()=>sendID('handoff',{rule:prefs.rule,pictures:pics})}>{m.status?'Replace shared copy':'Share with agent'}</button>
 {m.status&&<button className="agentbtn" onClick={()=>sendID('revoke')}>Remove local shared copy</button>}
 <small>Removing a copy can’t recall what an agent already read.</small></>}
 </section>
 <footer>{confirm===m.id?<><button className="link" onClick={()=>ask(false)}>Cancel</button><button onClick={()=>{sendID('delete');ask(false)}}>Delete notes and media</button></>:<><button className="link" onClick={()=>ask(m.id)}>Delete</button><button className="link" onClick={()=>send('copy',{text:m.summary})}>Copy recap</button><button onClick={()=>resume(m)}>Plan next call</button></>}</footer>
 </>}
 </section></>
}
