// Original travel posters. The artwork is painted into one shared atlas row,
// and the same painters supply high-resolution views at street level.
export const posters=[
  ['台北夜線','TAIPEI   /   CITY LIGHTS','#122642','#ff9461','#8bf4e1'],
  ['北投溫泉','BEITOU   /   HOT SPRINGS','#143a3c','#f8c982','#80d3b2'],
  ['松山航空','SONGSHAN   /   FLY TAIPEI','#173359','#55cceb','#f6e4a3'],
  ['星光樂園','NIGHT PARK   /   AFTER DARK','#411f49','#f680a1','#ffd674'],
  ['西海假期','WEST COAST   /   ISLAND TIME','#093951','#ffc65d','#64dada'],
  ['山巔觀星','OBSERVATORY   /   NIGHT SKY','#1c2248','#a99afe','#97ddee']
]
export function paintPoster(c,i,x,y){
  const [title,tag,bg,sun,accent]=posters[i]
  const rect=(a,b,w,h,color)=>{c.fillStyle=color;c.fillRect(x+a,y+b,w,h)}
  function disc(a,b,r,color){
    if(!c.arc)return
    c.fillStyle=color;c.beginPath();c.arc(x+a,y+b,r,0,2*Math.PI);c.fill()
  }
  function poly(color,...pts){
    if(!c.beginPath)return
    c.fillStyle=color;c.beginPath();c.moveTo(x+pts[0],y+pts[1])
    for(let j=2;j<pts.length;j+=2)c.lineTo(x+pts[j],y+pts[j+1])
    c.closePath();c.fill()
  }
  rect(14,14,7,132,sun)
  rect(43,112,302,2,accent)
  c.textAlign='left';c.textBaseline='middle';c.fillStyle='#fff9ea'
  c.font='900 68px "Microsoft JhengHei","Noto Sans TC",sans-serif'
  c.fillText(title,x+40,y+68,305)
  c.fillStyle=accent;c.font='bold 17px sans-serif'
  c.fillText(tag,x+45,y+132,310)
  disc(520,79,64,sun)
  if(i===0){
    for(let j=0;j<14;j++){
      const h=18+(j*37)%51
      rect(375+j*18,150-h,17,h,accent)
      rect(377+j*18,155-h,13,h-5,bg)
    }
    rect(507,18,4,126,bg)
    for(let j=0;j<8;j++)poly(bg,491,36+j*13,528,36+j*13,523,48+j*13,496,48+j*13)
  }else if(i===2){
    for(let j=0;j<3;j++)poly(accent,370,107+j*15,460,91+j*4,370,112+j*15)
    poly('#ffffff',426,87,453,86,504,66,447,31,467,26,544,51,601,33,620,37,610,45,551,69,514,136,497,141,511,84,450,103,411,67,425,64)
  }else if(i===3){
    disc(520,79,58,bg)
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6,u=520+60*Math.cos(a),v=79+60*Math.sin(a)
      poly(accent,519,77,u,v,522,81)
      disc(u,v,7,accent)
    }
    poly('#fff7e6',477,151,520,68,563,151,554,151,520,85,486,151)
  }else{
    if(i===5){
      disc(541,66,55,bg)
      for(let j=0;j<31;j++)disc(378+j*57%240,13+j*43%95,1+j%2,accent)
    }
    poly(accent,364,136,444,68,505,111,563,77,631,122,631,150,364,150)
    poly(bg,364,142,440,98,507,132,567,99,633,133,633,154,364,154)
    if(i===1||i===4){
      for(let j=0;j<4;j++)rect(396+j%2*38,122+j*8,180-j*18,4,accent)
      if(i===1)for(let j=0;j<3;j++){
        const a=486+27*j
        poly('#fff5df',a,106,a+8,83,a-3,63,a+8,40,a+3,62,a+16,84)
      }
      else poly('#fff5df',514,115,552,44,552,115)
    }
  }
}
