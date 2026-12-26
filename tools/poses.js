import { benches, shops, spawns } from '../public/map.js'
import { groups } from '../public/sync.js'

// 指定動作驗收。使用遊戲的場景、骨架與相機，這些定格不代表 AI 自行觸發事件。
export async function capturePoses(world, view, save) {
  const me = world.players.get('p1')
  Object.assign(me,spawns[3])
  const frame = world.snapshot()
  const state = Object.fromEntries(groups.map(k => [k, new Map(frame[k].map(a => [a.id,a]))]))
  const actors = Array.from(state.npcs.values())
  const role = name => actors.find(a => a.role === name)
  const ped = role('ped'), cop = role('cop'), clerk = role('clerk'), driver = role('driver')
  const { PI, sin, cos } = Math
  let t = 30
  async function take(actor, action, age, angle = .18, distance = 1.84, height = 1.1, focus = .82, change = {}, name = action) {
    const a = { ...actor, action, age, ...change }
    const yaw = a.yaw + angle
    const photo = {
      from:[a.x + distance*sin(yaw), a.y + height, a.z + distance*cos(yaw)],
      at:[a.x, a.y + focus, a.z]
    }
    // Align the exposure with either the open or closed phase of this actor's blink.
    const period = 2*PI/(1.82 + a.variant*.032)
    const offset = a.variant*1.73 + Number(a.id.slice(1))*.093
    const old = t
    t = (Math.ceil((t + offset + 1)/period) + (name === 'blink' ? 0 : .5))*period - offset
    state.npcs.set(a.id,a)
    view.render(t,t-old,state,me,{pos:me,yaw:me.yaw,pitch:0,photo})
    save('pose-' + name)
    state.npcs.set(actor.id,actor)
    await new Promise(resolve => setTimeout(resolve,16))
  }

  await take(ped,'idle',.75,0)
  await take(ped,'idle',.75,-PI/2,1.82,1.05,.82,{},'left')
  await take(ped,'idle',.75,PI/2,1.82,1.05,.82,{},'right')
  await take(ped,'idle',.75,PI,1.82,1.05,.82,{},'rear')
  await take(ped,'idle',.75,.04,.94,1.36,1.21,{},'close')
  await take(ped,'idle',.75,.04,.94,1.36,1.21,{},'blink')
  await take(ped,'idle',.75,0,5.3,1.26,1,{yaw:0},'medium')
  await take(ped,'idle',.75,0,22,1.7,1,{yaw:-.51},'far')
  for (const s of shops.slice(0,2)) {
    await take(ped,'wave',.49,.13,1.91,1.02,.96,{x:s.x+.96,z:s.z+6.2,yaw:0},s.type==='food'?'cool':'warm')
  }
  for (const args of [
    ['tilt',.71,.15,1.77], ['chin',.85,.38,1.85], ['cheeks',.8,.2,1.65,1.25,.72],
    ['belly',.74,.42], ['laugh',.51,.14,1.75,1.82,.87], ['point',.53,-.68,1.91,1.28,.87],
    ['wave',.88], ['stretch',.94,.38], ['cheer',.74,-.17], ['sit',.81,-.57,1.64,1.19,.7],
    ['jump',.25,.45,2.04,.92,.92], ['jump',.55,.45,2.04,.92,.92,{},'landing'],
    ['walk',.19,.72], ['jog',.42,.85], ['run',.21,-.88], ['flee',.39,1.04],
    ['sidestep',.26,.07,1.92,1.17,.79,{side:1,speed:1.8}], ['brake',.09,-.73],
    ['surprise',.13,.24], ['scared',.33,-.44], ['hurt',.13,.27,1.8,1.22,.91,{hit:.23,impact:.05,hp:65}],
    ['dead',.87,-1.02,2.09,2.24,.37,{hp:0}], ['stand',.39,-.91,2.04,1.55,.62],
    ['chair',1.5,.56,2.07,.91,.45,benches[0]]
  ]) await take(ped,...args)

  await take(actors.find(n=>n.role==='ped'&&n.variant>=12),'walk',.44,.27,1.9,1.1,.82,{},'office')
  await take(clerk,'register',PI/22,.84,1.54,1.81,1.11)
  await take(clerk,'trade',1.04,-.24,1.58,1.32,1.11)
  await take(clerk,'back',.42,.48,1.88,1.73,.92,{z:clerk.z-.69,speed:1.7})
  await take(role('dealer'),'cross',.7,-.15,1.61,1.42,1.08)
  for (const args of [
    ['angry',.14,.09], ['warn',.15,-.59], ['aim',.36,-.81], ['punch',.14,-.96],
    ['shoot',.04,-.58], ['reload',.58,.65,1.8,1.47,.91], ['cover',.47,.61,1.8,1.43,.72]
  ]) await take(cop,...args)

  await take(driver,'drive',1.21,-.49,2.81,1.18,.75)
  await take(role('passenger'),'drive',.86,.51,2.72,1.16,.74,{},'passenger')
  await take(role('rider'),'ride',.63,-.41,2.63,1.01,.52,{steer:.8,speed:6})
  await take(driver,'enter',.12,-1.09,2.19,1.19,.73)
  const patrol = actors.find(n=>n.role==='cop' && n.vehicle && n.seat===0)
  state.vehicles.get(patrol.vehicle).siren = true
  await take(patrol,'drive',.68,-.56,3.78,1.41,.72,{},'patrol')
  for (const [passenger, action, name] of [[driver,'exit','exit'],[role('swat'),'aim','swat']]) {
    const npc = world.find(passenger.id)
    world.leave(npc)
    state.vehicles.get(passenger.vehicle).seats[passenger.seat] = null
    await take(npc,action,.16,-.76,2.16,1.31,.83,{},name)
    state.npcs.set(npc.id,npc)
  }
}
