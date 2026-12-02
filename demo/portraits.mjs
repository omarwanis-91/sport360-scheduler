// Keep large immutable portraits out of repeated localStorage state/checkpoints.
function database(){return new Promise((resolve,reject)=>{
  const request=indexedDB.open('sport360-demo-media-v1',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('portraits');
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});}
export async function preparePortraits(version,photos){
  const db=await database();
  let records;
  try{
    records=await new Promise((resolve,reject)=>{
      const tx=db.transaction('portraits',photos?'readwrite':'readonly'),store=tx.objectStore('portraits');
      const request=photos?store.put(photos,version):store.get(version);
      request.onsuccess=()=>{records=photos || request.result || {};};
      tx.oncomplete=()=>resolve(records);tx.onerror=()=>reject(tx.error);
    });
  }finally{db.close();}
  const urls={};
  for(const [id,data]of Object.entries(records || {})){
    if(!/^data:image\/(png|jpeg|webp);base64,/.test(data))continue;
    const [head,encoded]=data.split(',');
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    urls[id]=URL.createObjectURL(new Blob([bytes],{type:head.slice(5,head.indexOf(';'))}));
  }
  window.__SPORT360_DEMO_PHOTOS__=urls;
}
