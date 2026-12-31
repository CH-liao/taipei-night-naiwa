// Derive both close lettering and the distant atlas from the local player's
// authoritative snapshot. Only a successful action can change a sign.
export const statuses={
  card:'行程已讀取',badge:'已取得識別證',pass:'已有 B4 權限',override:'迴路已啟動',
  breach:'南鎖已切斷',testB:'回傳光束',open:'艙門已開啟',opening:'艙門開啟中',wake:'核心已啟動',
  switch:'礦車已抬升',fan:'排風已停止',clock:'慢速播放中',normal:'正常播放中',
  supply:'已領取補給',reactor:'備用電源供電',main:'主電源供電',prototype:'門禁已解除',
  tank:'生物隔離中',line:'組裝進行中',queue:'等待交付',done:'已完成',sim:'訓練進行中',
  sonar:'已追蹤回聲',release:'已認證',waking:'解纜中',sub:'船閘已開',test:'魚雷已發射',
  medical:'已處置',meal:'已補充體力',inn:'泡湯中',command:'已領取頭盔',power:'已恢復供電',
  home:'已接單',ruins:'已取得殘頁',terminal:'已取得許可',ship:'探照燈已開',rig:'已關井',
  aquarium:'觀測中',sky:'已觀測',atc:'已回傳航路',delivered:'已交件',read:'已解讀',
  g0:'正常重力',g1:'月球重力',g2:'反向重力',g3:'零重力',g4:'脈衝重力'
}
export function statusAt(op,p,t,craft){
  if(!p?.hp)return
  const lab=p.lab,task=p.taskEnd>t&&p.nextLab,v=p.visit
  switch(op){
    case 'card':return task==='badge'||p.readSchedule&&p.pass?'card':p.pass?'pass':null
    case 'badge':return p.pass&&(p.readSchedule?'badge':'pass')
    case 'override':return p.pass?'pass':(task==='testA'||task==='testB')&&op
    case 'testB':return task==='testB'&&op
    case 'breach':case 'breaker':return p.pass?'pass':op==='breach'&&task==='breaker'&&op
    case 'open':case 'leave':return lab?.vaultEnd>t&&(lab.vaultOpen?'open':'opening')
    case 'wake':return p.voidAccess&&p.voidAccess===craft?.get('cclassified')?.generation&&(p.startEnd>t?'waking':'wake')
    case 'switch':case 'fan':return lab?.[op]>t&&op
    case 'clock':return lab?.slow>t?'clock':lab?.delaySum&&'normal'
    case 'gravity':return lab?.backup>t?'reactor':lab?.gravity!=null&&'g'+lab.gravity
    case 'reactor':return lab?.backup>t?op:lab?.backup===0&&'main'
    case 'prototype':return lab?.backup>t&&op
    case 'supply':return p.labKitUntil>t&&op
    case 'tank':return lab?.bio>t&&op
    case 'line':return lab?.line>t?op:lab?.queued?'queue':(lab?.inspected>t||lab?.delivered>t)&&'done'
    case 'sim':return lab?.demoEnd>t&&op
    case '裝甲補給':return p.abyssKitUntil>t&&'supply'
    case '第九道回聲':return p.sonarRead&&'sonar'
    case '機密解除':{
      const k=craft?.get('cabyss')
      return p.clearance&&p.clearance===k?.generation&&(k.waking>t?'waking':'release')
    }
    case '潛艇登艦':return craft?.get('cabyss')?.hatch>t&&'sub'
    case '魚雷試驗':return p.trial?.end>t&&'test'
    case 'medical':case 'tower':case 'mall':return v?.meal===op&&v.medAt>t&&(op==='medical'?op:'meal')
    case 'inn':return p.bathing&&op
    case 'command':return v?.helmet&&p.helmet===50&&op
    case 'sky':return v?.stars&&op
    case 'power':return v?.grid>t&&op
    case 'powerUp':return v?.energy&&!(v.grid>t)&&'done'
    case 'home':return v?.order>t&&op
    case 'handoff':return v?.freight&&!(v.order>t)&&'delivered'
    case 'ruins':return v?.page&&op
    case 'archive':return v?.ghost&&'read'
    case 'terminal':return v?.permit>t&&op
    case 'atc':return v?.runway&&op
    case 'aquarium':if(v?.aquarium)return 'done'
    // fall through
    case 'ship':case 'rig':return p.survey?.id===op&&p.survey.end>t&&op
  }
}
export function venueKey(key,y,z){
  if(key==='power'&&y>0)return 'powerUp'
  if(key==='home'&&z===-1579)return 'handoff'
  if(key==='ruins'&&y===111)return 'archive'
  return key
}
