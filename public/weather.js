import {roadMoisture} from './contact-material.js'
import {sites} from './exploration.js'
import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import {parking,solids,bridgeY,riverZ,expressY} from './world-regions.js'
import {walls,water as waterways,airBounds,airport,arcades,garage,shops,skywalk,warehouse,venues,busStops,marketRows,flyoverX} from './map.js'
import {vendors} from './urban.js'

// Keep all geometry. Upload a new compact set of instances only when a
// whole cell enters/leaves the view, never on each frame within a cell.
export function visibility(mesh,movable){
  const cells=new Map(),matrix=new T.Matrix4(),bounds=new T.Box3()
  mesh.geometry.computeBoundingBox()
  mesh.computeBoundingSphere()
  const matrices=mesh.instanceMatrix.array,colors=mesh.instanceColor.array
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    const [x,z]=[matrix.elements[12],matrix.elements[14]]
    const key=Math.floor(x/32)+Math.floor(z/32)*128
    if(!cells.has(key))cells.set(key,{extent:new T.Box3(),indices:[],visible:true})
    const part=cells.get(key)
    part.extent.union(bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix))
    part.indices.push(i)
  }
  const groups=[...cells.values()]
  for(const part of groups){
    const n=part.indices.length
    part.matrices=new Float32Array(n*16)
    part.colors=new Float32Array(n*3)
    for(const [i,k] of part.indices.entries()){
      const pivot=movable?.get(k)
      if(pivot){pivot.cell=part;pivot.slot=i}
      part.matrices.set(matrices.subarray(k*16,k*16+16),i*16)
      part.colors.set(colors.subarray(k*3,k*3+3),i*3)
    }
    part.indices=null
    part.extent.expandByScalar(1.25)
  }
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  const previous=new T.Frustum(),mirror=new T.Frustum(),position=new T.Vector3()
  let valid=false,hadMirror=false
  function same(a,b){
    for(let i=0;i<6;i++)if(!a.planes[i].equals(b.planes[i]))return false
    return true
  }
  return (frustum,eye,rear)=>{
    // Compare plane values, since both cameras mutate the same objects in place.
    if(valid&&position.equals(eye)&&hadMirror===!!rear&&same(previous,frustum)&&(!rear||same(mirror,rear))){
      let changed=false
      for(const part of groups)if(part.changed){changed=true;break}
      if(!changed)return
    }
    valid=true;position.copy(eye);previous.copy(frustum)
    hadMirror=!!rear
    if(rear)mirror.copy(rear)
    let dirty=false
    for(const part of groups){
      const visible=frustum.intersectsBox(part.extent)||part.extent.distanceToPoint(eye)<32||!!rear?.intersectsBox(part.extent)
      if(visible&&part.changed){dirty=true;part.changed=false}
      if(visible===part.visible)continue
      part.visible=visible
      dirty=true
    }
    if(!dirty)return
    let count=0
    for(const part of groups)if(part.visible){
      matrices.set(part.matrices,count*16)
      colors.set(part.colors,count*3)
      count+=part.colors.length/3
    }
    mesh.count=count
    if(!count)return
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,count*attr.itemSize)
      attr.needsUpdate=true
    }
  }
}

const {minX,maxX,minZ,maxZ}=airBounds
const {max,min,abs,sin,cos}=Math
export function ridge(x,z){
  // Ridges rise outside the clear air corridor, beyond the soft return line.
  const d=max(minX-x,x-maxX,minZ-z,z-maxZ)
  // Outside scenery uses a coarse ~60 m grid. Lower every surrounding
  // vertex, including the next cell beyond the driveway and retaining walls.
  // Keep all four coarse-grid vertices under the deepest floor and its access tunnels.
  if(abs(x-1580)<256&&abs(z+1444)<207||abs(x+1530)<225&&abs(z-90)<178)return -72
  const river=waterways[0]
  if(abs(x-river.x)<river.w/2+62&&abs(z-river.z)<river.d/2+55)return river.y-river.depth-2
  const underground=abs(x-1670)<190&&abs(z+710)<154||abs(x-96)<85&&abs(z+480)<160||parking.some(p=>abs(x-p.x)<92&&abs(z-p.z)<96)
  const interior=abs(x-1679)<110&&abs(z+1444)<110||sites.some(s=>abs(x-s.x)<s.w/2+90&&abs(z-s.z)<s.d/2+90)||x>=330&&x<750&&abs(z+1650)<78
  return (interior?-24:underground?-10:-.84)+T.MathUtils.smoothstep(d,20,96)*(103+18*sin(x*.061+z*.035)+12*cos(z*.077-x*.036))
}

