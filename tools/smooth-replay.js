// Browser fixtures for the local single-guest bench. Each factory is injected
// by value, with no imports, sockets, timers or writes to the live snapshot.
// Absolute milliseconds drive poses. Fire one effect per crossed cue, even
// when the slower profile misses a frame. Each cut lasts 2500 ms.
export function replay(){
  const names=['barrage','doorway','distantFire','backlight','smoke','crossing',
    'scope','mirror','turret','thermal','range','midfield']
  const {PI,sin,cos,atan2}=Math
  let previous=-1
  return (at,state,me,view,options,scene)=>{
    const cut=Math.floor(at/2500),name=names[cut%names.length]
    const sec=at/1000-cut*2.5,u=sec/2.5
    const last=previous>at?-1:previous/1000-cut*2.5
    previous=at
    const cue=time=>last<time&&time<=sec
    const players=new Map(),vehicles=new Map(),npcs=new Map(),craft=new Map(),projectiles=new Map()
    const frame={...state,players,vehicles,npcs,craft,projectiles}
    const home=-96,start=-111
    const self={...me,x:home,y:0,z:start,yaw:0,pitch:-.04,bodyYaw:0,speed:0,
      vehicle:null,kind:null,transfer:null,seat:0,rideGun:false,weapon:0,aim:false,
      action:'idle',age:sec,hit:0,reload:0,hp:100,inventory:{...me.inventory}}
    players.set(self.id,self)
    const lens={...view,settings:{...options,firstPerson:false},received:undefined,tick:(2+at/1000%30)*30,
      aim:false,scopeZoom:2,magnification:1,thermal:false,photo:null,rear:false,predictedCar:null,
      pin:null,flash:null,draw:null,gun:null,swing:null,gestures:null,kickX:0,kickY:0}
    function enemy(i,x,z,weapon=5,extra={}){
      const yaw=atan2(self.x-x,self.z-z)
      const a={...self,id:'p'+(9100+i),name:'靶手'+i,number:0,look:(i*5)%24,x,y:0,z,yaw,bodyYaw:yaw,
        pitch:0,weapon,aim:!!weapon,vehicle:null,kind:null,inventory:undefined,...extra}
      players.set(a.id,a)
      return a
    }
    function officer(i,x,z){
      const a={id:'n'+(9300+i),role:'cop',variant:i,x,y:0,z,yaw:atan2(self.x-x,self.z-z),
        action:'shoot',age:(sec+i*.06)%.31,speed:0,hp:100,hit:0,weapon:2,aim:true,pitch:0}
      npcs.set(a.id,a)
      return a
    }
    function car(i,x,z,yaw,speed,driver,kind='sedan'){
      const v={id:'v'+(9100+i),x,y:0,z,yaw,speed,kind,hp:kind==='tank'?1232:280,
        seats:[driver?.id??null,null],steer:0,spin:0,braking:0,slip:0,lateral:0,roll:0,
        turret:0,elevation:0,extension:1,recoil:0,gunWait:0,trackError:0,rounds:8}
      vehicles.set(v.id,v)
      if(driver)Object.assign(driver,{x,z,yaw,bodyYaw:yaw,vehicle:v.id,kind,seat:0,weapon:0,aim:false,action:'ride'})
      return v
    }
    function projectile(i,kind,x,y,z,extra){
      const id='g'+(9500+i)
      projectiles.set(id,{id,kind,x,y,z,yaw:PI,pitch:0,vx:0,vy:0,vz:0,...extra})
    }
    function shot(a,delay,interval){
      const n=Math.floor((sec-delay)/interval)
      if(n<0)return
      const when=delay+n*interval
      a.action='shoot';a.age=sec-when
      // A nearby road hit is the normal render path for a distant hitscan.
      if(cue(when))scene.effect({type:'shot',id:a.id,weapon:a.weapon,first:true,x:a.x,y:1.49,z:a.z,
        tx:self.x+(n%2?-.56:.58),ty:.01,tz:self.z-1.2},self,'road')
    }
    function salvo(count,first,step){
      for(let i=0;i<count;i++){
        const impact=first+i*step,remaining=impact-sec,side=i%2?1:-1
        const x=home+side*(1.4+(i%4)*.69),z=start+8+(i*7)%22
        const vx=side*(i%3+1)*.72,vz=-(i%2?94:82),vy=-1.72-(i%4)
        if(remaining>0)projectile(i,'bolt',x-vx*remaining,.22-vy*remaining,z-vz*remaining,
          {vx,vy,vz,yaw:atan2(vx,vz),pitch:atan2(vy,Math.hypot(vx,vz)),fuse:remaining})
        if(cue(impact))scene.effect({type:'boom',projectile:'g'+(9500+i),x,y:.22,z,vx,vz,radius:6.4,weapon:20},self)
      }
    }
    switch(name){
      case 'barrage':
        salvo(14,.28,.164)
        enemy(1,-96,115,17)
        car(1,-93,56,PI,0,enemy(2,-93,56,0),'tank')
        break
      case 'doorway': {
        // Ximen's solid jamb occupies x=11..14 at z=-11.1, opening x=14..18.
        Object.assign(self,{x:16,z:-4,yaw:PI,pitch:-.064,weapon:2})
        lens.settings.firstPerson=true
        const side=Math.max(0,Math.min(1,(sec-.62)/.88)),out=Math.max(0,sec-1.5)
        const a=enemy(1,12.7+3.3*side,-13+4*out,5,{action:side?'walk':'idle',speed:side?out?4:3.75:0,
          walkX:side&&!out?1:0,walkZ:out?1:0,gaitPhase:Math.max(0,sec-.62)*8})
        if(out>.54)shot(a,2,.28)
        break
      }
      case 'distantFire':
        self.weapon=2;self.pitch=-.013
        shot(enemy(1,home+1.3,start+187,17),.22,1.15)
        shot(enemy(2,home-2.7,start+112,18),.53,.65)
        officer(1,home+3.4,start+58)
        break
      case 'backlight': {
        // Face the city's fixed key (6,10,5) under clear morning light.
        lens.tick=(360+sec)*30
        Object.assign(self,{x:-101,z:-101,yaw:atan2(6,5),pitch:-.066,weapon:5})
        const dx=3-6*u
        shot(enemy(1,-93+dx*.64,-94-dx*.77,5,{speed:2.4,gaitPhase:sec*7}),.36,.35)
        break
      }
      case 'smoke':
      case 'thermal': {
        const thermal=name==='thermal'
        self.z=-121;self.weapon=thermal?17:5;self.aim=true;self.pitch=-.021
        lens.thermal=thermal
        projectile(30,'smoke',home+2.8,0,self.z+18,{weapon:22,fuse:8.1-sec})
        enemy(1,home+2,self.z+30,6)
        enemy(2,home-9+18*u,-96,5,{action:'run',speed:7.2,gaitPhase:sec*11})
        officer(1,home-1.75,self.z+9)
        break
      }
      case 'crossing': {
        const x=home+25*(sec-1.25),z=-96
        self.weapon=2
        car(2,x,z,PI/2,25,enemy(2,x,z,0))
        const runner=enemy(1,home+8-16*u,start+8,3,{speed:6.4,action:'run',gaitPhase:sec*13})
        runner.bodyYaw=-PI/2
        break
      }
      case 'scope': {
        const x=home-2.8+5.6*u
        self.weapon=17;self.aim=true;self.yaw=atan2(x-home,226);self.pitch=-.0014
        lens.scopeZoom=u<.28?2:u<.55?4:8
        shot(enemy(1,x,start+226,18,{speed:2.24,gaitPhase:sec*8}),.24,.64)
        car(2,home+3,start+315,PI,0,enemy(2,home+3,start+315,0))
        break
      }
      case 'mirror': {
        const z=start+7*sec
        lens.settings.firstPerson=true
        car(3,home,z,0,7,self)
        self.pitch=-.013
        car(4,home-2,z-22+sec*3.5,0,10.5,enemy(2,home,z-18,0))
        enemy(1,home+2.6,start-10,6)
        projectile(31,'bolt',home+1.5,1.34,z-91+sec*34,{yaw:0,vz:41})
        officer(1,home+2.7,z+26)
        break
      }
      case 'turret': {
        const x=home+3.2*cos(PI*u)
        const tank=car(5,home,start,0,0,self,'tank')
        self.aim=true;self.pitch=-.012;self.yaw=atan2(x-home,118)
        tank.turret=self.yaw;tank.elevation=self.pitch
        lens.magnification=3
        car(2,x,start+118,PI,0,enemy(2,x,start+118,0))
        shot(enemy(1,home-2,start+93,6),.32,.99)
        break
      }
      case 'range': {
        lens.settings.firstPerson=true
        self.pitch=-.01
        const approach=9-18*u
        for(const [i,d] of [45,84,178,216,270].entries()){
          const x=home+(i-2)*1.68,z=start+d+approach
          enemy(i+1,x,z,6,{action:'run',speed:7.2,gaitPhase:sec*11})
        }
        car(4,home-2.8,start+270+approach,PI,7.2,enemy(7,home,start+270,0))
        officer(1,home+1.7,start+270+approach)
        break
      }
      case 'midfield':
        self.weapon=5;self.aim=true;self.pitch=-.024
        for(let i=0;i<5;i++){
          const x=home+(i%2?1:-1)*(1+i*.62)
          shot(enemy(i+1,x,start+9+i*i*5,5),.12+i*.041,.35)
          officer(i,home+3.55-i*1.76,start+18+i*6)
        }
        projectile(32,'flame',home-3,.06,start+16,{weapon:23,fuse:5-sec})
        salvo(7,.35,.32)
        break
    }
    self.inventory[self.weapon]={ammo:self.weapon===17?4:12,reserve:48}
    Object.assign(lens,{pos:{...self},yaw:self.yaw,pitch:self.pitch,aim:self.aim,online:Array.from(players.keys())})
    return {state:frame,me:self,view:lens,name}
  }
}

