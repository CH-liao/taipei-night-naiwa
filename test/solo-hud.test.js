import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {headingFrame,headingUp,nextTurn,turnBanner} from '../public/copilot.js'
import {navigate,setDestination} from '../public/navigation.js'
import {loadFraction,reloadDial} from '../public/load-ring.js'
import {weapons,isGun} from '../public/arsenal.js'
import {clipPosition} from '../public/stance.js'
import {stepSeconds as dt,wireNumber} from '../public/sync.js'

const {PI,sin,cos}=Math
const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,a+' differs from '+b)
const origin={x:18,y:0,z:-25}

test('heading-up keeps forward up, right right and the player centred through both yaw seams',()=>{
  for(const yaw of [0,PI/2,PI,-PI/2,PI/4,2*PI+.02,-2*PI-.02]){
    for(const [ahead,right] of [[0,0],[13,0],[0,17],[-35,-22],[2600,2000]]){
      const point={x:origin.x+ahead*sin(yaw)-right*cos(yaw),z:origin.z+ahead*cos(yaw)+right*sin(yaw)}
      const p=headingUp(point,origin,yaw)
      near(p.x,right);near(p.y,-ahead)
    }
  }
  for(const seam of [PI,2*PI])for(const direction of [-1,1]){
    const a=direction*(seam-.06),b=direction*(-seam+.06)
    const first=headingFrame(a,b,1/60)
    assert.ok((first-a)*direction>0&&Math.abs(first-a)<.12)
    near(headingFrame(first,b,1/60),headingFrame(a,b,1/30))
    near(headingFrame(a,b,0),a)
    near(headingFrame(a,b,6),headingFrame(a,b,.2))
  }
})

test('next turn ignores a short entrance, accounts for slopes, and distinguishes right, left, reverse and arrival',()=>{
  const bend={x:18,y:5,z:-13}
  for(const [side,arrow,name] of [[-1,'↱','右轉'],[1,'↰','左轉']]){
    const nav={path:[origin,{x:19,y:0,z:-25},bend,{...bend,x:bend.x+side*31}],distance:44}
    const turn=nextTurn(nav,origin,0)
    assert.deepEqual(turn,{arrow,name,distance:13,point:bend})
    assert.equal(turnBanner(nav,turn),arrow+' '+name+' 13 m  ·  餘 44 m')
  }
  const nav={path:[origin,{...origin,z:-45}],distance:20}
  assert.equal(turnBanner(nav,nextTurn(nav,origin,0)),'↶ 迴轉 現在  ·  餘 20 m')
  assert.equal(turnBanner(nav,nextTurn(nav,origin,PI-.01)),'↑ 直行 20 m')
  assert.equal(nextTurn(nav,{...origin,z:-44},PI).name,'抵達')
  assert.equal(nextTurn({...nav,unreachable:true},origin,0),null)
  assert.equal(turnBanner({unreachable:true},null),'查無可通行路線')
  assert.equal(nextTurn(null,origin,0),null)
  assert.equal(turnBanner(null,null),'')
})

test('copilot follows actual road, water and flight navigation, including new destinations and clearing',()=>{
  const room={tick:0},state={craft:new Map()},me={x:0,y:0,z:0}
  setDestination(room,{x:48,y:0,z:48})
  navigate(room,me,state)
  const nav=room.nav
  assert.equal(nav.mode,'land')
  assert.equal(nav.distance,96)
  const first=nav.next
  const turn=nextTurn(nav,me,Math.atan2(first.x,first.z))
  assert.equal(turn.distance,48)
  assert.equal(turn.name,first.x?'右轉':'左轉')
  Object.assign(me,room.pin);room.tick+=15
  navigate(room,me,state)
  assert.equal(nextTurn(room.nav,me,0).name,'抵達')
  Object.assign(me,{x:-156,y:0,z:925,vehicle:'c1'})
  state.craft.set('c1',{kind:'boat'})
  setDestination(room,{x:-239,z:1068})
  navigate(room,me,state)
  assert.equal(room.nav.mode,'boat')
  assert.deepEqual(room.nav.path.at(-1),{x:-199,z:1068})
  assert.equal(nextTurn(room.nav,me,0).distance,143)
  state.craft.set('c1',{kind:'heli'})
  setDestination(room,{x:-156,z:965,y:30})
  navigate(room,me,state)
  assert.equal(room.nav.mode,'air')
  assert.equal(turnBanner(room.nav,nextTurn(room.nav,me,0)),'↑ 直行 50 m')
  setDestination(room,null)
  navigate(room,me,state)
  assert.equal(room.nav,null)
})

