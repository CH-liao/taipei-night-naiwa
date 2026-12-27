const {abs,atan2,cos,sin,PI,hypot}=Math
const wrap=a=>atan2(sin(a),cos(a))
export function headingFrame(prev,heading,dt){
  return prev+wrap(heading-prev)*(1-Math.exp(-Math.min(dt,.2)*29))
}
// In this world +Z points south, so right when heading south is -X.
export function headingUp(point,origin,yaw){
  const dx=point.x-origin.x,dz=point.z-origin.z
  return {x:dz*sin(yaw)-dx*cos(yaw),y:-dx*sin(yaw)-dz*cos(yaw)}
}
export function nextTurn(nav,origin,yaw){
  if(!nav||nav.unreachable)return null
  const path=nav.path
  let distance=0,prev=origin,heading=yaw,first=true
  for(let i=1;i<path.length;i++){
    const p=path[i],dx=p.x-prev.x,dz=p.z-prev.z,d=hypot(dx,dz)
    if(d<(first?5:2)&&i+1<path.length)continue
    const dir=atan2(dx,dz),turn=wrap(heading-dir)
    if((!first||d>=6)&&abs(turn)>(first?1.12:.59)){
      const [arrow,name]=abs(turn)>2.56?['↶','迴轉']:turn>0?['↱','右轉']:['↰','左轉']
      return {arrow,name,distance:Math.round(distance),point:prev}
    }
    distance+=hypot(d,(p.y??0)-(prev.y??0));heading=dir;first=false;prev=p
  }
  return {arrow:distance<4?'◎':'↑',name:distance<4?'抵達':'直行',distance:Math.round(distance),point:prev}
}
export function turnBanner(nav,turn){
  if(!turn)return nav?.unreachable?'查無可通行路線':''
  const leg=turn.distance>0?turn.distance+' m':'現在'
  return turn.arrow+' '+turn.name+' '+leg+(turn.distance+3<nav.distance?'  ·  餘 '+nav.distance+' m':'')
}
