"""One-shot guest release. The installed entry point is outside the fetched tree."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

REPO = 'CH-liao/taipei-night-naiwa'
ORIGIN = 'https://github.com/' + REPO + '.git'
URL = 'https://taipeinight.duckdns.org'
HOST = URL.split('//')[1]
DEADLINE = 1799078400  # 2027-01-04 16:00 UTC (Taiwan Jan 5 midnight)
FILES = ('index.html', 'style.css', 'game.js', 'credits.txt')
ROOT = Path('/var/lib/nightline-publish')
BASE = Path('/opt/nightline-guest')
NODE = str(BASE / 'node')
DEPS = '/opt/nightline-build-c783b0f/node_modules'
SERVICE = 'nightline-guest'
DROP = Path('/etc/systemd/system/nightline-guest.service.d/zz-approved.conf')
PINS = {
    'package-lock.json':'b5f89672ca97269d8aa606edd3f9c681254ecb6d9d61e433d5084d049480a4b6',
    'package.json':'7ec99edef6c68bb58608af11159fcac46a6530555e24787c4f3b39e8f93762dc',
    'build.js':'45c7fb91e724637b0ef299e57650a4f99897069e689e0118208e81af1c1e2ed4',
    'release.js':'bb5ac45aec2edb95af4813c361caf1c6b2d5de871bd0613ba67502f4c1b1f6f4',
}


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def command(*args, cwd=None, timeout=90, env=None, data=None):
    return subprocess.run(args, cwd=cwd, env=env, check=True, input=data,
                          stdout=subprocess.PIPE, timeout=timeout).stdout.decode().strip()


def digest(b):
    return hashlib.sha256(b).hexdigest()


def assets(folder):
    # HTML/CSS come from the Windows working copy or a clean LF checkout.
    def body(f):
        b = (Path(folder)/'dist'/f).read_bytes()
        return b.replace(b'\r\n', b'\n') if f in FILES[:2] else b
    return {f:digest(body(f)) for f in FILES}


def package(folder, sha, before, issued):
    m = json.loads((Path(folder)/'dist/manifest.json').read_bytes())
    need(m['protocol'] == 3 and m['format'] == 2, 'compatibility review required')
    return dict(sha=sha, release=m['release'], assets=assets(folder), before=before,
                issued=issued, repo=REPO, mode='approved-guest-trial')


def validate(ticket, now):
    need(set(ticket) == {'sha','release','assets','before','issued','repo','mode'}, 'ticket fields')
    need(ticket['repo'] == REPO and ticket['mode'] == 'approved-guest-trial', 'wrong destination')
    for key, size in [('sha',40), ('before',40), ('release',16)]:
        need(re.fullmatch('[0-9a-f]{%d}' % size, ticket[key]), 'incomplete id')
    need(set(ticket['assets']) == set(FILES) and all(re.fullmatch('[0-9a-f]{64}', x)
         for x in ticket['assets'].values()), 'asset hashes')
    age = now - ticket['issued']
    need(0 <= age < 600 and now + 3600 < DEADLINE, 'expired approval or shutdown window')


def describe(root):
    # Match the exact inputs and order of release.js.
    h = hashlib.sha256()
    for prefix in ('./', './public/'):
        for p in sorted((Path(root)/prefix).iterdir(), key=lambda x:x.name):
            if p.suffix not in ('.js','.html','.css') and p.name != 'package-lock.json':
                continue
            b = p.read_bytes().replace(b'\r\n', b'\n')
            h.update((prefix+p.name+'\0'+str(len(b))+'\0').encode()+b)
    return h.hexdigest()[:16]


def checkout(repo, url, ticket, dest, env):
    def git(*args):
        return command('git', '-C', repo, *args, env=env)
    if not repo.exists():
        command('git','init','--bare','-q',repo,env=env)
    git('fetch','--quiet','--depth=1','--no-tags','--no-recurse-submodules',url,'refs/heads/main')
    sha = ticket['sha']
    need(git('rev-parse','FETCH_HEAD') == sha, 'GitHub main changed')
    # No checkout hooks, executable from the repo or .git directory enters the service.
    entries = []
    for line in git('ls-tree','-r',sha).splitlines():
        info, name = line.split('\t',1)
        if not re.fullmatch(r'(public/)?[\w.-]+\.(js|css|html)|package(-lock)?\.json', name, re.ASCII):
            continue
        mode, kind, blob = info.split()
        need(kind == 'blob' and mode in ('100644','100755'), 'unexpected file type')
        entries.append((blob,name))
    (dest/'public').mkdir()
    buf = subprocess.run(['git','-C',repo,'cat-file','--batch'],env=env,timeout=30,
        input=''.join(h+'\n' for h,_ in entries).encode(),stdout=subprocess.PIPE,check=True).stdout
    pos = 0
    for blob,name in entries:
        end = buf.index(b'\n',pos)
        oid,kind,length = buf[pos:end].split()
        need(oid.decode() == blob and kind == b'blob','blob mismatch')
        pos = end+1
        (dest/name).write_bytes(buf[pos:pos+int(length)])
        pos += int(length)+1
    for f,pin in PINS.items():
        need(digest((dest/f).read_bytes().replace(b'\r\n',b'\n')) == pin, 'build inputs changed')
    need(describe(dest) == ticket['release'], 'source fingerprint')


def get(base, path):
    headers = {'Host':HOST, 'X-Forwarded-Proto':'https'} if base.startswith('http://127.') else {}
    req = urllib.request.Request(base+path, headers=headers)
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args):
            raise ValueError('redirect')
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    with opener.open(req,timeout=7) as res:
        need(res.status == 200 and not res.headers.get('Set-Cookie'),'unexpected response')
        need(res.headers.get('X-Content-Type-Options') == 'nosniff', 'header missing')
        if path.startswith('/?'):
            need("frame-ancestors 'none'" in res.headers.get('Content-Security-Policy',''), 'missing CSP')
            if base == URL:
                need(bool(res.headers.get('Strict-Transport-Security')), 'missing HSTS')
        return res.read()


def probe(base, t):
    for ep in ('/healthz','/version'):
        v = json.loads(get(base, ep))
        need(v['ok'] and not v['recovery'] and v['release']==t['release'] and
             v['revision']==t['sha'][:8] and v['format']==2 and v['protocol']==3, ep)
    for f in FILES:
        b = get(base, '/?guest=1' if f == FILES[0] else '/'+f+'?v='+t['release'])
        if f == FILES[0]:
            for link in ('game.js','style.css'):
                need(('/'+link+'?v='+t['release']).encode() in b, 'stale HTML')
        need(digest(b.replace(b'\r\n',b'\n') if f in FILES[:2] else b)==t['assets'][f],f)


def wait_live(base, t):
    for i in range(12):
        try:
            return probe(base,t)
        except OSError:
            if i == 11:
                raise
            time.sleep(.5)


def switch(t, state, current, activate, verify, revert, log):
    validate(t, time.time())
    need(current == t['before'] and current != t['sha'], 'stale base or duplicate')
    # Never replay a failed promotion without a new reviewed commit.
    with (state/t['sha']).open('x') as f:
        f.write(str(t['issued']))
    log('starting')
    try:
        activate()
        verify()
    except BaseException:
        log('failed')
        revert()
        log('rolled-back')
        raise
    log('verified')

def isolated_build(folder, ticket):
    (folder/'node_modules').symlink_to(DEPS, target_is_directory=True)
    dist = folder/'dist'
    dist.mkdir()
    os.chown(dist, 65534, 65534)
    command('systemd-run','--quiet','--wait','--pipe','--collect','-p','User=nobody',
            '-p','PrivateNetwork=yes','-p','PrivateTmp=yes','-p','NoNewPrivileges=yes',
            '-p','ProtectSystem=strict','-p','ProtectHome=yes','-p','RuntimeMaxSec=65',
            '-p','ReadWritePaths='+str(dist),'-p','WorkingDirectory='+str(folder),
            NODE,'build.js')
    os.chown(dist,0,0)
    need(set(p.name for p in dist.iterdir()) == set(FILES)|{'manifest.json'}, 'unexpected outputs')
    for f in dist.iterdir():
        need(not f.is_symlink() and f.is_file() and f.stat().st_nlink==1, 'unsafe output')
        os.chown(f,0,0)
        f.chmod(0o644)
    need(package(folder,ticket['sha'],ticket['before'],ticket['issued']) == ticket,'build mismatch')


def smoke(folder, ticket, node, port, **kwargs):
    env = {**{k:os.environ[k] for k in ('PATH','SystemRoot','TEMP','TMP') if k in os.environ},
           'PORT':str(port),'PLAYER_DB':':memory:','GAME_HOST':'127.0.0.1',
           'NIGHTLINE_GUEST_ONLY':'1','RENDER_GIT_COMMIT':ticket['sha']}
    with subprocess.Popen([node,'server.js'],cwd=folder,env=env,stdout=subprocess.DEVNULL,**kwargs) as p:
        try:
            wait_live('http://127.0.0.1:'+str(port),ticket)
            need(p.poll() is None,'smoke failed')
        finally:
            p.terminate()
            try:
                p.wait(timeout=5)
            except subprocess.TimeoutExpired:
                p.kill()


def public_join(ticket):
    # Only fixed, local client code runs here. No game account or cookie.
    js = """
    const WS=require('ws'), w=new WS('wss://taipeinight.duckdns.org/play',
      {origin:'https://taipeinight.duckdns.org',perMessageDeflate:false})
    const timer=setTimeout(()=>process.exit(2),12000)
    let state='welcome'
    w.on('open',()=>w.send(JSON.stringify({type:'join',name:'版本驗收',mode:'create',profile:false,
      release:process.argv[1],sync:3,recovery:false})))
    w.on('message',b=>{
      const p=JSON.parse(b)
      if(p.receipt||p.profile)process.exit(3)
      if(p.type!==state)return
      if(state==='welcome')state='frame'
      else if(state==='frame'){state='left';w.send(JSON.stringify({type:'quit'}))}
      else{clearTimeout(timer);w.close();console.log('guest-left')}
    })
    """
    need(command(NODE,'-e',js,ticket['release'],cwd=BASE,timeout=18,env={'PATH':'/usr/bin:/bin'},
                 ) == 'guest-left','WSS failed')


def reload_service(body):
    if body is None:
        DROP.unlink(missing_ok=True)
    else:
        tmp = DROP.with_suffix('.next')
        tmp.write_bytes(body)
        tmp.replace(DROP)
    command('systemctl','daemon-reload')
    command('systemctl','restart',SERVICE)


def deploy(action,t):
    import fcntl
    need(os.getuid()==0 and action in ('check','apply'),'administrator only')
    validate(t,time.time())
    lock=(ROOT/'lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    def log(status):
        with (ROOT/'history.jsonl').open('a') as f:
            f.write(json.dumps(dict(utc=int(time.time()),sha=t['sha'],release=t['release'],
                                    old=t['before'],status=status))+'\n')
        print(status, t['sha'], flush=True)
    oldpath=Path(command('systemctl','show',SERVICE,'-p','WorkingDirectory','--value'))
    need(oldpath.parent==Path('/opt') and oldpath.name.startswith('nightline-release-'),'unexpected service')
    need(command('systemctl','show',SERVICE,'-p','User','--value')=='nightline-guest','service user')
    base='http://127.0.0.1:4092'
    prev=t['before']
    def active():
        pid=command('systemctl','show',SERVICE,'-p','MainPID','--value')
        e=Path('/proc',pid,'environ').read_bytes().split(b'\0')
        need(b'NIGHTLINE_GUEST_ONLY=1' in e and b'GAME_HOST=127.0.0.1' in e,'guest only')
        return next(x.decode().split('=',1)[1] for x in e if x.startswith(b'RENDER_GIT_COMMIT='))
    need(active()==prev,'unexpected live commit')
    original=package(oldpath,prev,prev,t['issued'])
    probe(base,original)
    oldconf=DROP.read_bytes() if DROP.exists() else None
    giturl='ssh://git@ssh.github.com:443/'+REPO+'.git'
    git_env={'PATH':'/usr/bin:/bin','HOME':str(ROOT),'GIT_CONFIG_NOSYSTEM':'1','GIT_TERMINAL_PROMPT':'0',
             'GIT_SSH_COMMAND':'ssh -F /dev/null -o BatchMode=yes -o IdentitiesOnly=yes '
             '-o StrictHostKeyChecking=yes -o HostKeyAlias=github.com '
             '-o UserKnownHostsFile='+str(ROOT/'known_hosts')+' -i '+str(ROOT/'deploy')}
    live=Path('/opt/nightline-release-'+t['sha'])
    if action=='apply':
        need(not live.exists() and not (ROOT/t['sha']).exists() and prev!=t['sha'],'duplicate')
        need(original['release']!=t['release'],'no game change')
    else:
        need(t['sha']==prev,'check only supports current release')
    with tempfile.TemporaryDirectory(prefix='.stage-',dir='/opt') as tmp:
        folder=Path(tmp)
        checkout(ROOT/'repo.git',giturl,t,folder,git_env)
        folder.chmod(0o755)
        isolated_build(folder,t)
        smoke(folder,t,NODE,4093,user=65534,group=65534,extra_groups=[])
        if action=='check':
            log('verified-without-switch')
            return
        need(command('git','ls-remote',giturl,'refs/heads/main',env=git_env).split()[0]==t['sha'],'main changed')
        need(not command('ss','-Hnt','state','established','sport','=',':4092'),'active guest connections')
        body=('[Service]\nWorkingDirectory='+str(live)+'\nEnvironment=NIGHTLINE_GUEST_ONLY=1 '
              'RENDER_GIT_COMMIT='+t['sha']+'\n').encode()
        def activate():
            folder.rename(live)
            reload_service(body)
        def verify():
            wait_live(base,t)
            need(active()==t['sha'],'commit not active')
            probe(URL,t)
            public_join(t)
        def revert():
            reload_service(oldconf)
            wait_live(base,original)
            need(active()==prev,'rollback service')
            probe(URL,original)
        # Backup contains only this tool's nonsecret version selector.
        (ROOT/('previous-'+t['sha'])).write_bytes(oldconf or b'')
        switch(t,ROOT,active(),activate,verify,revert,log)


if __name__=='__main__':
    need(len(sys.argv)==3 and len(sys.argv[2])<1600,'expected mode and one approval')
    deploy(sys.argv[1],json.loads(base64.urlsafe_b64decode(sys.argv[2])))
