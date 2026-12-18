export function missing(s){
 const wanted=[s.mic&&'Mic',s.app&&'Call',s.mode==='video'?'Video':s.mode==='frames'&&'Window']
 return wanted.filter(x=>x&&!s.active.includes(x))
}
export function mayShare(s){
 return !!s.share && !s.interrupted && !missing(s).length && s.turns.length>0
}
