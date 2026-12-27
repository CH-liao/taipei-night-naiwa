import * as T from 'three'
import { busStops, marketRows, parked } from './map.js'
import { signalAt } from './urban.js'
import { roadSpecs as vehicleStats } from './rules.js'

const half=Math.PI/2
// Blades 12–15 aren't used by the modern glass towers. Share their atlas
// space between bus information and the red/green pedestrian counters.
export function transportSigns(c,font){
  c.save()
  c.translate(1536,512)
  c.fillStyle='#eeead9';c.fillRect(0,0,256,512)
  c.fillStyle='#144756';c.fillRect(0,0,256,89)
  c.fillStyle='#faf2da';c.font='bold 31px'+font;c.fillText('臺北夜線',128,36)
  c.font='bold 14px'+font;c.fillText('TAIPEI    NIGHT    LOOP',128,67)
  c.fillStyle='#346967';c.fillRect(46,126,5,274)
  c.fillStyle='#ad5132';c.fillRect(229,124,4,276)
  for(const [i,label] of ['河濱公路','大稻埕','西門夜市','長樂戲院','信義廣場'].entries()){
    const y=126+i*68
    c.fillStyle='#24424d';c.font='bold 28px'+font;c.fillText(label,136,y)
    for(const x of [48,231]){
      c.fillStyle=x===48?'#346967':'#ad5132';c.beginPath();c.arc(x,y,11,0,2*Math.PI);c.fill()
      c.fillStyle='#faf7ed';c.beginPath();c.arc(x,y,6,0,2*Math.PI);c.fill()
    }
  }
  c.fillStyle='#ce602b';c.fillRect(0,438,256,74)
  c.fillStyle='#fff5e5';c.font='bold 28px'+font;c.fillText('依序候車',128,475)
  c.restore()
  c.save()
  c.fillStyle='#0b1014';c.fillRect(1792,512,256,512)
  c.font='bold 46px monospace';c.textAlign='center';c.textBaseline='middle'
  for(let i=1;i<=28;i++){
    c.fillStyle=i<20?'#ff6a4a':'#61ff99'
    c.fillText(String(i%20).padStart(2,'0'),1824+i%4*64,545+64*Math.floor(i/4),56)
  }
  c.restore()
}

const corners=[0,1,1,1,1,0,0,1,1,0,0,0]
export function signalDisplay(list,panel,box,uvs,x,z,px,pz,side){
  const start=uvs.length
  box(0x20262a,px,3.16,pz,.52,.52,.52)
  panel(px,3.16,pz-side*.264,.486,.486,side<0?0:Math.PI,1792,512,64,64)
  panel(px-side*.264,3.16,pz,.486,.486,-side*half,1792,512,64,64)
  list.push({x,z,start})
}

// Existing panels are stationary. Change only the two 6-vertex UV slices per
// corner, exactly at a digit change on the same clock as the crossing AI.
export function updateDisplays(displays,uv,seconds,until){
  let changed=false
  for(const display of displays){
    const phase=signalAt(seconds,display.x,display.z)
    until=Math.min(until,seconds+phase.nextDigit)
    const i=phase.countdown+(phase.walk?20:0)
    if(i===display.slot)continue
    display.slot=i
    const u=1794+i%4*64,v=514+Math.floor(i/4)*64
    for(let k=0;k<24;k+=2){
      uv.array[display.start+k]=(u+corners[k%12]*60)/2048
      uv.array[display.start+k+1]=1-(v+corners[k%12+1]*60)/2048
    }
    changed=true
  }
  if(changed){
    const start=displays[0].start
    uv.clearUpdateRanges()
    uv.addUpdateRange(start,displays.at(-1).start+24-start)
    uv.needsUpdate=true
  }
  return until
}

