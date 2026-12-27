# 越野車、重型車與重機的外觀比對

原圖格位與各車的比例、顏色、材質、燈具、輪圈及特殊結構記在 [六張參考圖對照表](reference.md)。首輪逐一檢視隔離遊戲實際 WebGL 畫布的斜前、斜後、座艙三個角度，共 18 輛 54 張。截圖檔名由車款代號加上 `-quarter.jpg`、`-rear.jpg`、`-cabin.jpg` 組成，存於 [首輪實拍目錄](../evidence/vehicle-overhaul/run-46292/)。車尾和座艙在原圖無清楚資料的部分採用原創設計。

## 首輪差異與後續修改

| 圖格與代號 | 畫面觀察 | 模型修改 |
|---|---|---|
| D21 amphibian | 橘色敞篷、黑護邊、防滾桿和後雙推進器可見。引擎蓋太素，側邊橘黑交錯。 | 重畫雙導風口、進氣格柵與把手，黑色側板向外移。 |
| D22 hovercar | 紫色與青色浮空光帶可辨。四角像直立半圓，泡罩過尖。 | 降低兩側峰值，曲面內收，增加藍色引擎蓋飾面，拉平泡罩。 |
| D23 buggy | 黃管架、藍彈簧、外露塊胎清楚。尾部筒件缺支架，頂燈過密。 | 加入筒件固定架和束環，拉開頂燈間距。 |
| D24 military | 方艙、橄欖綠、頂架、後篷和雙鉤清楚。布篷偏亮，尾門細節少。 | 加防撞梁、尾廂門栓、前燈護網與天線，依胎徑挖出輪拱。 |
| E25 tank | 履帶與砲塔可辨，長砲超出首輪構圖，側裝甲迷彩太規則。 | 加砲塔短筒、後散熱格柵與燈，多邊形迷彩仍比原圖簡化。 |
| E26 armored | 石墨色、厚保桿與金帶清楚，金帶和踏階遮輪，窗面偏大。 | 截短金帶、後移踏板，加外框、門線和側格柵。 |
| E27 apc | 四軸八輪和斜面船首清楚，車頭空白面較大。 | 加中央格柵、斜面散熱片及輪拱。 |
| E28 semi | 藍車頭與橘色瓦楞貨櫃對應。踏階壓在前輪，車頭缺標記。 | 輪拱開孔，踏階後移，補鍍鉻框、徽記與門線。 |
| E29 bus | 站立區扶手、吊環及白綠塗裝可見，綠帶遮輪，前柱擋路。 | 分段繪製腰線，在兩軸讓位，移除駕駛視線前方的直桿。 |
| E30 firetruck | 紅色車頭、伸縮梯、黃斜紋及銀捲門可辨，捲門下緣遮住後輪。 | 重分配三個櫃門寬度和起點，中央捲門提高，水柱末端固定在前方 9 公尺。 |
| E31 ambulance | 白色高頂廂、紅黃帶和藍色醫療標記清楚，尾艙偏空。 | 增加紅色斜帶、門縫、把手、前後保桿與後燈。 |
| E32 excavator | 偏置玻璃駕駛艙、液壓桿和齒斗呼應原圖。後配重過素。 | 加護欄、台階、尾燈及後方警戒斜紋。 |
| F33 superbike | 紅全罩、黑下腹和金色前叉清楚。引擎蓋與整流罩交錯，騎士懸空。 | 修整上下罩面，把引擎蓋收進，降低髖部並讓手腳對準低把與後移踏板。 |
| F34 naked | 綠色裸管和排管清楚，V 形燈過亮，手把不貼合手腕。 | 收窄燈條，加燈罩，設定較直立的騎姿和寬把。 |
| F35 dirtbike | 橘白前號碼板、鋼絲輪及長前叉清楚，前土除較平。 | 增加土除轉折，抬高把手並調整跨坐位置。 |
| F36 cruiser | 黑色低鞍、棕色椅面和長叉可辨。雙排氣管像封口，腳踏缺支點。 | 補深色尾管口、環箍、曲軸箱螺栓及前移踏板連桿。 |
| F37 motogp | 藍白塗裝及競賽小翼可見。引擎穿出整流罩，騎士太直。 | 重新收邊整流罩和導風片，採用更低的握把及較大前傾角。 |
| F38 dragster | 錐形長鼻、小前胎、大後胎及高翼清楚。泡罩高至接近尾翼，與原圖差距大。 | 降低並沿縱向拉長泡罩，加上後置引擎管線與固定件。 |

