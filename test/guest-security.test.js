import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {get} from 'node:http'
import {WebSocket} from 'ws'
import {admission,packetShape,visitorOrigin} from '../transport.js'

const headers={host:new URL(visitorOrigin).host,'x-forwarded-proto':'https',origin:visitorOrigin}
const connection={url:'/play',headers,socket:{remoteAddress:'127.0.0.1'}}
test('guest upgrades require the TLS proxy, origin, host and exact route',()=>{
  const check=admission(true)
  for(const override of [{origin:undefined},{origin:'null'},{origin:'https://other.invalid'},
    {host:'other.invalid'},{'x-forwarded-proto':'http'}])
    assert.equal(check({...connection,headers:{...headers,...override}},0),false)
  assert.equal(check({...connection,url:'/play?extra'},0),false)
  assert.equal(check({...connection,socket:{remoteAddress:'192.0.2.1'}},0),false)
  assert.equal(check(connection,288),false)
  for(let i=0;i<48;i++)assert.equal(check(connection,0,100),true)
  assert.equal(check(connection,0,101),false)
  assert.equal(check(connection,0,30100),true)
})
test('only bounded finite command structures enter the simulation',()=>{
  assert.ok(packetShape({type:'input',z:1,seq:9,look:[0,.1],hit:null}))
  assert.equal(packetShape({n:Infinity}),false)
  assert.equal(packetShape({a:{b:{c:{d:{e:{f:{g:1}}}}}}}),false)
  assert.equal(packetShape({valueOf:1}),false)
})
test('built guest service delivers protected assets, one guest can enter and leave without a profile',
  {timeout:25000},async t=>{
    const app=spawn(process.execPath,['server.js'],{cwd:new URL('../',import.meta.url),
      env:{PORT:'0',GAME_HOST:'127.0.0.1',NIGHTLINE_GUEST_ONLY:'1',PLAYER_DB:':memory:'},
      stdio:['ignore','pipe','inherit']})
    t.after(()=>app.kill())
    const port=await new Promise((resolve,reject)=>{
      app.once('exit',()=>reject(Error('Guest did not start. Build the package before running this check.')))
      app.stdout.on('data',data=>{const m=/Listening (\d+)/.exec(data);if(m)resolve(+m[1])})
    })
    const read=path=>new Promise((resolve,reject)=>{
      get({hostname:'127.0.0.1',port,path,headers},res=>{
        let body=''
        res.on('data',b=>body+=b)
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}))
      }).on('error',reject)
    })
    const page=await read('/?guest=1')
    assert.equal(page.status,200)
    assert.equal(page.headers['set-cookie'],undefined)
    assert.match(page.headers['content-security-policy'],/frame-ancestors 'none'/)
    assert.match(page.headers['content-security-policy'],/script-src 'self';/)
    assert.equal(page.headers['x-content-type-options'],'nosniff')
    assert.equal((await read('/')).headers.location,'/?guest=1')
    assert.equal((await read('/?room=007')).headers.location,'/?guest=1&room=007')
    assert.equal((await read('/?guest=1&room=007')).status,200)
    for(const bad of ['7','12A','ABC123','0123','123%0A'])assert.equal((await read('/?room='+bad)).headers.location,'/?guest=1')
    assert.equal((await read('/server.js')).status,404)
    const version=JSON.parse((await read('/version')).body)
    assert.ok(page.body.includes('/game.js?v='+version.release))
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/play',{headers})
    t.after(()=>ws.terminate())
    await once(ws,'open')
    assert.equal(ws.extensions,'')
    const seen=[]
    await new Promise((resolve,reject)=>{
      ws.once('error',reject)
      ws.once('close',()=>reject(Error('Unexpected disconnection')))
      ws.on('message',data=>{
        const event=JSON.parse(data)
        if(event.type==='frame'&&seen.includes('frame'))return
        if(event.type==='welcome'&&!/^\d{3}$/.test(event.code))return reject(Error('Room must contain three digits'))
        seen.push(event.type)
        if(event.profile||event.receipt)return reject(Error('Profile access in guest mode'))
        if(event.type==='frame')ws.send(JSON.stringify({type:'quit'}))
        if(event.type==='left')resolve()
      })
      ws.send(JSON.stringify({type:'join',name:'Test',profile:false,mode:'create',
        release:version.release,sync:version.protocol,recovery:version.recovery}))
    })
    assert.deepEqual(seen,['welcome','frame','left'])
  })
