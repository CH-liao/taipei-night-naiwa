import test from 'node:test'
import assert from 'node:assert/strict'
import {campusTarget} from '../public/campus-targets.js'
import {campusPOIs,schools} from '../public/campus.js'
import {techHalls,techWings,techCourts,techPlazas,techPOIs,promenades} from '../public/tech-campus.js'
import {bridgePaving} from '../public/campus-crossings.js'
import {moveBody} from '../public/rules.js'
import {allContracts} from '../public/contracts.js'
import {shops,spawn} from '../public/map.js'

globalThis.Path2D=class {rect(){}}
const {openAtlas,drawMap}=await import('../public/atlas.js')
delete globalThis.Path2D

const dest=({name,x,z})=>({name,x,z})
const door=id=>dest(techPOIs.find(p=>p.id===id))
const halls=[...techHalls,...techWings]
const library=dest(campusPOIs.find(q=>q.name==='台大總圖'))
const byId=list=>new Map(list.map(p=>[p.id,p]))

// Exercise the real coordinate conversion, hover, hit priority, pin and route.
// The display is deliberately smaller than the canvas backing resolution.
function atlas(t){
  const prior=globalThis.document
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document})
  const text=[],rects=[]
  const ctx=new Proxy({
    drawImage:false,
    fillText(s){text.push(s)},
    fillRect(...args){rects.push(args)}
  },{get:(o,k)=>o[k]??(()=>{})})
  const elements={},me={...spawn,id:'solo',y:0}
  const room={id:me.id,tick:0}
  const state={shops:byId(shops),players:byId([me]),vehicles:new Map(),craft:new Map(),items:new Map()}
  const map=elements.map={width:1000,height:1000,getContext:()=>ctx,
    getBoundingClientRect:()=>({left:120,top:88,width:612,height:612})}
  globalThis.document={getElementById:id=>elements[id]??={dataset:{},style:{},querySelectorAll:()=>[],replaceChildren(){}}}
  const oldOption=globalThis.Option
  globalThis.Option=class {constructor(text){this.text=text}}
  t.after(()=>{if(oldOption)globalThis.Option=oldOption;else delete globalThis.Option})
  map.focus=()=>{}
  elements.chartSearch={value:''}
  elements.chartResults={choices:[],selectedIndex:0,add(o){this.choices.push(o)},replaceChildren(){this.choices=[]}}
  openAtlas(room,me,state,()=>{},()=>{})
  function show(x,z,size){
    Object.assign(room.atlas,{x,z,size})
    text.length=rects.length=0
    drawMap(map,state,me,true,room)
  }
  function click({x,z}){
    const view=room.atlas
    const e={button:0,clientX:120+612*(.5+(x-view.x)/view.size),clientY:88+612*(.5+(z-view.z)/view.size)}
    map.onpointermove(e)
    const tip=elements.mapTip.hidden?null:elements.mapTip.textContent
    map.onpointerdown(e);map.onpointerup(e)
    return tip
  }
  function radar(pos,yaw){
    rects.length=text.length=0
    drawMap({width:320,height:222,getContext:()=>ctx},state,me,false,room,{pos,yaw})
  }
  return {room,me,state,map,text,rects,show,click,radar,elements}
}

test('P selects each campus building, wing and venue at close, medium and city zoom',t=>{
  const {click,show,room,me}=atlas(t)
  assert.equal(techHalls.length,24)
  assert.equal(techWings.length,3)
  const examples=[
    ...[...halls,...techCourts,...techPlazas].map(b=>[b,door(b.id)]),
    ...[[241,516],[208,516],[209,484],[209,548]].map(([x,z])=>[{x,z},library]),
    [{x:94,z:751},{name:'工程一館水池',x:94,z:742}],
    [{x:162,z:598},{name:'臺大農場',x:162,z:593}],
    [{x:-48,z:387},{name:'臺大運動場',x:-48,z:387}],
    [{x:31,z:367},dest(campusPOIs.find(q=>q.name===schools.lake))]
  ]
  for(const [p,target] of examples){
    assert.deepEqual(campusTarget(p.x,p.z),target)
    assert.ok(moveBody({...target,y:0},0,0,.42),target.name)
    for(const size of [192,760,2120]){
      Object.assign(me,size===2120?spawn:{x:96,z:732})
      show(p.x+13,p.z-26,size)
      assert.ok(click(p)?.startsWith(target.name+' · '),target.name+' @ '+size)
      assert.deepEqual(dest(room.pin),target)
      assert.equal(room.nav.unreachable,false,target.name)
      assert.equal(room.nav.path.at(-1).x,target.x)
      assert.equal(room.nav.path.at(-1).z,target.z)
    }
  }
})

test('the visible ends of long campus names lead to their door, outside the icon halo',t=>{
  const {click,show,room,map}=atlas(t)
  show(91,706,230)
  const labels=map.points.filter(p=>p.caption?.width>28&&p.id&&p.use==='臺科大校園')
  assert.ok(labels.length>=4)
  for(const p of labels){
    const edge={x:p.x+(.23*p.caption.width*.82),z:p.z}
    assert.ok(click(edge)?.startsWith(p.name+' · '),p.name)
    assert.deepEqual(dest(room.pin),dest(p))
  }
})

