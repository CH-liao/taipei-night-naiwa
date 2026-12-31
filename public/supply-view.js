import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { objectModel } from './people.js'
import { supplyPoints, supplyTypes, visitPoints } from './supply-points.js'
import { showSupplyHint } from './supply-feedback.js'

const cache=new Map(), paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.65})
const steel=0x364354, edge=0x142335, paper=0xfffbec, warning=0xffbf48
const ammoKinds=Object.keys(supplyTypes).filter(type=>supplyTypes[type].field==='ammo')
let printed
function cratePaint(){
  if(printed)return printed
  const canvas=globalThis.document?.createElement('canvas')
  const ctx=canvas?.getContext?.('2d')
  if(!ctx)return paint
  // One shared atlas, two sides of each case. The blank final strip is
  // sampled by the coloured case and payload geometry.
  canvas.width=canvas.height=512
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,512,512)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='900 46px "Microsoft JhengHei",sans-serif'
  for(const [i,type] of ammoKinds.entries()){
    const x=i%2*256,y=Math.floor(i/2)*64
    ctx.fillStyle='#101c28'
    ctx.fillRect(x,y,256,64)
    ctx.fillStyle=supplyTypes[type].color
    ctx.fillText(type==='military'?'全補給':supplyTypes[type].name.replace(/備彈$|發射器備彈$/,''),x+128,y+32,229)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  printed=paint.clone()
  printed.map=map
  return printed
}
function geometry(type) {
  if(cache.has(type))return cache.get(type)
  const parts=[],{field,color,amount}=supplyTypes[type]
  function add(g,c,x,y,z) {
    const tint=new T.Color(c),n=g.attributes.position.count,a=new Float32Array(n*3)
    for(let i=0;i<n;i++)tint.toArray(a,3*i)
    parts.push(g.translate(x,y,z).setAttribute('color',new T.BufferAttribute(a,3)))
  }
  function box(c,x,y,z,w,h,d) {add(new T.BoxGeometry(w,h,d),c,x,y,z)}
  if(field==='hp'){
    const red=0xe33447
    // Compression straps, a folding handle, and solid crosses on both faces.
    box(red,0,0,0,.48,.315,.235)
    box(paper,0,.045,0,.485,.036,.239)
    for(const side of [-1,1]){
      box(edge,.08*side,.185,0,.026,.065,.058)
      box(steel,.188*side,0,0,.032,.336,.245)
      box(paper,0,-.012,side*.12,.066,.204,.02)
      box(paper,0,-.012,side*.12,.205,.064,.022)
      if(amount>25)box(color,.239*side,-.017,0,.046,.25,.215)
      if(amount===100)box(paper,.188*side,-.074,0,.05,.053,.264)
    }
    box(edge,0,.22,0,.189,.028,.056)
  }else if(field==='ammo'){
    const military=type==='military',belt=type==='belt'
    const lid=military?.054:.02,w=military?.8:belt?.62:.52,d=military?.46:.31
    // Two-sided colour bands and distinct exposed payloads keep the type
    // readable while the crate turns. All pieces share one instanced draw.
    box(military?0x46533d:steel,0,-.06,0,w,.21,d)
    box(edge,0,-.17,0,w+.02,.03,d+.014)
    box(color,0,lid,0,w+.024,.05,d+.022)
    for(const side of [-1,1]){
      box(edge,side*w*.36,-.05,0,.047,.266,d+.034)
      box(paper,side*w*.36,-.008,0,.052,.06,d+.048)
      box(color,0,-.103,side*(d/2+.006),w*.49,.032,.014)
    }
    function tube(c,x,y,z,r,h,tip=r,sides=8){
      add(new T.CylinderGeometry(tip,r,h,sides),c,x,y,z)
    }
    if(military){
      box(0x678152,0,.108,0,w+.018,.058,d+.012)
      for(const s of [-1,1]){
        box(edge,s*.135,.169,0,.036,.085,.058)
        box(warning,0,-.028,s*.245,.116,.18,.032)
        for(const i of [-1,1])add(new T.BoxGeometry(.166,.046,.028).rotateZ(-i*.55),
          paper,i*.151,-.036,s*.246)
      }
      box(edge,0,.218,0,.306,.035,.071)
    }else if(type==='rocket'){
      add(new T.CylinderGeometry(.077,.077,.468,10).rotateZ(-Math.PI/2),0x718057,-.044,.14,0)
      add(new T.CylinderGeometry(.008,.095,.192,10).rotateZ(-Math.PI/2),color,.27,.14,0)
      for(const s of [-1,1])box(edge,-.218,.14+s*.086,0,.12,.125,.025)
    }else if(type==='fire'){
      tube(0x479474,0,.14,0,.086,.16)
      tube(0x479474,0,.246,0,.086,.052,.032)
      tube(warning,0,.306,0,.031,.069)
      add(new T.BoxGeometry(.16,.039,.045).rotateZ(-.39),color,.069,.332,0)
    }else if(['smoke','grenade','flash'].includes(type)){
      const flash=type==='flash',round=type==='grenade'
      if(round||flash)add(new T.SphereGeometry(.124,10,6),color,0,.135,0)
      else tube(paper,0,.145,0,.091,.191)
      tube(flash?paper:edge,0,.136,0,round||flash?.128:.097,flash?.037:.054)
      tube(steel,0,.25,0,.072,.06)
      box(edge,.053,.288,0,.189,.032,.047)
      add(new T.TorusGeometry(.046,.009,4,10),warning,-.073,.303,0)
      if(round)box(edge,.141,.212,0,.028,.167,.051)
    }else{
      // Casings, exposed tips and bands indicate pistol, SMG, shells,
      // rifle, long rifle, linked belt and launcher rounds respectively.
      const [n,r,h,tip]={
        ammo:[3,.041,.09,.044],smg:[5,.032,.136,.046],shells:[3,.055,.159,0],
        rifle:[4,.034,.161,.072],sniper:[2,.042,.211,.098],belt:[7,.031,.151,.061],
        launcher:[2,.081,.096,.068]
      }[type]
      const wide=type==='launcher'||type==='shells'
      for(let i=0;i<n;i++){
        const x=(i-(n-1)/2)*r*2.33
        tube(wide?color:warning,x,.05+h/2,0,r,h)
        tube(wide?warning:steel,x,.07,0,r*1.06,.034)
        if(tip)tube(wide?edge:color,x,.05+h+tip/2,0,r*.85,tip,wide?r*.48:.006)
      }
      if(belt)box(edge,0,.139,0,.534,.037,.075)
    }
    if(printed){
      for(const g of parts)g.attributes.uv.array.fill(.04)
      const i=ammoKinds.indexOf(type)
      for(const side of [-1,1]){
        const badge=new T.PlaneGeometry(military?.42:.31,.096)
        if(side<0)badge.rotateY(Math.PI)
        const uv=badge.attributes.uv
        for(let j=0;j<uv.count;j++)uv.setXY(j,
          ((i%2)*256+4+uv.getX(j)*248)/512,1-(Math.floor(i/2)*64+4+(1-uv.getY(j))*56)/512)
        add(badge,0xffffff,0,military?-.101:-.052,side*(d*.5+(military?.037:.018)))
      }
    }
  }else if(type==='plate'){
    box(steel,0,0,0,.34,.359,.09)
    box(edge,0,.193,0,.244,.06,.09)
    for(const side of [-1,1]){
      box(color,0,.117,side*.05,.254,.032,.012)
      for(let i=0;i<4;i++)box(edge,0,.034-i*.05,side*.05,.254,.021,.012)
    }
  }else{
    // The visible pickups and the equipped vest/helmet use the same shell.
    const mesh=objectModel(field).children[0]
    parts.push(mesh.geometry.clone())
    if(type==='suit')for(const s of [-1,1]){
      box(steel,s*.303,.156,0,.137,.115,.355)
      box(color,s*.303,.19,0,.142,.025,.363)
      box(steel,s*.117,-.181,0,.205,.092,.35)
    }
  }
  const g=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  if(type==='patch')g.scale(.82,.82,.82)
  if(type==='aid')g.scale(1.22,1.22,1.22)
  g.center()
  cache.set(type,g)
  return g
}