共通調整包括將方向盤的中心、斜度與轉向對齊手部，增加速度、檔位、轉速條與車況燈。以上為首輪觀察和程式修改，與修正後實拍結果分開記錄。
## 第二輪實拍複查

再查看 [第二輪照片](../evidence/vehicle-overhaul/run-46293/) 的 18 張斜前圖，並核對公車正面、座艙、懸浮跑車座艙及專業競速機車座艙。

- D21 至 D24 的斜前圖仍是修改前的引擎蓋、直立圓罩、頂燈及車頂。D22 顯示駕駛頭部穿出泡罩，後續擴寬並抬高罩體兩側，同時保留較平的頂部。這四款的最終車殼尚需較新的實拍驗證。
- E25 的長砲已入鏡，砲塔短筒可見。E26 金帶和踏板已避開前輪。E27 斜面格柵可辨，仍能看到大塊幾何迷彩。E28 的前輪、車頭鍍鉻框和徽記清楚，貨櫃漆面的光澤較均勻。
- E29 前後車輪不再被腰線遮蔽，前柱已移除。正面實拍發現 307 LED 左右顛倒，已在幾何程式反向排列。E30 前踏板與捲門均已避開輪胎。E31 後側斜帶和門縫可見。E32 看得見踏板及扶手，斜前照片仍裁掉部分高臂與齒斗。
- F33 與 F37 可以看到騎士伏身握把，兩腿分處整流罩左右，引擎穿模範圍已縮小。F34 較直立且把手寬，前燈仍偏亮。F35 前土除弧線和坐姿可辨。F36 前移踏板及低鞍可見。F38 泡罩已低於尾翼，較首輪接近參考圖。
- F37 第一人稱新增的速度、檔位和狀態燈可讀。公車與懸浮車的第一人稱方向盤已接觸手部，但上緣仍遮住部分數字，後續將面板降低 7.7 公分，待實拍檢查。

目前的幾何細節與材質仍有差距，尤其是布篷褶皺、迷彩紋理、車漆反射、複雜燈組及輪胎溝槽。檢視範圍限於所列照片，沒有將單張視角推及未查看的座位、天候或損壞狀態。

## 雙分頁與第三輪照片

檢視 [雙分頁行駛](../evidence/vehicle-overhaul/run-46294/) 中 D21 至 D24、E29、E32 的本車與另一分頁視角，再將 [第三輪斜前照片](../evidence/vehicle-overhaul/run-46295/) 的 18 款逐一與 D、E、F 原 PNG 核對。另看懸浮車和公車座艙、公車正面及運鈔車斜後照片。

- 懸浮車已能把駕駛頭部包在罩內，公車 307 左右方向已正確。兩款座艙的速度及檔位已移到方向盤中央可讀區域。挖土機完整的大臂、液壓桿和斗齒均已入鏡。雙分頁行駛時公車、軍用車及挖土機的部分車尾仍會被追車相機裁掉。
- 原圖 D21 船形下巴比遊戲更深，新增 V 形黑色船底及縱肋。D22 側艙補紫色折面及輪艙輪廓。D24 頭燈座與引擎蓋之間有落差，補燈座、方向燈及車頂捲布束帶。
- 原圖 E25 與 E27 有更完整的履帶護板、輪拱與裝甲下緣，補前護板、天線及斜面下巴。E26 的後門打開後需要看見運鈔狀態，重建內凹保險艙、門框及六只裝卸式鈔箱。E28 車頭偏空白，補門縫、把手、窗框、工具箱與拖架反光條。E29 至 E31 補車頭飾條、保險桿、燈具及車身斜紋。E32 補液壓管端、銷釘及鏟斗補強肋。
- F33、F34、F36、F37 原先土除幾乎包覆整個前輪上半圈，縮短弧長並增加叉架支撐。F35 輪輻被過大碟盤遮擋，縮小中央碟盤。F38 同步縮小煞車盤並加上長鼻線條。

