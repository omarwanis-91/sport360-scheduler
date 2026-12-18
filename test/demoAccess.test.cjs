const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {authorize}=require('../demo/access.cjs');
const baseline={version:'test',exportedAt:'2026-12-02',state:{users:[{id:'admin',role:'admin'},{id:'manager',role:'lead'}]}};
const access={keywordHash:createHash('sha256').update('fixture-keyword').digest('hex'),supabaseUrl:'https://example.supabase.co',anonKey:'public-test'};
test('keyword returns copied Admin and rejects an incorrect keyword',async()=>{
  const result=await authorize({method:'keyword',keyword:'fixture-keyword'},baseline,access);
  assert.equal(result.state.currentUserId,'admin');
  await assert.rejects(authorize({method:'keyword',keyword:'wrong'},baseline,access));
});
test('account sign-in is disabled and never contacts live Auth',async(t)=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw new Error('Live Auth must not be contacted');});
 await assert.rejects(authorize({method:'account',email:'manager@example.test',password:'test-only'},baseline,access),/demo keyword/);
 assert.equal(fetch.mock.callCount(),0);
});
test('missing and unknown access methods cannot open the demo',async()=>{
 for(const body of [null,{}, {method:'unknown'}])await assert.rejects(authorize(body,baseline,access),/demo keyword/);
});

test('approved access correction is returned only after the keyword is verified',async()=>{
 const accessUpdate={revision:'approved-1',roles:[{userId:'manager',role:'lead'}]};
 const result=await authorize({method:'keyword',keyword:'fixture-keyword'},{...baseline,accessUpdate},access);
 assert.deepEqual(result.accessUpdate,accessUpdate);
 await assert.rejects(authorize({method:'keyword',keyword:'wrong'},{...baseline,accessUpdate},access));
});
