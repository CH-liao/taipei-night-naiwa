import {hardpoints,boreLength,sternPivot} from './mount-data.js'
import * as T from 'three'
import {parts,carbon,dark,steel,chrome,ice,white,red,cyan,enamel,disc,hull,outline,seat,sides,steps,sin,cos,Y,PI} from './utility-kit.js'
import {stencil} from './night-road.js'
import {formation,formationPoint} from './formation.js'

const grey=0x7a8fa5,slate=0x526277,navy=0x17243e,yellow=0xffc62d,purple=0xa065ff,mint=0x79ffdf
function frigate(m,part,panes){
  const stations=[[-17.96,4.13],[-13,4.46],[7.7,4.46],[11.4,3.85],[15,2.3],[17.97,.14]]
  const band=(c,y,h,r=0)=>hull(m,c,stations.map(([z,w])=>[z,w+r,y,h,h]),0,Math.min(.09,(h-y)*.13))
  band(carbon,-.63,-.04);band(0xd33234,-.04,.214,.035)
  band(enamel,.214,2.14);band(slate,2.14,2.248)
  const block=(c,y,h,w,a,b,t=.74)=>{
    const row=(y,r)=>[[w*r,y,a],[-w*r,y,a],[-w*r,y,b],[w*r,y,b],[w*r,y,a]]
    m.skin(c,[row(y,1),row(h,t)])
    m.face(c,row(h,t).slice(0,4))
  }
  block(grey,2.24,4.94,3.625,-6.43,5.57,.845)
  block(slate,4.94,6.33,2.997,-5.95,1.055,.8)
  block(grey,6.154,6.482,2.73,.84,5.278,.921)
  outline({m,panes},.069)
  for(const i of [-2,-1,0,1,2])m.rail(slate,[i,4.93,5.366],[i*.8,6.18,5.051],.078)
  for(const j of sides){
    for(const z of [2.2,3.42])seat(m,j*.82,4.32,z)
    m.add(steel,j*4.24,2.36,-8,.117,.141,18.72)
    for(let i=0;i<12;i++)m.add(chrome,j*4.24,2.49,-16.93+i*1.61,.061,.552,.061)
    m.add(chrome,j*4.24,2.746,-8,.041,.058,18.13)
    for(let i=0;i<8;i++)m.add(dark,j*4.469,1.63,-13.34+2.26*i,.028,.234,.798)
    stencil(m,j*4.472,1.235,5.762,1.297,1)
    m.add(navy,j*3.417,3.34,-2.51,.431,1.822,5.41)
    for(const z of [-4.57,-.63])m.rail(slate,[j*3.37,4.42,z],[j*4.01,2.65,z],.137)
    for(let i=0;i<7;i++)m.add(dark,j*2.77,5.539,-4.939+i*.306,.102,.921,.19,0,.286)
    for(const z of [6.5,7.91])m.add(carbon,j*1.094,2.303,z,1.975,.126,1.18)
    m.add(ice,j*2.076,6.502,5.09,.56,.092,.11)
    m.rail(chrome,[j*1.81,7.04,-1.55],[j*2.17,10.631,-1.91],.084)
    for(let i=0;i<3;i++)m.add(steel,j*2.437,6.39,-3.4+i*.52,.24,.13,.37)
  }
  hull(m,0xff6318,[[-4.46,.338,2.756,3.354],[-2,.565,2.66,3.393],[-1,.137,2.942,3.638]],3.77,.14)
  m.add(carbon,3.77,3.411,-2.844,.76,.105,2.647)
  block(grey,6.329,8.249,2.187,-3.36,.27,.691)
  block(0x35465c,8.249,9.28,1.579,-3.15,.131,.77)
  block(slate,9.28,11.27,1.024,-2.57,-.627,.373)
  m.add(steel,0,8.153,-1.672,4.98,.179,.659)
  // Bridge terminal and illuminated VLS hatch above the forward cells.
  m.add(carbon,-.82,4.88,4.35,.78,.46,.11)
  m.add(ice,-.82,4.88,4.286,.69,.35,.025)
  m.add(navy,1.094,2.371,7.91,.88,.02,.88)
  const radar=parts()
  radar.add(steel,0,0,0,3.554,.536,.241)
  radar.add(navy,0,0,.131,3.271,.361,.046)
  radar.add(red,0,.37,0,.112,.16,.108)
  part('radar',radar,[0,11.543,-1.653])
  for(const z of [11,-9]){
    disc(m,navy,0,2.63,z,4.076,.94,4.076)
    const pivot=z<0?sternPivot:hardpoints.frigate[1],height=pivot-3.88
    disc(m,steel,0,3.04+height/2,z,3.18,height,3.18)
    disc(m,navy,0,3.04+height,z,3.84,.287,3.84)
    const turret=parts(),barrel=parts()
    hull(turret,grey,[[-1.78,1.276,-1,.18],[-1.111,1.888,-1,.776],
      [.707,1.714,-1,.68],[1.726,1.227,-.771,.252]],0,.337)
    turret.add(carbon,0,-.112,1.674,.763,.678,.237)
    for(const j of sides)turret.add(steel,j*.762,.788,-.433,.429,.12,.843)
    for(const [d,w,l,c] of [[.93,.461,1.61,slate],[2.428,.297,1.613,steel],[3.278,.414,.57,carbon],[3.545,.218,.05,dark]])
      disc(barrel,c,0,0,d,w,l,w,Y)
    part('battery',turret,[0,pivot,z]);part('bore',barrel,[0,pivot,z])
  }
  const pad=-14.455
  m.skin(yellow,steps(48,t=>[2.54,2.711].map(r=>[r*sin(2*PI*t),2.267,pad+r*cos(2*PI*t)])))
  for(const j of sides)m.add(yellow,j*.925,2.274,pad,.307,.038,2.647)
  m.add(yellow,0,2.274,pad,1.848,.036,.343)
  const wake=parts()
  for(const j of sides)wake.face(white,[[j*3.56,.12,0],[j*7.36,.13,-14],[j*3,.16,-9],[j*1,.17,-.17]])
  part('wake',wake,[0,0,-17.58])
}

