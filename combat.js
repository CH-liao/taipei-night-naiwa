import {facilityStrike} from './east-watch.js'
import {airflow} from './public/airflow.js'
import {barrierTrace,barrelBlock,coverHit,transmission} from './public/shot-path.js'
import {impactBays} from './public/fracture.js'
import {steerKraken,inInk} from './kraken-combat.js'
import {breach} from './abyss-operations.js'
import {absorption,crewAbsorption} from './vehicle-armor.js'
import {flies} from './public/flight-input.js'
import {steerLink,endLink} from './deck-link.js'
import {interceptDecoy,endDecoys} from './mirage.js'
import {formationPoint} from './public/formation.js'
import {spendHeavy,paneHits,confirmArmor,applyGunHit,burstImpact} from './mounted-guns.js'
import {bombGravity,missileFor,fighterMissile,guided,fighter,seeker,gunPose,barrelClearance} from './public/gunnery.js'
import {WEAPON,riderWeapon,isMelee,isGun,isLauncher,smokeBetween,dispersion,reloadDuration,fireInterval,fistHoldDelay} from './public/arsenal.js'
import {resetFleetCondition} from './summon-system.js'
import {labImpact} from './eclipse-operations.js'
import {weapons,contactRange,marine,canUseRiderGun,riderEye,seatSide,roadSpecs as vehicleStats,traceWall,traceScene,traceCar,eyeHeight,walkBody,bodyRadius as radius,vehicleContact as contact,craftSpecs as craftStats,lockPoint,isThrowable,launchThrow,stepThrow,vehicleHealth} from './public/rules.js'
import {bearing,acquire} from './public/flight.js'
import {land,supportHeight} from './public/locomotion.js'
import {strikePeak} from './public/feedback.js'
import {frogBelly,frogParts} from './public/shape.js'
import {pvpDamage,mitigate} from './public/balance.js'
import {velocity,impact} from './public/driving.js'
import {streetProps,propResponse} from './public/roadside.js'
import {rayThrough} from './wormhole.js'
import {water} from './public/map.js'
import {clamp,distance,angle,wrap,cop,down,eyes,direction,along,cancelThrow,nearest,action,identity,separation} from './simulation-common.js'

const {PI,abs,sin,cos,min,max,hypot,atan2} = Math
const torso=part=>part==='chest'||part==='belly'
const priority={head:4,neck:3,chest:2,belly:1}

function projectileChannel(w,direct,distance){
  if(w===weapons[WEAPON.ROCKET])return direct?'rocket':'rocketBlast'
  if(w.gravity&&distance<=6)return 'heavy'
  if(w.voice==='chain')return direct?'chainDirect':'chainBlast'
  if(!direct)return 'blast'
  return w.piercing?'piercing':'heavy'
}

export const bikeMissileDamage=(distance,radius)=>100*clamp(2*(1-distance/radius),0,1)

const venomSource={mount:'spider',armament:'腐蝕毒液'}
export class Combat {
  hurt(a, damage, by, impact, contact, zones, explosion=contact?.blast!=null&&contact.blast!==WEAPON.MOLOTOV) {
    const fatalWreck=!!a.vehicle&&['buildingImpact','boundary','wreck'].includes(contact?.cause)
    if (!a.hp || a.arcade || a.attraction || (!fatalWreck && (a._.offlineSince !== undefined || a.protect > 0 || by && cop(by) && !a.dispatch && !(by.job==='guard'&&a._.trespass)))) return
    const melee = !fatalWreck && isMelee(contact?.weapon)
    if (melee && a._.dodge) return
    if(!fatalWreck&&a.vehicle&&!a.transfer?.out){
      const body=this.vehicles.find(v=>v.id===a.vehicle)??this.craft.find(v=>v.id===a.vehicle)
      const factor=crewAbsorption(body,a.id,explosion)
      // A sealed hull protects the crew even from lingering fire or poison.
      if(!factor)return
      if(contact?.blast!=null||contact?.cause==='crash'||contact?.cause==='bolt'||contact?.cause==='mounted'||isGun(contact?.weapon)){
        damage*=factor
        if(factor!==1&&zones)zones={head:(zones.head||0)*factor,torso:(zones.torso||0)*factor}
      }
    }
    const guard = melee && a.aim && isMelee(a.weapon) && !a._.swing && !a.bail && !a._.stun &&
      cos(impact - a.yaw) < -.3
    if (guard) {
      damage *= .18
      a._.counter = .65
    }
    const part=contact?.part
    const direct=!fatalWreck && !a.role && (melee||isGun(contact?.weapon))
    const protection=direct ? mitigate(a,damage,
      zones?.head??(part==='head'?damage:0),zones?.torso??(torso(part)?damage:0)) : null
    const {absorbed=0,helmetLoss=0,vestLoss=0}=protection??{}
    damage=protection?.damage??Math.ceil(damage)
    if(helmetLoss)a.helmet-=helmetLoss
    if(vestLoss)a.armor-=vestLoss
    const lost = min(a.hp, damage)
    if(!lost&&!absorbed)return
    // Weak keys keep departed people out of the room's combat history.
    if(by&&by!==a){
      const taken=a._.taken??=new WeakMap()
      taken.set(by,(taken.get(by)??0)+lost)
    }
    a.hp -= lost
    a.hit = .36
    if(!a.role&&!a.vehicle&&contact?.cause==='vehicle'&&damage>42){
      a.crashRoll=clamp((damage-42)/50,.15,1)
      const shove=.127*a.crashRoll
      for(let i=0;i<4;i++)if(!this.walk(a,sin(impact)*shove,cos(impact)*shove))break
    }else if(a.crashRoll)delete a.crashRoll
    a.impact = impact
    a.hitPart = contact?.part ?? 'body'
    a.blockedHit = !!guard
    this.events.push({ type: 'hit', seq:++this.eventSeq, id: a.id, by: by?.id, damage: lost, absorbed, hp: a.hp,
      vestLoss,helmetLoss,vestBroken:!!vestLoss&&!a.armor,helmetBroken:!!helmetLoss&&!a.helmet,
      impact, guard: !!guard, counter: false, combo: 0, ...contact })
    if (a.role && by && by!==a && !by.role)
      this.crime(by,cop(a)?4:!a.hp?3:lost>=30?2:1,a)
    if (a.hp) {
      if (a.role) this.alarm(a, by || a)
      else if (a.primed) cancelThrow(a)
      if (!a.role && melee && damage >= 30) {
        a._.stun = .54
        a._.swing = null
      }
      if (!a._.swing) action(a, 'hurt', true)
      return
    }
    const enemy=by&&by!==a
    const report={type:'kill',...(a.bot||by?.bot?{practice:true}:{}),pvp:!!(enemy&&!a.role&&!by.role),seq:++this.eventSeq,id:a.id,by:by?.id,source:by?.name,attacker:identity(by),
      victim:identity(a),weapon:contact?.armament?undefined:contact?.weapon??contact?.blast,
      ...(contact?.armament&&{mount:contact.mount,armament:contact.armament}),cause:contact?.cause,part:part??'body',
      distance:enemy?Math.round((contact?.distance??separation(a,by))*10)/10:0,
      taken:enemy?a._.taken.get(by):lost,dealt:enemy?by._.taken?.get(a)??0:0,
      killerHp:enemy?by.hp:null,streak:0}
    if(!a.role){
      resetFleetCondition(this,a)
      a.death=report
      a._.streak=0
      if(enemy&&!by.role){
        if(by.hp&&by._.offlineSince===undefined){
          by._.streak=this.time-by._.lastKill<=5?by._.streak+1:1
          by._.lastKill=this.time
          report.streak=by._.streak
        }
        // A previously launched projectile can finish a trade in the same broadcast.
        if(by.death?.by===a.id&&this.events.includes(by.death)){
          by.death.killerHp=0
          by.death.dealt=report.taken
        }
      }
    }
    if(a.flightDeadline)a.flightDeadline=0
    const wreck=fatalWreck&&
      (this.craft.find(v=>v.id===a.vehicle)??this.vehicles.find(v=>v.id===a.vehicle))
    if (a.transfer)this.endTransfer(a,true)
    if (a.vehicle) this.leave(a,wreck)
    if (a.action === 'chair') this.unseat(a)
    a.respawn = a.role ? 10 : 4
    a.speed = 0
    if (!a.role) {
      land(a,wreck ? wreck.y : undefined)
      cancelThrow(a)
      a._.pendingKit=true
      a.dispatch = a.wanted = a.reload = 0
      a._.reports=a._.callAt=a._.zone=undefined
      a._.buffer=null;a.walkX=a.walkZ=a.grace=a.rollLeft=0
      a._.walkPhase=a.walkTime=null
      a._.input = {}
      a._.press = null
      a._.swing = a._.bailVel = null
      a.bail = a.exitConfirm = a.jam = 0
      a._.descent=null;a.chuteTime=a.canopy=null;a.skydive=a.parachute = a.swimming = false
      if(a.climb){a.climb=0;a._.ascent=null}
      a.rescue = 0
    }
    action(a, 'dead')
    this.events.push(report)
  }

