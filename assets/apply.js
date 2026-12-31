'use strict';
// 申请正文只通过 DOM 文本节点展示。状态、身份和时间以服务端回执为准。
window.ApplyCenter=(()=>{
  const api=window.Account, $=id=>document.getElementById(id);
  const {el}=CloudView;
  const states={draft:'草稿',pending:'待审批',approved:'已通过',rejected:'已驳回',withdrawn:'已撤回'};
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
  function summary(r,admin=false) {
    const core=el('span','','request-main');
    core.append(el('small',types[r.kind][0]+' · '+stamp(r.submitted_at||r.updated_at)+(r.status==='draft'?' 保存':'')),
      el('strong',title(r)));
    if (admin) core.append(el('span',r.email,'request-owner'));
    if (r.fields.purpose && r.fields.purpose!==title(r)) core.append(el('span',r.fields.purpose,'purpose'));
    if (r.opinion) core.append(el('span','审批意见 · '+r.opinion,'opinion'));
    return core;
  }
  function detail(r) {
    const section=el('section','','request-detail');
    const head=el('div','','request-title');
    head.append(chip(r),el('strong',types[r.kind][0]),el('small','№ '+code(r)));
    const list=el('dl');
    const add=(k,v)=>{if(v) list.append(el('dt',k),el('dd',v));};
    if (r.email) add('成员账号',r.email);
    for (const k of keys(r.kind)) add(caption(r.kind,k),k==='until'?r.fields[k]?.replace('T',' '):r.fields[k]);
    add('申请编号',r.id);
    add('创建时间',stamp(r.created_at));
    if (r.submitted_at) add('提交时间',stamp(r.submitted_at));
    if (r.withdrawn_at) add('撤回时间',stamp(r.withdrawn_at));
    if (r.reviewed_at) {
      add('审批人',r.reviewer_email);add('审批时间',stamp(r.reviewed_at));add('审批意见',r.opinion||'未填写');
    }
    section.append(head,list,el('p','以上时间均为北京时间。','fine'));
    return section;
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
        b.dataset.id=r.id;b.append(summary(r),chip(r));list.append(b);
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
      return '"'+(/^[\s\uFEFF]*[=+\-@]/.test(raw)?"'":'')+raw.replaceAll('"','""')+'"';
    };
    const line=values=>values.map(quote).join(',');
    const header=['申请编号','成员账号','申请类型','申请状态',...Object.values(labels),
      '提交时间（北京）','撤回时间（北京）','审批时间（北京）','审批人','审批意见'];
    const csv=[line(header),...rows.map(r=>line([r.id,r.email,types[r.kind][0],states[r.status],
      ...Object.keys(labels).map(k=>r.fields[k]),stamp(r.submitted_at),r.withdrawn_at&&stamp(r.withdrawn_at),
      r.reviewed_at&&stamp(r.reviewed_at),r.reviewer_email,r.opinion]))].join('\r\n');
    const a=el('a');a.download='工创申请汇总-'+stamp(new Date().toISOString()).slice(0,10)+'.csv';
    a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }

  function admin(verify) {
    const box=$('review-box'),list=$('review-list'),panel=$('review-detail'),check=$('review-all');
    const select=$('review-user'),status=$('review-status'),kind=$('review-kind'),query=$('review-query');
    const from=$('review-from'),to=$('review-to'),form=$('review-form'),opinion=$('review-opinion');
    const approve=$('review-approve'),reject=$('review-reject'),download=$('review-export');
    const filters=[status,kind,select,query,from,to], chosen=new Set(),history=$('member-history');
    const pageSize=10;
    let rows=[],totalMatched=0,totals={total:0,pending:0,approved:0,rejected:0,withdrawn:0};
    let page=0,shown=[],reviewing=[],picked=null,signature=null,historyKey='';
    let version=0,opening=0,historyVersion=0,busy=false,stopped=false;
    const message=(text='',bad=false)=>info('review-message',text,bad);
    options(status,Object.fromEntries(Object.entries(states).slice(1)),'全部状态');
    options(kind,Object.fromEntries(Object.entries(types).map(([k,t])=>[k,t[0]])),'全部类型');
    const filterParams=()=>({
      status:status.value||undefined,
      kind:kind.value||undefined,
      user:select.value||undefined,
      from:from.value||undefined,
      to:to.value||undefined,
      query:query.value.trim()||undefined
    });
    function selection() {
      const pending=shown.filter(r=>r.status==='pending'),count=pending.filter(r=>chosen.has(r.id)).length;
      check.disabled=!pending.length;check.checked=!!count&&count===pending.length;
      check.indeterminate=!!count&&count<pending.length;
      $('review-selected').textContent='已选 '+chosen.size+' 项';
      $('batch-reject').disabled=$('batch-approve').disabled=!chosen.size;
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
      $('review-summary').textContent='待审批 '+totals.pending+' 项 · 当前 '+totalMatched+' / '+totals.total+' 项 · 北京时间';
      download.disabled=!totalMatched;
      for (const r of shown) {
        const row=el('article','','review-row');
        if (r.status==='pending') {
          const pick=el('input');pick.type='checkbox';pick.value=r.id;pick.checked=chosen.has(r.id);
          pick.setAttribute('aria-label','选择 '+r.email+' 的'+title(r));
          pick.onchange=()=>{if (pick.checked) chosen.add(r.id);else chosen.delete(r.id);selection();};
          row.append(pick);
        } else row.append(el('span'));
        const link=button('',()=>open(r.id),'request-link');
        link.dataset.id=r.id;
        const right=el('span','','review-action');
        right.append(chip(r),el('span',r.status==='pending'?'审批 ›':'详情 ›'));
        link.append(summary(r,true),right);
        row.append(link);list.append(row);
      }
      if (!shown.length) list.append(el('p',invalid?'起始日期不能晚于结束日期。':totals.total?'没有符合条件的申请，请调整筛选条件。':'暂无申请。成员提交后会自动显示在这里。','center-empty'));
      selection();
    }
    function reset() {chosen.clear();page=0;signature=null;message();refresh();}
    for (const input of filters) input.oninput=reset;
    $('review-reset').onclick=()=>{for (const input of filters) input.value='';reset();};
    check.onchange=()=>{
      for (const r of shown) if (r.status==='pending') {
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
    function prepare(title) {
      $('review-heading').textContent=title;
      reviewing=[];panel.replaceChildren();opinion.value='';syncOpinionCount();form.hidden=true;
      info('review-error');
      approve.hidden=reject.hidden=false;
      approve.textContent='通过';reject.textContent='驳回';
      if (!box.open) box.showModal();
      box.scrollTop=0;return ++opening;
    }
    async function open(id) {
      const ticket=prepare('申请详情');
      panel.textContent='正在读取申请…';
      try {
        const r=await api.applicationDetail(id);
        if (ticket!==opening||!box.open) return;
        if (!r) {panel.textContent='此申请已不可用。';return;}
        panel.replaceChildren(detail(r));
        reviewing=[r];form.hidden=r.status!=='pending';
      } catch(e) {
        if (ticket===opening&&!guard(e,verify)) panel.textContent=api.message(e);
      }
    }
    function batch(result) {
      const pass=result==='approved';
      prepare(pass?'批量通过':'批量驳回');
      reviewing=rows.filter(r=>chosen.has(r.id)&&r.status==='pending');
      if (!reviewing.length||reviewing.length>100) {panel.textContent='每次请选择 1 至 100 项待审批的申请。';return;}
      panel.append(el('p','本次处理 '+reviewing.length+' 项，将使用同一条审批意见。','fine'));
      const items=el('div','','batch-items');
      for (const r of reviewing) {
        const item=el('details');item.append(el('summary',r.email+' · '+types[r.kind][0]+' · '+title(r)),detail(r));items.append(item);
      }
      panel.append(items);
      approve.hidden=!pass;reject.hidden=pass;
      (pass?approve:reject).textContent=pass?'确认通过':'确认驳回';form.hidden=false;
    }
    $('batch-approve').onclick=()=>batch('approved');
    $('batch-reject').onclick=()=>batch('rejected');
    $('review-close').onclick=()=>{if (!busy) box.close();};
    box.addEventListener('click',e=>{
      if (e.target!==box||busy||(!form.hidden&&opinion.value.trim())) return;
      const r=box.getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) box.close();
    });
    box.addEventListener('cancel',e=>{if (busy) e.preventDefault();});
    box.addEventListener('close',()=>{if (box.open) return; opening++;reviewing=[];opinion.value='';syncOpinionCount();panel.replaceChildren();});
    form.onsubmit=async e=>{
      e.preventDefault();
      if (busy||stopped||!reviewing.length||!e.submitter||e.submitter.hidden) return;
      const decision=e.submitter.value;
      busy=true;version++;
      $('review-close').disabled=approve.disabled=reject.disabled=opinion.disabled=true;
      info('review-error');
      try {
        const n=await api.reviewApplications(reviewing.map(r=>r.id),decision,opinion.value);
        if (stopped) return;
        chosen.clear();box.close();message('已'+(decision==='approved'?'通过':'驳回')+' '+n+' 项申请，成员可查看结果。');
      } catch(err) {
        if (!stopped&&!guard(err,verify)) info('review-error',api.message(err),true);
      } finally {
        busy=false;$('review-close').disabled=approve.disabled=reject.disabled=opinion.disabled=false;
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
      $('review-count').textContent=String(data.pending);
      $('review-count').hidden=!data.pending;
      const target=$('apply-stats');
      if (target.dataset.fingerprint===JSON.stringify(data)) return;
      target.dataset.fingerprint=JSON.stringify(data);target.replaceChildren();
      for (const k of ['total','pending','approved','rejected','withdrawn']) {
        const item=el('div');item.append(el('dt',states[k]||'累计申请'),el('dd',String(data[k])));target.append(item);
      }
    }
    async function showMember() {
      if (!picked||stopped) return;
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
        for (const r of requests) details.append(button(types[r.kind][0]+' · '+title(r)+' · '+states[r.status],()=>open(r.id)));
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
          api.list()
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
        const identity=JSON.stringify([page,totalMatched,statData,params,items.map(r=>r.id+'/'+r.revision+'/'+r.email)]);
        if (identity!==signature) {
          signature=identity;rows=items;
          for (const id of chosen) if (!rows.some(r=>r.id===id&&r.status==='pending')) chosen.delete(id);
          draw();
          if (box.open && !form.hidden && reviewing.some(item=>!rows.some(r=>r.id===item.id&&r.status==='pending'))) {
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
      }
    }
    $('review-refresh').onclick=()=>{message();signature=null;refresh();};
    $('stats-refresh').addEventListener('click',refresh);
    watch(refresh);
    return {refresh,member,lock(){
      version++;opening++;historyVersion++;stopped=true;chosen.clear();picked=null;rows=[];reviewing=[];
      list.replaceChildren();history.replaceChildren();panel.replaceChildren();opinion.value='';
    }};
  }
  return {admin,member};
})();
