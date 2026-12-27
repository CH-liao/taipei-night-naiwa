# 《台北夜線》武裝載具、駕駛與牛來動作交接

## 交付狀態

- 基準為 `74f5e5d8568b76421fb43f676d010cfbd800c10a`。只使用該次已提交的內容建立專用 worktree，分支 `feature/armored-driving-character-motion`。
- 最終功能與測試的固定 SHA 為 `07fc593ea57b58b960ac01cd9e874a77bccea5a1`。後一提交只新增本文件與 [量測明細](vehicle-motion-metrics.md)。在專項工作樹執行 `git log -1 --format=%H -- docs/handoff/vehicle-motion-overhaul.md` 可核對含文件的提交，另有本機 evidence/handoff/vehicle-motion-overhaul.md 保存該完整 SHA。
- 建置成功，識別碼 `894f01176877ec16`，通訊 3，存檔 2。修正後兩輪適用的離線與單人回歸均為 **773 / 774**，各有一項失敗，下文列出原因。保留紅燈，不能當成全綠或上線批准。
- 本機工作樹為 `C:\Users\user\.codex\visualizations\2026\12\27\01a2b7a0-a2a0-7130-8a56-ce7262eb8b59\奶蛙GTA-物理與動作優化`。相對路徑 evidence/ 都位於這裡，原始檔保留在本機並受既有 Git 忽略規則保護。主線仍由「台北 GTA」負責。此分支未推送、未改站、未部署、未遷移資料。

## 如何操作與判讀

1. M 召喚，F 登車與下車。W / S 操作油門、腳煞與倒車，A / D 轉向，Shift 加速，空白手煞。Y 切人稱，P 地圖，徒步 Z 換肩、Tab 輪盤。保留原有 E 功能。首次接管滑鼠不出彈，失焦、開選單與離座要釋放輸入。
2. 駕駛武裝車時以滑鼠水平和垂直追蹤，左鍵開火，按住右鍵精瞄。坦克用 R 切主砲與同軸機槍。武裝直升機與飛行機車保留鎖定，按住 L 或右鍵瞄向可鎖目標，確認鎖定後左鍵發射，既有 X 操作可沿用。武裝直升機有第二席槍手時保留座位分工，單人駕駛可操作。
3. 畫面中心是觀察方向。另看砲位追蹤、極限、遮蔽、冷卻、剩彈與命中回饋。車體轉彎不強行拉回視野。全轉砲塔用世界方向補償車體，追蹤期間有速度限制。飛機的固定掛點只作小角度修正，超過弧度要轉機身。砲口線受阻時會收回並禁止射擊。
4. 依 47 款既有目錄辨識 8 款掛載武器，詳見量測明細。其餘車、船與運輸工具未虛構新增武器。每個掛點與管口共享局部座標，依車架 YXZ、俯仰、懸吊與後座換算。伺服器重算方位、彈量、間隔、遮蔽與傷害，客戶端只預播發射效果並依序號去重。直擊與範圍傷害分開，保留玻璃、掩體、乘員與出警處理。

| 遊戲裝備 | 搭載 | 彈匣 | 間隔 s | 換匣 s | 遊戲初速 m/s |
|---|---|---:|---:|---:|---:|
| 主砲 | 坦克 | 6 | 1.85 | 4.8 | 94 |
| 機砲 | APC、飛隼 | 18 | 0.23 | 2.8 | 124 |
| 旋轉機砲 | 武裝直升機、垂直起降戰機 | 42 | 0.10 | 2.5 | 173 |
| 車載機槍 | 軍用越野車、坦克副武器 | 60 | 0.104 | 2.6 | 190 |
| 火箭 | 隱形戰機、流螢飛行機車 | 8 | 0.78 | 3.25 | 59 |

坦克、APC、軍用越野車三者水平全轉，角速上限各為 1.35、2.1、2.85 rad/s。坦克俯仰 −0.145 到 0.55 rad，正面下限 −0.08。直升機左右 1.17，其餘固定掛點 0.14 rad。伺服器步進量化可能使實際射擊間隔稍長。

### 離線測試結果