  trace(source, origin, dir, range) {
    return traceScene(source, origin, dir, range, this.vehicles, this.actors, this.craft, this.poles)
  }

  shot(a, weapon, origin, end, target, first = true, heavy = false, projectile, swing, post, part, trigger, rewind, salvo) {
    this.events.push({ type: 'shot', id: a.id, weapon, first, heavy, targetId: target?.id, projectile, post, part,
      ...(isGun(weapon)&&{seq:++this.eventSeq,trigger:first?trigger:undefined}),
      ...origin, tx: end.x, ty: end.y, tz: end.z, ...(swing && { strike: swing.strike, combo: swing.combo,
        stop:target?.seats||post?'metal':!target&&separation(origin,end)<contactRange(weapon)-.001?'stone':undefined }) })
    if (isThrowable(weapon)||isLauncher(weapon)) return 1
    if(!target&&!post&&isGun(weapon)){
      impactBays(this,end,weapons[weapon].damage)
      if(!end.item)facilityStrike(this,a,end)
    }
    return paneHits(this,origin,end,this.vehicles,{craft:this.craft,target,rewind,salvo})
  }

  // Only confirmed direct player strikes pass through this rule. Explosions,
  // falling, collisions and police return fire retain their own damage.
  directDamage(target,part,k,metres) {
    const smgHead=part==='head'&&(k===WEAPON.SMG||k===WEAPON.TACTICAL_SMG)
    if (!target.seats&&(!target.role||smgHead)) return pvpDamage(k,part,metres)
    const base=weapons[k].damage
    if (target.role && (part==='head' || part==='chest')) return max(target.hp,base)
    if (isGun(k) && (part==='leg' || part==='arm')) return base*.8
    return base
  }

