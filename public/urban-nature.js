import * as T from 'three'
import {terrain,regionAt,crossesRoad,supplySites} from './world-regions.js'

const {sin,cos,min,max,abs,PI}=Math
const turn=2*PI
// Scramble regularly spaced planting coordinates so neighbouring trees
// do not repeat the same crown and height along a whole switchback.
const seed=(x,z)=>{
  const f=sin(x*12.9898+z*78.233)*43758.5453
  return f-Math.floor(f)
}
const colours=new Map()
const palettes={
  camphor:[0x1d4331,0x436936,0x91a74b],
  banyan:[0x123e39,0x35704b,0x729849],
  terminalia:[0x2e4932,0x65853c,0xb6af50],
  flame:[0x34472e,0x66883c,0xe66c37],
  cedar:[0x183a34,0x367457,0x81a96d],
  pine:[0x193831,0x436849,0x839750]
}
const stone=[0x373f36,0x65695b,0x8f8e78],shrub=[0x203e2e,0x537336,0x97aa52]
const bark=[0x392e27,0x684b34,0x916b49,0x573c2e]
export function treeKind(x,z){
  const district=regionAt(x,z).tag,k=seed(x,z)
  if(district==='mountain'||district==='hills')return k<.52?'cedar':k<.82?'pine':'camphor'
  if(district==='park')return k<.48?'banyan':k<.86?'terminalia':'flame'
  return k<.24?'terminalia':k<.47?'banyan':k<.91?'camphor':'flame'
}

// Packed bark, sunlit leaves, broadleaf spray and fern/needle silhouettes.
// Alpha testing keeps the depth buffer solid without per-leaf sort passes.
export function groveMaterial(){
  const bytes=new Uint8Array(256*256*4)
  let state=19607
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  function paint(x,y,c){
    const i=(x+y*256)*4
    bytes[i]=bytes[i+1]=bytes[i+2]=min(255,c);bytes[i+3]=255
  }
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const ridge=sin(.45*x+.5*sin(y*.13)+.46*sin(.42*x+y*.14))
    const grain=sin(x*1.78+sin(y*.14)+cos(y*.034+x*.23))
    paint(x,y,x<17&&y<17?255:190+28*ridge+19*grain+35*random())
    paint(128+x,y,149+44*random()+19*sin(x*.33+sin(y*.37)))
  }
  function leaf(x,y,a,l,w,c,panel){
    const u=cos(a),v=sin(a)
    for(let j=max(2,Math.floor(y-l));j<=min(125,y+l);j++)
      for(let i=max(2,Math.floor(x-l));i<=min(125,x+l);i++){
        const dx=i-x,dy=j-y,p=(dx*u+dy*v)/l,q=(dx*v-dy*u)/w
        if(p*p+q*q<1)paint(i+panel,j+128,c+19*q-24*p*p)
      }
  }
  for(let i=0;i<410;i++){
    const a=turn*random(),r=Math.sqrt(random())
    leaf(64+51*r*cos(a),65+49*r*sin(a)+5*sin(5*a),a+.61,4+random()*6,2+random()*1.8,163+92*random(),0)
    leaf(64+54*r*cos(a),61+54*r*sin(a),a,3+random()*4,1.3+1.5*random(),184+71*random(),128)
  }
  for(let j=0;j<12;j++){
    const y=118-7*j
    leaf(64,y,-PI/2,10,2.4,169,128)
    for(const side of [-1,1]){
      const n=6+Math.floor(random()*5)
      for(let i=0;i<n;i++){
        const x=64+side*(i*5+1),z=y-i*3.3
        leaf(x,z,-.64*side,5,1.4,151,128)
        leaf(x,z-4,-1.35*side,7+random()*6,2,155+97*random(),128)
      }
    }
  }
  const map=new T.DataTexture(bytes,256,256)
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:.36})
}

