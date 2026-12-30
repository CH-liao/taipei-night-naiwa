#!/usr/bin/env node
// Offline check. Install a reviewed copy as .git/hooks/pre-push on the publishing checkout.
// Never evaluate the incoming commit or include matched text in the output.
const {execFileSync}=require('node:child_process')
const {readFileSync}=require('node:fs')
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']})
const blocked=/(?:^|\/)(?:\.env[^/]*|\.secrets|backups?|id_(?:rsa|ed25519)[^/]*|(?:credentials|client_secret|service-account|application_default_credentials)[^/]*\.json)(?:\/|$)|\.(?:local(?:-.*)?|db(?:-.*)?|sqlite.*|rdb|aof|sql(?:\.gz)?|bak|backup|dump|har|p12|pfx|pem|key|jks|log)$/i
const suspicious=[
  /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{36,}|AIza[\w-]{35}|GOCSPX-[\w-]{16,})/,
  /(?:rediss?|postgres(?:ql)?|mongodb|mysql):\/\/[^\s/'"]*:[^\s/'"]{4,}@/i,
  /(?:PLAYER_SAVE_KEY|DUCKDNS_TOKEN|client_secret|private_key|access_token|refresh_token|api_key)["']?\s*[:=]\s*["']?[a-zA-Z0-9_+=/-]{16,}/i,
  /__Host-tn-(?:session|visitor|challenge|player)=[\w-]{32,}/,
  /[a-z]:[\\/]Users[\\/][^\\/\r\n]+[\\/]/i,
  /SQLite format 3\x00/
]
function inspect(path,body){
  if(blocked.test(path)||suspicious.some(re=>re.test(body)))throw Error('sensitive content')
}
function check(base,tip){
  if(![base,tip].every(x=>/^[a-f0-9]{40}$/.test(x))||/^0+$/.test(base)||/^0+$/.test(tip))throw Error('expected a main update')
  git('merge-base','--is-ancestor',base,tip)
  const seen=new Set()
  for(const sha of git('rev-list',base+'..'+tip).trim().split(/\s+/).filter(Boolean)){
    inspect('',git('show','-s','--format=%B',sha))
    const files=git('diff-tree','--root','-m','--no-commit-id','--no-renames','-r','--diff-filter=ACMT','--raw','-z',sha).split('\0')
    for(let i=0;i<files.length-1;i+=2){
      const blob=files[i].split(' ')[3]
      inspect(files[i+1],seen.has(blob)?'':git('cat-file','blob',blob))
      seen.add(blob)
    }
  }
  console.log('Main release privacy check passed')
}
if(require.main===module){
  try{
    if(process.argv[2]==='--check')check(process.argv[3],process.argv[4])
    else for(const row of readFileSync(0,'utf8').trim().split(/\r?\n/)){
      const [,tip,ref,base]=row.split(' ')
      if(ref==='refs/heads/main')check(base,tip)
    }
  }catch{
    console.error('Main release stopped. Check private files, credentials, local paths and commit ancestry before publishing.')
    process.exitCode=1
  }
}
module.exports={inspect}
