import {posters,paintPoster} from './airport-posters.js'
import {CanvasTexture,SRGBColorSpace} from 'three'
import {arcadeLabels} from './arcade.js'
import {rideLabels} from './rides.js'
import {stuntLabels} from './stunts.js'
import {campusLabels} from './campus.js'
import {arenaLabels} from './arena.js'
import {neoLabels} from './neo.js'
import {plazaLabels,verticalLabels,verticalText,movies,shopLabels,brickPanels,fixturePanels} from './plaza-sites.js'
import {parkIndustryLabels} from './park-industry.js'
import {streetLabels} from './street-detail.js'
import {prints} from './beiping.js'
import {portraitURL} from './beiping-photo.js'

// Decode once before building either the street atlas or its close-up copies.
let photo=typeof Image==='function'?new Image():null
if(photo)photo.src=portraitURL
export const campaignReady=photo?.decode().catch(()=>{photo=null})
function portrait(ctx,x,y,w,h){
  if(photo)ctx.drawImage(photo,x,y,w,h)
}

// One sheet and one set of panel vertices per sector. Leave gutters so that
// linear filtering never samples the first stroke of a neighbouring sign.
export function createSigns(legacy){
  const sheets=prepareSigns(legacy)
  for(;;){
    const step=sheets.next()
    if(step.done)return step.value
  }
}

