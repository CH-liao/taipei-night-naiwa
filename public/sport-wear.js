import {paintU} from './coach.js'
import {uploadInstances} from './render-buffers.js'
import * as T from 'three'
import {roadSpecs} from './rules.js'
import {chassis} from './driving.js'

const {abs,max,min,sin,cos,PI}=Math

// Damage is driven by the server's four body zones. Store the original
// assembly indices once, including lenses on the moving front doors.
const mirrors=new WeakMap()
function mirrorVertices(model){
  if(!mirrors.has(model)){
    const a=model.closedFrame.index.array
    mirrors.set(model,model.mirrors.map(({side,start,lens,end,pivot})=>({
      side,pivot,stalk:[...new Set(a.subarray(start,lens))],glass:[...new Set(a.subarray(lens,end))]
    })))
  }
  return mirrors.get(model)
}
function fold(model,dst,damage){
  const p=dst.position.array,c=dst.color.array,uv=dst.uv.array
  for(const {side,pivot,stalk,glass} of mirrorVertices(model)){
    const force=side<0?damage.left:damage.right
    if(!force||force<.09)continue
    const bend=T.MathUtils.smoothstep(force,.09,.74),angle=side*1.32*bend
    const a=cos(angle),b=sin(angle),drop=-angle*.62,r=cos(drop),t=sin(drop)
    const [u,h,f]=pivot
    for(const section of [stalk,glass])for(const i of section){
      const j=3*i,x=p[j]-u,y=p[j+1]-h,z=p[j+2]-f
      if(force>.86){p[j]=u;p[j+1]=h;p[j+2]=f;continue}
      const edge=x*a+z*b
      p[j]=u+edge*r-y*t
      p[j+1]=h+edge*t+y*r
      p[j+2]=f+z*a-x*b
      if(section===glass){
        const chip=force>.56||abs(sin(211*x-87*y))<force
        if(chip){
          uv[i*2]=13
          const v=sin(319*y+104*x)>.51?52:5
          c[j]=v;c[j+1]=v+2;c[j+2]=v+6
        }
      }
    }
  }
}
const primer=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1})
// Intersect narrow abrasion paths with the damaged triangles. This follows
// the actual crease and the hinge of each door, without per-frame raycasts.
function score(model,spec,kind,dst,damage,doors){
  const p=dst.position.array,ix=model.closedFrame.index.array,uv=model.closedFrame.attributes.uv
  const groups=new Map(),points=[]
  const bike=kind==='bike',small=bike||model.prototype
  const levels=[damage.left,damage.right,damage.rear,damage.front]
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3
    if(paintU(uv,ix[i])>76||p[a+1]>.83)continue
    const x=p[a],z=p[a+2]
    const longitudinal=abs(z)>.371*spec.d
    const axis=longitudinal?2:0,along=2-axis,sign=p[a+axis]<0?-1:1
    const force=levels[axis+(sign>0?1:0)]
    if(!force||force<.046)continue
    if(!longitudinal&&abs(x)<spec.w*(bike?.137:small?.184:.356))continue
    const height=bike?.46:model.prototype?.392:spec.belt*.614
    const slope=sign*.046,span=(small?.51:.67)*(.42+force)
    const mid=longitudinal?-.089:bike?-.239:-.095
    for(let j=0;j<1+Math.floor(force*5);j++){
      const level=height+sin(j*2.7)*.073
      const offset=mid+sin(j*3.4)*span*.34
      const extent=span*(.91-.093*j)
      points.length=0
      for(let n=0;n<3;n++){
        const u=n===0?a:n===1?b:c,v=n===0?b:n===1?c:a
        const start=p[u+1]-slope*p[u+along]-level,end=p[v+1]-slope*p[v+along]-level
        if((start<0)===(end<0))continue
        const t=start/(start-end)
        points.push(p[u+along]+t*(p[v+along]-p[u+along]),p[u+axis]+t*(p[v+axis]-p[u+axis]))
      }
      if(points.length!==4)continue
      const [s,f,e,g]=points,lo=max(min(s,e),offset-extent),hi=min(max(s,e),offset+extent)
      if(hi-lo<.001||abs(g-f)>abs(e-s)*1.48)continue
      const parent=longitudinal?null:doors.find(door=>i>=door.data.start&&i<door.data.end)?.hinge
      if(!groups.has(parent))groups.set(parent,{vertices:[],colors:[]})
      const {vertices,colors}=groups.get(parent)
      const shade=sin(42*lo+56*level)>-.21?.51:.038
      for(let n=0;n<6;n++){
        const q=n===0||n===3||n===5?lo:hi
        const d=f+(g-f)*(q-s)/(e-s)+sign*.004
        const y=level+slope*q+.004*sin(17*q+3*j)+(n===2||n>=4?.003+.009*force*(1+sin(33*q+6*j)):0)
        vertices.push(longitudinal?q:d,y,longitudinal?d:q)
        const tint=n===2||n>=4?shade*.39:shade
        colors.push(tint,tint*1.06,tint*1.14)
      }
      // Small asymmetric flakes expose primer along the scrape. Avoid
      // changing the whole paint triangle when only its edge was hit.
      if(force>.32&&hi-lo>.04){
        const q=lo+.43*(hi-lo)
        for(const [v,w] of [[lo,0],[q,.03*force],[min(hi,q+.06),.006],[q,.005],[lo,-.011*force],[hi,0]]){
          const d=f+(g-f)*(v-s)/(e-s)+sign*.0045
          const y=level+slope*v+w
          vertices.push(longitudinal?v:d,y,longitudinal?d:v)
          colors.push(shade*.39,shade*.446,shade*.53)
        }
      }
    }
  }
  return groups
}
export function impactFinish(group,model,doors,kind){
  const panels=[],spec=roadSpecs[kind]
  function dispose(){
    for(const panel of panels){group.remove(panel);panel.geometry.dispose()}
    panels.length=0
  }
  function update(dst,damage){
    dispose()
    if(!(damage.front||damage.rear||damage.left||damage.right))return
    fold(model,dst,damage)
    for(const [hinge,{vertices,colors}] of score(model,spec,kind,dst,damage,doors)){
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      const panel=new T.Mesh(geo,primer)
      panel.name='paintScores'
      panel.hinge=hinge
      group.add(panel)
      panels.push(panel)
    }
  }
  function pose(distance){
    for(const panel of panels){
      const h=panel.hinge
      panel.visible=distance<38
      if(h&&panel.visible){
        panel.quaternion.copy(h.quaternion)
        panel.position.copy(h.position).negate().applyQuaternion(h.quaternion).add(h.position)
      }
    }
  }
  return {update,pose,dispose}
}
const rotor=new T.TorusGeometry(.473,.092,6,32).rotateY(PI/2).translate(.383,0,0)
const rotorGlow=new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false})
const plume=new T.PlaneGeometry(1,1,3,13).translate(0,.5,0)
// A crossed pair of translucent ribbons at each real exhaust. No extra
// framebuffer, scene copy, or texture upload is needed for the shimmer.
const shimmer=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
    varying vec2 field;
    varying float intensity;
    void main(){
      float t=position.y;
      float phase=instanceColor.x;
      float power=instanceColor.y;
      intensity=power*(1.-smoothstep(.42,1.,t));
      field=vec2(position.x,t*14.-phase);
      vec3 trail=vec3(position.x*(.34+t),.032*sin(phase-t*18.),-t);
      trail.x+=sin(t*8.-phase)*t*.077;
      trail.y+=t*t*(.08+.29*(1.-instanceColor.z));
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(trail,1.);
    }`,
  fragmentShader:`
    varying vec2 field;
    varying float intensity;
    void main(){
      float crest=sin(field.y+.64*sin(9.*field.x+field.y*.27));
      float edge=max(0.,1.-4.*field.x*field.x);
      vec3 tint=mix(vec3(.03,.05,.075),vec3(.83,.86,.94),.5+.5*crest);
      gl_FragColor=vec4(tint,edge*intensity*(.042+.065*abs(crest)));
    }`
})
function outlets(kind,shell){
  if(kind==='bike')return [[.186,.269,-.923]]
  if(kind==='f1')return [[0,.518,-2.538]]
  if(kind==='gt1')return [[-.399,.462,-2.471],[.399,.462,-2.471]]
  const center=roadSpecs[kind].performance?.686:.736
  const pairs=kind==='viper'||kind==='gt'
  return [-1,1].flatMap(s=>(pairs?[-.082,.082]:[0]).map(x=>[s*center+x,shell.base+.095,-shell.z+.023]))
}
const matrix=new T.Matrix4(),point=new T.Object3D(),color=new T.Color()
export function warmSportEffects(group){
  group.add(new T.InstancedMesh(plume,shimmer,1),new T.InstancedMesh(rotor,rotorGlow,1))
}
export function engineEffects(group,model,kind,shell,wheels){
  const drive=chassis[kind],bike=kind==='bike'
  let exhaust,ports,discs,front=0,rear=0,running=false,started=-1
  function batch(geometry,material,count,name){
    const m=new T.InstancedMesh(geometry,material,count)
    m.name=name
    m.frustumCulled=false
    group.add(m)
    return m
  }
  function update(v,time,dt,distance){
    const live=v.hp>0&&!v.sinking&&!v.roll
    const speed=abs(v.speed||0)
    const brake=live?(v.braking||0)*min(1,speed/(bike?18:34)):0
    if(brake||front||rear){
      const cooling=.073+speed*.0016+(v.surface==='puddle'?.58:v.surface==='wet'?.16:0)
      const pressure=brake*(drive.ev?.68:1)
      front=max(0,min(1,front+(pressure*(.75+drive.front*.61)-cooling)*dt))
      rear=max(0,min(1,rear+(pressure*(.87-drive.front*.27)-cooling)*dt))
      if(!live||v.service>0)front=rear=0
    }
    if(front>.27&&distance<25){
      discs??=batch(rotor,rotorGlow,model.axles.length*(bike?2:1),'brakeHeat')
      discs.visible=true
      let n=0
      for(let i=0;i<model.axles.length;i++){
        const q=max(0,((model.axles[i][2]>0?front:rear)-.27)/.73)
        if(!q)continue
        wheels.getMatrixAt(i,matrix)
        // Heat is behind the spokes. The scooter rotor is narrower,
        // mounted outside its hub and visible from both sides.
        color.setRGB(q*1.4,q*q*.24,q*q*.033)
        if(bike){
          for(const s of [-1,1]){
            point.position.set(s*.526,0,0)
            point.rotation.set(0,0,0)
            point.scale.set(.12,.78,.78)
            point.updateMatrix()
            discs.setMatrixAt(n,point.matrix.premultiply(matrix))
            discs.setColorAt(n++,color)
          }
        }else{
          discs.setMatrixAt(n,matrix)
          discs.setColorAt(n++,color)
        }
      }
      discs.count=n
      uploadInstances(discs)
    }else if(discs)discs.visible=false
    const firing=live&&!drive.ev&&v.ignition!==false&&v.seats?.[0]!=null
    if(firing&&!running&&speed<.5)started=time
    running=firing
    if(firing&&distance<18){
      ports??=outlets(kind,shell)
      exhaust??=batch(plume,shimmer,2*ports.length,'exhaustShimmer')
      exhaust.visible=true
      const rpm=min(1,(v.motorRpm??(860+280*speed))/drive.redline)
      const kick=started>=0&&time>=started?max(0,1-(time-started)*1.74):0
      const intensity=min(1,.26+.66*rpm+.09*max(0,v.power||0)+.52*kick)
      const phase=(time*15)%(2*PI),size=bike?.57:1
      for(let i=0;i<exhaust.count;i++){
        const [x,y,z]=ports[i>>1],angle=i*1.57
        point.position.set(x,y,z)
        point.rotation.set(0,0,angle)
        point.scale.set(size*(.128+.123*rpm+.048*kick),size,size*(.25+.51*rpm+.026*sin(phase*3+i)+.34*kick))
        point.updateMatrix()
        exhaust.setMatrixAt(i,point.matrix)
        exhaust.setColorAt(i,color.setRGB(phase+i*1.21,intensity,min(1,speed*.054)))
      }
      uploadInstances(exhaust)
    }else if(exhaust)exhaust.visible=false
  }
  return {update,dispose:()=>{discs?.dispose();exhaust?.dispose()}}
}
