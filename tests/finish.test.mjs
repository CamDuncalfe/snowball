import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {missing,mayShare} from '../web/health.mjs'
const ui=readFileSync(new URL('../web/ui.jsx',import.meta.url),'utf8')
// Execute both real lifecycle functions, replacing only their UI and native side effects.
const lifecycle=ui.slice(ui.indexOf('function stop(){'),ui.indexOf('function editRecap('))
function session(changes={}){
 const s={running:true,mic:true,app:22,active:['Mic','Call'],turns:[{}],share:true,notice:'',...changes}
 const saves=[],scope={s,missing,mayShare,send:()=>{},go:v=>s.view=v,calm:()=>false,pack:()=>({}),save:(_,share)=>saves.push(share)}
 vm.runInNewContext(lifecycle,scope)
 scope.stop()
 return {s,saves,finish:scope.finish}
}
test('end meeting preserves live inputs until final save, then resets once',()=>{
 const {s,saves,finish}=session()
 assert.deepEqual(s.active,['Mic','Call']);assert.deepEqual(saves,[])
 finish();finish()
 assert.deepEqual(saves,[true]);assert.equal(s.notice,'');assert.equal(s.active.length,0)
})
test('no handoff for missing, interrupted or empty capture, including a last-second loss',()=>{
 for(const preset of [{active:['Mic']},{interrupted:true},{turns:[]},{app:22}]){
  const {s,saves,finish}=session(preset)
  if(preset.app){s.interrupted=true;s.active.pop()}
  finish();assert.deepEqual(saves,[false]);assert.match(s.notice,/handoff paused/)
 }
})
test('automatic sharing remains opt-in even for a healthy call',()=>{
 const {s,saves,finish}=session({share:false});finish();assert.deepEqual(saves,[false]);assert.equal(s.notice,'')
})