export function streetFurniture({box,bulb,pool,sign,panel,disk}){
  const paint=(x,z,w,d,tint=0xaba996)=>box(tint,x,-.007,z,w,.018,d)
  for(const {x,z,back,roof,posts,seat,screen} of busStops){
    box(0x28445a,x,roof.base+roof.h/2,z,roof.w,roof.h,roof.d)
    for(const p of posts)box(0x203946,x,p.h/2,p.z,p.w,p.h,p.d)
    const face=-back*half
    sign(19,x-back*.84,2.51,z,4,.65,face)
    box(0x314751,x-back*.79,2.51,z,.084,.678,4.08)
    bulb(0x88aeae,x-back*.735,2.14,z,.05,.045,5.14)
    pool(0x668c87,x-back*.71,z,3.3,6)
    box(0x395254,screen.x,screen.h/2,z,screen.w,screen.h,screen.d)
    for(let i=-2;i<=2;i++){
      const pz=z+i*.89
      box(0x617575,screen.x-back*.047,1.23,pz,.013,1.54,.846)
      box(0x364443,screen.x-back*.052,.83,pz,.021,.094,.863)
    }
    panel(screen.x-back*.075,1.18,z-1.762,.774,1.535,face,1536,512,256,512)
    for(const s of [-1,1]){
      box(0x273337,seat.x,.2,z+s*1.09,.43,.40,.081)
      box(0x2a3d41,seat.x,.53,z+s*1.265,.43,.31,.043)
      box(0x566061,seat.x,.693,z+s*1.265,.45,.043,.058)
    }
    for(let i=-1;i<=1;i++)box(0x875534,seat.x+i*.164,.4,z,.142,.07,seat.d)
    // Textured warning strip and the short spur to the boarding point.
    for(let i=0;i<11;i++)paint(x-1.17*back,z-2.1+i*.42,.322,.373,0x978451)
    for(let i=0;i<5;i++)paint(x-back*(1.39+i*.27),z+1.91,.052,.52,0x978451)
  }
  for(const {x,z,roof,counters} of marketRows){
    const cloth=x<0?(z<24?0x893d25:0x276257):(z<24?0xa2332e:0x364f66)
    for(const s of [-1,1]){
      for(let i=-4;i<=4;i++){
        const color=i%3===0?0xc1a374:cloth
        box(color,x+s,roof.base+.265,z+i*.60,2.04,.055,.60,0,0,-s*.20)
        box(color,x+s*1.96,roof.base+.03,z+i*.60,.044,.16,.6)
      }
      box(0x372e23,x+s*1.46,2.75,z,.054,.054,5.37)
      bulb(0xffd397,x+s*1.46,2.686,z,.064,.064,3.42)
      for(const dz of [-2.35,2.35])box(0x96836f,x+s*1.97,1.37,z+dz,.047,2.74,.055)
      box(0x43423b,x,2.723,z+s*2.38,3.95,.042,.043)
    }
    for(const counter of counters){
      const X=counter.x,sgn=Math.sign(X-x),food=(x>0)!==(sgn>0)
      box(0x513933,X,.385,z,.654,.77,4.48)
      box(0xb99b74,X,.805,z,counter.w,.07,counter.d)
      box(cloth,X-sgn*.332,.49,z,.02,.52,4.455)
      for(let i=-2;i<=2;i++){
        const pz=z+i*.84
        box(0x463d30,X,.891,pz,.54,.102,.762)
        if(food){
          // Earthenware bowls and lidded soup pots under the heat lamps.
          for(const dz of [-.17,.17]){
            disk(0x9b978d,X,1.014,pz+dz,.318,.17,.318)
            disk(i%2?0xcc862e:0x9a3e23,X,1.107,pz+dz,.256,.034,.256)
          }
        } else {
          // Woven trays and stacks of coloured tea and spice packets.
          for(let j=-1;j<=1;j++){
            const h=.14+.054*((j+i+4)%4)
            box([0x757843,0x80522f,0xb07c3f][j+1],X,.94+h/2,pz+j*.223,.36,h,.186)
            box(0xbba977,X-sgn*.187,.94+h/2,pz+j*.223,.026,.105,.13)
          }
        }
      }
      sign(x<0?9:food?4:5,X,2.214,z+2.284,1.21,.398,0)
      box(0x412c22,X,2.214,z+2.248,1.25,.439,.066)
    }
    pool(0xcf8743,x,z,5.42,7.56)
  }
  for(const {x,z,yaw,kind} of parked){
    // Garage bays have their own layout. Keep intersection paint legible.
    if((z===-33&&x>60)||x===8)continue
    const bike=kind==='bike',long=bike?2.69:5.09,short=bike?1.22:2.24
    const east=Math.abs(Math.sin(yaw))>.7
    const side=east?Math.sign(z-Math.round(z/48)*48):Math.sign(x-Math.round(x/48)*48)
    const end=short/2
    for(const dir of [-1,1]){
      const a=dir*long/2
      if(east)paint(x+a,z,.062,short)
      else paint(x,z+a,short,.062)
    }
    if(east)paint(x,z-side*end,long,.056)
    else paint(x-side*end,z,.056,long)
    if(bike)paint(x,z+side*end,long,.056)
  }
  for(const [x,z] of [[14,53.28],[-34,-42.74],[63,5.27],[-67,-53.31]]){
    for(let j=0;j<=6;j++)paint(x+j*1.07,z,.056,2.26)
    for(const s of [-1,1])paint(x+3.21,z+s*1.13,6.42,.061)
  }
}