## 操控及技術驗證

公車在約 4.3 m/s 全舵進彎時，原轉彎半徑約 27 公尺，連續兩個路口容易撞上街角。調整低速舵角後，至 10 m/s 恢復原轉向，三站停靠和轉彎測試都已通過。修正奶蛙後排乘客左右車門方向，並以座位資料檢查轎車、公車、八輪運兵車、運輸直升機和救護車。另以幾何射線測試運鈔車後艙，只有載貨且開門時可見鈔箱。

離線執行 `node --test test/utility-*.test.js test/fleet*.test.js test/jobs.test.js test/driving.test.js test/road*.test.js test/kinematics.test.js test/human-parts.test.js test/flight.test.js test/map.test.js test/craft-*.test.js test/frog-life.test.js test/vehicle-correction.test.js`，共 241 項通過，沒有失敗、略過或取消。涵蓋本組模型、座艙、騎乘姿勢及關聯的物理、任務與同步回歸測試。

- [31 款陸地車種補充測試](road-trials.md)含三輪原始資料。直線加速賽車在限時圓周試驗未繞完一圈，大型車的路徑誤差亦高於一般車款。
- [16 項委託驗證](fleet-contracts.md)說明 72 個目標及連續操作情境，並區分代表車種與全車種的測試範圍。


## 最後一輪實拍

逐一打開 [最後一輪照片](../evidence/vehicle-overhaul/run-46296/) 的 18 張斜前圖，並另看運鈔車後側、運鈔車受損、公車座艙、挖土機座艙、專業競速機車座艙及直線加速賽車座艙。以下按原圖列出可見結果與仍有差距的項目。

| 圖格 | 可見結果與限制 |
|---|---|
| [D21](../evidence/vehicle-overhaul/run-46296/amphibian-quarter.jpg) | 橘色雙導風口之下可見較深的黑色船底。車側折線較少，前輪與護板間距偏小。 |
| [D22](../evidence/vehicle-overhaul/run-46296/hovercar-quarter.jpg) | 透明罩包覆駕駛，紫色輪艙和青色光條可見。罩頂仍高於原圖，藍紫漸變比較弱。 |
| [D23](../evidence/vehicle-overhaul/run-46296/buggy-quarter.jpg) | 黃色管架、藍色彈簧及車頂燈列可見。輪胎花紋較規則，斜前圖下緣略裁到胎面。 |
| [D24](../evidence/vehicle-overhaul/run-46296/military-quarter.jpg) | 車頂捲布束帶、圓燈護架、角燈與紅拖環清楚。篷布稜線較硬，燈座上緣偏高。 |
| [E25](../evidence/vehicle-overhaul/run-46296/tank-quarter.jpg) | 長砲、雙天線、前護板及履帶清楚。駕駛觀察窗較突出，迷彩以大塊三角形構成。 |
| [E26](../evidence/vehicle-overhaul/run-46296/armored-quarter.jpg) | 金線轉折、前護桿與側門鉸鏈可見。輪圈偏亮，後艙照片為關門狀態。開門載貨另以射線測試核實。 |
| [E27](../evidence/vehicle-overhaul/run-46296/apc-quarter.jpg) | 船首下緣加深，車頂天線、四軸車輪可見。前風擋面積大於原圖小型觀察窗。 |
| [E28](../evidence/vehicle-overhaul/run-46296/semi-quarter.jpg) | 藍色車頭新增側窗、門把、工具箱，橘櫃下有紅白反光條。車頭轉折與氣壩仍較方正。 |
| [E29](../evidence/vehicle-overhaul/run-46296/bus-quarter.jpg) | 307 正向顯示，扶手、拉環、綠白腰帶及前燈可辨。腰帶線條偏直，陣列拉環間距較密。 |
| [E30](../evidence/vehicle-overhaul/run-46296/firetruck-quarter.jpg) | 車頂梯、紅黃車門、捲門、踏板與車頭保險桿清晰。擋風玻璃較方，輪徑視覺上偏小。 |
| [E31](../evidence/vehicle-overhaul/run-46296/ambulance-quarter.jpg) | 車頭與側面紅斜帶較明顯，藍色醫療標記、車頂燈與側階可辨。高頂前緣仍較平。 |
| [E32](../evidence/vehicle-overhaul/run-46296/excavator-quarter.jpg) | 斗齒、油管、履帶與轉台完整入鏡。大臂角度依操作姿勢而異，斗面無磨耗紋理。 |
| [F33](../evidence/vehicle-overhaul/run-46296/superbike-quarter.jpg) | 紅色短土除、黑色側進氣口和斜燈清楚。整流罩折面較硬，擋風罩較平。 |
| [F34](../evidence/vehicle-overhaul/run-46296/naked-quarter.jpg) | 螢光綠短土除、散熱片和金色排氣管可見。油箱高光強，引擎細節較簡。 |
| [F35](../evidence/vehicle-overhaul/run-46296/dirtbike-quarter.jpg) | 縮小碟盤後能看清輪輻，橘白車身及高土除可辨。胎塊較大，護板較方。 |
| [F36](../evidence/vehicle-overhaul/run-46296/cruiser-quarter.jpg) | 圓燈增加橫桿，黑色弧形土除、鍍鉻 V 型引擎、低棕鞍可辨。細管與反光仍較簡。 |
| [F37](../evidence/vehicle-overhaul/run-46296/motogp-quarter.jpg) | 藍白整流罩及前傾騎姿明顯。為保留貼近駕駛視角時的讀數，儀表略高於小風擋。 |
| [F38](../evidence/vehicle-overhaul/run-46296/dragster-quarter.jpg) | 黃黑長鼻、細前輪、引擎管線與高尾翼可見。座罩較圓，輪幅與後置管線較少。 |