  attack(p, i) {
    if(!p.hp||p.bail||p._.offlineSince!==undefined)return
    if(p.vehicle&&!(p.rideGun&&canUseRiderGun(p.kind)&&riderWeapon(p.weapon)))return
    if(this.recovery&&p.weapon>=WEAPON.BAT)return
    const k = p.weapon, w = weapons[k], mag = p.inventory[k]
    if(!w||!mag)return
    const melee = isMelee(k)
    // A queued melee press can outlive the equipped weapon.
    if (!melee && !i.fire) return
    if (p._.dodge || p._.cooldown || p._.stun) return
    if (p.reload) {
      // A new press may interrupt between shells. Holding the trigger through
      // an automatic reload must not cancel it as soon as one round goes in.
      if (!w.individual || !mag.ammo || !p._.press?.fire) return
      p.reload = 0
    }
    if (w.throwable && (!p._.press?.fire || p._.cancelAim)) return
    if (!melee && !mag.ammo) {
      if (!w.throwable && p._.empty !== k) {
        p._.empty = k
        this.events.push({ type:'empty', id:p.id, weapon:k, ...eyes(p,1.25) })
      }
      return this.act(p.id, 'reload')
    }
    p._.empty = null
    if(k===WEAPON.GATLING&&(p.spin<1||p.overheat))return
    if(k===WEAPON.FIST){
      // Ignore repeated held packets during a tap, even on a slow client.
      if(this.time+1e-8<p._.fistRepeatAt)return
      if(p._.input.fire||p._.input.heavy)p._.fistRepeatAt??=this.time+fistHoldDelay
    }
    const heavy = melee && i.heavy
    p.protect = 0
    p._.lastShotAt=this.time
    p._.cooldown = fireInterval(k,heavy)
    p._.lastWeapon = k
    if(k===WEAPON.GATLING){
      p.heat=min(1,p.heat+w.heatPerShot)
      if(p.heat>=1-1e-8){
        p.overheat=true
        this.events.push({type:'overheat',id:p.id,...eyes(p,1.25)})
      }
    }
    if (!melee) p._.recent = 4
    action(p, melee ? heavy ? 'heavy' : 'punch' : w.throwable ? 'throw' : 'shoot', true)
    const origin = eyes(p, p.rideGun?riderEye:eyeHeight(p))
    if (!melee) mag.ammo--
    if (w.throwable) {
      if (p._.issued?.[k]) p._.issued[k]--
      const g = { id: 'g' + this.nextId++, ...launchThrow(p, i), _: { owner: p } }
      this.projectiles.push(g)
      this.shot(p, k, origin, along(origin, direction(g.yaw, min(PI/2, i.pitch + .24)), .8), null, true, false, g.id)
      p.primed = false
      p.charge = 0
      return
    }
    if (melee) {
      p.combo = this.time - p._.lastPunch < .85 ? (p.combo + 1) % 3 : 0
      p._.lastPunch = this.time
      const peak = strikePeak(k, heavy, p.combo), strike = 'm' + this.nextId++
      const swing = { strike, weapon: k, heavy, combo: p.combo, peak }
      // A follow-up can start before the previous contact runs at the end
      // of this physics step. Keep the pending chain cancellable as one.
      const contact = { ...swing, yaw: p.yaw, aim: !!(i.aim || p.aim), bearing:i.bearing, at: this.time + peak, counter: !!p._.counter }
      let last=p._.swing
      if(!last)p._.swing=contact
      else {
        while(last.next)last=last.next
        last.next=contact
      }
      p._.counter = 0
      this.events.push({ type: 'swing', id: p.id, seq:++this.eventSeq,at:this.time,trigger:i.trigger, ...origin, ...swing })
      return
    }
    if(!mag.ammo&&mag.reserve>0)p.reloadSpan=p.reload=reloadDuration(k,mag)
    if(w.launcher){
      const aim=i.bearing?.weapon===k?i.bearing:p
      const dir=direction(aim.yaw,aim.pitch)
      const motion=k===WEAPON.ROCKET?{kind:'rocket',weapon:k,by:p.id,...origin,yaw:aim.yaw,
        vx:dir.x*w.speed,vy:dir.y*w.speed,vz:dir.z*w.speed,fuse:w.fuse}:
        launchThrow(p,{weapon:k,yaw:aim.yaw,pitch:aim.pitch})
      const g={id:'g'+this.nextId++,...motion,_:{owner:p,dir}}
      this.projectiles.push(g)
      this.shot(p,k,origin,along(origin,dir,.7),null,true,false,g.id,undefined,undefined,undefined,i.trigger)
      return
    }
    const hits = new Map()
    const count = k === WEAPON.SHOTGUN ? 7 : w.pellets??1
    const obstruction=barrelBlock(p,origin,this.poles)
    const salvo=count>1?new Map():null
    const rays=this.lag?.prepare(this,p)??this
    const bearing=i.bearing?.weapon===k?i.bearing:p
    // A click and a release can arrive between the same two world steps.
    // Keep the sight mode that produced the sampled ray, even if the
    // player has released the aim button or raised the sights since.
    const aimed=bearing===p?p.aim:i.aim
    for (let j = 0; j < count; j++) {
      const spread = dispersion(p,k,aimed,j>0)
      const yaw = bearing.yaw + (Math.random() - .5) * spread, pitch = bearing.pitch + (Math.random() - .5) * spread
      const dir=direction(yaw,pitch)
      const hit=obstruction||barrierTrace(k,origin,dir,w.range,(o,d,l)=>rays.trace(p,o,d,l),rays.debris,w.damage)
      let path=rayThrough(this,origin,dir,hit,w.range,w.damage)
      const layers=path===hit?hit.cover:coverHit(path.origin??origin,path.end,rays.debris)
      let protection=1
      for(let cover=layers;cover&&protection;cover=cover.next){
        const {item,x,y,z}=cover,metal=item.kind==='panel'
        const wear=this.coverWear??=new Map()
        const prev=wear.get(item),loss=(prev&&this.time-prev.time<24?prev.loss:0)+w.damage*protection
        wear.set(item,{loss,time:this.time})
        this.events.push({type:'prop',id:p.id,kind:item.kind,x,y,z})
        if(loss>=(metal?165:80)&&!this.debris.has(item.id)){
          wear.delete(item)
          this.debris.set(item.id,{id:item.id,x:item.x,y:0,z:item.z,yaw,tilt:.04,
            _:{prop:item,vx:dir.x*1.4,vz:dir.z*1.4,vy:.53,age:0}})
        }
        protection*=transmission(cover,w.damage*protection)
        if(!protection)path={...path,end:{x,y,z},target:null,part:undefined,post:undefined}
      }
      const {target,part,end,post}=interceptDecoy(this,p.id,path.origin??origin,path.direction??dir,path)
      if(!target&&(p.nextLab==='breaker'||end?.y< -12&&end.y> -15))labImpact(this,p,end)
      const glass=this.shot(p,k,path.origin??origin,end,target,!j,false,undefined,undefined,post,part,i.trigger,rays,salvo)
      if (target&&glass) {
        // A later pellet can be the vital hit. Keep its actual point and
        // direction, apply armour once and produce one hit/kill per victim.
        const metres=path.through?w.range-path.remaining+separation(path.origin,end):separation(origin,end)
        const hit=hits.get(target)??{damage:0,head:0,torso:0}
        const value=this.directDamage(target,part,k,metres)*glass*protection
        hit.damage+=value
        if(part==='head')hit.head+=value
        if(torso(part))hit.torso+=value
        if(!hit.point||(priority[part]??0)>(priority[hit.part]??0))
          Object.assign(hit,{point:end,impact:wrap(yaw),part,distance:metres})
        hits.set(target,hit)
      }
    }
    for (const [target, hit] of hits) {
      const {damage,point,impact,part,distance}=hit
      if (target.seats) this.dent(target, damage, p, point,k===WEAPON.GATLING?'gatling':'bullet')
      else if (target.hp && !target.protect) {
        this.hurt(target, damage, p, impact, { weapon: k, point, part, distance },hit)
      }
    }
  }