// Revolve a radial profile around the vertical axis. Gaps in individual
// sectors expose the recessed illuminated band between armour plates.
function sweep(m,c,profile,a=0,b=PI*2,n=48){
  m.skin(c,steps(n,t=>profile.map(([r,y])=>[r*sin(a+(b-a)*t),y,r*cos(a+(b-a)*t)])))
}
function hive(m,part,panes){
  // Only the concentric armour spins. The pilot, instruments and emitter
  // retain the authoritative chassis transform.
  const rim=parts()
  const shell=(mesh,tint,profile,...angles)=>sweep(mesh,tint,profile.map(([r,y])=>[1.5*r,1.5*y]),...angles)
  shell(m,enamel,[[.03,.39],[2.1,.51],[5.6,.697],[8.62,1.279],[9.926,1.72],[9.872,2.323],[6.07,3.36],[3.496,3.59]])
  shell(m,navy,[[3.5,3.59],[3.4,2.99],[0,2.99]])
  seat(m,0,4.875,2.1)
  outline({m,panes},.08)
  for(let i=0;i<32;i++){
    const a=i*PI/16
    shell(rim,i%2?carbon:0x454769,[[7.1,.948],[9.722,1.368],[10,1.756],[9.99,2.282],[9.194,2.723],[5.648,3.51],[4.349,3.53]],a,a+.187,3)
    shell(rim,purple,[[10.01,1.831],[10.01,2.173]],a+.014,a+.163,3)
    shell(rim,steel,[[7.716,2.983],[7.826,2.961]],a,a+.181,3)
    shell(rim,dark,[[5.416,.643],[3.113,.435],[2.328,.562]],a,a+.162,2)
    shell(rim,mint,[[2.163,.485],[1.804,.33]],a,a+.162,2)
    if(i%8===0){
      const x=sin(a)*8.85,z=cos(a)*8.85
      disc(rim,dark,x,1.131,z,4.713,.4905,4.713)
      disc(rim,purple,x,0.8835,z,3.8865,.1695,3.8865)
      disc(rim,navy,x,0.861,z,3.4305,.285,3.4305)
    }
  }
  part('flywheel',rim,[0,0,0])
  for(const r of [8.567,9.372])shell(m,0xea9757,[[r,.786],[r+.09,.824],[r+.09,.91],[r,.897],[r,.786]],0,PI*2,64)
  shell(m,purple,[[3.69,3.571],[3.876,3.645],[4.12,3.52]])
  shell(m,mint,[[.14,.139],[.947,.176],[1.53,.373],[1.612,.55]])
  const iris=parts()
  for(let i=0;i<12;i++)shell(iris,steel,[[1.761,.389],[1.56,.274],[1.227,.196]],i*PI/6,i*PI/6+.378,2)
  part('iris',iris,[0,0,0])
}

