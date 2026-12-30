import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {parts,finish,chrome,carbon,dark,rubber} from './coach.js'
import {WEAPON,weapons,categoryOf,isGun} from './arsenal.js'
import {barrelLengths,clipPosition} from './stance.js'

const {PI,sin,cos,min,max}=Math
const tau=2*PI,steel=0x627187,alloy=0x354257,brass=0xc08c47,ivory=0xf2e4c8,glass=0x226483
const shared=new Map(),paint=finish(0xffffff)
const outline=new T.CylinderGeometry(.5,.5,1,16),hoop=new T.TorusGeometry(1,.123,6,20)
function surface(){
  const m=parts()
  // A lathed profile in metres, with a separate lip and dark recessed bore.
  m.turn=(color,rings,x=0,y=.096,vertical=false,steps=16)=>m.skin(color,
    Array.from({length:steps+1},(_,i)=>{
      const angle=i*tau/steps,a=cos(angle),b=sin(angle)
      return rings.map(([z,r])=>vertical?[x+a*r,z,y+b*r]:[x+a*r,y+b*r,z])
    }))
  m.axle=(c,x,y,start,end,r)=>m.stamp(outline,c,x,y,(start+end)/2,r*2,Math.abs(end-start),r*2,PI/2)
  return m
}
function packed(key,build){
  if(!shared.has(key)){
    const m=surface()
    build(m)
    const g=m.finishMesh()
    g.computeBoundingBox()
    shared.set(key,g)
  }
  return shared.get(key)
}
function mesh(name,geometry){
  const part=new T.Mesh(geometry,paint)
  part.name=name
  return part
}
function payload(k,m,offset=0){
  const {turn,add,rail,stamp}=m
  if(k===WEAPON.ROCKET){
    const cone=(c,profile)=>turn(c,profile.map(([z,r])=>[z+offset,r]),0,0)
    cone(steel,[[-.18,0],[-.18,.041],[.05,.041],[.07,.059],[.143,.059],[.21,.014],[.212,0]])
    cone(0x687452,[[.041,.042],[.071,.063],[.14,.063],[.198,.025]])
    cone(brass,[[.112,.064],[.129,.064]])
    cone(chrome,[[.194,.022],[.218,.011],[.219,0]])
    for(let i=0;i<4;i++){
      const a=i*PI/2
      add(carbon,.057*cos(a),.057*sin(a),offset-.125,.05,.006,.077,0,0,a)
    }
  }else if(k===WEAPON.GRENADE_LAUNCHER){
    turn(brass,[[-.078,0],[-.078,.048],[.021,.048],[.022,0]],0,0)
    turn(0x658062,[[0,.046],[.045,.046],[.073,.027],[.079,0]],0,0)
    turn(0xff7e21,[[.021,.048],[.037,.048]],0,0)
  }else if(k===WEAPON.SMOKE){
    const shell=(c,r)=>turn(c,r,0,0,true)
    shell(steel,[[-.118,0],[-.118,.062],[-.105,.065],[.081,.065],[.092,.054],[.094,0]])
    shell(ivory,[[-.081,.066],[.058,.066]])
    shell(0x33b991,[[-.057,.067],[-.031,.067],[.012,.067],[.03,.067]])
    for(let i=0;i<8;i++){
      const a=i*PI/4
      add(rubber,.058*cos(a),.072,.058*sin(a),.017,.011,.015)
    }
    shell(carbon,[[.086,.044],[.125,.04],[.126,0]])
    add(chrome,0,.128,.018,.041,.018,.109)
    rail(alloy,[0,.133,.066],[0,.027,.079],.032,.014)
    stamp(hoop,chrome,-.024,.122,-.044,.03,.03,.03,0,PI/2)
  }else if(k===WEAPON.MOLOTOV){
    const bottle=(c,r)=>turn(c,r,0,0,true,20)
    bottle(0x17483c,[[-.184,0],[-.184,.057],[-.167,.069],[.026,.069],[.067,.052],[.084,.031],[.167,.028],[.17,0]])
    bottle(0xbd7736,[[-.123,.07],[-.034,.07]])
    bottle(0x4b291d,[[-.093,.071],[-.062,.071]])
    bottle(brass,[[.15,.029],[.174,.035]])
    rail(ivory,[0,.148,0],[.025,.233,0],.035,.022)
    rail(ivory,[.025,.233,0],[.09,.185,.032],.036,.016)
    for(let i=0;i<4;i++)add(0x9f3931,.079+.008*i,.181-i*.011,.032,.03,.013,.016)
  }
}
export function projectileModel(k){
  const group=new T.Group()
  const body=mesh(['rocket','grenadeRound','smokeTin','fireBottle'][k-20],packed('payload'+k,m=>payload(k,m)))
  if(k===WEAPON.ROCKET)body.scale.multiplyScalar(1.8)
  group.add(body)
  group.userData.update=g=>{
    if(!Number.isFinite(g.fuse))return
    const t=weapons[k].fuse-g.fuse
    if(g.rest)body.rotation.set(k===WEAPON.MOLOTOV?-1.535:-1.43,.18,.2)
    else if(k<WEAPON.SMOKE)body.rotation.set(-Math.atan2(g.vy,Math.hypot(g.vx,g.vz)),Math.atan2(g.vx,g.vz)-(g.yaw||0),t*7,'YXZ')
    else body.rotation.set(t*(k===WEAPON.MOLOTOV?6:11),t*4,t*2)
  }
  return group
}

