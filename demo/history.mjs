// Increment only for an explicitly requested reset, never for a routine code release.
export const demoResetGeneration='2026-12-18-live-reset-1';
const resetKey='sport360-demo-reset-generation-v1';
export function resetDemoHistory(storage,generation=demoResetGeneration){
 if(storage.getItem(resetKey)===generation)return false;
 const legacy=new Set(['sport360-demo-active-v2','sport360-scheduler-pilot-state-v1','sport360-scheduler-state','sport360-manager-tutorial-progress-v1','sport360-manager-tutorial-session-v1','sport360-coverage-targets','sport360-rotation-presets']);
 const discard=[];
 for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key.startsWith('sport360-demo-state-v2:')||legacy.has(key))discard.push(key);}
 for(const key of discard)storage.removeItem(key);
 storage.setItem(resetKey,generation);
 return true;
}
