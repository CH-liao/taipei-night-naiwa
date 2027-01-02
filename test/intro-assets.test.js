import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {get} from 'node:http'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sourceVersion,digest} from '../release.js'

const cwd=new URL('../',import.meta.url)
const source=readFileSync(new URL('public/intro.mp4',cwd))
const hash='51999f1c82a905babdfa9ed7a1b523031c35f383eedcf266655be82631e17e76'
const video='intro.'+hash+'.mp4'

function scratch(t){
  const dir=mkdtempSync(join(tmpdir(),'tn-video-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

test('binary release hashing keeps the same video URL across text releases and distinguishes raw bytes',t=>{
  assert.equal(source.length,13623517)
  assert.equal(digest(source),hash)
  assert.ok(source.indexOf('moov')>0&&source.indexOf('moov')<source.indexOf('mdat'))
  const dir=scratch(t),base=pathToFileURL(dir+sep)
  mkdirSync(join(dir,'public'))
  const clip=join(dir,'public','intro.mp4'),script=join(dir,'public','game.js')
  assert.throws(()=>sourceVersion(base),/Missing public\/intro/)
  writeFileSync(clip,source)
  writeFileSync(script,'a\r\n')
  const first=sourceVersion(base)
  assert.equal(first.intro,video)
  writeFileSync(script,'a\n')
  assert.deepEqual(sourceVersion(base),first)
  writeFileSync(script,'b\n')
  const next=sourceVersion(base)
  assert.notEqual(next.release,first.release)
  assert.equal(next.intro,first.intro)
  writeFileSync(clip,Buffer.from([255,13,10]))
  const raw=sourceVersion(base)
  writeFileSync(clip,Buffer.from([255,10]))
  assert.notEqual(sourceVersion(base).release,raw.release)
  assert.notEqual(sourceVersion(base).intro,raw.intro)
})

function request(port,path,headers={},method='GET'){
  return new Promise((resolve,reject)=>{
    get({hostname:'127.0.0.1',port,path,method,headers},res=>{
      const chunks=[]
      res.on('data',chunk=>chunks.push(chunk))
      res.on('error',reject)
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}))
    }).on('error',reject)
  })
}

