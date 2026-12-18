import test from 'node:test'
import assert from 'node:assert/strict'
import {haloRow} from '../web/halo.mjs'
test('off offers one way in',()=>{
  const v=haloRow()
  assert.deepEqual(v.actions.map(a=>a.id),['pick']);assert.equal(v.on,false)
})
test('picking can be cancelled and says what is read',()=>{
  const v=haloRow({state:'picking'})
  assert.deepEqual(v.actions.map(a=>a.id),['cancel']);assert.match(v.note,/where the window is/)
})
test('on top offers side by side and release, and says it does not record',()=>{
  const v=haloRow({state:'on',app:'Zoom',mode:'overlay'})
  assert.equal(v.title,'Zoom');assert.deepEqual(v.actions.map(a=>a.id),['side','release']);assert.match(v.note,/doesn’t record/)
})
test('a browser is followed as a window, not a tab',()=>{
  assert.match(haloRow({state:'on',app:'Chrome',mode:'overlay',browser:true}).note,/whole browser window, not one tab/)
})
test('side by side restores in one action when the window was resized',()=>{
  assert.equal(haloRow({state:'on',app:'Zoom',mode:'side',resized:true}).actions[0].label,'Restore window')
  assert.equal(haloRow({state:'on',app:'Zoom',mode:'side',resized:false}).actions[0].label,'On top')
  assert.equal(haloRow({state:'on',app:'Zoom',mode:'side',resized:true}).actions[0].id,'overlay')
})
test('a native note wins, and a closed window returns to off',()=>{
  assert.equal(haloRow({state:'on',app:'Zoom',mode:'overlay',note:'Needs access'}).note,'Needs access')
  const v=haloRow({state:'off',note:'Zoom closed. Snowball is back in its corner.'})
  assert.deepEqual(v.actions.map(a=>a.id),['pick']);assert.match(v.note,/closed/)
})
test('a hidden window parks instead of dropping',()=>{
  const v=haloRow({state:'parked',app:'Zoom',mode:'overlay'})
  assert.equal(v.on,false);assert.match(v.note,/hop back/)
})
