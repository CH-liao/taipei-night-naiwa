import {finishes} from './contact-material.js'
import {regionAt} from './world-regions.js'
import {footSurface} from './powertrain.js'
import {dryCabin} from './abyss.js'
import {inVault,inTube,inCenter} from './eclipse.js'
import {motorBank,signature} from './fleet-sound.js'
import {fleetSpecs,traceWall} from './rules.js'
import {nearbyWalls,district} from './map.js'
import {cityTime} from './urban.js'
import {fountainBeat} from './park-industry.js'
let lastBell=-1
let ctx,master,noise,motors,hum,airFilter,rainGain,lastOutdoor,lastSceneCue,lastZone
const bus={},levels=['combat','motors','outdoor','voices']
const soundsOfCars=new Set(['door','ram','upshift','downshift','brake','tread','bypass','passBy','horn','starter','stopMotor','service','rotor','skid','siren','touch','tyre','glass','pole','prop','crash','scrape','splash'])
const soundsOfPeople=new Set(['ui','supply','greet','thanks','panic','chat','relief','warn','step','land','jump','laugh'])
export function volume(options){
  if(!ctx)return
  for(const key of levels)bus[key].gain.value=(options[key]??100)/100
  master.gain.cancelScheduledValues(ctx.currentTime)
  if(options.mute||!options.volume)master.gain.setValueAtTime(0,ctx.currentTime)
  else master.gain.setTargetAtTime(options.volume/100,ctx.currentTime,.025)
}
export function startAudio(options,offline){
  if(!offline&&!window.AudioContext)return
  if(ctx&&!offline){ctx.resume().catch(()=>{});return}
  ctx=offline??new AudioContext()
  siren=passAt=0;lastRide=null;lastBell=-1
  master=ctx.createGain();master.connect(ctx.destination)
  master.gain.value=options.mute?0:options.volume/100
  for(const key of levels){
    const mixer=bus[key]=ctx.createGain()
    mixer.gain.value=(options[key]??100)/100
    mixer.connect(master)
  }
  noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
  const channel=noise.getChannelData(0)
  for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1
  motors=motorBank(ctx,noise,bus.motors,sound)
  const air=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  airFilter=filter;lastOutdoor=-Infinity;lastSceneCue=-1
  air.buffer=noise;air.loop=true;filter.frequency.value=260
  const rain=ctx.createBiquadFilter()
  rain.type='highpass';rain.frequency.value=2400
  rainGain=ctx.createGain();rainGain.gain.value=0
  air.connect(rain).connect(rainGain).connect(bus.outdoor)
  hum=ctx.createGain();hum.gain.value=.055
  air.connect(filter).connect(hum).connect(bus.outdoor);air.start()
}
function covered(p){
  if(p.y<0&&(dryCabin(p)||inVault(p.x,p.z)||p.y< -29&&inTube(p.x,p.z)))return true
  return nearbyWalls(p.x,p.z).some(b=>b.base>p.y+1.45&&b.base<p.y+(b.site?10:6)&&Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.z-b.z)<b.d/2)
}
export function acoustics(p,yaw,src){
  const dx=src.x-p.x,dz=src.z-p.z,dy=(src.y??p.y)-p.y
  const range=Math.hypot(dx,dy,dz)
  const pan=(dz*Math.sin(yaw)-dx*Math.cos(yaw))/Math.max(1,range)
  const hit={}
  const block=range>1&&traceWall({x:p.x,y:p.y+1.28,z:p.z},{x:dx,y:dy,z:dz},0,hit)<.97
  const wall=hit.wall
  const loss=!block?1:wall?.post?.84:wall?.style==='furniture'?.61:
    wall?.style==='deck'?.29:wall&&Math.min(wall.w,wall.d)<.51?.48:.37
  const room=covered(p)
  const floors=room&&block?Math.min(3,Math.floor(Math.abs(dy)/3.2)):0
  const tunnel=room&&p.y< -1.5&&(Math.abs(p.x-96)<9&&Math.abs(p.z+480)<96||Math.abs(p.z+1650)<5&&Math.abs(p.x-531)<124&&p.y>=-14.5&&p.y< -9)
  return {pan,range,block,room,floors,tunnel,underground:p.y< -1.5&&room,
    loss,level:loss*(.72**floors)/(1+range*.035)}
}
export function footstep(a,t,level,now){
  if(!ctx)return
  const room=covered(a),underground=a.y< -1.5&&room
  const surface=footSurface(a,cityTime(t).wetness,room)
  sound('step',level,now,{room,underground,range:0,pan:0,surface})
}
export function spatial(type,vol,p,yaw,src,now,voice,offset=0){
  if(!ctx||vol<.008)return
  const mix=acoustics(p,yaw,src)
  if(type==='crash'||type==='prop')mix.surface=footSurface(src,cityTime(lastOutdoor>=0?lastOutdoor:0).wetness,covered(src))
  const flight=type==='whiz'||type==='miss'?0:Math.min(.28,mix.range/343)
  sound(type,vol*mix.level,(now??ctx.currentTime)+offset+flight,mix,voice)
}
const streetSounds=[
  ['platform',43,-510,48,6],['conveyor',719,281,66,5],['conveyor',-235,739,63,7],
  ['groundCrew',304,-706,56,6],['platform',440,-698,52,9]
]
// A short original bell figure, made in the same Web Audio voice bank
// as the street cues. Never replay missed strikes on reconnect or tab resume.
function parkBells(p,t,yaw){
  if(Math.abs(p.x-50)>36||Math.abs(p.z+811)>36||!bus.outdoor.gain.value)return
  const beat=Math.floor((t+.066)/fountainBeat)
  if(beat===lastBell)return
  lastBell=beat
  const delay=beat*fountainBeat-t
  if(delay<-.09)return
  const src={x:50,z:-811,y:3.4}
  const gain=1-Math.hypot(p.x-src.x,p.y-src.y,p.z-src.z)/36
  if(gain>0)spatial('fountainBell',gain*.68,p,yaw,src,ctx.currentTime,beat,Math.max(0,delay))
}
export function environment(p,t,yaw=0){
  if(!ctx)return
  parkBells(p,t,yaw)
  if(t>=lastOutdoor&&t-lastOutdoor<.45)return
  lastOutdoor=t
  const now=ctx.currentTime,zone=district(p.x,p.z),clock=cityTime(t),inside=covered(p)
  const river=zone.includes('河')||zone.includes('港')
  const cabin=dryCabin(p),lab=inside&&inCenter(p)
  const hz=cabin?147:lab?205:river?490:zone.includes('信義')?212:zone.includes('大稻埕')?345:285
  airFilter.frequency.setTargetAtTime(hz,now,.45)
  hum.gain.setTargetAtTime(cabin?.065:lab?.041:(inside?.015:river?.078:.058)*(1-clock.night*.28),now,.5)
  rainGain.gain.setTargetAtTime(cabin||lab?0:clock.rain*(inside?.009:.043),now,.38)
  if(!bus.outdoor.gain.value)return
  const interval=zone.includes('夜市')?2.7:4.3
  const beat=Math.floor(t/interval)
  const room=cabin?'abyss':lab?'lab':inside?'interior':zone
  if(beat===lastSceneCue&&room===lastZone)return
  lastSceneCue=beat
  lastZone=room
  if(cabin){
    spatial(beat%4===1?'sonar':beat%3?'pump':'strain',.17,p,yaw,{x:p.x+(beat%2?-6:6),y:p.y+2,z:p.z-3},now)
    return
  }
  if(lab){
    if(p.y< -30&&p.startEnd>t)spatial('spinCore',.25,p,yaw,{x:1628,y:-60,z:-1444},now)
    else spatial('hydraulic',.19,p,yaw,{x:p.y< -30?1628:1560,y:p.y+3,z:-1444},now)
    return
  }
  const tag=regionAt(p.x,p.z).tag
  const campus=/校園|臺科|台科|臺大|台大|大學/.test(zone)
  const hills=/高地|北投|山區|象山|森林/.test(zone)||tag==='hills'||tag==='mountain'
  const ambience=campus?(clock.night>.6?'insects':beat%3?'canopy':'court'):
    hills?(clock.night>.5?'insects':'canopy'):river||/島|海岸|外海/.test(zone)?'tidal':
    /西門|信義|夜市/.test(zone)?(zone.includes('夜市')&&beat%2?'dishes':'crowd'):null
  if(!inside&&(campus||zone.includes('夜市'))&&beat%5===1&&clock.night<(campus?.55:1.1))
    spatial(campus?'chat':'greet',campus?.19:.29,p,yaw,{x:p.x+Math.sin(beat)*6,y:p.y+1.4,z:p.z+5},now,beat%5)
  if(ambience&&!inside)spatial(ambience,.32,p,yaw,{x:p.x+Math.sin(beat)*9,y:p.y+2,z:p.z+Math.cos(beat)*9},now,beat)
  if(zone.includes('夜市')){
    const middle=p.x< -440?Math.round(p.x/128)*128:-392
    const x=middle+(beat%2?9:-9),z=Math.round((p.z+4)/8)*8-4
    if(Math.abs(p.x-middle)<25&&Math.abs(p.z-Math.round((p.z-48)/96)*96-48)<=26)
      spatial('sizzle',clock.hour>=17?.39:.21,p,yaw,{x,z,y:1.42},now)
  }else for(const [type,x,z,range,first] of streetSounds){
    if(clock.hour<first||Math.hypot(x-p.x,z-p.z)>range)continue
    spatial(type,clock.rush>.5?.56:.35,p,yaw,{x,z,y:1.8},now)
    break
  }
}
const outdoorCues=new Set(['insects','court','canopy','tidal','dishes','sonar','crowd','pump','strain','hydraulic','spinCore','fountainBell','platform','groundCrew','conveyor','sizzle'])
export function sound(type,vol=1,now=ctx?.currentTime,mix,voice=0){
  if(!ctx||vol<.008)return
  const channel=outdoorCues.has(type)?bus.outdoor:soundsOfCars.has(type)?bus.motors:soundsOfPeople.has(type)?bus.voices:bus.combat
  if(!channel.gain.value)return
  let out=channel
  if(mix){
    const pan=ctx.createStereoPanner()
    pan.pan.value=mix.pan
    const low=ctx.createBiquadFilter()
    low.frequency.value=mix.block?840*((mix.loss??.37)/.37)/(1+.44*(mix.floors||0)):Math.max(2200,15200-270*mix.range)
    low.connect(pan).connect(channel)
    if(mix.room){
      const echo=ctx.createDelay(.1),gain=ctx.createGain()
      echo.delayTime.value=mix.tunnel?.096:mix.underground?.081:.042;gain.gain.value=mix.underground?.29:.18
      pan.connect(echo).connect(gain).connect(channel)
    }
    out=low
  }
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
    gain.connect(out);node.start(start);node.stop(start+d)
  }
  switch(type){
    case 'fountainBell':{
      const roots=[0,-2,-7,-5],figures=[[0,7,14,10],[3,12,7,14],[7,15,10,3],[12,5,9,14]]
      const bar=(voice>>2)&3,step=voice&3
      const root=329.628*2**(roots[bar]/12),chime=root*2**(figures[bar][step]/12)
      if(!step)note(root*.5,root*.5,1.75,'sine',.118)
      note(chime,chime,.89,'sine',.16)
      note(chime*2.006,chime*2,.41,'sine',.042,.005)
      if(step===1||step===3)note(chime*1.5,chime*1.5,.59,'sine',.058,fountainBeat*.5)
      break
    }
    case 'platform':note(930,920,.13,'sine',.12);note(930,920,.12,'sine',.1,.21);note(390,0,.57,'noise',.15,.43);break
    case 'conveyor':note(174,122,.79,'triangle',.17);note(790,0,.17,'noise',.24,.55);note(180,113,.114,'triangle',.25,.623);break
    case 'groundCrew':for(let i=0;i<3;i++)note(812,798,.128,'sine',.12,i*.47);break
    case 'sonar':note(854,825,.74,'sine',.24);note(825,811,.66,'sine',.085,.39);break
    case 'insects':
      for(let i=0;i<5;i++)note(4120,4390,.063,'sine',.079,i*.11)
      break
    case 'canopy':
      note(1680,0,.95,'noise',.12)
      note(2500,3920,.137,'sine',.088);note(3310,2210,.154,'sine',.069,.179)
      break
    case 'court':
      for(let i=0;i<3;i++){note(188,62,.128,'sine',.28,i*.46);note(550,0,.1,'noise',.23,i*.46)}
      break
    case 'crowd':
      for(let i=0;i<5;i++)note(285+46*i,0,.54,'noise',.17,i*.19)
      note(291,145,.88,'triangle',.062,.41)
      break
    case 'dishes':note(2495,2491,.27,'sine',.114);note(3311,3305,.32,'sine',.078,.13);break
    case 'tidal':note(485,0,2.3,'noise',.41);note(1590,0,1.47,'noise',.19,.53);break
    case 'sizzle':note(2700,0,.84,'noise',.29);note(4260,0,.27,'noise',.16,.41);note(378,220,.083,'triangle',.21,.7);break
    case 'supply':note(1860,0,.048,'noise',.18);note(460,910,.14,'sine',.2,.025);break
    case 'jam':note(2190,173,.4,'sawtooth',.09);note(7800,0,.29,'noise',.24);break
    case 'threat':note(1080,1290,.12,'sine',.34);note(1210,1460,.11,'sine',.27,.16);break
    case 'horn':{
      const pitch=({bike:487,taxi:365,suv:284,patrol:399,sport:330,nova:445,gt:294,apex:312,viper:348,rally:373})[voice]??342
      note(pitch,pitch*.98,.38,'sawtooth',.12);note(pitch*1.25,pitch*1.23,.32,'square',.055);break
    }
    case 'door':note(144,46,.155,'triangle',.22);note(670,0,.083,'noise',.18,.04);break
    case 'ram':note(197,360,.24,'sawtooth',.065);note(960,0,.28,'noise',.13);break
    case 'upshift':note(170,82,.078,'triangle',.18);note(510,0,.085,'noise',.28);break
    case 'downshift':note(86,215,.13,'sawtooth',.086);break
    case 'brake':note(2600,0,.25,'noise',.17);note(1540,1190,.17,'sine',.049);break
    case 'tread':note(185,49,.082,'triangle',.32);note(1800,0,.072,'noise',.32);break
    case 'bypass':note(4870,0,.31,'noise',.24);note(1890,560,.25,'sine',.043);break
    case 'passBy':{
      const [,a,b]=signature(voice)
      note(a+.46*b,a+.34*b,.32,'triangle',.2);note(920,0,.26,'noise',.15);break
    }
    case 'starter':note(43,154,.28,'sawtooth',.13);note(124,55,.32,'triangle',.21,.24);break
    case 'stopMotor':note(83,25,.34,'triangle',.2);note(900,0,.09,'noise',.12,.22);break
    case 'service':for(let i=0;i<4;i++){note(940,620,.09,'sine',.22,i*.24);note(3700,0,.14,'noise',.19,i*.24)}break
    case 'tyre':note(58,26,.14,'triangle',.45);note(5600,0,.62,'noise',.35);break
    case 'prop':note(finishes[mix?.surface]?.hz||880,155,.21,'triangle',.3);note(2200,0,.12,'noise',.19);break
    case 'pump':note(74,47,1.65,'sine',.36);note(258,125,.95,'noise',.32,.25);break
    case 'strain':note(224,169,1.5,'triangle',.13);note(584,489,1.82,'sine',.063,.18);note(61,41,1.72,'sine',.34);break
    case 'hydraulic':note(844,192,.75,'noise',.28);note(107,47,.32,'triangle',.34,.54);break
    case 'spinCore':note(44,181,2.4,'sine',.27);note(472,1037,1.8,'noise',.12,.4);break
    case 'deepEcho':note(87,34,2.7,'sine',.56);note(670,390,.4,'sine',.16,.18);note(670,390,.48,'sine',.08,.92);break
    case 'splash':note(740,0,.49,'noise',.46);note(4900,0,.29,'noise',.25,.2);break
    case 'touch':note(137,46,.19,'triangle',.3);note(920,0,.13,'noise',.24);break
    case 'greet':case 'thanks':case 'panic':case 'chat':case 'relief':case 'warn':{
      const base=194+voice*37
      const pitch={greet:1.7,thanks:1.22,panic:2.7,chat:1.4,relief:.78,warn:.58}[type]
      note(base,base*pitch,.19,'triangle',.32)
      note(base*1.42,base*pitch*.95,.24,'sine',.22,.14)
      if(type==='thanks'||type==='panic')note(base,base*pitch*1.1,.17,'triangle',.24,.31)
      break
    }
    case 'bat':note(1330,0,.21,'noise',.26);note(358,91,.19,'triangle',.15,.03);break
    case 'knife':note(7300,0,.094,'noise',.35);note(2970,1870,.073,'sine',.059);break
    case 'magnum':note(5200,0,.232,'noise',.77);note(123,27,.365,'triangle',.72);note(1580,0,.31,'noise',.26,.073);break
    case 'suppressed':note(1320,0,.137,'noise',.36);note(270,52,.15,'sine',.29);note(6130,0,.05,'noise',.13,.057);break
    case 'tac':note(5300,0,.135,'noise',.51);note(154,38,.162,'triangle',.46);note(660,270,.06,'triangle',.09,.061);break
    case 'autoShell':note(3740,0,.29,'noise',.79);note(151,32,.38,'sine',.76);note(4750,0,.089,'noise',.24,.13);break
    case 'carbine':note(7400,0,.11,'noise',.62);note(165,39,.224,'triangle',.52);note(2240,0,.16,'noise',.18,.067);break
    case 'heavyRifle':note(6530,0,.21,'noise',.79);note(132,27,.36,'triangle',.69);note(2410,0,.25,'noise',.24,.083);break
    case 'rail':note(9630,0,.253,'noise',.89);note(92,20,.61,'sine',.88);note(1170,0,.73,'noise',.34,.129);break
    case 'semiScope':note(8300,0,.151,'noise',.66);note(121,23,.4,'triangle',.71);note(1460,0,.27,'noise',.18,.072);break
    case 'spool':note(48,342,.59,'sawtooth',.105);note(2120,0,.43,'noise',.13);break
    case 'overheat':note(326,42,.79,'sawtooth',.113);note(4200,0,.92,'noise',.35);break
    case 'rotary':note(4900,0,.105,'noise',.42);note(156,41,.12,'triangle',.39);note(377,182,.068,'square',.044,.022);break
    case 'cannon':note(133,25,.51,'sine',.96);note(1900,0,.33,'noise',.86);note(350,0,.7,'noise',.46,.075);break
    case 'autocannon':note(141,40,.22,'triangle',.75);note(3200,0,.16,'noise',.64);break
    case 'chain':note(380,264,.142,'triangle',.14);note(195,43,.105,'sawtooth',.23);note(3700,0,.11,'noise',.61);break
    case 'mountedMG':note(860,290,.045,'square',.052,.03);note(235,63,.12,'triangle',.45);note(7100,0,.085,'noise',.53);break
    case 'rocket':note(109,28,.391,'sine',.82);note(4500,0,.62,'noise',.74);note(740,0,.77,'noise',.36,.11);break
    case 'launcher':note(205,45,.241,'triangle',.65);note(2900,0,.165,'noise',.55);note(5020,0,.09,'noise',.27,.121);break
    case 'smoke':case 'douse':note(720,0,.14,'noise',.32);note(4100,0,.99,'noise',.35,.09);break
    case 'canopyOpen':note(4800,0,.14,'noise',.19);note(1150,0,.56,'noise',.48,.18);note(155,48,.22,'sine',.22,.36);break
    case 'canopyLand':note(440,0,.14,'noise',.3);note(640,0,.11,'noise',.19,.17);note(1920,0,.46,'noise',.12,.22);break
    case 'flame':note(7620,0,.147,'noise',.55);note(854,0,.85,'noise',.61,.032);note(188,34,.36,'sine',.32,.09);break
    case 'wood':note(530,79,.14,'triangle',.37);note(2270,0,.13,'noise',.26);break
    case 'water':note(1300,0,.29,'noise',.34);note(6200,0,.125,'noise',.14,.09);break
    case 'pistol':note(6800,0,.21,'noise',.58);note(167,39,.26,'triangle',.58);note(2100,0,.15,'noise',.14,.059);break
    case 'smg':note(4200,0,.11,'noise',.49);note(190,45,.14,'triangle',.42);break
    case 'shotgun':note(3100,0,.38,'noise',.82);note(125,22,.45,'sine',.85);note(7000,0,.12,'noise',.28,.29);break
    case 'rifle':note(8100,0,.14,'noise',.7);note(150,29,.28,'triangle',.56);note(3300,0,.19,'noise',.16,.078);break
    case 'scope':note(8400,0,.22,'noise',.77);note(105,23,.5,'sine',.85);note(1800,0,.57,'noise',.22,.094);break
    case 'unpin':
      note(5100,0,.08,'noise',.24)
      note(1720,1030,.085,'sine',.063,.021)
      note(3800,0,.093,'noise',.17,.075)
      break
    case 'cancelThrow':note(1640,0,.094,'noise',.22);note(670,310,.048,'triangle',.128,.019);break
    case 'throw':note(1450,0,.21,'noise',.23);note(410,880,.129,'triangle',.115);break
    case 'throwGrenade':note(3500,0,.071,'noise',.19);note(940,0,.28,'noise',.38,.033);break
    case 'pulseBounce':note(1230,772,.129,'sine',.2);note(1600,0,.076,'noise',.23);break
    case 'grenadeBounce':
      note(186,103,.092,'triangle',.29)
      note(3150,0,.082,'noise',.39)
      note(2436,1802,.14,'sine',.074,.016)
      break
    case 'pulseBlast':
      note(4200,0,.211,'noise',.52)
      note(160,42,.402,'sine',.64)
      note(1680,230,.45,'triangle',.173,.017)
      note(3770,2174,.53,'sine',.047,.075)
      break
    case 'grenadeBlast':
      note(6700,0,.138,'noise',.73)
      note(132,31,.75,'triangle',.79)
      note(812,0,.941,'noise',.8,.028)
      note(1480,0,.416,'noise',.39,.147)
      for(let i=0;i<5;i++)note(4800,0,.086,'noise',.131-i*.013,.21+i*.072)
      break
    case 'empty':note(4400,0,.035,'noise',.24);note(920,520,.057,'triangle',.21);break
    case 'magIn':note(2900,0,.051,'noise',.38);note(660,192,.094,'triangle',.26,.014);note(5300,0,.071,'noise',.28,.073);break
    case 'switch':note(1770,0,.12,'noise',.18);note(3500,0,.055,'noise',.31,.106);break
    case 'brass':note(4600,3380,.144,'sine',.11);note(6280,4180,.078,'sine',.067,.017);note(3340,2460,.11,'sine',.046,.077);break
    case 'shell':note(1560,970,.052,'triangle',.13);note(4410,0,.073,'noise',.13,.023);break
    case 'whiz':note(2650,346,.106,'sine',.094);note(8300,0,.13,'noise',.24);break
    case 'miss':note(1230,0,.119,'noise',.19);note(370,118,.103,'triangle',.074);break
    case 'reload':note(4100,0,.12,'noise',.33);note(1700,0,.11,'noise',.45,.16);break
    case 'wreckBlast':
      vol*=.64 // Headroom for the overlapping crack, rumble and debris.
      note(6200,0,.095,'noise',.73)
      note(173,32,.54,'sine',.94)
      note(1540,0,.83,'noise',.76,.028)
      note(450,0,1.35,'noise',.54,.14)
      for(let k=0;k<4;k++)note(3800-k*395,0,.077,'noise',.17,.13+k*.122)
      break
    case 'bombDrop':note(341,95,.21,'triangle',.39);note(1620,0,.23,'noise',.41);break
    case 'webShot':note(740,147,.23,'triangle',.34);note(2900,0,.23,'noise',.25);break
    case 'webCatch':note(240,78,.21,'sine',.48);note(2350,0,.12,'noise',.27);break
    case 'afterburn':
      note(510,0,1.64,'noise',.32,.15)
      for(let j=0;j<5;j++)note(2150+j*420,0,.068,'noise',.12,.19+j*.134)
      break
    case 'nitro':note(142,490,.57,'triangle',.23);note(1540,0,1.35,'noise',.44);break
    case 'warp':note(108,530,.18,'sine',.63);note(264,42,.34,'triangle',.31);break
    case 'gateHum':note(53,66,.7,'sine',.58);note(111,96,.66,'sine',.33);break
    case 'boom':note(850,0,.89,'noise',1);note(85,21,.8,'sine',.95);break
    case 'glass':
      note(9000,0,.16,'noise',.46)
      for(let i=0;i<7;i++)note(2050+i*620,1540+i*505,.17,'sine',.068-i*.008,i*.031)
      break
    case 'pole':note(137,36,.35,'triangle',.54);note(3200,0,.27,'noise',.46);note(390,73,.39,'triangle',.23,.03);note(1050,0,.38,'noise',.32,.63);break
    case 'locked':note(1030,1210,.11,'sine',.24);note(1290,1680,.18,'sine',.21,.11);break
    case 'lost':note(960,326,.19,'sine',.18);break
    case 'launch':note(540,56,.43,'triangle',.47);note(4400,0,.48,'noise',.57);note(880,0,.86,'noise',.34,.1);break
    case 'metal':note(2290,1060,.17,'sine',.26);note(5800,0,.18,'noise',.31);break
    case 'stone':note(2700,0,.155,'noise',.36);note(840,0,.15,'noise',.29,.034);break
    case 'road':note(1100,0,.21,'noise',.33);note(4100,0,.1,'noise',.18,.044);break
    case 'scrape':note(4900,0,.45,'noise',.56);note(720,365,.36,'triangle',.23);break
    case 'crash':note(finishes[mix?.surface]?.hz||2000,0,.38,'noise',.67);note(132,26,.39,'sine',.72);break
    case 'step':{
      const s=mix?.surface,wet=s==='water'||s==='puddle'||s==='wet'||s==='mud'
      const loose=s==='sand'||s==='grass'||s==='gravel'||s==='mud'
      note(finishes[s]?.hz??700,0,loose?.15:.095,'noise',.28)
      if(wet)note(3700,0,s==='puddle'?.19:.076,'noise',s==='puddle'?.23:.12,.019)
      if(loose)note(1900,0,.11,'noise',.14,.041)
      else if(s==='metal'||s==='bridge')note(328,149,.125,'triangle',.102,.017)
      else note(113,58,.066,'sine',.12,.022)
      break
    }
    case 'land':note(940,0,.18,'noise',.49);note(117,46,.2,'sine',.26);note(520,0,.14,'noise',.29,.04);break
    case 'punch':note(1650,0,.104,'noise',.26);note(690,0,.086,'noise',.38,.03);break
    case 'heavy':note(2300,0,.17,'noise',.26);note(850,0,.14,'noise',.5,.065);break
    case 'baton':note(2900,0,.15,'noise',.37);note(560,168,.15,'triangle',.15);break
    case 'thud':note(4200,0,.052,'noise',.67);note(195,41,.19,'sine',.9);note(670,0,.13,'noise',.54,.019);break
    case 'slam':note(320,44,.127,'triangle',.67);note(2100,0,.14,'noise',.83);note(132,29,.33,'sine',.92,.018);note(5700,0,.084,'noise',.37,.041);break
    case 'crack':note(7000,0,.074,'noise',.75);note(610,163,.09,'triangle',.39);note(165,40,.24,'sine',.83,.008);break
    case 'guard':note(890,292,.12,'triangle',.46);note(4900,0,.12,'noise',.46);note(1020,670,.14,'sine',.12,.026);break
    case 'hit':note(290,80,.14,'triangle',.39);note(5500,0,.08,'noise',.52);break
    case 'heartbeat':
      note(470,0,.29,'noise',.108,.016)
      note(1070,0,.238,'noise',.084,.322)
      note(106,46,.135,'sine',.41)
      note(81,38,.175,'sine',.35,.16)
      note(156,73,.106,'triangle',.16,.165)
      break
    case 'helmetHit':case 'plate':
      note(340,103,.102,'triangle',.38)
      note(1150,0,.082,'noise',.41)
      note(1380,880,.115,'sine',.14,.013)
      if(type==='helmetHit')note(2350,1690,.132,'sine',.25)
      break
    case 'helmetBreak':case 'shatter':case 'shatterDown':case 'shatterHead':
    case 'headHit':case 'headDown':case 'down':{
      const broken=type.startsWith('shatter')||type==='helmetBreak'
      if(broken){
        note(5900,0,.09,'noise',.55)
        for(let i=0;i<4;i++)note(3100+i*697,1630+i*430,.12,'sine',.12-i*.018,.016+i*.022)
      }
      if(type==='headHit'||type==='headDown'||type==='shatterHead'||type==='helmetBreak'){
        note(2350,1690,.132,'sine',.29)
        note(4600,0,.052,'noise',.36)
      }
      if(type==='down'||type==='headDown'||type==='shatterDown'||type==='shatterHead'){
        note(165,34,.39,'triangle',.63,broken?.041:0)
        note(1440,0,.28,'noise',.53,.07)
      }
      break
    }
    case 'hurt':note(365,105,.19,'triangle',.26);note(660,95,.13,'sine',.16,.06);break
    case 'curious':note(335,612,.16,'triangle',.13);break
    case 'laugh':for(let i=0;i<5;i++)note(470+i*20,217,.17,'triangle',.24,i*.155);break
    case 'scared':note(330,961,.26,'triangle',.18);break
    case 'angry':note(205,117,.3,'triangle',.24);break
    case 'rotor':note(93,41,.12,'sine',.26);note(620,0,.16,'noise',.24);break
    case 'skid':note(3300,0,.32,'noise',.22);note(930,735,.25,'triangle',.071);break
    case 'siren':note(630,1030,.67,'sine',.17);note(1030,630,.67,'sine',.17,.64);break
    default:note(660,1090,.14,'sine',.19)
  }
}
let siren=0,passAt=0,lastRide=null
export function ambience(v,t,brake,police,now=ctx?.currentTime,inside=false,state,listener,yaw){
  if(!ctx)return
  if(t&&state&&listener)trafficNoise(state,listener,yaw,t)
  if(!t)rainGain.gain.setTargetAtTime(0,now,.06)
  if(lastRide!==(v?.id??null)){
    if(t)sound('door',.65,now)
    lastRide=v?.id??null
  }
  if(v?.ignition===false||v?.hp===0)v=null
  motors(v,fleetSpecs[v?.kind],t,brake,inside,now)
  if(police&&t>siren){sound('siren',police,now);siren=t+1.31}
}
export function trafficNoise(state,me,yaw,t){
  if(!ctx||passAt>t||!bus.motors.gain.value||!master.gain.value)return
  passAt=t+.21
  let best,range=26
  for(const group of [state.vehicles,state.craft])for(const v of group.values()){
    if(!v.hp||v.id===me.vehicle||Math.abs(v.speed)<3)continue
    const d=Math.hypot(v.x-me.x,v.z-me.z,v.y-me.y)
    if(d<range){range=d;best=v}
  }
  if(best)spatial('passBy',.49,me,yaw,best,undefined,best.kind)
}