// A small radial texture replaces per-pickup lights. The bright rim
// remains readable head-on, with a soft falloff over the contact shadow.
function haloTexture(){
  const n=64,rgba=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(x+y*n),r=Math.hypot(x+.5-n/2,y+.5-n/2)/(n/2)
    const strength=.8*Math.max(0,1-Math.abs(r-.67)/.065)+.2*Math.max(0,1-Math.abs(r-.67)/.32)
    rgba[i]=rgba[i+1]=rgba[i+2]=255
    rgba[i+3]=Math.round(255*strength)
  }
  const tex=new T.DataTexture(rgba,n,n)
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
export function supplyView(world,soft) {
  const batches=[],models={},colors={},stamp=new T.Object3D(),bounds=new T.Sphere(undefined,.91)
  const shape=new T.PlaneGeometry()
  function batch(g,m,n) {
    const b=new T.InstancedMesh(g,m,n)
    b.visible=false
    b.frustumCulled=false // Individual points are culled before packing.
    b.instanceMatrix.setUsage(T.DynamicDrawUsage)
    b.count=0
    world.add(b)
    batches.push(b)
    return b
  }
  for(const [type,s] of Object.entries(supplyTypes)){
    const count=supplyPoints.filter(p=>p.type===type).length
    if(!count)continue
    const material=s.field==='ammo'?cratePaint():paint
    models[type]=batch(geometry(type),material,Math.max(1,count))
    colors[type]=new T.Color(s.color)
  }
  const n=supplyPoints.length,axis=new T.Vector3(0,0,1),normal=new T.Vector3()
  const shade=batch(shape,new T.MeshBasicMaterial({map:soft,color:0x10182a,transparent:true,opacity:.76,depthWrite:false}),n)
  const ring=batch(shape,new T.MeshBasicMaterial({map:haloTexture(),
    transparent:true,opacity:.66,depthWrite:false,side:T.DoubleSide}),n)
  ring.setColorAt(0,colors.patch)
  ring.instanceColor.setUsage(T.DynamicDrawUsage)
  function put(b) {
    stamp.updateMatrix()
    b.setMatrixAt(b.count++,stamp.matrix)
  }
  let camera,limit,frustum,rear,timers,time,local,fadeAt=0,hintAt=-Infinity,hinted
  function draw(q) {
    if(timers?.has(q.id))return
    // Only the local player who cannot use the box sees it sink away.
    // The case, halo and shadow always use the same visibility multiplier.
    const fade=q.id===local?Math.max(0,1-(time-fadeAt)/.18):1
    if(!fade)return
    const dx=camera.x-q.x,dz=camera.z-q.z,dy=camera.y-q.y
    const d2=dx*dx+dz*dz+dy*dy
    if(d2>=limit*limit)return
    bounds.center.set(q.x,q.y+.34,q.z)
    if(!frustum.intersectsSphere(bounds)&&!rear?.intersectsSphere(bounds))return
    const size=fade*Math.min(1,(limit-Math.sqrt(d2))/8)
    const phase=time*2.1+q.z
    stamp.position.set(q.x,q.y+fade*(.405+.042*Math.sin(phase)),q.z)
    stamp.rotation.set(0,time*.77+q.x,0)
    stamp.scale.setScalar(size)
    put(models[q.type])
    stamp.quaternion.setFromUnitVectors(axis,normal.set(q.tiltX,1,q.tiltZ).normalize())
    stamp.position.y=q.y+.032
    stamp.scale.set(size*.99,size*.78,1)
    put(shade)
    ring.setColorAt(ring.count,colors[q.type])
    stamp.scale.setScalar(size*(1.38+.065*Math.sin(phase)))
    put(ring)
  }
  return {batches,update(t,pos,range,volume,cooldowns,mirror,me,keys){
    rear=mirror
    time=t;camera=pos;limit=range+8;frustum=volume;timers=cooldowns
    const hold=me?.supplyHold
    const point=hold&&!timers?.has(hold.point)?hold.point:null
    if(point!==local){
      local=point
      fadeAt=t
      if(point&&(hinted!==point||t-hintAt>2.4)){
        showSupplyHint(hold,me,keys)
        hinted=point;hintAt=t
      }
    }
    for(const b of batches)b.count=0
    visitPoints(camera.x,camera.z,limit,draw)
    for(const b of batches){
      b.visible=b.count>0
      if(!b.visible)continue
      b.instanceMatrix.clearUpdateRanges()
      b.instanceMatrix.addUpdateRange(0,b.count*16)
      b.instanceMatrix.needsUpdate=true
      if(b.instanceColor){
        b.instanceColor.clearUpdateRanges()
        b.instanceColor.addUpdateRange(0,b.count*3)
        b.instanceColor.needsUpdate=true
      }
    }
  }}
}
