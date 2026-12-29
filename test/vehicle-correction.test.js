import test from 'node:test'
import assert from 'node:assert/strict'
import {railTrial} from '../tools/rail-replay.js'
import {drivingStage} from '../tools/motion-replay.js'
import {driverPrediction,displayDrive} from '../public/driver-prediction.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {vehicleStats,craftStats,seatPose} from '../public/rules.js'
import {cameraAnchor} from '../public/camera.js'
import {water,poles} from '../public/map.js'
import {wireNumber,sendAt} from '../public/sync.js'

for(const syncHz of [15,20,30])test(syncHz+' Hz · scrape the flyover rail without freezing, swapping or pulling back',()=>{
  for(const hz of [30,60,120])for(const loss of [false,true]){
    const r=railTrial({syncHz,hz,loss,delay:loss?.1:0})
    const report=JSON.stringify(r)
    assert.ok(r.damage>0&&(!loss||r.skipped>=2),report)
    assert.ok(r.peakGap<(loss?1.4:.4)&&r.peakStep<14/hz,report)
    assert.ok(r.worstReverse<.02&&r.swaps===0&&r.contacts===0&&r.final<.001,report)
  }
})

test('a large correction on an uninterrupted straight never consumes a whole car length in one frame',()=>{
  const {v,p}=drivingStage(),predict=driverPrediction(),start=v.x
  predict.receive(p,0,0,true,[v])
  const displayed=predict.frame(0,{},p,0)
  v.x+=8.1
  let prior=start
  for(let i=1;i<=150;i++){
    if(i%2)predict.receive(p,i*1000/60,i,false,[v])
    const cur=predict.frame(1/60,{},p,i*1000/60)
    assert.equal(cur,displayed)
    assert.ok(cur.x>=prior&&cur.x-prior<=.10001)
    prior=cur.x
  }
  assert.ok(v.x-prior<.001)
  const frozen=predict.frame(.03,{z:1},p,2900)
  assert.equal(frozen.x,prior)
  v.x+=10
  predict.receive(p,3000,90,false,[v])
  assert.equal(predict.frame(0,{},p,3000).x,v.x)
})

test('a predicted impact imparts no impulse, damage or seat changes to authoritative traffic',()=>{
  const {p,v,other}=drivingStage('car')
  v.x=other.x-(vehicleStats.sedan.d+.3)
  v.speed=10
  const predict=driverPrediction(),bodies=[v,other]
  const before=JSON.stringify(bodies)
  predict.receive(p,0,0,true,bodies)
  for(let i=1;i<14;i++)predict.frame(1/60,{z:1},p,i*1000/60)
  assert.equal(JSON.stringify(bodies),before)
})

for(const kind of Object.keys(craftStats))test(kind+' · local controls, rounded snapshots, camera, link loss and handoff',()=>{
  for(const hz of [30,60,120]){
    const boat=kind==='boat'
    const v=parkedCraft({kind,x:boat?water[0].x:320,y:boat?water[0].y:180,z:boat?100:-700,yaw:0},1)
    v.grounded=boat
    // A jet at cruise altitude needs airspeed for positive lift.
    if(kind==='jet')v.speed=22
    v.seats[0]='p'
    const predict=driverPrediction(),me={id:'p',hp:100,seat:0,vehicle:v.id,ack:0}
    const snapshot=()=>JSON.parse(JSON.stringify(v,wireNumber))
    let body=snapshot(),tick=0,prev={...body},shown,peak=0,drift=0
    const pending=[]
    predict.receive(me,0,0,true,[body])
    const control=t=>({z:1,sprint:true,x:t<.7?-.35:t<1?.3:0,jump:!boat&&t<.7})
    for(let i=1;i<=hz*3;i++){
      const t=i/hz
      while((tick+1)/30<=t+1e-7){
        const input=control(tick/30)
        predict.send({...input,seq:tick+1},tick*1000/30)
        navigate(v,input,1/30,[v],()=>assert.fail('unexpected impact'),()=>true)
        tick++
        if(sendAt(tick,20)&&(tick<32||tick>34))pending.push({tick,body:snapshot()})
      }
      while(pending[0]?.tick/30+.1<=t+1e-7){
        const msg=pending.shift()
        me.ack=msg.tick
        body=msg.body
        predict.receive(me,(me.ack/30+.1)*1000,me.ack,false,[body])
      }
      const untouched=JSON.stringify(body)
      shown=predict.frame(1/hz,control((i-1)/hz),me,t*1000)
      if(i===1)assert.ok(shown.speed>0&&shown.steer>0&&(!boat?shown.vy>0:true))
      const visual=new Map([[v.id,{...body}]])
      displayDrive(visual,shown)
      assert.equal(JSON.stringify(body),untouched)
      assert.deepEqual(cameraAnchor(new Map(),me,{},visual),seatPose(shown,0))
      const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
      peak=Math.max(peak,dist(shown,prev)*hz)
      // Compare at the same instant. At 120 Hz the most recent 30 Hz
      // state can be 25 ms (1.38 m at top speed) behind the render time.
      const exact={...v,_:{...v._}}
      if(t-tick/30>1e-8)navigate(exact,control(tick/30),t-tick/30,[],()=>assert.fail(),()=>true)
      drift=Math.max(drift,dist(exact,shown))
      prev={...shown}
    }
    assert.ok(peak<craftStats[kind].speed+4&&drift<1,JSON.stringify({kind,hz,peak,drift}))
    const idle=structuredClone(shown)
    assert.deepEqual(predict.frame(.04,control(3),me,3400),idle)
    for(const change of [{returning:true},{hp:0},{seats:['other']}]){
      predict.receive(me,3500,tick,false,[{...body,...change}])
      assert.equal(predict.frame(.04,control(3),me,3510),null)
    }
  }
})

