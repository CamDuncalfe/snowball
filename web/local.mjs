export function cleanTurn(text){
  // A pause can come back as a lone full stop. That is not a turn.
  if(!/[\p{L}\p{N}]/u.test(text))return ''
  return text.trim().replace(/^[.…,!?\s]+(?=[\p{L}\p{N}$])/u,'')
}
const plain=x=>x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const opener=/^(?:great|okay|ok|sure|yes|yeah|yep|perfect|alright|all right|right|sounds good|good|got it|no problem|so|and|well|then|thanks|thank you)[,.!]?\s+(?=(?:i|we|let|can)\b)/i
// Only explicit statements. Never silently record a suggested answer.
// A turn can hold more than one sentence. The last one that states a promise or a move counts.
export function fallback({turn,agenda=[]}) {
  const whole=turn.trim()
  if(!whole||whole.length>108)return []
  const label=x=>x.charAt(0).toUpperCase()+x.slice(1)
  for(const sentence of whole.split(/(?<=[.!?])\s+/).reverse()){
    const ask=sentence.endsWith('?')
    const t=sentence.replace(/[.!?]+$/,'').trim().replace(opener,'')
    if(!t||/\b(?:maybe|might|unless|not|instead|if|probably|never)\b/i.test(t))continue
    let m=t.match(/^(?:I|we)(?:['’]ll| will) ((?:send|share|finish|book|call|check|review|confirm|update|write|follow up|schedule|deliver|prepare|draft|post|ask|email)\b.+)$/i)
    if(m&&!ask)return ['Task',label(m[1])]
    m=t.match(/^(?:can we (?:also )?(?:discuss|talk about)|let['’]s (?:move (?:on )?to|discuss|talk about)) (.+)$/i)
    if(m){
      // The transcriber often hears "the" as "a". The agenda decides which topic was meant.
      const name=m[1].replace(/^(?:the|a|an|our|your|this|that)\s+/i,'').replace(/\s+(?:now|next|section|part|then)$/i,'')
      const topic=agenda.find(a=>plain(a)===plain(name))
      if(topic)return ['Move',topic]
      return [agenda.length?'Tangent':'Topic',label(name)]
    }
  }
  return []
}
