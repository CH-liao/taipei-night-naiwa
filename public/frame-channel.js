import {deltaTag,expandDelta} from './world-wire.js'
// Keep the text protocol for older browsers. Each binary message has its
// own encoding, without a compression dictionary shared across messages.
export function supportsFrames(){
  return typeof DecompressionStream==='function'&&typeof Response==='function'&&
    typeof Blob==='function'&&typeof Blob.prototype.stream==='function'
}

async function inflate(data){
  const source=data instanceof ArrayBuffer?new Response(data).body:data.stream()
  const stream=source.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

export function frameChannel(socket,receive,failed,decode=inflate){
  // ArrayBuffer avoids an extra async Blob read on every snapshot. A stalled
  // network can release several independent gzip members in the same turn.
  // Start up to four decoders, but commit every delta and control in wire order.
  socket.binaryType='arraybuffer'
  const lanes=[]
  let slot=0
  let pending,broken=false
  const deliver=text=>{if(!broken)return receive(text)}
  function dispatch({data}){
    if(broken)return
    const compact=data instanceof ArrayBuffer&&new Uint8Array(data)[0]===deltaTag
    const immediate=()=>compact?expandDelta(new Uint8Array(data)):data
    if(!pending&&(compact||typeof data==='string')){
      if(!compact)return deliver(data)
      let frame
      try{frame=immediate()}catch{broken=true;failed();socket.close();return}
      return deliver(frame)
    }
    let result
    if(!compact&&typeof data!=='string'){
      const lane=slot++%4
      // Handle failure immediately, even if an earlier frame is still
      // decoding. Only the ordered commit can invalidate the baseline.
      result=lanes[lane]=(lanes[lane]??Promise.resolve())
        .then(()=>broken?null:decode(data)).catch(()=>null)
      result.then(()=>{if(lanes[lane]===result)lanes[lane]=null})
    }
    const task=(pending??Promise.resolve()).then(async()=>{
      if(broken)return
      if(!result){
        let frame
        try{frame=immediate()}catch{broken=true;failed();socket.close();return}
        return deliver(frame)
      }
      const text=await result
      if(text!==null)return deliver(text)
      broken=true
      failed()
      socket.close()
    }).catch(error=>{
      // Do not apply more deltas after a failed commit. Request a fresh
      // baseline through the normal reconnect path.
      broken=true
      socket.close()
      globalThis.reportError?.(error)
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
