import {outingHint,wingAngle,wingCrosswind,wingRange} from './trail-stops.js'
import {statusAt,statuses,venueKey} from './interaction-status.js'
// Local attractions never award account money or change a garage.
const {hypot,abs,cos,PI}=Math
export const metroX=t=>531+124*Math.max(-1,Math.min(1,1.16*cos(t*PI/30)))
export const tableCursor=t=>Math.round(50+49*Math.sin(t*3.2))
export const games=[
  ['west',403,-14,-1650,'搭車前往工藝園區站'],
  ['east',659,-14,-1650,'搭車前往北星站'],
  ['medical',547,0,-46,'急診處置'],
  ['inn',-878,42,-1606,'湯屋泡湯'],
  ['tower',528,154,-131,'景觀餐廳 · 補充體力'],
  ['mall',305,7,-1584,'美食街 · 補充體力'],
  ['command',1648,7,-428,'領取戰術頭盔'],
  ['casino',1590,0,133,'金色落點 · 按在中央'],
  ['power',1830,-6,395,'重新接通電力'],
  ['power',1830,7,395,'重啟控制室 · 取得護甲'],
  ['sky',1440,102,1720,'校準望遠鏡'],
  ['prison',1014,-6,-1602,'沿逃生井離開'],
  ['rig',-1750,6,500,'緊急關井'],
  ['ship',-652,15,1191,'啟動船橋探照燈'],
  ['aquarium',-1002,-15,1123,'追蹤發光水母'],
  ['home',595,0,-1605,'接取出貨單'],
  ['home',595,0,-1579,'裝卸站交件'],
  ['ruins',1187,118,1680,'收集鬼屋殘頁'],
  ['ruins',1210,111,1654,'舊機房解讀殘頁'],
  ['terminal',440,0,-687,'取得試飛許可'],
  ['atc',679,36,-702,'回傳塔台航路']
]
export const activityAt=p=>{
  const s=games.find(q=>abs(p.x-q[1])<2.5&&abs(p.y-q[2])<.7&&hypot(p.x-q[1],p.z-q[3])<2.5)
  return s&&{activity:s[0],label:s[4],x:s[1],y:s[2],z:s[3]}
}
export function gameHint(s,p,t){
  const v=p.visit
  switch(s.activity){
    case 'bunker':return outingHint(p,t)
    case 'tea':return v?.tea?outingHint(p,t):v?.bouquet?'已送達 · 已取得花市紀念章':'E 取花茶 · 送往東邊花市'
    case 'flower':return v?.tea?'E 送花茶 · 吃點心恢復 30 HP':v?.bouquet?'已送達 · 已取得花市紀念章':'先去西邊茶屋取花茶'
    case 'signal':return v?.trail?outingHint(p,t):'E 點亮星徑 · 沿燈觀星'
    case 'stars':return v?.trail?'E 點亮星座 · 朝北看流星':v?.meteor?'E 再看流星':'先到西北方星徑起點點燈'
    case 'glide':{
      const f=p.survey
      if(f?.id==='glide'&&f.end>t)return f.end-t>.8?'試飛中':f.hit?'穿環成功 · 已取得紙翼紀念章':'偏離風環 · 可再試一次'
      const a=wingAngle(p.yaw),e=Math.tan(a)*wingRange+wingCrosswind(t)
      return Math.abs(a)>.7?'面向北側橘色風環 · E 試飛':'E 放飛紙翼 · '+(Math.abs(e)<2?'航線對準':e>0?'往左修正':'往右修正')
    }
  }
  const key=venueKey(s.activity,s.y,s.z),done=statusAt(key,p,t)
  const left=end=>Math.ceil(end-t)+' 秒'
  if(done){
    const v=p.visit
    if(done==='home')return '已接單 · 送到南側裝卸站　'+left(v.order)
    if(done==='power')return '已恢復供電 · 前往二樓控制室　'+left(v.grid)
    if(done==='terminal')return '已取得試飛許可 · 前往塔台頂層　'+left(v.permit)
    if(done==='ruins')return '已取得殘頁 · 前往地下機房'
    if(done==='medical'||done==='meal')return statuses[done]+' · '+left(v.medAt)+'後可再次使用'
    if(done==='inn')return '泡湯中 · E 起身'
    if(done==='ship')return '探照燈已開 · 滑鼠轉動光束'
    if(done==='aquarium')return '觀測中 · 對準發光水母按 E'
    if(done!=='rig')return statuses[done]+' · '+s.label
  }
  if(s.activity==='rig')return p.survey?.id==='rig'&&p.survey.end>t?'壓力 '+Math.max(0,Math.ceil((p.survey.end-t-11)*14))+'% · 已關井':'E 緊急關井　壓力 '+tableCursor(t)+'%　低於 25% 時關閥'
  if(s.activity==='ship')return '轉向海面 · E 投射探照燈　'+(p.survey?.end>t?'滑鼠轉動光束':'朝南啟動')
  if(s.activity==='aquarium')return 'E 啟用觀測 · 朝發光水母對準後再按 E'
  if(s.activity==='casino')return 'E 金色落點  '+tableCursor(t)+' / 100　目標 40–60　籌碼 '+(p.chips??0)
  if(s.activity==='west'||s.activity==='east'){
    const west=s.activity==='west'
    if(abs(metroX(t)-(west?407:655))>.05)return '月台候車 · '+Math.ceil(((west?25:55)-t%60+60)%60)+' 秒'
  }
  if(s.activity==='sky')return '望遠鏡 · 向右轉到正東　誤差 '+Math.round(Math.acos(Math.sin(p.yaw))*180/PI)+'°　E 觀測'
  return 'E '+s.label
}