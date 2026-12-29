import {gameNames} from './arcade.js'

const {PI,sin,cos,abs,hypot,min,max}=Math
const clamp=(v,a,b)=>min(b,max(a,v))
const keys='QWEASDZXC',storageKey='nightline-arcade-v1'
const width=960,height=540
const colors=['#ff7955','#2df5d9','#ffc759']
const pearl='#f2fcff',aqua='#6cf6ff',navy='#091727',gold='#ffc759'
const hints=['滑鼠瞄準並點擊射擊　·　頭部 ×2　·　每 5 連擊提升倍率',
  '點擊亮格或按 QWE / ASD / ZXC　·　連擊愈高，燈光愈快',
  '滑鼠或方向鍵移動　·　點擊或空白鍵下抓　·　待爪子穩定再下手']
const labels=['LASER RANGE','REFLEX GRID','GOLDEN CLAW']
const emptyRecord=()=>({best:[0,0,0],coins:0})
let memory=emptyRecord()
const valid=n=>Number.isSafeInteger(n)&&n>=0?n:0
export function arcadeRecord(store){
  try{
    const data=JSON.parse((store??window.localStorage).getItem(storageKey))
    if(data)return {coins:valid(data.coins),best:[0,1,2].map(k=>valid(data.best?.[k]))}
  }catch{}
  return memory
}
// Tokens are cabinet credits only. Never access player identities, receipts,
// or balances in the simulation. A rejected storage write still allows play.
export function settleArcade(round,store){
  if(!round.done||round.result)return round.result
  const prior=arcadeRecord(store),best=prior.best.slice(),k=round.game
  const record=round.score>best[k]
  best[k]=max(round.score,best[k])
  const reward=Math.floor(round.score/100)+(round.golden?100:0)
  memory={best,coins:prior.coins+reward}
  let saved=false
  try{
    ;(store??window.localStorage).setItem(storageKey,JSON.stringify(memory))
    saved=true
  }catch{}
  return round.result={...memory,reward,record,saved}
}

function lightGrid(g){
  const prev=g.tile
  const pick=Math.floor(g.random()*(prev==null?9:8))
  g.tile=pick>=prev?pick+1:pick
  g.interval=max(.29,1.32-.044*g.combo-.007*g.time)
  g.expires=g.time+g.interval
}
const pad=i=>[480+(i%3-1)*133,309+(Math.floor(i/3)-1)*130]
export function newRound(game,random=Math.random){
  if(!Number.isInteger(game)||!gameNames[game])throw new RangeError('Unknown cabinet')
  const g={game,time:0,random,score:0,combo:0,longest:0,golden:false,done:false,bursts:[]}
  if(game===0){
    g.targets=Array.from({length:5},(_,i)=>({id:i,ready:0,phase:random()*6.28}))
    moveTargets(g)
  }else if(game===1)lightGrid(g)
  else{
    const prize=1+Math.floor(random()*3)
    g.claw={mode:'aim',attempts:3,x:390,goal:390,v:0,angle:0,omega:0,length:73,grab:0}
    g.toys=Array.from({length:5},(_,i)=>({x:292+i*132,y:434,vx:0,vy:0,gold:i===prize,tint:['#69e1be','#f1a3a4','#74d3fd'][i%3]}))
  }
  return g
}
function moveTargets(g){
  for(const t of g.targets){
    const lane=t.id%3
    t.x=480+354*sin(g.time*(.79+.084*t.id)+t.phase)
    t.y=174+lane*124+23*cos(2.7*g.time+t.phase)
  }
}
function burst(g,x,y,text,color){
  g.bursts.push({x,y,text,color,time:g.time})
}
function hit(g,x,y,head=false){
  g.combo++
  g.longest=max(g.longest,g.combo)
  const mult=min(5,1+Math.floor(g.combo/5)),points=100*mult*(head?2:1)
  g.score+=points
  burst(g,x,y,(head?'爆頭  ':'')+'+'+points,head?gold:aqua)
}
function miss(g,x,y){
  g.combo=0
  burst(g,x,y,'MISS','#ff8864')
}
export function strike(g,x,y,cell){
  if(g.done)return
  if(g.game===0){
    for(let i=g.targets.length-1;i>=0;i--){
      const t=g.targets[i]
      if(g.time<t.ready)continue
      const head=hypot(t.x-x,t.y-36-y)<=20
      if(!head&&((t.x-x)/36)**2+((t.y+14-y)/31)**2>1)continue
      hit(g,x,y,head)
      t.phase+=1.57
      t.ready=g.time+.52
      return
    }
    miss(g,x,y)
  }else if(g.game===1){
    if(cell==null){
      for(let i=0;i<9;i++){
        const [u,v]=pad(i)
        if(abs(x-u)<60&&abs(y-v)<58){cell=i;break}
      }
      if(cell==null)return
    }
    if(cell===g.tile)hit(g,...pad(cell))
    else miss(g,...pad(cell))
    lightGrid(g)
  }else if(g.claw.mode==='aim'){
    g.claw.mode='down'
    g.claw.attempts--
    g.claw.goal=g.claw.x
  }
}

