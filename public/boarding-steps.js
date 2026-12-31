import * as T from 'three'
import {parts,finish,dark,carbon,rubber,chrome,amber,cyan,ice,red,blue} from './coach.js'
import {tube,disc} from './utility-kit.js'

const sides=[-1,1],steel=0x65768b,warm=0xf6c05b,teak=0xb67248,pearl=0xe9edf2
// Local origin is the hinge pin, immediately below the upper tread.
// +X faces outboard on both sides. The same two meshes carry every
// individual rung and grip, including the return legs and their bolts.
const offset=.46,pin=.082
const fittings=new Map()
function mesh(parent,name,geometry){
  const m=new T.Mesh(geometry,finish(pearl))
  m.name=name
  parent.add(m)
  return m
}

// The skid's bridge stands on the two existing landing runners. These
// are the same X/Y stations as helicopter() in craft.js. The boarding
// runner has an upturned nose and two separate non-slip boot sleeves.
function runner(step,bracket,x,y,inset,height){
  const low=y-.056
  tube(step,steel,[[x,low+.053,-.79],[x,low,-.64],[x,low,.601],
    [x,low+.06,.765],[x,low+.152,.848]],.051,12)
  for(const s of sides){
    const z=.36*s
    tube(step,rubber,[[x,low,.016*s],[x,low,.241*s]],.056,12)
    tube(step,amber,[[x,low,.255*s],[x,low,.292*s]],.055,12)
    tube(step,chrome,[[0,0,z],[x-.121,low,z],[x,low,z]],.04,9)
    const mount=[1.025-inset,.055-height+pin,z]
    tube(bracket,steel,[mount,[0,0,z]],.044,9)
    tube(bracket,chrome,[[mount[0],mount[1],z*1.69],[0,0,z]],.025)
    disc(bracket,carbon,...mount,.141,.084,.141,Math.PI/2)
  }
}

// Open rungs leave the riser visible through the ladder. Sole contact
// is on the rubber sleeve, not a hidden plate between the stringers.
function rung(step,kind,x,y,d,trim){
  const aft=kind==='tandem'||kind==='amphibian'||kind==='b2'
  const steelRail=kind==='sub'||['military','storm','tractor','falcon'].includes(kind)
  const radius=steelRail?.043:.035
  const z=d+.016
  for(const p of aft?[x,x-.094]:[x]){
    tube(step,steelRail?chrome:trim,[[p,y-radius,-z],[p,y-radius,z]],radius-.005,10)
    tube(step,rubber,[[p,y-radius,-.249],[p,y-radius,.249]],radius,12)
    for(const s of sides){
      step.rail(steel,[p,y-radius,s*d],[x-.049,y-.058,s*d],.048)
      if(kind==='gunship')disc(step,amber,p,y-radius,s*.288,.067,.035,.067,Math.PI/2)
    }
  }
}