  // Resolve once on the nearest simulation tick to the animated strike, after
  // everyone has moved. No target id or point is reserved on button press.
  resolveSwing(p, dt) {
    while(p._.swing && this.time + dt / 2 >= p._.swing.at){
      const s=p._.swing
      p._.swing=s.next??null
      this.swingContact(p,s)
    }
  }

  swingContact(p,s) {
    const { weapon, heavy, combo, counter, strike } = s
    if (!p.hp || p.vehicle || p.weapon !== weapon || p._.stun || p._.dodge || p.bail) return
    p._.recent = 4
    const w = weapons[weapon], origin = eyes(p, eyeHeight(p))
    // A quick turn cannot leave a second contact arc behind the player.
    if (cos(p.yaw-s.yaw) < .3) return
    const yaw = s.yaw + clamp(wrap(p.yaw - s.yaw), -.32, .32)
    let dir
    if (s.aim || p.aim) dir=s.bearing&&s.bearing.weapon===weapon?
      direction(s.bearing.yaw,s.bearing.pitch):direction(p.yaw,p.pitch)
    else {
      const a = nearest(p, this.actors, w.range, a => a !== p && a.hp && !a._.dodge &&
        abs(a.y - p.y) < 1.1 && cos(angle(p, a) - yaw) > .48)
      if (a?.role && (!a.vehicle || a.kind==='bike')) {
        const at=frogBelly(a)
        dir=direction(angle(p,at),atan2(at.y-origin.y,max(.08,distance(p,at)-at.radius)))
      } else if (a?.role) {
        // A door covers the belly. Aim at the lower exposed shoulder, still
        // tracing the whole ray against the sill, pillars and window.
        const d=distance(p,a), spec=vehicleStats[a.kind]
        if(spec&&!spec.performance&&spec.seatY<.4){
          const side=seatSide(a.kind,a.seat)
          const volumes=frogParts(a)
          const near=volumes.find(b=>b.part==='arm'&&b.x*side>0)??volumes.find(b=>b.part==='body')
          const point={x:a.x+near.x*cos(a.yaw)+near.z*sin(a.yaw),z:a.z-near.x*sin(a.yaw)+near.z*cos(a.yaw)}
          dir=direction(angle(p,point),atan2(a.y+near.y+near.ry*.79-origin.y,max(.1,distance(p,point))))
        }else dir=direction(angle(p,a),atan2(a.y+(spec?.performance?.73:.69)-origin.y,max(.1,d-.2)))
      } else dir = a ? direction(angle(p,a),atan2(a.y+(a.crouch?.79:1.2)-origin.y,distance(p,a))) : direction(yaw,-.25)
    }
    const { target, end, part, post } = this.trace(p, origin, dir, contactRange(weapon))
    this.shot(p, weapon, origin, end, target?._.dodge ? null : target, true, heavy, undefined, s, post,
      target?._.dodge ? undefined : part)
    const strength = counter ? 2 : heavy ? 1.8 : combo===2&&(target?.role||target?.seats) ? 1.5 : 1
    if (target?.seats) this.dent(target, w.damage*strength, p, end,'bullet')
    else if (target) this.hurt(target, this.directDamage(target,part,weapon,separation(origin,end))*strength, p, atan2(dir.x, dir.z),
      { weapon, point: end, heavy, counter, combo, strike, part })
    this.witnesses(p)
  }

  // Apply the impulse only after the same line-of-sight test as damage. Keep
  // seated actors with the vehicle and sweep short steps through walkBody.
  blastPush(g, a, strength) {
    if (!a.hp || a.protect || a.vehicle || a._.offlineSince !== undefined || !(strength > 0)) return
    const yaw = angle(g, a)
    if (a.seats) {
      if (a.roll || a.sinking || craftStats[a.kind]) return
      const side = sin(yaw - a.yaw), impulse = strength * absorption(a,'impulse') * (a.kind === 'bike' ? 3.1 : 1.55)
      a.speed += impulse * cos(yaw - a.yaw)
      a.lateral += impulse * side
      a.spin += impulse * side * .19
    } else {
      const step = strength * .115
      for (let i = 0; i < 3; i++) this.walk(a, sin(yaw) * step, cos(yaw) * step)
    }
  }

  blastProps(g, radius, bodies, scale) {
    impactBays(this,g,164*scale,radius,t=>{
      const aim={x:t.x+t.f.nx*.49,y:t.y,z:t.z+t.f.nz*.49}
      const dir=bearing(g,aim)
      return dir.dist>.1&&traceWall(g,dir)+.05<dir.dist
    })
    if (abs(g.y) > radius) return
    for (const prop of streetProps) {
      const debris = this.debris.get(prop.id), pos = debris || prop
      if(debris?.ashed)continue
      if (distance(g, pos) > radius) continue
      const d = bearing(g, eyes(pos, .26))
      if (d.dist >= radius || traceWall(g, d) < d.dist ||
          bodies.some(v => abs(g.x-v.x) < d.dist+6 && abs(g.z-v.z) < d.dist+6 && traceCar(g, d, v) < d.dist)) continue
      const yaw = angle(g, pos), impulse = propResponse[prop.kind].max * scale * (1-d.dist/radius)
      if (impulse < .33) continue
      this.debris.set(prop.id, { id:prop.id, x:pos.x, y:pos.y, z:pos.z, yaw, tilt:debris?.tilt || 0,
        _:{ prop, vx:sin(yaw)*impulse, vz:cos(yaw)*impulse, vy:impulse*.49, age:0 } })
      this.events.push({type:'prop',id:g.id,kind:prop.kind,x:pos.x,y:pos.y+.26,z:pos.z})
    }
  }

