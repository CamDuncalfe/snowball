import React, {useEffect, useMemo, useRef, useState} from 'react'
import './day.css'

if (typeof document !== 'undefined' && !document.documentElement.style.getPropertyValue('--beats'))
  document.documentElement.style.setProperty('--beats', 'url(./beats.webp)')

/* ---------- data ---------- */

const list = x => (Array.isArray(x) ? x : x ? [x] : [])
const toMs = v => v == null || v === '' ? NaN : typeof v === 'number' ? (v < 1e11 ? v * 1000 : v) : v instanceof Date ? +v : Date.parse(v)
const YOU = /^(you|me|i|mine)$/i
const GENERIC = /^(you|me|call|mic|microphone|them|unknown|speaker ?\d*)$/i
const STATE_LABEL = {live: 'Recording', needs: 'Needs you', working: 'Working', done: 'Done', problem: 'Needs attention'}

function stateOf(s) {
  s = String(s || '').toLowerCase()
  if (/^(live|needs|working|done|problem)$/.test(s)) return s
  if (/record|live|listening/.test(s)) return 'live'
  if (/fail|error|block|problem|lost|couldn/.test(s)) return 'problem'
  if (/need|approv|review|wait|confirm|input/.test(s)) return 'needs'
  if (/done|complete|ready|sent|saved|finish/.test(s)) return 'done'
  if (/work|progress|running|process|doing|draft|queue|pending|think|hand/.test(s)) return 'working'
  return ''
}

function agentOf(s) {
  if (!s) return null
  if (typeof s === 'string') return {name: '', label: s, state: stateOf(s), steps: [], note: ''}
  const steps = list(s.steps).map(x => typeof x === 'string'
    ? {text: x, state: ''}
    : {text: x.text || x.title || '', state: stateOf(x.state || (x.done ? 'done' : ''))}).filter(x => x.text)
  const state = stateOf(s.state || s.label || '')
  return {name: s.agent || s.name || '', label: s.label || STATE_LABEL[state] || s.state || '', state, steps, note: s.note || ''}
}

function actionOf(a) {
  if (typeof a === 'string') {
    const m = a.match(/^([^:\n]{1,24}):\s+(.+)$/s)
    return m && m[1].trim().split(/\s+/).length <= 3 ? {text: m[2], owner: m[1].trim(), due: '', done: false} : {text: a, owner: '', due: '', done: false}
  }
  return {text: a?.label || a?.text || a?.title || '', owner: a?.owner || a?.source || '', due: a?.due || '', done: !!a?.done, at: a?.at}
}

function tidy(m, n) {
  const byTime = (a, b) => a.at - b.at
  const lines = list(m.lines).filter(l => l && l.text).map(l => ({at: +l.at || 0, source: l.source || '', text: String(l.text)})).sort(byTime)
  const frames = list(m.frames).filter(f => f && (f.url || f.text)).map(f => ({at: +f.at || 0, url: f.url || '', text: f.text || ''})).sort(byTime)
  const last = Math.max(0, lines.at(-1)?.at || 0, frames.at(-1)?.at || 0)
  let people = list(m.people).map(p => (typeof p === 'string' ? p : p?.name)).filter(Boolean)
  if (!people.length) people = [...new Set(lines.map(l => l.source).filter(s => s && !GENERIC.test(s)))]
  const title = (m.title || '').trim() || 'Untitled meeting'
  return {
    id: m.id ?? 'm' + n, title, start: toMs(m.start), lines, frames,
    length: +m.duration || (last ? last + 8 : 0),
    summary: (m.summary || '').trim(),
    actions: list(m.actions).map(actionOf).filter(a => a.text),
    decisions: list(m.decisions).map(d => (typeof d === 'string' ? {text: d} : {text: d?.text || '', at: d?.at})).filter(d => d.text),
    draft: m.draft || '', approved: !!m.approved,
    agent: agentOf(m.status?{label:m.status,note:m.result}:null), audio: m.audio || m.recording || '',
    people, project: (m.project || title).trim(),
  }
}