function stairs(info){
  const {climb:{type,steps,rails},side,outer,kind}=info
  const last=steps.at(-1),n=steps.length-1,run=Math.abs(steps[1].x-steps[0].x)
  const deck=type==='deck',marine=type==='marine',skid=type==='skid'
  const track=type==='track',jet=type==='jet',coach=type==='coach'
  const wood=deck||marine&&kind!=='sub'
  const base=kind==='excavator'?0xcd862e:track?0x485448:jet?carbon:deck||coach||kind==='ambulance'?pearl:steel
  const trim=kind==='firetruck'?0xba2031:kind==='stealth'?0x464e64:jet?0xe0852a:coach?warm:track?0xc09952:chrome
  const light=jet||track||deck?amber:kind==='ambulance'?red:skid||marine?cyan:ice
  const step=parts(),rail=parts(),floor=parts(),bracket=parts()
  const atX=p=>side*p.x-outer+offset,atY=p=>p.y-last.y+pin
  const d=rails[0].d,width=2*d+.063
  const nose=n>1?.038:run<.3?.076:.128
  const thick=jet?.042:track?.078:.058
  const ladder=skid||jet||kind==='sub'||['military','storm','tractor','falcon'].includes(kind)||kind==='amphibian'
  const open=kind==='semi'||kind==='firetruck'||kind==='armored'||kind==='railtank'
  for(let i=1;i<=n;i++){
    const x=atX(steps[i]),y=atY(steps[i]),end=x+nose
    const start=i===n?0:x-run+nose+.005,len=end-start,mid=(start+end)/2
    if(ladder){
      if(kind==='heli')runner(step,bracket,x,y,outer-offset,last.y)
      else rung(step,kind,x,y,d,trim)
      continue
    }
    // Cut rubber ribs or teak boards share a precise contact plane. On
    // narrow ladders the nosing projects only 38 mm toward the lower boot.
    if(open||wood){
      // Through slots drain the decks and allow mud to fall away on
      // the heavy vehicles. The upper tread bears on two side beams.
      for(const s of sides)step.add(base,mid,y-.036,s*(d-.032),len,.049,.056)
      if(open)step.add(rubber,x,y-.018,0,.036,.035,width-.067)
    }else step.add(base,mid,y-thick/2-.006,0,len,thick,width)
    const strips=wood?Math.ceil(len/.078):Math.ceil(len/.044)
    for(let j=0;j<strips;j++){
      const face=wood?(j%2?teak:0xc48459):open?(j%2?steel:base):kind==='bizjet'?0x374670:rubber
      const h=wood?.033:open?.029:.008
      step.add(face,start+(j+.5)*len/strips,y-h/2,0,len/strips*(wood?.95:open?.68:.75),h,width-.089)
    }
    step.add(trim,end-.008,y-.022,0,.019,.031,width-.026)
    for(const s of sides){
      step.add(light,end+.003,y-.022,s*(d-.069),.006,.014,.09)
      disc(step,chrome,end-.043,y-thick*.55,s*(width/2+.004),.033,.019,.033,Math.PI/2)
      if(track)for(let j=0;j<3;j++)step.add(dark,end+.003,y-.023,s*(.047+j*.052),.008,.034,.026,.35)
    }
    if(kind==='railtank'){
      // A narrow railway running board with a bent lip on either end.
      for(const s of sides)step.add(trim,mid,y-.027,s*(d+.016),len,.054,.026)
    }else if(kind==='excavator'){
      for(let j=-3;j<=3;j++)step.add(steel,end-.019,y-.054,.081*j,.054,.061,.038,.19)
    }else if(kind==='ambulance'){
      step.add(red,end+.003,y-.026,0,.007,.016,.373)
    }else if((kind==='catamaran'||kind==='seawolf')){
      for(const s of sides)step.rail(pearl,[0,0,s*d],[end-.033,y-.058,s*.159],.046)
    }
    if(i<n&&coach){
      const gap=steps[i+1].y-steps[i].y
      step.add(kind==='bus'?steel:pearl,start,y+gap/2-.024,0,.018,gap,width-.05)
      step.add(kind==='bus'?amber:ice,start+.01,y+gap-.081,0,.009,.018,width-.116)
    }
  }
  for(const s of sides){
    // Continuous stringers and a trunnion on the threshold. The skid
    // version wraps a bent fore-and-aft runner under the bottom step.
    const z=s*d,foot=steps[1],low=atX(foot)-.049
    const endY=atY(foot)-thick
    if(n>1){
      step.rail(base,[low,endY,z],[offset-.049,pin-thick,z],track?.087:.055,track?.106:.072)
      if(deck||jet)step.rail(trim,[low,endY,z+s*.032],[offset-.049,pin-thick,z+s*.032],.014)
    }
    step.rail(base,[0,0,z],[offset-.016,pin-thick,z],.067,.069)
    disc(step,trim,0,0,z,.113,.086,.113,Math.PI/2)
    disc(step,dark,0,0,z+s*.047,.064,.012,.064,Math.PI/2)
    if(skid&&kind!=='heli'){
      tube(step,steel,[[low,endY,z],[low,endY-.084,z],[low-.06,endY-.14,z]],.032)
    }
    // Every hand target lies on the centreline of the swept grip tube.
    const line=rails.map(p=>[atX(p),atY(p),z])
    const [a,b]=line[0],[c,h]=line[n]
    const grip=wood?chrome:trim
    const root=[low,endY+.018,z]
    // The VTOL cockpit is aft of its ladder. Dogleg the return leg
    // around the turning heel, leaving the actual handhold in place.
    const returnZ=z+(kind==='vtol'?s*.085:0)
    tube(rail,grip,[root,[a+.048,b-.065,z],...line,[c-.051,h-.057,z],
      [0,.24,returnZ],[0,.015,z]],.022,9)
    {
      for(let j=1;j<n;j+=deck?2:1){
        const v=steps[j+1]
        rail.rail(grip,[atX(v)-.049,atY(v)-thick,z],line[j],.029)
      }
      if(deck){
        const baluster=p=>[p[0]+.077,p[1]-.39,p[2]]
        rail.rail(chrome,baluster(line[0]),baluster(line[n]),.017)
      }
    }
    for(let i=1;i<=n;i++){
      const [x,y]=line[i-1],[xx,yy]=line[i]
      const along=f=>[x+(xx-x)*f,y+(yy-y)*f,z]
      tube(rail,wood?teak:rubber,[along(.16),along(.84)],.026,9)
      tube(rail,light,[along(.09),along(.14)],.025,9)
    }
    // Anchor both sides outside the moving door cut. Each mounting arm
    // runs into the unsplit jamb, even where the shell tapers at a wing.
    // Feet swing forwards above the pedals on the low hatches. Carry
    // their brackets to the outside of that arc before turning inboard.
    const longArm=marine||['military','storm','tractor','falcon'].includes(kind)||kind==='amphibian'
    const jamb=info.z-info.landing+s*(info.span+(longArm?.254:.054))
    const inset=outer-offset
    const boss=deck&&last.y>2?1.76:kind==='b2'?.78:Math.max(.49,inset-.292)
    const radius=kind==='bus'||info.stretcher||kind==='amphibian'?inset-.016:Math.min(inset-.06,boss)
    const home=radius-inset
    const mountY=.203
    bracket.rail(base,[0,0,z],[home,.005,z],.084,.074)
    bracket.rail(base,[home,.005,z],[home,mountY,jamb],.07,.075)
    bracket.rail(base,[home,mountY,jamb],[-inset+.18,mountY,jamb],.083,.092)
    bracket.add(trim,home,mountY,jamb,.089,.144,.106)
    disc(bracket,steel,0,0,z-s*.067,.107,.073,.107,Math.PI/2)
    if(deck&&last.y>2){
      bracket.rail(chrome,[0,-.006,z],[home,-.462,z],.074)
      bracket.rail(pearl,[home,-.462,z],[home,.005,z],.092)
    }
  }
  if(skid&&kind!=='heli'){
    const x=atX(steps[1])-.109,y=atY(steps[1])-thick-.14
    tube(step,chrome,[[x,y+.013,-.565],[x,y,-.49],[x,y,.457],[x,y+.029,.556],[x,y+.115,.654]],.038,10)
    step.add(base,x,y,0,.094,.086,.406)
  }
  // The inboard tongue retracts only after the rider clears the sill.
  // Teak slats and a coaming carry the yacht's upper deck to the helm.
  if(ladder){
    for(const s of sides)floor.rail(steel,[0,-.046,s*d],[-1,-.046,s*.213],.049)
  }else floor.add(base,-.5,-.048,0,1,.065,width-.02)
  for(let j=-3;j<=3;j++){
    if(ladder&&(!j||Math.abs(j)===3))continue
    const h=ladder?.044:.008
    floor.add(wood?(j%2?teak:0xc48459):rubber,-.5,-.008-h/2,j*.092,1,h,.084)
  }
  for(const s of sides){
    floor.add(trim,-.5,-.036,s*d,1,.049,.031)
    floor.add(light,-.5,-.012,s*d,1,.008,.013)
  }
  return {step:step.finishMesh(),rail:rail.finishMesh(),floor:floor.finishMesh(),bracket:bracket.finishMesh()}
}

