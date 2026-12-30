'use strict';
window.Participation=(()=>{
  const api=window.Account, $=id=>document.getElementById(id), {el}=CloudView;
  const training=a=>/培训|带练/.test(a.name);
  const states={joined:'已报名',waiting:'候补中',checked:'已签到',cancelled:'已取消',removed:'活动已撤下'};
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
    if (['overdue','逾期未还','rejected','已驳回'].includes(label)) return 'overdue';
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
      if (api.mode==='demo'&&/:(participation|activities|applications|tasks)$/.test(e.key)) refresh();
    });
    addEventListener('online',refresh);
    setInterval(()=>{if (!document.hidden) refresh();},15000);
  }
  function admin(verify) {
    const panel=$('activities'), list=$('service-records'), form=$('post-notice');
    const find=$('service-query'), msg=$('service-status'), posts=$('posted-list');
    const summaryLine=$('service-summary'), bodyInput=$('post-body'), bodyCount=$('post-body-count');
    const filterButtons=Array.from(document.querySelectorAll('[data-service-kind]'));
    let ticket=0,locked=false,data,people,busy=false,kindFilter='all';
    const updateCount=()=>{
      if (!bodyCount) return;
      const len=bodyInput.value.length;
      bodyCount.textContent=len+' / 1000';
      bodyCount.classList.toggle('near',len>=850&&len<1000);
      bodyCount.classList.toggle('full',len>=1000);
    };
    bodyInput?.addEventListener('input',updateCount);
    const show=(value='',bad=false)=>{
      msg.hidden=!value;msg.classList.toggle('bad',bad);msg.textContent=value;
    };
    function error(e) {
      if (['disabled','forbidden','login'].includes(e.code)) return verify();
      show(api.message(e),true);
    }
    function draw() {
      if (!data) return;
      const q=find.value.trim().toLowerCase();
      list.replaceChildren();
      const totalEvents=data.events.length;
      const totalBookings=data.resources.filter(r=>!loan(r)).length;
      const totalLoans=data.resources.filter(loan).length;
      const totalOverdue=data.resources.filter(r=>resourceStatus(r)==='逾期未还').length;
      if (summaryLine) summaryLine.textContent='报名记录 '+totalEvents+' 条 · 设备预约 '+totalBookings+' 条 · 仪器借用 '+totalLoans+' 条'+(totalOverdue?' · 逾期未还 '+totalOverdue+' 条':'');
      const add=(r,label,line,status,bucket)=>{
        if (kindFilter==='event'&&bucket!=='event') return;
        if (kindFilter==='booking'&&bucket!=='booking') return;
        if (kindFilter==='loan'&&bucket!=='loan') return;
        if (kindFilter==='overdue'&&status!=='逾期未还') return;
        const email=people.get(r.user_id)||'已移除账号';
        if ((email+' '+label+' '+line+' '+status).toLowerCase().includes(q))
          list.append(card(label,email,line,status));
      };
      for (const r of data.events) {
        const a=r.activity;
        add(r,a.name,CloudView.code(a)+' · '+CloudView.brief(a)+' · 报名 '+stamp(r.joined_at)+
          (r.checked_at?' · 签到 '+stamp(r.checked_at):r.cancelled_at?' · 取消 '+stamp(r.cancelled_at):''),states[r.status],'event');
      }
      for (const r of data.resources) add(r,(loan(r)?'借用':'预约')+' · '+r.name+' / '+r.asset,
        period(r)+(r.closed_at?' · '+resourceStatus(r)+' '+stamp(r.closed_at):''),resourceStatus(r),loan(r)?'loan':'booking');
      if (!list.children.length) list.append(el('p',q||kindFilter!=='all'?'没有匹配的记录。':'尚无成员报名或设备记录。','fine'));
    }
    for (const b of filterButtons) b.onclick=()=>{
      kindFilter=b.dataset.serviceKind;
      for (const other of filterButtons) other.setAttribute('aria-pressed',String(other===b));
      draw();
    };
    async function refresh() {
      if (locked||panel.hidden||$('protected').hidden) return;
      const version=++ticket;
      try {
        const [rows,users]=await Promise.all([api.adminParticipation(),api.list()]);
        if (version!==ticket||locked) return;
        data=rows;people=new Map(users.map(u=>[u.id,u.email]));
        draw();posts.replaceChildren();
        for (const n of rows.notices) {
          const node=card(stamp(n.posted_at),n.body);
          node.append(button('撤下公告',()=>{if (confirm('确定撤下这条公告？')) change(n.id);}));
          posts.append(node);
        }
        if (msg.classList.contains('bad')) show();
      } catch(e) {if (version===ticket) error(e);}
    }
    async function change(id) {
      if (busy||locked) return;
      busy=true;show();
      const text=$('post-body');
      try {
        await api.setNotice(id,id?'':text.value);
        if (locked) return;
        if (!id) {text.value='';updateCount();}
        show(id?'已撤下公告。':'公告已发布。');await refresh();
      } catch(e) {error(e);}
      finally {busy=false;}
    }
    find.oninput=draw;
    form.onsubmit=e=>{e.preventDefault();change(null);};
    $('service-refresh').onclick=refresh;
    $('events-refresh').addEventListener('click',refresh);
    watch(refresh);
    return {refresh,lock(){
      locked=true;++ticket;data=people=null;kindFilter='all';
      for (const b of filterButtons) b.setAttribute('aria-pressed',String(b.dataset.serviceKind==='all'));
      if (summaryLine) summaryLine.textContent='';
      list.replaceChildren();posts.replaceChildren();find.value='';if (bodyInput) {bodyInput.value='';updateCount();}
    }};
  }
  return {admin,watch,el,button,card,chip,statusTone,now,addMinutes,stamp,training,states,resourceStatus,period,loan};
})();
