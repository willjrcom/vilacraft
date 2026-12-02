import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCredentials} from '../frontend/auth-form.js';
test('reports independent required fields',()=>{
 const errors=validateCredentials('','');
 assert.ok(errors.user);assert.ok(errors.password);
});
test('reports a short password without invalidating a valid username',()=>{
 const errors=validateCredentials('Will','a');
 assert.equal(errors.user,undefined);
 assert.match(errors.password,/8 caracteres/);
});
test('allows usernames matching the server and valid passwords',()=>{
 assert.deepEqual(validateCredentials(' Will_01 ','password123'),{});
});
test('rejects invalid names and passwords above server byte limit',()=>{
 const errors=validateCredentials('foo bar','á'.repeat(37));
 assert.ok(errors.user);assert.ok(errors.password);
});
