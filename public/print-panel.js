// Stills and moving vehicles use the same UV split and lettering proportions.
export function printPanel(signs,panels,uv,x,y,z,w,h,label,yaw=0,pitch=0){
  const rect=signs.get(label)
  if(!rect)throw Error('Unregistered district sign '+label)
  const [u,v,du,dv]=rect,dx=Math.cos(yaw)*w,dz=-Math.sin(yaw)*w
  const strip=signs.strips?.get(label)
  // Keep a 3:4 portrait at every banner width, in the existing sector batch.
  const split=strip?1-.82*h/w:1
  const dy=h*Math.cos(pitch),depth=h*Math.sin(pitch)
  for(let i=0;i<(strip?2:1);i++){
    const left=i?split:0,right=i?1:split
    const start=i?1-strip:0,end=i||!strip?1:1-strip
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const offset=(a?right:left)-.5
      panels.push(x+offset*dx,y+(b-.5)*dy,z+offset*dz+(b-.5)*depth)
      uv.push(u+(a?end:start)*du,v+b*dv)
    }
  }
}
