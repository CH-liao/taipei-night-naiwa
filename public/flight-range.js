// A small projected flight range above the 2F optics bench. One operator
// drives a hologram. Observers use the same server clock and shot positions.
export const simulations=['溶甲','黑洞','反重力','躍遷','蟲洞']
export function rangeTask(lab){
 return ['溶甲 · 連擊橘靶剝除三層裝甲','黑洞 · 靠近橘靶吸入','反重力 · 提前 0.25 秒圈住橘靶','躍遷 · 對齊橘靶穿越',
   lab.gateX==null?'蟲洞 · 左鍵先放藍門':'蟲洞 · 離藍門兩公尺以上，在橘靶放出口'][lab.demo]
}
export const atRange=p=>p.hp&&!p.vehicle&&Math.abs(p.y-7)<1.9&&Math.hypot(p.x-1548,p.z+1418)<3
export const targetX=t=>1543+Math.sin(t*1.08)*3.5
export const rangeZ=-1431
export function rangePlot(k,motion){
 const {shared,light}=k
 for(const s of [-1,1])light(1543+s*5,10.3,rangeZ,.07,3.3,.07,0x54d3e3)
 const hits=(m,t)=>{
   const lab=shared.lab
   m.visible=lab?.demoEnd>t
   if(!m.visible)return
   return lab
 }
 const drone=[]
 for(let i=0;i<18;i++){
   const a=i*Math.PI/9
   drone.push([.89*Math.sin(a),0,Math.cos(a)*.89,.34,.17,.31,i%3?0x516e89:0x85e3ff])
 }
 drone.push([0,.16,0,1.29,.4,1.28,0x8370d1])
 motion(k,1543,10,-1423,drone,(m,t)=>{
   const lab=hits(m,t)
   if(!lab)return
   const jump=lab.flash>t&&lab.demo===3
   m.position.x=lab.aimX
   m.position.z=jump?rangeZ:-1423
   m.rotation.y=t
 })
 const plates=[]
 for(let j=-2;j<=2;j++)plates.push([j*.4,0,0,.35,1.33,.28,j%2?0xd7783a:0xffba46])
 motion(k,1543,10.4,rangeZ,plates,(m,t)=>{
   const lab=hits(m,t)
   if(!lab)return
   const u=lab.hit&&lab.flash>t?Math.sin((lab.flash-t)*Math.PI/.83):0
   m.position.x=u?lab.markX:targetX(t)
   m.position.y=10.4+(lab.demo===2?1.74*u:0)
   m.scale.set(1,1,1)
   if(lab.demo===0)m.scale.y=Math.max(.07,1-.28*(lab.layers||0)-.31*u)
   if(lab.demo===1){
     m.position.x+=u*(lab.shotX-lab.markX||0)
     m.scale.setScalar(1-.93*u)
   }
   m.rotation.z=lab.demo===3?u*3:0
   if(lab.demo===4)m.position.x+=u*((lab.entryX??lab.markX)-lab.markX||0)
 })
 for(const s of [-1,1]){
   const ring=[]
   for(let j=0;j<18;j++){
     const a=j*Math.PI/9
     ring.push([1.21*Math.cos(a),1.21*Math.sin(a),0,.13,.42,.12,s>0?0xff9940:0x669dff,a])
   }
   motion(k,1543,10.4,rangeZ,ring,(m,t)=>{
     const lab=hits(m,t)
     m.visible=!!lab&&lab.demo===4&&(s<0&&lab.gateX!=null||lab.flash>t&&lab.entryX!=null)
     if(m.visible){m.position.x=s<0?lab.gateX??lab.entryX:lab.shotX;m.rotation.z=s*t}
   })
 }
 for(const [mode,color] of [0x40f99e,0x9c62ef,0x67ccff,0xdd8bff,0xff9b46].entries()){
   motion(k,1543,10.4,-1427,[[0,0,0,.095,.095,7.7,color]],(m,t)=>{
     const lab=hits(m,t)
     m.visible=lab?.demo===mode&&lab.flash>t
     if(m.visible){m.position.x=lab.shotX;m.scale.x=m.scale.y=(lab.flash-t)*3}
   })
 }
}
