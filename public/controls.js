export const bindings={
  KeyW:'前進',KeyS:'後退',KeyA:'向左',KeyD:'向右',ShiftLeft:'衝刺',Space:'跳躍 / 手煞車',ControlLeft:'蹲下 / 下降',
  AltLeft:'閃避',KeyE:'互動',KeyQ:'重擊',KeyF:'上下車',KeyG:'丟棄',KeyR:'換彈',KeyZ:'換肩',KeyP:'切換人稱',Home:'回正',
  KeyH:'後視',KeyI:'邀請',KeyJ:'委託車庫',KeyM:'地圖',KeyV:'扶正',KeyB:'修車',KeyC:'干擾',KeyL:'車燈 / 鎖定',KeyX:'發射',
  KeyK:'換座',KeyU:'脫困',KeyO:'引擎',KeyT:'駐車',KeyN:'喇叭',Comma:'左轉燈',Period:'右轉燈',Slash:'雙閃',
  ArrowLeft:'視角左',ArrowRight:'視角右',ArrowUp:'視角上',ArrowDown:'視角下'
}
const assignable=code=>/^(Key[A-Z]|AltLeft|ShiftLeft|Space|ControlLeft|Home|Arrow(Up|Down|Left|Right)|Comma|Period|Slash|BracketLeft|BracketRight|Backslash|Minus|Equal)$/.test(code)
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

const labels={Space:'空白',ControlLeft:'Ctrl',AltLeft:'Alt',ShiftLeft:'Shift',Comma:',',Period:'.',Slash:'/',BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'='}
export function keyHint(keys,text){
  if(!Object.keys(keys).length)return text
  return text.replace(/\b(?:[A-Z]|Shift|Ctrl|Alt|WASD)\b|空白/g,k=>{
    if(k==='WASD')return keyHint(keys,'W A S D')
    const code=keys[k.length===1?'Key'+k:({Shift:'ShiftLeft',Ctrl:'ControlLeft',Alt:'AltLeft','空白':'Space'})[k]]
    return code?labels[code]??code.replace(/^Key/,''):k
  })
}
export const colors=['#26daca','#f06069','#d395fa','#ffbd40','#4685ff','#e9f1ff','#ff68b8','#94d355']
export function outfit(p){return Number.isInteger(p.look)&&p.look>=0&&p.look<24?p.look:(p.id.charCodeAt(1)||0)%4}
export const handle=p=>p.number?p.name+' #'+p.number:p.name