- 47 款各自以單一訪客觸發交付、到交付點、登乘、啟動與轉向。八款武裝車逐一測移動射擊、精瞄、正前方靶、撞車、撞柱、撞牆、防護、耐久歸零續駛、離座重登、回收重召。地面三款的貼牆組均 0 發。逐款射擊和扣血在量測明細，原始結果在 evidence/art/fleet.json。模擬操作直接送觀察角與按鈕狀態。
- 基礎傷害 40 時，依普通／爆炸／重擊／碰撞排列，坦克耗損 1／8／21／6，APC 為 5／17／28／14，軍用越野車為 16／29／35／28。坦克碰轎車一組為 1 對 30。區分六個倍率，沒有用車損降低引擎、煞車或抓地，歸零也不強制離座。
- 追蹤轉動中最大角差 0.090566 rad，收斂後 2.11 × 10⁻⁸ rad。無遮擋且可收斂的幾何對準個案中，準星與預測線交點最大差約 1.14 × 10⁻¹³ m。這不能代表移動目標、鎖定後導引、受限或遮蔽時的命中精度。另測正側後、遠近、斜坡、倒退、瞄準切換與導引。模型座標掃描包含 1,016 個主掛點姿態與 121 個同軸姿態，公差 10⁻⁶ m。詳見 test/mount-art.test.js、test/solo-ballistics.test.js 與 evidence/coax.log。

## 物理、預測及穿模

引擎權威以 30 Hz 步進，顯示與封包到達不一定對齊。陸車把表面、坡度、車角旋轉、拖架鉸接與平移納入同一組細分步進，依最大外緣行程每 0.32 m 分段。預測只修改自己的副本，碰撞速度、倒桿、推開道具與阻塞的行人使用相同條件。分段有取樣間距，沒有對任意無限薄面給出數學保證。

- 車表保留質量、軸距、前軸靜載、橫向抓地與轉動慣量。tank／apc／military／armored 重心依序 0.82／0.91／0.79／0.92 m。rack 為舵量變化速率，機車 7.35、性能車 7.12，其餘依軸距限於 4.15 至 7.4。lock 為最大轉角係數，corner 為入彎響應調整，rise 為扭矩建立時間。各車轉向、半徑、煞停、乾濕滑移見明細。部分直線和低速指標未變，不能推論所有項目都有改善。
- 31 款陸車 × 8 種左右油門、加速、手煞、倒車組合。六種顯示頻率及兩側各一組細柱，基準 372 個穿透記錄，修後 0 / 372。量的是以前缺少碰撞的號誌支柱和配件，含高車初始有局部重疊的個案。補 100 根號誌支柱、350 組燈具與橫桿、44 件指示牌構件。靜態檢查 9,848 個符合條件的牆體中心，漏判 0。未涵蓋每條射線、每個表面或所有進入角度。
- 六段通行各 31 款。高架與反向窄道由各 6 款提升至各 31 款，橋、隧道、快速道路各 31 款。地下由 28 款增至 30 款，超高 semi 受淨高阻擋。修後 186 次試跑均無翻覆與框體殘留重疊。拖架高度及傾斜另取坡面，防止沿用車頭高度。
- 25 m/s、快照間隔 333 ms、權威位置前移 8.23 m，在 60 Hz 下一個顯示步的位移由 8.645945 降至 0.515945 m。靜止 100 ms 案例仍是 0.1 m。23 m/s 撞桿後 200 ms 的預測與權威最大位置差由 4.790811 降至 0.014819 m。這些是特定受控輸入的結果。
- 連續離線行程用 apex 召喚交付後將訪客放在登車點，按一般輸入駕駛，保留路上車流與 NPC。由市區經高架、南港工業區、台北商港至松山空港，182.867 秒、峰值 42.84 m/s、15 個途經點，無撞擊事件，停妥下車。早期在 (−77.837, 5.502, −61.489) 誤撞高架下構件，改分層後通過。一次自動駕駛路徑在橋下駛入水，修訂途經點繞行西側匝道。詳見 evidence/dynamics/route-*.csv 及同名 JSON。

### 共改地點與重現

