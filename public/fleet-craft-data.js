// Local frame: +Z forward, Y at contact plane or waterline. Flight and seat
// solvers, the server and the cockpit meshes consume the same definitions.
const pair=(x,y,z)=>[[-x,y,z],[x,y,z]]
function craft(name,w,d,height,seatOffsets,hp,speed,mass,price,tint,ability,extra={}){
  const [x,seatY,seatZ]=seatOffsets[0]
  return {name,w,d,height,seatOffsets,seatX:Math.abs(x),seatY,seatZ,seats:seatOffsets.length,
    hp,speed,mass,price,tint,ability,...extra}
}
export const newCraft={
  stealth:craft('隱形戰機',9.8,8.6,2.34,[[0,.54,1.59]],310,76,3980,332000,0x373b48,
    '飛翼巡航，縮短敵方鎖定距離',{runway:true}),
  gunship:craft('武裝直升機',4.6,9.2,3.34,[[0,1.3,.52],[0,.76,2.33]],490,34,3310,235000,0x555930,
    '串列雙座，副駕協同瞄準'),
  bizjet:craft('私人噴射機',11.2,13.6,4.28,[...pair(.43,1.02,3.38),...pair(.53,1,.64),...pair(.53,1,-1.12)],
    420,65,6930,262000,0xf4f5f7,'六座長程巡航，停妥可開艙門',{runway:true}),
  tandem:craft('運輸直升機',3.64,11.8,4.35,[...pair(.55,1.02,3.88),...pair(.88,.87,1.1),...pair(.88,.87,-.4),...pair(.88,.87,-1.9)],
    610,26,8910,193000,0x5a5e45,'雙旋翼，後艙門裝卸貨物'),
  vtol:craft('垂直起降戰機',7.6,6.3,2.81,[[0,.52,.84]],295,61,2200,296000,0xf7f5ec,
    '涵道風扇轉向，懸停與巡航切換'),
  skycar:craft('飛行超跑',2.17,4.78,1.65,pair(.39,.216,-.02),245,54,1690,317000,0xff640c,
    '公路行駛，展翼後可垂直起飛',{span:6.5}),
  jetpack:craft('噴射背包',1.02,1.12,1.85,[[0,.018,.078]],105,20,136,49000,0xd8dde7,
    '穿戴飛行，著陸回充，耗盡自動緩降'),
  maglev:craft('磁浮機車',.86,2.78,1.38,[[0,.66,-.19]],175,49,293,78000,0xd0d8e4,
    '無輪轂磁環貼地滑行，煞車側漂'),
  jetski:craft('水上摩托車',1.23,3.2,1.4,[[0,.69,-.16]],165,28,316,24000,0xcbfa15,
    '噴流急彎，高速跳浪',{marine:true}),
  yacht:craft('豪華遊艇',5.4,17.6,6.9,[...pair(.6,3.87,.88),...pair(1.45,1.58,.36),...pair(1.45,1.58,-1.56),...pair(1.5,1.58,-5.46)],
    820,14,37600,376000,0xfafafa,'三層甲板，八座遠航',{marine:true}),
  catamaran:craft('競速快艇',3.68,8.2,1.85,pair(.39,.31,-.23),235,46,1530,108000,0x1041ae,
    '雙體滑航與高速跳浪',{marine:true}),
  sub:craft('潛水艇',3.62,5.48,2.64,pair(.4,.41,1),425,12,3670,146000,0xffb019,
    '蹲下潛航，跳躍上浮，鬆開定深',{marine:true})
}

