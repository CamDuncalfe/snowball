import {Stage} from './stage.js'
import {about} from './scenes.js'
const $=(s,el=document)=>el.querySelector(s)
// Main stage: the whole call, or one moment of it.
const el=$('#stage')
if(matchMedia('(max-width:820px)').matches){el.dataset.w=400;el.dataset.h=640;el.classList.add('tall')}
const main=new Stage(el,{grow:true})
const compact=matchMedia('(max-width:820px)')
function adapt(){
 const tall=compact.matches
 main.w=tall?400:900;main.h=tall?640:560
 el.classList.toggle('tall',tall)
 Object.assign(main.plane.style,{width:main.w+'px',height:main.h+'px'})
 main.fit()
 if(started)main.play('tool')
}
compact.addEventListener('change',adapt)
const cap=$('#caption'),note=$('#note')
$('#stage').addEventListener('line',e=>{cap.innerHTML='';const b=document.createElement('b');b.textContent=e.detail.who;cap.append(b,' '+e.detail.text);cap.classList.remove('in');void cap.offsetWidth;cap.classList.add('in')})
$('#stage').addEventListener('note',e=>{note.textContent=e.detail;note.classList.add('in');clearTimeout(note.t);note.t=setTimeout(()=>note.classList.remove('in'),3200)})
$('#stage').addEventListener('playing',e=>{document.querySelectorAll('[data-play]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.play===e.detail));cap.textContent=''
 $('#hint').textContent=e.detail==='call'?'The cards are live. Tap them while the call plays.':about[e.detail][1]})
document.querySelectorAll('[data-play]').forEach(b=>b.addEventListener('click',()=>{
 started=true
 if(b.closest('.features')){
  document.querySelector('.chips [data-play="'+b.dataset.play+'"]').scrollIntoView({block:'nearest',inline:'center'})
  el.scrollIntoView({block:'center'})
 }
 main.play(b.dataset.play)}))
let started=false
new IntersectionObserver(([x],o)=>{if(x.isIntersecting&&!started){started=true;o.disconnect();main.play('tool')}},{threshold:.12}).observe($('#stage'))
// Fall back to the file if the browser cannot decode it.
const v=$('#film video')
if(v)v.addEventListener('error',()=>{const a=document.createElement('a');a.href=v.src;a.textContent='Open the demo video';a.className='btn';v.replaceWith(a)})
