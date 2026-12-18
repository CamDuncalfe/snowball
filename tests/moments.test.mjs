import test from 'node:test'
import assert from 'node:assert/strict'
import {promises,theirs,requested,money,recall,offer,settle,closing,personal,fresh,hear,nextStep,plan,draft,tidy} from '../web/moments.mjs'
// Every line here is invented. The shapes come from how real discovery calls are spoken: fillers,
// promises made twice, questions that arrive in two pieces.
const say=(state,turns,source,text,items=[])=>{const t={source,text,at:turns.length*6};turns.push(t);return hear(state,turns,t,items)}

test('a promise survives the way people talk',()=>{
 assert.equal(promises("Um, I'll send you just an outline proposal.")[0].label,'Send the outline proposal')
 assert.equal(promises("Okay, great. I think what I'll do is follow up with an email and just get you set up.")[0].kind,'email')
 assert.equal(promises("And I will... invite you into our Slack if that works.")[0].label,'Invite them to Slack')
 assert.equal(promises("Cool, I'll send you an invite like now.",'we can use slack as the base')[0].label,'Invite them to Slack')
 assert.equal(promises("I'll send the wireframes by Friday.")[0].label,'Send the wireframes by Friday')
 assert.deepEqual(promises("So I'll pull you in and then we'll set up a proper kickoff.").map(p=>p.kind),['invite','kickoff'])
 assert.deepEqual(promises("We'll send you a payment link and then we'll get the kickoff on the calendar.").map(p=>p.kind),['contract','kickoff'])
 assert.equal(promises("I'll put like a general... I'll put a general bullet list out for you of what we would expect to complete within a month.").length,1)
})
test('habits, hypotheticals and questions are not promises',()=>{
 for(const t of ["What I normally do is, when I go through it the first time, I'll record my voice.","If you want, we'll put up different landing pages.","I'll just show you one that is really visual.","Sometimes I'll even send a prototype.","Should I send you a proposal?","We'll have to design the website first.","I'll build it so it is ready to work with."])
  assert.deepEqual(promises(t),[],t)
})
test('what the other side will send is kept apart',()=>{
 assert.equal(theirs("I can send you some of our materials too.").kind,'files')
 assert.equal(theirs("Do you want me to just invite this email to the dev store?").kind,'invite')
 assert.equal(theirs("I can see why that works."),null)
 assert.equal(requested('Perfect, send them over.').kind,'files');assert.equal(requested("So I'll send that proposal over tomorrow."),null)
})
test('figures as spoken',()=>{
 assert.deepEqual(money('our base retainer is six thousand a month'),[6000])
 assert.deepEqual(money('a new site done for nine grand'),[9000])
 assert.deepEqual(money('So our base retainer is 6,000.'),[6000])
 assert.deepEqual(money('we charge $4,500 for that'),[4500])
 assert.deepEqual(money('back in 2024 we had 12 clients and five thousand users'),[])
})
test('their question is answered from my own earlier words, or not at all',()=>{
 const turns=[{source:'You',text:'The way we typically work is a monthly retainer. Our base retainer is nine thousand. Does that sit okay?',at:300},{source:'Call',text:'Yeah.',at:310}]
 const q={source:'Call',text:'Do you think we can get a live site done for nine grand?',at:900};turns.push(q)
 const f=recall(turns,q)
 assert.equal(f.head,'Matches your figure');assert.equal(f.figure,'$9,000 a month');assert.match(f.quote,/base retainer/)
 const plain={source:'Call',text:'So that would be five thousand for the month?',at:940};turns.push(plain)
 assert.equal(recall(turns,plain).head,'You said $9,000')
 const heard={source:'Call',text:'Okay, so that would be 5000 for that month?',at:945};turns.push(heard)
 assert.equal(recall(turns,heard).head,'You said $9,000')
 const flat={source:'Call',text:'Okay, so that would be 7000 for the month.',at:945}
 assert.equal(recall([...turns,flat],flat).head,'You said $9,000')
 const right={source:'Call',text:'Okay, so that would be 9000 for the month.',at:945}
 assert.equal(recall([...turns,right],right),null)
 const aside={source:'Call',text:'We spent 7000 on the last agency.',at:945}
 assert.equal(recall([...turns,aside],aside),null)
 const users={source:'Call',text:'Could it handle 5000 users in that month?',at:946}
 assert.equal(recall([...turns,users],users),null)
 const other={source:'Call',text:'Could we do it for four grand?',at:950};turns.push(other)
 assert.equal(recall(turns,other).head,'You said $9,000')
 // No earlier figure of mine: silence. Their own budget is not a fact to hand back to me.
 const cold=[{source:'Call',text:'We have about five grand for this.',at:5},{source:'Call',text:'How much would a site like that cost?',at:9}]
 assert.equal(recall(cold,cold[1]),null)
 // My recap of their number is not my figure.
 const recap=[{source:'You',text:'I know you got a quote for around two grand.',at:5},{source:'Call',text:'Could we do it for two grand?',at:9}]
 assert.equal(recall(recap,recap[1]),null)
})
test('a timing question prefers the sentence that named the same unit',()=>{
 const turns=[{source:'You',text:'I would stick it to about a month timeline for the project.',at:100},{source:'You',text:'So we could spend a couple weeks on flows and then a couple weeks on design.',at:110},{source:'Call',text:'Could we have the main screens done in that month?',at:200}]
 assert.equal(recall(turns,turns[2]).head,'You said a month')
 const chat=[{source:'You',text:"I'll be living down there for the next ten weeks.",at:5},{source:'Call',text:'When are you going down there?',at:9}]
 assert.equal(recall(chat,chat[1]),null)
})
test('an offer becomes a short heading and my spoken answer settles it',()=>{
 const o=offer({source:'Call',text:'Would you be interested in continuing on the project as, like, an equity owner?'})
 assert.equal(o.head,'Equity or rev share?');assert.deepEqual(o.options.map(x=>x.text),['Open to it','Later'])
 assert.equal(offer({source:'Call',text:'Would you be interested in seeing the app?'}),null)
 assert.equal(offer({source:'You',text:'Would you be open to a retainer?'}),null)
 assert.equal(settle("Hey, that could be cool. I'm definitely open to it."),'yes')
 assert.equal(settle("Let's come back to that after the first month."),'later')
 assert.equal(settle('So the next thing is the timeline.'),null)
})
test('one call: quiet, deduplicated, and the last promise leads',()=>{
 const st=fresh(),turns=[],shown=[]
 const run=(who,text)=>{const r=say(st,turns,who,text);if(r.moment)shown.push(r.moment.kind+':'+r.moment.head);return r}
 run('Call','We have the app mostly built, we just need help tying the design together.')
 run('You','Okay, cool. So what would be the most pressing thing?')
 run('Call','The onboarding flow, I would say.')
 run('You','Do you have a specific timeline you are working against?')
 run('Call','Sooner is better, but there is no hard date.')
 run('You','I would normally charge eight thousand for a month of this kind of work.')
 assert.deepEqual(shown,[])
 run('Call','Would you be open to staying on with some equity after that?')
 assert.equal(st.open.head,'Equity or rev share?')
 const r=run('You',"Yeah, I'm definitely open to it.")
 assert.equal(r.resolved.result,'Open to it');assert.equal(st.open,null)
 run('You',"We'll scope it to a fixed timeline, and I'll list out what will and will not be done.")
 run('Call','My brother is visiting that week, so we are travelling.')
 run('You','Oh, I hope it goes well.')
 run('Call','When are you heading out?')
 run('You',"Yeah, okay, nice to meet you. Um, I'll send you just an outline proposal.")
 run('You',"So yeah, I'll send the proposal over and we can go from there.")
 assert.deepEqual(shown,['decide:Equity or rev share?','step:Send the scope list','step:Send the outline proposal'])
 assert.equal(st.steps.find(s=>s.kind==='proposal').again,1)
 const p=plan({title:'Discovery call with Northwind',steps:st.steps,waiting:st.waiting,decisions:['Equity or rev share: open to it'],turns})
 assert.equal(p.primary.head,'Send the outline proposal');assert.deepEqual(p.also,['Send the scope list']);assert.equal(p.price,'$8,000 a month');assert.equal(p.who,'Northwind')
 assert.match(p.why[0].text,/proposal/);assert.match(p.why[1].text,/once more/)
 assert.match(draft(p,{decisions:['Equity or rev share: open to it']}),/Outline proposal · Northwind\n\nPrice: \$8,000 a month/)
})
test('the last promise before goodbye wins over an earlier one',()=>{
 const st=fresh(),turns=[]
 for(const [who,text] of [['You',"I think what I'll do is follow up with an email."],['You','And I will invite you into our Slack if that works.'],['Call','Whatever is easiest, you can email me.'],['You',"I'll put a general bullet list out for you of what we would expect to complete within a month."],['You',"We'll send you a payment link and then we'll get the kickoff on the calendar."],['Call','I can send you our videos and materials.'],['You',"Cool, I'll send you an invite like now and we'll pick it up in there."]])say(st,turns,who,text)
 assert.deepEqual(st.steps.map(s=>s.kind),['email','invite','list','contract','kickoff'])
 const p=plan({title:'Quick meeting',steps:st.steps,waiting:st.waiting,turns})
 assert.equal(p.primary.head,'Invite them to Slack');assert.deepEqual(p.primary.actions.map(a=>a[1]),['Open Slack','Copy a welcome note'])
 assert.equal(p.also.length,4);assert.deepEqual(p.waiting,['Files and materials from them'])
 assert.match(draft(p),/The invite is on its way/)
 assert.equal(nextStep([],0),null);assert.equal(plan({turns:[]}).primary,null)
})
test('the wrap-up cue names what the agenda still has open, once',()=>{
 const st=fresh(),turns=[],items=[{title:'Budget, timeline, scope',checks:[{text:'Budget',done:true},{text:'Decision maker',done:false}]}]
 const a=say(st,turns,'You','Okay, great. Is there anything else you would need to share?',items)
 assert.equal(a.moment.head,'Not covered: decision maker')
 assert.equal(say(st,turns,'You','I think that is everything. Anything else you need?',items).moment,null)
 assert.ok(closing('Nice to meet you, thanks for the time.'));assert.ok(!closing('What else is on the page?'))
 assert.ok(personal('We booked a hotel for the weekend.'));assert.ok(!personal("I'll send the proposal tomorrow."))
 assert.equal(tidy('Um, we, we kind of, you know, just need it'),'we need it')
})
