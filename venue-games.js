import {wingAngle,wingCrosswind,wingRange} from './public/trail-stops.js'
import {metroX,tableCursor} from './public/venue-games.js'
import {moveBody} from './public/rules.js'
const {abs}=Math
export function playVenue(w,p,s){
  const m=p._,t=w.time
  if(m.playAt>t||p.transit||p.airborne||p.vehicle)return
  m.playAt=t+.45
  // Send only the interaction state, never the private player controller.
  const record=fields=>{p.visit={...p.visit,...fields}}
  const tell=text=>w.notice(p.id,text)
  const stamp=(key,label)=>{
    if(m[key])return tell('已取得紀念章 · '+label)
    m[key]=true;record({[key]:true});p.stamps=(p.stamps||0)+1
    tell('取得紀念章 · '+label+'　收藏 '+p.stamps)
  }
  function handoff(){
    const vendor=w.actors?.find(n=>n.hp&&n.job==='vendor'&&n.x===s.x&&n.z===237.85)
    if(vendor)vendor._.handoff=t+1.45
  }
  switch(s.activity){
    case 'bunker':{
      const v=p.visit,bit=1<<s.i,bunker=(v?.bunker||0)|bit
      if(s.i&&v?.rig===s.i&&t-v.activated<3)return
      record({bunker,rig:s.i,activated:t,alternate:v?.rig===s.i&&!v.alternate})
      if(bunker===15&&!v?.postTour)stamp('postTour','東衛地堡四室')
      return
    }
    case 'tea':
      if(!p.visit?.bouquet&&!p.visit?.tea){record({tea:true});handoff()}
      return
    case 'flower':
      if(!p.visit?.tea)return
      p.hp=Math.min(100,p.hp+30)
      record({tea:false});handoff()
      return stamp('bouquet','花市送茶')
    case 'signal':
      record({trail:true})
      return
    case 'stars':
      if(!p.visit?.trail&&!p.visit?.meteor)return tell('先到西北方星徑起點點燈')
      record({trail:false,shower:t+12})
      if(!p.visit.meteor)stamp('meteor','雲海星徑')
      return
    case 'glide':{
      const angle=wingAngle(p.yaw)
      if(Math.abs(angle)>.7)return tell('轉向北邊的橘色風環再試')
      if(p.survey?.id==='glide'&&p.survey.end>t)return
      const aim=Math.tan(angle)*wingRange,drift=wingCrosswind(t)
      p.survey={id:'glide',x:s.x,y:s.y,z:s.z,aim,drift,end:t+3,hit:Math.abs(aim+drift)<2}
      return
    }
    case 'east':case 'west':{
      const west=s.activity==='west',from=west?407:655
      if(abs(metroX(t)-from)>.05)return tell('請等列車停靠')
      if([...w.players.values()].some(a=>a.transit?.type==='metro'))return tell('本班駕駛席已有人')
      const to={x:west?659:403,y:-14,z:-1650}
      if(!w.free(p,to))return tell('對站下車區被擋住')
      p.transit={type:'metro',ride:s.label,start:t,from:{x:p.x,y:p.y,z:p.z},to}
      p.walkX=p.walkZ=p.speed=0;m.press=m.jump=null
      break
    }
    case 'medical':case 'mall':case 'tower':
      if(m.medAt>t)return tell('休息後再來 · '+Math.ceil(m.medAt-t)+' 秒')
      p.hp=Math.min(100,p.hp+(s.activity==='medical'?100:30));m.medAt=t+40;record({meal:s.activity,medAt:m.medAt})
      return tell('生命恢復至 '+p.hp)
    case 'inn':p.bathing=m.bathing=!m.bathing;p.crouch=m.bathing;if(m.bathing&&!(m.medAt>t)){p.hp=Math.min(100,p.hp+10);m.medAt=t+30}break
    case 'command':p.helmet=50;record({helmet:true});return tell('頭盔防護 50')
    case 'casino':{
      const score=tableCursor(t),win=abs(score-50)<=10
      m.playAt=t+1
      p.chips=Math.min(9999,(p.chips||0)+(win?5:0))
      return tell((win?'命中 +5':'錯過')+' · 落點 '+score+'　練習籌碼 '+p.chips+'（離房清除）')
    }
    case 'sky':
      if(Math.sin(p.yaw)<.99)return tell('調整方位至正東 ±8°')
      return stamp('stars','東方晨星')
    case 'power':
      if(s.y<0){m.grid=t+90;record({grid:m.grid});return tell('備援供電 90 秒 · 前往二樓控制室')}
      if(!(m.grid>t))return tell('前往地下檢修道啟動電源')
      m.grid=0;record({grid:0});p.armor=100;return stamp('energy','再生能源')
    case 'home':
      if(s.z===-1605){m.order=t+16;record({order:m.order});return tell('16 秒內送到正南方裝卸站')}
      if(!(m.order>t))return tell('請回倉庫中央重新領單')
      m.order=0;record({order:0});return stamp('freight','準時送達')
    case 'ruins':
      if(s.y===118){m.page=true;record({page:true});return tell('找到半張舊車票 · 前往地下機房')}
      if(!m.page)return tell('需要鬼屋裏的殘頁')
      return stamp('ghost','末班車')
    case 'terminal':m.permit=t+180;record({permit:m.permit});return tell('三分鐘內前往松山塔台頂層')
    case 'atc':
      if(!(m.permit>t))return tell('先到航廈報到')
      return stamp('runway','試飛航路')
    case 'prison':{
      const to={x:1014,y:0,z:-1562}
      if(!moveBody({...to},0,0,.48,1.75)||!w.free(p,to))return tell('出口有人，請稍候')
      Object.assign(p,to,{warpSeq:(p.warpSeq||0)+1})
      return stamp('escape','成功脫逃')
    }
    case 'rig':
      if(p.survey?.id==='rig'&&p.survey.end>t)return tell('已隔離井口 · 正在卸壓')
      if(tableCursor(t)>25)return tell('壓力過高 · 等讀數降到 25% 以內再試')
      p.survey={id:'rig',end:t+18,x:s.x,y:s.y,z:s.z}
      return stamp('rig',s.label)
    case 'ship':
      if(Math.cos(p.yaw)<.6)return tell('探照燈安全鎖 · 朝南側水面再試')
      p.survey={id:'ship',end:t+18,x:s.x,y:s.y,z:s.z}
      return stamp('ship',s.label)
    case 'aquarium':{
      if(p.survey?.id!=='aquarium'||p.survey.end<=t){
        p.survey={id:'aquarium',end:t+18,x:s.x,y:s.y,z:s.z}
        return tell('觀察 18 秒 · 對準金色水母再按 E')
      }
      const u=s.x+5*Math.cos(t*.37)-p.x,v=s.z+5*Math.sin(t*.37)-p.z
      if(u*Math.sin(p.yaw)+v*Math.cos(p.yaw)<.982*Math.hypot(u,v))return tell('未對準 · 找到金色水母再按 E')
      return stamp('aquarium',s.label)
    }
  }
}
export function railStep(w,p){
  const {from,to,start}=p.transit,t=w.time
  const x=metroX(t)
  if(t-start>2&&abs(x-to.x)<4.05){
    for(const dz of [0,1.6,-1.6]){
      const spot={...to,z:to.z+dz}
      if(!w.free(p,spot))continue
      Object.assign(p,spot,{transit:null,speed:0,action:'idle'})
      p._.nextLift=t+.6
      return
    }
    return
  }
  const f=Math.min(1,(t-start)*2)
  p.x=from.x+(x-from.x)*f;p.y=-14+.39*f;p.z=from.z+(-1650-from.z)*f
  p.action='idle'
}