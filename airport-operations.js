import {airportServices} from './public/airport-services.js'
import {parkedCraft} from './public/flight.js'

// The stand owns the timer. A pilot can keep the previous plane in the air
// across multiple rotations without a respawn overwriting its network ID.
export function runwayStand(home,index,random=Math.random){
  let serial=0, due=null, pending=null
  function draw(previous){
    const choices=home.rotation.filter(k=>k!==previous)
    const kind=choices[Math.floor(random()*choices.length)]
    const plane=parkedCraft({...home,kind},serial?'strip-'+serial:index)
    serial++
    plane._.runway=true
    return plane
  }
  let current=draw()
  return {
    get plane(){return current},
    step(world,bodies){
      if(due===null){
        if(!current.hp)due=world.time+(current.ashed?18:current.respawn)
        else if(current._.owner&&Math.hypot(current.x-home.x,current.z-home.z)>=8){
          current._.departed=true
          due=world.time+45
        }else return
      }
      if(world.time+1e-8<due)return
      // Keep the draw stable while waiting for people or traffic to clear.
      pending??=draw(current.kind)
      if(!world.craftBayClear(pending,bodies)){
        due=world.time+.2
        return
      }
      current=pending
      pending=null
      due=null
      world.craft.push(current)
    }
  }
}

// Draw without replacement once per world. The apron bays sit between
// helicopter pads, south of the taxiway and clear of the supply strip.
// Park fixed-wing fighters nose-out under the open hangars. Rotorcraft
// never start beneath roofs, even if they can fit with the rotors stopped.
export function airportPlan(random=Math.random){
  const apron=[0,1,2,3,4], hangars=[0,1,2,3]
  const take=bays=>bays.splice(Math.floor(random()*bays.length),1)[0]
  const fleet=[]
  function park(kind,bay,indoor){
    const x=indoor?717+57*bay:361+42*bay
    const home={x,z:indoor?-718:-728,yaw:Math.PI,kind}
    const plane=parkedCraft(home,'TSA-'+fleet.length)
    plane.stand=(indoor?'B':'A')+(bay+1)
    if(kind==='bizjet')plane.airline=true
    fleet.push(plane)
  }
  for(const kind of ['bizjet','bizjet'])park(kind,take(apron),false)
  apron.push(5,6)
  for(const kind of ['heli','tandem','gunship'])park(kind,take(apron),false)
  for(const kind of ['jet','stealth','jet'])park(kind,take(hangars),true)
  return fleet
}

export function airportOperations(world,npc,cityLife,random){
  const fleet=airportPlan(random)
  world.craft.push(...fleet)
  // Each occupied bay gets an ordinary physical marshal. The outboard
  // inspection loop stays clear of doors, rotors and the taxi corridor.
  const stations=[]
  function station(v,job,offset){
    const {x,z}=v._.home
    const left=x+offset
    const path=[{x:left,z:z+4},{x:left,z:z-3},{x:left+2,z:z-3},{x:left+2,z:z+4}]
    stations.push({x,z,path,job,id:v.id.slice(1)+(job==='pilot'?'-flight':'')})
  }
  for(const v of fleet){
    station(v,'airport',v.stand[0]==='A'?10:8)
    if(v.airline)station(v,'pilot',-11)
  }
  // The service lanes stay on opposite sides of the heavy aircraft,
  // outside its engine inlets and clear of the passenger ramp.
  for(const [id,x,z,reach] of [['gate',311,-702,10],['hold',284,-682,14]]){
    const path=[{x,z},{x:x+reach,z},{x:x+reach,z:z+1.1},{x,z:z+1.1}]
    stations.push({id:'TSA-'+id,job:'airport',x,z,path})
  }
  for(const [i,{x,z,part}] of airportServices.entries()){
    const jobs=part==='gate'?['airport','commuter','commuter','pilot']:['airport','airport']
    jobs.forEach((job,j)=>{
      const a=x-5+j*2.7,b=z-(part==='tug'?2:2.7)-j%2
      const path=[{x:a,z:b},{x:a+2,z:b},{x:a+2,z:b-1.3},{x:a,z:b-1.3}]
      stations.push({id:'TSA-service-'+i+'-'+j,job,x,z,path})
    })
  }
  let check=0
  return ()=>{
    cityLife()
    if(world.time<check)return
    check=world.time+.4
    const players=Array.from(world.players.values())
    for(const bay of stations){
      const near=players.some(p=>(p.x-bay.x)**2+(p.z-bay.z)**2<225**2)
      if(!bay.worker){
        if(!near)continue
        const pos={...bay.path[0],yaw:Math.PI,y:0,next:1}
        if(!world.free({},pos,null,.55))continue
        const worker=npc('ped',pos,bay.path)
        worker.id='n'+bay.id
        worker.job=bay.job
        if(bay.job==='commuter')worker.variant=12+worker.variant%12
        worker._.district='airport'
        bay.worker=worker
      }
      const n=bay.worker
      n._.asleep=!near&&!!n.hp&&!n.hit&&!n._.fear
    }
  }
}
