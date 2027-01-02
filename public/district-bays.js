import * as T from 'three'
import {terrain,regionAt} from './world-regions.js'
import {recordSign} from './near-signs.js'
import {cellRect,atlasHeight,addressSigns} from './district-atlas.js'
import {frontage} from './frontage.js'
import {identity} from './architecture.js'
import {upperVolumes} from './district-volumes.js'

const {floor,max,min,round,abs}=Math
const iron=0x34424a,silver=0x98a4a5,brass=0xd5a047,cream=0xd6d1ba,teal=0x265a66
const hues=[0xffffff,0xe9f0f1,0xffecce,0xcedfed,0xd8c7b5]
const dx=[0,1,0,-1],dz=[1,0,-1,0]
const regions=Array.from({length:328},(_,tile)=>{
  const [x,y,w,h]=cellRect(tile),inset=h<64?1.3:3
  return [(x+inset)/2048,1-(y+h-inset)/atlasHeight,(w-2*inset)/2048,(h-2*inset)/atlasHeight]
})

// A complete building side is a batch of indexed textured bays. Keep the
// panes recessed and the outer frames on the original collision envelope.
export function districtBays({box,light,quad,group,shared,detail,sign,brace,shell}){
  const p=[],uv=[],colors=[],indices=[],panes=[],color=new T.Color()
  // Only occupied sectors allocate an instance buffer. Shared cube and
  // material survive streaming, per-instance buffers retire with the cell.
  function glass(x,y,z,w,h,d,tint){
    panes.push([x,y,z,w,h,d,tint])
  }
  const meta={entrances:0,upperRows:0,loading:0,hangars:0,bridges:0,thresholds:0,
    clerestories:0,gantries:0,trusses:0,workbenches:0,security:0,
    addresses:0,steps:0,solar:0,service:0,transit:0,podiums:0,curves:0,chamfers:0,
    rowHouses:0,balconies:0,sawteeth:0,planters:0,twins:0,links:0,openCrowns:0,
    lanterns:0,overhangs:0,terraces:0,blades:0,portals:0,screens:0,hoods:0,
    pitched:0,dormers:0,scallops:0,struts:0}
  function panel(tile,x,y,z,ux,uz,w,h,tint,rise=1){
    const base=p.length/3,[u,v,tw,th]=regions[abs(tile)]
    if(rise&&tile>=100&&addressSigns[tile-100]){
      recordSign(group.userData.lettering??=[],x,y,z,w,h,Math.atan2(-uz,ux),addressSigns[tile-100])
    }
    color.setHex(tint)
    for(let j=0;j<4;j++){
      const a=+(j===1||j===2),b=+(j>1),offset=(a-.5)*w,l=(b-.5)*h
      p.push(x+ux*offset+(rise?0:uz*l),y+rise*l,z+uz*offset-(rise?0:ux*l))
      uv.push(u+(tile<0?1-a:a)*tw,v+b*th)
      const shade=b?1:.78
      colors.push(color.r*shade,color.g*shade,color.b*shade)
    }
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }

  function cap(points,y,tint,underside=false){
    // The outlines are convex and clockwise in plan. Closed terraces are
    // visible from above without adding a draw per roof or corner.
    const start=p.length/3,[u,v,tw,th]=regions[51]
    let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity
    color.setHex(tint)
    for(const [x,z] of points){
      west=min(west,x);east=max(east,x);north=min(north,z);south=max(south,z)
    }
    for(const [x,z] of points){
      p.push(x,y,z);colors.push(color.r,color.g,color.b)
      uv.push(u+tw*(x-west)/(east-west),v+th*(z-north)/(south-north))
    }
    for(let i=2;i<points.length;i++){
      if(underside)indices.push(start,start+i,start+i-1)
      else indices.push(start,start+i-1,start+i)
    }
  }
  // Extruded steel diagonals share the opaque atlas batch. Construct a
  // section normal to the beam even when its two ends differ in height.
  function strut(x,y,z,a,h,c,size,tint){
    const start=p.length/3,[u,v,tw,th]=regions[51]
    const run=Math.hypot(a-x,c-z),length=Math.hypot(run,h-y)
    const ux=(a-x)/run,uz=(c-z)/run,slope=(h-y)/length,cosine=run/length
    color.setHex(tint)
    for(const end of [0,1])for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const r=size*.5
      p.push((end?a:x)-r*(i*slope*ux+j*uz),(end?h:y)+r*i*cosine,(end?c:z)+r*(j*ux-i*slope*uz))
      uv.push(u+tw*(.035+.88*end),v+th*(.039+.005*i))
      const shade=i>0?1:.43
      colors.push(color.r*shade,color.g*shade,color.b*shade)
    }
    for(let i=0;i<4;i++){
      const l=start+i,r=start+(i+1)%4
      indices.push(l,r,l+4,l+4,r,r+4)
    }
    // Ends are embedded in the adjoining structural members.
    meta.struts++
  }
  function skylight(x,y,z,w,d,rise){
    const start=p.length/3,[u,v,tw,th]=regions[52]
    for(const [a,c] of [[-1,1],[1,1],[1,-1],[-1,-1]]){
      p.push(x+a*w/2,y+(c<0?rise:0),z+c*d/2)
      uv.push(u+(a>0?tw:0),v+(c<0?th:0));colors.push(.78,.89,1)
    }
    indices.push(start,start+1,start+2,start,start+2,start+3)
    panel(32,x,y+rise/2,z-d/2,-1,0,w,rise,0xc4dae0)
    // Two triangular end cheeks close the cross section.
    for(const s of [-1,1]){
      const i=p.length/3
      for(const [a,b] of [[0,0],[1,0],[1,1],[0,0]]){
        p.push(x+s*w*.5,y+rise*b,z+d*(.5-a))
        uv.push(u+a*tw,v+b*th);colors.push(.72,.69,.61)
      }
      if(s>0)indices.push(i,i+1,i+2)
      else indices.push(i,i+2,i+1)
    }
    meta.sawteeth++
  }
  function face(b,j,inside=false){
    const nx=dx[j],nz=dz[j],w=nx?b.d:b.w
    const x=b.x+nx*b.w/2,z=b.z+nz*b.d/2,s=inside?-1:1
    return {
      w,
      tile(id,a,y,width,h,tint=0xffffff,recess=.06){
        panel(id,x+nz*a-nx*recess,y,z-nx*a-nz*recess,s*nz,-s*nx,width,h,tint)
      },
      part(a,y,width,h,d,c,depth=0,fn=detail){
        fn(x+nz*a+nx*depth,y,z-nx*a+nz*depth,nx?d:width,h,nx?width:d,c)
      }
    }
  }
  function solar(x,y,z,w,d){
    meta.solar++
    box(x,y+.073,z,w,.158,d,iron)
    panel(52,x,y+.167,z,1,0,w-.08,d-.08,0xffffff,0)
  }

  // Cap the actual four roof slabs. Each inclined plane meets all four
  // nosings, retaining the stepped collision volume and the top ridge.
  function hipRoof(b,plan,lodge){
    const {x,z,w,d}=b,y=b.base+b.h
    const shape=(plan.number+plan.roof)%5
    const tile=lodge?51:shape===1||shape===2?52:51
    const [u,v,tw,th]=regions[tile]
    const edges=shape===0?2:4,offset=shape===0?plan.front%2:0
    const trim=lodge?0x824d33:plan.roof%2?0x9d493a:0x435761
    for(let k=0;k<edges;k++){
      const j=k*4/edges+offset,nx=dx[j],nz=dz[j]
      const side=!!nx,width=(side?d:w)+1,depth=(side?w:d)+1
      const start=p.length/3
      color.setHex(tile===52?0xb0ddde:trim)
      for(const [a,t] of [[-1,0],[1,0],[1,1],[-1,1]]){
        const length=a*(width/2-t*(side?3.9:2.025)),run=depth/2-t*(side?2.025:3.9)
        p.push(x+nz*length+nx*run,y+.618+t*1.53,z-nx*length+nz*run)
        uv.push(u+(a+1)*.5*tw,v+t*th)
        const shade=(j===0?.92:j===2?.59:.76)+t*.08
        colors.push(color.r*shade,color.g*shade,color.b*shade)
      }
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
    meta.pitched++
    if(shape===3||lodge){
      for(const s of [-1,1])box(x,y+2.177,z+s*(d/2-3.49),w-2.93,.14,.25,trim)
    }else if(shape===4){
      // Upright fins over one side of the attic, tied to the roof slab.
      const a=x+(plan.number%2?1:-1)*w*.168
      for(let k=-1;k<=1;k++)box(a+k*.651,y+2.434,z,.126,.607,d*.314,iron)
      solar(a,y+2.724,z,2.07,d*.325)
    }
  }

  function roof(b,plan,metal){
    const {x,z,w,d,base,h}=b,y=base+h
    const kind=plan.roof,side=plan.front%2?1:-1
    const u=x+w*(kind===2?-.14:.154),v=z+side*d*.19
    const height=kind===3?.81:1.37
    const width=w*(kind===1?.32:.48),depth=d*(kind===2?.21:.339)
    box(u,y+height/2,v,width,height,depth,metal)
    for(const s of [-1,1])panel(51,u,y+height*.5,v+s*(depth/2+.02),s,0,width*.89,height*.76,0xffffff)
    if(h>30)light(u,y+height+.12,v,.22,.25,.22,0xff4034)
    if(b.style==='glass'){
      // The exposed air handling plant changes footprint with the crown.
      // Keep it seated even on the slender twin and blade tops.
      if(plan.profile===0||plan.profile===3){
        for(const s of [-1,1]){
          const at=x+s*w*.351
          box(at,y+.144,z,w*.086,.291,d*.79,iron)
          light(at,y+.307,z,w*.053,.059,d*.696,0xc9f1fd)
        }
      }else if(plan.profile===1||plan.profile===4){
        for(const s of [-1,1]){
          box(x+s*w*.407,y+.379,z,.181,.767,d*.782,silver)
          panel(52,x+s*w*.407,y+.781,z,1,0,.193,d*.75,0xc5d6df,0)
        }
      }else{
        panel(53,u,y+height+.013,v,1,0,width*.93,depth*.93,0xe0e3de,0)
        for(let k=-1;k<=1;k++)box(u+width*.328*k,y+height+.062,v,.097,.142,depth,silver)
      }
    }
    if(kind===0||kind===1){
      solar(x,y,z-side*d*.24,w*.673,d*.32)
      if(kind===1)solar(x-w*.258,y,v,w*.286,d*.315)
    }else if(kind===2){
      for(const s of [-1,1]){
        box(x+w*.277,y+.392,z+s*d*.221,w*.229,.78,d*.325,iron)
        panel(53,x+w*.277,y+.802,z+s*d*.221,1,0,w*.219,d*.308,0xffffff,0)
      }
    }else if(kind===3){
      box(u,y+height+.278,v,width*.667,.54,depth*.691,0x39596c)
      for(const s of [-1,1])box(x,y+.234,z+s*d*.44,w*.897,.474,.233,metal)
    }else{
      box(x,y+.15,z-side*d*.242,w*.74,.302,d*.28,0x264552)
      for(let i=-2;i<=2;i++)box(x+i*w*.165,y+.32,z-side*d*.242,.104,.096,d*.29,cream)
    }
  }
  function cargo(b,seed){
    const {x,z,w,d,base,h}=b,port=regionAt(x,z).tag==='port'
    const factory=!port&&w>=10
    box(x,base+h/2,z,w-.26,h,d-.26,iron)
    if(shell)return
    for(let j=0;j<4;j++){
      const {w:span,tile,part}=face(b,j)
      const bays=span>=12?2:1
      const levels=factory?1:max(1,round(h/3))
      for(let n=0;n<bays;n++){
        const width=span/bays,a=-span/2+width*(n+.5)
        for(let k=0;k<levels;k++){
          const y=base+h*(k+.5)/levels
          tile(factory?(j%2?19:16+(seed+n)%3):20+(seed+n+k)%4,a,y,width,h/levels,hues[(seed+j)%5])
          if(factory){
            if(j%2){
              for(const side of [-1,1])part(a+side*width*.34,y,.14,h,.15,silver)
              part(a,y+h*.24,width,.113,.15,brass)
              continue
            }
            meta.loading++
            part(a-width*.19,y-h*.22,width*.5,.12,.16,iron)
            part(a-width*.19,base+h*.74,width*.53,.12,.29,silver)
            part(a-width*.19,base+h*.675,width*.21,.064,.11,0xffd693,.03,light)
            for(const side of [-1,1])part(a-width*.19+side*width*.249,base+h*.31,.125,h*.62,.19,iron)
            part(a+width*.302,base+h*.4,.12,h*.76,.144,brass)
            part(a,base+h*.72,width,.054,.09,iron)
          }else{
            for(const edge of [-1,1])part(a+edge*(width/2-.06),y,.11,h/levels,.13,iron)
            part(a,y-h/(2*levels)+.041,width,.082,.11,silver)
          }
        }
      }
    }
    if(factory){
      // Crossing the apron remains possible. All material below is paint.
      for(const s of [-1,1])for(let k=-1;k<=1;k++){
        quad(x+k*(w/2-.1),z+s*(d/2+1.03),.105,1.96,.017,0xdba944)
      }
      box(x,base+h-.07,z,w,.14,d,0x909b9e)
      if(seed%3===1)skylight(x,base+h,z,w*.95,d*.87,.73)
      else if(seed%3===2)panel(53,x,base+h+.026,z,1,0,w*.834,d*.38,0xffffff,0)
      else {
        const side=seed%2?1:-1
        box(x+side*w*.233,base+h+.345,z,w*.379,.704,d*.687,silver)
        panel(51,x+side*w*.233,base+h+.704,z,1,0,w*.351,d*.633,0x9ea8a9,0)
        solar(x-side*w*.214,base+h,z,w*.388,d*.713)
      }
      for(const s of [-1,1])detail(x,base+h+.043,z+s*1.39,w*.87,.096,.123,0x566366)
    }else{
      box(x,base+h-.06,z,w,.12,d,0x61676b)
      panel(51,x,base+h+.014,z,1,0,w-.19,d-.19,0x9c8a76,0)
    }
  }

  function aircraftHangar(b){
    const {x,z,w,d,h,base}=b
    const id=round((x-717)/57),number='H 0'+(id+1)
    const accent=[0x316875,0x9b4e2e,0x274970,0x34675b][id]
    const yellow=0xd9912e
    if(base===10){
      box(x,base+h/2,z,w,h,d,accent)
      if(shell)return
      for(const s of [-1,1]){
        sign(x,11.4,z+s*.52,8.4,2.33,number,s)
        for(let n=0;n<4;n++)light(x+s*(5.5+n*2.1),10.27,z-.51,.71,.14,.11,0xffcc65)
      }
      return
    }
    if(base>12){
      meta.hangars++
      box(x,base+h/2,z,w,h,d,0x6b7881)
      if(shell)return
      // Recessed, diffusing roof lights. The lower chord and hoist both
      // clear the full 10 m opening; diagonals share the close mesh.
      for(let r=-3;r<=3;r++){
        const a=z+r*7
        meta.trusses++
        box(x,12.59,a,w-.5,.25,.32,0x425159)
        box(x,11.55,a,w-.5,.21,.29,iron)
        for(let i=0;i<16;i++)brace(x+(i-7.5)*2.9,12.07,a,3.08,.126,.155,silver,(i%2?-1:1)*.344)
        for(const s of [-1,1]){
          light(x+s*13,11.38,a,6.11,.083,.29,0xfff4db)
          if(r===3)continue
          const c=x+s*7.6
          light(c,12.74,a+3.5,5.1,.069,6,0xa8ced9)
          box(c,14.051,a+3.5,5.1,.104,6,0x51717a)
          for(const offset of [-2.57,0,2.57])detail(c+offset,12.65,a+3.5,.115,.21,6.14,iron)
          for(const offset of [-2,0,2])detail(c,12.63,a+3.5+offset,5.2,.19,.125,iron)
        }
      }
      const travel=z+9-id*2.8,hook=x+(id%2?10:-11)
      meta.gantries++
      for(const s of [-1,1]){
        box(x+s*22.58,10.78,z,.73,.55,47,iron)
        box(x,11,travel+s*.76,45.7,.72,.43,yellow)
        detail(x,10.65,travel+s*.76,45.7,.11,.52,iron)
        box(hook+s*1.18,10.74,travel,.23,.63,2.24,iron)
        for(let i=-9;i<=9;i++)detail(x+i*2,11.01,travel+s*.984,.17,.43,.065,0xf3bb42)
        for(let k=-3;k<=3;k++)quad(x+s*4.46,z+k*6,.116,4.8,.017,0xf4c561)
        quad(x+s*19.6,z,.119,43,.02,0xe7ad4a)
        for(const offset of [-18,-7,6,18])quad(x+s*21.12,z+offset,3,.119,.02,0xe7ad4a)
      }
      box(hook,10.64,travel,2.22,.75,1.62,0xd09c45)
      light(hook,10.19,travel,.28,.13,.28,0xffb52f)
      quad(x,z,.153,40,.024,0xf4cf67)
      quad(x,z+11,5,.19,.026,0xf4cf67)
      return
    }
    const side=d>w,back=z===-689
    box(x,h/2,z,w-(side?.66:.19),h,d-(side?.19:.66),0x51616a)
    if(shell)return
    for(const j of side?[1,3]:[0,2]){
      const {w:span,tile,part}=face(b,j)
      const inside=side?x<717+id*57?j===1:j===3:back?j===2:j===0
      const count=round(span/9.4)
      for(let i=0;i<count;i++){
        const width=span/count,a=width*(i+.5)-span/2
        const glazing=(i+id)%3!==0||back
        tile(glazing?32:33,a,9.88,width,5.84,0xf0f5ff,.266)
        if(glazing)meta.clerestories++
        tile(33,a,5.08,width,3.76,hues[(id+i)%5],.26)
        const rack=inside?back?[37,36,35,36,34][i]:[36,37,33,35,34][(i+id)%5]:
          (i===0?34:33)
        tile(rack,a,1.6,width,3.2,0xffffff,.218)
        part(a-width/2+.13,6.4,.24,12.8,.43,iron,-.169,box)
        part(a-width/2+.13,6.4,.41,12.8,.061,silver,-.04)
        part(a,6.96,width,.269,.27,accent,-.094,box)
        part(a,3.21,width,.176,.185,iron,-.08)
        part(a,.21,width,.42,.27,accent,-.101)
        if(inside){
          lightStrip(part,a,3.31,width)
          if(rack===36){
            meta.workbenches++
            part(a,1.22,width*.97,.11,.28,0xc3a272,-.081)
            for(let n=-2;n<2;n++)part(a+(n+.5)*width*.231,.54,width*.22,.83,.175,n%2?0x2f5265:0x8f3830,-.073)
            for(let n=0;n<3;n++)part(a,.38+n*.221,width*.91,.034,.11,silver,.031)
          }
          for(const y of [3.92,4.11])part(a,y,width,.091,.13,y>4?brass:iron,-.025)
        }
      }
      if(back&&inside){
        box(x,5.39,z-.39,11,2.86,.12,accent)
        sign(x,5.39,z-.54,10.45,2.57,number,-1)
      }
    }
    if(!side)for(const s of [-1,1]){
      box(x+s*(w/2-.084),h*.5,z,.17,h,d,accent)
      for(let i=0;i<5;i++)detail(x+s*(w/2-.086),.27+i*.46,z,.18,.22,d+.01,brass)
    }
  }

  function hall(b,seed){
    const {w,d,x,z,h,base,style}=b
    const station=style==='station'
    const top=base+h
    if(h<1.4||base>0){
      box(x,base+h*.5,z,w,h,d,0x7e7a6e)
      if(shell)return
      if(d>10){
        if(!station){
          const teeth=3+seed%3,pitch=d*.75/teeth
          for(let i=0;i<teeth;i++)skylight(x,top-.017,z-d*.25+pitch*(i+.5),w*.95,pitch-.086,1.27)
          for(const s of [-1,1])solar(x+s*9,top,z-d*.366,14,6.51)
          for(const s of [-1,1]){
            const projection=s>0?1.36:.85+.33*(seed%4)
            const run=s>0?w*.89:w*(.58+.092*(seed%4))
            // The canopy projects over the unobstructed 8 m doorway.
            // Tie its edge into the roof instead of hanging it in thin air.
            box(x,base-.48,z+s*(d*.5+projection/2-.1),run,.161,projection,teal)
            light(x,base-.562,z+s*(d*.5+projection-.191),run*.83,.052,.13,0xefca7f)
            for(const k of [-2,-1,1,2]){
              const u=x+run*.209*k
              box(u,base-.167,z+s*(d*.5-.117),.18,.592,.286,silver)
              box(u,base-.341,z+s*(d*.5+projection/2-.19),.19,.144,projection,iron)
            }
            meta.hoods++
          }
        }
        for(const s of [-1,1]){
          box(x,top-.26,z+s*(d/2-.05),w,.48,.14,0xaa723c)
          light(x,base-.055,z+s*d*.29,w*.77,.081,.14,0xffe9bd)
        }
        if(!station){
          // Trusses sit over the loading doors, outside the aircraft clearance.
          for(let i=-3;i<=3;i++){
            detail(x,base-.094,z+i*d*.14,w-.9,.19,.18,iron)
            detail(x,top+.034,z+i*d*.14,w*.86,.064,.26,silver)
          }
          for(const s of [-1,1])for(let k=-2;k<=2;k++)
            quad(x+s*3.45,z+k*7,.115,4.5,.017,0xf3c362)
        }
      }
      return
    }
    box(x,base+h/2,z,w-.25,h,d-.25,iron)
    if(shell)return
    for(const j of w>d?[0,2]:[1,3]){
      const {w:span,tile,part}=face(b,j)
      const count=max(1,round(span/10))
      for(let k=0;k<count;k++){
        const width=span/count,a=width*(k+.5)-span*.5
        const outside=j===(z> -528?0:2)
        const tileId=station?45:j%2?53:16+(k+seed)%4
        tile(tileId,a,base+h*.5,width,h,hues[(seed+k)%5])
        if(station&&w>d&&outside&&k===0)tile(x>43?163:162,a,h*.74,width*.8,.72,0xffffff,-.048)
        if(!station&&j%2===0&&k===0){
          const port=regionAt(x,z).tag==='port'
          tile(port?(j?159:161):(j?156:160),a,h*.904,width*.91,.85,0xffffff,-.085)
          tile(200+seed%128,a+width*.354,1.83,.5,.46,0xffffff,-.112)
        }
        part(a-width/2+.08,top/2,.18,h,.21,silver,0,box)
        part(a,top*.85,width,.17,.15,brass)
        part(a-width*.37,top*.53,.12,h*.91,.156,0x9f6843)
        lightStrip(part,a,top*.67,width)
        if(!station&&j===2){
          // Service side. Twin risers feed a high-level distribution
          // trunk. All pipes are above the rear loading approach.
          const riser=a+width*((k+seed)%2?.264:-.264)
          part(a,top-2.21,width,.341,.372,iron,.121,box)
          for(const s of [-1,1]){
            part(riser+s*.24,top-1.125,.212,2.17,.356,s>0?brass:iron,.11,box)
            part(a,top-2.21+s*.296,width,.115,.177,silver,.024)
          }
          part(riser,top-1.7,1.16,.584,.253,iron,.182)
          tile(51,riser,top-1.7,.974,.424,0xefe7d8,-.322)
        }
      }
    }
    // Ends of the wall solids frame an open, traversable central portal.
    if(w>d)for(const s of [-1,1]){
      box(x+s*(w/2-.071),h*.5,z,.14,h,d,station?cream:teal)
      for(let n=0;n<5;n++)detail(x+s*(w/2-.073),.27+n*.46,z,.15,.22,d+.01,brass)
    }
  }
  function lightStrip(part,a,y,w){part(a,y,w*.4,.071,.12,0xffe8bb,.008,light)}

  function terminal(b){
    const {x,z,w,d}=b
    // Cut the terminal facade back. Retracted passenger bridges and tugs
    // fit inside its existing 14 m depth, clear of pads and supply points.
    box(x,4,z+1.7,w-.24,8,d-3.68,iron)
    box(x,7.76,z,w,.48,d,0xbfc8c8)
    if(shell)return
    for(let i=0;i<14;i++){
      const dx=w/14,a=x-w/2+dx*(i+.5)
      for(const side of [-1,1]){
        const depth=side===1?6.94:-3.53
        const gate=side<0?i%4:i<3?2:i<6?3:i<8?0:1
        panel(24+gate,a,3.87,z+depth,side,0,dx,7.74,0xffffff)
        box(a-dx/2+.17,3.83,z+depth,.24,7.66,.38,cream)
        box(a,4.02,z+depth,dx,.22,.39,teal)
        light(a,7.32,z+depth+side*.25,dx*.85,.085,.15,0xffecca)
      }
      // Passenger side of the concourse. Wayfinding sits at eye level
      // above sliding doors, separate from the high airside lettering.
      const security=i===6||i===7
      if(security||i===1||i===4||i===9||i===12){
        if(security)meta.security++
        const gate=security?'安檢入口　↑':i<5?'←　抵達大廳':'報到櫃台　→'
        const aDoor=security?x+(i===6?-3.65:3.65):a
        box(aDoor,3.16,z+7.02,5.85,.99,.28,iron)
        sign(aDoor,3.15,z+7.19,5.43,.88,gate,1)
        light(aDoor,2.64,z+7.08,5.58,.063,.23,0xfff0cb)
        for(const k of [-1,1]){
          box(aDoor+2.69*k,1.31,z+7.025,.14,2.62,.163,silver)
          box(aDoor+.07*k,1.31,z+7.025,.083,2.62,.164,silver)
          light(aDoor+1.38*k,1.27,z+7.012,2.47,.102,.042,0xb2d6d8)
          detail(aDoor+1.38*k,1.13,z+7.012,2.47,.04,.042,0x2d6691)
          quad(aDoor+k*2.18,z+7.64,.176,.82,.051,0xdcb461)
        }
        box(aDoor,3.776,z+7.37,6.22,.119,.96,0xacc4c8)
      }
      if(i%3===0){
        meta.bridges++
        box(a,4.01,z-5.11,4.43,2.7,3.32,silver)
        box(a,4.12,z-6.82,4.04,2.47,.31,iron)
        panel(24+i%4,a,4.15,z-6.99,-1,0,3.65,2.01,0xefebdf)
        for(let n=-4;n<=4;n++)detail(a+n*.44,4.13,z-6.8,.08,2.47,.2,0x697579)
        for(const s of [-1,1]){
          box(a+s*1.74,1.34,z-5.46,.24,2.68,.24,iron)
          light(a+s*1.69,2.76,z-6.86,.42,.12,.07,0xffb552)
        }
      }else{
        // Tow tractor and a pair of baggage carts in the service recess.
        for(let k=-1;k<=1;k++){
          const u=a+k*3.25
          box(u,.51,z-5.03,2.84,.62,1.62,k===1?0xe2ad36:0x91a1a3)
          box(u,.87,z-5.03,2.53,.12,1.54,iron)
          if(k===1){
            box(u+.64,1.31,z-5.03,1.17,.89,1.56,0x284453)
            box(u+.64,1.8,z-5.03,1.27,.11,1.65,cream)
            light(u+.64,1.967,z-5.03,.19,.22,.19,0xffab36)
          }else for(let r=-1;r<=1;r++)
            detail(u+r*.78,1.16,z-5.03,.73,.55,1.24,[0x624e4a,0x64777e,0xa66037][r+1])
          for(const s of [-1,1])detail(u+s*.83,.29,z-5.78,.53,.57,.24,0x252931)
        }
      }
    }
    box(x,6.34,z+7.117,2*w/14,1.93,.349,teal)
    sign(x,6.34,z+7.32,14.31,1.66,'松山機場　國內線',1)
    light(x,5.377,z+7.214,2*w/14,.08,.18,0xf3c970)
    for(const s of [-1,1])for(let n=0;n<4;n++)
      light(x+s*(9+n*1.1),6.28,z+7.32,.48,1.37-n*.22,.095,0xf0d7a0)
    for(let i=0;i<10;i++){
      box(x-94+i*21,8.21,z,11,.43,4,0x566266)
      for(const s of [-1,1])detail(x-94+i*21,8.48,z+s*1.44,10.5,.1,.16,silver)
    }
    for(const j of [1,3]){
      const {tile,part}=face(b,j)
      tile(25,2*j-4,3.83,9.9,7.66)
      tile(44,(j===1?1:-1)*4.94,3.83,4.02,7.66)
      for(const k of [-6.83,-3.02,1.03,6.83])part(k,3.83,.2,7.66,.24,silver,0,box)
      part(0,4.02,14,.22,.39,teal,0,box)
    }
  }

  function controlTower(b){
    const {x,z,w,h,d,base}=b,cab=base>0
    box(x,base+h/2,z,w-.21,h,d-.21,cab?0x1f3844:0x849494)
    if(shell)return
    for(let j=0;j<4;j++){
      const {tile,part}=face(b,j)
      if(cab){
        tile(44,0,base+h/2,w,h)
        for(let i=-4;i<=4;i++)part(i*2,base+h/2,.124,h,.23,iron,0,box)
        part(0,base+.26,w,.51,.56,cream,0,box)
        part(0,base+h-.25,w,.51,.61,teal,0,box)
        part(0,base+h-.55,w*.91,.079,.17,0xffdda4,0,light)
      }else{
        tile(44,0,2.7,w,5.4)
        for(let i=0;i<4;i++)tile(7,0,9.225+i*7.65,w,7.65)
        for(const side of [-1,1])part(side*w*.394,h/2,w*.204,h,.26,cream,0,box)
      }
    }
  }

  function building(b,seed){
    const {x,z,w,h,d,style,base}=b,top=base+h
    const office=style==='glass',home=style==='home'||style==='hills'
    const lodge=style==='hills',cinema=style==='cinema',airport=style==='airport'
    const plan=identity(b)??{front:0,name:56,number:seed%128,profile:seed%6,roof:seed%5}
    const family=plan.profile
    const street=face(b,plan.front)
    const tile=office?6+family%2:style==='hospital'?2:style==='market'?5:style==='cinema'?[4,4,0,1,5,4][family]:
      home?[3,0,1,3,3,1][family]:family
    const groundFloor=min(h,office?5.1:home?3.04:3.74)
    const levels=max(1,round((h-groundFloor)/(office?7.7:6.68)))
    const metal=office?[0x496268,0xa9afa6,0x364552][family%3]:home?[0x674436,0x4e615f,0xb39977][family%3]:
      [0x645954,0x733d35,0x765633,0x795047,0x525758,0xb28459][family]
    // Narrow steps only above street level. An exposed frame and roof rail
    // keep the original outer edge legible for flight and line-of-sight.
    const sculpt=office||cinema||style==='station'
    const setback=!home&&!sculpt&&levels>=3&&family!==0
    const step=setback?min(3,1+family%3):0,depth=step*.198
    const pitch=(h-groundFloor)/levels
    const plinth=sculpt?groundFloor:h-step*pitch
    if(sculpt){
      // The streaming shell takes the same bevels, openings and setbacks
      // as the wall index. Never extrude the whole parcel up to the roof.
      const wall={}
      const crown=upperVolumes(b,plan,groundFloor,metal,shell??{box,light,panel,cap,solar,meta,detail,strut},wall)
      if(wall.score){
        const nx=dx[plan.front],nz=dz[plan.front]
        const attach=fn=>(u,v,width,height,depth,tint,out)=>
          fn(wall.x+nz*u+nx*out,v,wall.z-nx*u+nz*out,nx?depth:width,height,nx?width:depth,tint)
        frontage(wall,office?'tower':'brick',attach(box),attach(detail))
      }
      if(crown&&!shell)roof(crown,plan,metal)
    }
    else if(home){
      box(x,base+groundFloor/2,z,w-.228,groundFloor,d-.228,metal)
      box(x,base+(groundFloor+h)/2,z,w-1.493,h-groundFloor,d-1.493,metal)
      box(x,base+groundFloor-.081,z,w,.165,d,metal)
    }else box(x,base+plinth/2,z,w-.228,plinth,d-.228,metal)
    for(let n=1;n<=step;n++){
      const y=base+plinth+(n-1)*pitch,edge=n*.396
      box(x,y+pitch/2,z,w-.228-edge,pitch,d-.228-edge,metal)
      box(x,y,z,w+.16-edge,.113,d+.16-edge,silver)
      meta.steps++
    }
    if(!sculpt){
      // Follow the recess of the rendered upper windows. Give a stepped
      // roof its own narrow elevation, keeping downpipes on a single wall.
      const inset=home?.7:.06+depth
      const lift=step?h-pitch:0
      const part=fn=>(a,y,width,height,thickness,tint,out)=>
        street.part(a,y,width,height,thickness,tint,out-inset,fn)
      frontage({...b,w:street.w-inset*2,h:h-lift,base:base+lift},
        home?'residential':'brick',part(box),part(detail))
    }
    // The first residential roof slab begins 70 mm above the wall line.
    if(!sculpt)box(x,top-(home?.103:.145),z,w-depth*2,home?.374:.29,d-depth*2,metal)
    if(shell)return
    if(!home&&!sculpt)roof(b,plan,metal)
    else if(home){
      if(lodge||family!==0)hipRoof(b,plan,lodge)
      if(plan.roof<2&&d>12&&(plan.roof+plan.number)%5!==4)solar(x,top+2.14,z,w*.47,(d-7.8)*.62)
    }
    for(let j=0;j<4;j++){
      const {w:span,tile:bay,part}=face(b,j)
      const cols=max(1,round(span/(cinema?7.6:home?8+family%3:10.5+family%4))),width=span/cols
      const floorY=max(base,terrain(x+dx[j]*w/2,z+dz[j]*d/2))
      const groundH=max(2.8,groundFloor+base-floorY)
      // Uphill entrances take more wall height. Fit window rows above the local lintel.
      const upperStart=floorY+groundH,upper=(top-upperStart)/levels
      const entry=(seed+j)%cols
      const main=j===plan.front,back=j===(plan.front+2)%4
      if(main&&span>9){
        // Meter cabinet, conduit and rainwater shoe tuck into the end pier.
        const end=seed%2?1:-1,u=end*(span/2-.23),v=u-end*.49
        part(u,floorY+groundH*.5,.105,groundH,.11,office?0x647582:0x8d938c,.035)
        for(const t of [.21,.78])part(u,floorY+groundH*t,.154,.062,.14,metal,.05)
        part(u,floorY+.17,.182,.34,.166,0x3f4444,.074)
        part(v,floorY+1.37,.53,.69,.134,0x515958,.046)
        part(v,floorY+1.37,.49,.64,.047,0xa3a59c,.129)
        part(v,floorY+1.49,.31,.154,.025,0x233434,.164)
        for(let l=0;l<3;l++)part(v,floorY+1.12+l*.063,.32,.021,.041,metal,.159)
        if(home)for(let l=0;l<5;l++)part(u-end*(.24+l*.235),floorY+.35,.214,.64,.045,l%2?0x687576:0x899083,.011)
      }
      // Follow the actual parcel frontage. Keep lintels and signs over the
      // sidewalk, below the setbacks and out of the first-person sightline.
      if(main&&span>12&&h>9&&(cinema||office||seed%3===1)){
        if(cinema){
          const red=[0xbb4334,0x6d3c38,0x903c31][seed%3]
          const at=upperStart-.41
          for(let n=-2;n<=2;n++){
            const a=n*span*.185
            part(a,at,span*.179,.56,.36,red,.21,box)
            part(a,at+.32,span*.18,.095,.38,0xf3d399,.24)
            part(a,at-.34,.31,.21,.25,0x542b24,.31)
            part(a,at-.66,.48,.52,.49,n%2?0xffa043:0xff6443,.35,light)
            part(a,at-1.02,.11,.22,.1,red,.35)
          }
        }else if(office&&x>320&&z<64&&z> -450){
          const tint=[0x97cfff,0x79f1db,0xffcc78][family%3]
          for(const s of [-1,1]){
            const u=s*(span/2-1.2)
            part(u,floorY+2.2,1.16,4.4,.3,0x334d58,.12,box)
            for(let k=0;k<3;k++)part(u+.22*(k-1),floorY+2.15,.065,3.98-k*.29,.08,tint,.296,light)
          }
          part(0,floorY+4.53,span-.94,.14,.43,tint,.23,light)
        }else if(home&&!lodge){
          const s=plan.number%2?1:-1,u=s*(span/2-1.84)
          const c=[0x366753,0x843331,0x2d5576,0xb78143][seed%4]
          part(u,upperStart+.37,2.7,.19,1.2,c,.18)
          for(let k=-3;k<=3;k++)part(u+k*.38,upperStart+.21,.363,.26,.11,k%2?c:0xf2dfbd,.75)
          for(let k=0;k<Math.min(2,levels);k++){
            const y=upperStart+.98+upper*k
            part(u,y,1.13,.66,.54,0xb4bbb0,.07)
            for(let i=-1;i<=1;i++)part(u,y+.14*i,.9,.059,.045,0x4c555a,.354)
            part(u+.65,y-.24,.063,1.28,.09,0xa69a81,.183)
          }
          part(-u,floorY+1.85,.42,.29,.09,0x296557,.22)
          part(-u,floorY+1.85,.28,.085,.03,0xe1e6d7,.28)
        }
      }
      if(home){
        // Dormers sit in the existing stepped roof, retaining the same ridge height.
        const trim=lodge?0x53382a:0xc2b699
        if(j%2===family%2||main&&family===4){
          const pair=span>15&&(plan.roof===2||lodge&&family%3===0)
          const width=min(pair?3.28:6.23,span*(.236+family*.047))
          for(const a of pair?[-span*.246,span*.246]:[(plan.roof-2)*span*.09]){
            meta.dormers++
            part(a,top+1.26,width+.15,1.56,1.94,trim,-.49,box)
            bay(lodge?45:39,a,top+1.26,width,1.47,lodge?0xffddbc:0xf4fbff,-.506)
            part(a,top+2.048,width+.38,.158,1.97,lodge?0x38484c:metal,-.433,box)
          }
        }
        part(0,top+.051,span+.94,.183,.42,trim,.344,box)
        if(main){
          const glow=lodge?0xffa245:0x9ddbeb
          for(const k of [-1,1])part(k*span*.31,top-.19,span*.2,.082,.19,glow,.21,light)
        }
        if(lodge){
          part(0,upperStart-.033,span,.206,.786,0x322a23,.266,box)
          for(const s of [-1,1])part(s*(span/2-.22),base+h/2,.34,h,.25,0x462c20,.018,box)
        }
      }
      for(let i=0;i<cols;i++){
        const a=-span/2+(i+.5)*width
        const block=(family+3*j+i)%6
        const shop=cinema?[4,0,5,4,7,1][block]:style==='market'?[5,0,1,5,7,5][block]:
          style==='hospital'?2:[0,1,5,7,2,0][block]
        const door=i===entry&&main
        let groundTile=8+shop
        if(lodge)groundTile=door?40:45
        else if(home)groundTile=door?38:39
        else if(airport)groundTile=door?42:53
        else if(office)groundTile=door?42:[14,47,15,54,55,14][block]
        else if(cinema&&door)groundTile=43
        if(back){
          groundTile=home?(lodge?45:39):i===entry?34:block%2?53:51
          meta.service++
        }
        bay(groundTile,a,floorY+groundH/2,width,groundH,hues[(i+seed)%5])
        if(main&&!door&&width>4.2){
          // Recessed display bays. All fixtures stay inside the end piers,
          // leaving the entire entrance fascia and the walking strip clear.
          const rail=home?0x694e3b:office?iron:metal
          const span=width*.66
          part(a,floorY+.29,span,.16,.22,rail,.051)
          part(a,floorY+2.17,span,.14,.24,rail,.063)
          for(const s of [-1,1])part(a+s*(span/2-.039),floorY+1.23,.078,1.86,.16,rail,.053)
          if(office||airport){
            part(a,floorY+1.24,.057,1.78,.166,silver,.053)
            part(a,floorY+1.81,span,.032,.16,silver,.046)
          }else if(home){
            for(let t=-2;t<=2;t++)part(a+t*span*.155,floorY+1.5,.036,1.24,.108,rail,.052)
            part(a,floorY+.88,span,.076,.15,rail,.093)
          }else{
            for(let t=-2;t<=2;t++){
              const pigment=[0xae5133,0xd7ac53,0x347b72,0x567187,0xebe0c5][(block+seed+t+5)%5]
              part(a+t*span*.18,floorY+.51,span*.145,.29+.07*(t%2),.12,pigment,.046)
            }
            part(a,floorY+2.078,span*.91,.032,.056,shop%2?0xffd49b:0xc6eef6,.137,light)
          }
        }
        if(door&&main){
          // Lead from each independent threshold towards its own pavement.
          // Sample both sides on the mountain to avoid a floating flat ramp.
          const nx=dx[j],nz=dz[j],u=x+nx*w/2+nz*a,v=z+nz*d/2-nx*a
          const paving=lodge?0x997e63:home?0x95938b:office?0x586675:0x918885
          const run=plan.approach||0,steps=Math.ceil(run/(lodge?1.18:2.34))
          const apron=min(width*.71,office?5.38:home?2.66:3.46)
          for(let k=0;k<steps;k++){
            const lane=run/steps,dist=(k+.5)*lane
            quad(u+nx*dist,v+nz*dist,nx?lane-.035:apron,nx?apron:lane-.035,
              (x,z)=>terrain(x,z)-.009,k<1?metal:paving)
          }
          for(const s of [-1,1]){
            const column=a+s*width*.36
            part(column,floorY+1.01,.113,2.02,.096,iron,.073)
            part(column,floorY+1.58,.075,.618,.135,lodge?0xf4bb69:0xabe4e5,.104,light)
            if(steps){
              const r=apron*s*.514
              quad(u+nx*run/2+nz*r,v+nz*run/2-nx*r,nx?run:.072,nx?.072:run,
                (x,z)=>terrain(x,z)-.006,lodge?0x735346:0xc3b48d)
            }
          }
          // Project the complete fascia past the deepest trim, without
          // moving the wall or putting a sign inside the playable doorway.
          const headerW=min(width*.733,groundH*1.42)
          const fascia=office||cinema?1.235:home?.702:.632
          const centre=floorY+groundH*(office?.792:cinema?.887:.863)
          const high=headerW*.125
          part(a,centre,headerW+.14,high+.104,fascia+.04,metal,fascia*.5-.013,box)
          part(a,centre-high*.5-.048,headerW+.19,.037,.077,0xe3b878,fascia,light)
          bay(100+plan.name,a,centre,headerW,high,0xffffff,-fascia-.033)
          part(a-width*.286,floorY+1.572,.454,.454,.23,iron,.105,box)
          bay(200+plan.number,a-width*.286,floorY+1.572,.416,.416,0xffffff,-.231)
          meta.addresses++
        }
        meta.entrances++
        for(let n=0;!sculpt&&n<levels;n++){
          const mix=abs(Math.imul(seed+plan.number*13+i*143+j*37+n*7,2654435761)>>14)
          const variant=lodge?(upper<4.18?45:mix%3?41:50):airport?7:office?
            [6,7,47,48,47,6][(family+i+floor(n/3))%6]:mix%4===1?49:mix%4===2?50:tile
          const inset=home?.64:max(0,n+1+step-levels)*.198
          const frame=1-inset*2/span
          const id=back&&i===entry&&n%3===1?51:mix%2?-variant:variant
          const shade=mix%7===0?0x80929e:mix%5===0?0xb3b6bc:hues[mix%5]
          bay(id,a*frame,upperStart+upper*(n+.5),width*frame,upper,shade,.06+inset)
          // Deep reveals sit inside the existing wall envelope. Fit a
          // detailed occupied window to the first accessible street level.
          if(main&&n===0&&i===entry&&width*frame>3.1&&upper>2.4){
            const u=a*frame,v=upperStart+upper*.46,r=1.21
            part(u,v,2.58,1.71,.047,0x172b36,-inset-.019)
            part(u-.38,v-.13,.19,.98,.052,0x7a6c57,-inset+.012)
            part(u+.26,v-.4,1.13,.11,.075,0xa49a81,-inset+.024)
            for(const side of [-1,1]){
              part(u+side*r,v,.083,1.77,.194,metal,-inset+.037)
              part(u,v+side*.854,2.49,.083,.194,metal,-inset+.037)
              for(let k=0;k<3;k++)part(u+side*(1.09-.094*k),v,.101,1.53,.054,
                k%2?0x978a7d:0xb2aba3,-inset+.05)
            }
            part(u,v,.054,1.65,.088,silver,-inset+.084)
            part(u,v-.925,2.73,.115,.31,metal,-inset+.11)
            part(u,v-.999,2.52,.037,.093,0x414248,-inset+.05)
            // A shell-only consumer needs no pane pass or cube material.
            if(shared.cube)part(u,v,2.38,1.59,.029,0x7499ac,-inset+.098,glass)
          }
          if(back&&i===entry&&!n&&upper>2.1){
            const u=a*frame,v=upperStart+.84
            part(u,v,.92,.59,.33,0xb1afa4,.06-inset)
            for(let k=-2;k<=2;k++)part(u,v+.083*k,.77,.031,.039,iron,.234-inset)
            part(u+.52,v-.45,.052,1.38,.061,silver,.045-inset)
            part(u+.52,v-1.14,.134,.38,.009,0x635d52,.024-inset)
          }
          meta.upperRows++
        }
        part(a-width/2+.083,base+plinth/2,.165,plinth,.16,metal,0,box)
        if(!sculpt&&(family===2||family===5))for(let n=1;n<levels;n++)
          part(a,upperStart+upper*n,width,office?.51:.24,.33,metal,.025,box)
        if(!office&&family%3===0){
          part(a,floorY+groundH*.788,width*.89,.182,.648,metal,.226)
          for(const s of [-1,1])part(a+s*width*.411,floorY+groundH*.715,.116,.47,.35,metal,.092)
        }
        part(a,floorY+groundH*(office?.924:.805),width,.12,.35,metal,.077)
        part(a,floorY+.09,width,.18,.15,iron)
        if(!back&&(!home&&groundTile>=8&&groundTile<=15||door))for(const k of [-1,1]){
          part(a+k*width*.125,floorY+groundH*.347,.09,groundH*.67,.174,silver)
          part(a+k*width*.019,floorY+groundH*.358,.035,.39,.058,cream,-.02)
        }
        if(home){
          const trim=lodge?0x543124:0xe5d9bd
          part(a,floorY+.53,width,.151,.306,trim,.096)
          for(const s of [-1,1]){
            const side=a+s*width*.321
            part(side,floorY+.676,width*.248,.276,.213,lodge?0x846043:0x8d4f39,.04)
            part(side,floorY+.832,width*.252,.174,.274,lodge?0x314834:0x456a41,.046)
            if(door){
              part(a+s*width*.179,floorY+1.29,.149,2.58,.198,trim,.037,box)
              part(a+s*width*.226,floorY+1.953,.205,lodge?.537:.297,.194,lodge?0xff8a3d:0xffe9b5,.096,light)
            }
          }
          if(door)part(a,floorY+groundH*.768,width*.53,.132,.661,trim,.229,box)
          if(lodge&&!door)for(let n=-3;n<=3;n++)
            part(a+width*n*.117,upperStart-.437,.08,.62,.44,trim,.146)
        }else if(door&&(office||cinema)){
          const marquee=office?0x234051:0x80233b,glow=office?0xffdb94:0xffb14f
          const height=floorY+groundH*(office?.613:.76)
          part(a,height,width*.86,.206,1.27,marquee,.52,box)
          part(a,height-.114,width*.843,.06,1.23,glow,.523,light)
          if(cinema){
            bay(46,a,height,width*.845,.188,0xffffff,-1.17)
            const strip=[0xffb664,0x80e7ff,0xff704a][plan.number%3]
            part(a,height+.103,width*.862,.054,.086,strip,1.178,light)
            const nx=dx[j],nz=dz[j],u=x+nx*(w/2+2.16)+nz*a,v=z+nz*(d/2+2.16)-nx*a
            quad(u,v,nx?2.54:width*.78,nx?width*.78:2.54,.011,0x52464b)
            for(const s of [-1,1])quad(u+s*nx*.65,v+s*nz*.65,nx?.084:width*.68,nx?width*.68:.084,.017,strip)
          }
          for(const s of [-1,1]){
            part(a+s*width*.453,floorY+groundH*.5,.284,groundH,.277,marquee,.047,box)
          }
        }
        if(!back&&(!home||j%2===0))lightStrip(part,a,floorY+groundH*(office?.9:.766),width)
        if(!sculpt&&!office&&seed%2===j%2){
          const pipe=min(7.2,top-floorY)
          const recess=home?.64:0,y=min(floorY+4.46,top-.45)
          part(a+width*.418,floorY+pipe/2,.142,pipe,.15,0x869092,-recess)
          part(a+width*.326,y,1.2,.66,.32,silver,-recess)
          for(let k=0;k<5;k++)part(a+width*.326,y-.21+k*.094,.93,.04,.07,iron,.158-recess)
        }
        for(let n=0;!sculpt&&n<min(2,levels);n++){
          const y=upperStart+upper*(n+.5)
          if(home){
            const terrace=(i+j+family)%2===0
            const rail=terrace?.571:.283
            if(!terrace&&(main||back)&&upper>2.4){
              const height=upper*.82,screen=width*(lodge?.39:.22)
              const side=(plan.roof%2?1:-1)*(width-screen)*.45
              part(a+side,y,screen,height,.776,lodge?0x593b2a:0xb2a288,-.351,box)
              for(let k=-2;k<=2;k++)part(a+side+k*screen*.18,y,.094,height,.235,lodge?0xc19764:0x5b675e,.087)
              meta.screens++
            }
            part(a,y,width,.165,.789+rail,metal,-.322+rail/2,box)
            part(a,y+.608,width,.068,.115,silver,rail,box)
            for(const s of [-1,1])part(a+s*(width/2-.096),y+.32,.088,.642,.093,metal,rail)
            if(terrace)bay(51,a,y+.318,width-.19,.513,lodge?0xb37868:0x75989c,.029-rail)
            meta.balconies++
          }else if(!office){
            part(a,y,width,.138,.294,metal)
            for(const k of [-1,1])part(a+k*width*.34,y+.32,.075,.64,.12,iron,.093)
            part(a,y+.623,width*.72,.062,.1,iron,.1)
          }
        }
      }
      // A shallow cornice and downpipe break the skyline at each corner.
      part(span/2-.091,base+plinth/2,.18,plinth,.172,metal,0,box)
      part(0,floorY+groundH-.056,span,.109,.16,office?silver:metal,0,box)
      if(main&&office){
        // The planted screen now follows each setback in upperVolumes.
        for(const s of [-1,1]){
          part(s*(span*.5-.67),base+plinth/2,.683,plinth,.178,iron,-.012,box)
          part(s*(span*.5-.649),base+plinth*.557,.077,plinth*.806,.115,0xa2dcde,.106,light)
        }
      }
    }
  }

  function draw(b){
    const {x,z,w,d,h,style}=b
    const seed=abs(round(x*23+z*11+w*2+h*7))
    if(style==='acoustic'){
      const j=x< -448?1:3
      face(b,j).tile(32,0,b.base+.86,d-.16,1.087,0x7496a9,-.03)
      detail(x,b.base+.75,z-d/2+.104,w+.047,1.53,.136,silver)
      meta.transit++
    }else if(style==='pylon'){
      for(const j of [1,3])face(b,j).tile(51,0,8.88,d*.63,3.19,0xa58f79,-.04)
      meta.transit++
    }else if(style==='lookout'){
      for(let n=-6;n<=6;n++)quad(x+n,z,.966,d,b.base+h+.022,n%2?0x8d7158:0x89614b)
      for(const s of [-1,1])quad(x+s*5.399,z,.13,d-.17,b.base+h+.031,0xd6b578)
      meta.transit++
    }else if(style==='limestone'){
      for(const s of [-1,1])box(x,b.base+h*.5+s*(h*.5-.245),z,w+.081,.263,d+.081,0x98714e)
    }
    if(b.base===0&&w>3&&d>3&&h>2){
      // Ground contact and narrow occlusion fringe, including open halls'
      // interior crate fixtures. No new collision volumes or free-standing props.
      box(x,-.015,z,w,.088,d,0x323934)
      quad(x,z,w+.56,d+.56,-.022,0x4c4b48)
      quad(x,z,w+1.42,d+1.42,-.041,0x5c5b55)
    }
    if(style==='tower')light(x,b.base+h+8,z,.51,.56,.51,0xff3419)
    if(style==='tower'||style==='glass'&&x===679&&z===-702)controlTower(b)
    else if(style==='crate')cargo(b,seed)
    else if(style==='hangar')aircraftHangar(b)
    else if(['station','factory'].includes(style)&&(w<2||d<2||h<2))hall(b,seed)
    else if(style==='glass'&&w>200)terminal(b)
    else if(w>=5&&d>=4&&h>=4&&!['deck','tile','lookout'].includes(style))building(b,seed)
    else return false
    return true
  }
  function runway(x,z,side){
    meta.thresholds++
    panel(side>0?28:29,x+side*27,.061,z,0,-side,8.4,10.5,0xffffff,0)
    for(const s of [-1,1]){
      for(let n=0;n<4;n++)quad(x+side*9.2,z+s*(1.56+1.87*n),12.5,1.01,.058,0xf6efd5)
      for(const n of [57,110,160]){
        quad(x+side*n,z+5.76*s,n===110?21:13,n===110?1.75:.9,.058,0xeee7d3)
        for(let k=0;k<3;k++)quad(x+side*(n+9-k*2),z+s*(1.84+k*.3),13-k*3,.16,.047,0x393a3a)
      }
      for(const k of [1,3,5,7])light(x+side*1.5,.126,z+s*k,.21,.14,.22,0x60efb3)
    }
  }
  function finish(){
    group.userData.bays=meta
    if(panes.length){
      shared.glass??=new T.MeshBasicMaterial({transparent:true,opacity:.42,depthWrite:false})
      const mesh=new T.InstancedMesh(shared.cube,shared.glass,panes.length)
      const matrix=new T.Matrix4()
      for(const [i,[x,y,z,w,h,d,tint]] of panes.entries()){
        mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z))
        mesh.setColorAt(i,color.setHex(tint))
      }
      mesh.name='district-glass'
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
    if(!indices.length)return
    const g=new T.BufferGeometry()
    for(const [attr,data,n] of [['position',p,3],['uv',uv,2],['color',colors,3]])
      g.setAttribute(attr,new T.Float32BufferAttribute(data,n))
    g.setIndex(indices)
    g.computeBoundingSphere()
    const mesh=new T.Mesh(g,shared.facades)
    mesh.name='district-facades';group.add(mesh)
  }
  return {draw,finish,runway,glass,panel}
}
