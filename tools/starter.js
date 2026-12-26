// Compare the first room snapshot with the published starter kit. No grants,
// profile edits or fallback pickups: a missing weapon must fail the check.
export function checkStarter(p){
  if(p.money!==1_000_000||p.weapon!==0||p.inventory?.length!==9)throw Error('新角色開局金額或武器錯誤')
  for(const [k,clip] of [0,0,12,30,6,25,5,1,1].entries()){
    const slot=p.inventory[k],reserve=k<7?clip*60:29
    if(slot?.ammo!==clip||slot.reserve!==reserve)throw Error('新角色武器或彈藥錯誤 #'+k)
  }
}
