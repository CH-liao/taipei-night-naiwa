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
      if(previous&&hypot(previous[0]-sx,previous[2]-sz)<1.24)deck[i]=null
      continue
    }
    const c=cos(turn),s=sin(turn),stride=min(.104,max(0,dt)*2.21)/max(1,norm)
    const dx=(s*forward-c*right)*stride,dz=(c*forward+s*right)*stride
    // Step into the aisle from the inner edge of the cushion on first use.
    const x=previous?.[0]??(upper?1.255:sx-Math.sign(sx)*.652)
    const z=previous?.[2]??sz,y=upper?3.194:1.264
    const tx=clamp(x+dx,upper?-1.367:-1.827,upper?1.367:1.827)
    const tz=clamp(z+dz,upper?-3.26:-6.75,upper?1.69:3.048)
    const nextX=free(deck,i,tx,y,z)?tx:x
    const nextZ=free(deck,i,nextX,y,tz)?tz:z
    const speed=hypot(nextX-x,nextZ-z)/max(dt,.0001)
    deck[i]=[nextX,y,nextZ,atan2(s,c),id,speed]
  }
  return deck.some(Boolean)?deck:null
}

