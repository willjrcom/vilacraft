import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OUTFITS,DEFAULT_OUTFIT,normalizeOutfit} from '../frontend/outfits.js';

test('wardrobe catalog contains every requested category',()=>{
 assert.deepEqual(Object.keys(OUTFITS),['shirt','pants','shoes','hair','hat','glasses']);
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
