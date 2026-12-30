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
  const dispatch=setupDispatch(desk,protectedError);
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
    else state('自动同步已开启','当前工作簿为空，首次更改后自动上传。');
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
      if (upload&&!deferred&&(manual||auto.checked&&(local.pending&&Date.now()>=due))) {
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
    if (ticket===epoch&&!locked&&!corrupt&&received&&!deferred) await dispatch.refresh();
  }
  const ready=refresh();
  addEventListener('online',()=>{if (!locked) refresh();});
  addEventListener('storage',e=>{
    if (e.key===pref && !locked) {auto.checked=e.newValue!=='off';schedule();}
  });
  setInterval(()=>{if (received&&!locked&&!document.hidden&&!corrupt&&!deferred) dispatch.refresh();},15000);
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
    state('已暂停','请重新验证登录。');
  }};
}

// 每个后台活动占用独立的学期分区，可复用原生的报名、点名、培训、跨期看板及导入导出。
// 活动 UUID 是唯一关联键，场次编号只用于展示和签到表关联。
function setupDispatch(desk,protectedError) {
  const $=id=>document.getElementById(id), child=id=>desk.document.getElementById(id);
  const {el,code,brief}=CloudView, api=window.Account, book=desk.GC;
  const choice=$('activity-choice'), use=$('activity-use'), refreshButton=$('activity-refresh');
  let catalog=null, epoch=0, locked=false, deferred=false, reconcileTimer, error='', notice='', queuedChoice='';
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
    use.disabled=!selected||!!error||refreshButton.disabled;
    use.textContent=active?.cloudId===selected?.id && selected?'定位'+action:'切换到'+action;
    const archived=terms().filter(row=>row.term?.deleted || row.term?.priorChecks?.length);
    $('activity-history').hidden=!archived.length;
    $('activity-history').textContent=archived.some(row=>row.term.deleted)?'已删除记录':'历史签到';
    const info=$('activity-info');
    choice.title=selected?'后台活动 · '+selected.name:'后台活动';
    info.textContent=selected?[brief(selected),code(selected)+' · 第 '+selected.revision+' 版',selected.description].filter(Boolean).join(' · '):'';
    info.hidden=!selected;
    const status=$('activity-status');
    let source='';
    if (!active?.cloudId && selected) source='正在使用本地资料。';
    if (active?.cloudId && active.cloudId!==selected?.id)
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
  async function refresh() {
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
  return {refresh,bookChanged,editing:lockedTool,lock(){
    locked=true;epoch++;
    clearTimeout(reconcileTimer);
    $('history-list').replaceChildren();
  }};
}
