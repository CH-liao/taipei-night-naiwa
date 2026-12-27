import {enamel,carbon,ice,cyan,rubber,red} from './coach.js'

const {PI,sin,abs}=Math
const mix=(a,b,t)=>a+(b-a)*t
const sweep=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
// Each transverse station continues the hood into a rolled nose. The brow,
// recessed lights, inlet walls and floor share the same swept leading edge.
export function sportNose({body,kind,nose,lid,base,at,z}){
  const track=kind==='viper',electric=kind==='nova'
  const {skin,face,rail}=body
  const tip=at(nose),height=tip.h
  const start=track?.524:electric?.336:.276
  const outer=tip.u*1.006
  const position=(u,y=0,extra=0)=>{
    const t=abs(u)/outer
    return [u,height+y+(track?.043:electric?.091:.137)*t*t,
      z-.014-(track?.086:electric?.122:.161)*t**2.55+extra]
  }
  const brow=(u)=>position(u,-.018)
  const hood=lid(nose)
  const edge=skinRow=>skinRow.map(([x,y])=>[x,y,nose])
  const leading=edge(hood)
  leading.push([tip.u,tip.y-.055,nose])
  leading.unshift([-tip.u,tip.y-.055,nose])
  const row=t=>leading.map(([x,y,q])=>{
    const u=x*(1-.065*sin(t*PI))
    const [,h,d]=brow(u)
    return [u,mix(y,h,t)+.021*sin(t*PI),mix(q,d-.026,t)]
  })
  skin(enamel,[row(0),row(.42),row(.76),row(1)])
  const vent=(s,path,depth=.054)=>{
    const contour=path.map(([x,h,d])=>[s*x,h,z-d])
    const inner=contour.map(([x,h,d])=>[x*.997,h,d-depth])
    skin(carbon,contour.concat([contour[0]]).map(([x,y,q])=>[
      [x,y+.004,q,.94],[x*.997,y,q-depth,.37]]))
    face(0x090a10,inner)
    return contour
  }
  if(electric){
    skin(enamel,sweep(32,k=>{
      const u=outer*(2*k-1),[x,y,d]=brow(u)
      return [[x,y,d-.029],[x*.999,y-.071,d-.007],[x*.984,y-.152,d-.011],
        [x*.935,base+.081,d-.04],[x*.87,base+.034,d-.023]]
    }))
    for(const [color,w,q] of [[carbon,.033,-.004],[cyan,.009,.002]]){
      skin(color,sweep(32,k=>{
        const u=outer*(2*k-1)
        return [position(u,-.047+w,q),position(u,-.047-w,q)]
      }))
    }
  }else{
    const c=track?.419:.179,b=track?.394:.315
    const top=height-(track?.086:.047)
    vent(1,[[-c,top,.028],[c,top,.028],[b,base+.041,.048],[-b,base+.041,.048]])
    skin(enamel,sweep(24,k=>{
      const x=outer*(2*k-1)
      return [position(x,-.018,-.026),position(x,-.021,-.006),position(x,-.036),
        position(x,-.055,-.006),position(x,-.067,-.043)]
    }))
    for(const s of [-1,1]){
      const edge=outer*.92,x=track?.843:.776
      const corners=vent(s,[[c+.028,top-.013,.041],[edge,height+.012,.134],
        [x,base+.059,.104],[b+.053,base+.045,.062]],.069)
      // Flush diagonal perforations inside the carbon brake duct.
      for(let j=1;j<14;j++){
        const t=j/14
        const p=(i,k,f)=>corners[i].map((v,n)=>mix(v,corners[k][n],f)-(n===2?.047:0))
        const a=p(0,1,t),d=p(3,2,t*.86)
        skin(0x242738,[[a,[a[0]+s*.006,a[1],a[2]]],[d,[d[0]+s*.006,d[1],d[2]]]])
      }
      // The low outer return joins the duct surround to the wheel spat.
      skin(enamel,[[corners[1],corners[2]],[[s*outer*.995,height+.041,z-.147],[s*outer*.899,base+.019,z-.061]],
        [[s*outer*.998,height+.035,z-.172],[s*outer*.962,base+.033,z-.133]]])
      const ridge=(x,y,d)=>[s*x,y,z-d]
      skin(enamel,[
        [ridge(c-.039,top+.011,.014),ridge(c,top,.008),ridge(c+.106,top-.005,.031)],
        [ridge(b,base+.041,.042),ridge(b+.043,base+.038,.018),ridge(b+.106,base+.057,.045)],
        [ridge(b,base+.017,.068),ridge(b+.056,base+.015,.021),ridge(b+.146,base+.034,.031)]
      ])
      skin(enamel,sweep(9,t=>{
        const u=s*mix(b+.044,x,t),q=z-.022-.061*t
        return [[u,base+.053,q-.033],[u,base+.042,q],[u,base+.019,q-.008],[u,base+.013,q-.114]]
      }))
      rail(carbon,ridge(track?.214:.086,top-.009,.034),ridge(track?.257:.122,base+.024,.011),.019,.082)
      if(track){
        for(let i=0;i<2;i++)rail(carbon,ridge(.73,base+.112+i*.081,.051),
          ridge(outer+.072,base+.154+i*.083,.295),.12,.018)
      }
    }
  }
  for(const s of [-1,1]){
    // Wrap around into the wheel well with a tapering, blade-shaped corner.
    const x=s*outer
    const flank=(t,h,d=0)=>[x*t,h,z-d]
    const corner=at(nose-.108)
    skin(enamel,[
      [position(x*.993,-.025,-.026),position(x*.992,-.089,-.02),flank(.871,base+.073,.115),flank(.841,base+.028,.086)],
      [flank(1,height+.041,.165),flank(1.003,height-.046,.145),flank(.964,base+.084,.116),flank(.921,base+.032,.098)],
      [flank(1,tip.y-.032,.173),flank(1.005,tip.y-.086,.178),flank(.998,base+.088,.173),flank(.975,base+.036,.176)],
      [[s*corner.u*.974,corner.y-.034,nose-.108],[s*corner.u,corner.y-.064,nose-.108],
        [s*corner.u*.99,base+.09,nose-.108],[s*corner.u*.953,base+.039,nose-.108]]
    ])
    if(!electric){
      // Two continuous, converging light guides recessed in one dark lens.
      const lamp=(k,h,d)=>{
        const u=mix(start,outer*1.008,k)
        const p=position(s*u,h-.062+(track?.063:.076)*k,d+.009)
        p[2]-=.018*k**4
        return p
      }
      skin(0x101423,sweep(22,k=>{
        const f=.019+.036*sin(PI*k)
        return [lamp(k,f,-.016),lamp(k,f-.004,.002),lamp(k,-f,.002),lamp(k,-f,-.032)]
      }))
      for(const o of track?[.001]:[.017,-.017])skin(ice,sweep(18,t=>{
        const k=(o>0?.136:.048)+t*(o>0?.835:.817),w=(track?.017:.0115)*(.3+.7*sin(PI*t)**.6)
        return [lamp(k,o+w,.009),lamp(k,o-w,.009)]
      }))
    }else{
      skin(carbon,[[position(x*.972,-.041,.006),position(x*.997,-.038,.004)],
        [flank(.846,.276,.066),flank(.923,.271,.087)],[flank(.925,.164,.083),flank(.943,.152,.083)]])
    }
    const edge=[[0,0],[.38,.004],[.75,.033],[.929,.061],[1,.112],[1.034,.194],[1.054,.332]]
    skin(carbon,edge.map(([t,d])=>[flank(t*.935,base+.019,d+.156),flank(t,base+.021,d),
      flank(t,base-.006,d),flank(t*.95,base-.012,d+.142)]))
    skin(track?red:electric?cyan:enamel,edge.slice(2).map(([t,d])=>[flank(t,base+.023,d),flank(t,base+.029,d+.009)]))
  }
  if(electric)face(rubber,[[-.52,.177,z-.033],[.52,.177,z-.033],[.59,.138,z-.019],[-.59,.138,z-.019]])
}
