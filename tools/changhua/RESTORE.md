# 彰化訪客部署工具的離線備份

此分支保存與 10c4fb99 遊戲版搭配的工具，不是發行來源。不得把工具分支合入遊戲或直接執行雲端切換。核對私人庫、遊戲完整 SHA、使用者的版本確認、免費試用與停機保護，遵守主線發布規則。新加坡不更新。此備份不含玩家資料、私鑰、憑證或帳務資料。

## 復原
1. 獨立取出遊戲 main 和本備份分支。備份分支根目錄的遊戲只是快照。只把本資料夾另存為離線工具。保留 LF，依 SHA256SUMS 比對各檔位元組。用目前管理員持有的受信任校驗紀錄另外核對。
2. 在核准遊戲的乾淨副本執行 npm ci --ignore-scripts --no-audit --no-fund、node build.js 和 node tools/solo-regression.js。將審核過的本資料夾置於該副本 tools/changhua。執行 python -B tools/changhua/rehearse.py 做本機演練。勿使用正式存檔。
3. publish.py 是主機端管理工具，原安裝位置為 /usr/local/lib/nightline-publish.py。管理員持有，遊戲帳戶不得修改。須另行驗證 systemd 隔離、IAP、服務選擇器、唯讀部署金鑰、GitHub 主機金鑰、相依版本與檔案權限。此分支不含主機或授權設定，不能自動重建這些權限。
4. nightline-release 是已去識別的 Cloud Shell 範本，不能直接部署。只在另經授權的安全復原作業中把兩個 REPLACE_WITH 標記換回已查核的原專案識別與原固定 IP，核對 README.md 中原始觸發器摘要。原始版另保存在本機封存檔。勿移除試用或停機期限檢查。
5. 切換及回退依 README.md。逾期或無法確認零自付即停止。Git 備份不恢復玩家存檔，禁止透過還原舊資料回退遊戲。
