import {statusAt,statuses} from './interaction-status.js'
import {printPanel} from './print-panel.js'
import {nearSigns,recordSign} from './near-signs.js'
import {explorationArt} from './exploration-art.js'
import {trailArt} from './trail-art.js'
import {ringArt} from './outer-ring-art.js'
import {postArt} from './east-post-art.js'
import {post,insidePost} from './east-post.js'
import {renderService} from './airport-services.js'
import {renderPerimeter,fenceLines,fenceHeight} from './songshan-perimeter.js'
import {coastCuts,wetAt} from './world-coast.js'
import {frontierArt,landTint} from './frontier-art.js'
import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import {surfaceGeometry} from './sector-geometry.js'
import {sectorQuality} from './sector-quality.js'
import {gradedQuad,landFace,roadBase,sectorCover} from './sector-cover.js'
import {regionAt,parking,regionRoads,bridgeY,expressY,decor,solids} from './world-regions.js'
import {foundation,sourceLot} from './sky-collision.js'
import {ground,marinas,riversideTrees} from './map.js'
import {urbanNature,groveMaterial,registerPlantingSurface} from './urban-nature.js'
import {structure} from './metropolitan.js'
import {cityTime} from './urban.js'
import {cityDisplays,sectorDisplays,marketRoof} from './city-services.js'
import {stallPlan,menus,orders} from './market.js'
import {walkingFinish} from './foot-surfaces.js'
import {lightDistrict} from './district-light.js'
import {districtAtlas,pavingGrain} from './district-atlas.js'
import {districtBays} from './district-bays.js'
import {foodCart,stationCanopy,smartStop,parkingLights} from './street-furniture.js'
import {industrialEquipment} from './industrial.js'
import {drawNeo} from './neo-art.js'
import {drawArena} from './arena-art.js'
import {drawRides} from './rides-art.js'
import {drawStunts} from './stunts-art.js'
import {drawArcade} from './arcade-art.js'
import {drawStreet} from './street-detail-art.js'
import {drawPlaza} from './plaza-art.js'
import {roadPaint} from './road-markings.js'
import {cutWall,cutDeck} from './station-cut-art.js'
import {drawParkIndustry} from './park-industry-art.js'
import {lake} from './campus.js'
import {drawCampus} from './campus-art.js'
import {drawCampaign} from './beiping.js'
import {prepareSigns} from './sign-sheet.js'
import {drawAirliner,prepareAirliner} from './airliner-art.js'

const {abs,max,min,ceil,floor,hypot}=Math
const palette={
  roofTile:0x71443d,roofSlate:0x424e56,roofRed:0xa44230,limestone:0xab8b69,
  canopy:0x394c57,bench:0xefa136,pole:0x739197,crane:0xc98541,gate:0xb0322e,blueGate:0x245467,
  station:0x8c6758,glass:0x294758,home:0xaf9173,hills:0x907261,market:0x866656,
  cinema:0x6a4852,hospital:0xdddac5,factory:0x627377,crate:0xad4427,hangar:0x4d5c65,
  pylon:0xe04a3b,rail:0x969789,acoustic:0x5d7778,awning:0xd02238,stall:0x453f39,
  table:0x925242,tile:0x817b64,concrete:0x616265,deck:0x4f565d,step:0x9b8d77,tower:0x9a9fa6
}
const textRows=['北投溫泉','信義百貨','新光咖啡','西門映街','夜線影城','奶蛙茶鋪','南港機廠','鹽酥雞','麵線','甜不辣','急診　＋','台北商港','松庭會館','快車道　↑','Ｈ','０９　→','環西快速　↑　商港','公車　市府轉運站','機車停放區','北投雜貨舖','西門便利店','自動售票','高鐵　台鐵　捷運','往北門　↑','往淡水　↑','轉乘公車　↑','服務臺','０１ 月台','０２ 月台']
const airLabels=['松山機場　國內線','安檢入口　↑','報到櫃台　→','←　抵達大廳','H 01','H 02','H 03','H 04']
import {labSigns} from './eclipse-art.js'
import {transitStops} from './abyss.js'
export const districtLabels=[...new Set([...Object.values(statuses),'沿南側繞行   →   機庫','查驗閘門   /   組裝區','RX–07   封存件','檢修道   /   主斷路器','E  ·  互動區',...labSigns,...transitStops.map(a=>a[3]),...textRows,...decor.filter(o=>o.label).map(o=>o.label),...marinas.map(m=>m.name),...airLabels,...menus,...orders])]

// Share materials and source geometries. A sector keeps one instanced batch
// per material and one continuous triangle surface for roads and markings.
// Only cut the frame between the camera and avatar. The actual terminal
// and its collision stay in place, including when facing the controls.
export function blocksConsole({x,y,z,width},eye,player){
  if(!eye||!player||player.vehicle||abs(player.z-z)>6||abs(player.y+2-y)>2.4)return false
  const dz=player.z-eye.z
  if(abs(dz)<.001)return false
  const t=(z-eye.z)/dz
  if(t<0||t>1||abs(eye.x+(player.x-eye.x)*t-x)>width*.5+.32)return false
  const sight=eye.y+(player.y+1.35-eye.y)*t
  return sight>=y-1.32&&sight<=y+.76
}