function withEdits(m, o, now) {
  const x = o ? {
    ...m,
    actions: m.actions.map((a, i) => (o.done && i in o.done ? {...a, done: o.done[i]} : a)),
    draft: o.draft ?? m.draft,
    approved: o.approved || m.approved,
    agent: o.handed && !m.agent ? {name: '', label: 'Handed off', state: 'working', steps: [], note: ''} : m.agent,
  } : {...m}
  x.empty = !x.lines.length && !x.frames.length && !x.summary
  x.upcoming = x.empty && x.start > now && x.agent?.state !== 'live'
  return x
}

/* ---------- formatting ---------- */

const fmt = (t, o) => new Intl.DateTimeFormat(undefined, o).format(t)
const clock = s => {
  s = Math.max(0, Math.floor(s))
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0')
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x
}
const span = s => {
  const m = Math.max(1, Math.round(s / 60))
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '')
}
const midnight = t => new Date(t).setHours(0, 0, 0, 0)
const hour = t => (isFinite(t) ? fmt(t, {hour: 'numeric', minute: '2-digit'}) : '')
function day(t, now) {
  if (!isFinite(t)) return 'Undated'
  const n = Math.round((midnight(t) - midnight(now)) / 864e5)
  if (n === 0) return 'Today'
  if (n === -1) return 'Yesterday'
  if (n === 1) return 'Tomorrow'
  const year = new Date(t).getFullYear() !== new Date(now).getFullYear()
  return fmt(t, {weekday: 'short', day: 'numeric', month: 'short', ...(year && {year: 'numeric'})})
}
const due = (d, now) => (!d ? '' : /^\d{4}-\d\d-\d\d/.test(d) || typeof d === 'number' ? day(toMs(d), now) : String(d))
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's')

/* ---------- small parts ---------- */

const shapes = {
  search: <><circle cx="7" cy="7" r="4.25"/><path d="m10.3 10.3 3.2 3.2"/></>,
  play: <path d="M5.4 3.3v9.4L13 8z" fill="currentColor" stroke="none"/>,
  pause: <path d="M5.4 3.6v8.8M10.6 3.6v8.8" strokeWidth="2.2"/>,
  check: <path d="m3.6 8.4 2.9 2.9 5.9-6.5"/>,
  close: <path d="m4.2 4.2 7.6 7.6m0-7.6-7.6 7.6"/>,
  back: <path d="M9.8 3.5 5.3 8l4.5 4.5"/>,
  next: <path d="M6.2 3.5 10.7 8l-4.5 4.5"/>,
}
const Icon = ({name}) => <svg className="lb-icon" viewBox="0 0 16 16" aria-hidden="true">{shapes[name]}</svg>

