// One small, disposable routing field for the current deck. The player may
// wander off the tour and rejoin from either side of a partition.
import {vehicleActionTarget} from './rules.js'
import {structureWalls} from './site-layout.js'
import {inTube,labAction,consoles,inPrototypeBay,atVoidBerth} from './eclipse.js'
import {interact,marineDeck,onBerthPad} from './abyss.js'
import {stopAt,inShaft} from './exploration.js'
const {abs,hypot,round,ceil,floor}=Math
const names=new Map([[0,'1F'],[7,'2F'],[14,'3F'],[22,'屋頂'],[-8,'B1'],[-16,'B2'],[-26,'B3'],[-65,'B4'],[.4,'海面'],[-19,'B1'],[-31,'B2'],[-43,'B3']])
const near=(p,x,z,r)=>hypot(x-p.x,z-p.z)<r
const scale=2
let field
function build(y,x,z,open){
 const sea=x<0
 const yard=x===1604&&y===0
 const left=sea?-1632:yard?1596:x<1509?1455:1509,top=sea?14:-1486
 const width=(sea?205:156)*scale,height=(sea?126:102)*scale
 const size=width*height
 const parent=new Int32Array(size).fill(-1),queue=new Int32Array(size)
 const X=i=>left+i%width/scale,Z=i=>top+floor(i/width)/scale
 const index=(u,v)=>round((u-left)*scale)+width*round((v-top)*scale)
 const block=(a,b,w,d)=>{
   const i=Math.max(0,ceil((a-left-w/2-.72)*scale)),j=Math.min(width-1,floor((a-left+w/2+.72)*scale))
   if(i>j)return
   const low=Math.max(0,ceil((b-top-d/2-.72)*scale)),high=Math.min(height-1,floor((b-top+d/2+.72)*scale))
   for(let k=low;k<=high;k++)parent.fill(-2,k*width+i,k*width+j+1)
 }
 for(const b of structureWalls){
   if(y>=b.base+b.h-.01||y+1.75<=b.base||b.style==='deck'&&y>b.base)continue
   block(b.x,b.z,b.w,b.d)
 }
 if(y===-16&&!open)block(1552,-1422.8,.38,2.36)
 if(y===-65&&!open)block(1595.5,-1440.5,.4,5)
 let tail=0
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   if(i*i+j*j>9)continue
   const q=index(x+i/scale,z+j/scale)
   if(parent[q]===-1){parent[q]=q;queue[tail++]=q}
 }
 const delta=[1,-1,width,-width]
 for(let h=0;h<tail;h++){
   const i=queue[h]
   for(let j=0;j<4;j++){
     const n=i+delta[j]
     if(parent[n]!==-1||(j<2&&floor(i/width)!==floor(n/width)))continue
     parent[n]=i;queue[tail++]=n
   }
 }
 function clear(p,u,v){
   const steps=ceil(hypot(u-p.x,v-p.z)*5)
   for(let j=2;j<=steps;j++){
     const q=index(p.x+(u-p.x)*j/steps,p.z+(v-p.z)*j/steps)
     if(!(parent[q]>=0))return false
   }
   return true
 }
 function next(p){
   if(clear(p,x,z))return {x,z}
   let best=Infinity,start
   for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
     const n=index(p.x+i/scale,p.z+j/scale)
     if(!(parent[n]>=0))continue
     const d=hypot(p.x-X(n),p.z-Z(n))
     if(d<best){start=n;best=d}
   }
   if(start===undefined)return
   let q=start
   for(let j=0;j<70&&parent[q]!==q;j++){
     const n=parent[q]
     if(j>1&&!clear(p,X(n),Z(n)))break
     q=n
   }
   // A player standing flush with a desk can be inside the extra steering
   // margin. First get them out of that margin instead of steering along it.
   if(!clear(p,X(q),Z(q))&&best>.34)return {x:X(start),z:Z(start)}
   return {x:X(q),z:Z(q)}
 }
 return {x,y,z,open,next}
}
function route(p,y,x,z,label,action,key='E'){
 const level=names.get(y)
 if(action)return {level,label,key}
 const open=y===-16?!p.lab?.shutter:!!p.lab?.vaultOpen
 if(!field||field.x!==x||field.z!==z||field.y!==y||field.open!==open)field=build(y,x,z,open)
 const aim=field.next(p)
 if(!aim)return {level,label:'退回走道 · '+label}
 // The visible waypoint slides forward on long stretches of corridor.
 // Report the fixed destination's distance, not the sliding look-ahead.
 return {level,label,x:aim.x,z:aim.z,corner:aim.x!==x||aim.z!==z,direct:hypot(x-p.x,z-p.z)}
}
const consoleAt=(p,y,op,label)=>{
 const [,x,,z]=consoles.find(a=>a[0]===op)
 return route(p,y,x,z,label,labAction(p)?.[0]===op)
}
const waitFor=(level,label)=>({level,label})
function stock(v,level){
 if(!v)return
 if(!v.hp)return waitFor(level,v.respawn>0?'機庫重製中 · '+ceil(v.respawn)+' 秒':'等待機庫淨空')
 if(v.seats?.every(Boolean)||v.y> -38||v.x<0&&!onBerthPad(v)||v.x>0&&!atVoidBerth(v))
   return waitFor(level,'載具已離庫或滿座 · 可自由探索')
}
function abyss(p,t,v,target){
 if(p.z<8||p.z>143||p.x< -1631||p.x>= -1430)return
 const action=interact(p)
 if(p.vehicle){
   if(p.kind==='kraken'&&p.z>=117&&p.y< -34&&!p.seat){
     if(v?.drain>t)return waitFor('船塢','排水離艇中 · '+ceil(v.drain-t)+' 秒')
     if(v?.hatch>t)return waitFor('船塢','沿南向閘門駛出 · W 前進')
     if(action?.[0]==='dock')return waitFor('船塢','W 駛向南側船閘')
     if(action?.[0]==='gate')return {level:'船塢',label:action[1],key:'E'}
     return waitFor('船塢','靠近南側船閘申請開啟')
   }
   return
 }
 const a=action?.[0]
 if(a==='ladder'||a==='dive')return {level:'海面',label:action[1],key:'E'}
 const y=[.4,-19,-31,-43].find(h=>p.y>=h-.5&&p.y<h+5)
 if(y===undefined)return
 if(marineDeck(p.x,p.z,p.y)!==y)return
 const busy=stock(v,names.get(y))
 if(busy)return busy
 if(y===.4)return route(p,y,-1530,45,'搭全景電梯下 B1',a==='lift')
 if(y!==-43)return route(p,y,-1530,105,'搭升降梯至 '+(y===-19?'B2':'B3'),a==='floor')
 if(!p.clearance||p.clearance!==v?.generation)return route(p,y,-1530,94,'解除章魚封鎖',a==='release')
 if(v?.waking>t)return waitFor('B3','看北側投影 · 八臂解鎖 · '+ceil(v.waking-t)+' 秒')
 return route(p,y,-1461,125,'登上克拉肯',target===v,'F')
}
function eclipse(p,t,v,target){
 if(!p.vehicle&&p.y>=-16.4&&p.y<4&&inShaft(p.x,p.z)){
   const level='母艦升降台',label='返回研究中心大廳'
   return stopAt(p)?{level,label,key:'E'}:{level,label,x:1659,z:-1444}
 }
 if(!p.vehicle&&p.y>=-65.4&&p.y< -60&&inTube(p.x,p.z)&&p.z> -1399)
   return {level:'B4',label:'載具發射通道 · 返回機庫',x:1628,z:-1407}
 if(p.x<1455||p.x>1724||abs(p.z+1444)>56)return
 if(p.vehicle){
   if(p.kind==='voidwalker'&&p.y< -49&&v?.launchAt)return {level:'B4',label:'發射門蓄能 · 即將穿越'}
   if(p.kind==='voidwalker'&&p.y< -52&&!p.seat&&near(p,1628,-1444,26))return {level:'B4',key:'E',label:'穿過空間發射門'}
   return
 }
 const op=labAction(p)?.[0]
 if(op==='mine'||op==='drain'||op==='roof')return {level:p.y>20?'屋頂':'地面',label:labAction(p)[4],key:'E'}
 if(abs(p.y)<2&&p.x>1595.5){
   const gate=stopAt(p)
   if(gate?.entrance)return {level:p.x>1709?'東門':p.z< -1484?'北門':'查驗區',label:gate.label,key:'E'}
   if(p.x>1709)return {level:'東門',label:'前往東側機庫',x:1718,z:-1444}
   if(p.z<=-1484)return {level:'北門',label:'前往回收廠入口',x:1616,z:-1493}
   if(p.x<1709&&p.z< -1403)
     return {...route(p,0,1604,-1444,'前往西側查驗閘門'),level:'貨場'}
 }
 const y=[-65,-26,-16,-8,0,7,14,22].find(h=>p.y>=h-.4&&p.y<h+5)
 if(y===undefined)return
 if(y===-16&&inPrototypeBay(p.x,p.z))return consoleAt(p,y,'returnLab','返回反物質核心')
 if(y===-16&&p.x<1520&&p.z< -1427&&!p.lab?.switch)return consoleAt(p,y,'switch','拉道岔抬起礦車')
 if(y===-8&&p.x>1541&&p.z> -1397&&!p.lab?.fan)return consoleAt(p,y,'fan','關閉排風機')
 if(y>=0&&(p.z> -1404||p.x<1525))return
 if(p.x<1512||p.x>1595.5&&y!==-65||p.z> -1389||p.z< -1484)return
 const level=names.get(y),busy=v&&target===v&&p.pass&&p.voidAccess===v.generation?null:stock(v,level)
 if(busy)return busy
 if(!p.pass&&p.taskEnd>t&&p.nextLab){
   const target=consoles.find(c=>c[0]===p.nextLab)
   if(target&&target[2]===y){
     const left=' · '+ceil(p.taskEnd-t)+' 秒'
     if(p.nextLab==='testB'&&op==='testB')return waitFor(level,'瞄準東側金色接收器 · E 回傳光束'+left)
     return consoleAt(p,y,p.nextLab,(p.nextLab==='testB'?'返回測試門 B':target[4])+left)
   }
 }
 if(!p.pass&&y===7)return consoleAt(p,y,'card','讀取主管行程')
 if(p.pass&&y===-65){
   if(p.x<1595.5&&!p.lab?.vaultOpen){
     if(p.lab?.vaultEnd>t)return waitFor(level,'等待防爆門開啟')
     return consoleAt(p,y,'open','開啟機庫防爆門')
   }
   if(!p.voidAccess||p.voidAccess!==v?.generation)return consoleAt(p,y,'wake',v?.startEnd?'驗證本次登艦權限':'啟動虛空核心')
   if(p.startEnd>t)return waitFor(level,'向東看穿梭艦 · 解纜 '+ceil(p.startEnd-t)+' 秒')
   return route(p,y,1628,-1438.5,'登上穿梭艦',target===v,'F')
 }
 const at=stopAt(p)
 const next=at?.x===1560&&at.z===-1407&&at.y!==y
 if(y===22&&!next)return consoleAt(p,y,'roof','搭屋頂貨梯至 2F')
 const goal=p.pass?'B4':'2F'
 return route(p,y,1560,-1407,'搭貨梯'+(next?'至 '+names.get(at.y):'')+(next&&names.get(at.y)===goal?'':' · 目標 '+goal),next)
}
export function researchStep(p,t,craft,target){
 if(!p.hp||p.transfer||p.parachute)return
 const departing=p.vehicle==='cabyss'&&craft?.get?.('cabyss')
 if(departing?.departure&&!departing.drain)return waitFor('船塢',departing.departure===1?'船閘已開 · 準備出塢':departing.z<155?'沿導燈自動出塢':'自動上浮至海面')
 if(p.transit){
   if(p.transit.type==='podReady'||p.transit.type==='afloat')return {level:'逃生艙',label:interact(p)[1],key:'E'}
   const name={ladder:p.climb?'攀梯登上甲板':'游向登船梯',lift:'前往 B1',floor:'前往 '+names.get(p.transit.to?.y),winch:'吊籠運轉中',
     dive:'按住 W 沿維修井前往 B3 · S 折返',tube:'按住 W 沿導索返回海面 · S 折返',
     top:'返回海面平台',train:'海底快線 · '+(p.transit.to?.x===-1490?'東行':'西行'),escape:'逃生艙上浮中',gangway:'離艙登上平台'}
   if(name[p.transit.type])return waitFor('運送中',name[p.transit.type])
   return
 }
 if(p.x>1455&&p.z< -1330)return eclipse(p,t,craft?.get?.('cclassified'),target??(p.y< -60&&craft?vehicleActionTarget(p,[],craft,new Map()):null))
 if(p.x< -1430&&p.x> -1631)return abyss(p,t,craft?.get?.('cabyss'),target??(p.y< -38&&craft?vehicleActionTarget(p,[],craft,new Map()):null))
}
// Keep the optional onward ride discoverable without sending visitors who
// have reached their objective straight back into the lift.
export function researchLiftHint(p,stop,access){
 if(stop?.x===1560&&stop.z===-1407&&((!p.pass&&p.y===7)||(p.pass&&p.y===-65)))
   return '任務樓層已到 · 沿箭頭離梯　E 續乘至 '+names.get(stop.y)
 if(access?.[0]==='floor'&&p.y===-43)
   return '已到培養艙 · 沿箭頭離梯　E 返回 B1'
}
export function guideText(p,t,craft,yaw,target){
 const g=researchStep(p,t,craft,target)
 if(!g)return ''
 const prefix=(p.x<0?'第九道回聲':'失去的七秒')+' · '+g.level+'　'
 if(g.x==null)return prefix+(g.key?g.key+'　':'')+g.label
 const a=Math.atan2(g.x-p.x,g.z-p.z)-(yaw??p.yaw)
 const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(round(-a*4/Math.PI)%8+8)%8]
 const step=ceil(hypot(g.x-p.x,g.z-p.z))
 const distance=g.corner?(step<=4?'轉角 '+step+' m · ':'繞行 · ')+'直距 '+ceil(g.direct)+' m':step+' m'
 return prefix+g.label+'　'+arrow+' '+distance
}
