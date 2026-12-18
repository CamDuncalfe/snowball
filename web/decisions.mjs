// Fast path for explicit alternatives. Keep options verbatim and never infer the winner.
const cap = text => text[0].toUpperCase()+text.slice(1)
export const normalize = t=>t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function quickDecision(text) {
  const t=text.trim().replace(/^(?:so|okay|ok|well|then)[,\s]+/i,'').replace(/[.!?]+$/,'').trim()
  if (!t||t.length>112||/[?!;]/.test(t)) return
  const agreed=t.match(/^(?:we(?:'ve|’ve| have)? (?:agreed|decided) to|let['’]s|we['’]ll(?= go with ))\s+(.+)$/i)
  // "Let's move on to budget" or "let's do that" steers the call. It records nothing.
  if(agreed&&/^let/i.test(t)&&/^(?:move (?:on )?to|talk about|discuss|go (?:back )?to|get (?:started|into|to|back)|start|begin|look at|take a|come back|circle back|skip|wrap|see|do (?:that|it|this|so)|go (?:for|with) (?:that|it|this)|try (?:that|it|this))\b/i.test(agreed[1]))return
  if(agreed&&!text.trim().endsWith('?')&&!/\b(?:or|maybe|unless|if|might|probably)\b/i.test(t))
    return {kind:'Decision',label:cap(agreed[1])}
  const question=t.match(/^(?:should we|shall we|do we|can we|would you rather|do you (?:want|prefer)|which do you prefer[:,]?)\s+(.+)$/i)
  if(!question)return
  const parts=question[1].split(/\s+or\s+/i)
  if(parts.length!==2||/\b(?:not|don't|don’t|whether|if|maybe|either)\b/i.test(t))return
  const [left,right]=parts.map(x=>x.replace(/[, ]+$/,'').trim())
  const m=left.match(/^((?:go (?:with|for)|move (?:it )?to|use|pick|choose|take|select|start|meet|launch|ship|release|publish|schedule|send|book|try|show|keep|approve|build|hire|buy|order|do)(?: (?:it|this|the \w+))?(?: (?:on|at|for|in|by))?) (.+)$/i)
  let prefix=m?m[1]:'',a=m?m[2]:left,b=right
  if(/^do you (?:want|prefer)|^which do you prefer/i.test(t)){prefix='';a=left}
  if(/\b(?:on|at|for|in|by|with|to)$/i.test(prefix)){
    const word=prefix.split(' ').pop()
    if(b.toLowerCase().startsWith(word.toLowerCase()+' '))b=b.slice(word.length+1)
  }
  if(!a||!b||!normalize(a)||!normalize(b)||Math.max(a.length,b.length)>30||normalize(a)===normalize(b)||/^(?:not|something else|whatever|what)$/i.test(b)||/[,;]/.test(a+b))return
  if(/^(?:go with|choose|pick|use|launch|ship|start|meet|keep|send|move|build|hire|wait|delay|cancel|do|should we|shall we|can we)\b/i.test(b)){
    prefix='';a=left;b=right.replace(/^(?:should|shall|can) we /i,'')
  }
  if(!b||a.length>32||normalize(a)===normalize(b))return
  return {kind:'Choice',label:cap(t)+'?',options:[a,b].map(value=>({text:cap(value),result:cap(prefix?prefix+' '+value:value)}))}
}
