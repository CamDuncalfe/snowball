import React from 'react'
import './halo.css'
import {haloRow} from './halo.mjs'
// While Snowball sits on the call window, the panel's own face becomes a plain grip.
export function haloBody(h){document.body.classList.toggle('haloed',h.state==='on')}
export function HaloRow({halo,send}){
  const v=haloRow(halo)
  return <div className="halorow">
    <div className="line"><span className="halostate">{v.on&&<i/>}<b>{v.title}</b></span>
      <span className="haloacts">{v.actions.map(a=><button key={a.id} className="link" onClick={()=>send('halo',{action:a.id})}>{a.label}</button>)}</span></div>
    {v.note&&<small>{v.note}</small>}
  </div>
}
