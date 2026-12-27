// Appended by tools/fleet-review.js only. Capture live frames immediately
// after renderer submission, before the default framebuffer is discarded.
import {fleetSpecs as catalog} from './rules.js'
if(params.has('photos')){
  const all=Object.keys(catalog)
  const kinds=params.get('photos')==='all'?all:params.get('photos').split(',').filter(k=>all.includes(k))
  const views=(params.get('views')||'quarter,rear,cabin').split(',')
  const viewsFor=k=>views.filter(view=>view!=='rearseat'||['sedan','suv','taxi','patrol'].includes(k))
  const output=document.createElement('output')
  output.style='position:fixed;top:1em;left:35%;background:#152134e0;color:white;padding:10px;z-index:99'
  document.body.append(output)
  const headers={'x-capture':document.querySelector('meta[name="capture"]').content}
  let index=0,angle=0,id,ready=0,busy=false,saved=0
  const request=async(path,body)=>{
    const r=await fetch('/'+path+'?code='+room.code+'&kind='+kinds[index]+'&package='+(params.get('package')==='1'?1:0)+'&crew='+(params.has('crew')?1:0),{method:'POST',headers,body})
    if(!r.ok)throw Error(await r.text())
    return r.text()
  }
  const fail=e=>{capture=null;output.textContent='中止 '+kinds[index]+' '+e.message}
  function place(v,shot){
    capture.clock=shot==='night'?8:shot==='rain'?415:508
    const s=catalog[v.kind],length=Math.max(s.d,s.w,s.height*1.6),h=s.height*.47
    const a=({quarter:.71,custom:.86,rearseat:1.78,night:-.68,rain:.85,rear:-2.35,left:1.57,right:-1.57,front:0,back:Math.PI,damage:.85,far:.9,top:0})[shot]||0
    const scale=shot==='far'?3.9:shot==='top'?1.27:shot==='front'||shot==='back'?.99:1.01
    const factor=({excavator:1.48,tank:1.24,bike:1.26,hoverbike:1.2,jetpack:1.45,tandem:1.28,heli:1.18,gunship:1.16})[v.kind]??(s.bike?1.28:.87)
    const radius=length*scale*factor
    options.firstPerson=shot==='cabin';view.yaw=v.yaw;view.pitch=(s.bike||v.kind==='bike')?-.32:-.105
    if(['studio','crew','sideswipe','custom'].includes(shot)){
      // Match the low three-quarter reference lens. No postprocess or model transform.
      const rider=s.bike||['bike','hoverbike','jetski','maglev','jetpack'].includes(v.kind)
      const flex=({tank:1.4,excavator:1.63,semi:1.85,skycar:1.22,vtol:1.11,buggy:1.11,heli:1.18,gunship:1.14,tandem:1.14})[v.kind]??(rider?1.48:1)
      const r=length*(shot==='crew'?1.54:1.39)*flex,az=shot==='crew'?-1.03:shot==='sideswipe'?1.22:v.kind==='jetpack'?2.55:rider?.973:.822
      const level=v.y+h+(rider?.345:0),targetZ=v.z-(v.kind==='semi'?3:0)
      options.firstPerson=false
      view.photo={fov:31,at:[v.x,level,targetZ],from:[v.x+sin(az)*r,level+r*(v.kind==='vtol'?.25:.104),targetZ+cos(az)*r]}
      return
    }
    const z=v.z-(v.kind==='semi'?3:0),r=v.kind==='semi'?radius*2:radius
    view.photo=options.firstPerson?null:{at:[v.x,v.y+h+((s.bike||v.kind==='bike'||v.kind==='hoverbike')?.34:0),z],
      from:[v.x+sin(a)*r,v.y+h+(shot==='top'?radius:shot==='far'?radius*.22:v.kind==='vtol'?r*.445:r*.19),z+cos(a)*(shot==='top'?.001:r)]}
  }
  capture={frame(ms){
    if(busy)return
    const k=kinds[index],shots=viewsFor(k),shot=shots[angle]
    if(!id){
      busy=true;output.textContent='交車 '+k
      request('stage').then(value=>{id=value;busy=false}).catch(fail)
      return
    }
    const v=state.vehicles.get(id)??state.craft.get(id)
    if(!v||me.vehicle!==id)return
    if(!ready){
      place(v,shot)
      ready=ms+(shot==='cabin'||angle===0?640:shot==='night'||shot==='rain'?535:275)
      output.textContent=(index+1)+' / '+kinds.length+'　'+catalog[k].name+'　'+shot
      if(shot==='damage'||shot==='sideswipe')request(shot==='damage'?'dent':'scrape').catch(fail)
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