test('the built server serves a verified same-origin clip and validates cached code before reuse',
  {timeout:60000},async t=>{
  const dir=scratch(t)
  const built=spawnSync(process.execPath,['build.js'],{cwd,windowsHide:true,encoding:'utf8',
    env:{...process.env,NIGHTLINE_DIST:dir},timeout:25000})
  assert.equal(built.status,0,built.error?.message||built.stderr)
  const {release,files}=JSON.parse(readFileSync(join(dir,'manifest.json')))
  assert.deepEqual(sourceVersion(),{release,intro:video})
  assert.match(readFileSync(join(dir,'index.html'),'utf8'),/name="tn-recovery" content="0"/)
  assert.deepEqual(Object.keys(files).filter(f=>f.endsWith('.mp4')),[video])
  assert.equal(files[video],hash)
  assert.deepEqual(readFileSync(join(dir,video)),source)

  // Use an isolated HTTP listener, no websocket connections or persisted accounts.
  const env={PORT:'0',GAME_HOST:'127.0.0.1',PLAYER_DB:':memory:',NIGHTLINE_STATS:':memory:',
    NIGHTLINE_DIST:dir,NIGHTLINE_RECOVERY:'1',TEMP:tmpdir(),TMP:tmpdir()}
  const app=spawn(process.execPath,['server.js'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']})
  let errors=''
  app.stderr.on('data',data=>errors+=data)
  try{
    const port=await new Promise((resolve,reject)=>{
      app.once('error',reject)
      app.once('exit',()=>reject(Error(errors||'Local server closed')))
      app.stdout.on('data',data=>{const match=/Listening (\d+)/.exec(data);if(match)resolve(+match[1])})
    })
    const media=(headers,method)=>request(port,'/'+video,headers,method)
    const page=await request(port,'/?guest=1'),html=page.body.toString()
    assert.equal(page.status,200)
    assert.match(page.headers['cache-control'],/private, no-store/)
    assert.match(page.headers['content-security-policy'],/media-src 'self'/)
    assert.match(html,/name="tn-recovery" content="1"/)
    assert.equal(html.split('/'+video).length,2)
    assert.ok(html.includes('data-src="/'+video+'"'))
    assert.doesNotMatch(html,/__INTRO_URL__|data:video\/|[A-Za-z]:\\Users\\/)
    assert.equal(html.split('/game.js?v='+release+'"').length,3)
    for(const path of ['/intro.js','/game.js','/style.css']){
      assert.ok(html.includes(path+'?v='+release+'"'))
      const url=path+'?v='+release
      const current=await request(port,url,{'Accept-Encoding':'gzip'})
      assert.equal(current.status,200)
      assert.equal(current.headers['content-encoding'],'gzip')
      assert.equal(current.headers['cache-control'],'public, max-age=31536000, immutable')
      const br=await request(port,url,{'Accept-Encoding':'gzip, br'})
      assert.equal(br.headers['content-encoding'],'br')
      assert.equal(br.headers.vary,'Accept-Encoding')
      const plain=await request(port,path)
      assert.equal(plain.headers['cache-control'],'no-cache')
      assert.deepEqual(brotliDecompressSync(br.body),plain.body)
      assert.deepEqual(gunzipSync(current.body),plain.body)
      if(path==='/game.js')assert.ok(br.body.length<current.body.length)
      const blocked=await request(port,url,{'Accept-Encoding':'br;q=0, gzip;q=0'},'HEAD')
      assert.equal(blocked.headers['content-encoding'],undefined)
      const validator={'If-None-Match':current.headers.etag}
      assert.equal((await request(port,url,validator)).status,304)
      const stale=await request(port,path+'?v=old',validator)
      assert.equal(stale.status,200)
      assert.equal(stale.headers['cache-control'],'no-store')
      if(path==='/game.js')assert.match(stale.body.toString(),/tn-asset-refresh/)
      else assert.equal(stale.body.length,0)
    }
    for(const path of ['/version','/healthz','/auth/login','/admin']){
      const r=await request(port,path)
      assert.match(r.headers['cache-control'],/no-store/)
      assert.ok(!r.body.includes(video))
      if(path==='/version'||path==='/healthz'){
        const version=JSON.parse(r.body)
        assert.equal(version.release,release)
        assert.equal(version.recovery,true)
      }
    }
    for(const path of ['/intro.mp4','/intro.'+'0'.repeat(64)+'.mp4']){
      const r=await request(port,path)
      assert.equal(r.status,404)
      assert.doesNotMatch(r.headers['cache-control'],/immutable/)
    }

    const full=await media({'Accept-Encoding':'gzip, br'})
    assert.equal(full.status,200)
    assert.deepEqual(full.body,source)
    assert.equal(full.headers['content-type'],'video/mp4')
    assert.equal(full.headers['content-encoding'],undefined)
    assert.equal(full.headers['accept-ranges'],'bytes')
    assert.equal(full.headers['content-length'],String(source.length))
    assert.match(full.headers['cache-control'],/public, max-age=31536000, immutable/)
    assert.equal(full.headers.etag,'"'+hash+'"')
    assert.equal((await media({'If-None-Match':full.headers.etag})).status,304)
    const head=await media({Range:'bytes=0-1'},'HEAD')
    assert.equal(head.status,200)
    assert.equal(head.body.length,0)
    assert.equal(head.headers['content-length'],String(source.length))
    assert.equal(head.headers['content-range'],undefined)
    const end=source.length-1
    for(const [range,lo,hi] of [['0-0',0,0],['0-',0,end],['32-126',32,126],['629000-',629000,end],
        ['-256',source.length-256,end],[(end-3)+'-'+(end+20),end-3,end],['-'+(end+20),0,end]]){
      const r=await media({Range:'bytes='+range,'Accept-Encoding':'gzip','If-Range':full.headers.etag})
      assert.equal(r.status,206)
      assert.equal(r.headers['content-range'],'bytes '+lo+'-'+hi+'/'+source.length)
      assert.equal(r.headers['content-length'],String(hi-lo+1))
      assert.equal(r.headers['content-encoding'],undefined)
      assert.deepEqual(r.body,source.subarray(lo,hi+1))
    }
    for(const range of [source.length+'-','-0','88-20','-','NaN-5']){
      const r=await media({Range:'bytes='+range})
      assert.equal(r.status,416)
      assert.equal(r.headers['content-range'],'bytes */'+source.length)
      assert.equal(r.headers['cache-control'],'no-store')
      assert.equal(r.body.length,0)
    }
    assert.equal((await media({Range:'bytes=0-1','If-Range':'"old"'})).status,200)
    assert.equal((await media({Range:'bytes=0-1,9-10'})).status,200)
  }finally{
    if(app.exitCode===null&&app.signalCode===null){
      const exited=once(app,'exit')
      app.kill()
      await exited
    }
  }
  const damaged=Buffer.from(source)
  damaged[damaged.length-1]^=1
  writeFileSync(join(dir,video),damaged)
  const failed=spawnSync(process.execPath,['server.js'],{cwd,env,windowsHide:true,encoding:'utf8',timeout:12500})
  assert.match(failed.stderr,/Stale build asset intro\./)
})
