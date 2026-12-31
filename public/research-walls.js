import * as T from 'three'
import {areas,labRows} from './eclipse.js'
import {labs,bayX} from './abyss.js'

// Built as floor atlases. Each instrument has a local 200 × 140 plot.
// Physical wall positions follow the room names, not the order of rendering.
const notes={
 '接待大廳':['訪客核驗','回收件須經東側安檢','id'],
 '自動飛船工廠':['七號產線','核心入位後再閉合外殼','saucer'],
 '反重力組裝':['磁軸校正','兩側線圈須保持同軸','magnet'],
 '維修機庫':['拆解順序','先斷開引擎供能臍帶','wrench'],
 '航太餐廳':['輪班交接','主管餐盤已歸還','meal'],
 '主管辦公室':['監控缺失  00:07','主管刷卡紀錄 → 東側檔案室','cctv'],
 '全息試飛':['封閉式靶場','五種模式共用安全邊界','target'],
 '光學實驗室':['折射試驗','三束出射光偏離原軸','prism'],
 '雷達指揮':['盲區校準','北門掃描曾偏轉七秒','radar'],
 '全景觀測':['試浮高度','試件離開支架後保持懸浮','float'],
 '試飛監控':['飛行紀錄','折返段失去遙測訊號','flight'],
 '衛星陣列':['天線追蹤','接收器已鎖定海上訊號','dish'],
 '武器庫':['彈體剖面','裝甲補給移至北側','ammo'],
 '雷射試場':['安全間隙','低姿通過交錯光柵','laser'],
 '裝甲測試':['撞擊截面','第二層擋下殘餘破片','plate'],
 '機甲裝配':['關節載重','先固定肩甲與腿部支架','mech'],
 '生物培養':['樣本序列','失壓後請改走側門','cells'],
 '重力反轉':['向量切換','反向時按 C 回到地面','gravity'],
 '反物質核心':['雙路供能','切換備援可中止實驗','coil'],
 '失敗實驗':['隔離紀錄','殘留足跡通往側廊','claw'],
 '時間扭曲':['雙鐘偏移','對照組遺失七秒','clock'],
 '空間折疊':['折疊迴路','啟動後前往試驗門 A','fold'],
 '雙向蟲洞':['光束回傳','由 B 門瞄準東側接收器','portals'],
 '深淵傳送':['跨站訊號','目的地 ABYSS-07 · 海底站','link'],
 '文明收藏':['斷碑拓印','環形刻痕與核心吻合','tablet'],
 '最高機密控制室':['雙重保險','讀卡或解除南北兩道鎖','locks'],
 '虛空供能':['解纜時序','向南繞過供能柱再進機庫','power'],
 '實驗機庫':['撤離剖面','升空井、水平通道或空間門','shaft'],
 '指揮中心':['海床回波','北窗外存在未知聲源','echo'],
 '全景海底隧道':['耐壓測試','雙層外殼分擔水壓','tube'],
 '宿舍 · 餐廳':['夜班缺勤','聲納席尚未完成交接','roster'],
 '海底列車':['壓力快線','指揮中心 ⇄ 逃生艙','train'],
 '逃生艙':['緊急上浮','發射後在海面離艙','pod'],
 '深海水族館':['洄游觀測','巨影出現前魚群分散','fish'],
 '異星培養室':['胚胎分裂','第三次分裂後失去螢光','embryo'],
 '反重力實驗室':['拋物線對照','低重力延長滯空時間','arc'],
 '故障分艙':['破窗應變','關閉左右兩閥加速排水','valves'],
 '封鎖區':['封艙令','事故時沿維修側廊撤離','seal'],
 '水下武器測試':['靶船航線','瞄準移動方向前方試射','torpedo'],
 '秘密武器庫':['補給盤點','救護裝備與護甲分櫃','kit'],
 '機械章魚培養艙':['八臂固定座','額外回波不屬於機體','kraken'],
 '核融合核心':['電漿循環','冷卻泵輸往東側船塢','fusion'],
 '潛艇船塢':['出閘航道','船閘開啟後向南駛離','dock'],
 '北嶺精密設備回收廠':['查驗掃描','封條完整 · 內部質量異常','scan']
}
const plots={
 id:'M25 25H175V119H25Z M47 96V85L70 74 92 85V96Z M109 53H157M109 72H146M109 91H137',
 saucer:'M9 80L65 58H135L191 80 125 95H75Z M60 52L83 27H117L140 52M70 109H130',
 magnet:'M10 19H43V122H10ZM190 19H157V122H190ZM60 22Q125 70 60 118M140 22Q75 70 140 118M0 70H200',
 wrench:'M35 10L60 33 37 57 14 33Q0 88 57 79L130 130 150 110 80 55Q88 2 35 10Z',
 meal:'M20 97H180L155 112H45ZM39 87Q99 -10 161 87ZM99 40V20H110',
 cctv:'M10 35H70V88H10ZM70 50L98 34V90L70 76M115 26V107M136 26V107M156 26V107M179 26V107M17 117H85',
 target:'M100 5V135M34 70H166M8 26V8H28M171 132H192V112',
 prism:'M44 116L100 20 155 116ZM2 50L73 69 126 67 198 26M73 69L129 72 198 58M73 69L133 78 198 99',
 radar:'M14 123A86 86 0 0 1 186 123ZM100 123L152 56M55 123A45 45 0 0 1 145 123',
 float:'M12 124H190M25 108V35L17 45M25 35L35 45M51 54L80 31H132L170 54 136 65H84ZM91 80V105M128 80V105',
 flight:'M8 106L53 88 78 36 137 36M155 43L178 62 130 106H98M96 106L110 94M96 106L110 118',
 dish:'M23 52Q122 144 144 12ZM84 34L112 86 85 125M112 86L133 125M58 125H160M118 60Q172 54 178 10',
 ammo:'M20 90V49H126L179 70 126 90ZM36 49V90M113 49V90M45 70H146M125 52L142 70 125 87',
 laser:'M20 20V120M180 20V120M22 28L178 69 22 100M22 60L178 35M178 96L24 112',
 plate:'M75 16L48 124H72L99 16ZM133 16L106 124H130L157 16ZM5 62H89L116 36M90 62L100 98M86 62H115',
 mech:'M83 32H117V12H83ZM25 71L42 40H158L175 71H137V54L120 84H80L63 54V71ZM85 84L60 123H86L99 96 114 123H139L115 84',
 cells:'M8 25H54V121H8ZM76 25H124V121H76ZM146 25H192V121H146ZM19 86Q10 51 33 60T43 86ZM88 90L93 50 112 60 119 90ZM158 90Q178 13 181 90Z',
 gravity:'M12 118H188M12 20H188M56 37V101L35 81M56 101L77 81M144 101V37L123 57M144 37L165 57',
 coil:'M10 70H42C42 -16 176 28 98 70S154 163 157 70H192M10 81H32M166 81H192',
 claw:'M23 122L83 32 60 89ZM66 126L129 10 104 90ZM119 120L177 30 153 88Z',
 clock:'M52 27V33M52 105V111M10 69H16M88 69H94M148 27V33M148 105V111M106 69H112M184 69H190',
 fold:'M15 21H183L127 72 183 118H15L72 72ZM15 21L183 118M15 118L183 21',
 portals:'M3 69H63M130 69H198L181 55M198 69L181 83M62 55L126 40V16M62 85L126 100V124',
 link:'M20 36H96V58H20ZM61 36V7M25 71Q43 56 61 71T97 71T133 71T169 71M60 81V109H116M120 94H183V123H120Z',
 tablet:'M59 12H137L148 105 125 129H51ZM70 48L123 84 85 112 73 66 131 29M92 12L106 49',
 locks:'M18 66H82V118H18ZM29 66V47A21 21 0 0 1 71 47V66M117 66H181V118H117ZM129 66V43Q153 0 170 42M50 84V100M149 84V100',
 power:'M7 23H65L89 55M7 54H57L76 65M7 86H57L76 75M7 117H65L89 85M193 23H135L111 55M193 54H143L124 65M193 86H143L124 75M193 117H135L111 85',
 shaft:'M8 28H79V79H10V125H187V79H122V28H195M100 105V8L87 22M100 8L113 22M98 105H22L36 92M135 105H175',
 echo:'M2 74H30L39 43 44 95 56 25 68 116 78 65 87 82 94 74H151L158 32 170 105 182 74H198',
 tube:'M12 114V64Q88 -20 155 52V114ZM28 114V68Q78 9 138 59V114M155 52L187 20V78L155 114',
 roster:'M14 18H184V124H14ZM14 46H184M14 74H184M14 101H184M98 18V124M143 18V124M151 51L175 70M175 51L151 70',
 train:'M14 87V41H142L185 87ZM6 112H189M33 56H61V76H33ZM77 56H105V76H77ZM122 56H141L159 76H122Z',
 pod:'M23 19H102M23 28H102M32 113L56 60Q68 49 80 60L106 113 93 125H46ZM145 120V17L127 35M145 17L163 35',
 fish:'M20 54Q78 15 125 54L171 29V84L125 54Q78 90 20 54ZM47 102Q75 77 105 102L134 88V116L105 102Q75 120 47 102Z',
 embryo:'M16 78Q38 11 59 78T105 78T151 78T194 78M16 64Q38 131 59 64T105 64T151 64T194 64',
 arc:'M9 122Q87 -93 189 122M9 122Q48 13 98 122M6 123H197',
 valves:'M3 96H49V44H148V96H197M33 55H67M132 55H165M49 55V83M148 55V83M91 29L103 46 93 69 110 84',
 seal:'M40 20H160V120H40ZM40 20L160 120M160 20L40 120M24 20V120M176 20V120',
 torpedo:'M8 84H92L123 99 92 114H8L21 99ZM65 37H166L150 52H84ZM115 95L181 57M163 57H181V74',
 kit:'M25 37H175V117H25ZM73 37V18H127V37M100 51V103M74 77H126',
 kraken:'M87 53Q100 9 113 53L126 78H74ZM74 63L44 24H10M74 69H7M74 75L32 98H10M84 79L53 122M126 63L156 24H190M126 69H193M126 75L168 98H190M116 79L147 122',
 fusion:'M3 78H39Q92 -58 165 78L185 63M165 78L182 96M197 60H161Q107 198 36 60L19 42M36 60L18 78',
 dock:'M23 13V120H66V99M177 13V120H134V99M100 30V124L83 107M100 124L117 107M60 58L100 26 141 58',
 scan:'M22 36L112 13 176 34 92 61ZM22 36V99L92 126 176 97V34M92 61V126M43 46V106M146 46V107'
}
// Companion logs share the instrument and heading, with a second UV strip for field notes.
const fieldNotes={
 id:'內部轉運單卻蓋了 B4 的戳記',saucer:'試浮結束後轉進封閉機庫',magnet:'失電後試件落回支架',wrench:'零號機殘骸沒有駕駛艙',
 meal:'交接簿上留下東側檔案室簽名',cctv:'兩段監控之間少了七秒',target:'橘色靶標記錄每次命中',prism:'遮住中束後側束仍在偏折',
 radar:'回波中斷與刷卡時間吻合',float:'外殼下方沒有支撐點',flight:'飛行資料停在第三次折返',dish:'訊號源在西海水面下方',
 ammo:'試射後留意第二層裝甲',laser:'兩束光交會時先停步',plate:'背面沒有穿透痕跡',mech:'左肩固定架仍承受負荷',
 cells:'三個樣本對警報反應不同',gravity:'試驗物件跟著重力換向',coil:'備用電纜沿東側引出',claw:'潮濕腳印離開了破損艙',
 clock:'機械臂與研究員一起變慢',fold:'回路另一端連到 B 門',portals:'投擲物能從另一端飛出',link:'收訊端傳回了深海聲紋',
 tablet:'殘片背面刻有八道凹槽',locks:'破鎖會引來守衛',power:'八條臍帶依序退出',shaft:'備用空間門可直達上空',
 echo:'第九道回波會自行移動',tube:'外部壓力隨下潛增加',roster:'餐盤旁的潛水衣還在滴水',train:'透過車窗核對站外管線',
 pod:'上浮後再按 E 離艙',fish:'巡檢燈在深水處中斷',embryo:'末期樣本仍有微弱脈動',arc:'投擲物在此滯空較久',
 valves:'單閥關閉後仍有一處漏水',seal:'隔艙外側焊縫曾重新補強',torpedo:'靶船移動時須預留提前量',kit:'補給後須等待庫存恢復',
 kraken:'八道鎖全開後到船塢登乘',fusion:'冷卻迴路經過船塢外壁',dock:'離開船閘後留意後方巨影',scan:'貨箱內部出現環狀空腔'
}
const W=672,H=272,cut=192,stride=H+(H-cut),cache=new Map()
function sheet(names,sea){
  const key=names[0]
  if(cache.has(key))return cache.get(key)
  const canvas=document.createElement('canvas')
  canvas.width=W;canvas.height=stride*names.length
  const c=canvas.getContext('2d')
  for(const [i,name] of names.entries()){
    const [title,finding,kind]=notes[name]
    const color=sea?'#65e6d0':kind==='locks'||kind==='shaft'?'#edc585':'#aabffe'
    c.save();c.translate(0,stride*i)
    c.fillStyle=sea?'#082334':'#131d31';c.fillRect(0,0,W,H)
    c.fillStyle='#263b51'
    for(let u=21;u<246;u+=16)c.fillRect(u,33,1,195)
    for(let v=36;v<230;v+=16)c.fillRect(20,v,224,1)
    c.fillStyle=color;c.fillRect(24,18,223,4);c.fillRect(24,243,223,4)
    c.save();c.translate(33,63);c.lineWidth=4;c.strokeStyle=color;c.lineJoin='round'
    c.stroke(new Path2D(plots[kind]))
    const circle=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke()}
    if(kind==='id')circle(70,55,14)
    if(kind==='target'||kind==='power')for(const r of [15,31,53])circle(100,70,r)
    if(kind==='clock')for(const [x,seconds] of [[52,21],[148,28]]){
      circle(x,69,42)
      const mins=17+seconds/60
      for(const [turn,r,stroke] of [[(3+mins/60)/12,22,6],[mins/60,33,3],[seconds/60,37,2]]){
        const angle=2*Math.PI*turn
        c.beginPath();c.moveTo(x,69);c.lineTo(x+r*Math.sin(angle),69-r*Math.cos(angle))
        c.strokeStyle=stroke===2?'#ffaf78':color;c.lineWidth=stroke;c.stroke()
      }
      c.strokeStyle=color;c.lineWidth=4
    }
    if(kind==='portals'||kind==='valves')for(const x of [49,148])circle(x,69,28)
    if(kind==='kraken')circle(100,61,8)
    c.restore()
    if(kind==='cctv'||kind==='clock'){
      c.fillStyle='#f3ba80';c.font='bold 17px monospace'
      c.fillText('03:17:21  /  03:17:28',23,233)
    }
    const text=(value,size,y,tint)=>{
      c.fillStyle=tint;c.font='bold '+size+'px "Microsoft JhengHei", sans-serif'
      c.fillText(value,264,y,385)
    }
    text((sea?'ABYSS / 07':'AREA / 77')+'     '+kind.toUpperCase(),22,43,color)
    text(name,42,105,'#fbf9ef')
    text(title,32,160,color)
    c.fillStyle='#37536b';c.fillRect(265,184,382,2)
    text(finding,25,229,'#d7e5f0')
    c.fillStyle=sea?'#082334':'#131d31';c.fillRect(0,H,W,H-cut)
    c.fillStyle=color;c.fillRect(24,H+51,223,4)
    c.font='bold 22px monospace';c.fillText('LOG / '+kind.toUpperCase(),29,H+34)
    text(fieldNotes[kind],25,H+37,'#ffe3ae')
    c.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const material=new T.MeshBasicMaterial({map})
  cache.set(key,material)
  return material
}

