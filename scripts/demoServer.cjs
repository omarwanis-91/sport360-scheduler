const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../dist-demo'),handler=require(path.join(root,'api/demo-access.js'));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'};
const server=http.createServer(async(req,res)=>{
  if(req.url==='/api/demo-access'){
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>6000){res.writeHead(413);res.end();return;}}
    try{req.body=JSON.parse(raw||'{}');}catch{req.body={};}
    res.status=code=>{res.statusCode=code;return res;};res.json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
    return handler(req,res);
  }
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const filename=path.resolve(root,'public',pathname==='/'?'index.html':`.${pathname}`);
  if(!filename.startsWith(path.join(root,'public')+path.sep)){res.writeHead(404);res.end();return;}
  try{res.setHeader('Content-Type',types[path.extname(filename)]||'application/octet-stream');res.end(fs.readFileSync(filename));}catch{res.writeHead(404);res.end('Not found');}
});
const port=Number(process.env.SPORT360_DEMO_PORT || 4175);
server.listen(port,'127.0.0.1',()=>console.log(`Manager demo: http://127.0.0.1:${port}`));
