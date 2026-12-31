import {campusPOIs} from './campus.js'
import {halls} from './arcade.js'
import {rides} from './rides.js'
import {districts} from './world-regions.js'

export const destinations=[
  ...campusPOIs.map(p=>({...p,use:p.id?'臺科大校園':'臺大校園'})),...rides.map(p=>({...p,use:'月台按 E 候車或登乘 · F 離座'})),
  {name:'西門紅樓',x:-603,z:41,use:'西門映街'},
  {name:'香堤空橋',x:560.5,z:-143,use:'信義商圈'},
  ...halls.map(p=>({...p,z:p.cz+20,use:'走到機台前按 E 遊玩'})),
  {name:'極限光軌特技場',x:8,z:-754,use:'向東加速飛躍'},
  {name:'南港機甲整備庫',x:720,z:209,use:'重裝載具停放'},
  ...districts.slice(14)]
