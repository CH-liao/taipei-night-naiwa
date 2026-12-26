import * as T from 'three'

// One row of rooms per quad. Frames, lintels, blinds, shop stock and the
// shadows just under each ledge stay in the same mip chain at street scale.
export function frontages(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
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
  function course(brick) {
    const dx=brick?38:19, dy=brick?16:19
    rect(brick?'#2d1a22':'#292d42',0,0,W,H)
    for(let y=0;y<H;y+=dy)for(let x=brick&&y%(dy*2)?-dx/2:0;x<W;x+=dx) {
      rect(brick?'#925044':'#595976',x,y,dx-1.3,dy-1.5)
      rect(random()<.45?'#ffe5bc10':'#100f2526',x,y,dx-1,dy-1)
    }
    rect(gradient(0,H,'#090b1cdc','#201b2d16','#1e143050'),0,0,W,H)
  }
  function pane(x,y,w,h,mode) {
    const warm=mode===0,closed=mode===2
    rect('#100f21',x-5,y-5,w+10,h+10)
    rect(gradient(y,h,...(warm?['#ffeacb','#ecac6d','#775047']:
      closed?['#30445f','#19263c','#100f24']:['#c8e2ff','#758fb5','#333858'])),x,y,w,h)
    const light=warm?'#fff2d5':'#c3ecff'
    if(!closed) {
      rect(light,x+w*.23,y+8,w*.51,5)
      const blind=h*(.1+random()*.56)
      for(let py=y;py<y+blind;py+=6)rect('#30234074',x,py,w,4)
      rect('#271f3c7a',x,y,w*.18,h)
      for(let j=0;j<5;j++){
        const height=h*(.08+random()*.3)
        rect('#32213797',x+j*w*.2,y+h-height,w*.18,height)
      }
    }
    rect(gradient(y,h,'#030619c9','#070e2100','#1012243d'),x,y,w,h)
    rect('#b0def224',x+3,y,w*.17,h)
    rect('#171e32',x+w*.48,y,w*.035,h)
    rect('#27253d',x,y+Math.floor(h*.29),w,3)
    rect('#fff0db57',x-3,y+h+4,w+6,2)
  }
  function upper(tile) {
    const old=tile>=2
    course(old)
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
      const y=old?125:47,h=old?80:135
      if(!old)rect('#9691a6',x-10,y-10,182,h+20)
      pane(x,y,162,h,random()<.34?0:random()<.42?1:2)
      if(!old){
        rect('#131022',x-18,y+h+11,198,12)
        rect('#736f86',x-18,y+h+9,198,5)
        const edge=x+208
        for(let k=0;k<3;k++)rect(k===1?'#a893925e':'#100e227d',edge+k*4,0,4,H)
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
      const x=w*i,y=h*j,lit=random()<(far?.35:.54)
      if(far){
        const color=lit?['#e6b688','#a1d6e4','#ded7bd','#5681a8'][Math.floor(random()*4)]:
          (random()<.55?'#263b5a':'#1d2a47')
        rect(color,x+6,y+5,w-12,h*.65)
        rect('#1b224dad',x+6,y+h*.44,w-12,h*.29)
        rect('#6fb1d044',x,y+h-3,w,2.5)
      }else{
        const g=lit?(tile%2?['#7693b1','#c0ebf9','#556685','#162943']:['#73697a','#f4d0a3','#726179','#273458']):
          ['#344c77','#2d577a','#1b2440','#122246']
        rect(gradient(0,H,...g),x+3,0,w-7,H)
        rect('#222343',x+6,0,3,H)
        if(lit){
          rect('#f9fff5',x+14,55,w-33,5)
          rect('#ebfcfcbd',x+42,69,w-66,3)
          rect('#2925398c',x+24,78,7,88)
        }
        for(let k=0;k<6;k++){
          const h=11+random()*65
          rect('#10183296',x+3+k*19,194-h,18,h)
        }
        for(const y of [28,198])rect('#1b2b44',x,y,w,5)
        rect('#8ededc36',x+4,0,w*.16,H)
        rect('#9defff60',x,0,2,H)
        rect('#142036ac',x,204,w,52)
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
      rect(color,l,top,span*.77,b)
      rect('#fff4d68c',l,top+3,span*.59,2)
      rect('#fff4cfbf',l+1,top+b*.35,span*.69,b*.31)
      rect('#160c235e',l+span*.55,top,span*.22,b)
      if(!dim)rect('#fbebce',l+span*.14,top-4,span*.48,5)
    }
    rect('#121628',x,y+h-4,w,4)
    rect('#e0c0aa',x,y+h-6,w,3)
  }
  function frontage(tile) {
    const old=tile===9,modern=tile===10
    const warm=old?'#fa9654':modern?'#8abffb':'#ffc481'
    rect(old?'#4a2630':'#111e32',0,0,W,H)
    for(let i=0;i<5;i++){
      const x=18+200*i
      rect(gradient(0,239,'#191a34',warm,modern?'#315084':'#986158','#1f1d34'),x,13,188,225)
      rect('#3d2b3a',x,24,188,14)
      rect('#fff9cd',x+25,37,135,6)
      if(old){
        for(let j=0;j<7;j++){
          rect('#673529',x+j*27,64,22,67)
          writing(['茶','春','焙','烏','龍'][i],x+j*27+10,103,14,'#f9c77c',19)
        }
        for(let j=0;j<4;j++){
          rect('#3e1d20',x,131+j*23,188,22)
          for(let k=0;k<5;k++){
            rect('#813d2e',x+2+k*37,133+j*23,34,18)
            rect('#c49856',x+14+k*37,140+j*23,11,5)
          }
        }
      }else if(modern&&i%2){
        rect('#123750',x+12,60,164,133)
        for(let j=0;j<9;j++)rect(j%2?'#537299':'#6c8d9b',x+13+18*j,62,9,129)
        rect('#1d2d49',x+36,86,116,63)
        writing('TAIPEI',x+94,127,27,'#a8fff6',110)
      }else if(modern){
        rect('#13264159',x+25,70,118,156)
        rect('#e6e3ddbf',x+47,137,65,76)
        rect('#a9fafa',x+42,134,75,4)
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
          for(let k=0;k<3;k++)rect('#744037',px+9,69+k*18,10,12)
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
      for(const [offset,color] of [[0,'#192542ab'],[.28,'#8bd8ff56'],[.35,'#29345459'],[.7,'#687dad44'],[1,'#0a172dad']])shine.addColorStop(offset,color)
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
    rect(gradient(0,H,'#0e1629',arms?'#472837':'#164650','#132238'),0,0,W,H)
    const accent=arms?'#fac17b':'#62f8e4'
    labels.forEach((label,i)=>{
      const x=128+256*i
      rect('#0a1422',x-122,14,244,224)
      writing('0'+(i+1),x,79,42,accent,180)
      writing(label,x,158,52,'#faf0db',206)
      rect(accent,x-83,198,166,6)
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
  }
  const positions=[],uvs=[],colors=[]
  const corners=[[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]]
  function variation(seed){
    const n=Math.sin(seed)*43758.5453
    return n-Math.floor(n)
  }
  function panel(tile,x,y,z,w,h,yaw=0,taper=0,shift=0) {
    const u=Math.sin(yaw),v=Math.cos(yaw)
    // Select and light bays independently while keeping the brick courses,
    // window spacing and floor heights aligned. No mirrored text.
    const count=tile<4?3:tile<6?8:tile<8?5:1
    const front=x*51.41+z*7.58
    const tone=variation(front)
    const tower=tile>=4&&tile<8
    const facade=tile<4?.69+.31*tone:1
    for(let j=0;j<count;j++) {
      const seed=front+y*33.1+j*46.97
      const col=tower?Math.floor(variation(seed)*count):j
      const source=count>1?tile-tile%2+Number(variation(seed+21.73)>.47):tile
      const intensity=tower?.17+.83*variation(seed+35.53):facade
      for(const [a,b] of corners){
        const px=((j+a)/count-.5)*(w+(1-2*b)*taper),pz=(.5-b)*shift
        positions.push(x+px*v+pz*u,y+(.5-b)*h,z-px*u+pz*v)
        uvs.push((source%2*W+3+(W-6)*(col+a)/count)/2048,1-(Math.floor(source/2)*H+3+(H-6)*b)/2048)
        const ao=b&&y<4?.64:1
        colors.push(intensity*ao*(.84+.16*tone),intensity*ao,intensity*ao*(1-.16*tone))
      }
    }
  }
  function finish(scene,anisotropy) {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=anisotropy
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map,vertexColors:true}))
    mesh.name='street-frontages'
    scene.add(mesh)
  }
  return {panel,finish}
}
