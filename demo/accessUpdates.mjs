// Apply an explicitly approved access correction once to each isolated copy.
// Operational edits and later persona experiments remain untouched.
export function applyDemoAccessUpdate(storage,key,state,update){
  if(!update?.revision||storage.getItem(`${key}:access-revision`)===update.revision)return state;
  for(const {userId,role} of update.roles||[]){
    const user=state.users.find(u=>u.id===userId);
    if(!user)continue;
    user.role=role;
    state.userRoles||=[];
    const entry=state.userRoles.find(r=>r.userId===userId);
    if(entry)entry.role=role;else state.userRoles.push({userId,role});
  }
  storage.setItem(key,JSON.stringify(state));
  storage.setItem(`${key}:access-revision`,update.revision);
  return state;
}