const carriageY=131
const reach=c=>({x:c.x+sin(c.angle)*c.length,y:carriageY+cos(c.angle)*c.length})
function loosen(g,success){
  const c=g.claw,t=c.held
  if(t){
    t.vx=success?0:c.v*.27
    t.vy=0
    t.fall=success?'chute':'loose'
    c.held=null
  }
}
// Integrate the pendulum and the carriage in fixed, short substeps. The
// acceleration of the carriage excites the cable; sway persists after braking.
function clawStep(g,h,axis){
  const c=g.claw
  if(c.mode==='aim'&&axis)c.goal=clamp(c.goal+axis*h*365,215,875)
  const speed=c.mode==='carry'?204:384
  const prev=c.v
  c.v+=clamp(clamp((c.goal-c.x)*8,-speed,speed)-c.v,-h*1190,h*1190)
  c.x+=c.v*h
  c.omega+=(-970*sin(c.angle)*h-(c.v-prev)*cos(c.angle))/c.length
  c.omega*=Math.exp(-2.88*h)
  c.angle=clamp(c.angle+c.omega*h,-.61,.61)
  const tip=reach(c)
  if(c.held){
    const t=c.held
    t.x=tip.x+c.offset*.5
    t.y=tip.y+39
    const strain=abs(c.offset)+abs(c.angle)*39+abs(c.omega)*5
    if(strain>32&&c.mode!=='release')loosen(g,false)
  }
  if(c.mode==='down'){
    c.length=min(263,c.length+261*h)
    if(c.length===263)c.mode='close'
  }else if(c.mode==='close'){
    c.grab=min(1,c.grab+4*h)
    if(c.grab===1){
      c.held=g.toys.find(t=>!t.won&&!t.fall&&abs(t.x-tip.x)<36&&abs(tip.y+39-t.y)<22)
      c.offset=c.held?c.held.x-tip.x:0
      c.mode='up'
    }
  }else if(c.mode==='up'){
    c.length=max(73,c.length-232*h)
    if(c.length===73){
      c.mode='carry'
      c.goal=122
    }
  }else if(c.mode==='carry'&&abs(c.x-122)<1&&abs(c.v)<12){
    c.mode='release'
  }else if(c.mode==='release'){
    c.grab=max(0,c.grab-h*4)
    if(c.grab===0){
      loosen(g,true)
      c.mode='return'
      c.goal=390
      c.next=g.time+.82
    }
  }else if(c.mode==='return'&&g.time>=c.next){
    if(!c.attempts)g.done=true
    else c.mode='aim'
  }
  for(const t of g.toys)if(t.fall){
    t.vy+=h*1120
    t.x+=t.vx*h
    t.y+=t.vy*h
    if(t.y<434)continue
    if(t.fall==='chute'){
      t.won=true
      g.score+=t.gold?5000:750
      g.golden||=t.gold
      burst(g,180,420,t.gold?'黃金奶蛙！ +5000':'入袋！ +750',gold)
    }else{
      t.x=clamp(t.x,249,858)
      t.y=434
      burst(g,t.x,t.y-60,'滑脫','#ff8864')
    }
    t.fall=null
  }
}
export function advanceRound(g,dt,axis=0){
  if(g.done||!(dt>0))return
  if(g.game!==2){
    g.time=min(30,g.time+dt)
    if(g.time>=30){g.done=true;return}
    if(g.game===0)moveTargets(g)
    else if(g.time>=g.expires){
      miss(g,...pad(g.tile))
      lightGrid(g)
    }
  }else while(dt>0&&!g.done){
    const h=min(dt,1/120)
    g.time+=h
    clawStep(g,h,axis)
    dt-=h
  }
  while(g.bursts.length&&g.time-g.bursts[0].time>.64)g.bursts.shift()
}