function melee(k,{turn,rail,face,add}){
  if(k===WEAPON.KNIFE){
    for(const x of [-1,1]){
      const edge=[x*.009,0,.261]
      face(chrome,[[0,-.031,.081],[0,-.027,.238],[0,.017,.325],edge,[x*.01,0,.081]])
      face(steel,[[x*.01,0,.081],edge,[0,.017,.325],[0,.027,.081]])
      for(let i=0;i<6;i++)add(carbon,.006*x,.021,.09+i*.014,.008,.021,.006,.35)
    }
    add(alloy,0,0,.074,.038,.134,.018)
    turn(0x794531,[[-.133,.018],[-.126,.032],[.067,.032]],0,0)
  }else if(k===WEAPON.BAT){
    turn(0xb97842,[[-.137,0],[-.137,.04],[-.116,.043],[-.107,.027],[.08,.026],[.363,.044],[.496,.059],[.657,.061],[.69,.049],[.696,0]],0,0,false,20)
    for(const z of [.432,.471,.655])turn(0x492c27,[[z,.054],[z+.011,.056]],0,0)
    for(const y of [-.052,.052])rail(0xe2a561,[0,y,.544],[0,y*.91,.637],.029,.022)
    turn(brass,[[.533,.061],[.542,.061]],0,0)
  }else{
    turn(alloy,[[-.145,0],[-.145,.04],[.168,.04],[.179,.032],[.559,.031],[.592,.039],[.605,.033],[.605,0]],0,0)
    for(const z of [.082,.132,.567])turn(brass,[[z,.041],[z+.021,.041]],0,0)
  }
  for(let i=0;i<10;i++)turn(rubber,[[-.108+i*.017,.033],[-.094+i*.017,.035]],0,0)
}

const accents=[0,0,0xd79148,0x4cb6c2,0x9c5230,0xafbdc8,0x81987d,0,0,0,0,
  0xcbb57a,0x227c8e,0xb69763,0x983b35,0x5c9581,0xac8153,0xd8a668,0x638da8,0xe89d37,0x748852,0xe17338]
const skins=[0,0,0x536073,0x242d42,0x484353,0x445061,0x545d58,0,0,0,0,
  0x817666,0x303d4b,0x525c67,0x424656,0x364753,0x716456,0x594e43,0x445270,0x444754,0x526342,0x494c5c]

