// Fictional call. The recorded plan is for the exact question in c5.
export const call={"title": "Fieldnote discovery call", "them": "Dana", "themFull": "Dana Whitlow · Fieldnote", "replies": [{"match": "6 screens", "reply": "TITLE|Screen timeline\nNUM|Screens|6|screens\nNUM|Days per screen|2|days\nMATH|Total days|*|1|2|days"}]}
export const lines={answer:["You",["Thursday at ten."]],
 "intro": [
  "You",
  [
   "Hey Dana, good to meet you."
  ]
 ],
 "c1": [
  "Call",
  [
   "Hey, Alex. The app’s almost built. We just need help tying the design together."
  ]
 ],
 "y1": [
  "You",
  [
   "Okay, cool. And do you have a specific timeline that you're working against right now?"
  ]
 ],
 "c2": [
  "Call",
  [
   "We’d love to launch next month.",
   "How soon could we see the first designs?"
  ]
 ],
 "y2": [
  "You",
  [
   "I can deliver the first designs in two weeks."
  ]
 ],
 "c3": [
  "Call",
  [
   "Sorry, what was the timeline for the first screens?"
  ]
 ],
 "y3": [
  "You",
  [
   "Two weeks. We could start with the booking flow."
  ]
 ],
 "mail1": [
  "Call",
  [
   "Do you remember when the board meeting is?"
  ]
 ],
 "dev1": [
  "You",
  [
   "Are you looking for static designs from me that you'll then implement?"
  ]
 ],
 "dev2": [
  "Call",
  [
   "Oh no, I already have a development team."
  ]
 ],
 "c4": [
  "Call",
  [
   "Would you be open to staying on after we launch for a revenue share?"
  ]
 ],
 "y4": [
  "You",
  [
   "Yeah, definitely open to that.",
   "Let me just get my head into it."
  ]
 ],
 "c5": [
  "Call",
  [
   "Can you calculate how many days we need for 6 screens at 2 days per screen?"
  ]
 ],
 "y5": [
  "You",
  [
   "That's twelve days. If we leave out the profile, we're down to ten."
  ]
 ],
 "c6": [
  "Call",
  [
   "Let's do that. We'll save the profile for later."
  ]
 ],
 "y6": [
  "You",
  [
   "I'll write up a list of what's included and what isn't."
  ]
 ],
 "y7": [
  "You",
  [
   "I'll send you just an outline proposal for the work, and then we can go from there."
  ]
 ],
 "c7": [
  "Call",
  [
   "Amazing. Look forward to it."
  ]
 ]
}
export const scenes={
 call:[{action:'unfold'},'c1','y1',{wait:1400},{action:'unfold'},'c2','y2','c3','y3',{dismiss:true},'mail1',{wait:1500},'answer',{dismiss:true},'dev1','dev2','c4','y4','c5',{wait:7000},'y5','c6','y6','y7','c7',{wait:1250},{end:true}],
 fact:[{fast:['y2']},'c3'],mail:['mail1'],decide:['c4'],step:['y7'],tool:['c5'],
 next:[{fast:['y7']},{wait:400},{end:true}]}
export const about={
 fact:['Timeline check','Tap the date to see your exact words.'],
 mail:['Mail','Tap the answer to check the sender and date.'],
 decide:['Decision','Choose an answer. In a call, you can also say it aloud.'],
 step:['Promise caught','Snowball adds the proposal to your next steps. Tap Undo if you change your mind.'],
 tool:['Screen estimate','Move the slider to five screens. What happens to the delivery time?'],
 next:['After the call','Open the outline or choose Why to see the sentence that prompted it.']}
