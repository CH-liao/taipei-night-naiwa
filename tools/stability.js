// Loopback only. Both revisions receive identical 15 Hz snapshots and 30 Hz
// simulation steps. Wall-clock frame times come from requestAnimationFrame.
import {Vector2,Vector3} from 'three'
import {createView} from '../public/view.js'
import {prediction} from '../public/motion.js'
import {groups,stepSeconds,ticksPerPacket} from '../public/sync.js'
import {eyeHeight,traceActor,traceWall} from '../public/rules.js'

if(location.hostname!=='127.0.0.1'||!/^\/still-(before|after)$/.test(location.pathname))throw Error('Run with node tools/walk.js --still')
const build=location.pathname.endsWith('before')?'254987bf':'工作樹'
document.querySelector('#menu').hidden=true
const canvas=document.querySelector('#world'),out=document.createElement('pre')
out.style.cssText='position:fixed;inset:2% auto auto 2%;max-width:96%;max-height:96%;overflow:auto;background:#0b1129e8;color:white;padding:12px;font:13px/1.6 monospace;user-select:text'
document.body.append(out)
function fail(error){
  out.textContent=build+' 驗收失敗　'+error.message
  out.dataset.status='error'
  console.error(error)
}
function check(ok,message){if(!ok)throw Error(message)}

// Omit warm-up and equipment changes. Each measured segment still compares its
// first rendered frame to the previous one, including the exact toggle frame.
// Let the lens settle before measuring a crossing at fixed zoom.
const stages=[
  ['warm',20],['cross',30,'持槍橫入'],['clear',30,'持槍離開'],
  ['aim',40,'開始瞄準'],['aimCross',40,'瞄準橫越'],['release',24,'放開瞄準'],
  ['rifle',16],['scope',40,'精準瞄準'],['scopeCross',40,'精準橫越'],['unscope',24,'精準放開'],
  ['pistol',16],['traffic',66,'車流通過'],
  ['unarmed',40],['near',54,'徒手接近'],['far',56,'徒手離去'],['armed',40],
  ['crouch',24,'蹲下'],['stand',24,'起身'],['jump',12,'起跳'],['land',44,'落地'],['rest',20,'靜止']
].map(([key,length,label])=>({key,length,label,rows:[]}))
const dt=stepSeconds,yaw=0,pitch=0,deg=180/Math.PI
const me={id:'p1',name:'甲',x:0,y:0,z:0,yaw,pitch,hp:100,stamina:100,speed:0,hit:0,action:'idle',age:0,weapon:2}
const ped={id:'n1',role:'ped',variant:0,x:-1.5,y:0,z:2,yaw:Math.PI/2,hp:100,hit:0,action:'walk',age:0,speed:1.5}
const car={id:'v0',kind:'sedan',hp:280,x:-7,y:0,z:-2.25,yaw:Math.PI/2,speed:10,seats:[null,null],roll:0}
// Compare the reported 55 m reference and an off-axis streetlight from city.js.
// These projections are independent of foreground occlusion and lamp color.
const reference=new Vector3(0,1.48,55)
const landmark=new Vector3(6.86,1.5,24)
const state=Object.fromEntries(groups.map(k=>[k,new Map()]))
state.players.set(me.id,me)
const view={pos:{},yaw,pitch,aim:false,record}
const movement=prediction(view.pos)
let tick=0,index=0,within=0,sample,previous,scene,hidden=false
const crossed=new Set(),cleared=new Set()
let passed=false,nearest=Infinity,apex=0
function snapshot(key,now){
  const bare=['unarmed','near','far'].includes(key)
  const rifle=['rifle','scope','scopeCross','unscope'].includes(key)
  me.weapon=bare?0:rifle?6:2
  me.aim=['aim','aimCross','scope','scopeCross'].includes(key)
  me.crouch=key==='crouch'
  // Same discrete integration as World.playerStep, sampled once per packet.
  const n=key==='jump'?within+1:key==='land'?within+13:0
  me.y=Math.max(0,n*dt*(6.5-19*dt*(n-1)/2))
  me.airborne=me.y>0
  me.vy=me.airborne?6.5-19*n*dt:0
  const action=me.y?'jump':me.crouch?'crouch':me.aim?'aim':'idle'
  me.age=action===me.action?me.age+dt*ticksPerPacket:0
  me.action=action
  Object.assign(view,{received:now,tick,aim:me.aim})
  state.vehicles.clear()
  if(key==='traffic'&&within<=42){
    car.x=-7+car.speed*dt*within
    state.vehicles.set(car.id,car)
    if(Math.abs(car.x)<.4)passed=true
  }
  state.npcs.clear()
  if(key==='warm'||key==='cross'||key==='clear'&&within<24||key.endsWith('Cross')){
    ped.x=key==='warm'?-1.5:key==='cross'?-1.5+1.5*within/28:key==='clear'?1.5*within/22:-1.5+3*within/38
    state.npcs.set(ped.id,ped)
    const o={x:0,y:eyeHeight(me),z:0},d={x:0,y:Math.sin(pitch),z:Math.cos(pitch)}
    const hit=traceActor(o,d,ped).dist<traceWall(o,d)
    const mode=rifle?'scope':me.aim?'aim':'pistol'
    if(hit)crossed.add(mode)
    else if(crossed.has(mode))cleared.add(mode)
  }else if(bare){
    const u=Math.min(1,within/48)
    Object.assign(ped,{x:0,z:key==='unarmed'?4:key==='near'?4-3*u:1+3*u,yaw:key==='far'?0:Math.PI})
    state.npcs.set(ped.id,ped)
    nearest=Math.min(nearest,ped.z)
  }
  ped.age=tick*dt
  movement.receive(me,state,now,tick===0)
}