  pullWell(g,owner,radius,dt){
    // Apply impulses through the normal collision solver. Seated actors
    // travel with the hull, never as a second independent body.
    for(const a of [...this.actors,...this.vehicles,...this.craft]){
      if(a.vehicle||a.protect||a.destroyed||a.expired||a.returning||a.sinking||
        (!a.seats&&(!a.hp||a===owner||a.id===g.by||owner?.team&&owner.team===a.team))||
        abs(a.x-g.x)>radius||abs(a.z-g.z)>radius)continue
      const pt=lockPoint(a),d=bearing(g,pt)
      if(d.dist>=radius||d.dist<.12||traceWall(g,d)<d.dist-.01)continue
      const dx=g.x-pt.x,dz=g.z-pt.z,len=hypot(dx,dz)
      const weight=Math.min(1,(radius-d.dist)/2.4)
      if(a.seats){
        const sn=sin(a.yaw),cs=cos(a.yaw)
        const gain=Math.min(1,dt*3.6*weight)
        const scale=Math.min(3,8/Math.max(.1,d.dist))
        a.speed+=((sn*dx+cs*dz)*scale-a.speed)*gain
        a.lateral??=0
        a.lateral+=((cs*dx-sn*dz)*scale-a.lateral)*gain
        if(craftStats[a.kind]&&!marine(a.kind)&&!a.grounded)a.vy+=((g.y-pt.y)*scale-a.vy)*gain
      }else if(len>.22){
        const step=Math.min(len-.22,dt*3.9*weight)
        this.walk(a,dx*step/len,dz*step/len)
      }
    }
  }

  corrosion(a,owner,damage,point){
    if(a.seats){
      const before=a.hp
      this.dent(a,damage,owner,point,'corrosion',undefined,false,venomSource)
      confirmArmor(this,a,owner,before)
    }else this.hurt(a,damage,owner,angle(owner,a),{...venomSource,cause:'venom',point:point&&eyes(point,0)})
  }

  tickPoison(a){
    const stacks=a._.poisons
    if(!stacks)return
    for(const dose of stacks){
      while(a.hp&&dose.left&&dose.next<=this.time+1e-8){
        this.corrosion(a,dose.owner,dose.damage)
        dose.left--
        dose.next++
      }
    }
    a._.poisons=stacks.filter(d=>a.hp&&d.left)
    a.poisoned=a._.poisons.length
    if(!a.poisoned)delete a._.poisons
  }

  igniteRunway(g,owner){
    // Reuse the impact's replicated id. Only a horizontal support can burn.
    // A vertical wall, sky detonation or a water impact leaves no fire behind.
    if(water.some(r=>abs(g.x-r.x)<r.w/2&&abs(g.z-r.z)<r.d/2&&g.y<r.y+.3))return false
    const floor=supportHeight(g,g.y+.04,this.poles)
    if(abs(g.y-floor)>.055)return false
    const queue=this.projectiles.filter(a=>a.kind==='flame'&&a.source===g.source&&a._.carpet&&!a._.expired)
    if(queue.length>=8){
      const oldest=queue.reduce((a,b)=>a._.born<=b._.born?a:b)
      oldest._.expired=true
      this.retireFlames=true
    }
    Object.assign(g,{kind:'flame',weapon:23,bomb:false,rest:true,y:floor+.045,vx:0,vy:0,vz:0,
      fuse:18,fieldRadius:3.8,_:{owner,carpet:true,born:this.time,pulse:.5}})
    this.events.push({type:'flame',id:g.by,source:g.source,projectile:g.id,weapon:23,...eyes(g,0),radius:g.fieldRadius})
    return true
  }

  burnRunway(g,dt){
    if(g._.expired)return false
    g.fuse=down(g.fuse,dt)
    g._.pulse-=dt
    while(g._.pulse<=1e-7){
      g._.pulse+=.5
      for(const a of this.actors){
        if(!a.hp||a.vehicle||a.swimming||a.protect||distance(a,g)>g.fieldRadius||abs(a.y-g.y)>1.15)continue
        const ray=bearing(g,eyes(a,.48))
        if(traceWall(g,ray)<ray.dist-.01)continue
        this.hurt(a,7,g._.owner,angle(g,a),{blast:23,mount:'b2',armament:'機腹航彈'})
      }
    }
    return g.fuse>1e-7
  }

