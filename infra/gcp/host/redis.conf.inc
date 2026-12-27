# Merge into a dedicated, distro-managed Redis service only after review.
# Do not change persistence settings on a running instance or a source disk.
bind 127.0.0.1
port 6379
protected-mode yes
aclfile /etc/redis/nightline.acl
dir /var/lib/redis
appendonly yes
appendfilename "appendonly.aof"
appenddirname "appendonlydir"
appendfsync always
no-appendfsync-on-rewrite no
aof-load-truncated no
maxmemory-policy noeviction
stop-writes-on-bgsave-error yes
slowlog-log-slower-than -1
