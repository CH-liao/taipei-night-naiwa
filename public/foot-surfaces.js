// Only thin finishes over the physical floor are eligible. Store the exact
// triangles used in the sector, including the diagonal on a sloping landing.
const key=(x,z)=>Math.floor(x/8)+Math.floor(z/8)*2048
export function walkingFinish(){
  const cells=new Map()
  function add(group,x,z,w,d,nw,sw=nw,se=nw,ne=nw){
    if(w<.91||d<.91||Math.max(nw,sw,se,ne)<.029&&Math.min(nw,sw,se,ne)>-.06)return
    const a=x-w*.5,c=z-d*.5,b=a+w,e=c+d
    const q={a,b,c,e,w,d,nw,sw,se,ne}
    const records=group.userData.walking??=[]
    for(let i=Math.floor(a/8);i<=Math.floor(b/8);i++)for(let j=Math.floor(c/8);j<=Math.floor(e/8);j++){
      const k=i+j*2048
      let list=cells.get(k)
      if(!list)cells.set(k,list=new Set())
      list.add(q);records.push(k,q)
    }
  }
  function remove(group){
    const list=group.userData.walking
    if(!list)return
    for(let i=0;i<list.length;i+=2){
      const k=list[i],set=cells.get(k)
      set.delete(list[i+1])
      if(!set.size)cells.delete(k)
    }
    list.length=0
  }
  function lift(x,y,z){
    let best=0
    const list=cells.get(key(x,z))
    if(list)for(const q of list){
      if(x<q.a||x>q.b||z<q.c||z>q.e)continue
      const u=(x-q.a)/q.w,v=(z-q.c)/q.d
      const h=v>u?q.nw*(1-v)+q.sw*(v-u)+q.se*u:q.nw*(1-u)+q.ne*(u-v)+q.se*v
      if(h>y+best&&h<=y+.32)best=h-y
    }
    return best
  }
  return {add,remove,lift}
}