| 地點 x,z | 觸發與處理 |
|---|---|
| −102.85, −6.85 | 碼頭進出與號誌重疊。支柱與外觀共同移至 z = −7.65。 |
| −66.5, 39 | 攤位服務通道貼樹。移到 x = −67.05，樹幹保留直徑 0.38 m。 |
| 約 −293.04, 48 | 河濱跳台助跑線遇噴泉。整組與七塊頂板移至 x = −301。 |
| 938, 912 | 山區步道與看板柱重疊。步行端點改為 (939,905) 和 (941,917)，保留兩根柱。 |
| −3.65, −6.85 及 6.85, −3.65 | 高度約 4.635 m 的路口橫桿。飛行機車及武裝直升機起飛需查上空淨距。 |
| 高架、停車場、塔樓 | 權威與預測分開判斷橋上橋下，地下入口在實際限高位置判定。塔樓以實際底座建立空間索引，分區載入仍繪製原始樓體及上層。 |

這些位置已向主線說明。整合前須對照最新地景，若主線有新配置，沿用新設計重新取樣。不要整檔覆蓋世界生成。

## 牛來動作與跳躍

- 保留頭臉、毛髮、雙角、身材與 24 件裝備。用移動距離和局部方向驅動相位、支撐腳與重心。腳掌前後取樣地面，經髖、膝與踝補償坡度，腳步與著地共用時機。胸肩、持槍手、下肢與耳腹次級動作分層，鏡頭與骨架分離。調整換肩時牛角上方餘裕、倒地頸部與斜坡接觸。
- 14 組路線 × 6 種更新率，前後各 18,612 幀。60 Hz 連續接地時每幀滑動 P95，前進 52.803 → 小於 0.001 mm、斜走 41.057 → 1.121、轉向 50.575 → 8.538、急煞反向 19.421 → 11.621、坡道 102.679 → 3.723。仍有殘餘滑移，急煞反向最大 31.166 mm。詳見 evidence/ox/{before,after}.csv 和量測明細。裝備及抓握由 solo-ox-hands、solo-ox-motion、weapon-rig、kinematics 等測試量測。
- 跳鍵邊緣與已發送輸入分開，延遲快照不能先消耗未送出的起跳。重播依確認序號和到達時相，空中用拋物線最高點區分同一跳的相位差與真實高度差，落地不重新提起。車頂按上一步高度判定下落接觸，走離後恢復重力。
- 15／24／30／60／90／120 Hz、0／100／305 ms 往返延遲，含抖動、丟包及 142 ms 突發長幀，每組兩跳。起落次數或下墜反向異常 16 / 36 → 0 / 36。最大垂直拋物線殘差 0.70365 → 0.04863 m，修後最高約 1.223 m，取樣上升速度峰值 6.342 m/s。最長幀的實際移動含正常行進，不能把全部視為校正。每幀位置、垂直速度、體力、輸入確認與動作在 evidence/jump/{before,last}.csv。

### 仍未通過的命中測試

`test/human-parts.test.js:27` 要求站姿正前方第一個可見表面與命中體距離差小於 25 mm。在 0、1.7、−2.85 rad 三個朝向對八區重測，原版與專項版相同。y = 1.37 先碰到 ox-face，頸部判定深約 197.154 mm。腹、大腿、足部差距另有 43.328、42.812、46.692 mm，測試在頸部就停止。原始資料在 evidence/old-render.log 與 evidence/ox/standing-contacts.csv。

第 5.4 節明訂保留命中體，既有 solo-ox-motion 也要求耳角外緣不算命中。未以擴大命中體、壓扁牛鼻、隱藏外觀或改測試門檻製造通過。須由主線協調美術外輪廓與舊站姿測試的量測面。另一項原版拳頭舊名稱測試已改檢查實際父節點、掌與拇指，沒有放寬距離標準。斜坡倒地由基準的 −64.74 mm 穿入改善到舊測試容許範圍，牛來與奶蛙皆通過。

## 單人瀏覽器與同畫質效能

