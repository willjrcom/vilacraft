import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJoystickTaps} from '../frontend/touch-controls.js';
import {photoSize,copyPhotoFrame,photoFile,fileSharingAvailable} from '../frontend/photo-capture.js';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
test('joystick double taps toggle once, not during an ordinary drag or long press',()=>{
 const taps=createJoystickTaps();
 const tap=(time,x=100)=>{taps.start(1,x,100,time);return taps.end(1,x,100,time+35)};
 assert.equal(tap(0),false);assert.equal(tap(120),true);assert.equal(tap(240),false);
 taps.start(1,100,100,350);taps.move(1,149,100);assert.equal(taps.end(1,100,100,400),false);
 assert.equal(tap(470),false);assert.equal(tap(600),true);
 taps.start(1,100,100,700);assert.equal(taps.end(1,100,100,1000),false);
 assert.equal(tap(1100),false);taps.reset();assert.equal(tap(1200),false);
 taps.start(1,100,100,1300);assert.equal(taps.end(1,100,100,1330,true),false);
 assert.equal(tap(1400),false);assert.equal(tap(1800),false);
});
test('run stays active only while pointer is held and joystick release does not cancel it',()=>{
 assert.match(html,/runPointer=e.pointerId;\$\('run'\).setPointerCapture\(e.pointerId\);touchRun=true/);
 assert.match(html,/\['pointerup','pointercancel','lostpointercapture'\]\)\$\('run'\).addEventListener\(event,e=>\{if\(e.pointerId===runPointer\)releaseRun\(\)/);
 assert.match(html,/function releaseRun\(\)\{runPointer=null;touchRun=false/);
 assert.match(html,/if\(!keepTaps\)\{joystickTaps.reset\(\);releaseRun\(\)\}/);
 assert.match(html,/if\(toggle&&!ride\)touchCrouch=!touchCrouch;resetJoystick\(true\)/);
});
test('photo keeps its aspect ratio and bounds resolution, without upscaling',()=>{
 assert.deepEqual(photoSize(3200,1800,1440),{width:1440,height:810});
 assert.deepEqual(photoSize(1080,1920,1440),{width:810,height:1440});
 assert.deepEqual(photoSize(720,400),{width:720,height:400});
 const src={width:3200,height:1800},calls=[];
 const target={getContext:(type,options)=>{assert.equal(type,'2d');assert.equal(options.alpha,false);return {drawImage:(...args)=>calls.push(args)}}};
 copyPhotoFrame(src,target,1440);assert.equal(target.width,1440);assert.equal(target.height,810);assert.deepEqual(calls,[[src,0,0,1440,810]]);
});
test('photo encoder produces a shareable JPEG file without downloading',async()=>{
 const file=await photoFile({toBlob:(cb,type,quality)=>{assert.equal(type,'image/jpeg');assert.equal(quality,.9);cb(new Blob(['data'],{type}))}},'vila.jpg');
 assert.equal(file.name,'vila.jpg');assert.equal(file.type,'image/jpeg');
 assert.equal(fileSharingAvailable({share(){},canShare:({files})=>files[0]===file},file),true);
 assert.equal(fileSharingAvailable({share(){},canShare:()=>false},file),false);
 assert.equal(fileSharingAvailable({},file),false);
 assert.equal(fileSharingAvailable({share(){},canShare(){throw Error()}},file),false);
 assert.match(html,/if\(photoRequested\)photoArea.visible=false;r.render\(scene,photoCamera\);if\(photoRequested\)capturePhotoFrame\(\)/);
 assert.match(html,/photoDialog.showModal\(\);[\s\S]*?requestAnimationFrame\(\(\)=>requestAnimationFrame/);
 assert.match(html,/\$\('photoSave'\).onclick=\(\)=>\{[\s\S]*?a.download=capturedPhoto.name/);
 assert.match(html,/navigator.share\(\{files:\[capturedPhoto\]/);
});