function grip(k,{add,rail}){
  add(rubber,0,-.018,-.006,.064,.169,.078,.22)
  add(alloy,0,-.088,-.023,.073,.019,.081,.22)
  for(const d of [-1,1]){
    add(carbon,.031*d,-.018,-.009,.013,.132,.066,.22)
    for(let i=0;i<6;i++)add(steel,.039*d,-.072+i*.019,-.024+.004*i,.004,.004,.048,.19)
    add(accents[k],.038*d,.033,.004,.006,.013,.045)
  }
  // Trigger bow with daylight inside the loop.
  rail(alloy,[0,.067,.092],[0,-.009,.094],.021,.012)
  rail(alloy,[0,-.009,.094],[0,-.014,.018],.021,.012)
  rail(chrome,[0,.055,.057],[0,.009,.072],.011,.009)
}
function butt(k,{add,rail,stamp}){
  const wood=k===WEAPON.SHOTGUN||k===WEAPON.HEAVY_RIFLE,wire=k===WEAPON.SMG||k===WEAPON.TACTICAL_SMG||k===WEAPON.CARBINE||k===WEAPON.GRENADE_LAUNCHER
  const material=wood?accents[k]:skins[k],x=-.042,z=k===WEAPON.SMG?-.185:k===WEAPON.HEAVY_SNIPER?-.242:-.213
  rail(material,[-.01,.086,-.03],[x,.061,z],wire?.039:.074,wire?.031:.078)
  if(wire)rail(steel,[0,.043,-.022],[x,-.03,z],.021,.021)
  else{
    rail(material,[0,.052,-.066],[x,-.02,z],.058,.067)
    add(carbon,x,.038,z+.023,.074,.129,.057)
    add(wood?0x583628:rubber,x,.111,z+.064,.069,.026,.112)
    for(const d of [-1,1])stamp(outline,chrome,x+.037*d,.052,z+.025,.011,.005,.011,0,0,PI/2)
  }
  add(rubber,x,.023,z,.079,.154,.031,-.055)
  for(let i=0;i<6;i++)add(carbon,x,-.028+i*.02,z-.018,.075,.009,.009)
}
function optic(k,m){
  const {add,axle,turn,stamp}=m
  const scoped=categoryOf(k)===5
  if(scoped){
    const r=k===WEAPON.HEAVY_SNIPER?.056:k===WEAPON.MARKSMAN?.039:.045,high=.208
    for(const z of [.045,.222]){
      add(carbon,0,.166,z,.056,.058,.031)
      axle(steel,0,high,z-.012,z+.012,.041)
    }
    turn(dark,[[-.055,r],[.013,r],[.039,.033],[.229,.033],[.286,r*1.14],[.342,r*1.14],[.343,r]],0,high)
    for(const [z,d] of [[-.052,-1],[.336,1]]){
      axle(glass,0,high,z,z+.004,r*.96)
      axle(0x79baca,0,high+r*.28,z+.005*d,z+.006*d,r*.28)
    }
    for(const z of [-.039,.019,.312])turn(accents[k],[[z,r*1.158],[z+.011,r*1.158]],0,high)
    stamp(outline,steel,0,.256,.135,.052,.036,.052)
    stamp(outline,carbon,.038,high,.135,.049,.044,.049,0,0,PI/2)
  }else if([13,14,15,16,20,21].includes(k)){
    for(const x of [-.037,.037])add(alloy,x,.184,.1,.012,.072,.048)
    add(steel,0,.221,.1,.081,.009,.048)
    add(carbon,0,.15,.092,.091,.023,.113)
    add(accents[k],0,.188,.093,.008,.008,.007)
  }else{
    for(const d of [-1,1]){
      add(dark,d*.023,.158,-.021,.018,.028,.034)
      add(accents[k],d*.023,.165,-.039,.008,.009,.004)
    }
    const front=barrelLengths[k]*(k===WEAPON.SILENCED_PISTOL?.535:.644)
    add(carbon,0,.152,front,.019,.032,.033)
    add(accents[k],0,.161,front-.017,.008,.011,.005)
  }
}
function receiver(k,m){
  const {add,axle,turn,stamp,rail}=m
  const r=barrelLengths[k],cat=categoryOf(k),pistol=cat===1,shade=skins[k],tone=accents[k],clip=clipPosition(k,0)
  grip(k,m)
  if(!pistol&&k!==WEAPON.GATLING&&k!==WEAPON.ROCKET)butt(k,m)
  if(k===WEAPON.GATLING){
    turn(steel,[[-.129,0],[-.123,.102],[-.097,.115],[.191,.115],[.216,.102],[.24,.101]],0,.104)
    for(const z of [-.122,.134,.193])axle(carbon,0,.104,z,z+.023,.121)
    for(let j=0;j<8;j++){
      const a=tau*j/8
      add(shade,.113*cos(a),.104+.113*sin(a),.027,.022,.061,.185,0,0,a)
    }
    for(const z of [.015,.208])rail(steel,[.072,.16,z],[.081,.218,z],.025)
    rail(rubber,[.08,.21,.015],[.08,.21,.208],.036)
    for(let i=0;i<9;i++)axle(brass,-.113,.033-i*.019,.033,.131,.009)
    return
  }
  if(k===WEAPON.ROCKET){
    turn(shade,[[-.387,.082],[-.372,.093],[-.291,.071],[.535,.071],[.558,.079],[.633,.079],[.634,.064]])
    for(const z of [-.38,-.234,-.185,.292,.536,.6])axle(rubber,0,.096,z,z+.023,z<-.32?.096:.081)
    for(let i=0;i<9;i++)axle(0x293629,0,.096,-.158+i*.035,-.133+i*.035,.074)
    add(brass,.074,.098,.194,.009,.04,.097)
    add(rubber,0,.006,.111,.063,.123,.059,.19)
    optic(k,m)
    return
  }
  if(k===WEAPON.GRENADE_LAUNCHER){
    axle(steel,0,.091,.159,r,.066)
    for(let i=0;i<5;i++)axle(carbon,0,.091,.338+i*.033,.355+i*.033,.072)
    add(alloy,0,.131,.065,.089,.045,.29)
    optic(k,m)
    return
  }
  const length=pistol?(k===WEAPON.SILENCED_PISTOL?.218:r*.81):min(.385,r*.68)
  add(shade,0,pistol?.069:.094,(length-.056)*.5,.088,pistol?.052:.098,length+.056)
  for(const d of [-1,1]){
    const x=.044*d
    add(carbon,x,.083,.069,.009,.024,.154)
    add(tone,x,.065,.018,.011,.007,.051)
    for(const z of [-.027,.122])stamp(outline,chrome,x,.088,z,.009,.012,.009,0,0,PI/2)
    if(!pistol){
      add(steel,x,.113,.083,.008,.027,.104)
      add(dark,x*1.08,.113,.065,.008,.022,.082)
      add(tone,x*.965,.052,clip.grip,.016,.047,.077)
    }
  }
  if(!pistol){
    const end=r*(k===WEAPON.HEAVY_SNIPER?.59:.778)
    axle(shade,0,.094,length*.6,end,.047)
    for(let i=0;i<9;i++)add(carbon,0,.145,.025+.031*i,.09,.013,.016)
    if(k!==WEAPON.SHOTGUN)for(let i=0;i<7;i++){
      const z=length*.7+(end-length*.74)*i/7
      axle(i===0?tone:rubber,0,.094,z,z+.011,.051)
    }
    if(k===WEAPON.TACTICAL_SMG||k===WEAPON.CARBINE)add(rubber,0,.026,clip.grip,.064,.1,.059,-.05)
    if(cat===3)axle(steel,0,.044,.07,r*.9,.024)
    if(k===WEAPON.HEAVY_SNIPER)for(const d of [-1,1])rail(carbon,[0,.076,.43],[d*.049,.028,.731],.018)
  }
  const wide=k===WEAPON.SILENCED_PISTOL||k===WEAPON.HEAVY_SNIPER||cat===3
  axle(steel,0,.096,length*.82,r-.014,wide?.026:.022)
  const radius=wide?.04:.031
  const z=k===WEAPON.SILENCED_PISTOL?.256:r-(k===WEAPON.HEAVY_SNIPER?.122:.056)
  turn(dark,[[z,radius],[r-.007,radius],[r,radius-.004],[r,.016],[r-.02,.016]])
  axle(rubber,0,.096,r-.024,r-.02,.019)
  for(let i=0;i<(k===WEAPON.SILENCED_PISTOL?8:3);i++)axle(i===0?tone:alloy,0,.096,z+.014*i,z+.014*i+.006,radius+.0015)
  optic(k,m)
}

