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
test('account checks Auth identity, returns no live credentials and makes no operational request',async()=>{
  const calls=[];
  const result=await authorize({method:'account',email:'manager@example.test',password:'test-only'},baseline,access,async(url,options)=>{
    calls.push({url,options});return {ok:true,json:async()=>({user:{id:'manager'},access_token:'must-not-return',refresh_token:'must-not-return'})};
  });
  assert.equal(result.state.currentUserId,'manager');assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://example.supabase.co/auth/v1/token?grant_type=password');
  assert.doesNotMatch(JSON.stringify(result),/must-not-return|test-only/);
  assert.equal(baseline.state.currentUserId,undefined);
});
test('unlinked and failed accounts cannot enter as another person',async()=>{
  for(const response of [{ok:false,json:async()=>({})},{ok:true,json:async()=>({user:{id:'unlinked'}})}]){
    await assert.rejects(authorize({method:'account',email:'nobody@example.test',password:'test-only'},baseline,access,async()=>response));
  }
});
