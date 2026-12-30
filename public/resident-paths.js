import {campusWalks} from './campus.js'
import {halls} from './arcade.js'

// These routes also reserve walking space before trees and furniture are
// installed. The server alone attaches room state and actual market stalls.
export function districtPaths(circuits,decor){
  const lanes=circuits.slice()
  function local(tag,x,z,dx,dz,job){
    const walk=[{x:x-dx,z:z-dz},{x:x+dx,z:z-dz},{x:x+dx,z:z+dz},{x:x-dx,z:z+dz}]
    lanes.push({tag,x,z,walk,job})
  }
  // Passenger check-in walk and the service passage between hangars.
  // Keep both outside the tow-out lanes leading to the runways.
  local('airport',463,-700,124,1.5,'airport')
  local('airport',745,-716,2,14,'airport')
  local('station',44,-498,25,3,'commuter')
  local('station',79,-557,8,11,'clerk')
  local('mountain',856,929,75,2,'hiker')
  local('park',-238,183,4,61,'courier')
  local('hills',-782,-718,38,3,'commuter')
  local('market',-512,-430,5,26,'courier')
  local('market',-392,-528,5,26,'courier')
  local('port',-271,686,4,26,'port')
  for(const z of [568,746])local('port',-209,z,1,14,'port')
  local('industry',718,325,10,1,'port')
  local('express',-472,2,11,4,'courier')
  for(const {z} of [{z:-720},{z:-384},{z:365},{z:780}])local('park',-101,z,1,15,'ped')

  // Short shopfront routes supplement the main pavement circuits. A new
  // service lane wakes within the maximum precision sightline, just like
  // all other residents. Its two people use the normal damage and AI paths.
  for(const {x,z,label} of decor)if(label?.startsWith('士林')){
    const bank=(Math.abs(x+z)%3===0?1:-1)
    local('market',x+bank*7.5,z-30,.52,17,'courier')
    local('market',x-bank*5.75,z-30,1.6,23,'commuter')
  }
  for(const [tag,x,z,dx,dz,job] of [
    ['cinema',-640,80,21,1,'courier'],['cinema',-674,48,1.83,22,'commuter'],
    ['office',682,-147,1.35,31,'commuter'],['office',632,-202,26,1,'courier'],
    ['hills',-810,-721,12,1,'hiker'],['home',339,735,21,.91,'commuter'],
    ['industry',745,298,28,.8,'port'],['industry',778,252,.7,22,'courier'],
    ['park',-236,256,.78,17,'hiker'],['mountain',704,584.6,35,.45,'hiker'],
    ['port',-241,753,.8,27,'port'],['station',54,-504,22,.72,'commuter']
  ])local(tag,x,z,dx,dz,job)

  // District jobs have the same room-local state, fear, respawn and activation
  // bands as traffic. Waypoints may cross an upper deck or reverse at a pier.
  function shift(tag,job,x,z,u,v,action,level=0){
    lanes.push({x,z,tag,job,action,level,walk:[{x,z},{x:u,z},{x:u,z:v},{x,z:v}]})
  }
  lanes.push(...campusWalks)
  for(const [x,z,u,v] of [
    [119,-504,129,-502],[134,-507,140,-505],[152,-507,158,-505],
    [163,-504,173,-502],[129,-496,161,-494],[18,-503,32,-501],
    [53,-503,64,-501]
  ])shift('beiping','campaigner',x,z,u,v,'wave')
  shift('arena','attendant',417,204,447,206,'wave')
  shift('arena','visitor',412.5,213,451.5,267,'cheer',5.5)
  shift('office','engineer',624,-182,649,-180,'check')
  shift('industry','engineer',692,209,698,211,'check')
  shift('port','sailor',-244,574,-242,604,'check')
  shift('cinema','attendant',-654,30,-626,32,'wave')
  // Customer aisles alongside the paired rows of food carts.
  shift('cinema','visitor',-681,56,-679,66,'chat')
  shift('cinema','visitor',-606,55,-599,59,'photo')
  // Snack streets and photo stops. Keep the queue squares clear.
  for(const [x,z,u] of [[8,-741,16],[24,-742,32],[-48,-817,-40],[-24,-817,-16],
    [72,-817,80],[88,-817,96],[48,-877,56],[64,-877,72],[145,-871,153],[161,-871,169]]){
    shift('parkland','visitor',x,z,u,z+1.6,'chat')
  }
  for(const [x,z,u] of [[6,-734,30],[-44,-753,-26],[-26,-806,2],[32,-799,58],
    [20,-833,40],[50,-833,74],[111,-813,139],[137,-844,153],[40,-891,58],[78,-897,108],[144,-867,163],[159,-854,167],[153,-842,164]]){
    shift('parkland','student',x,z,u,z+1.5,x%4?'photo':'cheer')
  }
  shift('parkland','attendant',20,-825,60,-823,'wave')
  shift('parkland','visitor',91,-817,142,-815,'cheer')
  shift('parkland','student',5,-787,36,-785,'photo')
  shift('parkland','visitor',-68,-686,-38,-684,'chat')
  shift('parkland','attendant',110,-834,141,-832,'wave')
  for(const {cx,cz} of halls){
    const tag=cx< -100?'cinema':'parkland'
    shift(tag,'attendant',cx+13,cz+12.5,cx+15,cz+13.5,'counter')
    shift(tag,'visitor',cx-15,cz-4,cx+15,cz+7,'cheer')
  }
  return lanes
}

