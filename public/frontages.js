import * as T from 'three'

// One row of rooms per quad. Frames, lintels, blinds, shop stock and the
// shadows just under each ledge stay in the same mip chain at street scale.
export function* frontages(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d',{willReadFrequently:true})
  const W = 1024, H = 256
  function rect(color,x,y,w,h) {
    c.fillStyle = color
    c.fillRect(x,y,w,h)
  }
  function gradient(y,h,...colors) {
    const g = c.createLinearGradient(0,y,0,y+h)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function writing(s,x,y,size,color,width) {
    c.textAlign = 'center'
    c.font = 'bold '+size+'px "Microsoft JhengHei", "Noto Sans TC", sans-serif'
    c.fillStyle = color
    c.fillText(s,x,y,width)
  }
  function course(brick,skin=0) {
    const dx=brick?36:skin?32:15, dy=brick?15:skin?10:15
    rect(brick?'#422b24':'#33383b',0,0,W,H)
    for(let y=0;y<H;y+=dy)for(let x=brick&&y%(dy*2)?-dx/2:0;x<W;x+=dx) {
      rect(brick?(skin?'#86402c':'#974e37'):skin?'#7d7469':'#747775',x,y,dx-1,dy-1)
      const n=random()
      rect(n<.24?'#ffe5bc16':n>.79?'#150e1645':'#100f251c',x,y,dx-1,dy-1)
      if(n>.85)rect('#d5c5aa33',x,y,dx-2,1)
    }
    for(let j=0;j<181;j++){
      const x=random()*W
      rect(j%3?'#1e1b1824':'#ebe0c816',x,0,random()*11,random()**2*H)
      rect('#1a191827',x,H-2-random()**2*64,random()*4,71)
    }
    rect(gradient(0,H,'#0b1014cd','#16171818','#1d161547'),0,0,W,H)
  }
  function pane(x,y,w,h,mode) {
    const warm=mode===0,closed=mode===2
    rect('#0e1013',x-5,y-5,w+10,h+10)
    rect(gradient(y,h,...(warm?['#ffeacb','#ecac6d','#775047']:
      closed?['#263343','#15212b','#0c131b']:['#dcf3ff','#8298a0','#383f4b'])),x,y,w,h)
    const light=warm?'#fff2d5':'#c3ecff'
    if(!closed) {
      rect(light,x+w*.23,y+8,w*.51,5)
      const blind=h*(.1+random()*.56)
      for(let py=y;py<y+blind;py+=6)rect('#302b2674',x,py,w,4)
      for(let k=0;k<4;k++){
        rect('#211e218f',x+k*6,y,3,h)
        rect('#ecdfc085',x+w-6*k-5,y,3,h)
      }
      for(let j=0;j<5;j++){
        const height=h*(.08+random()*.3)
        rect('#2d2423b7',x+j*w*.2,y+h-height,w*.18,height)
      }
    }
    rect(gradient(y,h,'#030619c9','#070e2100','#1012243d'),x,y,w,h)
    rect('#b0def224',x+3,y,w*.17,h)
    rect('#171e22',x+w*.48,y,w*.035,h)
    rect('#27252d',x,y+Math.floor(h*.29),w,3)
    rect('#fff0db57',x-3,y+h+4,w+6,2)
  }
  function upper(tile) {
    const old=tile>=2
    course(old,tile%2)
    for(let j=0;j<3;j++) {
      const x=111+j*321
      if(old){
        for(const [r,color] of [[106,'#27141e'],[101,'#efbd83'],[88,'#5d2829'],[82,'#b36e4b']]){
          c.beginPath()
          c.arc(x+81,119,r,Math.PI,Math.PI*2)
          c.lineTo(x+81+r,228)
          c.lineTo(x+81-r,228)
          c.closePath()
          c.fillStyle=color
          c.fill()
        }
        c.beginPath()
        c.arc(x+81,118,73,Math.PI,Math.PI*2)
        c.fillStyle='#42292d'
        c.fill()
        for(let k=-3;k<=3;k++){
          c.beginPath()
          c.moveTo(x+81,118)
          c.lineTo(x+81+Math.sin(k*.4)*74,118-Math.cos(k*.4)*74)
          c.lineWidth=4;c.strokeStyle='#c48861';c.stroke()
        }
        rect('#ffdc99',x+72,12,18,31)
        rect('#dc976a',x-21,110,204,10)
      }
      const y=old?125:tile?59:40,h=old?80:tile?120:153
      if(!old)rect('#85837d',x-10,y-10,182,h+20)
      pane(x,y,162,h,random()<.27?0:random()<.36?1:2)
      if(!old){
        rect(gradient(y+h+11,31,'#0b1014ce','#110f1b00'),x-18,y+h+11,198,31)
        rect('#93928e',x-18,y+h+9,198,5)
        const edge=x+208
        for(let k=0;k<3;k++)rect(k===1?'#a893925e':'#10121b7d',edge+k*4,0,4,H)
        if(tile||j===1){
          rect('#212121',x-14,y-14,190,7)
          for(let k=0;k<13;k++){
            const u=x-4+14*k
            rect('#111816c9',u,y-7,2.8,h+16);rect('#ccc1aa8a',u,y-7,1.2,h+16)
          }
          for(const dy of [17,h*.62,h-11]){
            rect('#222423',x-6,y+dy,174,3)
            rect('#858b84',x-6,y+dy,174,1)
          }
          if(j===1){
            rect('#3b3731',x+68,y+h-19,79,18)
            for(let k=0;k<72;k++){
              c.fillStyle=k%3?'#31432c':'#566047'
              c.beginPath()
              c.ellipse(x+65+random()*79,y+h-22-random()*37,2.5,6,random()*3,0,2*Math.PI)
              c.fill()
            }
          }
        }
        if(tile){
          rect(gradient(35,25,'#0e1114ee','#15192212'),x-20,35,202,25)
          for(let k=0;k<24;k++)rect(k%2?'#4f655f':'#3f5451',x-20+k*8.4,20,8.4,17)
          rect('#89857a',x-20,34,202,3)
        }
      }else{
        rect('#ca8961',x-24,210,210,8)
        for(let j=0;j<9;j++)rect('#291425',x+20*j,161,4,44)
        rect('#331523',x,161,162,5)
      }
    }
    rect(gradient(0,48,'#040919c9','#00000000'),0,0,W,48)
  }
  function offices(tile) {
    const far=tile>=6,rows=far?6:1,cols=far?15:8
    const w=W/cols,h=H/rows
    rect('#111a2d',0,0,W,H)
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++) {
      const x=w*i,y=h*j,lit=random()<(far?.31:.48)
      if(far){
        const color=lit?['#e6be92','#a9cccf','#ded7bd','#b6aba2'][Math.floor(random()*4)]:
          (random()<.55?'#293842':'#1b2934')
        const gap=tile===6?5:13
        rect(color,x+gap,y+5,w-gap*2,h*.65)
        rect('#112430ad',x+gap,y+h*.44,w-gap*2,h*.29)
        if(tile===6)rect('#a8afac50',x,y+h-3,w,2.5)
        else rect('#151b20',x+w/2,y+5,4,h*.65)
      }else{
        const g=lit?(tile%2?['#485765','#c0d8d7','#627379','#16292e']:['#7c7267','#e3ccaf','#776f65','#2c3539']):
          ['#2c3a46','#273d48','#18272e','#111b25']
        rect(gradient(0,H,...g),x+3,0,w-7,H)
        rect('#222343',x+6,0,3,H)
        if(lit){
          rect('#f9fff5',x+14,55,w-33,5)
          rect('#ebfcfcbd',x+42,69,w-66,3)
          rect('#292725d0',x+24,78,7,88)
          if(i%3)for(let k=0;k<12;k++)rect('#2d34347a',x+4,42+k*6,w-9,3)
          if(!(i%3)){
            rect('#18232b98',x+12,108,48,33)
            rect('#15202abf',x+13,149,99,6)
          }
        }
        for(let k=0;k<6;k++){
          const h=11+random()*65
          rect('#10183296',x+3+k*19,194-h,18,h)
        }
        for(const y of [28,198])rect('#1b252d',x,y,w,5)
        rect('#a2b4b330',x+4,0,w*.16,H)
        rect('#c1d6d25c',x,0,2,H)
        rect('#131d21c0',x,204,w,52)
        if(tile===5)for(let k=0;k<6;k++)rect('#57626a92',x+3,212+k*6,w-7,2.7)
      }
    }
  }
  function stock(x,y,w,h,count,dim) {
    const hues=['#cc6551','#beae63','#349991','#6c7098','#b0486d','#bda27b','#4983b1']
    const span=w/count
    let color
    for(let i=0;i<count;i++){
      if(i%3===0)color=hues[Math.floor(random()*hues.length)]
      const l=span*.12+x+i*span,b=h*(.65+random()*.22),top=y+h-b-4
      if(!dim&&i%19===7)continue
      const can=i%8<3,neck=can?0:b*.21
      rect(color,l,top+neck,span*.77,b-neck)
      if(neck)rect(color,l+span*.15,top,span*.43,neck+2)
      if(can)rect('#c4c4af',l,top,span*.77,3)
      rect('#fff4d68c',l,top+3,span*.59,2)
      rect('#fff4cfbf',l+1,top+b*.35,span*.69,b*.31)
      rect('#160c235e',l+span*.55,top,span*.22,b)
      if(!dim&&!can)rect('#fbebce',l+span*.14,top-4,span*.48,5)
      if(!dim&&i%4===0){rect('#ffdf97',l,y+h-7,span*1.52,7);rect('#604322',l+3,y+h-5,span*.89,2)}
    }
    rect('#121628',x,y+h-4,w,4)
    rect('#e0c0aa',x,y+h-6,w,3)
  }
  function frontage(tile) {
    const old=tile===9,modern=tile===10
    const warm=old?'#d99155':modern?'#d5d4c7':'#efcb8b'
    rect(old?'#41251e':'#111b22',0,0,W,H)
    for(let i=0;i<5;i++){
      const x=18+200*i
      rect(gradient(0,239,'#141922',warm,modern?'#525c62':'#866147','#1f2124'),x,13,188,225)
      rect('#3d2b3a',x,24,188,14)
      rect('#fff9cd',x+25,37,135,6)
      if(old){
        for(let j=0;j<7;j++){
          rect('#673529',x+j*27,64,22,67)
          const label=['茶葉','香茗','烏龍','春茶','紅茶','焙茶','茶行'][j]
          for(let k=0;k<2;k++)writing(label[k],x+j*27+10,91+15*k,14,'#f9c77c',19)
        }
        for(let j=0;j<4;j++){
          rect('#3e1d20',x,131+j*23,188,22)
          for(let k=0;k<5;k++){
            rect('#813d2e',x+2+k*37,133+j*23,34,18)
            rect('#c49856',x+14+k*37,140+j*23,11,5)
          }
        }
      }else if(modern&&i%2){
        rect('#2d363c',x+12,60,164,133)
        for(let j=0;j<9;j++)rect(j%2?'#717670':'#5f5d56',x+13+18*j,62,9,129)
        rect('#1d2d49',x+36,86,116,63)
        writing('TAIPEI',x+94,127,27,'#f7ebd2',110)
      }else if(modern){
        rect('#13264159',x+25,70,118,156)
        rect('#e6e3ddbf',x+47,137,65,76)
        rect('#ded7c9',x+42,134,75,4)
        rect('#273952',x+62,111,34,23)
        rect('#14233c',x+76,70,4,42)
      }else if(i===2){
        rect('#382335',x+10,61,166,171)
        rect('#a0564b',x+16,69,154,106)
        for(const dx of [42,97,147]){
          rect('#1b2230',x+dx,49,2,41)
          rect('#ffdfaa',x+dx-19,85,39,17)
          rect('#ffab71',x+dx-10,103,21,4)
        }
        rect('#f4d392',x+17,156,153,6)
        for(const dx of [74,109])rect('#e1c6b1',x+dx,107,4,34)
      }else if(i%2===1){
        rect('#602f32',x+13,57,165,131)
        for(let j=0;j<5;j++){
          const px=x+19+j*31
          rect('#ecce9e',px,61,27,77)
          const text=['牛肉麵','榨菜麵','肉燥飯','餛飩湯','燙青菜'][j]
          for(let k=0;k<3;k++)writing(text[k],px+14,81+k*20,17,'#722f21',21)
        }
        rect('#261427',x+12,151,165,66)
        rect('#edaa72',x+12,151,165,6)
        for(const px of [20,71,126]){
          rect('#432a2b',x+px,180,37,42)
          rect('#d2754d',x+px-3,175,43,8)
        }
      }else{
        for(let j=0;j<4;j++)stock(x+5,72+j*36,178,35,10,true)
      }
      const shine=c.createLinearGradient(x,100,x+188,160)
      for(const [offset,color] of [[0,'#151f24a1'],[.28,'#b5d5d32b'],[.35,'#2b3e494d'],[.7,'#7b838928'],[1,'#0f191fac']])shine.addColorStop(offset,color)
      rect(shine,x,13,188,225)
      rect('#121731',x+92,13,6,225)
      rect('#9399ac',x-3,13,3,225)
      rect('#fcefd4ad',x,188,188,3)
      rect('#171927',x,43,188,7)
    }
    rect(gradient(0,87,'#06091cdb','#070b1800'),0,0,W,87)
    rect(gradient(201,55,'#130e2400','#0f1029cc'),0,201,W,55)
  }
  function utility() {
    course(false)
    for(const x of [50,747]) {
      rect('#17182c',x,47,214,115)
      for(let j=0;j<12;j++)rect('#656078',x+6,55+j*9,202,4)
      for(const dx of [236,252]){
        rect('#131427',x+dx,0,15,H)
        rect('#76697e',x+dx+1,0,4,H)
      }
    }
    rect('#242739',0,216,W,40)
    for(let i=0;i<30;i++)rect('#15192c55',random()*W,182+random()*62,random()*21,4)
  }
  function display(tile) {
    const shop=tile===12
    rect(gradient(0,H,'#16243a',shop?'#628498':'#4e535f','#212b41'),0,0,W,H)
    if(shop){
      for(let j=0;j<3;j++)stock(0,8+79*j,W,76,38,false)
      for(let i=0;i<5;i++){
        rect('#131d2f',i*205,0,9,H)
        rect('#98eaff72',i*205+9,0,5,H)
      }
    }else{
      for(let y=6;y<H;y+=12)for(let x=5;x<W;x+=12)rect('#20212f',x,y,4,4)
      for(let x=0;x<W;x+=342){
        rect('#201d27',x,0,8,H)
        rect('#d7b16b',x+8,12,27,6)
      }
    }
  }
  function menu(arms) {
    const labels=arms?['防護裝備','訓練用具','槍械補給','彈藥專區']:['冷泡茶','冰咖啡','鮪魚飯糰','冬瓜茶']
    rect(gradient(0,H,'#141c24',arms?'#443a28':'#27332c','#12191e'),0,0,W,H)
    const accent=arms?'#c5985e':'#235344'
    labels.forEach((label,i)=>{
      const x=128+256*i
      const ink=arms?'#f2e2c8':accent
      rect(gradient(14,226,...(arms?['#222829','#373630','#171f21']:['#cfc5a8','#f8efd4','#cfc6b3'])),x-122,14,244,224)
      rect(arms?'#373c38':accent,x-122,16,244,38)
      writing((arms?'NIGHT SUPPLY   ':'WA!   DAILY   ')+'0'+(i+1),x,43,18,'#fff6df',204)
      if(arms){
        for(let j=0;j<8;j++){
          rect('#5d5e54',x-84,72+j*9,168,1)
          rect('#5d5e54',x-84+j*24,72,1,66)
        }
        writing('0'+(i+1),x,125,57,ink,172)
      }else if(i===2){
        c.beginPath();c.moveTo(x,73);c.lineTo(x+44,145);c.lineTo(x-44,145);c.closePath()
        c.fillStyle='#fffcf2';c.fill()
        rect('#242e2d',x-16,106,32,39)
      }else{
        rect(['#5e7137','#795135','','#a06c38'][i],x-24,82,48,59)
        rect('#fff9e9',x-29,76,58,8)
        rect('#f5e4bc',x-24,100,48,25)
        writing('WA!',x,119,19,accent,38)
      }
      writing(label,x,206,44,ink,206)
    })
  }
  for(let i=0;i<16;i++){
    c.save()
    c.translate(i%2*W,Math.floor(i/2)*H)
    c.beginPath();c.rect(0,0,W,H);c.clip()
    if(i<4)upper(i)
    else if(i<8)offices(i)
    else if(i<11)frontage(i)
    else if(i===11)utility()
    else if(i<14)display(i)
    else menu(i===15)
    c.restore()
    yield
  }
  const street=[[],[],[]],towerBuffers=[[],[],[]]
  const corners=[[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]]
  function variation(seed){
    const n=Math.sin(seed)*43758.5453
    return n-Math.floor(n)
  }
  function panel(tile,x,y,z,w,h,yaw=0,taper=0,shift=0,buffers=street) {
    const [positions,uvs,colors]=buffers
    const u=Math.sin(yaw),v=Math.cos(yaw)
    // Select and light bays independently while keeping the brick courses,
    // window spacing and floor heights aligned. No mirrored text.
    const count=tile<4?3:tile<6?8:tile<8?5:tile<11?5:1
    const front=x*51.41+z*7.58
    const tone=variation(front)
    const tower=tile>=4&&tile<8
    const facade=tile<4?.49+.39*tone:1
    const metal=variation(front*12.63)
    const shade=variation(front+y*33.1)
    const rowLight=tile<6?.38+shade*.73:.68+shade*.38
    for(let j=0;j<count;j++) {
      const seed=front+y*33.1+j*46.97
      const col=tower?Math.floor(variation(seed)*count):tile<4?
        (j+Math.floor(variation(front+y)*3))%3:tile>=8&&tile<11&&j!==2?
        [0,1,3,4][Math.floor(variation(seed)*4)]:j
      const source=tile<8?tile-tile%2+Number(tile<4?
        .57*metal+.43*variation(seed+9.1)>.51:variation(seed+21.73)>.48):tile
      const intensity=tower?(.24+.77*variation(seed+35.53))*rowLight:
        tile<4?facade*(.41+.65*variation(seed+8.58)):tile<11?.49+.71*variation(seed):1
      for(const [a,b] of corners){
        const px=((j+a)/count-.5)*(w+(1-2*b)*taper),pz=(.5-b)*shift
        positions.push(x+px*v+pz*u,y+(.5-b)*h,z-px*u+pz*v)
        uvs.push((source%2*W+3+(W-6)*(col+a)/count)/2048,1-(Math.floor(source/2)*H+3+(H-6)*b)/2048)
        const ao=b&&y<4?.58:tile<4&&!b?.75+.19*variation(seed+4):1
        const warmth=tower?(metal-.41)*.48:(tone-.38)*.25
        colors.push(intensity*ao*(1+warmth),intensity*ao,intensity*ao*(1-warmth))
      }
    }
  }
  function finish(scene,anisotropy,weather) {
    const [positions,uvs,colors]=street
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=anisotropy
    const mesh=new T.Mesh(geometry,weather(new T.MeshBasicMaterial({map,vertexColors:true}),'windows'))
    mesh.name='street-frontages'
    scene.add(mesh)
    const shell=new T.BufferGeometry()
    for(const [i,key] of ['position','uv','color'].entries())
      shell.setAttribute(key,new T.Float32BufferAttribute(towerBuffers[i],i===1?2:3))
    const glass=new T.Mesh(shell,mesh.material)
    glass.name='101-windows'
    scene.add(glass)
    return glass
  }
  const landmark=(tile,x,y,z,w,h,yaw,taper,shift)=>panel(tile,x,y,z,w,h,yaw,taper,shift,towerBuffers)
  return {panel,landmark,finish}
}