// Use one bounded stream for every actor. Emit a short fan from the tyre
// contact patches, or a smaller burst on alternating footfalls.
export function roadSpray(scene){
  const vertices=new Float32Array(384*6)
  const geometry=new T.BufferGeometry()
  const attribute=new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',attribute)
  geometry.setDrawRange(0,0)
  const material=new T.LineBasicMaterial({color:0xcedeeb,transparent:true,depthWrite:false})
  const lines=new T.LineSegments(geometry,material)
  lines.name='road-spray'
  lines.frustumCulled=false
  scene.add(lines)
  return (time,eye,state,rain,sheltered)=>{
    lines.visible=false
    geometry.setDrawRange(0,0)
    if(!state||rain<.07)return
    let i=0
    for(const group of ['vehicles','players','npcs']){
      const objects=state[group]
      if(!objects?.values)continue
      for(const a of objects.values()){
        if(i===vertices.length)break
        const driving=group==='vehicles',speed=Math.abs(a.speed||0)
        if(speed<(driving?2.2:1.05)||a.vehicle||a.airborne||a.swimming||a.sinking||!a.hp||
          (a.x-eye.x)**2+(a.z-eye.z)**2>34**2||Math.abs(a.y-eye.y)>17||sheltered(a))continue
        const spec=driving?vehicleStats[a.kind]:null
        if(driving&&!spec)continue
        const u=Math.sin(a.yaw),v=Math.cos(a.yaw)
        const strength=driving?Math.min(.41,.12+speed*.016):.124
        const beat=time*(driving?4:3.45)+a.x*.093+a.z*.068
        for(const s of [-1,1]){
          const phase=beat+(s<0?.5:0)
          if(!driving&&Math.floor(phase*2)%2)continue
          for(let k=0;k<(driving?8:4)&&i<vertices.length;k++){
            const t=phase+k*.3819-Math.floor(phase+k*.3819)
            const dx=s*((driving?spec.w*.386:.116)+strength*t*(.74+(k%3)*.31))
            const dz=(driving?spec.d*(k%2?.29:-.29):0)-a.speed*.125*t
            const x=a.x+v*dx+u*dz,z=a.z-u*dx+v*dz
            const y=a.y+.018+strength*(.58+.13*(k%4))*4*t*(1-t)
            vertices[i++]=x
            vertices[i++]=y
            vertices[i++]=z
            vertices[i++]=x+(v*s-u)*strength*.119
            vertices[i++]=Math.max(a.y+.012,y+strength*(.143-.286*t))
            vertices[i++]=z-(u*s+v)*strength*.119
          }
        }
      }
    }
    if(i){
      lines.visible=true
      material.opacity=.14+rain*.39
      geometry.setDrawRange(0,i/3)
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0,i)
      attribute.needsUpdate=true
    }
  }
}
