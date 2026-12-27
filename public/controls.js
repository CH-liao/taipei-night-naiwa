export const bindings={
  KeyW:'前進',KeyS:'後退',KeyA:'向左',KeyD:'向右',ShiftLeft:'衝刺',Space:'跳躍 / 手煞車',ControlLeft:'蹲下 / 下降',
  AltLeft:'閃避',KeyE:'互動',KeyQ:'重擊',KeyF:'上下車',KeyG:'丟棄',KeyR:'換彈',KeyZ:'換肩',KeyY:'切換人稱',Home:'回正',
  KeyH:'後視',KeyI:'邀請',KeyJ:'委託車庫',KeyP:'地圖',KeyM:'特殊載具召喚',KeyV:'扶正',KeyB:'修車',KeyC:'干擾',KeyL:'車燈 / 鎖定',KeyX:'發射',
  KeyK:'換座',KeyU:'脫困',KeyO:'引擎',KeyT:'駐車',KeyN:'喇叭',Comma:'左轉燈',Period:'右轉燈',Slash:'雙閃',
  ArrowLeft:'視角左',ArrowRight:'視角右',ArrowUp:'視角上',ArrowDown:'視角下',
  Tab:'武器輪盤',Digit1:'近戰',Digit2:'手槍',Digit3:'衝鋒槍',Digit4:'霰彈槍',
  Digit5:'突擊步槍',Digit6:'狙擊槍',Digit7:'重型武器',Digit8:'投擲物'
}
const assignable=code=>/^(Key[A-Z]|Digit[1-8]|Tab|AltLeft|ShiftLeft|Space|ControlLeft|Home|Arrow(Up|Down|Left|Right)|Comma|Period|Slash|BracketLeft|BracketRight|Backslash|Minus|Equal)$/.test(code)
// Version 1 saved overrides by the *old default key*. Reserve custom
// physical keys first (including Y), then fill unbound actions. Missing
// overrides use the new defaults. An old P/M swap is preserved by intent.
export const keyVersion=3
export function migrateKeys(keys,version){
  const actions=Object.keys(bindings),physical=new Set(),mapped=new Map()
  const old=!(version>=2)
  if(keys&&typeof keys==='object')for(const [name,key] of Object.entries(keys)){
    if(!Object.hasOwn(bindings,name)||typeof key!=='string'||!assignable(key)||physical.has(key))continue
    if(name===key||old&&name==='KeyY')continue
    const action=old&&name==='KeyP'?'KeyY':old&&name==='KeyM'?'KeyP':name
    mapped.set(action,key);physical.add(key)
  }
  for(const action of actions)if(!mapped.has(action)&&!physical.has(action)){
    mapped.set(action,action);physical.add(action)
  }
  for(const action of actions)if(!mapped.has(action)){
    const spare=actions.find(key=>!physical.has(key))
    mapped.set(action,spare);physical.add(spare)
  }
  return Object.fromEntries([...mapped].filter(([name,key])=>name!==key))
}
export function remap(keys,action,physical){
  if(!Object.hasOwn(bindings,action)||!assignable(physical))return false
  const old=keys[action]??action
  const previous=Object.keys(bindings).find(k=>(keys[k]??k)===physical)
  if(previous)keys[previous]=old
  keys[action]=physical
  return true
}
export function resolveKey(keys,code){
  if(!assignable(code))return code
  for(const name in keys)if(keys[name]===code&&Object.hasOwn(bindings,name))return name
  return keys[code]?null:code
}

const labels={Space:'空白',ControlLeft:'Ctrl',AltLeft:'Alt',ShiftLeft:'Shift',Comma:',',Period:'.',Slash:'/',BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'}
export const bindingLabel=code=>labels[code]??code.replace(/^(Key|Digit)/,'')
export function keyHint(keys,text){
  if(!Object.keys(keys).length)return text
  // Numeric labels are formatted in isolation. Leave ammo and prices alone.
  if(/^[1-8]$/.test(text))return bindingLabel(keys['Digit'+text]??'Digit'+text)
  return text.replace(/\b(?:[A-Z]|Shift|Ctrl|Alt|WASD|Home|Tab)\b|空白/g,k=>{
    if(k==='WASD')return keyHint(keys,'W A S D')
    const code=keys[k.length===1?'Key'+k:({Shift:'ShiftLeft',Ctrl:'ControlLeft',Alt:'AltLeft',Home:'Home',Tab:'Tab','空白':'Space'})[k]]
    return code?bindingLabel(code):k
  })
}
export const colors=['#26daca','#f06069','#d395fa','#ffbd40','#4685ff','#e9f1ff','#ff68b8','#94d355']
export function outfit(p){return Number.isInteger(p.look)&&p.look>=0&&p.look<24?p.look:(p.id.charCodeAt(1)||0)%4}
export const handle=p=>p.number?p.name+' #'+p.number:p.name
