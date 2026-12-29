import {plant,reach} from './boarding-grips.js'
import {thigh,shin} from './stance.js'

const {sin,cos,PI,min,max}=Math
const mix=(a,b,u)=>a+(b-a)*u
function ease(t,a,b){
  const u=max(0,min(1,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const pulse=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d))

// Convert car-local marks to the rotating rig. Until the pelvis has
// turned, the hand on the positive side of the body faces the nose.
function mark(f,x,y,z){
  const v=f.mount,q=v.yaw-f.yaw,dx=v.x-f.x,dz=v.z-f.z
  return {x:dx*cos(f.yaw)-dz*sin(f.yaw)+x*cos(q)+z*sin(q),
    y:v.y-f.y+y,z:dx*sin(f.yaw)+dz*cos(f.yaw)+z*cos(q)-x*sin(q)}
}

export function cockpitMotion(f,hip,body,limbs,seated){
  const {phase:t,access:a,side,out}=f
  const {low:p,kind,racing}=a
  const cage=kind==='buggy',wing=kind==='skycar',tub=kind==='dragster'||kind==='f1'
  const touch=ease(t,.092,.236),weight=ease(t,.182,.255)*(1-ease(t,racing||wing?.37:.515,racing||wing?.516:.673))
  const compress=out?pulse(t,.191,.283,.315,.45):pulse(t,.228,.318,.356,.482)
  const brace=pulse(t,.195,.318,.401,.535)
  const rise=cage?.152*ease(t,.37,.59):0
  const load=out?.064:.038
  const floor=f.mount.y-f.y
  hip.y=mix(hip.y,floor+p.crouch-load*compress+rise,weight)
  // Maintain room for the pelvis above the actual sill. The general
  // roof tuck was authored for a standing climb and would otherwise
  // put the bucket-seat pose below the running board.
  const cushion=a.y+.118
  const perch=racing?.387:wing?.398:kind==='hovercar'?.456:cage?.683:.428
  const bottom=mix(perch,cushion,kind==='gt1'?ease(t,.589,.766):ease(t,.614,.854))
  hip.y=max(hip.y,floor+bottom*pulse(t,.372,.518,.86,.969))
  hip.x=mix(hip.x,side*(.052*brace-.04*pulse(t,.407,.529,.568,.673)),weight)
  hip.z=mix(hip.z,-.037*brace-(racing?.174:wing?.102:0)*pulse(t,.306,.396,.493,.545),weight)
  const lean=.445+.177*compress
  body.y=mix(body.y,.228*cos(lean),weight)
  body.z=mix(body.z,.228*sin(lean),weight)
  body.rx=mix(body.rx,lean,weight)
  body.ry=mix(body.ry,side*(out?-.103:.091)*brace,weight)
  body.rz=mix(body.rz,side*(out?.098:-.052)*brace,weight)
  body.hy+=side*.213*brace
  body.hx-=.18*brace
  for(const [i,b] of limbs.entries()){
    const front=b.d===side,first=tub||wing?!front:front
    const early=out?!front:front
    const k=pulse(t,early?.129:.167,early?.238:.263,early?.476:.533,early?.572:.637)
    // After release, pass the forearm in front of the chest rather
    // than reaching overhead for the climbing grip of a tall cab.
    const tuck=pulse(t,.373,.45,.628,.748)
    if(tuck)reach(b,body,hip,{x:b.d*.202,y:hip.y+.266,z:hip.z+.345},tuck,0)
    if(k){
      const [x,y,z]=front?p.front:p.back
      reach(b,body,hip,mark(f,side*x,y,a.z+z),k,k,b.d*.11)
    }
    // Plant the outside boot on the road. Lift the other knee before
    // the hip crosses the cutout. On exit extend the heel first, then
    // push off with the palm nearest the rear quarter.
    const start=p.shift+(first?(out?-.072:-.114):(out?.103:.069))
    const u=ease(t,start,start+(first?.208:.171))
    const target=mark(f,side*(p.stand+.057),.095,a.landing+(front?.125:-.125))
    const swing=sin(PI*u)
    const goal=seated[i]
    const pedal=ease(t,first?.54:.598,racing?.752:.788)
    const relax=ease(t,racing?.741:.724,racing?.817:.862)
    const z=-(thigh*sin(goal.swing)+shin*sin(goal.swing+goal.bend))
    const shoe={x:mix(target.x,hip.x+b.d*.117,u),
      y:mix(target.y,floor+.098+p.over,u)+swing*(cage?.146:.102),
      z:mix(target.z,hip.z+.136,u)}
    shoe.y=mix(shoe.y,hip.y-(thigh*cos(goal.swing)+shin*cos(goal.swing+goal.bend)),ease(t,.658,.811))
    shoe.z=mix(shoe.z,hip.z+z,pedal)
    const toe=mix((out?-.092:.108)*swing,goal.swing+goal.bend+goal.pitch,pedal)
    // When an ankle rises above the hip the leg bends forwards.
    // Turning the roll angle through pi here would flip the knee.
    const fold=ease(t,.395,.487)
    shoe.x=mix(shoe.x,hip.x+b.d*.117,fold)
    shoe.z=max(hip.z-.24+.386*fold,shoe.z)
    shoe.y=min(shoe.y,hip.y-.077+ease(t,.471,.536)*.285)
    const leg=touch*(1-relax)
    if(fold<1)plant(b,hip,shoe,0,leg,toe)
    if(fold)plant(b,hip,shoe,0,fold*leg,toe,true)
    // The GT1 rim is just ahead of the knees. Rotate the inboard leg
    // under it before extending the boot onto the pedal.
    if(kind==='gt1'&&!front)b.yaw+=side*.21*pulse(t,.63,.696,.744,.817)
    if(kind==='dragster'&&front)b.yaw+=side*.39*pulse(t,.605,.689,.749,.82)
    if(cage&&front)b.yaw-=side*.224*pulse(t,.735,.817,.867,.927)
    if(wing&&side<0&&!front){
      const tuck=pulse(t,.482,.556,.636,.721)
      if(tuck)reach(b,body,hip,{x:b.d*.141,y:hip.y+.415,z:.28},tuck,0)
    }
  }
}