export function* prepareSigns(legacy){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  // Reserve the original full-width cells. Additional short labels from
  // the district lists share the compact strip with the new shopfronts.
  const extra=[...new Set([...shopLabels,...campusLabels.slice(53),...parkIndustryLabels.slice(11),...streetLabels.slice(9)])]
  const custom=new Set([...extra,...verticalLabels,...movies,...brickPanels,...fixturePanels])
  const labels=[...new Set([...campusLabels,...neoLabels,...arenaLabels,...arcadeLabels,...rideLabels,...stuntLabels,...streetLabels,...plazaLabels,...parkIndustryLabels])].filter(key=>!custom.has(key))
  legacy=[...new Set(legacy)].filter(key=>!custom.has(key)&&!labels.includes(key)&&!prints.includes(key))
  // Pack short district names without shrinking their type or long captions.
  const w=4096
  // Keep 66 px glyphs. Pack by glyph width and trim unused margins, never
  // scale the finished sheet (which also carries brickwork and posters).
  const bands=[]
  const wide=labels.map(label=>{
    const width=Math.min(512,Math.max(216,Math.ceil((66*[...label].length+(label==='大洋流服務站'?62:46))/8)*8))
    let i=bands.findIndex(x=>x+width<=w)
    if(i<0){i=bands.length;bands.push(0)}
    const x=bands[i]
    bands[i]+=width
    return [x,i*90,width]
  })
  // Trim the vertical gutters of short captions, retaining the 37px font.
  const rows=[],captionHeight=51
  const widths=legacy.map(label=>Math.min(256,Math.max(96,[...label].reduce((n,c)=>n+(c.charCodeAt(0)<128?23:38),18))))
  const slots=[],overhang=[],footer=[]
  // Reserve the unused ends of the tall blade and airport poster strips.
  const bladeEdge=2048+11*160,adEdge=posters.length*480
  const spare=Array(11).fill(bladeEdge),bottom=Array(2).fill(adEdge)
  // Largest first to fit the short state captions between existing panels.
  for(const i of [...widths.keys()].sort((a,b)=>widths[b]-widths[a])){
    const width=widths[i]
    // Fill unused right edges in the 90px bands before allocating new rows.
    const band=bands.findIndex(n=>n+width<=w)
    if(band>=0){
      const x=bands[band]
      bands[band]+=width
      slots[i]=[x,band*90,width];continue
    }
    const side=spare.findIndex(x=>x+width<=w)
    if(side>=0){
      overhang.push([i,spare[side],side*54,width]);spare[side]+=width;continue
    }
    const foot=bottom.findIndex(x=>x+width<=w)
    if(foot>=0){
      footer.push([i,bottom[foot],foot*54,width]);bottom[foot]+=width;continue
    }
    let line=rows.findIndex(n=>n+width<=w)
    if(line<0){line=rows.length;rows.push(0)}
    const offset=rows[line]
    rows[line]+=width
    slots[i]=[offset,bands.length*90+line*captionHeight,width]
  }
  const row=captionHeight*rows.length+90*bands.length
  // Full-height panels retain their original cells. Smaller storefronts
  // have short copy and occupy a separate strip on the same texture.
  const shopY=row+640+320+240
  const adsY=shopY+52*Math.ceil(extra.length/21),h=adsY+120,signs=new Map()
  for(const [i,x,y,width] of overhang)slots[i]=[x,row+y,width]
  for(const [i,x,y,width] of footer)slots[i]=[x,adsY+y,width]
  canvas.width=w;canvas.height=h
  c.textAlign='center';c.textBaseline='middle'
  signs.ink=new Map()
  // Each panorama ends with an independently proportioned portrait strip.
  // The same artwork fits the long marquee and the much shorter van panels.
  signs.strips=new Map()
  function strip(label,x,y,w,h,width){
    signs.strips.set(label,(width-3)/(w-6))
    portrait(c,x+w-width+3,y+4,width-6,h-4)
  }
  function slot(label,x,y,a,b,color){
    signs.set(label,[(x+3)/w,1-(y+b-3)/h,(a-6)/w,(b-6)/h])
    c.fillStyle=color;c.fillRect(x,y,a,b)
  }
  function ink(label,x,y,size,limit,color='#fff5e1'){
    c.fillStyle=color;c.font='900 '+size+'px "Microsoft JhengHei","Noto Sans TC",sans-serif'
    c.fillText(label,x,y,limit)
  }
  // Render the same artwork at either atlas resolution or close range.
  function typePanel(label,x,y,w,h,bg,paint){
    signs.ink.set(label,{key:label,w,h,inset:3,paint:ctx=>{
      ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
      paint(ctx,0,0)
    }})
    slot(label,x,y,w,h,bg)
    paint(c,x,y)
  }
  function caption(ctx,label,x,y,size,limit,color){
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='900 '+size+'px "Microsoft JhengHei","Noto Sans TC",sans-serif'
    ctx.fillText(label,x,y,limit)
  }
  for(const [i,label] of legacy.entries()){
    if(!(i%12))yield
    const [x,y,width]=slots[i]
    typePanel(label,x,y,width,captionHeight,['#106863','#ab333c','#254764','#794571'][i%4],(c,x,y)=>{
      caption(c,label,x+width/2,y+captionHeight/2,37,width-18,i%2?'#fff0bb':'#dafffd')
      c.fillRect(x+6,y+captionHeight-5,width-12,1)
    })
  }
  for(const [i,label] of labels.entries()){
    if(!(i%12))yield
    const [x,y,width]=wide[i]
    if(label==='大洋流服務站'){
      slot(label,x,y,width,90,'#1f5b4f')
      ink(label,x+(width-77)/2,y+45,65,width-96)
      strip(label,x,y,width,90,77)
      continue
    }
    const warm=/臺大|臺灣大學|椰林|傅鐘|圖書|校史|文學|西門|餐廳/.test(label)
    const green=/郵局|校園|舟山|醉月/.test(label)
    typePanel(label,x,y,width,90,warm?'#612e2b':green?'#11594b':'#0c2e40',(c,x,y)=>{
      c.fillStyle=warm?'#ffbf73':green?'#bce990':'#61ddeb'
      c.fillRect(x+10,y+8,8,74);c.fillRect(x+width-18,y+8,8,74)
      c.fillRect(x+34,y+82,width-68,2)
      caption(c,label,x+width/2,y+45,66,Math.min(450,width-46),warm?'#ffe6bc':'#edffff')
    })
  }
  const green='#1f5b4f',cream='#fff5e1',black='#161a1e',orange='#e86f2c'
  const grad=c.createLinearGradient?.(0,row,0,row+380)??orange
  grad.addColorStop?.(0,'#f28c38');grad.addColorStop?.(1,orange)
  const y=row
  slot(prints[0],0,y,1024,224,grad)
  ink('順',114,y+117,185,183,'#ffffff')
  ink('你的市長 奶伯洋',522,y+84,96,593)
  c.fillStyle=green;c.fillRect(217,y+147,610,60)
  ink('台北順起來 · FUTURE SOON',522,y+178,43,578)
  strip(prints[0],0,y,1024,224,190)
  slot(prints[1],1024,y,1024,224,green)
  if(c.beginPath){
    for(let k=0;k<3;k++){
      c.beginPath();c.moveTo(1024,y+224)
      for(let i=0;i<=200;i++)c.lineTo(1024+i*5.12,y+145+k*27+16*Math.sin(i*.085+k*.53))
      c.lineTo(2048,y+224);c.closePath();c.fillStyle=[cream,orange,green][k];c.fill()
    }
    for(const s of [-1,1]){
      c.beginPath();c.moveTo(1122+s*4,y+19);c.lineTo(1122+s*4,y+117)
      c.lineTo(1122+s*76,y+117);c.closePath();c.fillStyle=s>0?cream:orange;c.fill()
    }
  }
  ink('台北大洋流',1418,y+74,98,387)
  ink('FUTURE SOON',1737,y+80,45,219)
  strip(prints[1],1024,y,1024,224,190)
  slot(prints[2],0,y+224,1536,122,orange)
  ink(prints[2],716,y+286,86,1392)
  strip(prints[2],0,y+224,1536,122,103)
  typePanel(prints[3],1536,y+224,256,416,green,(ctx,x,v)=>{
    ctx.fillStyle=orange;ctx.fillRect(x,v,256,252)
    caption(ctx,'SOON   順',x+128,v+36,50,226,cream)
    portrait(ctx,x+21,v+69,214,183)
    caption(ctx,'台北順起來',x+128,v+278,40,222,cream)
    caption(ctx,'你的市長',x+128,v+324,32,204,cream)
    caption(ctx,'奶伯洋',x+128,v+376,60,223,cream)
  })
  typePanel(prints[7],1792,y+224,256,416,cream,(ctx,x,v)=>{
    ctx.fillStyle=green;ctx.fillRect(x+8,v+8,240,400)
    ctx.fillStyle=orange;ctx.fillRect(x+8,v+8,240,280)
    caption(ctx,'FUTURE SOON',x+128,v+36,26,208,cream)
    portrait(ctx,x+25,v+58,206,230)
    caption(ctx,'你的市長',x+128,v+316,30,188,cream)
    caption(ctx,'奶伯洋',x+128,v+372,57,204,cream)
  })
  for(const i of [4,5,6]){
    const x=(i-4)*512
    slot(prints[i],x,y+346,512,125,i===6?green:orange)
    ink(prints[i],x+202,y+409,76,377)
    strip(prints[i],x,y+346,512,125,108)
  }
  // Three courses of running bond in the unused space below the banners.
  // Weather the low brickwork and put a soft soot line below the eaves.
  for(const [k,key] of brickPanels.entries()){
    const x=k*512,v=y+472
    slot(key,x,v,512,168,'#ac8f78')
    for(let r=0;r<21;r++)for(let j=0;j<33;j++){
      const u=16*j-(r%2)*8,seed=(r*63+j*103+k*47)%97
      if(u>=512)continue
      const a=Math.max(0,u),w=Math.min(512,u+15)-a
      c.fillStyle=['#873d2c','#a04f39','#713126','#b26247','#9b4432','#9f543b'][seed%6]
      c.fillRect(x+a,v+8*r,w,7.35)
      c.fillStyle='#44151960';c.fillRect(x+a,v+8*r,w,1.2)
      c.fillStyle='#fac3924a';c.fillRect(x+a,v+8*r+6,w,1)
      if(seed%3===0)c.fillRect(x+a+(seed%4),v+8*r+3,2,1)
    }
    for(let j=0;j<32;j++){
      const h=(k===1?4:19)+(j*13+7)%12
      c.fillStyle='#24171840';c.fillRect(x+16*j,k===0?v+168-h:v,16,h)
    }
  }
  const paper=['#122343','#5c172d','#442516','#10382d','#34294c','#8e3020','#185074','#5b2956']
  const inks=['#83f9ff','#ff96d4','#ffc46a','#85ffd5','#eed7ff','#ffdfb5','#d2edff','#ffdcf2']
  for(const [i,label] of verticalLabels.entries()){
    if(!(i%12))yield
    const text=Array.from(verticalText(label)),flag=label.startsWith('縱｜'),large=i<8||flag
    const x=large?2048+(flag?8+i-(verticalLabels.length-3):i)*160:(i-8)*96
    const top=large?row:row+640,a=large?160:96,b=large?640:320
    const colour=flag?cream:inks[i%8]
    typePanel(label,x,top,a,b,flag?(i%2?green:orange):paper[i%8],(c,x,top)=>{
      c.fillStyle=colour
      for(const dx of [6,a-9])c.fillRect(x+dx,top+8,3,b-16)
      for(const dy of [12,b-18])c.fillRect(x+14,top+dy,a-28,5)
      const height=(b-46-(flag?181:0))/text.length
      if(flag)portrait(c,x+24,top+b-199,112,176)
      for(const [j,glyph] of text.entries())caption(c,glyph,x+a/2,top+23+height*(j+.5),Math.min(a-19,height*.94),a-19,colour)
      // The cloth carries an orange/green selvage and light creases along
      // the tensioning rods. Keep the printed copy visible from either side.
      if(flag)for(let j=0;j<15;j++){
        c.fillStyle=j%3?'#ffffff10':'#00000010'
        c.fillRect(x+12+9*j,top+18,6,b-36)
      }
    })
  }
  // Fill the remainder of the portrait blade strip with a compressor
  // fan, wire guard and a ribbed metal roller door.
  const fanY=row+640
  slot(fixturePanels[0],3840,fanY,256,160,'#bcbab1')
  for(let n=-64;n<=64;n++){
    const half=Math.sqrt(64**2-n*n)
    c.fillStyle='#283239';c.fillRect(3920-half,fanY+80+n,half*2,1)
  }
  for(let n=1;n<=56;n++)for(let arm=0;arm<4;arm++){
    const phase=arm*Math.PI/2+n*.008
    c.fillStyle='#54646a';c.fillRect(3914+n*Math.cos(phase),fanY+74+n*Math.sin(phase),12,12)
  }
  for(let n=-58;n<=58;n+=6){
    const half=Math.sqrt(62**2-n*n)
    c.fillStyle='#96a2a2';c.fillRect(3920-half,fanY+80+n,half*2,1.5)
  }
  c.fillStyle='#667277';c.fillRect(3911,fanY+71,18,18)
  c.fillStyle='#414948';c.fillRect(4012,fanY+26,62,19)
  ink('A I R',4043,fanY+36,13,51)
  for(let n=0;n<9;n++)c.fillRect(4012,fanY+76+n*6,62,2)
  slot(fixturePanels[1],3840,fanY+160,256,160,'#798488')
  for(let n=0;n<20;n++){
    c.fillStyle='#3f494e';c.fillRect(3840,fanY+160+n*8,256,2)
    c.fillStyle='#b9c2be';c.fillRect(3840,fanY+162+n*8,256,1)
  }
  for(let n=0;n<30;n++){
    c.fillStyle=n%3?'#6c452f3f':'#1c292f45'
    c.fillRect(3846+n*8,fanY+294+(n*13)%20,2,6)
  }
  for(const [i,label] of extra.entries()){
    if(!(i%12))yield
    const x=i%21*194,v=shopY+Math.floor(i/21)*52,n=(i*5+3)%8
    typePanel(label,x,v,194,52,paper[n],(c,x,v)=>{
      c.fillStyle=inks[n]
      for(const k of [7,182])c.fillRect(x+k,v+7,4,38)
      caption(c,label.replace(/^橫｜/,''),x+97,v+26,33,165,inks[n])
    })
  }
  // Original poster prints: a skyline at dusk, train, moonlit sea,
  // mountains, and orbital flight. Draw once, then reuse on cinema walls.
  for(const [i,title] of movies.entries()){
    const x=i*204,v=row+960
    const theme=/車|換乘/.test(title)?1:/海|浪|島/.test(title)?2:/山|北風|地平|公路/.test(title)?3:/銀河|月球|飛行|流星/.test(title)?4:0
    const bg=['#181d36','#321c34','#112b3e','#15342e','#11172d'][theme],sun=inks[(i*3+1)%8]
    slot(title,x,v,204,240,bg)
    const rect=(u,y,w,h,dye)=>{c.fillStyle=dye;c.fillRect(x+u,v+y,w,h)}
    const disc=(u,y,r,dye)=>{
      for(let j=-r;j<=r;j+=2){
        const half=Math.sqrt(r*r-j*j)
        rect(u-half,y+j,half*2,2,dye)
      }
    }
    for(let n=0;n<24;n++)rect(12+(n*47+i*9)%176,26+(n*17+i*2)%99,1.6,1.6,cream)
    disc(61+i*17%83,81,31+i%12,sun)
    if(theme<2){
      for(let j=0;j<13;j++){
        const y=74+(j*31+i*11)%61,u=9+j*14
        rect(u,y,14,167-y,'#101525')
        for(let k=0;k<4;k++)rect(u+3,y+6*k+4,2+((j+k)%2)*4,2,sun)
      }
      if(theme===1){
        rect(21,125,157,23,cream);rect(16,146,169,5,orange)
        for(let j=0;j<11;j++)rect(25+j*14,129,10,11,bg)
      }
    }else if(theme===2){
      rect(8,112,188,54,'#17637d')
      for(let j=0;j<23;j++)rect(27+(j*67)%116,114+j*2.1,5+(j%9)*3,1,sun)
      rect(53,122,39,6,bg);rect(66,98,3,25,bg)
      for(let j=0;j<15;j++)rect(69,100+j,1+j,1,cream)
    }else if(theme===3){
      for(let j=0;j<3;j++)for(let u=0;u<94;u++){
        const high=80+21*j+28*Math.sin(.05*u+1.7*j+i*.3)
        rect(8+2*u,high,2,167-high,['#667455','#325351','#071e2b'][j])
      }
    }else{
      for(let j=0;j<92;j++)rect(8+2*j,143-j*.84,2,3,cream)
      disc(146,85,11,'#eee9d5');disc(150,83,5,bg)
      rect(137,95,17,25,cream);rect(141,101,8,6,orange)
    }
    ink('NIGHTLINE   /   FILM  '+(i+1),x+102,v+16,11,166,cream)
    ink(title,x+102,v+192,30,178,sun)
    ink('本週放映   •   NOW SHOWING',x+102,v+220,11,178,cream)
  }
  for(const [i,[label,,color]] of posters.entries()){
    const key='TSA/'+label
    slot(key,480*i,adsY,480,120,color)
    const paint=ctx=>{
      ctx.fillStyle=color
      ctx.fillRect(0,0,640,160)
      paintPoster(ctx,i,0,0)
    }
    signs.ink.set(key,{key,w:640,h:160,inset:4,paint})
    if(c.scale&&c.translate){
      c.save();c.translate(480*i,adsY);c.scale(.75,.75)
      paint(c);c.restore()
    }
  }
  const texture=new CanvasTexture(canvas)
  texture.colorSpace=SRGBColorSpace;texture.anisotropy=8
  return {texture,signs}
}
