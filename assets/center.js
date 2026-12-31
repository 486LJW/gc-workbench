'use strict';
// 共用的交互只在外层页面安装。所有来自用户的文字经 textContent 写入。
(() => {
  const api=window.Account;
  const $=id=>document.getElementById(id);
  const statuses={active:'进行中',ended:'已结束',withdrawn:'已撤回'};
  const scopeName=t=>t.scope==='all'?'全部成员':'指定成员';
  const query=id=>$(id).value.trim().toLowerCase();
  const dateFormat=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const date=iso=>dateFormat.format(new Date(iso));
  const num=n=>n.toLocaleString('zh-CN');
  function make(tag,text='',css='') {
    const el=document.createElement(tag);
    el.className=css;
    el.textContent=text;
    return el;
  }
  function button(label,handler,css='text-action') {
    const b=make('button',label,css);
    b.type='button';
    b.onclick=handler;
    return b;
  }
  function notice(id,text='',bad=false) {
    const area=$(id);
    area.classList.toggle('bad',bad);
    area.hidden=!text;
    area.textContent=text;
  }
  function blocked(error,verify) {
    if (!['forbidden','login','disabled'].includes(error.code)) return false;
    for (const d of document.querySelectorAll('dialog')) if (d.open) d.close();
    $('protected').hidden=true;
    verify();
    return true;
  }
  function busy(id,value) {
    const dialog=$(id);
    dialog.setAttribute('aria-busy',String(value));
    dialog.oncancel=value?e=>e.preventDefault():null;
    for (const el of dialog.querySelectorAll('button,input,textarea,select')) el.disabled=value;
  }
  function closeButtons() {
    for (const b of document.querySelectorAll('[data-close]')) b.onclick=()=>$(b.dataset.close).close();
  }
  // 分页只截取可见行。统计和筛选总是使用完整返回值。
  function pager(prefix,render,limit=10) {
    let page=0;
    return (rows,reset=false)=>{
      const pages=Math.ceil(rows.length/limit);
      page=reset?0:Math.max(0,Math.min(page,pages-1));
      const controls=$(prefix+'-pages');
      controls.hidden=pages<=1;
      controls.replaceChildren();
      if (pages<=1) return render(rows);
      const prev=button('上一页',()=>change(-1)), next=button('下一页',()=>change(1));
      const label=make('span');
      label.setAttribute('aria-live','polite');
      controls.append(prev,label,next);
      function change(n) {
        page+=n;
        render(rows.slice(page*limit,(page+1)*limit));
        label.textContent=(page+1)+' / '+pages;
        prev.disabled=page===0;
        next.disabled=page===pages-1;
        if (n) $(prefix+'-list').scrollIntoView({block:'nearest'});
      }
      change(0);
    };
  }
  function meter(done,total) {
    const box=make('div','','completion');
    const percent=total?100*done/total:0;
    const ratio=!total?'—':percent>0 && percent<0.1?'<0.1%':
      percent>99.9 && percent<100?'>99.9%':percent.toFixed(1).replace(/\.0$/,'')+'%';
    const caption=make('div');
    caption.append(make('span',done+' / '+total+' 人已提交'),make('b',ratio));
    const bar=make('progress');
    bar.max=total||1;
    bar.value=done;
    bar.setAttribute('aria-label','完成率 '+ratio);
    box.append(caption,bar);
    return box;
  }
  const empty=text=>make('p',text,'center-empty');
  const badge=(label,kind)=>make('span',label,'task-state '+kind);

  window.setupTaskCenter=function(verify) {
    closeButtons();
    let taskRows=[], stats, detail, progressId, toWithdraw, audience=[], requestId;
    let listVersion=0, progressVersion=0, formVersion=0;
    let filter='all';
    const selected=new Set();
    function taskRow(t,report=false) {
      const line=make('article','','task-row');
      const name=make('div','','task-name');
      const heading=make('div','','task-caption');
      heading.append(badge(statuses[t.status],t.status),make(report?'h4':'h3',t.title));
      name.append(heading,make('p',scopeName(t)+' · '+date(t.due_at)+' 截止','fine'));
      const actions=make('div','','row-actions');
      const view=button('查看进度',()=>showProgress(t.id));
      view.setAttribute('aria-label','查看进度，'+t.title);
      actions.append(view);
      if (!report && t.status==='active') {
        const undo=button('撤回',()=>{
          toWithdraw=t;
          $('withdraw-title').textContent=t.title;
          notice('withdraw-error');
          $('withdraw-box').showModal();
        },'text-action danger');
        undo.setAttribute('aria-label','撤回，'+t.title);
        actions.append(undo);
      }
      line.append(name,meter(t.done,t.total),actions);
      return line;
    }
    const taskPage=pager('task',items=>{
      $('task-list').replaceChildren(...items.map(t=>taskRow(t)));
      if (!items.length) {
        $('task-list').append(empty(taskRows.length?'没有符合条件的任务。':'还没有任务。点击「发布任务」安排第一项工作。'));
        if (taskRows.length) {
          const wrap=make('div','','empty-actions');
          wrap.append(button('清空筛选',()=>{$('task-query').value='';chooseFilter('all');}));
          $('task-list').append(wrap);
        }
      }
    });
    function drawTasks(reset=false) {
      const q=query('task-query');
      const hits=taskRows.filter(t=>(filter==='all'||t.status===filter) && t.title.toLowerCase().includes(q));
      $('task-count').textContent='共 '+taskRows.length+' 项 · 进行中 '+taskRows.filter(t=>t.status==='active').length+
        ' 项'+(q||filter!=='all'?' · 找到 '+hits.length+' 项':'');
      taskPage(hits,reset);
    }
    function chooseFilter(status) {
      filter=status;
      for (const b of document.querySelectorAll('[data-status]')) b.setAttribute('aria-pressed',String(b.dataset.status===filter));
      drawTasks(true);
    }
    for (const b of document.querySelectorAll('[data-status]')) b.onclick=()=>chooseFilter(b.dataset.status);
    $('task-query').oninput=()=>drawTasks(true);

    const progressPage=pager('progress',items=>{
      const list=$('progress-list');
      list.replaceChildren();
      if (!items.length) list.append(empty('没有符合条件的成员。'));
      for (const u of items) {
        const line=make('article','','response-row');
        const header=make('div','','response-caption');
        header.append(make('b',u.email+(u.enabled?'':'（已停用）')),
          badge(u.submitted_at?'已提交':'未提交',u.submitted_at?'finished':'waiting'));
        line.append(header);
        if (u.submitted_at) line.append(make('p',date(u.submitted_at)+' 提交','fine'),
          make('p',u.note||'已标记完成，未填写说明。','prose'));
        list.append(line);
      }
    });
    function drawProgress(reset=false) {
      if (!detail) return;
      const q=query('progress-query'), state=$('progress-filter').value;
      progressPage(detail.people.filter(u=>u.email.toLowerCase().includes(q) &&
        (state==='all'||!!u.submitted_at===(state==='done'))),reset);
    }
    async function showProgress(id,reset=true) {
      const version=++progressVersion;
      progressId=id;
      const box=$('progress-box');
      if (reset) {
        $('progress-query').value='';
        $('progress-filter').value='all';
        $('progress-content').hidden=true;
        notice('progress-notice','正在读取提交记录…');
        if (!box.open) box.showModal();
      }
      $('progress-refresh').disabled=true;
      try {
        const t=await api.taskProgress(id);
        if (version!==progressVersion || !box.open) return;
        detail=t;
        const total=t.people.length, done=t.people.filter(u=>u.submitted_at).length;
        $('progress-title').textContent=t.title;
        $('progress-meta').textContent=[statuses[t.status],scopeName(t),date(t.created_at)+' 发布',date(t.due_at)+' 截止',
          t.withdrawn_at?date(t.withdrawn_at)+' 撤回':''].filter(Boolean).join(' · ');
        $('progress-description').textContent=t.description;
        $('progress-meter').replaceChildren(meter(done,total));
        $('progress-filter').options[0].textContent='全部成员（'+total+'）';
        $('progress-filter').options[1].textContent='已提交（'+done+'）';
        $('progress-filter').options[2].textContent='未提交（'+(total-done)+'）';
        $('progress-content').hidden=false;
        notice('progress-notice');
        drawProgress(reset);
      } catch(e) {
        if (version!==progressVersion || blocked(e,verify)) return;
        $('progress-content').hidden=true;
        notice('progress-notice',api.message(e),true);
      } finally { if (version===progressVersion) $('progress-refresh').disabled=false; }
    }
    $('progress-refresh').onclick=()=>showProgress(progressId,false);
    $('progress-query').oninput=$('progress-filter').onchange=()=>drawProgress(true);
    $('progress-box').addEventListener('click',e=>{
      if (e.target!==$('progress-box')) return;
      const r=$('progress-box').getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('progress-box').close();
    });

    function audienceCount() {
      const specified=$('task-scope').value==='selected';
      const count=specified?selected.size:audience.length;
      $('audience-count').textContent=!audience.length?'暂无已启用的普通成员，需先注册或启用成员。':
        specified?'已选 '+count+' / '+audience.length+' 人。':'面向发布时全部已启用的普通成员，目前 '+count+' 人。';
      $('publish-confirm').disabled=!count;
      if ($('target-clear-all')) $('target-clear-all').disabled=!selected.size;
    }
    function matchingAudience() {
      const q=query('target-query');
      return audience.filter(row=>row.email.toLowerCase().includes(q));
    }
    function drawAudience() {
      const list=$('target-list');
      list.replaceChildren();
      const specified=$('task-scope').value==='selected';
      $('target-picker').hidden=!specified;
      if (specified) {
        const matches=matchingAudience();
        for (const row of matches) {
          const label=make('label'), input=make('input');
          input.type='checkbox';
          input.value=row.id;
          input.checked=selected.has(row.id);
          input.onchange=()=>{
            if (input.checked) selected.add(row.id);
            else selected.delete(row.id);
            audienceCount();
          };
          label.append(input,make('span',row.email));
          list.append(label);
        }
        if ($('target-select-all')) $('target-select-all').disabled=!matches.length;
        if (!list.children.length) list.append(empty('没有符合条件的可选成员。'));
      }
      audienceCount();
    }
    $('task-scope').onchange=drawAudience;
    $('target-query').oninput=drawAudience;
    if ($('target-select-all')) $('target-select-all').onclick=()=>{
      for (const row of matchingAudience()) selected.add(row.id);
      drawAudience();
    };
    if ($('target-clear-all')) $('target-clear-all').onclick=()=>{
      selected.clear();
      drawAudience();
    };
    const syncDescCount=()=>{
      const c=$('task-description-count');
      if (!c) return;
      const len=$('task-description').value.length;
      c.textContent=len+' / 2000';
      c.classList.toggle('near',len>=1700&&len<2000);
      c.classList.toggle('full',len>=2000);
    };
    $('task-description').addEventListener('input',syncDescCount);
    $('create-task').onclick=async()=>{
      const version=++formVersion;
      const box=$('publish-box');
      $('publish-form').reset();
      syncDescCount();
      $('task-scope').value='all';
      $('target-picker').hidden=true;
      $('target-list').replaceChildren();
      selected.clear();
      audience=[];
      if (!globalThis.crypto?.randomUUID) {
        return notice('task-notice','请从 HTTPS 或本机 localhost 站点发布任务。',true);
      }
      requestId=crypto.randomUUID();
      notice('publish-error');
      $('audience-count').textContent='正在读取可选成员…';
      $('publish-confirm').disabled=true;
      $('task-scope').disabled=true;
      box.showModal();
      $('task-title').focus();
      try {
        const rows=await api.list();
        if (version!==formVersion || !box.open) return;
        audience=rows.filter(u=>u.enabled&&u.role==='member');
        $('task-scope').disabled=false;
        drawAudience();
      } catch(e) {
        if (version!==formVersion || blocked(e,verify)) return;
        $('audience-count').textContent='成员名单载入失败，关闭后可重试。';
        notice('publish-error',api.message(e),true);
      }
    };
    $('publish-form').onsubmit=async e=>{
      e.preventDefault();
      if ($('publish-confirm').disabled) return;
      const title=$('task-title').value.trim(), description=$('task-description').value.trim();
      const due=new Date($('task-deadline').value);
      const scope=$('task-scope').value;
      if (!title || !description) {
        $(title?'task-description':'task-title').focus();
        return notice('publish-error','请填写任务标题和说明，不能只含空格。',true);
      }
      if (!(due.getTime()>Date.now())) {
        $('task-deadline').focus();
        return notice('publish-error','请选择未来的截止时间。',true);
      }
      busy('publish-box',true);
      $('publish-confirm').textContent='发布中…';
      notice('publish-error');
      try {
        await api.publishTask({id:requestId,title,description,due_at:due.toISOString(),scope,
          users:scope==='selected'?[...selected]:[]});
        $('publish-box').close();
        $('task-query').value='';
        chooseFilter('all');
        await refresh('已发布「'+title+'」。');
      } catch(error) {
        if (!blocked(error,verify)) notice('publish-error',api.message(error),true);
      } finally {
        busy('publish-box',false);
        $('publish-confirm').textContent='确认发布';
        audienceCount();
      }
    };
    $('withdraw-confirm').onclick=async()=>{
      if ($('withdraw-confirm').disabled || !toWithdraw) return;
      busy('withdraw-box',true);
      try {
        await api.withdrawTask(toWithdraw.id);
        $('withdraw-box').close();
        await refresh('已撤回「'+toWithdraw.title+'」，提交记录已保留。');
      } catch(e) {
        if (!blocked(e,verify)) notice('withdraw-error',api.message(e),true);
      } finally { busy('withdraw-box',false); }
    };

    const peoplePage=pager('people',items=>{
      const list=$('people-list');
      list.replaceChildren();
      $('people-empty').hidden=!!items.length;
      for (const u of items) {
        const row=make('tr');
        const cell=(label,value='',css='')=>{
          const td=make('td',value,css);
          td.dataset.label=label;
          row.append(td);
          return td;
        };
        const who=cell('账号','','who');
        who.append(make('b',u.email),make('small',(u.role==='admin'?'管理员':'普通成员')+(u.enabled?' · 已启用':' · 已停用')));
        cell('最近打开',u.last_opened?date(u.last_opened):'尚未打开');
        cell('打开次数',num(u.opens));
        for (const [key,label] of Object.entries({registrations:'报名',attendance:'到场',trainings:'培训',equipment:'设备'}))
          cell(label,u.summary?num(u.summary[key]):'—');
        const done=cell('完成 / 分配',u.assigned?u.done+' / '+u.assigned:'—');
        if (u.pending) done.append(make('small',u.pending+' 项待办','pending'));
        list.append(row);
      }
    });
    function drawPeople(reset=false) {
      if (!stats) return;
      const q=query('people-query'), f=$('people-filter').value;
      const users=stats.users.filter(u=>u.email.toLowerCase().includes(q) && ({
        all:true,enabled:u.enabled,disabled:!u.enabled,shared:!!u.summary,unshared:!u.summary,
        pending:u.pending>0,never:!u.last_opened
      })[f]);
      $('people-count').textContent=users.length+' / '+stats.users.length;
      peoplePage(users,reset);
    }
    const ratesPage=pager('rates',items=>{
      const list=$('rates-list');
      list.replaceChildren(...items.map(t=>taskRow(t,true)));
      if (!items.length) list.append(empty(stats.tasks.length?'没有符合条件的任务。':'发布任务后可在这里查看完成率。'));
    });
    function drawRates(reset=false) {
      if (stats) ratesPage(stats.tasks.filter(t=>t.title.toLowerCase().includes(query('rates-query'))),reset);
    }
    $('people-query').oninput=$('people-filter').onchange=()=>drawPeople(true);
    $('rates-query').oninput=()=>drawRates(true);
    $('jump-rates').onclick=e=>{
      e.preventDefault();
      $('rates-heading').focus();
      $('rates').scrollIntoView({block:'start'});
    };
    function drawStats(data) {
      stats=data;
      const counts={...data,active:data.tasks.filter(t=>t.status==='active').length,
        ended:data.tasks.filter(t=>t.status==='ended').length};
      for (const k of ['registered','enabled','today','week','opens','registrations','attendance',
        'trainings','equipment','published','withdrawn','active','ended']) $('metric-'+k).textContent=num(counts[k]);
      $('stats-stamp').textContent='更新于 '+date(stats.as_of);
      $('shared-count').textContent=num(stats.shared)+' 个账号有真实参与记录，全部由服务端聚合。';
      drawPeople();
      drawRates();
      $('stats-content').hidden=false;
    }
    async function refresh(message='') {
      const isStats=!$('stats').hidden;
      if (!isStats && $('tasks').hidden) return;
      const version=++listVersion, key=isStats?'stats':'task';
      const action=$(key+'-refresh'), info=key+'-notice';
      action.disabled=true;
      $(isStats?'stats':'tasks')?.setAttribute('aria-busy','true');
      if (isStats?$('stats-content').hidden:!$('task-list').children.length) notice(info,'正在读取…');
      try {
        const data=await (isStats?api.adminStats():api.taskList());
        if (version!==listVersion || $('protected').hidden) return;
        if (isStats) drawStats(data);
        else { taskRows=data; drawTasks(); }
        notice(info,message);
        if ($('progress-box').open) await showProgress(progressId,false);
      } catch(e) {
        if (version!==listVersion || blocked(e,verify)) return;
        if (isStats) {
          $('stats-content').hidden=true;
          $('stats-stamp').textContent='';
        } else {
          taskRows=[];
          $('task-list').replaceChildren();
          $('task-pages').replaceChildren();
          $('task-count').textContent='';
        }
        notice(info,message+'读取失败。'+api.message(e),true);
      } finally {
        action.disabled=false;
        $(isStats?'stats':'tasks')?.removeAttribute('aria-busy');
      }
    }
    $('stats-refresh').onclick=$('task-refresh').onclick=()=>refresh();
    return {refresh,focusStatus:status=>{chooseFilter(status||'all');return refresh();},lock(){
      listVersion++; progressVersion++; formVersion++;
      $('publish-form').reset();
      $('progress-content').hidden=true;
      $('stats-content').hidden=true;
    }};
  };

  window.setupMemberTasks=function(verify) {
    closeButtons();
    const box=$('my-box'), entry=$('my-tasks'), submit=$('submit-task');
    let rows=[], current=null, version=0, timer, sending=false;
    const drafts=new Map();
    const listPage=pager('my',items=>{
      const list=$('my-list');
      list.replaceChildren();
      if (!items.length) list.append(empty('暂无进行中的任务。管理员分配新任务后，这里会自动更新。'));
      for (const task of items) {
        const row=button('',()=>openTask(task),'my-row');
        const title=make('span');
        title.append(make('b',task.title),make('small',date(task.due_at)+' 截止','fine'));
        row.append(title,badge(task.submitted_at?'已提交':'待完成',task.submitted_at?'finished':'waiting'));
        list.append(row);
      }
    },8);
    function back() {
      current=null;
      $('my-note').value='';
      for (const id of ['my-title','my-due','my-description','my-time','my-response']) $(id).textContent='';
      $('my-detail').hidden=true;
      $('my-overview').hidden=false;
      notice('my-notice');
    }
    function openTask(task) {
      if (task.submitted_at) drafts.delete(task.id);
      if (current!==task.id) $('my-note').value=drafts.get(task.id)||'';
      current=task.id;
      $('my-overview').hidden=true;
      $('my-detail').hidden=false;
      $('my-title').textContent=task.title;
      $('my-due').textContent=date(task.due_at)+' 截止（本机时间）';
      $('my-description').textContent=task.description;
      $('submission').hidden=!!task.submitted_at;
      $('my-receipt').hidden=!task.submitted_at;
      if (task.submitted_at) {
        $('my-note').value='';
        $('my-time').textContent='已提交 · '+date(task.submitted_at);
        $('my-response').textContent=task.note||'已标记完成，未填写说明。';
      }
      submit.disabled=!!task.submitted_at||sending;
      $('my-note').oninput();
      notice('my-notice');
    }
    function draw(reset) {
      const pending=rows.filter(t=>!t.submitted_at).length;
      $('pending-count').textContent=pending>99?'99+':String(pending);
      $('pending-count').hidden=!pending;
      entry.setAttribute('aria-label','我的任务，'+pending+' 项待完成');
      $('my-summary').textContent=pending+' 项待完成 · '+(rows.length-pending)+' 项已提交 · 仅显示未截止任务';
      listPage(rows,reset);
      if (current && box.open) {
        const task=rows.find(t=>t.id===current);
        if (task) openTask(task);
        else {
          back();
          notice('my-notice','这项任务已撤回或已结束，无法继续提交。',true);
        }
      }
    }
    async function refresh(reset=false) {
      if (sending || $('protected').hidden) return;
      const run=++version;
      clearTimeout(timer);
      $('my-refresh').disabled=true;
      if (reset) {
        back();
        $('my-overview').hidden=true;
        notice('my-notice','正在读取任务…');
      }
      try {
        const data=await api.myTasks();
        if (run!==version || $('protected').hidden) return;
        rows=data;
        entry.title='最近更新 '+date(new Date());
        entry.classList.remove('sync-bad');
        if (!current) {
          $('my-overview').hidden=false;
          notice('my-notice');
        }
        draw(reset);
        const next=rows.reduce((time,t)=>Math.min(time,Date.parse(t.due_at)),Infinity);
        const delay=next-Date.now();
        if (delay>0 && delay<2147483547) timer=setTimeout(()=>refresh(),delay+100);
      } catch(e) {
        if (run!==version || blocked(e,verify)) return;
        $('pending-count').hidden=true;
        entry.setAttribute('aria-label','我的任务，暂时无法读取');
        entry.title='任务读取失败，点击重试';
        entry.classList.add('sync-bad');
        timer=setTimeout(()=>refresh(),15000);
        $('my-overview').hidden=true;
        submit.disabled=true;
        notice('my-notice',api.message(e)+' 请点击刷新。',true);
      } finally { if (run===version) $('my-refresh').disabled=false; }
    }
    entry.hidden=false;
    entry.onclick=()=>{
      box.showModal();
      return refresh(true);
    };
    $('my-note').oninput=()=>{
      if (current && !$('submission').hidden) drafts.set(current,$('my-note').value);
      submit.textContent=$('my-note').value.trim()?'提交完成说明':'标记完成';
      const c=$('my-note-count');
      if (c) {
        const len=$('my-note').value.length;
        c.textContent=len+' / 1000';
        c.classList.toggle('near',len>=850&&len<1000);
        c.classList.toggle('full',len>=1000);
      }
    };
    $('my-back').onclick=()=>{back();refresh();};
    $('my-refresh').onclick=()=>refresh();
    box.addEventListener('click',e=>{
      if (e.target!==box||sending||(!$('submission').hidden&&$('my-note').value.trim())) return;
      const r=box.getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) box.close();
    });
    box.onclose=back;
    $('submission').onsubmit=async e=>{
      e.preventDefault();
      if (sending || submit.disabled || !current || !box.open) return;
      const id=current;
      version++;
      sending=true;
      busy('my-box',true);
      submit.textContent='正在提交…';
      notice('my-notice');
      let update=false;
      try {
        await api.submitTask(id,$('my-note').value);
        update=true;
      } catch(error) {
        if (blocked(error,verify)) return;
        update=['GC_TASK_CLOSED','GC_TASK_DONE'].includes(error.code);
        if (!update) notice('my-notice',api.message(error),true);
      } finally {
        busy('my-box',false);
        sending=false;
        $('my-note').oninput();
        if (update) {
          submit.disabled=true;
          await refresh();
        }
      }
    };
    return {refresh,rows:()=>rows,lock(){
      clearTimeout(timer);
      version++;
      rows=[];
      drafts.clear();
      back();
      $('my-list').replaceChildren();
      $('pending-count').hidden=true;
    }};
  };
})();
