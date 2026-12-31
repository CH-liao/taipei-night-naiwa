# 台北夜線｜開發手冊

[回首頁](README.md) · [玩法與按鍵](PLAY.md)

## 在本機執行與測試

使用 Node.js **22.13.0 以上**版本與 npm。以下指令適用於專案目錄中的 PowerShell。先清除目前終端機的 `GAME_URL`，確保測試走本機迴路。WebSocket 測試會自行建立所需的服務。一般本機開發不需要設定 Redis 連線或簽署金鑰。

```powershell
Remove-Item Env:GAME_URL -ErrorAction SilentlyContinue
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd start
```

預設網址為 [本機遊戲](http://127.0.0.1:3030/)。用 `PORT` 可更改連接埠，設定 `GAME_HOST` 為 `127.0.0.1` 可限制只接受本機連線。修改程式後，按 Ctrl + C 停止服務，再重新建置並啟動。其他終端機也要確認 `GAME_URL` 未設定才會使用本機測試服務。

### 分項驗證

```powershell
node --test test/arsenal.test.js test/entry.test.js test/fleet.test.js
node --test test/garage.test.js test/facilities.test.js test/city.test.js
node --test test/flight.test.js test/craft-art.test.js
node --test test/hud.test.js test/throwables.test.js test/throw-art.test.js test/profile.test.js
node --test --test-name-pattern "browser identities" test/online.test.js
node --test --test-name-pattern "showroom|airfield" test/online.test.js
node --test test/online.test.js
node tools/full-room.js
```

| 項目 | 檢查範圍 |
| --- | --- |
| 輪盤與戰鬥 | `arsenal` 驗證八方向選擇、取消、彈著、後座與飛行中投擲物。`sim`、`combat` 驗證九種奶蛙職業、四種攻擊、受擊與重生，並以兩份解碼狀態比對同步 |
| 投擲物 | `throwables` 驗證兩種投擲物的購買、補充、丟棄、取消、反彈、遮蔽與兩端傷害。`throw-art` 檢查手臂動作、軌跡、音效與特效 |
| 介面與存檔 | `hud` 在 Node 中以模擬的網頁元件驗證選單、儲存重試、滾輪切換、餘量與售價。`profile` 以獨立的記憶體 SQLite 資料庫測試簽署備份恢復、身分隔離和版本優先順序 |
| 場景與道路 | `fleet`、`driving`、`cars`、`glass` 驗證車流、性能、輪胎與撞擊、座位和破窗。`map`、`city` 檢查路網、燈光、倒桿與展間 |
| 車行 | `garage` 驗證售價、同時購車、避免重複扣款、駕駛權、重連與維修。`facilities` 檢查六個看車點、交車空間、機場與碼頭通行 |
| 飛行與航行 | `flight`、`craft-art` 檢查起降、共乘、航道、座艙、重生、遮蔽、鎖定、攔截及兩端傷害同步 |
| 人物與連線 | `shape` 比對蒙皮骨架和命中區域。`impact`、`people`、`client`、`input`、`jump`、`camera`、`entry`、`render` 驗證人物動作、命中、按鍵、起落、鏡頭和全螢幕。`reconnect`、`sync` 檢查斷線與差異封包 |

`test/online.test.js` 使用獨立 WebSocket 連線，涵蓋八人滿房與跨房隔離、店員逐槍扣血和重生、三人出警與旁觀、玩家對戰、跳射、搶劫、共乘、破窗和撞倒電桿。

- `browser identities` 建立兩份獨立的瀏覽器身分，驗證同時開啟的訪客分頁、投擲取消、兩端反彈與爆炸、軍需補購、改名換房、斷線和舊進度拒絕。未設定 `GAME_URL` 時，測試使用記憶體內的 SQLite，不讀寫玩家的本機存檔。
- `showroom|airfield` 分別從出生點走進車行購車並重連，以及走到機場、起飛、失去並重獲鎖定、核對兩端飛彈與傷害。

`node tools/full-room.js` 建立 8 個程式客戶端持續同房，預設 180 秒。可用 `ROOM_SECONDS` 指定 10 至 600 的整數秒數。輸出包含共同時間步、事件、延遲及每人流量。

用 `node --test test/starter.test.js test/vitals.test.js` 核對新舊進度、空欄、補彈上限、各職業要害和一般部位對照。線上測試另用兩端觀察普通扣血、一擊擊倒、護盾及玩家頭部加成。

### 舊版連線測試範例（停用）

以下指令只保留作為舊環境紀錄。請勿在備援站或目前的訪客站執行，連線測試請使用本機。

測試會建立短期私人房間，並以新的測試身分寫入該服務的存檔。結束時清除目前終端機的目標網址，避免後續測試誤連正式站。

```powershell
try {
  $env:GAME_URL = 'https://taipei-night-naiwa.onrender.com'
  node --test test/online.test.js
} finally {
  Remove-Item Env:GAME_URL -ErrorAction SilentlyContinue
}
```

### 本機畫面與效能工具

以下工具使用終端機列出的本機網址，請保持測試分頁在前景。預覽和重播會安排指定角色、物品或起始位置。要在瀏覽器以訪客進行短測，可在網址尾端加上 `?guest=1`，先確認主畫面顯示「訪客遊玩」。這個入口不讀寫原有個人進度或暱稱，測試結果也不會存檔。一般遊玩請用原網址。

- `node tools/pace.js --reaction --before` 與 `node tools/pace.js --reaction` 以提交 6e6df28c 和現版分別啟動本機環境。加入 `?case=pistol&frames=360&peers=8&run=1` 後建立私人房間。可改成 run、drive、steering。每方向模擬 40 到 60 毫秒延遲，依序轉送 TCP 串流。另七個連線在本機房間移動。執行 `node tools/reaction-summary.js` 檢查逐幀 CSV。槍聲時間是音訊程式觸發點，畫面時間是渲染提交點，實際裝置會再有延遲。
- `node tools/motion-replay.js --save` 產出不同幀率、延遲、漏包與障礙的記憶體模擬。`node tools/sync-load.js 0 15 20 30` 在本機比較舊協定與三種固定同步頻率。`node tools/full-room.js --timing --ack` 額外列出往返、發送、接收及輸入確認的中位數、p95、p99、最大值。預設為本機，若設了 GAME_URL 會連線該站，請勿用於其他人的服務。

- `node tools/pace.js --look` 的 `?case=free&run=1&frames=600` 記錄本機遊戲視角。F8 存檔。另有 swap、car、heli、wall、walk 等排演，選項見 tools/look.js。加 --before 使用 fb53be8f 的前後端。量測欄位僅供本機使用。
- `node tools/supply-audit.js --save` 驗證每個補給點。`node tools/world-fleet.js` 以八個本機訪客實測五輪召喚與駕駛。`node tools/world-endurance.js 1800` 執行半小時八連線混合測試。三者的紀錄存於 evidence/world-expansion。`node tools/world-bench.js <獨立基準目錄>` 限本機手動量測，4031 為基準、4032 為新版。測試房與特殊起點只存在於這些工具中。
- `node tools/convoy.js` 在本機建立隔離的記憶體資料庫和八條 WebSocket 連線。用 CONVOY_SECONDS=1800 可跑半小時，包含程式駕駛、飛行、戰鬥、進出房與個人進度驗證。此工具不測畫面幀率。
- `node tools/pace.js --preview` 啟用本機排演。在網址加 `?wheel` 後建立私人房間，檢查八向切換、誤射、視角、未持有武器與失焦取消。開一般預覽網址可用暱稱「車行驗收」「展示驗收」「試駕heli」「試駕jet」「試駕boat」或「試駕hoverbike」檢查場景。這些捷徑只存在於預覽版。
- 在有 Git 歷史的專案執行 `node tools/walk.js`，依序開啟 /before 和 /after，各建一個私人房間。用一樣的伺服器、50 ms 單向延遲、不同版本前端比對步態。停止測試後關閉頁面和該程序。效能選項的首頁首幀從導覽起算，進房從按鈕操作起算，終點均為完成首次繪製指令。JS heap 只在有提供估計值的瀏覽器顯示。
- 另開同一個本機工具的 /ride-before 和 /ride-after。以每秒 15 次的固定座位資料在瀏覽器渲染，分別量駕駛、乘客在直線及轉彎時的幀時間，以及鏡頭和座位的位移差。這項測試不連正式伺服器。
- /still-before 與 /still-after 使用 254987bf 和目前版本各跑 700 幀，量路人、車流、瞄準、蹲起與跳躍如何影響 55 公尺外的投影位置。只跑這兩頁可執行 `node tools/walk.js --still`。請保持測試分頁在前景。
- `node tools/pace.js --before` 和 `node tools/pace.js` 分別使用 499b3f7c 及目前程式的前後端。在內建瀏覽器依次開啟顯示的網址，按「建立私人房間」。每輪固定 1280 × 720，15 秒記錄進房、加入、移動、跳躍、射擊、混合的原始幀間隔及前端耗時。可在網址加 `?run=2` 選擇 1 至 99 的檔號，重用檔號會覆寫同版本結果，另加 `&crowd` 測 8 個連線。一般遊戲設定的效能面板也顯示原始幀間隔的 p95 及最長值。
- `node tools/pace.js --entry --before` 重跑 11f35fff，去掉 `--before` 跑新版。以 `?run=21&native` 記錄原生畫布。可選 `&window` 不請求全螢幕、`&quiet` 停用音訊啟動、`&menu` 不建立遊戲連線。時間點和事件欄位見 tools/entry.js。這些參數僅限本機量測。
- `node tools/photos.js --tour` 的 `/?drive` 依序重播封路甩尾、撞電桿、射破側窗，輸出逐步 JPEG、遊戲音效、靜音檢查和速度 CSV。`/?flight` 重播直升機和戰機起飛、快艇航行與飛行機車鎖定命中，輸出逐幀 JPEG、`flight.pcm` 與 `flight.csv`。重播使用固定模擬步長，評估效能請使用上面的即時量測工具。
- 同一工具的 `/?throw` 以震爆球和手榴彈分別重播準備、取消、投出、反彈和爆炸，輸出逐幀 JPEG、`throw.pcm` 與 `throw.csv`。
- `node tools/photos.js --tour` 的首頁使用 17 個固定相機位置及 11 款道路載具、4 款水空載具的前後視角輸出 1440 × 810 JPEG。第一次開啟時加上 `?video` 可同時輸出 6 款性能車展示 WebM。
- `node tools/photos.js` 啟動獨立的本機驗收工具。在瀏覽器開啟終端機所列的本機迴路網址，使用正式模擬和 3D 渲染程式重播兩名程式玩家的輸入。鏡頭跟拍現場角色，以 1280 × 720 記錄無 HUD 的遊戲畫面和 WebM，另存遊戲合成音軌與音效檢查 PCM（44100 Hz，單聲道，16 位元小端序）。pose- 開頭的檔案是另外指定動作的造型檢查。工具輸出在忽略提交的 `evidence` 子資料夾。每次重拍要重啟工具。這些工具不部署到公開服務。

## 程式位置

| 檔案 | 調整方式 |
| --- | --- |
| `sim.js` | `World` 管理角色、車流、商店、傷害、通緝和重生。`deliver` 檢查所有權、扣款及交車，`flightLock` 和 `boltStep` 處理鎖定、發射及命中 |
| `public/frog.js` | 調整身體輪廓、眼圈、嘴巴、材質、帽子、背心和骨架。各職業共用近遠景幾何，單一角色用一個蒙皮網格 |
| `public/shape.js` | frogPose 計算動作關節，frogParts 使用相同姿勢計算分區橢球。改身材或動作時一併檢查命中體、FROG_RADIUS 與握把 |
| `public/arsenal.js`、`public/rules.js` | 武器、物資、`fleetPrices` 售價、`roadSpecs` 與 `craftSpecs` 載具數值、座位、射線判定和可互動目標 |
| `public/throwables.js`、`public/rules.js`、`sim.js` | 預覽軌跡、反彈與爆炸特效。預覽與伺服器共用 `launchThrow`、`stepThrow`，扣除數量與傷害由伺服器判定 |
| `missions.js`、`public/contracts.js`、`public/navigation.js` | 車隊、委託、限時和報酬、主要道路導航及叫車 |
| `public/map.js`、`city.js`、`frontages.js`、`atmosphere.js` | 共用地圖碰撞、路線、商店、城市幾何和街燈。可進入商店、茶貨棧及指定通道 |
| `public/showroom.js`、`airfield.js` | 依地圖的 `garage`、`deliveries`、`airport`、`docks` 等資料建立車行、交車格、機場與碼頭 |
| `public/driving.js`、`cars.js`、`coach.js`、`bodywork.js`、`tracks.js`、`streetlights.js` | 道路載具動力、碰撞、模型與外觀、胎痕、倒桿 |
| `public/flight.js`、`craft.js` | 航行、起降、碰撞與目標選取，以及載具、座艙和飛彈模型 |
| `public/locomotion.js`、`motion.js`、`camera.js` | 共用移動、預測與校正、鏡頭跟隨、射線投影和遠端插值 |
| `public/game.js`、`view.js`、`first-person.js`、`mirror.js`、`people.js`、`recovery.js`、`hud.js`、`wheel.js`、`sfx.js` | 控制、視角與插值、真人角色、地圖與車行介面、武器輪盤和 Web Audio 合成音效 |
| `server.js`、`network.js`、`public/sync.js` | 每秒模擬 30 步。新版單房每秒同步 30 次，三房以上改為 15 次，回到兩房以內穩定 5 秒後恢復。若主機計時器在 2.5 秒內兩度落後至少兩步，或一次落後至少五步，同步會暫時合併成每秒 15 次，最後一次達門檻後至少 15 秒再恢復。舊版每秒 15 次。首次或壅塞後送完整狀態。其餘只送變更欄位。伺服器判定傷害和獎勵 |
| `profiles.js`、`public/game.js` | 伺服器管理個人存檔、同時寫入限制與簽章驗證。瀏覽器保存簽署備份，並在加入時一併提交 |

## 存檔服務與備份限制

[新版更新、單一寫入與相容維護模式](RELEASE.md) 說明各版本欄位、舊進度升級和失敗復原。已領開局物資的舊帳號只補 15 款新裝備，原有空欄和消費照舊。

- **本機單程序**在未設定 `PLAYER_REDIS_URL` 時使用 Node.js 內建 SQLite，預設檔案為 `progress.local`，可用 `PLAYER_DB` 指定位置。未另設簽署金鑰時，程式會在同一資料庫建立並保存它。請保留檔案供下次啟動使用，勿提交資料庫、備份或機密設定。
- **部署環境**以 `PLAYER_REDIS_URL` 連接獨立的 Redis 相容儲存服務，並以 `PLAYER_SAVE_KEY` 設定至少 32 個字元的固定簽署金鑰。這兩項由服務端環境提供，跨部署須保持簽署金鑰一致。`render.yaml` 只定義 Web 服務，另須設定存檔服務與環境變數。
- **本次補發** 以伺服器簽署的 `starterClaimed` 為準。舊版沒有可靠的領取標記，所有尚無標記的有效舊存檔，即使舊版曾拿過初始物資，也可補一次。以原本的瀏覽器設定檔正常進入遊戲即可。新進度首次建立就記為已領。領取與餘額一起寫入，成功後顯示補發通知。之後丟棄、消費、投擲或死亡造成的變動不會因重進補回。
- **身分與備份**由伺服器透過 HttpOnly Cookie 辨識瀏覽器，存檔以伺服器簽署的版本為準。瀏覽器的 `localStorage` 另留一份已確認的簽署備份。伺服器仍有紀錄時優先讀取伺服器版本，舊備份不能覆寫較新的紀錄。Cookie 與 Redis 存檔的有效期各設定為 365 天，分別在載入遊戲頁面與寫入存檔時更新。
- **免費方案的限制**是遊戲 Web 服務與 Key Value 各自運作。單獨重新部署、重啟或休眠 Web 服務會清空遊戲房間和本機檔案，已寫入獨立 Key Value 的紀錄則可繼續使用。若免費 Key Value 本身重啟，其記憶體資料會全部清空。詳見 [Render 免費方案](https://render.com/docs/free) 與 [Key Value 資料持久性](https://render.com/docs/key-value#data-persistence)。
- **伺服器紀錄已清空時**，須有原本的 Cookie、同一身分的有效簽署備份和相同的伺服器簽署金鑰，才可在儲存服務恢復可用後從備份還原。此時缺少伺服器端最新版本可供比對，無法完全防止舊版有效備份重放，進度可能回退。免費方案無法保證永久保存。

## 更新與部署

固定網址由彰化的 Google Cloud 主機提供訪客版。Render 新加坡服務僅作備援，自動部署維持關閉。發布前先跑測試和建置，檢查 `git status`。執行 `git push origin main` 只會更新原始碼，網站須另行發布並確認版本。

服務預設監聽 0.0.0.0 和 PORT，建置使用 `npm ci && npm run build`，啟動使用 `npm start`。以 /healthz 的 revision 對照 `git rev-parse --short=8 HEAD`，並從公開 HTTPS 網址連入同源 WSS。健康端點只回報 Web 服務與版本，存檔讀寫須另外驗收。

免費服務若已休眠，請等健康端點回應後再開始測試。休眠條件與額度請查 [Render 免費限制](https://render.com/docs/free)。另見 [Web Service](https://render.com/docs/web-services)、[WebSocket](https://render.com/docs/websocket)、[串接 GitHub](https://render.com/docs/github) 及 [GitHub 儲存庫說明](https://docs.github.com/en/repositories/creating-and-managing-repositories/about-repositories)。

## 素材來源與授權

- 奶蛙造型依使用者提供的角色圖片，以程式建立網格。歪頭、托腮、摸肚子、指人笑、仰頭捧腹笑等參考指定姿勢，時序、走跑、反應、駕車和戰鬥為本遊戲原創程序動畫。競選區使用玩家提供的頭像。角色權利歸原權利人，本專案沒有另行查得第三方角色的再授權文件。
- 城市、商店、載具、人類、遊戲武器、材質、招牌、圖示及反應音效均以本專案程式建立，使用系統字型。無背景音樂。
- 依 `package-lock.json`，直接相依套件 [Three.js 0.188.0](https://github.com/mrdoob/three.js/blob/dev/LICENSE)、[ws 8.23.4](https://github.com/websockets/ws/blob/master/LICENSE)、`@redis/client` 6.4.0 及 [esbuild 0.28.2](https://github.com/evanw/esbuild/blob/master/LICENSE.md) 的授權均為 MIT。前端含 Three.js，完整授權隨建置輸出於 /credits.txt。ws 和 Redis 用戶端供伺服器使用，esbuild 用於建置。
