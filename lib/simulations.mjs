export const initialImport = () => ({status:'idle',attempts:0,ids:[],log:['Ready to import the sample Pokédex.']});
export function importAction(state, action, scenario='normal') {
 if(action==='reset') return initialImport();
 if(action==='submit') {
  if(['pending','running'].includes(state.status)) return state;
  return {...state,status:'pending',attempts:0,log:[...state.log,'202 Accepted · import queued']};
 }
 if(action==='retry') return state.status==='failed'?{...state,status:'pending',log:[...state.log,'Same job requeued; run the worker again.']}:state;
 if(action!=='run'||state.status!=='pending') return state;
 const next={...state,ids:[...state.ids],attempts:state.attempts+1,log:[...state.log,'Worker started']};
 if(scenario==='timeout'&&next.attempts===1) return {...next,status:'failed',log:[...next.log,'Supplier timed out; no changes committed.']};
 let rejected=0;
 for(const id of [25,1,4]) {
  if(scenario==='invalid'&&id===1){rejected++;next.log.push('Bulbasaur row rejected: invalid XP');continue;}
  if(next.ids.includes(id)) next.log.push(`ID ${id}: duplicate safely ignored`);
  else {next.ids.push(id);next.log.push(`ID ${id}: saved`);}
  if(scenario==='crash'&&id===1&&next.attempts===1) return {...next,status:'failed',log:[...next.log,'Crash after two committed records. Retry safely.']};
 }
 return {...next,status:rejected?'completed_with_errors':'completed',log:[...next.log,`Finished · ${rejected} rejected rows`]};
}
export function applyIncident(state, event) { return event.version>state.version?{...event}:state; }
export function mergeLedger(duplicate=false,strict=true) {
 const sessions=[{id:25,xp:10},{id:25,xp:20},{id:1,xp:15}];
 const lookup=[{id:25,name:'Pikachu'},{id:1,name:'Bulbasaur'},...(duplicate?[{id:25,name:'Pikachu (duplicate)'}]:[])];
 if(strict&&new Set(lookup.map(x=>x.id)).size!==lookup.length) return {error:'MergeError: lookup keys are not unique (many_to_one)',rows:[],total:0};
 const rows=sessions.flatMap(s=>lookup.filter(p=>p.id===s.id).map(p=>({...s,name:p.name})));
 return {rows,total:rows.reduce((sum,r)=>sum+r.xp,0)};
}
