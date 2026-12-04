import guardrail from './guardrail.js?v=__BUILD_ID__';
import lightFixture from './light-fixture.js?v=__BUILD_ID__';
// Geometry variants that share a definition reuse a single resource.
import piece0 from './sofa.js?v=__BUILD_ID__';
import piece1 from './chair.js?v=__BUILD_ID__';
import piece2 from './table.js?v=__BUILD_ID__';
import piece3 from './tv.js?v=__BUILD_ID__';
import piece4 from './bed.js?v=__BUILD_ID__';
import piece5 from './wardrobe.js?v=__BUILD_ID__';
import piece6 from './fridge.js?v=__BUILD_ID__';
import piece7 from './stove.js?v=__BUILD_ID__';
import piece8 from './counter-sink.js?v=__BUILD_ID__';
import piece9 from './cabinet-sink.js?v=__BUILD_ID__';
import piece10 from './toilet.js?v=__BUILD_ID__';
import piece11 from './shower.js?v=__BUILD_ID__';
import piece12 from './lounger.js?v=__BUILD_ID__';
import piece13 from './planter.js?v=__BUILD_ID__';
import piece14 from './pergola.js?v=__BUILD_ID__';
import piece15 from './door.js?v=__BUILD_ID__';
import piece16 from './window.js?v=__BUILD_ID__';
import piece17 from './window-insert.js?v=__BUILD_ID__';
import piece18 from './wall.js?v=__BUILD_ID__';
import piece19 from './glasswall.js?v=__BUILD_ID__';
import piece20 from './partition.js?v=__BUILD_ID__';
import piece21 from './fence.js?v=__BUILD_ID__';
import piece22 from './fence-variants.js?v=__BUILD_ID__';
import piece23 from './door-leaves.js?v=__BUILD_ID__';
import piece24 from './grassfloor.js?v=__BUILD_ID__';
import piece25 from './floor-finishes.js?v=__BUILD_ID__';
import piece26 from './sign.js?v=__BUILD_ID__';
import piece27 from './stairs.js?v=__BUILD_ID__';
import piece28 from './pitched-roof.js?v=__BUILD_ID__';
import piece29 from './roofmetal.js?v=__BUILD_ID__';
import piece30 from './glassroof.js?v=__BUILD_ID__';
import piece31 from './roofpergola.js?v=__BUILD_ID__';
import piece32 from './pool.js?v=__BUILD_ID__';
import piece33 from './poolladder.js?v=__BUILD_ID__';
import piece34 from './poolside.js?v=__BUILD_ID__';
import piece35 from './swing.js?v=__BUILD_ID__';
import piece36 from './slide.js?v=__BUILD_ID__';
import piece37 from './sandbox.js?v=__BUILD_ID__';
import piece38 from './bench.js?v=__BUILD_ID__';
import piece39 from './picnic.js?v=__BUILD_ID__';
import piece40 from './umbrella.js?v=__BUILD_ID__';
import piece41 from './grill.js?v=__BUILD_ID__';
import piece42 from './gardenlight.js?v=__BUILD_ID__';
import piece43 from './planterbox.js?v=__BUILD_ID__';
import piece44 from './tree.js?v=__BUILD_ID__';
import piece45 from './box.js?v=__BUILD_ID__';
export const pieceModels={
 outdoorsofa:piece0,
 sofa:piece0,
 chair:piece1,
 table:piece2,
 tv:piece3,
 bed:piece4,
 single:piece4,
 wardrobe:piece5,
 wallcabinet:piece5,
 night:piece5,
 fridge:piece6,
 stove:piece7,
 counter:piece8,
 sink:piece8,
 countermodule:piece9,
 kitchensink:piece9,
 kitchensinkdouble:piece9,
 bathvanity:piece9,
 bathpedestal:piece9,
 toilet:piece10,
 shower:piece11,
 lounger:piece12,
 planter:piece13,
 pergola:piece14,
 door:piece15,
 widewindow:piece16,
 window:piece16,
 windowinsert:piece17,
 widewindowinsert:piece17,
 wall:piece18,
 shortwall:piece18,
 brickwall:piece18,
 glasswall:piece19,
 partition:piece20,
 fence:piece21,
 fencewood:piece22,
 fencewhite:piece22,
 fencemetal:piece22,
 glassrail:guardrail,
 metalrail:guardrail,
 fenceranch:piece22,
 sliding:piece23,
 doorwood:piece23,
 doorwhite:piece23,
 doordark:piece23,
 doorglass:piece23,
 doordouble:piece23,
 doorfrench:piece23,
 doorbarn:piece23,
 gatehousemetal:piece23,
 gatehousewood:piece23,
 gatewood:piece23,
 gatemetal:piece23,
 doorsaloon:piece23,
 gatedouble:piece23,
 grassfloor:piece24,
 woodfloor:piece25,
 deck:piece25,
 tilefloor:piece25,
 stonefloor:piece25,
 path:piece25,
 sign:piece26,
 signlarge:piece26,
 buildstairs:piece27,
 stairsconcrete:piece27,
 stairsmetal:piece27,
 stairsglass:piece27,
 stairsl:piece27,
 gable:piece28,
 shedroof:piece28,
 roofmetal:piece29,
 glassroof:piece30,
 roofpergola:piece31,
 pool:piece32,
 poolsmall:piece32,
 spa:piece32,
 poolladder:piece33,
 poolside:piece34,
 swing:piece35,
 slide:piece36,
 sandbox:piece37,
 bench:piece38,
 picnic:piece39,
 umbrella:piece40,
 grill:piece41,
 gardenlight:piece42,
 ceilinglamp:lightFixture,
 pendantlamp:lightFixture,
 ceilingspot:lightFixture,
 walllamp:lightFixture,
 floorlamp:lightFixture,
 planterbox:piece43,
 tree:piece44,
 default:piece45,
};
export function drawPiece(type,context){return (pieceModels[type]||pieceModels.default)(context)}
