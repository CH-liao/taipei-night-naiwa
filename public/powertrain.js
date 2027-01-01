import {finishes,roadMoisture} from './contact-material.js'
import {siteAt} from './exploration.js'
import {paved} from './pavement.js'
import {titanRoad} from './utility-data.js'
import {signedShore} from './world-coast.js'
import {curbHeight,depression} from './roadside.js'
import {onBridge,submerged,regionAt} from './world-regions.js'
import {nearbyWalls,ground,water} from './map.js'
const {abs,sin,cos,max,min}=Math
const clamp=(x,a,b)=>min(b,max(a,x))
const offRoad=new Set(['mammoth','salvo','buggy','suv','rally','military','apc','dirtbike','amphibian'])
const front=new Set(['sedan','taxi','ambulance','bus'])
const all=new Set(['mammoth','salvo','fang','rally','suv','military','apc','nova','apex','patrol','amphibian','firetruck'])
const aero={fang:.35,apex:.26,viper:.44,sport:.08,gt:.1,gt1:.89,f1:1.12,motogp:.22,dragster:.07}
const peak={fang:9350,f1:15000,gt1:9800,viper:8750,gt:6950,sport:8110,apex:9400,rally:7700,
  superbike:14300,naked:10700,dirtbike:9100,motogp:16700,cruiser:5600,dragster:9700}
export function buildPowertrain(k,s){
  const ev=k==='nova'||k==='hovercar',diesel=s.mass>3500,ratio=front.has(k)?1:all.has(k)?k==='apex'?.36:.5:0
  const count=ev||k==='bike'||s.tracks||k==='dragster'?1:k==='f1'?8:s.performance&&!s.bike?7:diesel?6:s.bike?6:5
  const redline=peak[k]??(diesel?3450:ev?15200:6850)
  const range=Array.from({length:count},(_,i)=>s.speed*(.075+.925*((i+1)/count)**1.29))
  const type=ev?'電動':s.tracks?'履帶差速':k==='bike'?'CVT':diesel?'柴油':''
  return {ev,diesel,ratio,range,redline,off:offRoad.has(k),aero:aero[k]||0,
    slick:k==='f1'||k==='motogp'||k==='dragster'||k==='gt1',
    label:type+(s.tracks?'':ratio===1?'前驅':ratio?'四驅':'後驅'),shift:k==='f1'?.038:s.performance?.081:diesel?.23:.128}
}

