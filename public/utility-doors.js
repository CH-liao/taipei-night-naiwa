import * as T from 'three'
import {section,glassMaterial} from './coach.js'
import {outline,carbon,steel,chrome,enamel,dark} from './utility-kit.js'
import {doorAngle} from './rules.js'

// Build doors at their closed coordinates, at the tail of the original
// chassis index stream. The closed model remains a single body draw.
export function cabPanels({kind,m,s,panes}){
  const {hingeX,quarter,doorStart,doorEnd,count,base}=s.cab
  const panels=[],belt=s.belt
  let offset=panes[0].indices.length
  for(let index=0;index<count;index++){
    const side=index&1?1:-1,x=side*hingeX
    const rear=index>=2,back=rear?quarter:doorStart,front=rear?doorStart:doorEnd
    const mid=(front+back)*.5,span=front-back,pane=panes[index+1]
    const at=(delta,y,z)=>[x+side*delta,y,z]
    const start=m.count()
    // Outer skin, return flange, interior kick plate, armrest and latch.
    m.add(enamel,...at(-.057,(belt+base)/2,mid),.115,belt-base,span-.009)
    m.add(0x363844,...at(-.128,(belt+base)/2,mid),.037,belt-base-.066,span-.069)
    m.add(0x222534,...at(-.171,belt-.201,mid),.082,.073,span*.62)
    m.add(steel,...at(-.186,belt-.092,mid+.157),.051,.043,.144)
    for(let k=0;k<3;k++)m.add(dark,...at(-.149,belt-.324-.04*k,mid-.08),.014,.019,.42)
    m.add(carbon,...at(.005,(belt+base)/2,back+.017),.019,belt-base,.024)
    m.add(carbon,...at(-.062,belt-.011,mid),.143,.051,span-.009)
    m.add(dark,...at(.026,belt-.151,back+.235),.049,.074,.227)
    m.add(chrome,...at(.053,belt-.143,back+.236),.023,.025,.149)
    for(const y of [base+.129,belt-.137])m.add(steel,...at(.015,y,front-.058),.041,.091,.081)
    // Both narrow window posts travel with the door. The stationary front
    // quarter glass is owned by the cab, including on the delivery van.
    outline({m,panes:[pane]},kind==='armored'?.059:.037)
    if(kind==='armored'){
      m.add(enamel,...at(-.042,2.249,back+.108),.084,.786,.187)
      m.add(steel,...at(-.049,1.917,mid),.139,.111,span-.018)
    }
    if(kind==='firetruck'){
      const width=rear?.615:.551
      for(let j=0;j<2;j++){
        const z=back+.046+width*j
        m.face(0xf9dd2b,[at(.012,1.422,z),at(.012,1.422,z+.31),at(.012,1.714,z+width-.024),at(.012,1.714,z+width-.334)])
      }
    }
    if(kind==='ambulance'){
      m.add(0xdf2025,...at(.024,1.274,mid),.041,.249,span-.006)
      m.add(0xf9bc1b,...at(.024,.998,back+.337),.037,.112,.674)
      m.add(steel,...at(.051,1.302,back+.209),.041,.069,.207)
    }
    const size=pane.indices.length
    panels.push({x,z:front,start,end:m.count(),offset,size})
    offset+=size
  }
  return panels
}

function splitFrame(frame,panels){
  return [section(frame,0,panels[0].start),...panels.map(p=>section(frame,p.start,p.end))]
}

export function cabGeometry(model,panels){
  model.cabPanels=panels
  model.cabFrames=splitFrame(model.closedFrame,panels)
  model.cabPanes=panels.map(p=>section(model.closedGlass,p.offset,p.offset+p.size))
}

// Sections retain the original index, positions, UVs and normals. A damaged
// chassis gets its own ranges only while required and reuses its deformation.
export function cabRig(group,body,model){
  const panels=model.cabPanels
  const hinges=panels.map(({x,z},i)=>{
    const hinge=new T.Group()
    hinge.name='door'+i
    hinge.position.set(x,0,z)
    hinge.visible=false
    const shell=new T.Mesh(model.cabFrames[i+1],body.material)
    const window=new T.Mesh(model.cabPanes[i],glassMaterial)
    shell.position.set(-x,0,-z)
    window.position.copy(shell.position)
    hinge.add(shell,window)
    group.add(hinge)
    return hinge
  })
  const mask=(1<<(hinges.length+1))-2
  let damage
  function release(){
    if(!damage)return
    for(const [i,hinge] of hinges.entries())hinge.children[0].geometry=model.cabFrames[i+1]
    for(const g of damage)g.dispose()
    damage=null
  }
  function update(v,source,glass){
    if(source===model.closedFrame&&damage)release()
    if(!group.userData.openPanes&&!v.door0&&!v.door1&&!v.door2&&!v.door3&&
       !v.stuck0&&!v.stuck1&&!v.stuck2&&!v.stuck3)return
    let active=false
    for(const [i,hinge] of hinges.entries()){
      const angle=!v.roll&&v.hp!==0?doorAngle(v['door'+i],i,v):0
      hinge.rotation.y=angle
      active||=!!angle
    }
    const frames=source===model.closedFrame?model.cabFrames:active?(damage??=splitFrame(source,panels)):null
    body.geometry=active?frames[0]:source
    group.userData.openPanes=active?mask:0
    for(const [i,hinge] of hinges.entries()){
      hinge.visible=active
      if(!active)continue
      const [shell,window]=hinge.children
      shell.geometry=frames[i+1]
      shell.material=body.material
      window.material=glass?.material||glassMaterial
      window.visible=!(v.broken&(1<<(i+1)))
    }
  }
  return {update,release}
}
