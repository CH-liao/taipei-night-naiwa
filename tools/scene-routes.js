// [district, walk x/z/yaw, drive x/z/yaw, fly x/y/z/yaw].
// The scene tool and the offline traversal tests must use the same starts.
export const districts=[
  ['台科大',[-38,827,0],[-38,818,0],[24,82,575,0]],
  ['台大',[15,508,1.57],[56,517,1.57],[28,69,516,1.57]],
  ['西門',[-606,55,1.57],[-686,-96,1.57],[-701,94,4,1.57]],
  ['信義',[424,-193,-2.68],[576,-82,3.14],[449,129,-133,1.57]],
  ['北平',[134,-495,1.57],[123,-480,1.57],[98,82,-491,1.57]],
  ['南港',[657,241,3.14],[579,192,1.57],[564,84,212,1.57]],
  ['樂園',[83,-866,0],[20,-672,1.57],[23,91,-678,3.14]]
]

// Roadside approaches from level ground. Walk for 68 ticks, then release
// for 37. The preview and the regression use the same starts and timing.
export const stationWalks=[
  ['地下道東側',111,-538,-1],['東側北坡',111,-541,-1],
  ['地下道西側',81,-415,1],['西側北坡',81,-538,1],['東側南坡',111,-415,-1]
].map(([name,x,z,dx])=>({name,x,z,dx,steps:68,rest:37}))