function mirage(m,part,panes){
  const gear=parts()
  hull(m,enamel,[[-3.891,.83,.37,1.079],[-1.1,.862,.276,1.165],[.356,.718,.259,.99],
    [2.997,.533,.449,.978],[3.773,.308,.687,.909],[4.29,.02,.8,.821]],0,.153,
    {rear:.4,front:2.946,y:.279,axles:[]})
  seat(m,0,.329,2.33,navy,true)
  outline({m,panes},.034)
  for(const j of sides){
    const wing=[[.593,2.774],[4.539,-2.809],[4.88,-2.353],[4.808,-3.643],[2.318,-3.09],[.631,-3.814]]
    const point=([x,z],y)=>[j*x,y,z]
    const top=wing.map(p=>point(p,.851)),bottom=wing.map(p=>point(p,.668))
    for(let i=0;i<wing.length;i++){
      const k=(i+1)%wing.length
      m.face(i===2?cyan:navy,[top[i],top[k],bottom[k],bottom[i]])
      for(const row of [top,bottom])m.face(i===5?navy:enamel,[row[i],row[k],point([2.16,-1.683],row===top?.978:.619)])
    }
    m.face(navy,[top[0],top[1],[j*3.433,.91,-1.762],[j*1.348,.967,-.228]])
    m.rail(cyan,[j*4.889,.85,-2.353],[j*4.809,.85,-3.647],.056)
    hull(m,0xb9c9dd,[[-3.932,.356,.374,1.042],[-2.177,.48,.297,1.285],
      [-.484,.453,.379,1.134],[1.224,.279,.547,.884]],j*.853,.136)
    m.add(navy,j*1.05,.709,1.199,.428,.323,.094,-.29)
    const fin=[[1.274,.879,-3.769],[1.927,2.302,-4.17],[1.927,2.252,-3.179],[1.274,.886,-1.348]]
    const face=dx=>fin.map(([x,y,z])=>[j*(x+dx),y,z])
    m.face(enamel,face(0));m.face(navy,face(-.096))
    m.skin(navy,[face(0),face(-.096)])
    m.rail(navy,[j*1.931,2.289,-4.154],[j*1.928,2.251,-3.17],.089)
    stencil(m,j*1.759,1.758,-3.623,.287,5,navy)
    m.face(navy,[[j*1.531,.964,-2.59],[j*2.951,.91,-2.338],[j*2.376,.91,-3.052]])
    const x=j*.684
    for(const [z,w,l,c] of [[-3.899,.866,.539,carbon],[-4.104,.79,.186,steel],[-4.208,.669,.067,dark],[-4.246,.522,.035,cyan]])
      disc(m,c,x,.725,z,w,l,w,Y)
    const flame=parts()
    disc(flame,cyan,0,0,-.346,.438,.716,.438,Y)
    disc(flame,ice,0,0,-.79,.268,.251,.268,Y)
    part('vectorPlume',flame,[x,.725,-4.255])
  }
  for(const x of [-.86,0,.86]){
    const z=x?-1.317:2.259
    gear.add(steel,x,.381,z,.081,.409,.078)
    disc(gear,dark,x,.191,z,.38,.134,.38,0,0,Y)
    disc(gear,steel,x,.191,z,.22,.147,.22,0,0,Y)
  }
  part('landingGear',gear,[0,0,0])
}
export const nightCraft={frigate,hive,mirage}

export function articulate(m,v){
  const z=m.userData.base[2],front=z>0,active=front===!(v.aftBattery??(cos(v.turret||0)<0))
  const yaw=active?v.turret||0:front?0:PI
  m.rotation.y=yaw
  if(m.name==='bore'){
    m.rotation.order='YXZ'
    m.position.set(1.27*sin(yaw),m.userData.base[1],z+1.27*cos(yaw))
    m.rotation.x=active?-(v.elevation||0):-.078
    m.scale.z=active?boreLength(v)/hardpoints.frigate[4]:1
    m.visible=m.scale.z>0
  }
}

let saucer,edges
const ghost=new T.MeshBasicMaterial({color:0x44dfff,transparent:true,opacity:.72,depthWrite:false,side:T.DoubleSide})
ghost.forceSinglePass=true
const lines=new T.LineBasicMaterial({color:0x8df8ff,transparent:true,opacity:.63,depthWrite:false})
export function wingRig(group,kind,model){
  if(!formation[kind])return
  const swarm=kind==='hive',nodes=[]
  const inverse=new T.Quaternion()
  return v=>{
    const active=v.wingLeft>0&&v.hp>0&&!v.destroyed
    if(active&&!nodes.length){
      if(swarm&&!saucer){
        const m=parts()
        sweep(m,carbon,[[0,-.27],[.74,-.237],[1.226,-.082],[1.195,.15],[.564,.282],[.364,.466],[0,.49]],0,PI*2,16)
        sweep(m,purple,[[1.232,-.067],[1.232,.109]],0,2*PI,16)
        disc(m,mint,0,-.272,0,.784,.098,.784)
        saucer=m.finishMesh()
      }
      for(let i=0;i<formation[kind].count;i++){
        const obj=swarm?new T.Mesh(saucer,group.getObjectByName('coachwork').material):new T.Mesh(model.closedFrame,ghost)
        if(!swarm)obj.add(new T.LineSegments(edges??=new T.EdgesGeometry(model.closedFrame,31),lines))
        obj.name=swarm?'escort':'decoy'
        nodes.push(obj)
        group.add(obj)
      }
    }
    if(active)inverse.copy(group.quaternion).invert()
    for(const [i,obj] of nodes.entries()){
      obj.visible=active
      if(!active)continue
      const p=swarm&&v.escorts?.[i]||formationPoint(v,i)
      obj.position.set(p.x-v.x,p.y-v.y,p.z-v.z).applyQuaternion(inverse)
    }
  }
}
