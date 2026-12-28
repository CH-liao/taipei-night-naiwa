# 台北夜線　彰化訪客版發布

## 已安裝的工具

只限主線發布者。GitHub 仍由主線寫入，彰化經專屬唯讀部署金鑰拉取。Cloud Shell 的 `~/nightline-release` 只在操作員觸發時使用短效 IAP 連線，不監控推送、不用 Actions、不更動 Render。VM 以管理員擁有的 `/usr/local/lib/nightline-publish.py` 檢查、執行及回退。遊戲服務使用獨立動態身分。部署私鑰由 VM 產生，不能取出、貼到終端、傳給遊戲或放入 Git。撤銷時，僅在已獲授權後移除原私人庫的 nightline-tw-stage-readonly 部署金鑰。停機、撤銷或釋放雲端資源前，另行核對 DNS 和資料權限。

本機工具與雲端部署程式在遊戲提交之外維護。不要將任何未經審核的遊戲提交視為可以替換部署工具的指令。已安裝的 publish.py SHA-256 為 `e6b8ad477285589313217cee25d22b4e3874f6e545c987ad07d3249aa34ca624`。Cloud Shell 觸發器為 `b46392e50da85f969c04cb4964f3c6ec395ebd7eff54b32a1af71eab9efbe65a`。

## 每次發布前

1. 依 AGENTS.md 取得當輪的操作同意。檢查普通額度、無額外年費或用量風險，依 RELEASE.md 保護存檔。只可用原機訪客模式。禁止搬移帳號、正式進度或更動新加坡。
2. 固定主線完整 SHA，執行 `node build.js`、本機隔離單人回歸和 `python -B tools/changhua/rehearse.py`。依 AGENTS.md 指定測試程序的臨時目錄。提供帶有該 revision 和版本的 localhost 訪客頁給使用者。取得本人明確確認，若遊戲有變更就重新確認。已發布基準與試玩版皆要記錄完整 SHA。
3. 主線人工核對原 Google Cloud 專案仍為未升級免費試用，抵免與時間足夠且完全涵蓋費用。核對固定 IP、DNS、時間及原主機。記錄**實際查核**的 Unix 秒數。若不能確認，立即停止。核對 Render 的 autoDeploy=no、autoDeployTrigger=off 及 GitHub 私人和無另行觸發付費建置。操作員確認是必要步驟，工具不能自行判讀你是否已試玩或帳單是否會收費。
4. 在遊戲根目錄執行以下指令，填入對應值。完整 SHA 必須為 40 碼。試玩網址必須仍能存取。模式 publish 會執行非強制推送，核對遠端，輸出本次唯一要交給 Cloud Shell 的指令。若先前已成功推送同一 SHA，則跳過推送。

```powershell
python -B tools/changhua/ticket.py publish --approved <已核准完整SHA> --current <線上完整SHA> --release <16碼試玩版識別> --preview <本機試玩埠> --trial-checked-at <實際核對秒數> --render-off
```

5. 在原專案 Cloud Shell 執行輸出的一行 `~/nightline-release apply …`。查核後十分鐘內有效，時間不足則重新查核。這是透過受權管理員傳送的版本資料，沒有金鑰或授權能力，也不是獨立的電子簽章。只有原主線管理員可透過 Google 身分、IAP 與系統權限觸發。腳本核對原 VM、固定 IP、停機期限與保留餘裕。若只檢查線上版，改用 check，兩個 SHA 相同，不需 preview，不切換服務。
6. 確認 verified 和 VM 上的 /var/lib/nightline-publish/history.jsonl，並依規則核對遠端 SHA、健康與版本、實際遊戲資源及一次必要的訪客測試。自動公開驗收包含 WSS 訪客進出，人工補核可見畫面。勿用公開站壓測。若連線中斷先查程序、服務、結果日誌與版本，再決定是否需要處理，不盲目重送。

## 保護與回退

每次只允許一個部署。VM 從私人庫抓取 main 並要求完全等於核准 SHA，隔離建置前後核對版本與四個資源。固定既有依賴、建置腳本和存檔格式。若這些變更、加入非目前架構的遊戲檔案、主線異動或啟動方式變更，先重新審核工具。切換前只要服務仍有連線就停止，等空閒再重新查核。2027-01-05 台灣時間 00:00 前一小時起停止受理，不得為通過檢查延後或解除停機保護。若試用更早失效則立即停止操作。

套用前保存舊目錄及先前的 zz-approved.conf 選擇器。失敗時工具嘗試還原同機舊版、重啟並確認舊版健康與資源。失敗後同一提交拒絕再切，保留日誌與舊版本。若管理程序、系統或網路中斷，需管理員確認實際服務、主機紀錄與還原結果。不可在沒有驗證的情況下移除鎖或重播。首次自動更新的回退點是 c783b0f.conf。若 previous-<失敗SHA> 為空，撤下 zz-approved.conf 即由既有 c783b0f.conf 接手，否則恢復 previous 檔內容，重新載入 systemd 並重啟 nightline-guest。不可覆蓋任何玩家進度，亦不可切新加坡。

## 首次安裝紀錄

2026-12-28 已以 check 對 c783b0f9 執行原機唯讀拉取、指紋核對、離線重建及回環訪客端點檢查，回傳 verified-without-switch。實機仍為原發布程序，未為演練切換。切換失敗回退和重送驗證採本機模擬，尚未以第二個遊戲版本進行實際自動切換。
