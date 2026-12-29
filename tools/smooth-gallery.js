// Create a self-contained local index alongside the two sets of JPEGs.
// No images are served by the game or included in the release.
import {readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const [dir,before,after]=process.argv.slice(2)
if(![before,after].every(x=>/^[0-9a-f]{16}$/.test(x)))throw Error('Pass screenshot directory and two releases')
const files=readdirSync(dir).filter(f=>/^[a-zA-Z0-9-]+\.jpg$/.test(f)).sort()
const groups={
  '倉庫門邊遮擋':{wallFirst:'第一人稱',wallThird:'第三人稱',wallScope:'兩倍鏡',wallThermal:'熱影像'},
  '戰鬥與遮擋':{barrage:'密集飛彈',doorway:'門後走出',distantFire:'短槍遇遠射',backlight:'逆光瞄準',smoke:'戰術煙霧',crossing:'橫越車流',
    scope:'狙擊倍率',mirror:'後視鏡',turret:'砲塔瞄具',thermal:'熱影像',range:'裁切邊界',midfield:'交火與爆炸'},
  '城市與載具':{spawn:'出生點',downtown:'市中心夜景',flight:'飛行跨區',flyover:'連續低飛',park:'遊樂園',arcadeWest:'西門電玩城',
    arcadeEast:'樂園電玩城',boarding:'進入車輛',leaving:'離開車輛',hijackNear:'近側搶車',hijackFar:'遠側搶車',scopeSwitch:'連續開鏡'}
}
let nav='',body='',n=0
for(const [title,group] of Object.entries(groups)){
  nav+='<b>'+title+'</b>'
  for(const [clip,name] of Object.entries(group)){
    nav+='<a href="#'+clip+'">'+name+'</a>'
    body+='<section id="'+clip+'"><h2>'+name+'</h2>'
    for(const [version,quality] of [[before,'流暢'],[after,'極致流暢']]){
      body+='<h3>'+quality+'</h3>'
      for(const [id,at] of [['a','0.35'],['b','1.22'],['c','2.07']]){
        const file=files.findLast(f=>f.startsWith(version+'-')&&f.includes('-pictures-')&&f.endsWith('-'+clip+'-'+id+'.jpg'))
        if(!file)throw Error('Missing '+version+' '+clip+' '+id)
        n++
        body+='<a href="'+file+'"><img loading="lazy" alt="'+name+' '+quality+' '+at+' 秒" src="'+file+'"></a>'
      }
    }
    body+='</section>'
  }
}
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>台北夜線｜畫質對照</title>
<style>html{background:#0f161d;color:#e9f1ff;font:15px/1.6 system-ui}body{max-width:1820px;margin:auto;padding:2vw}nav{display:flex;flex-wrap:wrap;gap:.5em}b{flex-basis:100%}a{color:#72ead8}nav a{padding:.45em .65em;background:#1d303b;text-decoration:none;border-radius:5px}h2{grid-column:1/-1;margin:1em 0 0}h3{align-self:center;font-size:1em}section{display:grid;grid-template-columns:4.5em repeat(3,1fr);gap:.5vw}img{display:block;width:100%;aspect-ratio:16/9}section:target h2{color:#72ead8}@media(max-width:700px){section{grid-template-columns:repeat(3,1fr)}h3{grid-column:1/-1;margin:.2em 0}}</style>
<h1>台北夜線｜畫質對照</h1><p>單人訪客固定動作重播，1280 × 720。每組上排為原流暢 ${before}，下排為極致流暢 ${after}。由左至右為 0.35、1.22、2.07 秒。點圖可檢視原始繪圖像素。截圖輪獨立執行，未計入效能數字。畫布截圖只涵蓋 3D 場景。</p><nav>${nav}</nav>${body}</html>`
writeFileSync(join(dir,'index.html'),html)
console.log(n+' captured frames')
