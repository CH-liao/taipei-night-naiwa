import test from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {clientVersion,maintenanceNote,profileBackups,updatePage} from '../public/release.js'

const release='0123456789abcdef'
const current={release,protocol:3,format:2,recovery:false}
const next={...current,release:'fedcba9876543210'}
const key='tn-save-v2'
function storage(entries={}){
  const values=new Map(Object.entries(entries))
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))}
}
const noop=()=>{}
const flush=()=>new Promise(done=>setImmediate(done))

test('document, bundle, recovery flag and advertised compatibility must agree',async()=>{
  let requests=0
  const request=async()=>({ok:true,json:()=>{requests++;return current}})
  const local=clientVersion('',undefined,undefined,request)
  assert.equal(local.enabled,false)
  assert.equal(await local.check(),null)
  assert.equal(requests,0)
  const client=clientVersion(release,release,'0',request)
  await Promise.all([client.check(),client.check(),client.check(true)])
  assert.equal(requests,1)
  assert.equal(client.matches(current),true)
  for(const patch of [next,{recovery:true},{protocol:2},{format:1}])assert.equal(client.matches({...current,...patch}),false)
  assert.equal(clientVersion(release,next.release,'0',request).matches(current),false)
  assert.equal(clientVersion(release,release,undefined,request).matches(current),false)
  await assert.rejects(clientVersion(release,release,'0',async()=>({ok:false})).check())
  const hop=updatePage('https://local.invalid/?guest=1',next)
  assert.equal(new URL(hop).searchParams.get('guest'),'1')
  assert.equal(updatePage(hop,current),null)
})

test('two tabs recheck the atomic receipt under the lock, preserving higher and conflicting revisions',async()=>{
  const db=storage({'tn-save':'legacy','tn-save-rev':'1700'})
  const tab=profileBackups(()=>db,noop)
  assert.equal(tab.read().receipt,'legacy')
  let commit
  const stale=profileBackups(()=>db,()=>({request:(k,f)=>{
    assert.equal(k,key)
    return new Promise(resolve=>{commit=()=>resolve(f())})
  }}))
  const delayed=stale.save({rev:3,receipt:'delayed'})
  await flush()
  await tab.save({rev:4,receipt:'fresh'})
  commit()
  assert.ok((await delayed).warning)
  assert.ok((await tab.save({rev:4,receipt:'fork'})).warning)
  assert.ok((await tab.save({rev:-1,receipt:'bad'})).warning)
  assert.deepEqual(stale.read(),{rev:4,receipt:'fresh'})
  assert.equal(db.getItem('tn-save'),'legacy')
  await tab.save({rev:5,receipt:'latest'})
  assert.equal(stale.read().receipt,'latest')
})

test('invalid or unreadable backup never silently becomes an absent receipt',async()=>{
  const db=storage({[key]:'{broken','tn-save':'old'})
  const tab=profileBackups(()=>db,noop)
  assert.equal(tab.read().receipt,'invalid')
  assert.ok(tab.read().warning)
  await tab.save({rev:22,receipt:'recovered'})
  assert.equal(db.getItem(key+'-quarantine'),'{broken')
  assert.equal(db.getItem('tn-save'),'old')
  const blocked=profileBackups(()=>{throw Error('blocked')},noop)
  assert.equal(blocked.read().receipt,'invalid')
  assert.ok((await blocked.save({rev:2,receipt:'new'})).warning)
  db.setItem=()=>{throw Error('quota')}
  assert.ok((await tab.save({rev:23,receipt:'failed'})).warning)
  assert.equal(tab.read().receipt,'recovered')
  assert.equal(profileBackups(()=>storage({'tn-save':'a'.repeat(1701)})).read().receipt,'invalid')
})

