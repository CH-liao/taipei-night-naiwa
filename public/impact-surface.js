import {Raycaster,Vector3} from 'three'

// Body zones and damage remain authoritative. Place the client-side sparks
// on the visible coat, muzzle or boot along the incoming ray, never on a prop.
const ray=new Raycaster(),origin=new Vector3(),hits=[]
export function visibleContact(model,point,direction){
  if(!model?.visible||!direction)return point
  origin.copy(point).addScaledVector(direction,-.28)
  ray.set(origin,direction)
  ray.far=.4
  hits.length=0
  model.traverseVisible(m=>{
    if(m.isMesh&&m.name.startsWith('ox-'))ray.intersectObject(m,false,hits)
  })
  return hits[0]?.point??point
}
