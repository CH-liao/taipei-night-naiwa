// Curated in-process regression. No online suite, peer launch, profile store or test discovery in archived trees.
import {spawnSync} from 'node:child_process'
import {readdirSync} from 'node:fs'
const suites=`acceleration arsenal-wheel arsenal atlas-integration camera cars city client craft-art craft-feel
craft-picker entry facilities fleet-contracts fleet-crew fleet-integration flight-wall-index frog-life glass gun-preview
hud human-parts input jump kinematics landing look map motion mount-art obstacles parking-q people reload render
road-feel road-integrity route-bearing seat-posture shape sport-controls sport-custom sport-shell sport-wear
sync throw-art urban utility-bus utility-controls utility-data utility-doors utility-models
weapon-rig wheel-move world-regions`.split(/\s+/)
const files=[...suites.map(k=>k+'.test.js'),...readdirSync('test').filter(k=>/^solo-[\w-]+\.test\.js$/.test(k))]
console.log('Single guest / offline · '+files.length+' files')
const r=spawnSync(process.execPath,['--test','--test-concurrency=3',...files.map(f=>'test/'+f)],{stdio:'inherit'})
if(r.error)throw r.error
process.exitCode=r.status??1
