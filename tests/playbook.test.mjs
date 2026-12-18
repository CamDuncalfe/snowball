import test from 'node:test'
import assert from 'node:assert/strict'
import {parse,build,format,cover,progress,log,sections,defaults,latest,count} from '../web/playbook.mjs'
import {recap} from '../web/agenda.mjs'
const turn=(source,text,at=0)=>({source,text,at})
test('a playbook is plain text and a pasted agenda is a playbook without prompts',()=>{
 const p=parse('Intros · 5 min\n- I am Sam\n@ latest from them\nBudget and scope\n[ ] Budget\n[x] Scope\n\n1. Next steps')
 assert.deepEqual(p.map(s=>s.title),['Intros','Budget and scope','Next steps'])
 assert.equal(p[0].minutes,5);assert.deepEqual(p[0].prompts,['I am Sam']);assert.deepEqual(p[0].lookups,['latest from them'])
 assert.deepEqual(p[1].checks,['Budget','Scope'])
 assert.deepEqual(parse('Homepage\nTimeline').map(s=>s.prompts.length+s.checks.length),[0,0])
 assert.equal(parse('- orphan line')[0].title,'Agenda')
})
test('every default parses, and editing round-trips',()=>{
 for(const d of defaults){const items=build(d.text);assert.ok(items.length>=4);assert.deepEqual(parse(format(items)),parse(d.text))}
})
test('prompts tick only on my own words in the current section',()=>{
 const items=build('Intros\n- I am Sam, I am at Fieldnote\n- A relevant point from my experience\nGoals\n- What is prompting this now?')
 assert.equal(cover(items,turn('Call','Sam at Fieldnote, nice to meet you'),0).length,0)
 const got=cover(items,turn('You','Hi Dana, I am Sam, design lead at Fieldnote.',4),0)
 assert.equal(got.length,1);assert.equal(items[0].prompts[0].ev.quote,'Hi Dana, I am Sam, design lead at Fieldnote.')
 assert.equal(items[0].prompts[1].done,false)
 assert.equal(cover(items,turn('You','So what is prompting the redesign now?'),0).length,0)
 assert.equal(cover(items,turn('You','So what is prompting the redesign now?'),1).length,1)
})
test('a checklist item needs an answer, in any section and any order',()=>{
 const items=build('Intros\nMoney\n[ ] Budget\n[ ] Timeline\n[ ] Decision maker')
 assert.equal(cover(items,turn('You','What budget do you have in mind?'),0).length,0)
 assert.equal(items[1].checks[0].done,false)
 const a=cover(items,turn('Call','Around forty thousand.',61),0)
 assert.deepEqual(a.map(x=>x.entry.text),['Budget']);assert.equal(items[1].checks[0].ev.source,'Call')
 const b=cover(items,turn('Call','We need to launch before the cafés open in April.'),0)
 assert.deepEqual(b.map(x=>x.entry.text),['Timeline'])
 assert.equal(cover(items,turn('Call','Who signs off on your side?'),0).length,0)
 cover(items,turn('You','Sure.'),0);cover(items,turn('You','One second.'),0);cover(items,turn('You','Sorry.'),0)
 assert.equal(cover(items,turn('You','I will send the proposal by Friday.'),0).length,0)
 assert.equal(cover(items,turn('Call','It was sunny today.'),0).length,0)
 assert.deepEqual(progress(items[1]),{done:2,total:3,checks:3,checked:2})
 assert.equal(cover(items,turn('Call','Dana approves it with the board.'),0)[0].entry.text,'Decision maker')
})
test('small talk and a bare keyword question cover nothing',()=>{
 const items=build('Money\n[ ] Budget\n[ ] Scope')
 for(const t of ['How are you?','Is the budget fixed?','Budget?','Great, thanks.'])assert.equal(cover(items,turn('Call',t),0).length,0)
})
test('section log feeds the recap and plain agendas read as before',()=>{
 const items=build('Intros\nMoney\n[ ] Budget\n[ ] Scope')
 assert.equal(log(items[1],'notes','Budget: “Around forty thousand.”',{from:'Call 1:01',n:1}),true)
 assert.equal(log(items[1],'notes','budget: “around forty thousand.”'),false)
 log(items[1],'decisions','Launch on Thursday',{n:2});log(items[0],'tasks','Send the proposal by Friday',{n:3})
 items[1].checks[0].done=true
 assert.equal(count(items[1]),2);assert.equal(latest(items[1]).kind,'Decision')
 const state={title:'Call',items,tasks:['Send the proposal by Friday'],decisions:['Launch on Thursday'],parked:[]}
 assert.equal(recap(state),'Call\n\nDecisions\n• Launch on Thursday (Money)\n\nNext steps\n• Send the proposal by Friday (Intros)\n\nStill open\n• Intros\n• Money\n\nNotes by section\n\nMoney\n• Budget: “Around forty thousand.” (Call 1:01)\n• Not covered: Scope')
 assert.ok(!recap(state,false).includes('Notes by section'))
 assert.equal(sections(build('Money\n[ ] Budget')),'')
 assert.equal(sections([{title:'A',done:true}]),'')
})
test('promises and deferrals are not answers, even with matching words',()=>{
 const items=build('Money\n[ ] Budget')
 for(const t of ["I'll send you the budget tomorrow.",'We will check the budget later.','What is the budget?'])assert.equal(cover(items,turn('You',t),0).length,0)
 assert.equal(cover(items,turn('Call',"We don’t know the budget yet."),0).length,0)
 assert.equal(cover(items,turn('Call','Our budget is $4000.'),0).length,1)
})
test('a timeline reply cannot become budget evidence',()=>{
 const items=build('Details\n[ ] Budget\n[ ] Timeline')
 cover(items,turn('You','What is your budget?'),0)
 const hit=cover(items,turn('Call','We have to launch in April.'),0)
 assert.deepEqual(hit.map(c=>c.entry.text),['Timeline'])
 assert.equal(cover(items,turn('Call','The team discussed budget yesterday.'),0).length,0)
 assert.equal(cover(items,turn('Call','We have a budget of $13,500.'),0).length,1)
})
test('launch day alone is not a date, but a weekday is',()=>{
 const items=build('Launch plan\n[ ] Launch date')
 assert.equal(cover(items,turn('You','That covers pickup orders for launch day, and it fits.'),0).length,0)
 assert.equal(cover(items,turn('Call','Launch day is next Friday.'),0).length,1)
})
