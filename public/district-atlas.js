import * as T from 'three'
import {names} from './architecture.js'

// Four 512 × 256 bays per row. Mipmaps preserve the shape of complete rooms,
// blinds and mullions as the camera moves from pavement to aircraft height.
export const atlasHeight=3328
// UVs are shared by the static mesh builder and all sectors. The subdivision
// avoids a separate material or an extra draw for individual address signs.
export function cellRect(tile){
  if(tile>=200){
    const n=tile-200
    return [1536+n%16*32,512+Math.floor(n/16)*32,32,32]
  }
  if(tile>=100){
    const n=tile-100
    return [n%8*256,Math.floor(n/8)*32,256,32]
  }
  if(tile>=47)return [(tile-47)%4*512,256+Math.floor((tile-47)/4)*256,512,256]
  const sub=tile>=32&&tile<38,small=sub&&tile>=34,bulbs=tile===46
  const id=bulbs?5:tile>=38?tile-38:8+(small?31:sub?30:tile)
  return [id%4*512+(small?tile%2*256:0),768+Math.floor(id/4)*256+(sub&&(small?tile>=36:tile===33)?128:0),
    small?256:512,bulbs?16:sub?128:256]
}
const faces=['#9c836c','#ad8c7e','#c9ccbf','#bc9671','#884c45','#b88855','#556677','#71949a']
const stripe=['#224e4d','#733f33','#247977','#504135','#892d37','#c76927','#29465a','#345461']
export function districtAtlas(){
  const canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=atlasHeight
  const c=canvas.getContext('2d')
  let seed=171
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  c.textAlign='center';c.textBaseline='middle'
  for(const [i,name] of names.entries()){
    const [x,y,w,h]=cellRect(100+i)
    c.fillStyle=['#32433e','#42372e','#173d58','#702035','#335160','#843620','#235169','#2e444c'][i>>3]
    c.fillRect(x,y,w,h)
    c.fillStyle=i%2?'#f9dda7':'#eefbff'
    c.font='bold 22px "Microsoft JhengHei", sans-serif'
    c.fillText(name,x+128,y+16,193)
    for(const a of [8,235])c.fillRect(x+a,y+14,13,3)
  }
  for(let n=0;n<128;n++){
    const [x,y]=cellRect(200+n)
    c.fillStyle='#145448';c.fillRect(x,y,32,32)
    c.fillStyle='#f8f8e2';c.font='bold 15px sans-serif';c.fillText(String(12+n),x+16,y+16,26)
    c.fillRect(x+4,y+25,24,1)
  }
  for(let i=0;i<47;i++){
    const X=i%4*512,Y=i>=40?256+Math.floor((i-40)/4)*256:768+(Math.floor(i/4)+2)%10*256,k=i%8
    function rect(color,x,y,w,h){
      c.fillStyle=color;c.fillRect(X+x,Y+y,w,h)
    }
    function grad(y,h,a,b,d){
      const g=c.createLinearGradient?.(0,Y+y,0,Y+y+h)
      if(!g)return b
      g.addColorStop(0,a);g.addColorStop(.42,b);g.addColorStop(1,d)
      return g
    }
    function label(s,x,y,size,color,w){
      c.fillStyle=color;c.font='bold '+size+'px "Microsoft JhengHei", sans-serif'
      c.textAlign='center';c.textBaseline='middle'
      c.fillText(s,X+x,Y+y,w)
    }
    function window(x,y,w,h,warm=false){
      rect('#161c23',x-4,y-5,w+8,h+9)
      rect(grad(y,h,...(warm?['#695246','#ffdfa6','#4f382d']:['#37485e','#74909e','#17262f'])),x,y,w,h)
      rect(warm?'#fff6d5':'#aac9d5',x+w*.23,y+9,w*.52,3)
      for(let n=0;n<5;n++){
        const a=random()*h*.35
        rect('#1323328e',x+n*w*.2,y+h-a,w*.2,a)
      }
      rect('#a6e6ff26',x+4,y,w*.17,h)
      rect('#19232e',x+w*.48,y,4,h)
      rect('#b3bebd',x+w*.48,y,1,h)
      rect('#19232e',x,y+h*.25,w,3)
    }
    const base=faces[k],metal='#24333a',steel='#839496',white='#fff1d4'
    rect(base,0,0,512,256)
    if(i>=40&&i<=43){
      // Ribbon glazing, paired slots, deep ceramic fins, setback loggias.
      const n=[3,8,5,4][i-40],pitch=512/n
      const width=pitch-[12,23,26,36][i-40]
      rect(['#2d4b60','#b6b6a7','#846456','#594238'][i-40],0,0,512,256)
      for(let r=0;r<2;r++){
        const y=128*r
        for(let j=0;j<n;j++){
          const a=(j+.5)*pitch-width/2,h=i===40?63:i===41?99:80
          window(a,y+101-h,width,h,random()<(i===40?.17:.28))
          for(let k=0;k<random()*8;k++)rect('#26313a92',a,y+101-h+6*k,width,3)
          if(i===42)for(let k=0;k<3;k++)rect('#bf9667',a-13+k*4,y,2,128)
          if(i===43){
            rect('#c7b592',a-13,y+103,width+26,5)
            for(let k=-6;k<width+10;k+=6)rect('#212527',a+k,y+71,2,34)
            rect('#d6d5b6',a-8,y+70,width+16,3)
          }
        }
        rect('#172732',0,y+120,512,8)
      }
    }else if(i===44){
      rect('#343f44',0,0,512,256)
      for(let j=0;j<8;j++){
        const x=5+63*j
        rect('#9ca8a5',x,8,59,239)
        for(let k=0;k<33;k++)rect('#424e54',x+3,14+k*7,53,5)
      }
    }else if(i===45){
      // Photovoltaic cassette, bus bars and mounting rails.
      rect('#b3b8b5',0,0,512,256)
      for(let a=0;a<6;a++)for(let b=0;b<2;b++){
        const x=5+84*a,y=5+126*b
        rect('#1a3143',x,y,81,121)
        for(let j=0;j<5;j++)for(let k=0;k<8;k++)
          rect(k%3===0?'#456988':'#324f6e',x+2+j*16,y+2+k*15,14,13)
        for(let j=1;j<5;j++)rect('#8fabc5',x+16*j,y,1,121)
      }
    }else if(i===46){
      rect('#6a7172',0,0,512,256)
      for(let j=0;j<5;j++){
        const x=7+j*101
        rect('#2f3f49',x,5,93,249)
        window(x+6,22,81,86,j===2)
        for(let k=0;k<14;k++)rect('#869795',x+6,122+k*9,81,6)
      }
      rect('#ddb55d',3,109,506,5)
    }else if(i===32||i===33){
      // Garden apartments. One shared entrance, living rooms and planted sills.
      const lobby=i===32
      rect('#d5cbbb',0,0,512,256)
      for(let j=0;j<256;j+=21)rect('#a49a89',0,j,512,1)
      for(const x of lobby?[11,355]:[11,182,353]){
        window(x,40,144,148,true)
        for(let j=0;j<8;j++){
          rect(j%2?'#faf2db92':'#c9c6b086',x+j*5,43,4,142)
          rect(j%2?'#e1dfcc92':'#aba99494',x+140-j*5,43,4,142)
        }
        rect('#564d40',x-4,191,153,7)
        for(let j=0;j<27;j++)rect(j%2?'#597046':'#355537',x+2+j*5,194-random()*24,9,25)
        rect('#835038',x+5,198,133,19)
        rect('#ac8065',x,197,145,6)
      }
      if(lobby){
        rect('#473933',174,10,164,246)
        rect('#8c5937',197,64,118,171)
        for(let j=0;j<11;j++)rect('#60402c',201+j*11,65,2,170)
        rect('#d0b265',247,114,5,57);rect('#d0b265',260,114,5,57)
        rect('#f7dfb6',182,50,148,3)
        rect('#263945',320,109,15,33);rect('#73bbaf',323,114,9,8)
        for(let j=0;j<3;j++)rect('#bdb09c',182-j*5,236+j*7,148+j*10,5)
      }
    }else if(i===34||i===35){
      // Hot-spring lodge. Cypress lattice, paper lamps and indigo curtains.
      rect('#523828',0,0,512,256)
      for(let j=0;j<512;j+=11)rect(j%22?'#795135':'#855d40',j,0,9,256)
      if(i===34){
        for(const x of [20,351]){
          window(x,60,139,136,true)
          for(let j=0;j<10;j++)rect('#492c20',x+5+j*14,59,5,139)
          for(let j=0;j<3;j++)rect('#4d3021',x,86+j*44,139,5)
          rect('#bc4c29',x+50,122,33,73)
          for(let j=0;j<7;j++)rect('#f39b55',x+50,124+10*j,33,3)
          label('湯',x+66,159,21,white,30)
        }
        rect('#181d22',177,45,158,211)
        for(let j=0;j<3;j++)rect('#214f62',181+j*51,54,48,94-j%2*8)
        label('湯',255,101,34,'#f4ecdb',53)
        rect('#33261f',123,4,266,44)
        rect('#735541',176,232,160,24);rect('#caac79',174,234,164,4)
      }else for(let level=0;level<2;level++){
        const y=level*128
        rect('#30251e',0,y,512,12)
        for(let j=0;j<3;j++){
          const x=17+j*167
          window(x,y+21,140,91,j!==level)
          for(let k=0;k<6;k++)rect('#402a21',x+6+k*25,y+21,4,95)
          for(const dy of [43,73,96])rect('#412e27',x,y+dy,140,4)
        }
        rect('#9a522f',0,y+82,512,6)
        for(let j=5;j<510;j+=14)rect('#572c22',j,y+87,4,34)
        rect('#281d1a',0,y+120,512,8)
      }
    }else if(i===36){
      rect('#4a5a66',0,0,512,256)
      for(let j=0;j<8;j++){
        const x=6+j*63
        window(x,10,57,236,j===3||j===4)
        rect('#bfd6d9',x-4,0,3,252)
        rect('#c9dfdb94',x,191,57,6)
      }
      rect('#182e42',0,37,512,61)
      rect('#f1c169',22,49,9,32);rect('#efdbab',35,58,9,23)
      rect('#1b3542',187,106,139,34);label('辦公大廳',257,123,18,white,123)
      for(let j=0;j<5;j++)rect('#a0a99d',42,141+j*12,101,8)
      rect('#1a3039',377,158,59,73);label('1F',406,176,17,'#ffe2a1',44)
      for(let j=0;j<4;j++)rect(steel,386,196+j*7,41,3)
    }else if(i===37){
      rect('#371b2a',0,0,512,256)
      rect('#912d46',0,8,512,48)
      for(const y of [6,56])for(let j=0;j<35;j++)rect('#ffe2a5',14+j*14,y,6,5)
      window(196,84,120,160,true)
      for(const x of [11,333]){
        const a=x<50
        rect(grad(75,161,...(a?['#70223f','#eda949','#361629']:['#0d2540','#4394ac','#111429'])),x,75,169,161)
        for(let j=0;j<12;j++){
          const d=16+random()*54
          rect('#141728',x+j*14,236-d,14,d)
          for(let n=0;n<d/10-1;n++)rect('#ffc882',x+j*14+5,228-n*10,4,3)
        }
        label(a?'暮光':'夜航',x+84,119,37,white,140)
        label('本 日 上 映',x+84,151,14,white,95)
      }
      label('售 票 處',256,77,16,white,112)
    }else if(i===38){
      rect('#4b6772',0,0,512,256)
      for(let j=0;j<8;j++)window(8+j*63,14,54,227,j===3)
      rect('#1d3b49',1,119,512,54);label('松 山 航 務',254,145,32,white,300)
      rect('#e4b437',1,174,511,6)
    }else if(i===39){
      rect('#563c31',0,0,512,256)
      for(let j=0;j<4;j++){
        window(13+j*125,27,110,192,j!==1)
        for(let n=0;n<4;n++)rect('#553927',16+j*125+n*34,25,5,197)
        rect('#4a3327',13+j*125,126,110,6)
      }
      rect('#af865b',0,226,512,14)
    }else if(i<8){
      // Upper floors, two storeys to a bay. Different silhouettes at lit windows.
      for(let j=0;j<2;j++){
        const y=j*128
        rect('#1b130f30',0,y,512,4)
        for(let u=0;u<512;u+=32)rect('#fff3dc27',u,y,1,128)
        const count=[5,4,3,4,5,3,6,4][k],pitch=512/count
        const glass=k>5,width=pitch-(glass?11:k===3?37:k===1?28:21)
        const height=[74,81,58,72,67,83,103,76][k]
        for(let r=0;r<count;r++){
          const x=r*pitch+(pitch-width)/2
          const lit=random()<(glass?.29:.44)
          const top=y+(glass?(108-height):(97-height)),blinds=random()
          if(k===2||k===7)rect(k===7?'#253848':'#7a9997',x-11,top-7,width+22,height+17)
          if(k===4)rect('#c9965b',x-9,top-12,width+18,6)
          window(x,top,width,height,lit)
          for(let j=0;j<blinds*9;j++)rect('#20282990',x,top+j*6,width,3)
          if(!glass){
            rect('#49413d',x-5,y+104,width+10,4)
            rect('#e1d5bf',x-4,y+101,width+8,3)
            if(k===3||k===1){
              for(let n=0;n<width;n+=8)rect('#222524',x+n,y+72,2,28)
              rect('#443d37',x-4,y+70,width+8,4)
            }
            if(k===5)for(let n=0;n<9;n++)rect(n%2?'#eee0bc':'#b35234',x+n*width/9,top,width/9,17)
            if(random()<.38){
              rect('#635649',x+14,y+105,38,21);rect('#ddd7c8',x+13,y+102,38,21)
              for(let j=0;j<5;j++)rect('#636359',x+16,y+104+j*4,27,2)
            }
          }else if(k===6)rect('#b7d1cf',x+width+3,y,5,122)
          else for(const dy of [8,15,22])rect('#34525c',x-7,y+dy,width+14,3)
        }
        rect('#151719ad',0,y+120,512,6)
        rect('#feead655',0,y+126,512,2)
      }
    }else if(i<16){
      rect(metal,5,53,502,200)
      for(const x of [17,328]){
        window(x,70,166,153,k!==6)
        if(k===4){
          for(let j=0;j<2;j++){
            rect(j?'#8e452b':'#303951',x+6+78*j,85,73,124)
            label(j?'風':'雨',x+43+78*j,141,39,white,66)
            label('夜 線 電 影',x+43+78*j,184,11,white,67)
          }
        }else if([0,5,7].includes(k)){
          for(let shelf=0;shelf<3;shelf++){
            for(let b=0;b<14;b++){
              const h=8+random()*18
              rect(['#742f2e','#eda953','#2c5148','#f2d9aa','#ac5637'][Math.floor(random()*5)],x+3+b*11,144+shelf*34-h,9,h)
            }
            rect('#43332b',x+2,144+shelf*34,162,6)
          }
        }
        rect('#b9d4da44',x,70,32,153)
        rect(metal,x+80,70,5,153)
      }
      window(199,76,114,165,k>=4)
      for(const x of [246,263])rect('#fac885',x,150,4,25)
      rect('#88a6a5',194,229,124,5);rect('#d8d8cb',190,241,132,4)
      rect(stripe[k],6,5,500,47)
      rect('#ffedc9',10,47,492,2)
    }else if(i<20){
      // Corrugated industrial wall, loading shutter, dock seals, louvers and safety paint.
      rect(['#768785','#a7997d','#7c8e9b','#8e6659'][i-16],0,0,512,256)
      for(let j=0;j<512;j+=12)rect('#13283453',j,0,4,256)
      for(let r=0;r<6;r++)window(16+r*82,19,72,38,r===2||r===4)
      if(i===19){
        rect(metal,28,76,273,162)
        for(let b=0;b<15;b++)rect(steel,34,81+10*b,261,6)
        for(const x of [47,148,265]){
          rect('#4a555b',x,56,16,199);rect('#fab84a',x+4,56,8,199)
          for(const y of [67,148,211])rect('#222729',x-2,y,20,6)
        }
        rect('#eeeadc',332,113,121,89)
        label('動 力 機 房',392,138,17,metal,115)
        label('高 壓 注 意',392,171,18,'#bd3227',115)
        continue
      }
      rect(metal,29,85,266,166)
      for(let r=0;r<17;r++){
        rect('#839596',44,99+r*8,235,6)
        rect('#b7b9aa',44,99+r*8,235,1)
      }
      rect('#182329',48,137,227,22)
      for(let r=0;r<4;r++)rect('#96a4a2',54+r*56,141,46,13)
      for(const x of [30,281])for(let j=0;j<6;j++)rect('#f6b53c',x,137+j*19,13,9)
      rect('#ecc05a',43,73,235,22)
      label('卸 貨 區   BAY 0'+(k+1),159,84,15,metal,207)
      rect('#224344',321,120,69,119);window(331,132,49,34)
      rect(white,371,179,10,4)
      rect(metal,411,106,76,103)
      for(let j=0;j<14;j++)rect(steel,414,110+j*7,70,4)
      rect('#be5129',394,78,108,21)
      label('當 心 車 輛',448,89,13,white,100)
    }else if(i<24){
      rect(['#6d4233','#456565','#435977','#a49f8a'][k-4],0,0,512,256)
      for(let j=0;j<22;j++){
        const x=j*23+4
        rect('#121a245e',x,6,6,244);rect('#fff2dc47',x+6,6,3,244)
      }
      for(const x of [8,246,496])rect('#1f2429',x,4,9,248)
      for(const x of [39,214,284,461]){
        rect('#30383b',x-4,10,12,236);rect('#b1bbb5',x,10,5,236)
        for(const y of [29,98,165,224])rect('#687274',x-5,y,16,7)
      }
      label('NLTU    45G1',371,51,18,white,143)
      label('台 北 港 航 運',130,89,23,white,135)
      rect('#e9bc40',350,168,66,35);label('高櫃',383,185,17,metal,57)
    }else if(i<28){
      rect('#485965',0,0,512,256)
      for(let q=0;q<6;q++){
        window(9+q*84,12,76,206,(q+i)%4===0)
        rect('#deeadf',4+q*84,0,5,256)
        rect('#b9baba',8+q*84,103,74,4)
      }
      rect('#14374a',8,30,493,39)
      label(['松山空港  SONGSHAN','出境  DEPARTURES','到站  ARRIVALS','行李提領  BAGGAGE'][k],250,50,23,white,438)
      rect('#f3bb4f',8,67,491,3)
      for(const x of [234,272])rect(white,x,166,4,21)
    }else if(i===30){
      // The last two bays share UV subregions for the hangar. Translucent
      // clerestories over pressed steel. No loading doors on the upper tier.
      rect('#748085',0,0,512,256)
      for(let j=0;j<512;j+=10){
        rect('#536268',j,0,4,256);rect('#b4c2c2',j+4,0,2,256)
      }
      rect('#26373e',5,13,502,97)
      for(let j=0;j<8;j++){
        const x=9+j*62
        rect(grad(17,88,'#829fb1','#c7dbe1','#536d7a'),x,17,57,88)
        rect('#253a46',x,64,57,5)
        for(let k=0;k<3;k++)rect('#f2fafa40',x+7+k*10,17,4,47)
      }
      for(const y of [121,148,222])rect(metal,0,y,512,6)
      rect('#aeb4af',0,228,512,28)
      for(const x of [12,262])for(let n=0;n<8;n++)rect('#434c4b',x,160+n*7,225,4)
    }else if(i===31){
      for(let j=0;j<4;j++){
        const x=j%2*256,y=Math.floor(j/2)*128
        rect(j<2?'#647781':'#7d8d91',x,y,256,128)
        for(let r=0;r<256;r+=8)rect('#1429354a',x+r,y,3,128)
        if(j===0){
          rect('#254455',x+33,y+21,69,103);window(x+43,y+33,48,37)
          rect('#f2c260',x+87,y+85,9,3)
          rect('#4f926c',x+37,y+4,61,14);label('EXIT',x+68,y+11,10,white,48)
          rect(white,x+126,y+35,90,32);label('維 修 專 用',x+171,y+51,13,metal,84)
        }else if(j===1){
          rect('#273841',x+6,y+29,244,93)
          for(let n=0;n<4;n++)window(x+13+n*59,y+38,50,74,n===1)
          rect(white,x+69,y+6,118,20);label('飛 機 修 護 站',x+128,y+16,14,metal,108)
        }else if(j===2){
          rect('#23343b',x+9,y+17,238,99)
          for(let n=0;n<24;n++){
            const a=x+n*9+23,d=19+random()*29
            rect('#bbc1bd',a,y+25,3,d);rect('#7f9094',a-2,y+23,7,6)
          }
          rect('#d1b589',x+5,y+75,246,7)
          for(let n=0;n<4;n++)for(let k=0;k<4;k++){
            rect(n%2?'#b04632':'#305671',x+n*59+11,y+k*10+82,56,9)
            rect('#95a4a4',x+n*59+26,y+k*10+83,26,2)
          }
        }else{
          rect('#455961',x+6,y+7,244,117)
          for(let n=0;n<5;n++){
            const a=x+10+n*48
            rect('#87999c',a,y+15,43,103)
            for(let k=0;k<3;k++)rect('#2a3437',a+8,y+21+k*5,26,3)
            rect('#24373b',a+31,y+66,5,13)
            label('0'+(n+1),a+22,y+49,11,metal,30)
          }
        }
      }
    }else{
      rect('#424b50',0,0,512,256)
      for(let q=0;q<6;q++)rect('#a2a4a3',q*97,0,2,256)
      for(let j=0;j<300;j++)rect('#11182220',random()*494,random()*252,random()*16,3)
      const text=['09','27'][i-28]
      label(text,256,131,193,'#eae9dc',380)
    }
    rect(grad(0,256,'#040e1980','#1d364304','#0a132542'),0,0,512,256)
    for(let j=0;j<62;j++)rect('#2d271e1c',random()*508,0,1+random()*3,random()**3*156)
  }
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}

// World-space stone aggregate. A low-frequency stain and two grain sizes
// stay in one filtered sampler on the existing road and terrain draw.
export function pavingGrain(){
  const n=256,rgba=new Uint8Array(n*n*4)
  let seed=71
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const wave=Float32Array.from({length:n},(_,i)=>Math.sin(i*Math.PI*2/n))
  for(let i=0;i<n*n;i++){
    const x=i%256,z=i>>8
    const v=201+29*rnd()+13*wave[(x+z*3)&255]*wave[(x*2-z)&255]+8*wave[(x*5+z*7)&255]-(rnd()>.975?52:0)
    rgba[i*4]=rgba[4*i+1]=rgba[4*i+2]=v
    rgba[i*4+3]=255
  }
  const texture=new T.DataTexture(rgba,n,n)
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter
  texture.magFilter=T.LinearFilter;texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.needsUpdate=true
  return texture
}
