import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {parseEml,asks,search,scope,meetingDocs,newest,when} from '../web/retrieve.mjs'
const dir=new URL('../fixtures/mail/',import.meta.url)
const mail=readdirSync(dir).filter(f=>f.endsWith('.eml')).sort().map(f=>parseEml(readFileSync(new URL(f,dir),'utf8'),f))
test('reads headers, encodings and drops quotes and signatures',()=>{
 assert.equal(mail.length,5)
 assert.equal(mail[0].from,'Dana Okafor');assert.ok(!mail[0].text.includes('sample company'))
 assert.equal(mail[2].title,'Re: Call next week – Harbor & Pine')
 assert.match(mail[2].text,/reach me by January 10/);assert.ok(!mail[2].text.includes('hosting comparison'))
 assert.match(mail[3].text,/brand colours live in the shared drive/)
 assert.equal(when(mail[1].date),'Dec 9, 2026')
 assert.equal(parseEml('not mail'),null);assert.equal(parseEml(''),null)
})
test('only real lookups from the other side ask',()=>{
 assert.equal(asks('How are you?'),null);assert.equal(asks('Sounds good to me.'),null)
 assert.equal(asks('What did the photographer quote for the menu shoot?').lookup,true)
 assert.equal(asks('Do you like the new colours on the homepage?').lookup,false)
})
test('an answer is a verbatim passage with its source and date',()=>{
 const {docs,scoped}=scope(mail,{project:'Harbor & Pine discovery'})
 assert.equal(scoped,true);assert.equal(docs.length,4)
 const r=search('What did the photographer quote for the menu shoot?',docs)
 assert.equal(r.match.text,'The photographer\'s quote for the menu shoot came in at $4,800 for two days.')
 assert.deepEqual([r.match.title,r.match.from,when(r.match.date)],['Photo shoot quote','Priya Nair','Dec 9, 2026'])
 assert.deepEqual(r.counts,{mail:4,meetings:0})
 assert.match(search('When does your board meet?',docs).match.text,/^Our board meets on January 14/)
})
test('no match stays no match, including text that only sat in a quoted reply',()=>{
 const {docs}=scope(mail,{project:'Harbor & Pine discovery'})
 assert.equal(search('Did you ever get the hosting comparison from our IT contractor?',docs).match,null)
 assert.equal(search('What was the signage quote?',docs).match,null)
 assert.equal(search('What did the photographer quote?',[]).match,null)
})
test('named calls cannot fall back to other clients; generic calls use the chosen collection',()=>{
 assert.equal(scope(mail,{project:'Quick meeting'}).scoped,false)
 assert.equal(scope(mail,{project:'Acme intro'}).docs.length,0)
 const past=meetingDocs([{id:'a',title:'Harbor & Pine intro',start:Date.parse('2026-11-12'),summary:'From the call\n“We agreed the menu pages ship first, before the store locator.”',lines:[{text:'We agreed the menu pages ship first, before the store locator.'}]},{id:'b',live:true,title:'x',lines:[]}],'zz')
 assert.equal(past.length,1)
 assert.equal(scope(past,{project:'Acme call'}).docs.length,0)
 assert.equal(scope(past,{project:'Harbor & Pine discovery'}).docs.length,1)
 const r=search('Which pages did we agree would ship first?',past)
 assert.equal(r.match.text,'We agreed the menu pages ship first, before the store locator.')
 assert.equal(r.match.kind,'meeting');assert.equal(r.match.title,'Harbor & Pine intro')
})
test('newest gives context from the latest message in scope',()=>{
 const n=newest(scope(mail,{project:'Harbor & Pine discovery'}).docs)
 assert.match(n.text,/^We are opening two new cafés in spring/);assert.equal(n.from,'Dana Okafor')
 assert.equal(newest([]),null)
})
test('remember and recall questions can surface a sourced fact but not a generic opinion',()=>{
 for(const q of ['Do you remember when the board meeting is?', 'Do you recall when the board meeting is']){
   assert.equal(asks(q).lookup,true)
   const {docs}=scope(mail,{project:'Harbor & Pine discovery'})
   assert.match(search(q,docs).match.text,/Our board meets on January 14/)
   assert.equal(search(q,[]).match,null)
 }
 assert.equal(asks('Do you remember the new designs?').lookup,false)
})
