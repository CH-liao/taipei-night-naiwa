// Final hull loss per point at impact. RPG and helicopter splash have
// their own columns. Piercing, corrosion and untyped wear bypass armor.
const row=(bullet,gatling,blast,heavy,structure,collision,impulse,crew,rocket,rocketBlast,chainBlast,chainDirect=structure)=>
  Object.freeze({bullet,gatling,blast,heavy,structure,collision,impulse,crew,rocket,rocketBlast,chainBlast,chainDirect,
    piercing:1,corrosion:1})
const civilian=row(1, .991875, 1, 1, 1, 1, 1, 1, 1.4, 1.4, 2)
const armed=row(.35, .991875, 1, 1, 1, 1, 1, 1, 1.4, 1.4, 2)

export const vehicleArmor=Object.freeze({
  bike:civilian, sedan:civilian, patrol:civilian, taxi:civilian, suv:civilian,
  sport:civilian, apex:civilian, gt:civilian, rally:civilian, nova:civilian,
  viper:civilian, f1:civilian, gt1:civilian, amphibian:civilian, buggy:civilian,
  semi:civilian, bus:civilian, firetruck:civilian, ambulance:civilian, excavator:civilian,
  superbike:civilian, naked:civilian, dirtbike:civilian, cruiser:civilian, motogp:civilian,
  dragster:civilian, maglev:civilian, jetski:civilian,
  hive:armed, mirage:armed, hovercar:armed, ufo:armed, heli:armed,
  bizjet:armed, skycar:armed, jetpack:armed,
  //             bullet, gatling, blast, heavy, structure, collision, impulse, crew, RPG, RPG splash, chain splash, chain direct (defaults to structure)
  frigate:   row(.196, .55545, .68, .8, 1, .71, .76, .72, 1.12, .952, 1.36),
  salvo:     row(.2345, .66455625, .8, .9, 1, .85, .87, .84, 1.26, 1.12, 1.6),
  fang:      row(.18, .357075, .43, .455, .5, .415, .435, .435, .637, .602, .86),
  mammoth:   row(.2485, .70423125, .83, .91, 1, .85, .9, .89, 1.274, 1.162, 1.66),
  mech:      row(.21, .595125, .73, .88, 1, .52, .48, .46, 1.232, 1.022, 1.46),
  railtank:  row(.21, .595125, .45, .67, 1, .28, .24, 0, .938, .63, 1.215, 1.35),
  spider:    row(.21, .595125, .84, .98, 1, .58, .64, .56, 1.372, 1.176, 1.68),
  skyfort:   row(.1085, .30748125, .68, .94, 1, .63, .32, .41, 1.316, .952, 1.36),
  ufo2:      row(.273, .7736625, .91, 1, 1, .89, .88, .74, 1.4, 1.274, 1.82),
  tank:      row(.4, .78, .35, .51, .83, .14, .075, 0, .714, .49, .945, 1.1205),
  apc:       row(.21, .595125, .41, .69, .74, .34, .23, .28, .966, .574, 1.107, .999),
  armored:   row(.21, .595125, .58, .81, .81, .53, .51, .46, 1.134, .812, 1.566, 1.0935),
  military:  row(.21, .595125, .72, .87, .91, .69, .73, .69, 1.218, 1.008, 1.44),
  gunship:   row(.21, .595125, .63, .86, .86, .81, .8, .56, 1.204, .882, 1.26),
  stealth:   row(.2625, .74390625, 1, 1, 1, .9, .85, .73, 1.4, 1.4, 2),
  b2:        row(.245, .6943125, 1, 1, 1, .92, .91, .68, 1.4, 1.4, 2),
  jet:       row(.2625, .74390625, 1, 1, 1, .87, .87, .7, 1.4, 1.4, 2),
  vtol:      row(.2625, .74390625, 1, 1, 1, .86, .87, .68, 1.4, 1.4, 2),
  hoverbike: row(.3045, .86293125, .95, 1, 1, .99, 1, 1, 1.4, 1.33, 1.9),
  tandem:    row(.1925, .54553125, .76, .94, 1, .8, .74, .71, 1.316, 1.064, 1.52),
  seawolf:   row(.24,.6,.55,.79,.92,.63,.7,.55,.98,.8,1),
  storm:     row(.27,.66,.57,.79,.96,.67,.71,.59,.98,.81,1),
  falcon:    row(.41,.85,.83,.94,1,.9,.9,.82,1,.9,1),
  tractor:   row(.29,.65,.62,.8,.94,.69,.76,.59,1,.8,1),
  lumen:civilian,kraken:row(.25,.6,.75,.75,.6,.4,.4,.66,.75,.75,.75),invert:row(.42,.8,.75,.86,1,.74,.8,.75,1,.8,1),
  voidwalker:row(.3,.7,.85,.85,.7,.6,.6,.65,.85,.85,.85),
  sub:       row(.105, .2975625, .55, .76, 1, .6, .65, .48, 1.064, .77, 1.1),
  yacht:     row(.2835, .80341875, .8, .94, 1, .73, .58, .83, 1.316, 1.12, 1.6),
  boat:      row(.3325, .94228125, .94, .99, 1, .89, .93, 1, 1.386, 1.316, 1.88),
  catamaran: row(.3185, .90260625, .9, .99, 1, .95, .91, 1, 1.386, 1.26, 1.8),
})
export const absorption=(v,source)=>(vehicleArmor[v?.kind]??civilian)[source]??1
export const crewAbsorption=(v,id,explosion)=>
  explosion&&v?.kind==='kraken'&&v.seats[0]===id ? .22 : absorption(v,'crew')
