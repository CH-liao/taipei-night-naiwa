import test from 'node:test'
import assert from 'node:assert/strict'
import {route,navigate,setDestination,guideLoss} from '../public/navigation.js'
import {campusPOIs as places} from '../public/campus.js'
import {techHalls,techWings} from '../public/tech-campus.js'
import {gap} from '../public/contracts.js'
import {movePlayer} from '../public/locomotion.js'
import {ground} from '../public/map.js'
import {moveBody} from '../public/rules.js'

const named=id=>places.find(p=>p.id===id)
const state={craft:new Map()}
const gate={x:24,y:0,z:636}
const length=path=>path.slice(1).reduce((sum,p,i)=>sum+gap(path[i],p),0)
function walk(path){
  const player={hp:100,stamina:100,vy:0,y:0,...path[0]}
  for(const end of path.slice(1)){
    const n=Math.ceil(gap(player,end)/.15)+6
    for(let i=0;i<n&&gap(player,end)>.13;i++){
      const y=player.y
      movePlayer(player,{x:end.x-player.x,z:end.z-player.z},1/30,[],[],{})
      assert.ok(Math.abs(player.y-y)<.29)
    }
    assert.ok(gap(player,end)<.15,JSON.stringify([path,player.x,player.z]))
    if(end.y!=null)assert.ok(Math.abs(player.y-end.y)<.1)
  }
}
test('all main blocks, annexes, named doors, library and pools lead to the actual approach',()=>{
  const blocks=[...techHalls,...techWings,...techHalls.map(h=>({id:h.id,x:h.u,z:h.v})),
    {x:241,z:516},{x:24,z:662,id:'fountain'},{x:234,z:793,id:'pool'}]
  for(const {id,x,z} of blocks){
    const door=id?named(id):places.find(p=>p.name==='台大總圖')
    const path=route(gate,{x,z})
    assert.ok(path.length>1&&gap(path.at(-1),door)<.001,door.name)
    const room={tick:0}
    setDestination(room,{x,z})
    navigate(room,gate,state)
    assert.ok(!room.nav.unreachable&&gap(room.nav.path.at(-1),door)<.001,door.name)
    assert.ok(moveBody({...door,y:ground(door.x,door.z)},0,0,.34,1.83))
  }
  const room={tick:0},pin={x:187,z:653,name:'任務標記',use:'action'}
  setDestination(room,pin)
  navigate(room,gate,state)
  assert.equal(room.nav.pin,pin)
  guideLoss(room,{id:'drop',x:150,z:695,y:0},'拾回物品')
  navigate(room,gate,state)
  assert.equal(room.nav.pin.loss,'drop')
  assert.equal(room.nav.pin.x,150)
})
test('38 short trips across sport and residence districts follow walkable paths in both directions',()=>{
  const pairs=['ia s','ia waffle','ia post','ia canteen','s volleyball','post gym',
    'gym field','gym waffle','gym canteen','guest basketball','guest volleyball',
    'd1 d3','d1 store','d1 tea','d2 d3','field basketball','tennis basketball',
    'volleyball waffle','volleyball canteen']
  for(const pair of pairs){
    const [left,right]=pair.split(' ').map(named)
    for(const [a,b] of [[left,right],[right,left]]){
      const path=route(a,b)
      assert.ok(path.length>1&&length(path)<1.25*gap(a,b),pair+' '+JSON.stringify(path))
      walk(path)
    }
  }
})
test('live directions find two-turn alleys from either end, even half a metre off the marker',()=>{
  // Generous bounds from independently walked routes, not hard-coded turns.
  const trips=[
    ['guest',{guest1:130,post:76,s:92,canteen:102,waffle:108,tennis:118}],
    ['rostrum',{post:81,s:95,canteen:107,waffle:111,guest:129}]
  ]
  let count=0
  for(const [source,targets] of trips)for(const [target,limit] of Object.entries(targets)){
    const left=named(source),right=named(target)
    for(const [a,b] of [[left,right],[right,left]])for(const dx of [0,-.5,.5])for(const dz of [0,-.5,.5]){
      const player={hp:100,stamina:100,vy:0,x:a.x+dx,z:a.z+dz,y:0}
      const room={pin:b,tick:0},id=[a.id,b.id,dx,dz].join('/')
      navigate(room,player,state)
      const path=room.nav.path
      assert.ok(!room.nav.unreachable&&room.nav.distance<=limit+5,id+' '+JSON.stringify(path))
      for(let i=0;i<Math.ceil((limit+5)/.15)+18&&gap(player,b)>.15;i++){
        const end=room.nav.next
        movePlayer(player,{x:end.x-player.x,z:end.z-player.z},1/30,[],[],{})
        assert.equal(player.y,0,id)
        room.tick++
        navigate(room,player,state)
        assert.equal(room.nav.path,path,id)
      }
      assert.ok(gap(player,b)<.16,id)
      count++
    }
  }
  assert.equal(count,198)
})

test('the campus overpass and street stay separate and follow the correct grades',()=>{
  for(const [a,b] of [[{x:72,z:572,y:0},{x:72,z:676,y:0}],[{x:46,z:624,y:0},{x:94,z:624,y:0}]]){
    for(const [start,end] of [[a,b],[b,a]]){
      const path=route(start,end)
      assert.equal(Math.max(...path.map(p=>p.y)),a.x===72?6:0)
      walk(path)
    }
  }
})
test('boarding a car changes plans even within one tick and only guides to the street',()=>{
  const room={pin:named('volleyball'),tick:30}
  const me={...named('s'),y:0}
  navigate(room,me,state)
  const walk=room.nav
  assert.equal(walk.distance,35)
  me.vehicle='car'
  navigate(room,me,state)
  assert.notEqual(room.nav,walk)
  assert.equal(room.nav.path.at(-1).z,732)
  assert.ok(room.nav.path.length>2)
  const curb={...room.nav.path.at(-1)}
  navigate(room,curb,state)
  assert.equal(room.nav.distance,6)
  assert.equal(gap(room.nav.next,room.nav.pin),0)
})
test('all named campus destinations remain connected in every ordered direction',()=>{
  let total=0
  for(const from of places)for(const to of places)if(from!==to){
    const path=route(from,to)
    assert.ok(path.length>1&&gap(path.at(-1),to)<.001,from.name+' → '+to.name)
    total++
  }
  assert.ok(places.length>=80)
  assert.equal(total,places.length*(places.length-1))
})
