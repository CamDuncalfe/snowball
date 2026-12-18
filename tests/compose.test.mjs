import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compose,result} from '../web/compose.mjs'
const source='25 seats at $10 or 40 at $8'
const plan='TITLE|Compare seats\nNUM|Small|25|seats\nNUM|Rate A|10|$\nNUM|Large|40|seats\nNUM|Rate B|8|$\nMATH|Plan A|*|1|2|$\nMATH|Plan B|*|3|4|$'
test('two distinct formulas in one plan; editable and source grounded',()=>{
 const {parts,fields}=compose(plan,source)
 assert.deepEqual(parts.slice(4).map(p=>result(p,fields)),[250,320])
 fields[1]='12'
 assert.equal(result(parts[4],fields),300)
})
test('a missing or invented price stays empty',()=>{
 const {parts,fields}=compose(plan,'25 seats or 40 seats')
 assert.deepEqual(fields,['25','','40',''])
 assert.equal(result(parts[4],fields),undefined)
})
test('no arbitrary actions, operators, references, markup or oversized plans',()=>{
 for(const raw of [plan+'\nSEND|mail',plan.replace('*','eval'),plan.replace('1|2','1|8'),plan.replace('Rate A','<b>'),plan.repeat(35),'TITLE|Email\nURL|https://evil.invalid'])assert.equal(compose(raw,source),undefined)
})
test('empty and zero divisors do not produce a quote',()=>{
 const p={kind:'MATH',op:'/',l:0,r:1}
 for(const x of ['','0','1e400','-5'])assert.equal(result(p,['100',x]),undefined)
 assert.equal(result(p,['8400','4']),2100)
})
test('date gap ignores any invented output and accounts for leap day',()=>{
 const c=compose('TITLE|Launch\nDATE|Go live|2028-02-28\nDATE|Show|2028-03-01\nGAP|Buffer|8|days','2028-02-28 before 2028-03-01')
 assert.equal(result(c.parts[2],c.dates),2)
 assert.equal(result(c.parts[2],c.dates.reverse()),-2)
})
test('unsupported vendor and price omitted; explicit options allowed',()=>{
 const raw='TITLE|Quotes\nOPTION|Lee|$28\nOPTION|Sam|$30'
 assert.equal(compose(raw,'Quote from Lee'),undefined)
 assert.equal(compose(raw,'Sam $30 or Lee $28').choices.length,2)
})
test('screen and slot controls must match speech',()=>{
 assert.equal(compose('SCREENS','thanks'),undefined)
 assert.equal(compose('SLOTS','hello'),undefined)
 assert.equal(compose('SCREENS','previous design').parts.length,1)
 assert.equal(compose('SLOTS','find a time').parts.length,1)
})
