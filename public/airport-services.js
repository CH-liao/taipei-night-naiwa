// Service islands are outside the A/B stands, taxiways and helicopter circles.
export const airportServices=[]
function island(x,z,part){
  airportServices.push({kind:'apronService',x,y:0,z,part})
}
for(const x of [352,394,436,478,520])island(x,-696,'gate')
for(const x of [717,774,831,888])island(x+16,-701,'shop')
for(const x of [361,445,529,613])island(x+14,-731,'tug')
for(const z of [-882,-858,-834,-810,-786])island(1096,z,'gate')
for(const x of [1036,1156,1276,1396])island(x,-760,'tug')

export function renderService({x,z,part},{box,detail,light}){
  const steel=0x36475a,white=0xd2dbe0,orange=0xff8b20
  const b=(u,y,v,w,h,d,c)=>box(x+u,y,z+v,w,h,d,c)
  if(part==='shop'){
    for(const u of [-2,0,2])b(u,1.4,0,.12,2.8,1,steel)
    for(const y of [.16,1.3,2.5]){
      b(0,y,0,4.2,.12,1.1,orange)
      for(let i=0;i<4;i++)detail(x+i-1.5,y+.36,z,.79,.61,.8,i%2?white:0x34788d)
    }
    b(0,.54,-1.4,2.3,1,.8,0xb43c29)
    for(let i=0;i<4;i++)detail(x,.32+i*.18,z-1.81,2,.04,.04,steel)
  }else if(part==='gate'){
    for(const u of [-4,4])b(u,1.6,0,.12,3.2,.15,steel)
    b(0,3.2,0,9,.21,2.9,0x2d7589)
    light(x,3,z-.85,7,.08,.11,0xf8eed5)
    b(-2,.55,0,2.3,1.1,1,white)
    b(-2,1.34,0,.64,.4,.15,steel)
    for(let i=0;i<4;i++){
      b(i,.49,0,.82,.14,.8,0x417392)
      b(i,.85,.35,.82,.68,.12,0x417392)
      detail(x+i,.21,z,.12,.43,.4,steel)
    }
  }else{
    b(-1.9,.63,0,2.6,.73,1.45,orange)
    b(-1.6,1.29,0,1.34,.79,1.34,0x265064)
    b(-1.6,1.74,0,1.56,.12,1.52,white)
    light(x-1.6,1.9,z,.21,.21,.21,orange)
    b(1.3,.42,0,3.8,.17,1.2,steel)
    for(let i=0;i<4;i++)b(.4+i*.71,.91,0,.64,i%2?.8:.69,1,[0xb64537,0x336289,0x198b7c,0x704d42][i])
    for(const u of [-2.76,-1,.32,2.65])for(const v of [-.69,.69])detail(x+u,.3,z+v,.56,.56,.23,0x1b222d)
  }
  for(const u of [-5,5]){
    detail(x+u,.06,z,.48,.12,.48,steel)
    detail(x+u,.32,z,.26,.48,.26,orange)
    detail(x+u,.58,z,.16,.13,.16,white)
  }
}