function mechanism(k,{axle,add,turn,rail}){
  const cat=categoryOf(k),tip=barrelLengths[k]
  if(k===WEAPON.GATLING){
    for(let j=0;j<6;j++){
      const a=tau*j/6,x=.071*cos(a),y=.071*sin(a)
      axle(alloy,x,y,.182,tip-.071,.024)
      turn(steel,[[tip-.08,.026],[tip-.009,.026],[tip,.022],[tip,.015],[tip-.024,.015]],x,y)
      axle(dark,x,y,tip-.027,tip-.022,.016)
      for(const z of [.33,.611,.717])add(j===0?brass:alloy,x*1.33,y*1.33,z,.022,.023,.044,0,0,a)
    }
    for(const z of [.245,.32,.6,.708])axle(carbon,0,0,z,z+.036,.101)
    axle(steel,0,0,.208,.758,.023)
  }else if(cat===1){
    const end=k===WEAPON.SILENCED_PISTOL?.228:tip*.81,length=end+.054
    add(skins[k],0,.109,end-length*.5,.083,.047,length)
    add(alloy,0,.129,end-length*.5,.064,.017,length)
    for(const d of [-1,1]){
      for(let i=0;i<6;i++)add(carbon,d*.042,.11,-.04+i*.011,.006,.046,.006,-.23)
      add(carbon,.033*d,.145,-.029,.019,.028,.025)
      add(accents[k],.033*d,.15,-.043,.007,.006,.006)
    }
    add(rubber,0,.143,end-.011,.014,.026,.018)
    add(ivory,0,.15,end-.02,.006,.007,.006)
    add(steel,0,.098,-.056,.05,.038,.007)
    add(dark,0,.105,-.062,.012,.014,.006)
    if(k===WEAPON.HEAVY_PISTOL)for(let i=0;i<5;i++)add(carbon,0,.137,.085+i*.027,.057,.006,.012)
  }else if(k===WEAPON.SHOTGUN){
    const z=clipPosition(k,0).grip
    axle(accents[k],0,.035,z-.056,z+.12,.05)
    for(let j=0;j<9;j++)axle(0x5c3528,0,.035,z-.042+j*.017,z-.035+j*.017,.051)
  }else{
    add(chrome,-.049,.115,.083,.009,.02,.069)
    const length=cat===5?.083:.039
    rail(steel,[-.044,.118,.068],[-.044-length,.11,.061],.018)
    add(carbon,-.041-length,.106,.059,.025,.029,.042,-.15)
  }
}