以上以遊戲實際幾何、角色比例與畫布光照為準，沒有把插畫的夜景、景深或濕地反射計入車身細節。

## 第二次逐車重製與複拍

本次重新打開原始 D、E、F 三張 PNG 和 [原版圖庫](gallery/) 中這 18 款的圖片，按各格輪廓、色帶、接縫、燈具和輪胎逐一修改。先看 [D21 至 D24 的試拍](../evidence/vehicle-overhaul/run-46322/)，再看 [載客畫面](../evidence/vehicle-overhaul/run-46323/) 和 [橫幅載客複拍](../evidence/vehicle-overhaul/run-46325/)，找出座椅外露、乘員穿過側壁、副砲懸空、重複後視鏡及整流罩交錯等問題。下表逐款連到修整後檢查的遊戲 WebGL 畫布。實拍採遊戲白天光照，無參考插畫的濕地倒影或夜間色調。

| 圖格及實拍 | 修改及畫面所見 | 剩餘差異與限制 |
|---|---|---|
| [D21 amphibian](../evidence/vehicle-overhaul/run-46326/amphibian-studio.jpg) | 加高橘色輪拱，增加進氣道、前投射燈、黑色星形輪圈和胎肩刻紋。雙導風口及船底在斜前方可分辨。 | 漆色較亮，輪胎與上護板的空隙較小。 |
| [D22 hovercar](../evidence/vehicle-overhaul/run-46326/hovercar-studio.jpg) | 重做前窄後寬的紫色曲面和低斜前罩，側艙改成密封凸面，連接藍紫色車肩、深色船首和雙層青光帶，封住座椅下方。 | 為保留頭部空間，玻璃罩仍高於原圖。車頭接合處較銳，底盤中央可見一段灰色護板。 |
| [D23 buggy](../evidence/vehicle-overhaul/run-46326/buggy-studio.jpg) | 黃色管架內補安全帶、散熱器，前燈改成寬角燈組，車頂九格燈分開。四支藍色彈簧和兩側塊胎均入鏡。 | 胎塊排列較規則，儀表部分簡化。 |
| [D24 military](../evidence/vehicle-overhaul/run-46326/military-studio.jpg) | 連接前框及凸起引擎蓋，增加暖色圓燈、橘色角燈、拖鉤及篷布起伏。後座向內收。 | 橄欖綠比原圖偏亮，布篷及引擎蓋轉折較硬。 |
| [E25 tank](../evidence/vehicle-overhaul/run-46326/tank-studio.jpg) | 加上不規則迷彩、斜護板、觀察孔、拖環與輪轂螺栓。長砲入鏡，副砲基座已貼合。 | 觀察窗較高，迷彩邊緣偏直，無原圖的舊化效果。 |
| [E26 armored](../evidence/vehicle-overhaul/run-46326/armored-studio.jpg) | 前燈改為斜切雙燈座，增厚深色護架、窄窗框、鉸鏈和金色斜帶，輪圈調成深鋼色。 | 引擎蓋斜率與前擋玻璃面積偏大。 |
| [E27 apc](../evidence/vehicle-overhaul/run-46326/apc-studio.jpg) | 加深四軸八輪胎紋，補指揮塔、側裙、狹縫與拖環。後門鉸鏈、門檻和走道另以開啟測試驗證。 | 側窗仍大於原圖。後門開啟不會移除車尾的固定彈道碰撞面。 |
| [E28 semi](../evidence/vehicle-overhaul/run-46326/semi-studio.jpg) | 重畫藍色前格柵、遮陽板、頂部示寬燈、頭燈及橘色貨櫃壓紋。拖車底部可見紅白護欄。 | 車頭下緣偏方，櫃面缺少原圖的使用痕跡。 |
| [E29 bus](../evidence/vehicle-overhaul/run-46326/bus-studio.jpg) | 白綠腰線改成起伏曲線，車頭增加轉角燈及黑色窗帶，移除重複後視鏡。307 路線號可讀。 | 斜前實拍為另一側，無法從該角度檢查車門。此輪僅設坐席，下方另列走道站位實拍。 |
| [E30 firetruck](../evidence/vehicle-overhaul/run-46326/firetruck-studio.jpg) | 重做鍍鉻格柵與轉角，補水砲噴口、交叉梯架、工具櫃、紅黃斜紋及車側踏板。 | 輪徑看起來較小。靜態照片無法確認水柱與警示燈時序。 |
| [E31 ambulance](../evidence/vehicle-overhaul/run-46326/ambulance-studio.jpg) | 加高白色頂艙與藍色標記，調整雙頭燈和紅黃側帶，依乘員實拍將醫護座移入，減少手臂穿出側壁。 | 車頂前緣偏方，採用原創醫療標記。 |
| [E32 excavator](../evidence/vehicle-overhaul/run-46326/excavator-studio.jpg) | 新增油壓缸銷座、座艙護欄、散熱柵、弧形斗面、履帶滾輪及補強肋，主臂與齒斗均入鏡。 | 底盤正面細節較少，鏟斗角度取決於操作姿勢。 |
| [F33 superbike](../evidence/vehicle-overhaul/run-46326/superbike-studio.jpg) | 重塑紅色多層整流罩、側進氣、短前鼻和風擋，補三段窄燈、煞車碟與鏈條。 | 罩面邊緣比插畫更銳利。 |
| [F34 naked](../evidence/vehicle-overhaul/run-46326/naked-studio.jpg) | 綠色曲面油箱接外露車架，補 V 形燈、銅色四合一排管和引擎散熱片。 | 排氣管彎折及油箱高光較明顯。 |
| [F35 dirtbike](../evidence/vehicle-overhaul/run-46326/dirtbike-studio.jpg) | 採用深齒胎與細輻條，橘白護板連接高位土除，補手把護罩、外露排管、鏈條及側蓋。 | 護板比較方，中央胎塊較大。 |
| [F36 cruiser](../evidence/vehicle-overhaul/run-46326/cruiser-studio.jpg) | 黑色油箱增細線、低鞍加縫線，雙鍍鉻管、V 型散熱片及高把手清楚。 | 鍍鉻高光偏白，細線及管路數量較少。 |
| [F37 motogp](../evidence/vehicle-overhaul/run-46326/motogp-studio.jpg) | 藍白競速外殼重新收邊，前鼻補多層翼片、側風道、弧形小風擋與光頭胎。 | 為保留第一人稱讀數，儀表仍高於風擋，前端折線較銳。 |
| [F38 dragster](../evidence/vehicle-overhaul/run-46326/dragster-studio.jpg) | 加長黃黑漸縮車鼻、前分流板、三孔進氣環、後翼端板與交叉拉索。封住腳部下方，駕駛鞋底不再外露。 | 座罩較圓，後胎反光較強，後方排氣管走線簡化。 |

