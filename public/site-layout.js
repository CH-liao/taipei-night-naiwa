import {workshops} from './eclipse-workshops.js'
import {buildPassages} from './lab-passages.js'
import {fixtures,roomBays} from './venue-fixtures.js'
import {craneBaseX,consoles,prototypeBay,labRows} from './eclipse.js'
import {buildAbyss} from './abyss.js'
import {sites,basins} from './exploration.js'
// Every structural box is both a visible mesh primitive and a physical prism.
// Store per-storey batches, not a scene graph per table, rail or window.
export const structureWalls=[]
export function buildSites(decor){
  function batch(s,y,label,zone){
    const {id,x,z,w,d}=s
    const pieces=[]
    decor.push({kind:'explore',id,x,z,y,w,d,label,zone,pieces})
    return (u,v,a,b,h,color,dy=0,style)=>{
      const block={x:x+u,z:z+v,w:a,d:b,h,base:y+dy,style,site:id}
      structureWalls.push(block)
      if(style!=='furniture')pieces.push([x+u,y+dy+h/2,z+v,a,h,b,color])
    }
  }
  buildAbyss(batch)
  buildPassages(batch)
  // Separate buried prototype bays from the B4 launch shaft below.
  const bay=batch({...prototypeBay,id:'prototype'},-16,'地下原型機庫',0)
  bay(0,0,48,76,.4,0x263248,-.4,'deck')
  bay(0,0,48,76,.6,0x152138,12)
  for(const s of [-1,1]){
    bay(23.7*s,0,.6,76,12,0x203047)
    bay(0,37.7*s,47.4,.6,12,0x203047)
    bay(s*15,0,17,.8,11.9,0x293650)
    for(const z of [-31,-18,-6,6,18,31])bay(s*21,z,2,2,12,0x465775)
  }
  // These solids share the same anchors as the detailed equipment art.
  function obstacle(id,x,base,z,w,h,d){
    structureWalls.push({site:id,x,z,w,h,d,base})
  }
  for(const [op,x,y,z] of consoles){
    if(['roof','mine','drain'].includes(op))continue
    obstacle('lab',x,y,z-1.39,1.75,1.1,.47)
  }
  for(const s of [-1,1]){
    for(let j=-2;j<=2;j++)obstacle('lab',1560+s*13,0,-1444+j*12,3.5,1,3.5)
    for(const y of [-8,-16,-26,-65])obstacle('lab',1560+s*13,y+.71,-1444,6,2.94,6)
    for(const y of [7,14])for(const d of [-1,1])obstacle('lab',1560+s*13,y,-1444+d*12,.11,2.56,19)
    for(let j=-4;j<=4;j++)for(const y of [-8,-16,-26,-65])obstacle('lab',1560+s*34,y,-1444+j*9,1.6,6.2,.65)
    for(let j=0;j<3;j++)obstacle('vault',craneBaseX(s,j),-65,-1455+j*11,2.8,7.5,2.8)
  }
  for(const y of [-8,-16,-26,-65])for(const [x,z] of labRows)for(let j=-2;j<=2;j++){
    const u=x+j*3.1
    obstacle('lab',u,y,z,2.1,1.08,1.62)
    if(y===-16)obstacle('lab',u,y+1.05,z,1.68,2.83,1.68)
    else obstacle('lab',u,y+1.08,z,1.9,1.43,.21)
  }
  const vault=batch({id:'vault',x:1628,z:-1444,w:64,d:68},-65,'PROJECT VOIDWALKER',0)
  const armor=0x1b2137
  vault(0,0,64,68,.45,armor,-.45,'deck')
  for(const side of [-1,1]){
    if(side===1)vault(31.68,0,.64,68,36,armor)
    else{
      vault(-31.68,-16.5,.64,35,36,armor)
      vault(-31.68,20,.64,28,36,armor)
      vault(-31.68,3.5,.64,5,31,armor,5)
    }
    vault(22*side,33.68,20,.64,36,armor)
    vault(24*side,0,16,68,.6,armor,36)
    vault(0,25*side,32,18,.6,armor,36)
    vault(16.3*side,0,.6,32,29,armor,36)
    vault(0,16.3*side,32,.6,29,armor,36)
  }
  vault(0,33.68,24,.64,22,armor,14)
  vault(0,-33.68,64,.64,36,armor)
  const tube=batch({id:'tube',x:1628,z:-1370,w:24,d:80},-65,'南側發射隧道',0)
  for(const side of [-1,1])tube(12*side,0,.6,80,14,armor)
  tube(0,0,24,80,.38,armor,-.38,'deck')
  tube(0,0,24,80,.4,armor,14)
  tube(0,39.8,24,.4,14,armor)
  for(const s of sites){
    const {id,x,z,w,d,base,floors,existing}=s
    const steel=0x334657,tile=id==='lab'?0x364458:id==='inn'?0xb3855e:id==='ruins'?0x674842:0x82969e
    for(const [i,f]of floors.entries()){
      const y=f.y,b=batch(s,y,f.label,i),top=s.roof&&i&&y===Math.max(...floors.map(a=>a.y))
      const high=Math.min(...floors.filter(a=>a.y>y).map(a=>a.y-y),existing?7:9)
      const a=(id==='tower'&&y>10?19:w)/2,c=id==='tower'&&y>10?a:d/2
      if(id==='tower'&&y>10)s.landing.z=z+8.5
      const solid=(u,h,v,width,height,depth)=>obstacle(id,u,h-height/2,v,width,height,depth)
      fixtures(s,i,y,solid,solid)
      roomBays(s,i,y,solid)
      if(id==='command'&&i===2)b(0,0,w,d,.3,steel,high-.3,'deck')
    const atrium=id==='mall'&&y===7
      if(atrium){
        for(const k of [-1,1]){
          b(k*30,0,32,d,.38,tile,-.38,'deck')
          b(0,k*17,28,18,.38,tile,-.38,'deck')
          if(k<0)b(k*14,0,.18,16,1,steel)
        else{
          b(14,0,.18,4.8,1,steel)
          for(const side of [-1,1]){
            b(14,6.8*side,.18,2.4,1,steel)
            b(8.17,4*side,11.66,2.6,.32,tile,-.32,'deck')
          }
        }
          b(0,k*8,28,.18,1,steel)
        }
      }else if(y!==base||s.sea)b(0,0,a*2,c*2,.34,tile,-.34,'deck')
      if(id==='lab'&&y<0)b(0,0,a*2,c*2,.3,steel,high-.3)
      const open=top||s.open&&y===base||s.sea&&y===base||id==='prison'&&y===base
      const wall=id==='lab'?0x293849:existing?0x526c7d:tile
      if(!top&&(!existing||y<base)){
        for(const k of [-1,1]){
          if(s.metro&&y===-14){
            for(const sign of [-1,1])b(k*(a-.2),sign*(c+5)/2,.4,c-5,high,steel)
          }else if(id==='lab'&&y===-65&&k===1){
            b(a-.2,-19.5,.4,41,high,wall)
            b(a-.2,23,.4,34,high,wall)
            b(a-.2,3.5,.4,5,high-5,wall,5)
          }else if(id==='lab'&&y===-16&&k===-1){
          b(.2-a,-11,.4,58,high,wall)
          b(.2-a,33,.4,14,high,wall)
          b(.2-a,22,.4,8,high-5,wall,5)
        }else b(k*(a-.2),0,.4,c*2,open?1.15:high,wall)
          if(id==='lab'&&y===-8&&k===-1){
          b(-33.5,c-.2,3,.4,high,wall)
          b(-13.5,c-.2,21,.4,high,wall)
          b(-28,c-.2,8,.4,high-4,steel,4)
        }else b(k*(a+3)/2,c-.2,a-3,.4,open?1.15:high,wall)
        }
        b(0,.2-c,a*2-.8,.4,open?1.15:high,wall)
        if(y!==base||existing)b(0,c-.2,6,.4,high,steel)
        if(!open&&!floors.some(q=>q.y>y))b(0,0,2*a,2*c,.36,steel,high)
      }
      if(s.sea&&y===base){
        for(const u of [-1,1])for(const v of [-1,1])b(u*(a-3),v*(c-3),2,2,base+12,steel,-base-12)
      }
      if(s.sea&&y===base||id==='prison'&&y===base){
        for(const u of [-1,1])for(const v of [-1,1])b(u*(a-6),v*(c-6),1.2,1.2,high,steel)
      }
      if(open&&id!=='ship')continue
      if(id==='lab'&&y<0){
        for(const s of [-1,1])for(const sign of [-1,1]){
          for(let j=-2;j<=2;j++)obstacle('lab',x+s*26+j*1.22,y+1.15,z+sign*14,1.1,1.14,1.58)
          for(const edge of [-1,1])obstacle('lab',x+s*8,y,z+sign*22+edge*2.18,.85,3.26,.34)
        }
        // Reinforced thresholds divide each floor into four distinct wings.
        for(const side of [-1,1])for(const sign of [-1,1]){
          b(8*side,sign*12, .56,8,high-.32,0x203348)
          b(8*side,sign*22, .56,4,high-3.6,0x203348,3.28)
          b(8*side,sign*29, .56,10,high-.32,0x203348)
          b(8*side,sign*37, .56,6,high-.32,0x203348)
          if(y===-8&&side===-1&&sign===1)b(-16.5,36,14,1.4,3.5,0x1b283d)
        else b(19*side,sign*36,19,1.4,3.5,0x1b283d)
          b(26*side,sign*14,7,3,1.15,0x243649)
        }
        // Offset bulkheads leave a central evacuation aisle and side passages.
        for(const k of [-1,1]){
          for(const sign of [-1,1]){
            b(19*k,sign*8,24,.54,high-.32,0x203348)
            b(8*k,sign*18,.56,4,high-.32,0x2d4355)
          }
          b(27*k,0,4,3,1.4,0x1b3042)
        }
        continue
      }
      if(id==='lab'){
        workshops(y,solid)
        continue
      }
      // Central aisle, two circulation lanes and a clear landing.
      if(a<8||c<7)continue
      for(const k of [-1,1])for(let u=6;u<a-3;u+=8){
        for(let v=4-c;v<c-8;v+=9){
          // Reserve the actual equipment footprint. In particular, a
          // standard counter used to occupy the same space as ward beds.
          if(id==='medical'&&i>=1&&i<=2||id==='medical'&&!i&&v>4&&v<14)continue
          if(id==='inn'&&(i===1||i===2)&&u<=14||id==='casino'&&u===14)continue
          if(id==='home'&&i===1&&u===14||id==='power'&&!i&&u===14&&Math.abs(v)<4)continue
          if(id==='mall'&&i===2&&Math.abs(u)<13&&v<=-3)continue
          if(id==='mall'&&!i&&Math.abs(Math.abs(v)-4)<2.5&&u<=14)continue
          if(atrium&&u<18&&Math.abs(v)<11||s.metro&&Math.abs(v)<7)continue
          if(id==='prison'||id==='home'&&i===0||id==='ship'&&i===0){
            b(k*u,v,5,2.5,2.65,id==='prison'?0x47515d:[0x14728b,0x9a5038,0x917133][(u+v+98)%3|0])
          }else if(id==='power'){
            b(k*u,v,3.5,2,1.48,steel)
          }else if(!f.label.includes('車')&&id!=='aquarium')b(k*u,v,3.4,1.4,.88,k>0?0x925f4d:0x3d7881)
        }
      }
    }
  }
  const t=batch({id:'tunnel',x:531,z:-1650,w:248,d:10},-14,'北星  ⇄  工藝園區',0)
  t(0,0,248,10,.32,0x454453,-.32,'deck')
  t(0,0,248,10,.4,0x536171,5)
  for(const k of [-1,1])t(0,k*5,248,.32,5,0x303847)
  const hangar=batch({id:'bay',x:1655,z:-1444,w:108,d:82},0,'北嶺精密設備回收廠',0)
  hangar(-52.8,0,.7,16,8,0x2c4654)
  for(const side of [-1,1])hangar(-53.38,side*8.23,1.3,.46,8,0x2c4654)
  for(const k of [-1,1]){
    if(k>0)hangar(0,40,108,.8,8,0x546578)
    else{
      hangar(-48,-40,12,.8,8,0x546578)
      hangar(9.5,-40,89,.8,8,0x546578)
      hangar(-38.5,-40,7,.8,4,0x546578,4)
    }
    hangar(24+k*23.25,0,.5,47,16,0x254358,-16)
    hangar(24,k*23.25,46,.5,16,0x254358,-16)
    hangar(k*54,-24,1,32,8,0x536579)
    hangar(k*54,24,1,32,8,0x536579)
    // Inspection booths and strapped freight stay beside the inbound lane.
    for(let i=0;i<6;i++)for(const u of [1610.8,1642]){
      obstacle('bay',u,0,-1444+k*(11+4*i),3.4,2.24,3.72)
    }
    for(const a of [-16,16])hangar(a-26,22*k,.6,25,9,0x9cabb3)
  }
  for(const k of [-1,1]){
    hangar(24+k*24,0,1,50,k===1?19:15,0x3b5564,k===1?0:4)
    hangar(24,k*25,48,1,19,0x3b5564)
    hangar(24+k*23.5,0,3,50,.65,0xabcdef,19)
  }
  for(const [x,z]of basins){
    const b=batch({id:'pool',x,z},z<0?36:0)
    for(const k of [-1,1]){
      b(k*5,16,.4,.4,4.8,0x934d34)
      for(const v of [-7,0,7])b(k*15,v,.85,3.6,.56,0x895940)
    }
    for(let i=2;i<40;i+=5){
      const a=(i===32?34:i)*Math.PI/20
      b(12.5*Math.sin(a),12.5*Math.cos(a),.24,.24,2.75,0xa2684b)
    }
  }
}
export function hollowBuildings(walls,shellFoundation){
  // Retain the original exterior geometry. Existing solid cores are replaced
  // by the perimeter and floors; do not remove antennae or the stepped crown.
  for(const s of sites)if(s.existing){
    for(let i=walls.length-1;i>=0;i--){
      const o=walls[i]
      if(o.x!==s.x||o.z!==s.z||o.base>=214)continue
      if(!(o.w===s.w||s.id==='tower'&&o.w>=19||s.id==='atc'&&o.w===17))continue
      const {x,z,w,d,h,base}=o
      const panels=[],thick=s.id==='tower'?.6:.34
      for(const k of [-1,1]){
        panels.push({x,z:z+k*(d-thick)/2,w,d:thick,h,base,facade:o})
        panels.push({x:x+k*(w-thick)/2,z,w:thick,d:d-2*thick,h,base,facade:o})
      }
      if(s.id==='terminal'||s.id==='tower'||s.id==='atc')
        panels.push({x,z,w,d,h:.16,base:base+h-.16,site:s.id})
      if(s.id==='atc'&&base===36)panels.push({x,z,w,d,h:.2,base:35.8,site:s.id})
      shellFoundation(o,panels[0])
      walls.splice(i,1,...panels)
    }
  }
  for(const b of structureWalls)walls.push(b)
}
