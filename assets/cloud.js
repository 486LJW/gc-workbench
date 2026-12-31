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
  const $=id=>document.getElementById(id), book=desk.GC, api=window.Account;
  const {stamp,download,el}=CloudView;
  const auto=$('sync-auto'), send=$('sync-now'), badge=$('sync-badge');
  const key=api.deviceKey(actor.id), pref=key+':auto', versions=key+':versions';
  const empty=book.dump();
  let local={raw:empty,base:null,pending:false,at:0}, stored=null, last=null;
  let locked=false, epoch=0, busy=false, applying=false, known=false, problem='', cacheIssue='';
  let timer, attempts=0, due=0, copies=[], corrupt=false, deferred=false;
  const protectedError=e=>{
    if (!['login','disabled','forbidden'].includes(e.code)) return false;
    verify();
    return true;
  };
  const dispatch=setupDispatch(desk,actor,protectedError);
  const catalogPub=setupCatalogPublish(desk,actor,protectedError);
  const pubToggle=$('wb-publish-toggle');
  if (pubToggle && actor.role==='admin') {
    pubToggle.setAttribute('aria-pressed','false');
    pubToggle.onclick=()=>{
      const next=pubToggle.getAttribute('aria-pressed')!=='true';
      pubToggle.setAttribute('aria-pressed',String(next));
      dispatch.setPublishVisible(next);
      catalogPub.setPublishVisible(next);
    };
  }
  let received=false;
  const version=desk.document.querySelector('.version');
  if (version) version.textContent='账号工作簿';

  function alertUser(message) {
    $('sync-alert').textContent=message;
    $('sync-alert').hidden=!message;
  }
  function state(label,message,bad=false) {
    badge.textContent=label;
    badge.classList.toggle('sync-bad',bad);
    $('sync-state').textContent=[message,cacheIssue].filter(Boolean).join(' ');
    $('sync-state').classList.toggle('sync-bad',bad||!!cacheIssue);
    $('sync-stamp').textContent=last?'最近同步 '+stamp(last.synced_at):known?'尚无云端记录':'尚未核对云端';
    badge.title=$('sync-state').textContent;
    $('sync-download').hidden=!last;
    $('sync-read').disabled=send.disabled=busy||locked||corrupt;
    $('sync-retry').hidden=!bad||busy||locked||corrupt;
    send.textContent=bad?'重试同步':'立即同步';
    auto.disabled=locked||corrupt;
    $('sync-new').disabled=busy||locked||corrupt||!known||deferred;
  }
  function savedCopies() {
    const rows=JSON.parse(localStorage.getItem(versions)||'[]');
    if (!Array.isArray(rows)) throw Error();
    return rows;
  }
  function showCopies() {
    const list=$('version-list');
    list.replaceChildren();
    for (const [index,c] of copies.entries()) {
      const opt=el('option',stamp(c.synced_at)+' · '+c.label);
      opt.value=String(index);
      list.append(opt);
    }
    $('sync-versions').hidden=!copies.length;
  }
  // 冲突副本必须先持久化成功才能替换任一端。失败时原地停止，留给用户另存。
  function preserve(raw,at,label) {
    copies=savedCopies();
    if (!copies.some(c=>c.workbook===raw)) {
      copies.unshift({user_id:actor.id,workbook:raw,synced_at:new Date(at).toISOString(),label});
      localStorage.setItem(versions,JSON.stringify(copies));
    }
    showCopies();
  }
  function persist() {
    if (corrupt) return false;
    try {
      const prior=localStorage.getItem(key);
      if (prior && prior!==stored) {
        const other=JSON.parse(prior);
        // 关页时较旧的标签页不得清除另一个窗口的待传数据。
        if (other.pending && other.raw!==local.raw) {
          if (!local.pending) return false;
          preserve(other.raw,other.at,'其他窗口的待同步版本');
          alertUser('其他窗口有改动，已保留副本。可在云同步中下载核对。');
        }
      }
      const next=JSON.stringify(local);
      localStorage.setItem(key,next);
      stored=next;
      cacheIssue='';
      return true;
    } catch {
      cacheIssue='本机存储不可用或空间不足，关页前请另存工作簿。';
      alertUser(cacheIssue);
      return false;
    }
  }
  function restore(raw,where) {
    desk.inspectBook(raw);
    applying=true;
    try {
      book.restore(raw);
      book.prefill=null;
      book.acknowledge(where);
      desk.navigate(desk.location.hash.slice(1));
    } finally { applying=false; }
  }
  auto.checked=true;
  try {
    auto.checked=localStorage.getItem(pref)!=='off';
    stored=localStorage.getItem(key);
    if (stored) {
      const data=JSON.parse(stored);
      if (typeof data.raw!=='string'||typeof data.pending!=='boolean'||!Number.isFinite(data.at)||
          data.base!==null&&!Number.isFinite(Date.parse(data.base))) throw Error();
      restore(data.raw,data.pending?'本机待同步':'已恢复本机记录');
      local=data;
    }
    copies=savedCopies();
    showCopies();
  } catch {
    if (stored) {
      corrupt=true;
      alertUser('本机缓存无法校验，已停止写入。可从云同步下载缓存原文并核对备份。');
      $('version-download').hidden=false;
      $('sync-versions').hidden=false;
      $('version-list').hidden=true;
      $('version-download').textContent='下载本机缓存原文';
    } else {
      cacheIssue='本机缓存不可用，请另存重要资料。';
      alertUser(cacheIssue);
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (locked || busy || corrupt) return;
    if (problem) {
      const wait=Math.min(60000,2000*2**Math.min(5,attempts));
      state('同步失败',problem+' 将在 '+wait/1000+' 秒后重试。',true);
      timer=setTimeout(()=>refresh(),wait);
    } else if (deferred) {
      state('待同步','云端有更新，提交或取消当前编辑后自动载入。');
      timer=setTimeout(()=>dispatch.editing()?schedule():run(false),2500);
    } else if (!auto.checked) {
      state(local.pending?'待同步':last?'已同步':'已暂停','自动同步已关闭。可手动同步或重新开启。');
    } else if (local.pending) {
      state('待同步','停改 2 秒后将自动上传。');
      timer=setTimeout(()=>run(true),Math.max(0,due-Date.now()));
    } else if (last) state('已同步','本机与云端内容一致。');
    else if (actor.role==='member' && known && received) {
      state('自动同步已开启','登录后将自动同步工作簿到云端。');
      timer=setTimeout(()=>run(true),400);
    } else state('自动同步已开启','当前工作簿为空，首次更改后自动上传。');
  }
  book.onCommit=()=>{
    if (applying||locked||corrupt) return;
    const raw=book.dump();
    if (raw===local.raw) {
      if (!cacheIssue) book.acknowledge(local.pending?'已保存到本机':'内容未变');
      return;
    }
    local={raw,base:local.base,at:Date.now(),pending:busy||!last||last.workbook!==raw};
    due=Date.now()+2000;
    if (persist()) book.acknowledge('已保存到本机');
    dispatch.bookChanged();
    schedule();
  };
  function accept(row) {
    if (row && (row.user_id!==actor.id || !Number.isFinite(Date.parse(row.synced_at)) ||
        typeof row.workbook!=='string')) throw Error();
    if (row) {
      try { desk.inspectBook(row.workbook); }
      catch { throw Object.assign(Error(),{code:'invalid-book'}); }
    }
    last=row;
    known=true;
    deferred=false;
    if (!row) {
      if (local.base) {
        local.base=null;
        local.pending=true;
        persist();
      }
      return;
    }
    if (local.raw===row.workbook) {
      if (local.pending||local.base!==row.synced_at) {
        local.pending=false;
        local.base=row.synced_at;
        persist();
        book.acknowledge('已同步');
      }
      return;
    }
    if (local.pending && local.base===row.synced_at) return;
    if (!auto.checked && local.pending) return;
    if (dispatch.editing()) {deferred=true;return;}
    const remoteTime=Date.parse(row.synced_at);
    if ((local.pending && local.at>remoteTime) ||
        (local.base && Date.parse(local.base)>remoteTime)) {
      local.pending=true;
      preserve(row.workbook,remoteTime,'云端冲突版本');
      alertUser('两端均有改动，保留较新的本机记录。云端原件可在云同步中下载。');
      local.base=row.synced_at;
      persist();
      return;
    }
    if (local.pending) {
      preserve(local.raw,local.at,'本机冲突版本');
      alertUser('已载入较新的云端记录。本机原件可在云同步中下载，按分区恢复。');
    } else if (local.base) {
      desk.notice('云端版本已更新，已载入较新记录。');
    } else desk.notice('已恢复本账号的云端工作簿。');
    restore(row.workbook,'已从云端恢复');
    local={raw:book.dump(),base:row.synced_at,at:remoteTime,pending:false};
    persist();
  }
  // 读取与上传串行。请求期间的新写入会立即落盘，旧请求只能确认发出的那一版。
  async function run(upload=false,manual=false) {
    if (busy||locked||(corrupt&&known)) return;
    clearTimeout(timer);
    const ticket=epoch;
    const alive=()=>ticket===epoch&&!locked;
    busy=true;
    state('同步中',upload?'正在上传工作簿…':'正在核对云端记录…');
    try {
      if (!upload||!known||deferred||manual) {
        const row=await api.myWorkbook();
        if (!alive()) return;
        if (corrupt) {
          if (row) {
            if (row.user_id!==actor.id) throw Error();
            restore(row.workbook,'已从云端恢复');
            last=row;
          }
          known=true;
          return;
        }
        accept(row);
        received=true;
      }
      if (upload&&!deferred&&(manual||auto.checked&&(local.pending&&Date.now()>=due || (actor.role==='member'&&!last)))) {
        const raw=local.raw;
        if (!auto.checked && last && last.workbook!==raw && last.synced_at!==local.base) {
          preserve(last.workbook,last.synced_at,'手动同步前的云端版本');
          alertUser('云端有其他更改，已在本机保留原件，可在云同步中下载。');
        }
        desk.inspectBook(raw);
        const ack=await api.syncWorkbook(raw,last?.synced_at??null);
        if (!alive()) return;
        if (!Number.isFinite(Date.parse(ack?.synced_at))) throw Error();
        last={user_id:actor.id,workbook:raw,synced_at:ack.synced_at};
        local.base=ack.synced_at;
        local.pending=local.raw!==raw;
        if (!local.pending) book.acknowledge('已同步');
        persist();
      }
      if (!local.pending) attempts=0;
      problem='';
    } catch (e) {
      if (!alive()||protectedError(e)) return;
      known=false;
      attempts++;
      problem=e.code==='invalid-book'?'云端工作簿校验失败，已保留本机内容并停止覆盖。':
        e.code==='QuotaExceededError'?'版本冲突，空间不足以保存副本。请先另存并释放空间。':
        api.message(e)+' 本机内容已保留。';
      if (e.code==='GC_BOOK_CONFLICT') attempts=0;
    } finally {
      if (alive()) {
        busy=false;
        if (corrupt) state('缓存异常','原文已保留，请先下载并核对，另存当前工作簿后再清理本站缓存。',true);
        else schedule();
      }
    }
  }
  $('sync-owner').textContent=actor.email;
  $('sync-open').disabled=false;
  $('sync-open').onclick=()=>{
    $('sync-box').showModal();
    if (copies.length&&!cacheIssue&&!corrupt) alertUser('');
  };
  $('sync-close').onclick=()=>$('sync-box').close();
  $('sync-box').addEventListener('click',e=>{
    if (e.target!==$('sync-box')||busy) return;
    const r=$('sync-box').getBoundingClientRect();
    if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('sync-box').close();
  });
  $('sync-download').onclick=()=>{if (last&&!locked) download(last);};
  $('version-download').onclick=()=>{
    if (locked) return;
    const row=corrupt?{workbook:stored,user_id:actor.id,synced_at:new Date().toISOString()}:copies[Number($('version-list').value)];
    if (row) download(row);
  };
  $('sync-new').onclick=()=>{
    if (busy||locked||corrupt||!known||deferred) return;
    if (dispatch.editing()) {
      $('sync-state').textContent='请先提交或取消当前编辑，再新建工作簿。';
      $('sync-state').classList.add('sync-bad');
      return;
    }
    if (!window.confirm('新建后将按当前开关同步新工作簿，原件仅在本机保留。确定继续？')) return;
    try {
      if (local.raw!==empty) preserve(local.raw,Date.now(),'新建前的工作簿');
    } catch {
      $('sync-state').textContent='本机空间不足或存储不可用，未能保留旧版。当前工作簿未改变。';
      $('sync-state').classList.add('sync-bad');
      return;
    }
    book.restore(empty);
    book.prefill=null;
    desk.navigate('');
    $('sync-box').close();
    desk.notice('已新建工作簿。已发布活动将自动加入。');
    dispatch.refresh();
  };
  $('sync-read').onclick=()=>run();
  $('sync-retry').onclick=()=>run(auto.checked);
  send.onclick=()=>run(true,true);
  auto.onchange=()=>{
    try {localStorage.setItem(pref,auto.checked?'on':'off');}
    catch {alertUser('浏览器未允许保存同步偏好，本次开关仅在当前页生效。');}
    if (auto.checked) run();
    else {problem='';schedule();}
  };
  async function refresh() {
    locked=false;
    const ticket=epoch;
    await run();
    // 首次获取工作簿失败时，禁止把仅有活动的空本当作较新的用户修改。
    if (ticket===epoch&&!locked&&!corrupt&&received&&!deferred) {
      await dispatch.refresh();
      await catalogPub.refresh();
    }
  }
  const ready=refresh();
  addEventListener('online',()=>{if (!locked) refresh();});
  addEventListener('storage',e=>{
    if (e.key===pref && !locked) {auto.checked=e.newValue!=='off';schedule();}
    if (api.mode==='demo' && !locked && e.key?.endsWith(':activities')) dispatch.refresh();
    if (api.mode==='demo' && !locked && e.key?.endsWith(':catalog')) catalogPub.refresh();
  });
  setInterval(()=>{if (received&&!locked&&!document.hidden&&!corrupt&&!deferred) {dispatch.refresh();catalogPub.refresh();}},15000);
  return {ready,refresh,canMerge:()=>received&&known&&!locked&&!busy&&!corrupt&&!deferred&&!dispatch.editing(),
    offline(){
    if (locked||busy) return;
    problem='网络中断，请检查网络连接。';
    known=false;
    schedule();
  },lock() {
    locked=true;epoch++;busy=known=false;
    clearTimeout(timer);
    dispatch.lock();
    catalogPub.lock();
    state('已暂停','请重新验证登录。');
  }};
}