// The main road grid, quays and mountain gradients are shared with the world.
export function roadSurface(v,rain,x=v.x,z=v.z){
  const y=v.y
  if((v.kind==='storm'||v.kind==='amphibian')&&submerged(x,z,y))return 'water'
  if(curbHeight(x,z)>.01)return 'curb'
  if(onBridge(x,z)&&y>2||abs(x+75)<5.7&&y>1)return 'bridge'
  if(y<-.3)return x>1512&&x<1724&&abs(z+1444)<62?'lab':'concrete'
  rain=roadMoisture(x,z,rain)
  if(x< -107&&y<.25&&signedShore(x,z)>=0&&submerged(x,z,y))return 'water'
  if(abs(x)>302||z>310||z< -302||x< -204){
    const area=regionAt(x,z).tag
    if(area==='port'&&x< -240&&abs(z%32)<4)return 'metal'
    if(area==='airport')return rain>.25?'wet':'concrete'
    if(area==='express')return 'bridge'
    if(!paved(x,z)){
      if(area==='park')return abs(x+204)<9?'sand':'grass'
      if(area==='mountain'||area==='hills')return rain>.27?'mud':'gravel'
    }
  }
  if(rain<=.2&&y>.2&&abs(ground(x,z+1,y)-ground(x,z-1,y))>.08)return 'slope'
  if(rain>.44){
    const basin=depression(x,z)
    const gradient=abs(ground(x+1,z,y)-ground(x-1,z,y))+abs(ground(x,z+1,y)-ground(x,z-1,y))
    const hollow=max(0,sin(x*.48)+cos(z*.32)-1.38)
    if(rain+basin*.38+hollow*.42>.85&&gradient<.064&&(basin>.08||hollow>.04))return 'puddle'
  }
  return rain>.2?'wet':'asphalt'
}
export function traction(v,c,s=v.surface){
  const kit=v.kit|0,tyres=(kit>>9)&3
  let mu=finishes[s]?.staticGrip??1
  if(kit){
    const wet=s==='wet'||s==='puddle'
    if(tyres===1)mu*=wet?.78:mu>=.98?1.085:.84
    if(tyres===2)mu*=wet?1.145:.946
    if(kit&16384)mu*=mu>=.96?1.02:s==='gravel'||s==='mud'?.89:1
  }
  if(s==='wet'||s==='puddle')return c.slick?mu*.7:mu
  if(['mud','gravel','sand','grass'].includes(s))return v.kind==='mammoth'?1.08:c.off?mu+.27:c.slick?mu*.55:mu
  return mu
}
export function footSurface(a,wet,inside){
  if(a.soak)return 'water'
  const site=inside&&siteAt(a.x,a.z)
  if(site&&a.y>=site.base-.2){
    if(site.id==='lab')return 'lab'
    if(site.id==='home'||site.id==='casino')return 'timber'
    if(site.id==='tower'||site.id==='mall')return 'stone'
    return 'tile'
  }
  if(inside)return roadSurface(a,0)==='lab'?'lab':'concrete'
  return roadSurface(a,wet)
}
export function roof(v){
  let y=ground(v.x,v.z,v.y)
  // Hold the roof until the whole rotated footprint clears it. A centre
  // probe drops the rear pair of legs into the wall on the far side.
  const c=cos(v.yaw),s=sin(v.yaw),a=abs(c),b=abs(s)
  const w=titanRoad.spider.w/2+.12,d=titanRoad.spider.d/2+.12
  for(const slab of nearbyWalls(v.x,v.z,5)){
    const top=slab.base+slab.h
    if(slab.track||slab.signal||top>v.y+.12||top<=y)continue
    const x=v.x-slab.x,z=v.z-slab.z,u=slab.w/2,r=slab.d/2
    if(abs(x)<u+a*w+b*d&&abs(z)<r+b*w+a*d&&
       abs(x*c-z*s)<w+a*u+b*r&&abs(x*s+z*c)<d+b*u+a*r)y=top
  }
  return y
}
export function spiderHeight(v){
  if(v.cling)return v.y
  const floor=roof(v)
  return v.y>floor+.6?v.y:floor
}
export function roadHeight(v,previous){
  if(v.kind==='spider')return spiderHeight(v)
  const y=ground(v.x,v.z,previous)
  if(v.kind!=='storm'&&v.kind!=='amphibian'||y>=5)return y
  const w=water[0]
  const immersion=clamp((signedShore(v.x,v.z)+1.4)/3,0,1)
  return y+(w.y-y)*immersion*immersion*(3-2*immersion)
}
export function shift(v,c,speed,h,braking=false){
  const a=c.range
  let i=clamp((v.gearIndex||1)-1,0,a.length-1)
  v.shiftTime=max(0,(v.shiftTime||0)-h)
  if(!v.shiftTime){
    const next=!braking&&speed>a[i]*.955&&i<a.length-1?i+1:i&&speed<a[i-1]*.75?i-1:i
    if(next!==i){v.shiftTime=c.shift*(v.kit&4096?.53:1);i=next}
  }
  v.gearIndex=i+1
  const fraction=clamp(speed/a[i],0,1)
  v.motorRpm=Math.round((c.ev?0:c.diesel?620:860)+(c.redline-(c.ev?0:c.diesel?620:860))*fraction)
  const curve=c.ev?1-.12*fraction:c.diesel?1-.19*fraction**2:1-.19*(fraction-.55)**2
  return (v.shiftTime?.77:1)*curve
}
export function articulation(v,h){
  if(v.kind==='semi'&&!v.mode){
    const a=v.hitch||0
    v.hitch=clamp(a+h*((-v.speed*sin(a)+(v.lateral-1.45*v.spin)*cos(a))/5.86-v.spin),-1.43,1.43)
  }
  if(v.kind==='f1'&&(v.braking||abs(v.steer)>.48||v.speed<16))v.mode=0
  if(v.kind==='dragster'&&v.speed<2)v.mode=0
  if(v.mode!=null||v.deploy){
    const step=h*(v.kind==='f1'?4:1.6)
    v.deploy=(v.deploy||0)+clamp((v.mode||0)-(v.deploy||0),-step,step)
  }
}