使用同一台機器右側內建瀏覽器，127.0.0.1 兩個獨立連接埠，訪客不存進度，單人私房。畫布 1280 × 800、mid、DPR 1.5、多雲。未調低畫質、刪場景或減少人車。四條路線各跑兩次，基準以 before-*-2、最終以 after-*-4 比較，這 16 筆皆為前景、單一訪客並完成，排除另行錄影。每筆皆從新頁啟動。兩版使用同一操作腳本，基準缺少新武器事件。各路線獨立計算低分位，表中列八筆的範圍，計數欄為合計。

| 指標 | 基準 | 最終 |
|---|---:|---:|
| 平均 FPS | 59.860–60.003 | 59.860–60.003 |
| 1% Low | 48.701–59.477 | 48.701–59.524 |
| 0.1% Low | 20–59.172 | 20–59.524 |
| P95／P99 幀時間 ms | 16.8／16.8 | 16.8／16.8 |
| 最長幀 ms | 50 | 50 |
| 超過 33.3 ms 幀數 | 2 | 1 |
| 單趟 JS 堆峰值 MiB | 185.8–472.3 | 161.1–488.6 |
| W 至首次可見位移送繪 ms | 5.6–55.4 | 5.2–45.6 |

- 最終坦克第一趟第 2 筆幀距 50 ms，當時還有 29 個分區待建，在 4.3 秒左右首次主砲冷卻前。兩趟各三發。第二趟最大 33.3 ms。早期 after-armor-1-a8cf43 有 100 ms，after-jump-1-e46b78 有 83.4 ms，均保留供查核。這些資料不足以歸因於武器。沒有展開夜市歷史長幀專案。
- 高架 0.1% Low 從 57.143–59.172 降至 39.841–56.022，峰值堆記憶體也稍高。共用幾何、批次履帶塵霧、常駐索引與近場篩選已使用。兩趟樣本不足以證實所有尾端幀時間穩定，也不能證實 GPU 或整機記憶體降低。首次生成、連續換車、重生和每種武器的獨立成本未逐項分離。
- 以 trace.local 最終兩趟逐幀位置的相鄰差取最大，坦克 0.274 m、連彎 1.029 m、高架 2.126 m、跑跳 0.187 m。若用前幀速度外推並扣除正常移動，這四項的最大殘差約 0.007、0.032、0.088、0.187 m，含真實轉向、起跳與著地。明細中的 drawResidualM 取另一個渲染採樣點，沒有徒步值。兩種殘差都非純伺服器修正，受控偏差另見物理與跳躍章節。
- 最終坦克兩趟在快速變更目標時，trace.local 的 trackError 最高 0.769 rad。這是有限速追蹤期間的瞬時差，和定點對準的誤差要分開看。

### 取證範圍

1. 電腦操作工具在內建瀏覽器進入單人訪客。手動流程首次點擊仍 6 發，W+D 同步加速與轉向至 HUD 約 19 km/h，左鍵主砲後剩 5，方向鍵轉視角顯示追蹤，Y 切人稱、R 換機槍、右鍵精瞄、左鍵持續射擊由 60 至 56，P 地圖、F 離座重登後主砲餘 5。伺服器側紀錄在 evidence/motion-browser/guest-1798379450704.jsonl。指標鎖定受內建瀏覽器限制，未完成實體滑鼠連續拖曳和八種逐車手動瞄準，滑鼠輸入另以 look 測試驗證。
2. 自動路線在真實畫布執行，輸入由本機腳本驅動。evidence/motion-browser/index.html 可離線播放及逐張查看，含戶外步態 81 張、室內跳射 81 張、坦克 94 張、牛來 13 視角及八款武裝各 7 視角，共 325 張。連拍約每 150 ms 取樣，另有實際逐幀 JSON，錄影批次不計入 FPS。最終坦克、飛行機車、開砲新拍分別為 bb56b2、1df419、074e3f，其他使用本次稍早拍攝。畫布擷取不含網頁 HUD。另有單人召喚和市區混合操作紀錄。
3. 完整跨區、所有車型撞擊、低幀延遲、武器姿勢與支撐腳數據為程式模擬，沒有真人評分。未驗證所有組合的逐一動態畫面、每種表面命中特效、真實裝置滑鼠手感或真實斷網重連。多人、壓力和八人長測維持暫停。早期跑既有離線測試檔時混入同一記憶體的多角色案例，含 summon 八個假角色、駕乘與戰鬥的雙角色資料。未啟動多人連線或額外瀏覽器用戶，未接觸正式資料，這些案例不計入兩輪單人回歸。