// The approved 3D mascot: same 15 x 12 sprite sheet and cells as web/Mark.jsx.
function Face({beat, stamp}) {
  const el = useRef(null)
  useEffect(() => {
    const node = el.current
    const pose = i => { node.style.backgroundPosition = (i % 15 * 100 / 14) + '% ' + (Math.floor(i / 15) * 100 / 11) + '%' }
    pose(0)
    if (!beat || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const [first, last] = ({Call: [0, 59], You: [59, 99], think: [99, 109], save: [99, 179]})[beat]
    const t = performance.now()
    let id
    const play = now => {
      const f = first + Math.floor((now - t) * .03)
      if (f > last) { pose(0); return }
      pose(Math.max(first, f)); id = requestAnimationFrame(play)
    }
    id = requestAnimationFrame(play)
    return () => cancelAnimationFrame(id)
  }, [beat, stamp])
  return <span className="lb-face" role="img" aria-label="Snowball" ref={el}/>
}

function State({agent, quiet}) {
  if (!agent?.state && !agent?.label) return null
  return <span className="lb-state" data-state={agent.state || 'none'}>
    <i aria-hidden="true">{agent.state === 'done' && <Icon name="check"/>}</i>
    {!quiet && <span>{agent.label || STATE_LABEL[agent.state]}</span>}
  </span>
}

function Check({done, onClick, label}) {
  return <button className="lb-check" role="checkbox" aria-checked={done} aria-label={label} onClick={onClick}>{done && <Icon name="check"/>}</button>
}

function Empty({title, children}) {
  return <div className="lb-empty"><Face/><b>{title}</b><p>{children}</p></div>
}

function Today({data, now, open, edit}) {
  const past = data.filter(m => !m.upcoming)
  const next = data.filter(m => m.upcoming).sort((a, b) => a.start - b.start).slice(0, 3)
  const earlier = past.filter(m => midnight(m.start) === midnight(now))
  const review = past.flatMap(m => m.draft && !m.approved && !['needs','problem'].includes(m.agent?.state) ? [{m, kind: 'draft', text: m.draft.split('\n').find(x => x.trim()) || ''}]
    : ['needs', 'problem'].includes(m.agent?.state) ? [{m, kind: 'agent', text: m.agent.note?.split('\n')[0] || m.agent.label}] : [])
  const todo = past.flatMap(m => m.actions.map((a, i) => ({m, a, i})).filter(x => !x.a.done || edit.touched(m.id, x.i)))
  const mine = todo.filter(x => !x.a.owner || YOU.test(x.a.owner)), theirs = todo.filter(x => x.a.owner && !YOU.test(x.a.owner))
  const last = u => past.find(m => m.start < u.start && (m.project === u.project && m.project!=='Quick meeting'))
  const count = [earlier.length + next.filter(m => midnight(m.start) === midnight(now)).length, review.length]
  const quiet = !next.length && !earlier.length && !review.length && !todo.length

  const todoRow = ({m, a, i}, n, who) => <li key={m.id + ':' + i} className="lb-todo" data-done={a.done} style={{'--i': n}}>
    <Check done={a.done} label={a.text} onClick={() => edit.action(m.id, i, !a.done)}/>
    <button className="lb-text" onClick={() => open(m.id, a.at)}>{who && <b>{a.owner} </b>}{a.text}
      <small>{[m.title, a.due && !a.text.includes(a.due) && 'Due ' + due(a.due, now)].filter(Boolean).join(' · ')}</small></button>
  </li>

  return <section className="lb-today">
    <div className="lb-page">
      <div className="lb-hello">
        <Face/>
        <div>
          <h1 className="lb-title">{fmt(now, {weekday: 'long', month: 'long', day: 'numeric'})}</h1>
          <p className="lb-sub">{quiet ? 'Nothing needs you right now.' : [count[0] && plural(count[0], 'meeting') + ' today', count[1] && count[1] + ' to review', mine.filter(x => !x.a.done).length && plural(mine.filter(x => !x.a.done).length, 'next step')].filter(Boolean).join(' · ') || 'All caught up.'}</p>
        </div>
      </div>

      {!quiet && <div className="lb-cols">
        <div className="lb-col">
          {next.length > 0 && <div className="lb-block">
            <h2 className="lb-label">Up next</h2>
            {next.map((u, n) => {
              const prev = last(u), open_ = prev?.actions.filter(a => !a.done) || []
              const mins = Math.round((u.start - now) / 6e4)
              return <div className="lb-card lb-next" key={u.id} style={{'--i': n}}>
                <span className="lb-when">{day(u.start, now)} · {hour(u.start)}{mins > 0 && mins < 90 ? ' · in ' + mins + ' min' : ''}</span>
                <button className="lb-link" onClick={()=>open(u.id)}>{u.title}</button>
                {u.people.length > 0 && <span className="lb-sub">{u.people.join(', ')}</span>}
                {prev && <div className="lb-last">
                  <span className="lb-sub">Last time · {day(prev.start, now)}</span>
                  <ul>{[...prev.decisions.slice(0, 2).map(d => d.text), ...open_.slice(0, 2).map(a => (a.owner && !YOU.test(a.owner) ? 'Waiting on ' + a.owner + ': ' : 'You owe: ') + a.text)].map((x, i) => <li key={i}>{x}</li>)}</ul>
                  <button className="lb-link" onClick={() => open(prev.id)}>Open {prev.title}</button>
                </div>}
              </div>
            })}
          </div>}

          {review.length > 0 && <div className="lb-block">
            <h2 className="lb-label">To review</h2>
            <ul className="lb-rows">{review.map(({m, kind, text}, n) => <li key={m.id} style={{'--i': n}}>
              <button className="lb-row" onClick={() => open(m.id, null, kind === 'draft' ? 'Draft' : 'Agent')}>
                <span className="lb-rowtext"><b>{kind === 'draft' ? 'Follow-up draft' : m.agent.name || 'Your agent'} · {m.title}</b><small>{text}</small></span>
                <State agent={kind === 'draft' ? {state: 'needs'} : m.agent} quiet/>
              </button>
            </li>)}</ul>
          </div>}

          {earlier.length > 0 && <div className="lb-block">
            <h2 className="lb-label">Earlier today</h2>
            <ul className="lb-rows">{earlier.map((m, n) => <li key={m.id} style={{'--i': n}}><MeetingRow m={m} now={now} onClick={() => open(m.id)}/></li>)}</ul>
          </div>}
        </div>

        <div className="lb-col">
          {mine.length > 0 && <div className="lb-block">
            <h2 className="lb-label">Next steps</h2>
            <ul className="lb-rows">{mine.map((x, n) => todoRow(x, n))}</ul>
          </div>}
          {theirs.length > 0 && <div className="lb-block">
            <h2 className="lb-label">Waiting on</h2>
            <ul className="lb-rows">{theirs.map((x, n) => todoRow(x, n, true))}</ul>
          </div>}
        </div>
      </div>}
    </div>
  </section>
}

/* ---------- people and projects ---------- */

function groupsOf(data, kind) {
  const map = new Map()
  for (const m of data) for (const name of kind === 'people' ? m.people : [m.project]) {
    if (!map.has(name)) map.set(name, {name, meetings: []})
    map.get(name).meetings.push(m)
  }
  return [...map.values()].sort((a, b) => b.meetings[0].start - a.meetings[0].start)
}

function Group({g, kind, now, open, edit}) {
  const past = g.meetings.filter(m => !m.upcoming)
  const todo = past.flatMap(m => m.actions.map((a, i) => ({m, a, i})).filter(x => !x.a.done || edit.touched(m.id, x.i)))
  const decisions = past.flatMap(m => m.decisions.map(d => ({m, d}))).slice(0, 12)
  const left = todo.filter(x => !x.a.done).length
  return <section className="lb-today">
    <div className="lb-page">
      <div className="lb-hello">
        <div>
          <h1 className="lb-title">{g.name}</h1>
          <p className="lb-sub">{[plural(g.meetings.length, 'meeting'), left && plural(left, 'open action'), past[0] && (kind === 'people' ? 'Last met ' : 'Last meeting ') + day(past[0].start, now).replace(/^[TY]/, c => c.toLowerCase())].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div className="lb-cols">
        <div className="lb-col">
          {todo.length > 0 && <div className="lb-block">
            <h2 className="lb-label">Open actions</h2>
            <ul className="lb-rows">{todo.map(({m, a, i}, n) => <li key={m.id + ':' + i} className="lb-todo" data-done={a.done} style={{'--i': n}}>
              <Check done={a.done} label={a.text} onClick={() => edit.action(m.id, i, !a.done)}/>
              <button className="lb-text" onClick={() => open(m.id, a.at)}>{a.owner && <b>{a.owner} </b>}{a.text}
                <small>{[m.title, day(m.start, now), a.due && !a.text.includes(a.due) && 'Due ' + due(a.due, now)].filter(Boolean).join(' · ')}</small></button>
            </li>)}</ul>
          </div>}
          {decisions.length > 0 && <div className="lb-block">
            <h2 className="lb-label">Decisions</h2>
            <ul className="lb-rows">{decisions.map(({m, d}, n) => <li key={m.id + ':' + n} className="lb-fact" style={{'--i': n}}>
              <Icon name="check"/>
              <button className="lb-text" onClick={() => open(m.id, d.at)}>{d.text}<small>{m.title} · {day(m.start, now)}</small></button>
            </li>)}</ul>
          </div>}
        </div>
        <div className="lb-col">
          <div className="lb-block">
            <h2 className="lb-label">Meetings</h2>
            <ul className="lb-rows">{g.meetings.map((m, n) => <li key={m.id} style={{'--i': n}}><MeetingRow m={m} now={now} dated onClick={() => open(m.id)}/></li>)}</ul>
          </div>
        </div>
      </div>
    </div>
  </section>
}

/* ---------- lists ---------- */

function MeetingRow({m, now, dated, selected, onClick}) {
  const sub = [dated && day(m.start, now), hour(m.start), m.length ? span(m.length) : '', m.people.join(', ')].filter(Boolean).join(' · ')
  return <button className="lb-row" aria-current={selected || undefined} data-id={m.id} onClick={onClick}>
    <span className="lb-rowtext"><b>{m.title}</b><small>{sub}</small></span>
    <State agent={m.draft && !m.approved && m.agent?.state !== 'live' ? {state: 'needs', label: 'Draft to review'} : m.agent} quiet/>
  </button>
}

export default function Day({meetings,events,save,open,close,drag,prepare}){
 const [view,go]=useState('Today'),[group,pick]=useState(''),[q,find]=useState('')
 const [now,tick]=useState(Date.now)
 useEffect(()=>{const timer=setInterval(()=>tick(Date.now()),30000);return ()=>clearInterval(timer)},[])
 const data=useMemo(()=>[...meetings,...events.filter(e=>e.start>now).map(e=>({...e,id:e.event}))].map(tidy).map(m=>withEdits(m,null,now)).sort((a,b)=>b.start-a.start),[meetings,events,now])
 const edit={touched:()=>false,action(id,i,done){const m=meetings.find(r=>r.id===id);if(m)save({...m,actions:m.actions.map((a,j)=>j===i?{...a,done}:a)})}}
 const choose=(id,at,tab)=>{const e=events.find(x=>x.event===id);if(e)prepare(e);else open(id,tab||'Recap')}
 const groups=groupsOf(data,view.toLowerCase()).filter(g=>g.name.toLowerCase().includes(q.toLowerCase()))
 const g=groups.find(g=>g.name===group)||groups[0]
 return <div className="library" data-view={view.toLowerCase()}>
 <nav className="lb-side"><div className="lb-brand">{drag}<b>Snowball</b></div>
 {['Today','Meetings','People','Projects'].map(k=><button className="lb-nav" key={k} aria-current={view===k} onClick={()=>{find('');pick('');if(k==='Meetings')open();else go(k)}}>{k}</button>)}
 <button className="lb-nav new" onClick={close}>＋ New meeting</button></nav>
 {view==='Today'?<Today data={data} now={now} open={choose} edit={edit}/>:<>
 <div className="lb-list"><div className="lb-search"><Icon name="search"/><input placeholder={'Filter '+view.toLowerCase()} value={q} onChange={e=>find(e.target.value)}/></div>
 <div className="lb-scroll">{groups.map(x=><button key={x.name} className="lb-row" aria-current={x===g} onClick={()=>pick(x.name)}><span className="lb-rowtext"><b>{x.name}</b><small>{plural(x.meetings.length,'meeting')}</small></span></button>)}</div></div>
 {g?<Group key={g.name} g={g} kind={view.toLowerCase()} now={now} open={choose} edit={edit}/>:<div className="lb-today"><p>No matching {view.toLowerCase()}.</p></div>}</>}
 </div>
}
