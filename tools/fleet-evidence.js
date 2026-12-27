// Aggregate only actual camera frames and recorded network samples. Run
// from the repository root after both QA pages have reported completion.
import {readFileSync,readdirSync,writeFileSync,existsSync,copyFileSync,mkdirSync} from 'node:fs'
import {fleetSpecs,fleetPrices,craftSpecs} from '../public/rules.js'
import {signature} from '../public/fleet-sound.js'
import {chassis} from '../public/driving.js'
import {craftInfo} from '../public/fleet-craft-physics.js'
import assert from 'node:assert/strict'
const roster=[["A01","apex","極峰超跑"],["A02","viper","赤蛇賽車"],["A03","nova","星芒電跑"],["A04","gt","星馳GT"],["A05","sport","疾風跑車"],["A06","rally","碎石拉力"],["A07/F40","gt1","深淵GT1"],["A08/F39","f1","赤焰F1"],["B01","heli","凌雲直升機"],["B02","jet","飛隼戰機"],["B03","hoverbike","流螢飛行機車"],["B04","boat","海風快艇"],["B05","patrol","巡邏警車"],["B06","taxi","台北小黃"],["B07","suv","山岳休旅"],["B08","bike","輕型機車"],["C09","stealth","隱形戰機"],["C10","gunship","武裝直升機"],["C11","bizjet","私人噴射機"],["C12","tandem","運輸直升機"],["C13","vtol","垂直起降戰機"],["C14","skycar","飛行超跑"],["C15","jetpack","噴射背包"],["C16","maglev","磁浮機車"],["D17","jetski","水上摩托車"],["D18","yacht","豪華遊艇"],["D19","catamaran","競速快艇"],["D20","sub","潛水艇"],["D21","amphibian","水陸兩用車"],["D22","hovercar","懸浮跑車"],["D23","buggy","越野巴吉車"],["D24","military","軍用越野車"],["E25","tank","坦克車"],["E26","armored","裝甲運鈔車"],["E27","apc","裝甲運兵車"],["E28","semi","貨櫃聯結車"],["E29","bus","台北市公車"],["E30","firetruck","消防車"],["E31","ambulance","救護車"],["E32","excavator","大型挖土機"],["F33","superbike","仿賽重機"],["F34","naked","運動街車"],["F35","dirtbike","越野機車"],["F36","cruiser","美式重機"],["F37","motogp","專業競速機車"],["F38","dragster","直線加速賽車"],["自訂","sedan","都會轎車"]]
const path='evidence/vehicle-overhaul/',dir='vehicle-review/',next=Number(process.argv[2]||46296)
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const write=(name,data)=>writeFileSync(dir+name,data)
const trial=read(dir+'after.json').runs[0]
const dual=path+'run-'+next+'/',data=[]
const lens=Number(process.argv[4]||0),refined=Number(process.argv[5]||0),latest=Number(process.argv[6]||0)
const extra=Number(process.argv[3]||0),detail=['apex','viper','gt','sport','nova','rally','catamaran','skycar','vtol']
const tags={quarter:'斜前',rear:'斜後',cabin:'座艙',front:'正前',back:'正後',left:'左側',right:'右側',top:'俯視',far:'遠景',night:'夜間',rain:'雨天',damage:'車損',driving:'行駛',remote:'旁觀'}
const views=Object.keys(tags)
Object.assign(tags,{studio:'低角度',rearseat:'後座',custom:'改裝'})
const counts={}
const captions={apex:'四驅中置平台，起步後維持中段增壓',viper:'後驅、強制動與固定尾翼',nova:'單速電動四驅，線性扭力',gt:'較重的長軸雙門後驅',sport:'輕快的後驅雙門',rally:'碎石路抓地與手煞車調校',sedan:'前驅四門，私人版四座',taxi:'小黃接送，停車按 E',suv:'越野四驅及高坐姿',bike:'無段變速、跨坐與傾角',patrol:'四驅巡邏，按 E 開警示',jet:'滑跑起降',boat:'水面滑行',heli:'雙座垂直升降',hoverbike:'鎖定及飛彈'}
const csv=['圖格,代號,名稱,模型,材質,原圖比對,座艙,物理,獨立特色,音效,動畫,碰撞,損壞,取得,同步,自動測試,瀏覽器,雙客戶端,正式站,待辦']
let pairs=0
mkdirSync(dir+'gallery',{recursive:true})
for(const [ref,k,name] of roster){
  const spec=fleetSpecs[k],craft=!!craftSpecs[k]
  const a=read(dual+k+'-drive.json'),b=read(dual+k+'-peer.json')
  const byTime=new Map(b.samples.map(row=>[row[0],row]))
  assert.equal(a.id,b.id)
  const same=a.samples.filter(row=>byTime.has(row[0]))
  assert(same.length>5&&a.peak>.1&&a.turn>.001&&Math.abs(a.endSpeed)<a.peak&&b.minHp<spec.hp,k)
  assert(same.some(row=>row[7]<spec.hp),k+' no shared damage sample')
  for(const row of same)assert.deepEqual(row,byTime.get(row[0]),k+' '+row[0])
  pairs+=same.length
  const model=trial.models.find(a=>a.kind===k)
  const note=craft?'craft':['D21','D22','D23','D24','E','F'].some(x=>ref.startsWith(x))?'utility':'sport'
  const files={}
  const portrait=lens&&ref.startsWith('A')
  const finalModel=latest&&k==='apex'?latest:refined&&['apex','viper','gt1'].includes(k)?refined:null
  if(portrait)files.studio='../'+path+'run-'+(finalModel||lens)+'/'+k+'-studio.jpg'
  if(['sedan','suv','taxi','patrol'].includes(k))files.rearseat='../'+path+'run-'+next+'/'+k+'-rearseat.jpg'
  if(extra&&detail.slice(0,6).includes(k))files.custom='../'+path+'run-'+extra+'/'+k+'-custom.jpg'
  for(const file of Object.values(files)){
    const path=file.slice(3)
    assert(existsSync(path),file)
    const bytes=readFileSync(path),port=path.match(/run-(\d+)/)[1]
    assert(bytes.readUInt16BE(0)===0xffd8&&bytes.readUInt16BE(bytes.length-2)===0xffd9,file)
    counts[port]=(counts[port]||0)+1
  }
  for(const view of views){
    const port=['remote','driving'].includes(view)?next:finalModel|| (portrait&&k==='apex'?lens:extra&&detail.includes(k)?extra:['quarter','rear','cabin','damage'].includes(view)?next:46295)
    const file=path+'run-'+port+'/'+k+'-'+view+'.jpg'
    assert(existsSync(file),file)
    const bytes=readFileSync(file)
    assert(bytes.readUInt16BE(0)===0xffd8&&bytes.readUInt16BE(bytes.length-2)===0xffd9,file)
    counts[port]=(counts[port]||0)+1
    if(view==='quarter'){
      if(portrait)files.quarter='../'+file
      copyFileSync(portrait?files.studio.slice(3):file,dir+'gallery/'+k+'.jpg')
      files[portrait?'studio':'quarter']='gallery/'+k+'.jpg'
    }else files[view]='../'+file
  }
  const ability=spec.ability||captions[k]
  const info=craft?craftInfo(k):chassis[k].label+' · '+chassis[k].mass+' kg'
  const bench=trial.handling.find(v=>v.kind===k)
  data.push({ref,k,name,ability,note,info,price:fleetPrices[k],model,bench,files,
    shared:same.length,damaged:same.filter(row=>row[7]<spec.hp).length,peak:a.peak,turn:a.turn,end:a.endSpeed,hp:b.minHp})
  csv.push([ref,k,name,'實車網格','已上色',k==='sedan'?'原創':note+'-review.md','實拍',craft?'空海台架':'陸上台架',ability,
    signature(k)[0]+' 程序音','模型更新測試','見分組測試','雙端減血','訂購與試駕測試',same.length+' 同幀比對','通過車隊整合測試',
    k==='apex'?'雙人手動及腳本':'手動選車與腳本駕駛','相同幀各欄一致','由主對話負責','詳見 '+note+'-review.md 與 HANDOFF.md'].map(x=>/[,"]/.test(x)?'"'+x.replaceAll('"','""')+'"':x).join(','))
}
assert.equal(data.length,Object.keys(fleetSpecs).length)
write('acceptance.csv','\ufeff'+csv.join('\r\n')+'\r\n')
write('replication.json',JSON.stringify({method:'Each common tick matches x/y/z/yaw/speed/lateral/hp/broken/mode/gearIndex/driver; m, m/s, rad',pairs,counts,
  rows:data.map(({ref,k,name,shared,damaged,peak,turn,end,hp})=>({ref,k,name,shared,damaged,peak,turn,end,hp}))},null,2)+'\n')
write('index.html',readFileSync('tools/fleet-gallery.html','utf8').replace('/*DATA*/',JSON.stringify({data,tags})))
console.log(data.length,pairs,counts)
