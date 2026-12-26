let ctx,master,noise,engine,throttle,hum
export function volume(options){
  if(!ctx)return
  master.gain.cancelScheduledValues(ctx.currentTime)
  if(options.mute||!options.volume)master.gain.setValueAtTime(0,ctx.currentTime)
  else master.gain.setTargetAtTime(options.volume/100,ctx.currentTime,.025)
}
export function startAudio(options,offline){
  if(!offline&&!window.AudioContext)return
  if(ctx&&!offline){ctx.resume().catch(()=>{});return}
  ctx=offline??new AudioContext()
  foot=siren=skid=0
  master=ctx.createGain();master.connect(ctx.destination)
  master.gain.value=options.mute?0:options.volume/100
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
export function sound(type,vol=1,now=ctx?.currentTime){
  if(!ctx||vol<.008)return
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
    case 'pistol':note(6800,0,.21,'noise',.58);note(167,39,.26,'triangle',.58);note(2100,0,.15,'noise',.14,.059);break
    case 'smg':note(4200,0,.11,'noise',.49);note(190,45,.14,'triangle',.42);break
    case 'shotgun':note(3100,0,.38,'noise',.82);note(125,22,.45,'sine',.85);note(7000,0,.12,'noise',.28,.29);break
    case 'rifle':note(8100,0,.14,'noise',.7);note(150,29,.28,'triangle',.56);note(3300,0,.19,'noise',.16,.078);break
    case 'scope':note(8400,0,.22,'noise',.77);note(105,23,.5,'sine',.85);note(1800,0,.57,'noise',.22,.094);break
    case 'throw':note(1450,0,.21,'noise',.23);break
    case 'reload':note(4100,0,.12,'noise',.33);note(1700,0,.11,'noise',.45,.24);break
    case 'boom':note(850,0,.89,'noise',1);note(85,21,.8,'sine',.95);break
    case 'crash':note(2000,0,.38,'noise',.67);break
    case 'step':note(700,0,.1,'noise',.32);break
    case 'punch':note(950,0,.12,'noise',.45);note(146,61,.11,'sine',.18);break
    case 'heavy':note(900,0,.27,'noise',.6);note(160,28,.25,'sine',.47);break
    case 'baton':note(2100,0,.18,'noise',.52);note(420,112,.18,'triangle',.25);break
    case 'thud':note(110,31,.22,'sine',.84);note(3200,0,.075,'noise',.6);break
    case 'hit':note(290,80,.14,'triangle',.39);note(5500,0,.08,'noise',.52);break
    case 'down':note(165,34,.39,'triangle',.63);note(1440,0,.28,'noise',.53,.07);break
    case 'hurt':note(365,105,.19,'triangle',.26);note(660,95,.13,'sine',.16,.06);break
    case 'curious':note(335,612,.16,'triangle',.13);break
    case 'laugh':for(let i=0;i<5;i++)note(470+i*20,217,.17,'triangle',.24,i*.155);break
    case 'scared':note(330,961,.26,'triangle',.18);break
    case 'angry':note(205,117,.3,'triangle',.24);break
    case 'skid':note(3300,0,.32,'noise',.15);break
    case 'siren':note(630,1030,.67,'sine',.17);note(1030,630,.67,'sine',.17,.64);break
    default:note(660,1090,.14,'sine',.19)
  }
}
let foot=0,siren=0,skid=0
export function ambience(p,v,t,brake,police,now=ctx?.currentTime){
  if(!ctx)return
  throttle.gain.setTargetAtTime(v?.16:0,now,.07)
  if(v){
    engine.frequency.setTargetAtTime((v.kind==='bike'?74:41)+Math.abs(v.speed)*5.2,now,.08)
    if(brake&&Math.abs(v.speed)>4&&t>skid){sound('skid',1,now);skid=t+.22}
  }else if(p?.hp&&p.speed>0&&t>foot){sound('step',1,now);foot=t+(p.speed>5?.23:.34)}
  if(police&&t>siren){sound('siren',police,now);siren=t+1.31}
}
