import test from 'node:test'
import assert from 'node:assert/strict'
import {quickDecision as detect} from '../web/decisions.mjs'
for(const [speech,expected] of [
 ['Should we launch on Tuesday or Thursday?', ['Launch on Tuesday','Launch on Thursday']],
 ['So, should we go with option A or option B?', ['Go with option A','Go with option B']],
 ['Do you prefer blue or green?', ['Blue','Green']],
 ['Should we meet at 2 or at 3?', ['Meet at 2','Meet at 3']],
 ['Should we launch today or wait until Friday?', ['Launch today','Wait until Friday']]
]) test(speech,()=>assert.deepEqual(detect(speech).options.map(o=>o.result),expected))
test('Explicit agreement still needs a tap',()=>assert.deepEqual(detect('We agreed to keep the current budget.'),{kind:'Decision',label:'Keep the current budget'}))
for(const speech of ['We never agreed to launch','We agreed to launch?','I might try Tuesday or Friday','Should we go or not?', 'Should we use red or red?', 'Should we use red or blue or green?','If we agreed to wait, then what?','Should we launch?'])
 test('No quick choice: '+speech,()=>assert.equal(detect(speech),undefined))
test('Go with preserves action',()=>assert.equal(detect('We’ll go with the green logo.').label,'Go with the green logo'))
test('An ordinary promise goes to the coach',()=>assert.equal(detect('We’ll send the deck Friday.'),undefined))
for(const speech of ['Let’s move on to the launch plan.','Let’s talk about budget','Let’s do that.','Let’s go with that','Let’s take a look','Let’s get started'])
 test('Steering the call is not a decision: '+speech,()=>assert.equal(detect(speech),undefined))
test('A real “let’s” agreement still offers a decision',()=>assert.deepEqual(detect('Let’s launch on Thursday.'),{kind:'Decision',label:'Launch on Thursday'}))