// One indexed surface per grove, with one shared texture for the city.
export function urbanNature(hasTrees=true){
  const xyz=[],rgb=[],faces=[],uv=[]
  let crowns=0,groves=0
  function pt(x,y,z,colour,k=1,u=8,v=8){
    let c=colours.get(colour)
    if(!c){c=new T.Color(colour);colours.set(colour,c)}
    const i=xyz.length/3
    xyz.push(x,y,z)
    uv.push(u,v)
    rgb.push(c.r*k,c.g*k,c.b*k)
    return i
  }
  function join(a,b,n){
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      faces.push(a+i,a+j,b+i,b+i,a+j,b+j)
    }
  }
  // Upward sections form a slightly fluted trunk, tapered crotches
  // and spreading buttresses. The standing stem fits the indexed solid.
  function stem(x,y,z,r,X,Y,Z,R,phase,n=5){
    const base=xyz.length/3
    for(let j=0;j<2;j++)for(let i=0;i<n;i++){
      const a=phase+i*turn/n,rad=j?R:r
      pt((j?X:x)+sin(a)*rad,j?Y:y,(j?Z:z)+cos(a)*rad,bark[(i+j*(i%2))%4],j?1.18:.84,23+19*(i%5),j?123:6)
    }
    join(base,base+n,n)
  }
  // The boughs face outward on the crown, never the camera. Sloped cutouts
  // break the silhouette around a solid core that remains visible far away.
  function spray(x,y,z,w,h,a,colour,pine=false){
    const u=sin(a),v=cos(a),j=pine?128:0,o=xyz.length/3
    for(const side of [-1,1])for(const top of [-1,1]){
      const span=w*side*(1+.12*top),lean=h*(.36-.42*top)
      pt(x+lean*u+span*v,y+h*top,z+lean*v-span*u,colour,top<0?.78:1.41,j+(side<0?2:125),top<0?130:253)
    }
    faces.push(o,o+2,o+3,o,o+3,o+1)
  }
  function cluster(x,y,z,w,h,d,a,palette,shape=0,n=6){
    const tree=n===7
    if(tree)n=4
    const lo=pt(x,y-h,z,palette[0],.8,192,7)
    const hi=pt(x+w*.18*sin(a),y+h,z+d*.19*cos(a),palette[2],1.19,192,120)
    for(let j=0;j<2;j++)for(let i=0;i<n;i++){
      const b=a+(i+j*.37)*turn/n
      const v=sin(b*3.21+a),k=cos(b*4.5-a)
      const r=(j?.76:1)*(.89+.18*v+.14*k)
      const lift=j?.46+.22*v:-.31+.29*k
      const c=j&&v>.47?palette[2]:!j&&k<.39?palette[0]:palette[1]
      pt(x+w*r*sin(b),y+h*lift,z+d*r*cos(b),c,(j?1.31:.99)+.2*v,190+55*sin(b),56+26*lift+28*cos(b))
    }
    const l=lo+2,u=l+n
    join(l,u,n)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      faces.push(lo,l+j,l+i,hi,u+i,u+j)
    }
    if(tree)for(let i=0;i<3;i++){
      const b=a+i*turn/3,q=sin(a+b*2)
      spray(x+w*.76*sin(b),y+h*(.03+.22*q),z+d*.76*cos(b),w*(.83+.16*q),h*.97,b,
        palette[i===0||shape&&q>0?1:2],shape)
    }
  }
  function tuft(x,y,z,h,a,reeds=false){
    for(let i=0;i<6;i++){
      const b=a+2.4*i,dx=sin(b),dz=cos(b),r=h*(.29+.08*(i%3))
      const X=x+r*dx,Z=z+r*dz
      const o=pt(X+dz*h*.13,y,Z-dx*h*.13,0x354529)
      pt(X-dz*h*.13,y,Z+dx*h*.13,0x415e32)
      pt(X+dx*h*(reeds?.29:.66),y+h*(.63+.4*sin(8+b)),Z+dz*h*(reeds?.29:.66),
        reeds&&i%2?0xd6ae64:i%3?0x94a94e:0xc8be62)
      faces.push(o,o+1,o+2)
    }
  }
  function stain(x,z,w,d,angle,colour,rim,offset=.008,n=10){
    const o=pt(x,terrain(x,z)+offset,z,colour)
    for(let i=0;i<n;i++){
      const a=i*turn/n+angle,r=.96+.14*sin(a*5.3)
      const X=x+sin(a)*r*w,Z=z+cos(a)*r*d
      pt(X,terrain(X,Z)+offset,Z,rim,i%2?.9:1.04)
      faces.push(o,o+1+i,o+1+(i+1)%n)
    }
  }
  function rect(x,z,w,d,y,c){
    const o=pt(x-w,y,z-d,c)
    pt(x-w,y,z+d,c);pt(x+w,y,z+d,c);pt(x+w,y,z-d,c)
    faces.push(o,o+1,o+2,o,o+2,o+3)
  }
  function bed(x,z,s,a,wild,core=false){
    const y=terrain(x,z)
    const p=min(s,1.3),r=.6*p
    // Feather the shadow into the local ground; two colours avoid a
    // black disk in the otherwise uniformly lit river park.
    if(wild){
      const slope=y>0
      stain(x,z,2.28*p,1.85*p,a,0x252e20,slope?0x486849:0x557357,-.025,12)
      stain(x,z,.84*p,.7*p,a,0x322720,0x535436,-.014,8)
      const bx=x+1.04*cos(a),bz=z+1.04*sin(a)
      cluster(bx,terrain(bx,bz)+.105,bz,.63,.35,.51,a,shrub,0,5)
      tuft(x-.61,terrain(x-.61,z)-.05,z,.41,a)
      if(!slope){
        const X=x+1.74*cos(a),Z=z+1.49*sin(a)
        stain(X,Z,1.38,1.1,2*a,0x425724,0x5c764c,-.036,8)
        cluster(X,.115,Z,.88,.42,.593,a+2,shrub,0,5)
        for(let i=-1;i<=1;i++)tuft(X+.55*i,-.042,Z-.47,.35+.09*sin(a+i),a+i)
      }
    }else{
      const h=y+(core?.035:.011)
      if(!core)stain(x+.24,z-.16,1.65*p,1.42*p,a,0x303331,0x6d6d68,-.024,12)
      rect(x,z,r+.063,r+.063,h,0x504f49)
      rect(x,z,r,r,h+.004,0xa39c85)
      rect(x,z,r-.062,r-.062,h+.009,0x4c3a2c)
      // Cast-iron drain on the inner edge of the planter.
      rect(x+r-.125,z,.061,r*.73,h+.012,0x252b2a)
      for(let i=-3;i<=3;i++)rect(x+r-.125,z+i*r*.18,.063,.014,h+.017,0x72746b)
      tuft(x-r*.48,h,z,.35,a)
      tuft(x,h,z+r*.53,.27,a+2)
    }
    for(let i=0;i<7;i++){
      const b=a*8+i*2.397,k=r*(1.21+.65*seed(b,a))
      const X=x+sin(b)*k,Z=z+cos(b)*k,Y=terrain(X,Z)+(core?.044:.023)
      const o=pt(X,Y,Z,i%2?0xb57f38:0xb0a054)
      pt(X+.061,Y+.008,Z+.026,0xb19845)
      pt(X+.075*sin(b),Y+.005,Z+.138,0x79512a)
      faces.push(o,o+2,o+1)
    }
  }
  function tree({x,y,z,scale:s}){
    const kind=treeKind(x,z),palette=palettes[kind],a=x*3.633+z*1.226
    const age=seed(z+12,x-57),direction=turn*seed(z,x)
    const spread=crossesRoad(x,z,5*s)?.58:.91+.27*age
    const cedar=kind==='cedar',pine=kind==='pine',wide=kind==='banyan'||kind==='flame'
    const wild=y>0||regionAt(x,z).tag==='park'
    crowns++
    bed(x,z,s,a,wild)
    stem(x,y-.085,z,.16*s,x,y+.65*s,z,.149*s,0,8)
    stem(x,y+.65*s,z,.149*s,x,y+2.5*s,z,.121*s,0,8)
    for(let i=0;i<3;i++){
      const b=a+i*turn/3,X=x+.33*s*sin(b),Z=z+.33*s*cos(b)
      // A triangular root flare disappears into the soil and trunk.
      // Neither the underside nor the inner face is ever visible.
      const o=pt(X,terrain(X,Z)+.014,Z,0x583e27)
      pt(x+.123*s*sin(b),y+.49*s,z+.123*s*cos(b),0x836343)
      for(const k of [-1,1])pt(x+.17*s*sin(b+k*.67),y-.068,z+.17*s*cos(b+k*.67),0x402c21)
      faces.push(o,o+1,o+2,o,o+3,o+1)
    }
    // Wind-carved cedar and whorled pine have a continuous leader. The
    // broadleaf species have a low fork and separate secondary branches.
    const conifer=cedar||pine
    const tier=kind==='terminalia'
    const levels=tier?5:6
    const height=(cedar?5.37:pine?4.94:tier?4.63:wide?4.17:4.46)+1.25*(age-.5)
    const bend=(.4+.54*seed(z+44,x))*spread
    const fx=bend*sin(direction),fz=bend*cos(direction)
    if(conifer||tier)stem(x,y+2.3*s,z,.13*s,x+fx*s,y+(height-.17)*s,z+fz*s,.043*s,a)
    for(let i=0;i<levels;i++){
      const b=direction+i*(2.19+.46*age),skew=sin(a*2+b),layer=i/(levels-1)
      const r=conifer?(cedar?1.17:1.4)*(1-.43*layer)+.12*skew:
        tier?1.49-.52*layer:wide?1.46+skew*.22:1.21+skew*.19
      const reach=spread*(conifer?(.91+.28*skew)*(1-layer):tier?.85*(1-.56*layer):i===5?.12:wide?1.36:1.03)
      const dx=s*(reach*sin(b)+fx*layer),dz=s*(reach*cos(b)+fz*layer)
      const h=(cedar?.89:pine?.76:tier?.68:wide?.72:.86)+.12*skew
      const centre=max(1.25*h+2.01/s,2.85+(height-2.85)*layer+.19*skew)
      if(i<3){
        const X=x+dx,Z=z+dz,Y=y+centre*s
        stem(x,y+(2.05+i*.106)*s,z,.104*s,X,Y,Z,.045*s,b,4)
        if(!conifer&&!tier)stem((x+X)/2,(y+2.05*s+Y)/2,(z+Z)/2,.056*s,
          X+.47*s*cos(b),Y+.13*s,Z-.47*s*sin(b),.018*s,b,3)
      }
      cluster(x+dx,y+centre*s,z+dz,r*s*spread,h*s,r*s*spread*(.89+.13*skew),b,palette,conifer,7)
    }
  }
  function meadow(x,z,w,d,tint,land,colour){
    // Shade by world coordinates, including shared sector edges. Broad
    // bands describe drainage and sun exposure, with smaller worn gaps.
    const park=tint===0x57725a,town=x< -576
    for(let i=land.length-12;i<land.length;i+=3){
      const X=land[i],Z=land[i+2]
      const slope=.49*sin(.135*X+.08*Z)+.3*cos(Z*.39-X*.12)+.21*sin(.091*Z+X*.29)
      const warm=max(0,slope),cool=min(0,slope)
      colour[i]*=1+.78*warm+.52*cool
      colour[i+1]*=.94+.22*warm+.33*cool
      colour[i+2]*=.86-.13*warm+.08*cool
    }
    // Place mixed low undergrowth on irregular deposits, not every tile.
    // Avoid the riverside cycle track, all road caps and supply approaches.
    const k=seed(x,z)
    // Many hillside grid cells are only 3–5 m across at terrain seams.
    // Use their true area rather than doubling coverage at each boundary.
    if(w<3||d<3||k>(park?.61:town?.34:.19)*min(1,w*d/60))return
    const a=seed(z,x)*turn
    const u=x+.33*w*sin(a),v=z+.34*d*cos(a)
    if(park&&(u> -212||u> -252&&u< -241||u< -332)||crossesRoad(u,v,3.1))return
    if(supplySites.some(p=>abs(p.x-u)<3.5&&abs(p.z-v)<3.5))return
    const H=terrain(u,v)
    const moss=sin(.31*u+.17*v)
    stain(u,v,2.13+.6*moss,1.46+.49*sin(a),a,park?0x425628:0x333e27,park?0x587555:0x425f3a,-.033,8)
    const fern=town||moss>0
    const n=park?3:2
    for(let j=0;j<n;j++){
      const t=a+j*2.39,R=.62+j*.31
      const X=u+sin(t)*R,Z=v+cos(t)*R,h=.28+.17*cos(a+j*3)
      tuft(X,terrain(X,Z)-.065,Z,h,t,!fern)
    }
    if(moss<-.22||town&&k>.12)cluster(u,H+.052,v,.57+.59*k,.24+.25*k,.65,a,fern?shrub:stone,0,4)
    if(fern&&hasTrees){
      for(let j=0;j<3;j++)spray(u,H+.124,v,.76,.32+.14*k,a+2.1*j,0x74984c,true)
    }
  }
  function verge(x,z,i,shade){
    groves++
    const a=turn*seed(x,z)
    const rock=sin(a*3.2)<-.18
    x+=1.06*cos(a)
    z+=.56*sin(a)
    const h=(rock?.43:.37)+.13*i+.15*sin(a)
    cluster(x,terrain(x,z)-.068,z,1.21+.39*shade,h,.91+.2*sin(a),a,rock?stone:shrub,0,5)
    const u=x+.34*cos(a),v=z+.71*sin(a)
    tuft(u,terrain(u,v)-.061,v,.33+.13*sin(a),a)
    if(i===1)stain(x,z,2.12,1.73,a,0x26382a,0x526d41,-.021)
    if(!rock)spray(u,terrain(u,v)+.18,v,.68,.37,a,0x92a357,true)
  }
  function bank({x,z,phase,across}){
    if(across||phase%2!==0||x!==-256||crossesRoad(x+14,z,3.6))return
    const a=x*.13+z*.812
    stain(x+14,z,1.62,3.53,a,0x344930,0x587856,-.03)
    for(let i=-1;i<=1;i++){
      const u=x+13.72+.41*sin(a+i),v=z+1.17*i
      cluster(u,.141,v,.68,.29+.098*cos(a+i),.86,a+i,shrub,0,5)
      tuft(u-.57,-.036,v,.42,a+i,true)
    }
    // Keep vegetation entirely on the land side of the water line.
    if(z< -362){
      for(let i=-2;i<=2;i++){
        const u=-205.33+.36*sin(a+i),v=z+1.43*i
        cluster(u,-.163,v,.652,.38,.96,a+i,stone,0,4)
        tuft(u-.11,-.045,v,.631,a+i,true)
      }
    }
  }
  function mooring(x,z,bank,core=false){
    // Three turns of hemp, all outside the central climb and pickup span.
    const u=x-(core?.58:.39)*bank
    for(let k=0;k<3;k++){
      const r=.084+.043*k,y=.045+.004*k
      const first=xyz.length/3
      for(let j=-1;j<=1;j++)for(let i=0;i<12;i++){
        const a=turn*i/12,R=r+j*.022
        pt(u+R*sin(a),y+(j?-.017:.013),z+R*1.22*cos(a),j?0x86613b:i%2?0xe1bd7b:0xc69857)
      }
      join(first+12,first,12);join(first+24,first+12,12)
    }
    rect((x+u)/2,z,.148,.021,.046,0xb78b52)
  }
  function finish(group,material,ground){
    if(!faces.length)return
    if(!crowns&&!groves){
      const offset=ground.xyz.length/3
      for(let i=0;i<xyz.length;i+=3){
        ground.xyz.push(xyz[i],xyz[i+1],xyz[i+2])
        ground.rgb.push(rgb[i],rgb[i+1],rgb[i+2])
        ground.groundUV.push(xyz[i]*.1,xyz[i+2]*.1)
      }
      for(const n of faces)ground.index.push(n+offset)
      return
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new T.Uint8BufferAttribute(uv,2,true))
    g.setAttribute('color',new T.Uint8BufferAttribute(rgb.map(v=>min(255,Math.round(255*v))),3,true))
    g.setIndex(faces)
    g.computeVertexNormals()
    const normals=g.attributes.normal.array,packed=new Int8Array(normals.length)
    for(let i=0;i<packed.length;i++)packed[i]=Math.round(normals[i]*127)
    g.setAttribute('normal',new T.BufferAttribute(packed,3,true))
    g.computeBoundingSphere()
    const mesh=new T.Mesh(g,material)
    mesh.name='district-nature'
    mesh.userData={crowns,groves}
    group.add(mesh)
  }
  function core({x,z}){
    if(x===-104.4&&z===-9)return
    bed(x,z,.78,x+z,false,true)
  }
  return {tree,verge,bank,mooring,core,meadow,finish}
}
