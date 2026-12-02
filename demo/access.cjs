// This function is deployed only to the separate manager-demo Vercel project.
// Auth verifies identity; every operational write remains in the browser's local adapter.
const {timingSafeEqual,createHash} = require('node:crypto');

async function authorize(body, baseline, access, fetcher = fetch) {
  let user;
  if(body.method==='keyword') {
    const hash=createHash('sha256').update(String(body.keyword || '')).digest();
    const expected=Buffer.from(access.keywordHash,'hex');
    if(expected.length!==hash.length || !timingSafeEqual(hash,expected))throw new Error('The keyword is incorrect.');
    user=baseline.state.users.find(u=>u.role==='admin');
  } else if(body.method==='account') {
    if(typeof body.email!=='string'||typeof body.password!=='string'||body.email.length>254||body.password.length>1024)throw new Error('Enter your email and password.');
    const response=await fetcher(`${access.supabaseUrl}/auth/v1/token?grant_type=password`,{
      method:'POST',headers:{apikey:access.anonKey,'Content-Type':'application/json'},
      body:JSON.stringify({email:body.email.trim(),password:body.password}),signal:AbortSignal.timeout(12000)
    });
    const result=await response.json();
    if(!response.ok||!result.user?.id)throw new Error('Sign-in failed. Check your account details, or use the keyword option.');
    user=baseline.state.users.find(u=>u.id===result.user.id);
    if(!user)throw new Error('This account is not linked to a person in this demo snapshot. Use the keyword option.');
    // Never return access/refresh tokens, passwords, or a live data client.
  } else throw new Error('Choose an account or keyword.');
  if(!user)throw new Error('A copied Admin profile is required.');
  return {version:baseline.version,exportedAt:baseline.exportedAt,userId:user.id,method:body.method,portraits:baseline.portraits || {},state:{...baseline.state,currentUserId:user.id}};
}

module.exports={authorize};