### 機構與材質測試

執行 `node --test test/utility-*.test.js`，23 項全部通過。下列資料來自程式測試，單張實拍無法呈現這些狀態的切換。

- 18 款均可切換珍珠漆與消光漆。14 款有玻璃的車可切換隔熱色，D23、F34、F35、F36 無此選項。破窗和還原不影響同車型的另一台車。另測試 D24、E29、E31 側撞時車漆磨損、鏡架內折和修復。
- 實測轉向、煞車、倒車、熄火及燈具損壞的顯示狀態。九款有雨刷，前擋破裂時停止。煞車碟發熱以車速與煞車輸入估算，未模擬逐輪真實溫度。
- D23 四支彈簧各自銜接移動輪心與固定上座，包含停車換胎、轉向與單輪失壓。E32 測了五組轉台及臂斗角度，三支油壓桿末端與銷座座標誤差皆小於 0.000001 個世界單位。E25、E32 另測單側上路緣時下段履帶與滾輪離地量。
- E27 以三名玩家驗證後方登車優先使用後座，離車時檢查斜坡到落腳處。路徑有人或後門關閉會改走側門。另驗證無權使用者、後門開啟後的通道與斜坡落地位置。
- 前燈的燈面及亮度動畫無法代表完整體積光照。這組測試沒有測量遠端網路延遲或長時間穩定性。