// walk.js inserts this callback immediately after the actual WebGL draw.
function project(point,camera){
  const ndc=point.clone().project(camera)
  check([...ndc].every(v=>Math.abs(v)<=1),'參考點超出畫面')
  return new Vector2((1+ndc.x)*640,(1-ndc.y)*360)
}
function record(camera,calls){
  check(!sample&&calls>0,'渲染次數異常')
  const dir=camera.getWorldDirection(new Vector3()),pos=camera.getWorldPosition(new Vector3())
  sample={dir,pos,pixel:project(reference,camera),lamp:project(landmark,camera),
    fov:camera.fov,azimuth:Math.atan2(dir.x,dir.z)*deg}
  check([...dir,...pos,sample.fov].every(Number.isFinite),'鏡頭含非有限數值')
}
function frame(ms){
  try{
    const stage=stages[index],now=1000*(1+tick*dt)
    if(!within)out.textContent=build+'　'+(stage.label??'預熱')+'　'+(index+1)+' / '+stages.length
    if(tick%ticksPerPacket===0)snapshot(stage.key,now)
    movement.frame(dt,{x:0,z:0,yaw,pitch,aim:me.aim,crouch:me.crouch},me,state,now)
    apex=Math.max(apex,view.pos.y)
    sample=null
    scene.render(now/1000,dt,state,me,view)
    check(sample&&view.yaw===yaw&&view.pitch===pitch,'未取得鏡頭或輸入角度改變')
    if(stage.label){
      check(previous&&ms>previous.ms,'幀時間異常')
      const angle=2*deg*Math.asin(Math.min(1,sample.dir.distanceTo(previous.dir)/2))
      if(!within)stage.origin=previous
      stage.rows.push({ms:ms-previous.ms,angle,step:sample.pos.distanceTo(previous.pos),
        pixels:sample.pixel.distanceTo(previous.pixel),drift:sample.pixel.distanceTo(stage.origin.pixel),
        lamp:sample.lamp.distanceTo(stage.origin.lamp),
        fov:Math.abs(sample.fov-previous.fov),from:previous.azimuth,to:sample.azimuth})
    }
    previous={...sample,ms}
    tick++
    if(++within===stage.length){index++;within=0}
    if(index<stages.length)requestAnimationFrame(frame)
    else report()
  }catch(e){fail(e)}
}
function report(){
  check(cleared.size===3&&nearest===1,'路人未完成三種穿越或接近')
  check(passed,'車輛未經過玩家背後')
  check(apex>.7&&Math.abs(view.pos.y)<.02,'跳躍或落地未完成')
  check(canvas.width===1280&&canvas.height===720,'繪圖解析度改變')
  const lines=[build+'　1280×720　固定 yaw 0 / pitch 0　模擬 30 Hz　快照 15 Hz　參考點 (0, 1.48, 55)',
    '情境,幀數,實測幀p95ms,55m單幀峰值px,55m距起點峰值px,路燈距起點峰值px,方向單幀峰值°,方位角最小°,方位角最大°,單幀位移峰值m,視野單幀峰值°']
  for(const {label,rows,length} of stages){
    if(!label)continue
    check(rows.length===length,'缺少樣本 '+label)
    const peak=k=>Math.max(...rows.map(r=>r[k]))
    const sorted=rows.map(r=>r.ms).sort((a,b)=>a-b)
    const az=[rows[0].from,...rows.map(r=>r.to)]
    lines.push([label,length,sorted[Math.ceil(.95*length)-1].toFixed(2),peak('pixels').toFixed(4),peak('drift').toFixed(4),peak('lamp').toFixed(4),peak('angle').toFixed(5),
      Math.min(...az).toFixed(5),Math.max(...az).toFixed(5),peak('step').toFixed(5),peak('fov').toFixed(4)].join(','))
  }
  if(hidden)lines.push('分頁曾被隱藏，請在前景重測幀時間')
  out.textContent=lines.join('\n')
  out.dataset.status='complete'
}
document.addEventListener('visibilitychange',()=>{hidden||=document.hidden})
try{
  check(dt===1/30&&ticksPerPacket===2,'快照或模擬頻率不符')
  scene=createView(canvas,{quality:'mid',steady:false,recordSize:[1280,720]})
  requestAnimationFrame(frame)
}catch(e){fail(e)}