// The glass triangles are shared by renderer, bullet sweeps and shards.
const {sin,cos,PI}=Math
const sweep=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const domes={
  stealth:[.59,1.02,1.08,-.46,3.39],
  vtol:[.566,1.02,1.114,-1.16,2.66],
  skycar:[.974,.769,.835,-1.58,1.55],
  catamaran:[.85,.837,.97,-2.11,1.54]
}
// [half width, sill, height, rear edge, front edge, rake, bow]
export const cabins={
  gunship:[[.54,1.26,1.03,1.16,3.52,.784,.203],[.536,1.83,.967,-.58,1.56,.61,.156]],
  bizjet:[[1.06,1.693,.936,2.623,4.87,.748,.332]],
  tandem:[[1.38,1.32,1.317,2.697,5.417,.68,.346]],
  yacht:[[2.22,1.94,1.499,-4.79,3.901,.802,.73],[1.826,4.25,1.407,-3.932,2.39,.601,.647]]
}
export const portLayout={
  bizjet:{count:10,x:1.084,y:1.965,ry:.17,rz:.116,z:1.344,spacing:.446},
  tandem:{count:5,x:1.474,y:1.987,ry:.247,rz:.241,z:1.74,spacing:1.153}
}
export function fleetPanes(kind,pane){
  const panes=[]
  if(domes[kind]){
    const [w,y,height,tail,nose]=domes[kind]
    // Side-by-side buckets need a broad roof at the outer head positions.
    const arch=kind==='skycar'?.205:kind==='catamaran'?.24:.82
    panes.push(pane(sweep(22,t=>sweep(16,k=>{
      const f=PI*(k-.5),r=sin(t*PI)**(kind==='skycar'?.434:.58)
      return [w*sin(f)*r,y+height*r*cos(f)**arch,tail+t*(nose-tail)]
    }))))
  }else if(kind==='sub'){
    panes.push(pane(sweep(12,t=>sweep(28,k=>{
      const a=t*PI*.5,r=1.088*cos(a)
      return [r*sin(k*PI*2),1.02+r*cos(k*PI*2),1.641+1.086*sin(a)]
    }))))
  }else if(cabins[kind]){
    for(const [w,y,height,back,z,rake,bow] of cabins[kind]){
      panes.push(pane(sweep(5,t=>sweep(12,k=>{
        const f=2*k-1
        return [f*w*(1-.2*t),y+height*t,z-rake*t+bow*(1-f*f)]
      }))))
      for(const s of [-1,1])panes.push(pane(sweep(5,t=>[
        [s*w*(1-.2*t),y+height*t,back+.166*t],
        [s*w*(1-.2*t),y+height*t,z-rake*t]
      ])))
    }
    if(kind==='bizjet'||kind==='tandem'){
      const {count,x,y,ry,rz,z,spacing}=portLayout[kind]
      for(const s of [-1,1])for(let j=0;j<count;j++){
        const at=z-spacing*j
        panes.push(pane([sweep(15,t=>[s*x,y+ry*sin(2*t*PI),at+rz*cos(2*t*PI)])],true))
      }
    }
  }
  return panes
}

// Convex approximations leave the pilot and each pane exposed. Thin flight
// surfaces are tested separately so a missed wing is not a hit on the cabin.
export function fleetHull(kind,box,oval,deploy=0){
  switch(kind){
    case 'stealth':
      box(1.49,.31,1.02,-3.85,2.97)
      oval(0,.748,2.97,.736,.279,1.31)
      for(let j=0;j<12;j++)box(1.7+j*.73,.62,.92,-3.85+.04*j,2.85-.453*j)
      for(const s of [-1,1])box(.15,1,2.3,-4.26,-2.12,s*1.55)
      break
    case 'gunship':
      oval(0,1,2,.548,.34,2.57)
      box(1.26,.63,1.82,-1.991,1.21)
      oval(0,1.8,-1.18,.715,1.095,1.22)
      box(4.57,1.24,1.42,-1.56,-.04)
      box(.357,1.47,1.8,-4.461,-1.73)
      break
    case 'bizjet':
      oval(0,1.15,.85,1.1,.57,5.92)
      box(1.9,2.6,2.81,-2.71,4.12)
      for(const x of [-1.702,1.702])oval(x,2.19,-3.99,.497,.497,1.27)
      for(let j=0;j<8;j++)box(1.9+1.33*j,.68,.837,-2.18-.227*j,.985-.492*j)
      box(.18,2.1,4.205,-6.56,-4.73)
      break
    case 'tandem':
      box(3.61,.42,1.26,-4.985,4.78)
      box(2.71,2.65,3.03,-5.113,4.932)
      box(2.74,.85,2.61,-5.76,-4.67)
      break
    case 'vtol':{
      oval(0,.727,0,1.05,.44,3.147)
      // The bearings slide up as the duct rotates clear of the tarmac.
      const q=sin(deploy*PI*.5)**2
      for(const x of [-2.447,2.447])oval(x,1.109+.32*q,-.491,1.35,
        Math.sqrt(.177+1.646*q),Math.sqrt(1.823-1.646*q))
      break
    }
    case 'skycar':
      box(2.16,.122,.755,-2.27,2.208)
      if(deploy>.01)box(2.16+4.34*deploy,.714,.899,-1.97,-.651)
      break
    case 'jetpack':
      box(.57,.2,1.63,-.479,-.161)
      for(const x of [-.379,.379])oval(x,.95,-.111,.13,.624,.159)
      break
    case 'maglev':
      box(.49,.321,.651,-.817,.72)
      for(const z of [-.963,.963])oval(0,.417,z,.139,.421,.421)
      break
    case 'jetski':
      oval(0,.177,0,.608,.274,1.592)
      box(.451,.31,.697,-1.206,.352)
      break
    case 'yacht':
      box(5.32,-.592,1.451,-8.53,4.312)
      oval(0,.491,4.213,2.616,.901,4.572)
      box(4.64,3.393,3.962,-5.816,3.692)
      box(3.87,5.56,5.897,-4.542,2.391)
      box(1,5.842,6.87,-2.131,-1.629)
      break
    case 'catamaran':
      for(const x of [-1.273,1.273])oval(x,.165,0,.568,.508,4.09)
      box(2.24,.116,.784,-3.534,1.712)
      break
    case 'sub':
      oval(0,1.02,-.729,1.093,1.093,1.994)
      box(1.63,-.223,.319,-2.29,1.834)
      for(const x of [-1.528,1.528])oval(x,.431,-.568,.279,.279,1.53)
      break
  }
}