### 遠近輪組幾何量

依 `makeCar` 建立實例，在距離 1 與 45 世界單位各更新一次，將輪組或履帶及滾輪的索引數除以 3，再乘以實例數。下列數字只計該組三角形，整車成本及實際幀率須另行量測。

| 車種 | 近距離 | 遠距離 |
|---|---:|---:|
| D23 | 18,096 | 1,680 |
| D24 | 21,648 | 1,680 |
| E25 | 31,200 | 2,256 |
| E27 | 43,296 | 3,360 |
| E29 | 18,528 | 1,680 |
| E32 | 26,128 | 1,776 |

### 最後三款補拍

在 [46327 的遊戲畫布](../evidence/vehicle-overhaul/run-46327/) 逐款另看下列三台的全車、斜前及側撞狀態，共九張。

- [D23](../evidence/vehicle-overhaul/run-46327/buggy-studio.jpg) 前後藍色彈簧均朝輪軸內側傾斜，上端與支架接合。斜前照片裁到前胎底部，全車照片可看見完整胎面。
- [E25](../evidence/vehicle-overhaul/run-46327/tank-studio.jpg) 副砲座頂蓋下移 1.8 公分後，與下方底座之間已無明顯亮縫。全車照片保留長砲及履帶，側撞照片左邊緣貼近砲口。
- [E28](../evidence/vehicle-overhaul/run-46327/semi-sideswipe.jpg) 兩個新增支座接上貨櫃底部及護欄立柱。車頭側撞後能看見前輪拱變形，藍漆刮痕呈較規則的銀色直條。

## 公車站位及五款車的側門複驗

E29 原有八個位置保留駕駛席、四個乘客坐席和三個走道站位。玩家與站點奶蛙共用位置 1、3、5 的站姿。扶桿與車板採用相同的車體座標，在煞車、倒車和轉彎時，乘客固定扶桿側手掌及兩腳，再屈膝及傾身。姿勢由現有的車型、乘員位置、煞車、轉向及速度重建。站位不新增同步欄位。乘客下車時清除乘車狀態，停妥開門時優先使用較近的路側車門。

