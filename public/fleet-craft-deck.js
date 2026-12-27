import {newCraft} from './fleet-craft-data.js'

// One seat reservation remains attached to each walker. Keep the owner's
// ID alongside the local pose to invalidate stale offsets on a seat change.
const {sin,cos,min,max,hypot,atan2,abs}=Math
const seats=newCraft.yacht.seatOffsets
const clamp=(v,l,h)=>min(h,max(l,v))
export function deckPose(v,seat){
  const pose=v.deck?.[seat]
  return v.kind==='yacht'&&seat>0&&v.seats?.[seat]&&pose?.[4]===v.seats[seat]?pose:null
}
function free(deck,i,x,y,z){
  // Saloon table, bridge instrument console and the stairway coaming.
  if(y<2&&abs(x)<.621&&abs(z+.51)<.89)return false
  if(y<2){
    if(z>3.048&&abs(x)>.34)return false
    if(z< -6.74&&abs(x)>1.423)return false
    if(z> -5.76&&abs(x)>(z< -3.129&&z> -4.786?.885:1.436))return false
  }
  if(y>2&&x<.139&&z>1.149)return false
  for(let j=0;j<seats.length;j++){
    if(i===j)continue
    const pos=deck[j]??seats[j]
    if(abs(y-pos[1])>1)continue
    if(hypot(x-pos[0],z-pos[2])<(deck[j]?.56:.57))return false
  }
  return true
}

export function stepDeck(v,inputOf,dt){
  const deck=v.seats.map((id,seat)=>id?deckPose(v,seat):null)
  for(let i=1;i<v.seats.length;i++){
    const id=v.seats[i]
    if(!id)continue
    const a=inputOf(id),turn=(a?.yaw??v.yaw)-v.yaw
    const right=a?.x||0,forward=a?.z||0
    const norm=hypot(right,forward)
    const previous=deck[i]
    if(!previous&&!norm)continue
    const [sx,sy,sz]=seats[i],upper=sy>2
    if(a?.crouch){
      // A walk back to the reserved seat is required before sitting down.
      if(previous)deck[i]=hypot(previous[0]-sx,previous[2]-sz)<1.24?null:[previous[0],previous[1],previous[2],previous[3],id,0]
      continue
    }
    const c=cos(turn),s=sin(turn),stride=min(.104,max(0,dt)*2.21)/max(1,norm)
    const dx=(s*forward-c*right)*stride,dz=(c*forward+s*right)*stride
    // Step into the aisle from the inner edge of the cushion on first use.
    const x=previous?.[0]??(upper?1.184:sx-Math.sign(sx)*.652)
    const z=previous?.[2]??sz,y=deckHeight(z,upper)
    const tx=clamp(x+dx,upper?-1.188:-1.827,upper?1.188:1.827)
    const tz=clamp(z+dz,upper?-3.26:-8.264,upper?1.69:7.94)
    const nextX=free(deck,i,tx,y,z)?tx:x
    const nextZ=free(deck,i,nextX,y,tz)?tz:z
    const speed=hypot(nextX-x,nextZ-z)/max(dt,.0001)
    deck[i]=[nextX,deckHeight(nextZ,upper),nextZ,atan2(s,c),id,speed]
  }
  return deck.some(Boolean)?deck:null
}


// Match the sloping teak surface at the stern, saloon and bow.
function deckHeight(z,upper){
  if(upper)return 3.667
  // The tread extends 122 mm each side of its center. Overlapping
  // treads support a foot on the higher of the two steps.
  if(z<-6.757)return .5115+clamp(Math.floor((z+8.569)/.224),0,7)*.122
  if(z<-4.73)return 1.362+(z+4.73)*.0384
  if(z<-.91)return 1.408+(z+.91)*.01204
  if(z<1.759)return 1.408+(z+.91)*.01499
  if(z<4.24)return 1.448+(z-1.759)*.0395
  if(z<5.673)return 1.546+(z-4.24)*.0956
  return 1.683+(z-5.673)*.112
}

export function smoothDeck(before,after,t){
  if(!before||!after||t>=1)return after
  return after.map((p,i)=>{
    const a=before[i]
    if(!a||!p||a[4]!==p[4])return p
    const turn=p[3]-a[3]
    return [a[0]+(p[0]-a[0])*t,a[1]+(p[1]-a[1])*t,a[2]+(p[2]-a[2])*t,
      a[3]+atan2(sin(turn),cos(turn))*t,p[4],p[5]]
  })
}
