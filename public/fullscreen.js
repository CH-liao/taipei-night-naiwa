// Attempt synchronously in the join gesture, never on reconnect or after Esc.
export function autoFullscreen(page){
  let attempted=false
  return async()=>{
    if(attempted)return
    attempted=true
    if(page.fullscreenElement||page.fullscreenEnabled===false)return
    try{await page.documentElement.requestFullscreen?.()}
    catch{/* Embedded or restricted tabs can continue in windowed mode. */}
  }
}
