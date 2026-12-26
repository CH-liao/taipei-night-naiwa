import {World} from '../sim.js'
import {createView} from '../public/view.js'
import {groups} from '../public/sync.js'
import {capturePoses} from './poses.js'
import {track,checkSounds} from './mix.js'
import {sound,ambience} from '../public/sfx.js'
import {shotCue,contactPoint,impactCue} from '../public/feedback.js'
import {checkStarter} from './starter.js'
const canvas=document.querySelector('canvas'),text=document.querySelector('output')
const view=createView(canvas,{quality:'mid',steady:true,recordSize:[1280,720]})
const world=new World(),p=world.add('p1','甲')
const peer=world.add('p2','乙')
checkStarter(p)
checkStarter(peer)
const abdomen=-.112
const saved=new Set(),jobs=[]
function write(file,data){
  return fetch('/'+file,{method:'POST',headers:{'x-capture':document.querySelector('script').dataset.key},body:data}).then(r=>{if(!r.ok)throw Error(file)})
}
function photo(key){
  if(saved.has(key))return
  saved.add(key)
  jobs.push(new Promise(r=>canvas.toBlob(r,'image/jpeg',.95)).then(blob=>write(key+'.jpg',blob)))
}
function camera(a,angle=0,r=1.91,h=1.05,at=.84){
  const yaw=a.yaw+angle
  return {from:[a.x+r*Math.sin(yaw),a.y+h,a.z+r*Math.cos(yaw)],at:[a.x,a.y+at,a.z]}
}
const state={}
for(const k of groups) state[k]=new Map()
const byRole=role=>world.npcs.find(n=>n.role===role)
function show(pic){
  view.render(world.time,1/30,state,p,{pos:p,yaw:p.yaw,pitch:p.pitch,photo:pic,audioTime:world.time})
}
function take(key,pic){if(!saved.has(key)){show(pic);photo(key)}}
let movie,parts=[]
if(typeof MediaRecorder!=='undefined'&&canvas.captureStream){
  movie=new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm',videoBitsPerSecond:6000000})
  movie.ondataavailable=e=>parts.push(e.data)
}
async function run(){
  const renderAudio=track(18.5)
  for(let tick=0;tick<555;tick++){
    const time=tick/30
    if(tick===50)world.input(p.id,{yaw:Math.PI,jump:true})
    if(tick===90){
      world.act(p.id,'equip',2)
      world.input(p.id,{yaw:Math.PI,pitch:abdomen})
    }
    if(tick>=155&&tick<=172)world.input(p.id,{yaw:Math.PI,pitch:abdomen,fire:true,aim:true})
    if(tick===173)world.input(p.id,{yaw:Math.PI,pitch:abdomen})
    if(tick===450){
      world.act(p.id,'equip',0)
      world.input(p.id,{x:.34,yaw:Math.PI/2,pitch:0})
      world.input(peer.id,{yaw:-Math.PI/2})
    }
    if(tick===483||tick===495)world.input(p.id,{yaw:Math.PI/2,fire:true})
    if(tick===506)world.input(p.id,{yaw:Math.PI/2})
    if(tick===522)world.input(p.id,{yaw:Math.PI/2,heavy:true})
    if(tick===523)world.input(p.id,{yaw:Math.PI/2})
    world.step(1/30)
    const frame=world.snapshot()
    for(const k of groups)state[k]=new Map(frame[k].map(a=>[a.id,a]))
    for(const e of frame.events){
      if(e.type==='shot'){
        view.effect(e,p)
        const cue=shotCue(e)
        if(cue)sound(cue.sound,1,time)
      }
      if(e.type==='hit'){
        const point=contactPoint(e)
        if(point)view.effect(point,p)
        sound(impactCue(e),1,time)
        if(!e.hp)sound('down',.76,time)
      }
    }
    ambience(null,time,false,0,time)
    const ped=byRole('ped'),clerk=byRole('clerk'),cop=byRole('cop')
    if([155,163,171].includes(tick)){
      const hit=frame.events.find(e=>e.type==='hit'&&e.by===p.id&&e.id===clerk.id)
      const hp=tick===155?65:tick===163?30:0
      if(hit?.part!=='body'||clerk.hp!==hp||hit.hp!==hp)throw Error('Abdominal hit not confirmed at '+tick)
    }
    if(tick===499&&clerk.hp!==100)throw Error('Clerk did not respawn')
    const driver=byRole('driver'),rider=byRole('rider')
    const scene={from:[13.9,2.38,-6.32],at:[16.8,1,-9.2]}
    const wide={from:[5,4.7,-2.7],at:[15,1.5,-10]}
    const front=camera(ped,.15,1.88,1.18,.88)
    const patrol=world.vehicles.find(v=>v.siren&&v.seats[0])
    const fight={from:[17.1,1.3,-5.78],at:[17.41,1,-8.1]}
    const jump={from:[12.55,1.42,-9.65],at:[16,1.49,-8.1]}
    const shot=tick<44?front:tick<88?jump:time<3.75?camera(ped,.36,1.95):time<5.22?null:time<5.8?camera(clerk,.14,1.74,1.4,1.06):time<8?camera(clerk,1.12,2,1.6,.54):
      time<10.5?camera(driver,.51,3.87,1.1,.58):time<12.7?camera(rider,-.52,3,1,.58):time<15?camera(cop,.14,2.64,1.12):time<15.7?wide:fight
    if(tick===22){
      for(const [role,key] of [['clerk','market'],['dealer','dealer'],['cop','cop'],['driver','driver'],['passenger','passenger'],['rider','bike'],['swat','swat']]){
        const a=byRole(role)
        take(key,a.vehicle?camera(a,role==='passenger'?.38:-.38,role==='rider'?2.65:2.95,1.21,.76):camera(a,.12,role==='cop'?2:1.58,1.36,role==='cop'?.83:1.12))
      }
      take('players',scene);take('city',wide)
      take('front',camera(ped,0,1.92));take('side',camera(ped,Math.PI/2,1.96));take('back',camera(ped,Math.PI,2))
    }
    if(tick===154)take('before',null)
    if(tick===158)take('hit',camera(clerk,.16,1.54,1.41,1.07))
    if(tick===187)take('down',camera(clerk,1.2,1.73,1.5,.35))
    if(tick===499)take('revived',camera(clerk,.1,1.72,1.42,1.04))
    if(patrol&&time>6.6)take('chase',camera(patrol,.5,4.9,1.67,1))
    for(const n of world.npcs){
      if(n.role!=='ped'||n.age<.52||n.age>1.4||!['chin','cheeks','point','belly','laugh','walk','flee','scared','wave','tilt'].includes(n.action))continue
      if(Math.hypot(n.x-p.x,n.z-p.z)>32)continue
      take(n.action,camera(n,n.action==='point'?.74:.25,2,n.action==='laugh'?1.83:1.05,.83))
    }
    show(shot)
    if([47,50,54,60,67,70,73,78,85].includes(tick))photo('jump-'+tick)
    if([486,497,509,527].includes(tick))photo('strike-'+tick)
    if(tick===541&&peer.hp)throw Error('Heavy finish was not confirmed')
    if(tick===0)movie?.start()
    await new Promise(r=>requestAnimationFrame(r))
    const due=tick/30*1000
    if(!tick)run.start=performance.now()
    const pause=due-(performance.now()-run.start)
    if(pause>1)await new Promise(r=>setTimeout(r,pause))
    text.value='台北夜線　'+time.toFixed(1)+' s　·　'+saved.size+' 張　·　店員 '+clerk.hp+' HP'
  }
  if(movie){
    const done=new Promise(r=>movie.onstop=r)
    movie.stop();await done
    jobs.push(write('street.webm',new Blob(parts,{type:'video/webm'})))
  }
  await write('street.pcm',await renderAudio())
  await checkSounds(write)
  const otherWorld=new World()
  otherWorld.add('p1','甲')
  await capturePoses(otherWorld,view,photo)
  // Exercise the real dispatch threshold in its own fixture, leaving the quiet street replay intact.
  const chase=new World(),shooter=chase.add('p1','甲')
  chase.act(shooter.id,'equip',3)
  for(let i=0;i<460;i++){
    chase.input(shooter.id,{aim:true,fire:i<=326,yaw:Math.PI,pitch:i<16?-.09:1.3})
    chase.step(1/30)
  }
  const car=chase.vehicles.find(v=>v.siren&&v.speed>0)
  if(!car)throw Error('No responding patrol')
  const scene=chase.snapshot()
  for(const k of groups)state[k]=new Map(scene[k].map(a=>[a.id,a]))
  view.render(250,2,state,shooter,{pos:shooter,yaw:0,pitch:0,photo:camera(car,.6,5.5,2.13,.92)})
  photo('chase')
  await Promise.all(jobs)
  text.value='完成　'+saved.size+' 張　·　'+(movie?'已錄影':'無錄影')
}
run().catch(e=>{text.value='驗收失敗 '+e;console.error(e)})
