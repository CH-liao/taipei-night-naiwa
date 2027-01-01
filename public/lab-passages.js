// Two independent service routes. The winches only move vertically;
// the rest of each route is walkable in both directions.
// The shallow edges of the channel meet the dry floor at both ends.
export function drainDepth(x,z){
  return Math.abs(z+1393)>3.6?0:1.09*Math.max(0,Math.min(1,(x-1549)/1.25,(1556-x)/1.25))
}
export function inDrainWater(p){
  return p.y>=-8.1&&p.y< -7.8&&drainDepth(p.x,p.z)>.72
}
export function serviceFloor(x,z,y){
  if(y>=-2||x<1512||x>1564)return
  if(y>=-16.5&&y< -9&&x<1525&&z> -1448&&z< -1418&&
    (x<1520||z> -1426))return -16
  if(y>=-8.5&&y< -2&&z>=-1404&&z< -1389&&x>=1528&&
    (z> -1397||x<1536))return -8
}
export function buildPassages(batch){
  const steel=0x2c3941,deck=0x4b4b4b,rust=0xa25635
  const b=batch({id:'mine',x:1516,z:-1433,w:18,d:30},-16,'封存 · 運輸井',0)
  b(0,0,8,30,.42,deck,-.42,'deck')
  b(6.5,11,5,8,.42,deck,-.42,'deck')
  b(-3.8,0,.4,30,5,steel)
  b(3.8,-4,.4,22,5,steel)
  b(2.5,14.8,13,.4,5,steel)
  b(0,-14.8,8,.4,5,steel)
  b(6.5,7.2,5,.4,5,steel)
  b(0,4,8,22,.4,steel,5)
  b(6.5,11,5,8,.4,steel,5)
  for(const s of [-1,1]){
    b(s*3.8,-11,.4,8,10.9,steel,5)
    b(0,-11+s*3.8,7.2,.4,10.9,steel,5)
    for(let j=0;j<5;j++)b(s*3.42,-7+j*4,.4,.45,5,rust)
  }
  const d=batch({id:'drain',x:1546,z:-1393,w:36,d:22},-8,'排水維修道',0)
  d(0,0,36,8,.42,steel,-.42,'deck')
  d(-14,-7.5,8,7,.42,steel,-.42,'deck')
  d(0,3.8,36,.4,4,steel)
  d(4,-3.8,28,.4,4,steel)
  d(-17.8,-3.5,.4,15,4,steel)
  d(-10.2,-7.5,.4,7,4,steel)
  d(17.8,0,.4,8,4,steel)
  d(-4,0,28,8,.4,steel,4)
  d(-14,-7.5,8,7,.4,steel,4)
  for(const s of [-1,1]){
    d(14+s*3.8,0,.4,8,3.9,steel,4)
    d(14,s*3.8,7.2,.4,3.9,steel,4)
  }
}
// Share the moving stop planes with client prediction. Timers stay
// active until the whole pedestrian envelope has cleared the stop.
export function passageStop(a,x,z){
  if(a.y< -58&&Math.abs(a.z+1440.5)<2.5&&Math.abs(a.x-1595.5)<.94&&Math.abs(x-1595.5)>Math.abs(a.x-1595.5)){
    if(!a.lab?.vaultOpen||(!a.pass&&x<1595.5))a.x=x
    return
  }
  if(a.lab?.shutter&&a.y>=-16.5&&a.y< -12.86&&Math.abs(a.z+1422.8)<1.65&&
     Math.abs(a.x-1552)<.68&&Math.abs(x-1552)>Math.abs(a.x-1552))a.x=x
  if(a.y>=-2||a.x<1512||a.x>1564)return
  if(a.y< -9&&a.y>=-16.5&&a.x<1520&&!a.lab?.switch&&
    Math.abs(a.z+1429)<2&&Math.abs(z+1429)>Math.abs(a.z+1429))a.z=z
  if(a.y>=-8.5&&a.z> -1397&&a.z< -1389&&!a.lab?.fan&&
    Math.abs(a.x-1541)<1.05&&Math.abs(x-1541)>Math.abs(a.x-1541))a.x=x
}
export function passageArt(a,k,motion){
  const {box,light,round}=k
  if(a.id==='mine'){
    for(const s of [-1,1]){
      box(1516+s,-15.88,-1432,.14,.13,24,0x8d776a)
      light(1516+3.2*s,-12.5,-1431,.1,.12,21,0xffa636)
    }
    for(let i=0;i<24;i++)box(1516,-15.94,-1444+i,3.1,.1,.29,0x734527)
    const car=[[0,.58,0,6.8,1.15,2.82,0x8d4331],[0,1.9,-1.14,6.7,2.6,.35,0x61443b],[0,2.9,0,6.7,.33,2.8,0xa65739]]
    for(let i=-3;i<=3;i++)car.push([i,1.85,1.19,.45,1.4,.16,0xe9a535])
    motion(k,1516,-16,-1429,car,(m,t)=>{m.position.y=k.shared.lab?.switch>t?-12.3:-16})
  }else{
    for(const s of [-1,1]){
      box(1546,-5,-1393+s*3.55,35,.33,.36,0x86442e)
      light(1546,-4.5,-1393+s*3.22,35,.12,.14,0x6bf9fb)
    }
    // Two independent rotors. The shutoff retracts both into the ceiling.
    for(const side of [-1,1]){
      const fan=[[0,0,0,.52,.52,.38,0x455967]]
      for(let i=0;i<6;i++){
        const r=i*Math.PI/3
        fan.push([.87*Math.cos(r),.87*Math.sin(r),0,1.28,.31,.12,0xecc353,r+.17])
      }
      for(let i=0;i<36;i++){
        const r=i*Math.PI/18
        fan.push([1.61*Math.cos(r),1.61*Math.sin(r),0,.11,.3,.23,0x455967,r])
      }
      motion(k,1541,-6,-1393+side*1.73,fan,(m,t)=>{
        m.visible=!(k.shared.lab?.fan>t)
        m.rotation.set(0,Math.PI/2,side*3*t)
      })
    }
    for(const x of [1549,1556])for(const z of [-1396.5,-1389.5]){
      box(x,-7.27,z,.15,1.44,.12,0xe9bc5b)
      for(let i=0;i<4;i++)box(x,-7.72+i*.32,z,.17,.11,.14,0x162327)
    }
    for(let j=0;j<7;j++)round(1546-j*2.7,-7.92,-1394+Math.sin(j),1.6,.1,1.7,0x326581)
  }
}