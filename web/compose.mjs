// A model proposes data, never executable markup, expressions or native actions.
const label = t => !!t && t.length<=42 && !/[<>\x00-\x1f]|https?:|www\./i.test(t)
const iso = t=>/^20\d\d-\d\d-\d\d$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().startsWith(t)
const words = t=>t.toLowerCase().match(/[\p{L}\d]+/gu)||[]
export function compose(raw,turn){
  if(typeof raw!=='string'||raw.length>1250||typeof turn!=='string')return
  if(['SCREENS','SLOTS'].includes(raw.trim()))raw=(raw.trim()==='SCREENS'?'TITLE|Design comparison':'TITLE|Meeting time')+'\n'+raw.trim()
  let rows=raw.trim().split('\n').map(line=>line.split('|').map(x=>x.trim()))
  const [head,title,...rest]=rows.shift()
  if(head!=='TITLE'||!label(title)||rest.length||!rows.length||rows.length>9)return
  const facts=new Set(words(turn)), numbers=(turn.replace(/,(?=\d{3}\b)/g,'').match(/-?\d+(?:\.\d+)?/g)||[]).map(Number)
  // A small model pads a sound answer with blank lines or a second title. Those carry nothing.
  rows=rows.filter(r=>r.join('')!==''&&r[0]!=='TITLE')
  // Inputs first, so a sum listed above its inputs still resolves.
  rows=[...rows.filter(r=>r[0]==='NUM'),...rows.filter(r=>r[0]!=='NUM')]
  const fields=[],units=[],parts=[],dates=[],choices=[]
  for(const [kind,name,value,a,b,c,...extra] of rows){
    if(extra.length)return
    if(kind==='SCREENS'||kind==='SLOTS'){
      if(parts.some(p=>p.kind===kind))continue
      // A control the speech did not ask for is left out. Known kinds only: anything else still fails below.
      if(kind==='SCREENS'&&!/design|screen|version|previous|earlier|slide|mockup/i.test(turn))continue
      if(kind==='SLOTS'&&!/meet|time|slot|schedul|book|free|available/i.test(turn))continue
      parts.push({kind});continue
    }
    if(!label(name))return
    switch(kind){
    case 'NUM':{
      if(fields.length>=4||b!=null||!label(a)||a.length>15)return
      const n=Number(value)
      const v=/^\d{1,8}(\.\d{1,4})?$/.test(value)&&numbers.includes(n)?value:''
      parts.push({kind,name,i:fields.length,unit:a})
      fields.push(v);units.push(a);break
    }
    case 'MATH':{
      if(!['*','/','+','-'].includes(value)||!c||!label(c)||c.length>15||!/^([1-4])$/.test(a)||!/^([1-4])$/.test(b)||a===b||+a>fields.length||+b>fields.length)return
      parts.push({kind,name,op:value,l:+a-1,r:+b-1,unit:c});break
    }
    case 'OPTION':{
      const detail=[value,a,b,c].filter(Boolean).join(' · ')
      if(/[<>]/.test(detail))return
      // An option the speech does not support is left out. It never sinks a sound calculation.
      if(choices.length>=4||detail.length>85||!words(name).length||!words(name+' '+detail).every(x=>facts.has(x)))continue
      choices.push({name,detail});if(choices.length===1)parts.push({kind});break
    }
    case 'DATE':
      if(dates.length>=4)return
      parts.push({kind,name,i:dates.length});dates.push(iso(value)&&turn.includes(value)?value:'');break
    case 'GAP':
      if(dates.length<2)continue
      parts.push({kind,name,l:0,r:dates.length-1});break
    default:return
    }
  }
  if(choices.length===1){choices.length=0;parts.splice(parts.findIndex(p=>p.kind==='OPTION'),1)}
  if(!parts.length||fields.length&&!parts.some(x=>x.kind==='MATH')||dates.length===1&&parts.length===1)return
  return {title,fields,dates,parts,choices}
}
export function result(p,values){
  if(p.kind==='GAP'){
    if(!iso(values[p.l])||!iso(values[p.r]))return
    return (Date.parse(values[p.r])-Date.parse(values[p.l]))/86400000
  }
  const [a,b]=[values[p.l],values[p.r]]
  if(![a,b].every(x=>/^\d{1,8}(\.\d{1,4})?$/.test(x)))return
  const n=({'*':()=>a*b,'/':()=>a/b,'+':()=>+a + +b,'-':()=>a-b})[p.op]()
  if(Number.isFinite(n)&&Math.abs(n)<1e12)return n
}
