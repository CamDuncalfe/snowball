// Stands in for the native Mac host so the real Snowball interface can run in a browser tab.
// The interface, its rules and its OpenUI components are the app's own bundle, unchanged.
// What this file replaces: the window, the microphone and the on-device model. Lines arrive as text,
// and a figure question gets the model reply recorded for that line (the maths and the controls run live).
(()=>{
const q=new URLSearchParams(location.search),role=q.get('surface'),id=q.get('id')||''
if(role)window.SURFACE=role
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const up=(type,x={})=>parent.postMessage({snow:type,id,role:role||'main',...x},location.origin)
const mac=(name,x)=>window.fromMac&&window.fromMac(name,x)
let replies=[],rows=[]
function handle(m){
 switch(m.cmd){
 case 'ready':
  if(!role){mac('prefs',{follow:'',rule:'',retention:0,autoShare:false,progress:false,full:false,playbooks:JSON.stringify([{id:'discovery',name:'Design discovery',minutes:30,text:'Schedule\n- What timeline are you working against?\nScope\nNext steps'}])});mac('library',[]);mac('mail',{name:'Fieldnote',count:1});mac('room',760);mac('wide',1200)}
  up('ready');break
 case 'resize':up('size',{w:m.w,h:m.h});break
 case 'surface':up('surface',{to:m.role,state:m.state});break
 case 'act':up('act',{x:m});break
 case 'mailRead':
  mac('mailData',{token:m.token,name:'Fieldnote',files:[{file:'schedule.eml',text:'From: Dana Whitlow <dana@fieldnote.example>\nSubject: Fieldnote schedule\nDate: Tue, 15 Dec 2026 10:00:00 -0500\n\nThe board meeting is on Thursday at 10 am.'}]});break
 case 'analyze':{
  const turn=m.data?.turn||'',hit=m.data?.compose&&replies.find(r=>turn.includes(r.match))
  setTimeout(()=>mac('card',hit?['Compose',hit.reply]:[]),hit?1100:200);break}
 case 'stop':setTimeout(()=>mac('finished'),500);break
 case 'save':rows=[m.row,...rows.filter(r=>r.id!==m.row.id)];break
 case 'library':mac('library',rows);break
 case 'slots':mac('slots',{token:m.token,allowed:false,slots:[]});break
 case 'copy':navigator.clipboard?.writeText(m.text||'').then(()=>up('note',{text:'Draft copied'}),()=>up('note',{text:'Allow clipboard access to copy the draft.'}));break
 case 'openApp':up('note',{text:'On your Mac this opens '+(m.app?m.app[0].toUpperCase()+m.app.slice(1):'the app')+' with the draft ready'});break
 }
}
window.webkit={messageHandlers:{snow:{postMessage:m=>setTimeout(()=>handle(m),0)}}}
async function begin(x){
 replies=x.replies||[]
 mac('halo',{state:'on',app:'Fieldnote',width:x.width})
 mac('room',x.room)
 const press=t=>[...document.querySelectorAll('button')].find(b=>b.innerText.includes(t))?.click()
 mac('calendar',[{title:x.title,people:[],notes:'',time:'Today',minutes:30}]);await wait(50)
 press(x.title);await wait(50)
 const el=document.querySelector('select[aria-label="Call type"]')
 if(el){el.value=x.type||'discovery';el.dispatchEvent(new Event('change',{bubbles:true}))}
 await wait(50);press('Start Snowball');await wait(150)
 mac('engine','Replay');up('begun')
}
addEventListener('message',e=>{
 if(e.origin!==location.origin||!e.data)return
 const d=e.data
 if(d.snow==='mac')mac(d.name,d.x)
 else if(d.snow==='begin')begin(d)
 else if(d.snow==='speed')window.QUIET_SPEED=d.x
 else if(d.snow==='click')document.querySelector(d.sel)?.click()
})
})()
