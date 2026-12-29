// The public visitor service has no credentials and no authority to open saves.
export const visitorOrigin='https://taipeinight.duckdns.org'
export function securityHeaders(res,guest){
  const socket=guest?' wss://taipeinight.duckdns.org':''
  res.setHeader('Content-Security-Policy',[
    "default-src 'none'","base-uri 'none'","object-src 'none'","frame-ancestors 'none'",
    "form-action 'none'","script-src 'self'","script-src-attr 'none'",
    "style-src 'self'","style-src-attr 'unsafe-inline'","worker-src 'self' blob:",
    "img-src 'self' data: blob:","media-src 'self'","font-src 'self'","connect-src 'self'"+socket
  ].join('; '))
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Cross-Origin-Opener-Policy','same-origin')
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  res.setHeader('X-Frame-Options','DENY')
  if(guest)res.setHeader('Strict-Transport-Security','max-age=86400')
}

export function visitorRequest(req){
  return req.headers.host==='taipeinight.duckdns.org'
    && req.headers['x-forwarded-proto']==='https'
    && ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
}

// Caddy overwrites forwarded headers. Only the loopback-only guest deployment
// uses its client address, and never stores it beyond this short-lived bucket.
export function admission(guest){
  const buckets=new Map()
  return (req,clients,now=Date.now())=>{
    const {origin,host}=req.headers
    if(guest){
      if(!visitorRequest(req)||origin!==visitorOrigin||req.url!=='/play')return false
    }else if(origin&&origin!=='https://'+host&&origin!=='http://'+host)return false
    if(clients>=288)return false
    if(!guest)return true
    const key=req.headers['x-forwarded-for']?.split(',').at(-1).trim()||req.socket.remoteAddress
    let bucket=buckets.get(key)
    if(!bucket||now>=bucket.until){
      for(const [k,b] of buckets)if(now>=b.until)buckets.delete(k)
      if(buckets.size>=2048)return false
      bucket={until:now+30000,attempts:0}
      buckets.set(key,bucket)
    }
    return ++bucket.attempts<=48
  }
}

// Limit structural work before passing a decoded command to the simulation.
export function packetShape(data,depth=0){
  if(depth>6)return false
  if(typeof data==='number')return Number.isFinite(data)
  if(data===null||typeof data!=='object')return true
  for(const key of Object.keys(data)){
    if(key==='__proto__'||key==='constructor'||key==='prototype'||key==='toString'||key==='valueOf'||
       !packetShape(data[key],depth+1))return false
  }
  return true
}
