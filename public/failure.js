// Rates are in seconds. Keep a full precision reservoir on the simulation
// and send only changes in the gauge. Switching off the motor lets it cool.
export function cooling(v,dt){
  if(!(v.damage?.front>.48)||v.kind==='bike'||v.kind==='nova'||v.kind==='hovercar')return
  const m=v._, hole=(v.damage.front-.48)/.52
  const running=v.ignition!==false&&!v.seized
  const load=Math.min(1,Math.abs(v.speed)/29+Math.max(0,v.accel||0)/10)
  m.fluid=Math.max(0,(m.fluid??(v.coolant??100)/100)-hole*dt*(running?.03+.016*load:.005))
  const rise=running?(.056+.079*load)*(1-m.fluid)-.06*m.fluid:-.084
  m.heatGauge=Math.max(0,Math.min(1,(m.heatGauge??(v.tempGauge||0)/100)+dt*rise))
  v.coolant=Math.round(m.fluid*100)
  v.tempGauge=Math.round(m.heatGauge*100)
  if(v.seized||m.heatGauge>=1){
    v.seized=true
    if(Math.abs(v.speed)<.8)v.ignition=false
  }
}
export function restoreEngine(v){
  if(v.seized)v.ignition=true
  if(v._){v._.fluid=1;v._.heatGauge=0}
  v.tempGauge=0
  v.coolant=100
  v.seized=false
  v.struts=0
  v.airDamage=null
}
export function strikeStrut(v,s,x,z){
  if(s.noTyres||!s.axles?.length)return
  let near=.45,index=-1
  for(let i=0;i<s.axles.length;i++){
    const [a,,b]=s.axles[i],d=(x-a/s.w)**2+(z-b/s.d)**2
    if(d<near){near=d;index=i}
  }
  if(index>=0)v.struts=(v.struts||0)|(1<<index)
}
