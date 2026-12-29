import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {parked,spawns,district,roads} from '../public/map.js'
import {vehicleStats,nearestCar,walkBody} from '../public/rules.js'
import {stepSeconds} from '../public/sync.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const fast=v=>!!vehicleStats[v.kind].performance
const sports=parked.filter(fast)
const nearest=(p,group)=>group.reduce((a,b)=>distance(a,p)<distance(b,p)?a:b)

test('public curb parking retains all 27 ids and all six performance models in four districts',()=>{
  const ids='sedan bike bike sport patrol suv bike taxi sport sport bike sport gt patrol bike sedan bike apex viper nova gt rally rally taxi viper nova apex'
  assert.deepEqual(parked.map(v=>v.kind),ids.split(' '))
  assert.equal(sports.length,14)
  const counts={}
  for(const v of sports){
    const area=district(v.x,v.z)
    counts[area]=(counts[area]??0)+1
    const eastWest=Math.abs(Math.sin(v.yaw))>.99
    const curb=Math.min(...roads.map(r=>Math.abs(r-(eastWest?v.z:v.x))))
    assert.ok(curb>=5.25&&curb<=5.4,'park parallel to a curb')
    assert.ok(roads.every(r=>Math.abs(r-(eastWest?v.x:v.z))>=12),'clear of crosswalks')
    assert.ok(sports.every(other=>other===v||distance(other,v)>=22),'separate high-end bays')
  }
  assert.deepEqual(counts,{'西門街區':4,'大稻埕':3,'河濱公路':3,'信義街區':4})
})

test('all eight starts have ordinary transport within 14 m and a walkable route to their nearest performance car',()=>{
  const ordinary=parked.filter(v=>!fast(v))
  const cars=parked.map(v=>({...v,y:0,hp:vehicleStats[v.kind].hp,speed:0,seats:[null,null]}))
  const alley=[[22,-8.1],[22,-15],[24,-15],[24,-51],[31,-51]]
  const routes=[alley,alley,alley,[[8.3,-51],[31,-51]],[[-8.3,-40],[-23,-40]],
    [[56,-8],[84,-8]],[[-56,-3],[-45,-3],[-45,-18]],[[24,8.3],[24,39.9],[14,39.9]]]
  assert.equal(spawns.length,routes.length)
  for(const [i,start] of spawns.entries()){
    const goal=nearest(start,sports)
    assert.ok(distance(start,nearest(start,ordinary))<=14)
    assert.ok(distance(start,goal)>=30&&distance(start,goal)<48)
    // Check real collision footprints at normal walking stride. Exclude
    // transitory traffic and pedestrians, keep all static parked vehicles.
    const p={...start,y:0}
    let total=0
    for(const [x,z] of routes[i]){
      const segment=distance(p,{x,z}),n=Math.ceil(segment/(4.5*stepSeconds))
      const dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let j=0;j<n;j++)walkBody(p,dx,dz,[],cars)
      assert.ok(distance(p,{x,z})<.001,'blocked from spawn '+(i+1))
      total+=segment
    }
    assert.ok(total<=58)
    assert.equal(nearestCar(p,cars),cars[parked.indexOf(goal)])
  }
})

test('all public performance cars can be entered and driven out of their bays without damage',()=>{
  for(const bay of sports){
    const w=new World(),v=w.vehicles[parked.indexOf(bay)],p=w.add('p','駕駛')
    assert.equal(v.kind,bay.kind)
    assert.ok(!v.owner&&!v._.path&&!v.seats.some(Boolean))
    Object.assign(p,{x:v.x+2*Math.cos(v.yaw),z:v.z-2*Math.sin(v.yaw),yaw:v.yaw})
    assert.ok(w.free(p,p),v.id)
    w.act(p.id,'enter')
    assert.equal(p.transfer?.id,v.id)
    for(let frame=0;p.transfer&&frame<104;frame++)w.step(stepSeconds)
    assert.ok(!p.transfer)
    assert.equal(v.seats[0],p.id)
    for(let i=0;i<30&&distance(bay,v)<4;i++){
      w.input(p.id,{z:1})
      w.step(stepSeconds)
    }
    assert.ok(distance(bay,v)>=4,v.id)
    assert.equal(v.hp,vehicleStats[v.kind].hp,v.id)
  }
})
