import {fallback,cleanTurn} from '../web/local.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
for(const [turn,want] of [
 ['I will send the wire frames by Friday.', ['Task','Send the wire frames by Friday']],
 ['Can we also discuss the mobile app?', ['Tangent','Mobile app']],
 ['Let’s move on to budget.', ['Move','Budget']],
 ['We will send it if approved.', []], ['I will send the link?',[]], ['I might send the link.',[]],
 ['I will not send the link.',[]], ['We’ll review it tomorrow.', ['Task','Review it tomorrow']]
])test(turn,()=>assert.deepEqual(fallback({turn,agenda:['Budget']}),want))

for(const [turn,want] of [
 ['Great, I’ll send the updated estimate by Friday.', ['Task','Send the updated estimate by Friday']],
 ['Good to know. Let’s move on to the launch plan.', ['Move','Launch plan']],
 ['Let’s talk about a launch plan.', ['Move','Launch plan']],
 ['Okay, let’s move on to budget now.', ['Move','Budget']],
 ['I’ll send the deck. Thanks so much.', ['Task','Send the deck']],
 ['Great, maybe I’ll send it.', []], ['Sure, will you send the deck?', []],
 ['Let’s talk about the weather.', ['Tangent','Weather']]
])test('spoken: '+turn,()=>assert.deepEqual(fallback({turn,agenda:['Budget','Launch plan']}),want))
for(const junk of ['.',' . ','…','?!',''])test('Punctuation alone is not a turn: “'+junk+'”',()=>assert.equal(cleanTurn(junk),''))
test('A leading stop before a figure is trimmed',()=>assert.equal(cleanTurn('. $150 an hour works.'),'$150 an hour works.'))
for(const prefix of ['. ','... ','… ', ' ? '])test('After a pause: '+prefix,()=>assert.deepEqual(fallback({turn:cleanTurn(prefix+'Can we also discuss the mobile app?'),agenda:['Budget']}),['Tangent','Mobile app']))