// A second independently injectable reel for streaming, rides and transfers.
// Keep the real lobby guest's outfit and use the normal camera throughout.
// Transfer plans are sampled by cameraAnchor/boardingPlayers and driverPose,
// including both arrival sides of the same driver-side door.
export function tour(){
  const names=['spawn','downtown','flight','flyover','park','arcadeWest','arcadeEast',
    'boarding','leaving','hijackNear','hijackFar','scopeSwitch']
  const {PI,sin,cos}=Math
  let spawn
  return (at,state,me,view,options,scene)=>{
    const cut=Math.floor(at/2500),name=names[cut%names.length],s=at/1000-cut*2.5,u=s/2.5
    spawn??={x:me.x,y:me.y,z:me.z,yaw:me.yaw}
    const self={...me,vehicle:null,transfer:null,seat:0,kind:null,rideGun:false,weapon:0,aim:false,
      hp:100,hit:0,reload:0,speed:0,action:'idle',age:s,x:-96,y:0,z:-96,yaw:0,pitch:-.11}
    const lens={...view,settings:{...options,firstPerson:false},received:undefined,tick:(3+at/1000%30)*30,
      scopeZoom:2,magnification:1,thermal:false,photo:null,rear:false,predictedCar:null,
      pin:null,flash:null,draw:null,gun:null,swing:null,gestures:null,kickX:0,kickY:0}
    const players=new Map([[self.id,self]])
    const frame={...state,players,projectiles:new Map()}
    if(name==='spawn'){
      Object.assign(self,spawn)
      self.yaw+=.42*sin(PI*u)
    }else if(name==='downtown'){
      // Start of the room clock is 20:00. Keep passing light and shop clocks
      // tied to the clip, independently of the live guest's connection time.
      self.yaw=-1+u*2.7;self.pitch=.053
      lens.tick=(3+s)*30
    }else if(name==='flight'||name==='flyover'){
      const time=s+(name==='flyover'?2.5:0)
      const jet={id:'c9850',kind:'jet',x:-96,y:108,z:-233+55*time,yaw:0,pitch:0,bank:0,hp:140,
        seats:[self.id],speed:55,lateral:0,steer:0,spin:0,vy:0,rpm:1,gear:0,grounded:false,
        turret:0,elevation:0,extension:1,trackError:0,recoil:0,gunWait:0,rounds:8}
      frame.craft=new Map(state.craft)
      frame.craft.set(jet.id,jet)
      Object.assign(self,{x:jet.x,y:jet.y+.495,z:jet.z+1.23,kind:'jet',vehicle:jet.id,action:'ride',
        pitch:-.51,yaw:.12*sin(time*1.2)})
    }else if(name==='park'){
      Object.assign(self,{x:35,z:-795,pitch:.24,yaw:PI+.59-1.51*u})
    }else if(name==='arcadeWest'||name==='arcadeEast'){
      // Central aisle in each hall, facing the two unobstructed cabinet rows.
      const west=name==='arcadeWest'
      Object.assign(self,{x:west?-640:-51,z:(west?57:-710)+11-u*7,yaw:PI+(west?1:-1)*(.33+.39*u),
        action:'walk',speed:2.8,gaitPhase:s*7,walkX:0,walkZ:-1})
      lens.settings.firstPerson=true
    }else if(name==='scopeSwitch'){
      const on=s%.8>=.23
      Object.assign(self,{z:-111,weapon:17,aim:on,pitch:-.002,
        inventory:{...me.inventory,17:{ammo:4,reserve:32}}})
      const target={...self,id:'p9880',name:'遠靶',number:0,look:13,z:82,x:-96+1.1*cos(s*2),
        yaw:PI,bodyYaw:PI,action:'walk',speed:2,gaitPhase:s*7,aim:true}
      players.set(target.id,target)
      frame.vehicles=new Map();frame.npcs=new Map();frame.craft=new Map()
    }else{
      const out=name==='leaving',jack=name==='hijackNear'||name==='hijackFar'
      const side=name==='hijackFar'?-1:1
      const car={id:'v9860',kind:'sedan',x:-96,y:0,z:-96,yaw:0,roll:0,lateral:0,
        speed:0,steer:0,spin:0,braking:0,slip:0,hp:280,seats:[out?self.id:null,null]}
      frame.vehicles=new Map([[car.id,car]]);frame.npcs=new Map();frame.craft=new Map()
      const duration=jack?4.7:3,start=3,elapsed=Math.min(1,u/.965)*duration
      const foot={x:car.x+side*2.62,y:0,z:car.z-.84,yaw:out?Math.atan2(2.62,-.84):-side*PI/2}
      const plan={id:car.id,kind:car.kind,seat:0,out,start,duration,style:'door',foot,side:1,swing:-.63}
      const phase=jack?Math.min(elapsed/.95,1)*.36+Math.max(0,(elapsed-2.75)/1.95)*.64:
        out?1-elapsed/duration:elapsed/duration
      // Mirror the hinge clock in World.stepTransfer, including the pause
      // while a driver is pulled out. The meshes use the real doorAngle.
      car.limit1=1.31
      car.door1=.17*Math.max(0,Math.min(1,(phase-.18)/.16,(.97-phase)/.13))
      if(jack){
        const driver={id:'n9861',role:'driver',variant:3,hit:0,hp:100,speed:0,seat:0,weapon:0,
          x:car.x+.49,y:.309,z:car.z-.08,yaw:0,action:'ride',age:elapsed,kind:'sedan',vehicle:car.id}
        Object.assign(plan,{victim:driver.id,retreat:1.85})
        if(elapsed<.95+1.8*.76)car.seats[0]=driver.id
        else driver.vehicle=null
        if(elapsed<2.75)driver.dragged=plan
        else Object.assign(driver,{x:car.x+1.95,y:0,z:car.z-1.93,yaw:2.52,
          kind:null,action:'surprise',age:elapsed-2.75})
        frame.npcs.set(driver.id,driver)
      }
      Object.assign(self,foot,{transfer:plan,action:out?'exit':'enter',age:elapsed,
        vehicle:out?car.id:null,kind:out?'sedan':null,yaw:-1.15,pitch:-.24})
      lens.tick=(start+elapsed)*30
    }
    self.bodyYaw=self.yaw
    Object.assign(lens,{pos:{...self},yaw:self.yaw,pitch:self.pitch,aim:self.aim,online:Array.from(players.keys())})
    return {state:frame,me:self,view:lens,name}
  }
}