  projectileStep(g, dt, rewind) {
    if(g.remote&&!steerLink(this,g,dt))return false
    if(g._?.carpet)return this.burnRunway(g,dt)
    if (g.kind === 'bolt') return this.boltStep(g, dt)
    const p=g._?.owner??this.players.get(g.by),w=g._?.gun??weapons[g.weapon]
    const source=g._?.mount?{mount:g._.mount,armament:w.name}:null
    let direct,material,ignite=false
    if(g.field){
      g.fuse=down(g.fuse,dt)
      if(w.gravity)this.pullWell(g,p,w.pullRadius,dt)
      if(g.fuse>1e-7)return true
    }else if(g.kind==='rocket'){
      if(g._.mount==='kraken'&&w.seek&&!steerKraken(this,g,dt))return false
      const d=g._.dir
      let step=min(dt,g.fuse)*w.speed
      if(g.bomb){
        const dy=g.vy-bombGravity*dt/2
        g.vy-=bombGravity*dt
        const speed=max(.0001,hypot(g.vx,dy,g.vz))
        step=dt*speed
        Object.assign(d,{x:g.vx/speed,y:dy/speed,z:g.vz/speed})
        g.pitch=atan2(dy,hypot(g.vx,g.vz))
      }
      const peers=g.source?this.vehicles.concat(this.craft).filter(v=>v.id!==g.source):null
      const initial=rewind?rewind.trace(p,g,d,step):peers?traceScene(p,g,d,step,peers,this.actors.filter(a=>a.vehicle!==g.source),null,this.poles):this.trace(p,g,d,step)
      const contact=rayThrough(this,g,d,initial,step,w.damage,g)
      if(contact.through)step=contact.remaining
      const {target,end,part,post}=interceptDecoy(this,g.source??p?.id,g,d,contact)
      const glass=paneHits(this,g,end,peers??this.vehicles,{craft:peers?null:this.craft,rewind,target:target?.kind==='kraken'?target:null})
      const impact=target||post||separation(end,g)<step-1e-6
      g.fuse=down(g.fuse,dt)
      if(!impact&&g.fuse){Object.assign(g,end);return true}
      if(g.airCannon){
        // No detonation at range expiry. Sweep each leg once, using the
        // same direct-hit and splash rules as the other mounted cannons.
        if(impact){
          const v=g._.platform
          this.events.push({type:'airImpact',airCannon:true,projectile:g.id,...end,burst:w.burstRadius,targetId:target?.id})
          burstImpact(this,w,p,v,target,end,d,peers)
          applyGunHit(this,w,p,v,target,end,d,part,glass,dt)
        }
        return false
      }
      if(impact&&!target&&!post&&(g.weapon===WEAPON.ROCKET||g.bomb||w.radius>=3))breach(this,end)
      if(g.remote)endLink(g._.hull)
      direct=glass?target:null
      ignite=!!(g.bomb&&impact&&!direct&&d.y<0)
      Object.assign(g,along(end,d,-.012))
      if(w.venom){
        if(!impact)return false
        const radius=w.splashRadius
        this.events.push({type:'venom',id:g.by,projectile:g.id,radius,...eyes(g,0),dx:d.x,dy:d.y,dz:d.z})
        for(const a of [...this.actors,...(peers??[])]){
          if(!a.hp||a.protect||a.vehicle||a===p||a.id===g.source||p?.team&&
              (a.team===p.team||a.seats?.some(id=>id&&this.find(id)?.team===p.team)))continue
          const ray=bearing(g,lockPoint(a))
          if(a!==direct&&(ray.dist>radius||traceWall(g,ray)<ray.dist-.01))continue
          const dose=a===direct?1:.86-.62*ray.dist/radius
          this.corrosion(a,p,Math.round((a.seats?w.hullDamage:w.damage)*dose),g)
          if(a.hp){
            const stacks=a._.poisons??=[]
            stacks.push({owner:p,next:this.time+1,left:w.ticks,damage:Math.round((a.seats?w.hullTick:w.tickDamage)*dose)})
            a.poisoned=stacks.length
          }
        }
        return false
      }
      if(w.web){
        if(direct?.seats&&direct.hp&&direct.id!==g.source&&!(direct._.webReady>this.time)&&
           !direct.seats.some(id=>id&&p?.team&&this.find(id)?.team===p.team)){
          direct.engineLock=w.engineLock
          direct._.webReady=this.time+4
          direct.speed*=.32
          direct.lateral*=.32
          direct.boost=0
        }
        // A net can wrap multiple exposed walkers but cannot bind through
        // a wall, reach a crew through armour or chain-root someone.
        for(const a of this.actors){
          if(!a.hp||a.vehicle||a.protect||a===p||a.bail||a.swimming||a.parachute||
             a._.webReady>this.time||p?.team&&p.team===a.team)continue
          const ray=bearing(g,lockPoint(a))
          if(a!==direct&&(ray.dist>w.radius||traceWall(g,ray)<ray.dist||
            peers?.some(v=>traceCar(g,ray,v)<ray.dist)))continue
          a.webbed=w.stun
          a._.webReady=this.time+w.stun+1.25
          a._.dodge=0;a._.jump=false;a.speed=0
        }
        this.events.push({type:'web',radius:w.radius,id:p.id,projectile:g.id,...eyes(g,0)})
        return false
      }
      if(w.delay){
        Object.assign(g,{field:w.gravity?'gravity':'strike',fieldRadius:w.radius,rest:true,fuse:w.delay,vx:0,vy:0,vz:0})
        return true
      }
    }else if(g.kind==='smoke'||g.kind==='flame'){
      g.fuse=down(g.fuse,dt)
      if(!g.fuse)return false
      if(g.kind==='smoke'){
        const wind=airflow(g.x,g.y,g.z,this.time,this.weather?.rain)
        const length=hypot(wind.x,wind.z)
        if(length&&traceWall(g,{x:wind.x/length,y:0,z:wind.z/length})>length*dt+.25){
          g.x+=wind.x*dt;g.z+=wind.z*dt
        }
        return true
      }
      if(this.time<g._.pulse)return true
    }else{
      const from=this.activeGates&&{x:g.x,y:g.y,z:g.z}
      const before=g.warpSeq
      material=stepThrow(g,this,dt)
      if(g.warpSeq!==before)this.events.push({type:'warp',id:g.id,...eyes(g,0)})
      else if(from&&!material){
        const d=bearing(from,g)
        const hit=rayThrough(this,from,d,{end:{x:g.x,y:g.y,z:g.z}},d.dist,w.damage??20,g)
        if(hit.through||hit.ring)Object.assign(g,hit.end)
      }
      if(material&&g.weapon!==WEAPON.MOLOTOV)this.events.push({type:'bounce',id:g.by,projectile:g.id,weapon:g.weapon,...eyes(g,0),material})
      if(g.fuse>0)return true
    }
    // A pulse leaves one short-lived volume. Recheck distance and cover
    // at collapse, without replaying the direct hit or its explosion.
    const collapse=g.field==='void'
    const fire=g.weapon===WEAPON.MOLOTOV
    if(!collapse&&g.kind!=='flame'){
      const type=g.weapon===WEAPON.SMOKE?'smoke':fire?material==='water'?'douse':'flame':'boom'
      this.events.push({type,id:g.by,projectile:g.id,weapon:g.weapon,...eyes(g,0),radius:w.radius,
        vx:g.vx,vz:g.vz,material,metal:!!direct?.seats,...(w.plasma&&{plasma:true}),...(g.voidShot&&{voidShot:g.voidShot}),...(g.bomb&&{bomb:true}),...(w.skyStrike&&{skyStrike:true}),...(w.salvoRocket&&{salvoRocket:true}),...(g.source&&{source:g.source})})
      if(g.source&&water.some(r=>abs(g.x-r.x)<r.w/2&&abs(g.z-r.z)<r.d/2&&abs(g.y-r.y)<.3))
        this.events.push({type:'splash',id:g.by,...eyes(g,0),speed:16})
      if(type==='douse')return false
      if(type==='smoke'||fire){
        Object.assign(g,{kind:type,fuse:fire?5:9,vx:0,vy:0,vz:0,rest:true})
        if(!fire)return true
      }
      this.witnesses(g,'blast')
    }
    if(fire)g._.pulse=this.time+.49999
    const bodies=this.vehicles.concat(this.craft)
    const impulse = w.stun ? .37 : (w.impulse??1)
    if(!fire&&!collapse)this.blastProps(g,w.radius,bodies,impulse)
    for (const a of [...this.actors, ...bodies]) {
      if (!a.hp || a!==direct&&distance(g,a)>w.radius) continue
      const d=bearing(g,lockPoint(a))
      if(a!==direct){
        if(d.dist>=w.radius||traceWall(g,d)<d.dist)continue
        if(bodies.some(v=>v!==a&&v.id!==a.vehicle&&abs(g.x-v.x)<d.dist+6&&
          abs(g.z-v.z)<d.dist+6&&traceCar(g,d,v)<d.dist))continue
      }
      // Direct impact replaces splash for that entity. A wall blocks both fire and blast.
      const dmg=a===direct?w.damage:(collapse?w.collapse:w.blast??w.damage)*min(1,(w.launcher?1.25:2)*(1-d.dist/w.radius))
      if(a.seats){
        const hp=vehicleHealth(a)
        const channel=projectileChannel(w,a===direct,d.dist)
        this.dent(a,dmg,p,g,channel,a===direct&&!w.piercing?w.aa&&flies(a.kind)?16:g._?.gun?.structure:undefined,false,source)
        if(g.source)confirmArmor(this,a,p,hp)
      }
      else{
        this.hurt(a,w.tankShell&&!a.vehicle?dmg*.85:dmg,p,angle(g,a),{blast:g.weapon,...source},undefined,!fire&&!collapse)
        if(w.stun&&a.hp&&!a.protect)a._.stun=max(a._.stun||0,w.stun)
      }
      if(w.rift&&a.seats&&a.hp){
        const strength=(1-d.dist/w.radius)*Math.min(6,7200/(craftStats[a.kind]?.mass??vehicleStats[a.kind]?.mass??1500))
        const theta=angle(g,a)-a.yaw
        a.speed+=cos(theta)*strength
        a.lateral+=sin(theta)*strength
        a.spin+=sin(theta)*strength*.041
      }else if(!fire&&!collapse)this.blastPush(g,a,impulse*(1-d.dist/w.radius))
    }
    if(w.voidPulse&&!collapse){
      Object.assign(g,{field:'void',fieldRadius:w.radius,rest:true,fuse:w.linger,vx:0,vy:0,vz:0})
      return true
    }
    return ignite?this.igniteRunway(g,p):fire
  }

