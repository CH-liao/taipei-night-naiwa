// node tools/solo-corner.mjs ../baseline -- paired 120 Hz bench and real wall geometry
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
const {abs,min,max,hypot,PI}=Math
const dir='evidence/gameplay'
mkdirSync(dir,{recursive:true})
const rows=['version,model,scenario,kmh,radiusM,delayMs,time90s,sideTravelM,peakYawRad,peakSideMS,intersectionAttempts,intersectionPass']
for(const [label,root] of [['before',process.argv[2]],['after','.']]){
  const load=file=>import(pathToFileURL(resolve(root,'public',file+'.js')))
  const {drive,resetDrive,velocity,blockedByWall}=await load('driving')
  const {roadSpecs}=await load('rules')
  const {ground}=await load('map')
  const dt=1/120
  for(const [kind,spec] of Object.entries(roadSpecs)){
    for(const [scenario,kph] of [['u',10],['city',30],['cross',40],['bend',60],['lane',80],['evade',spec.speed*3.24],['W+A',40],['W+D',40],['boost',40],['foot',40],['drift',40],['wet',40],['grade',40],['basement',30]]){
      const start=min(spec.speed,kph/3.6),v={kind,x:0,y:0,z:0,yaw:0,hp:spec.hp,surface:scenario==='wet'?'wet':scenario==='basement'?'concrete':'asphalt',grade:scenario==='grade'?.16:0}
      resetDrive(v);v.speed=start
      const lane=['lane','evade'].includes(scenario),path=[]
      let latency=null,turn=null,length=0,side=0,peak=0,slip=0,r=null
      for(let i=0;i<960;i++){
        const t=i*dt
        const x=lane?(t<.21?-1:t<.45?1:t<.66?-1:0):scenario==='W+A'?-1:1
        const z=scenario==='foot'&&t<.26?-1:scenario.startsWith('W')||scenario==='boost'||v.speed<=start?1:0
        drive(v,{x,z,brake:scenario==='drift'&&t<.35,sprint:scenario==='boost'},dt)
        const vel=velocity(v,dt)
        v.x+=vel.x*dt;v.z+=vel.z*dt
        if(!Number.isFinite(v.x+v.z+v.yaw))throw Error(kind+' '+scenario)
        length+=hypot(vel.x,vel.z)*dt
        side+=abs(v.lateral)*dt
        peak=max(peak,abs(v.yaw));slip=max(slip,abs(v.lateral))
        if(latency==null&&abs(v.spin)>.05)latency=(i+1)*dt*1000
        if(i%3===0)path.push({x:v.x,z:v.z,yaw:v.yaw})
        if(abs(v.yaw)>=PI/2&&turn==null){turn=(i+1)*dt;r=length/(PI/2);if(scenario!=='u')break}
        if(scenario==='u'&&abs(v.yaw)>3.12||lane&&t>1.6)break
      }
      let trials=0,ok=0
      if(['city','cross','W+D','wet'].includes(scenario)){
        // Same fixed turn-in distances at three existing intersections.
        for(const [x,z] of [[0,0],[48,48],[-48,-48]])for(const lead of [6,9,12,15]){
          trials++
          if(turn&&abs(v.z-lead)<6&&path.every(p=>{
            const q={kind,x:x+p.x,z:z-lead+p.z,yaw:p.yaw}
            q.y=ground(q.x,q.z)
            return !blockedByWall(q,spec)
          }))ok++
        }
      }
      rows.push([label,kind,scenario,start*3.6,r,latency,turn,side,peak,slip,trials,ok].map(a=>typeof a==='number'?+a.toFixed(4):a).join(','))
    }
  }
}
writeFileSync(dir+'/corners.csv',rows.join('\n')+'\n')
