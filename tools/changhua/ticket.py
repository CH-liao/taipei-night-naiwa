"""Run from the original checkout only after user approval and live trial checks."""
import argparse
import base64
import json
import time
from pathlib import Path
from publish import ORIGIN, REPO, URL, command, describe, get, need, package, validate

parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=('check', 'publish'))
parser.add_argument('--approved',required=True,help='full user-confirmed git SHA')
parser.add_argument('--current',required=True,help='full SHA currently on the VM')
parser.add_argument('--release',required=True,help='confirmed trial build')
parser.add_argument('--trial-checked-at',required=True,type=int,help='UTC epoch at fresh non-billable trial and coverage check')
parser.add_argument('--render-off',action='store_true')
parser.add_argument('--preview',help='port of the trial build on the loopback interface',type=int)


def main(a):
    need(a.render_off, 'check Render autoDeploy and trigger are both off')
    t = package('.',a.approved,a.current,a.trial_checked_at)
    validate(t,time.time())
    need(describe('.')==a.release==t['release'],'trial changed')
    need(command('git','branch','--show-current')=='main' and command('git','rev-parse','HEAD')==a.approved,'review another version')
    need(not command('git','status','--porcelain','--untracked-files=no'),'tracked changes')
    targets={ORIGIN,ORIGIN.removesuffix('.git')}
    need(command('git','remote','get-url','--push','--all','origin') in targets and
         command('git','remote','get-url','origin') in targets,'unexpected remote')
    need(command('gh','repo','view',REPO,'--json','visibility','--jq','.visibility')=='PRIVATE','private repository only')
    def remote():
        return command('git','ls-remote','origin','refs/heads/main').split()[0]
    tip=remote()
    if a.mode == 'publish':
        need(a.approved!=a.current and a.preview and 1024<=a.preview<=65535,'trial URL required')
        command('git','merge-base','--is-ancestor',a.current,a.approved)
        need(tip in (a.current, a.approved), 'unexpected upstream')
        b='http://127.0.0.1:'+str(a.preview)
        v=json.loads(get(b,'/version'))
        need(v['ok'] and v['revision']==a.approved[:8] and v['release']==a.release,'wrong preview')
        from publish import digest, FILES
        for f in FILES:
            path='/?guest=1' if f==FILES[0] else '/'+f+'?v='+a.release
            data=get(b,path)
            if f in FILES[:2]:
                data=data.replace(b'\r\n',b'\n')
            need(digest(data)==t['assets'][f],'preview hash mismatch')
        deployed=json.loads(get(URL,'/version'))
        need(deployed['ok'] and deployed['revision']==a.current[:8] and deployed['release']!=a.release,'live state changed')
        validate(t,time.time())
        if tip!=a.approved:
            command('git','push','origin',a.approved+':refs/heads/main')
    else:
        need(a.approved==a.current,'only exercise the live SHA')
    need(remote()==a.approved,'GitHub SHA')
    validate(t,time.time())
    blob=base64.urlsafe_b64encode(json.dumps(t,separators=(',',':')).encode()).decode()
    print('~/nightline-release', 'apply' if a.mode=='publish' else 'check', blob)


if __name__=='__main__':
    main(parser.parse_args())