  canLock(pilot, a) {
    if(a?.kind==='mirage'&&a.wingLeft>0)return false
    if(!pilot||!a?.seats||!a.hp||a.destroyed||smokeBetween(this.projectiles,pilot,lockPoint(a)))return false
    const protectedPeer = p => p && (p.jam || (pilot.team && pilot.team === p.team))
    return a.seats.some(id=>{
      const occupant=this.players.get(id)
      return occupant?.hp&&!occupant.role&&occupant!==pilot&&occupant.vehicle===a.id&&occupant._?.offlineSince===undefined
    })&&!a.seats.some(id=>protectedPeer(this.players.get(id)))
  }

  threats() {
    for (const p of this.players.values()) {
      p.threat = p.lockProgress = 0
      p.lockedBy = null
      if (!p.hp) continue
      const targeted = id => id && id === p.vehicle
      for (const v of this.craft) if (targeted(v.target) && v.lock > p.lockProgress) {
        p.threat = 1
        p.lockedBy = v.id
        p.lockProgress = v.lock
      }
      for (const g of this.projectiles) if (g.kind === 'bolt' && targeted(g.target)) {
        p.threat = 2
        p.lockedBy = g.source
        p.lockProgress = 1
        break
      }
    }
  }

  jam(p) {
    if (p.jamCooldown) return
    // Validate current seat/target links, never a target id from the client.
    this.threats()
    if (!p.threat) return
    p.jam = 1.6
    p.jamCooldown = 10
    const aimedAtUs = id => id && id === p.vehicle
    for (const v of this.craft) if (aimedAtUs(v.target)) {
      this.events.push({ type: 'lost', id: v.id, by: v.seats[0], target: v.target, ...eyes(v,.88) })
      v.lock = 0
      v.target = null
    }
    this.projectiles = this.projectiles.filter(g => g.kind !== 'bolt' || !aimedAtUs(g.target))
    this.events.push({ type: 'jam', id: p.id, ...eyes(p, .9) })
    this.threats()
  }

  flightLock(v, pilot, bodies, dt) {
    if(!guided(v.kind))return
    if(pilot?.rideGun||pilot?._.offlineSince!==undefined||pilot&&this.time-pilot._.last>.6)pilot=null
    const input = pilot?._.input
    const jet=fighter(v.kind)
    const fire = !!input?.coax&&(pilot._.launch||input.fire)
    if (pilot) pilot._.launch = false
    const origin = eyes(v, .88)
    const target = pilot && acquire(v, origin, input?.coax?input.lockRay:null, null, bodies,
      a => this.canLock(pilot, a))
    const id = target?.id ?? null
    const event = (type, projectile) => this.events.push({
      type, id: v.id, by: pilot?.id, target: v.target, projectile, ...origin
    })
    if (id !== v.target) {
      if (v.target) event('lost')
      v.target = id
      v.lock = 0
    }
    if(target&&inInk(this,v,target)){v.target=null;v.lock=0;return}
    if (target && v.lock < 1) {
      v.lock = min(1, v.lock + dt / (jet?.055:.085))
      if (v.lock === 1) event('locked')
    }
    // No acquired target means a ballistic launch. Never let the missile
    // inherit a partial lock or acquire a target after leaving the rail.
    if (!fire || v.ignition===false || v.destroyed || !v.hp || v.returning || v.sinking || v.roll) return
    const tracking=v.lock>=1?id:null
    const pose=gunPose(v)
    if(barrelClearance(v,pose,bodies.filter(a=>a!==v),this.poles)<1)return
    if(!spendHeavy(this,v,seeker))return
    Object.assign(origin,pose.muzzle)
    const dir = pose.dir
    const missile=missileFor(v.kind)
    const bolt = { id: 'b' + this.nextId++, kind: 'bolt', source: v.id, by: pilot.id,
      target: tracking, ...origin, yaw: atan2(dir.x, dir.z), pitch: Math.asin(dir.y), _: { dir, life: missile.life, missile,mount:v.kind,owner: pilot, bike:v.kind==='hoverbike',fighter:jet,thermal:jet||v.kind==='hovercar' } }
    this.projectiles.push(bolt)
    v.target=tracking
    event('launch', bolt.id)
    v.cooldown = 0
    v.lock = 0
    v.target = null
  }

