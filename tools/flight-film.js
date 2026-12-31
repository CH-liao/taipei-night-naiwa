// Local rehearsal only. The camera is scripted, the controls run through
// World.input at 30 Hz, and a second player crosses the runway after lock-on.
import {World} from '../sim.js'
import {unpack} from '../public/sync.js'
import {sound,ambience} from '../public/sfx.js'
import {track} from './mix.js'

const scenes=[
  ['heli',63,120,75],
  ['jet',-78,139,90],
  ['boat',-105.1,-7,90],
  ['hoverbike',0,114,120]
]
const fps=30,dt=1/fps,total=scenes.reduce((sum,row)=>sum+row[3],0)
const clamp=t=>Math.max(0,Math.min(1,t))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))

function controls(v,i){
  if(v.kind==='heli')return {jump:i<57,z:i>15?1:0,x:i>43?.18:0}
  if(v.kind==='jet')return {jump:true,z:1}
  if(v.kind==='boat')return {z:1,x:i<41?.095:i<61?.33:0}
  return {jump:i<17,aim:i>=28,fire:i===68,yaw:0,pitch:Math.atan2(-v.y,35)}
}

function camera(v,i,n,bolt,target){
  const u=smooth(i/(n-1))
  function orbit(angle,r,height,lift,ahead=0){
    return {from:[v.x+r*Math.sin(v.yaw+angle),v.y+height,v.z+r*Math.cos(v.yaw+angle)],
      at:[v.x+ahead*Math.sin(v.yaw),v.y+lift,v.z+ahead*Math.cos(v.yaw)]}
  }
  if(v.kind==='heli')return orbit(1.13+1.41*u,8.25,3.61+.93*u,1.26,.52)
  if(v.kind==='jet')return orbit(-1.05-1.45*u,10.62,3.21+.68*u,1.08,1.02)
  if(v.kind==='boat')return orbit(-.94-1.13*u,7.1,2.32+.61*u,.756,.28)
  if(i<71){
    const s=smooth(i/32)
    const view=orbit(1.41+1.17*s,3.61+.55*s,1.4+.61*s,.71-.25*s,1.65*s)
    view.at[0]+=.89*s
    return view
  }
  if(bolt){
    return {from:[bolt.x-2.16,bolt.y+1.29,bolt.z-4.15],at:[bolt.x+.25,bolt.y-.235,bolt.z+1.18]}
  }
  return {from:[target.x-3.25,target.y+1.91,target.z-4.58],
    at:[target.x,target.y+.68,target.z]}
}

export function* flightFrames(){
  let frame=0
  for(const [kind,x,z,n] of scenes){
    const world=new World(()=>0),player=world.add('p1','試飛')
    const v=world.craft.find(a=>a.kind===kind)
    Object.assign(player,{x,z})
    world.act(player.id,'enter')
    if(player.vehicle!==v.id)throw Error(kind+' boarding failed')
    const target=kind==='hoverbike'?world.add('p2','跑道目標'):null
    if(target)Object.assign(target,{x:0,z:151,protect:0})
    const events=[]
    for(let i=0;i<n;i++){
      const input=controls(v,i)
      if(target)world.input(target.id,{x:i>=67?1:0,sprint:true})
      world.input(player.id,input)
      world.step(dt)
      if(!v.hp||player.vehicle!==v.id)throw Error(kind+' lost driver')
      const snap=world.snapshot()
      const state=unpack({...snap,full:true},{})
      const bolt=snap.projectiles.find(p=>p.kind==='bolt'&&p.by===player.id)
      const relevant=snap.events.filter(e=>e.by===player.id||e.id===v.id)
      events.push(...relevant)
      yield {i,n,frame:++frame,t:(frame-1)*dt,player,v,target,input,state,bolt,
        events:relevant,photo:camera(v,i,n,bolt,target)}
    }
    if(kind==='boat'?v.speed<14||v.x>-115:v.grounded||v.y<5)throw Error(kind+' movement failed')
    if(target){
      for(const type of ['locked','launch','burst']){
        if(events.filter(e=>e.type===type&&e.target===target.id).length!==1)throw Error('Missing '+type)
      }
      if(target.hp!==0||!events.some(e=>e.type==='hit'&&e.id===target.id))throw Error('Missing impact')
    }
  }
}

