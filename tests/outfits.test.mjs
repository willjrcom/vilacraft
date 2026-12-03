import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OUTFITS,DEFAULT_OUTFIT,normalizeOutfit,wardrobePresets} from '../frontend/outfits.js';

test('wardrobe catalog contains every requested category',()=>{
 assert.deepEqual(Object.keys(OUTFITS),['shirt','pants','shoes','hair','hat','glasses','earrings']);
 for(const category of Object.values(OUTFITS))assert.ok(category.items.length>=3);
});
test('appearance normalization only allows catalog items and valid colors',()=>{
 const user={shirt:'hoodie',pants:'shorts',hair:'curly',hat:'cap',glasses:'sunglasses',pantsColor:0x00ff00,hairColor:0,hatColor:0xffffff,arbitrary:'bad'};
 const normalized=normalizeOutfit(user);assert.equal(normalized.shirt,'hoodie');assert.equal(normalized.glasses,'sunglasses');assert.equal(normalized.hairColor,0);assert.ok(!('arbitrary' in normalized));
 assert.deepEqual(normalizeOutfit({shirt:'invalid',hairColor:-1,hatColor:0x1000000}),DEFAULT_OUTFIT);
 assert.deepEqual(normalizeOutfit(null),DEFAULT_OUTFIT);
});
test('wardrobe is integrated with onboarding, the closet and avatar rendering',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 assert.match(html,/characterReady===false.*openWardrobe\(true\)/);
 assert.match(html,/target\?\.item\?\.buildType==='wardrobe'/);
 assert.match(html,/village\.outfit\(wardrobeDraft,wardrobeTop\)/);
 assert.match(html,/applyAvatarOutfit\(remote,member\.outfit,member\.color\)/);
});

test('presets offer varied colors using supported and persistable models',()=>{
 const shirts=wardrobePresets('shirt'),pants=wardrobePresets('pants'),hair=wardrobePresets('hair');
 assert.ok(shirts.length>=20);assert.equal(pants.filter(p=>p.id==='shorts').length,10);assert.equal(pants.filter(p=>p.id!=='shorts').length,10);assert.ok(hair.length>=20);
 for(const [category,presets] of [['shirt',shirts],['pants',pants],['hair',hair]])for(const p of presets){assert.ok(OUTFITS[category].items.some(([id])=>id===p.id));if(p.color!==undefined)assert.ok(Number.isInteger(p.color)&&p.color>=0&&p.color<=0xffffff)}
});

test('accessories and their colors support old and new appearances',()=>{
 const o=normalizeOutfit({shoes:'sandals',shoesColor:0,glasses:'round',glassesColor:0x123456,earrings:'hoop',earringsColor:0});
 assert.equal(o.shoes,'sandals');assert.equal(o.shoesColor,0);assert.equal(o.glassesColor,0x123456);assert.equal(o.earrings,'hoop');assert.equal(o.earringsColor,0);
 assert.equal(normalizeOutfit({}).earrings,'none');
 for(const c of ['shoes','glasses','earrings'])assert.ok(wardrobePresets(c).some(p=>Number.isInteger(p.color)));
});

test('character selection survives normalization while legacy outfits stay unchanged',()=>{
 for(const sex of ['male','female'])assert.equal(normalizeOutfit({sex,shirt:'hoodie'}).sex,sex);
 assert.deepEqual(normalizeOutfit({sex:'invalid'}),DEFAULT_OUTFIT);
});
