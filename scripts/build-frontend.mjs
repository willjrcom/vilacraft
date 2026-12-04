// Generate an immutable resource map from the exact bytes shipped in the image.
// The version of a resource never depends on an unrelated release or file.
import {createHash} from 'node:crypto';
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve,join,relative,dirname} from 'node:path';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';

const hash=value=>createHash('sha256').update(value).digest('hex').slice(0,24);
function walk(dir){
 return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);
}
const publicPath=(root,file)=>'/'+relative(root,file).split('\\').join('/');
const read=file=>readFileSync(file,'utf8');
const compact=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const replaceReleaseRefs=source=>source.replaceAll('?v=__BUILD_ID__','');

// Every object has its own catalog identity. Related shapes may depend on
// the same geometry source, just as several materials can share a mesh.
function objectManifest(html,registry,files){
 const mappings=new Map([...registry.matchAll(/import (\w+) from '\.\/([^']+\.js)(?:\?v=__BUILD_ID__)?';/g)].map(m=>[m[1],'/models/'+m[2]]));
 const selectors=new Map([...registry.matchAll(/^ (\w+):(\w+),$/gm)].map(m=>[m[1],mappings.get(m[2])]));
 const catalog=html.match(/const catalog=\{\n([\s\S]*?)\n\};/)?.[1];
 if(!catalog||!selectors.get('default'))throw new Error('Could not read model catalog/registry');
 const base=html.slice(html.indexOf('function makeBuildModel('),html.indexOf('const buildGlass='));
 const result={};
 const deps={
  '/models/wall.js':['/window-inserts.js'],
  '/models/stairs.js':['/stairs.js'],
  '/models/pitched-roof.js':['/roof-geometry.js'],
  '/models/fence-variants.js':['/construction-snap.js'],
  '/animal-models.js':['/animal-wander.js']
 };
 const gameHelpers={
  '/models/door-leaves.js':['function makeDoorLeaves(','function makeBuildModel('],
  '/models/slide.js':['function buildSlideChute(','function makeDoorLeaves('],
  '/models/sign.js':['function cleanSignText(','function poolWater(']
 };
 for(const [,name,row] of catalog.matchAll(/^ (\w+):(\{.*\}),?$/gm)){
  const path=row.includes('animal:true')?'/animal-models.js':selectors.get(name)||selectors.get('default');
  if(!files[path])throw new Error('Missing geometry resource for '+name+': '+path);
  const shared=(deps[path]||[]).map(p=>files[p]?.version||'').join(':');
  const range=gameHelpers[path];
  const helper=range?html.slice(html.indexOf(range[0]),html.indexOf(range[1])):'';
  result[name]={version:hash([name,row,files[path].version,hash(base),shared,hash(helper)].join('\n')),resource:path};
 }
 if(Object.keys(result).length<50)throw new Error('Incomplete object manifest');
 return result;
}

export function buildFrontend(source,out,{compress=true}={}){
 source=resolve(source);out=resolve(out);
 if(source===out||out.startsWith(source+'/'))throw new Error('Use a separate output folder');
 if(existsSync(out)&&readdirSync(out).length)throw new Error('Use an empty output folder to avoid stale assets');
 mkdirSync(out,{recursive:true});cpSync(source,out,{recursive:true});
 const original=read(join(source,'index.html'));
 const sourceFiles=walk(source);
 // Overall release identity is only for the online shell/service worker.
 const build=hash(hash(readFileSync(fileURLToPath(import.meta.url)))+'\n'+sourceFiles.map(f=>publicPath(source,f)+':'+hash(readFileSync(f))).join('\n'));
 let html=original;
 const moduleTag=/<script type="module">([\s\S]*?)<\/script>/;
 if(!moduleTag.test(html))throw new Error('Missing game entry module');
 const catalogDeclaration=original.match(/const catalog=\{\n[\s\S]*?\n\};/)?.[0];
 if(!catalogDeclaration)throw new Error('Missing piece catalog declaration');
 // Catalog metadata may change independently from the engine or model code.
 writeFileSync(join(out,'catalog.js'),"import {STAIR_RUN_METRES} from './stairs.js';\nexport "+catalogDeclaration+'\n');
 const game="import {catalog} from './catalog.js';\n"+replaceReleaseRefs(html.match(moduleTag)[1]).replace(catalogDeclaration,'');
 writeFileSync(join(out,'game.js'),game);
 html=html.replace(moduleTag,'<script type="module" src="/game.js"></script>');
 const inlineStyle=/<style>([\s\S]*?)<\/style>/;
 if(inlineStyle.test(html)){
  writeFileSync(join(out,'game.css'),html.match(inlineStyle)[1]);
  html=html.replace(inlineStyle,'<link rel="stylesheet" href="/game.css">');
 }
 for(const f of walk(out))if(f.endsWith('.js')){
  const content=replaceReleaseRefs(read(f));
  writeFileSync(f,content.replaceAll('__BUILD_ID__',build));
 }
 const files={};
 for(const f of walk(out)){
  const path=publicPath(out,f);
  if(path==='/sw.js'||!(path.endsWith('.js')||path.endsWith('.css')||path.startsWith('/assets/')))continue;
  const content=readFileSync(f);
  const version=hash(content);
  files[path]={version,bytes:content.length,url:path+'?v='+version};
 }
 const manifest={schema:1,build,objects:objectManifest(original,read(join(source,'models/index.js')),files),files};
 // Resolve module dependencies independently, including dynamic imports.
 // Unlike a global ?v=release query, an unchanged module retains its URL
 // even when another module or the application shell changes.
 const imports=Object.fromEntries(Object.entries(files).filter(([p])=>p.endsWith('.js')).map(([p,v])=>[p,v.url]));
 imports.three=files['/vendor/three.module.js'].url;
 const importMap='<script type="importmap">'+compact({imports})+'</script>';
 const assets='<script type="application/json" id="assetVersionManifest">'+compact(manifest)+'</script>'+
  '<script>window.vilaResourceManifest=JSON.parse(document.getElementById("assetVersionManifest").textContent);window.vilaAssetURL=value=>{const url=new URL(value,location.href);return url.origin===location.origin?(window.vilaResourceManifest.files[url.pathname]?.url||value):value};</script>';
 const versionHtml=source=>replaceReleaseRefs(source).replaceAll('__BUILD_ID__',build).replace(/\b(src|href)="(\.?\/?(?:assets\/[^"]+|vendor\/[^"]+|game\.(?:js|css)|admin\.js))"/g,(all,attr,url)=>{
  const key='/'+url.replace(/^\.\//,'').replace(/^\//,'');
  return files[key]?attr+'="'+files[key].url+'"':all;
 });
 html=html.replace(/<script type="importmap">[\s\S]*?<\/script>/,'');
 // Register the map before module preloading; fetch the entry early as well.
 html=html.replace('<link rel="modulepreload"',assets+importMap+'<link rel="modulepreload" href="/game.js"><link rel="modulepreload"');
 writeFileSync(join(out,'index.html'),versionHtml(html));
 if(existsSync(join(out,'admin.html'))){
  const admin=read(join(out,'admin.html')).replace('<script type="module" src="/admin.js">',importMap+'<script type="module" src="/admin.js">');
  writeFileSync(join(out,'admin.html'),versionHtml(admin));
 }
 writeFileSync(join(out,'asset-versions.json'),JSON.stringify(manifest,null,2)+'\n');
 if(compress)for(const [path] of Object.entries(files))if(/\.(js|css|glb)$/.test(path)){
  const f=join(out,path.slice(1));writeFileSync(f+'.gz',gzipSync(readFileSync(f),{level:9}));
 }
 return manifest;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [, ,source,out]=process.argv;
 if(!source||!out)throw new Error('Usage: node scripts/build-frontend.mjs frontend output');
 const manifest=buildFrontend(source,out);
 console.log('Frontend '+manifest.build+': '+Object.keys(manifest.files).length+' immutable assets, '+Object.keys(manifest.objects).length+' object types');
}