## 可重跑的本機指令

專項工作樹先安裝獨立相依套件，基準另以 git archive 取出固定 SHA 到 evidence/baseline 並獨立 npm ci。不要複製其他開發中的檔案。以下命令由專項根目錄執行，使用新的報告名稱，避免覆蓋原紀錄。瀏覽器操作前須另依當次授權確認，僅限核准的訪客頁。

```powershell
npm run build
node tools/world-bench.js evidence/baseline --check
node tools/solo-regression.js
node tools/solo-regression.js
node --test test/road-integrity.test.js test/mount-art.test.js test/solo-ballistics.test.js test/solo-mounted-fleet.test.js test/solo-ox-contact.test.js
$names='^(all chassis give|rear wheel lock|service brake|vehicle impulses|wall impulses|full throttle against|a zero-condition|all pole bases|combat and respawn|a stale stationary|human · impact determines|frog · impact determines)'
node --test "--test-name-pattern=$names" test/driving.test.js test/reconnect.test.js test/motion-network.test.js test/combat-fx.test.js
node tools/road-integrity.js evidence/baseline > evidence/dynamics/check-old.json
node tools/road-integrity.js . > evidence/dynamics/check-new.json
node tools/solo-passages.js . > evidence/dynamics/check-passages.json
node tools/solo-road-trip.js check
node tools/jump-audit.js . check
```

- 兩輪固定清單共 82 個檔案，每輪無取消、無跳過，程序如實以狀態 1 結束。五份新增專項測試 76 / 76 通過，詳見 evidence/targeted-final.log。補跑上述 12 個隔離案例兩次皆全通過，另計。原始紀錄 evidence/integration.log、round-1.log，修正後 retest-1.log、retest-2.log、extra-1.log、extra-2.log、coax.log、build-final.log。失敗的第一輪飛行機車已修正，登車第一人稱保留雙握把與地平線。
- 重建詳細報表時在獨立副本使用 `node tools/armed-audit.js`、`node tools/ox-contact.js --base`、`node tools/ox-contact.js`。這些命令有固定輸出名。前後版本的 tools/road-trials.js 需在各自有 vehicle-review 子目錄的目錄執行，留存 before-trials 和 after-trials。把兩版碰撞與路段 JSON 依 tools/motion-report.js 的命名存放，跳躍報告標籤用 before 和 last。保留原始資料時可直接用 `node tools/motion-report.js` 和 `node tools/motion-gallery.js` 重建。
- 本機啟動指令為 `node tools/world-bench.js evidence/baseline --port=4070 --out=evidence/motion-browser`。基準與本版依序用 127.0.0.1 的 4070、4071，路徑 `/?guest=1&solo=1&case=armor&sequence=jump,turn,road,armor,jump,turn,road&run=4`。錄影加 `film=1`，手動訪客使用 `case=manual&guest=1&solo=1`。勿用多人參數或對正式站量測。

## 主線衝突與整合順序

唯讀比較已提交的主線 `f5162bf3203cedcfb5758c4cff2dce556476d19f` 與專項功能提交。當時本機的 origin/main 指向 `b5067485a2ca313a4799bd96dd386ba4cea964d0`，未向遠端查詢或推送。主線有自己的後續工作，未將那些檔案複製進專項。本機 evidence/merge-check.txt 保留 `git merge-tree --trivial-merge` 預查，和實際整合器的分塊可能不同。

- 16 個共改路徑中，預查有文字衝突的檔案與區塊數為 `public/camera.js` × 1、`public/driver-prediction.js` × 1、`public/game.js` × 1、`public/locomotion.js` × 1、`public/motion.js` × 4、`public/rules.js` × 2、`public/stance.js` × 1、`public/utility-models.js` × 2、`sim.js` × 1、`tools/world-bench.js` × 8。
- 另需做語意核對的共改檔案為 `public/driving.js`、`public/hud.js`、`public/sfx.js`、`public/view.js`、`public/world-sectors.js`、`street-life.js`。最後整合應以主線當下狀態重新比較。

