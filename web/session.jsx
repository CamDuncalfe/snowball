import React from 'react'
export function Settings({s,prefs,send,change,head,go,setPrefs,windows,mail}){
 return <>{head('Capture & automation',()=>go('setup'))}
 <div className="settings">
 <label>Visuals<select value={s.mode} onChange={e=>{change({mode:e.target.value,window:0});if(e.target.value!=='off')send('windows')}}><option value="off">Off</option><option value="frames">Highlights</option><option value="video">Full recording</option></select></label>
 {s.mode!=='off'&&<><label>Window<select value={s.window} onChange={e=>change({window:+e.target.value})}><option value="0">Choose a window</option>{windows.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><button className="link" onClick={()=>send('windows')}>Refresh windows</button><p>Everything in this window, including tab changes, is visible. Get consent before capture. {s.mode==='video'?'Video saves as a local MP4. To include call sound, select the same app for call audio.':'Snowball keeps visual changes and reads text locally.'}</p></>}
 <label>Full guide during calls<input type="checkbox" checked={!!prefs.full} onChange={()=>setPrefs({full:!prefs.full})}/></label>
 <p>Off keeps a call quiet: one small card at a time, with the agenda folded into a pill you can open.</p>
 <label>Follow agenda<input type="checkbox" checked={prefs.progress} onChange={()=>setPrefs({progress:!prefs.progress})}/></label>
 <label>Answers from mail{mail.name?<button className="link" onClick={()=>send('mailOff')}>{mail.name} · {mail.count} · Turn off</button>:<button className="link" onClick={()=>send('mailChoose')}>Choose a folder</button>}</label>
 <p>Optional. Choose a folder of exported .eml messages. When the other side asks a question, Snowball will look there and in your saved meetings, on this Mac, and quote what it finds with the sender and date. It never changes the folder.</p>
 <button className="link" onClick={()=>send('permissions')}>Check mic, calendar and screen access</button>
 <label>Auto-record<select value={prefs.follow} onChange={e=>setPrefs({follow:e.target.value})}><option value="">Off</option><option value="us.zoom.xos">Zoom</option><option value="com.microsoft.teams2">Teams</option></select></label>
 <p>With consent, record audio on matching calendar calls. Capture follows the app’s mic use and stops after 50 seconds of inactivity.</p>
 <label>Keep meetings<select value={prefs.retention} onChange={e=>change({keep:+e.target.value})}>{[0,7,30,90,365].map(n=><option value={n} key={n}>{n?n+' days':'Until deleted'}</option>)}</select></label>
 {s.keep!=null&&s.keep!==prefs.retention&&<button className="link" onClick={()=>{setPrefs({retention:s.keep});send('library')}}>{s.keep?'Delete older meetings and apply':'Keep all future meetings'}</button>}
 </div>
 <h2>Agent handoff</h2>
 <input className="rule" placeholder="Standing brief for your agent" value={prefs.rule} onChange={e=>setPrefs({rule:e.target.value})}/>
 <label>Share after every meeting<input type="checkbox" checked={prefs.autoShare} onChange={()=>setPrefs({autoShare:!prefs.autoShare})}/></label>
 <p>Agents can read shared notes, names and transcripts. You choose which images to share. Video stays private.</p>
 <button className="link" onClick={()=>send('config')}>Copy MCP configuration</button>
 <div className="row"><button onClick={()=>send('folder')}>Agent folder</button><button className="primary wide" onClick={()=>go('setup')}>Done</button></div></>
}