function* buildSector(spec,shared,job){
  let work=0
  const hasTrees=spec.features.some(a=>a.kind==='tree'),earlyTrees=job.reduced&&hasTrees
  const group=new T.Group(),batch=[],lit=[],drums=[],paper=[],nature=urbanNature(hasTrees),xyz=[],rgb=[],index=[],panels=[],uv=[],groundUV=[]
  job.group=group
  group.userData.sector={x:spec.x,z:spec.z}
  const tint=new T.Color(),transform=new T.Object3D(),close=[]
  const posts=[],parts=new Map()
  function box(x,y,z,w,h,d,color,store=batch){
    if(store===batch&&h<=.52&&w>=.91&&d>=.91)shared.walk.add(group,x,z,w,d,y+h*.5)
    store.push([x,y,z,w,h,d,color])
  }
  function light(x,y,z,w,h,d,color){box(x,y,z,w,h,d,color,lit)}
  function detail(x,y,z,w,h,d,color){box(x,y,z,w,h,d,color,close)}
  function brace(x,y,z,length,h,d,color,angle){close.push([x,y,z,length,h,d,color,angle])}
  const round=(x,y,z,w,h,d,c,onSide=false)=>drums.push([x,y,z,onSide?h:w,onSide?w:h,d,c,onSide?Math.PI/2:0])
  const bays=districtBays({group,box,light,detail,brace,sign,quad,shared})
  const services=sectorDisplays(group,shared,box,light),{board}=services
  const movingRows=[]
  function moving(x,y,z,w,h,d,color,reach,period,phase){
    movingRows.push([lit.length,reach,Math.PI*2/period,phase])
    light(x,y,z,w,h,d,color)
  }
  const beam=(a,b,c,d,z,r,paint)=>batch.push([(a+c)*.5,(b+d)*.5,z,hypot(c-a,d-b),r,r,paint,Math.atan2(d-b,c-a)])
  function ribbon(x,z,u,v,r,y,c){
    tint.setHex(c)
    const first=xyz.length/3
    for(const [a,b] of [[x,z-r],[x,z+r],[u,v+r],[u,v-r]]){
      xyz.push(a,y,b);groundUV.push(a/10,b/10);rgb.push(tint.r,tint.g,tint.b)
    }
    index.push(first,first+1,first+2,first,first+2,first+3)
  }
  function tri(a,b,c,color){
    tint.setHex(color)
    const first=xyz.length/3
    for(const [x,y,z] of [a,b,c]){
      xyz.push(x,y,z);groundUV.push(x/10,z/10);rgb.push(tint.r,tint.g,tint.b)
    }
    index.push(first,first+1,first+2)
  }
  const incline=(x,y,z,w,h,d,c,pitch)=>batch.push([x,y,z,w,h,d,c,0,pitch])
  const arc=(x,y,z,w,h,d,c,yaw)=>batch.push([x,y,z,w,h,d,c,0,0,yaw])
  const animate=fn=>(group.userData.effects??=[]).push(fn)
  const livePanels=[]
  function panel(x,y,z,w,h,label,yaw=0,theme='blue',pitch=0,op){

    const ink=shared.signs.ink?.get(label)
    if(ink&&!pitch)recordSign(group.userData.lettering??=[],x,y,z,w,h,yaw,ink)
    if(op)livePanels.push({op,label,current:label,offset:uv.length,close:ink&&!pitch?group.userData.lettering.at(-1):null})
    printPanel(shared.signs,panels,uv,x,y,z,w,h,label,yaw,pitch)
    const dx=Math.cos(yaw)*w,dz=-Math.sin(yaw)*w
    const trim={red:0xff6849,green:0x89e1bc,gold:0xffc66a,blue:0x73eafd,ink:0x415362}[theme]
    if(trim&&h>1)light(x,y-h*.5,z,Math.abs(dx)+.04,.042,Math.abs(dz)+.04,trim)
  }
  const trackBox=(x,y,z,w,h,d,c,pitch,yaw,glow=false)=>(glow?lit:batch).push([x,y,z,w,h,d,c,0,pitch,yaw])
  const frames=[]
  function beginFrame(){
    const first=batch.length
    return (x,y,z,width)=>{
      const frame={x,y,z,width,first,count:batch.length-first,hidden:false,face:panels.slice(-18)}
      livePanels.at(-1).frame=frame
      frames.push(frame)
    }
  }
  const kit={beginFrame,trackBox,box,detail,light,quad,beam,round,board,moving,ribbon,brace,sign,bays,panel,tri,incline,arc,animate,group,shared}
  function sign(x,y,z,w,h,label,side=0){
    if(!side){
      sign(x,y,z,w,h,label,1)
      sign(x,y,z,w,h,label==='環西快速　↑　北投'?'環西快速　↑　商港':label,-1)
      return
    }
    panel(x,y,z,w,h,label,side>0?0:Math.PI,null)
  }
  function quad(x,z,w,d,f,color){
    const i=xyz.length/3
    tint.setHex(color)
    for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
      const a=x+w*u/2,b=z+d*v/2
      groundUV.push(a/10,b/10)
      xyz.push(a,typeof f==='number'?f:f(a,b),b);rgb.push(tint.r,tint.g,tint.b)
    }
    index.push(i,i+1,i+2,i,i+2,i+3)
    if(w>=.91&&d>=.91&&!(typeof f==='number'&&f<=.028&&f>=-.06)){
      const n=i*3
      shared.walk.add(group,x,z,w,d,xyz[n+1],xyz[n+4],xyz[n+7],xyz[n+10])
    }
  }
  function concourse(x,z){
    stationCanopy(x,z,{box,light,detail,brace,quad,board})
    // Interior wayfinding is visible after walking through either entrance.
    for(const s of [-1,1])for(const end of [-1,1])box(x+s*5.26,6.95,z+end*(end===1?22.02:20.85),.076,1.02,.084,0x435151)
    // Lamps and ticket windows are attached to the hall and its two solid counters.
    for(let i=-5;i<=5;i++){
      box(x+i*4,7.7,z,.19,.59,38,0x655650)
      light(x+i*4,7.32,z,.36,.14,29,0xffe6bb)
      if(i%2)for(const s of [-1,1]){
        box(x+i*4,3.5,z+s*19.51,2.9,4.25,.18,0x2c434c)
        for(const y of [2.9,4.2])light(x+i*4,y,z+s*19.63,2.7,.16,.11,0xffca7c)
      }
    }
    for(const s of [-1,1]){
      sign(x,5.3,z+s*10,10.2,1.75,s<0?'轉乘公車　↑':'高鐵　台鐵　捷運')
      for(const k of [-1,1]){
        box(x+k*4,6.86,z+s*10,.06,1.93,.06,0x635644)
        const u=x+7*k
        box(u,1.64,z+s*3.02,4.78,1.82,.06,0x244456)
        for(let i=-1;i<=1;i++){
          light(u+i*1.51,1.44,z+s*3.07,.96,.79,.05,0x7ec0cb)
          box(u+i*1.51,1,z+s*3.12,.93,.16,.25,0x1c363d)
        }
        sign(u,2.39,z+s*3.14,4.76,.78,k<0?'自動售票':'服務臺',s)
        light(x+k*1.69,.018,z+s*10,.22,.02,18,0xdbac42)
        for(let j=-3;j<=3;j++){
          light(x+k*24.29,3.09,z+j*5,.08,1.46,.22,0xffd083)
        }
      }
    }
    for(let k=-4;k<=4;k++)quad(x,z+k*4,48,.08,.008,0x464748)
  }
  for(const [x,z,w,d,tint] of spec.land){
    if(++work%32===0)yield
    landFace(quad,x,z,w,d,tint)
    if(tint===0x456446||tint===0x57725a)nature.meadow(x,z,w,d,tint,xyz,rgb)
  }
  for(const r of spec.roads){
    if(++work%32===0)yield
    const {x,z,w,type,across,length,phase,interior}=r,runway=type==='runway',express=type==='express'||type==='flyover'||type==='slip'
    const base=roadBase(r)
    function band(offset,width,h,color,len=length,advance=0){
      const a=x+(across?advance:offset),b=z+(across?offset:advance)
      gradedQuad(quad,a,b,across?len:width,across?width:len,(a,b)=>base(a,b)+h+(type==='ridge'?.095:0),color)
    }
    const y=base(x,z),top=across?.016:.006
    if(!runway&&type!=='bridge'&&!express&&type!=='hill'&&type!=='tunnel'&&type!=='parking'){
      band(0,w+4,-.023,0x878278)
      // The pavement reaches the shopfronts, including the station and
      // scooter bays six metres from the kerb. Keep the campus turf intact.
      const campus=x>=-96&&x<=288&&z>=352&&z<=840
      if(!campus&&interior&&abs(y)<.03&&(type==='road'||type==='boulevard'||type==='oneway')){
        const sidewalk=x< -448&&z>=-192&&z<=288?0x927060:0x9d9586
        band(0,w+17.4,across?-.037:-.04,sidewalk)
        for(const s of [-1,1]){
          band(s*(w/2+2.1),.33,-.021,0xbca058)
          band(s*(w/2+1.87),.045,-.019,0x584e44)
          band(s*(w/2+.58),.44,-.018,0x67696b)
          // Tactile warning pads, expansion joints and service covers
          // at individual curb cuts. Keep below the raised crossing paint.
          if(length>7&&phase%3===0){
            const ux=s*(w/2+2.1)
            band(ux,.67,-.015,0xb68e47,.68,-2)
            for(let n=-2;n<=2;n++)band(ux+n*.117,.051,-.011,0xe6bb6d,.52,-2)
            band(s*(w/2+3.35),.85,-.027,0x454746,1.02,2.3)
            band(s*(w/2+3.35),.74,-.024,0x60625c,.92,2.3)
            for(let n=-1;n<=1;n++)band(s*(w/2+3.35),.58,-.018,0x40443e,.039,2.3+n*.21)
          }
          if(phase%4===2){
            band(s*(w/2+.58),.38,.007,0x272d31,1.2)
            for(let i=-3;i<=3;i++)band(s*(w/2+.58),.37,.014,0x727370,.043,i*.16)
          }
        }
      }
    }
    band(0,w,top,runway?0x484b52:type==='trail'?0x806952:0x33383f)
    // Inset repair seams and dual tyre polish, below painted lane markings.
    if(!runway&&type!=='trail'&&w>=8&&length>4){
      const lane=w*.24*(phase%2?1:-1)
      if(interior&&length>=36&&length<=161&&abs(y)<.05&&(type==='road'||type==='boulevard'||type==='oneway')){
        for(const side of [-1,1]){
          const u=side*(w/2+.24)*.82
          band(u,1.12,top+.002,0x2a3036,3.52)
          band(u,.78,top+.003,0x212832,2.8)
          band(u,.35,top+.004,0x101a21,.63)
          for(let j=-2;j<=2;j++)band(u,.32,top+.005,0x616969,.042,j*.105)
        }
      }
      if(phase%5===1){
        band(lane,2.46,top+.001,0x292f36,3.52)
        band(lane,2.34,top+.002,0x414349,3.38)
      }
      if(phase%3!==1)for(const side of [-1,1])band(lane+side*.78,.32,top+.003,0x30353b)
      if((express||type==='bridge')&&phase%3===0){
        band(0,w,top+.004,0x151a20,.22)
        for(const n of [-1,1])band(0,w,top+.005,0x7d8083,.043,n*.068)
      }
    }
    if(type==='hill'||type==='ridge'){
      // Moss verge, storm ditch, reflective edge studs and painted rumble
      // strips. Follow the same gradient as the road, including hairpins.
      for(const dir of [-1,1]){
        const bend=across&&(x<656||x>926)
        band(dir*(w/2+.48),1.04,-.013,0x817960)
        band(dir*(w/2+.08),.21,.024,0x384036)
        if(phase%3===0)band(dir*(w/2-.51),.16,.055,0xf9c035,.19)
        if(bend&&phase%4===1)for(const t of [-.52,0,.52])band(dir*(w*.23),3.25,.042,0xe2d5a2,.136,t)
        const px=x+(across?0:dir*8.6),pz=z+(across?dir*8.6:0)
        if(!bend&&across&&phase%2===0){
          const shade=Math.sin(x*.19+z*1.3+dir)
          for(let i=0;i<3;i++){
            const ax=px+i*1.27-1.3,az=pz+dir*(i+shade)
            nature.verge(ax,az,i,shade)
          }
        }
      }
    }
    if(type==='bank'){
      nature.bank(r)
      if(x===-217&&!across){
        // Riveted loading aprons on both sides of the port service road.
        // Keep the bank beside the boarding lane open for watercraft.
        for(const side of [-1,1]){
          const width=side===1?6.55:26
          band(side*(6+width/2),width,-.016,phase%3?0x6c6862:0x686663)
          band(side*(6+width/2),width,-.003,0x373d43,.069)
          band(side*6.29,.119,.029,0xffc862)
          if(phase%4!==0)band(side*6.56,.09,.029,0xe8daa1)
        }
        band(-16,1.63,.016,0x57666b)
        band(-16,.085,.019,0xddcc8c,length*.57)
        if(phase%4===1){
          band(-10.52,5.4,.028,0xd5b16a,.153)
          band(-23.1,9.7,.028,0xceba93,.163)
          for(let k=-3;k<=3;k++)band(12.63,.481,.03,k%2?0x383631:0xedb540,length/7-.015,k*length/7)
        }
      }
      // Riverside two-way cycle track and the painted separation strip.
      band(9.4,3.9,-.019,0x955448)
      band(7.45,.16,.005,0xe8d5ac)
      band(9.4,.081,.006,0xfdf6ca,length*.44)
      if(phase%5===2){
        for(const dir of [-1,1]){
          band(9.4+dir,.083,.025,0xf2ecda,1.35)
          for(let k=0;k<5;k++)band(9.4+dir,.1+.12*k,.026,0xf2ecda,.095,dir*(.8-k*.09))
        }
      }
    }
    if(type==='airstrip'){
      for(const s of [-1,1]){
        light(x+(across?0:s*16.9),y+.14,z+(across?s*14.4:0),.35,.18,.35,0x89dfff)
        if(across?x<345||x>1383:z< -1112||z> -292)for(let j=1;j<=5;j++)band(s*2.4*j,1.35,.041,0xf1edd4,length*.95)
      }
    }
    if(runway){
      if(phase===0)bays.runway(x-length/2,z,1)
      if(x+length/2>939)bays.runway(x+length/2,z,-1)
      if(phase%3===0)band(0,w-.42,.032,0x353b43,.068)
    }
    if(type==='taxiway'||type==='apron'){
      band(0,.25,top+.028,0xf6bf45)
      for(const s of [-1,1]){
        light(x+(across?0:s*(w/2-.56)),y+.095,z+(across?s*(w/2-.56):0),.2,.115,.2,0x5bcdff)
        band(s*(w/2-.93),.1,top+.026,0xf6bf45)
      }
    }
    const {stripe,crossing,clear}=roadPaint(r,band,y)
    if(x>288&&z>=192&&z<=528&&(type==='road'||type==='boulevard')){
      if(phase>0){
        for(const side of [-1,1]){
          stripe(side*(w/2+.85),1.72,.025,0x85857b)
          stripe(side*(w/2+.14),.15,.04,phase%6<4?0xbb412a:0xe2c68a)
          stripe(side*(w/2+1.82),.21,.036,0x494e50)
          if(clear&&phase%5===2){
            band(side*(w/2+2.8),1.9,.024,0x42474e,length-.4)
            for(let k=-3;k<=3;k++)band(side*(w/2+2.8),1.9,.035,0xe5d5ac,.09,k*1.12)
          }
        }
      }
      if(clear&&phase===2){
        for(const side of [-1,1]){
          band(side*w*.255,.27,.048,0xf0ece0,3.6)
          for(let i=0;i<6;i++)band(side*w*.255,.2+i*.28,.049,0xf0ece0,.27,side*(2.4-i*.25))
        }
      }
    }
    if(type==='road'&&interior&&length>=7&&abs(y)<.05){
      for(const side of [-1,1]){
        const offset=side*(w/2+.18)
        stripe(offset,.28,.043,phase%4===1?0xe4ddd0:0x948d82)
        if(clear&&phase%3===1)band(side*(w/2+1),1.56,.032,0x716f6b,.07)
      }
    }
    if(type==='road'&&abs(y)<.05&&length>7){
      if(crossing){
        for(let i=-5;i<=5;i++)band(i,.52,.056,0xdcd9c8,2.25)
        band(-w/4,w*.41,.054,0xf7f3df,.21,2.2)
      }
      if(clear&&phase%4===1){
        band(w*.44,.26,.037,0x1d2529,1.42)
        for(let j=-3;j<=3;j++)band(w*.44,.235,.048,0x636970,.048,j*.17)
      }
    }
    if(type!=='trail'){
      if(runway?x>315&&x<905:type!=='taxiway'&&type!=='apron'&&type!=='parking'&&(interior||express||type==='bridge'||type==='hill')){
        if(!crossing)stripe(0,runway?.52:.16,top+.025,runway?0xf0ecdc:0xdda349,length*.57)
        if(express||type==='boulevard')for(const s of [-1,1])stripe(s*w/4,.15,top+.022,0xfff1de,length*.49)
      }
      for(const s of [-1,1]){
        stripe(s*(w/2-.52),.11,top+.019,0xbabbb6)
        if(runway)light(x,y+.1,z+s*(w/2-.3),.22,.15,.22,0xffeca9)
      }
    }
    if((type==='road'||type==='boulevard')&&phase>0&&length>6){
      // Alternate signed parking strips and gutter runs between crossings.
      const side=across?1:-1
      if(clear&&phase>=3&&phase<8&&phase%2===1&&x>300&&z<144){
        band(side*(w/2+2.86),2.48,.015,0x52565b,length-.65)
        for(let j=-2;j<=2;j++)band(side*(w/2+2.86),2.46,.032,0xdadcd6,.082,(length-.83)*j/4)
      }
      if(phase%4===2)stripe(-side*(w/2-.24),.131,.034,0xd04f35)
    }
    if(type==='bridge'||express){
      // Slab edges on the ramps, including their underside silhouette.
      if(type==='bridge'&&across)for(let u=-240;u<=-96;u+=24){
        if(u<x-length/2||u>=x+length/2)continue
        box(u,y+.012,z,.34,.026,17.4,0x343d47)
        for(const side of [-1,1])box(u+side*.116,y+.028,z,.063,.009,17.4,0xa0a8af)
        box(u,y-.99,z,.43,.59,17,0x424958)
      }
      const h=express?.91:.76
      const rise=type==='slip'?base(x,z+length/2)-base(x,z-length/2):type==='flyover'?base(x+length/2,z)-base(x-length/2,z):across?bridgeY(x+length/2)-bridgeY(x-length/2):expressY(z+length/2)-expressY(z-length/2)
      const angle=Math.atan2(rise,length)
      // The tilted pavement is single-sided. Fill the span between its
      // fascias with a soffit at the same height as traceDeck.
      if(rise){
        const length3=hypot(length,rise)+.013
        batch.push([x,y-h*.5-.006,z,across?length3:w-.76,h-.024,across?w-.76:length3,0x666c6e,across?angle:0,across?0:-angle])
        if(y>2.5)for(const s of [-1,1]){
          const u=x+(across?0:s*4),v=z+(across?s*4:0)
          lit.push([u,y-h+.001,v,across?2.6:.14,.026,across?.14:2.6,0xffebc3,across?angle:0,across?0:-angle])
          const a=x+(across?0:s*(w/2+.014)),b=z+(across?s*(w/2+.014):0)
          batch.push([a,y-h*.48,b,across?length3:.05,.18,across?.05:length3,0x273236,across?angle:0,across?0:-angle])
          for(let i=-3;i<=3;i++){
            const k=i*length/7
            lit.push([a+(across?k:.03*s),y-h*.48+k*rise/length,b+(across?.03*s:k),across?.62:.025,.13,across?.025:.62,0xe2ad57,across?angle:0,across?0:-angle])
          }
        }
      }
      // Light the pedestrian crossing beneath each high abutment.
      // Both walking clearances and the water under the bridge stay open.
      const dry=express||x> -107||x< -204
      if(y>2.95&&dry){
        const line=(u,tint,wide=1,len=length,dy=.002)=>quad(x+(across?0:u),z+(across?u:0),across?len:wide,across?wide:len,dy,tint)
        line(0,0x42484c,w-.72,length,-.036)
        const wharf=!express&&x> -96&&x< -36
        if(wharf||express&&Math.abs(z%96)>16){
          const stripe=wharf?0xb4864a:0x619491
          for(const side of [-1,1]){
            line(side*4.64,0x555f5c,2.38,length,-.016)
            line(side*3.59,stripe,.136)
            line(side*4.68,0xd1d0bc,.118,length*.56)
            line(side*6.67,0xbbbaa7,1.14,.124)
            line(side*7.57,0x2a3337,.208)
          }
        }
        if(y>5.9){
          // Soffit channels follow the span. Leave the maintenance lane,
          // navigation channel and the clearance round each pier open.
          const ceiling=y-h
          if(!rise)for(const side of [-1,1]){
            const edge=side*(w*.5-1.35),ink=express?0x6ed5d3:0xe0ad65
            const strip=(p,level,thickness,height,run,c,fn=box)=>
              fn(x+(across?0:p),ceiling-level,z+(across?p:0),across?run:thickness,height,across?thickness:run,c)
            strip(edge,.213,1.42,.424,length,0x313e49)
            strip(edge,.43,.136,.025,length*.872,ink,light)
            for(let j=0;j<3;j++)strip(edge+side*(.16+j*.177),.449,.079,.068,length,0x816f5e,detail)
            for(const offset of [-2.63,2.63]){
              const run=2.58,dip=.37
              batch.push([x+(across?offset:edge-side*1.336),ceiling-.245,z+(across?edge-side*1.336:offset),
                across?.21:run,.127,across?run:.21,0x9aa2aa,across?0:side*dip/run,across?-side*dip/run:0])
            }
          }
          box(x,y-h-.122,z,across?.283:w-.94,.242,across?w-.94:.283,0x484d55)
          for(const s of [-1,1]){
            const u=x+(across?0:s*4.2),v=z+(across?s*4.2:0)
            box(u,y-h-.272,v,across?.413:2.89,.119,across?2.89:.413,0x233346)
            light(u,y-h-.339,v,across?.266:2.68,.027,across?2.68:.266,phase%3?0xffedcf:0x97eeea)
          }
        }
      }
      for(const sign of [-1,1]){
        const a=x+(across?0:sign*(w/2-.21)),b=z+(across?sign*(w/2-.21):0)
        const span=hypot(length,rise)+.024
        batch.push([a,y-h*.5,b,across?span:.42,h,across?.42:span,0x535861,across?angle:0,across?0:-angle])
        if(rise){
          batch.push([a,y-h*.42,b,across?span:.18,.412,across?.18:span,0x455259,across?angle:0,across?0:-angle])
        }
        light(a,y+.44,b,.33,.13,.33,0xffb559)
      }
    }
  }
  function plant(a){
    if(a.kind==='tree')nature.tree(a)
    if(a.kind==='treeBase')nature.core(a)
    if(a.kind==='quayRope')for(const s of [-1,1])nature.mooring(-107.11,a.z+s*4.29,-1,true)
    if(a.kind==='pier'){
      const bank=a.west?1:-1
      for(const s of [-1,1])nature.mooring(a.x+bank*1.29,a.z+4.89*s,bank)
    }
  }
  // Stage the real cutout canopy before expensive facade work. Both the
  // temporary and final draw use this same geometry and alpha-test texture.
  if(earlyTrees){
    for(const a of spec.features){
      plant(a)
      if(a.kind==='tree')yield
    }
    yield* nature.stream(group,shared.nature,{xyz,rgb,index,groundUV})
    job.canopy=group.children.at(-1)
    if(spec.cover)spec.cover.add(new T.Mesh(job.canopy.geometry,shared.nature))
  }
  let slice=performance.now()
  for(const boxSpec of spec.boxes){
    const b=sourceLot(boxSpec)
    if(b.airliner||b.hidden||b.style==='treeTrunk')continue
    if(performance.now()-slice>=.45){yield;slice=performance.now()}
    if(b.style==='crate'&&regionAt(b.x,b.z).tag==='port'){
      const {x,z,h,w,d}=b
      for(let k=0;k<h;k+=3){
        const c=[0xa85036,0x126c74,0xd59944,0x52657b,0x8eaaa3][Math.abs(x+z+k)%5]
        box(x,k+1.49,z,w,2.98,d,c)
        for(const s of [-1,1]){
          box(x,k+2.93,z+s*d/2,w,.14,.12,0x303d42)
          for(let u=-8;u<=8;u++)detail(x+u,k+1.46,z+s*(d/2+.04),.12,2.84,.12,0x5c6569)
          detail(x+s*(w/2+.03),k+1.46,z,.11,2.84,.16,0x354451)
        }
      }
      continue
    }
    if(b.paint!=null){
      ;(b.glow?light:box)(b.x,b.base+b.h/2,b.z,b.w,b.h,b.d,b.paint)
      continue
    }
    const {x,z,w,h,d,base,style}=b,y=base+h
    if(style==='tile'&&z===-480&&d===174){cutWall(b,kit);continue}
    if(style==='deck'&&x===96&&z===-480){cutDeck(b,kit);continue}
    if(b.series!=null&&structure(b,kit))continue
    // The counter mesh shares the roof's cell, including across a sector boundary.
    if(style==='stallCounter'||style==='stallRack')continue
    if(style==='concrete'&&base===0&&((x===-448&&h===7.1)||((x===-84||x===-236)&&h===6))){
      box(x,.882,z,w+.047,1.764,d+.047,0x273846)
      for(let k=0;k<3;k++)light(x,.445+k*.396,z,w+.061,.106,d+.061,0xf3b95e)
      box(x,h-.924,z,w+.085,.473,d+.085,0x3e5556)
      // A pair of forked capitals carries the cantilevered edge girders.
      for(const side of [-1,1]){
        const span=x===-448?4.7:3.4,dy=1.07,angle=side*Math.atan2(dy,span)
        const along=x===-448,len=hypot(span,dy),u=side*(span*.5+.54)
        batch.push([x+(along?u:0),h-.726,z+(along?0:u),along?len:1.03,.41,along?1.03:len,0x768087,along?angle:0,along?0:-angle])
        for(let j=0;j<3;j++)detail(x+side*(w/2+.018),2.31,z+(j-1)*.35,.062,1.27,.134,0x515863)
      }
      for(const side of [-1,1])light(x+side*(w/2+.032),3.145,z,.081,2.217,.104,0x80dfd2)
    }
    if(style==='stationRail'){
      const along=d>w,span=max(w,d),n=ceil(span/2.4)
      const beam=(u,y,len,height,width,c,put=box)=>put(x+(along?0:u),y,z+(along?u:0),
        along?width:len,height,along?len:width,c)
      beam(0,.145,span,.29,.4,0x9d9b90)
      beam(0,.313,span,.046,.39,0xd7cfb7)
      for(const level of [.51,.81,1.11])beam(0,level,span,.055,.065,0x325c63)
      beam(0,h-.043,span,.086,.16,0x729196)
      for(let i=0;i<=n;i++){
        const u=(span-.13)*(i/n-.5)
        beam(u,.767,.114,.862,.13,0x234751)
        if(i%3===0||i===n)beam(u,1.035,.123,.105,.143,0xffbb4f,light)
        if(i<n)for(let j=1;j<6;j++)beam(u+(span-.13)*j/(6*n),.767,.029,.862,.034,0x476a73,detail)
      }
      continue
    }
    if(style==='rail'&&x<0){
      const delta=bridgeY(x+w/2)-bridgeY(x-w/2),incline=Math.atan2(delta,w)
      batch.push([x,base+h/2,z,hypot(w,delta)+.023,h,d,0x707c84,incline])
      batch.push([x,base+h,z,hypot(w,delta)+.023,.081,d+.057,0xb8c8c8,incline])
      continue
    }
    if(style==='pylon'){
      // Fan stays attach to the rail, outside the driving lane. Retain
      // the clear channel below the deck for boat traffic.
      for(const side of [-1,1])for(let i=1;i<=6;i++){
        const span=side*(5+i*5.6),rise=4.75+i*.8
        batch.push([x+span/2,13.92+rise/2,z,hypot(span,rise),.093,.093,0xf4f4d6,-Math.atan(rise/span)])
        light(x+span,13.92,z,.2,.17,.26,0x68f0d7)
      }
      light(x,24.27,z,w+.05,.13,d+.06,0xff6451)
      for(const h of [14.2,19.2,23.2])box(x,h,z,w+.16,.36,d+.16,0xd2d8d9)
    }
    if(style==='streetPole'){
      const post={id:b.post,x,y:base,z,parts:[],tilt:0,yaw:0}
      posts.push(post)
      const starts=[batch.length,close.length,lit.length]
      if(b.garden){
        box(x,base+h*.5,z,w,h,d,0x442923)
        box(x,base+.16,z,.31,.32,.31,0x51493e)
        light(x,y-.36,z,.53,.57,.53,0xffbc67)
        for(const sign of [-1,1])box(x,y-.36+sign*.315,z,.62,.08,.62,0x493733)
        for(const side of [-1,1])for(const end of [-1,1])detail(x+.263*side,y-.36,z+.263*end,.036,.58,.036,0x543424)
      }else{
      box(x,base+h/2,z,w,h,d,0x575b58)
      detail(x,base+.31,z,.19,.62,.19,0x293c43)
      detail(x,base+1.24,z,.142,.21,.142,0xd9bb76)
      light(x,y+.04,z,.52,.16,.52,0xffdfa0)
      // Integrated luminaire, ambient light sensor and service indicator.
      detail(x,y+.174,z,.43,.094,.43,0x405263)
      detail(x,y-.198,z,.158,.29,.158,0x323942)
      detail(x,base+1.673,z,.142,.338,.148,0x273e44)
      light(x,base+1.726,z,.151,.036,.156,0x99d7cf)
      }
      for(const [j,rows] of [batch,close,lit].entries())
        for(let i=starts[j];i<rows.length;i++)parts.set(rows[i],post)
      continue
    }
    if(style==='rail'&&x>=645&&z>=576){
      // Breaks in the retaining wall line up with the mountain hairpins.
      for(const k of w===12?[-4,0,4]:x%4?[0]:[]){
        detail(x+k,y-.31,z,.145,.66,.34,0x555c57)
        light(x+k,y-.103,z-.163,.21,.127,.041,0xffbd40)
      }
      detail(x,y-.35,z-.152,w,.12,.038,0x444b46)
    }
    if(industrialEquipment(b,box,detail,light,quad,sign))continue
    if(style==='factory'&&base===8)board(x,6.91,z+d/2+.18,9.28,11)
    if(style==='glass'&&w>200){
      board(x-22,4.46,z-7.28,11.76,2,-1)
      board(x+21,4.46,z-7.28,11.76,3,-1)
      board(x+3,4.73,z+7.24,11.1,9,1,.64)
    }
    if(bays.draw(b))continue
    if(style==='awning'){
      box(x,y-h/2,z,w,h,d,0x453f39)
      continue
    }
    box(x,base+h/2,z,w,h,d,palette[style]??0x756759)
    if(style==='stall'){
      // Two rows flank the market. The front counter, lanterns and
      // cross-street lettering face the pedestrian aisle in both rows.
      const kit=stallPlan(x,z),{front,seed,type,counter:c}=kit
      const name=menus[kit.menu]
      const tint=[0xff853a,0xffcf84,0xf04c37,0xa0dfb9][type]
      const cloth=[0x933529,0x243f59,0x9e5426,0x2c635b][type]
      const pale=[0xf0c084,0xeee0c3,0xfed38d,0xe3e4cb][type]
      const edge=c.x+front*c.w/2,bar=c.x
      marketRoof(kit,x,z,cloth,pale,{box,detail,brace,light,round,sign})
      foodCart(kit,x,z,cloth,pale,{box,detail,light,brace,round})
      box(bar,.34,z,c.w-.046,.68,c.d-.04,cloth)
      box(edge,.064,z,.082,.112,c.d,0x3f3937)
      box(bar,c.h-.04,z,c.w,.08,c.d,0xb6aea0)
      // Low passing shelf in the centre. Store hot food at the ends, clear
      // of both the host's face and the handover animation.
      box(bar,.782,z,.76,.044,1.57,0xd8b383)
      detail(edge-front*.061,.808,z,.059,.037,1.57,0x815a42)
      for(const side of [-1,1])detail(bar,.818,z+side*.744,.76,.048,.048,0x795337)
      for(let k=-2;k<=2;k++){
        const lip=type===0?.16:type===1?.35:type===2?.21:.27
        box(x+front*2.49,kit.height-.211,z+k*kit.depth/5,.083,lip+(k%2?.12:0),kit.depth/5-.008,type===2||k%2?cloth:pale)
        detail(x+k*.97,2.728,z+2.78,.485,.343,.048,pale)
        detail(edge,.377,z+k*.97,.055,.581,.034,0xc88d4d)
      }
      box(x+front*2.167,2.335,z,.089,.306,1.716,0x263139)
      for(const s of [-1,1]){
        box(x-front*1.4,2.17,z+s*2.2,.04,1,.04,0x4c443a)
        paper.push([x-front*1.4,1.95,z+s*2.2,.48,.65,.48,tint])
        box(bar,1.717,z+s*2.36,.071,1.955,.071,0x343631)
        detail(x+front*2.155,2.558,z+s*.746,.065,.162,.056,0x2c4140)
        detail(bar,2.24,z+s*2.13,.335,.078,.33,0x533b34)
        paper.push([bar,1.992,z+s*2.13,.298,.431,.304,tint])
        detail(bar,1.748,z+s*2.13,.287,.076,.272,0x513b32)
      }
      // Products are in the near material batch. The larger pans,
      // serving shelf and awning remain visible all the way up the lane.
      for(const k of [-1,1]){
        const v=z+k*1.428,tray=bar+front*.245
        box(tray,.817,v,.35,.114,1.024,type===1?0x949da0:0x5b4736)
        detail(tray,.877,v,.33,.031,.99,type===1?0x985434:0x40332a)
        if(type===1){
          detail(tray,.969,v,.337,.16,.59,0xb6c1bf)
          detail(tray,1.05,v,.295,.036,.51,0xccad72)
          detail(tray-.04,1.081,v+.09,.16,.033,.21,0x7a903f)
          for(const i of [-1,1])brace(tray,1.164,v+k*(.222+i*.026),.27,.019,.016,0xd7bf8d,1.16)
        }else for(let n=-1;n<=1;n++){
          const pos=v+n*.316,h=.128+.032*Math.sin(n*3+k+seed)
          if(type===3){
            detail(tray,.976,pos,.173,.187,.173,[0xb77841,0xe4cb9b,0x778859][n+1])
            detail(tray,1.076,pos,.193,.019,.19,pale)
            brace(tray,1.104,pos+.062*k,.116,.017,.018,0x712829,1.31)
          }else if(type===2){
            detail(tray,.959,pos,.431,.026,.024,0xf5cf89)
            for(const s of [-1,1])detail(tray+.081*s,.962,pos,.144,h,.19,s===1?0xcef0aa:0xdb7d34)
          }else{
            detail(tray,.894+h/2,pos,.309,h,.238,n===0?0xb96a27:0xeda241)
            brace(tray,.90+h,pos,.164,.059,.144,0xf8c369,(k-n)*.26)
          }
        }
      }
      for(const s of [-1,1]){
        box(x,2.625,z+s*(kit.depth/2-.077),3.45,.55,.212,0x493836)
        sign(x,2.625,z+s*(kit.depth/2+.039),3.38,.515,name,s)
      }
      const shade=(seed*29+floor(seed/7))%11<4
      const fascia=shade?3.84:2.64
      for(const s of [-1,1]){
        box(x+front*(fascia-.178),2.683,z+s*1.235,.332,.097,.074,0x555659)
        box(edge+front*.046,.388,z+s*.885,.19,.18,.063,0x754d37)
      }
      for(const [offset,level,width,height,text] of [[fascia,2.762,3.07,.506,name],[2.218,.399,2.04,.318,orders[kit.menu]]]){
        box(x+front*(offset-.066),level,z,.118,height+.052,width+.092,0x493836)
        const start=panels.length
        sign(x,level,z,width,height,text,1)
        for(let i=start;i<panels.length;i+=3){
          panels[i+2]=z-front*(panels[i]-x)
          panels[i]=x+front*offset
        }
      }
    }
    if(style==='table'){
      for(const s of [-1,1]){
        detail(x+s*.43,.82,z,.34,.14,.34,0xf7e9cc)
        detail(x+s*.43,.893,z,.28,.024,.28,0xc07e4f)
      }
      detail(x,.924,z+.67,.17,.36,.17,0x885e3b)
    }
  }
  for(const a of spec.features){
    const {kind,x,y,z}=a
    if(kind!=='tree'||++work%3===0)yield
    if(!earlyTrees)plant(a)
    if(kind==='explore')explorationArt(a,kit)
    if(kind==='trail')trailArt(a,kit)
    if(kind==='ring')ringArt(a,kit)
    if(kind==='outpost')postArt(a,kit)
    if(kind==='frontier'){
      if(a.part==='fence'||a.part==='checkpoint')renderPerimeter(a,kit)
      else frontierArt(a,kit)
    }
    if(kind==='apronService')renderService(a,kit)
    if(kind==='neo')drawNeo(a,kit)
    if(kind==='campaign'||kind==='beipingPlaza')drawCampaign(a,kit)
    if(kind==='campus')drawCampus(a,kit)
    if(kind==='street')drawStreet(a,kit)
    if(kind==='plaza')drawPlaza(a,kit)
    if(kind==='parkIndustry')drawParkIndustry(a,kit)
    if(kind==='rides')drawRides(a,kit)
    if(kind==='stunts')drawStunts(a,kit)
    if(kind==='arcade')drawArcade(a,kit)
    if(kind==='arena')drawArena(a,kit)
    if(kind==='airliner'){
      for(const _ of prepareAirliner())yield
      drawAirliner(group,light,quad,sign,{xyz,rgb,index,groundUV})
    }
    if(kind==='tree'){
      // Small fallen leaves and new growth inside the planter. These use
      // the sector's existing opaque ground pass, without extra draws.
      const {x,y,z,scale}=a
      if(y===0){
        const r=.49*Math.min(scale,1.3),seed=x*2.53+z*.59
        for(let j=0;j<9;j++){
          const b=seed+j*2.4,u=Math.cos(b),v=Math.sin(b)
          const t=r*(.71+.27*Math.cos(17*b)),X=x+u*t,Z=z+v*t
          const tip=.053+(j%3?.01+.022*v:.147+.105*u)
          const leaf=j%3?(j%2?0x9e6c33:0xb59440):0x70923e
          tri([X-v*.04,.038,Z+u*.04],[X+.12*u,tip,Z+.12*v],[X+v*.04,.038,Z-u*.04],leaf)
        }
      }
    }
    if(kind==='sign'){
      const station=a.label==='臺北車站　南出口'
      const gate=a.label.startsWith('士林')||a.label.startsWith('西門')
      if(station)concourse(x,z-20)
      if(gate){
        const red=a.label.startsWith('士林')
        if(red){
          board(x,4.05,z-29,8.13,8,-1)
          board(x,4.05,z-29+.18,8.13,8)
          for(const side of [-1,1])box(x+side*3.61,4.85,z-29,.065,.964,.064,0x3e4045)
          // Non-slip centre tiles, trench drains and a string of lanterns
          // along the pedestrian aisle between both rows of vendors.
          quad(x,z-30,17.96,59,.005,0x786d66)
          for(let i=0;i<28;i++){
            const v=z-2-i*2
            quad(x,v,17.96,.057,.013,0x423d3c)
            for(const side of [-1,1]){
              quad(x+side*7.315,v,.31,1.9,.018,0x454448)
              quad(x+side*6.93,v,.063,1.96,.017,0xc8b893)
              if(i%2)quad(x+side*5.88,v,.47,.47,.021,0xb4946f)
            }
          }
          for(let row=0;row<5;row++){
            const v=z-9-row*10+(row===2?2.2:0)
            box(x,5.34,v,18.15,.05,.052,0x322c2a)
            for(let i=-4;i<=4;i++){
              const u=x+i*1.85,t=Math.abs(i)*.064
              box(u,5.01+t,v,.047,.71-t*2,.041,0x493727)
              const c=(row+i)%3?0xfe5525:0xffd891
              paper.push([u,4.55+t*2,v,.485,.539,.485,c])
              detail(u,4.16+t*2,v,.059,.213,.059,0xab3027)
              for(const m of [-1,1])detail(u,4.55+t*2+m*.274,v,.28,.065,.28,0x472729)
            }
          }
        }
        for(const s of [-1,1]){
          light(x+s*6.15,3.19,z+.24,.13,3.45,.06,red?0xffa03a:0x4ee7ef)
        }
        for(let j=-6;j<=6;j++)light(x+j,y+1.41,z,.23,.21,.86,j%2?0xffeb96:0xf83f60)
      }
      if(a.label==='象山　觀景臺'){
        board(x,78.38,z,7.5,10)
        for(const k of [-1,1])box(x+k*4,78.6,z,.24,3.2,.22,0x674632)
      }
      if(a.label==='地下道　↓　車站'){
        box(x,y+1.31,z,16.4,.31,.4,0x343d46)
        for(const s of [-1,1])box(x+s*8.1,1.93,z,.27,3.9,.32,0x343d46)
      }
      if(station){
        // Same leading edge as the bowed departure board. A sign fixed
        // to the concourse wall is hidden by the ticker on approach.
        box(x,6.227,z+2.101,11.18,1.511,.148,0x303c42)
        sign(x,6.227,z+2.193,11.086,1.426,a.label,1)
      }
      else sign(x,y,z,a.backing?.w??12,a.backing?.h??2.42,a.label)
      if(a.label==='環西快速　↑　北投'){
        board(x,15.16,z,8.25,7)
        board(x,15.16,z-.18,8.25,7,-1)
        for(const s of [-1,1])box(x+s*9.7,10.63,z,.22,5.8,.22,0x67756f)
        box(x,14.34,z,19.5,.23,.36,0x67756f)
        for(const s of [-1,1]){
          beam(x+s*9.7,12.65,x+s*5.49,16.296,z,.22,0x7b878e)
          for(let n=0;n<5;n++){
            const u=x+s*(1.098+n*2.08)
            box(u,16.368,z,2.047,.2,3.8,0x234057)
            detail(u,16.483,z,.052,.03,3.79,0xb5bfc2)
            light(u,16.294,z+1.902,1.946,.063,.049,0x89e3ec)
          }
        }
        for(const s of [-1,1])light(x+s*4,14.19,z,2.5,.1,.55,0xfff5db)
      }
    }
    if(kind==='bus'){
      smartStop(x,z,{box,light,detail,board,quad})
      light(x,y+2.91,z,12,.07,.14,0xffffe5)
      sign(x,y+3.58,z,9,.95,'公車　市府轉運站')
      for(let j=-5;j<=5;j++)quad(x-4,z+10+j,3.9,.42,.042,0xf3edde)
      for(const s of [-1,1])box(x+s*6.7,y+.047,z+5,.13,.034,6,0xfdd452)
    }
    if(kind==='stand'){
      for(let i=-5;i<=5;i++)box(x+i*3,y+.032,z,.12,.052,4,0xc6dbe1)
      sign(x,y+2.54,z-2,a.backing.w,a.backing.h,'機車停放區')
    }
    if(kind==='taxi'){
      box(x,y+.04,z,5,.08,10,0x8f7841)
      for(const s of [-1,1])box(x+s*2.38,y+.09,z,.1,.1,10,0xffdc74)
    }
    if(kind==='carpark'){
      parkingLights(x,y,z,{box,light,quad,detail})
      board(x,5.82,z+35,7.83,x>600?4:5)
      sign(x,4.52,z+35,8,1.35,a.label)
      for(const s of [-1,1]){
        light(x+s*3.91,1.75,z+35,.62,.13,.24,0x6affbd)
        for(let i=0;i<7;i++){
          box(x-18+i*6,y+.014,z-9+s*9,.14,.03,8,0xefeacf)
          light(x-18+i*6,-.39,z-9+s*7,2.2,.13,.23,0xffedbd)
        }
        for(const m of [-18,0])for(let j=0;j<4;j++)
          box(x+s*9,y+.47+j*.38,z+m,.68,.2,.68,0xf2ab2f)
      }
    }
    if(kind==='pad'){
      for(const s of [-1,1])box(x+s*2,.085,z,.96,.1,7,0xf9ecba)
      box(x,.084,z,4,.1,.9,0xf9ecba)
      for(let i=0;i<48;i++)light(x+6*Math.sin(i*Math.PI/24),.16,z+6*Math.cos(i*Math.PI/24),.32,.16,.32,0x61ffb3)
    }
    if(kind==='pier'){
      drawNeo({...a,part:'pier'},kit)
      board(x,3.38,z-4.42,4.08,6)
      const bank=a.west?1:-1,waterEdge=x+bank*1.899
      box(x,-.22,z,4,.4,11,0x725746)
      // Individually toned boards use the existing ground grain and a
      // narrow dark seam. Low rubber fenders keep the landing edge open.
      for(let i=-16;i<=16;i++){
        const v=z+i/3
        const board=[0x907451,0x795538,0xa37b50,0x84603f,0x996847][abs(i*3+z)%5]
        quad(x,v,3.966,.318,.004,board)
        if(!(i%2))for(const s of [-1,1])detail(x+s*1.61,.011,v,.066,.013,.066,0x53463c)
      }
      box(waterEdge,-.166,z,.246,.33,11.12,0x2c373a)
      quad(waterEdge-bank*.242,z,.105,10.88,.023,0xe5bb5b)
      box(x,3.93,z,.148,.167,9.03,0x373f45)
      box(x-bank*.57,3.86,z+4.4,4.66,.114,.14,0x44494c)
      for(const s of [-1,1]){
        box(x,1.52,z+s*4.4,.19,3,.19,0x393e3d)
        box(x,3.594,z+s*4.4,.131,.78,.131,0x384144)
        light(x,3.1,z+s*4.4,.37,.4,.37,0xffce84)
        for(const h of [2.874,3.318])box(x,h,z+s*4.4,.442,.065,.442,0x42444a)
        box(x,.24,z+s*4.4,.29,.498,.29,0x273237)
        light(x,.48,z+s*4.4,.312,.094,.312,0xdd9a28)
        for(let k=0;k<3;k++){
          const v=z+s*(1+k*1.934)
          box(waterEdge+.094*bank,-.24,v,.218,.637,.64,0x25282b)
          box(waterEdge+.12*bank,-.157,v,.209,.087,.655,0xe7ae36)
          quad(waterEdge-.242*bank,v,.118,.692,.028,0x262928)
        }
        const cleat=x+bank*1.29,v=z+4.89*s
        box(cleat,.102,v,.25,.192,.342,0x484841)
        box(cleat,.236,v,.284,.1,.633,0x2e373a)
        detail(cleat,.161,v,.286,.046,.415,0xc0a276)
        box(x-bank*.57+s*2.04,3.79,z+4.4,.046,.24,.066,0x2e373a)
        box(x+bank*.11,3.85,z+s*2.12,.34,.17,.076,0x2e373a)
      }
      sign(x-bank*.57,3.144,z+4.66,4.28,1.064,a.label)
      const start=panels.length
      sign(x,3.327,z,4.8,.998,a.label)
      for(let i=start;i<panels.length;i+=3){
        panels[i+2]=z-(panels[i]-x)
        panels[i]=x+bank*.23
      }
    }
    if(kind==='crane'){
      const steel=0x7d4b28,paint=0xe49a38,cable=0x262e31
      const berth=Math.abs(Math.round(z/12))%11+1
      // Two rails under every crane and an unbroken safe path to the wharf.
      for(const side of [-1,1]){
        quad(x+side*2.19,z,.68,32,.017,steel)
        quad(x+side*2.19,z,.136,32,.031,0xb9b3a7)
        box(x+side*.57,.444,z,1.07,.88,1.66,0x334043)
      }
      for(let k=0;k<berth;k++)light(x+1.044,2.22+k*.139,z,.092,.067,1.47,k%4?0xffd47e:0xff8555)
      // Both laced girders and diagonal stays share the original box
      // batch, so the silhouette survives the near-detail cut-off.
      const beam=(x1,y1,x2,y2,v,r,c)=>batch.push([(x1+x2)/2,(y1+y2)/2,v,
        Math.hypot(x2-x1,y2-y1),r,r,c,Math.atan2(y2-y1,x2-x1)])
      box(x,16,z,2,.56,7,0xc98541)
      box(x,30.588,z,2.44,1.285,2.47,steel)
      box(x-10,27.084,z,4.815,1.861,2.584,0x576167)
      for(let i=-2;i<=2;i++)detail(x-10+i*.928,26.989,z,.122,1.78,2.647,0x364245)
      box(x+2.37,26.59,z,2.92,2.875,2.98,paint)
      box(x+2.42,26.87,z,3.03,1.68,3.1,0x2c4959)
      for(const s of [-1,1])detail(x+2.6,26.87,z+s*1.575,.147,1.74,.117,steel)
      box(x+2.32,27.786,z,3.4,.236,3.49,0x995021)
      light(x+3.704,25.145,z,.345,.27,1.49,0xffe4b4)
      for(const k of [-1,1]){
        box(x,8,z+k*3,.74,16,.84,0x9f5f26)
        const v=z+k*1.099
        for(const n of [0,10,20])box(x,4+n,z+k*1.024,2.245,.262,.195,steel)
        for(let n=0;n<9;n++)beam(x-.991,1+n*2.88,x+.991,3.88+n*2.88,v,.147,steel)
        for(let n=0;n<14;n++){
          const u=x-12.5+n*3.07
          beam(u,n%2?29.84:28.15,u+3.07,n%2?28.15:29.84,v,.163,steel)
        }
        for(const h of [28.09,29.91])box(x+9,h,v,43.13,.171,.174,paint)
        beam(x,30.75,x+29.98,30.057,v,.092,cable)
        beam(x,30.75,x-12.41,30.057,v,.096,cable)
        beam(x+26.48,27.92,x+26.87,15.24,z+k*.44,.092,cable)
        box(x+26.93,27.854,z+k*.756,2.74,.73,.288,0xe0a133)
        box(x+27,14.46,z+k*1.16,.834,.568,1.29,paint)
        light(x+(k===1?30.46:-12.46),30.22,z,.405,.436,.494,0xff543c)
        for(let n=0;n<6;n++)detail(x+.423,1.049+n*2.4,z+3*k,.104,.426,.873,0xf8c455)
      }
      box(x+27,22,z,.11,14,.11,0x232322);box(x+27,15,z,.7,.82,.55,0xc34230)
      box(x+27,14.51,z,.894,.34,3.76,cable)
      light(x,31,z,.62,.63,.62,0xff4932)
    }
    if(kind==='sign'||kind==='crane'||kind==='pier'||kind==='airliner')yield
  }
  yield
  function* instances(rows,geometry,material){
    if(!rows.length)return
    const mesh=new T.InstancedMesh(geometry,material,rows.length)
    const colors=shared.instanceColors??=new Map()
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,move=0
    for(let i=0;i<rows.length;i++){
      if(i&&i%64===0)yield
      const [x,y,z,w,h,d,color,angle=0,incline=0,yaw=0]=rows[i]
      const matrix=transform.matrix
      let rx=abs(w)*.5,ry=abs(h)*.5,rz=abs(d)*.5
      if(angle||incline||yaw){
        transform.rotation.set(incline,yaw,angle,'YXZ')
        transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.updateMatrix()
        const e=matrix.elements
        rx=.5*(abs(e[0])+abs(e[4])+abs(e[8]))
        ry=.5*(abs(e[1])+abs(e[5])+abs(e[9]))
        rz=.5*(abs(e[2])+abs(e[6])+abs(e[10]))
      }else matrix.makeScale(w,h,d).setPosition(x,y,z)
      let shade=colors.get(color)
      if(!shade){shade=new T.Color().setHex(color);colors.set(color,shade)}
      mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,shade)
      // All three source geometries fit a centred unit cube. Accumulate
      // bounds in the same budgeted loop, including the full excursion of
      // clock-driven lights and each breakaway lamp around its base.
      if(rows===lit&&movingRows[move]?.[0]===i)rx+=abs(movingRows[move++][1])
      const post=parts.get(rows[i])
      let cx=x,cy=y,cz=z
      if(post){
        post.parts.push({mesh,i,lit:rows===lit,color,rest:matrix.clone()})
        cx=post.x;cy=post.y;cz=post.z
        rx=ry=rz=hypot(abs(x-cx)+rx,abs(y-cy)+ry,abs(z-cz)+rz)+.16
      }
      x0=min(x0,cx-rx);x1=max(x1,cx+rx)
      y0=min(y0,cy-ry);y1=max(y1,cy+ry)
      z0=min(z0,cz-rz);z1=max(z1,cz+rz)
    }
    if(rows===batch)for(const f of frames){
      f.matrix=mesh.instanceMatrix
      f.rest=f.matrix.array.slice(f.first*16,(f.first+f.count)*16)
    }
    if(rows===lit&&movingRows.length){
      const a=mesh.instanceMatrix
      a.setUsage(T.DynamicDrawUsage)
      const tracks=movingRows.map(([i,r,f,p])=>({at:i*16+12,origin:a.array[i*16+12],r,f,p}))
      group.userData.advance=t=>{
        for(const {at,origin,r,f,p} of tracks)a.array[at]=origin+r*Math.sin(t*f+p)
        // Coalesce transfers until the mesh is actually in view.
        if(!a.updateRanges.length)for(const {at} of tracks)a.addUpdateRange(at,1)
        a.needsUpdate=true
      }
    }
    const center=new T.Vector3((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5)
    mesh.boundingSphere=new T.Sphere(center,.5*hypot(x1-x0,y1-y0,z1-z0)+.001)
    if(rows===lit&&movingRows.length)group.userData.motionBounds=mesh.boundingSphere
    group.add(mesh)
  }
  if(posts.length){
    // Animate only changed instances. Keep the original batches for
    // distant lamps, base details and emissive lenses at every distance.
    const axis=new T.Vector3(),rotation=new T.Matrix4(),partMatrix=new T.Matrix4()
    let tipped=false
    group.userData.tipLamps=changes=>{
      if(!tipped&&!changes?.size)return
      tipped=false
      for(const post of posts){
        const snap=changes?.get(post.id)
        const tilt=snap?.tilt??0,yaw=snap?.fallYaw??0
        if(tilt)tipped=true
        if(post.tilt===tilt&&post.yaw===yaw&&post.ash===snap?.ashed)continue
        post.ash=snap?.ashed
        const powerChanged=!!post.tilt!==!!tilt
        post.tilt=tilt;post.yaw=yaw
        rotation.makeRotationAxis(axis.set(Math.cos(yaw),0,-Math.sin(yaw)),tilt)
        for(const {mesh,i,lit,color,rest} of post.parts){
          partMatrix.copy(rest)
          const p=partMatrix.elements
          p[12]-=post.x;p[13]-=post.y;p[14]-=post.z
          partMatrix.premultiply(rotation)
          p[12]+=post.x;p[13]+=post.y+.16*Math.sin(tilt);p[14]+=post.z
          if(snap?.ashed)partMatrix.makeScale(0,0,0)
          mesh.setMatrixAt(i,partMatrix)
          mesh.instanceMatrix.clearUpdateRanges()
          mesh.instanceMatrix.needsUpdate=true
          if(lit&&powerChanged){
            mesh.setColorAt(i,tint.setHex(tilt?0x282d32:color))
            mesh.instanceColor.needsUpdate=true
          }
        }
      }
    }
  }
  yield
  bays.finish()
  yield
  yield* instances(drums,shared.cylinder,shared.wall)
  yield* instances(paper,shared.lantern,shared.glow)
  yield* instances(batch,shared.cube,shared.wall)
  yield* instances(lit,shared.cube,shared.glow)
  yield
  if(!earlyTrees)yield* nature.stream(group,shared.nature,{xyz,rgb,index,groundUV})
  yield
  if(close.length){
    yield* instances(close,shared.cube,shared.wall)
    const detail=group.children.at(-1)
    detail.name='district-near'
    detail.visible=false
    job.detail=detail
  }
  if(xyz.length){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(groundUV,2))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setIndex(index)
    yield* surfaceGeometry(g)
    group.add(new T.Mesh(g,shared.street))
  }
  if(panels.length){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(panels,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    const mesh=new T.Mesh(g,shared.text)
    mesh.name='district-signs'
    // The near text and the six batched vertices must switch on the same frame.
    if(livePanels.length)group.userData.updatePanels=(player,t,craft,eye)=>{
      const attr=g.getAttribute('uv')
      for(const entry of livePanels){
        const f=entry.frame
        if(f&&f.hidden!==blocksConsole(f,eye,player)){
          f.hidden=!f.hidden
          if(entry.close)entry.close.hidden=f.hidden
          // Collapse the six atlas vertices and matching supports together.
          const pos=g.getAttribute('position'),start=entry.offset/2*3
          if(f.hidden)pos.array.fill(0,start,start+18)
          else pos.array.set(f.face,start)
          pos.addUpdateRange(start,18)
          pos.needsUpdate=true
          const i=f.first*16,n=f.rest.length
          if(f.hidden)for(let j=i;j<i+n;j+=16)f.matrix.array.fill(0,j,j+12)
          else f.matrix.array.set(f.rest,i)
          f.matrix.addUpdateRange(i,n)
          f.matrix.needsUpdate=true
        }
        const label=statuses[statusAt(entry.op,player,t,craft)]||entry.label
        if(entry.current===label)continue
        const coords=[]
        printPanel(shared.signs,[],coords,0,0,0,1,1,label)
        attr.array.set(coords,entry.offset)
        attr.addUpdateRange(entry.offset,coords.length)
        attr.needsUpdate=true
        if(entry.close)entry.close.art=shared.signs.ink.get(label)
        entry.current=label
      }
    }
    group.add(mesh)
  }
  group.traverse(freezeTransform)
  services.finish()
  return group
}

