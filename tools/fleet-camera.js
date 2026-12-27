// Appended by tools/fleet-review.js only. Capture live frames immediately
// after renderer submission, before the default framebuffer is discarded.
import {fleetSpecs as catalog} from './rules.js'
if(params.has('photos')){
  const all=Object.keys(catalog)
  const kinds=params.get('photos')==='all'?all:params.get('photos').split(',').filter(k=>all.includes(k))
  const shots=(params.get('views')||'quarter,rear,cabin').split(',')
  const output=document.createElement('output')
  output.style='position:fixed;top:1em;left:35%;background:#152134e0;color:white;padding:10px;z-index:99'
  document.body.append(output)
  const headers={'x-capture':document.querySelector('meta[name="capture"]').content}
  let index=0,angle=0,id,ready=0,busy=false,saved=0
  const request=async(path,body)=>{
    const r=await fetch('/'+path+'?code='+room.code+'&kind='+kinds[index],{method:'POST',headers,body})
    if(!r.ok)throw Error(await r.text())
    return r.text()
  }
  const fail=e=>{capture=null;output.textContent='中止 '+kinds[index]+' '+e.message}
  function place(v,shot){
    const s=catalog[v.kind],length=Math.max(s.d,s.w,s.height*1.6),h=s.height*.47
    const a=({quarter:.92,rear:-2.35,left:1.57,right:-1.57,front:0,back:Math.PI,damage:.85,far:.9,top:0})[shot]||0
    const scale=shot==='far'?3.9:shot==='top'?1.27:shot==='front'||shot==='back'?.99:1.01
    const radius=length*scale,side=shot==='top'?.001:radius
    options.firstPerson=shot==='cabin';view.yaw=v.yaw;view.pitch=-.085
    const z=v.z-(v.kind==='semi'?3:0),r=v.kind==='semi'?radius*2:radius
    view.photo=options.firstPerson?null:{at:[v.x,v.y+h,z],
      from:[v.x+sin(a)*r,v.y+h+(shot==='top'?radius:shot==='far'?radius*.22:r*.165),z+cos(a)*(shot==='top'?.001:r)]}
  }
  capture={frame(ms){
    if(busy)return
    const k=kinds[index],shot=shots[angle]
    if(!id){
      busy=true;output.textContent='交車 '+k
      request('stage').then(value=>{id=value;busy=false}).catch(fail)
      return
    }
    const v=state.vehicles.get(id)??state.craft.get(id)
    if(!v||me.vehicle!==id)return
    if(!ready){
      place(v,shot)
      ready=ms+(shot==='cabin'||angle===0?590:225)
      output.textContent=(index+1)+' / '+kinds.length+'　'+catalog[k].name+'　'+shot
      if(shot==='damage')request('dent').catch(fail)
      return
    }
    if(ms<ready)return
    busy=true
    canvas.toBlob(async blob=>{
      try{
        if(!blob)throw Error('empty frame')
        await request(k+'-'+shot+'.jpg',blob)
        saved++;ready=0
        if(++angle>=shots.length){id=null;angle=0;index++}
        if(index>=kinds.length){output.textContent='已保存 '+saved+' 張遊戲畫面';capture=null}
        busy=false
      }catch(e){fail(e)}
    },'image/jpeg',.94)
  }}
  nick.value='對照攝影'
  start('create')
}
