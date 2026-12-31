// Coordinates for the three above-ground floors. Solids use the exact
// footprint of the fixtures. Small instruments are drawn at close range.
const dark=0x192536,steel=0x52657b,gold=0xf0ad43,blue=0x6ee2fd,white=0xc8d7d9
// On the narrow side aisles a standing visitor sees the instrument base first.
// Recessed service doors frame a plan view of the craft or the antenna feed.
function serviceFace(k,x,y,z,side,dish){
 const face=x+5.025*side
 const trim=(offset,h,w,height,color,lit=false)=>{
   const draw=lit?k.light:k.detail
   const depth=color===dark?.031:.058
   draw(face+side*depth,y+h,z+offset,.038,height,w,color)
 }
 k.detail(face,y+1.08,z,.045,1.78,9.62,steel)
 trim(0,1.08,3.56,1.56,dark)
 for(const s of [-1,1]){
   trim(3.29*s,1.08,2.72,1.56,dark)
   for(let j=0;j<4;j++)trim(3.29*s,.65+j*.19,2.13,.07,steel)
   trim(2.56*s,1.57,.58,.065,gold,true)
   trim(3.61*s,1.57,1.26,.065,blue,true)
 }
 if(dish){
   for(let i=-6;i<=6;i++)trim(i*.18,.76+i*i*.014,.17,.085,blue,true)
   trim(0,1.12,.055,.72,white,true)
   trim(0,1.55,.22,.14,gold,true)
   trim(0,.57,.58,.09,white,true)
 }else{
   for(let i=-7;i<=7;i++)trim(i*.17,1.23-Math.abs(i)*.065,.172,i===0?.95:.25,blue,true)
   trim(0,.72,.92,.09,white,true)
   trim(0,1.7,.12,.09,gold,true)
 }
}
export function workshops(y,solid,k){
 const block=(x,h,z,w,height,d,c=steel)=>{
   solid(x,y+h,z,w,height,d,c)
 }
 const light=(...args)=>k?.light(...args),detail=(...args)=>k?.detail(...args)
 if(k){
   // Recessed industrial panels. Trim is on the inside of each slab.
   for(let i=-3;i<=3;i++){
     const h=y+6.49,z=-1444+i*10
     k.box(1560,h,z,69,.28,.64,steel)
     for(const s of [-1,1]){
       k.box(1560+s*9,h-.23,z,13,.23,.53,dark)
       k.light(1560+s*9,h-.36,z,11,.06,.28,0xc7e4ff)
       k.box(1560+s*33.97,y+3.35,z,.35,6.2,.39,steel)
     }
     k.box(1560,y+.014,z,69,.021,.054,dark)
     k.box(1560+i*10,y+.014,-1444,.054,.021,79,dark)
   }
   for(const s of [-1,1])for(let j=0;j<14;j++){
     const x=1560+s*4.2,z=-1480+j*5.5
     k.box(x,y+.035,z,.28,.04,5.48,dark)
     k.light(x,y+.06,z,.095,.035,4.4,y===7?gold:blue)
     k.detail(x,y+.067,z+2.42,.21,.035,.16,white)
   }
 }
 if(!y){
   // Passenger screening and parcel inspection flank the public aisle.
   for(const s of [-1,1]){
     const x=1560+3.35*s
     block(x,1.96,-1413,.52,3.92,1.6,dark)
     light(x-s*.28,1.9,-1413,.049,3.34,1.26,blue)
     block(1560+8*s,.64,-1413,5.64,1.28,2.22)
     for(let i=-3;i<=3;i++)detail(1560+8*s+i*.66,1.32,-1413,.36,.09,2.21,dark)
   }
   block(1560,3.98,-1413,7.22,.35,1.62)
   block(1538,4.67,-1406.32,7.56,3.02,.42,dark)
   for(let j=0;j<7;j++){
     const x=1530+j*2.1
     block(x,1.58,-1406,1.93,3.16,1.06,dark)
     detail(x,1.51,-1406.59,1.75,2.93,.12,steel)
     light(x+.61,1.67,-1406.68,.13,.19,.061,j===3?gold:blue)
   }
   block(1537,.66,-1414,10,1.32,1.5,dark)
   for(const x of [1534,1537,1540]){
     detail(x,1.76,-1414,1.2,.88,.15,steel)
     light(x,1.81,-1413.91,1.04,.64,.04,blue)
     detail(x,1.36,-1413.5,.22,.04,.34,gold)
   }
   block(1582, .88,-1416,13,1.76,3.12,dark)
   for(let j=0;j<4;j++){
     const x=1534+j*3.17
     block(x,.68,-1468,2.83,1.36,3.2,dark)
     for(const s of [-1,1])detail(x+.89*s,.71,-1468,.17,1.44,3.22,gold)
     k?.round(x,1.62,-1468,2.28,.52,2.28,steel)
     k?.round(x,1.96,-1468,1.73,.16,1.73,blue)
   }
   for(const z of [-1474,-1460,-1446]){
     block(1585,1.03,z,11,2.06,2.2,steel)
     for(let j=-3;j<=3;j++)detail(1585+j*1.36,1.01,z+1.11,.93,1.56,.13,dark)
   }
 }else if(y===7){
   // Short banquettes, serving counter and a clear route to the flight rig.
   for(const x of [1531,1538])for(const z of [-1410,-1417,-1424]){
     block(x,.49,z,3.76,.98,1.8,0x965a3c)
     for(const s of [-1,1]){
       block(x,.37,z+1.38*s,3.63,.74,.72,0x166477)
       detail(x+s,y+1.016,z,1.19,.072,.81,dark)
       k?.round(x+s,y+1.11,z,.62,.15,.62,white)
       k?.round(x+s+.5,y+1.22,z,.21,.43,.21,gold)
     }
   }
   block(1583,.53,-1433,8,1.06,2.24,dark)
   for(let i=0;i<5;i++){
     const u=1580+i
     detail(u,y+1.12,-1433,.88,.11,1.18,white)
     for(let j=0;j<3;j++)detail(u,y+1.19,-1433+j*.24,.71,.04,.09,dark)
   }
   block(1586,1.37,-1439,.98,2.74,.68,steel)
   light(1586,y+1.71,-1438.61,.55,.8,.079,gold)
   detail(1586,y+1.76,-1438.56,.27,.31,.04,dark)
   // Optical rail. Both the prism and its stops sit within this solid glass hood.
   const rail=1589
   block(rail,.56,-1468,8.4,1.12,1.82,dark)
   block(rail,1.98,-1468,8.4,1.72,.18,steel)
   for(const face of [-1,1]){
     const z=-1468+.14*face
     for(const s of [-1,1]){
       k?.beam(rail+s*.82,y+1.35,rail,y+2.68,z,.084,white)
       detail(rail+s*3.71,y+2,z,.26,1.64,.17,dark)
     }
     k?.beam(rail-.82,y+1.35,rail+.82,y+1.35,z,.084,white)
     light(rail-1.8,y+2,z,3.63,.046,.09,white)
     for(const i of [-1,0,1]){
       const c=i<0?0xff6639:i?0x8c89ff:blue
       k?.beam(rail,y+2,rail+3.66,y+2+i*.63,z+.061*face,.046,c)
       light(rail+3.6,y+2+i*.63,z+.1*face,.15,.15,.1,c)
     }
   }
   // Cabinet-mounted optical diagram, facing south above the drawer handles.
   block(1581,4.31,-1477.34,7.6,2.9,.37,dark)
   for(const side of [-1,1])light(1581+side*3.68,y+4.31,-1477.13,.06,2.65,.025,blue)
   for(let j=-3;j<=3;j++){
     const u=1581+j*2.7
     block(u,1.43,-1478,2.51,2.86,1.71,dark)
     for(let i=0;i<6;i++){
       detail(u,y+.25+i*.45,-1477.1,2.24,.35,.16,steel)
       detail(u,y+.26+i*.45,-1476.99,.69,.11,.11,white)
     }
   }
   for(const x of [1534,1541]){
     block(x,.64,-1464,4.8,1.28,8,dark)
     for(const s of [-1,1])for(let j=-2;j<=2;j++){
       const v=-1464+j*1.33
       detail(x+s,y+1.74,v,.096,.91,.096,white)
       k?.round(x+s,y+2.2,v,.63,.23,.63,steel)
       light(x+s,y+2.36,v,.63,.095,.112,blue)
     }
   }
 }else if(y===14){
   for(const x of [1536,1583])for(const z of [-1413,-1421,-1429]){
     block(x,.6,z,11.4,1.2,2.12,dark)
     for(let j=-2;j<=2;j++){
       const u=x+j*2.11
       block(u,1.88,z-.65,1.98,1.36,.18,steel)
       detail(u,y+1.93,z-.54,1.84,1.04,.05,dark)
       if(x<1560){
         for(let l=0;l<14;l++){
           const a=l*Math.PI/7
           detail(u+.45*Math.sin(a),y+1.93+.45*Math.cos(a),z-.49,.051,.051,.03,white)
         }
         k?.beam(u,y+1.93,u+.41*Math.sin(j+z),y+1.93+.41*Math.cos(j+z),z-.48,.04,blue)
         light(u+.13*j,y+1.75,z-.47,.064,.064,.06,gold)
       }else{
         // Binocular viewers overlooking the production floor.
         for(const s of [-1,1]){
           detail(u+s*.26,y+1.92,z-.32,.47,.45,.48,dark)
           light(u+s*.26,y+1.92,z-.064,.29,.24,.05,blue)
         }
       }
       detail(u,y+1.26,z+.43,1.21,.13,.37,steel)
     }
   }
   for(const x of [1537,1583]){
     block(x,1.06,-1466,10,2.12,10,dark)
     if(k)for(const side of [-1,1])serviceFace(k,x,y,-1466,side,x>1560)
     // Repeat the flight trace or antenna strength on the plinth, at eye level.
     for(const s of [-1,1]){
       const z=-1466+s*5.04
       detail(x,y+1.11,z,9.56,1.53,.078,steel)
       detail(x,y+1.12,z+s*.06,8.95,1.23,.065,dark)
       for(let i=0;i<=20;i++){
         const a=(i-10)/10,u=x+4.11*a
         detail(u,y+.64,z+s*.108,.04,i%5?.075:.18,.031,white)
         if(x>1560){
           const h=.075+.77*Math.exp(-8*a*a)*(.88+.12*Math.cos(20*a))
           light(u,y+.8+h*.5,z+s*.11,.14,h,.042,i===10?gold:blue)
         }else if(i<20){
           const path=t=>y+1.17+.32*Math.sin(4*t)+.1*Math.sin(9*t)
           k?.beam(u,path(a),u+.411,path(a+.1),z+s*.12,.045,blue)
           if(i%5===0)light(u,path(a),z+s*.13,.104,.104,.07,gold)
         }
       }
     }
     if(x>1560){
       // Stepped parabolic reflector, with the receiver suspended over the focus.
       for(let i=0;i<6;i++)k?.round(x,y+2.3+i*.32,-1466,1.8+i*.96,.34,1.8+i*.96,i%2?steel:white)
       for(const s of [-1,1])k?.beam(x+3*s,y+4,x,y+5.67,-1466,.14,dark)
       light(x,y+5.63,-1466,.46,.32,.46,blue)
     }else for(let i=0;i<32;i++){
       const a=i*Math.PI/16
       k?.arc(x+4.5*Math.sin(a),y+2.19,-1466+4.5*Math.cos(a),.73,.13,.17,i%4?blue:gold,a)
       light(x+3.3*Math.sin(2*a),y+3.12+.73*Math.sin(a),-1466+2.87*Math.cos(3*a),.17,.13,.2,i===8?gold:blue)
       if(i%8===0)detail(x+3.3*Math.sin(2*a),y+2.36,-1466+2.87*Math.cos(3*a),.1,.48,.1,white)
     }
   }
 }
}