// Use the production entry point in memory, with no browser, real sockets,
// account data or network. Keep its actual input and connection handlers.
const game=new Script(buildSync({
  absWorkingDir:fileURLToPath(new URL('../public/',import.meta.url)),
  entryPoints:['game.js'],external:['./view.js','./hud.js','./sfx.js'],
  define:{'globalThis.tnIntro':'undefined',__TN_RELEASE__:JSON.stringify(release)},bundle:true,write:false,format:'cjs'
}).outputFiles[0].text)
function session({query='',version=current,db=storage(),page=release,locks}={}){
  const packets=[],timers=[],sockets=[],intervals=[],messages=[],requests=[],redirects=[]
  const window=new EventTarget(),nodes=new Map()
  const node=()=>Object.assign(new EventTarget(),{
    focus:noop,setAttribute:noop,replaceChildren:noop,parentElement:{append:noop},style:{setProperty:noop},
    firstChild:{},ownerDocument:document,hidden:true,querySelector:node,querySelectorAll:()=>[],close(){this.open=false}
  })
  const $=name=>{
    if(!nodes.has(name))nodes.set(name,node())
    return nodes.get(name)
  }
  const record={info:version,fullscreen:0}
  const document=Object.assign(new EventTarget(),{
    createElement:node,
    querySelectorAll:()=>[],querySelector:q=>({content:q.includes('tn-release')?page:version.recovery?'1':'0'}),
    documentElement:{requestFullscreen(){record.fullscreen++}},
    exitPointerLock(){document.pointerLockElement=null}
  })
  class Socket{
    static OPEN=1
    constructor(){sockets.push(this);this.readyState=1}
    send(raw){assert.ok(Buffer.byteLength(raw)<=2048);packets.push(JSON.parse(raw))}
    close(){this.readyState=3;this.onclose()}
    receive(data){return this.onmessage({data:JSON.stringify(data)})}
  }
  const mocks={
    './view.js':{createView:()=>({waitForAssets:noop,render:noop})},
    './hud.js':{$,options:{keys:{},color:7,outfit:2},notify:t=>messages.push(t),clearCombat:noop,
      hud:noop,pause(_,leave){record.leave=leave;$('panel').open=true},saveState:(...args)=>record.save=args},
    './sfx.js':{startAudio:noop,sound:noop,ambience:noop}
  }
  const location={href:'https://local.invalid/'+query,protocol:'https:',host:'local.invalid',replace:url=>redirects.push(url)}
  game.runInNewContext({URL,document,window,location,history:{replaceState:(_a,_b,url)=>location.href=url},
    localStorage:db,sessionStorage:storage(),navigator:{locks},WebSocket:Socket,require:k=>mocks[k],
    AbortSignal,performance:{now:()=>1000},requestAnimationFrame:noop,setInterval:(fn,ms)=>intervals.push({fn,ms}),
    setTimeout:(fn,ms)=>timers.push({fn,ms}),clearTimeout:noop,
    fetch:async(path,options)=>{
      requests.push({path,cache:options.cache})
      return {ok:!!record.info,json:()=>record.info}
    }})
  $('name').value='測'.repeat(12)
  async function join(){
    $('quick').onclick()
    await flush()
    const socket=sockets.at(-1)
    await socket?.onopen()
    return socket
  }
  function welcome(socket){
    socket.receive({type:'welcome',...version,id:'p1',code:'ABC123',profile:true,resume:'a'.repeat(32)})
    socket.receive({type:'frame',tick:1,full:true,events:[],players:[{
      id:'p1',x:16,y:0,z:-8,hp:100,yaw:0,weapon:0,inventory:[{}],stamina:100
    }]})
  }
  return Object.assign(record,{$,window,document,db,requests,packets,redirects,messages,sockets,intervals,
    join,welcome,run:ms=>timers.filter(t=>t.ms===ms).map(t=>t.fn())})
}

test('a transient version outage retries in the lobby and clears only its own warning',async()=>{
  const page=session()
  await flush()
  page.info=null
  page.window.dispatchEvent(new Event('online'))
  await flush()
  assert.match(page.$('error').textContent,/自動重試/)
  page.info=current
  page.run(1200)
  await flush()
  assert.equal(page.$('error').textContent,'')
  assert.equal(page.$('server').textContent,'伺服器在線')
  assert.equal(page.sockets.length,0)
  page.$('error').textContent='其他訊息'
  page.window.dispatchEvent(new Event('online'))
  await flush()
  assert.equal(page.$('error').textContent,'其他訊息')
})

test('one failed join check recovers without duplicating the socket',async()=>{
  const page=session()
  await flush()
  page.info=null
  await page.join()
  assert.equal(page.sockets.length,0)
  page.info=current
  page.run(1200)
  await flush()
  assert.equal(page.sockets.length,1)
})

test('first click keeps fullscreen and fresh joins send one receipt plus exact release and mode',async()=>{
  const db=storage({'tn-save':'old',[key]:JSON.stringify({rev:3,receipt:'a'.repeat(1700)})})
  const page=session({db,version:{...current,recovery:true}})
  const start=page.join()
  assert.equal(page.fullscreen,1)
  const socket=await start
  const [join]=page.packets
  assert.equal(join.release,release)
  assert.equal(join.recovery,true)
  assert.equal(join.receipt,'a'.repeat(1700))
  page.welcome(socket)
  assert.ok(page.messages.includes(maintenanceNote))
  assert.ok(page.requests.every(q=>q.path==='/version'&&q.cache==='no-store'))
  socket.close()
  page.run(900)
  await flush()
  await page.sockets.at(-1).onopen()
  assert.equal(page.fullscreen,1)
  assert.equal(page.packets.at(-1).resume,'a'.repeat(32))
})

