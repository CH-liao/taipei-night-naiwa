import {startAudio,sound,ambience} from '../public/sfx.js'

export function track(seconds,options={volume:52}){
  const audio=new OfflineAudioContext(1,Math.ceil(44100*seconds),44100)
  startAudio(options,audio)
  return async()=>{
    const data=(await audio.startRendering()).getChannelData(0)
    return Int16Array.from(data,s=>Math.round(32767*Math.min(1,Math.max(-1,s))))
  }
}
export async function checkSounds(write,includeThrows=false){
  const names='air ui step land punch heavy baton thud slam crack guard pistol smg shotgun rifle scope throw boom reload hit hurt down laugh scared angry curious crash scrape metal road stone locked lost launch rotor pole glass skid siren car bike jet boat heli hoverbike'.split(' ')
  if(includeThrows)names.splice(names.indexOf('throw')+1,0,'throwGrenade','unpin','cancelThrow',
    'pulseBounce','grenadeBounce','pulseBlast','grenadeBlast')
  const checks=[]
  for(const mute of [false,true]){
    const render=track(names.length,{volume:48,mute})
    for(const [i,name] of names.entries()){
      if(['car','bike','jet','boat','heli','hoverbike'].includes(name))ambience({kind:name,speed:10,rpm:.8},i,false,0,i)
      else if(name!=='air')sound(name,1,i)
    }
    const samples=await render()
    for(const [i,name] of names.entries()){
      const segment=samples.subarray(i*44100,(i+1)*44100)
      const peak=segment.reduce((m,v)=>Math.max(m,Math.abs(v)),0)
      const rms=Math.sqrt(segment.reduce((s,v)=>s+v*v,0)/segment.length)/32767
      if(mute?peak!==0:rms<(i?.0015:.00001))throw Error('Audio check failed: '+name+' '+rms)
      checks.push([name,mute,peak,rms].join(','))
    }
    if(!mute)await write('effects.pcm',samples)
  }
  await write('levels.csv','effect,muted,peak16,rms\n'+checks.join('\n'))
}
