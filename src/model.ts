import type { Agent, RunEvent, Status } from '../shared/trace.ts'
export type { Agent, RunEvent, Status } from '../shared/trace.ts'
export const initialAgents: Agent[] = [
{id:'frontend',name:'Frontend',role:'Interface Engineer',instructions:'Build accessible React UI components and report the files changed.',tools:['list_files','read_file','search','write_file'],color:'#58d5ed',emoji:'✦'},
{id:'backend',name:'Backend',role:'API Engineer',instructions:'Build data and API logic. Report endpoints and important assumptions.',tools:['list_files','read_file','search','write_file'],color:'#67e0b4',emoji:'⬡'},
{id:'qa',name:'QA Tester',role:'Quality Engineer',instructions:'Review the proposed implementation, identify bugs and suggest tests.',tools:['list_files','read_file','search','run_tests'],color:'#ffc777',emoji:'◇'}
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
  if((e.kind==='tool'||e.kind==='working'||e.kind==='approval')&&e.to)status[e.to]='working'
  if(e.kind==='result'&&e.from)status[e.from]='complete'
  if(e.kind==='complete')status.orchestrator='complete'
  if(e.kind==='error'||e.kind==='cancelled'){
   Object.keys(status).forEach(id=>{if(status[id]==='working'||status[id]==='assigned')status[id]=e.kind==='error'?'error':'cancelled'})
   status.orchestrator=e.kind==='error'?'error':'cancelled'
  }
 }
 return status
}
export type TaskState='todo'|'doing'|'done'
export type Task={id:string;owner:string;text:string;state:TaskState}
/** Short task name from an assignment: the first clause, without the lesson script's "Instruction:" prefix. */
export function taskText(detail:string){
 const text=detail.replace(/^Instruction:\s*/i,'').split(/(?<=[.:;])\s|\n/)[0].replace(/[.:;]$/,'').trim()
 return text.length>72?`${text.slice(0,69).trimEnd()}…`:text
}
/**
 * Task board at a point in the trace. Once the plan exists, each specialist's first
 * assignment waits in To do; later ones (fix rounds) join when they are sent. A card
 * moves to In progress when its owner starts work and to Done when they return.
 */
export function taskBoard(events:RunEvent[],index:number):Task[]{
 const card=(e:RunEvent):Task=>({id:e.id,owner:e.to!,text:taskText(e.detail),state:'todo'})
 const isAssignment=(e:RunEvent)=>e.kind==='delegate'&&!!e.to&&e.to!=='orchestrator'
 const seen=new Set<string>()
 const planned=events.slice(0,index+1).some(e=>e.kind==='plan')?events.filter(e=>isAssignment(e)&&!seen.has(e.to!)&&seen.add(e.to!)).map(card):[]
 const tasks:Task[]=[...planned]
 const assigned=new Set<string>()
 for(const e of events.slice(0,index+1)){
  const open=(owner?:string)=>tasks.filter(t=>t.owner===owner&&assigned.has(t.id)&&t.state!=='done')
  if(isAssignment(e)){if(!tasks.some(t=>t.id===e.id))tasks.push(card(e));assigned.add(e.id)}
  if((e.kind==='tool'||e.kind==='working'||e.kind==='approval')&&e.to)open(e.to).forEach(t=>t.state='doing')
  if(e.kind==='result'&&e.from)open(e.from).forEach(t=>t.state='done')
 }
 return tasks
}
