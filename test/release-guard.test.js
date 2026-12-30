import test from 'node:test'
import assert from 'node:assert/strict'
import guard from '../tools/release-guard.cjs'

test('main publish guard rejects private files and credentials without disclosing their contents',()=>{
  for(const path of ['.env.production','local/credentials.json','stats.sqlite-wal','stats.db-shm','data.rdb',
    'backup.sql.gz','profile.local','site.key','token.pem','backups/a','user.har']){
    assert.throws(()=>guard.inspect(path,''),/sensitive content/)
  }
  for(const data of ['ghp_'+'a'.repeat(36),'PLAYER_SAVE_KEY='+'x'.repeat(32),'SQLite format 3\0',
    'C:'+'\\Users\\'+'example\\path','__Host-tn-session='+'a'.repeat(43)]){
    assert.throws(()=>guard.inspect('notes.md',data),{message:'sensitive content'})
  }
  guard.inspect('server.js','const secret=process.env.PLAYER_SAVE_KEY')
})