function atlas(a){
  if(a.id==='lab')return areas.find(([y])=>a.y===y)?.slice(1)
  if(a.id==='abyss'&&a.z===90)return labs[[-19,-31,-43].indexOf(a.y)]
  if(a.id==='bay')return [a.label]
}
export function posterPlan(a){
  const names=atlas(a),out=[]
  if(!names)return out
  const add=(i,x,h,z,face=0,w=6.5)=>{
    const label=names[i],spec=notes[label]
    if(!spec||!plots[spec[2]]||!fieldNotes[spec[2]])throw Error('Missing wall drawing '+label)
    out.push({i,x,y:a.y+h,z,face,w,label,spec,log:out.length%2===0})
  }
  const {PI}=Math
  if(a.id==='bay'){
    add(0,1602.65,2.75,-1437.71,PI/2,3.4)
    add(0,1626,2.7,-1404.51,PI,9)
  }else if(a.id==='abyss'){
    const j=names.findIndex((_,j)=>a.x===bayX(j))
    if(j<0)return out
    // Both sides of the transverse web, away from the 12 m central doorway.
    add(j,a.x+12,3.43,92.32,0,7.4)
    if(names[j]==='故障分艙')add(j,a.x-10.6,5.24,91.68,PI,7.4)
    else add(j,a.x-12,3.43,91.68,PI,7.4)
  }else for(const [i,[x,z]]of labRows.entries()){
    const side=Math.sign(x-a.x),front=i<2?1:-1
    if(a.y<0){
      add(i,a.x+side*7.64,2.06,a.z+front*29,-side*PI/2,6.42)
      add(i,x,3.76,a.z+front*8.36,front>0?0:PI)
    }else{
      // Keep the instrument between the 10 m structural mullions.
      add(i,a.x+side*34.5,2.93,a.z+(front>0?15:-25),-side*PI/2,8.8)
      if(a.y===0&&i===0)add(i,1538,4.67,-1406.6,PI,7.12)
      else if(a.y===7&&i===3)add(i,1581,4.31,-1477.1,0,6.88)
      else add(i,x,3.71,a.z+front*39.49,front>0?PI:0,8.4)
    }
  }
  return out
}
export function prepareWall(a){
  const names=atlas(a)
  if(names&&typeof Path2D!=='undefined')return sheet(names,a.id==='abyss')
}
export function wallArt(a,k){
  const plan=posterPlan(a)
  if(!plan.length||typeof Path2D==='undefined'||!k.group)return
  const names=atlas(a),material=prepareWall(a)
  const xyz=[],uv=[]
  for(const {x,y,z,w,i,face,log}of plan){
    const dx=Math.cos(face),dz=-Math.sin(face),h=w*H/W
    k.box(x+dz*.025,y,z-dx*.025,Math.abs(dx)*w+.045,h+.065,Math.abs(dz)*w+.045,0x0a151c)
    const section=(top,bottom,offset)=>{
      for(const [u,t]of [[0,bottom],[1,bottom],[1,top],[0,bottom],[1,top],[0,top]]){
        xyz.push(x+dx*w*(u-.5),y+h*(.5-t/H),z+dz*w*(u-.5))
        uv.push(u,1-(i*stride+t+offset)/(stride*names.length))
      }
    }
    if(log){
      section(0,cut,0)
      section(cut,H,H-cut)
    }else section(0,H,0)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  k.group.add(new T.Mesh(g,material))
}