test('draining releases controls, never quits early and waits for the final receipt before updating once',async()=>{
  let unlock
  const page=session({locks:{request:(_,write)=>new Promise(resolve=>{unlock=()=>resolve(write())})}})
  const socket=await page.join()
  page.welcome(socket)
  page.document.pointerLockElement=page.$('world')
  page.document.dispatchEvent(Object.assign(new Event('keydown'),{code:'KeyW'}))
  socket.receive({type:'draining'})
  assert.equal(page.document.pointerLockElement,null)
  assert.equal(page.packets.at(-1).z,0)
  assert.equal(page.save[0],'saving')
  assert.equal(socket.readyState,1)
  assert.equal(page.packets.some(p=>p.type==='quit'),false)
  const count=page.packets.length
  page.$('world').onmousedown({button:0})
  assert.equal(page.packets.length,count)
  page.info=next
  socket.receive({type:'receipt',receipt:'last',rev:9})
  const done=socket.receive({type:'left',update:true})
  await flush()
  assert.equal(page.run(1250).length,0)
  unlock()
  await done
  assert.deepEqual(JSON.parse(page.db.getItem(key)),{receipt:'last',rev:9})
  page.window.dispatchEvent(new Event('pageshow'))
  await flush()
  page.run(1250)
  assert.equal(page.redirects.length,1)
  assert.equal(page.$('menu').hidden,false)
})

test('waking a live tab requests quit once, waits through save retry and leaves controls disabled',async()=>{
  const page=session(),socket=await page.join()
  page.welcome(socket)
  page.info=next
  page.document.dispatchEvent(new Event('visibilitychange'))
  page.window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}))
  await flush()
  assert.equal(page.packets.filter(p=>p.type==='quit').length,1)
  socket.receive({type:'save-error'})
  assert.equal(page.save[0],'retry')
  assert.equal(page.run(1250).length,0)
  page.leave()
  socket.receive({type:'receipt',receipt:'final',rev:10})
  await socket.receive({type:'left'})
  assert.equal(page.run(1250).length,1)
  assert.equal(JSON.parse(page.db.getItem(key)).rev,10)
})

test('stale join, reconnect and BFCache restore return to the menu without automatic reentry',async()=>{
  const page=session({query:'?guest=1'})
  const socket=await page.join()
  socket.receive({type:'update',...next})
  page.$('quick').onclick()
  assert.equal(page.sockets.length,1)
  assert.equal(page.run(1250).length,1)
  assert.match(page.redirects[0],/guest=1/)
  const old=session({query:'?tn-update='+next.release,page:next.release})
  await flush()
  assert.equal(old.run(1250).length,0)
  assert.match(old.$('error').textContent,/重新整理/)
  const lost=session(),connection=await lost.join()
  lost.welcome(connection)
  connection.close()
  lost.info=next
  lost.run(900)
  await flush()
  assert.equal(lost.sockets.length,1)
  assert.equal(lost.run(1250).length,1)
  const idle=session()
  await flush()
  idle.document.hidden=true
  idle.info=next
  idle.intervals.find(t=>t.ms===180000).fn()
  assert.equal(idle.requests.length,1)
  idle.document.hidden=false
  idle.window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}))
  await flush()
  assert.equal(idle.run(1250).length,1)
})

test('restart waits out an unavailable endpoint, permits the same release and requires a new click',async()=>{
  const page=session(),socket=await page.join()
  page.welcome(socket)
  socket.receive({type:'draining'})
  page.info=null
  await socket.receive({type:'left',update:true})
  page.$('quick').onclick()
  await flush()
  assert.equal(page.sockets.length,1)
  page.info=current
  page.run(15000)
  await flush()
  assert.equal(page.sockets.length,1)
  assert.equal(page.run(1250).length,0)
  await page.join()
  assert.equal(page.sockets.length,2)
  assert.equal(page.packets.at(-1).resume,undefined)
})

test('a lost save acknowledgement never reports success or reloads on wake',async()=>{
  const page=session(),socket=await page.join()
  page.welcome(socket)
  socket.receive({type:'draining'})
  socket.close()
  page.info=next
  page.document.dispatchEvent(new Event('visibilitychange'))
  await flush()
  assert.match(page.$('error').textContent,/尚未確認最後存檔/)
  assert.equal(page.run(1250).length,0)
  assert.equal(page.sockets.length,1)
})
