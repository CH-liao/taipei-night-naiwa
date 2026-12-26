# 台北夜線｜奶蛙世界

[開啟遊戲](https://taipei-night-naiwa.onrender.com/) · [伺服器健康狀態](https://taipei-night-naiwa.onrender.com/healthz) · [Render 管理](https://dashboard.render.com/web/srv-dcnq0qui0phs73bvbi80) · [私人原始碼](https://github.com/CH-liao/taipei-night-naiwa)

這是桌面鍵鼠遊戲，需使用支援 WebGL 2 和 WebSocket 的瀏覽器。地圖是原創縮尺街區，設有西門商店街、信義廣場、大稻埕和河濱高架。只有連線玩家使用人類造型。每間房初始有 59 隻奶蛙和 31 輛車，最多 8 名玩家。

## 進入城市

1. 輸入暱稱，按「快速加入」進公開房，或選「建立私人房間」。
2. 點左上角房號或按 I，複製本房連結給朋友。朋友開啟連結、輸入暱稱並按加入。也能在主畫面輸入六位房號。私人房靠房號辨識，持有連結的人均可加入。
3. 第一位玩家從西門「蛙好便利店」門前出發。腳邊有手槍，按 E 撿起。沿店面往東走到「夜線軍需」購買武器、彈藥或護甲。按 M 查看位置。
4. 第一次按快速加入、建立私人房、邀請加入或輸入房號確認時會同步請求全螢幕。瀏覽器若拒絕就用視窗遊玩。Esc 或左上縮小圖示可退出，再次加入或自動重連不會強制重開。設定中可手動切換。按一下街景即可用滑鼠轉向。**左鍵同時會攻擊**。想先環顧可用右鍵或方向鍵。若瀏覽器限制鎖定游標，按住右鍵拖曳。
5. 在櫃檯按 E 開商店。搶劫時按「發動搶劫」並留在店內 4 秒。成功可得 650，冷卻 45 秒。去大稻埕可以穿過茶貨棧，西門及信義等地有可供路人歇腳的長椅。

## 什麼情況會出警

右上角的星數記錄通緝。普通打架、搶車、搶劫和零星開槍只留下紀錄，累計星數本身不會出警。平時一名奶蛙巡警在街上巡邏，其他警力待命。只有下列大規模槍戰會出警。

- 計算最近 18 秒、該次開槍地點 45 公尺內的玩家槍擊。命中須實際扣減角色生命或護甲，同一槍命中多次仍只算一次。近戰、投擲物、車輛衝撞和警方射擊都不算。
- 多人須至少 2 人各開 6 槍、各命中 2 次，合計至少 45 槍且首尾間隔至少 6 秒。單人須至少 75 槍、6 次命中，首尾間隔至少 8 秒。
- 只有合格射手會看到「警方介入」倒數。停火 8 秒或離開事發區域即解除該次追捕，其他玩家不會因站得近被通緝。

移動會用伺服器確認的輸入序號重播尚未處理的輸入，並逐幀修正誤差。玩家按實際移動距離擺腿。出手預備動作在本機立即播放，槍聲、後座、命中點、傷害和擊倒依伺服器事件顯示。可在設定中靜音及減少鏡頭晃動。

| 按鍵 | 操作 |
| --- | --- |
| W A S D、Shift、Ctrl、空白鍵 | 移動、衝刺、蹲下、跳躍翻越 |
| 左鍵、右鍵、Q、左 Alt | 攻擊或連擊、瞄準或格擋、重擊、閃避。成功格擋後可立即反擊 |
| 1–8、Tab、R、G | 徒手、短棍、手槍、衝鋒槍、霰彈槍、步槍、精準步槍、震爆球。Tab 開清單，R 裝填，G 丟棄 |
| E、F、Shift + F | 商店或拾取、上下車或共乘、搶駕駛座 |
| 駕駛 W S A D、空白鍵、V | 加速、煞車倒車、轉向、手煞車。高速翻車會離車，原駕駛走回車旁按 V 扶正 |
| M、I、Esc | 城市地圖、複製邀請、音量與靜音、畫質、滑鼠靈敏度、全螢幕、減少晃動、效能資訊 |

角色倒地後玩家等 4 秒在同房重生，接著有 3 秒出生保護，主動攻擊會解除。奶蛙等 10 秒以相同身分回來。斷線時伺服器保留玩家約 15 秒供網頁自動重連，房主離線後移交給仍在線的玩家。重新整理會建立新連線。房間、金錢和物品保存在記憶體，最後一人離開約 20 秒後清除。重啟或部署會中斷舊房間。

## 在本機執行與測試

使用 Node.js 22 以上版本與 npm，在專案目錄依序執行以下命令。PowerShell 若限制 npm.ps1，可用 npm.cmd。

```sh
npm ci
npm test
npm run build
npm start
```

瀏覽 [本機遊戲](http://127.0.0.1:3030/)。修改任何程式後重新建置並重啟伺服器。測試自行建立迴路 WebSocket 服務，不依賴正式站。只對自己管理的服務執行以下正式站驗收。測試會開短期私人房，包含 8 客戶端連線、滿房拒絕與跨房檢查。

```powershell
$env:GAME_URL='https://taipei-night-naiwa.onrender.com'
node --test test/online.test.js
Remove-Item Env:GAME_URL
```

- `test/online.test.js` 以獨立 WebSocket 連線取得手槍，對準西門店員，逐次核對兩邊的傷害事件、HP、受擊、倒地、重生和執法狀態，另測商店、PvP、共乘及重連。
- `test/sim.test.js` 控制模擬起始位置測八種職業、座位、載具、近戰、牆壁、武器、警察、搶劫與重生。車窗允許射線通過，車身和屋頂會擋住射線。
- `test/shape.test.js` 用蒙皮後骨架對照命中區域，包括眼睛、手指、腳尖、座位和握把。`test/map.test.js` 檢查街區與載具。`test/sync.test.js` 比對完整模擬和差異封包。
- `test/combat.test.js` 用隔離場景驗證八種職業配四種攻擊，逐封包對照兩個解碼端。另以三路獨立 WebSocket 實測重火力、出警、停火退出與旁觀者。
- `node tools/full-room.js` 建立 8 個程式客戶端持續同房，預設 180 秒。可用 ROOM_SECONDS 指定 10 至 600 秒。未設定 GAME_URL 時只在本機測試。輸出包含共同時間步、事件、延遲及每人流量。
- 在有 Git 歷史的專案執行 `node tools/walk.js`，依序開啟終端機列出的兩個本機網址，各建一個私人房間。用一樣的伺服器、50 ms 單向延遲、不同版本前端比對步態。停止測試後關閉頁面和該程序。效能選項的首頁首幀從導覽起算，進房從按鈕操作起算，終點均為完成首次繪製指令。JS heap 只在有提供估計值的瀏覽器顯示。
- `node tools/photos.js` 啟動獨立的本機驗收工具。在瀏覽器開啟終端機所列的本機迴路網址，使用正式模擬和 3D 渲染程式重播兩名程式玩家的輸入。鏡頭跟拍現場角色，以 1280 × 720 記錄無 HUD 的遊戲畫面和 WebM，另存遊戲合成音軌與音效檢查 PCM（44100 Hz，單聲道，16 位元小端序）。pose- 開頭的檔案是另外指定動作的造型檢查。工具輸出在忽略提交的 `evidence` 子資料夾。每次重拍要重啟工具。這些工具不部署到公開服務。

## 程式位置

| 檔案 | 調整方式 |
| --- | --- |
| `sim.js` | 在 World 建構子調整 walks 中每條路線的 count。地圖的 shops 決定店員，routes 決定車流與司乘。警察及增援共用同一個 NPC 建立函式。新增角色後一併更新測試 |
| `public/frog.js` | 調整身體輪廓、眼圈、嘴巴、材質、帽子、背心和骨架。各職業共用近遠景幾何，單一角色用一個蒙皮網格 |
| `public/shape.js` | frogPose 計算動作關節，frogParts 使用相同姿勢計算分區橢球。改身材或動作時一併檢查命中體、FROG_RADIUS 與握把 |
| `public/rules.js` | 武器數值、車輛與座位、角色移動及射線判定。車損和翻覆採用遊戲化物理 |
| `public/map.js`、`city.js`、`cars.js` | 調整共用地圖碰撞、路線、商店、城市幾何、街燈和載具。商店、茶貨棧、指定通道及停車區等開放空間可進入 |
| `public/game.js`、`view.js`、`people.js`、`hud.js`、`sfx.js` | 控制與預測、視角與插值、真人角色、介面和 Web Audio 合成音效 |
| `server.js`、`network.js`、`public/sync.js` | HTTP、WS、分房、心跳、動作驗證與同步。每秒 30 步，每秒 15 次更新，首次或壅塞後送完整狀態。用戶端只上傳輸入與操作，伺服器判定傷害和獎勵 |

## 更新與部署

正式服務使用 Render 的新加坡區 Free Web Service。先跑測試和建置，檢查 `git status`，只提交遊戲相關檔案，再 `git push origin main`。目前服務追蹤 main，新提交會自動部署。在管理頁的 Events 和 Logs 看建置與執行狀態，必要時用 Manual Deploy 重新部署最新提交。既有服務已建好，無需再從 render.yaml 建第二份。

服務監聽 0.0.0.0 和 PORT，建置使用 `npm ci && npm run build`，啟動使用 `npm start`。以 /healthz 的 revision 對照 `git rev-parse --short=8 HEAD`，並從公開 HTTPS 網址連入同源 WSS。公開伺服器只提供遊戲網頁、樣式、打包程式、Three.js 授權、健康端點與 WebSocket。

依 [Render 免費限制](https://render.com/docs/free)，連續 15 分鐘沒有接收流量的免費服務會休眠，再次造訪可能需要等待。參考 [Web Service](https://render.com/docs/web-services)、[WebSocket](https://render.com/docs/websocket)、[串接 GitHub](https://render.com/docs/github) 及 [GitHub 儲存庫說明](https://docs.github.com/en/repositories/creating-and-managing-repositories/about-repositories)。

## 素材來源與授權

- 奶蛙造型依使用者提供的角色圖片，以程式建立網格。歪頭、托腮、摸肚子、指人笑、仰頭捧腹笑等參考指定姿勢，時序、走跑、反應、駕車和戰鬥為本遊戲原創程序動畫。沒有上傳參考截圖、外部模型、影片、音樂或私人資料。角色權利歸原權利人，本專案沒有另行查得第三方角色的再授權文件。
- 城市、商店、載具、人類、遊戲武器、材質、招牌、圖示及反應音效均以本專案程式建立，使用系統字型。無背景音樂。
- 依鎖定套件和隨附授權檔，使用 [Three.js 0.188.0](https://github.com/mrdoob/three.js/blob/dev/LICENSE)、[ws 8.23.4](https://github.com/websockets/ws/blob/master/LICENSE) 及 [esbuild 0.28.2](https://github.com/evanw/esbuild/blob/master/LICENSE.md)，均為 MIT。前端含 Three.js，完整授權隨建置輸出於 /credits.txt。其餘兩項分別用於伺服器及建置，授權隨 npm 套件提供。