// 每个后台活动占用独立的学期分区，可复用原生的报名、点名、培训、跨期看板及导入导出。
// 活动 UUID 是唯一关联键，场次编号只用于展示和签到表关联。
function setupDispatch(desk,actor,protectedError) {
  const $=id=>document.getElementById(id), child=id=>desk.document.getElementById(id);
  const {el,code,brief}=CloudView, api=window.Account, book=desk.GC;
  const isAdmin=actor.role==='admin';
  const choice=$('activity-choice'), use=$('activity-use'), refreshButton=$('activity-refresh');
  const wbNew=$('wb-activity-new'), wbEdit=$('wb-activity-edit'), wbDelete=$('wb-activity-delete');
  let catalog=null, epoch=0, locked=false, deferred=false, reconcileTimer, error='', notice='', queuedChoice='', editingEvent=null, publishVisible=false;
  const route=()=>desk.location.hash.slice(1);
  const hasSource=row=>row.term?.cloudId;
  const tools={calendar:'报名',event:'活动页',signin:'签到表',dashboard:'看板',training:'培训',budget:'预算',...(isAdmin?{schedule:'排班'}:{})};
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
    const name=was && !was.deleted?was.name:'后台 · '+key;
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
    const key=code(a);
    const seats=row.calendar.books[key].entries.slice(0,a.capacity);
    row.signin={title:key+' · '+a.name,date:a.day,cloudId:a.id,
      people:seats.map(p=>({name:p.name,id:'',state:p.check?'present':'absent'}))};
    row.link=seats.length?{code:key,seats}:null;
  }
  // 名单与点名结果按活动分区存放。首次进入签到工具时自动带入已报名的正式席位。
  function needsSheet(row,a) {
    if (!a || row.term?.deleted) return false;
    if (!row.signin) return true;
    return !row.signin.people.length && row.signin.cloudId===a.id &&
      row.signin.title===code(a)+' · '+a.name && row.signin.date===a.day &&
      !!row.calendar.books[code(a)]?.entries.length;
  }
  function budgets(data,selected) {
    const budget=data||{version:1,events:[]};
    let changed=false;
    const byId=new Map();
    budget.events=budget.events.filter(e=>{
      if (!e.cloudId) return true;
      const a=catalog.get(e.cloudId);
      if (!a && !e.items.length) {changed=true;return false;}
      if (!a && !e.deleted) {
        e.deleted=true;
        e.name='已删除 · '+e.name.slice(0,40);
        changed=true;
      } else if (a && (e.revision!==a.revision||e.deleted||e.name!==a.name||e.date!==a.day)) {
        Object.assign(e,{name:a.name,date:a.day,deleted:false,revision:a.revision});
        changed=true;
      }
      byId.set(e.cloudId,e);
      return true;
    });
    const used=new Set(budget.events.map(e=>e.id));
    for (const a of catalog.values()) {
      if (byId.has(a.id)) continue;
      let id='cloud-'+a.id;
      while (used.has(id)) id+='_';
      const entry={id,cloudId:a.id,revision:a.revision,name:a.name,date:a.day,sample:false,items:[]};
      budget.events.push(entry);
      byId.set(a.id,entry);
      used.add(id);
      changed=true;
    }
    const active=byId.get(selected)?.id || (used.has(budget.activeId)?budget.activeId:budget.events[0]?.id);
    if (active!==budget.activeId) {budget.activeId=active;changed=true;}
    return changed ? (budget.events.length?budget:null) : undefined;
  }
  function reconcile(requested='') {
    if (locked||!catalog||error) return;
    if (!requested && queuedChoice && catalog.has(queuedChoice)) requested=queuedChoice;
    const key=route(), rows=terms(), old=rows[0];
    const existing=new Map(rows.filter(hasSource).map(row=>[hasSource(row),row]));
    if (requested && !catalog.has(requested)) return;
    const additions=[...catalog.values()].filter(a=>!existing.has(a.id));
    const activeId=requested||additions[0]?.id;
    const budget=budgets(book.get('budget'),activeId);
    const pending=rows.filter(row=>{
      const id=hasSource(row);
      if (!id) return false;
      const a=catalog.get(id);
      if (!a) return !row.term.deleted;
      const s=row.term.slots[0];
      return row.term.deleted || row.term.revision!==a.revision || s.name!==a.name ||
        s.date!==a.day || s.time!==a.starts || s.place!==a.place ||
        row.calendar.books[s.code]?.capacity!==a.capacity || row.event?.cloudId!==a.id ||
        row.event?.description!==a.description;
    });
    const fill=key==='signin' && needsSheet(old,catalog.get(hasSource(old)));
    if ((requested || pending.length || additions.length || budget!==undefined || fill) && lockedTool()) {
      deferred=true;
      queuedChoice=requested;
      display();
      return;
    }
    deferred=false;
    queuedChoice='';
    try {
      let modified=!!(pending.length||additions.length), reload=!!requested;
      for (const row of pending) {
        const a=catalog.get(hasSource(row));
        if (row.term.slots.length!==1 || (a && row.term.slots[0].code!==code(a)))
          throw Error('后台场次结构已在本地改变，请先另存并核对。');
        if (!a) {
          retire(row);
          notice='活动已删除，报名和签到可在「已删除记录」查看。';
        } else {
          project(row,a);
          notice='活动信息已更新，已登记的名单和收支保留。';
        }
      }
      for (const a of additions) {
        const row=fresh();
        project(row,a);
        existing.set(a.id,row);
        rows.push(row);
      }
      if (additions.length) notice='已接收 '+additions.length+' 场活动。自办活动可从「学期与场次」切换。';
      if (activeId) {
        const target=existing.get(activeId);
        if (target!==old) {
          rows.splice(rows.indexOf(target),1);
          if (Object.values(old).every(value=>value===null)) rows.shift();
          rows.unshift(target);
          modified=true;
        }
      } else if (pending.includes(old)&&old.term.deleted) {
        const next=rows.findIndex(row=>!row.term?.deleted);
        rows.unshift(next<0?fresh():rows.splice(next,1)[0]);
      }
      const [active,...past]=rows;
      const a=catalog.get(hasSource(active));
      if (key==='signin' && needsSheet(active,a)) {
        firstSheet(active,a);
        modified=reload=true;
      }
      const affected=!key||['calendar','dashboard','signin','event','training','schedule','cert'].includes(key);
      if (affected&&(old!==active||pending.includes(old))||budget!==undefined&&key==='budget') reload=true;
      if (modified || budget!==undefined)
        book.patch({...(modified?{...active,past}:{}),...(budget!==undefined?{budget}:{})});
      if (reload) {
        book.prefill=null;
        desk.navigate(key);
      }
      if (activeId) choice.value=activeId;
    } catch (e) {
      notice='活动未能写入，请刷新重试。'+e.message;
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
    use.hidden=key==='schedule';
    use.disabled=!selected||!!error||refreshButton.disabled;
    use.textContent=active?.cloudId===selected?.id && selected?'定位'+action:'切换到'+action;
    if (wbNew) wbNew.hidden=!isAdmin||!publishVisible;
    if (wbEdit) { wbEdit.hidden=!isAdmin||!publishVisible||!selected; wbEdit.disabled=refreshButton.disabled; }
    if (wbDelete) { wbDelete.hidden=!isAdmin||!publishVisible||!selected; wbDelete.disabled=refreshButton.disabled; }
    const archived=terms().filter(row=>row.term?.deleted || row.term?.priorChecks?.length);
    $('activity-history').hidden=!archived.length;
    $('activity-history').textContent=archived.some(row=>row.term.deleted)?'已删除记录':'历史签到';
    const info=$('activity-info');
    choice.title=selected?'后台活动 · '+selected.name:'后台活动';
    info.textContent=selected?[brief(selected),code(selected)+' · 第 '+selected.revision+' 版',selected.description].filter(Boolean).join(' · '):'';
    info.hidden=!selected;
    const status=$('activity-status');
    let source='';
    if (!active?.cloudId && selected && key!=='schedule') source='正在使用本地资料。';
    if (active?.cloudId && active.cloudId!==selected?.id && key!=='schedule')
      source='当前'+(key==='budget'?'预算':'分区')+' · '+active.name+'。';
    if (active?.priorChecks?.length) source+='缩额前的签到已留档。';
    status.textContent=error || (deferred?'活动有变化。完成或取消当前编辑后自动更新。':source+notice);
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
  async function refresh(preferredId='') {
    locked=false;
    const ticket=++epoch;
    refreshButton.disabled=true;
    display();
    try {
      const rows=await api.activities();
      if (ticket!==epoch) return;
      if (!Array.isArray(rows)||rows.some(a=>typeof a?.id!=='string'||!a.name||!a.revision||
          !a.day||!a.starts||!a.ends||!a.place||!Number.isInteger(a.capacity)||typeof a.description!=='string') ||
          new Set(rows.map(a=>a.id)).size!==rows.length) throw Error();
      const first=!catalog;
      catalog=new Map(rows.map(a=>[a.id,a]));
      error='';
      options(preferredId||(first?activeSource()?.cloudId:null));
      reconcile(preferredId);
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
        if (edit && tool===child('tool')) edit.hidden=!book.get('budget')||!!activeSource()?.cloudId;
      };
      if (!tool.cloudBudget) {
        tool.cloudBudget=true;
        tool.addEventListener('load',lockHeader,{once:true});
      }
      lockHeader();
      return;
    }
    if (!tool.listening) {
      tool.listening=true;
      tool.addEventListener('load',()=>{
        const doc=tool.contentDocument;
        doc?.addEventListener('close',()=>{if (deferred) bookChanged();},true);
        doc?.addEventListener('input',()=>{if (deferred) bookChanged();});
      },{once:true});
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
      if (key==='training' && !term.deleted && !tool.cloudDefaults) {
        const topic=doc.getElementById('topic'), date=doc.getElementById('date');
        if (topic && date && !topic.value) {
          topic.value=term.slots[0].name;
          date.value=term.slots[0].date;
          tool.cloudDefaults={topic:topic.value,date:date.value};
        }
      }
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
    if (route()==='signin' && id && catalog?.has(id)) reconcile();
  }
  desk.addEventListener('hashchange',routeChanged);
  child('dialog').addEventListener('close',()=>{if (deferred) bookChanged();});
  const watch=window.MutationObserver && new MutationObserver(()=>{
    routeChanged();
    if (deferred) bookChanged();
  });
  watch?.observe(child('workspace'),{childList:true});
  choice.onchange=()=>{notice='';if (choice.value) reconcile(choice.value);else display();};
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
  $('history-box').addEventListener('click',e=>{
    if (e.target!==$('history-box')) return;
    const r=$('history-box').getBoundingClientRect();
    if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('history-box').close();
  });
  if (isAdmin && wbNew && $('wb-activity-box')) {
    const fields=['name','day','starts','ends','place','capacity','description'];
    const syncKindHint=()=>{
      const hint=$('wb-event-kind-hint');
      if (!hint) return;
      const isTraining=/培训|带练/.test($('wb-event-name').value);
      hint.hidden=!isTraining;
      hint.textContent=isTraining?'提示：名称含「培训」或「带练」，发布后将自动同步到成员端「培训带练」区。':'';
    };
    const showErr=(msg='')=>{
      const box=$('wb-event-error');
      box.textContent=msg;box.hidden=!msg;
    };
    $('wb-event-name').addEventListener('input',syncKindHint);
    function openEditor(row=null) {
      editingEvent=row;
      const todayBeijing=new Date(Date.now()+28800000).toISOString().slice(0,10);
      for (const k of fields) $('wb-event-'+k).value=row?.[k]??(k==='day'?todayBeijing:'');
      syncKindHint();
      $('wb-activity-heading').textContent=row?'编辑活动':'发布活动';
      $('wb-event-source').textContent=row
        ?code(row)+' · 与管理后台「活动管理」共用同一数据源，保存后自动同步成员端。'
        :'直接写入云端活动表（与后台「活动管理」同一数据源），发布后成员端自动可见。';
      $('wb-event-save').textContent=row?'保存修改':'确认发布';
      showErr();
      $('wb-activity-box').showModal();
    }
    wbNew.onclick=()=>openEditor(null);
    wbEdit.onclick=()=>{ const sel=catalog?.get(choice.value); if (sel) openEditor(sel); };
    wbDelete.onclick=async()=>{
      const sel=catalog?.get(choice.value);
      if (!sel || wbDelete.disabled) return;
      if (!window.confirm('删除「'+sel.name+'」？成员端将不再看到该活动，已登记的报名和记录保留。')) return;
      wbDelete.disabled=true;
      try {
        await api.deleteActivity(sel.id,sel.revision);
        if (locked) return;
        notice='已删除「'+sel.name+'」，已登记记录已保留。';
        await refresh();
      } catch(e) {
        if (!locked && !protectedError(e)) { error=api.message(e); display(); }
      } finally { wbDelete.disabled=false; }
    };
    $('wb-event-cancel').onclick=()=>$('wb-activity-box').close();
    $('wb-activity-box').addEventListener('cancel',e=>{if ($('wb-event-save').disabled) e.preventDefault();});
    $('wb-activity-form').onsubmit=async ev=>{
      ev.preventDefault();
      const btn=$('wb-event-save');
      if (btn.disabled || locked) return;
      const changes=Object.fromEntries(fields.map(k=>[k,$('wb-event-'+k).value]));
      if (changes.starts && changes.ends && changes.starts>=changes.ends) {
        $('wb-event-ends').focus();
        return showErr('结束时间须晚于开始时间（北京时间）。');
      }
      btn.disabled=$('wb-event-cancel').disabled=true;
      changes.capacity=Number(changes.capacity);
      showErr();
      try {
        const row=await api.saveActivity({...changes,id:editingEvent?.id,revision:editingEvent?.revision});
        if (locked) return;
        $('wb-activity-box').close();
        notice='已'+(editingEvent?'更新':'发布')+'「'+row.name+'」，成员端将自动同步。';
        await refresh(row.id);
      } catch(e) {
        if (!locked && !protectedError(e)) showErr(api.message(e));
      } finally { btn.disabled=$('wb-event-cancel').disabled=false; }
    };
  }
  return {refresh,bookChanged,editing:lockedTool,setPublishVisible(v){publishVisible=!!v;display();},lock(){
    locked=true;epoch++;
    clearTimeout(reconcileTimer);
    if ($('wb-activity-box')?.open) $('wb-activity-box').close();
    if (wbNew) wbNew.hidden=true;
    if (wbEdit) wbEdit.hidden=true;
    if (wbDelete) wbDelete.hidden=true;
    $('history-list').replaceChildren();
  }};
}

// 管理员在工作台设备/仪器相关工具内直接发布、编辑、启停、删除可预约设备与可借仪器清单。
function setupCatalogPublish(desk,actor,protectedError) {
  const $=id=>document.getElementById(id), api=window.Account, book=desk.GC, {el}=CloudView;
  const bar=$('resource-publish'), box=$('wb-catalog-box');
  if (actor.role!=='admin' || !bar || !box) {
    if (bar) bar.hidden=true;
    return {refresh(){},setPublishVisible(){},lock(){}};
  }
  const kindByTool={equipment:'booking',maintenance:'booking',inventory:'loan',ledger:'loan'};
  const choice=$('wb-catalog-choice'), refreshBtn=$('wb-catalog-refresh'), newBtn=$('wb-catalog-new');
  const editBtn=$('wb-catalog-edit'), toggleBtn=$('wb-catalog-toggle'), delBtn=$('wb-catalog-delete');
  const info=$('wb-catalog-info'), status=$('wb-catalog-status'), label=$('wb-catalog-label');
  let items=[], locked=false, epoch=0, error='', notice='', editing=null, currentKind='', publishVisible=false;
  const route=()=>desk.location.hash.slice(1);
  const kindItems=kind=>items.filter(c=>c.kind===kind);
  const selectedItem=()=>kindItems(currentKind).find(c=>c.id===choice.value)||null;
  const showErr=(msg='')=>{ const e=$('wb-cat-error'); e.textContent=msg; e.hidden=!msg; };

  function fillOptions(kind,preferred='') {
    const list=kindItems(kind), prev=preferred||choice.value;
    choice.replaceChildren();
    for (const c of list) {
      const desc=kind==='booking'
        ?c.asset+' · '+c.name+'（'+c.available_start+'–'+c.available_end+' · 最长'+c.max_hours+'小时 · '+(c.enabled?'已启用':'已停用')+'）'
        :c.asset+' · '+c.name+'（可借 '+c.quantity+' 件 · 最长'+c.max_days+'天 · '+(c.enabled?'已启用':'已停用')+'）';
      const opt=el('option',desc);opt.value=c.id;choice.append(opt);
    }
    if (!list.length) {
      const opt=el('option',kind==='booking'?'暂无已发布设备（点击「发布设备」添加）':'暂无已发布仪器（点击「发布仪器」添加）');
      opt.value='';choice.append(opt);
    }
    choice.disabled=!list.length;
    choice.value=list.some(c=>c.id===prev)?prev:(list[0]?.id||'');
  }

  function display() {
    if (locked) return;
    const kind=kindByTool[route()]||'';
    currentKind=kind;
    bar.hidden=!kind||!publishVisible;
    if (bar.hidden) return;
    const list=kindItems(kind), enabledCount=list.filter(c=>c.enabled).length;
    label.textContent=(kind==='booking'?'可预约设备清单':'可借仪器清单')+'（已启用 '+enabledCount+' / 共 '+list.length+'）';
    newBtn.textContent=kind==='booking'?'发布设备':'发布仪器';
    fillOptions(kind);
    const sel=selectedItem();
    editBtn.hidden=toggleBtn.hidden=delBtn.hidden=!sel;
    editBtn.disabled=toggleBtn.disabled=delBtn.disabled=refreshBtn.disabled;
    if (sel) {
      toggleBtn.textContent=sel.enabled?'停用':'启用';
      info.textContent=kind==='booking'
        ?[sel.asset+' · '+sel.name,
          '可预约时段 '+(sel.available_start==='00:00'&&sel.available_end==='23:59'?'全天（00:00–23:59）':sel.available_start+'–'+sel.available_end)+'（北京）',
          '单次最长 '+sel.max_hours+' 小时',
          '当前有效预约 '+(sel.active_count||0),
          sel.enabled?'已启用（成员端可选）':'已停用（成员端隐藏）',
          sel.rules?'规则：'+sel.rules:''].filter(Boolean).join(' · ')
        :[sel.asset+' · '+sel.name,
          '可借数量 '+sel.quantity+' 件（当前在借 '+(sel.active_count||0)+'）',
          '单次最长 '+sel.max_days+' 天',
          sel.enabled?'已启用（成员端可选）':'已停用（成员端隐藏）',
          sel.rules?'规则：'+sel.rules:''].filter(Boolean).join(' · ');
      info.hidden=false;
    } else {
      info.textContent='';
      info.hidden=true;
    }
    status.textContent=error||notice;
    status.hidden=!status.textContent;
    status.classList.toggle('sync-bad',!!error);
  }

  async function refresh(preferredId='') {
    if (locked) return;
    const ticket=++epoch;
    refreshBtn.disabled=true;
    display();
    try {
      const rows=await api.resourceCatalog();
      if (ticket!==epoch||locked) return;
      if (!Array.isArray(rows)) throw Error();
      items=rows;
      error='';
      if (preferredId && currentKind) fillOptions(currentKind,preferredId);
    } catch(e) {
      if (ticket!==epoch||locked||protectedError(e)) return;
      error='清单刷新失败：'+api.message(e);
    } finally {
      if (ticket===epoch&&!locked) {
        refreshBtn.disabled=false;
        display();
      }
    }
  }

  function populateLocalImport(kind) {
    const wrap=$('wb-cat-import-wrap'), sel=$('wb-cat-import');
    if (!wrap||!sel) return;
    const candidates=[];
    if (kind==='booking') {
      for (const d of book.get('equipment')||[]) {
        if (!d.sample && d.code && d.name) candidates.push({asset:api.normAsset(d.code),name:d.name});
      }
    } else {
      for (const r of book.get('inventory')?.items||[]) {
        if (r.id && r.name) candidates.push({asset:api.normAsset(r.id),name:r.name});
      }
      for (const r of book.get('ledger')?.items||[]) {
        if (r.code && r.name) candidates.push({asset:api.normAsset(r.code),name:r.name,qty:r.total});
      }
    }
    sel.replaceChildren();
    if (!candidates.length) { wrap.hidden=true; return; }
    sel.append(el('option','选择本页登记条目自动填入编号与名称…'));
    sel.firstChild.value='';
    candidates.forEach((c,i)=>{
      const o=el('option',c.asset+' · '+c.name+(c.qty?'（库存 '+c.qty+'）':''));
      o.value=String(i);sel.append(o);
    });
    sel.onchange=()=>{
      const c=candidates[Number(sel.value)];
      if (!c) return;
      $('wb-cat-asset').value=c.asset;
      $('wb-cat-name').value=c.name;
      if (kind==='loan' && c.qty) $('wb-cat-quantity').value=String(Math.min(999,Math.max(1,Number(c.qty)||1)));
    };
    wrap.hidden=false;
  }

  function openEditor(row=null) {
    const kind=row?.kind||currentKind||'booking';
    editing=row;
    const booking=kind==='booking';
    $('wb-catalog-heading').textContent=(row?'编辑':'发布')+(booking?'可预约设备':'可借仪器');
    $('wb-cat-asset-label').firstChild.textContent=booking?'设备编号':'仪器编号';
    $('wb-cat-name-label').firstChild.textContent=booking?'设备名称':'仪器名称';
    $('wb-cat-asset').placeholder=booking?'例如：EQ-01':'例如：INS-01';
    $('wb-cat-name').placeholder=booking?'例如：3D 打印机 A1':'例如：数字示波器';
    $('wb-cat-booking-fields').hidden=!booking;
    $('wb-cat-loan-fields').hidden=booking;
    $('wb-cat-start').required=$('wb-cat-end').required=$('wb-cat-max-hours').required=booking;
    $('wb-cat-quantity').required=$('wb-cat-max-days').required=!booking;
    $('wb-cat-asset').value=row?.asset||'';
    $('wb-cat-name').value=row?.name||'';
    $('wb-cat-start').value=row?.available_start||'00:00';
    $('wb-cat-end').value=row?.available_end||'23:59';
    $('wb-cat-max-hours').value=String(row?.max_hours??8);
    $('wb-cat-quantity').value=String(row?.quantity??1);
    $('wb-cat-max-days').value=String(row?.max_days??7);
    $('wb-cat-rules').value=row?.rules||'';
    $('wb-cat-enabled').checked=row?!!row.enabled:true;
    $('wb-cat-source').textContent=booking
      ?'默认 00:00–23:59（全天可预约），可按需收紧可预约时段与单次最长小时数。发布后成员端「预约设备」仅可从此清单选择。'
      :'设置可借数量与单次最长借用天数。发布后成员端「仪器借还」仅可从此清单选择。';
    $('wb-cat-save').textContent=row?'保存修改':'确认发布';
    if (row) $('wb-cat-import-wrap').hidden=true;
    else populateLocalImport(kind);
    showErr();
    box.showModal();
  }

  $('wb-cat-asset').onblur=()=>{$('wb-cat-asset').value=api.normAsset($('wb-cat-asset').value);};
  choice.onchange=()=>{notice='';display();};
  refreshBtn.onclick=()=>{notice='';refresh();};
  newBtn.onclick=()=>openEditor(null);
  editBtn.onclick=()=>{const sel=selectedItem();if (sel) openEditor(sel);};
  toggleBtn.onclick=async()=>{
    const sel=selectedItem();
    if (!sel||toggleBtn.disabled) return;
    toggleBtn.disabled=true;
    try {
      const next=!sel.enabled;
      const updated=await api.setResourceCatalogEnabled(sel.id,sel.revision,next);
      if (locked) return;
      notice=next
        ?'已启用「'+sel.asset+' · '+sel.name+'」，成员端可重新选择。'
        :'已停用「'+sel.asset+' · '+sel.name+'」，成员端已同步隐藏（已登记记录保留）。';
      await refresh(updated.id);
    } catch(e) {
      if (!locked&&!protectedError(e)) { error=api.message(e); display(); }
    } finally { toggleBtn.disabled=false; }
  };
  delBtn.onclick=async()=>{
    const sel=selectedItem();
    if (!sel||delBtn.disabled) return;
    if (!window.confirm('删除「'+sel.asset+' · '+sel.name+'」？成员端将同步移除，已有的预约/借还记录保留。')) return;
    delBtn.disabled=true;
    try {
      await api.deleteResourceCatalog(sel.id,sel.revision);
      if (locked) return;
      notice='已删除「'+sel.asset+' · '+sel.name+'」，已登记记录已保留。';
      await refresh();
    } catch(e) {
      if (!locked&&!protectedError(e)) { error=api.message(e); display(); }
    } finally { delBtn.disabled=false; }
  };
  $('wb-cat-cancel').onclick=()=>box.close();
  box.addEventListener('cancel',e=>{if ($('wb-cat-save').disabled) e.preventDefault();});
  $('wb-catalog-form').onsubmit=async ev=>{
    ev.preventDefault();
    const btn=$('wb-cat-save');
    if (btn.disabled||locked) return;
    const kind=editing?.kind||currentKind||'booking';
    const asset=api.normAsset($('wb-cat-asset').value);
    const name=$('wb-cat-name').value.trim();
    $('wb-cat-asset').value=asset;
    if (!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(asset)) {
      $('wb-cat-asset').focus();
      return showErr('编号请以字母或数字开头，仅含字母、数字、点、短横线或下划线。');
    }
    if (!name) { $('wb-cat-name').focus(); return showErr('请填写名称。'); }
    const payload={
      id:editing?.id||null,
      revision:editing?.revision||0,
      kind,asset,name,
      available_start:kind==='booking'?$('wb-cat-start').value:'00:00',
      available_end:kind==='booking'?$('wb-cat-end').value:'23:59',
      max_hours:kind==='booking'?Number($('wb-cat-max-hours').value):8,
      max_days:kind==='loan'?Number($('wb-cat-max-days').value):7,
      quantity:kind==='loan'?Number($('wb-cat-quantity').value):1,
      rules:$('wb-cat-rules').value.trim(),
      enabled:$('wb-cat-enabled').checked
    };
    if (kind==='booking' && payload.available_start>=payload.available_end) {
      $('wb-cat-end').focus();
      return showErr('可预约结束时间须晚于开始时间（北京时间）。');
    }
    btn.disabled=$('wb-cat-cancel').disabled=true;
    showErr();
    try {
      const saved=await api.saveResourceCatalog(payload);
      if (locked) return;
      box.close();
      notice='已'+(editing?'更新':'发布')+'「'+saved.asset+' · '+saved.name+'」，成员端将自动同步。';
      await refresh(saved.id);
    } catch(e) {
      if (!locked&&!protectedError(e)) showErr(api.message(e));
    } finally { btn.disabled=$('wb-cat-cancel').disabled=false; }
  };

  desk.addEventListener('hashchange',()=>{notice='';display();});
  const watch=window.MutationObserver && new MutationObserver(()=>display());
  watch?.observe(desk.document.getElementById('workspace'),{childList:true});
  display();
  return {refresh,setPublishVisible(v){publishVisible=!!v;display();},lock(){
    locked=true;epoch++;
    bar.hidden=true;
    if (box.open) box.close();
  }};
}
