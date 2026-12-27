// Keep a clear optical path through the local avatar in tight spaces.
// Never attach these materials to a wall, a target, or a remote player.
export const clearRadius=.024,featherRadius=.068
export function selfView(canvas){
  const source=new WeakMap(),variants=new WeakMap()
  const screen={value:{x:canvas.width,y:canvas.height}}
  function fade(base){
    if(variants.has(base))return variants.get(base)
    const local=base.clone()
    local.transparent=true
    local.customProgramCacheKey=()=> 'local-sight-v1'
    local.onBeforeCompile=shader=>{
      shader.uniforms.sightSize=screen
      shader.fragmentShader='uniform vec2 sightSize;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float radius=length(gl_FragCoord.xy - sightSize*.5)/sightSize.y;
        if(radius<=${clearRadius}) discard;
        diffuseColor.a*=smoothstep(${clearRadius},${featherRadius},radius);
        #include <opaque_fragment>`)
    }
    source.set(local,base)
    variants.set(base,local)
    return local
  }
  function apply(model,active){
    if(!active&&!model.userData.localSight)return
    screen.value.x=canvas.width
    screen.value.y=canvas.height
    model.userData.localSight=active
    model.traverse(child=>{
      if(!child.isMesh)return
      const base=source.get(child.material)??child.material
      child.material=active?fade(base):base
    })
  }
  return apply
}
