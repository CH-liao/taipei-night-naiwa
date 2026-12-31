import {instrumentWall} from './eclipse-exhibits.js'
import {areas,scanGates,scanHeight,trainingGates,demoClock,samplePosition} from './eclipse.js'
const {PI,sin,cos}=Math
const ice=0x68eade,amber=0xffb752,violet=0xb189ff,rust=0xef6255,graphite=0x141c2e
const palette={
 '-8':[amber,rust,ice,violet],
 '-16':[ice,violet,amber,rust],
 '-26':[violet,amber,ice,0x4ba8ff],
 '-65':[amber,amber,violet,ice]
}

// One moving batch per experiment. Static racks, floor inlays, door trim
// and recessed lighting share the sector buffers with the rest of the lab.
export function researchRooms(a,k,motion,plates){
 const {x,y,z}=a,{box,round,light,panel,arc,shared}=k
 const titles=areas.find(([h])=>h===y)
 const tones=palette[y]
 if(!tones||!titles)return
 for(const side of [-1,1])for(const sign of [-1,1]){
   const i=(sign<0?2:0)+(side>0?1:0)
   const tone=tones[i],u=x+side*8,v=z+sign*22
   const yaw=side<0?PI/2:-PI/2
   // Keep the full 4 m passage between luminous jambs.
   for(const s of [-1,1]){
     box(u,y+1.63,v+s*2.18,.85,3.26,.34,graphite)
     light(u-side*.44,y+1.74,v+s*2.18,.05,2.87,.13,tone)
     light(x+side*12,y+.028,v+1.78*s,15,.042,.105,tone)
     light(x+side*4.5,y+.032,z+sign*27,.12,.04,19,tone)
   }
   panel(u-side*.44,y+4.14,v,6.5,1.06,titles[i+1],yaw,null)
   box(u,y+3.36,v,.78,.28,5.1,graphite)
   light(u,y+3.19,v,.6,.07,3.92,tone)
   const wall=z+sign*35.26,screen=x+side*19
   instrumentWall(k,screen,y,wall,sign,tone,titles[i+1])
   for(const s of [-1,1]){
     const rack=screen+s*7.3
     for(let j=0;j<6;j++){
       box(rack,y+.37+.5*j,wall-sign*.03,3.13,.38,.12,0x46576b)
       light(rack+s,y+.37+.5*j,wall-sign*.1,.23,.09,.05,j%3?tone:rust)
     }
   }
   const bench=x+side*26,bz=z+sign*14
   for(let j=-2;j<=2;j++){
     const t=bench+j*1.22
     if(i===0){
       round(t,y+1.71,bz,.73,1.1,.73,graphite)
       round(t,y+2.21,bz,.76,.12,.76,tone)
     }else if(i===1){
       box(t,y+1.43,bz,.88,.54,.88,0x59728b)
       light(t,y+1.72,bz,.55,.08,.56,tone)
     }else if(i===2){
       for(let f=0;f<4;f++)round(t,y+1.24+f*.19,bz,1,.18,1,f===2?tone:graphite)
     }else{
       box(t,y+1.65,bz,1.15,1,1.6,graphite)
       light(t,y+1.66,bz,.15,1.02,1.61,tone)
     }
   }
   for(const h of [4.9,5.3]){
     box(x+side*20,y+h,z+sign*31,23,.23,.24,0x374962)
     light(x+side*20,y+h-.12,z+sign*31,17,.04,.07,tone)
   }
 }
 for(const side of [-1,1]){
  for(let j=-4;j<=4;j++){
    const v=z+j*8
    box(x+side*5.8,y+5.41,v,1.37,.42,7.97,graphite)
    light(x+side*5.8,y+5.17,v,.27,.09,5.2,y===-65?amber:ice)
    for(const s of [-1,1])light(x+side*5.8+s*.42,y+5.17,v,.08,.09,4.6,violet)
  }
 }
 if(y===-8){
   // Floor strips mark the full scoring volume, without blocking the freight entrance.
   for(const s of [-1,1]){
     light(1580,y+.061,-1415+2.5*s,16,.048,.073,ice)
     light(1580+s*7,y+.063,-1415,.19,.048,5,s<0?0x498cff:ice)
   }
   for(const [i,u]of scanGates.entries()){
     box(u,y+5.22,-1415,.42,.29,5.5,graphite)
     motion(k,u,y+1.62,-1415,[[0,0,0,.091,.065,5,rust],[0,0,2.49,.19,.14,.12,amber],[0,0,-2.49,.19,.14,.12,amber]],
       (m,t)=>{m.position.y=y+scanHeight(i,t)})
   }
   for(const [key,color] of [['scanHit',rust],['scanClear',ice]]){
     motion(k,1587,y+3,-1415,[[0,0,0,.28,.18,4.9,color]],(m,t)=>{m.visible=shared.lab?.[key]>t})
   }
 }
 // Synchronized beacons at every blast door, including for late arrivals.
 motion(k,x,y+3.09,z,[-1,1].flatMap(s=>[-1,1].map(d=>[s*8,0,d*22,.88,.14,3.96,rust])),(m,t)=>{
   m.visible=shared.lab?.alarm>t&&Math.sin(t*7)>-.23
 })
 if(y===-16){
   panel(1554,y+2.42,-1405.21,3.8,.8,plates.lift,PI,null)
   for(const s of [-1,1])light(1554+s*1.48,y+.039,-1407,.1,.048,2.88,amber)
   // A partial fire door leaves the south side open for evacuation.
   motion(k,1552,y+1.57,-1422.8,[[0,0,0,.38,3.14,2.36,graphite],
     ...[-1,0,1].map(s=>[0,s*.81,0,.42,.09,2.21,rust])],(m,t)=>{
     m.visible=!!shared.lab?.shutter
   })
   const glow=[]
   for(let j=0;j<18;j++){
     const a=j*PI/9
     glow.push([2.3*cos(a),2.3*sin(a),0,.72,.18,.32,j%3?amber:ice,a+PI/2])
   }
   motion(k,1534,y+3.7,-1461,glow,(m,t)=>{
     const backup=shared.lab?.backup>t
     m.rotation.y=PI/2;m.rotation.z=t*(backup?2.7:.36)
     m.scale.setScalar(backup?.76:1)
   })
   motion(k,x,y+.11,z,[
     [0,0,-17,49,.08,.24,amber],
     ...[-1,1].flatMap(s=>Array.from({length:9},(_,j)=>[s*6,2.72,-36+j*9,.29,.51,3.2,rust])),
     [24,1.6,-17,2,.16,.24,amber]
   ],(m,t)=>{m.visible=shared.lab?.backup>t})
 }
 if(y===-26){
   const samples=Array.from({length:11},(_,j)=>[j*.55,0,0,.34,.12,.12,j%3?ice:amber])
   motion(k,1534,y+2.5,-1415,samples,(m,t)=>{
     const phase=demoClock(shared.lab,t)*5%9
     m.position.x=1534+phase;m.position.y=y+2.16+.86*sin(phase*PI/9)
   })
   // The suspended timing arm, samples and the technician use one phase.
   box(1539,y+6,-1415,.69,2,.69,graphite)
   motion(k,1539,y+5,-1415,[[0,-.88,0,.25,1.98,.32,amber],
     [0,-1.9,0,.92,.26,.49,graphite],...[-1,1].map(s=>[s*.39,-2.2,0,.12,.52,.32,ice])],
     (m,t)=>{m.rotation.z=.95*sin(2*demoClock(shared.lab,t))})
   for(const [index,g] of trainingGates.entries()){
     for(let j=0;j<36;j++){
       const a=j*PI/18
       k.brace(g.x+1.86*sin(a),g.y+1.86*cos(a),g.z,.34,.22,.2,index?amber:ice,-a)
     }
     box(g.x+(index?-.9:.9),y+4.32,g.z+1.34,.19,.18,2.9,graphite)
   }
   motion(k,1548,-23,-1428,[[0,0,0,.68,.58,.55,graphite],
     [0,.93,0,.09,1.36,.11,0x536680],...[-1,1].map(s=>[s*.21,0,0,.075,.61,.58,amber])],
     (m,t)=>{const q=samplePosition(shared.lab,t);m.position.set(q.x,q.y,q.z)})
 }
}
