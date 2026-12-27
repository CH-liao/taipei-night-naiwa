// Compare the first room snapshot with the published starter kit. No grants,
// profile edits or fallback pickups: a missing weapon must fail the check.
export const starterKit=[
  [0,0],[0,0],[12,720],[30,1800],[6,360],[25,1500],[5,300],[1,29],[1,29],
  [0,0],[0,0],[8,480],[15,900],[32,1920],[8,480],[30,1800],[20,1200],
  [4,240],[10,600],[300,6000],[1,12],[6,36],[1,29],[1,29]
]
export function checkStarter(p){
  if(p.money!==1_000_000||p.weapon!==0||p.inventory?.length!==starterKit.length)throw Error('新角色開局金額或武器錯誤')
  for(const [k,[clip,reserve]] of starterKit.entries()){
    const slot=p.inventory[k]
    if(slot?.ammo!==clip||slot.reserve!==reserve)throw Error('新角色武器或彈藥錯誤 #'+k)
  }
}
