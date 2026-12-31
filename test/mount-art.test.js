import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Matrix4,Raycaster} from 'three'
import {makeCar} from '../public/cars.js'
import {gunPose,stations,twinPods} from '../public/gunnery.js'
import {chainSide,boreLength,hardpoints} from '../public/mount-data.js'

test('Each rendered barrel follows the server muzzle through traverse, banking, recoil and obstruction',()=>{
  assert.deepEqual(Object.keys(hardpoints).sort(),Object.keys(stations).sort())
  for(const [kind,station] of Object.entries(stations)){
    const g=makeCar(kind),second=makeCar(kind)
    if(kind==='hive'){
      // Plasma originates in the luminous ventral iris, without a solid tube.
      const iris=g.getObjectByName('iris')
      assert.equal(iris.geometry,second.getObjectByName('iris').geometry)
      const v={kind,x:0,y:0,z:0,yaw:0,elevation:-Math.PI/2}
      const {muzzle}=gunPose(v)
      iris.geometry.computeBoundingBox()
      assert.ok(Math.hypot(muzzle.x,muzzle.z)<1e-6&&muzzle.y<iris.geometry.boundingBox.min.y)
      g.userData.dispose();second.userData.dispose()
      continue
    }
    const select=v=>kind==='frigate'?g.children.find(m=>m.name==='bore'&&(m.userData.base[2]>0)===(Math.cos(v.turret||0)>=0)):
      twinPods(kind)?g.getObjectByName(chainSide(v)<0?'leftChain':'rightChain'):
      kind==='fang'?g.getObjectByName(v.port?'rightBore':'leftBore'):
      g.getObjectByName('cradle')??g.getObjectByName('barrel')??g.getObjectByName('turret')
    let arm=select({})
    const length=hardpoints[kind][4]
    const untouched=second.getObjectByName(arm.name)
    assert.equal(arm.geometry,untouched.geometry)
    const pos=arm.geometry.attributes.position
    let tip=-Infinity
    for(let i=0;i<pos.count;i++)tip=Math.max(tip,pos.getZ(i))
    assert.ok(Math.abs(tip-length)<.003,kind+' visible muzzle plane '+tip)
    const v={kind,x:31,y:2.4,z:3.7,hp:100,speed:10,spin:.45,accel:3,pitch:.27,bank:-.36,seats:['p']}
    for(let i=0;i<127;i++){
      const angle=i*.066
      Object.assign(v,{yaw:angle+1.37,turret:station.arc*Math.sin(angle),elevation:station.low+(station.high-station.low)*(.5+.5*Math.cos(angle)),
        recoil:i%9/8,extension:i===0?0:i<80?1:i%37/36})
      v.port=kind==='salvo'?i%12:['falcon','voidwalker','fang'].includes(kind)||twinPods(kind)?i%2:0
      arm=select(v)
      g.position.copy(v)
      g.rotation.y=v.yaw
      g.userData.update(v,i/60,1/60,i%2?4:48)
      g.updateMatrixWorld(true)
      const muzzle=gunPose(v)
      const local=kind==='salvo'?new Vector3((v.port%4-1.5)*.49,(Math.floor(v.port/4)-1)*.526,length):new Vector3((v.port?1:-1)*(kind==='falcon'?.19:kind==='voidwalker'?.4485:0),0,length)
      const point=arm.localToWorld(local)
      assert.ok(point.distanceTo(muzzle.muzzle)<1e-6,kind+' frame '+i)
      assert.equal(arm.visible,boreLength(v)>0)
      if(arm.visible){
        const dir=arm.getWorldDirection(new Vector3())
        assert.ok(dir.distanceTo(muzzle.dir)<1e-6,kind+' orientation')
      }
      assert.equal(untouched.scale.z,1)
    }
    g.userData.dispose()
    second.userData.dispose()
  }
})

