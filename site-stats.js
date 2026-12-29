import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createHash} from 'node:crypto'
import {roadSpecs,craftSpecs,weapons} from './public/rules.js'

const day=ms=>new Date(ms+28800000).toISOString().slice(0,10)
const vehicles={...roadSpecs,...craftSpecs}
export const opaque=()=>randomBytes(32).toString('base64url')
export const hash=text=>createHash('sha256').update(text).digest('hex')

// Standalone visitor statistics. No game profiles, receipts or inventory.
export function statistics(path,clock=Date.now){
  const db=new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    PRAGMA max_page_count=65536;
    CREATE TABLE IF NOT EXISTS visits(browser TEXT PRIMARY KEY, last INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY, email TEXT, nick TEXT,
      last INTEGER NOT NULL, games INTEGER DEFAULT 0, ms INTEGER DEFAULT 0, kills INTEGER DEFAULT 0);
    CREATE INDEX IF NOT EXISTS recent ON people(last DESC);
    CREATE TABLE IF NOT EXISTS daily(day TEXT, id TEXT, type TEXT, PRIMARY KEY(day,id,type));
    CREATE TABLE IF NOT EXISTS usage(type TEXT, name TEXT, ms INTEGER, PRIMARY KEY(type,name));
    CREATE TABLE IF NOT EXISTS totals(id INTEGER PRIMARY KEY, peak INTEGER, started INTEGER);
  `)
  const cache=new Map(),live=new Map(),tickets=new Map()
  function sql(q){
    if(!cache.has(q))cache.set(q,db.prepare(q))
    return cache.get(q)
  }
  sql('INSERT OR IGNORE INTO totals VALUES(1,0,?)').run(clock())
  const record=(id,type,now)=>sql('INSERT OR IGNORE INTO daily VALUES(?,?,?)').run(day(now),id,type)
  function visit(browser,account){
    const now=clock(),id=account?.id||'v'+browser
    sql('INSERT INTO visits VALUES(?,?) ON CONFLICT(browser) DO UPDATE SET last=excluded.last').run(browser,now)
    record(browser,'visit',now)
    if(account)sql(`INSERT INTO people(id,email,last) VALUES(?,?,?)
      ON CONFLICT(id) DO UPDATE SET email=excluded.email,last=excluded.last`).run(id,account.email,now)
    if(tickets.size>=2048)tickets.delete(tickets.keys().next().value)
    const ticket=opaque()
    tickets.set(ticket,{id,expires:now+90000})
    return ticket
  }
  const online=()=>new Set([...live.values()].map(x=>x.id)).size
  function join(key,ticket,resume,nick,room){
    const now=clock(),entry=tickets.get(ticket)
    tickets.delete(ticket)
    // Uninstrumented clients still play. Never accept a user id or email from the socket.
    const id=entry&&entry.expires>now?entry.id:'v'+opaque()
    const games=resume&&entry&&entry.expires>now?0:1
    sql(`INSERT INTO people(id,nick,last,games) VALUES(?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET nick=excluded.nick,last=excluded.last,games=games+excluded.games`)
      .run(id,nick,now,games)
    record(id,'play',now)
    live.set(key,{id,nick,room,since:now,last:now,kills:0})
    sql('UPDATE totals SET peak=max(peak,?)').run(online())
  }
  function sample(s,now,p){
    const elapsed=Math.max(0,now-s.last)
    const type=p?.vehicle?'vehicle':'weapon'
    const name=p&&(p.vehicle?vehicles[p.kind]:weapons[p.weapon])?.name
    if(name&&elapsed)sql(`INSERT INTO usage VALUES(?,?,?)
      ON CONFLICT(type,name) DO UPDATE SET ms=ms+excluded.ms`).run(type,name,elapsed)
    sql('UPDATE people SET last=?,ms=ms+?,kills=kills+? WHERE id=?').run(now,elapsed,s.kills,s.id)
    if(day(s.last)!==day(now))record(s.id,'play',now)
    s.last=now
    s.kills=0
  }
  function leave(key,p){
    const s=live.get(key)
    live.delete(key)
    if(s)sample(s,clock(),p)
  }
  function flush(players=[]){
    const now=clock()
    for(const [k,v] of tickets)if(now>=v.expires)tickets.delete(k)
    for(const [key,p] of players)if(live.has(key))sample(live.get(key),now,p)
  }
  function kill(key){
    if(live.has(key))live.get(key).kills++
  }
  function report(page=0){
    const now=clock(),date=n=>day(now-n*86400000)
    const active=n=>sql("SELECT count(DISTINCT id) n FROM daily WHERE day>=? AND type='play'").get(date(n-1)).n
    const rows=sql(`SELECT day,sum(type='visit') visitors,sum(type='play') players
      FROM daily WHERE day>=? GROUP BY day`).all(date(29))
    const trend=Array.from({length:30},(_,i)=>{
      const d=date(29-i)
      return rows.find(row=>row.day===d)||{day:d,visitors:0,players:0}
    })
    const connections=[...live.values()].map(s=>({nick:s.nick,room:s.room,ms:now-s.since,
      email:sql('SELECT email FROM people WHERE id=?').get(s.id)?.email}))
    return {...sql('SELECT peak,started FROM totals').get(),
      ...sql(`SELECT count(*) total,count(email) accounts,count(nick) players,
        coalesce(sum(ms)/nullif(sum(games),0),0) average FROM people`).get(),
      visitors:sql('SELECT count(*) n FROM visits').get().n,
      online:online(),rooms:new Set(connections.map(c=>c.room)).size,connections,
      trend,weekly:active(7),monthly:active(30),
      recent:sql('SELECT email,nick,last,games,ms,kills FROM people ORDER BY last DESC,id LIMIT 25 OFFSET ?').all(page*25),
      usage:sql('SELECT type,name,ms FROM usage ORDER BY ms DESC').all(),
      leaders:sql('SELECT nick,kills FROM people WHERE kills>0 ORDER BY kills DESC LIMIT 10').all()}
  }
  return {visit,join,leave,flush,kill,report,close(){db.close()}}
}
