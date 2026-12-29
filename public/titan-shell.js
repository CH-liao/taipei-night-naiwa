// Local solid slabs and openings shared by the server ray and the body mesh.
// [x, y, z, width, height, depth]
export const mechChest=[
  [0,4.0675,0,2.41,1.065,1.8],
  [0,5.3225,0,2.41,.085,1.8],
  [0,4.94,-.4,2.41,.68,1],
  ...[-1,1].map(s=>[s*.91,4.94,.5,.59,.68,.8])
]
export const bridgePosts=Array.from({length:7},(_,j)=>-4.91+.54*j)
export const bridgeWalls=[
  [-2.6,3.16,-3.47,1.88,.25,3.81],
  [-2.6,3.785,-5.16,2.14,1.03,.12],
  [-2.6,3.785,-1.45,2.14,1.03,.09],
  ...[-1,1].flatMap(s=>[
    [-2.6+s*1.05,3.785,-3.305,.08,1.03,3.71],
    [-2.6+s*1.05,4.59,-1.45,.095,.58,.095],
    ...bridgePosts.map(z=>[-2.6+s*1.05,4.59,z,.12,.58,.068])
  ]),
  [-2.6,4.97,-3.28,2.27,.19,3.98]
]
const sweep=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const {sin,cos,PI}=Math
function dome(x,y,z,w,h,d){
  return sweep(9,t=>sweep(24,u=>{
    const r=cos(t*PI/2),a=2*PI*u
    return [x+w*r*sin(a),y+h*sin(t*PI/2),z+d*r*cos(a)]
  }))
}
export function titanPanes(kind,pane){
  if(kind==='mech')return [pane([4.6,5.28].map(y=>[-.615,.615].map(x=>[x,y,.955-.14*(y-4.94)])))]
  if(kind==='ufo2')return [pane(dome(0,1.55,.2,1.37,1.27,1.64))]
  const out=[]
  if(kind==='skyfort'){
    for(const z of [-1.45,-5.16])out.push(pane([4.3,4.875].map(y=>[-3.65,-1.55].map(x=>[x,y,z]))))
    const ends=[-5.16,...bridgePosts,-1.45]
    for(const s of [-1,1])for(let j=1;j<ends.length;j++){
      out.push(pane([4.3,4.875].map(y=>[ends[j-1],ends[j]].map(z=>[-2.6+s*1.05,y,z]))))
    }
    for(const s of [-1,1])for(const z of [2.4,5.81])out.push(pane(dome(3.65*s,3.4,z+.33,.195,.145,.415)))
  }
  return out
}
