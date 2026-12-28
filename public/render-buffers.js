// Only for nodes whose local transform never moves. Geometry and instances may animate.
export function freezeTransform(object){
  object.updateMatrix()
  object.matrixAutoUpdate=false
  return object
}

function upload(attribute,count){
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0,count*attribute.itemSize)
  attribute.needsUpdate=true
}

export function uploadInstances(mesh){
  if(!mesh.count)return
  upload(mesh.instanceMatrix,mesh.count)
  if(mesh.instanceColor)upload(mesh.instanceColor,mesh.count)
}