// The source tables are small and immutable. GPU instances are created in
// distance order, with hysteresis so turning around does not thrash buffers.
export function sectorLayout(){
  const build=layoutSteps()
  let step
  do step=build.next()
  while(!step.done)
  return step.value
}
function* layoutSteps(){
  const cells=new Map()
  function cell(x,z){
    const a=floor(x/128),b=floor(z/128),id=a+b*128
    if(!cells.has(id))cells.set(id,{x:a*128+64,z:b*128+64,land:[],roads:[],boxes:[],features:[]})
    return cells.get(id)
  }
  // Split at both banks, at the cut-and-cover trench, and on grade changes.
  const step=(a,b,n=32)=>Array.from({length:ceil((b-a)/n)},(_,i)=>a+n*i)
  const xs=[...new Set([...step(-2000,-1000),...step(-1000,1000),...step(1000,2000),...coastCuts.xs,post.west,post.east,-1080,1190,1210,960,1056,1344,1440,lake.x0,lake.x1,394,470,86,88,104,106,576,-576,1000,...parking.flatMap(({x})=>[x-24,x-4.5,x+4.5,x+24])])].sort((a,b)=>a-b)
  const zs=[...new Set([...step(-2000,-1000),...step(-1000,1000),...step(1000,2000),...coastCuts.zs,post.north,post.south,96,176,352,432,-567,-519,-480,-441,-393,210,270,lake.z0,lake.z1,528,542,1000,...parking.flatMap(({z})=>[z-24,z+6,z+36])])].sort((a,b)=>a-b)
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    if(j===1&&i%4===0)yield
    const x=(xs[i-1]+xs[i])/2,z=(zs[j-1]+zs[j])/2
    if(wetAt(x,z)||insidePost(x,z))continue
    if(x>lake.x0&&x<lake.x1&&z>lake.z0&&z<lake.z1||x>394&&x<470&&z>210&&z<270)continue
    const hills=x>=576&&z>=528||x<=-576&&z<=-480
    const outer=abs(x)>1000||abs(z)>1000
    const tint=outer?landTint(x,z):hills?0x456446:x<-204&&x>-336?0x57725a:x>240&&z< -672?0x676c70:x>288&&z>=144&&z<528?0x756f67:0x6d6d68
    const w=xs[i]-xs[i-1],d=zs[j]-zs[j-1]
    const n=hills?4:outer?1:tint===0x57725a?3:1
    for(let a=0;a<n;a++)for(let b=0;b<n;b++){
      const u=x-w*.5+(a+.5)*w/n,v=z-d*.5+(b+.5)*d/n
      const x0=u-w/n/2,x1=u+w/n/2,z0=v-d/n/2,z1=v+d/n/2
      if(x1<=1616||x0>=1702||z1<=-1467||z0>=-1421)cell(u,v).land.push([u,v,w/n,d/n,tint])
      else{
        // Cut the launch shaft as well as the freight lift out of the terrain.
        const xs=[x0,...[1616,1640,1656,1702].filter(x=>x>x0&&x<x1),x1]
        const zs=[z0,...[-1467,-1456,-1432,-1421].filter(z=>z>z0&&z<z1),z1]
        for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
          const cx=(xs[i]+xs[i-1])/2,cz=(zs[j]+zs[j-1])/2
          if((abs(cx-1679)>=23||abs(cz+1444)>=23)&&(abs(cx-1628)>=12||abs(cz+1444)>=12))cell(u,v).land.push([cx,cz,xs[i]-xs[i-1],zs[j]-zs[j-1],tint])
        }
      }
    }
  }
  const ax=[...new Set([...step(post.west,post.east),1570,1663,1677,1770,post.east])].sort((a,b)=>a-b)
  const az=[...new Set([...step(post.north,post.south),-770,-682,-646,post.south])].sort((a,b)=>a-b)
  for(let i=1;i<ax.length;i++)for(let j=1;j<az.length;j++){
    const x=(ax[i-1]+ax[i])/2,z=(az[j-1]+az[j])/2
    cell(x,z).land.push([x,z,ax[i]-ax[i-1],az[j]-az[j-1],x>1880?0x464e4c:0x636e5f])
  }
  let batch=0
  for(const {x1,z1,x2,z2,w,type} of regionRoads){
    if(++batch%64===0)yield
    const across=z1===z2,len=across?x2-x1:z2-z1
    const cuts=type==='slip'?[0,z1<0?85:11,len]:type==='underpass'?[0,80,256,336]:type==='flyover'?[0,96,384,480]:type==='bridge'?[0,12,24,72,264,312,324,336]:type==='express'?[0,87,1449,1536]:type==='parking'?[0,15,45,57]:[0,len]
    for(let j=1;j<cuts.length;j++){
      const n=ceil((cuts[j]-cuts[j-1])/(type==='hill'||type==='ridge'||type==='tunnel'?3:9))
      const length=(cuts[j]-cuts[j-1])/n
      for(let i=0;i<n;i++){
        const advance=cuts[j-1]+length*(i+.5),x=x1+(across?advance:0),z=z1+(across?0:advance)
        cell(x,z).roads.push({x,z,w,type,length,phase:i,across,interior:advance>=10&&advance<=len-10})
      }
    }
  }
  for(const b of solids)cell(b.x,b.z).boxes.push(foundation(b))
  for(const a of decor)cell(a.x,a.z).features.push(a)
  for(const row of riversideTrees.values())for(const {x,z} of row)cell(x,z).features.push({x,z,kind:'treeBase'})
  for(const {x,z} of marinas.slice(0,4))cell(x,z).features.push({x,z,kind:'quayRope'})
  for(const a of marinas.slice(4).filter(q=>!q.coast))cell(a.x,a.z).features.push({...a,y:0,kind:'pier',label:a.name})
  for(const s of cells.values())s.span=s.boxes.some(b=>b.w>128||b.d>128)
  registerPlantingSurface(cells.values())
  return [...cells.values()]
}
export function createSectors(parent){
  const tasks=prepareSectors(parent)
  let result
  do result=tasks.next()
  while(!result.done)
  return result.value
}