// One canvas, one animation loop, no additional WebGL programs or textures.
function screen(c){
  function text(label,x,y,size,color=pearl,align='center',weight=800){
    c.fillStyle=color;c.font=weight+' '+size+'px "Segoe UI","Microsoft JhengHei",sans-serif'
    c.textBaseline='middle';c.textAlign=align;c.fillText(label,x,y)
  }
  function box(x,y,w,h,r,color,stroke){
    c.beginPath();c.roundRect(x,y,w,h,r)
    c.fillStyle=color;c.fill()
    if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke()}
  }
  function oval(x,y,rx,ry,color,stroke){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*PI)
    c.fillStyle=color;c.fill()
    if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke()}
  }
  function line(x,y,u,v,color,w=2){
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  function glow(ink,strength,draw){
    c.shadowColor=ink;c.shadowBlur=strength;draw();c.shadowBlur=0
  }
  function frog(x,y,color,rare){
    oval(x,y+4,38,30,color,'#122f47')
    oval(x,y+13,30,19,'#ffefcf')
    for(const k of [-1,1]){
      oval(x+k*23,y-22,14,14,color)
      oval(x+k*23,y-22,9.4,10,pearl)
      oval(x+k*23,y-21,5.2,6.8,'#172836')
      oval(x+k*22,y-24,1.8,1.8,pearl)
      oval(x+k*22,y-2,6,3,'#ef8975')
      oval(x+k*26,y+26,12,6.4,color)
    }
    c.strokeStyle='#613725';c.lineWidth=2;c.beginPath();c.arc(x,y-6,11,.2*PI,.8*PI);c.stroke()
    if(rare){
      c.beginPath();c.moveTo(x-13,y-25);c.lineTo(x-16,y-43);c.lineTo(x-5,y-37)
      c.lineTo(x,y-50);c.lineTo(x+5,y-37);c.lineTo(x+16,y-43);c.lineTo(x+13,y-25)
      c.closePath();c.fillStyle='#ffdf60';c.fill();c.strokeStyle=pearl;c.stroke()
      oval(x,y-33,3,3,'#f6694b')
    }
  }
  function range(g){
    for(let j=0;j<28;j++){
      const h=65+((j*193)%79)
      box(j*36-20,365-h,32,h,1,'#172e46')
      for(let k=0;k<6;k++)line(j*36-16,370-h+k*10,j*36-9,370-h+k*10,(j+k)%3?'#24496b':'#887753')
    }
    for(let i=-9;i<=9;i++)line(480+i*42,365,480+i*97,540,'#184962')
    for(const y of [366,380,401,434,477,532])line(0,y,960,y,'#21465c')
    for(let i=0;i<3;i++)line(0,232+124*i,960,232+124*i,'#2c6176')
    for(const t of g.targets){
      if(g.time<t.ready)continue
      const x=t.x,y=t.y
      const color=[aqua,'#7be9c3','#9db6ff'][t.id%3]
      oval(x,y+58,42,6,color+'5b')
      glow(color,7,()=>{
        oval(x,y+14,36,31,'#0a3046',color)
        oval(x,y+14,24,21,'#0f4456',color)
        oval(x,y+14,10,10,color)
        oval(x,y-36,20,20,'#492e26',gold)
      })
      line(x-9,y-36,x+9,y-36,gold,3)
      line(x,y-45,x,y-27,gold,3)
    }
  }
  function reflex(g){
    for(let j=0;j<9;j++){
      const [x,y]=pad(j),active=j===g.tile
      const color=active?colors[1]:'#27445b'
      glow(color,active?24:0,()=>box(x-58,y-55,116,110,18,active?color:'#0d2538',active?pearl:color))
      text(keys[j],x,y,43,active?navy:'#7094ad')
      if(active)box(x-42,y+36,max(0,84*(g.expires-g.time)/g.interval),5,2,navy)
    }
    for(const k of [-1,1]){
      const x=480+k*315
      text(k<0?'連擊':'倍率',x,257,19,'#85a1bb')
      text(k<0?g.combo:'×'+min(5,1+Math.floor(g.combo/5)),x,316,62,colors[1])
      for(let j=0;j<5;j++)box(x-64+j*27,370,20,6,2,j<g.combo%5?colors[1]:'#305777')
    }
  }
  function claw(g){
    const a=g.claw,p=reach(a)
    box(55,106,850,392,18,'#11334c','#386682')
    box(68,117,824,21,9,'#091727')
    for(let j=0;j<37;j++)line(78+j*22,119,78+j*22,127,'#467e97')
    for(let j=0;j<21;j++)line(82+j*40,165,82+j*40,456,'#1d4056',1)
    box(60,419,134,72,9,'#14273d',gold)
    text('取物口',127,463,21,gold)
    box(211,466,683,23,6,'#24576b')
    for(const t of g.toys){
      if(t.won)continue
      if(t.gold)glow(gold,18,()=>oval(t.x,t.y,35,34,gold))
      frog(t.x,t.y,t.gold?gold:t.tint,t.gold)
    }
    line(a.x,carriageY,p.x,p.y,pearl,3)
    box(a.x-41,111,82,39,9,'#0a1e33',gold)
    for(let j=-1;j<2;j++)line(a.x+j*15-3,123,a.x+j*15+3,138,gold,4)
    glow(gold,10,()=>oval(p.x,p.y,13,13,gold))
    for(const k of [-1,1]){
      const u=p.x+k*(51-13*a.grab)
      line(p.x,p.y,u,p.y+21,pearl,7)
      line(u,p.y+21,u,p.y+59,pearl,7)
      line(u,p.y+59,u-k*(5+19*a.grab),p.y+67,gold,6)
    }
    if(a.mode==='aim'){
      c.setLineDash([5,8]);line(p.x,p.y+21,p.x,464,'#ffda728a');c.setLineDash([])
    }
    text(a.mode==='aim'?'移動吊爪，等待擺盪減弱':'夾取中',480,518,18,pearl)
  }
  return function render(g,stage,t,best,coins){
    const tone=colors[g.game]
    const bg=c.createLinearGradient(0,0,960,540)
    bg.addColorStop(0,'#102a40');bg.addColorStop(.6,'#0a1629');bg.addColorStop(1,'#102837')
    c.fillStyle=bg;c.fillRect(0,0,960,540)
    if(g.game===0)range(g)
    else if(g.game===1)reflex(g)
    else claw(g)
    for(const m of g.bursts){
      const dt=g.time-m.time
      c.globalAlpha=max(0,1-dt/.64)
      text(m.text,clamp(m.x,110,850),max(104,m.y-28-72*dt),26,m.color)
      for(let j=0;j<12;j++){
        const a=j*PI/6,r=20+121*dt
        line(m.x+r*cos(a),m.y+r*sin(a),m.x+(r+9)*cos(a),m.y+(r+9)*sin(a),m.color,3)
      }
      c.globalAlpha=1
    }
    box(0,0,width,89,0,'#071423')
    line(0,89,width,89,tone)
    text('得分',30,25,17,'#a3b8c6','left')
    text(String(g.score).padStart(6,'0'),30,57,31,pearl,'left')
    text(g.game===2?'剩餘次數':'剩餘秒數',480,26,16,'#a3b8c6')
    text(g.game===2?'× '+g.claw.attempts:(30-g.time).toFixed(1),480,59,33,tone)
    text('最高紀錄',930,25,17,'#a3b8c6','right')
    text(String(max(best,g.score)).padStart(6,'0'),930,57,31,gold,'right')
    if(g.game===0)text(g.combo+' 連擊　×'+min(5,1+Math.floor(g.combo/5)),480,513,22,aqua)
    if(stage==='playing')return
    const end=stage==='done',won=g.result
    box(0,90,960,450,0,'#02101ddb')
    if(end){
      for(let j=0;j<56;j++){
        const x=j*247%960,y=99+(j*73+t*(75+j%11*5))%455
        line(x,y,x+sin(t*6+j)*6,y+10,colors[j%3],4)
      }
    }
    box(123,137,714,337,26,'#07192c','#315068')
    text(end?(g.golden?'限定黃金奶蛙入袋！':won.record?'個人新紀錄':'本局成績'):labels[g.game],480,192,25,tone)
    text(end?g.score.toLocaleString('zh-TW')+' 分':gameNames[g.game],480,253,45,pearl)
    text(end?'代幣 +'+won.reward+'　·　累積 '+won.coins:hints[g.game],480,316,20,'#bed5e6')
    const w=308+3*sin(t*3)
    box(480-w/2,354,w,61,13,tone)
    text(end?'再玩一局　↵':'開始遊戲　↵',480,384,23,navy)
    text(end&&!won.saved?'無法寫入裝置，紀錄僅保留於本次遊戲':'本機代幣 '+(won?.coins??coins)+'　·　Esc 離開',480,445,16,'#91aabb')
  }
}

