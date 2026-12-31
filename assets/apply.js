'use strict';
// 申请正文只通过 DOM 文本节点展示。状态、身份和时间以服务端回执为准。
window.ApplyCenter=(()=>{
  const api=window.Account, $=id=>document.getElementById(id);
  const {el}=CloudView;
  const states={draft:'草稿',pending:'待审批',approved:'已通过',rejected:'已驳回',withdrawn:'已撤回'};
  const schoolStates={none:'未上报学校',pending:'待学校审批',approved:'学校已通过',rejected:'学校已驳回'};
  const stageLabels={club:'社团审批',escalate_school:'上报学校',school:'学校审批'};
  const actionLabels={approved:'通过',rejected:'驳回',escalated:'上报学校审批'};
  const escHtml=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const types={
    equipment:['设备借用','设备借用记录','name qty day starts until','ledger'],
    material:['物资领用','物资领用','name qty day','ledger'],
    room:['场地使用','场地预约','place day starts ends qty','room'],
    event:['活动立项','活动报名与单场活动','name day starts ends place qty','calendar'],
    budget:['经费预算','活动预算表','name amount day','budget'],
    training:['培训带练','培训带练场次','name day starts ends place qty','training'],
    other:['其他','审批回执','name','']
  };
  const names={equipment:'设备名称',material:'物资名称',event:'活动名称',budget:'预算项目',training:'带练主题',other:'申请事项'};
  const labels={name:'名称',qty:'数量',day:'使用日期',starts:'开始时间',ends:'结束时间',until:'预计归还',place:'场地名称',
    purpose:'用途',amount:'预算金额（元）',note:'补充说明'};
  function caption(kind,k) {
    if (k==='name') return names[kind];
    if (k==='day') return ({equipment:'借出日期',material:'领用日期',budget:'预算日期',training:'带练日期',event:'活动日期'})[kind]||labels.day;
    if (k==='qty') return ['training','event'].includes(kind)?'名额（人）':kind==='room'?'使用人数':'数量（件）';
    return labels[k];
  }
  const keys=k=>[...types[k][2].split(' '),'purpose','note'];
  const title=r=>r.fields.name||r.fields.place||r.fields.purpose||r.fields.note?.slice(0,40)||types[r.kind][0];
  const code=r=>r.id.replaceAll('-','').slice(0,12).toUpperCase();
  function stamp(iso) {
    return new Date(Date.parse(iso)+28800000).toISOString().slice(0,16).replace('T',' ');
  }
  function button(text,click,cls='text-action') {
    const b=el('button',text,cls); b.type='button';b.onclick=click;return b;
  }
  function options(select,items,first) {
    const old=select.value;
    select.replaceChildren();
    for (const [k,v] of [...(first?[['',first]]:[]),...Object.entries(items)]) {
      const o=el('option',v);o.value=k;select.append(o);
    }
    if (Object.hasOwn(items,old)) select.value=old;
  }
  function info(id,text='',bad=false) {
    const node=$(id); node.textContent=text; node.hidden=!text;node.classList.toggle('bad',bad);
  }
  function guard(e,verify) {
    if (!['disabled','login','forbidden'].includes(e.code)) return false;
    verify();return true;
  }
  function chip(r) {return el('span',states[r.status],'status-chip '+r.status);}
  function schoolChip(r) {
    if (!r.school_status) return null;
    const cls=r.school_status==='approved'?'approved':r.school_status==='rejected'?'rejected':'school-pending';
    return el('span',schoolStates[r.school_status],'status-chip '+cls);
  }
  function summary(r,admin=false) {
    const core=el('span','','request-main');
    core.append(el('small',types[r.kind][0]+' · '+stamp(r.submitted_at||r.updated_at)+(r.status==='draft'?' 保存':'')),
      el('strong',title(r)));
    if (admin) core.append(el('span',r.email,'request-owner'));
    if (r.fields.purpose && r.fields.purpose!==title(r)) core.append(el('span',r.fields.purpose,'purpose'));
    if (r.opinion) core.append(el('span','社团意见 · '+r.opinion,'opinion'));
    if (r.school_status==='pending') core.append(el('span','学校进度 · 待学校审批'+(r.school_submit_note?'（'+r.school_submit_note+'）':''),'opinion'));
    if (r.school_reviewed_at) core.append(el('span','学校意见 · '+(r.school_opinion||'未填写'),'opinion'));
    return core;
  }
  function detail(r) {
    const section=el('section','','request-detail');
    const head=el('div','','request-title');
    head.append(chip(r));
    const sc=schoolChip(r);
    if (sc) head.append(sc);
    head.append(el('strong',types[r.kind][0]),el('small','№ '+code(r)));
    const list=el('dl');
    const add=(k,v)=>{if(v) list.append(el('dt',k),el('dd',v));};
    if (r.email) add('成员账号',r.email);
    for (const k of keys(r.kind)) add(caption(r.kind,k),k==='until'?r.fields[k]?.replace('T',' '):r.fields[k]);
    add('申请编号',r.id);
    add('创建时间',stamp(r.created_at));
    if (r.submitted_at) add('提交时间',stamp(r.submitted_at));
    if (r.withdrawn_at) add('撤回时间',stamp(r.withdrawn_at));
    if (r.reviewed_at) {
      add('社团审批人',r.reviewer_email);add('社团审批时间',stamp(r.reviewed_at));add('社团审批意见',r.opinion||'未填写');
    }
    if (r.school_status) {
      add('学校审批进度',schoolStates[r.school_status]||r.school_status);
      if (r.school_submitted_at) add('上报学校时间',stamp(r.school_submitted_at));
      if (r.school_submit_note) add('上报说明',r.school_submit_note);
      if (r.school_reviewed_at) {
        add('学校审批人',r.school_reviewer_email||'—');
        add('学校审批时间',stamp(r.school_reviewed_at));
        add('学校审批意见',r.school_opinion||'未填写');
      }
    }
    section.append(head);
    if (r.status!=='draft') {
      const steps=el('ol','','approval-stepper');
      steps.setAttribute('aria-label','审批流转进度');
      const s1=el('li','','step-done');
      s1.append(el('span','1','step-dot'),el('span','已提交'));
      const clubState=r.status==='approved'?'step-done':r.status==='rejected'?'step-bad':r.status==='withdrawn'?'step-muted':'step-now';
      const clubText=r.status==='approved'?'社团已通过':r.status==='rejected'?'社团已驳回':r.status==='withdrawn'?'已撤回':'待社团审批';
      const s2=el('li','',clubState);
      s2.append(el('span','2','step-dot'),el('span',clubText));
      steps.append(s1,s2);
      if (r.school_status || r.status==='approved') {
        const schState=r.school_status==='approved'?'step-done':r.school_status==='rejected'?'step-bad':r.school_status==='pending'?'step-now':'step-muted';
        const schText=r.school_status?(schoolStates[r.school_status]||r.school_status):'按需上报学校';
        const s3=el('li','',schState);
        s3.append(el('span','3','step-dot'),el('span',schText));
        steps.append(s3);
      }
      section.append(steps);
    }
    section.append(list);
    if (Array.isArray(r.approval_logs) && r.approval_logs.length) {
      const trace=el('div','','approval-trace');
      trace.append(el('h4','多级审批留痕'));
      for (const l of r.approval_logs) {
        const row=el('p',stamp(l.created_at)+' · '+(stageLabels[l.stage]||l.stage)+'（'+(actionLabels[l.action]||l.action)+'） · '+l.actor_email+(l.opinion?'：'+l.opinion:''),'fine');
        trace.append(row);
      }
      section.append(trace);
    }
    section.append(el('p','以上时间均为北京时间。','fine'));
    return section;
  }
  function buildSheetHTML(r,applicantEmail='') {
    const email=r.email||applicantEmail||'—';
    const fieldRows=keys(r.kind).filter(k=>r.fields?.[k]).map(k=>
      '<tr><th>'+escHtml(caption(r.kind,k))+'</th><td>'+escHtml(k==='until'?r.fields[k].replace('T',' '):r.fields[k])+'</td></tr>'
    ).join('');
    const logs=(Array.isArray(r.approval_logs)&&r.approval_logs.length)
      ?r.approval_logs.map(l=>'<li>'+escHtml(stamp(l.created_at)+' · '+(stageLabels[l.stage]||l.stage)+'（'+(actionLabels[l.action]||l.action)+'） · '+l.actor_email+(l.opinion?'：'+l.opinion:''))+'</li>').join('')
      :'<li>暂无额外审批日志</li>';
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer">'
      +'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
      +'<title>工创中心报批单 - '+escHtml(code(r))+'</title>'
      +'<style>body{font-family:"Microsoft YaHei","PingFang SC",sans-serif;color:#111827;margin:28px auto;max-width:780px;line-height:1.6}'
      +'h1{text-align:center;font-size:22px;margin:0 0 6px}p.meta{text-align:center;color:#4b5563;font-size:13px;margin:0 0 18px}'
      +'table{width:100%;border-collapse:collapse;margin-bottom:18px}th,td{border:1px solid #9ca3af;padding:9px 12px;text-align:left;vertical-align:top;font-size:14px}'
      +'th{width:150px;background:#f3f4f6;font-weight:600}h2{font-size:16px;margin:18px 0 8px}ul{margin:0;padding-left:20px;font-size:13px}'
      +'.signs{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:26px}.signs div{border-top:1px solid #9ca3af;padding-top:8px;font-size:13px;color:#374151}'
      +'@media print{body{margin:0}}</style></head><body>'
      +'<h1>工创中心事项报批单</h1>'
      +'<p class="meta">单号 № '+escHtml(code(r))+'　|　申请类型：'+escHtml(types[r.kind][0])+'　|　时间基准：北京时间</p>'
      +'<table><tbody>'
      +'<tr><th>申请人账号</th><td>'+escHtml(email)+'</td></tr>'
      +'<tr><th>申请编号</th><td>'+escHtml(r.id)+'</td></tr>'
      +'<tr><th>提交时间</th><td>'+escHtml(r.submitted_at?stamp(r.submitted_at):'未提交')+'</td></tr>'
      +fieldRows
      +'<tr><th>社团审批结果</th><td>'+escHtml(states[r.status]||r.status)+'</td></tr>'
      +'<tr><th>社团审批人 / 时间</th><td>'+escHtml(r.reviewed_at?(r.reviewer_email+' · '+stamp(r.reviewed_at)):'待审批')+'</td></tr>'
      +'<tr><th>社团审批意见</th><td>'+escHtml(r.opinion||'无')+'</td></tr>'
      +'<tr><th>上报学校状态</th><td>'+escHtml(r.school_status?(schoolStates[r.school_status]||r.school_status):'未上报学校')+'</td></tr>'
      +'<tr><th>上报时间 / 说明</th><td>'+escHtml(r.school_submitted_at?(stamp(r.school_submitted_at)+(r.school_submit_note?' · '+r.school_submit_note:'')):'—')+'</td></tr>'
      +'<tr><th>学校审批人 / 时间</th><td>'+escHtml(r.school_reviewed_at?((r.school_reviewer_email||'—')+' · '+stamp(r.school_reviewed_at)):'待学校审批')+'</td></tr>'
      +'<tr><th>学校审批意见</th><td>'+escHtml(r.school_opinion||'无')+'</td></tr>'
      +'</tbody></table>'
      +'<h2>审批留痕记录</h2><ul>'+logs+'</ul>'
      +'<div class="signs"><div>社团负责人签章：　　　　　　日期：</div><div>学校审批部门签章：　　　　　日期：</div></div>'
      +'</body></html>';
  }
  function exportSheet(r,applicantEmail='') {
    const htmlDoc=buildSheetHTML(r,applicantEmail);
    const a=el('a');
    a.download='工创报批单-'+code(r)+'.html';
    a.href=URL.createObjectURL(new Blob([htmlDoc],{type:'text/html;charset=utf-8'}));
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function printSheet(r,applicantEmail='') {
    const sheet=$('approval-print-sheet');
    if (!sheet) return exportSheet(r,applicantEmail);
    sheet.replaceChildren();
    sheet.append(el('h1','工创中心事项报批单'),
      el('p','单号 № '+code(r)+' · '+types[r.kind][0]+' · 北京时间','fine'),
      detail({...r,email:r.email||applicantEmail}));
    const signs=el('div','','print-signs');
    signs.append(el('span','社团负责人签章：______________'),el('span','学校审批部门签章：______________'));
    sheet.append(signs);
    document.body.classList.add('printing-sheet');
    try { window.print(); }
    finally {
      document.body.classList.remove('printing-sheet');
      sheet.replaceChildren();
    }
  }
  function paginate(rows,id,page,draw) {
    const count=Math.ceil(rows.length/10), controls=$(id+'-pages');
    page=Math.max(0,Math.min(page,count-1));
    controls.hidden=count<2;controls.replaceChildren();
    if (count>1) {
      const prev=button('上一页',()=>draw(page-1)),next=button('下一页',()=>draw(page+1));
      prev.disabled=page===0;next.disabled=page>=count-1;
      controls.append(prev,el('span',(page+1)+' / '+count),next);
    }
    return rows.slice(page*10,page*10+10);
  }
  function watch(refresh) {
    addEventListener('storage',e=>{
      if (api.mode==='demo'&&(/:(applications|tasks)$/.test(e.key))) refresh();
    });
    addEventListener('online',refresh);
    setInterval(()=>{if (!document.hidden) refresh();},api.mode==='demo'?3500:12000);
  }

  // 回执附在既有正式台账内，沿用原生分区和校验器。每张申请一次 patch，失败不写半张。
  function project(desk,actor,r,ledger) {
    const book=desk.GC,f=r.fields,key='AP'+code(r), qty=Number(f.qty), parts={ledger};
    const who=actor.email.slice(0,32), applicationId=r.id;
    const receipt={id:r.id,kind:r.kind,title:title(r),section:types[r.kind][1],purpose:f.purpose,
      fields:f,reviewed_at:r.reviewed_at,reviewer_email:r.reviewer_email,opinion:r.opinion};
    if (r.kind==='equipment') {
      if (!ledger.moves.some(m=>m.applicationId===r.id)) {
        const id=ledger.items.length+1;
        let n=0,number=key;
        while (ledger.items.some(item=>item.code.toUpperCase()===number)) number=key+'-'+(++n);
        ledger.items.push({id,applicationId,name:f.name,code:number,kind:2,place:'',total:qty});
        ledger.moves.push({type:'lend',applicationId,item:id,who,qty,on:f.day,due:f.until.slice(0,10),
          note:'审批借用 · '+f.starts+' 至 '+f.until.replace('T',' ')+' · '+f.purpose});
      }
    }
    if (r.kind==='material') {
      ledger.issues??=[];
      if (!ledger.issues.some(i=>i.applicationId===r.id))
        ledger.issues.push({applicationId,name:f.name,on:f.day,qty,who,purpose:f.purpose});
    }
    if (r.kind==='budget') {
      const budget=book.get('budget',{version:1,events:[]}), id='apply-'+r.id;
      if (!budget.events.some(e=>e.id===id)) {
        const [whole,fraction='']=f.amount.split('.');
        const planned=Number(whole)*100+Number(fraction.padEnd(2,'0'));
        budget.events.push({id,applicationId,name:f.name,date:f.day,sample:false,items:[
          {id,type:'expense',name:f.name,category:'获批经费',planned,actual:0,note:f.purpose}]});
        budget.activeId=id;
        parts.budget=budget;
      }
    }
    if (r.kind==='room') {
      const rooms=book.get('rooms',[]), room=book.get('room',[]);
      let venue=rooms.find(x=>api.normKey(x.name)===api.normKey(f.place));
      if (!venue) {
        if (rooms.length>=12) throw Error('场地配置已满，请在「场地预约」中整理场地。');
        venue={id:key,name:f.place,capacity:qty,icon:'meeting',applicationId};
        rooms.push(venue);
      }
      const start=Number(f.starts.slice(0,2)),end=Number(f.ends.slice(0,2));
      if (!room.some(x=>x.id===r.id)) {
        if (room.some(x=>x.room===venue.id&&x.date===f.day&&x.start<end&&start<x.end))
          throw Error('与工作簿内预约重叠，请先核对本地预约。');
        room.push({id:r.id,room:venue.id,date:f.day,start,end,borrower:who,purpose:f.purpose,qty});
        parts.rooms=rooms;parts.room=room;
      }
    }
    if (r.kind==='event'||r.kind==='training') {
      const active=desk.currentTermData(), past=book.get('past',[]);
      if (![active,...past].some(x=>x.term?.applicationId===r.id)) {
        const entry=Object.fromEntries(Object.keys(active).map(k=>[k,null]));
        const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
        const slot={code:key,week:1,name:f.name,date:f.day,time:f.starts,minutes:mins(f.ends)-mins(f.starts),place:f.place};
        const name=types[r.kind][0]+' · '+code(r);
        entry.term={name,applicationId,slots:[slot]};
        entry.calendar={version:1,selected:key,format:'gc-calendar/'+name,week:0,query:'',view:'list',
          books:{[key]:{entries:[],draft:'',capacity:qty}}};
        entry.event={sample:false,applicationId,name:f.name,category:types[r.kind][0],description:f.purpose,
          start:f.day+'T'+f.starts+'+08:00',end:f.day+'T'+f.ends+'+08:00',location:f.place,capacity:qty,
          registration:key,schedule:[{time:f.starts+'–'+f.ends,title:f.name,detail:f.place}],notes:[f.note||f.purpose]};
        if (Object.values(active).every(x=>x===null)) Object.assign(parts,entry);
        else parts.past=[entry,...past];
      }
    }
    (ledger.approvals??=[]).push(receipt);
    book.patch(parts);
  }
  // 成员只能从自己的已批记录读取对应回执，不跳转到可编辑的管理工具。
  function openSection(desk,r,panel) {
    const ledger=desk.GC.get('ledger',{});
    const receipt=ledger.approvals?.find(row=>row.id===r.id);
    if (!receipt) throw Error('工作簿中暂未找到这条回执。');
    const info=el('section','','service-card');
    info.id='receipt-copy';
    info.append(el('strong','我的工作簿 · '+receipt.section),el('p',receipt.title+' · '+receipt.purpose));
    const issue=ledger.issues?.find(row=>row.applicationId===r.id);
    if (issue) info.append(el('p',issue.on+' · '+issue.name+' × '+issue.qty));
    panel.querySelector('#receipt-copy')?.remove();
    panel.append(info);
    info.scrollIntoView({block:'nearest'});
  }

  function member(actor,desk,cloud,verify) {
    const box=$('apply-box'), form=$('apply-form'), kind=$('apply-kind'), entry=$('apply-open');
    const list=$('apply-list'),panel=$('apply-detail'),filter=$('apply-filter');
    const message=(text='',bad=false)=>info('apply-message',text,bad);
    const fields=$('apply-fields');
    let rows=[],shown='',edit=null,busy=false,version=0,stopped=false,page=0,dirty=false;
    let previous='',error='',saved=new Set(),issues=new Map(),drafts={};
    options(filter,states,'全部申请');
    options(kind,Object.fromEntries(Object.entries(types).map(([k,t])=>[k,t[0]])));
    const current=()=>rows.find(r=>r.id===shown);
    function view(name) {
      $('apply-overview').hidden=name!=='list';form.hidden=name!=='form';panel.hidden=name!=='detail';
      $('apply-heading').textContent=({list:'申请中心',form:edit?.revision?'编辑草稿':'发起申请',detail:'申请详情'})[name];
      if (box.open) {box.scrollTop=0;$('apply-heading').focus();}
    }
    function overview(index=0) {
      page=index; shown='';edit=null;dirty=false;drafts={};
      view('list'); draw();
    }
    function draw() {
      const n=rows.filter(r=>r.status==='pending').length;
      const problems=issues.size?' · '+issues.size+' 项待写入工作簿':'';
      $('apply-summary').textContent=error||('共 '+rows.length+' 项 · 待审批 '+n+problems);
      $('my-apply-count').hidden=!n&&!issues.size;
      $('my-apply-count').textContent=issues.size?'!':String(n);
      if (shown && current()) {showDetail(current());return;}
      if (!form.hidden) return;
      const matches=rows.filter(r=>!filter.value||r.status===filter.value);
      list.replaceChildren();
      for (const r of paginate(matches,'apply',page,overview)) {
        const b=button('',()=>{shown=r.id;message();view('detail');showDetail(r);},'request-link');
        const badges=el('span','','review-action');
        badges.append(chip(r));
        const sc=schoolChip(r);
        if (sc) badges.append(sc);
        b.dataset.id=r.id;b.append(summary(r),badges);list.append(b);
        if (issues.has(r.id)) list.append(el('p',issues.get(r.id),'merge-warning'));
      }
      if (!matches.length) list.append(el('p',error?'暂时无法获取申请，将自动重试。':rows.length?'当前状态没有申请。':'还没有申请。选择「发起申请」登记所需的设备、物资或活动。','center-empty'));
    }
    function showDetail(r) {
      const actions=el('div','','request-footer');
      actions.append(button('返回列表',()=>{message();overview(page);}));
      if (r.status==='draft') actions.append(button('编辑草稿',()=>editor(r),'pill primary'));
      if (r.status==='pending') {
        const cancel=button('撤回申请',()=>{
          if (window.confirm('撤回后不能继续审批。确定撤回这项申请？'))
            change(()=>api.withdrawApplication(r.id,r.revision),'申请已撤回。');
        },'pill secondary');
        cancel.id='apply-withdraw';cancel.disabled=busy;actions.append(cancel);
      }
      panel.replaceChildren(detail(r));
      if (r.status!=='draft') {
        actions.append(button('打印报批单',()=>printSheet(r,actor.email),'pill secondary'));
        actions.append(button('导出报批单',()=>exportSheet(r,actor.email),'pill secondary'));
      }
      if (r.status==='approved') {
        panel.append(el('p',issues.get(r.id)||('已写入工作簿 · '+types[r.kind][1]),issues.has(r.id)?'merge-warning':'receipt-time'));
        if (saved.has(r.id)&&types[r.kind][3]) actions.append(button('查看工作簿',()=>{
          if (!cloud.canMerge()) return message('请先完成工具内的编辑，或等待同步完成。',true);
          try {openSection(desk,r,panel);}
          catch(e) {message('无法切换分区。'+e.message,true);}
        },'pill primary'));
      }
      panel.append(actions);
    }
    function editor(r) {
      edit=r||{id:crypto.randomUUID(),revision:0,kind:'equipment',fields:{}};
      shown='';dirty=false;message();kind.value=edit.kind;
      drafts={[edit.kind]:edit.fields};
      view('form');renderFields();kind.focus();
    }
    function renderFields() {
      const t=kind.value,values=drafts[t]||{};
      fields.replaceChildren();fields.dataset.kind=t;
      for (const k of keys(t)) {
        const label=el('label',caption(t,k)+(k==='note'?'（选填）':''));
        const input=el(['note','purpose'].includes(k)?'textarea':'input');
        input.id='apply-'+k;input.name=k;input.required=k!=='note';
        if (['purpose','note'].includes(k)) {input.rows=k==='purpose'?2:3;label.className='wide';}
        else input.type=({qty:'number',amount:'number',day:'date',until:'datetime-local',starts:'time',ends:'time'})[k]||'text';
        if (['name','place','purpose','note'].includes(k)) input.maxLength=({name:40,place:32,purpose:140,note:1000})[k];
        if (k==='day'||k==='until') {
          input.min='1000-01-01'+(k==='until'?'T00:00':'');input.max='9999-12-31'+(k==='until'?'T23:59':'');
        }
        if (k==='qty') {input.min=1;input.max=99999;input.step=1;}
        if (k==='amount') {input.min='0.01';input.step='0.01';input.max='99999999.99';input.inputMode='decimal';}
        if (t==='room'&&input.type==='time') {input.min='08:00';input.max='20:00';input.step='3600';}
        input.value=values[k]||'';label.append(input);
        if (['purpose','note'].includes(k)) {
          const max=input.maxLength, counter=el('span',input.value.length+' / '+max,'char-count');
          counter.id='apply-'+k+'-count';
          const sync=()=>{
            const len=input.value.length;
            counter.textContent=len+' / '+max;
            counter.classList.toggle('near',len>=Math.floor(max*.85)&&len<max);
            counter.classList.toggle('full',len>=max);
          };
          input.addEventListener('input',sync);
          sync();
          label.append(counter);
        }
        fields.append(label);
      }
      if (t==='room') fields.append(el('p','场地以整点预约，开放时段为 08:00 至 20:00。','wide fine'));
    }
    const values=t=>Object.fromEntries(keys(t).map(k=>[k,$('apply-'+k).value]));
    form.oninput=()=>{dirty=true;};
    kind.onchange=()=>{
      const old=fields.dataset.kind;
      drafts[old]=values(old);dirty=true;
      if (!drafts[kind.value]) drafts[kind.value]={purpose:drafts[old].purpose,note:drafts[old].note};
      renderFields();
    };
    async function change(action,text) {
      if (busy||stopped) return;
      busy=true;version++;
      const lockedNodes=Array.from(box.querySelectorAll('button,input,select,textarea')).filter(n=>!n.disabled);
      for (const node of lockedNodes) node.disabled=true;
      message('正在保存…');
      try {
        const item=await action();
        if (stopped) return;
        rows=[item,...rows.filter(x=>x.id!==item.id)];
        previous='';error='';filter.value='';overview();message(text);
      } catch(e) {
        if (!stopped&&!guard(e,verify)) {
          message(api.message(e),true);box.scrollTop=0;
          if (e.code==='GC_APPLY_CONFLICT') refresh();
        }
      } finally {
        busy=false;
        for (const node of lockedNodes) if (node.isConnected) node.disabled=false;
        if (!stopped) refresh();
      }
    }
    form.onsubmit=e=>{
      e.preventDefault();
      const submit=e.submitter!==$('apply-draft');
      const payload={...edit,kind:kind.value,fields:values(kind.value)};
      change(()=>api.saveApplication(payload,submit),submit?'已提交，审批结果将自动更新。':'草稿已保存，可稍后继续。');
    };
    function merge() {
      const approved=rows.filter(r=>r.status==='approved');
      issues=new Map();saved=new Set();
      if (!approved.length) return;
      const book=desk.GC;
      let ledger=book.get('ledger',{version:1,items:[],moves:[]}),changed=false;
      if (Array.isArray(ledger.approvals)) saved=new Set(ledger.approvals.map(a=>a?.id));
      const route=desk.location.hash.slice(1);
      for (const r of approved.reverse()) {
        if (saved.has(r.id)) continue;
        if (!cloud.canMerge()) {
          issues.set(r.id,'等待工作簿就绪，提交或取消工具内的编辑后将自动写入。');
          continue;
        }
        try {
          project(desk,actor,r,ledger);
          saved.add(r.id);changed=true;
        } catch(e) {
          ledger=book.get('ledger',{version:1,items:[],moves:[]});
          issues.set(r.id,'待写入 · '+e.message);
        }
      }
      if (changed) {
        if (['','ledger','room','budget','calendar','dashboard','event','training','equipment'].includes(route)) desk.navigate(route);
        desk.notice('已将获批申请写入工作簿，可从申请中心查看。');
      }
    }
    function reconcile() {
      const before=JSON.stringify([...issues]);
      merge();
      if (JSON.stringify([...issues])!==before) draw();
    }
    async function refresh() {
      if (stopped||busy||$('protected').hidden) return;
      const ticket=++version;
      try {
        const data=await api.myApplications();
        if (ticket!==version) return;
        if (!Array.isArray(data)||data.some(r=>r.user_id!==actor.id)) throw Error();
        const signature=data.map(r=>r.id+'/'+r.revision).join(',');
        const changed=signature!==previous||error||!$('apply-list').children.length;
        if (changed) {
          const reviews=data.filter(r=>r.reviewed_at&&rows.some(x=>x.id===r.id&&x.status==='pending'));
          if (reviews.length && !box.open) desk.notice('有 '+reviews.length+' 项新的审批结果，请到申请中心查看。');
          previous=signature;rows=data;error='';merge();draw();
        } else reconcile();
      } catch(e) {
        if (ticket===version&&!guard(e,verify)) {
          error=api.message(e);$('apply-summary').textContent=error;
        }
      }
    }
    const leave=()=>!busy&&(!dirty||window.confirm('未保存的内容会丢失。确定离开？'));
    $('apply-close').onclick=()=>{if (leave()) box.close();};
    $('apply-back').onclick=()=>{if (leave()) {message();overview(page);}};
    box.addEventListener('cancel',e=>{if (!leave()) e.preventDefault();});
    entry.hidden=false;
    entry.onclick=()=>{message();filter.value='';overview();box.showModal();refresh();};
    filter.onchange=()=>overview();
    $('apply-new').onclick=()=>editor();
    watch(refresh);
    setInterval(()=>{if (!stopped&&!busy&&issues.size&&!document.hidden) reconcile();},1400);
    return {refresh,rows:()=>rows,begin(type,fields={}){
      entry.click();
      editor({id:crypto.randomUUID(),revision:0,kind:type,fields});
    },lock(){
      version++;stopped=true;rows=[];previous='';drafts={};dirty=false;edit=null;
      list.replaceChildren();fields.replaceChildren();panel.replaceChildren();entry.hidden=true;
    }};
  }

  function exportCSV(rows) {
    // 对公式前缀加文本标记，同时正确引用换行、逗号及双引号。
    const quote=value=>{
      const raw=String(value??'');
      return '"'+(/^[\s\uFEFF]*[=+\-@|]|^[\uFEFF]*[\t\r]/.test(raw)?"'":'')+raw.replaceAll('"','""')+'"';
    };
    const line=values=>values.map(quote).join(',');
    const header=['申请编号','成员账号','申请类型','社团状态',...Object.values(labels),
      '提交时间（北京）','撤回时间（北京）','社团审批时间（北京）','社团审批人','社团审批意见',
      '学校审批状态','上报学校时间（北京）','上报说明','学校审批人','学校审批时间（北京）','学校审批意见'];
    const csv=[line(header),...rows.map(r=>line([r.id,r.email,types[r.kind][0],states[r.status],
      ...Object.keys(labels).map(k=>r.fields[k]),stamp(r.submitted_at),r.withdrawn_at&&stamp(r.withdrawn_at),
      r.reviewed_at&&stamp(r.reviewed_at),r.reviewer_email,r.opinion,
      r.school_status?(schoolStates[r.school_status]||r.school_status):'未上报学校',
      r.school_submitted_at&&stamp(r.school_submitted_at),r.school_submit_note||'',
      r.school_reviewer_email||'',r.school_reviewed_at&&stamp(r.school_reviewed_at),r.school_opinion||'']))].join('\r\n');
    const a=el('a');a.download='工创申请汇总-'+stamp(new Date().toISOString()).slice(0,10)+'.csv';
    a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }

  function admin(verify,actor={role:'admin'}) {
    const isSchool=actor?.role==='school';
    const box=$('review-box'),list=$('review-list'),panel=$('review-detail'),check=$('review-all');
    const select=$('review-user'),status=$('review-status'),schoolStatus=$('review-school-status'),kind=$('review-kind'),query=$('review-query');
    const from=$('review-from'),to=$('review-to'),form=$('review-form'),opinion=$('review-opinion');
    const escalateForm=$('escalate-form'),escalateNote=$('escalate-note'),escalateBtn=$('review-escalate');
    const batchEscalate=$('batch-escalate'),sheetActions=$('review-sheet-actions');
    const approve=$('review-approve'),reject=$('review-reject'),download=$('review-export');
    const filters=[status,schoolStatus,kind,select,query,from,to].filter(Boolean), chosen=new Set(),history=$('member-history');
    const pageSize=10;
    let rows=[],totalMatched=0,totals={total:0,pending:0,approved:0,rejected:0,withdrawn:0,school_pending:0,school_approved:0,school_rejected:0};
    let page=0,shown=[],reviewing=[],detailRow=null,picked=null,signature=null,historyKey='',batchMode='review';
    let version=0,opening=0,historyVersion=0,busy=false,stopped=false;
    const message=(text='',bad=false)=>info('review-message',text,bad);
    options(status,Object.fromEntries(Object.entries(states).slice(1)),'全部状态');
    if (schoolStatus) options(schoolStatus,isSchool
      ?{pending:'待学校审批',approved:'学校已通过',rejected:'学校已驳回'}
      :schoolStates,'全部学校进度');
    options(kind,Object.fromEntries(Object.entries(types).map(([k,t])=>[k,t[0]])),'全部类型');
    if (isSchool) {
      if ($('approvals-heading')) $('approvals-heading').textContent='学校审批';
      if ($('review-all-label')) $('review-all-label').textContent='本页待学校审批';
      if ($('review-opinion-label')) $('review-opinion-label').textContent='学校审批意见';
      $('batch-approve').textContent='批量学校通过';
      $('batch-reject').textContent='批量学校驳回';
      if (batchEscalate) batchEscalate.hidden=true;
      status.closest('label').hidden=true;
    } else if (batchEscalate) {
      batchEscalate.hidden=false;
    }
    const filterParams=()=>({
      status:isSchool?undefined:(status.value||undefined),
      school_status:schoolStatus?.value||undefined,
      kind:kind.value||undefined,
      user:select.value||undefined,
      from:from.value||undefined,
      to:to.value||undefined,
      query:query.value.trim()||undefined
    });
    const isSelectable=r=>isSchool
      ?(r.status==='approved'&&r.school_status==='pending')
      :(r.status==='pending'||(r.status==='approved'&&!r.school_status));
    const bulkTargets=()=>{
      if (isSchool) return shown.filter(r=>r.status==='approved'&&r.school_status==='pending');
      if (status.value==='approved' || schoolStatus?.value==='none') return shown.filter(r=>r.status==='approved'&&!r.school_status);
      return shown.filter(r=>r.status==='pending');
    };
    function selection() {
      const targets=bulkTargets(), count=targets.filter(r=>chosen.has(r.id)).length;
      if ($('review-all-label')&&!isSchool) {
        $('review-all-label').textContent=(status.value==='approved'||schoolStatus?.value==='none')?'本页可上报学校':'本页待审批';
      }
      check.disabled=!targets.length;check.checked=!!count&&count===targets.length;
      check.indeterminate=!!count&&count<targets.length;
      $('review-selected').textContent='已选 '+chosen.size+' 项';
      const pickedRows=rows.filter(r=>chosen.has(r.id));
      if (isSchool) {
        const canReview=pickedRows.length>0&&pickedRows.every(r=>r.status==='approved'&&r.school_status==='pending');
        $('batch-reject').disabled=$('batch-approve').disabled=!canReview;
      } else {
        const canReview=pickedRows.length>0&&pickedRows.every(r=>r.status==='pending');
        const canEscalate=pickedRows.length>0&&pickedRows.every(r=>r.status==='approved'&&!r.school_status);
        $('batch-reject').disabled=$('batch-approve').disabled=!canReview;
        if (batchEscalate) batchEscalate.disabled=!canEscalate;
      }
    }
    function draw() {
      const invalid=from.value&&to.value&&from.value>to.value;
      shown=rows;
      const controls=$('review-pages');
      const count=Math.max(1,Math.ceil(totalMatched/pageSize));
      controls.hidden=count<2&&page===0;controls.replaceChildren();
      if (!controls.hidden) {
        const prev=button('上一页',()=>{if (page>0) {page--;signature=null;refresh();}});
        const next=button('下一页',()=>{if ((page+1)*pageSize<totalMatched) {page++;signature=null;refresh();}});
        prev.disabled=page===0;next.disabled=(page+1)*pageSize>=totalMatched;
        controls.append(prev,el('span',(page+1)+' / '+count),next);
      }
      list.replaceChildren();
      $('review-summary').textContent=isSchool
        ?'待学校审批 '+(totals.school_pending||0)+' 项 · 已上报共 '+totals.total+' 项 · 当前 '+totalMatched+' 项 · 北京时间'
        :'待社团审批 '+totals.pending+' 项 · 待学校审批 '+(totals.school_pending||0)+' 项 · 当前 '+totalMatched+' / '+totals.total+' 项 · 北京时间';
      download.disabled=!totalMatched;
      for (const r of shown) {
        const row=el('article','','review-row');
        if (isSelectable(r)) {
          const pick=el('input');pick.type='checkbox';pick.value=r.id;pick.checked=chosen.has(r.id);
          pick.setAttribute('aria-label','选择 '+r.email+' 的'+title(r));
          pick.onchange=()=>{if (pick.checked) chosen.add(r.id);else chosen.delete(r.id);selection();};
          row.append(pick);
        } else row.append(el('span'));
        const link=button('',()=>open(r.id),'request-link');
        link.dataset.id=r.id;
        const right=el('span','','review-action');
        right.append(chip(r));
        const sc=schoolChip(r);
        if (sc) right.append(sc);
        const actionHint=isSchool
          ?(r.school_status==='pending'?'学校审批 ›':'详情 ›')
          :(r.status==='pending'?'审批 ›':(r.status==='approved'&&!r.school_status?'上报/详情 ›':'详情 ›'));
        right.append(el('span',actionHint));
        link.append(summary(r,true),right);
        row.append(link);list.append(row);
      }
      if (!shown.length) list.append(el('p',invalid?'起始日期不能晚于结束日期。':totals.total?'没有符合条件的申请，请调整筛选条件。':(isSchool?'暂无已上报学校审批的申请。':'暂无申请。成员提交后会自动显示在这里。'),'center-empty'));
      selection();
    }
    function reset() {chosen.clear();page=0;signature=null;message();refresh();}
    for (const input of filters) input.oninput=reset;
    $('review-reset').onclick=()=>{for (const input of filters) input.value='';reset();};
    check.onchange=()=>{
      for (const r of bulkTargets()) {
        if (check.checked) chosen.add(r.id);else chosen.delete(r.id);
      }
      draw();
    };
    const opinionCount=$('review-opinion-count');
    const syncOpinionCount=()=>{
      if (!opinionCount) return;
      const len=opinion.value.length;
      opinionCount.textContent=len+' / 1000';
      opinionCount.classList.toggle('near',len>=850&&len<1000);
      opinionCount.classList.toggle('full',len>=1000);
    };
    opinion.addEventListener('input',syncOpinionCount);
    function prepare(titleText) {
      $('review-heading').textContent=titleText;
      reviewing=[];detailRow=null;batchMode='review';
      panel.replaceChildren();opinion.value='';syncOpinionCount();form.hidden=true;
      if (escalateForm) { escalateForm.hidden=true; escalateNote.value=''; }
      if (sheetActions) sheetActions.hidden=true;
      info('review-error');
      approve.hidden=reject.hidden=false;
      approve.textContent=isSchool?'学校通过':'通过';
      reject.textContent=isSchool?'学校驳回':'驳回';
      if (!box.open) box.showModal();
      box.scrollTop=0;return ++opening;
    }
    async function open(id) {
      const ticket=prepare(isSchool?'学校审批详情':'申请详情');
      panel.textContent='正在读取申请…';
      try {
        const r=await api.applicationDetail(id);
        if (ticket!==opening||!box.open) return;
        if (!r) {panel.textContent='此申请已不可用。';return;}
        detailRow=r;
        panel.replaceChildren(detail(r));
        if (sheetActions) sheetActions.hidden=false;
        reviewing=[r];
        if (isSchool) {
          form.hidden=!(r.status==='approved'&&r.school_status==='pending');
        } else {
          form.hidden=r.status!=='pending';
          if (escalateForm) escalateForm.hidden=!(r.status==='approved'&&!r.school_status);
        }
      } catch(e) {
        if (ticket===opening&&!guard(e,verify)) panel.textContent=api.message(e);
      }
    }
    if ($('review-print-sheet')) $('review-print-sheet').onclick=()=>{ if (detailRow) printSheet(detailRow); };
    if ($('review-export-sheet')) $('review-export-sheet').onclick=()=>{
      if (!detailRow) return;
      exportSheet(detailRow);
      message('已导出报批单 № '+code(detailRow)+'。');
    };
    function batch(result) {
      const pass=result==='approved';
      prepare(isSchool?(pass?'批量学校通过':'批量学校驳回'):(pass?'批量通过':'批量驳回'));
      reviewing=rows.filter(r=>chosen.has(r.id)&&(isSchool?(r.status==='approved'&&r.school_status==='pending'):r.status==='pending'));
      if (!reviewing.length||reviewing.length>100) {panel.textContent='每次请选择 1 至 100 项待审批的申请。';return;}
      panel.append(el('p','本次处理 '+reviewing.length+' 项，将使用同一条审批意见。','fine'));
      const items=el('div','','batch-items');
      for (const r of reviewing) {
        const item=el('details');item.append(el('summary',r.email+' · '+types[r.kind][0]+' · '+title(r)),detail(r));items.append(item);
      }
      panel.append(items);
      approve.hidden=!pass;reject.hidden=pass;
      (pass?approve:reject).textContent=isSchool?(pass?'确认学校通过':'确认学校驳回'):(pass?'确认通过':'确认驳回');
      form.hidden=false;
    }
    function batchEscalateOpen() {
      prepare('批量上报学校审批');
      batchMode='escalate';
      reviewing=rows.filter(r=>chosen.has(r.id)&&r.status==='approved'&&!r.school_status);
      if (!reviewing.length||reviewing.length>100) {panel.textContent='请选择 1 至 100 项社团已通过且未上报学校的申请。';return;}
      panel.append(el('p','本次上报 '+reviewing.length+' 项至学校审批，学校审批人将可见并留痕审批。','fine'));
      const items=el('div','','batch-items');
      for (const r of reviewing) {
        const item=el('details');item.append(el('summary',r.email+' · '+types[r.kind][0]+' · '+title(r)),detail(r));items.append(item);
      }
      panel.append(items);
      if (escalateForm) escalateForm.hidden=false;
    }
    $('batch-approve').onclick=()=>batch('approved');
    $('batch-reject').onclick=()=>batch('rejected');
    if (batchEscalate) batchEscalate.onclick=()=>batchEscalateOpen();
    $('review-close').onclick=()=>{if (!busy) box.close();};
    box.addEventListener('click',e=>{
      if (e.target!==box||busy||(!form.hidden&&opinion.value.trim())||(escalateForm&&!escalateForm.hidden&&escalateNote.value.trim())) return;
      const r=box.getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) box.close();
    });
    box.addEventListener('cancel',e=>{if (busy) e.preventDefault();});
    box.addEventListener('close',()=>{
      if (box.open) return;
      opening++;reviewing=[];detailRow=null;opinion.value='';syncOpinionCount();
      if (escalateNote) escalateNote.value='';
      if (escalateForm) escalateForm.hidden=true;
      if (sheetActions) sheetActions.hidden=true;
      panel.replaceChildren();
    });
    form.onsubmit=async e=>{
      e.preventDefault();
      if (busy||stopped||!reviewing.length||!e.submitter||e.submitter.hidden) return;
      const decision=e.submitter.value;
      busy=true;version++;
      $('review-close').disabled=approve.disabled=reject.disabled=opinion.disabled=true;
      info('review-error');
      try {
        const n=isSchool
          ?await api.schoolReviewApplications(reviewing.map(r=>r.id),decision,opinion.value)
          :await api.reviewApplications(reviewing.map(r=>r.id),decision,opinion.value);
        if (stopped) return;
        chosen.clear();box.close();
        message((isSchool?'学校已':'已')+(decision==='approved'?'通过':'驳回')+' '+n+' 项申请，成员可查看结果与意见。'+
          (!isSchool&&decision==='approved'?' 如需学校审批，可点击条目「上报/详情 ›」或勾选后批量上报学校。':''));
      } catch(err) {
        if (!stopped&&!guard(err,verify)) info('review-error',api.message(err),true);
      } finally {
        busy=false;$('review-close').disabled=approve.disabled=reject.disabled=opinion.disabled=false;
        signature=null;
        refresh();
      }
    };
    if (escalateForm) escalateForm.onsubmit=async e=>{
      e.preventDefault();
      if (busy||stopped||isSchool||!reviewing.length) return;
      busy=true;version++;
      $('review-close').disabled=escalateBtn.disabled=escalateNote.disabled=true;
      info('review-error');
      try {
        const n=await api.escalateApplications(reviewing.map(r=>r.id),escalateNote.value);
        if (stopped) return;
        chosen.clear();box.close();
        message('已上报 '+n+' 项申请至学校审批，学校审批人可查看并处理。');
      } catch(err) {
        if (!stopped&&!guard(err,verify)) info('review-error',api.message(err),true);
      } finally {
        busy=false;$('review-close').disabled=escalateBtn.disabled=escalateNote.disabled=false;
        signature=null;
        refresh();
      }
    };
    download.onclick=async()=>{
      if (download.disabled) return;
      download.disabled=true;
      try {
        const data=await api.exportApplications({...filterParams(),limit:1000,offset:0});
        if (stopped) return;
        if (!data.length) return message('筛选结果已变化，没有可导出的记录。');
        exportCSV(data);message('已导出当前筛选条件下的 '+data.length+' 项申请。请妥善保管。');
      } catch(e) {if (!guard(e,verify)) message(api.message(e),true);}
      finally {download.disabled=!totalMatched;}
    };
    function stats(data) {
      const badgeCount=isSchool?(data.school_pending||0):(data.pending||0);
      $('review-count').textContent=String(badgeCount);
      $('review-count').hidden=!badgeCount;
      const target=$('apply-stats');
      if (!target||target.dataset.fingerprint===JSON.stringify(data)) return;
      target.dataset.fingerprint=JSON.stringify(data);target.replaceChildren();
      const extra={school_pending:'待学校审批',school_approved:'学校已通过',school_rejected:'学校已驳回'};
      for (const k of ['total','pending','approved','rejected','withdrawn','school_pending','school_approved','school_rejected']) {
        if (data[k]===undefined) continue;
        const item=el('div');item.append(el('dt',states[k]||extra[k]||'累计申请'),el('dd',String(data[k])));target.append(item);
      }
    }
    async function showMember() {
      if (!picked||stopped||isSchool) return;
      const ticket=++historyVersion;
      try {
        const [submissions,memberApps]=await Promise.all([
          api.memberSubmissions(picked.user_id,{limit:50,offset:0}),
          api.adminApplications({user:picked.user_id,limit:50,offset:0})
        ]);
        if (ticket!==historyVersion) return;
        const requests=Array.isArray(memberApps)?memberApps:(memberApps.items||[]);
        const fingerprint=JSON.stringify([submissions,requests]);
        if (historyKey===fingerprint) return;
        historyKey=fingerprint;
        const details=el('details');details.open=!!history.querySelector('details')?.open;
        details.append(el('summary','申请 '+requests.length+' 项 · 任务提交 '+submissions.length+' 项'));
        for (const r of requests) details.append(button(types[r.kind][0]+' · '+title(r)+' · '+states[r.status]+(r.school_status?' / '+schoolStates[r.school_status]:''),()=>open(r.id)));
        for (const t of submissions) {
          details.append(el('h4',t.title+(t.withdrawn_at?'（已撤回）':'')),
            el('p',stamp(t.submitted_at)+' 北京时间 · '+(t.note||'已标记完成'),'prose'));
        }
        if (!requests.length&&!submissions.length) details.append(el('p','该成员尚无提交记录。','fine'));
        history.replaceChildren(details);
      } catch(e) {
        if (ticket===historyVersion&&!guard(e,verify)) {historyKey='';history.textContent=api.message(e);}
      }
    }
    function member(row) {
      historyVersion++;picked=row;historyKey='';history.hidden=!row;
      history.textContent=row?'正在读取申请和任务…':'';
      if (row) refresh();
    }
    async function refresh() {
      if (busy||stopped||$('protected').hidden) return;
      const ticket=++version;
      const needsApprovals=!$('approvals').hidden;
      if (needsApprovals) list.setAttribute('aria-busy','true');
      try {
        if (!needsApprovals) {
          const data=await api.applicationStats();
          if (ticket===version) {totals=data;stats(data);}
          if (picked) await showMember();
          return;
        }
        const params=filterParams();
        const [pageData,statData,users]=await Promise.all([
          api.adminApplications({...params,limit:pageSize,offset:page*pageSize,paged:true}),
          api.applicationStats(),
          isSchool?Promise.resolve([]):api.list()
        ]);
        if (ticket!==version) return;
        totals=statData;
        stats(statData);
        const items=pageData.items||[];
        totalMatched=Number(pageData.total||0);
        if (page>0 && page*pageSize>=totalMatched && totalMatched>0) {
          page=Math.floor((totalMatched-1)/pageSize);
          signature=null;
          return refresh();
        }
        const memberOptions=Object.fromEntries(users.filter(u=>u.role==='member').map(u=>[u.id,u.email]));
        for (const r of items) memberOptions[r.user_id]=r.email;
        options(select,memberOptions,'全部成员');
        const identity=JSON.stringify([page,totalMatched,statData,params,items.map(r=>r.id+'/'+r.revision+'/'+r.email+'/'+(r.school_status||''))]);
        if (identity!==signature) {
          signature=identity;rows=items;
          for (const id of chosen) if (!rows.some(r=>r.id===id&&isSelectable(r))) chosen.delete(id);
          draw();
          if (box.open && !form.hidden && reviewing.some(item=>!rows.some(r=>r.id===item.id&&(isSchool?(r.school_status==='pending'):r.status==='pending')))) {
            form.hidden=true;
            info('review-error','申请已被处理或撤回，请关闭后重新核对。',true);
          }
        }
        if (picked) await showMember();
        if ($('review-message').classList.contains('bad')) message();
      } catch(e) {
        if (ticket===version&&!guard(e,verify)) {
          message(api.message(e)+' 将自动重试。',true);
          if (picked) {historyKey='';history.textContent=api.message(e);}
          if (!$('stats').hidden) {$('apply-stats').textContent=api.message(e);$('apply-stats').dataset.fingerprint='';}
          $('review-summary').textContent='申请读取失败';signature=null;
        }
      } finally {
        if (ticket===version) list.removeAttribute('aria-busy');
      }
    }
    function focusFilter(opts={}) {
      for (const input of filters) input.value='';
      if (!isSchool && opts.status) status.value=opts.status;
      if (schoolStatus && opts.schoolStatus) schoolStatus.value=opts.schoolStatus;
      chosen.clear();page=0;signature=null;message();
      return refresh();
    }
    $('review-refresh').onclick=()=>{message();signature=null;refresh();};
    if (!isSchool && $('stats-refresh')) $('stats-refresh').addEventListener('click',refresh);
    watch(refresh);
    return {refresh,member,openDetail:open,focusFilter,lock(){
      version++;opening++;historyVersion++;stopped=true;chosen.clear();picked=null;detailRow=null;rows=[];reviewing=[];
      list.replaceChildren();history.replaceChildren();panel.replaceChildren();opinion.value='';
      if (escalateNote) escalateNote.value='';
    }};
  }
  return {admin,member};
})();
