'use strict';
window.Participation=(()=>{
  const api=window.Account, $=id=>document.getElementById(id), {el}=CloudView;
  const training=a=>/培训|带练/.test(a.name);
  const states={joined:'已报名',waiting:'候补中',checked:'已签到',cancelled:'已取消',removed:'活动已撤下',kicked:'已清退'};
  const stamp=iso=>new Date(Date.parse(iso)+28800000).toISOString().slice(0,16).replace('T',' ');
  const now=()=>stamp(new Date().toISOString()).replace(' ','T');
  const addMinutes=(base,mins)=>{
    const ms=Date.parse(base+':00+08:00');
    const origin=Number.isFinite(ms)?ms:Date.now();
    return new Date(origin+28800000+mins*60000).toISOString().slice(0,16);
  };
  const loan=r=>r.kind==='loan';
  function resourceStatus(r) {
    if (r.closed_at) return loan(r)?'已归还':'已取消';
    if (r.ends<=now()) return loan(r)?'逾期未还':'已结束';
    return loan(r)?'借用中':'已预约';
  }
  const period=r=>r.starts.replace('T',' ')+' 至 '+r.ends.replace('T',' ');
  function statusTone(label) {
    if (['joined','已报名','已预约'].includes(label)) return 'joined';
    if (['waiting','候补中','借用中'].includes(label)) return 'waiting';
    if (['checked','已签到','已归还','approved','已通过'].includes(label)) return 'checked';
    if (['overdue','逾期未还','rejected','已驳回','kicked','已清退'].includes(label)) return 'overdue';
    if (['notice','中心公告','培训'].includes(label)) return 'notice';
    return 'muted';
  }
  function chip(label,tone=statusTone(label)) {
    return el('span',label,'member-chip '+tone);
  }
  function button(text,click,cls='text-action') {
    const b=el('button',text,cls);b.type='button';b.onclick=click;return b;
  }
  function card(title,summary,extra='',badge='') {
    const node=el('article','','service-card');
    if (badge) {
      const head=el('div','','service-card-head');
      head.append(el('strong',title),chip(badge));
      node.append(head);
    } else node.append(el('strong',title));
    node.append(el('p',summary));
    if (extra) node.append(el('p',extra,'service-extra'));
    return node;
  }
  function watch(refresh) {
    addEventListener('storage',e=>{
      if (api.mode==='demo'&&/:(participation|activities|applications|tasks|catalog)$/.test(e.key)) refresh();
    });
    addEventListener('online',refresh);
    setInterval(()=>{if (!document.hidden) refresh();},15000);
  }
  function admin(verify) {
    const panel=$('activities'), noticesPanel=$('notices'), list=$('service-records'), pages=$('service-pages'), form=$('post-notice');
    const find=$('service-query'), msg=$('service-status'), noticesMsg=$('notices-status'), posts=$('posted-list');
    const summaryLine=$('service-summary'), bodyInput=$('post-body'), bodyCount=$('post-body-count');
    const filterButtons=Array.from(document.querySelectorAll('[data-service-kind]'));
    const pageSize=20;
    let ticket=0,locked=false,data,people,busy=false,kindFilter='all',page=0,queryTimer=null;
    const updateCount=()=>{
      if (!bodyCount) return;
      const len=bodyInput.value.length;
      bodyCount.textContent=len+' / 1000';
      bodyCount.classList.toggle('near',len>=850&&len<1000);
      bodyCount.classList.toggle('full',len>=1000);
    };
    bodyInput?.addEventListener('input',updateCount);
    const show=(value='',bad=false)=>{
      for (const box of [msg,noticesMsg]) {
        if (!box) continue;
        box.hidden=!value;box.classList.toggle('bad',bad);box.textContent=value;
      }
    };
    function error(e) {
      if (['disabled','forbidden','login'].includes(e.code)) return verify();
      show(api.message(e),true);
    }
    async function adminAction(call,okText) {
      if (busy||locked) return;
      busy=true;show();
      try {
        await call();
        if (locked) return;
        show(okText);
        await refresh();
      } catch(e) {error(e);}
      finally {busy=false;}
    }
    function draw() {
      if (!data) return;
      list.replaceChildren();
      const totals=data.totals||{
        events:data.events.length,
        bookings:data.resources.filter(r=>!loan(r)).length,
        loans:data.resources.filter(loan).length,
        overdue:data.resources.filter(r=>resourceStatus(r)==='逾期未还').length
      };
      if (summaryLine) summaryLine.textContent='报名记录 '+totals.events+' 条 · 设备预约 '+totals.bookings+' 条 · 仪器借用 '+totals.loans+' 条'+(totals.overdue?' · 逾期未还 '+totals.overdue+' 条':'');
      for (const r of data.events) {
        const a=r.activity;
        const userInfo=people.get(r.user_id);
        const owner=(r.email||userInfo?.email||'已移除账号')+(userInfo&&!userInfo.enabled?'（已停用）':'');
        const line=CloudView.code(a)+' · '+CloudView.brief(a)+' · 报名 '+stamp(r.joined_at)+
          (r.checked_at?' · 签到 '+stamp(r.checked_at):r.removed_at?' · 清退 '+stamp(r.removed_at)+(r.remove_reason?'（'+r.remove_reason+'）':''):r.cancelled_at?' · 取消 '+stamp(r.cancelled_at):'');
        const node=card(a.name,owner,line,states[r.status]||r.status);
        if (['joined','waiting','checked'].includes(r.status)) {
          const kick=button('清退报名',()=>{
            if (confirm('确定将 '+owner+' 移出「'+a.name+'」并释放名额？'))
              adminAction(()=>api.adminRemoveEnrollment(r.activity_id,r.user_id,'管理员清退'),'已清退报名并释放名额。');
          },'text-action danger');
          kick.dataset.adminRemoveEnrollment=r.activity_id+':'+r.user_id;
          node.append(kick);
        }
        list.append(node);
      }
      for (const r of data.resources) {
        const userInfo=people.get(r.user_id);
        const owner=(r.email||userInfo?.email||'已移除账号')+(userInfo&&!userInfo.enabled?'（已停用）':'');
        const status=resourceStatus(r);
        const line=period(r)+(r.closed_at?' · '+status+' '+stamp(r.closed_at)+(r.close_reason?'（'+r.close_reason+'）':''):'');
        const node=card((loan(r)?'借用':'预约')+' · '+r.name+' / '+r.asset,owner,line,status);
        if (!r.closed_at) {
          const release=button('强制释放',()=>{
            if (confirm('确定强制释放 '+owner+' 占用的 '+r.asset+' · '+r.name+'？'))
              adminAction(()=>api.adminCloseResource(r.id,'管理员解锁释放'),'已强制释放该设备占用。');
          },'text-action danger');
          release.dataset.adminCloseResource=r.id;
          node.append(release);
        }
        list.append(node);
      }
      if (!list.children.length) {
        const filtered=!!(find.value.trim()||kindFilter!=='all');
        list.append(el('p',filtered?'没有匹配的记录。':'尚无成员报名或设备记录。','center-empty'));
        if (filtered) {
          const resetWrap=el('div','','empty-actions');
          resetWrap.append(button('清空筛选',()=>{
            find.value='';kindFilter='all';page=0;
            for (const other of filterButtons) other.setAttribute('aria-pressed',String(other.dataset.serviceKind==='all'));
            refresh(true);
          }));
          list.append(resetWrap);
        }
      }
      if (pages) {
        pages.replaceChildren();
        const maxFiltered=Math.max(totals.filtered_events??data.events.length,totals.filtered_resources??data.resources.length);
        const totalPages=Math.max(1,Math.ceil(maxFiltered/pageSize));
        pages.hidden=totalPages<=1&&page===0;
        if (!pages.hidden) {
          const prev=button('上一页',()=>{if (page>0) {page--;refresh();}});
          const next=button('下一页',()=>{if (data.has_more) {page++;refresh();}});
          prev.disabled=page===0;
          next.disabled=!data.has_more;
          pages.append(prev,el('span',(page+1)+' / '+totalPages),next);
        }
      }
    }
    for (const b of filterButtons) b.onclick=()=>{
      kindFilter=b.dataset.serviceKind;
      page=0;
      for (const other of filterButtons) other.setAttribute('aria-pressed',String(other===b));
      refresh();
    };
    async function refresh(force=false) {
      const visiblePanel=!panel.hidden || (noticesPanel && !noticesPanel.hidden);
      if (locked||(!visiblePanel&&!force)||$('protected').hidden) return;
      const version=++ticket;
      list.setAttribute('aria-busy','true');
      try {
        const [rows,users]=await Promise.all([
          api.adminParticipation({kind:kindFilter,query:find.value.trim(),limit:pageSize,offset:page*pageSize}),
          api.list()
        ]);
        if (version!==ticket||locked) return;
        data=rows;people=new Map(users.map(u=>[u.id,u]));
        draw();posts.replaceChildren();
        for (const n of rows.notices) {
          const node=card(stamp(n.posted_at),n.body,'','已推送全体成员');
          node.append(button('撤下公告',()=>{if (confirm('确定撤下这条公告？撤下后成员端将同步隐藏。')) change(n.id);},'text-action danger'));
          posts.append(node);
        }
        if (!rows.notices.length) posts.append(el('p','当前没有在线公告。发布后将立即推送到成员工作台顶栏与通知公告页。','center-empty'));
        if (msg.classList.contains('bad')) show();
      } catch(e) {if (version===ticket) error(e);}
      finally { if (version===ticket) list.removeAttribute('aria-busy'); }
    }
    function focusKind(kind='all') {
      kindFilter=kind;
      page=0;
      find.value='';
      for (const other of filterButtons) other.setAttribute('aria-pressed',String(other.dataset.serviceKind===kindFilter));
      const run=refresh(true);
      if (kind!=='all') $('service-admin')?.scrollIntoView({block:'start'});
      return run;
    }
    async function change(id) {
      if (busy||locked) return;
      busy=true;show();
      const text=$('post-body');
      try {
        await api.setNotice(id,id?'':text.value);
        if (locked) return;
        if (!id) {text.value='';updateCount();}
        show(id?'已撤下公告，成员端已同步隐藏。':'公告已发布，已推送到全体成员端。');await refresh(true);
      } catch(e) {error(e);}
      finally {busy=false;}
    }
    find.oninput=()=>{page=0;clearTimeout(queryTimer);queryTimer=setTimeout(()=>refresh(),120);};
    form.onsubmit=e=>{e.preventDefault();change(null);};
    $('service-refresh').onclick=()=>refresh(true);
    if ($('notices-refresh')) $('notices-refresh').onclick=()=>refresh(true);
    $('events-refresh').addEventListener('click',()=>refresh());
    watch(()=>refresh());
    return {refresh,focusKind,lock(){
      locked=true;++ticket;clearTimeout(queryTimer);data=people=null;kindFilter='all';page=0;
      for (const b of filterButtons) b.setAttribute('aria-pressed',String(b.dataset.serviceKind==='all'));
      if (summaryLine) summaryLine.textContent='';
      if (pages) {pages.replaceChildren();pages.hidden=true;}
      list.replaceChildren();posts.replaceChildren();find.value='';if (bodyInput) {bodyInput.value='';updateCount();}
    }};
  }
  return {admin,watch,el,button,card,chip,statusTone,now,addMinutes,stamp,training,states,resourceStatus,period,loan};
})();
