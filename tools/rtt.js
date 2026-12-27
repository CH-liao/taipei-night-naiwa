// Test-only. Delay the TCP stream, including WS ping/pong, not the game clock.
// One direction costs 50 ms on average. A fixed sequence adds ordered jitter.
import {connect,createServer} from 'node:net'

export function delayedLoopback(server,port,ready){
  const host='127.0.0.1'
  const lag=[50,55,43,52,60,47,40,53]
  function relay(from,to){
    // A timer per TCP fragment may deliver two fragments in reverse order
    // when their delays differ. Only the head of the FIFO owns a timer.
    const queue=[]
    let i=0
    function flush(){
      while(queue.length&&!to.destroyed){
        const {at,bytes}=queue[0],wait=at-performance.now()
        if(wait>0){
          setTimeout(flush,Math.ceil(wait))
          return
        }
        queue.shift()
        if(bytes)to.write(bytes)
        else to.end()
      }
    }
    function enqueue(bytes){
      queue.push({at:performance.now()+lag[i++%lag.length],bytes})
      if(queue.length===1)flush()
    }
    from.setNoDelay(true)
    from.on('data',enqueue)
    from.on('end',()=>enqueue(null))
    from.on('error',()=>to.destroy())
  }
  server.listen(0,host,()=>{
    createServer(client=>{
      const target=connect(server.address().port,host)
      relay(client,target)
      relay(target,client)
    }).listen(port,host,ready)
  })
}
