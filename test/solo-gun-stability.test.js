import test from 'node:test'
import assert from 'node:assert/strict'
import {WEAPON, weapons, isGun, isLauncher, isSniper, baseOf, dispersion} from '../public/arsenal.js'
import {shotCue, recoilMotion, recoilBurst, recoilSide, recoilRise, blastPunch} from '../public/feedback.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`)
for(const [k,w] of weapons.entries()){
  if(!isGun(k))continue
  test(w.name+' • camera impulse, burst and movement use independent gains',()=>{
    const launcher=isLauncher(k)
    const peak=[0,0,.051,.028,.075,.045,.087][baseOf(k)]
    for(const aim of [true,false]){
      const original=shotCue({weapon:k}).kick*(aim?(isSniper(k)?.22:.46):.75)
      const kick=recoilMotion(k,peak,aim)
      near(kick,original*(launcher?1:.25))
      for(const count of [0,1,2.6,6]){
        const side=Math.sin(count*1.72+k*.63)*Math.min(.29,count*.083)
        near(kick*recoilSide(k,count),original*side*(launcher?1:.10))
        near(kick*recoilRise(k,count),original*count*.094*(launcher?1:.15))
      }
      assert.equal(recoilMotion(k,.7,aim),0)
    }
    for(const p of [{},{speed:2},{speed:9},{airborne:true},{speed:1.8,crouch:true}]){
      const spread=w.spread*(p.crouch?.82:1)
      const extra=p.airborne?.38:Math.min(1,(p.speed||0)/7.5)*.29
      near(dispersion(p,k,false),spread*(launcher?1+extra:.3+.35*extra))
      assert.equal(dispersion(p,k,true),0)
      if(baseOf(k)===WEAPON.SHOTGUN&&!launcher){
        for(const aim of [true,false])near(dispersion(p,k,aim,true),spread*(1+extra))
      }
    }
    near(blastPunch(4,{weapon:k}),.52*(launcher?1:.4))
  })
}

test('multi-round flash, tap recovery, driver and passenger feedback remain distinct',()=>{
  assert.equal(recoilBurst(0,.1,true,2),2)
  assert.equal(recoilBurst(6,.25,true),0)
  assert.equal(recoilBurst(6,.05,false),0)
  const driver={vehicle:'a',weapon:WEAPON.PISTOL}
  near(blastPunch(2,driver),.78)
  near(blastPunch(2,{...driver,rideGun:true}),.78*.4)
  near(blastPunch(2,{weapon:WEAPON.FIST}),.78)
})