逐一檢視 [車內走道](../evidence/vehicle-overhaul/run-46330/bus-saloon.jpg)、[車外載客](../evidence/vehicle-overhaul/run-46330/bus-crew.jpg)、[乘客視角](../evidence/vehicle-overhaul/run-46330/bus-passenger.jpg) 及 [駕駛視角](../evidence/vehicle-overhaul/run-46330/bus-cabin.jpg)。走道可見奶蛙抓住垂直黃桿，旁側乘客坐在藍色座椅上。畫面下緣裁到最前方站立乘客的一隻腳，腳底與車板的接觸另以模型和射線測試核對。站位固定，沒有車內自由走動或沿走道排隊的動畫。

D24、E26、E28、E30、E31 改成進出時向外推開對應側門。關門時沿用一組車身與一組玻璃。開門時，門板、門框與可破壞玻璃共用原頂點及索引，分區套用鉸鏈的旋轉。門旁的固定三角窗留在車體上。碰撞與彈道用簡化門板盒，窗戶命中以實際旋轉後的三角形計算。內裝扶手等小零件沒有獨立碰撞盒。

| 圖格與開門實拍 | 斜前及乘客視角 | 實拍觀察 |
|---|---|---|
| [D24 軍用越野車](../evidence/vehicle-overhaul/run-46333/military-doors.jpg) | [斜前](../evidence/vehicle-overhaul/run-46333/military-studio.jpg) ・ [乘客](../evidence/vehicle-overhaul/run-46333/military-passenger.jpg) | 前後排同側兩門開啟，從外側可見駕駛雙腿和後排座墊，外踏桿留在車身。 |
| [E26 裝甲運鈔車](../evidence/vehicle-overhaul/run-46333/armored-doors.jpg) | [斜前](../evidence/vehicle-overhaul/run-46333/armored-studio.jpg) ・ [乘客](../evidence/vehicle-overhaul/run-46333/armored-passenger.jpg) | 前門移出門框，車腰金帶和保險艙不隨前門轉動。 |
| [E28 貨櫃聯結車](../evidence/vehicle-overhaul/run-46333/semi-doors.jpg) | [斜前](../evidence/vehicle-overhaul/run-46333/semi-studio.jpg) ・ [乘客](../evidence/vehicle-overhaul/run-46333/semi-passenger.jpg) | 開門後可見較高的座椅和車板。後方小側窗與貨櫃保持原位。 |
| [E30 消防車](../evidence/vehicle-overhaul/run-46333/firetruck-doors.jpg) | [斜前](../evidence/vehicle-overhaul/run-46333/firetruck-studio.jpg) ・ [乘客](../evidence/vehicle-overhaul/run-46333/firetruck-passenger.jpg) | 黃斜帶分段附在前後門上。兩門開啟可看見前後排及輪拱上方的門檻。 |
| [E31 救護車](../evidence/vehicle-overhaul/run-46333/ambulance-doors.jpg) | [斜前](../evidence/vehicle-overhaul/run-46333/ambulance-studio.jpg) ・ [乘客](../evidence/vehicle-overhaul/run-46333/ambulance-passenger.jpg) | 紅黃帶隨前門分段移動。[車尾雙扇門](../evidence/vehicle-overhaul/run-46333/ambulance-rear.jpg) 及擔架仍由原有救護模式控制。 |

本輪選定回歸測試 107 項全部通過，無略過、失敗或取消。新增的 [公車三項](../test/utility-bus.test.js) 包含兩名站點奶蛙和一名模擬玩家同時站立、遲加入與下車後同步，另檢測手腳節點、車板、立桿、頭部命中與第一人稱視角。[車門四項](../test/utility-doors.test.js) 逐一檢查 14 扇門，涵蓋開口、鉸鏈、玻璃、破窗、事故後修復、上車下車事件、遲加入及鄰車阻擋。多人部分以本機 World 及序列化快照驗證。

```powershell
node --test --test-concurrency=3 test/utility-*.test.js test/fleet-crew.test.js test/glass.test.js test/camera.test.js test/frog-life.test.js test/human-parts.test.js test/seat-posture.test.js test/sport-rear-doors.test.js test/cars.test.js test/flight.test.js
```
