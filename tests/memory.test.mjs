import test from 'node:test'
import assert from 'node:assert/strict'
import {pack,carry,extract,nearest,search} from '../web/memory.mjs'
const lines=[{at:3,source:'Call',text:'I’ll send the assets by Friday.'},{at:18,source:'You',text:'I will not send the logo.'},{at:60,source:'You',text:'Should we pick blue?'}]
const m={...pack({title:'Store',turns:lines,tasks:[],decisions:[],parked:[],items:[],start:Date.now()}),frames:[{text:'Orchid',at:4}]}
test('speaker and due date preserved, never infer negative or undecided choice',()=>{
 assert.equal(extract(lines).length,1);assert.equal(m.actions[0].due,'Friday');assert.equal(m.actions[0].source,'Call')
 assert.ok(!m.draft.includes('assets'));assert.equal(m.decisions.length,0)
})
test('related project only and completed work drops off',()=>{
 assert.equal(carry([m],'Store').length,1);assert.deepEqual(carry([m],'Other'),[])
 assert.deepEqual(carry([{...m,actions:[{...m.actions[0],done:true}]},m],'Store'),[])
})
test('visual search and timeline proximity',()=>{
 assert.ok(search(m,'orchid'));assert.ok(search(m,'assets'));assert.equal(nearest(lines,5),lines[0]);assert.equal(nearest(lines,130),null)
})
