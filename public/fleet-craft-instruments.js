import * as T from 'three'
import {water,ground} from './map.js'

// A single 75 KiB dial drawn in cockpit space at instrument refresh rate.
// No UI allocation for showroom, traffic, distant craft or other players.
const {abs,PI,round,max,min}=Math
const plate=new T.PlaneGeometry(1,1)
const accents={
  voidwalker:'#becbff',lumen:'#bef677',kraken:'#ffab58',seawolf:'#84d7aa',invert:'#fbb0bd',
  spider:'#e6b568',mech:'#f6a75b',railtank:'#87abdc',
  hive:'#c394ff',frigate:'#78deff',mirage:'#ffc969',
  skyfort:'#ffcb66',ufo2:'#d999ff',ufo:'#72ffe4',heli:'#ffc183',jet:'#69cdff',b2:'#82dfed',stealth:'#f6b751',gunship:'#b6e99a',bizjet:'#e4d5a4',tandem:'#acd177',
  vtol:'#72f0ec',skycar:'#ff995a',hoverbike:'#b6a8ff',jetpack:'#7ae9ff',maglev:'#4fe2fb',
  boat:'#ff9f9c',yacht:'#f2dea1',jetski:'#defa4c',catamaran:'#8dcdff',sub:'#ffd074'
}
// The map's north points toward -Z. Vehicle yaw zero points south.
export const compassHeading=yaw=>((180-round(yaw*180/PI))%360+360)%360
function modeLabel(kind,v){
  const f=v.deploy||0
  if(kind==='sub'&&(v.broken&1))return 'SOS'
  if(v.gearBent)return 'GEAR'
  if(v.stall)return 'STALL'
  if(kind==='jetpack')return (v.energy??1)<.16?'LOW':''
  if(kind==='skycar')return f<=0?'ROAD':f>=1?'FLY':round(f*100)+'%'
  if(kind==='vtol')return f<=0?'TAXI':f>=1?'CRUISE':round(f*90)+'°'
  if(kind==='tandem'&&f>.02)return 'RAMP'
  if(kind==='bizjet'&&f>.02)return 'DOOR'
  if(kind==='heli'||kind==='tandem'||kind==='gunship')return round((v.rpm||0)*100)+'%'
  if(kind==='jet'||kind==='b2'||kind==='stealth'||kind==='bizjet')return v.gear>.02?'GEAR':''
  return ''
}
// Keep the canvas and GPU texture local to a cockpit that has actually been used.
export function pilotPanel(group,kind,spec){
  let panel
  return {
    update(v,time,seat){
      if(seat===0&&v.hp&&!v.destroyed&&typeof document!=='undefined'){
        panel??=makePanel(group,kind,spec)
        panel.refresh(v,time)
      }else if(panel)panel.node.visible=false
    },
    dispose(){panel?.dispose()}
  }
}
export function makePanel(group,kind,spec){
  const canvas=document.createElement('canvas')
  canvas.width=240
  canvas.height=80
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map,toneMapped:false})
  const node=new T.Mesh(plate,material)
  const [x,y,z]=spec.seatOffsets?.[0]??[-spec.seatX,spec.seatY,spec.seatZ]
  const pack=kind==='jetpack',light=pack||kind==='hoverbike'||(kind==='maglev'||kind==='lumen')||kind==='jetski'
  const sea=spec.marine||kind==='boat'
  const depth=kind==='sub',hover=(kind==='maglev'||kind==='lumen')
  const teal=accents[kind]??'#6cece1',white='#f0faff',gold='#ffbe59'
  const low=kind==='skycar'||(kind==='catamaran'||kind==='seawolf')||kind==='hovercar'
  const width=light?.333:low?.382:.508
  node.name='navigationDisplay'
  node.position.set(x,y+(pack?1.126:low?.644:.746),z+(light?.659:low?.661:.696))
  node.rotation.set(.36,PI,0,'XYZ')
  node.scale.set(width,width/3,1)
  group.add(node)
  let refreshed=-1
  function write(x,y,font,color,value){
    ctx.fillStyle=color
    ctx.font='bold '+font+'px monospace'
    ctx.fillText(value,x,y)
  }
  function rose(heading){
    ctx.fillStyle=depth?'#123a50':'#134342'
    ctx.fillRect(-32,-32,64,64)
    const turn=heading*PI/180
    for(let j=0;j<24;j++){
      const a=j*PI/12-turn
      ctx.save()
      ctx.rotate(a)
      ctx.fillStyle=j===0?'#ff7053':j%3?teal:white
      ctx.fillRect(-1,-29,2,j%3?3:6)
      ctx.restore()
      if(j%6===0)write(17*Math.sin(a),4-17*Math.cos(a),11,j?white:'#ff7053','NESW'[j/6])
    }
    ctx.fillStyle=gold
    ctx.beginPath()
    ctx.moveTo(0,-9)
    ctx.lineTo(-5,6)
    ctx.lineTo(0,3)
    ctx.lineTo(5,6)
    ctx.fill()
  }
  function horizon(v){
    ctx.rotate(-(v.bank||0))
    ctx.translate(0,min(30,max(-30,(v.pitch||0)*47)))
    ctx.fillStyle='#0a5c8b'
    ctx.fillRect(-60,-72,120,72)
    ctx.fillStyle='#874424'
    ctx.fillRect(-60,0,120,72)
    ctx.fillStyle=white
    for(let j=-3;j<=3;j++){
      const u=j===0?34:abs(j)%2?7:14
      ctx.fillRect(-u,8*j,u*2,j===0?2:1)
    }
  }
  function refresh(v,t){
    node.visible=true
    const frame=Math.floor(t*15)
    if(frame===refreshed)return
    refreshed=frame
    ctx.fillStyle='#050b13'
    ctx.fillRect(0,0,240,80)
    ctx.fillStyle=teal
    for(let i=0;i<(sea?4:hover?3:light?2:6);i++){
      const inset=5*i
      ctx.fillRect(10+inset,6,3,2)
      ctx.fillRect(227-inset,6,3,2)
    }
    ctx.strokeStyle='#35505a'
    ctx.lineWidth=2
    ctx.strokeRect(3,3,234,74)
    const speed=round(abs(v.speed||0)*3.6)
    const direction=compassHeading(v.yaw||0)
    const measure=pack?100*(v.energy??1):depth?10*(water[0].y-v.y):
      hover?100*max(0,v.y-ground(v.x,v.z,v.y)):sea?direction:v.y
    ctx.textAlign='center'
    write(43,20,12,teal,'KM/H')
    write(201,20,12,teal,pack?'PWR %':depth?'DEP M':hover?'GAP CM':sea?'HDG':'ALT M')
    write(43,50,28,white,speed)
    write(201,50,24,gold,depth?(max(0,round(measure))/10).toFixed(1):round(measure||0))
    ctx.save()
    ctx.translate(120,40)
    ctx.beginPath()
    ctx.arc(0,0,30,0,2*PI)
    ctx.clip()
    if(sea)rose(direction)
    else horizon(v)
    ctx.restore()
    if(sea){
      ctx.fillStyle=gold
      ctx.fillRect(119,5,2,7)
    }else{
      ctx.fillStyle=gold
      ctx.fillRect(99,38,13,3)
      ctx.fillRect(128,38,13,3)
      ctx.fillRect(118,37,4,5)
    }
    const rpm=min(1,max(0,v.rpm||0)),health=v.depleted?0:max(0,v.hp/spec.hp)
    for(let j=0;j<9;j++){
      ctx.fillStyle=j<9*rpm?j>6?gold:teal:'#173238'
      ctx.fillRect(12+7*j,61,5,7)
      ctx.fillStyle=j<9*health?health<.3?'#ff3939':teal:'#173238'
      ctx.fillRect(167+7*j,61,5,7)
    }
    const status=modeLabel(kind,v)
    if(status){
      const alarm=v.stall||v.gearBent||status==='LOW'
      ctx.fillStyle='#050b13'
      ctx.fillRect(97,7,46,15)
      write(120,19,12,alarm?'#ff6947':teal,status)
    }
    map.needsUpdate=true
  }
  return {node,refresh,dispose(){map.dispose();material.dispose()}}
}
