"""Single-machine rehearsal, no GitHub, Google, production credentials or player data."""
from pathlib import Path
import os, shutil, socket, tempfile, time, unittest
from publish import checkout, command, describe, package, smoke, switch, validate
from unittest.mock import patch
from types import SimpleNamespace
import ticket
import base64, json, publish


class Release(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sha=command('git','rev-parse','HEAD')
        cls.before=command('git','rev-parse','HEAD^')
        cls.t=package('.',cls.sha,cls.before,int(time.time())-1)

    def test_offline_full_build_and_guest(self):
        with tempfile.TemporaryDirectory() as space:
            root=Path(space)
            candidate=root/'game'
            candidate.mkdir()
            repo=root/'cache.git'
            checkout(repo,Path.cwd().as_uri(),self.t,candidate,os.environ.copy())
            self.assertEqual(describe(candidate),self.t['release'])
            shutil.copytree('node_modules',candidate/'node_modules',symlinks=True)
            command('node','build.js',cwd=candidate)
            self.assertEqual(package(candidate,self.sha,self.before,self.t['issued']),self.t)
            with socket.socket() as sock:
                sock.bind(('127.0.0.1',0))
                port=sock.getsockname()[1]
            smoke(candidate,self.t,'node',port)
            self.assertFalse(list(candidate.glob('*.sqlite*')))
            other=root/'other'
            other.mkdir()
            with self.assertRaisesRegex(ValueError,'main changed'):
                checkout(repo,Path.cwd().as_uri(),dict(self.t,sha=self.before),other,os.environ.copy())

    def test_refusals(self):
        for change in (dict(sha='main'),dict(sha=self.sha[:8]),dict(mode='push'),
                       dict(repo='unknown'),dict(issued=time.time()-601),dict(assets={}),
                       dict(issued=time.time()+120)):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate(dict(self.t,**change),time.time())
        from publish import DEADLINE
        with self.assertRaises(ValueError):
            validate(dict(self.t,issued=DEADLINE-120),DEADLINE-119)

    def test_release_intent_offline(self):
        # Fake GitHub and probes. This test cannot push or call the VM.
        for fault in ('trial', 'render', 'asset', 'tip', 'repo', 'none'):
            with self.subTest(fault=fault):
                a=SimpleNamespace(mode='publish',approved=self.sha,current=self.before,preview=4619,
                    release=self.t['release'],render_off=fault!='render',
                    trial_checked_at=int(time.time())-(601 if fault=='trial' else 1))
                remote=['f'*40 if fault=='tip' else self.before]
                def run(*args):
                    if args[:2]==('git','push'):
                        self.assertEqual(args,('git','push','origin',self.sha+':refs/heads/main'))
                        remote.append(self.sha)
                    elif args[:2]==('git','ls-remote'):
                        return remote[-1]+' refs/heads/main'
                    elif args[0]=='gh':
                        return 'PUBLIC' if fault=='repo' else 'PRIVATE'
                    elif args[:2]==('git','remote'):
                        return publish.ORIGIN
                    else:
                        self.assertIn(args[1],('status','branch','rev-parse','merge-base'))
                        return command(*args)
                def probe(url,path):
                    if path=='/version':
                        if url==publish.URL:
                            return json.dumps(dict(ok=True,release='prior',revision=self.before[:8]))
                        return json.dumps(dict(ok=True,release=a.release,revision=self.sha[:8]))
                    if fault=='asset':
                        return b'wrong'
                    f='index.html' if path.startswith('/?') else path[1:].split('?')[0]
                    return (Path('dist')/f).read_bytes()
                with patch.object(ticket,'command',run),patch.object(ticket,'get',probe),patch('builtins.print') as sent:
                    if fault=='none':
                        ticket.main(a)
                        trigger,mode,blob=sent.call_args.args
                        self.assertEqual((trigger,mode),('~/nightline-release','apply'))
                        data=json.loads(base64.urlsafe_b64decode(blob))
                        validate(data,time.time())
                        self.assertEqual(data['sha'],self.sha)
                        self.assertEqual(remote,[self.before,self.sha])
                    else:
                        with self.assertRaises(ValueError):
                            ticket.main(a)
                        self.assertEqual(len(remote),1)
                        sent.assert_not_called()

    def test_success_replay_and_rollback(self):
        for fail in ('none','start','health','assets','WSS'):
            with self.subTest(fail=fail),tempfile.TemporaryDirectory() as tmp:
                state=Path(tmp)
                slot=state/'selector'
                slot.write_text(self.before)
                events=[]
                def start():
                    slot.write_text(self.sha)
                    if fail=='start':
                        raise RuntimeError('start')
                def check():
                    self.assertEqual(slot.read_text(),self.sha)
                    if fail in ('health','assets','WSS'):
                        raise RuntimeError(fail)
                def rollback():
                    slot.write_text(self.before)
                def release(base):
                    switch(self.t,state,base,start,check,rollback,events.append)
                with self.assertRaises(ValueError):
                    release(self.sha)
                self.assertEqual(events,[])
                if fail=='none':
                    release(self.before)
                    self.assertEqual(events,['starting','verified'])
                    self.assertEqual(slot.read_text(),self.sha)
                else:
                    with self.assertRaises(RuntimeError):
                        release(self.before)
                    self.assertEqual(events,['starting','failed','rolled-back'])
                    self.assertEqual(slot.read_text(),self.before)
                with self.assertRaises(FileExistsError):
                    release(self.before)


if __name__=='__main__':
    unittest.main(verbosity=2)
