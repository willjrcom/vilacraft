import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createFrameGuard} from '../frontend/frame-guard.js';
import {walkAnimation} from '../frontend/bike-rig.js';
import {navigationPath} from '../frontend/navigation-grid.js';

const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+a.length));

test('the actual white cat and black dog keep updating when the navigation grids become ready',()=>{
 // Execute the same functions as the game, not copies of their logic.
 const code=[
  part('function nearestPetVisitor(','function whiteEscapeRoute('),
  part('function animateWhiteCat(','// Friendly black dog'),
  part('function animateFriendlyDog(','// Contextual, single-animal interaction'),
  part('function doorAgents(','function animateOriginalDoors('),
  part('function animatePets(','$(\'startWalk\').onclick')
 ].join('\n');
 const dog={kind:'mutt',root:{position:{x:0,y:0,z:0}},route:[],progress:0,tail:{rotation:{}},head:{rotation:{}}};
 const cat={kind:'cat',root:{position:{x:5,y:1,z:0}},route:[]};
 const golden={root:{visible:true}},fatCat={};
 let petUpdates=0,actionUpdates=0;
 const context=vm.createContext({
  mode:'walk',cam:{position:{x:1.5,z:0}},feetY:0,jumpY:0,
  village:{player:{id:1}},remotePlayers:new Map([[2,{root:{position:{x:5.5,y:1,z:0}}}]]),
  pets:{},golden,fatCat,animalList:[dog,cat],heldPet:null,originalHouse:true,petMapsReady:false,
  $:id=>({value:'all',hidden:true}),
  carryFurnitureFrame:()=>{},updatePetAction:()=>actionUpdates++,isSimLeader:()=>true,
  syncPetResidence:()=>{},inPool:()=>false,X:x=>x,Z:z=>z,scale:1,
  WHITE_ALERT:4.5,WHITE_SAFE:7.2,WHITE_SPRINT:10.5,DOG_NOTICE:3.4,DOG_LOSE:7,DOG_STOP:1,DOG_FOLLOW_SPEED:2.65,
  dogFollowRoute:p=>{p.route=[1];p.followPlan=.55;return true},whiteEscapeRoute:p=>{p.route=[1];p.fleePlan=.35;return true},
  animateLand:()=>petUpdates++,animateExplorerCat:()=>petUpdates++,petTurn:()=>{}
 });
 vm.runInContext(code+'\nanimatePets(.016)',context);
 assert.equal(petUpdates,0);
 context.petMapsReady=true;
 vm.runInContext('for(let i=0;i<300;i++)animatePets(.016)',context);
 assert.equal(petUpdates,600);
 assert.equal(actionUpdates,301);
 assert.equal(dog.visitor.x,1.5);
 assert.equal(cat.visitor.x,5.5);
 assert.equal(dog.following,true);
 assert.equal(cat.fleeing,true);
 // On another floor neither animal should react to the local player.
 context.mode='orbit';context.remotePlayers.clear();
 assert.equal(vm.runInContext('nearestPetVisitor(animalList[0])',context),null);
});

test('failed optional frame stages back off, allow others to run and recover',()=>{
 let time=0,calls=0,renders=0,errors=[],recovered=[];
 const guard=createFrameGuard({now:()=>time,onError:(p,e)=>errors.push([p,e.message]),onRecovery:p=>recovered.push(p)});
 const pets=()=>{calls++;throw Error('pet simulation test')};
 for(let i=0;i<120;i++){
  guard.run('pets',pets);
  guard.run('graphics',()=>renders++);
  time+=16;
 }
 assert.equal(renders,120);
 assert.ok(calls>=3&&calls<10,'backoff prevents exception storms');
 assert.equal(errors.length,1);
 time=100000;
 assert.equal(guard.run('pets',()=>calls++),true);
 assert.deepEqual(recovered,['pets']);
 assert.equal(guard.run('pets',()=>calls++),true);
});

test('a real gameFrame still processes movement and renders when animal animation fails',()=>{
 const camera={position:{x:0,y:1.7,z:0},rotation:{set(){}},};let time=0,rendered=0,moved=0,network=0;
 const no=()=>{},guard=createFrameGuard({now:()=>time,onError:no});
 const context=vm.createContext({
  $:()=>({open:false,hidden:true}),gameOnline:()=>true,syncOnlineUI:no,
  lastActivePose:null,lastActivePoseSentAt:0,frameGuard:guard,animateDoors:no,mode:'walk',ride:null,localBedRest:null,updateBedAction:no,wallSprayPointer:null,updateCrouch:no,keys:{w:true},
  yaw:0,pitch:0,onStair:false,joystick:{x:0,y:0},selfie:null,config:{open:false},builderOpen:false,
  controlInput:()=>({heading:0,vertical:0,dx:.03,dz:0}),cam:camera,performance:{now:()=>time},prankSlipUntil:0,
  walkingMotion:{},walkAnimation,updateRide:no,advanceSlide:()=>false,advanceMovement:(x)=>{camera.position.x+=x;moved++},advanceVertical:no,
  updateSwimButton:no,T:{MathUtils:{lerp:(a,b,t)=>a+(b-a)*t}},feetY:0,jumpY:0,playerEyeHeight:()=>1.7,overhead:()=>Infinity,
  texture:()=>({offset:{x:0}}),animatePets:()=>{throw Error('simulated pet failure')},animateAddedAnimals:no,animatePeople:no,
  syncActors:no,syncRemoteCarry:no,updateDropMarker:no,buildDraft:null,tickVillage:()=>network++,updatePranks:no,
  updateDistanceLOD:no,updateMinimap:no,cameraPerspective:'first',thirdAvatar:null,r:{render:()=>rendered++},scene:{}
 });
 vm.runInContext(part('function gameFrame(dt){','function resizeGameViewport()'),context);
 for(let i=0;i<300;i++){time+=16;vm.runInContext('gameFrame(.016)',context)}
 assert.equal(rendered,300);assert.equal(network,300);assert.equal(moved,300);
 assert.ok(camera.position.x>8);
});

test('navigation paths return immediately when a parent is missing, cyclic or outside the grid',()=>{
 assert.deepEqual(navigationPath(Int32Array.from([0,0,1,2]),0,3),[1,2,3]);
 assert.deepEqual(navigationPath(Int32Array.from([0,-1,1]),0,2),[]);
 assert.deepEqual(navigationPath(Int32Array.from([0,2,1]),0,2),[]);
 assert.deepEqual(navigationPath(Int32Array.from([0,9]),0,1),[]);
 assert.deepEqual(navigationPath(Int32Array.from([0,0]),-1,1),[]);
});
