function releaseKeys(page){
  try{page.defaultView?.navigator?.keyboard?.unlock?.()}catch{}
}
function reserveKeys(page){
  try{
    if(!page.fullscreenElement)return
    const lock=page.defaultView?.navigator?.keyboard?.lock?.(['KeyW','KeyR'])
    if(!lock)return
    const exit=()=>{
      if(page.fullscreenElement)return
      releaseKeys(page)
      page.removeEventListener('fullscreenchange',exit)
    }
    page.addEventListener('fullscreenchange',exit)
    lock.then(exit,()=>{})
  }catch{/* Keyboard Lock is optional. */}
}
// Attempt synchronously in the join gesture, never on reconnect or after Esc.
export function autoFullscreen(page){
  let attempted=false
  return async()=>{
    if(attempted)return
    attempted=true
    if(page.fullscreenElement||page.fullscreenEnabled===false)return
    const win=page.defaultView
    const width=win?.innerWidth,height=win?.innerHeight
    try{
      const request=page.documentElement.requestFullscreen?.()
      if(!win||!request){await request;return}
      // The fullscreen promise can resolve before the host has resized the surface.
      await new Promise(resolve=>{
        let timer,frame,done=false
        function finish(){
          if(done)return
          done=true
          clearTimeout(timer)
          if(frame)win.cancelAnimationFrame(frame)
          win.removeEventListener('resize',resize)
          page.removeEventListener('fullscreenchange',change)
          resolve()
        }
        function change(){if(!page.fullscreenElement)finish()}
        function resize(){
          if(done||!page.fullscreenElement)return
          if(frame)win.cancelAnimationFrame(frame)
          frame=win.requestAnimationFrame(()=>{frame=win.requestAnimationFrame(finish)})
        }
        timer=setTimeout(finish,550)
        win.addEventListener('resize',resize)
        page.addEventListener('fullscreenchange',change)
        request.then(()=>{
          reserveKeys(page)
          if(!page.fullscreenElement)finish()
          else if(width!==win.innerWidth||height!==win.innerHeight)resize()
        },finish)
      })
    }catch{/* A refused request must never prevent joining. */}
  }
}

export async function exitScreen(page){
  releaseKeys(page)
  if(!page.fullscreenElement)return
  try{
    if(page.pointerLockElement)page.exitPointerLock()
    await page.exitFullscreen()
  }catch{/* A browser can complete its native Esc action first. */}
}
