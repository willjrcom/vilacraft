import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
test('all six authenticated faces replace their material texture, not the GPU canvas image',()=>{
 const section=html.slice(html.indexOf('const portraits={}',0),html.indexOf('function humanBall'));
 assert.match(section,/\['rapaz','homem','mulher','senhora','menina','pai'\]/);
 assert.match(section,/portraitLoader\.load\('\/api\/house\/portrait\/'\+name/);
 assert.match(section,/portraits\[name\]=loaded/);
 assert.match(section,/mat\.map=loaded;mat\.needsUpdate=true/);
 assert.match(section,/map\.dispose\(\);portraitsLoaded\.add\(name\)/);
 assert.doesNotMatch(section,/map\.image=loaded\.image/);
 assert.match(section,/if\(!village\?\.player\?\.houseAccess\)\{loaded\.dispose\(\);return\}/);
 assert.match(section,/placeholderPortraits/);
 assert.match(html,/portraitMaterials\.get\(name\)\.add\(mat\)/);
});