1. 主對話先保留最新乾淨主線的 SHA，在專門整合分支逐項套用功能提交，再取兩份文件。若已經套用，先查差異避免重複。不要以整份檔案覆蓋主線。保留士林各櫃台、行人與店員、24 武器輪盤、加速射擊的分數冷卻、fireInterval、missileInterval、既有觸發序號、重裝與出警門檻。
2. 保留 walk-timing、已確認區間、部分輸入、放開與轉向邊緣、記錄和重播的等長步進。特別是 walkBody 在 allowWater 之後，主線多了 approach 布林，專項多了 previousY 數值。要分開傳遞，對照 locomotion 呼叫處的 approaching 和 from，避免把 true 當高度。保留跳躍按鍵、拋物線與車頂接觸。
3. 保留主線 f5162bf 的 S 踩停、再按倒車、慣性、軸荷、懸吊與煞車，合入本版掃掠、接觸代理與裝甲。不重複累加煞車平均行程、回正或預測積分。重播長按 W+A/D、Shift、手煞、連續左右與放開再按 S。再驗 31 車、六段、飛行起降和相機。
4. 對齊 HUD、主準星居中、主動瞄準才越肩、上下車、自由觀察、P/M/Y/Z/Tab、第一點安全、靜音及減震。保留所有真人角色使用牛來，NPC 奶蛙、模型裝備、死亡重生、商店任務、金錢、車庫、召喚與改裝、12 區地圖、A8 步入展示、機場港區和自然景觀。保留多人通訊與伺服器權威，不啟動多人測試。
5. 重新建置、重跑最新主線適用的單人清單與此處兩輪回歸，在獲准後再做同畫質本機畫面驗收，釐清站姿命中舊案及長幀。由主對話決定驗收是否達標，只有主對話可統一更新原私人 GitHub 和 Render 免費站。
6. 回退時若尚未完成合併，只在該次隔離整合工作樹依所用方式中止未完成的合併或挑取。已提交則在整合分支對實際整合提交建立反向提交，按新到舊回退，若為合併提交須先確認主線父節點。重跑建置、單人、存檔讀取與基本召喚，再由主線依原發布方式處理。無資料庫遷移，勿重設主線、覆蓋個人存檔或強推。

## 檔案逐一說明

