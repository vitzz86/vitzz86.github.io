// Proposed operating controls, shared by the UI and authenticated records API.
// Evidence references and decisions are recorded attestations, not independently verified approvals.
export const STAGES=['Proposed','Discovery','Build','Pilot','Scale'];
export const STAGE_FIELDS={
 Discovery:[['accountableOwner','Named accountable owner','text'],['sponsor','Named sponsor / decision owner','text'],['successMetrics','Measurable success criteria','textarea'],['baselinePlan','Baseline measurement plan','textarea'],['riskAssessmentRef','Initial risk assessment / applicability review','url']],
 Build:[['baselineEvidence','Measured baseline evidence','url'],['targetMetric','Baseline and target, with units','textarea'],['solutionDesignRef','Feasibility and solution design','url'],['raciRef','Reviewed RACI and stakeholder alignment','url'],['dependenciesRef','Dependency plan, owners and dates','url'],['resourcePlan','Resources, cost estimate and approved scope','textarea']],
 Pilot:[['testReportRef','Acceptance / reconciliation test results','url'],['securityReviewRef','Security and data review','url'],['legalApprovalRef','Legal / compliance decision or documented exemption','url'],['partnerReadinessRef','Partner and operational readiness evidence','url'],['rollbackPlanRef','Rollback, limits and incident procedure','url'],['pilotLimits','Pilot cohort, transaction / exposure limits and stop rules','textarea'],['monitoringOwner','Named pilot monitoring owner','text']],
 Scale:[['pilotResultsRef','Pilot outcome and acceptance evidence','url'],['benefitEvidenceRef','Measured benefits and unit economics','url'],['operationsRunbookRef','Operations handover and support runbook','url'],['controlsMonitoringRef','Ongoing controls and monitoring evidence','url'],['supportOwner','Named BAU service owner','text'],['scaleDecisionRef','Scale / funding decision and approved limits','url']],
};
export const validReference=v=>typeof v==='string' && (/^https?:\/\/[^\s]+$/i.test(v)||/^#\/[\w/?=&%:.-]+$/.test(v));
const filled=v=>typeof v==='string'&&v.trim().length>0;
export function stageRequirements(initiative,target){
 const index=STAGES.indexOf(target),g=initiative.governance || {};
 if(index<1)return [];
 return STAGES.slice(1,index+1).flatMap(stage=>(STAGE_FIELDS[stage] || []).map(([key,label,type])=>({key,label,type,stage,value:g[key] || '',ok:type==='url'?validReference(g[key]):filled(g[key])})));
}
export function nextStage(stage){return STAGES[STAGES.indexOf(stage)+1] || null;}
export function linkedGateRequirements(initiative,target,seedIdea,workingIdea){
 if(!initiative.fromIdea || STAGES.indexOf(target)<2)return [];
 if(!seedIdea)return [{key:'linked-plan',label:'Linked source work plan is available',derived:true,ok:false}];
 const phases=target==='Build'?['Days 1–30','Days 31–60']:target==='Pilot'?['Days 1–30','Days 31–60','Days 61–90']:['Days 1–30','Days 31–60','Days 61–90','Months 4–6'];
 const tasks=workingIdea?.playbook?.tasks || seedIdea.playbook?.tasks || [];
 const gates=(seedIdea.playbook?.tasks || []).filter(t=>t.gate&&phases.includes(t.phase));
 return [
  ...gates.map((gate,k)=>{const task=tasks.find(t=>t.task===gate.task&&t.phase===gate.phase);return {key:'linked-gate-'+k,label:'Complete gate task: '+gate.task,derived:true,ok:!!task&&task.status==='Done'&&!taskTransitionErrors({...task,status:'Done'},task).length};}),
  ...tasks.filter(t=>t.status==='Blocked'&&phases.includes(t.phase)).map((t,k)=>({key:'blocked-'+k,label:'Resolve blocker: '+t.task,derived:true,ok:false})),
 ];
}
export function initiativeTransitionErrors(before,after,{agent=false}={}){
 const from=before?.stage || 'Proposed',to=after.stage || from;
 if(!STAGES.includes(to))return ['Unknown initiative stage.'];
 if(from===to)return stageRequirements(after,to).filter(x=>!x.ok).map(x=>x.label+' is required to retain this stage.');
 if(agent)return ['A signed-in person must record the stage decision; agents can prepare the evidence.'];
 if(STAGES.indexOf(to)!==STAGES.indexOf(from)+1)return ['Move one stage at a time. Rework or withdrawal must be recorded as a decision, not a skipped gate.'];
 const errors=stageRequirements(after,to).filter(x=>!x.ok).map(x=>x.label+' is required.');
 const approval=after.governance?.gateApproval;
 if(approval?.targetStage!==to)errors.push('The decision must explicitly name the target stage.');
 if(!filled(approval?.decision))errors.push('Record the gate decision and rationale.');
 if(!validReference(approval?.evidenceRef))errors.push('Link the decision evidence, including the approving authority.');
 if(approval?.confirmed!==true)errors.push('Confirm that an authorised person reviewed the gate evidence.');
 return errors;
}
export function taskTransitionErrors(before,after,{agent=false}={}){
 const from=before?.status || 'Not started',to=after.status || from;
 if(from===to && to!=='Done')return [];
 const allowed={'Not started':['In progress','Blocked'],'In progress':['Done','Blocked','Not started'],Blocked:['In progress','Not started'],Done:['In progress']};
 const errors=[];
 if(from!==to&&!allowed[from]?.includes(to))errors.push(`Use the task sequence: Not started → In progress → Done; use Blocked when work cannot proceed.`);
 if(!filled(after.owner))errors.push('Assign a task owner.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(after.due || '')||!Number.isFinite(Date.parse(after.due))||new Date(after.due+'T00:00:00Z').toISOString().slice(0,10)!==after.due)errors.push('Set a valid due date.');
 if(!filled(after.acceptance))errors.push('Define the acceptance criteria.');
 if(to==='Blocked'&&(!filled(after.blockedReason)||!filled(after.unblockAction)))errors.push('Record the blocker and the next action to remove it.');
 if(from==='Blocked'&&to==='In progress'&&!filled(after.resolution))errors.push('Record how the blocker was resolved.');
 if(to==='Done'){
  if(!filled(after.completionNote))errors.push('Explain how the acceptance criteria were met.');
  if(!validReference(after.completionEvidence))errors.push('Link completion evidence or an authorised work record.');
  if(after.gate && agent)errors.push('A person must sign off a gate task.');
  if(after.gate && after.reviewConfirmed!==true)errors.push('Confirm the accountable reviewer checked this gate task.');
 }
 if(from!==to&&(from==='Done'||to==='Not started')&&!filled(after.reopenReason))errors.push('Record the reason for reopening or resetting the task.');
 return errors;
}
export function playbookTransitionErrors(before,after,options){
 const errors=[];
 for(const t of after?.playbook?.tasks || []){
  const old=(before?.playbook?.tasks || []).find(x=>t.id&&x.id===t.id || x.task===t.task&&x.phase===t.phase);
  const problems=taskTransitionErrors(old || {status:'Not started'},t,options);
  if(problems.length)errors.push(t.task+': '+problems.join(' '));
 }
 return errors;
}
