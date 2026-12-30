import {traceWall} from './rules.js'
import {scoopPoint} from './utility-kinematics.js'

// Coordinates in this module are in the same frame as the world solids.
// Height always refers to the chassis, vessel waterline or equipment tip.
const route=(name,reward,seconds,mode,kinds,points)=>({
  name,reward,seconds,steps:points.map(([name,x,z,condition={}])=>({
    name,x,z,y:condition.y??(mode==='boat'?-.52:0),mode,
    fleet:{kinds,radius:mode==='boat'?12:mode==='air'?18:9,...condition}
  }))
})
const sports=['sport','gt','viper','apex','rally','nova','f1','gt1','superbike','naked','motogp']
const stop={max:.55}
const unload={...stop,mode:1}
const run={min:7}
const fire={radius:12,tool:'hose',mode:1,max:1.5}
const pickup={...unload,tool:'pickup'}
const drop={...unload,tool:'drop'}
const busBay={...unload,tool:'door',radius:5}
const offRoad=['buggy','military','dirtbike']
const ring=y=>({tool:'ring',y,radius:16,min:5})
export const fleetContracts=[
  route('南港街頭競速',940,190,'drive',sports,[
    ['跑車或競速機車起跑',192,-73,{clock:'start'}],
    ['南港機廠前加速',192,0,run],
    ['東轉進入大道',192,96,run],
    ['松菸南彎',288,96,run],
    ['機廠東側衝線',288,-48,{...run,clock:'finish'}]
  ]),
  route('工業區計時圈',1640,240,'drive',['f1','gt1','motogp'],[
    ['F1、GT1 或競速機車起點',384,246,{clock:'start'}],
    ['北彎',384,336,{radius:13}],['北直線',576,336,{radius:13}],
    ['髮夾彎',576,192,{radius:13}],['西彎',384,192,{radius:13}],
    ['單圈終點',384,246,{clock:'finish'}]
  ]),
  route('環西高架直線加速',2160,270,'drive',['dragster'],[
    ['直線加速賽車停妥起跑',-448,-578,{...stop,y:8}],
    ['高架加速至 180 km/h',-448,-310,{y:8,min:50,clock:'start'}],
    ['高速段維持 252 km/h',-448,48,{y:8,min:70}],
    ['通過計時線',-448,310,{y:8,min:65,clock:'finish'}],
    ['按 E 展傘減速',-448,405,{y:8,mode:1,radius:22}],
    ['高架緩衝區停穩',-448,578,{...stop,y:8,radius:24}]
  ]),
  route('夜線甩尾挑戰',1290,180,'drive',['rally','viper','sport','gt'],[
    ['拉力、毒蛇、跑車或 GT 入場',192,-192],
    ['約 72 km/h 手煞轉向側滑',288,-192,{tool:'drift',radius:15}],
    ['第二彎側滑',288,-96,{tool:'drift',radius:15}],
    ['收正通過終點',192,-96,{tool:'straight',min:5}]
  ]),
  route('河岸越野跳躍',1480,235,'drive',offRoad,[
    ['巴吉、軍用越野或越野機車',-296,30],
    ['草地通過第一旗',-285,86,run],
    ['Shift + 空白鍵騰空過旗',-293,152,{tool:'jump',radius:14}],
    ['著地收穩',-287,220,{tool:'straight',min:3}]
  ]),
  route('松山飛行穿環',1980,260,'air',['jet','stealth','b2','bizjet','vtol','heli','gunship','tandem','skycar','hoverbike','ufo','hovercar'],[
    ['向東穿環・高 46 m',384,-852,ring(46)],
    ['爬升穿環・高 62 m',544,-852,ring(62)],
    ['高點穿環・高 78 m',704,-852,ring(78)],
    ['下降穿環・高 60 m',892,-852,ring(60)]
  ]),
  route('機坪空中運輸',2290,340,'air',['tandem'],[
    ['運輸直升機降落按 E 裝貨',340,-714,{...unload,land:true,load:1,tool:'cargo'}],
    ['載貨越過跑道上空',470,-807,{load:1,y:56,radius:43,air:true,tool:'carry'}],
    ['靠近東側機坪',634,-770,{load:1,y:39,radius:32,air:true,tool:'carry'}],
    ['降落關艙再按 E 卸貨',634,-714,{...unload,land:true,load:0,tool:'carry'}]
  ]),
  route('淡水河水上競速',1280,210,'boat',['jetski','catamaran','boat'],[
    ['水上摩托或快艇起航',-147,-238,{clock:'start'}],
    ['左側航標',-176,-102,run],['右側航標',-136,28,run],
    ['河心加速',-163,154,{min:10}],['燈港終點',-141,261,{...run,clock:'finish'}]
  ]),
  route('河床潛水探索',1860,285,'boat',['sub'],[
    ['潛水艇浮航出發',-152,-65,{depth:[0,1]}],
    ['按 Shift 下潛至 5 至 8 m',-152,2,{depth:[5,8],y:-7.02}],
    ['深潛 9 至 12 m',-164,92,{depth:[9,12],y:-11.02}],
    ['按 Ctrl 上浮至水面',-148,192,{depth:[0,1]}]
  ]),
  route('307 公車值勤',1360,260,'drive',['bus'],[
    ['公車西門站停穩按 E 開門',-3,-24,busBay],
    ['關門駛往西門路口',0,0,{mode:0}],
    ['沿主幹道東行',48,0,{mode:0}],
    ['東區站開門上下客',45,24,busBay],
    ['關門通過路口',48,48,{mode:0}],
    ['終點站開門',51,72,busBay]
  ]),
  route('計程車南港接駁',980,180,'drive',['taxi'],[
    ['計程車停穩按 E 接行人',3,-23,pickup],
    ['關門載客南行',0,-48,{mode:0,tool:'ride'}],
    ['載客通過信義',48,-48,{mode:0,tool:'ride'}],
    ['南港站停妥按 E 送客',192,-48,drop]
  ]),
  route('商港貨櫃配送',1790,270,'drive',['semi'],[
    ['聯結車接櫃出發',-256,723,{mode:0,tool:'cargo'}],
    ['貨櫃碼頭安檢',-256,624,{mode:0,tool:'carry'}],
    ['沿河岸南行',-256,528,{mode:0,tool:'carry'}],
    ['轉運點停妥按 E 卸櫃',-256,455,{...unload,tool:'deliver'}]
  ]),
  route('機廠消防救援',1660,240,'drive',['firetruck'],[
    ['消防車報到',192,-104],
    ['按 E 向前 9 m 射水兩秒',192,-70,fire],
    ['持續射水撲滅第二處',192,-36,fire],
    ['關閉水柱停妥待命',192,0,{...stop,mode:0}]
  ]),
  route('救護車轉診運送',1920,290,'drive',['ambulance'],[
    ['停車按 E 接轉診乘客',3,11,pickup],
    ['關門駛向東側幹道',0,0,{mode:0,tool:'ride',radius:5}],
    ['載客通過東區',192,0,{mode:0,tool:'ride'}],
    ['信義聯合醫院按 E 交接',540,0,drop]
  ]),
  route('西門工程清障',1130,210,'drive',['excavator'],[
    ['挖土機按 E 用斗尖拾取路錐',18,5.8,{mode:1,tool:'scoop',y:.18}],
    ['R 切換大臂，按 ] 提斗',18,5.8,{mode:1,tool:'lift',y:1.36}],
    ['R 切換轉台，移至東側',21.5,2.5,{mode:1,tool:'swing',y:1.36}]
  ]),
  route('信義裝甲運鈔',2210,260,'drive',['armored'],[
    ['裝甲運鈔車停穩按 E 裝鈔',192,-192,{...unload,load:1,tool:'vault'}],
    ['按 E 鎖門護送鈔箱',288,-192,{mode:0,load:1,tool:'sealed'}],
    ['安全檢查站保持鎖門停穩',384,-192,{...stop,mode:0,load:1,tool:'sealed'}],
    ['駛入信義商圈',576,-192,{mode:0,load:1,tool:'sealed'}],
    ['停妥按 E 交付鈔箱',624,-192,{...unload,load:0,tool:'sealed'}]
  ])
]
const {hypot,abs,sin,cos}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const soaking=new WeakMap()
function hose(w,v,g){
  const tip={x:v.x+9*sin(v.yaw),z:v.z+9*cos(v.yaw)}
  if(!(v.water>0&&v.deploy>=.98&&distance(tip,g)<2.65))return false
  let current=soaking.get(v)
  if(!current||current.goal!==g||current.driver!==v.seats[0]||w.time-current.last>.095){
    current={goal:g,driver:v.seats[0],start:w.time}
    soaking.set(v,current)
  }
  current.last=w.time
  return w.time-current.start>=2
}
function passenger(w,p,v,tool){
  const job=p.job
  if(!job)return false
  if(tool==='pickup'){
    let client=v.seats.slice(1).map(id=>id&&w.find(id)).find(a=>a?.role==='ped'&&a.hp)
    // Walking transfers allow a non-emergency trip without having to hurt
    // a pedestrian. The server still reserves an actual seat and actor.
    if(!client&&v.kind==='ambulance'){
      const seat=v.seats.indexOf(null,1)
      if(seat<1)return false
      for(const a of w.npcs){
        if(a.role!=='ped'||!a.hp||a.vehicle||a._.asleep||abs(a.y-v.y)>1.5||distance(v,a)>9)continue
        if(traceWall({...v,y:v.y+1},{x:a.x-v.x,y:a.y-v.y,z:a.z-v.z})<.99)continue
        w.board(a,v,seat)
        if(a.vehicle===v.id){
          client=a
          w.notice(p.id,'轉診乘客已上車')
          break
        }
      }
    }
    if(!client)return false
    job.fare=client.id
    return true
  }
  const rider=job.fare&&w.find(job.fare)
  if(!rider?.hp)return false
  if(tool==='ride')return rider.vehicle===v.id&&v.seats.includes(rider.id)
  return !rider.vehicle&&distance(rider,v)<12
}
export function acceptsFleetStop(w,p,g){
  const f=g?.fleet
  if(!f||!p?.hp||!p.vehicle||p.seat!==0)return false
  const group=g.mode==='drive'?w.vehicles:w.craft
  const v=group.find(u=>u.id===p.vehicle)
  if(!v?.hp||v.seats[0]!==p.id||v.roll||v.expired||v.sinking||!f.kinds.includes(v.kind))return false
  if(!Number.isFinite(v.x+v.y+v.z+v.speed)||distance(v,g)>f.radius)return false
  if((f.mode!=null&&+(v.mode||0)!==f.mode)||(f.load!=null&&+(v.load||0)!==f.load))return false
  if(f.min!=null&&v.speed<f.min||f.max!=null&&hypot(v.speed,v.lateral||0)>f.max)return false
  if(f.land&&(!v.grounded||abs(v.y-g.y)>.8)||f.air&&(v.grounded||v.y<12))return false
  if(f.depth){
    const depth=-.52-v.y
    if(depth<f.depth[0]-.001||depth>f.depth[1])return false
  }
  if(g.mode==='drive'&&!['lift','swing','scoop'].includes(f.tool)&&abs(v.y-g.y)>2.5)return false
  switch(f.tool){
    case 'drift':return abs(v.speed)>4&&abs(v.lateral)>1.12&&v.slip>.28
    case 'straight':return !v.lift&&abs(v.lateral)<1.3&&abs(v.spin)<.35
    case 'jump':return v.lift>.095
    case 'door':return v.deploy>.61
    case 'carry':return p.job?.carrier===v.id
    case 'deliver':
      return p.job?.carrier===v.id&&!!v.detached&&distance(v.detached,g)<14&&abs(v.detached.y-g.y)<1
    case 'cargo':
    case 'vault':
      if(!p.job||f.tool==='vault'&&!(v.deploy>.61))return false
      p.job.carrier=v.id
      return true
    case 'sealed':return p.job?.carrier===v.id&&(f.mode?v.deploy>.61:v.deploy<.05)
    case 'hose':return hose(w,v,g)
    case 'pickup':case 'ride':case 'drop':return passenger(w,p,v,f.tool)
    case 'ring':return !v.grounded&&abs(v.x-g.x)<5&&hypot(v.y-g.y,v.z-g.z)<=f.radius&&sin(v.yaw)>.35
    case 'scoop':case 'lift':case 'swing':{
      const tip=scoopPoint(v)
      if(!p.job||abs(v.speed)>=.55||distance(tip,g)>=1.25||abs(tip.y-g.y)>=.45)return false
      if(f.tool==='swing'&&abs(v.turret)<=.72)return false
      // Follow a real cone. A second operator cannot deliver the same load
      // from elsewhere by aiming an empty bucket at the finish point.
      const held=obj=>obj?._.prop?.kind==='cone'&&distance(obj,tip)<.36&&abs(obj.y-tip.y)<.36
      if(f.tool!=='scoop')return !!held(w.debris.get(p.job.cone))
      for(const [id,obj] of w.debris)if(held(obj)){p.job.cone=id;return true}
      return false
    }
  }
  if(f.clock==='start'&&p.job)p.job.lapStart=w.time
  if(f.clock==='finish'&&p.job?.lapStart!=null&&w.time>p.job.lapStart)
    w.notice(p.id,'分段計時 '+(w.time-p.job.lapStart).toFixed(2)+' 秒')
  return true
}
