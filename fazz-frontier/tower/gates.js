import {STAGES,STAGE_FIELDS,nextStage,stageRequirements,linkedGateRequirements,initiativeTransitionErrors,taskTransitionErrors} from './stage-policy.js?v=1c99655e73b5';

export function registerGates(C){
 const {S,V,esc,card,toast,render,store}=C;
 const team=()=>S.team?.mode==='team';
 const editable=()=>!team() || C.teamApi.can('editor');
 const item=id=>S.init[id];
 const evidenceLink=value=>`<a href="${esc(value)}" target="_blank" rel="noopener noreferrer">Open evidence</a>`;
 function readiness(i,target=nextStage(i.stage)){
  if(!target)return card('Stage governance','<p class="small">Scale stage recorded. Continue benefits, service, incident and control reviews; scaling is not a permanent exemption from gate review.</p>');
  const checks=[...stageRequirements(i,target),...linkedGateRequirements(i,target,S.strategy?.ideas?.find(x=>x.id===i.fromIdea),C.work.ideas().find(x=>x.id===i.fromIdea))],ok=checks.filter(c=>c.ok).length;
  return card('Stage readiness',`<div class="row">${STAGES.map(s=>`<span class="pill ${s===i.stage?'accent':''}">${esc(s)}</span>`).join('')}</div><p class="small"><b>${esc(i.stage)} → ${esc(target)}</b> · ${ok}/${checks.length} evidence requirements recorded.</p><ul class="plain small">${checks.map(c=>`<li><span><b>${c.ok?'✓':'○'} ${esc(c.label)}</b>${c.ok?`<br>${c.type==='url'?evidenceLink(c.value):esc(c.value)}`:'<br><span class="muted">Missing — required before this stage can begin</span>'}</span></li>`).join('')}</ul><p class="note">Evidence presence is checked here. An authorised person must review its content and record the gate decision. These are proposed PMO controls, not a regulatory clearance.</p><div class="row"><button class="btn primary" data-gate="initiative" data-id="${esc(i.id)}" ${editable()?'':'disabled'}>Prepare move to ${esc(target)}</button><button class="btn" data-gate="guide">All stage requirements</button></div>${(i.governance?.decisions || []).length?`<h3>Recorded stage decisions</h3><ul class="small">${i.governance.decisions.map(d=>`<li>${esc(d.from+' → '+d.to)} · ${esc(d.at)} · ${esc(d.by)}<br>${esc(d.decision)} · ${evidenceLink(d.evidenceRef)}</li>`).join('')}</ul>`:''}`);
 }
 function guide(){C.openModal('Stage-entry requirements',STAGES.slice(1).map(stage=>stage.toUpperCase()+'\n'+STAGE_FIELDS[stage].map(([,label])=>'☐ '+label).join('\n')).join('\n\n')+'\n\nEach move also needs a recorded decision, evidence of the approving authority and human confirmation. Work moves one stage at a time. Hold / rework / stop decisions remain in the decision log; they do not advance a stage.');}
 function initiativeForm(id){
  if(!editable())return toast('Editor access is required');
  const i=item(id),target=nextStage(i.stage);if(!target)return;
  const fields=stageRequirements(i,target).filter(c=>c.stage===target||!c.ok),g=i.governance || {},d=document.querySelector('#modal');
  d.innerHTML=`<div class="mh"><h2>${esc(i.code)} · ${esc(i.stage)} → ${esc(target)}</h2><button class="btn sm" data-act="close">Close</button></div><form class="mb" data-gate-form="initiative" data-id="${esc(id)}" data-target="${esc(target)}"><p class="note">Complete the evidence requirements, then record the authorised gate decision. Saving incomplete evidence does not advance the stage.</p>${i.fromIdea?`<p class="small"><a href="#/ideas/${esc(i.fromIdea)}?tab=plan">Linked work plan</a>: prior gate tasks need evidence-backed completion before Build, Pilot or Scale.</p>`:''}${fields.map(c=>`<label class="fld"><span>${esc(c.label)}${c.stage!==target?' · previous gate missing':''}</span>${c.type==='textarea'?`<textarea name="${c.key}" rows="3">${esc(c.value)}</textarea>`:`<input name="${c.key}" type="text" value="${esc(c.value)}" ${c.type==='url'?'placeholder="https://… or #/record-link"':''}>`}</label>`).join('')}<label class="fld"><span>Gate decision and rationale</span><textarea name="decision" rows="3" placeholder="Why the evidence supports progressing; any constraints or conditions"></textarea></label><label class="fld"><span>Decision evidence / approving authority</span><input name="evidenceRef" type="text" placeholder="Link to the decision record with named approver"></label><label class="chk"><input name="confirmed" type="checkbox"> I confirm an authorised person reviewed the evidence and approved this stage.</label><div id="gate-errors" role="alert" class="note" hidden></div><div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn" data-gate="save-evidence">Save evidence only</button><button class="btn primary">Record decision and move to ${esc(target)}</button></div><p class="tiny muted">${team()?'Shared record; revision checked and audited under your account.':'Saved only in this browser; this is a self-reported working record.'}</p></form>`;
  d.showModal();
 }
 async function saveInitiative(form,advance){
  const i=item(form.dataset.id),target=form.dataset.target,fd=Object.fromEntries(new FormData(form));
  const governance={...(i.governance || {})};
  for(const [key] of stageRequirements(i,target).map(c=>[c.key]))if(key in fd)governance[key]=String(fd[key]).trim();
  const payload={...i,governance};for(const key of Object.keys(payload))if(key.startsWith('_'))delete payload[key];
  if(advance){payload.stage=target;governance.gateApproval={targetStage:target,decision:fd.decision,evidenceRef:fd.evidenceRef,confirmed:fd.confirmed==='on'};}
  const errors=advance?[...initiativeTransitionErrors(i,payload),...linkedGateRequirements(i,target,S.strategy?.ideas?.find(x=>x.id===i.fromIdea),C.work.ideas().find(x=>x.id===i.fromIdea)).filter(x=>!x.ok).map(x=>x.label)]:[];
  const alert=form.querySelector('#gate-errors');if(errors.length){alert.hidden=false;alert.textContent=errors.join(' ');return;}
  if(team()){
   const record=C.teamApi.recs('initiative').find(r=>r.payload.id===i.id);
   if(record)await C.teamApi.api('/api/records/'+record.id,{method:'PATCH',body:{payload,revision:record.revision}});
   else await C.teamApi.api('/api/records',{method:'POST',body:{kind:'initiative',ref:'initiative:'+i.id,payload}});
   await C.teamApi.refresh();
  }else{
   if(advance){governance.decisions=[...(i.governance?.decisions || []),{from:i.stage,to:target,at:new Date().toISOString(),by:'you (this browser)',decision:fd.decision,evidenceRef:fd.evidenceRef}];delete governance.gateApproval;}
   const saved=store.get('initiatives',{});saved[i.id]=payload;store.set('initiatives',saved);
  }
  document.querySelector('#modal').close();render(true);toast(advance?'Stage decision recorded':'Evidence saved; stage unchanged');
 }
 function taskForm(id,k,target){
  if(!editable())return toast('Editor access is required');
  const i=C.work.ideas().find(i=>i.id===id),t=i.playbook.tasks[k];target=target || t.status;
  const sequence=taskTransitionErrors(t,{...t,status:target,due:C.strategy.dueOf(t)}).find(x=>x.startsWith('Use the task sequence'));
  if(sequence){C.openModal('Task sequence',sequence+'\n\nStart the task first, with an owner, a due date and acceptance criteria. Completion then requires evidence.');return;}
  const fields=[['owner','Task owner',t.owner],['due','Due date',C.strategy.dueOf(t)],['acceptance','Acceptance criteria',t.acceptance || '']];
  if(target==='Blocked')fields.push(['blockedReason','What is blocking the work?',t.blockedReason || ''],['unblockAction','Next action and accountable party',t.unblockAction || '']);
  if(t.status==='Blocked'&&target==='In progress')fields.push(['resolution','How was the blocker resolved?',t.resolution || '']);
  if(target==='Done')fields.push(['completionNote','How were the acceptance criteria met?',t.completionNote || ''],['completionEvidence','Completion evidence link',t.completionEvidence || '']);
  if((t.status==='Done'&&target!==t.status)||(target==='Not started'&&t.status!==target))fields.push(['reopenReason','Reason for reopening / reset',t.reopenReason || '']);
  const d=document.querySelector('#modal');d.innerHTML=`<div class="mh"><h2>${esc(id)} · ${esc(t.status)}${target!==t.status?' → '+esc(target):' · requirements'}</h2><button class="btn sm" data-act="close">Close</button></div><form class="mb" data-gate-form="task" data-id="${esc(id)}" data-k="${k}" data-target="${esc(target)}"><p class="small"><b>${esc(t.task)}</b></p><p class="note">Not started → In progress needs an owner, due date and acceptance criteria. Done needs completion evidence. Blocked needs a reason and an action to resolve it.</p>${fields.map(([key,label,value])=>`<label class="fld"><span>${esc(label)}</span>${['acceptance','completionNote','blockedReason','unblockAction','resolution','reopenReason'].includes(key)?`<textarea name="${key}" rows="3">${esc(value)}</textarea>`:`<input name="${key}" type="${key==='due'?'date':'text'}" value="${esc(value)}">`}</label>`).join('')}${t.gate&&target==='Done'?`<label class="chk"><input type="checkbox" name="reviewConfirmed" ${t.reviewConfirmed?'checked':''}> The accountable reviewer checked this gate task and its evidence.</label>`:''}<div id="gate-errors" class="note" role="alert" hidden></div><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn primary">${target===t.status?'Save requirements':'Move to '+esc(target)}</button></div></form>`;d.showModal();
 }
 document.addEventListener('click',async e=>{const b=e.target.closest('[data-gate]');if(!b)return;e.preventDefault();
  try{if(b.dataset.gate==='guide')guide();if(b.dataset.gate==='initiative')initiativeForm(b.dataset.id);if(b.dataset.gate==='task')taskForm(b.dataset.id,+b.dataset.k);if(b.dataset.gate==='save-evidence'){b.disabled=true;await saveInitiative(b.closest('form'),false);}}catch(err){toast('Could not save: '+err.message);}finally{b.disabled=false;}
 });
 document.addEventListener('submit',async e=>{const form=e.target.closest('[data-gate-form]');if(!form)return;e.preventDefault();const button=form.querySelector('button:not([type="button"])');if(button)button.disabled=true;
  try{if(form.dataset.gateForm==='initiative')await saveInitiative(form,true);else{
   const i=C.work.ideas().find(i=>i.id===form.dataset.id),k=+form.dataset.k,pb=structuredClone(i.playbook),old=pb.tasks[k],fd=Object.fromEntries(new FormData(form));
   const after={...old,...fd,status:form.dataset.target,reviewConfirmed:fd.reviewConfirmed==='on'};
   const errors=taskTransitionErrors(old,after);if(errors.length){const alert=form.querySelector('#gate-errors');alert.hidden=false;alert.textContent=errors.join(' ');return;}
   if(after.status==='Done')after.doneAt=C.isoDay(new Date());else delete after.doneAt;
   pb.tasks[k]=after;await C.work.patchIdea(i.id,{playbook:pb},'recorded task requirements / transition: '+old.task+' ('+old.status+' → '+after.status+')');document.querySelector('#modal').close();toast('Task saved');
  }}catch(err){const alert=form.querySelector('#gate-errors');alert.hidden=false;alert.textContent='Could not save: '+err.message;}finally{if(button)button.disabled=false;}
 });
 return {readiness,taskForm,guide,nextStage,stageRequirements};
}
