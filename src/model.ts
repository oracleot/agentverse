import type { Agent, RunEvent, Status } from '../shared/trace.ts'
export type { Agent, RunEvent, Status } from '../shared/trace.ts'
export const initialAgents: Agent[] = [
{id:'frontend',name:'Frontend',role:'Interface Engineer',instructions:'Build accessible React UI components and report the files changed.',tools:['read_file','write_file'],color:'#58d5ed',emoji:'✦'},
{id:'backend',name:'Backend',role:'API Engineer',instructions:'Build data and API logic. Report endpoints and important assumptions.',tools:['read_file','write_file'],color:'#67e0b4',emoji:'⬡'},
{id:'qa',name:'QA Tester',role:'Quality Engineer',instructions:'Review the proposed implementation, identify bugs and suggest tests.',tools:['read_file','run_tests'],color:'#ffc777',emoji:'◇'}
]
export const palette=['#58d5ed','#67e0b4','#ffc777','#b29cff','#ff8fac','#96b9ff']
export const positions: [number,number,number][]=[[-3,0,1.5],[3,0,1.5],[-3,0,-2.0],[3,0,-2.0],[-5,0,-.25],[5,0,-.25]]
export function createEvents(agents:Agent[], task:string):RunEvent[]{
 const lines:RunEvent[]=[
  {id:'request',kind:'request',title:'Mission received',detail:`The orchestrator receives: “${task}”`,seconds:0},
  {id:'plan',kind:'plan',title:'Plan created',detail:`The orchestrator splits the mission into ${agents.length} specialist assignment${agents.length===1?'':'s'}.`,seconds:2}
 ]
 agents.forEach((a,i)=>lines.push({id:`delegate-${a.id}`,kind:'delegate',title:`Assigned to ${a.name}`,detail:`Instruction: ${a.instructions}`,from:'orchestrator',to:a.id,seconds:4+i*2}))
 agents.forEach((a,i)=>lines.push({id:`tool-${a.id}`,kind:'tool',title:`${a.name} working`,detail:`Simulated tool access: ${a.tools.length?a.tools.join(', '):'none'}. No real tool was executed.`,to:a.id,seconds:4+agents.length*2+i*2}))
 agents.forEach((a,i)=>lines.push({id:`result-${a.id}`,kind:'result',title:`${a.name} returned`,detail:`Simulated completion: ${a.role} reports its assigned portion complete.`,from:a.id,to:'orchestrator',seconds:4+agents.length*4+i*2}))
 lines.push({id:'complete',kind:'complete',title:'Mission complete',detail:'This was a scripted teaching simulation, not actual generated code.',seconds:6+agents.length*6})
 return lines
}
export function statusesAt(agents:Agent[],events:RunEvent[],index:number):Record<string,Status>{
 const status:Record<string,Status>={orchestrator:'idle'}
 agents.forEach(a=>status[a.id]='idle')
 if(index>=0)status.orchestrator='working'
 for(const e of events.slice(0,index+1)){
  if(e.kind==='delegate'&&e.to)status[e.to]='assigned'
  if((e.kind==='tool'||e.kind==='working')&&e.to)status[e.to]='working'
  if(e.kind==='result'&&e.from)status[e.from]='complete'
  if(e.kind==='complete')status.orchestrator='complete'
  if(e.kind==='error'||e.kind==='cancelled'){
   Object.keys(status).forEach(id=>{if(status[id]==='working'||status[id]==='assigned')status[id]=e.kind==='error'?'error':'cancelled'})
   status.orchestrator=e.kind==='error'?'error':'cancelled'
  }
 }
 return status
}
