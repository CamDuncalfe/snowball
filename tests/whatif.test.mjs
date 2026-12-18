import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compose,result} from '../web/compose.mjs'
import {build} from '../web/playbook.mjs'
import {amounts,budgetFact,headroom,fit,route,joined,equation,verdict} from '../web/whatif.mjs'
const ask='Could we add online ordering before launch? What would 40 extra hours at $150 an hour come to?'
const raw='TITLE|Online ordering cost\nNUM|Hours|40|hours\nNUM|Hourly rate|150|$\nMATH|Total|*|1|2|$'
test('money as the transcriber writes it',()=>{
 assert.deepEqual(amounts('We have $3,000 left, or 3000 dollars, or $3k, not 40 hours').map(x=>x.n),[3000,3000,3000])
 assert.deepEqual(amounts('$24,000.50 and 12 thousand dollars').map(x=>x.n),[24000.5,12000])
 assert.deepEqual(amounts('40 hours at 150'),[])
})
test('budget fact: latest plain statement, with its speaker and time',()=>{
 const turns=[{source:'Call',text:'Our budget is $24,000 for the site.',at:4},{source:'You',text:'Great.',at:8},
  {source:'Call',text:'We have $3,000 left in the budget this quarter.',at:14},{source:'Call',text:ask,at:30}]
 const f=budgetFact(turns,ask)
 assert.equal(f.amount,3000);assert.equal(f.left,true);assert.equal(f.source,'Call');assert.equal(f.at,14)
 assert.match(f.quote,/left in the budget/)
 assert.equal(budgetFact(turns.slice(0,2)).left,false)
})
test('budget fact ignores questions, hedges, the request itself and lines without a figure',()=>{
 assert.equal(budgetFact([{source:'Call',text:'Is the budget $5,000?'}]),null)
 assert.equal(budgetFact([{source:'Call',text:'Maybe the budget is $5,000.'}]),null)
 assert.equal(budgetFact([{source:'Call',text:'The budget is tight this year.'}]),null)
 assert.equal(budgetFact([{source:'Call',text:'Photos were $4,800 for two days.'}]),null)
 const own='Our cap is $900, so what would 4 hours at $150 cost'
 assert.equal(budgetFact([{source:'Call',text:own}],own),null)
})
test('budget fact takes the figure nearest the budget word',()=>{
 assert.equal(budgetFact([{source:'Call',text:'We spent $21,000 so the budget left is $3,000.'}]).amount,3000)
})
test('headroom: over, exact, fits, and bad input',()=>{
 assert.deepEqual(headroom(6000,3000),{state:'over',diff:3000,share:2})
 assert.deepEqual(headroom(3000,3000),{state:'exact',diff:0,share:1})
 assert.deepEqual(headroom(2400,3000),{state:'fits',diff:600,share:.8})
 assert.equal(headroom(100,0),null);assert.equal(headroom(NaN,10),null)
 assert.equal(headroom(0.1+0.2,0.3).state,'exact')
})
test('fit to the limit: whole units, never over, nothing when one unit is already too much',()=>{
 const plan=compose(raw,ask),sum=plan.parts[2]
 assert.equal(fit(sum,plan.fields,3000),'20')
 assert.equal(fit(sum,plan.fields,3100),'20')
 assert.equal(fit(sum,plan.fields,2999),'19')
 assert.equal(fit(sum,plan.fields,149),null)
 assert.equal(fit(sum,['40',''],3000),null)
 assert.equal(fit({kind:'MATH',op:'+',l:0,r:1},['40','150'],3000),null)
 const v=[fit(sum,plan.fields,3000),'150']
 assert.ok(result(sum,v)<=3000&&result(sum,[String(+v[0]+1),'150'])>3000)
})
test('stray rows from a small model do not sink a sound sum; unknown kinds still do',()=>{
 const core='NUM|Hours|40|hours\nNUM|Hourly rate|150|$\nMATH|Total|*|1|2|$'
 for(const raw of ['TITLE|Catering inquiry\n'+core+'\nGAP|Buffer|?|days','TITLE|Catering inquiry\n'+core+'\nSLOTS|Next week','TITLE|Catering inquiry\nTITLE|Catering cost\n'+core,'TITLE|Catering inquiry\nOPTION|Request|before launch\n\n'+core]){
  const plan=compose(raw,ask)
  assert.deepEqual(plan.parts.map(p=>p.kind),['NUM','NUM','MATH'],raw)
  assert.equal(result(plan.parts[2],plan.fields),6000)
 }
 assert.equal(compose('TITLE|Catering inquiry\n'+core+'\nSEND|mail',ask),undefined)
 assert.equal(compose('TITLE|Catering inquiry\n'+core+'\nRUN|rm',ask),undefined)
 assert.equal(compose('TITLE|Catering inquiry\nOPTION|Catering|before launch\nMATH|Total|*|1|2|$',ask),undefined)
 assert.equal(compose('TITLE|Only\nGAP|Buffer|?|days',ask),undefined)
})
test('a sum listed above its inputs still resolves; an unsupported option is left out',()=>{
 const messy='TITLE|Online ordering feasibility\nMATH|Cost|*|1|2|$\nNUM|Hours|40|hours\nNUM|Hourly rate|150|$\nOPTION|Online ordering|next year'
 const plan=compose(messy,ask)
 assert.deepEqual(plan.parts.map(p=>p.kind),['NUM','NUM','MATH'])
 assert.equal(plan.choices.length,0)
 assert.equal(result(plan.parts[2],plan.fields),6000)
 assert.equal(compose('TITLE|Quotes\nOPTION|Lee|$28','Quote from Lee at $28'),undefined)
 assert.equal(compose('TITLE|Sum\nMATH|Total|*|1|3|$\nNUM|Hours|40|hours\nNUM|Rate|150|$',ask),undefined)
})
const agenda=()=>build('Launch plan\n- Confirm the launch date\n[ ] Launch date\nBudget\n[ ] Budget left\nNext steps')
test('a money result goes to the budget section, even when the request names the current one',()=>{
 const items=agenda()
 assert.equal(route(items,ask,0,true),1)
 assert.equal(route(items,ask,1,true),1)
 items[1].done=true
 assert.equal(route(items,ask,0,true),1)
 assert.equal(route(items,ask,0),0)
 assert.equal(route(build('Launch plan\nNext steps'),ask,1,true),0)
})
test('a result about the current section stays there, and so does anything with no better home',()=>{
 const items=agenda()
 assert.equal(route(items,'Can we launch on 2027-01-11 before the conference on 2027-01-19? Launch buffer',0),0)
 assert.equal(route(items,'Compare Kai and Jae',2),2)
 assert.equal(route([],'anything',-1),-1)
})
test('two close segments from one speaker are read together',()=>{
 const prev={who:'Call',text:'What would it cost to add online ordering?',time:1000}
 assert.equal(joined(prev,'Call','Maybe 40 more hours at $150 an hour.',5000),'What would it cost to add online ordering? Maybe 40 more hours at $150 an hour.')
 assert.equal(joined(prev,'You','Maybe 40 more hours.',5000),'Maybe 40 more hours.')
 assert.equal(joined(prev,'Call','Maybe 40 more hours.',20000,''),'Maybe 40 more hours.')
 assert.equal(joined(null,'Call','Hello there.',0),'Hello there.')
 const figures={who:'Call',text:'What would it cost if we added another 40 hours at $150 an hour?',time:1000}
 const next='Can we launch on 2027-01-11 before the conference on 2027-01-19?'
 assert.equal(joined(figures,'Call',next,3000,figures.text),next)
 assert.equal(joined({who:'Call',text:'Let’s find a time next week.',time:1000},'Call','Can we compare the designs?',3000,'Let’s find a time next week.'),'Can we compare the designs?')
 assert.equal(joined({who:'Call',text:'We have 3 landing pages left.',time:1000},'Call','How much at $800 each?',3000,''),'We have 3 landing pages left. How much at $800 each?')
 assert.ok(compose(raw,joined(prev,'Call','Maybe 40 more hours at $150 an hour.',5000)).fields.every(Boolean))
})
test('recap line: the sum as worked and how it sits against the limit',()=>{
 const plan=compose(raw,ask),left={amount:3000,left:true},whole={amount:24000,left:false}
 assert.equal(equation(plan,plan.fields).text,'40 hours × $150 = $6,000')
 assert.equal(equation(plan,['20','150']).total,3000)
 assert.equal(equation(plan,['','150']),null)
 const flipped=compose(raw.replace('*|1|2','*|2|1'),ask)
 assert.equal(equation(flipped,['32','150']).text,'32 hours × $150 = $4,800')
 const split=compose('TITLE|Milestone invoice\nNUM|Total amount|8400|$\nNUM|Milestones|4|milestones\nMATH|Per milestone|/|1|2|$','If we split $8400 evenly across 4 milestones')
 assert.equal(equation(split,split.fields).text,'$8,400 ÷ 4 milestones = $2,100')
 assert.equal(verdict(6000,left),'$3,000 over the $3,000 left in the budget')
 assert.equal(verdict(3000,left),'uses the $3,000 left in the budget')
 assert.equal(verdict(2400,left),'within the $3,000 left in the budget, $600 to spare')
 assert.equal(verdict(6000,whole),'25% of the $24,000 budget')
 assert.equal(verdict(6000,null),'')
 const two=compose('TITLE|Seats\nNUM|Small|25|seats\nNUM|Rate A|10|$\nNUM|Large|40|seats\nNUM|Rate B|8|$\nMATH|Plan A|*|1|2|$\nMATH|Plan B|*|3|4|$','25 seats at $10 or 40 at $8')
 assert.equal(equation(two,two.fields),null)
})
import {quantityIndex} from '../web/whatif.mjs'
test('a rate-first quote fits the quantity, not the price',()=>{
 const plan=compose('TITLE|Cost\nNUM|Rate|150|$\nNUM|Hours|40|hours\nMATH|Cost|*|1|2|$',ask)
 const i=quantityIndex(plan)
 assert.equal(i,1)
 assert.equal(fit(plan.parts[2],plan.fields,3000,i),'20')
 assert.equal(quantityIndex({parts:[{kind:'NUM',i:0,unit:'$'},{kind:'NUM',i:1,unit:'$'}]}),-1)
})
