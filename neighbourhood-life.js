import {regionAt} from './public/world-regions.js'

// Surveyed short and long sides of each pavement loop. Keeping the short side
// first lets two neighbours face one another without standing in the walkway.
const pavements={
  bus:[
    [70,-489.15,82,-488.05],[138,-774,150,-772],[-42,-944,-31,-942],
    [465,-699,482,-697],
  ],
  view:[
    [932,909,933.6,918],[693,587.5,707,590],[887,868,904,870],
    [660,941,675,944],
  ],
  round:[
    [730,275,743,277],[747,261,749,274],[910,305,924,307],
    [333,483,335,500],[595,419,609,422],[530,154,532,170],
    [813,498,815,513],[915,349,916.8,359],
  ],
  dock:[
    [-238,729,-236,745],[-210,758,-208,768],[-529,811,-516,813],
    [-353,889,-351,903],[-398,540,-381,542],[-534,443,-532,457],
    [-289,636,-276,638],
  ],
  picnic:[
    [-231,207,-229,222],[-277,221,-275,232],[-211,-891,-209,-877],
    [-232,-561,-230,-544],[-107,183,-105,195],[-208,33,-206,45],
    [-211,-453,-209,-435],[-303,-71,-301,-57],[-106,-498,-104,-490],
  ],
  arcade:[
    [-444,-369,-442,-355],[-444,-277,-442,-262],[-444,113,-442,133],
    [-444,463,-442,480],[-444,-569,-442,-552],
  ],
  porch:[
    [-789,-742,-787,-730],[-820,-759,-818,-746],[-937,-855,-924,-853],
    [-941,-550,-939,-533],[-678,-855,-664,-853],[-624,-744,-622,-731],
    [356,730,369,732],[322,729,335,731],[501,615,514,617],
    [-889,610,-878,612],[-908,874,-906,888],[-642,815,-640,830],
    [-765,546,-751,548],[-912,440,-897,442],
  ],
  dispatch:[
    [692,-205,701,-203],[935,-397,949,-395],[806,-566,818,-564],
    [690,78,704,80],[-645,25,-643.4,36],[-903,-178,-891,-176],
    [-882,-84,-870,-82],
  ],
  kitchen:[
    [-497.5,-341,-495,-327],[-505,-427,-503.9,-414],[-528,-436,-526,-422],
    [-393,-434,-391,-421],[-517,-519,-515,-507],
  ],
}
const workwear={round:'engineer',dock:'sailor',view:'hiker',picnic:'hiker',
  dispatch:'courier',bus:'commuter',arcade:'commuter',porch:'visitor',kitchen:'visitor'}
export function addRounds(routes){
  for(const [work,streets] of Object.entries(pavements)){
    for(const [i,[x,z,u,v]] of streets.entries()){
      const tag=regionAt(x,z).tag,short=u-x<v-z
      const path=[{x,z},short?{x:u,z}:{x,z:v},{x:u,z:v},short?{x,z:v}:{x:u,z}]
      const pair=work==='porch'||work==='arcade'||work==='bus'||(i%3===0&&work!=='kitchen')
      routes.push({tag,work,path,x,z,count:pair?2:1,uniform:workwear[work]})
    }
  }
}

