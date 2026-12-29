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
