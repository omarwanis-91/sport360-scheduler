// This keyword gate is deployed only to the separate manager-demo project.
// All operational changes stay in the browser's isolated local adapter.
const {timingSafeEqual,createHash}=require('node:crypto');
async function authorize(body,baseline,access){
 if(body?.method!=='keyword')throw new Error('Enter the demo keyword.');
 const hash=createHash('sha256').update(String(body.keyword||'')).digest(),expected=Buffer.from(access.keywordHash,'hex');
 if(expected.length!==hash.length||!timingSafeEqual(hash,expected))throw new Error('The keyword is incorrect.');
 const user=baseline.state.users.find(u=>u.role==='admin');
 if(!user)throw new Error('A copied Admin profile is required.');
 return {version:baseline.version,exportedAt:baseline.exportedAt,userId:user.id,method:'keyword',accessUpdate:baseline.accessUpdate,portraits:baseline.portraits||{},state:{...baseline.state,currentUserId:user.id}};
}
module.exports={authorize};
