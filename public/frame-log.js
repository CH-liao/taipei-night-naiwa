// Numeric samples only. Never store event objects, stack traces, URLs or game packets.
const columns=['at','gap','cpu','predict','hud','render','networkAge','decode','gpu','sectors','build','draws','triangles','geometry','textures','programs','heapMiB','hidden']
export function frameLog(capacity=900){
  const samples=new Float64Array(capacity*columns.length),events=[]
  let count=0,last=0,incident,until=0
  const now=()=>performance.now()
  function mark(kind,n=0,time=now()){
    if(events.length===128)events.shift()
    events.push([kind,Math.round(time),Number.isFinite(n)?Math.round(n):0])
  }
  function rows(){
    const result=[]
    for(let i=Math.max(0,count-capacity);i<count;i++){
      const start=i%capacity*columns.length
      result.push(Array.from(samples.subarray(start,start+columns.length),n=>Math.round(n*100)/100))
    }
    return result
  }
  function incidentAt(kind){
    mark(kind)
    if(!until)until=now()+1800
  }
  function sample(t,begin,a,b,received,metrics,hidden){
    const end=now(),gap=last?t-last:0
    last=t
    if(gap>=250&&!hidden)incidentAt('frame-gap')
    let k=(count++%capacity)*columns.length
    samples[k++]=t;samples[k++]=gap;samples[k++]=end-begin
    samples[k++]=a-begin;samples[k++]=b-a;samples[k++]=end-b
    samples[k++]=received?end-received:-1;samples[k++]=api.decode;api.decode=0
    samples[k++]=metrics.gpu;samples[k++]=metrics.pending;samples[k++]=metrics.build
    samples[k++]=metrics.calls;samples[k++]=metrics.triangles
    samples[k++]=metrics.geometries;samples[k++]=metrics.textures;samples[k++]=metrics.programs
    samples[k++]=metrics.heap;samples[k]=+hidden
    if(until&&end>=until){
      // Copy the bounded buffer once. Defer formatting until explicit download.
      incident={samples:samples.slice(),count,events:events.slice()};until=0
    }
  }
  const api={mark,incidentAt,sample,decode:0,report(){
    const result={columns,events:events.slice(),frames:rows()}
    if(incident){
      const saved=incident.samples,frames=[]
      for(let i=Math.max(0,incident.count-capacity);i<incident.count;i++){
        const start=i%capacity*columns.length
        frames.push(Array.from(saved.subarray(start,start+columns.length),n=>Math.round(n*100)/100))
      }
      result.incident={events:incident.events,frames}
    }
    return result
  }}
  return api
}

export function monitor(log,canvas){
  for(const type of ['fullscreenchange','visibilitychange','pointerlockchange'])
    document.addEventListener(type,()=>log.mark(type, type==='visibilitychange'?+document.hidden:
      type==='fullscreenchange'?+!!document.fullscreenElement:+!!document.pointerLockElement))
  for(const type of ['focus','blur'])window.addEventListener(type,()=>log.mark(type))
  for(const type of ['error','unhandledrejection'])window.addEventListener(type,()=>log.incidentAt(type))
  if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
    const observer=new PerformanceObserver(list=>{
      for(const item of list.getEntries())log.mark('longtask',item.duration,item.startTime)
    })
    observer.observe({type:'longtask'})
  }
  document.addEventListener('click',event=>{
    if(event.target?.id!=='frameReport'||!event.isTrusted)return
    const data={...log.report(),size:[canvas.width,canvas.height],dpr:devicePixelRatio,
      build:typeof __TN_RELEASE__==='string'?__TN_RELEASE__:'local'}
    const link=document.createElement('a')
    link.download='nightline-frames.json'
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),15000)
  })
}