function feed(k,m){
  const {add,axle,turn}=m
  if(k===WEAPON.ROCKET){
    // The rear of the round is held at the marked grip. The nose remains
    // attached to that same transform while the player seats the round.
    payload(20,m,.411)
    axle(alloy,0,0,-.027,.258,.031)
    axle(steel,0,0,-.016,.046,.039)
  }else if(k===WEAPON.GATLING){
    add(0x53634b,.016,-.024,-.027,.234,.18,.172)
    for(const x of [-.07,0,.07])add(carbon,x,-.018,-.027,.017,.191,.181)
    add(brass,.118,-.058,-.027,.038,.024,.182)
  }else if(k===WEAPON.GRENADE_LAUNCHER){
    axle(skins[k],0,.036,-.104,.097,.125)
    for(let i=0;i<6;i++){
      const x=.084*cos(i*PI/3),y=.036+.084*sin(i*PI/3)
      axle(alloy,x,y,-.115,.1,.049)
      axle(brass,x,y,-.117,-.114,.036)
      axle(carbon,x,y,-.119,-.117,.017)
    }
    for(const z of [-.096,.071])axle(carbon,0,.036,z,z+.017,.135)
  }else if(k===WEAPON.SHOTGUN){
    turn(0xab3d26,[[-.064,.022],[.061,.022],[.061,0]],0,0)
    axle(brass,0,0,-.073,-.048,.024)
  }else{
    const pistol=categoryOf(k)===1,h=pistol?.124:k===WEAPON.SMG||k===WEAPON.TACTICAL_SMG?.215:k===WEAPON.HEAVY_SNIPER?.123:.176
    const w=pistol?.054:k===WEAPON.AUTO_SHOTGUN?.091:.076,d=k===WEAPON.HEAVY_SNIPER?.137:pistol?.065:k===WEAPON.SMG?.062:.104
    const curve=k===WEAPON.HEAVY_RIFLE||k===WEAPON.RIFLE?.22:k===WEAPON.TACTICAL_SMG?.12:0
    for(let j=0;j<4;j++){
      const z=curve*h*j*j*.09,y=h*(.39-j*.25)
      add(j===3?dark:alloy,0,y,z,w,h*.286,d,-curve*j*.37)
      for(const x of [-1,1])add(carbon,x*w*.487,y,z,.009,h*.24,d*.86,-curve*j*.37)
    }
    add(accents[k],0,-.479*h,curve*h,w+.008,.014,d+.011,-curve)
    add(brass,0,.49*h,0,w*.4,.023,d*.82)
  }
}