// Allow the lobby to service input and the intro video between the heavy
// canvas and light-map passes. Tests and synchronous callers use the same path.
export function* prepareSectors(parent){
  const specs=yield* layoutSteps()
  yield
  const {texture,signs}=yield* prepareSigns(districtLabels)
  yield
  const facadeMap=yield* districtAtlas()
  yield
  const shared={signs,walk:walkingFinish(),
    cylinder:new T.CylinderGeometry(.5,.5,1,12),lantern:new T.SphereGeometry(.5,10,6),
    cube:new T.BoxGeometry(),nature:groveMaterial(),
    wall:new T.MeshLambertMaterial(),glow:new T.MeshBasicMaterial(),
    facades:new T.MeshBasicMaterial({map:facadeMap,vertexColors:true}),
    text:new T.MeshBasicMaterial({map:texture,side:T.FrontSide}),services:cityDisplays(),
    street:new T.MeshPhongMaterial({vertexColors:true,map:pavingGrain(),specular:0x393b3d,shininess:25})
  }
  yield
  const breeze={value:0},shower={value:0},rotor={value:new T.Vector4()}
  const sky=lightDistrict(shared,solids,decor,breeze)
  // Only the green portions of the canopy move. Keep the trunk, footings
  // and contact geometry steady. The same pass is used in the rear mirror.
  shared.nature.onBeforeCompile=shader=>{
    shader.uniforms.streetTime=breeze
    shader.uniforms.streetRain=shower
    shader.uniforms.underRotor=rotor
    shader.vertexShader='uniform vec4 underRotor; uniform float streetTime, streetRain;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
       float leaf = smoothstep(0.002,0.027,color.g-color.r);
       float gust = sin(position.x*.49+position.z*.17+streetTime*1.42);
       vec2 wake=position.xz-underRotor.xy;
       float air=underRotor.w*(1.-smoothstep(2.,12.,length(wake)))*leaf;
       transformed.xz+=wake*air*(.04+.015*gust);
       transformed.y-=air*.17;
       transformed.x += leaf*(.018+.021*streetRain)*gust;
       transformed.z += leaf*.012*sin(streetTime*.83+position.z*.62);
       vColor.rgb *= 1.0-streetRain*(.05+.07*leaf);`)
  }
  // Keep a continuous inner skin even while the 128 m district cells
  // containing the bracing, lights and posters are being streamed.
  const boundary=new T.InstancedMesh(shared.cube,shared.wall,fenceLines.length)
  boundary.name='songshan-perimeter'
  boundary.userData.sector={x:857,z:-830.8,span:true}
  const transform=new T.Matrix4()
  for(const [index,[x,z,u,v]] of fenceLines.entries()){
    transform.makeScale(u-x||.08,fenceHeight,v-z||.08)
    transform.setPosition((x+u)/2,fenceHeight*.5,(z+v)/2)
    boundary.setMatrixAt(index,transform)
    boundary.setColorAt(index,new T.Color(0x4f6269))
  }
  parent.add(boundary)
  const typeDetail=nearSigns(parent)
  const queue=[],retire=[],loadedSectors=new Set()
  const profile=sectorQuality(shared)
  const previews=new Set()
  let coverMaterial
  let building=null,reduced=false,pressure=0
  function discard(mesh){
    shared.walk.remove(mesh)
    mesh.traverse(m=>{
      if(m.isInstancedMesh)m.dispose()
      if(m.userData.localMaterial)m.material.dispose()
      if(!m.isInstancedMesh||m.userData.localGeometry){
        const g=m.geometry
        if(g&&g!==shared.cube&&g!==shared.cylinder&&g!==shared.lantern&&!g.userData.permanentGate)g.dispose()
      }
    })
  }
  const stats={footLift:shared.walk.lift,signs,signMaterial:shared.text,pending:0,buildMs:0,coverReady:false,viewReady:false,setQuality,prepare:profile.prepare,update,services:shared.services.update,boards:shared.services.mesh}
  let litAt=-Infinity,lastMotion=-Infinity
  let lastX=Infinity,lastZ=Infinity,lastHeight=0,lastSpeed=0,lastYaw=0
  const sight=new T.Vector3(),effectView=new T.Frustum(),effectProjection=new T.Matrix4()
  let lastScope=0,lastAngle=0,lastWidth=0,lastRear=false
  const priorityView=new T.Quaternion()
  function setQuality(quality,level=0){
    shared.finish.value=quality==='high'?1:quality==='mid'?.54:quality==='low'?.16:0
    pressure=quality==='ultraLow'&&level>0?1:0
    if(reduced===(quality==='ultraLow'))return
    reduced=quality==='ultraLow'
    if(!reduced)for(const s of previews)dropCover(s)
    profile.select(reduced,loadedSectors)
    // This permanent mesh lives outside loadedSectors. Leaving it on the
    // full wall shader would resurrect the discarded district light map
    // mid-flight when the airport first enters the frustum.
    profile.apply({children:[boundary]})
    lastMotion=-Infinity
    lastX=Infinity
  }
  function refreshView(camera){
    camera.updateMatrixWorld()
    effectView.setFromProjectionMatrix(effectProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  // A full tile owns the actual cover, foliage and surface. A queue entry,
  // a started generator or a distant terrain preview never signals ready.
  function inView(s,rear){
    if(!s.bounds){
      const b=s.bounds=new T.Box3(new T.Vector3(s.x-95,-30,s.z-95),new T.Vector3(s.x+95,95,s.z+95))
      for(const f of s.features)if(f.kind==='explore'){
        b.min.x=min(b.min.x,f.x-(f.w??0)/2);b.max.x=max(b.max.x,f.x+(f.w??0)/2)
        b.min.y=min(b.min.y,f.y-2);b.max.y=max(b.max.y,f.y+38)
        b.min.z=min(b.min.z,f.z-(f.d??0)/2);b.max.z=max(b.max.z,f.z+(f.d??0)/2)
      }
      for(const {x,z,w,d,base,h} of s.boxes){
        b.min.x=min(b.min.x,x-w/2);b.max.x=max(b.max.x,x+w/2)
        b.min.z=min(b.min.z,z-d/2);b.max.z=max(b.max.z,z+d/2)
        b.max.y=max(b.max.y,base+h+8)
      }
    }
    return effectView.intersectsBox(s.bounds)||!!rear?.intersectsBox(s.bounds)
  }
  function nearby(s,x,z){
    return abs(x-s.x)<=128&&abs(z-s.z)<=128
  }
  function dropCover(s){
    if(s.cover){
      parent.remove(s.cover)
      s.cover.geometry.dispose()
    }
    s.cover=s.coverGen=null
    previews.delete(s)
  }
  // Temporary opaque terrain and building shells have a fraction of the
  // existing frame budget. Never run a second complete district builder.
  function preview(start,rear){
    for(let i=queue.length;i>=0;i--){
      const s=i===queue.length?building?.spec:queue[i]
      if(!s||s.cover||!inView(s,rear))continue
      if(!s.coverGen){
        coverMaterial??=new T.MeshBasicMaterial({vertexColors:true})
        s.coverGen=sectorCover(s,coverMaterial)
        previews.add(s)
      }
      do{
        const result=s.coverGen.next()
        if(result.done){
          s.cover=result.value
          if(s.cover){
            if(building?.spec===s&&building.canopy)s.cover.add(new T.Mesh(building.canopy.geometry,shared.nature))
            parent.add(s.cover)
          }
          break
        }
      }while(performance.now()-start<.45)
      if(performance.now()-start>=.45)break
    }
  }
  function update(camera,v,tick=0,poles,scopeRange=0,parkTime=tick/30,rear,panorama=false,lab,player,craft){
    shared.lab=lab
    breeze.value=performance.now()*.001
    rotor.value.w=0
    let closest=125*125
    if(craft)for(const c of craft.values()){
      if(!(c.rpm>.32)||c.kind!=='heli'&&c.kind!=='gunship'&&c.kind!=='tandem')continue
      const gap=(c.x-camera.position.x)**2+(c.z-camera.position.z)**2
      if(gap>=closest)continue
      const altitude=c.y-ground(c.x,c.z,c.y)
      if(altitude<0||altitude>12)continue
      rotor.value.set(c.x,c.z,c.y,c.rpm*(1-altitude/12))
      closest=gap
    }
    if(Math.abs(tick-litAt)>5){
      const {night,rain,wetness}=cityTime(tick/30)
      sky.set(night,rain)
      shower.value=rain
      shared.glow.color.setScalar(.63+.55*night+.095*rain)
      shared.text.color.setScalar(.84+.27*night)
      shared.facades.color.setScalar(.98-.38*night+.035*rain)
      shared.street.shininess=25+42*wetness
      shared.street.specular.setScalar(.041+.094*wetness)
      litAt=tick
    }
    const {x,y,z}=camera.position
    const speed=abs(v?.speed??0)
    const distance=max(v?.kind==='salvo'?435:330,330+max(0,y-45)*1.76)
    // Taipei 101 is part of the permanent city mesh. Extend only the
    // clipping plane above the boarding deck, keeping the tile budget.
    const airportDistance=Math.hypot(max(0,250-x,x-1464),max(0,-982-z,z+679.6))
    boundary.visible=airportDistance<distance+100
    // Extend the lens for the lightweight fence only, not the district
    // loading radius. Scopes still use their ordinary streaming budget.
    const airfieldFar=airportDistance<220&&y>12?max(0,1540-airportDistance):0
    const sightRange=panorama?max(distance,840):scopeRange?max(distance,scopeRange+24):distance
    const far=max(sightRange,airfieldFar)
    if(abs(camera.far-far)>4){camera.far=far;camera.updateProjectionMatrix()}
    let haveView=false
    if(reduced){refreshView(camera);haveView=true}
    // Stream a corridor around the optical axis instead of growing the
    // whole city disk to a kilometre. Keep a margin for turns and tile size.
    if(scopeRange)camera.getWorldDirection(sight)
    const angle=scopeRange?Math.atan2(sight.x,sight.z):0
    const width=scopeRange?min(2,Math.tan(camera.fov*Math.PI/360)*camera.aspect):0
    const turned=reduced&&queue.length&&(lastRear!==!!rear||abs(priorityView.dot(camera.quaternion))<.98)
    if(turned||lastScope!==scopeRange||scopeRange&&(Math.cos(angle-lastAngle)<.998||abs(width-lastWidth)>.06)||
      abs(x-lastX)+abs(z-lastZ)>14||abs(y-lastHeight)>7||abs(speed-lastSpeed)>8||
      (speed>10&&Math.cos(v.yaw-lastYaw)<.94)){
      queue.length=retire.length=0
      if(reduced){priorityView.copy(camera.quaternion);lastRear=!!rear}
      lastScope=scopeRange;lastAngle=angle;lastWidth=width
      const fx=Math.sin(angle),fz=Math.cos(angle)
      lastYaw=v?.yaw??0
      lastX=x;lastZ=z;lastHeight=y;lastSpeed=speed
      const lead=min(235,speed*4),yaw=v?.yaw??0,dx=lead*Math.sin(yaw),dz=lead*Math.cos(yaw)
      for(const s of specs){
        const near=hypot(x-s.x,z-s.z)
        const edge=hypot(max(0,abs(x-s.x)-64),max(0,abs(z-s.z)-64),max(0,y-42))
        s.detailed=edge<(s.detailed?121:98)||y>96&&near<120&&s.features.some(a=>
          a.kind==='explore'&&Math.abs(a.y-y)<10&&Math.abs(a.x-x)<a.w*.5&&Math.abs(a.z-z)<a.d*.5)
        const priority=min(near,hypot(x+dx-s.x,z+dz-s.z)+45)
        // At 55 m/s the lead disk extends 378 m beyond the far plane.
        // A tile in the outer 18 m used to be built and discarded repeatedly.
        const ahead=(s.x-x)*fx+(s.z-z)*fz
        const scoped=scopeRange&&ahead>0&&near<sightRange+130&&abs((s.x-x)*fz-(s.z-z)*fx)<ahead*(width+.09)+130
        const preload=priority<distance+203||s.span||scoped
        if(!preload&&s.coverGen)dropCover(s)
        if(s.mesh){
          s.mesh.visible=near<distance+156||s.span||!!scoped
          if(s.detail)s.detail.visible=s.detailed
          if(near>distance+360&&!preload)retire.push(s)
        }else if(s===building?.spec){
          if(!preload){
            building.gen.return()
            discard(building.group)
            building=null
          }
        }else if(preload){
          // Fill the actual local floor first, then both current lenses,
          // keeping the original travel corridor for upcoming turns.
          s.priority=reduced?nearby(s,x,z)?near-1000:priority+(inView(s,rear)?0:500):priority
          queue.push(s)
        }
      }
      queue.sort((a,b)=>b.priority-a.priority)
    }
    const start=performance.now()
    // Spend more of an idle preview / lobby frame finishing the initial
    // district. Keep the live player and both moving lenses on 1.5 ms.
    const budget=reduced||player||v?1.5:4
    // Dispose only invisible, out-of-range tiles. Recompute this list on
    // each route change so a returning player can immediately reuse them.
    const clearing=retire.length>0
    for(let n=0;retire.length&&n<3;n++){
      const s=retire.pop()
      shared.services.remove(s.mesh)
      parent.remove(s.mesh)
      loadedSectors.delete(s)
      discard(s.mesh)
      s.mesh=s.detail=null
      if(performance.now()-start>budget)break
    }
    if(reduced&&(building||queue.length)&&performance.now()-start<.45)preview(start,rear)
    // Always advance at least one job on a coarse timer. A stalled clock
    // between the budget check and the first yield must not starve a tile.
    const buildNow=!clearing||performance.now()-start<budget
    while(buildNow&&(building||queue.length)){
      if(!building){
        building={spec:queue.pop(),reduced}
        building.gen=buildSector(building.spec,shared,building)
      }
      let result
      try{result=building.gen.next()}catch(error){
        // A closed generator must never be installed as a loaded sector.
        building=null
        throw error
      }
      if(result.done){
        const s=building.spec
        s.mesh=result.value
        s.detail=building.detail
        if(s.detail)s.detail.visible=s.detailed
        if(reduced){
          profile.apply(s.mesh)
          if(s.coverGen)dropCover(s)
        }
        parent.add(s.mesh)
        loadedSectors.add(s)
        building=null
      }
      if(performance.now()-start>=budget)break
    }
    shared.services.flush()
    stats.coverReady=stats.viewReady=true
    if(building||queue.length){
      if(!haveView){refreshView(camera);haveView=true}
      for(let i=queue.length;i>=0;i--){
        const s=i===queue.length?building?.spec:queue[i]
        if(!s)continue
        if(nearby(s,x,z))stats.coverReady=false
        if(stats.viewReady&&inView(s,rear))stats.viewReady=false
        if(!stats.coverReady&&!stats.viewReady)break
      }
    }
    typeDetail.start(camera)
    for(const s of loadedSectors)if(s.mesh.visible){
      const data=s.mesh.userData
      data.updatePanels?.(player,tick/30,craft,camera.position)
      typeDetail.scan(camera,data.lettering)
    }
    typeDetail.finish()
    for(const s of loadedSectors)if(s.mesh.visible&&s.mesh.userData.effects){
      if(!haveView){refreshView(camera);haveView=true}
      for(const effect of s.mesh.userData.effects)effect(parkTime,effectView,rear,reduced&&!scopeRange?camera.position:null,pressure)
    }
    const changed=lastMotion!==tick
    if(changed||reduced){
      lastMotion=tick
      for(const s of loadedSectors)if(s.mesh.visible){
        const data=s.mesh.userData
        if(data.advance){
          const bounds=data.motionBounds
          if(reduced&&!effectView.intersectsSphere(bounds)&&!rear?.intersectsSphere(bounds))data.motionTick=undefined
          else{
            const interval=reduced&&!scopeRange&&!s.detailed?3+pressure*2:0
            if(data.motionTick==null||changed&&(!interval||abs(tick-data.motionTick)>=interval)){
              data.advance(tick/30)
              data.motionTick=tick
            }
          }
        }
        if(changed)data.tipLamps?.(poles)
      }
    }
    stats.pending=queue.length+retire.length+Number(!!building);stats.buildMs=performance.now()-start
  }
  return stats
}
