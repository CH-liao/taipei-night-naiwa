// Grip at rest, kinetic grip, extra rolling deceleration, impact spectrum,
// airborne dust/spray and track colour. Shared by road physics and feedback.
export const finishes={}
for(const [id,staticGrip,slide,drag,hz,dust,mark] of [
  ['asphalt',1,.86,0,740,0xc5cad1,0x131317],
  ['wet',.79,.64,.03,980,0xc5d8e5,0x29353a],
  ['puddle',.58,.46,.43,1620,0xd6eafa,0x364049],
  ['concrete',.98,.85,.01,810,0xcabeb0,0x262526],
  ['tile',.84,.67,.012,1430,0xe1d9c5,0x252123],
  ['stone',.91,.78,.034,1180,0xb1ac9f,0x252523],
  ['metal',.77,.58,.02,2180,0xffcf76,0x302a24],
  ['timber',.82,.69,.086,470,0xd0ad78,0x493522],
  ['grass',.59,.51,.69,350,0x9b9b6a,0x444630],
  ['mud',.43,.38,1.3,520,0x85694e,0x43281b],
  ['gravel',.66,.56,.63,1660,0xc6b399,0x675447],
  ['sand',.49,.4,1.1,580,0xdbc39e,0x866749],
  ['curb',.74,.64,.13,810,0xcabeb0,0x242224],
  ['slope',.98,.84,0,775,0xc5cad1,0x171619],
  ['bridge',.98,.85,0,965,0xc5cad1,0x18171a],
  ['water',.45,.34,1.8,2050,0xc5daef,0x293539],
  ['lab',.65,.48,.008,2480,0xaedeee,0x293a43]
]) finishes[id]={staticGrip,slide,drag,hz,dust,mark}

// Use the same catchments as the wet pavement. Drying is slower in hollows.
export function roadMoisture(x,z,rain){
  return rain*(1+(1-rain)*.34*Math.sin(x*.031+z*.009)*Math.cos(z*.043))
}
