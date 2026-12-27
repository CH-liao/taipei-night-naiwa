import * as T from 'three'
import {terrain,regionAt,crossesRoad} from './world-regions.js'

const {sin,cos,min,max,abs,PI}=Math
const turn=2*PI
const seed=(x,z)=>sin(x*3.633+z*1.226)*.5+.5
const colours=new Map()
const palettes={
  camphor:[0x1d4331,0x436936,0x91a74b],
  banyan:[0x123e39,0x35704b,0x729849],
  terminalia:[0x2e4932,0x65853c,0xb6af50],
  flame:[0x34472e,0x66883c,0xe66c37],
  cedar:[0x102f2d,0x245442,0x578466],
  pine:[0x193831,0x436849,0x839750]
}
const stone=[0x42423c,0x777064,0xaba899],shrub=[0x203e2e,0x537336,0x97aa52]
const bark=[0x392e27,0x684b34,0x916b49,0x573c2e]
export function treeKind(x,z){
  const district=regionAt(x,z).tag,k=seed(x,z)
  if(district==='mountain'||district==='hills')return k<.52?'cedar':k<.82?'pine':'camphor'
  if(district==='park')return k<.48?'banyan':k<.86?'terminalia':'flame'
  return k<.24?'terminalia':k<.47?'banyan':k<.91?'camphor':'flame'
}

// A single indexed, vertex-coloured surface replaces each former sector
// of identical instanced ellipsoids. No transparent planes, textures or
// per-frame updates. Small pier-only details can share the paving buffer.
export function urbanNature(){
  const xyz=[],rgb=[],faces=[]
  let crowns=0,groves=0
  function pt(x,y,z,colour,k=1){
    let c=colours.get(colour)
    if(!c){c=new T.Color(colour);colours.set(colour,c)}
    const i=xyz.length/3
    xyz.push(x,y,z)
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
      pt((j?X:x)+sin(a)*rad,j?Y:y,(j?Z:z)+cos(a)*rad,bark[(i+j*(i%2))%4],j?1:.74)
    }
    join(base,base+n,n)
  }
  // A scalloped skirt, offset sunlit shoulders and an asymmetric apex.
  // Small understory clusters and wind-cut pines use the same winding.
  function cluster(x,y,z,w,h,d,a,palette,shape=0,n=6){
    const lo=pt(x,y-h,z,palette[0],.7)
    const hi=pt(x+w*.12*sin(a),y+h,z+d*.16*cos(a),palette[2])
    for(let j=0;j<2;j++)for(let i=0;i<n;i++){
      const b=a+(i+j*.28)*turn/n
      const v=sin(b*3.21+a),k=cos(b*4.5-a)
      const r=(j?(shape===1?.42:.78):1)*(.93+.1*v+.11*k)
      const lift=j?.44+.19*v:shape===1?-.69+.15*k:-.28+.24*k
      const c=j&&shape!==1&&v>.58?palette[2]:!j&&k<.5?palette[0]:palette[1]
      pt(x+w*r*sin(b),y+h*lift,z+d*r*cos(b),c,(j?1.14:.87)+.2*v)
    }
    const l=lo+2,u=l+n
    join(l,u,n)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      faces.push(lo,l+j,l+i,hi,u+i,u+j)
    }
    // Break the silhouette with small pointed sprays sharing a branch
    // with the lower skirt. Their tips face outward and catch the key light.
    if(n===7){
      const i=(l+2)*3,X=xyz[i],Y=xyz[i+1],Z=xyz[i+2]
      const b=a+2*turn/n,dx=sin(b),dz=cos(b)
      for(let j=-1;j<=1;j++){
        const q=pt(X+w*dz*(.13*j-.063),Y+.054,Z-d*dx*(.13*j-.063),palette[1])
        pt(X+w*dz*(.13*j+.063),Y+.054,Z-d*dx*(.13*j+.063),palette[1])
        pt(X+w*(.28*dx+.28*j*dz),Y+h*(shape?-.21:.1+.22*sin(a+j*4)),Z+d*(.28*dz-.28*j*dx),palette[2])
        faces.push(q,q+2,q+1,l+2,q+1,q)
      }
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
    const spread=crossesRoad(x,z,3.65*s)?.74:1
    const cedar=kind==='cedar',pine=kind==='pine',wide=kind==='banyan'||kind==='flame'
    const wild=y>0||regionAt(x,z).tag==='park'
    crowns++
    bed(x,z,s,a,wild)
    stem(x,y-.085,z,.16*s,x,y+.65*s,z,.149*s,0,8)
    stem(x,y+.65*s,z,.149*s,x,y+2.5*s,z,.121*s,0,8)
    for(let i=0;i<3;i++){
      const b=a+i*turn/3,X=x+.33*s*sin(b),Z=z+.33*s*cos(b)
      stem(X,terrain(X,Z)-.046,Z,.086*s,x,y+.39*s,z,.102*s,b,4)
    }
    // Wind-carved cedar and whorled pine have a continuous leader. The
    // broadleaf species have a low fork and separate secondary branches.
    const conifer=cedar||pine
    const tier=kind==='terminalia'
    const levels=cedar?5:pine||tier?4:6
    const height=cedar?6.21:pine?5.05:tier?4.65:wide?3.99:4.46
    if(conifer||tier)stem(x,y+2.3*s,z,.13*s,x,y+(height-.5)*s,z,.047*s,a)
    for(let i=0;i<levels;i++){
      const b=a+i*2.3999,skew=sin(a*2+b),layer=i/(levels-1)
      const r=conifer?(cedar?1.6:1.98)*(1-.61*layer):
        tier?2.13-.92*layer:wide?1.54+skew*.22:1.21+skew*.19
      const reach=spread*(conifer?.14:tier?.28:i===5?.12:wide?1.36:1.03)
      const dx=s*reach*sin(b),dz=s*reach*cos(b)
      const h=cedar?1.04:pine?.63:tier?.58:wide?.73:.89
      const centre=max(h+2.01/s,conifer||tier?2.72+(height-2.72)*layer:2.94+(height-2.94)*layer+.13*skew)
      if(i<3&&!cedar){
        const u=conifer||tier?.87*s:reach*s
        const X=x+u*sin(b),Z=z+u*cos(b),Y=y+centre*s
        stem(x,y+(2.05+i*.106)*s,z,.104*s,X,Y,Z,.045*s,b)
        if(!conifer&&!tier)stem((x+X)/2,(y+2.05*s+Y)/2,(z+Z)/2,.056*s,
          X+.47*s*cos(b),Y+.13*s,Z-.47*s*sin(b),.018*s,b,4)
      }
      cluster(x+dx,y+centre*s,z+dz,r*s*spread,h*s,r*s*spread*(.89+.13*skew),b,palette,cedar?1:0,7)
    }
  }
  function verge(x,z,i,shade){
    groves++
    const a=x*.49+z*.66
    const rock=i===0||sin(a*3.2)<-.23
    const h=(rock?.43:.37)+.13*i+.15*sin(a)
    cluster(x,terrain(x,z)-.068,z,1.21+.39*shade,h,.91+.2*sin(a),a,rock?stone:shrub,0,5)
    const u=x+.34*cos(a),v=z+.71*sin(a)
    tuft(u,terrain(u,v)-.061,v,.33+.13*sin(a),a)
    if(i===1)stain(x,z,2.12,1.73,a,0x26382a,0x526d41,-.021)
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
  return {tree,verge,bank,mooring,core,finish}
}
