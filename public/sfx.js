let ctx,master,noise,engine,throttle,hum
export function volume(options){
  if(!ctx)return
  master.gain.setTargetAtTime(options.mute?0:options.volume/100,ctx.currentTime,.025)
}
export function startAudio(options){
  if(!window.AudioContext)return
  if(ctx){ctx.resume();return}
  ctx=new AudioContext()
  master=ctx.createGain();master.connect(ctx.destination)
  volume(options)
  noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
  const channel=noise.getChannelData(0)
  for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1
  engine=ctx.createOscillator();throttle=ctx.createGain()
  throttle.gain.value=0;engine.type='triangle';engine.connect(throttle).connect(master);engine.start()
  const air=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  air.buffer=noise;air.loop=true;filter.frequency.value=260
  hum=ctx.createGain();hum.gain.value=.055
  air.connect(filter).connect(hum).connect(master);air.start()
}
export function sound(type,vol=1){
  if(!ctx||vol<.008)return
  const now=ctx.currentTime
  function note(a,b,d,t,level,delay=0){
    const node=t==='noise'?ctx.createBufferSource():ctx.createOscillator()
    const gain=ctx.createGain(),start=now+delay
    if(t==='noise'){
      node.buffer=noise
      const filter=ctx.createBiquadFilter()
      filter.frequency.value=a;node.connect(filter).connect(gain)
    }else{
      node.type=t;node.frequency.setValueAtTime(a,start);node.frequency.exponentialRampToValueAtTime(b,start+d);node.connect(gain)
    }
    gain.gain.setValueAtTime(level*vol,start);gain.gain.exponentialRampToValueAtTime(.0001,start+d)
    gain.connect(master);node.start(start);node.stop(start+d)
  }
  switch(type){
    case 'shot':note(6800,0,.24,'noise',.65);note(140,34,.35,'triangle',.63);break
    case 'boom':note(850,0,.89,'noise',1);note(85,21,.8,'sine',.95);break
    case 'crash':note(2000,0,.38,'noise',.67);break
    case 'step':note(700,0,.1,'noise',.32);break
    case 'punch':note(120,40,.14,'sine',.6);note(940,0,.14,'noise',.4);break
    case 'hit':note(290,80,.14,'triangle',.39);break
    case 'laugh':for(let i=0;i<5;i++)note(470+i*20,217,.17,'triangle',.24,i*.155);break
    case 'scared':note(330,961,.26,'triangle',.18);break
    case 'angry':note(205,117,.3,'triangle',.24);break
    case 'skid':note(3300,0,.32,'noise',.15);break
    case 'siren':note(630,1030,.67,'sine',.17);note(1030,630,.67,'sine',.17,.64);break
    default:note(660,1090,.14,'sine',.19)
  }
}
let foot=0,siren=0,skid=0
export function ambience(p,v,t,brake,police){
  if(!ctx)return
  throttle.gain.setTargetAtTime(v?.16:0,ctx.currentTime,.07)
  if(v){
    engine.frequency.setTargetAtTime((v.kind==='bike'?74:41)+Math.abs(v.speed)*5.2,ctx.currentTime,.08)
    if(brake&&Math.abs(v.speed)>4&&t>skid){sound('skid');skid=t+.22}
  }else if(p?.hp&&p.speed>0&&t>foot){sound('step');foot=t+(p.speed>5?.23:.34)}
  if(police&&t>siren){sound('siren',police);siren=t+1.31}
}
