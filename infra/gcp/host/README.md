# 彰化主機範本與停寫流程

**尚未上線。** 既有隔離 VM 的規格與停機結果見[交接紀錄](../HANDOFF.md)。範本尚未安裝。只在主線完成費用、版本與單一寫入端核對後使用。舊站仍由主線管理。禁止直接推送或自動建立資源。

## 啟動前的費用核對

1. 在正確專案逐一比對所連帳單帳戶、仍為非付費 Free Trial 的明示狀態、適用項目、幣別、實際餘額、到期時間與時區。可查 [Google 試用條款](https://docs.cloud.google.com/free/docs/free-cloud-features) 及 [Billing Credits 欄位](https://docs.cloud.google.com/billing/docs/how-to/resolve-issues)。付費帳戶也可能有未用完的贈金。只看餘額無法確認帳戶狀態。不得升級、購買或變更付款方式。
2. 隔離機位於[彰化 asia-east1](https://docs.cloud.google.com/compute/docs/regions-zones)，機型為 [e2-standard-2，2 vCPU、8 GB](https://docs.cloud.google.com/compute/docs/general-purpose-machines)。目前 [Compute Engine 長期免費 VM](https://docs.cloud.google.com/free/docs/free-cloud-features) 限指定美國區域的 e2-micro。彰化這台每次啟動前都要核對試用，配額另受[試用條款第 3.1 節](https://cloud.google.com/terms/free-trial)限制。隔離機的[時數上限](https://docs.cloud.google.com/compute/docs/instances/limit-vm-runtime)會從每次啟動重新計時，不能用於自動到期保護。停機後[保留磁碟仍耗用額度](https://docs.cloud.google.com/compute/docs/instances/stop-start-instance)。未完成正式站設計與安全驗收前，禁止將這台一小時停機、無備份的主機接入正式流量。
3. 為最壞情況估算運算、開機與資料磁碟、[外部 IP 和對外傳輸](https://cloud.google.com/vpc/network-pricing)、DNS、管理通道、監控、備份、回退與帳單延遲。另核對舊站和所有供應商的免費餘量。無法涵蓋任何一項，便保留現況。禁止將正式遊戲流量經過 Render。不得把 [預算通知](https://docs.cloud.google.com/billing/docs/how-to/budgets) 當成支出保證。
4. 確認試用之外有可用的安全備份目的地與不需付費的匯出路徑，實際做過還原核對才可寫入。試用耗盡或到期時資源會停止且資料可能遺失。[官方說明](https://docs.cloud.google.com/free/docs/free-cloud-features) 提到的寬限期涉及升級，這個專案不能依賴它。

## 受限主機

- 採專用 Linux、支援 [LoadCredential](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html) 的 systemd、[仍受支援的 Node.js LTS](https://nodejs.org/en/about/previous-releases)（本專案至少 22.13.0，建議驗收同一個 26.x 修補版）、Caddy 2、已有資料的專用 Redis 7 以上。確認時鐘同步，避免預設服務、共用 Redis 或其他主機程序搶占連接埠。遊戲及代理各用獨立無登入帳號 nightline、nightline-edge，均不授予雲端管理權限。
- 公網只允許指定 VM 的 TCP 443。使用已獲授權且無額外成本的 DNS 名稱。沒有 DNS 與憑證方案就不開站。管理若採 [IAP](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding)，限獲授權者與 IAP IPv4 來源 `35.235.240.0/20` 的 TCP 22，核對所有有效規則，排除預設的全網 SSH、RDP、其他網段和 IPv6 入口。遊戲 3030 和 Redis 6379 僅限 loopback，配合主機防火牆，另驗證 [systemd 的 IP 限制](https://www.freedesktop.org/software/systemd/man/latest/systemd.resource-control.html) 確實生效。
- [Caddyfile](Caddyfile) 使用 [TLS-ALPN](https://caddyserver.com/docs/automatic-https) 和 [ACME](https://caddyserver.com/docs/caddyfile/directives/tls)，無需對外開 80。[反向代理](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) 將同源 WSS 的 `/play`、靜態檔、`/transfer/*` 及 `/healthz` 轉給同機 Node。保留轉移頁的 strict-origin 政策，避免 [表單 POST 的 Origin 變成 null](https://fetch.spec.whatwg.org/#append-a-request-origin-header)。關閉管理 API 與請求紀錄，不得開啟除錯輸出、記錄完整 URL、Cookie、簽章或轉移內容。Caddy 憑證資料限定代理帳號使用。
- [redis.conf.inc](redis.conf.inc) 是專用 Redis 設定片段。先在隔離還原環境準備並驗證完整資料，再使用 [redis-guard.conf](redis-guard.conf) 作為 `redis-server.service.d/redis-guard.conf`，防止 AOF 目錄遺失時自動啟動空庫。檔名依 [Redis 官方設定](https://github.com/redis/redis/blob/7.4/redis.conf)。確認磁碟掛載及餘量、AOF 寫入成功、[每次落盤](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)、[noeviction](https://redis.io/docs/latest/develop/reference/eviction/)，並在相同落盤條件下測滿房延遲。manifest 存在仍需驗證簽章、筆數、最新版與寫入世代。禁止直接套用到來源庫或自動修補損壞的 AOF。
- [Redis ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/) 由主線依驗收版本建立於 `/etc/redis/nightline.acl`，停用匿名存取。專用帳號 nightline 從零權限起，鍵範圍限必要的 `tnm:*`，遊戲資料指令為 `EVAL GET SET DEL EXPIRE EXISTS HLEN HEXISTS HGETALL HGET HSET HSETNX HDEL INCR`。禁止管理、清庫與改設定。部署端另用短期移轉帳號，額外需要 `WATCH UNWATCH MULTI EXEC SCAN MGET` 和唯讀舊鍵 `%R~tn:*`。SCAN 可列出專用庫的鍵名，不能授予遊戲帳號。實際連線握手權限、Lua 內每個呼叫及禁止越權須先在隔離 Redis 逐項驗收。檢查慢查詢、日誌、錯誤收集及備份權限，避免收錄機密或玩家內容。

## 發布與核對

1. 主線以已驗收的 40 位小寫 Git SHA 製作乾淨、可重現的 Linux 發行目錄。在隔離環境用鎖檔執行 `npm ci`、`npm run build` 和本機回歸。不得帶入環境檔、正式存檔、Git 認證、快取或 Windows 原生依賴。依受信任的建置紀錄驗證檔案與 SHA。將唯讀目錄放入 `/srv/nightline/releases/<SHA>`，由 root 管理 `/srv/nightline/current` 連結。遊戲與代理均不得改寫發行內容、設定及備份。
2. 在空閒且無對外流量的目標主機將 [nightline.service](nightline.service) 與 [nightline-edge.service](nightline-edge.service) 安裝到 `/etc/systemd/system/`。僅 active 模式安裝 [active.conf](active.conf) 為 `nightline.service.d/active.conf`。bridge 模式不得載入該片段或任何寫入端憑證。將 Caddyfile 放在 `/etc/nightline/`。兩項服務均讀取 root 管理的 `/etc/nightline/site.env`，裡面只有 `GAME_ORIGIN`、`GAME_ROLE`。前者為正式 HTTPS 來源，不帶尾斜線、路徑或連接埠，後者為 active 或 bridge。對端固定為既有 Render 來源。
3. 原始機密各自置於 `/etc/nightline/keys/` 下同名檔，root 專用、目錄 0700、檔案 0600，精確 UTF-8 位元組，不加換行或引號。只讓 systemd 透過 LoadCredential 交給遊戲程序。兩個來源共用獨立隨機的 32 byte 小寫 hex `TRANSFER_KEY`。active 還要原有 `PLAYER_SAVE_KEY`、獨立的 32 byte 小寫 hex `SAVE_EPOCH` 及 `PLAYER_REDIS_URL`。本範本限本機 Redis、帳號 nightline、至少 32 字元的隨機 URL 安全字元密碼、127.0.0.1、6379、DB 0。禁止寫入命令列、Git、對話或日誌。勿用範本或空值替代。
4. 以 [review.example.json](review.example.json) 為空白格式，將核對結果放在 `/etc/nightline/review.json`，root:nightline、0640，限制目錄寫入，更新時原子替換。只能在實際查證後填寫各項確認，包含主線授權的 SHA、來源和角色。三個 UTC 欄位使用 `YYYY-MM-DDTHH:mm:ssZ`。幣別採三位大寫代碼，初始額、餘額及所需保留額皆為同幣別正數。保留額要完整涵蓋下次核對前的最高用量、其他專案消耗、未入帳費用、完整匯出和回退。金額或到期瞬間不明即不啟動。
5. 在隔離 Linux 先以 `systemd-analyze verify` 檢查實際安裝的兩項單元，以 `caddy validate` 檢查載入同一來源的設定。確認執行檔路徑、磁碟、ACL、同源 WSS、錯誤來源拒絕、轉移、重啟、失效停寫、排空與還原。雲端僅做必要驗收。只有主線在完成凍結舊寫入端、最新版匯入驗證與換代後，才能切換 current，重新讀取 systemd 設定並啟用 nightline.service 的開機啟動。代理透過 [相依服務](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html) 隨遊戲啟停。禁止同時執行舊 `server.js`。
6. 比對主機實際 current 指向的完整 SHA、`/healthz` 的完整 revision、role 與主線交接版本和角色。健康回應僅證實受測的檢查項。另驗證公網憑證及 WSS、舊站回流、獨立測試身分的登入、進度和登出。任一項失敗，維持凍結，禁止啟用第二個寫入端。

## 監看與回退

- [預載檢查](preload.mjs) 每 10 秒重讀核對檔。核對 24 小時到期，指定停寫時間至少提早試用到期 72 小時。超時、餘額不高於保留額、版本或角色不符會拒絕開機或發出 SIGTERM 要求排空。啟動檢查失敗以 78 結束，[禁止自動重試](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)。其他異常有次數限制地重啟。不能確認最後寫入或乾淨停機時，必須人工核對後才能恢復。
- 每分鐘的本機 journal 紀錄包含 Node 的 CPU（以一核心為 100%）、RSS、取樣秒數、主機所有非 loopback 網路介面的傳送位元組差與 loopback 健康結果。計數倒退時該期為 null。流量差乘 3600 再除取樣秒數可估算每小時位元組，不能當成供應商實際計費量。留意重複計數、系統流量和虛擬介面。另以本機 `systemctl show` 的 CPUUsageNSec、MemoryCurrent 及 `df` 核對代理、Redis 及磁碟。檢查 Redis 的 AOF 寫入狀態、記憶體、逐出數與剩餘容量。
- 試用剩 7 天、額度低於或等於初始 20% 或保留額兩倍、離下次停寫或核對剩 2 小時會出現本機警示。這些數值是本範本的保守設定，沒有線上讀取帳單、外部通知、排程備份或關閉雲端資源。需有人持續看管並在用量變化時提前更新。程序卡死、時鐘偏差、主機故障或延遲入帳都可能使警示來不及。停止遊戲也無法停止磁碟與 IP 消耗。
- 首次告警即準備回退，及早凍結並等待排空，核對最後寫入、匯出最新加密備份至試用範圍外、隔離還原並比對全部筆數、版本及內容。監控不可讀、無法維持最新備份或額度有疑慮時立即停止接收新進度。無法確認資料完整則停寫，不能從舊備份直接重開。回退 Render 或下一個已驗證的免費主機時，撤除本機 active 核對檔和寫入授權，確認無法自動再啟動，替新端核發另一世代，保留舊來源的身分轉移通道。雲端到期後不得假設轉移通道仍可用，須提前驗證原網址身分恢復。
- 只回退程式也要等排空與備份完成，僅可換到支援當前資料和寫入機制的已驗收 SHA，保留最新資料並重新核對。禁止將資料庫回復到程式發布當時的舊版本。

在專案根目錄執行 `node --test infra/gcp/host/review.test.mjs` 可重跑純本機檢查。這組測試不啟動服務，不驗證 Linux 單元、實際金鑰、雲端連線或餘額。
