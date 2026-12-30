'use strict';
// 云端接口只在登录外层调用。离线工作台沿用已经校验过的原始载荷。
const CloudView=(()=>{
  function el(tag,text='',cls='') {
    const node=document.createElement(tag);
    node.className=cls;
    node.textContent=text;
    return node;
  }
  const stamp=iso=>new Date(iso).toLocaleString('zh-CN',{hour12:false});
  const code=a=>'GC'+a.id.replaceAll('-','').slice(0,14).toUpperCase();
  const brief=a=>a.day+' '+a.starts+'–'+a.ends+' · '+a.place+' · '+a.capacity+' 人';
  function download(row) {
    const link=el('a');
    link.href=URL.createObjectURL(new Blob([row.workbook],{type:'application/json'}));
    link.download='工创工作簿-'+row.user_id+'-'+row.synced_at.slice(0,10)+'.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  return {el,stamp,code,brief,download};
})();

function setupDeskCloud(desk,actor,verify) {
  const $=id=>document.getElementById(id), child=id=>desk.document.getElementById(id);
  const {stamp,download}=CloudView, api=window.Account, book=desk.GC;
  const auto=$('sync-auto'), badge=$('sync-badge'), send=$('sync-now');
  let locked=false, epoch=0, busy=false, known=false, last=null, timer, failed=false;
  const protectedError=e=>{
    if (!['login','disabled','forbidden'].includes(e.code)) return false;
    verify();
    return true;
  };
  const version=desk.document.querySelector('.version');
  if (version) version.textContent='本地工作簿';
  const dispatch=setupDispatch(desk,protectedError);
  function state(label,message,bad=false) {
    badge.textContent=label;
    badge.classList.toggle('sync-bad',bad);
    $('sync-state').textContent=message;
    $('sync-state').classList.toggle('sync-bad',bad);
    $('sync-stamp').textContent=last?'最近同步 '+stamp(last.synced_at):known?'还没有云端快照':'尚未核对云端';
    badge.title=$('sync-stamp').textContent;
    $('sync-download').hidden=!last;
    $('sync-read').disabled=send.disabled=busy||locked;
    send.textContent=!known?'重试核对':failed?'重试同步':last?'确认覆盖并同步':'确认同步';
    auto.disabled=!known||busy||locked||(!auto.checked&&label!=='已同步');
  }
  function changed() {
    clearTimeout(timer);
    if (locked||busy||!known||failed) return;
    if (last && last.workbook===book.dump()) {
      state(auto.checked?'自动 · 已同步':'已同步','本地内容与最近同步的快照相同。');
    } else if (auto.checked && last) {
      state('待同步','将在停改 2 秒后上传。');
      timer=setTimeout(()=>transfer(true),2000);
    } else {
      state('未同步',last?'本地与云端内容不同。请核对后再覆盖。':'本地内容尚未上传。');
    }
  }
  async function transfer(upload) {
    if (locked||busy) return;
    clearTimeout(timer);
    const ticket=epoch;
    busy=true;
    failed=false;
    state(upload?'同步中':'核对中',upload?'正在同步整本工作簿…':'正在读取本账号的同步记录…');
    try {
      const raw=book.dump();
      if (upload) {
        // 使用工作台自己的独立副本校验，既不导入也不改动本地数据。
        try { desk.inspectBook(raw); }
        catch (error) {
          busy=false;
          failed=true;
          auto.checked=false;
          state('同步失败','本地工作簿未通过校验。'+error.message,true);
          return;
        }
        const ack=await api.syncWorkbook(raw,last?.synced_at??null);
        if (ticket!==epoch) return;
        if (!ack?.synced_at) throw Error();
        last={user_id:actor.id,workbook:raw,synced_at:ack.synced_at};
      } else {
        const row=await api.myWorkbook();
        if (ticket!==epoch) return;
        if (row && (row.user_id!==actor.id||!row.synced_at||typeof row.workbook!=='string')) throw Error();
        last=row;
      }
      known=true;
      busy=false;
      changed();
    } catch (e) {
      if (ticket!==epoch) return;
      busy=false;
      failed=true;
      if (protectedError(e)) return;
      if (!upload||e.code==='GC_BOOK_CONFLICT') known=false;
      auto.checked=false;
      state(upload?'同步失败':'核对失败',api.message(e)+' 本地原件保留，自动同步已暂停。',true);
    }
  }
  function pauseAuto() {
    if (!auto.checked) return;
    auto.checked=false;
    clearTimeout(timer);
    state('已暂停','正在切换工作簿。请核对后重新同步。');
  }
  child('file').addEventListener('change',pauseAuto);
  const restore=book.restore;
  book.restore=text=>{
    pauseAuto();
    restore(text);
    if (!locked) dispatch.refresh();
  };
  $('sync-owner').textContent=actor.email;
  $('sync-open').disabled=false;
  $('sync-open').onclick=()=>$('sync-box').showModal();
  $('sync-close').onclick=()=>$('sync-box').close();
  $('sync-download').onclick=()=>{if (last&&!locked) download(last);};
  $('sync-read').onclick=()=>{auto.checked=false;return transfer(false);};
  send.onclick=()=>transfer(known);
  auto.onchange=()=>{
    if (auto.checked && (!last || last.workbook!==book.dump())) {
      auto.checked=false;
      state('未同步','请先手动同步当前工作簿，确认后再开启自动同步。');
    } else {failed=false;changed();}
  };
  // 每一次原生工作簿 changed() 都会重绘状态。多个分区的同步写入只触发一次观察回调。
  const observer=window.MutationObserver && new MutationObserver(()=>{
    if (locked) return;
    dispatch.bookChanged();
    changed();
  });
  observer?.observe(child('status'),{childList:true});
  function refresh() {
    if (locked) {
      locked=false;
      transfer(false);
    }
    return dispatch.refresh();
  }
  transfer(false);
  refresh();
  return {
    refresh,
    lock() {
      locked=true; epoch++; busy=known=false;
      auto.checked=false;
      last=null;
      clearTimeout(timer);
      dispatch.lock();
      state('已暂停','请重新验证登录。');
    }
  };
}

// 每个引用占用独立的学期分区，可复用原生的报名、点名、培训、跨期看板及导入导出。
// 活动 UUID 是唯一关联键，场次编号只用于展示和签到表关联。
function setupDispatch(desk,protectedError) {
  const $=id=>document.getElementById(id), child=id=>desk.document.getElementById(id);
  const {el,code,brief}=CloudView, api=window.Account, book=desk.GC;
  const choice=$('activity-choice'), use=$('activity-use'), refreshButton=$('activity-refresh');
  let catalog=null, epoch=0, locked=false, deferred=false, reconcileTimer, error='', notice='';
  const route=()=>desk.location.hash.slice(1);
  const hasSource=row=>row.term?.cloudId;
  const tools={calendar:'报名',event:'活动页',signin:'签到表',dashboard:'看板',training:'培训',budget:'预算'};
  function activeSource() {
    if (route()!=='budget') return book.get('term');
    const data=book.get('budget');
    return data?.events.find(e=>e.id===data.activeId);
  }
  const terms=()=>[desk.currentTermData(),...book.get('past',[])];
  const lockedTool=()=>desk.unfinished() || child('dialog').open ||
    child('tool')?.contentDocument?.querySelector('dialog[open]');
  function makePage(a) {
    return {cloudId:a.id,sample:false,name:a.name,category:'后台活动 · '+code(a),
      start:a.day+'T'+a.starts+'+08:00',end:a.day+'T'+a.ends+'+08:00',
      location:a.place,capacity:a.capacity,description:a.description,registration:'活动报名 · '+code(a),
      schedule:[{time:a.starts+'–'+a.ends,title:a.name,detail:a.place}],
      notes:[a.description||'请以最新后台活动为准。']};
  }
  function fresh() {
    return Object.fromEntries(Object.keys(desk.currentTermData()).map(key=>[key,null]));
  }
  function project(row,a) {
    const was=row.term, key=code(a);
    if (was && (was.slots.length!==1 || was.slots[0].code!==key || !row.calendar?.books[key]))
      throw Error('已在本地调整场次结构，请先另存并核对。');
    if (was && row.signin && (row.link?.code===key||row.signin.cloudId===a.id)) {
      // 只追踪自动生成且未被用户改写的表头。历史表和手改字段保持原值。
      const prior=was.slots[0];
      if (row.signin.title===key+' · '+prior.name) row.signin.title=key+' · '+a.name;
      if (row.signin.date===prior.date) row.signin.date=a.day;
    }
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    const slot={code:key,week:1,name:a.name,date:a.day,time:a.starts,
      minutes:minutes(a.ends)-minutes(a.starts),place:a.place};
    const name='后台 · '+key;
    const seats=row.calendar?.books[key]||{entries:[],draft:''};
    const history=was?.priorChecks||[];
    // 原生校验不允许候补签到。缩额时保留原签到时间及报名标识，仍可在历史中查阅。
    for (const p of seats.entries.slice(a.capacity)) {
      if (p.check) {
        history.push({...p,revision:was.revision});
        p.check=null;
      }
    }
    seats.capacity=a.capacity;
    row.term={name,cloudId:a.id,revision:a.revision,slots:[slot],priorChecks:history};
    row.calendar={format:'gc-calendar/'+name,version:1,selected:key,week:0,query:'',view:'list',books:{[key]:seats}};
    row.event=makePage(a);
  }
  function retire(row) {
    const term=row.term;
    term.deleted=true;
    term.name='已删除 · '+term.slots[0].code;
    row.calendar.format='gc-calendar/'+term.name;
    row.event=null;
  }
  function firstSheet(row,a) {
    if (row.signin) return;
    const key=code(a);
    const seats=row.calendar.books[key].entries.slice(0,a.capacity);
    row.signin={title:key+' · '+a.name,date:a.day,cloudId:a.id,
      people:seats.map(p=>({name:p.name,id:'',state:p.check?'present':'absent'}))};
    row.link=seats.length?{code:key,seats}:null;
  }
  // 预算跨学期。只调整明确引用的活动名称、日期和来源，保留每笔已填收支。
  function budgets(data,requested) {
    if (!data&&!requested) return undefined;
    const budget=data||{version:1,events:[]};
    const prior=budget.events.length;
    budget.events=budget.events.filter(e=>!e.cloudId || e.items.length || catalog.has(e.cloudId));
    let changed=budget.events.length!==prior;
    if (changed && !budget.events.some(e=>e.id===budget.activeId)) budget.activeId=budget.events[0]?.id;
    for (const entry of budget.events) {
      if (!entry.cloudId) continue;
      const a=catalog.get(entry.cloudId);
      if (!a && !entry.deleted) {
        entry.deleted=true;
        entry.name='已删除 · '+entry.name.slice(0,40);
        changed=true;
      } else if (a && (entry.revision!==a.revision||entry.deleted||entry.name!==a.name||entry.date!==a.day)) {
        Object.assign(entry,{name:a.name,date:a.day,deleted:false,revision:a.revision});
        changed=true;
      }
    }
    if (requested) {
      const a=catalog.get(requested);
      let target=budget.events.find(e=>e.cloudId===requested);
      if (!target) {
        target={id:'cloud-'+a.id,cloudId:a.id,revision:a.revision,name:a.name,date:a.day,sample:false,items:[]};
        budget.events.push(target);
      }
      budget.activeId=target.id;
      changed=true;
    }
    if (!changed) return undefined;
    return budget.events.length?budget:null;
  }
  function reconcile(requested='') {
    if (locked||!catalog||error) return;
    const key=route(), rows=terms(), old=rows[0];
    const requestedActivity=catalog.get(requested);
    if (requested && !requestedActivity) return;
    const budget=budgets(book.get('budget'),key==='budget'?requested:'');
    const budgetChanged=budget!==undefined;
    let modified=false, reload=!!requested || (budgetChanged&&key==='budget');
    const pending=rows.filter(row=>{
      const id=hasSource(row);
      if (!id) return false;
      const a=catalog.get(id);
      if (!a) return !row.term.deleted;
      const s=row.term.slots[0];
      return row.term.deleted || row.term.revision!==a.revision || s.name!==a.name ||
        s.date!==a.day || s.time!==a.starts || s.place!==a.place ||
        row.calendar.books[s.code]?.capacity!==a.capacity || row.event?.cloudId!==a.id;
    });
    if ((requested || pending.length || budgetChanged) && lockedTool()) {
      deferred=true;
      display();
      return;
    }
    deferred=false;
    try {
      for (const row of pending) {
        const a=catalog.get(hasSource(row));
        if (row.term.slots.length!==1 || (a && row.term.slots[0].code!==code(a)))
          throw Error('后台场次结构已在本地改变，请先另存并核对。');
        if (!a) {
          retire(row);
          notice='活动已删除，原有报名和签到已保留在「已删除记录」。';
          if (row===old) {
            const pos=rows.findIndex(other=>!other.term?.deleted);
            rows.unshift(pos<0?fresh():rows.splice(pos,1)[0]);
          }
        } else {
          project(row,a);
          notice='已更新后台活动。请核对已发出的签到表及通知。';
        }
        modified=true;
        if (row===old && (!key||['calendar','dashboard','signin','event','training','schedule','cert'].includes(key)))
          reload=true;
      }
      if (requested && key!=='budget') {
        const index=rows.findIndex(row=>hasSource(row)===requested);
        const target=index<0?fresh():rows.splice(index,1)[0];
        project(target,requestedActivity);
        if (key==='signin') firstSheet(target,requestedActivity);
        rows.unshift(target);
        modified=true;
        notice='原工作保留在「学期与场次」中。';
      }
      if (modified || budgetChanged) {
        const [active,...past]=rows;
        book.patch({...(modified?{...active,past}:{}),...(budgetChanged?{budget}:{})});
        if (reload) {
          book.prefill=null;
          desk.navigate(key);
          if (key==='training' && requestedActivity) {
            child('tool').addEventListener('load',()=>{
              const doc=child('tool').contentDocument;
              doc.getElementById('date').value=requestedActivity.day;
              doc.getElementById('topic').value=requestedActivity.name;
            },{once:true});
          }
        }
      }
    } catch (e) {
      notice='未改动原工作簿。'+e.message;
    }
    display();
    guardTool();
  }
  function display() {
    if (locked) return;
    const key=route();
    $('dispatch').hidden=!Object.hasOwn(tools,key);
    if ($('dispatch').hidden) return;
    const active=activeSource(), selected=catalog?.get(choice.value);
    const action=tools[key];
    use.disabled=!selected||!!error||refreshButton.disabled;
    use.textContent=active?.cloudId===selected?.id && selected?'定位'+action:'引用到'+action;
    const archived=terms().filter(row=>row.term?.deleted || row.term?.priorChecks?.length);
    $('activity-history').hidden=!archived.length;
    $('activity-history').textContent=archived.some(row=>row.term.deleted)?'已删除记录':'历史签到';
    const info=$('activity-info');
    choice.title=selected?'后台活动 · '+selected.name:'后台活动';
    info.textContent=selected?[brief(selected),code(selected)+' · 第 '+selected.revision+' 版',selected.description].filter(Boolean).join(' · '):'';
    info.hidden=!selected;
    const status=$('activity-status');
    let source='';
    if (active?.cloudId && active.cloudId!==selected?.id)
      source='当前'+(key==='budget'?'预算':'分区')+' · '+active.name+'。';
    if (active?.priorChecks?.length) source+='缩额前的签到已留档。';
    status.textContent=error || (deferred?'正在编辑，请先提交或取消，再刷新或引用活动。':source+notice);
    status.hidden=!status.textContent;
    status.classList.toggle('sync-bad',!!error);
  }
  function options(preferred) {
    const id=preferred||choice.value;
    choice.replaceChildren();
    for (const a of catalog.values()) {
      const opt=el('option',a.name+' · '+a.day+' · '+code(a));
      opt.value=a.id;
      choice.append(opt);
    }
    if (!catalog.size) {
      const opt=el('option','暂无已发布活动');
      opt.value='';
      choice.append(opt);
    }
    choice.disabled=!catalog.size;
    choice.value=catalog.has(id)?id:(catalog.keys().next().value||'');
  }
  async function refresh() {
    locked=false;
    const ticket=++epoch;
    refreshButton.disabled=true;
    display();
    try {
      const rows=await api.activities();
      if (ticket!==epoch) return;
      if (!Array.isArray(rows)||rows.some(a=>typeof a?.id!=='string'||!a.name||!a.revision)) throw Error();
      const first=!catalog;
      catalog=new Map(rows.map(a=>[a.id,a]));
      error='';
      options(first?activeSource()?.cloudId:null);
      reconcile();
    } catch (e) {
      if (ticket!==epoch || protectedError(e)) return;
      error='活动刷新失败，已保留原记录。'+api.message(e);
    } finally {
      if (ticket===epoch) {
        refreshButton.disabled=false;
        display();
      }
    }
  }
  // 原生报名页和单场页会在路由切换时重建，仅给后台引用锁住来源字段。
  function guardTool() {
    const term=book.get('term'), tool=child('tool');
    if (!tool) return;
    const key=route();
    if (key==='budget') {
      const lockHeader=()=>{
        const edit=tool.contentDocument?.getElementById('editEvent');
        if (edit && tool===child('tool')) edit.hidden=!!activeSource()?.cloudId;
      };
      if (!tool.cloudBudget) {
        tool.cloudBudget=true;
        tool.addEventListener('load',lockHeader,{once:true});
      }
      lockHeader();
      return;
    }
    if (!term?.cloudId) return;
    const protect=()=>{
      const doc=tool.contentDocument;
      if (!doc||tool!==child('tool')) return;
      const hide=id=>{ const node=doc.getElementById(id); if (node) node.hidden=true; };
      if (key==='calendar') {
        const heading=doc.getElementById('termName');
        if (heading) heading.textContent=(term.deleted?'已删除 · ':'')+term.slots[0].name;
        hide('editCap');
        hide('restore');
        if (term.deleted) {
          hide('signup');
          for (const node of doc.querySelectorAll('#roster input,#roster button')) node.disabled=true;
        }
      }
      if (key==='event' && !term.deleted) hide('open');
    };
    if (tool.cloudTerm===term.name) return;
    tool.cloudTerm=term.name;
    for (const b of child('actions').querySelectorAll('button')) {
      if (b.textContent==='编辑活动'&&!term.deleted ||
          term.deleted && ['批量报名','导入表格','送到签到表'].includes(b.textContent)) b.hidden=true;
      if (b.textContent==='学期与场次') {
        b.addEventListener('click',()=>{
          const mode=child('content').querySelector('select[name="mode"]');
          if (!mode) return;
          for (const opt of mode.options) {
            if (['追加场次','修改场次'].includes(opt.value)) opt.disabled=true;
          }
          mode.value=Array.from(mode.options).some(o=>o.value==='切换学期')?'切换学期':'新建学期';
          mode.onchange();
        });
      }
    }
    tool.addEventListener('load',protect,{once:true});
    protect();
  }
  function bookChanged() {
    if (locked) return;
    clearTimeout(reconcileTimer);
    reconcileTimer=setTimeout(()=>{
      if (locked || refreshButton.disabled) return;
      const active=activeSource()?.cloudId;
      if (active && catalog?.has(active)) choice.value=active;
      reconcile();
    },100);
  }
  function routeChanged() {
    if (locked) return;
    notice='';
    const id=activeSource()?.cloudId;
    if (id && catalog?.has(id)) choice.value=id;
    display();
    guardTool();
  }
  desk.addEventListener('hashchange',routeChanged);
  child('dialog').addEventListener('close',()=>{if (deferred) bookChanged();});
  const watch=window.MutationObserver && new MutationObserver(()=>{
    routeChanged();
    if (deferred) bookChanged();
  });
  watch?.observe(child('workspace'),{childList:true});
  choice.onchange=()=>{notice='';display();};
  refreshButton.onclick=()=>{notice='';return refresh();};
  use.onclick=()=>{
    if (!use.disabled && choice.value) reconcile(choice.value);
  };
  $('activity-history').onclick=()=>{
    const list=$('history-list');
    list.replaceChildren();
    for (const {term,calendar} of terms()) {
      if (!term?.deleted&&!term?.priorChecks?.length) continue;
      const slot=term.slots[0], entries=calendar.books[slot.code].entries;
      list.append(el('h3',term.name+' · '+slot.name),el('p',slot.date+' · '+slot.place+' · '+entries.length+' 人报名','fine'));
      for (const p of entries) list.append(el('p',p.name+' · '+(p.check?'已签到 '+CloudView.stamp(p.check):'未签到')));
      for (const p of term.priorChecks||[]) list.append(el('p',p.name+' · 缩额前签到 '+CloudView.stamp(p.check)));
    }
    $('history-box').showModal();
  };
  $('history-close').onclick=()=>$('history-box').close();
  return {refresh,bookChanged,lock(){
    locked=true;epoch++;
    clearTimeout(reconcileTimer);
    $('history-list').replaceChildren();
  }};
}
