// Camera and inputs for the loopback-only guest course, never shipped.
// Both browser clients read independently decoded WebSocket state. No
// correction/teleport is applied to a vehicle during the measured interval.
if(params.has('convoy')){
  const peer=params.get('convoy')==='peer'
  const roster=params.has('fleet')?params.get('fleet').split(',').filter(k=>Object.hasOwn(catalog,k)):Object.keys(catalog)
  const status=document.createElement('output')
  status.style='position:fixed;left:25%;top:9%;z-index:99;color:#fff;background:#122138e6;padding:8px'
  status.textContent=peer?'旁觀驗收':'等待第二個分頁'
  document.body.append(status)
  const headers={'x-capture':document.querySelector('meta[name="capture"]').content}
  async function post(k,file,body){
    const response=await fetch('/'+file+'?code='+room.code+'&kind='+k,{method:'POST',headers,body})
    if(!response.ok)throw Error(await response.text())
    return response.text()
  }
  const save=(k,suffix)=>new Promise((resolve,reject)=>{
    canvas.toBlob(blob=>post(k,k+'-'+suffix+'.jpg',blob).then(resolve,reject),'image/jpeg',.91)
  })
  let i=0,id,since=0,next=0,waiting=false,entered=0,done=0,out,seen,shot,damaged
  function fail(e){
    keys.clear();input()
    status.textContent='中止 '+roster[i]+' '+e.message
    capture=null
  }
  function sample(v){
    return [room.tick,v.x,v.y,v.z,v.yaw,v.speed,v.lateral,v.hp,v.broken||0,v.mode||0,v.gearIndex||0,v.seats[0],v.kit||0,v.style||0,v.mod||0]
  }
  function append(row,v){
    if(row.samples.at(-1)?.[0]===room.tick)return
    row.samples.push(sample(v))
    row.peak=Math.max(row.peak,Math.abs(v.speed))
    row.minHp=Math.min(row.minHp,v.hp)
    row.turn=Math.max(row.turn,Math.abs(v.yaw))
  }
  const log=v=>({id:v.id,kind:v.kind,peak:0,turn:0,minHp:v.hp,samples:[]})
  capture={frame(ms){
    const cars=[...state.vehicles.values(),...state.craft.values()]
    if(peer){
      const lead=[...state.players.values()].find(p=>p.name==='駕駛驗收')
      const v=lead?.vehicle&&cars.find(v=>v.id===lead.vehicle)
      if(!v)return
      if(!seen||seen.id!==v.id){
        seen=log(v);shot=false;damaged=false
        status.textContent='旁觀 '+catalog[v.kind].name+' '+done+' / '+roster.length
      }
      append(seen,v)
      const s=catalog[v.kind],r=Math.max(s.d,s.w,s.height*1.4,3)*(v.kind==='semi'?2:1.15)
      view.photo={at:[v.x,v.y+s.height*.5,v.z],from:[v.x-r*.91,v.y+s.height*.76+r*.17,v.z+r*.73]}
      if(!shot&&seen.samples.length>=7&&seen.peak>.25){
        shot=true;save(v.kind,'remote').catch(fail)
      }
      if(!damaged&&v.hp<s.hp&&seen.samples.length>=10){
        damaged=true
        post(v.kind,v.kind+'-peer.json',JSON.stringify(seen)).then(()=>{
          done++;status.textContent='旁觀確認車損 '+done+' / '+roster.length
          if(done===roster.length)capture=null
        }).catch(fail)
      }
      return
    }
    if(waiting||ms<next||state.players.size!==2)return
    const k=roster[i]
    if(!id){
      waiting=true;options.firstPerson=false
      post(k,'setup').then(x=>{id=x;waiting=false;entered=ms;next=ms+230}).catch(fail)
      return
    }
    const v=cars.find(v=>v.id===id)
    if(!v||me.vehicle!==id){
      if(ms-entered>3700)return fail(Error('進入失敗'))
      if(v){act('enter');next=ms+540;status.textContent='上車 '+k}
      return
    }
    if(!out){
      out=log(v);since=ms;shot=false;damaged=false
      view.yaw=v.yaw;view.pitch=-.14
      status.textContent='駕駛 '+catalog[k].name+' '+(i+1)+' / '+roster.length
      if(['tandem','bizjet','skycar','vtol','firetruck','apc','armored','semi','taxi','ambulance','patrol','excavator','tank'].includes(k))act('equipment','mode')
      if(k==='tank')act('equipment','+turret')
    }
    append(out,v)
    const elapsed=ms-since,air=['jetpack','vtol','heli','hoverbike','tandem','gunship','skycar'].includes(k)
    const forward=elapsed<1540
    for(const [key,on]of Object.entries({KeyW:forward,KeyD:elapsed>810&&elapsed<1420,
      Space:air?elapsed<980:elapsed>=1580&&k!=='sub'&&!['jet','bizjet','stealth'].includes(k),
      ControlLeft:air?elapsed>1250:k==='sub'&&elapsed<1250,KeyS:elapsed>=1580&&v.speed>1.2})){
      if(on)keys.add(key);else keys.delete(key)
    }
    if(elapsed>1180&&!shot){
      shot=true;out.beforeBrake=v.speed
      if(k==='dragster'||k==='f1')act('equipment','mode')
      save(k,'driving').catch(fail)
    }
    if(elapsed>2120&&!damaged){
      damaged=true;out.afterBrake=v.speed
      post(k,'dent').catch(fail)
    }
    if(elapsed<3010)return
    waiting=true;keys.clear();input()
    out.endSpeed=v.speed
    post(k,k+'-drive.json',JSON.stringify(out)).then(()=>{
      id=null;out=null;i++;waiting=false
      if(i===roster.length){status.textContent='駕駛完成 '+i;capture=null}
    }).catch(fail)
  }}
  nick.value=peer?'旁觀驗收':'駕駛驗收'
  start(peer?'join':'create',invite)
}
