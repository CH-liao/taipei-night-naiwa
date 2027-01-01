// All clocks below take seconds since this room started, not browser uptime.
// Signals, pedestrians and traffic use exactly the same right-of-way window.
export function signalAt(time,x,z){
  const n=Math.round(x/48)+Math.round(z/48)
  const phase=(time+Math.abs(n%3)*1.8+1e-8)%25.8
  const walk=phase>=18.2
  const remaining=(walk?25.8:phase<9.1?9.1:18.2)-phase
  const active=remaining>1.6?'green':'yellow'
  const changeIn=remaining+(phase<9.1?9.1:0)
  const countdown=Math.ceil(changeIn)
  return {x:phase<9.1?active:'red',z:phase>=9.1&&!walk?active:'red',walk,remaining,
    countdown,nextDigit:changeIn-countdown+1}
}

const smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u)}
const hourAt=seconds=>(20+(seconds+1e-7)/30)%24
export function cityTime(seconds=0){
  const local=hourAt(seconds),hour=Math.floor(local),minute=Math.floor(seconds*2+1e-7)%60
  const t=seconds%180
  const rain=smooth((t-23)/25)*(1-smooth((t-102)/26))*(.7+.3*Math.cos((t-54)*.068))
  // Film drains more slowly than a shower ends. Reconstruct it from
  // room time so joining mid-storm and replaying inputs agree.
  const wetness=Math.max(rain,.72*smooth((t-33)/48)*(1-smooth((t-108)/56)))
  const night=smooth((Math.abs(local-12)-4.8)/2.5)
  const mist=smooth((t-108)/24)*(1-smooth((t-145)/29))
  const label=String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')
  const storm=smooth((rain-.79)/.18)
  const weather=storm>.28?'雷雨':rain>.64?'陣雨':rain>.07?'細雨':t>111&&t<162?'薄霧':night<.15?'晴朗':'多雲'
  const rush=smooth(1-Math.min(Math.abs(local-8)/1.7,Math.abs(local-17.75)/2.1))
  const lull=smooth(local)*smooth((6-local)/1.35)
  return {hour,minute,label,weather,rain,wetness,night,mist,rush,lull,storm,seconds}
}

export const vendors=[
  ['grill','炭火串燒',25.5,10.26,-1,17,2],
  ['herbs','青草茶',-24,10.26,-1,8,22],
  ['coffee','街角咖啡',63,-11,1,7,23],
  ['soup','河堤魚丸湯',-66,40,1,18,5]
].map(([id,name,x,z,side,open,close])=>({
  id,name,x,z,yaw:side===1?0:Math.PI,side,open,close,
  customerX:x,customerZ:z+side*1.94,customer:{x,z:z+side*1.94}
}))
const hours=new Map([
  ['wharf',[6,22]],['east',[10,0]],['garage',[9,1]],
  ...vendors.map(v=>[v.id,[v.open,v.close]])
])
// The central convenience store and armoury stay open through the night.
export function businessOpen(id,time){
  const range=hours.get(id)
  if(!range)return true
  const [open,close]=range,h=hourAt(time)
  return open<close?h>=open&&h<close:h>=open||h<close
}
