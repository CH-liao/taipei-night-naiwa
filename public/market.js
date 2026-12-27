// Layout, art and simulation use the same stall centre. The last street
// sits on a narrower parcel, with its aisle at -392 instead of -384.
export function vendorKit(x,z){
  const aisle=x< -440?Math.round(x/128)*128:-392,front=x<aisle?1:-1
  const n=Math.round(z/8),series=Math.round((aisle+896)/32)
  const seed=Math.abs(503+series*23+n*(front===1?5:3)+(front===1?7:24))
  return {front,seed,type:seed%4,roof:Math.floor(seed/4)%4,menu:seed%8,
    depth:5.53+.16*(seed%5),height:2.74+.064*(seed%6)}
}

export const menus=['酥炸杏鮑菇','紅麵線','炙燒魚串','鮮奶茶','鹽酥雞','蚵仔麵線','甜不辣','青梅冰飲']
export const prices=[55,55,65,45,65,60,70,50]
export const orders=['現炸香菇','外帶取餐','現點現烤','半糖　少冰','現炸雞塊','加辣　加蒜','綜合串','無糖　微冰']
  .map((text,i)=>text+'　'+prices[i])

export function stallPlan(x,z){
  const kit=vendorKit(x,z),{front}=kit
  return {...kit,id:'nStall'+x+'_'+z,x,z,
    counter:{x:x+front*1.55,z,w:.9,d:5,h:.76},
    rack:{x:x-front*2.05,z,w:.52,d:3.96,h:2.57},
    owner:{x:x+front*.46,z,y:0,yaw:front*Math.PI/2},
    customer:{x:x+front*2.85,z,y:0}}
}
