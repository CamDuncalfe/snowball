import test from 'node:test'
import assert from 'node:assert/strict'
import {topics,merge,recap} from '../web/agenda.mjs'
test('mixed source',()=>assert.deepEqual(topics('Agenda:\r\n1. Alpha\r\n• Beta\n- [ ] Gamma\n(4) Delta\n\nhttps://example.org'),['Alpha','Beta','Gamma','Delta']))
test('bullets and checks',()=>assert.deepEqual(topics('• One • Two • Three\n- [x] Four'),['One','Two','Three','Four']))
test('existing check preserved',()=>{
 const prev=[{title:'Launch budget',done:true}]
 const x=merge(prev,'1) Launch budget\n2. Handoff\n3. HANDOFF')
 assert.deepEqual(x,[...prev,{title:'Handoff',done:false}]);assert.equal(prev.length,1)
 assert.equal(recap({items:x,tasks:[],decisions:[],parked:[],title:'Meet'}),'Meet\n\nCovered\n• Launch budget\n\nStill open\n• Handoff')
})
test('empty',()=>assert.deepEqual(topics(' \n\n•\n\n'),[]))
test('time and numbers',()=>assert.deepEqual(topics('10:30 Review\n2027 planning\n1.5 hours'),['10:30 Review','2027 planning','1.5 hours']))