// The Ximen window is transparent. Also cross an opaque tea warehouse
// entrance at normal walking speed, behind the western wall and inside
// the free aisle between the crates and the jamb.
export function shelter(){
  const names=['wallFirst','wallThird','wallScope','wallThermal']
  return (at,state,me,view,options)=>{
    const cut=Math.floor(at/2500)%names.length,s=(at%2500)/1000
    const t=Math.max(0,Math.min(1,(s-.89)/.85))
    const x=-36.05,z=-60.7-3.8*t,scope=cut>=2,yaw=Math.PI/2,pitch=-.045
    const self={...me,x:-48,y:0,z:-64.5,yaw,bodyYaw:yaw,pitch,weapon:scope?17:2,aim:scope,
      speed:0,kind:null,vehicle:null,seat:0,action:'idle',age:s,hp:100,hit:0,
      inventory:{...me.inventory,17:{ammo:4,reserve:32},2:{ammo:12,reserve:36}}}
    const moving=t>0&&t<1
    const target={...self,id:'p9951',name:'倉庫靶手',x,z,look:11,number:0,
      yaw:-yaw,bodyYaw:-yaw,pitch:0,weapon:5,aim:true,speed:moving?4.47:0,
      action:moving?'walk':'idle',walkX:0,walkZ:moving?-1:0,gaitPhase:s*7,inventory:undefined}
    const players=new Map([[self.id,self],[target.id,target]])
    const frame={...state,players,npcs:new Map(),vehicles:new Map(),craft:new Map(),projectiles:new Map()}
    const lens={...view,settings:{...options,firstPerson:cut===0},received:undefined,tick:60+at*.03,
      pos:{...self},yaw,pitch,online:[...players.keys()],scopeZoom:2,magnification:1,aim:scope,thermal:cut===3,
      photo:null,rear:false,predictedCar:null,pin:null,draw:null,gun:null,swing:null,gestures:null}
    return {state:frame,me:self,view:lens,name:names[cut]}
  }
}