function fixedSteps(root,info){
  const {outer,landing,side,climb,kind}=info
  const top=climb.steps.at(-1).y
  const key=[kind,top,climb.steps.length,info.z-landing].join(':')
  if(!fittings.has(key))fittings.set(key,stairs(info))
  const art=fittings.get(key)
  const group=new T.Group()
  root.add(group)
  group.name='boardingSteps'
  group.position.set(side*(outer-offset),top-pin,landing)
  group.scale.x=side
  const treads=mesh(group,'treads',art.step),rail=mesh(group,'handrail',art.rail)
  const sill=mesh(group,'sill',art.floor)
  mesh(group,'hinges',art.bracket)
  const span=outer-offset-Math.max(.04,side*info.x-.07)
  sill.position.y=pin
  return ({reach,bridge})=>{
    // Fold out about the sill pins, then lock the stringers. During
    // climbing only the person moves; no tread follows the actor.
    // Unfold longer runs downwards, extending the bottom section last
    // so it clears the approaching knee. The lock time is unchanged.
    const gangway=climb.type==='deck',steep=climb.steps.length>3
    if(steep)reach*=reach
    rail.rotation.z=treads.rotation.z=(1-reach)*(gangway?-.2:steep?-.35:1.12)
    treads.scale.x=rail.scale.x=.09+.91*reach
    treads.scale.y=rail.scale.y=gangway?Math.sqrt(reach):reach

    // The jet's heel drops early as the reclined seat takes the load.
    sill.scale.x=span*(kind==='jet'?bridge*bridge:bridge)*reach
    sill.visible=sill.scale.x>.001
  }
}

