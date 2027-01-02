// Keep the text protocol for older browsers. Each binary world frame is a
// complete gzip member, independently decodable even after a full refresh.
export function supportsFrames(){
  return typeof DecompressionStream==='function'&&typeof Response==='function'&&
    typeof Blob==='function'&&typeof Blob.prototype.stream==='function'
}

export function frameChannel(socket,receive,failed){
  let pending,broken=false
  const deliver=text=>{if(!broken)return receive(text)}
  function dispatch({data}){
    if(broken)return
    if(!pending&&typeof data==='string')return deliver(data)
    const next=async()=>{
      if(broken)return
      if(typeof data==='string')return deliver(data)
      const stream=data.stream().pipeThrough(new DecompressionStream('gzip'))
      return deliver(await new Response(stream).text())
    }
    const task=(pending??Promise.resolve()).then(next).catch(()=>{
      if(broken)return
      broken=true
      failed()
      socket.close()
    })
    pending=task
    task.then(()=>{if(pending===task)pending=null})
    return task
  }
  socket.onmessage=dispatch
  // Drain an already-received leave or update before handling disconnection.
  const close=socket.onclose
  socket.onclose=()=>pending?pending.then(close):close()
}
