import {strikeStrut} from './public/failure.js'
import {impactBays} from './public/fracture.js'
import {armImpact} from './public/kraken.js'
import {isPressVan} from './public/beiping.js'
import {pressPanes} from './public/rules.js'
import {absorption} from './vehicle-armor.js'
import {depthMargin} from './public/world-coast.js'
import {flies} from './public/flight-input.js'
import {postImpact,postFall,propImpact} from './public/road-step.js'
import {spawn,water} from './public/map.js'
import {craftPanes,fleetSpecs,seatPose,roadSpecs as vehicleStats,moveBody,bodyRadius as radius,vehicleContact as contact,craftSpecs as craftStats,setVehicleHealth,wheelContact,carShell,doorAngle} from './public/rules.js'
import {bearing,dentCraft} from './public/flight.js'
import {supportHeight} from './public/locomotion.js'
import {resetDrive,velocity,carsTouch,blockedByWall,impact} from './public/driving.js'
import {emergencyExit} from './recovery.js'
import {motorBounds,nearbyProps,propResponse} from './public/roadside.js'
import {eyes,clamp,angle,down,nearest,action} from './simulation-common.js'

const {PI,abs,sin,cos,min,max,hypot,atan2} = Math
export const withVehicleCollisions=Base=>class extends Base {
  fallBike(v,closing,normal){
    if(!v.hp||v.roll||closing<17||!(v.kind==='bike'||vehicleStats[v.kind]?.bike))return
    const rider=this.find(v.seats[0])
    if(!rider||rider.role)return
    const speed=hypot(v.speed,v.lateral)
    const sign=Math.sign(normal.nx*cos(v.yaw)-normal.nz*sin(v.yaw))||1
    // The impact has already removed the normal component. Carry only
    // residual momentum into the slide and never reapply the crash damage.
    const scale=min(1,13/max(.01,speed))
    v.speed*=scale;v.lateral*=scale
    for(const id of v.seats){
      const a=id&&this.find(id)
      if(!a||!this.leave(a,null,true)||a.role||!a.hp||a._.offlineSince!=null)continue
      this.bailOut(a,v,min(10,speed))
    }
    v.roll=.01*sign
    v._.rollRate=clamp(closing*.22,4.5,7)
    v.spin=v.steer=0
  }

  facadeStrike(v,driver,speed,normal){
    if(!driver||driver.role||!v.hp||speed<3)return false
    // Normal closing velocity excludes travel parallel to the wall. Only
    // suppress solver chatter during a single continuous compression.
    const m=v._
    const repeated=this.time-(m.lastWall??-Infinity)<.13
    m.lastWall=this.time
    if(repeated)return true
    const s=fleetSpecs[v.kind]
    const rating=v.kind==='bike'||s.bike?32:flies(v.kind)?46:s.tracks?57:s.mass>5000?48:41
    const severity=(speed/rating)**2
    const damage=s.hp*severity
    m.crash=.26
    const crash={type:'crash',id:v.id,face:'front',speed,...eyes(v,.65),nx:normal?.nx,nz:normal?.nz}
    this.events.push(crash)
    const point=normal&&Number.isFinite(normal.nx)?{x:v.x-normal.nx,z:v.z-normal.nz}:undefined
    if(point&&speed>=12){
      const reach=Math.abs(normal.nx*sin(v.yaw)+normal.nz*cos(v.yaw))*s.d/2+
        Math.abs(normal.nz*sin(v.yaw)-normal.nx*cos(v.yaw))*s.w/2
      impactBays(this,{x:v.x-normal.nx*reach,y:v.y+(s.belt||1),z:v.z-normal.nz*reach},
        Math.min(180,speed*speed*(s.mass||1400)/12000),Math.min(6.6,.25*speed))
    }
    this.dent(v,damage,null,point,'collision',undefined,true)
    if(v.hp&&speed>13&&!flies(v.kind)){
      const belt=s.tracks?.25:s.bike||v.kind==='bike'?1.35:.8
      for(const id of v.seats){
        const rider=id&&this.find(id)
        if(rider)this.hurt(rider,min(65,(speed-13)**1.38*belt),null,v.yaw,{cause:'crash'})
      }
    }
    this.fallBike(v,speed,normal)
    crash.warning=v.hp<=s.hp*.45
    if(crash.warning&&!v.warningSmoke&&v.hp)this.notice(driver.id,'車體嚴重受損，停穩按 B 維修')
    if(v.hp)v.warningSmoke=crash.warning
    return true
  }

  destroyHull(v,by,highImpact=false,reason,source){
    if(v.destroyed||!v.hp)return
    const s=fleetSpecs[v.kind]
    Object.assign(v,{hp:0,depleted:true,spoolActive:false,warningSmoke:false,destroyed:true,respawn:s.facility?90:18,ignition:false,park:true,beam:0,
      lightsBroken:15,broken:max(65535,2**craftPanes(v.kind).length-1),punctures:15,siren:false,blink:0,speed:0,spin:0,lateral:0,vy:0,
      rpm:0,gunWait:0,recoil:0,lock:0,target:null,boost:0,damage:{front:1,rear:1,left:1,right:1}})
    if(flies(v.kind)){
      if(v.flightDeadline)v.flightDeadline=0
      // A destroyed airframe no longer runs the powered flight controller.
      // Resolve the surface below once, including decks and rooftops.
      const floor=supportHeight(v)
      const river=water.find(r=>abs(v.x-r.x)<r.w/2&&abs(v.z-r.z)<r.d/2&&r.y>=floor)
      v._.impactY=river?.y??floor
      v._.wetImpact=!!river
      v.grounded=v.y<=v._.impactY+.01
    }
    if(!v.owner&&!v.summoned&&vehicleStats[v.kind]){
      v.respawn=60
      v._.clearWreck=true
    }
    const shotDown=flies(v.kind)&&!highImpact&&!!by&&!by.role&&!v.seats.includes(by.id)
    if(v.pressure)v.pressure=v.pressure.map(()=>0)
    // Capture all occupants before ejection. The wreck event is audiovisual,
    // only the existing crew loop applies damage and credits the attacker.
    const crew=[]
    for(const id of new Set(v.seats.filter(Boolean))){
      const a=this.find(id)
      if(a?.transfer?.out&&a._.boarding?.v===v){
        // Only a real, accepted exit counts. An unconfirmed high-speed
        // prompt or a blocked door still leaves the rider in the cabin.
        const foot=a.transfer.foot
        this.leave(a,this.free(a,foot)?foot:null,true,true)
      }else crew.push(id)
    }
    this.events.push({type:'boom',wreck:v.id,crew,...(reason==='force'&&{forceWreck:true}),id:by?.id,metal:true,x:v.x,y:v.y+s.height*.45,z:v.z,
      shotDown,radius:shotDown?12:highImpact?10:min(8,max(3.2,s.d*.94)),kind:v.kind})
    for(const id of crew){
      const a=this.find(id)
      if(!a)continue
      // Resolve at the wreck, before ejection or any fallback spawn.
      const cause=highImpact?'buildingImpact':reason==='boundary'?'boundary':'wreck'
      this.hurt(a,a.hp,by,v.yaw,{...source,cause})
    }
    v.seats.fill(null)
    this.blastProps(v,highImpact?8:4,this.vehicles.concat(this.craft).filter(u=>u!==v),.8)
  }

  dent(v, damage, by, point, channel, structural, building=false,source) {
    v._.lastStructuralLoss=0
    if(!v.hp||!(damage>0))return
    const before=v.hp
    const sourceType=structural!=null&&channel!=='chainDirect'?'structure':channel
    const groundChain=source?.mount==='gunship'&&vehicleStats[v.kind]&&(channel==='chainDirect'||channel==='chainBlast')
    const baseDamage=(structural??damage)*absorption(v,sourceType)*(groundChain?1.5:1)
    const amount=v.kind==='kraken'?armImpact(v,point,baseDamage):baseDamage
    const lost=min(before,v._.gripGuard>this.time&&v.seats.some(Boolean)?amount*.65:amount)
    v._.lastStructuralLoss=lost
    const remaining=before-lost<.0005?0:Math.round((before-lost)*1e6)/1e6
    if(remaining>0)setVehicleHealth(v,remaining)
    const spec = vehicleStats[v.kind]
    if (!spec && craftStats[v.kind] && lost>0) dentCraft(v,point,lost)
    if (spec && lost > 0) {
      const dx = point ? point.x - v.x : 0, dz = point ? point.z - v.z : 0
      const x = (dx * cos(v.yaw) - dz * sin(v.yaw)) / spec.w
      const z = (dx * sin(v.yaw) + dz * cos(v.yaw)) / spec.d
      const zone = abs(z) >= abs(x) ? z >= 0 ? 'front' : 'rear' : x < 0 ? 'left' : 'right'
      const old=v.damage[zone]
      v.damage = { ...v.damage, [zone]: min(1, old + 2 * lost / spec.hp) }
      const mirror=zone==='left'||zone==='right'
      // Only road bodies with detachable mirror/valance geometry emit a part.
      if(remaining&&old<=.86&&v.damage[zone]>.86&&
          (mirror&&v.kind==='bike'||['sedan','taxi','patrol','suv','sport','gt','apex','rally','nova','viper'].includes(v.kind))){
        const side=zone==='left'?-1:1,sign=zone==='rear'?-1:1
        const u=mirror?side*spec.w*.54:0,f=mirror?spec.d*.14:sign*spec.d*.49
        const c=cos(v.yaw),s=sin(v.yaw)
        this.events.push({type:'trim',id:v.id,mirror,width:spec.w,yaw:v.yaw,
          x:v.x+u*c+f*s,y:v.y+(mirror?spec.belt+.24:.32),z:v.z-u*s+f*c,
          vx:s*v.speed*.46+u*2*c+f*s,vz:c*v.speed*.46-u*2*s+f*c})
      }
      if(v.kind==='f1'&&zone==='front'&&lost>35&&(!channel||channel==='collision'))v.frontWing=min(1,(v.frontWing||0)+lost/160)
      if(point&&lost>spec.hp*.16&&(channel==='collision'||abs(x)>.27))strikeStrut(v,spec,x,z)
      const wheel = wheelContact(v, point)
      if (wheel >= 0 && !(v.punctures & (1 << wheel))) {
        v.punctures |= 1 << wheel
        this.events.push({ type:'tyre', id:v.id, wheel, x:point.x, y:point.y, z:point.z })
      }
      const bike = v.kind === 'bike'
      const lampHit = point && abs(z) >= .39 && (bike || abs(x) > .19) &&
        point.y - v.y >= spec.belt * .37 && point.y - v.y <= spec.belt * 1.14
      if (lampHit || abs(z) > abs(x) && lost > spec.hp * .13) {
        const side = bike || abs(x) < .1 ? 3 : x < 0 ? 1 : 2
        v.lightsBroken |= side << (z >= 0 ? 0 : 2)
      }
    }
    if(remaining<=0)this.destroyHull(v,by,building,source?.force?'force':undefined,source)
  }

  poleContact(v, probe = false, signal) {
    if (probe) return !!postImpact(v,this.poles)
    return postImpact(v,this.poles,(vehicle,pole,vel,speed)=>{
      const {fallYaw,tilt,spin}=postFall(vel,speed)
      this.poles.set(pole.id,{id:pole.id,fallYaw,tilt,respawn:30,_:{pole,spin}})
      this.events.push({ type: 'pole', id: vehicle.id, pole: pole.id, x: pole.x, y: pole.y, z: pole.z })
      this.dent(vehicle, pole.kind==='signal'?5:pole.kind==='lamp'?7:14, this.find(vehicle.seats[0]), pole,'collision')
    },signal)
  }

  poleStep(dt) {
    for (const p of this.poles.values()) {
      if(p.stage){
        if(this.time>=p._.repair)this.poles.delete(p.id)
        continue
      }
      const { pole } = p._
      if (p.tilt < PI / 2) {
        p._.spin += dt * 14.715 / (pole.kind === 'lamp' ? 5.6 : 7) * sin(p.tilt)
        p.tilt = min(PI / 2, p.tilt + dt * p._.spin)
      }
      p.respawn = down(p.respawn, dt)
      if (!p.respawn && !nearest(pole, this.actors, .8, a => a.hp && !a.vehicle) &&
          !this.craft.some(v => v.y < (pole.kind === 'lamp' ? 5.6 : 7) && contact(v, pole, .3)) &&
          !this.vehicles.some(v => abs(v.y - pole.y) < 1.6 && contact(v, pole, .3))) this.poles.delete(p.id)
    }
  }

  crash(v, other, hit, driver) {
    // Wrecks and overturned shells have no running chassis. Keep them fixed
    // until their normal respawn or the owner's recovery operation.
    const dynamic = other?.hp && !other.roll && !craftStats[other.kind] ? other : null
    const result = impact(v, dynamic, hit)
    if (!result) return
    // The struck car may already have stepped this tick. Update its occupants
    // immediately, including bank angle changes caused by the yaw impulse.
    if (dynamic) for (const id of dynamic.seats) {
      const a = this.find(id)
      if (a) Object.assign(a, seatPose(dynamic, a.seat), { speed: dynamic.speed })
    }
    const { closing, first, second, face } = result
    const scrape = face === 'scrape'
    if(hit.building&&!other&&this.facadeStrike(v,driver,scrape?0:closing,hit))return
    if (closing < (scrape ? .7 : 3) || v._.crash || dynamic?._.crash) return
    const bearing = atan2(-hit.nx, -hit.nz)
    this.events.push({ type: 'crash', id: v.id, other: other?.id, face, speed: closing,
      x: v.x - hit.nx * 1.15, y: v.y + .5, z: v.z - hit.nz * 1.15 })
    const damage = (car, effect, struck) => {
      car._.crash = .45
      const force = effect.delta * (scrape ? .55 : 1)
      for (const id of car.seats) {
        const a = this.find(id)
        if (!a) continue
        if (struck && !scrape) this.hurt(a, min(100, closing + force * 1.7), driver, bearing, {cause:'crash'})
        else if(!scrape&&closing>14&&force>14){
          this.hurt(a,min(54,(force-14)**1.35),null,bearing,{cause:'crash'})
        }else if (force > 4) {
          a.hit = .36
          a.impact = bearing
        }
      }
      const sign = struck ? 1 : -1
      this.dent(car, force * (1.3 + .021 * force), driver,
        { x: car.x + sign * hit.nx, z: car.z + sign * hit.nz },'collision')
      if (!scrape && force > 12 && car.kind !== 'bike') {
        const dx=sign*hit.nx, dz=sign*hit.nz, c=cos(car.yaw), s=sin(car.yaw)
        const side=dx*c-dz*s, front=dx*s+dz*c
        const press=isPressVan(car.id)
        const panes=press?pressPanes:vehicleStats[car.kind].price?craftPanes(car.kind):carShell(car.kind).panes
        const cab=vehicleStats[car.kind].cab
        // Utility cabs have no rear windscreen. Only a side strike breaks
        // the side glass on the actual struck side, including a rear pair.
        const door=(side<0?0:1)+(cab?.count===4&&front<0?2:0)
        const pane=cab?(abs(front)>abs(side)?front>0?0:-1:door+1):
          Math.min(panes.length-1,abs(front)>abs(side) ? front>0?0:1 : side<0?6:7)
        if (pane>=0 && !(car.broken & (1 << pane))) {
          const {points} = panes[pane]
          let [x,y,z] = points[Math.floor(points.length/2)]
          const angle=!press&&cab&&pane>0?doorAngle(car['door'+door],door,car):
            pane>=6?doorAngle(pane===6?car.door0:car.door1,pane-6,car):0
          if(cab&&angle){
            const cx=(door&1?1:-1)*cab.hingeX,cz=door<2?cab.doorEnd:cab.doorStart
            const dx=x-cx,dz=z-cz
            x=cx+dx*cos(angle)+dz*sin(angle)
            z=cz+dz*cos(angle)-dx*sin(angle)
          }
          car.broken |= 1 << pane
          this.events.push({ type:'glass', id:car.id, pane,
            angle,
            x:car.x+c*x+s*z, y:car.y+y, z:car.z-s*x+c*z, dx,dy:.23,dz })
        }
      }
      if(!scrape&&force>12)this.fallBike(car,closing,hit)
      if (car.hp && !car.roll && effect.flip && car.kind !== 'bike' && !scrape && closing >= 18) {
        car.roll = effect.flip * .01
        car._.rollRate = clamp(force * .15, 3.6, 6)
        car.siren = false
        resetDrive(car)
        for (const id of car.seats) if (id) this.leave(this.find(id), null, true)
        if (car._.owner) this.notice(car._.owner, '車輛翻覆，靠近後按 F 扶正')
      }
    }
    if (dynamic) damage(dynamic, second, true)
    if (other?.hp && craftStats[other.kind]) this.dent(other, first.delta * 1.5, driver)
    damage(v, first, false)
  }

  roadsideContact(v, vel) {
    const props=nearbyProps(v)
    if (!props && !this.debris.size || abs(v.y)>.45) return
    const speed=hypot(vel.x,vel.z)
    if (speed<.55) return
    // A second pass only compresses debris under a tyre, never under the
    // centre tunnel. Check the swept wheel path at the car collision cadence.
    if (speed>1.5) for (const obj of this.debris.values()) {
      if (obj.crushed || obj.tilt<1.5 || obj.y>.42 || abs(obj.x-v.x)>4 || abs(obj.z-v.z)>4) continue
      const r=obj._.prop.radius
      const dx=obj.x-v.x+sin(obj.yaw)*r,dz=obj.z-v.z+cos(obj.yaw)*r
      const x=dx*cos(v.yaw)-dz*sin(v.yaw),z=dx*sin(v.yaw)+dz*cos(v.yaw)
      if (!vehicleStats[v.kind].axles.some(([u,,w,t])=>abs(x-u)<r+t/2 && abs(z-w)<r+.21)) continue
      obj.crushed=true
      obj.y=r*.32
      obj._.vy=0
      v._.kick=(r+.04)*min(1,speed/6)
      v.speed*=.985
      this.events.push({type:'prop',id:v.id,kind:obj._.prop.kind,crushed:true,x:obj.x,y:obj.y,z:obj.z})
    }
    if (!props) return
    for (const prop of props) {
      if (this.debris.has(prop.id) || !contact(v, prop, prop.radius)) continue
      const {impulse,yaw}=propImpact(v,prop,vel,speed)
      this.debris.set(prop.id,{id:prop.id,x:prop.x,y:0,z:prop.z,yaw,tilt:0,
        _:{prop,vx:sin(yaw)*impulse,vz:cos(yaw)*impulse,vy:impulse*.42,age:0}})
      this.events.push({type:'prop',id:v.id,kind:prop.kind,x:prop.x,y:.26,z:prop.z})
    }
  }

  roadsideStep(dt) {
    for (const [id,obj] of this.debris) {
      const m=obj._, prop=m.prop
      m.age+=dt
      if (m.age>24 && !this.vehicles.some(v=>abs(v.y)<1 && contact(v,prop,prop.radius)) &&
          !nearest(prop,this.actors,1,a=>a.hp&&!a.vehicle)) {
        this.debris.delete(id)
        continue
      }
      if (m.age>3) continue
      if(obj.ashed)continue
      const {spin,bounce,yieldSpeed}=propResponse[prop.kind]
      // A light push slides a chair or planted barricade. Only the larger
      // impacts carry its centre of mass past the foot of the support.
      if(m.tip==null){
        const speed=hypot(m.vx,m.vz)
        m.tip=!yieldSpeed||speed>=yieldSpeed
        if(!m.tip){m.flex=.29*speed/yieldSpeed;m.vy=0}
      }
      obj.tilt=m.tip?min(PI/2,obj.tilt+dt*spin):
        m.flex*Math.sin(min(PI,m.age*6.7))*Math.exp(-m.age*3)
      if(!m.tip&&m.age>.47)obj.tilt=0
      m.vy-=dt*12
      const rest=m.tip?prop.radius*sin(obj.tilt)*(obj.crushed?.32:1):0
      obj.y+=m.vy*dt
      if(obj.y<rest){
        obj.y=rest
        m.vy=m.vy<-.6?-m.vy*bounce:0
      }
      const drag=Math.exp(-dt*(obj.y>rest?1:4))
      m.vx*=drag
      m.vz*=drag
      if(!moveBody(obj,m.vx*dt,m.vz*dt,prop.radius,.45,this.poles))m.vx=m.vz=0
      if(m.vx*m.vx+m.vz*m.vz<.36)continue
      // Transfer momentum only on approach. Resting debris stays asleep.
      const nearby=nearbyProps(obj)
      if(!nearby)continue
      for(const other of nearby){
        if(other===prop||this.debris.has(other.id))continue
        const dx=other.x-obj.x,dz=other.z-obj.z,d=hypot(dx,dz)
        if(d<.001||d>=prop.radius+other.radius)continue
        const closing=(dx*m.vx+dz*m.vz)/d
        if(closing<.62)continue
        const a=1/propResponse[prop.kind].retained-1,b=1/propResponse[other.kind].retained-1
        const kick=min(propResponse[other.kind].max,closing*1.14*a/(a+b))
        if(kick<.38)continue
        m.vx-=dx/d*kick*b/a;m.vz-=dz/d*kick*b/a
        this.debris.set(other.id,{id:other.id,x:other.x,y:0,z:other.z,tilt:0,yaw:atan2(dx,dz),
          _:{prop:other,age:0,vx:dx/d*kick,vz:dz/d*kick,vy:min(.9,kick*.15)}})
      }
    }
  }

  sink(v, dt) {
    const m=v._
    if (!v.sinking) {
      const vel=velocity(v), speed=hypot(vel.x,vel.z),scale=min(1,10/max(1,speed))
      const sx=Math.sign(depthMargin(v.x+1,v.z)-depthMargin(v.x-1,v.z))
      const sz=Math.sign(depthMargin(v.x,v.z+1)-depthMargin(v.x,v.z-1))
      m.driftX=sx?sx*max(.8,sx*vel.x*scale):vel.x*scale
      m.driftZ=sz?sz*max(.8,sz*vel.z*scale):vel.z*scale
      m.waterStart=v.y
      m.waterPitch=clamp(v.speed/8,-1,1)
      m.waterRoll=clamp(v.lateral/6,-1,1)
      resetDrive(v)
      v.spring=v.bankRoad=0
      v.siren=v.ignition=false
      this.events.push({ type:'splash', id:v.id, x:v.x,y:water[0].y,z:v.z,force:1.8+min(1.7,speed*.068) })
      for (const id of v.seats) if (this.players.has(id)) this.notice(id,'車輛落水，按 F 或 U 逃生')
    }
    v.sinking+=dt
    const t=v.sinking, drag=Math.exp(-t*1.85)
    const q={...v,x:v.x+m.driftX*drag*dt,z:v.z+m.driftZ*drag*dt}
    if(!blockedByWall(q,vehicleStats[v.kind],v,motorBounds) &&
       !this.craft.some(u=>carsTouch(q,u)) && !this.vehicles.some(u=>u!==v&&carsTouch(q,u))){
      v.x=q.x
      v.z=q.z
    }
    const float=water[0].y-.16,rock=Math.exp(-t*1.2)
    v.y=float+(m.waterStart-float)*Math.exp(-t*5)*cos(t*6)+.14*sin(7*t)*rock-max(0,t-1.4)**1.5*.59
    v.pitchRoad=(m.waterPitch||.65)*(min(.43,t*.14)+.14*sin(t*8)*rock)
    v.bankRoad=(.12*m.waterRoll+.036)*sin(t*6)*rock
    for (const id of v.seats) {
      const a=this.find(id)
      if(!a)continue
      Object.assign(a,seatPose(v,a.seat),{speed:0,steer:0})
      action(a,'scared')
      if(t>=2.4 && (a.role || !emergencyExit(this,a,v) && t>=3))this.leave(a,null,true)
    }
    if(t>=4.5){
      v.hp=0
      v.respawn=16
    }
  }

}