export function streetPaths(decor,regionAt,atStall){
  const {PI}=Math
  // Every stop is a physical pavement point. A shared schedule contains
  // coordinates only. Staff, queue order, inventory and pauses belong to a room.
  const itineraries=[]
  function trip(tag,work,count,points){
    const path=points.map(([x,z,stop='',yaw=0])=>({x,z,stop,yaw}))
    itineraries.push({tag,work,count,path,x:path[0].x,z:path[0].z})
  }
  function circuit(tag,work,count,x,z,u,v,first,last){
    trip(tag,work,count,[[x,z,first,PI],[u,z],[u,v,last,0],[x,v]])
  }
  circuit('station','commute',4,41.35,-492,44.65,-537,'wait','check')
  circuit('station','friends',2,46,-496,48,-503,'meet','wait')
  circuit('office','commute',3,681,-201,689,-210,'check','wait')
  circuit('office','friends',2,685,-203,686.7,-207,'meet','check')
  circuit('cinema','friends',2,-636,19,-634.3,23,'meet','wait')
  circuit('cinema','browse',3,-632,19.6,-618,24.5,'browse','wait')
  circuit('hills','friends',2,-820,-713,-818.2,-702,'meet','wait')
  circuit('hills','browse',2,-816,-718,-812,-706,'browse','check')
  circuit('home','friends',2,348,739,349.8,742,'meet','wait')
  circuit('home','browse',2,345,735,357,737,'check','browse')
  circuit('park','run',3,-246,204,-243.5,258,'stretch','rest')
  circuit('park','run',2,-269,208,-266.5,239,'rest','stretch')
  circuit('park','run',2,-106,-752,-104.5,-731,'stretch','rest')
  circuit('mountain','run',2,663,584.7,685,586.4,'stretch','rest')
  circuit('mountain','friends',2,672,588,673.8,591,'meet','rest')
  circuit('express','run',2,-435,-751,-433,-723,'stretch','rest')
  // Enter through the open eight-metre factory portal. Keep the transfer
  // loop away from the arterial road, including during the change of shift.
  circuit('industry','cargo',3,718.5,278,721.5,252,'load','unload')
  circuit('industry','cargo',3,727,296.5,745,298.3,'load','unload')
  circuit('industry','cargo',2,753,265,756,274,'load','unload')
  circuit('port','cargo',3,-230,742,-226,754,'load','unload')
  circuit('port','cargo',2,-209,739,-207.4,753,'unload','load')
  circuit('airport','commute',3,402,-698.3,437,-696.4,'wait','check')
  circuit('airport','friends',2,440,-698.1,441.8,-695.6,'meet','check')
  for(const a of decor)if(a.label?.startsWith('士林')){
    const main=a.x===-512&&a.z===-402
    for(const [side,offset] of main?[[-1,22],[1,30],[-1,14]]:[[1,30]]){
      const z=a.z-offset,x=a.x
      const booth=atStall(x+side*11,z)
      const {x:line}=booth.customer
      trip('market','stall',4,[[line,z],[line,z],[line-side*1.48,z],[line-side*2.96,z],
        [line,z+2.22],[x+side*2.55,z+2.22],[x+side*2.55,z-2.72]])
      itineraries.at(-1).booth=booth
    }
  }

  // Secondary streets use short, individually surveyed pavements, including
  // the far edges of the city. Alternate private errands and pairs of neighbours.
  for(const [tag,streets] of Object.entries({
    cinema:[[-659,47,-656.9,58],[-970,118,-968,128],[-815,208,-805,210],[-591,242,-589,252]],
    home:[[344,733,346,742],[-747,346,-745,356],[411,899,421,901],[61,948,71,950],[20,770,30,772],
      [244,584,246,594],[458,636,468,638],[566,737,568,747]],
    hills:[[-795,-725,-793,-719],[-735,-884,-733,-874],[-934,-664,-932,-654],[-948,-946,-946,-936]],
    // Pass inside the two visible lookout sign posts at (938/946,912).
    mountain:[[939,905,941,917],[698,749,700,759],[850,693,852,703],[889,899,891,909]],
    office:[[914,-37,916,-27],[430,-72,432,-62],[428,-523,430,-513],[780,-457,782,-447],[854,-612,856,-602]],
    station:[[176,-720,178,-710],[28,-926,30,-916]],
    park:[[-328,-146,-326,-136],[-300,-270,-298,-260],[-230,-534,-228,-524],[-272,316,-270,326],[-246,224,-244,236]],
    industry:[[913,457,915,467],[914,202,916,212],[787,376,789,386],[517,209,527,211]],
    port:[[-228,660,-226,670],[-226,590,-224,600],[-391,777,-389,787],[-540,655,-538,665]]
  })){
    streets.forEach(([x,z,u,v],i)=>{
      if(tag==='industry'||tag==='port')circuit(tag,'cargo',2,x,z,u,v,'load','unload')
      else if(tag==='park')circuit(tag,'riverside',2,x,z,u,v,'watch','stretch')
      else if(i%2)circuit(tag,'errand',1,x,z,u,v,'collect','return')
      else circuit(tag,'neighbours',2,x,z,u,v,'meet',tag==='mountain'?'watch':'wait')
    })
  }
  for(const z of [-632,-159,228,595])circuit('express','shelter',2,-444,z,-442,z+21,'rest','wait')
  circuit('airport','traveller',3,414,-702,433,-700,'hail','depart')
  // Beneath A8's enclosed skybridge, between supports rather than on the ramp.
  circuit('airport','traveller',2,328.7,-689,330.6,-696,'hail','depart')
  // A porter brings a package to the transfer point. A second worker must
  // actually meet the first before carrying that same load to its destination.
  for(const [tag,x,z] of [['industry',710,249],['port',-246,752]]){
    trip(tag,'relay',2,[[x,z,'load'],[x+6.6,z,'send'],[x+7.9,z,'receive'],[x+14,z,'unload']])
  }
  // Append rather than interleave: existing nLife-<route>-<actor> identities survive.
  addRounds(itineraries,regionAt)
  return itineraries
}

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
function addRounds(routes,regionAt){
  for(const [work,streets] of Object.entries(pavements)){
    for(const [i,[x,z,u,v]] of streets.entries()){
      const tag=regionAt(x,z).tag,short=u-x<v-z
      const path=[{x,z},short?{x:u,z}:{x,z:v},{x:u,z:v},short?{x,z:v}:{x:u,z}]
      const pair=work==='porch'||work==='arcade'||work==='bus'||(i%3===0&&work!=='kitchen')
      routes.push({tag,work,path,x,z,count:pair?2:1,uniform:workwear[work]})
    }
  }
}
