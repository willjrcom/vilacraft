import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {buildFrontend} from '../scripts/build-frontend.mjs';

const source=fileURLToPath(new URL('../frontend/',import.meta.url));
const changed=(a,b)=>Object.keys(a).filter(key=>a[key].version!==b[key].version);
test('a single model change updates only its own resource and shared variants',()=>{
 const dir=mkdtempSync(join(tmpdir(),'vila-versions-'));
 try{
  const copy=join(dir,'source');cpSync(source,copy,{recursive:true});
  const one=buildFrontend(copy,join(dir,'one'),{compress:false});
  const model=join(copy,'models/sofa.js');
  writeFileSync(model,readFileSync(model,'utf8').replace('0xe1d9cf','0xcccccc'));
  const two=buildFrontend(copy,join(dir,'two'),{compress:false});
  assert.notEqual(one.build,two.build);
  assert.deepEqual(changed(one.files,two.files),['/models/sofa.js']);
  assert.deepEqual(changed(one.objects,two.objects).sort(),['outdoorsofa','sofa']);
  assert.equal(one.files['/vendor/three.module.js'].url,two.files['/vendor/three.module.js'].url);
  assert.equal(one.files['/game.js'].url,two.files['/game.js'].url);
  assert.equal(one.objects.wall.version,two.objects.wall.version);
  assert.equal(one.objects.gable.version,two.objects.gable.version);
  const shell=join(copy,'index.html');writeFileSync(shell,readFileSync(shell,'utf8').replace(/Build 1\.1\.\d+/,'Build 9.9.99'));
  const three=buildFrontend(copy,join(dir,'three'),{compress:false});
  assert.deepEqual(changed(two.files,three.files),[]);
  assert.deepEqual(changed(two.objects,three.objects),[]);
  assert.notEqual(two.build,three.build);
  writeFileSync(shell,readFileSync(shell,'utf8').replace("sofa:{name:'Sofá'","sofa:{name:'Sofá grande'"));
  const four=buildFrontend(copy,join(dir,'four'),{compress:false});
  assert.deepEqual(changed(three.files,four.files),['/catalog.js']);
  assert.deepEqual(changed(three.objects,four.objects),['sofa']);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('published shell resolves every module and character asset via its own hash',()=>{
 const dir=mkdtempSync(join(tmpdir(),'vila-manifest-'));
 try{
  const manifest=buildFrontend(source,join(dir,'frontend'),{compress:false});
  const html=readFileSync(join(dir,'frontend','index.html'),'utf8');
  const admin=readFileSync(join(dir,'frontend','admin.html'),'utf8');
  const game=readFileSync(join(dir,'frontend','game.js'),'utf8');
  const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const browserManifest=JSON.parse(html.match(/id="assetVersionManifest">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(browserManifest,manifest);
  assert.equal(imports.three,manifest.files['/vendor/three.module.js'].url);
  assert.equal(imports['/vendor/three.module.js'],imports.three);
  assert.ok(html.includes('src="'+manifest.files['/game.js'].url+'"'));
  assert.ok(html.includes('href="'+manifest.files['/game.css'].url+'"'));
  assert.ok(html.indexOf('<script type="importmap">')<html.indexOf('<link rel="modulepreload"'));
  assert.ok(game.includes("import {catalog} from './catalog.js';"));
  assert.doesNotMatch(game,/const catalog=\{/);
  assert.ok(admin.includes('src="'+manifest.files['/admin.js'].url+'"'));
  assert.ok(admin.includes('<script type="importmap">'));
  assert.doesNotMatch(game,/__BUILD_ID__/);
  assert.doesNotMatch(html,/__BUILD_ID__/);
  assert.ok(Object.keys(manifest.objects).length>=100);
  for(const entry of Object.values(manifest.objects)) assert.ok(manifest.files[entry.resource]);
  for(const [p,entry] of Object.entries(manifest.files)){
   if(p.endsWith('.js')){
    assert.equal(imports[p],entry.url);
    const code=readFileSync(join(dir,'frontend',p.slice(1)),'utf8');
    for(const match of code.matchAll(/(?:from\s+|import\s*\(\s*)['"]((?:\.\.?\/)[^'"]+\.js)['"]/g)){
     const target=new URL(match[1],'https://vila.example'+p).pathname;
     assert.ok(imports[target],p+' -> '+target);
    }
   }
  }
  const resolver=html.match(/<script>(window\.vilaResourceManifest=[\s\S]*?)<\/script>/)[1];
  const ctx={window:{},document:{getElementById:()=>({textContent:JSON.stringify(manifest)})},location:{href:'https://vila.example/',origin:'https://vila.example'},URL};
  vm.runInNewContext(resolver,ctx);
  assert.equal(ctx.window.vilaAssetURL('./assets/characters/Male_Suit.glb'),manifest.files['/assets/characters/Male_Suit.glb'].url);
  assert.equal(ctx.window.vilaAssetURL('/api/world'),'/api/world');
  assert.equal(ctx.window.vilaAssetURL('https://outside.example/a.js'),'https://outside.example/a.js');
 }finally{rmSync(dir,{recursive:true,force:true})}
});
