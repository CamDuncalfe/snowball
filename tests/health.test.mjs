import test from 'node:test'
import assert from 'node:assert/strict'
import {missing,mayShare} from '../web/health.mjs'
const ok={mic:true,app:22,mode:'video',active:['Mic','Call','Window','Video'],turns:[{}],share:true}
test('a highlighted window is not proof of a movie',()=>assert.deepEqual(missing({...ok,active:['Window']}),['Mic','Call','Video']))
test('reject partial meeting handoffs',()=>{for(const x of [{active:['Mic','Video']},{interrupted:true},{share:false},{turns:[]}])assert.equal(mayShare({...ok,...x}),false)})
test('normal video and manual opt-in',()=>{assert.equal(mayShare(ok),true);assert.equal(mayShare({...ok,mic:false,app:0,mode:'off',active:[]}),true)})