  boltStep(g, dt) {
    const pilot = g._.owner ?? this.players.get(g.by)
    const bodies = this.vehicles.concat(this.craft).filter(v => v.id !== g.source)
    const target = bodies.find(v => v.id === g.target)
    const m = g._
    dt=min(dt,m.life)
    m.life -= dt
    if(target?.kind==='mirage'&&target.wingLeft>0&&this.canLock(pilot,target)){
      // Commit an incoming seeker to a single decoy. It can still hit
      // intervening geometry or another craft during the swept movement.
      m.ghost??=Number(g.id.replace(/\D/g,''))%3
      const bait=formationPoint(target,m.ghost)
      if(Math.hypot(g.x-bait.x,g.z-bait.z,g.y-bait.y)<4){endDecoys(this,target);m.life=0;g.target=null}
    }else if(m.ghost!=null)g.target=null
    if (target?.hp && !target.vehicle && !target.protect && g.target && this.canLock(pilot,target)) {
      let next = bearing(g, m.ghost!=null?formationPoint(target,m.ghost):lockPoint(target))
      // Blend the game projectile's heading, then sweep its whole travelled
      // segment. The selected target cannot override an intervening collider.
      // Breaking the tracking cone leaves the shot coasting on its last heading.
      const aligned=m.dir.x*next.x+m.dir.y*next.y+m.dir.z*next.z
      const cone=m.fighter?.81:m.thermal?.87:.78
      if(m.ghost==null&&(aligned<cone||traceWall(g,next)<next.dist))g.target=null
      if(m.fighter&&g.target&&m.ghost==null&&target.speed){
        // Check visibility against the current hull, then lead the game sprite.
        // Re-evaluate every tick so a turn never leaves a stale aim point.
        const vel=velocity({...target,lateral:target.lateral||0}),vy=target.vy||0
        const dot=next.x*vel.x+next.y*vy+next.z*vel.z
        const approach=Math.sqrt(max(0,fighterMissile.speed**2-vel.x**2-vel.z**2-vy**2+dot**2))-dot
        const crossing=Math.sqrt(max(0,vel.x**2+vel.z**2+vy**2-dot**2))
        const lead=min(next.dist/max(1,approach),.42)/(1+abs(target.spin||0)*.85+(crossing/35)**2)
        const point=lockPoint(target)
        next=bearing(g,{x:point.x+vel.x*lead,y:point.y+vy*lead,z:point.z+vel.z*lead})
      }
      const response=m.fighter?4.8:m.thermal?2.6:7.4
      const u=g.target?1-Math.exp(-dt*response):0
      const x = m.dir.x + u * (next.x - m.dir.x)
      const y = m.dir.y + u * (next.y - m.dir.y)
      const z = m.dir.z + u * (next.z - m.dir.z)
      const length = hypot(x, y, z)
      if (length > .001) m.dir = { x: x/length, y: y/length, z: z/length }
    } else g.target = null
    const ammo=m.missile??missileFor(m.mount??(m.fighter?'jet':m.thermal?'hovercar':'hoverbike'))
    const d=m.dir,travel=dt*ammo.speed
    g.yaw = atan2(d.x, d.z)
    g.pitch = Math.asin(clamp(d.y, -1, 1))
    const initial = traceScene(pilot, g, d, travel, bodies, this.actors.filter(a=>a.vehicle!==g.source), null, this.poles)
    const contact=rayThrough(this,g,d,initial,travel,ammo.damage??100,g)
    const {target:struck,end}=interceptDecoy(this,g.source,g,d,contact)
    const blocked = hypot(distance(g, end), g.y - end.y) < (contact.remaining??travel) - 1e-6
    Object.assign(g, end)
    if (!struck && !blocked && m.life > 0) return true
    const source={mount:m.mount,armament:ammo.name}
    const radius=ammo.radius??(m.thermal?2.4:4)
    if(blocked&&!struck)breach(this,end)
    this.events.push({ type: 'burst', projectile: g.id, id: g.source, by: g.by, target: struck?.id ?? null, metal:!!struck?.seats,vx:d.x,vz:d.z,radius, ...end })
    if (!struck && !blocked) return false
    this.witnesses(g, 'blast')
    this.blastProps(g, radius, bodies, 1)
    // Process actors first: a destroyed hull may immediately unseat them.
    for (const a of [...this.actors, ...bodies]) {
      if (a === pilot || !a.hp) continue
      const point = lockPoint(a)
      const range = a === struck ? 0 : hypot(distance(g, point), g.y - point.y)
      if (range >= radius || (range && traceWall(along(g, d, -.06), bearing(g, point)) < range)) continue
      const damage = m.bike?bikeMissileDamage(range,radius)*(a.vehicle?38/110:1):
        (a.seats ? ammo.hull??180 : a.vehicle ? ammo.crew??38 : ammo.damage??110) * (1 - range / radius)
      if (a.seats) {
        const before=vehicleHealth(a)
        this.dent(a,damage,pilot,g,a===struck?'heavy':'blast',undefined,false,source)
        confirmArmor(this,a,pilot,before)
      }
      else this.hurt(a, damage, pilot, a === struck ? g.yaw : angle(g, a), {cause:'bolt',...source},undefined,true)
      this.blastPush(g, a, 1 - range / radius)
    }
    return false
  }

}
