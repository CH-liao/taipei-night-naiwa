import * as T from 'three'

// Boxes in a sector are opaque, front-sided orthogonal instances. At most
// one face in each parallel pair can face a perspective camera. Submit
// just the three positive faces and rotate each to the camera's side.
// This is evaluated per draw, including the rear lens, without CPU sorting
// or a second depth pass. Raster culling still removes edge-on/back faces
// (including when the eye is inside a slab). Leave glass and foliage alone.
function pairedFaces(cube){
  const g=cube.clone(),normal=g.attributes.normal
  const faces=Array.from(g.index.array).filter(i=>normal.getX(i)+normal.getY(i)+normal.getZ(i)>0)
  g.clearGroups()
  g.setIndex(faces)
  return g
}
function pairedMaterial(material){
  material.customProgramCacheKey=()=>'district-paired-faces'
  material.onBeforeCompile=shader=>{
    // The same Lambert program family also draws the terrain (not
    // instanced) and unmodified unit cylinders. Cube vertices have squared
    // radius .75. The cylinder and lantern are contained within radius² .5.
    shader.vertexShader=shader.vertexShader
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        float sideSign = 1.0;
        #ifdef USE_INSTANCING
          vec3 faceAxis = mat3(modelViewMatrix) * (mat3(instanceMatrix) * normal);
          vec3 boxOrigin = (modelViewMatrix * instanceMatrix[3]).xyz;
          if (dot(position, position) > 0.7 && dot(faceAxis, boxOrigin) > 0.0) sideSign = -1.0;
        #endif`)
      .replace('#include <color_vertex>',`#ifdef USE_INSTANCING_COLOR
          vColor = vec4(instanceColor, 1.0);
        #else
          #include <color_vertex>
        #endif`)
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal *= sideSign;')
      // Flip the normal axis and one tangent to preserve winding.
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed *= 1.0 + (sideSign - 1.0) * (normal + normal.zxy);`)
  }
  return material
}

// Downsample the two decorative sheets once on entering ultraLow. Retain
// their original canvases for an immediate return to full quality, but free
// the original GPU copies, including the district-light shader sampler.
function smaller(map){
  const source=map.image,canvas=document.createElement('canvas')
  canvas.width=source.width/2;canvas.height=source.height/2
  canvas.getContext('2d').drawImage?.(source,0,0,canvas.width,canvas.height)
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=map.colorSpace
  return texture
}

export function sectorQuality(shared){
  let reduced=false,low
  function apply(group){
    if(!low)return
    for(const m of group.children){
      if(reduced){
        if(m.material===shared.wall||m.material===shared.glow){
          if(m.geometry===shared.cube)m.geometry=low.cube
          m.material=m.material===shared.wall?low.body:low.lit
        }else if(m.material===shared.street)m.material=low.body
        else if(m.material===shared.text)m.material=low.text
        else if(m.material===shared.facades)m.material=low.facades
      }else{
        if(m.geometry===low.cube)m.geometry=shared.cube
        if(m.material===low.body)m.material=m.isInstancedMesh?shared.wall:shared.street
        else if(m.material===low.lit)m.material=shared.glow
        else if(m.material===low.text)m.material=shared.text
        else if(m.material===low.facades)m.material=shared.facades
      }
    }
  }
  function select(enable,sectors){
    if(reduced===enable)return
    reduced=enable
    if(reduced){
      low??={
        cube:pairedFaces(shared.cube),
        body:pairedMaterial(new T.MeshLambertMaterial({vertexColors:true})),
        lit:pairedMaterial(new T.MeshBasicMaterial()),
        text:new T.MeshBasicMaterial(),
        facades:new T.MeshBasicMaterial({vertexColors:true})
      }
      low.lit.color=shared.glow.color
      for(const key of ['text','facades']){
        low[key].color=shared[key].color
        low[key].map=smaller(shared[key].map)
        low[key].needsUpdate=true
        shared[key].map.dispose()
      }
      shared.street.map.dispose()
      shared.districtLight.dispose()
    }else{
      for(const key of ['text','facades']){
        low[key].map.dispose()
        low[key].map=null
        shared[key].map.needsUpdate=true
      }
      shared.street.map.needsUpdate=true
      shared.districtLight.needsUpdate=true
    }
    for(const s of sectors)apply(s.mesh)
  }
  function prepare(renderer,camera,scene){
    if(!reduced)return
    const group=new T.Group()
    for(const mat of [low.body,low.lit]){
      const mesh=new T.InstancedMesh(low.cube,mat,1)
      mesh.setColorAt(0,new T.Color())
      group.add(mesh)
    }
    for(const mat of [low.body,low.text,low.facades])group.add(new T.Mesh(shared.cube,mat))
    return renderer.compileAsync(group,camera,scene).finally(()=>{
      for(const mesh of group.children)if(mesh.isInstancedMesh)mesh.dispose()
    })
  }
  return {select,apply,prepare}
}
