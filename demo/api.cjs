const {authorize}=require('../server/access.cjs');
const baseline=require('../private/snapshot.json');
const access=require('../private/access.json');
const attempts=new Map();
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
  if(req.headers.origin && req.headers.origin!==`https://${req.headers.host}` && !/^http:\/\/127\.0\.0\.1:\d+$/.test(req.headers.origin))return res.status(403).json({error:'Open the demo directly to sign in.'});
  const ip=req.headers['x-forwarded-for']?.split(',')[0]||'local';
  const now=Date.now(),prior=attempts.get(ip);
  const entry=prior&&now-prior.start<60000?prior:{start:now,count:0};
  if(++entry.count>15)return res.status(429).json({error:'Please wait a minute before trying again.'});
  attempts.set(ip,entry);
  if(attempts.size>2000)for(const [key,value]of attempts)if(now-value.start>60000)attempts.delete(key);
  try {
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(!body||JSON.stringify(body).length>5000)throw new Error('Enter your sign-in details.');
    return res.status(200).json(await authorize(body,baseline,access));
  } catch(error) {
    const message=/timeout|fetch|abort/i.test(error.message)?'Account sign-in is temporarily unavailable. Try the keyword option.':error.message;
    return res.status(401).json({error:message});
  }
};
