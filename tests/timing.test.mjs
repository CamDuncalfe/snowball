import test from 'node:test'
import assert from 'node:assert/strict'
import {topicTime} from '../web/timing.mjs'
const topics=()=>['Intro','Scope','Launch'].map(title=>({title}))
test('divide remaining time and carry an early finish forward',()=>{
 const a=topics(),t=topicTime(a,1800000,null,0)
 assert.equal(t.left,600)
 a[0].done=true
 const b=topicTime(a,1800000,t,300000)
 assert.equal(b.left,750)
 assert.equal(b.fill,0)
})
test('warning, overtime and next topic never silently complete work',()=>{
 const a=topics(),t=topicTime(a,1800000,null,0)
 assert.equal(topicTime(a,1800000,t,540000).wrap,true)
 const late=topicTime(a,1800000,t,650000)
 assert.equal(late.fill,1);assert.equal(late.left,-50);assert.equal(late.item,a[0])
 a[0].done=true;assert.equal(topicTime(a,1800000,late,650000).left,575)
})
test('renaming keeps progress; inserting a topic redistributes; empty has no clock',()=>{
 const a=topics(),t=topicTime(a,1800000,null,0)
 a[0].title='Opening';assert.equal(topicTime(a,1800000,t,300000).fill,.5)
 a.push({title:'Q&A'});assert.equal(topicTime(a,1800000,t,300000).left,150)
 assert.equal(topicTime([],0,null,0),null)
 assert.equal(topicTime(a,0,null,1000).fill,1)
})
test('section minutes reserve time and still fit the meeting',()=>{
 const a=topics();a[0].minutes=5
 const t=topicTime(a,1800000,null,0)
 assert.equal(t.left,300)
 a[1].minutes=15;a[2].minutes=10
 assert.equal(topicTime(a,900000,null,0).left,150)
 assert.equal(topicTime(a,0,null,0).left,0)
})
