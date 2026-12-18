// What the panel says about the halo. The native side owns the window work.
export const haloOff={state:'off',note:''}
export function haloRow(h=haloOff){
  if(h.state==='picking')return {on:false,title:'Click your call window',actions:[{id:'cancel',label:'Cancel'}],note:'Snowball only reads where the window is, not what’s in it.'}
  if(h.state==='on'||h.state==='parked'){
    const side=h.mode==='side'
    const actions=[side?{id:'overlay',label:h.resized?'Restore window':'On top'}:{id:'side',label:'Side by side'},{id:'release',label:'Release'}]
    const follow=h.browser?'Following the whole browser window, not one tab.':'Following this window.'
    const note=h.note||(h.state==='parked'?'That window is hidden. Snowball will hop back when it returns.':follow+' The halo doesn’t record.')
    return {on:h.state==='on',title:h.app||'Call window',actions,note}
  }
  return {on:false,title:'Call window',actions:[{id:'pick',label:'Choose window ›'}],note:h.note||''}
}