test('a low pilot respects the full height of a lamp until its fall is confirmed',()=>{
  const lamp=poles.find(p=>p.kind==='lamp'&&p.x===6.86&&p.z===-24)
  assert.ok(lamp)
  for(const [y,fallen] of [[4,false],[6,false],[4,true]]){
    const v=parkedCraft({kind:'hoverbike',x:6.86,y,z:-26,yaw:0},1)
    v.seats[0]='p'
    v.grounded=false;v.speed=3
    const me={id:'p',seat:0,hp:100,vehicle:v.id}
    const pilot=driverPrediction(),changes=new Map(fallen?[[lamp.id,{}]]:[])
    pilot.receive(me,0,0,true,[v],changes)
    let body
    for(let i=1;i<16;i++)body=pilot.frame(1/60,{z:1},me,i*1000/60)
    assert.equal(body.z>-25.56,fallen||y>=5.6)
    assert.equal(changes.size,Number(fallen))
    assert.equal(v.z,-26)
  }
})

// 30 Hz room and a constant cruise. Alternate between early and late
// packets, including two deliveries between successive animation frames.
// Flight distance per frame should follow the local clock within a few mm.
function cruise(hz,syncHz){
  const v=parkedCraft({kind:'jet',x:500,y:139,z:-852,yaw:-Math.PI/2},1)
  Object.assign(v,{grounded:false,speed:craftStats.jet.speed,gear:0,seats:['pilot']})
  const me={id:'pilot',hp:100,vehicle:v.id,seat:0,ack:0}
  const predict=driverPrediction(),input={z:1,sprint:true}
  predict.receive(me,0,0,true,[v])
  let prior=v.x,dx,seq=0,tick=0,arrivals=0,maxGap=0
  const errors=[]
  const arrival=t=>t*1000/30+8+7*Math.sin(t*.49)+(t%29===0?19:0)
  for(let f=1;f<=hz*15;f++){
    const time=f*1000/hz
    // The timer and the render callback are not phase locked.
    while(seq*33+12<=time+4){
      const at=seq*33+12
      predict.send({...input,seq:++seq},at)
    }
    while(arrival(tick+1)<=time+4){
      tick++
      if(!sendAt(tick,syncHz))continue
      me.ack=Math.floor((tick*1000/30-12)/33)+1
      const b=JSON.parse(JSON.stringify({...v,x:v.x-v.speed*tick/30},wireNumber))
      predict.receive(me,arrival(tick),tick,false,[b])
      arrivals++
    }
    const current=predict.frame(1/hz,input,me,time)
    const step=prior-current.x
    if(f>hz){
      errors.push(Math.abs(dx-step))
      maxGap=Math.max(maxGap,Math.abs(current.x-(500-v.speed*time/1000)))
    }
    dx=step
    prior=current.x
  }
  errors.sort((a,b)=>a-b)
  return {hz,syncHz,arrivals,maxGap,p95:errors[Math.ceil(errors.length*.95)-1],peak:errors.at(-1)}
}

test('steady jet cruise does not copy packet and render timer jitter into the chase camera',t=>{
  for(const hz of [30,60,120])for(const syncHz of [15,20,30]){
    const r=cruise(hz,syncHz)
    t.diagnostic(JSON.stringify(r))
    assert.ok(r.arrivals>=syncHz*15-1)
    assert.ok(r.maxGap<.15&&r.p95<.01&&r.peak<.02,JSON.stringify(r))
  }
})

test('30 Hz packets arriving just after every frame timestamp cannot starve reconciliation',()=>{
  const {v,p}=drivingStage(),predict=driverPrediction()
  predict.receive(p,0,0,true,[v])
  v.x+=2
  let last=v.x-2
  for(let i=1;i<=60;i++){
    const time=i*1000/30
    predict.receive(p,time+2,i,false,[v])
    const cur=predict.frame(1/30,{},p,time)
    assert.ok(cur.x>=last&&cur.x-last<=.201)
    last=cur.x
  }
  assert.ok(v.x-last<.001)
})
