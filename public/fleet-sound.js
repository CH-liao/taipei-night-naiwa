// Fundamental at idle, pitch span, harmonic ratio, induction resonance and
// exhaust partial. Original synthesis, no samples or per-vehicle audio graphs.
const voices={
  lumen:['motor',122,501,1.66,3480,.16],invert:['motor',65,231,1.84,930,.2],kraken:['marine',39,142,2.12,712,.32],
  voidwalker:['motor',56,211,1.89,950,.24],seawolf:['marine',45,172,2.32,826,.4],
  storm:['turbine',89,205,2.1,1320,.3],tractor:['motor',51,220,2.27,830,.23],falcon:['diesel',36,122,1.95,733,.6],
  salvo:['diesel',22,84,2.91,482,.7],fang:['turbo',62,264,2.48,1900,.57],mammoth:['road',29,129,1.52,604,.77],
  frigate:['marine',24,68,2.07,355,.69],mirage:['turbine',121,261,3.72,3220,.26],hive:['motor',42,161,2.22,1670,.42],
  sedan:['road',33,140,2.02,820,.32],patrol:['road',42,198,1.51,1040,.4],
  taxi:['road',35,128,2.01,680,.29],suv:['road',39,153,1.49,720,.37],
  apex:['turbo',58,285,2.51,2390,.52],viper:['race',62,299,3.01,2060,.46],
  nova:['motor',81,510,3.04,1950,.21],rally:['turbo',45,214,1.49,1520,.59],
  sport:['road',46,227,2.02,1280,.4],gt:['road',48,188,1.48,924,.6],
  gt1:['turbo',61,361,3.49,2550,.46],f1:['race',92,548,1.98,3810,.5],
  bike:['single',63,139,2.95,1210,.35],superbike:['race',72,395,2.04,2580,.5],
  naked:['single',50,311,1.54,1400,.44],dirtbike:['single',53,268,2.94,1890,.6],
  cruiser:['single',28,136,1.45,520,.75],motogp:['race',86,522,2.5,3100,.55],
  dragster:['race',46,325,1.025,2180,.79],buggy:['single',48,244,2.59,1590,.61],
  military:['diesel',30,139,1.46,680,.54],amphibian:['diesel',37,158,2.02,880,.49],
  tank:['track',29,77,1.47,780,.81],excavator:['track',33,68,3.06,640,.65],
  armored:['diesel',27,93,2.1,590,.66],apc:['diesel',34,112,1.52,720,.61],
  semi:['diesel',24,86,2.95,510,.71],bus:['diesel',30,91,2.44,620,.58],
  firetruck:['diesel',32,114,1.48,810,.7],ambulance:['turbo',37,166,2.51,1100,.41],
  heli:['rotor',43,55,3.08,1220,.42],tandem:['rotor',34,48,1.055,1050,.78],
  gunship:['rotor',52,64,3.53,1350,.5],jet:['turbine',114,281,2.19,3700,.28],
  b2:['turbine',78,211,3.89,2450,.23],stealth:['turbine',97,247,3.55,2200,.19],bizjet:['turbine',85,229,2.02,1890,.22],
  vtol:['turbine',109,326,1.52,2850,.39],skycar:['turbine',60,356,2.45,2420,.26],
  mech:['track',45,110,1.21,1220,.57],railtank:['track',26,83,1.69,990,.77],spider:['motor',81,218,1.89,2560,.53],
  skyfort:['turbine',43,127,1.15,2300,.71],ufo2:['motor',63,302,2.06,3300,.33],
  ufo:['motor',91,396,1.73,3100,.28],jetpack:['turbine',148,334,1.09,4900,.34],hoverbike:['motor',118,295,2.65,3700,.24],
  maglev:['motor',147,491,1.52,3380,.15],hovercar:['motor',72,336,2.02,1670,.29],
  boat:['marine',42,131,1.55,1100,.49],yacht:['marine',27,84,2.08,510,.6],
  catamaran:['marine',68,272,2.98,2010,.53],jetski:['marine',59,235,2.54,1440,.52],
  sub:['marine',27,36,1.07,280,.43]
}
export function signature(k){return voices[k]}
const {min,max,abs,sin}=Math
export function motorBank(ctx,noise,bus,fx){
  const cabinet=ctx.createBiquadFilter(),master=ctx.createGain()
  cabinet.connect(master).connect(bus)
  master.gain.value=0
  const tone=(wave)=>{
    const o=ctx.createOscillator(),gain=ctx.createGain()
    o.type=wave;o.connect(gain).connect(cabinet);o.start()
    return {o,gain:gain.gain}
  }
  const core=tone('triangle'),partial=tone('sawtooth')
  const air=ctx.createBufferSource(),band=ctx.createBiquadFilter(),gust=ctx.createGain()
  air.buffer=noise;air.loop=true;band.type='bandpass'
  air.connect(band).connect(gust).connect(cabinet);air.start()
  const target=(param,n,time)=>param.setTargetAtTime(n,time,.036)
  let previous,gear,load=0,beat=0,action=0,last=-Infinity,joint,slowing=0
  return (v,s,t,brake,inside,now)=>{
    if(!v){
      if(previous){target(master.gain,0,now);previous=null}
      return
    }
    if(previous===v.kind&&now-last<.025)return
    last=now
    const k=v.kind,[type,idle,span,ratio,resonance,strength]=voices[k]
    const speed=Math.hypot(v.speed,v.lateral||0),pace=min(1,speed/s.speed),rpm=v.motorRpm
    const spin=rpm!=null?min(1,rpm/(s.bike?13800:s.mass>3500?3450:k==='f1'?15000:s.performance?9250:6800)):
      min(1,(v.rpm??pace)*.7+.3*pace)
    const stress=min(1,abs(v.power??v.accel??v.vy??0)/(s.accel||9)),wear=max(0,1-v.hp/s.hp)
    const rot=type==='rotor',electric=type==='motor',jet=type==='turbine',sea=type==='marine'||v.surface==='water'
    const track=type==='track',sub=k==='sub'&&v.y<-1
    const pulse=type==='single'?.16:track||type==='diesel'?.12:rot?.24:.013
    const hz=idle+span*spin+stress*12+wear*3*sin(t*59)
    const pitch=hz*(1+.006*sin(t*16))
    const engaged=previous===k
    if(!engaged){
      core.o.type=electric||jet||sub?'sine':track||type==='race'?'sawtooth':'triangle'
      partial.o.type=electric||rot?'sine':jet||sea?'triangle':'sawtooth'
      beat=0;action=0;previous=k
    }else if(gear&&v.gearIndex&&gear!==v.gearIndex)fx(gear<v.gearIndex?'upshift':'downshift',.56,now)
    else if(load>.63&&stress<.2&&(type==='turbo'||type==='race'))fx('bypass',.53,now)
    gear=v.gearIndex;load=stress
    // S and Space are separate from the climb / jump command. Use actual
    // wheel braking so a boost jump cannot trigger a tyre squeal.
    const pedal=!!s.brake&&!sea&&v.braking>.1&&speed>1.6
    const hand=pedal&&(v.handbrake??brake)
    if(pedal&&(!engaged||slowing!==(hand?2:1)))beat=0
    slowing=pedal?(hand?2:1):0
    if(t>beat){
      if(rot&&spin>.05){fx('rotor',.26+.45*spin,now);beat=t+(.145-.071*spin)*(k==='tandem'?.75:1)}
      else if(hand&&!track&&speed>3){fx('skid',min(.94,.25+.42*pace+.26*(v.slip||0)),now);beat=t+.17}
      else if(pedal){fx('brake',min(.93,.22+.42*pace+.29*min(1,abs(v.accel||0)/s.brake)),now);beat=t+.34}
      else if(track&&speed>1){fx('tread',.34+.37*pace,now);beat=t+.16-.102*pace}
      else if(v.slip>.35&&speed>3&&!sea&&!jet){fx('skid',min(1,v.slip),now);beat=t+.15}
    }
    const arm=(v.boom||0)+(v.elbow||0)+(v.bucket||0)+(v.turret||0)+(v.deploy||0)
    if(engaged&&joint!==arm&&t>action){fx('ram',.42,now);action=t+.32}
    joint=arm
    const chop=(v.shiftTime>0?.5:pace>.99&&stress>.45?.68+.3*sin(58*t):1)
    target(master.gain,(inside?.087:.118)*chop*(1+pulse*sin(t*hz*.5)+.14*wear*sin(t*31)),now)
    target(cabinet.frequency,sub?265:inside?1370:7300,now)
    target(core.o.frequency,pitch,now);target(partial.o.frequency,pitch*ratio,now)
    target(core.gain,(electric?.13+spin*.48:jet?.32:.67)+stress*.22,now)
    target(partial.gain,strength*(.49+.6*stress+.22*pace),now)
    target(band.frequency,resonance*(.59+.67*spin),now)
    const wet=sea||v.surface==='wet'||v.surface==='puddle'
    target(gust.gain,(jet?.52+spin*1.21:rot?.52*spin:.04+.29*stress)+(wet?1.43:.66)*pace+.3*wear,now)
  }
}