test('Outer bore clears the vehicle nose, armour and gunship gear at traverse limits',()=>{
  for(const [kind,{arc,low,high}] of Object.entries(stations)){
    const g=makeCar(kind),length=hardpoints[kind][4]
    const v={kind,hp:100,x:0,y:0,z:0,yaw:0}
    const shell=g.getObjectByName('coachwork')
    const margin=kind==='tank'?.183:kind==='apc'?.08:.043
    const headings=kind==='gunship'?[-180,-172,-170,-156,-90,-10,0,10,90,156,170,172,180]:[-180,-156,-90,0,90,156,180]
    for(const port of kind==='gunship'?[0,1]:[0])for(const degrees of headings){
      v.port=port
      const k=degrees/180
      v.turret=k*arc
      const floor=low
      for(const elevation of [floor,0,high]){
        v.elevation=elevation
        g.userData.update(v,0,1/60,4)
        g.updateMatrixWorld(true)
        const {joint,dir}=gunPose(v)
        for(const y of [-margin,0,margin]){
          const start=new Vector3().copy(joint)
          start.y+=y
          const ray=new Raycaster(start,new Vector3().copy(dir),.21*length,length)
          assert.equal(ray.intersectObject(shell).length,0,kind+' traverse '+v.turret+' pitch '+elevation)
        }
      }
    }
    g.userData.dispose()
  }
})

test('Tank wheel angle remains continuous over belt seams and the two tracks counterrotate in place',()=>{
  const g=makeCar('tank'),sprocket=g.getObjectByName('sprockets')
  const bogie=g.getObjectByName('bogies'),track=g.getObjectByName('tracks')
  const cloud=g.getObjectByName('trackPlumes')
  const v={kind:'tank',x:0,y:0,z:18,hp:1540,speed:0,yaw:0,spin:1,seats:['p']}
  const a=new Matrix4(),b=new Matrix4()
  const roll=i=>{
    sprocket.getMatrixAt(i,a)
    bogie.getMatrixAt(i*bogie.count/2,b)
    assert.ok(a.equals(b))
    return Math.atan2(a.elements[6],a.elements[5])
  }
  g.userData.update(v,0,1/60,7)
  assert.ok(roll(0)>0&&roll(1)<0)
  track.getMatrixAt(0,a)
  track.getMatrixAt(track.count/2,b)
  assert.ok(a.elements[14]<b.elements[14])
  assert.ok(cloud.visible&&cloud.count>6)
  let last=roll(0)
  v.speed=15
  v.spin=0
  for(let i=1;i<=240;i++){
    g.userData.update(v,i/60,1/60,8)
    const next=roll(0)
    const delta=Math.atan2(Math.sin(next-last),Math.cos(next-last))
    assert.ok(Math.abs(delta-15/60/.331)<1e-6,'wheel phase at '+i)
    last=next
  }
  g.userData.update({...v,lift:1},5,1/60,8)
  assert.equal(cloud.count,6)
  g.userData.update({...v,ignition:false},5,1/60,8)
  assert.equal(cloud.visible,false)
  g.userData.dispose()
})
test('tank auxiliary burst leaves its own rotating barrel even on a bank',()=>{
  const g=makeCar('tank'),barrel=g.getObjectByName('coax')
  const v={kind:'tank',coax:true,x:21,z:13,y:1,hp:50,speed:9,spin:.45,accel:2,seats:['solo']}
  const local=barrel.geometry.attributes.position
  let tip=0
  for(let j=0;j<local.count;j++)tip=Math.max(tip,local.getZ(j))
  assert.ok(Math.abs(tip-1.412)<.001)
  for(let i=0;i<=120;i++){
    Object.assign(v,{yaw:i*.062,turret:Math.cos(i*.12)*3,elevation:.21*Math.sin(i*.079)+.13,recoil:.12*(i%4)/3,extension:i%7?.98:1})
    g.position.copy(v);g.rotation.y=v.yaw;g.userData.update(v,i/60,1/60,5);g.updateMatrixWorld(true)
    assert.ok(barrel.localToWorld(new Vector3(0,0,tip)).distanceTo(gunPose(v).muzzle)<1e-6)
    assert.ok(gunPose(v).muzzle.z!==gunPose({...v,coax:false}).muzzle.z)
  }
  g.userData.dispose()
})
