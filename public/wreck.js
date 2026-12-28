import {fleetSpecs} from './rules.js'
// Only broken hulls get private vertex data. Restore before service, reuse
// or disposal. The crease follows the original silhouette and wheelbase.
export function wreckShell(body,kind){
  const spec=fleetSpecs[kind]
  let crushed,base
  function restore(){
    if(!crushed)return
    if(body.geometry===crushed)body.geometry=base
    crushed.dispose()
    crushed=base=null
    body.position.y=0
    body.rotation.z=0
  }
  function pose(v){
    if(!v.destroyed){restore();return}
    if(!crushed){
      base=body.geometry
      crushed=base.clone()
      const p=crushed.attributes.position
      const rigid=spec.tracks||kind==='tank',thin=spec.bike||kind==='bike'
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        const nose=Math.max(0,z/spec.d+.07),side=x/spec.w
        const load=Math.max(0,y/spec.height-.14)
        const buckle=Math.sin(z*6+side*5)*Math.min(.12,load*.14)
        p.setXYZ(i,x*(1-.18*nose)+buckle,
          y-Math.max(0,y-.18)*(rigid?.12:.19+.52*nose+.16*side)+buckle*.35,
          z-nose*nose*spec.d*(rigid?.18:.39)+buckle)
      }
      crushed.computeVertexNormals()
      crushed.computeBoundingSphere()
      body.rotation.z=thin?.87:rigid?.035:-.094
    }
    body.geometry=crushed
    const age=Math.max(0,18-v.respawn)
    body.position.y=age<.64?Math.max(0,age*(3.1-4.91*age)):0
  }
  return {pose,restore}
}
