import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {setTimeout as wait} from 'node:timers/promises'
import {randomKey,check} from './records.js'
import {connect} from './store.js'

// Only a new, password-protected, short-lived loopback server. No external
// URL, config file, project secrets, system data directory or shared daemon.
export async function sandbox(scenario){
  const probe=createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const {port}=probe.address()
  await new Promise(r=>probe.close(r))
  const password=randomKey()
  const binary=process.argv[2]??'valkey-server'
  const args=['--signal=TERM','100s',binary,'-']
  const win=process.platform==='win32'
  const child=spawn(win?'wsl.exe':'timeout',win?['-d','Ubuntu','--exec','timeout',...args]:args,{
    stdio:['pipe','ignore','ignore'],windowsHide:true,
    env:Object.fromEntries(['PATH','SystemRoot','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))
  })
  const done=once(child,'exit')
  child.stdin.on('error',()=>{})
  child.stdin.end(['bind 127.0.0.1','protected-mode yes','port '+port,'requirepass '+password,
    'save ""','appendonly no','daemonize no','logfile ""','dbfilename '+randomKey()+'.rdb','dir /tmp',''].join('\n'))
  const opened=new Set()
  function url(n){
    check([0,1,2,3,4].includes(n))
    return 'redis://:'+password+'@127.0.0.1:'+port+'/'+n
  }
  async function client(n){
    const db=await connect(url(n),{quiet:true})
    opened.add(db)
    return db
  }
  let controller
  try{
    for(let n=0;n<60&&!controller&&child.exitCode===null;n++){
      try{controller=await client(2)}catch{await wait(150)}
    }
    check(controller,'Cannot reach isolated loopback service')
    check(await controller.dbSize()===0)
    await scenario(client,url)
  }finally{
    if(controller?.isOpen)await controller.sendCommand(['SHUTDOWN','NOSAVE']).catch(()=>{})
    for(const db of opened)if(db.isOpen)db.destroy()
    await done
  }
}
