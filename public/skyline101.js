import * as T from 'three'
import {taipei101,podium101} from './map.js'

// One continuous envelope. Glazing and light strips share a depth sample.
// Mip-sized edges fade to their average intensity at the horizon.
export function skyline101(fogColor=new T.Color(0xb2c5c9)){
  const {x,z,roof,base,module:bay,width,tip}=taipei101
  const pos=[],tint=[],light=[]
  function section(y,h,bottom,top,color,lit=0){
    const c=new T.Color(color)
    for(let i=0;i<4;i++){
      const u=Math.sin(Math.PI*i/2),v=Math.cos(Math.PI*i/2)
      for(const [a,b] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){
        const r=(b?top:bottom)/2
        pos.push((u+a*v)*r,y+b*h,(v-a*u)*r)
        tint.push(c.r,c.g,c.b)
        light.push(lit)
      }
    }
  }
  section(0,base,podium101[0].w,podium101.at(-1).w,0x185874)
  section(base,0,podium101.at(-1).w,width*.815,0x558989)
  for(let i=0;i<8;i++){
    const y=base+bay*i
    section(y,bay,width*.815,width,0x26758b)
    section(y+bay,0,width,i===7?15.08:width*.815,0x4a838b)
  }
  for(let j=0;j<3;j++){
    const w=(8-2*j)*width/12.52
    section(roof+j*3,3,w,w,0x82c6cd,.38)
    section(roof+j*3+3,0,w,j===2?1.6:w-2*width/12.52,0x548e92)
  }
  section(roof+9,4,1.6,1.6,0xa1f6ed,.66)
  section(roof+13,tip-roof-13,1.6,.4,0xa1f6ed,.82)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.setAttribute('lit',new T.Float32BufferAttribute(light,1))
  const night={value:0}
  const m=new T.MeshBasicMaterial({fog:false,vertexColors:true})
  m.onBeforeCompile=s=>{
    s.uniforms.dusk101=night
    s.uniforms.horizon101={value:fogColor}
    s.vertexShader='attribute float lit; varying vec2 towerUV;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      towerUV=vec2(position.y,lit);
      gl_Position.z=min(gl_Position.z,gl_Position.w*.9999995);
    `)
    s.fragmentShader='varying vec2 towerUV; uniform float dusk101; uniform vec3 horizon101;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float row=(towerUV.x-${base.toFixed(1)})/${bay.toFixed(1)};
      float pixel=max(fwidth(row),.0001);
      float edge=abs(fract(row+.5)-.5);
      float strip=1.-smoothstep(.0,.046+pixel*.62,edge);
      strip*=min(1.,.093/pixel)*step(.0,row)*step(row,8.);
      float glow=max(towerUV.y,strip);
      diffuseColor.rgb=mix(diffuseColor.rgb*(.97-.26*dusk101),vec3(.32,.94,.85)*(.58+.87*dusk101),glow);
      // Preserve a navigational silhouette without cutting a bright hole in haze.
      float mist=smoothstep(205.,1450.,1./max(gl_FragCoord.w,.00001));
      float lower=1.-smoothstep(0.,114.,towerUV.x);
      float veil=mix(mist*(.82-.14*glow),1.,lower*smoothstep(225.,440.,1./max(gl_FragCoord.w,.00001)));
      diffuseColor.rgb=mix(diffuseColor.rgb,horizon101,veil);
    `)
  }
  const mesh=new T.Mesh(g,m)
  mesh.name='101-skyline'
  mesh.position.set(x,0,z)
  mesh.frustumCulled=false
  mesh.visible=false
  return {mesh,night}
}
