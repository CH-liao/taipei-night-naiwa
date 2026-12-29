// Render-only impulse. Translation leaves the optical axis and input intact.
export function impactImpulse(previous,event,id,body,now){
  if(!id||id!==event.id&&id!==event.other||!body||!event.speed)return previous
  const gain=Math.min(1,event.speed/27)*(event.face==='scrape'?.28:1)
  if(previous?.id===id&&now-previous.start<240&&gain<=previous.gain+.3)return previous
  const back=body.speed<0?1:-1
  let x=event.nx??(body.x-event.x),z=event.nz??(body.z-event.z)
  if(!(Math.hypot(x,z)>.01)){x=back*Math.sin(body.yaw);z=back*Math.cos(body.yaw)}
  const length=Math.hypot(x,z)||1
  return {id,start:now,gain,x:x/length,z:z/length,y:event.face==='bottom'?1:.38}
}
export function impactOffset(k,id,now,first,aim){
  const t=(now-k.start)/1000
  if(id!==k.id||t>=.23)return
  const impulse=(first?.045:.105)*(aim?.2:1)*k.gain*Math.sin(t*46)*Math.exp(-t*16)
  return {x:k.x*impulse,y:k.y*impulse,z:k.z*impulse}
}