// Each carrier is hung from the chassis at its own pair of sockets.
const drives={
  kraken:[0x352b24,0xcfa253,blue,1.32],
  invert:[0x313359,0x83fffb,blue,.96],
  voidwalker:[0x40335b,0xbb78ef,blue,1.34],
  mech:[0x454755,0xc97734,amber,.91],spider:[carbon,0xbd3048,red,.31],
  frigate:[0x344765,pearl,ice,4.4],hive:[0x363455,pearl,ice,5.55],skyfort:[0x344765,pearl,ice,3.8],ufo:[0x37637a,chrome,cyan,1.12],
  ufo2:[0x40335b,0xbb78ef,blue,.85]
}
function liftParts({kind,outer,span}){
  const [armor,trim,light,mount]=drives[kind]
  const ring=kind==='invert'||kind==='voidwalker'||kind==='hive'||kind==='ufo'||kind==='ufo2'
  const pad=parts(),hand=parts(),board=parts(),base=parts(),arm=parts(),rod=parts(),ram=parts()
  const stow=outer-1.06
  if(kind==='hive'||kind==='ufo'){
    // The circular iris rests on a central boss with two short outriggers.
    disc(pad,armor,0,-.048,0,1.207,.08,1.138)
    disc(pad,rubber,0,-.007,0,1.134,.012,1.046)
    disc(pad,chrome,0,-.094,0,.469,.057,.469)
  }else if(kind==='ufo2'){
    // A split nacelle narrows towards the curved pod entrance.
    pad.add(armor,0,-.048,0,1.116,.08,.653)
    pad.add(rubber,0,-.007,0,1.092,.012,.609)
  }else if(kind==='spider'){
    // The central spine and radial struts carry two separate foot rests.
    pad.add(armor,0,-.062,0,1.075,.063,.122)
    for(const s of sides){
      pad.add(steel,0,-.036,.157*s,1.115,.051,.295)
      pad.add(rubber,0,-.007,.157*s,1.09,.012,.281)
      for(const d of sides){
        pad.rail(armor,[0,-.065,0],[.508*d,-.065,.47*s],.066)
        pad.rail(trim,[0,-.067,s*.124],[.496*d,-.067,.468*s],.021)
      }
      pad.rail(armor,[-.507,-.048,.458*s],[.51,-.048,.458*s],.071)
    }
  }else{
    pad.add(armor,0,-.048,0,1.116,.08,.976)
    pad.add(rubber,0,-.007,0,1.024,.012,.87)
  }
  for(const s of sides){
    if(ring){
      pad.rail(armor,[-.475,-.04,.467*s],[-.241,-.04,.333*s],.102)
      if(kind==='ufo2'){
        const wing=[[.43,-.041,s*.29],[.269,-.041,s*.463],[-.271,-.041,s*.476],[-.49,-.041,s*.32]]
        tube(pad,trim,wing,.045)
        tube(pad,light,wing.map(([x,y,z])=>[x,y+.039,z]),.008)
        pad.face(armor,wing)
      }
    }else{
      pad.add(trim,.536*s,-.037,0,.05,.081,.966)
      pad.add(light,.536*s,.004,0,.028,.006,.94)
      for(let i=-2;i<=2;i++){
        pad.add(steel,.102*i,-.001,s*.232,.04,.016,kind==='spider'?.206:.375)
        if(kind!=='spider')pad.add(dark,.192*i,-.041,s*.492,.115,.04,.014)
      }
    }
    if(kind==='mech'){
      for(let i=-1;i<=1;i++)pad.add(trim,.386*s,.002,.19*i,.055,.009,.14,0,.41)
      // Gussets on the underside, clear of the two moving heels.
      pad.add(steel,.413*s,-.115,0,.148,.073,.798)
      for(let i=-1;i<=1;i++)disc(pad,trim,.413*s,-.149,i*.264,.072,.031,.072)
    }else if((kind==='skyfort'||kind==='frigate')){
      // Catwalk truss and illuminated runway bars down both outside edges.
      const z=.462*s
      pad.rail(steel,[-.49,-.143,z],[.49,-.143,z],.036)
      for(let i=0;i<4;i++){
        const x=-.49+.245*i
        pad.rail(trim,[x,-.143,z],[x+.122,-.063,z],.024)
        pad.rail(trim,[x+.122,-.063,z],[x+.245,-.143,z],.024)
        pad.add(light,x+.122,-.003,z,.17,.012,.021)
      }
    }
    // Sliding boarding bridge, two landing sockets and double-acting
    // sleeves, all indexed once per vehicle type.
    board.add(trim,0,-.045,s*.397,1,.073,.044)
    board.add(light,0,-.004,s*.397,1,.012,.019)
    // Space the long carrier's rams outside the hand grips. Extend
    // the heel of each socket to meet the edge of the deck.
    const z=s*((kind==='skyfort'||kind==='frigate')?.56:.467)
    base.rail(armor,[mount,-.122,z],[stow,-.122,z],.119,.142)
    base.rail(trim,[mount,-.122,z],[mount,-.115,s*(span+.085)],.104)
    base.rail(armor,[mount,-.115,s*(span+.085)],[mount+.28,.114,s*(span+.085)],.161)
    base.add(armor,stow,-.029,z,.238,.31,.17)
    base.add(trim,stow,.108,z,.242,.066,.202)
    disc(base,steel,stow,-.081,z+s*.09,.126,.044,.126,Math.PI/2)
    arm.add(steel,.5,0,z,1,.08,.084)
    arm.add(light,.51,0,z+s*.044,.88,.018,.008)
    disc(rod,chrome,0,-.5,z,.062,1,.062)
    disc(rod,armor,0,-.235,z,.118,.476,.118)
    disc(rod,trim,0,-.452,z,.132,.048,.132)
    disc(rod,light,0,-.392,z,.121,.018,.121)
    disc(ram,armor,0,-.5,z,.085,1,.085)
    disc(ram,trim,0,-.077,z,.096,.154,.096)
    pad.add(armor,-.475,-.027,z,.157,.087,(kind==='skyfort'||kind==='frigate')?.186:.108)
    disc(pad,trim,-.475,-.023,z+s*.055,.069,.025,.069,Math.PI/2)
  }
  if(ring){
    for(const radius of [.328,.389]){
      const arc=Array.from({length:33},(_,i)=>[Math.sin(i*Math.PI/16)*radius,.002,Math.cos(i*Math.PI/16)*radius*(kind==='ufo' ? 1 : .714)])
      tube(pad,radius<.36?trim:light,arc,.005,6)
    }
  }
  board.add(armor,0,-.052,0,1,.08,.832)
  for(let i=-3;i<=3;i++)board.add(rubber,0,-.013,i*.095,1,.011,.064)
  disc(hand,chrome,0,0,0,.042,1,.042)
  disc(hand,armor,0,-.402,0,.075,.196,.075)
  disc(hand,rubber,0,.277,0,.053,.37,.053)
  disc(hand,light,0,.47,0,.062,.023,.062)
  disc(hand,trim,0,.49,0,.063,.02,.063)
  return {pad:pad.finishMesh().scale(1,1/.084,1),hand:hand.finishMesh(),board:board.finishMesh().scale(1,1/.084,1),
    base:base.finishMesh(),arm:arm.finishMesh(),rod:rod.finishMesh(),ram:ram.finishMesh()}
}