// A WebGL canvas does not include the DOM reticle. Recreate its two strokes
// from the game's projected position and progress, only while it is visible.
function withReticle(canvas,overlay,lock){
  if(lock.hidden)return canvas
  const ctx=overlay.getContext('2d')
  ctx.drawImage(canvas,0,0)
  const x=canvas.width*parseFloat(lock.style.left)/100,y=canvas.height*parseFloat(lock.style.top)/100
  const end=parseFloat(lock.style.getPropertyValue('--lock'))*Math.PI/180
  const fixed=lock.classList.contains('fixed')
  ctx.save()
  ctx.lineWidth=4
  ctx.strokeStyle='#ffffff40'
  ctx.beginPath()
  ctx.arc(x,y,30,0,Math.PI*2)
  ctx.stroke()
  ctx.strokeStyle=fixed?'#ff5a42':'#ffda54'
  if(fixed){ctx.shadowColor='#ff5544';ctx.shadowBlur=5}
  ctx.beginPath()
  ctx.arc(x,y,30,-Math.PI/2,end-Math.PI/2)
  ctx.stroke()
  ctx.restore()
  return overlay
}

export async function flightScenes(view,canvas,save,next,text){
  const audio=track(total*dt)
  const data=['frame,scene,tick,time,x,y,z,speed,rpm,pitch,bank,grounded,lockTarget,lock,bolt,boltX,boltY,boltZ,targetHP,events,damage']
  const lock=document.querySelector('#lockOn'),overlay=document.createElement('canvas')
  let complete=0,shown=false
  for(const f of flightFrames()){
    const {i,n,frame,t,player,v,target,input,state,bolt,events,photo}=f
    text.value=v.kind+' '+(i+1)+' / '+n
    await next()
    ambience(v,t,false,0,t)
    for(const e of events){
      if(e.type==='locked'||e.type==='lost')sound(e.type,1,t)
      if(e.type==='launch'||e.type==='burst'){
        if(e.type==='burst')view.effect({...e,type:'boom'},player)
        const d=Math.hypot(player.x-e.x,player.y-e.y,player.z-e.z)
        sound(e.type==='burst'?'boom':'launch',clamp(1-d/70),t)
      }
    }
    view.render(t,dt,state,player,{pos:player,yaw:input.yaw??v.yaw,pitch:input.pitch??0,
      aim:!!input.aim,photo,audioTime:t})
    if(overlay.width!==canvas.width||overlay.height!==canvas.height){
      overlay.width=canvas.width
      overlay.height=canvas.height
    }
    if(!lock.hidden&&lock.classList.contains('fixed'))shown=true
    const source=withReticle(canvas,overlay,lock)
    const image=await new Promise(resolve=>source.toBlob(resolve,'image/jpeg',.95))
    if(!image)throw Error('Image encoding failed at '+frame)
    await save('f'+String(frame).padStart(3,'0')+'.jpg',image)
    const hit=events.find(e=>e.type==='hit'&&e.id===target?.id)
    data.push([frame,v.kind,i,t,v.x,v.y,v.z,v.speed,v.rpm,v.pitch,v.bank,v.grounded,v.target,v.lock,
      bolt?.id,bolt?.x,bolt?.y,bolt?.z,target?.hp,events.map(e=>e.type).join('|'),hit?.damage].join(','))
    complete++
    if(i===n-1)view.render(frame*dt,dt,{},null,{})
  }
  if(complete!==total||!shown)throw Error('Incomplete capture or missing lock indicator')
  await save('flight.pcm',await audio())
  await save('flight.csv',data.join('\n'))
  text.value='完成起飛、航行與飛行機車鎖定命中，共 '+complete+' 幀'
}