export function playArcade(game,exit){
  let g=newRound(game),stage='ready',record=arcadeRecord()
  const overlay=document.createElement('section')
  overlay.setAttribute('role','dialog')
  overlay.setAttribute('aria-modal','true')
  overlay.setAttribute('aria-label',gameNames[game])
  overlay.style.cssText='position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(2,9,20,.89);pointer-events:auto;cursor:default;color:#f1f8ff;font:700 16px "Microsoft JhengHei",sans-serif;user-select:none'
  const frame=document.createElement('div')
  frame.style.cssText='width:min(95vw,calc((100dvh - 130px) * 1.77778),1060px);min-width:260px'
  const head=document.createElement('div')
  head.style.cssText='display:flex;align-items:center;justify-content:space-between;margin-bottom:12px'
  const title=document.createElement('strong')
  title.textContent='夜線電玩城　/　'+gameNames[game]
  title.style.cssText='font-size:clamp(13px,2vw,20px);letter-spacing:1px;color:'+colors[game]
  const leave=document.createElement('button')
  leave.type='button'
  leave.style.cssText='cursor:pointer;background:#102536;color:white;padding:8px 12px;border:1px solid #698397;border-radius:10px;font:inherit'
  leave.textContent='離開　Esc'
  const canvas=document.createElement('canvas')
  canvas.style.cssText='display:block;width:100%;height:auto;position:static;touch-action:none;outline:1px solid #548099;border-radius:13px;cursor:pointer;box-shadow:0 16px 60px #020713'
  canvas.tabIndex=0
  canvas.setAttribute('aria-label',hints[game])
  const dpr=Math.min(2,Math.max(1,window.devicePixelRatio||1))
  canvas.width=width*dpr;canvas.height=height*dpr
  const c=canvas.getContext('2d',{alpha:false})
  c.scale(canvas.width/width,canvas.height/height)
  const render=screen(c)
  const help=document.createElement('div')
  help.textContent=hints[game]
  help.style.cssText='color:#c5d9ea;text-align:center;line-height:1.5;margin-top:12px;font-size:clamp(12px,1.52vw,16px)'
  head.append(title,leave);frame.append(head,canvas,help);overlay.append(frame)
  if(document.pointerLockElement)document.exitPointerLock()
  document.body.append(overlay)
  canvas.focus()
  let stopped=false,frameId=0,last=performance.now(),left=false,right=false
  const controller=new AbortController()
  const options={capture:true,signal:controller.signal}
  function cleanup(){
    if(stopped)return
    stopped=true
    controller.abort()
    cancelAnimationFrame(frameId)
    overlay.remove()
  }
  function close(e){
    if(stopped)return
    cleanup()
    exit(e?.type==='keydown'&&e.code==='Escape')
  }
  function start(){
    if(stage==='done')g=newRound(game)
    stage='playing'
    canvas.style.cursor=game===0?'crosshair':'pointer'
    last=performance.now()
  }
  function tick(now){
    if(stopped)return
    if(stage==='playing'){
      advanceRound(g,max(0,(now-last)/1000),Number(right)-Number(left))
      if(g.done){
        record=settleArcade(g)
        stage='done'
        canvas.style.cursor='pointer'
      }
    }
    last=now
    render(g,stage,now/1000,record.best[game],record.coins)
    frameId=requestAnimationFrame(tick)
  }
  function point(e){
    const r=canvas.getBoundingClientRect()
    return [(e.clientX-r.left)*width/r.width,(e.clientY-r.top)*height/r.height]
  }
  leave.addEventListener('click',close,options)
  canvas.addEventListener('pointermove',e=>{
    if(stage==='playing'&&g.claw?.mode==='aim')g.claw.goal=clamp(point(e)[0],215,875)
  },options)
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return
    e.preventDefault()
    if(stage!=='playing')start()
    else strike(g,...point(e))
  },options)
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(e.code==='Escape'){close(e);return}
    if(e.repeat)return
    const action=e.code==='Space'||e.code==='Enter'
    if(stage!=='playing'){if(action)start();return}
    if(game===1){
      const i=/^Key[A-Z]$/.test(e.code)?keys.indexOf(e.code.slice(3)):-1
      if(i>=0)strike(g,0,0,i)
    }
    if(game===2){
      if(action)strike(g)
      if(e.code==='ArrowLeft'||e.code==='KeyA')left=true
      if(e.code==='ArrowRight'||e.code==='KeyD')right=true
    }
  },options)
  window.addEventListener('keyup',e=>{
    e.stopImmediatePropagation()
    // Fullscreen hosts can consume the down event and deliver only keyup.
    if(e.code==='Escape'){close(e);return}
    if(e.code==='ArrowLeft'||e.code==='KeyA')left=false
    if(e.code==='ArrowRight'||e.code==='KeyD')right=false
  },options)
  window.addEventListener('blur',()=>{left=right=false},options)
  tick(last)
  return cleanup
}