export function beacons({box,bulb,bloom}){
  function mast(x,z,yaw){
    const y=ridge(x,z)
    box(0x626462,x,y+2,z,.86,19,.86)
    bulb(0xff5c37,x,y+11.5,z,1.14,1.17,1.14)
    bloom(0xff5332,x,y+11.5,z,12.4,12.4,1,yaw)
  }
  for(let x=minX;x<=maxX;x+=57){
    mast(x,minZ-66,0)
    mast(x,maxZ+66,Math.PI)
  }
  for(let z=minZ;z<=maxZ;z+=57){
    mast(minX-66,z,Math.PI/2)
    mast(maxX+66,z,-Math.PI/2)
  }
}

function countryside(random){
  const width=maxX-minX+550,depth=maxZ-minZ+550
  const terrain=new T.PlaneGeometry(width,depth,76,88)
  terrain.rotateX(-Math.PI/2)
  const vertices=terrain.attributes.position,colors=[],color=new T.Color()
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i),y=ridge(x,z)
    vertices.setY(i,y)
    color.setHex(y>72?0x66757a:y>1?0x3b554e:0x3e5247).multiplyScalar(.64+random()*.44)
    colors.push(color.r,color.g,color.b)
  }
  terrain.computeVertexNormals()
  terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  // An irregular patchwork of farms, tree lines and drainage channels is
  // visible on long turns above the river, at a fraction of a draw per plot.
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d')
  g.fillStyle='#789a97'
  g.fillRect(0,0,512,512)
  let y=0
  while(y<512){
    const h=29+Math.floor(random()*53)
    for(let x=0;x<512;){
      const w=23+Math.floor(random()*93)
      g.fillStyle=['#d1d8ca','#a0bcab','#8fa6a3','#91ac9e','#bac397'][Math.floor(random()*5)]
      g.fillRect(x,y,w-2,h-2)
      g.fillStyle='#4759513f'
      for(let i=6;i<h;i+=6)g.fillRect(x,y+i,w-2,1)
      x+=w
    }
    y+=h
  }
  for(let i=0;i<8200;i++){
    g.fillStyle=i%3?'#13232134':'#dbdcca32'
    g.fillRect(random()*512,random()*512,random()*5+1,random()*5+1)
  }
  const map=new T.CanvasTexture(c)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(9,11)
  const mesh=new T.Mesh(terrain,new T.MeshLambertMaterial({map,vertexColors:true,flatShading:true}))
  mesh.name='outer-ridges'
  return mesh
}