| 路徑 | 目的 |
|---|---|
| `public/camera.js` | 車載精瞄視野與砲座視點，換肩避角，遠端砲台短弧插值。 |
| `public/city.js` | 號誌視覺跟著共用座標。 |
| `public/craft.js` | 機腹掛架、機砲旋轉與機身動畫。 |
| `public/driver-prediction.js` | 快照時相、接觸副本、封包缺口與校正位移限制。 |
| `public/driving.js` | 重心、轉向、扭矩與碰撞高度、橋墩淨空。 |
| `public/first-person.js` | 第一人稱手部與步態協調。 |
| `public/fleet-craft-art.js` | 飛行載具的分型掛架和實體槍管。 |
| `public/fleet-crew.js` | 站台候車者優先，避免路過 NPC 搶滿上車位。 |
| `public/game.js` | 掛載輸入、座位切換及清理、射擊預播去重與裝甲消息。 |
| `public/gunnery.js` | 八種砲座、轉速、俯仰限制、視差與遮蔽。 |
| `public/hud.js` | 操作提示、就緒、精瞄追蹤與耗損回報。 |
| `public/locomotion.js` | 跳躍離地與基於上一高度的移動接觸。 |
| `public/look.js` | 登車對齊既有砲軸，保留頭盔儀表角度與自由觀看。 |
| `public/map.js` | 橋面分層、河濱樹木與新碰撞登記。 |
| `public/metropolitan.js` | 噴泉整組避開河濱助跑線。 |
| `public/motion.js` | 未確認輸入、起跳邊緣、彈道相位與落地校正。 |
| `public/mount-art.js` | 砲塔、砲盾、裝甲分件、原創標誌、主副砲後座與瞄準。 |
| `public/mount-data.js` | 共享樞軸、掛載點、管長與副槍位置。 |
| `public/ox-body.js` | 牛來身體與次級動作的模型支援。 |
| `public/people.js` | 步態應用、持物姿態、表情連動與斜坡倒地。 |
| `public/road-fixtures.js` | 號誌、路牌與樹幹的常駐碰撞形狀。 |
| `public/road-step.js` | 坡面、分段掃掠、倒桿、拖車與街道動態接觸。 |
| `public/rules.js` | 車頂可站面、下落高度、移動與射線共用規則。 |
| `public/sfx.js` | 依車載武器類別產生差異化聲效。 |
| `public/sky-collision.js` | 塔樓實體基座與原始樓層對應。 |
| `public/stance.js` | 足底取樣、支撐、骨盆、關節與持械姿勢。 |
| `public/summon-sites.js` | 召喚退場空間、起飛與加速淨距檢查。 |
| `public/utility-effects.js` | 同批次履帶揚塵、排氣與行駛特效。 |
| `public/utility-field.js` | 軍用越野車頂武器。 |
| `public/utility-heavy.js` | 重裝車車體與砲塔分件。 |
| `public/utility-kinematics.js` | 拖架車體和坡面高度取樣。 |
| `public/utility-models.js` | 套用瞄準、同軸槍、履帶與拖架姿勢。 |
| `public/utility-running.js` | 左右獨立履帶、驅動輪與負重輪。 |
| `public/view.js` | 場景瞄準射線、掛載武器特效與本機接地回饋。 |
| `public/world-sectors.js` | 分區基座共用碰撞，保留上層原設計。 |
| `mounted-guns.js` | 伺服器砲座驗證、發射、玻璃、護甲與命中確認。 |
| `recovery.js` | 恢復時清除舊開火邊緣。 |
| `sim.js` | 權威車體步進、彈道、鎖定、爆炸避重複扣血與乘員保護。 |
| `street-life.js` | 山區步行線繞過看板支柱。 |
| `summon-system.js` | 同場回收及重召保留掛載彈藥與冷卻。 |
| `test/kinematics.test.js` | 用現行牛來剛體節點驗證手部。 |
| `test/mount-art.test.js` | 掛點世界轉換、自遮蔽、雙履帶、揚塵、同軸副槍。 |
| `test/road-integrity.test.js` | 轉向、碰撞、位置校正、橋下與起飛淨距。 |
| `test/solo-ballistics.test.js` | 單人砲口、遮蔽、座艙、傷害、連跳和車頂。 |
| `test/solo-mounted-fleet.test.js` | 全目錄交付與武裝車生命週期驗證。 |
| `test/solo-ox-contact.test.js` | 接地、滑動、手部與持械調校界限。 |
| `tools/armed-audit.js` | 輸出車種、射距、損傷與召喚明細。 |
| `tools/jump-audit.js` | 可重播的單人延遲、抖動、長幀與跳躍軌跡。 |
| `tools/motion-gallery.js` | 將單人畫布與逐幀 JSON 串成離線驗收頁。 |
| `tools/motion-report.js` | 從本機原始紀錄產生可追溯的量測表。 |
| `tools/ox-contact.js` | 各方向、坡面及頻率的足底接觸與滑動 CSV。 |
| `tools/road-integrity.js` | 版本對照、轉向、碰撞、位置偏差與地圖巡查。 |
| `tools/solo-passages.js` | 逐車六段地形通行測試。 |
| `tools/solo-regression.js` | 限定離線和單人測試清單，傳回非零失敗碼。 |
| `tools/solo-road-trip.js` | 單一駕駛連續跨區、停車與下車重播。 |
| `tools/world-bench.js` | 分離前後測與手動單人訪客，記錄前景幀資料和動作影像。 |
| `docs/handoff/vehicle-motion-metrics.md` | 實測明細與逐車對照。 |
| `docs/handoff/vehicle-motion-overhaul.md` | 版本、使用方式、證據範圍、衝突與回退。 |
