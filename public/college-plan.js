// Relative layout from NTU C_01 / C_02 (building codes as keys).
// +X follows Royal Palm Blvd. +Z points towards Zhoushan Road.
// Retain playable cross streets and supply access on the compressed grid.
export const colleges=[
  // code, name, x, z, width, frontage (+/- Z), architectural family
  ['M3','校史館',-30,486,37,1,'brick'],
  ['M5','文學院',30,486,49,1,'brick'],
  ['M7','土木工程館',74,486,26,1,'brick'],
  ['M9','圖書資訊學系',119,486,22,1,'brick'],
  ['M11','第一學生活動中心',158,484,31,1,'concrete'],
  ['N13','博雅教學館',30,450,41,-1,'glass'],
  ['N11','普通教學館',30,468,38,1,'concrete'],
  ['N53','工學院綜合大樓',219,454,35,1,'glass'],
  ['N52','機械系館',144,454,34,1,'concrete'],
  ['M21','一號館',-52,543,26,-1,'brick'],
  ['M41','二號館',-11,534,24,-1,'brick'],
  ['M42','三號館',-11,551,24,1,'brick'],
  ['M50','行政大樓',30,548,40,-1,'brick'],
  ['M54','四號館',80,534,14,-1,'brick'],
  ['M55','五號館',80,551,14,1,'brick'],
  ['M61','森林館',129,543,31,-1,'brick'],
  ['M65','保健中心',163,543,23,-1,'concrete'],
  ['M1','人文館',-67,487,20,1,'stone'],
  ['M2','農業陳列館',-65,456,24,1,'stone'],
  ['N5','綜合體育館',-48,312,44,1,'arena'],
  ['M8','化學工程館',74,458,27,1,'concrete'],
  ['N42','物理新館',126,365,28,1,'glass'],
  ['N43','天文數學館',163,365,31,1,'glass'],
  ['N71','漁業科學館',163,402,29,1,'concrete'],
  ['N75','計算機及資訊網路中心',220,365,26,1,'glass'],
  ['N23','化學館',126,402,30,-1,'concrete'],
  ['N57','心理系南館',220,410,29,1,'stone'],
  ['N73','外語教學暨資源中心',220,388,28,-1,'stone'],
  ['N74','語文大樓',259,388,26,-1,'stone'],
  ['E11','社會科學院大樓',432,363,46,-1,'glass'],
  ['E6','博理館',432,456,46,-1,'concrete'],
  ['E5','資訊工程德田館',336,373,48,-1,'glass'],
  ['E3','電機二館',336,467,44,-1,'stone']
].map(([code,name,x,z,w,side,style])=>{
  const d=['N11','N13','M41','M42','M54','M55'].includes(code)?9:14
  const u=code==='M1'?-61:code==='M50'?40:x
  const setback=['M41','M54'].includes(code)?3:code==='N11'?3.6:3.8
  return {code,name,x,z,w,d,side,style,door:{name,x:u,z:z+side*(d/2+setback)}}
})
export const squares=[
  ['大學廣場',-50,516],['小椰林道',96,462],['陳文成事件紀念廣場',137,496],
  ['鹿鳴廣場',82,580],['傅園',-80,545],['瑠公圳水源池',205,590]
].map(([name,x,z])=>({name,x,z}))