function rainStreaks(random){
  const positions=[]
  for(let i=0;i<990;i++){
    const x=random()*22,y=random()*14,z=random()*22
    positions.push(x,y,z,x,y,z)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},intensity:{value:0},
      covers:{value:Array.from({length:capacity},()=>new T.Vector4())},
      eaves:{value:new Float32Array(capacity)},coverCount:{value:0}},
    vertexShader:`
      uniform float clock;
      uniform float intensity;
      uniform vec4 covers[${capacity}];
      uniform float eaves[${capacity}];
      uniform int coverCount;
      varying float opacity;
      void main(){
        float end=mod(float(gl_VertexID),2.);
        vec3 tile=vec3(22.,14.,22.);
        vec3 drift=vec3(1.3,-11.,.46);
        vec3 p=mod(position+clock*drift-cameraPosition,tile)-tile*.5;
        p+=drift*(end*.038);
        opacity=intensity*(.15+.25*end)*(1.-smoothstep(6.,11.,length(p)));
        // Evaluate the same world-space segment for both endpoints. That
        // also stops slanted streaks clipping under a roof at a threshold.
        vec3 middle=cameraPosition+p+drift*((.5-end)*.038);
        if(middle.y-.21<${waterways[0].y}&&abs(middle.x-(${waterways[0].x}))<${waterways[0].w/2}&&abs(middle.z)<${waterways[0].d/2}.0)opacity=0.;
        // Analytic undersides match sheltered() and the shared ramp surfaces.
        // Do this per streak, including the rear lens and both deck edges.
        if(abs(middle.x+448.)<10.03&&abs(middle.z)<768.01){
          float road=8.*clamp((768.-abs(middle.z))/87.,0.,1.);
          if(middle.y-.21<road-.91)opacity=0.;
        }
        if(middle.x>=-336.03&&middle.x<=.03&&(${riverZ.map(z=>'abs(middle.z-('+z+'.))<9.01').join('||')})){
          float bridge=clamp((min(middle.x+336.,-middle.x)-12.)*.22,0.,13.2);
          if(middle.y-.21<bridge-.76)opacity=0.;
        }
        for(int j=0;j<coverCount;j++){
          vec4 roof=covers[j];
          if(middle.y-.21<eaves[j] && all(lessThan(abs(middle.xz-roof.xy),roof.zw+vec2(.026,.009)))){
            opacity=0.;break;
          }
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
      }
    `,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.54,.68,.82,opacity);
        #include <colorspace_fragment>
      }
    `
  }))
  rain.frustumCulled=false
  rain.name='rain-streaks'
  let previous
  rain.onBeforeRender=(_renderer,_scene,lens)=>{
    const list=rainCovers(lens.position)
    if(previous===list)return
    previous=list
    const u=rain.material.uniforms
    u.coverCount.value=list.length
    list.forEach((b,i)=>{
      u.covers.value[i].set(b.x,b.z,b.w/2,b.d/2)
      u.eaves.value[i]=b.base
    })
    rain.material.uniformsNeedUpdate=true
  }
  return rain
}

// Closed venues without a rooftop destination still have a physical roof.
// Use only the highest full slab, never props or underground passage lids.
const venueCovers=[]
for(const s of sites){
  if(s.roof||s.open)continue
  const ceiling=Math.max(...s.floors.map(f=>f.y))+1.9
  let top
  for(const wall of walls){
    if(wall.site!==s.id||wall.base<ceiling||wall.h>1||wall.w<s.w*.6||wall.d<s.d*.65)continue
    if(!top||top.base<wall.base)top=wall
  }
  if(top)venueCovers.push(top)
}
// Project the actual upper deck into the same rain mask used by NPCs.
export const roofs=[...venueCovers,...sites.filter(s=>s.roof).map(({x,z,w,d,floors})=>({
  x,z,w,d,base:Math.max(...floors.map(f=>f.y))-.34
})),...shops.filter(s=>s.id!==garage.id).map(s=>({x:s.x,z:s.z-1,w:10,d:9,base:4})),
  ...shops.filter(s=>s.id!==garage.id).map(s=>({x:s.x,z:s.z+3.81,w:10.1,d:1,base:2.875})),
  {x:24,z:-73.5,w:26,d:22,base:5.4},{...warehouse,w:11,d:11,base:4.2},skywalk,
  ...arcades.map(a=>a.canopy),...venues.map(v=>v.shell.at(-1)),
  ...[...busStops,...marketRows].map(b=>b.roof),
  ...vendors.map(v=>v.awning),{x:flyoverX,z:0,w:11.4,d:118,base:4.96},
  ...airport.hangars.map(b=>({...b,base:b.h})),
  ...solids.filter(b=>b.style==='deck'||b.style==='awning'||b.style==='stall'||b.base>=3&&b.w>3&&b.d>3),
  ...solids.filter(b=>b.style==='canopy'||b.style==='sail'||b.style==='leafRoof'||b.style==='kioskCover')]
export const sheltered=({x,y,z})=>{
  if(abs(x+448)<10&&abs(z)<768&&y<expressY(z)-.91)return true
  if(x>=-336&&x<=0&&y<bridgeY(x)-.76&&riverZ.some(b=>abs(z-b)<9))return true
  return roofs.some(b=>y<b.base&&abs(x-b.x)<b.w/2&&abs(z-b.z)<b.d/2)
}

// The 22 m rain tile is centred on each lens. Include the whole tile plus
// the slanted segment on both sides of every cell boundary. No roof cap.
const coverCells=new Map(),empty=[]
const cell=x=>Math.floor(x/16)
let capacity=1
for(const roof of roofs){
  const {x,w,z,d}=roof
  for(let i=cell(x-w/2-12);i<=cell(x+w/2+12);i++){
    for(let j=cell(z-d/2-12);j<=cell(z+d/2+12);j++){
      const key=i+':'+j
      if(!coverCells.has(key))coverCells.set(key,[])
      capacity=Math.max(capacity,coverCells.get(key).push(roof))
    }
  }
}
export const rainCovers=({x,z})=>coverCells.get(cell(x)+':'+cell(z))??empty

export function climate(scene,{sky,water,weather,key,rim,ambient,random}){
  const rain=rainStreaks(random)
  scene.add(freezeTransform(countryside(random)),rain)
  const uniforms=water.material.uniforms
  const dusk=new T.Color(0x3b4853),day=new T.Color(0xb7cdce),fog=new T.Color(0x899a9d)
  const skyDay={value:0},skyRain={value:0},clock={value:0},lightning={value:0}
  sky.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{daylight:skyDay,showers:skyRain,horizon:{value:scene.fog.color},
      cloudNoise:uniforms.noise,skyTime:clock,bolt:lightning})
    shader.fragmentShader=`
    uniform float daylight,showers,skyTime,bolt;
    uniform sampler2D cloudNoise;
    uniform vec3 horizon;
    float vapour(vec2 uv){
      vec2 grid=fract(uv);
      return texture2D(cloudNoise,(floor(uv)+grid*grid*(3.-2.*grid)+.5)/256.).r;
    }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float h=vMapUv.y,az=vMapUv.x*6.2831853;
      float elevation=(h-.20635)*1.9792;
      vec3 skyDir=vec3(cos(az)*cos(elevation),sin(elevation),sin(az)*cos(elevation));
      vec2 wind=vec2(.046,.014)*skyTime;
      vec2 p=skyDir.xz*3.1/max(.12,skyDir.y+.04)+wind;
      float density=.54*vapour(p)+.26*vapour(p*2.17+wind)+.14*vapour(p*5.1)+.06*vapour(p*13.);
      float cover=smoothstep(.51-.34*showers,.73-.27*showers,density);
      vec3 sunDir=normalize(vec3(cos(skyTime*.008727),.25+.92*daylight,sin(skyTime*.008727)));
      float sun=max(0.,dot(skyDir,sunDir));
      vec3 noon=mix(vec3(.58,.8,.97),vec3(.034,.245,.69),smoothstep(.22,.91,h));
      noon+=vec3(1.,.82,.56)*(.54*pow(sun,24.)+1.4*pow(sun,780.)+smoothstep(.99945,.9998,sun));
      float duskTint=daylight*(1.-daylight)*4.;
      noon+=vec3(.78,.19,.032)*duskTint*(1.-smoothstep(.22,.61,h));
      outgoingLight=mix(outgoingLight,noon,daylight*smoothstep(.19,.285,h));
      vec3 cloud=mix(vec3(.044,.066,.11),vec3(1.,.974,.94),daylight);
      cloud*=mix(1.2,.72,density)*(1.-.77*showers);
      outgoingLight=mix(outgoingLight,cloud,cover*smoothstep(.21,.34,h)*(.45+.55*max(daylight,showers)));
      outgoingLight*=1.-showers*.45;
      if(bolt>0.){
        float x=fract(vMapUv.x+.21*floor(skyTime/8.)+.5)-.5;
        float arc=x+.007*sin(76.*h)+.002*sin(381.*h)+.0008*sin(946.*h);
        float flash=(1.-smoothstep(.01,.14,abs(x)))*cover;
        float fork=min(abs(arc),abs(arc-.27*max(0.,.43-h)));
        outgoingLight+=vec3(.57,.74,1.)*bolt*(.28*flash+(1.-smoothstep(.00034,.0013,fork))*smoothstep(.27,.36,h)*(1.-smoothstep(.42,.61,h)));
      }
            // At zero elevation the dome's vertical UV is .20635. Match the
        // very same fog colour applied to distant geometry on both sides.
        outgoingLight=mix(horizon,outgoingLight,smoothstep(.203,.262+.065*daylight,vMapUv.y));
        #include <opaque_fragment>
      `)
  }
  // Submit the transparent rain pass once in the lobby, even on a dry
  // day. Otherwise the first wet street pays for shader and buffer setup.
  const marineHaze=new T.Color(0x83b3bb),ridgeHaze=new T.Color(0x9faf99)
  let exposure=0,previousTime=0
  let rainReady=false
  return (time,camera,conditions,detail=0,state,seconds=0)=>{
    const {night,rain:strength,mist}=conditions
    const daylight=1-night,up=T.MathUtils.smoothstep(camera.position.y,12,89)
    skyDay.value=weather.ambient.value=uniforms.skyLight.value=daylight
    skyRain.value=uniforms.rainfall.value=strength
    weather.rain.value=conditions.wetness??strength
    clock.value=conditions.seconds??time
    const pulse=clock.value%8-4
    lightning.value=(conditions.storm??0)*Math.max(0,1-Math.abs(pulse)/.26)
    key.intensity=.23*lightning.value+1.99+daylight*1.49-strength*.65
    rim.intensity=1.38-.44*daylight-strength*.23
    ambient.intensity=1.34+.89*daylight+mist*.14
    scene.fog.density=(.0072+.0022*strength+.0035*mist-.0007*daylight)*(1-.37*up)*(1-.67*T.MathUtils.smoothstep(camera.position.y,95,490))
    // Keep the library visible along the open palm avenue. Ease the
    // transition away from the axis and retain the storm and mist terms.
    const {x:cx,z:cz}=camera.position
    const avenue=(1-T.MathUtils.smoothstep(Math.abs(cz-516),21,101))*(1-T.MathUtils.smoothstep(Math.abs(cx-57),148,207))
    // Open coast, runways and hills have longer sight lines. Preserve
    // the weather response and the existing camera draw distance.
    const outer=T.MathUtils.smoothstep(Math.max(Math.abs(cx),Math.abs(cz)),880,1110)
    scene.fog.density*=1-.26*up*(.74+.26*strength)
    scene.fog.density*=1-.23*outer*(1-.65*strength)*(1-.84*mist)*(1-.53*up)
    scene.fog.density*=1-.34*avenue*(1-.5*strength)*(1-.55*mist)
    scene.fog.color.copy(dusk).lerp(day,daylight).lerp(fog,mist*.53+strength*.24)
    // Use the existing three lights. Underground illumination is independent of
    // outdoor lightning and becomes more directional below the civilian floors.
    const cy=camera.position.y
    const coast=T.MathUtils.smoothstep(-cx,960,1130)
    const ridge=T.MathUtils.smoothstep(cy,38,90)*outer*(1-coast)
    scene.fog.color.lerp(marineHaze,.23*coast*daylight).lerp(ridgeHaze,.2*ridge*daylight)
    scene.fog.density*=1+.078*ridge*mist
    weather.rain.value=roadMoisture(cx,cz,conditions.wetness??strength)
    const inside=cy<-.8||sites.some(s=>Math.abs(cx-s.x)<s.w*.5&&Math.abs(cz-s.z)<s.d*.5&&
      cy<s.floors.reduce((top,f)=>Math.max(top,f.y),s.base))
    exposure+=((inside?.157:0)-exposure)*(1-Math.exp(-Math.min(.1,Math.max(0,time-previousTime))*3.6))
    previousTime=time
    ambient.intensity+=exposure
    if(cy<0&&cx>1455&&cx<1725&&Math.abs(cz+1444)<110){
      const depth=T.MathUtils.smoothstep(-cy,0,46)
      const start=state?.craft?.get?.('cclassified')?.startEnd
      const reveal=start?T.MathUtils.smoothstep(seconds-start,-3,0):0
      const bay=cx>1595&&cy< -30
      key.intensity=bay?1.22+1.4*reveal:1.95-depth*.49
      rim.intensity=bay?1.2+reveal:1.4
      ambient.intensity=bay?.73+.42*reveal:1.44-.43*depth
      scene.fog.density=.008
      scene.fog.color.setHex(bay?0x231c38:0x152640)
    }else if(cy< -1&&Math.abs(cx+1530)<245&&Math.abs(cz-90)<225){
      const depth=T.MathUtils.smoothstep(-cy,1,38)
      key.intensity=1.86-.67*depth
      rim.intensity=1.13
      ambient.intensity=1.52-.33*depth
    }
    scene.background.copy(scene.fog.color)
    rain.geometry.setDrawRange(0,detail===0?1980:detail===1?1200:detail===2?600:detail===3?360:240)
    rain.visible=camera.position.y>=-.52&&(!rainReady||strength>.02)&&!(camera.position.y<0&&cx>=1570&&cx<=1770&&cz>=-770&&cz<=-682)
    rainReady=true
    rain.material.uniforms.clock.value=time
    rain.material.uniforms.intensity.value=strength
  }
}
