// Anchor to the topic object: edits and ordinary renders must not restart its clock.
export function topicTime(items,end,prior,now=Date.now()){
  const open=items.filter(t=>!t.done)
  if(!open.length)return null
  const item=open[0]
  const start=prior?.item===item?prior.start:now
  // Reserve explicit minutes first. Share the rest, or scale an overbooked plan to fit.
  const available=Math.max(0,end-start)
  const assigned=open.reduce((n,t)=>n+(t.minutes||0)*60000,0)
  const free=open.filter(t=>!t.minutes).length
  const share=free&&available>assigned?(available-assigned)/free:available/open.length
  const weight=t=>t.minutes?t.minutes*60000:share
  const total=open.reduce((n,t)=>n+weight(t),0)
  const budget=total?available*weight(item)/total:0
  const left=Math.ceil((start+budget-now)/1000)
  return {item,start,left,budget,fill:budget?Math.max(0,Math.min(1,(now-start)/budget)):1,
    wrap:left<=Math.min(60,Math.ceil(budget/5000))}
}