// A plan is sampled once when the actor reaches the destination. Each entry
// is a duration in seconds, gesture, purpose and optional hand prop.
// Re-read weather on the next stop, never halfway through an exchange.
function plan(w,n,m){
  const {site,j,stop}=m,{hour,rain,lull,rush}=w.weather
  const {work}=site.route,out=stop<2,wet=rain>.42,late=lull>.6
  const waiting=wet&&m.sheltered
  switch(work){
    case 'wave':return [[1.72,'wave','greet'],[1.14,'cheer','cheer'],[1.65,'chat','chat']]
    case 'check':return [[1.68,'check','inspect'],[1.24,'stock','repair']]
    case 'counter':return [[2.2,'register','count'],[1.5,'wave','greet']]
    case 'cheer':return [[1.36,'cheer','cheer'],[1.79,'survey','view']]
    case 'photo':return [[1.53,'survey','photo'],[1.4,'point','view']]
    case 'chat':return [[1.2,'wave','greet'],[1.84,'chat','chat']]
    case 'jog':return []
    case 'bus':
      if(out)return [[.95,'tilt','timetable','bag'],
        [waiting?4.6:2.7-rush,'cross',waiting?'shelter':'wait'],
        [.94,'wave','hail']]
      return [[1.25,'chin','arrival',null],[.87,'point','directions']]
    case 'view':
    case 'picnic':
      if(wet)return [[1.4,waiting?'cross':'tilt',waiting?'shelter':'rain']]
      if(work==='picnic'&&hour>=5&&hour<10)return [[1.64,'stretch','warmup'],[1.08,'recover','recover']]
      if(out)return [[2.44,'survey','view'],[1.06,late?'yawn':'point','view']]
      return [[2.12,'sip','drink','drink'],[1.3,'belly','rest',null]]
    case 'arcade':
      if(waiting)return [[2.8,'cross','shelter'],[2.13,'chat','shelter']]
      if(out)return [[1.66,'stretch','warmup'],[1.18,'cheer','exercise']]
      return [[1.34,'recover','recover'],[1.94,'sip','drink','drink']]
    case 'porch':
      if(wet)return [[1.13,'wave','greet'],[.82,'point','rain']]
      if(late)return [[1.75,'yawn','tired'],[1.16,'wave','return']]
      if(out)return [[1.04,'wave','greet'],[2.1,j?'chat':'laugh','chat'],[1.13,j?'laugh':'chat','chat']]
      if(rush>.45)return [[1.42,'trade','collect','bag'],[.82,'wave','depart']]
      return [[1.2,'stretch','rest'],[1.86,'sip','drink','drink']]
    case 'kitchen':
      if(hour>=2&&hour<16)
        return out?[[1.75,'stock','prep'],[1.2,'register','count']]:[[1.35,'check','clean']]
      return out?[[1.72,'stock','pack'],[1.1,'wave','pickup','bag']]:
        [[.94,'tilt','deliver'],[1.62,'trade','serve',null]]
    case 'dispatch':
      if(late)return [[1.82,'yawn','rest'],[1.38,'chin','wait']]
      return out?[[1.2,'register','label'],[1.1,'wave','pickup','bag']]:
        [[1.4,'trade','deliver',null],[.85,'wave','depart']]
    case 'round':
    case 'dock': {
      // Each shift has its own break window and is led by a different worker.
      const onBreak=(hour+site.i+j*4)%8===0
      if(out&&onBreak)return [[1.22,'stretch','break'],[2.03,'sip','break','drink']]
      if(out)return [[1.65,work==='dock'?'survey':'check','inspect'],
        [1.68,'stock','load'],[.83,'tilt','pickup','bag']]
      return [[1.6,'stock','unload',null],[1.2,late?'yawn':'point','check']]
    }
  }
}
export function roundStep(w,n,m,dt,action,approach,turn,facing){
  const {site,j}=m,{path,work}=site.route,a=n._
  if(m.stop!=null){
    if(!m.plan){
      m.plan=plan(w,n,m)
      m.step=-1
      m.release=0
    }
    if(w.time>=m.release){
      const part=m.plan[++m.step]
      if(part){
        const [hold,,,prop]=part
        if(prop!==undefined)n.carry=prop
        a.carryUntil=Infinity
        m.release=w.time+hold+.117*((site.i+j*5+m.lap+m.step)%7)
      }
    }
    const part=m.plan[m.step]
    if(part){
      const [,gesture,intent]=part,pal=site.people[1-j]
      const talking=gesture==='chat'||gesture==='laugh'||intent==='greet'&&gesture!=='wave'
      const together=talking&&pal?.hp&&!pal._.fear&&!pal._.asleep&&(pal.x-n.x)**2+(pal.z-n.z)**2<11
      const stall=work==='kitchen'?n.x-Math.round(n.x/128)*128:0
      const yaw=together?facing(n,pal):work==='picnic'?(n.x< -180?1:-1)*Math.PI/2:
        work==='view'?Math.PI:work==='kitchen'?Math.sign(stall)*(Math.abs(stall)>13&&m.stop<2?-1:1)*Math.PI/2:
        work==='counter'?Math.PI:work==='wave'?0:facing(path[m.stop],path[(m.stop+1)%path.length])
      turn(n,yaw,dt)
      n.look=.26*Math.sin(w.time*1.9+n.variant)
      n.intent=talking&&!together?'wait':intent
      action(n,talking&&!together?'chin':gesture)
      return
    }
    if(n.carry==='drink'||work==='porch'&&m.stop<2)n.carry=null
    m.stop=null
  }
  m.plan=null
  const {rain,hour,rush}=w.weather
  const run=work==='jog'||work==='arcade'&&rain<.42||work==='picnic'&&hour>=5&&hour<10&&rain<.42
  const pace=run?2.46:n.carry==='bag'?1.17+.28*rain:1.34+.36*rain+.64*rush
  const target=a.next
  if(!approach(w,n,path[target],pace,run?'jog':n.carry==='bag'?'transport':'depart',dt,action))return
  a.next=(target+1)%path.length
  if(!a.next)m.lap++
  if(target===(j?1:0)||target===(j?3:2)){
    m.stop=target
    action(n,'idle')
  }
}
