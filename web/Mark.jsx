import React from 'react'
// Exact 30fps cells from the approved transparent 3D render.
export function Mark({beat,stamp}) {
  const el=React.useRef(null)
  React.useEffect(()=>{
    const node=el.current
    const pose=i=>{node.style.backgroundPosition=(i%15*100/14)+'% '+(Math.floor(i/15)*100/11)+'%'}
    pose(0)
    if(!beat||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const [first,last]=({Call:[0,59],You:[59,99],think:[99,109],save:[99,179]})[beat]
    const t=performance.now()
    let id
    function play(now){
      const f=first+Math.floor((now-t)*.03)
      if(f>last){pose(beat==='think'?109:0);return}
      pose(Math.max(first,f));id=requestAnimationFrame(play)
    }
    id=requestAnimationFrame(play)
    return ()=>cancelAnimationFrame(id)
  },[beat,stamp])
  return <span className="face" role="img" aria-label="Snowball" ref={el} data-beat={beat||'idle'}/>
}
