import {fleetPrices,carPrices} from './public/rules.js'
import {allContracts} from './public/contracts.js'
import {validKit} from './public/sport-package.js'
import {groups,weapons,isGun,categoryOf,reserveLimit} from './public/arsenal.js'

const count=(n,top=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=top
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const known=(row,keys)=>object(row)&&Object.keys(row).every(k=>keys.includes(k))
const fields=['starterClaimed','arsenalVersion','rev','money','armor','helmet','inventory','weapon','slots',
  'sling','holster','heat','overheat','garage','favorites','mods','styles','kits','completed','job']
const jobs=['kind','index','until','bonus','carrier','fare','cone','lapStart']
const options=['mods','styles','kits']
function validJob(j){
  if(j===null||j===undefined)return true
  if(!known(j,jobs)||!count(j.kind,allContracts.length-1)||!count(j.index,allContracts[j.kind].steps.length)||
    !count(j.until)||typeof j.bonus!=='boolean')return false
  for(const k of ['carrier','fare','cone'])if(Object.hasOwn(j,k)&&
    (typeof j[k]!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(j[k])))return false
  return !Object.hasOwn(j,'lapStart')||Number.isFinite(j.lapStart)&&j.lapStart>=0
}

// Authentication is followed by schema checks. A malformed modern record
// must never be treated as an unclaimed pre-migration save.
export function validProfile(data){
  if(!known(data,fields)||!count(data.rev,Number.MAX_SAFE_INTEGER-1)||data.rev<1||
    !count(data.money)||!count(data.armor,100)||
    data.helmet!==undefined&&!count(data.helmet,50)||
    data.completed!==undefined&&!count(data.completed)||!validJob(data.job))return false
  const expanded=data.arsenalVersion===1
  if(data.arsenalVersion!==undefined&&!expanded||
    (expanded||data.starterClaimed!==undefined)&&data.starterClaimed!==true)return false
  const inventory=data.inventory
  if(!Array.isArray(inventory)||!inventory.length||
    (expanded?inventory.length!==weapons.length:inventory.length>9)||
    !count(data.weapon,inventory.length-1)||data.weapon>0&&!inventory[data.weapon])return false
  for(const [k,slot] of inventory.entries()){
    if(slot===null)continue
    if(!known(slot,['ammo','reserve'])||!count(slot.ammo,weapons[k].clip)||
      !count(slot.reserve,reserveLimit(k)-(weapons[k].throwable?slot.ammo:0)))return false
  }
  if(expanded){
    if(!Array.isArray(data.slots)||data.slots.length!==groups.length||
      data.slots.some((k,i)=>!groups[i].includes(k)))return false
    if(data.heat!==undefined&&(!Number.isFinite(data.heat)||data.heat<0||data.heat>1))return false
    if(data.overheat!==undefined&&typeof data.overheat!=='boolean')return false
    for(const k of ['holster','sling']){
      const id=data[k]
      if(id!=null&&(!count(id)||!isGun(id)||(categoryOf(id)===1)!==(k==='holster')))return false
    }
  }else if(['slots','heat','overheat','holster','sling'].some(k=>Object.hasOwn(data,k)))return false
  const titles=data.garage
  if(!Array.isArray(titles)||new Set(titles).size!==titles.length||
    !titles.every(k=>typeof k==='string'&&Object.hasOwn(fleetPrices,k)))return false
  if(data.favorites!==undefined&&(!Array.isArray(data.favorites)||
    !data.favorites.every(k=>titles.includes(k))||new Set(data.favorites).size!==data.favorites.length))return false
  for(const key of options){
    const row=data[key]
    if(row===undefined)continue
    if(!object(row))return false
    for(const [k,v] of Object.entries(row)){
      if(!titles.includes(k))return false
      if(key==='mods'?!count(v,2):key==='styles'?!count(v,Object.hasOwn(carPrices,k)?47:5):!validKit(v,k))return false
    }
  }
  return true
}
