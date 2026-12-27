import {fleetSpecs,carPrices,vehicleStats,roadSpecs,craftPanes} from './rules.js'

// Keep the original paint/rim/wing code intact. Independent options can be
// removed at no charge. The quote is computed again by the room authority.
export const packages=[
  ['漆面',0,120,'標準','珍珠','消光'],
  ['車身配色',2,95,'單色','雙色'],
  ['卡鉗',3,60,'原廠','競賽紅'],
  ['車身高度',4,150,'原廠','降低重心'],
  ['前下擾流',5,125,'原廠','加強高速下壓力'],
  ['側裙',6,125,'原廠','寬體'],
  ['車窗',7,80,'原廠','隔熱色'],
  ['內裝',8,90,'原廠','暖色'],
  ['輪胎',9,180,'街道','半熱熔 · 乾地強，濕地弱','雨胎 · 濕地強，乾地弱'],
  ['引擎',11,340,'原廠','高輸出 · 加速與極速'],
  ['變速箱',12,225,'原廠','快速換檔'],
  ['煞車',13,210,'原廠','強化制動'],
  ['懸吊',14,155,'原廠','硬式 · 平路支撐，碎石減抓'],
  ['差速器',15,190,'開放','限滑 · 出彎減少空轉'],
  ['空力',16,175,'均衡','高下壓 · 犧牲尾速']
]
const masks=new Map()
export function kitMask(kind){
  if(!Object.hasOwn(fleetSpecs,kind))return 0
  if(!masks.has(kind)){
    const spec=roadSpecs[kind]
    const glazed=vehicleStats[kind]?kind!=='bike':craftPanes(kind).length>0
    let mask=3|2048|8192|(glazed?128:0)
    if(Object.hasOwn(carPrices,kind))mask=131071
    else if(spec){
      if(!spec.noTyres&&!spec.tracks)mask|=1536
      if(!spec.tracks&&!['bike','hovercar','dragster'].includes(kind))mask|=4096
      if(!spec.bike&&!spec.tracks&&!spec.noTyres)mask|=32768
      if(kind==='gt1'||kind==='f1')mask|=65536
    }
    masks.set(kind,kind==='nova'?mask&~4096:mask)
  }
  return masks.get(kind)
}
export function validKit(code,kind){
  const mask=kind===undefined?131071:kitMask(kind)
  return !!mask&&Number.isSafeInteger(code)&&code>=0&&code<131072&&!(code&~mask)&&
    (code&3)!==3&&(code>>9&3)!==3
}
export function quote(old,code){
  let price=0
  for(const [name,bit,cost,...options] of packages){
    const mask=options.length===3?3:1
    const next=(code>>bit)&mask
    if(next&&next!==((old>>bit)&mask))price+=cost
  }
  return price
}
export function workshopPanel(form,prior,send,disabled,money,kind){
  const selectors=[]
  for(const [name,bit,cost,...options] of packages){
    if(!(kitMask(kind)&(1<<bit)))continue
    const label=document.createElement('label'),sel=document.createElement('select')
    const title=!roadSpecs[kind]&&bit===13?'強化減速':bit===11?'動力系統':name
    label.textContent=title+' · ＄'+cost
    options.forEach((value,i)=>sel.add(new Option(value,i)))
    sel.value=(prior>>bit)&(options.length===3?3:1)
    label.append(sel);form.append(label)
    selectors.push([sel,bit])
  }
  const apply=document.createElement('button')
  const read=()=>selectors.reduce((n,[sel,i])=>n|(+sel.value<<i),0)
  apply.onclick=()=>send(read())
  form.onchange=()=>{
    const next=read(),bill=quote(prior,next)
    apply.textContent='套用套件　＄'+bill+(money<bill?'　餘額不足':'')
    apply.disabled=disabled||prior===next||money<bill
  }
  form.append(apply)
  form.onchange()
}
