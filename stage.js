// A stage hosts the real app bundle in frames and plays a scene into it, line by line.
import {call,lines,scenes} from './scenes.js'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let n=0
export class Stage{
 constructor(el,{audio='',grow=false}={}){
  this.grow=grow
  this.el=el;this.id='s'+(++n);this.frames={};this.run=0;this.audio=audio;this.log=[]
  this.w=+el.dataset.w||900;this.h=+el.dataset.h||560
  el.innerHTML=`<div class="plane" style="width:${this.w}px;height:${this.h}px">
   <div class="callwin"><i></i><i></i><i></i><span>${call.title}</span></div>
   <div class="tiles"><div class="tile" data-who="Call"><b>${call.them[0]}</b><small>${call.themFull}</small></div><div class="tile" data-who="You"><b>Y</b><small>You</small></div></div>
   <div class="slot main"></div><div class="slot dock"></div><div class="slot prompt"></div><div class="slot answer"></div></div>`
  this.plane=el.querySelector('.plane')
  addEventListener('message',e=>{if(e.origin===location.origin&&e.data?.id===this.id)this.on(e.data)})
  new ResizeObserver(()=>this.fit()).observe(el);this.fit()
 }
 fit(){const k=this.grow?this.el.clientWidth/this.w:Math.min(1,this.el.clientWidth/this.w);this.plane.style.transform='scale('+k+')';this.el.style.height=this.h*k+'px'}
 frame(role){
  if(this.frames[role])return this.frames[role]
  const f=document.createElement('iframe')
  f.title=role==='main'?'Snowball card':'Snowball '+role;f.setAttribute('scrolling','no')
  f.src='./app/index.html?id='+this.id+(role==='main'?'':'&surface='+role)
  f.ready=new Promise(r=>f.whenReady=r)
  this.el.querySelector('.slot.'+role).append(f)
  return this.frames[role]=f
 }
 post(role,msg){this.frames[role]?.contentWindow?.postMessage(msg,location.origin)}
 on(d){
  const f=this.frames[d.role]
  if(d.snow==='ready')f?.whenReady()
  else if(d.snow==='size'&&f){f.style.width=d.w+'px';f.style.height=d.h+'px';f.style.zoom=Math.min(1,this.w/d.w,(this.h-(d.role==='main'?32:0))/d.h);f.parentElement.classList.toggle('large',d.w>720&&d.role==='main')}
  else if(d.snow==='begun')this.begun?.()
  else if(d.snow==='surface'){
   if(!d.state&&!this.frames[d.to])return
   const t=this.frame(d.to);t.classList.toggle('on',!!d.state)
   if(d.state)t.ready.then(()=>this.post(d.to,{snow:'mac',name:'state',x:d.state}))
  }
  else if(d.snow==='act')this.post('main',{snow:'mac',name:'act',x:d.x})
  else if(d.snow==='note')this.el.dispatchEvent(new CustomEvent('note',{detail:d.text}))
  else if(d.snow==='quiet')this.seen=d
 }
 async reset(){
  this.begun?.();for(const f of Object.values(this.frames))f.whenReady?.();const run=++this.run;this.speak(null)
  for(const k in this.frames){this.frames[k].remove();delete this.frames[k]}
  const f=this.frame('main');await f.ready
  if(run!==this.run)return false
  await new Promise(r=>{this.begun=r;this.post('main',{snow:'begin',title:call.title,width:this.w,room:this.h-76,replies:call.replies})})
  f.classList.add('on');this.t0=performance.now();this.log=[]
  return run===this.run
 }
 speak(who){this.el.querySelectorAll('.tile').forEach(t=>t.classList.toggle('speaking',t.dataset.who===who))}
 caption(who,text){this.el.dispatchEvent(new CustomEvent('line',{detail:{who:who==='Call'?call.them:'You',text}}))}
 async say(id,run,fast){
  const [who,parts]=lines[id]
  if(fast){for(const p of parts)this.post('main',{snow:'mac',name:who,x:p});return}
  this.speak(who);this.post('main',{snow:'mac',name:'voice',x:who})
  let clip=null
  if(this.audio){clip=new Audio(this.audio+id+'.wav');clip.play().catch(()=>{clip=null})}
  this.log.push({clip:id,who,at:Math.round(performance.now()-this.t0)})
  for(const p of parts){
   this.caption(who,p)
   await wait((scenes[this.scene].length<5?550:Math.max(900,p.split(/\s+/).length*285)))
   if(run!==this.run)return
   this.post('main',{snow:'mac',name:who,x:p})
  }
  if(clip&&!clip.ended)await new Promise(r=>{clip.onended=r;setTimeout(r,12000)})
  if(run===this.run)this.speak(null);await wait(650)
 }
 async play(name){
  if(!await this.reset())return
  const run=this.run;this.scene=name
  this.el.dispatchEvent(new CustomEvent('playing',{detail:name}))
  for(const step of scenes[name]){
   if(run!==this.run)return
   if(typeof step==='string')await this.say(step,run)
   else if(step.fast){for(const id of step.fast)await this.say(id,run,true);await wait(250);this.post('main',{snow:'click',sel:'.qcard .icon'})}
   else if(step.action)this.post('main',{snow:'mac',name:'act',x:{a:step.action}})
   else if(step.dismiss)this.post('main',{snow:'click',sel:'.qcard.fact .icon'})
   else if(step.wait)await wait(step.wait)
   else if(step.end)this.post('main',{snow:'mac',name:'autoEnd'})
  }
  if(run===this.run)this.speak(null)
  if(run===this.run)this.el.dispatchEvent(new CustomEvent('played',{detail:name}))
 }
}