// Observe the real minimap's coordinate transforms without a window, image or GPU.
test('minimap uses camera on foot and predicted vehicle in a seat, with north inside even a narrow viewport',async t=>{
  const prior=globalThis.Path2D
  globalThis.Path2D=class {rect(){}}
  t.after(()=>{if(prior)globalThis.Path2D=prior;else delete globalThis.Path2D})
  const {drawMap}=await import('../public/atlas.js')
  const empty=new Map(),state={vehicles:empty,craft:empty,items:empty,npcs:empty,players:empty,shops:empty}
  const emptyFn=()=>{},moves=[],rotations=[]
  const ctx={save:emptyFn,restore:emptyFn,fillRect:emptyFn,scale:emptyFn,beginPath:emptyFn,arc:emptyFn,fill:emptyFn,
    closePath:emptyFn,stroke:emptyFn,fillText:emptyFn,moveTo:emptyFn,lineTo:emptyFn,
    translate:(x,z)=>moves.push([x,z]),rotate:a=>rotations.push(a)}
  for(const [width,height] of [[172,252],[320,180]])for(const yaw of [0,PI/2,-PI/2,PI,PI*.75]){
    const canvas={width,height,getContext:()=>ctx},me={...origin,yaw:.42}
    drawMap(canvas,state,me,false,{tick:0},{pos:origin,yaw})
    near(canvas.bearing,yaw)
    const car={id:'v1',x:-999,z:992,yaw:yaw+.5,speed:67}
    me.vehicle=car.id
    rotations.length=0;moves.length=0
    drawMap(canvas,state,me,false,{tick:0},{pos:origin,yaw,predictedCar:car})
    near(canvas.bearing,car.yaw)
    near(rotations[0]-canvas.bearing,-PI)
    near(rotations[0]+rotations.at(-1),-PI)
    assert.deepEqual(moves[1],[-car.x,-car.z])
    const [x,y]=moves.at(-1)
    assert.ok(x>=19.999&&x<=width-19.999&&y>=19.999&&y<=height-19.999)
    const north=headingUp({x:car.x,z:car.z-1},car,car.yaw)
    near((x-width/2)*north.y,(y-height*.64)*north.x)
    assert.ok((x-width/2)*north.x+(y-height*.64)*north.y>0)
    const missile={id:'link',x:-800,z:794,yaw:yaw-.3,fuse:59.1}
    me.id='pilot'
    const ship={...car,kind:'frigate',linkPilot:me.id,linkRocket:missile.id}
    state.projectiles=new Map([[missile.id,missile]])
    moves.length=0
    drawMap(canvas,state,me,false,{tick:1},{predictedCar:ship})
    near(canvas.bearing,missile.yaw)
    assert.deepEqual(moves[1],[-missile.x,-missile.z])
    state.projectiles.clear()
    drawMap(canvas,state,me,false,{tick:2},{predictedCar:ship})
    near(canvas.bearing,ship.yaw)
  }
})

function dial(){
  let angle
  const el={hidden:true,style:{setProperty(key,text){
    assert.equal(key,'--loaded');assert.match(text,/^\d+\.\d\ddeg$/)
    angle=parseFloat(text)
  }}}
  const draw=reloadDial(el)
  return (me,view,t)=>{
    draw(me,view,t)
    if(el.hidden)return null
    assert.ok(angle>=0&&angle<=360)
    assert.ok(Math.abs(Number(el.ariaValueNow)-angle/3.6)<=1.002)
    return angle/360
  }
}

function stage(k,ammo,reserve){
  const world=new World(),p=world.add('solo','測試')
  world.vehicles=[];world.craft=[];world.npcs=[];world.items=[];world.shops=[];world.actors=[p]
  Object.assign(p,{x:0,y:0,z:139,protect:0})
  world.act(p.id,'equip',k)
  const mag=Object.assign(p.inventory[k],{ammo,reserve})
  const step=(fire=false)=>{
    world.input(p.id,{fire,yaw:PI/2,pitch:.45})
    world.step(dt)
  }
  const frame=()=>JSON.parse(JSON.stringify(world.snapshot().players[0],wireNumber))
  return {p,world,mag,step,frame}
}

