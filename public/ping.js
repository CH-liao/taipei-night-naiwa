export function pingLevel(ms){
  if(!Number.isFinite(ms)||ms<0)return 'waiting'
  return ms<50?'green':ms<80?'yellow':ms<=100?'orange':'red'
}

export function showPing(el,ms,waiting='連線中'){
  if(!el)return
  const value=Math.round(ms)
  const level=pingLevel(value)
  el.setAttribute('data-level',level)
  el.textContent=level==='waiting'?waiting:(value>200?'⚠ ':'')+value+' ms'
}
