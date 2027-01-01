import {crewTitles} from './public/fleet-crew.js'
import {categoryOf,isGun} from './public/arsenal.js'
import {traceWall,isThrowable} from './public/rules.js'

const {abs,sin,cos,min,max,hypot,atan2} = Math
export const clamp = (v, lo, hi) => min(hi, max(lo, v))
export const axis = v => Number.isFinite(v) ? clamp(v, -1, 1) : 0
export const distance = (a, b) => hypot(a.x - b.x, a.z - b.z)
export const angle = (a, b) => atan2(b.x - a.x, b.z - a.z)
export const wrap = a => atan2(sin(a), cos(a))
export const cop = a => a.role === 'cop' || a.role === 'swat'
export const grid = x => Math.round(x / 48) * 48
export const directed = (v, ahead, side = 0) => ({
  x: v.x + ahead * sin(v.yaw) + side * cos(v.yaw),
  z: v.z + ahead * cos(v.yaw) - side * sin(v.yaw), y: v.y
})
// Don't leave a sub-nanosecond timer active when peers already see zero.
export const down = (value, dt) => value > dt + 1e-9 ? value - dt : 0
export const eyes = (a, height) => ({ x: a.x, y: a.y + height, z: a.z })
export const direction = (yaw, pitch) => ({ x: sin(yaw) * cos(pitch), z: cos(yaw) * cos(pitch), y: sin(pitch) })
export const along = (o, d, t) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t })
export function selectArms(p,k) {
  const old=p.weapon
  if (isGun(old) && p.inventory[old]) {
    if (categoryOf(old)===1) p.holster=old
    else p.sling=old
  }
  if (k===p.sling || !p.inventory[p.sling]) p.sling=null
  if (k===p.holster || !p.inventory[p.holster]) p.holster=null
  p.slots[categoryOf(k)]=k
  p.weapon=k
  p._.fistRepeatAt=undefined
  p.loaded=!!p.inventory[k].ammo
  p.spin=0
  p.reload=0
}

export function cancelThrow(p, animate = false) {
  if (!isThrowable(p.weapon)) return
  if (animate && p.primed) action(p, 'cancel', true)
  p.primed = false
  p.charge = 0
  p._.press = null
  p._.cancelAim = !!p._.input.aim
  p._.blockFire = !!p._.input.fire
  p._.input.fire = false
}

export function clear(a, b, from = 1.1, to = 1.1) {
  const dy = b.y + to - a.y - from
  const d = distance(a, b)
  return traceWall(eyes(a, from), direction(angle(a, b), atan2(dy, d))) >= hypot(d, dy)
}

export function nearest(a, candidates, range, test) {
  let result
  for (const b of candidates) {
    if (abs(b.x - a.x) > range || abs(b.z - a.z) > range) continue
    const d = distance(a, b)
    if (d <= range && (!test || test(b))) {
      range = d
      result = b
    }
  }
  return result
}

export function action(a, name, restart = false) {
  if (restart || a.action !== name) {
    a.action = name
    a.age = 0
  }
}

export const regionalJobs={airport:'機場地勤',port:'貨運人員',commuter:'通勤族',hiker:'登山客',courier:'外送員'}
export const professions={ped:'路人',driver:'駕駛',passenger:'乘客',clerk:'店員',dealer:'店員',vendor:'攤販',cop:'巡警',swat:'特勤',rider:'騎士'}
export function identity(a) {
  if (!a) return '環境'
  if (a.role) return '奶蛙'+(crewTitles[a.job]??(a.garageShop?'車行店員':(a.role==='ped'?regionalJobs[a.job]:null)??professions[a.role]??'市民'))
  return a.name+(a.number?' #'+a.number:'')
}
export const separation=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
export function storeCondition(p,v) {
  if(v._.freshOnRecall)return
  p._.storedCars ??= {}
  const {hp,depleted,broken,damage,pressure,punctures,lightsBroken,frontWing}=v
  p._.storedCars[v.kind]={coolant:v.coolant,tempGauge:v.tempGauge,seized:v.seized,struts:v.struts,warningSmoke:v.warningSmoke,hp,depleted,broken,damage,pressure,punctures,lightsBroken,frontWing}
}
