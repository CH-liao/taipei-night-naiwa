import {CanvasTexture,SRGBColorSpace} from 'three'
import {arcadeLabels} from './arcade.js'
import {rideLabels} from './rides.js'
import {stuntLabels} from './stunts.js'
import {campusLabels} from './campus.js'
import {arenaLabels} from './arena.js'
import {neoLabels} from './neo.js'
import {plazaLabels,verticalLabels,verticalText} from './plaza-sites.js'
import {parkIndustryLabels} from './park-industry.js'
import {streetLabels} from './street-detail.js'
import {prints} from './beiping.js'

// One sheet and one set of panel vertices per sector. Leave gutters so that
// linear filtering never samples the first stroke of a neighbouring sign.
export function createSigns(legacy){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  const labels=[...new Set([...campusLabels,...neoLabels,...arenaLabels,...arcadeLabels,...rideLabels,...stuntLabels,...streetLabels,...plazaLabels,...parkIndustryLabels])]
  const w=4096,top=64*Math.ceil(legacy.length/16),row=top+112*Math.ceil(labels.length/8)
  const h=row+640,signs=new Map()
  canvas.width=w;canvas.height=h
  c.textAlign='center';c.textBaseline='middle'
  function slot(label,x,y,a,b,color){
    signs.set(label,[(x+3)/w,1-(y+b-3)/h,(a-6)/w,(b-6)/h])
    c.fillStyle=color;c.fillRect(x,y,a,b)
  }
  function ink(label,x,y,size,limit,color='#fff5e1'){
    c.fillStyle=color;c.font='900 '+size+'px "Microsoft JhengHei","Noto Sans TC",sans-serif'
    c.fillText(label,x,y,limit)
  }
  for(const [i,label] of legacy.entries()){
    const x=i%16*256,y=Math.floor(i/16)*64
    slot(label,x,y,256,64,['#106863','#ab333c','#254764','#794571'][i%4])
    ink(label,x+128,y+32,37,238,i%2?'#fff0bb':'#dafffd')
    c.fillRect(x+6,y+58,244,1)
  }
  for(const [i,label] of labels.entries()){
    const x=i%8*512,y=top+Math.floor(i/8)*112
    const warm=/臺大|臺灣大學|椰林|傅鐘|圖書|校史|文學|西門|餐廳/.test(label)
    const green=/郵局|校園|舟山|醉月/.test(label)
    slot(label,x,y,512,112,warm?'#612e2b':green?'#11594b':'#0c2e40')
    c.fillStyle=warm?'#ffbf73':green?'#bce990':'#61ddeb'
    c.fillRect(x+10,y+10,8,92);c.fillRect(x+494,y+10,8,92)
    c.fillRect(x+34,y+101,444,2)
    ink(label,x+256,y+56,66,450,warm?'#ffe6bc':'#edffff')
  }
  const green='#1f5b4f',cream='#fff5e1',black='#161a1e',orange='#e86f2c'
  const grad=c.createLinearGradient?.(0,row,0,row+380)??orange
  grad.addColorStop?.(0,'#f28c38');grad.addColorStop?.(1,orange)
  const y=row
  slot(prints[0],0,y,1024,224,grad)
  ink('順',126,y+116,198,205,'#ffffff')
  ink('你的市長 沈伯洋',612,y+84,103,738)
  c.fillStyle=green;c.fillRect(251,y+149,735,57)
  ink('台北順起來 · FUTURE SOON',618,y+178,44,703)
  slot(prints[1],1024,y,1024,224,green)
  if(c.beginPath){
    for(let k=0;k<3;k++){
      c.beginPath();c.moveTo(1030,y+218)
      for(let i=0;i<=200;i++)c.lineTo(1030+i*5.05,y+143+k*26+17*Math.sin(i*.085+k*.53))
      c.lineTo(2040,y+218);c.closePath();c.fillStyle=[cream,orange,green][k];c.fill()
    }
    for(const s of [-1,1]){
      c.beginPath();c.moveTo(1170+s*4,y+19);c.lineTo(1170+s*4,y+117)
      c.lineTo(1170+s*90,y+117);c.closePath();c.fillStyle=s>0?cream:orange;c.fill()
    }
  }
  ink('台北大洋流',1490,y+74,101,444)
  ink('FUTURE SOON',1865,y+80,51,270)
  slot(prints[2],0,y+224,1536,122,orange)
  ink(prints[2],768,y+286,86,1490)
  slot(prints[3],1536,y+224,256,416,green)
  c.fillStyle=orange;c.fillRect(1536,y+224,256,232)
  ink('SOON',1664,y+270,55,218,black);ink('順',1664,y+376,145,208)
  ink('台北順起來',1664,y+489,39,220)
  ink('你的市長',1664,y+536,29,218)
  ink('沈伯洋',1664,y+593,63,231)
  for(const i of [4,5,6]){
    const x=(i-4)*512
    slot(prints[i],x,y+346,512,125,i===6?green:orange)
    ink(prints[i],x+256,y+409,75,473)
  }
  // Portrait panels occupy the unused right half of the campaign row.
  // Keep the artwork upright on both faces of each perpendicular blade.
  for(const [i,label] of verticalLabels.entries()){
    const x=2048+i*160,text=Array.from(verticalText(label)),flag=label.startsWith('縱｜')
    const colour=flag?cream:['#83f9ff','#ff96d4','#ffc46a','#85ffd5'][i%4]
    slot(label,x,y,160,640,flag?(i%2?green:orange):['#122343','#451333','#401919','#0b312e'][i%4])
    c.fillStyle=colour
    for(const dx of [7,149])c.fillRect(x+dx,y+8,4,624)
    for(const dy of [12,619])c.fillRect(x+18,y+dy,124,8)
    const height=564/text.length
    for(const [j,glyph] of text.entries())ink(glyph,x+80,y+38+height*(j+.5),Math.min(126,height*.94),126,colour)
  }
  const texture=new CanvasTexture(canvas)
  texture.colorSpace=SRGBColorSpace;texture.anisotropy=4
  return {texture,signs}
}