// Instances share vertex buffers, even during rapid perspective/weapon swaps.
// Only the feed and the action move independently of the receiver.
const hot=[]
function barrelMaterial(heat){
  const n=Math.round(min(1,max(0,heat))*16)
  if(!n)return paint
  if(!hot[n]){
    const material=paint.clone()
    material.emissiveMap=null
    material.emissive.setRGB(.56*(n/16)**2,.064*(n/16)**3,.006*n/16)
    hot[n]=material
  }
  return hot[n]
}
function workingGun(k){
  const group=new T.Group(),cat=categoryOf(k)
  const body=mesh('receiver',packed('body'+k,m=>receiver(k,m)))
  const mag=mesh('magazine',packed('clip'+k,m=>feed(k,m)))
  const motion=k===WEAPON.ROCKET?null:mesh(k===WEAPON.GATLING?'barrelCluster':k===WEAPON.SHOTGUN?'pump':cat===1?'slide':'bolt',
    packed('bolt'+k,m=>mechanism(k,m)))
  group.add(body,mag)
  if(motion)group.add(motion)
  group.userData.tip=point=>{
    if(k===WEAPON.GATLING){
      // Use whichever of the six real bores has reached the firing port.
      const turn=motion.rotation.z,step=tau/6
      const angle=turn+Math.round((PI/2-turn)/step)*step
      return point.set(.071*cos(angle),.104+.071*sin(angle),barrelLengths[k])
    }
    return point.set(0,k===WEAPON.GRENADE_LAUNCHER?.091:.096,k===WEAPON.ROCKET&&!mag.visible?.634:barrelLengths[k])
  }
  let band=paint
  group.userData.animate=(s,clip,dt)=>{
    const loaded=s.loaded??((s.inventory?.[k]?.ammo??1)>0)
    mag.position.set(clip.x,clip.y,clip.z)
    mag.rotation.set(clip.tilt,0,0)
    const age=s.action==='shoot'?max(0,s.age||0):Infinity
    const cycle=age<.115?sin(PI*age/.115):0
    if(k===WEAPON.ROCKET){
      mag.visible=loaded||!!s.reload&&clip.time>.21
    }else if(k===WEAPON.GATLING){
      motion.position.y=.104
      motion.rotation.z=(motion.rotation.z+tau*3.81*(s.spin||0)*dt)%tau
      const material=barrelMaterial(s.overheat?1:s.heat||0)
      if(material!==band)motion.material=band=material
    }else if(k===WEAPON.SHOTGUN){
      mag.visible=!!s.reload&&clip.time>.13&&clip.time<.85
      motion.position.z=clip.grip-.153
    }else{
      const locked=!loaded&&cat===1&&(!s.reload||clip.time<.81)
      const rack=clip.time>.785?sin((clip.time-.785)*PI/.215):0
      motion.position.z=-(cat===1?.046:.055)*max(locked?1:0,cycle,rack)
      if(k===WEAPON.GRENADE_LAUNCHER)mag.rotation.z=cycle*.14
    }
  }
  group.userData.animate({},clipPosition(k,0),0)
  return group
}
export function weaponModel(k,detachable=false){
  if(k===WEAPON.SMOKE||k===WEAPON.MOLOTOV)return projectileModel(k)
  const group=new T.Group()
  if(!k)return group
  if(!isGun(k))return group.add(mesh('melee',packed('melee'+k,m=>melee(k,m))))
  if(detachable)return workingGun(k)
  const key='fixed'+k
  if(!shared.has(key)){
    const gun=workingGun(k)
    gun.updateMatrixWorld()
    const geometry=mergeGeometries(gun.children.filter(n=>n.visible).map(n=>n.geometry.clone().applyMatrix4(n.matrix)))
    shared.set(key,geometry)
  }
  return group.add(mesh('stored',shared.get(key)))
}