test('hidden shops and jobs do not intercept clicks, landmarks remain selectable and an unmarked courtyard is a free pin',t=>{
  const {click,show,room,me,map,state}=atlas(t)
  const shop=shops.find(p=>p.id==='gongguan')
  show(96,690,760)
  click(shop)
  assert.equal(room.pin.name,'國立臺灣科技大學')
  assert.ok(!map.points.some(p=>p.name===shop.name))
  const job=allContracts[0].steps[0]
  me.job={kind:0,index:0}
  show(job.x,job.z,192)
  assert.ok(!map.points.some(p=>p.icon==='★'||p.name===job.name))
  click(job)
  assert.notEqual(room.pin.name,job.name)
  const stand={...shop,x:103,z:680}
  state.shops.set(stand.id,stand)
  show(103,689,254)
  click({x:103,z:681.2})
  assert.notEqual(room.pin.name,stand.name)
  click({x:103,z:689})
  assert.deepEqual(dest(room.pin),door('t4'))
  for(const [x,z] of [[24,738],[72,624],[14.2,655.2],[138,634],[187,673]])assert.equal(campusTarget(x,z),null)
  const free={x:23.8,z:737.4}
  show(24,738,192)
  assert.equal(click(free),null)
  assert.ok(Math.hypot(room.pin.x-free.x,room.pin.z-free.z)<1e-8)
})

test('campus labels survive a busy overview and radar rotation, paths and fields share both backgrounds',t=>{
  const {click,show,room,map,radar,text,rects}=atlas(t)
  show(0,0,2120)
  for(const short of ['臺大','臺科大'])assert.ok(text.includes(short))
  const gates=map.points.filter(p=>p.school)
  assert.equal(gates.length,2)
  for(const gate of gates){
    click(gate.caption)
    assert.deepEqual(dest(room.pin),dest(gate))
    click(gate)
    assert.deepEqual(dest(room.pin),dest(gate))
  }
  show(90,600,640)
  for(const name of [schools.ntu,schools.ntust,schools.farm,'臺大運動場'])assert.ok(text.includes(name),name)
  const rect=(...a)=>rects.some(b=>a.every((v,i)=>Math.abs(v-b[i])<1e-6))
  for(const [x,z,w,d] of promenades)assert.ok(rect(x-w/2,z-d/2,w,d))
  for(const side of Object.values(bridgePaving))for(const [l,t,r,b] of side)assert.ok(rect(l,t,r-l,b-t))
  room.layers.places=false
  show(0,0,2120)
  assert.ok(!text.includes('臺大')&&!text.includes('臺科大'))
  for(const yaw of [0,Math.PI*.6]){
    radar({x:96,z:732},yaw)
    assert.ok(text.includes('臺科大')&&rect(77,730.5,4,41))
    radar({x:72,z:565},yaw)
    assert.ok(text.includes('臺大')&&rect(68.2,572,7.6,104))
    radar({x:-48,z:387},yaw)
    assert.ok(rect(-68.5,349,41,76))
    radar({x:162,z:593},yaw)
    assert.ok(rect(148,594,28,8))
  }
})

test('P search, scale, locate and set route across the new edges',t=>{
  const {room,elements,text,click,show}=atlas(t)
  const {chartSearch:q,chartGo:go,chartPin:pin,chartResults:results}=elements
  assert.equal(room.atlas.size,4240)
  assert.ok(text.includes('500 m'))
  for(const term of ['市長競選區','台科大','臺大','軍港','空軍基地','松山東航廈','南港重工','象山雲海']){
    q.value=term;q.oninput()
    assert.ok(!pin.disabled&&results.choices.length>0)
    go.onclick()
    assert.equal(room.atlas.size,420)
    pin.onclick()
    assert.equal(room.pin.x,room.atlas.x)
    assert.equal(room.pin.z,room.atlas.z)
    assert.ok(!room.nav.unreachable)
  }
  q.value='不存在地點';q.oninput()
  assert.ok(pin.disabled&&go.disabled)
  assert.equal(elements.zoom?.onclick,undefined)
  show(0,0,4240)
  assert.ok(text.includes('市長競選區')&&text.includes('台北車站'))
  click({x:-1450,z:-1440})
  assert.ok(room.pin.x< -1400&&room.pin.z< -1400)
  const pinBefore=room.pin
  show(0,0,5200)
  click({x:2150,z:2130})
  assert.equal(room.pin,pinBefore)
})

import {echoPath} from '../public/abyss.js'
test('P and radar track both ninth echo routes on room time across zoom and expiry',t=>{
  const {map,room,me,show,radar}=atlas(t)
  const ctx=map.getContext('2d')
  Object.assign(me,{abyss:true,echo:109})
  const seen=[]
  let point
  ctx.arc=(x,z)=>{point=[x,z]}
  ctx.fill=()=>{if(ctx.fillStyle==='#ff445b')seen.push(point)}
  for(const south of [false,true]){
    me.southEcho=south
    for(const elapsed of [0,4.5,8,9,10]){
      const q=echoPath(Math.min(1,elapsed/9),south)
      room.tick=(100+elapsed)*30
      for(const draw of [()=>show(q.x,q.z,4240),()=>show(q.x,q.z,220),()=>radar(q,Math.PI)]){
        seen.length=0
        draw()
        assert.deepEqual(seen,elapsed<9?[[q.x,q.z]]:[])
      }
    }
  }
})
