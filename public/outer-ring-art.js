import * as T from 'three'
import {resortArt} from './splash-park.js'
import {parkBays} from './outer-ring.js'

const gold=0xffc972,night=0x244060,wood=0x945735,mint=0x61efff
function springs(kit,x,y,z,hot){
  const material=new T.MeshBasicMaterial({color:hot?0xfffaed:0xb9faff,transparent:true,opacity:hot?.13:.68,depthWrite:false})
  // Feather the silhouettes of the rising vapour, keeping one instanced draw.
  if(hot){
    material.onBeforeCompile=shader=>{
      shader.vertexShader='varying float haze;\n'+shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        haze=smoothstep(.1,1.,abs(dot(normalize(normalMatrix*normal),normalize(mvPosition.xyz))));`)
      shader.fragmentShader='varying float haze;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a*=haze;\n#include <opaque_fragment>')
    }
  }
  const cloud=new T.InstancedMesh(new T.SphereGeometry(1,8,5),material,72)
  const stamp=new T.Object3D()
  cloud.boundingSphere=new T.Sphere(new T.Vector3(x,y,z),24)
  cloud.userData.localGeometry=cloud.userData.localMaterial=true
  kit.group.add(cloud)
  kit.animate(t=>{
    for(let i=0;i<72;i++){
      const phase=(t*(hot?.32:.56)+i*.137)%1,a=i*2.4,r=hot?i%11:6*(1-phase)
      const h=hot?phase*4:phase*(1-phase)*23
      const s=hot?1.84*Math.sin(phase*Math.PI):.15
      stamp.position.set(x+r*Math.cos(a)+.54*Math.sin(t+i),y+.2+h,z+r*Math.sin(a))
      stamp.scale.set(s,s*(hot?.57:1.7),s)
      stamp.updateMatrix()
      cloud.setMatrixAt(i,stamp.matrix)
    }
    cloud.instanceMatrix.needsUpdate=true
  })
}
export function ringArt({x,y,z,part,w,h,d,label},kit){
  const {box,light,round,detail,panel,arc}=kit
  if(part==='house'){
    box(x,y+h+.17,z,w+1.6,.44,d+1.4,night)
    for(let j=1;j<4;j++)box(x,y+h+.23+j*.38,z,w+1-j*.43,.4,d*(1-j*.23),0x5b4237)
    for(const side of [-1,1])for(let i=-1;i<=1;i++){
      const u=x+i*w*.31,v=z+side*(d/2+.06)
      box(u,y+1.42,v,w*.23,2.8,.11,i?0x483831:night)
      light(u,y+1.8,v+.08*side,w*.21,1.42,.064,gold)
      detail(u,y+1.8,v+.12*side,.1,1.47,.055,wood)
    }
    panel(x,y+3,z+d/2+.21,6.1,1.12,label)
  }else if(part==='lookout'){
    for(let i=0;i<4;i++){
      box(x,y+i*4+3,z,10,.29,10,wood)
      light(x,y+i*4+3.3,z,10,.09,10,gold)
    }
    panel(x,y+16,z+4.1,7,1.4,label)
  }else if(part==='wind'){
    const fan=new T.Group()
    fan.position.set(x,y+31,z+2.2)
    for(let i=0;i<3;i++){
      const blade=new T.Mesh(kit.shared.cube,new T.MeshStandardMaterial({color:0xece9e3}))
      blade.rotation.z=i*Math.PI*2/3
      blade.position.set(-9*Math.sin(blade.rotation.z),9*Math.cos(blade.rotation.z),0)
      blade.scale.set(1.1,18,.3)
      blade.userData.localMaterial=true
      fan.add(blade)
    }
    kit.group.add(fan)
    kit.animate(t=>{fan.rotation.z=t*.54+x;fan.updateMatrix()})
  }else if(part==='spa'||part==='splash'){
    const hot=part==='spa'
    round(x,y+.045,z,25,.15,25,hot?0x80c9bc:0x39b7de)
    for(let i=0;i<40;i++){
      const a=i*Math.PI/20,u=x+12.5*Math.sin(a),v=z+12.5*Math.cos(a)
      arc(u,y+.21,v,2.1,.44,1.3,hot?i%2?0x68635e:0x887b64:i%2?mint:0xf76c53,a)
      if(i%5===2){
        box(u,y+1.48,v,.24,2.75,.24,wood)
        light(u,y+2.74,v,.66,1.1,.66,hot?gold:mint)
        if(!hot)round(u,y+3.35,v,4,.26,4,0xfc6862)
      }
    }
    for(const s of [-1,1])box(x+s*5,y+2.4,z+16,.4,4.8,.4,wood)
    box(x,y+4.9,z+16,12,.5,1.4,night)
    if(hot)panel(x,y+4.2,z+16.1,9.9,1.42,label)
    else resortArt(kit,x,z,y,label)
    for(const s of [-1,1]){
      // Cedar benches and folded towels flank the changing rooms.
      for(const v of [-7,0,7]){
        const u=x+s*15
        for(let j=-1;j<=1;j++)box(u+j*.3,y+.52,z+v,.26,.13,3.6,wood)
        for(const d of [-1,1])box(u,y+.23,z+v+d*1.4,.77,.47,.18,night)
        for(let j=0;j<3;j++)detail(u,y+.63+j*.082,z+v+.97,.63,.08,.72,j%2?mint:0xfff2dc)
      }
      for(let j=0;j<7;j++){
        const u=x+s*(18.5+Math.cos(j*4)),v=z-9+j*3
        if(hot){
          for(let k=0;k<3;k++){
            const h=3.7+Math.cos(j+k)
            round(u+k*.31,y+h/2,v,.14,h,.14,0x627342)
            for(let d=-1;d<=1;d+=2)round(u+k*.31+d*.29,y+h-.31,v,.79,.64,1.1,0x486a42)
          }
        }else{
          box(u,y+.46,v,2.72,.18,1.1,j%2?mint:0xffb25a)
          box(u+s,y+.63,v,.57,.19,1,0xfffce1)
          if(j%2){
            round(u+s*1.5,y+1.55,v,.12,3,.12,wood)
            for(let k=0;k<4;k++)round(u+s*1.5,y+3+k*.16,v,4-k,.21,4-k,k%2?0xffedbd:0xf36c46)
          }
        }
      }
    }
    springs(kit,x,y,z,hot)
  }else if(part==='parking'){
    box(x,.014,z,60,.02,33,0x424b5b)
    for(const b of parkBays){
      box(b.x-2.2,.042,b.z,.11,.024,7,0xffebc0)
      box(b.x,.1,b.z+(b.z-z)*.3,2.8,.2,.22,0xedb745)
    }
    box(x+29,2,z+8,.28,4,.28,night)
    panel(x+29,4,z+8,8,1.6,label)
  }else if(part==='fence'){
    box(x,2.48,z,w+.042,.19,d+.042,night)
    light(x,2.36,z,w+.09,.094,d+.09,mint)
    for(let j=-2;j<3;j++)detail(x+j*w*.18,1.38,z+j*d*.18,w>d?.18:.53,1.63,w>d?.53:.18,0xbb9894)
  }else if(part==='garden'){
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,u=x+9*Math.sin(a),v=z+9*Math.cos(a)
      arc(u,.28,v,3.4,.52,.82,wood,a)
      round(u,1,v,1.2,1,1.2,0x357855)
      light(u,1.55,v,.52,.31,.52,j%2?0xff6bb9:mint)
    }
  }
}
