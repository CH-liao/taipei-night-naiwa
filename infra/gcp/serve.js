import {application} from './app.js'
import {connect,managedStore} from './store.js'
import {check} from './records.js'

async function start(){
  const {GAME_ROLE:role,GAME_HOST:host,PORT:port,GAME_ORIGIN:origin,PEER_ORIGIN:peer,
    TRANSFER_KEY:key,PLAYER_SAVE_KEY:secret,SAVE_EPOCH:epoch,PLAYER_REDIS_URL:url,RENDER_GIT_COMMIT:revision}=process.env
  check((host==='127.0.0.1'||host==='0.0.0.0'&&process.env.RENDER==='true')&&/^[1-9]\d{0,4}$/.test(port))
  const store=role==='active'?await managedStore(await connect(url),epoch,secret):null
  const app=await application({role,origin,peer,key,store,secret,revision})
  let stopping=false
  const stop=async()=>{
    if(stopping)return
    stopping=true
    const timer=setTimeout(()=>process.exit(1),22000)
    timer.unref()
    try{await app.stop();console.info('Drain complete')}
    catch{console.error('Drain unconfirmed. Do not promote another writer.');process.exit(1)}
  }
  process.once('SIGTERM',stop)
  process.once('SIGINT',stop)
  app.server.on('error',stop)
  app.server.listen(Number(port),host,()=>console.info('Nightline ready',role,revision))
}
start().catch(()=>{console.error('Startup refused. Check deployment, gate and credentials.');process.exit(1)})