function poweredLift(root,info){
  const {side,outer,edge,deck,landing,kind}=info
  if(!fittings.has(kind))fittings.set(kind,liftParts(info))
  const art=fittings.get(kind)
  const group=new T.Group(),drive=new T.Group()
  group.name='boardingLift'
  drive.name='boardingDrive'
  root.add(group,drive)
  const pad=mesh(group,'tractionDeck',art.pad),board=mesh(group,'gangway',art.board)
  pad.scale.y=.084
  board.scale.y=.084
  const poles=sides.map(d=>{
    const pole=mesh(group,'handrail',art.hand)
    pole.position.set(-.245,.52,d*.444)
    return pole
  })
  drive.position.set(0,deck,landing)
  drive.scale.x=side
  mesh(drive,'chassisMount',art.base)
  const arm=mesh(drive,'slidingBoom',art.arm),rod=mesh(drive,'hydraulicSleeves',art.rod)
  const ram=mesh(drive,'telescopingRam',art.ram)
  const span=Math.max(.12,edge-Math.max(.04,side*info.x-.07)),stow=outer-1.06
  return ({height,reach,bridge})=>{
    const x=stow+reach*1.06
    group.position.set(side*x,height,landing)
    group.scale.set(side*reach,1,1)
    const extend=Math.max(0,Math.min(1,(height/Math.max(.001,deck)-.58)/.42))*bridge
    board.scale.x=Math.max(.001,span*extend)
    board.position.x=-.547-board.scale.x*.5
    board.visible=extend>.001
    for(const p of poles){
      p.scale.y=Math.max(.91,Math.min(1.04,.25+deck*1.8))*reach
      p.position.y=p.scale.y*.5
    }
    // The upper carriage runs on the chassis. Its rams end at the
    // actual outboard deck sockets throughout deployment and stowage.
    const joint=x-.475*reach,travel=deck-height+.13
    arm.position.set(stow,.107,0)
    arm.scale.x=joint-stow
    rod.position.set(joint,.107,0)
    rod.scale.y=travel
    ram.position.set(joint,.107-.624*travel,0)
    ram.scale.y=.376*travel
  }
}

export function boardingSteps(root,info){
  return info.climb?fixedSteps(root,info):poweredLift(root,info)
}