const guns=[2,3,4,5,6,11,12,13,14,15,16,17,18,19,20,21]
test('all 16 firearms advance one dial for a manual partial batch or automatic empty reload at 30 and 15 Hz',()=>{
  assert.deepEqual([...weapons.keys()].filter(isGun),guns)
  for(const k of guns)for(const auto of [false,true])for(const stride of [1,2]){
    const {clip,reload}=weapons[k],individual=k===4||k===21
    const ammo=auto?0:Math.floor(clip/2),reserve=auto?clip+2:2,count=Math.min(clip-ammo,reserve)
    const span=individual?reload*count/clip:reload
    const {p,world,mag,step,frame}=stage(k,ammo,reserve)
    if(auto)step(true)
    else world.act(p.id,'reload')
    const draw=dial()
    let last=0,lastPhase=0,loops=0
    for(let tick=0;tick<120;tick+=stride){
      const me=frame(),view={received:tick*dt*1000},time=tick*dt
      near(me.reloadSpan,span,.00051)
      const progress=draw(me,view,time)
      if(!me.reload){
        assert.equal(progress,null)
        assert.equal(tick,Math.ceil(span/dt/stride-1e-8)*stride)
        break
      }
      assert.ok(progress!==null&&progress>=last)
      near(progress,time/span,.004)
      const phase=clipPosition(k,me.reload).time
      if(phase<lastPhase)loops++
      if(!individual)near(progress,phase,.002)
      lastPhase=phase;last=progress
      for(let j=0;j<stride;j++)step()
    }
    assert.equal(loops,individual?count-1:0,'hand phases for '+weapons[k].name)
    assert.equal(p.reload,0)
    assert.deepEqual(mag,{ammo:ammo+count,reserve:reserve-count})
  }
})

test('a fresh shot between rounds interrupts the ring, and a new reload starts at zero',()=>{
  for(const k of [4,21]){
    const {world,p,mag,step,frame}=stage(k,2,3)
    const draw=dial()
    world.act(p.id,'reload')
    for(let i=0;i<30&&mag.ammo<3&&p.reload;i++)step()
    assert.equal(mag.ammo,3)
    assert.ok(draw(frame(),{},0)>.3)
    step(true)
    assert.equal(draw(frame(),{},0),null)
    assert.deepEqual(mag,{ammo:2,reserve:2})
    world.act(p.id,'reload')
    assert.equal(draw(frame(),{},0),0)
    step()
    world.act(p.id,'equip',2)
    assert.equal(draw(frame(),{},0),null)
  }
})

test('a fired rocket reloads automatically, then resets the dial on a new cycle without an idle packet',()=>{
  const {mag,step,frame}=stage(20,1,2),draw=dial()
  step(true)
  assert.equal(draw(frame(),{},0),0)
  for(let i=0;i<63;i++)step(true)
  assert.ok(draw(frame(),{},0)>.97)
  step(true)
  assert.deepEqual(mag,{ammo:0,reserve:1})
  assert.equal(draw(frame(),{},0),0)
})

test('pending cue, acknowledgement, interpolation cap and interruptions never leave a stale ring',()=>{
  const k=4,me={weapon:k,hp:100,ack:2,inventory:{4:{ammo:4,reserve:7}}}
  const span=weapons[k].reload*2/6,view={reloadCue:{weapon:k,start:5,seq:3}}
  const draw=dial()
  near(draw(me,view,5.14),.14/span,.00002)
  assert.equal(loadFraction(me,view,4.9),null)
  assert.equal(loadFraction(me,view,5.43),null)
  assert.equal(loadFraction({...me,ack:3},view,5.16),null)
  assert.equal(loadFraction({...me,weapon:2},view,5.16),null)
  assert.equal(loadFraction({...me,inventory:{4:{ammo:6,reserve:9}}},view,5.16),null)
  assert.equal(loadFraction({...me,inventory:{4:{ammo:1,reserve:0}}},view,5.16),null)
  Object.assign(me,{reload:span-.08,reloadSpan:span,ack:3})
  view.received=5160
  near(draw(me,view,5.16),.14/span,.00002)
  near(draw(me,view,5.3),.19/span,.00002)
  near(loadFraction(me,view,6.3),.19/span)
  near(loadFraction(me,view,5),.08/span)
  assert.equal(loadFraction({...me,reload:.03},view,5.3),1)
  for(const stop of [{reload:0},{hp:0},{vehicle:'v1'},{swimming:true},{weapon:0},{weapon:8},{weapon:23}]){
    assert.ok(draw(me,view,5.25)>0)
    assert.equal(draw({...me,...stop},view,5.25),null)
  }
})
