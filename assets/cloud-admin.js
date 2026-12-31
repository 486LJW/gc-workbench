'use strict';
// 用 data 中的原始分区字符串还原记录，不把来自工作簿或活动的任何文字解释成 HTML。
function cloudRecords(raw) {
  const doc=JSON.parse(raw), data=doc.data;
  if (doc.format!=='gongchuang-desk/1' || !data || Array.isArray(data) || typeof data!=='object') throw Error();
  let check=0;
  const text=JSON.stringify(data);
  for (let i=0;i<text.length;i++) check=(Math.imul(check,31)+text.charCodeAt(i))>>>0;
  if (check!==doc.check) throw Error();
  const get=key=>Object.hasOwn(data,key)?JSON.parse(data[key]):null;
  const reference={
    "A01": "招募与能力建档",
    "A02": "光场 3D 技术包共拟",
    "A03": "点灯入门与物资登记",
    "A04": "春季作品初筛与展会需求拆题",
    "A05": "PWM 调光与参数对照",
    "A06": "定时器中断与事件追踪",
    "A07": "AI 使用与循迹算法地图",
    "A08": "循迹小车赛与成绩复核",
    "A09": "车体试配件建模与 3D 打印",
    "A10": "嵌入式小项目：定时调光器",
    "A11": "多模型 AI 工作流审核实训",
    "A12": "结业作品展评与导师选人",
    "A13": "技术包双选与项目孵化立项",
    "A14": "五轴加工中心数据接入复核",
    "A15": "机械臂记录分段与异常复查",
    "A16": "项目中期检查与去留评审",
    "A17": "原型迭代与独立复测",
    "A18": "竞赛选拔与证据答辩",
    "A19": "企业需求与作品逐项匹配",
    "A20": "成果展示与结项答辩",
    "A21": "展会需求对接与验证约定",
    "A22": "案例回课与三方复盘"
};
  const time=v=>v?CloudView.stamp(v):'';
  const groups=['报名与签到','签到表','培训','设备','物资','预算','单场活动','场地与布局','排班与档案','失物招领','问答与待核','估算','审批回执'];
  const records=[];
  function add(group,title,...parts) {
    const detail=parts.filter(x=>x!==''&&x!=null).join(' · ');
    records.push({group,title,detail,search:(title+' '+detail).toLowerCase()});
  }
  const terms=[{
    term:get('desk.term'),calendar:get('gc-calendar.spring-2027.v1'),training:get('gc.training.sessions.v1'),
    signin:get('gc.signin.v1'),link:get('desk.roster'),sheets:get('desk.rolls'),event:get('desk.event'),schedule:get('gc-practice-schedule-v1'),cert:get('desk.cert')
  },...get('desk.otherTerms')||[]];
  let registered=0, arrived=0, waiting=0, people=0, present=0, late=0, sessions=0, visits=0, pages=0;
  for (const row of terms) {
    const t=row.term;
    const source=t?.cloudId?t.name+' · 第 '+t.revision+' 版':t?.name||(row.calendar?'2027 春季学期（参考排期）':'未设置学期');
    const slots=new Map((t?.slots||[]).map(s=>[s.code,s]));
    for (const [key,b] of Object.entries(row.calendar?.books||{})) {
      const slot=slots.get(key);
      const label=[source,key,slot?.name||reference[key],slot?.date,slot?.time,slot?.place].filter(Boolean).join(' · ');
      if (slot&&!b.entries.length) add(0,slot.name,label,'名额 '+(b.capacity??'待定'),'暂无报名');
      for (const [i,r] of b.entries.entries()) {
        registered++;
        const wait=i>=(b.capacity??0);
        if (r.check) arrived++;
        if (wait) waiting++;
        add(0,r.name+' · '+(wait?'候补 '+(i+1-(b.capacity??0)):r.check?'已签到':'正式 · 未签到'),label,
          '名额 '+(b.capacity??'待定'),'报名 '+time(r.at),r.check?'签到 '+time(r.check):'');
      }
      for (const p of t?.priorChecks||[]) add(0,p.name+' · 缩额前签到（留档）',label,time(p.check));
    }
    for (const [i,{sheet,link}] of [{sheet:row.signin,link:row.link},...row.sheets||[]].entries()) {
      for (const p of sheet?.people||[]) {
        people++;
        if (p.state==='late') late++;
        if (p.state!=='absent') present++;
        add(1,p.name+' · '+({present:'签到',late:'迟到',absent:'未到'})[p.state],p.id,source,
          i?'留档 '+i:'当前表',sheet.date,sheet.title,link?.code||'独立表');
      }
    }
    for (const s of row.training||[]) {
      sessions++;
      visits+=s.participants.length;
      add(2,s.topic+' · '+s.participants.length+' 人',s.date,source,'讲师 '+s.instructor,
        '学员 '+s.participants.join('、'),s.feedback);
    }
    for (const [week,w] of Object.entries(row.schedule?.weeks||{})) {
      add(8,'第 '+week+' 周带练',source,w.start,w.generated?'已排班':'试排中',
          w.roster.map(r=>r.id+(r.active?'':'（已退出）')).join('、'));
    }
    for (const r of row.cert?.rows||[]) add(8,'证书 · '+r.recipient,source,r.award,row.cert.fields.event);
    const e=row.event;
    if (e) {
      pages++;
      add(6,(e.sample?'示例 · ':'')+e.name,source,e.start.slice(0,16).replace('T',' ')+'–'+e.end.slice(11,16),
        e.location,e.capacity+' 人',e.description,e.registration,e.cloudId);
    }
  }
  const devices=get('gc.equipment.v1')||[];
  for (const d of devices) add(3,(d.sample?'示例 · ':'')+d.name+' · '+d.status,d.code,d.location,'点检 '+d.date);
  for (const d of get('gc.maintenance.v1')||[]) {
    if (!d.records.length) add(3,'未维护 · '+d.name,d.code,d.location);
    for (const r of d.records) add(3,'维护 · '+d.name,d.code,d.location,r.date,r.content,r.owner,r.next?'下次 '+r.next:'');
  }
  const items=get('gc-inventory-v1')?.items||[], returns=get('desk.inventory.returns')||[];
  for (const r of [...items,...returns]) {
    add(4,r.name+' · '+(r.returnedAt?'归还历史':r.status),r.id,r.borrower,r.borrowedAt,
      r.dueAt?'应还 '+r.dueAt:'',r.returnedAt?'归还 '+r.returnedAt:'',r.note);
  }
  const ledger=get('gc.ledger.v1.main')||{items:[],moves:[]};
  const loans=new Map(), out=new Map();
  for (const r of ledger.issues||[]) add(4,r.name+' · 领用 '+r.qty+' 件',r.on,r.purpose,r.applicationId);
  for (const a of ledger.approvals||[]) add(12,a.title,a.section,a.purpose,a.opinion,a.id,time(a.reviewed_at));
  let stock=0,lent=0;
  for (const [i,m] of ledger.moves.entries()) {
    const lend=m.type==='lend', id=lend?i+1:m.loan;
    if (lend) loans.set(id,m);
    const loan=loans.get(id), goods=ledger.items[loan.item-1], qty=lend?m.qty:-m.qty;
    lent+=qty;
    out.set(goods.id,(out.get(goods.id)||0)+qty);
    add(4,goods.name+' · '+(lend?'借出':'归还')+m.qty+' 件',goods.code,'借单 J'+String(id).padStart(4,'0'),
        m.on,loan.who,'应还 '+loan.due,m.note);
  }
  for (const r of ledger.items) {
    stock+=r.total;
    add(4,r.name+' · 正式台账 '+r.total+' 件',r.code,['电子元件','工具','设备','仪器仪表','其他'][r.kind],
        r.place,'在借 '+(out.get(r.id)||0)+' 件');
  }
  const money=n=>(n/100).toFixed(2)+' 元';
  let income=0,expense=0,plannedIncome=0,plannedExpense=0;
  for (const e of get('gc.eventBudget.v1')?.events||[]) {
    const source=e.cloudId?CloudView.code({id:e.cloudId})+' · 第 '+e.revision+' 版':'';
    if (!e.items.length) add(5,(e.sample?'示例 · ':'')+e.name,e.date,source,'尚无收支明细');
    for (const r of e.items) {
      const plus=r.type==='income';
      if (!Number.isSafeInteger(r.planned)||!Number.isSafeInteger(r.actual)) throw Error();
      if (!e.sample) {
        if (plus) { income+=r.actual;plannedIncome+=r.planned; }
        else { expense+=r.actual;plannedExpense+=r.planned; }
      }
      add(5,(e.sample?'示例 · ':'')+r.name+' · '+(plus?'收入':'支出'),e.name,e.date,source,r.category,
          '预算 '+money(r.planned),'实际 '+money(r.actual),r.note);
    }
  }
  for (const r of get('desk.rooms')||[]) add(7,r.name,r.id,r.capacity+' 人');
  for (const r of get('gc-room-booking.v1')||[]) add(7,r.room+' · '+r.purpose,r.date,r.start+'–'+r.end+' 时',r.borrower);
  const layout=get('desk.layout');
  if (layout) add(7,'布局 · '+layout.name,layout.elements.map(r=>r.name).join('、'));
  for (const r of get('gc.member.track.v1')?.records||[])
    add(8,r.name,r.id,'已完成 '+r.completed.length+' 周',r.works.map(x=>x.title).join('、'),r.milestones.map(x=>x.text).join('、'));
  for (const r of get('gc.lost-found.v1')?.items||[]) add(9,r.name,r.id,r.place,r.foundAt,r.claim?'已领取':'待认领');
  for (const q of get('desk.faq')||[]) add(10,q.question,q.category,q.answer);
  for (const q of get('desk.pending')||[]) add(10,q,'待核');
  const estimate=get('desk.estimate');
  for (const [kind,lines] of estimate?.drafts||[]) {
    for (const line of lines) add(11,line.name,({workshop:'工作坊',lecture:'讲座',review:'评审',exchange:'交流'})[kind],
      '单价 '+line.price+' 元',line.qty===null?'按人数估算':line.qty+line.unit);
  }
  const totals=[
    '报名 '+registered+' 人次 · 候补 '+waiting+' · 已签到 '+arrived,
    '名单 '+people+' 人次 · 到场 '+present+'（含迟到 '+late+'）',
    sessions+' 场 · 参与 '+visits+' 人次',
    '在册 '+devices.filter(d=>!d.sample).length+' 台',
    '单件 '+items.length+'（借出 '+items.filter(r=>r.status==='借出').length+'） · 台账 '+stock+' 件（在借 '+lent+'）',
    '预算收入 '+money(plannedIncome)+' · 支出 '+money(plannedExpense)+'，实际收入 '+money(income)+' · 支出 '+money(expense),
    pages+' 页',...groups.slice(7).map((_,i)=>records.filter(r=>r.group===7+i).length+' 条')
  ];
  return {groups,totals,records};
}

function setupCloudAdmin(verify,applications,selectPanel) {
  const $=id=>document.getElementById(id), api=window.Account;
  const {el,code,brief,stamp,download}=CloudView;
  let picked=null;
  let active='', version=0, reading=0, accounts=[], snapshot=null, model=null, page=0, editing=null;
  let memberReal=null, memberDataFilter='all', activityRows=[], activityFilter='all';
  let catalogRows=[], catalogFilter='all', catalogEditing=null, catalogSelected=new Set();
  let overviewData=null, feedFilter='all';
  const enrollLabels={joined:'已报名',waiting:'候补中',checked:'已签到',cancelled:'已取消',removed:'活动已撤下',kicked:'已清退'};
  const appStatusLabels={pending:'待社团审批',approved:'社团已通过',rejected:'社团已驳回',withdrawn:'已撤回'};
  const schoolStatusLabels={pending:'待学校审批',approved:'学校已通过',rejected:'学校已驳回'};
  const appKindLabels={equipment:'设备借用',material:'物资领用',room:'场地使用',event:'活动立项',budget:'经费预算',training:'培训带练',other:'其他'};
  const feedTypeLabels={enrollment:'报名签到',booking:'设备预约',loan:'仪器借还',application:'申请审批',task:'任务提交',workbook:'工作簿同步'};
  const bjStamp=iso=>iso?new Date(Date.parse(iso)+28800000).toISOString().slice(0,16).replace('T',' '):'';
  const bjToday=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
  const csvQuote=v=>{
    const raw=String(v??'');
    return '"'+(/^[\s\uFEFF]*[=+\-@|]|^[\uFEFF]*[\t\r]/.test(raw)?"'":'')+raw.replaceAll('"','""')+'"';
  };
  function downloadCSV(filename,header,rows) {
    const line=vals=>vals.map(csvQuote).join(',');
    const csv=[line(header),...rows.map(line)].join('\r\n');
    const a=el('a');
    a.download=filename;
    a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  const action=(title,fn,cls='text-action')=>{
    const b=el('button',title,cls);
    b.type='button'; b.onclick=fn; return b;
  };
  function say(id,message='',bad=false) {
    const box=$(id);
    if (!box) return;
    box.textContent=message;
    box.hidden=!message;
    box.classList.toggle('bad',bad);
  }
  function problem(id,e) {
    if (['login','disabled','forbidden'].includes(e.code)) {
      lock();
      verify();
    } else say(id,api.message(e),true);
  }

  // ==================== 1. 管理概览 ====================
  function drawOverview() {
    if (!overviewData) return;
    const d=overviewData;
    $('overview-stamp').textContent='更新于 '+stamp(d.as_of)+' · 今日活跃 '+d.active_today+' 人 · 近 7 日活跃 '+d.active_week+' 人';
    $('ov-pending-approvals').textContent=String(d.pending_approvals);
    $('ov-school-pending').textContent='待学校审批 '+d.school_pending_approvals+' 项';
    $('ov-active-tasks').textContent=String(d.active_tasks);
    $('ov-pending-subs').textContent='待提交 '+d.pending_task_submissions+' 人次';
    $('ov-overdue-loans').textContent=String(d.overdue_loans);
    $('ov-catalog-info').textContent='已下发目录 '+d.catalog_enabled+' / '+d.catalog_total+' 项 · 在借 '+d.active_loans+' 笔';
    $('ov-members-total').textContent=String(d.members_total);
    $('ov-sync-info').textContent='已启用 '+d.members_enabled+' 人 · 已同步工作簿 '+d.synced_workbooks+' 份';
    const kpiCards=document.querySelectorAll('#overview-kpis .kpi-card');
    if (kpiCards[0]) kpiCards[0].classList.toggle('kpi-urgent',d.pending_approvals>0);
    if (kpiCards[2]) kpiCards[2].classList.toggle('kpi-urgent',d.overdue_loans>0);

    const todoBox=$('overview-todo');
    if (todoBox) {
      todoBox.replaceChildren();
      const today=bjToday();
      const todayActs=(d.recent_activities||[]).filter(a=>a.day===today);
      const todos=[];
      if (d.overdue_loans>0) todos.push({
        level:'urgent',badge:'优先处理',title:'逾期未还仪器 '+d.overdue_loans+' 笔',
        desc:'查看逾期名单，联系借用人归还或强制释放资产占用。',
        cta:'去处理逾期 ›',fn:()=>selectPanel?.('activities',{serviceKind:'overdue'})
      });
      if (d.pending_approvals>0) todos.push({
        level:'urgent',badge:'待社团审批',title:'待社团审批申请 '+d.pending_approvals+' 项',
        desc:'核对成员提交的设备、物资、场地、经费或活动立项申请。',
        cta:'去审批 ›',fn:()=>selectPanel?.('approvals',{reviewStatus:'pending'})
      });
      if (d.school_pending_approvals>0) todos.push({
        level:'info',badge:'学校审批中',title:'已上报待学校审批 '+d.school_pending_approvals+' 项',
        desc:'跟进已上报学校的审批进度，需要时导出或打印报批单。',
        cta:'查看进度 ›',fn:()=>selectPanel?.('approvals',{reviewSchoolStatus:'pending'})
      });
      if (todayActs.length>0) todos.push({
        level:'info',badge:'今日活动',title:'今日安排 '+todayActs.length+' 场活动（'+todayActs.map(a=>a.name).slice(0,2).join('、')+(todayActs.length>2?' 等':'')+'）',
        desc:'核对现场报名与签到进度（共已报名 '+todayActs.reduce((s,a)=>s+(a.enrolled_count||0),0)+' 人）。',
        cta:'查看活动 ›',fn:()=>selectPanel?.('activities')
      });
      if (d.pending_task_submissions>0) todos.push({
        level:'normal',badge:'任务跟进',title:'进行中任务 '+d.active_tasks+' 项 · 待提交 '+d.pending_task_submissions+' 人次',
        desc:'查看各任务提交进度并提醒尚未提交的成员。',
        cta:'看完成率 ›',fn:()=>selectPanel?.('tasks',{taskStatus:'active'})
      });
      if ($('ov-todo-sub')) $('ov-todo-sub').textContent=todos.length
        ?'当前共有 '+todos.length+' 类待跟进事项，点击直达对应筛选视图'
        :'今日暂无紧急待办，所有审批、任务与借还状态良好';
      for (const item of todos) {
        const row=action('',item.fn,'todo-item todo-'+item.level);
        const body=el('div','','todo-copy');
        const head=el('div','','todo-head');
        head.append(el('span',item.badge,'task-state '+(item.level==='urgent'?'withdrawn':item.level==='info'?'active':'waiting')),el('strong',item.title));
        body.append(head,el('p',item.desc,'fine'));
        row.append(body,el('span',item.cta,'todo-cta'));
        todoBox.append(row);
      }
      if (!todos.length) {
        const calm=el('p','今日暂无紧急待办 · 审批、逾期借还与任务均已清零。','todo-clear');
        todoBox.append(calm);
      }
    }

    const feedBox=$('overview-feed');
    feedBox.replaceChildren();
    const feedItems=(d.recent_feed||[]).filter(item=>{
      if (feedFilter==='all') return true;
      if (feedFilter==='resource') return item.type==='booking'||item.type==='loan';
      return item.type===feedFilter;
    });
    for (const item of feedItems) {
      const btn=action('',()=>openMember(item.user_id),'feed-row');
      const head=el('div','','feed-head');
      head.append(el('span',feedTypeLabels[item.type]||item.type,'task-state '+(item.status==='overdue'||item.status==='rejected'?'withdrawn':item.status==='checked'||item.status==='approved'||item.status==='synced'?'finished':'active')),
        el('strong',item.email),el('small',bjStamp(item.at)+' 北京'));
      const body=el('p',item.title+' · '+item.detail,'fine');
      btn.append(head,body);
      feedBox.append(btn);
    }
    if (!feedItems.length) feedBox.append(el('p',d.recent_feed?.length?'当前筛选下暂无动态。':'尚无成员动态。成员报名、借用、申请或登录同步后会实时显示在这里。','center-empty'));

    const actBox=$('overview-activities');
    actBox.replaceChildren();
    for (const a of d.recent_activities||[]) {
      const row=el('article','','overview-mini-item');
      row.append(el('strong',a.name),el('p',a.day+' '+a.starts+'–'+a.ends+' · '+a.place,'fine'),
        el('p','已报名 '+a.enrolled_count+' / '+a.capacity+' 人 · 已签到 '+a.checked_count+' 人','fine'));
      actBox.append(row);
    }
    if (!(d.recent_activities||[]).length) actBox.append(el('p','暂无已发布活动。点击上方「发布活动」即可下发到成员端。','center-empty'));

    const syncBox=$('overview-syncs');
    syncBox.replaceChildren();
    for (const s of d.recent_syncs||[]) {
      const btn=action('',()=>openMember(s.user_id),'overview-sync-item');
      btn.append(el('strong',s.email),el('small','同步于 '+stamp(s.synced_at)));
      syncBox.append(btn);
    }
    if (!(d.recent_syncs||[]).length) syncBox.append(el('p','暂无工作簿同步记录。成员登录工作台后将自动同步。','center-empty'));
  }

  for (const b of document.querySelectorAll('[data-feed-kind]')) {
    b.onclick=()=>{
      feedFilter=b.dataset.feedKind;
      for (const o of document.querySelectorAll('[data-feed-kind]')) o.setAttribute('aria-pressed',String(o===b));
      drawOverview();
    };
  }
  for (const b of document.querySelectorAll('[data-jump]')) {
    b.onclick=()=>selectPanel?.(b.dataset.jump);
  }
  if ($('overview-new-event')) $('overview-new-event').onclick=()=>{
    selectPanel?.('activities');
    edit(null);
  };
  if ($('overview-new-catalog')) $('overview-new-catalog').onclick=()=>selectPanel?.('catalog');
  if ($('overview-refresh')) $('overview-refresh').onclick=()=>load();

  // ==================== 2. 成员与数据（真实业务数据 + 工作簿双线） ====================
  function clearBook(message='选择左侧或上方的成员查看真实业务数据与工作簿记录。') {
    reading++;
    picked=snapshot=model=memberReal=null;
    applications?.member(null);
    if ($('member-real-panel')) $('member-real-panel').hidden=true;
    if ($('member-real-metrics')) $('member-real-metrics').replaceChildren();
    if ($('member-real-list')) $('member-real-list').replaceChildren();
    if ($('member-data-query')) $('member-data-query').value='';
    $('book-content').hidden=true;
    $('book-empty').hidden=false;
    $('book-empty').textContent=message;
    $('book-owner').textContent=$('book-time').textContent=$('book-note').textContent='';
    for (const id of ['book-metrics','book-records','book-pages','book-category']) $(id).replaceChildren();
    $('book-keyword').value='';
    $('book-download').disabled=false;
  }
  function filteredRoster() {
    const query=$('book-search').value.trim().toLowerCase();
    const filterVal=$('book-filter')?.value||'all';
    return accounts.filter(row=>{
      if (query && !row.email.toLowerCase().includes(query)) return false;
      const hasBiz=(row.enrollments||0)+(row.bookings||0)+(row.loans||0)+(row.applications||0)+(row.submissions||0)>0;
      if (filterVal==='has_data') return hasBiz;
      if (filterVal==='synced') return !!row.synced_at;
      if (filterVal==='unsynced') return !row.synced_at;
      if (filterVal==='overdue') return (row.overdue||0)>0;
      return true;
    });
  }
  function roster() {
    const query=$('book-search').value.trim().toLowerCase();
    const filterVal=$('book-filter')?.value||'all';
    const matches=filteredRoster();
    const synced=accounts.filter(r=>r.synced_at).length;
    const withBiz=accounts.filter(r=>(r.enrollments||0)+(r.bookings||0)+(r.loans||0)+(r.applications||0)+(r.submissions||0)>0).length;
    $('books-count').textContent='共 '+accounts.length+' 人 · 有业务记录 '+withBiz+' · 已同步 '+synced+' · 未同步 '+(accounts.length-synced)+
      (query||filterVal!=='all'?' · 匹配 '+matches.length+' 人':'');
    const list=$('books-list');
    list.replaceChildren();
    for (const row of matches) {
      const b=action('',()=>read(row),'book-pick');
      const bizLine='报名 '+(row.enrollments||0)+' · 预约 '+(row.bookings||0)+' · 借用 '+(row.loans||0)+' · 申请 '+(row.applications||0)+' · 任务 '+(row.submissions||0)+
        ((row.overdue||0)?' · 逾期 '+row.overdue:'');
      const syncLine=(row.enabled?'':'已停用 · ')+(row.synced_at?'最近同步 '+stamp(row.synced_at):'尚未同步');
      b.append(el('b',row.email),el('small',bizLine,'member-biz-line'),el('small',syncLine));
      b.setAttribute('aria-pressed',String(picked===row.user_id));
      list.append(b);
    }
    if (!matches.length) list.append(el('p',accounts.length?'没有匹配账号。':'还没有成员。成员注册后会显示在这里。','center-empty'));
    const resetWrap=$('books-reset-wrap');
    if (resetWrap) {
      resetWrap.replaceChildren();
      const showReset=!matches.length && accounts.length && (query || filterVal!=='all');
      resetWrap.hidden=!showReset;
      if (showReset) {
        resetWrap.append(action('清空筛选',()=>{$('book-search').value='';if ($('book-filter')) $('book-filter').value='all';roster();}));
      }
    }
  }
  function buildMemberRealRows(data) {
    const items=[];
    for (const e of data.enrollments||[]) {
      const a=e.activity||{};
      items.push({
        kind:'enrollment',badge:enrollLabels[e.status]||e.status,
        tone:e.status==='checked'?'finished':e.status==='waiting'?'waiting':e.status==='kicked'?'withdrawn':'active',
        title:(a.name||'活动')+' · '+(a.day||'')+(a.starts?' '+a.starts+'–'+a.ends:''),
        detail:[a.place?'场地 '+a.place:'',e.joined_at?'报名 '+bjStamp(e.joined_at):'',e.checked_at?'签到 '+bjStamp(e.checked_at):'',
          e.removed_at?'清退 '+bjStamp(e.removed_at)+(e.remove_reason?'（'+e.remove_reason+'）':''):e.cancelled_at?'取消 '+bjStamp(e.cancelled_at):''].filter(Boolean).join(' · '),
        at:e.checked_at||e.joined_at||''
      });
    }
    for (const r of data.resources||[]) {
      const isLoan=r.kind==='loan';
      const st=r.closed_at?(isLoan?'已归还':'已取消'):r.is_overdue?'逾期未还':(isLoan?'借用中':'已预约');
      items.push({
        kind:isLoan?'loan':'booking',badge:st,
        tone:r.is_overdue?'withdrawn':r.closed_at?'finished':isLoan?'waiting':'active',
        title:(isLoan?'仪器借用':'设备预约')+' · '+r.asset+' · '+r.name,
        detail:[r.starts.replace('T',' ')+' 至 '+r.ends.replace('T',' '),r.closed_at?'办结 '+bjStamp(r.closed_at)+(r.close_reason?'（'+r.close_reason+'）':''):''].filter(Boolean).join(' · '),
        at:r.closed_at||r.created_at||''
      });
    }
    for (const a of data.applications||[]) {
      const f=a.fields||{};
      const stText=a.school_status?appStatusLabels[a.status]+' / '+schoolStatusLabels[a.school_status]:(appStatusLabels[a.status]||a.status);
      items.push({
        kind:'application',badge:stText,
        tone:(a.school_status==='rejected'||a.status==='rejected')?'withdrawn':(a.school_status==='approved'||a.status==='approved')?'finished':'waiting',
        title:(appKindLabels[a.kind]||a.kind)+' · '+(f.name||f.place||f.purpose||'申请'),
        detail:[f.purpose?'用途：'+f.purpose:'',a.submitted_at?'提交 '+bjStamp(a.submitted_at):'',
          a.reviewed_at?'社团审('+a.reviewer_email+')：'+(a.opinion||'未填意见'):'',
          a.school_reviewed_at?'学校审('+a.school_reviewer_email+')：'+(a.school_opinion||'未填意见'):a.school_status==='pending'?'已上报学校待审':''].filter(Boolean).join(' · '),
        at:a.school_reviewed_at||a.reviewed_at||a.submitted_at||'',
        appId:a.id
      });
    }
    for (const s of data.submissions||[]) {
      items.push({
        kind:'task',badge:s.withdrawn_at?'已提交（任务已撤回）':'已提交',tone:'finished',
        title:s.title,
        detail:'提交于 '+bjStamp(s.submitted_at)+' 北京 · '+(s.note||'已标记完成'),
        at:s.submitted_at||''
      });
    }
    for (const n of data.notices||[]) {
      items.push({
        kind:'notice',badge:'中心公告',tone:'active',
        title:'通知公告 · '+bjStamp(n.posted_at),
        detail:n.body,
        at:n.posted_at||''
      });
    }
    items.sort((a,b)=>(b.at||'').localeCompare(a.at||''));
    return items;
  }
  function drawMemberReal() {
    if (!memberReal||!memberReal.profile) return;
    const {profile,summary}=memberReal;
    $('member-real-panel').hidden=false;
    $('member-real-owner').textContent=profile.email;
    $('member-real-meta').textContent=(profile.enabled?'已启用':'已停用')+' · 打开工作台 '+profile.opens+' 次'+(profile.workbook_synced_at?' · 工作簿同步于 '+stamp(profile.workbook_synced_at):' · 工作簿尚未同步');
    const metricsBox=$('member-real-metrics');
    metricsBox.replaceChildren();
    const pairs=[
      ['活动报名 / 签到',(summary.enrollments||0)+' / '+(summary.checked||0)],
      ['设备预约',(summary.bookings||0)+' 次'],
      ['仪器借还 / 逾期',(summary.loans||0)+' / '+(summary.overdue_loans||0)],
      ['申请 / 获批',(summary.applications||0)+' / '+(summary.approved_apps||0)],
      ['任务提交 / 待办',(summary.submissions||0)+' / '+(summary.tasks_pending||0)],
      ['候补 / 待校审',(summary.waiting||0)+' / '+(summary.school_pending_apps||0)]
    ];
    for (const [k,v] of pairs) {
      const box=el('div');
      box.append(el('dt',k),el('dd',v));
      metricsBox.append(box);
    }
    const q=($('member-data-query')?.value||'').trim().toLowerCase();
    const allItems=buildMemberRealRows(memberReal);
    const visibleItems=allItems.filter(it=>{
      if (memberDataFilter!=='all'&&it.kind!==memberDataFilter) return false;
      if (q && !(it.title+' '+it.detail+' '+it.badge).toLowerCase().includes(q)) return false;
      return true;
    });
    const list=$('member-real-list');
    list.replaceChildren();
    for (const it of visibleItems) {
      const card=el('article','','cloud-record');
      card.append(el('span',it.badge,'task-state '+it.tone),el('strong',it.title),el('p',it.detail,'prose'));
      if (it.appId && applications?.openDetail) {
        card.append(action('查看审批与报批单 ›',()=>applications.openDetail(it.appId)));
      }
      list.append(card);
    }
    if (!visibleItems.length) {
      list.append(el('p',allItems.length?'当前筛选条件下没有记录。':'该成员尚无活动报名、设备预约、仪器借还、申请或任务提交记录。','center-empty'));
    }
  }
  for (const b of document.querySelectorAll('[data-mdata-kind]')) {
    b.onclick=()=>{
      memberDataFilter=b.dataset.mdataKind;
      for (const o of document.querySelectorAll('[data-mdata-kind]')) o.setAttribute('aria-pressed',String(o===b));
      drawMemberReal();
    };
  }
  if ($('member-data-query')) $('member-data-query').oninput=()=>drawMemberReal();
  if ($('member-data-export')) $('member-data-export').onclick=()=>{
    if (!memberReal?.profile) return;
    const rows=buildMemberRealRows(memberReal).map(it=>[
      memberReal.profile.email,feedTypeLabels[it.kind]||it.kind,it.badge,it.title,it.detail,bjStamp(it.at)
    ]);
    downloadCSV('成员业务明细-'+memberReal.profile.email+'-'+bjToday()+'.csv',
      ['成员邮箱','业务类别','状态','主题','明细','时间（北京）'],rows);
    say('books-notice','已导出 '+memberReal.profile.email+' 的 '+rows.length+' 条真实业务明细 CSV。');
  };
  if ($('members-export')) $('members-export').onclick=()=>{
    const list=filteredRoster();
    if (!list.length) return say('books-notice','当前筛选下没有可导出的成员记录。',true);
    const rows=list.map(r=>[
      r.email,r.enabled?'已启用':'已停用',r.enrollments||0,r.checked||0,r.bookings||0,r.loans||0,r.overdue||0,
      r.applications||0,r.approved_apps||0,r.submissions||0,r.tasks_pending||0,
      r.synced_at?bjStamp(r.synced_at):'尚未同步',r.last_activity_at?bjStamp(r.last_activity_at):''
    ]);
    downloadCSV('工创成员数据汇总-'+bjToday()+'.csv',
      ['成员邮箱','账号状态','活动报名','已签到','设备预约','仪器借还','逾期未还','提交申请','已通过申请','任务提交','待办任务','工作簿最近同步（北京）','最近业务动态（北京）'],rows);
    say('books-notice','已导出 '+rows.length+' 名成员的真实数据汇总 CSV。');
  };

  function records(index=0) {
    if (!model) return;
    page=index;
    const n=Number($('book-category').value);
    for (const b of $('book-metrics').querySelectorAll('.book-metric'))
      b.setAttribute('aria-pressed',String(Number(b.dataset.group)===n));
    const search=$('book-keyword').value.trim().toLowerCase();
    const matches=model.records.filter(r=>(n<0||r.group===n)&&r.search.includes(search));
    const list=$('book-records'), pager=$('book-pages'), size=20;
    list.replaceChildren(); pager.replaceChildren();
    $('book-note').textContent='匹配 '+matches.length+' 条。合计含全部学期，排除示例设备和示例预算。签到表与报名页分别统计。';
    for (const r of matches.slice(index*size,index*size+size)) {
      const card=el('article','','cloud-record');
      card.append(el('span',model.groups[r.group],'task-state'),el('strong',r.title),el('p',r.detail,'prose'));
      list.append(card);
    }
    if (!matches.length) list.append(el('p','没有符合条件的记录。','center-empty'));
    pager.hidden=matches.length<=size;
    if (!pager.hidden) {
      const prev=action('上一页',()=>records(page-1)),next=action('下一页',()=>records(page+1));
      prev.disabled=!page;
      next.disabled=(page+1)*size>=matches.length;
      pager.append(prev,el('span',(page+1)+' / '+Math.ceil(matches.length/size)),next);
    }
  }
  async function read(row) {
    say('books-notice');
    clearBook(row.synced_at?'正在读取真实业务数据与工作簿…':row.email+' 尚未同步工作簿快照。成员登录后会自动同步，上方已直接展示其真实业务数据。');
    picked=row.user_id;
    memberDataFilter='all';
    for (const o of document.querySelectorAll('[data-mdata-kind]')) o.setAttribute('aria-pressed',String(o.dataset.mdataKind==='all'));
    applications?.member(row);
    roster();
    const ticket=reading;
    try {
      const [realData,bookData]=await Promise.all([
        api.adminMemberData(row.user_id),
        row.synced_at?api.adminWorkbook(row.user_id):Promise.resolve(null)
      ]);
      if (ticket!==reading) return;
      memberReal=realData;
      drawMemberReal();
      if (!row.synced_at || !bookData || bookData.user_id!==row.user_id) {
        $('book-empty').textContent=row.email+' 尚未同步工作簿快照。成员登录后会自动同步，上方已直接展示其真实业务数据。';
        return;
      }
      snapshot=bookData;
      row.synced_at=bookData.synced_at;
      roster();
      $('book-owner').textContent=row.email;
      $('book-time').textContent='同步于 '+stamp(snapshot.synced_at);
      $('book-content').hidden=false;
      $('book-empty').hidden=true;
      try { model=cloudRecords(bookData.workbook); }
      catch {
        $('book-note').textContent='工作簿校验失败，无法汇总。请联系成员核对原件。';
        return;
      }
      const selector=$('book-category');
      const all=el('option','全部分区');
      all.value='-1'; selector.append(all);
      for (const [i,group] of model.groups.entries()) {
        const opt=el('option',group); opt.value=String(i); selector.append(opt);
        const metric=action('',()=>{selector.value=selector.value===String(i)?'-1':String(i);records();},'book-metric');
        metric.dataset.group=String(i);
        metric.setAttribute('aria-pressed','false');
        metric.append(el('b',group),el('span',model.totals[i]));
        $('book-metrics').append(metric);
      }
      selector.value='-1';
      records();
    } catch (e) {
      if (ticket===reading) {clearBook();problem('books-notice',e);}
    }
  }
  async function openMember(userId) {
    selectPanel?.('members');
    await load();
    const target=accounts.find(r=>r.user_id===userId);
    if (target) await read(target);
  }
  $('book-download').onclick=async()=>{
    if (!snapshot) return;
    const ticket=reading;
    $('book-download').disabled=true;
    try {
      const row=await api.adminWorkbook(snapshot.user_id);
      if (ticket!==reading) return;
      if (!row || row.user_id!==snapshot.user_id || row.synced_at!==snapshot.synced_at)
        return say('books-notice','工作簿已变化，请刷新后再下载。',true);
      download(row);
    } catch(e) { if (ticket===reading) problem('books-notice',e); }
    finally { if (ticket===reading) $('book-download').disabled=false; }
  };
  $('book-search').oninput=()=>{
    if (picked && !filteredRoster().some(row=>row.user_id===picked)) clearBook();
    roster();
  };
  if ($('book-filter')) $('book-filter').onchange=()=>{
    if (picked && !filteredRoster().some(row=>row.user_id===picked)) clearBook();
    roster();
  };
  $('book-category').onchange=$('book-keyword').oninput=()=>records();

  // ==================== 3. 活动管理 ====================
  const fields=['name','day','starts','ends','place','capacity','description'];
  const syncEventHint=()=>{
    const hint=$('event-kind-hint');
    if (!hint) return;
    const isTraining=/培训|带练/.test($('event-name').value);
    hint.hidden=!isTraining;
    hint.textContent=isTraining?'提示：名称含「培训」或「带练」，发布后将自动同步到成员端「培训带练」区。':'';
  };
  $('event-name').addEventListener('input',syncEventHint);
  function edit(row=null) {
    editing=row;
    const todayBeijing=bjToday();
    for (const key of fields) $('event-'+key).value=row?.[key]??(key==='day'?todayBeijing:'');
    syncEventHint();
    $('event-heading').textContent=row?'编辑活动':'发布活动';
    $('event-source').textContent=row?code(row)+' · 保存后自动同步成员端与工作簿，已登记的报名和记录保留。':'每场活动使用固定编号，按北京时间填写，发布后成员端自动可见。';
    $('event-save').textContent=row?'保存修改':'确认发布';
    say('event-error');
    $('event-box').showModal();
  }
  $('event-new').onclick=()=>edit();
  $('event-cancel').onclick=()=>$('event-box').close();
  $('event-form').onsubmit=async ev=>{
    ev.preventDefault();
    const btn=$('event-save');
    if (btn.disabled || active!=='activities') return;
    const changes=Object.fromEntries(fields.map(key=>[key,$('event-'+key).value]));
    if (changes.starts && changes.ends && changes.starts>=changes.ends) {
      $('event-ends').focus();
      return say('event-error','结束时间须晚于开始时间（北京时间）。',true);
    }
    btn.disabled=$('event-cancel').disabled=true;
    changes.capacity=Number(changes.capacity);
    say('event-error');
    try {
      const row=await api.saveActivity({...changes,id:editing?.id,revision:editing?.revision});
      if (active!=='activities') return;
      $('event-box').close();
      await load('已'+(editing?'更新':'发布')+'「'+row.name+'」，已自动下发至成员端。');
    } catch(e) { if (active==='activities') problem('event-error',e); }
    finally {btn.disabled=$('event-cancel').disabled=false;}
  };
  $('event-box').addEventListener('cancel',e=>{if ($('event-save').disabled) e.preventDefault();});
  async function remove(row,button) {
    if (!window.confirm('删除「'+row.name+'」？成员端将不再看到该活动，已登记的报名与签到记录保留。')) return;
    button.disabled=true;
    try {
      await api.deleteActivity(row.id,row.revision);
      if (active==='activities') await load('已删除「'+row.name+'」，已登记记录已保留。');
    } catch (e) {if (active==='activities') problem('events-notice',e);}
    finally {button.disabled=false;}
  }
  function drawActivities() {
    const list=$('events-list');
    list.replaceChildren();
    const today=bjToday(), q=($('events-query')?.value||'').trim().toLowerCase();
    const rows=activityRows.filter(r=>{
      if (activityFilter==='upcoming' && r.day<today) return false;
      if (activityFilter==='past' && r.day>=today) return false;
      if (q && !(r.name+' '+r.place+' '+code(r)+' '+r.description).toLowerCase().includes(q)) return false;
      return true;
    });
    for (const row of rows) {
      const card=el('article','','event-card'), info=el('div'), buttons=el('div','','row-actions');
      const badges=el('div','','dispatch-badges');
      badges.append(el('span',row.day>=today?'已下发成员端':'已过活动日期','task-state '+(row.day>=today?'finished':'muted')));
      if (/培训|带练/.test(row.name)) badges.append(el('span','同步培训带练','task-state active'));
      const source=el('p',code(row)+' · 第 '+row.revision+' 版 · 更新于 '+stamp(row.updated_at),'fine');
      source.title=row.id;
      info.append(badges,el('h3',row.name),el('p',brief(row)+'（北京）','event-brief'),source);
      if (row.description) info.append(el('p',row.description,'prose'));
      const del=action('删除',()=>remove(row,del),'text-action danger');
      buttons.append(action('编辑',()=>edit(row)),del);
      card.append(info,buttons);list.append(card);
    }
    if (!rows.length) {
      list.append(el('p',activityRows.length?'没有匹配的活动，请调整筛选条件。':'还没有活动。点击「发布活动」后，成员的工作台会自动接收。','center-empty'));
      if (activityRows.length) {
        const resetWrap=el('div','','empty-actions');
        resetWrap.append(action('清空筛选',()=>{
          activityFilter='all';
          if ($('events-query')) $('events-query').value='';
          for (const o of document.querySelectorAll('[data-ev-filter]')) o.setAttribute('aria-pressed',String(o.dataset.evFilter==='all'));
          drawActivities();
        }));
        list.append(resetWrap);
      }
    }
  }
  for (const b of document.querySelectorAll('[data-ev-filter]')) {
    b.onclick=()=>{
      activityFilter=b.dataset.evFilter;
      for (const o of document.querySelectorAll('[data-ev-filter]')) o.setAttribute('aria-pressed',String(o===b));
      drawActivities();
    };
  }
  if ($('events-query')) $('events-query').oninput=()=>drawActivities();

  // ==================== 4. 设备与仪器目录管理页 ====================
  function filteredCatalog() {
    const q=($('cat-query')?.value||'').trim().toLowerCase();
    return catalogRows.filter(c=>{
      if (catalogFilter==='booking'&&c.kind!=='booking') return false;
      if (catalogFilter==='loan'&&c.kind!=='loan') return false;
      if (catalogFilter==='enabled'&&!c.enabled) return false;
      if (catalogFilter==='disabled'&&c.enabled) return false;
      if (q && !(c.asset+' '+c.name+' '+c.rules).toLowerCase().includes(q)) return false;
      return true;
    });
  }
  function updateCatalogSelection(shown) {
    const checkAll=$('cat-select-all');
    if (!checkAll) return;
    const count=shown.filter(c=>catalogSelected.has(c.id)).length;
    checkAll.disabled=!shown.length;
    checkAll.checked=!!count&&count===shown.length;
    checkAll.indeterminate=!!count&&count<shown.length;
    $('cat-selected-count').textContent='已选 '+catalogSelected.size+' 项';
    const pickedItems=catalogRows.filter(c=>catalogSelected.has(c.id));
    $('cat-batch-enable').disabled=!pickedItems.some(c=>!c.enabled);
    $('cat-batch-disable').disabled=!pickedItems.some(c=>c.enabled);
  }
  function drawCatalog() {
    const list=$('cat-list');
    if (!list) return;
    list.replaceChildren();
    const bookTotal=catalogRows.filter(c=>c.kind==='booking').length;
    const bookOn=catalogRows.filter(c=>c.kind==='booking'&&c.enabled).length;
    const loanTotal=catalogRows.filter(c=>c.kind==='loan').length;
    const loanOn=catalogRows.filter(c=>c.kind==='loan'&&c.enabled).length;
    $('cat-summary').textContent='可预约设备 '+bookTotal+' 台（已下发 '+bookOn+'） · 可借仪器 '+loanTotal+' 项（已下发 '+loanOn+'）';
    const shown=filteredCatalog();
    for (const c of shown) {
      const card=el('article','','catalog-card');
      const pick=el('input');
      pick.type='checkbox';pick.checked=catalogSelected.has(c.id);
      pick.setAttribute('aria-label','选择 '+c.asset+' '+c.name);
      pick.onchange=()=>{if (pick.checked) catalogSelected.add(c.id);else catalogSelected.delete(c.id);updateCatalogSelection(shown);};
      const info=el('div');
      const badges=el('div','','dispatch-badges');
      badges.append(
        el('span',c.kind==='booking'?'可预约设备':'可借仪器','task-state active'),
        el('span',c.enabled?'已下发成员端':'已停用 · 成员端隐藏','task-state '+(c.enabled?'finished':'withdrawn'))
      );
      const spec=c.kind==='booking'
        ?'可预约时段 '+(c.available_start==='00:00'&&c.available_end==='23:59'?'全天（00:00–23:59）':c.available_start+'–'+c.available_end)+'（北京） · 单次最长 '+c.max_hours+' 小时 · 当前有效预约 '+(c.active_count||0)
        :'可借数量 '+c.quantity+' 件（当前在借 '+(c.active_count||0)+'） · 单次最长 '+c.max_days+' 天';
      info.append(badges,el('h3',c.asset+' · '+c.name),el('p',spec,'event-brief'),
        el('p','第 '+c.revision+' 版 · 更新于 '+stamp(c.updated_at),'fine'));
      if (c.rules) info.append(el('p','使用规则：'+c.rules,'prose'));
      const buttons=el('div','','row-actions');
      const editBtn=action('编辑',()=>openCatalogModal(c.kind,c));
      const toggleBtn=action(c.enabled?'停用':'启用',async()=>{
        if (!window.confirm((c.enabled?'停用':'启用')+'「'+c.asset+' · '+c.name+'」？'+(c.enabled?'停用后成员端立即隐藏，已登记记录保留。':'启用后成员端立即可选择。'))) return;
        toggleBtn.disabled=true;
        try {
          await api.setResourceCatalogEnabled(c.id,c.revision,!c.enabled);
          await load((c.enabled?'已停用':'已启用')+'「'+c.asset+' · '+c.name+'」，成员端已同步更新。');
        } catch(e) { problem('cat-notice',e); }
        finally { toggleBtn.disabled=false; }
      });
      const delBtn=action('删除',async()=>{
        if (!window.confirm('删除「'+c.asset+' · '+c.name+'」？成员端将同步移除，已有的预约/借还记录保留。')) return;
        delBtn.disabled=true;
        try {
          await api.deleteResourceCatalog(c.id,c.revision);
          catalogSelected.delete(c.id);
          await load('已删除「'+c.asset+' · '+c.name+'」，历史记录已保留。');
        } catch(e) { problem('cat-notice',e); }
        finally { delBtn.disabled=false; }
      },'text-action danger');
      buttons.append(editBtn,toggleBtn,delBtn);
      card.append(pick,info,buttons);
      list.append(card);
    }
    if (!shown.length) {
      list.append(el('p',catalogRows.length?'没有匹配的目录条目，请调整筛选条件。':'还没有已发布的设备或仪器。点击上方「发布可预约设备」或「发布可借仪器」即可下发至成员端。','center-empty'));
      if (catalogRows.length) {
        const resetWrap=el('div','','empty-actions');
        resetWrap.append(action('清空筛选',()=>{
          catalogFilter='all';
          if ($('cat-query')) $('cat-query').value='';
          for (const o of document.querySelectorAll('[data-cat-filter]')) o.setAttribute('aria-pressed',String(o.dataset.catFilter==='all'));
          drawCatalog();
        }));
        list.append(resetWrap);
      }
    }
    updateCatalogSelection(shown);
  }
  function openCatalogModal(kind,row=null) {
    const box=$('admin-catalog-box');
    if (!box) return;
    catalogEditing=row?{...row}:{kind};
    const booking=(row?.kind||kind)==='booking';
    $('adm-cat-heading').textContent=(row?'编辑':'发布')+(booking?'可预约设备':'可借仪器');
    $('adm-cat-asset-label').firstChild.textContent=booking?'设备编号':'仪器编号';
    $('adm-cat-name-label').firstChild.textContent=booking?'设备名称':'仪器名称';
    $('adm-cat-asset').placeholder=booking?'例如：EQ-01':'例如：INS-01';
    $('adm-cat-name').placeholder=booking?'例如：3D 打印机 A1':'例如：数字示波器';
    $('adm-cat-booking-fields').hidden=!booking;
    $('adm-cat-loan-fields').hidden=booking;
    $('adm-cat-start').required=$('adm-cat-end').required=$('adm-cat-max-hours').required=booking;
    $('adm-cat-quantity').required=$('adm-cat-max-days').required=!booking;
    $('adm-cat-asset').value=row?.asset||'';
    $('adm-cat-name').value=row?.name||'';
    $('adm-cat-start').value=row?.available_start||'00:00';
    $('adm-cat-end').value=row?.available_end||'23:59';
    $('adm-cat-max-hours').value=String(row?.max_hours??8);
    $('adm-cat-quantity').value=String(row?.quantity??1);
    $('adm-cat-max-days').value=String(row?.max_days??7);
    $('adm-cat-rules').value=row?.rules||'';
    $('adm-cat-enabled').checked=row?!!row.enabled:true;
    $('adm-cat-source').textContent=booking
      ?'启用后自动下发至成员端「设备 → 预约设备」，并校验时段与单次时长上限。'
      :'启用后自动下发至成员端「设备 → 仪器借还」，并按可借数量与最长天数校验。';
    $('adm-cat-save').textContent=row?'保存修改':'确认发布';
    say('adm-cat-error');
    box.showModal();
  }
  if ($('cat-new-booking')) $('cat-new-booking').onclick=()=>openCatalogModal('booking',null);
  if ($('cat-new-loan')) $('cat-new-loan').onclick=()=>openCatalogModal('loan',null);
  if ($('cat-refresh')) $('cat-refresh').onclick=()=>load();
  if ($('adm-cat-cancel')) $('adm-cat-cancel').onclick=()=>$('admin-catalog-box').close();
  if ($('adm-cat-asset')) $('adm-cat-asset').onblur=()=>{$('adm-cat-asset').value=api.normAsset($('adm-cat-asset').value);};
  if ($('adm-cat-form')) $('adm-cat-form').onsubmit=async ev=>{
    ev.preventDefault();
    const btn=$('adm-cat-save');
    if (btn.disabled || active!=='catalog') return;
    const kind=catalogEditing?.kind||'booking';
    const asset=api.normAsset($('adm-cat-asset').value);
    const name=$('adm-cat-name').value.trim();
    $('adm-cat-asset').value=asset;
    if (!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(asset)) {
      $('adm-cat-asset').focus();
      return say('adm-cat-error','编号请以字母或数字开头，仅含字母、数字、点、短横线或下划线。',true);
    }
    const payload={
      id:catalogEditing?.id||null,revision:catalogEditing?.revision||0,kind,asset,name,
      available_start:kind==='booking'?$('adm-cat-start').value:'00:00',
      available_end:kind==='booking'?$('adm-cat-end').value:'23:59',
      max_hours:kind==='booking'?Number($('adm-cat-max-hours').value):8,
      max_days:kind==='loan'?Number($('adm-cat-max-days').value):7,
      quantity:kind==='loan'?Number($('adm-cat-quantity').value):1,
      rules:$('adm-cat-rules').value.trim(),
      enabled:$('adm-cat-enabled').checked
    };
    if (kind==='booking' && payload.available_start>=payload.available_end) {
      $('adm-cat-end').focus();
      return say('adm-cat-error','可预约结束时间须晚于开始时间（北京时间）。',true);
    }
    btn.disabled=$('adm-cat-cancel').disabled=true;
    say('adm-cat-error');
    try {
      const saved=await api.saveResourceCatalog(payload);
      if (active!=='catalog') return;
      $('admin-catalog-box').close();
      await load('已'+(catalogEditing?.id?'更新':'发布')+'「'+saved.asset+' · '+saved.name+'」，成员端已自动同步。');
    } catch(e) { if (active==='catalog') problem('adm-cat-error',e); }
    finally { btn.disabled=$('adm-cat-cancel').disabled=false; }
  };
  for (const b of document.querySelectorAll('[data-cat-filter]')) {
    b.onclick=()=>{
      catalogFilter=b.dataset.catFilter;
      for (const o of document.querySelectorAll('[data-cat-filter]')) o.setAttribute('aria-pressed',String(o===b));
      drawCatalog();
    };
  }
  if ($('cat-query')) $('cat-query').oninput=()=>drawCatalog();
  if ($('cat-select-all')) $('cat-select-all').onchange=()=>{
    const shown=filteredCatalog();
    for (const c of shown) {
      if ($('cat-select-all').checked) catalogSelected.add(c.id);
      else catalogSelected.delete(c.id);
    }
    drawCatalog();
  };
  async function batchToggleCatalog(targetEnabled) {
    const items=catalogRows.filter(c=>catalogSelected.has(c.id)&&c.enabled!==targetEnabled);
    if (!items.length) return;
    if (!window.confirm('确定批量'+(targetEnabled?'启用':'停用')+'选中的 '+items.length+' 项目录？')) return;
    $('cat-batch-enable').disabled=$('cat-batch-disable').disabled=true;
    try {
      for (const item of items) await api.setResourceCatalogEnabled(item.id,item.revision,targetEnabled);
      catalogSelected.clear();
      await load('已批量'+(targetEnabled?'启用':'停用')+' '+items.length+' 项，成员端已同步更新。');
    } catch(e) { problem('cat-notice',e); }
  }
  if ($('cat-batch-enable')) $('cat-batch-enable').onclick=()=>batchToggleCatalog(true);
  if ($('cat-batch-disable')) $('cat-batch-disable').onclick=()=>batchToggleCatalog(false);

  // ==================== 5. 统一加载与刷新 ====================
  async function load(message='',background=false) {
    if (!['overview','members','activities','catalog'].includes(active)) return;
    const ticket=++version;
    const typeMap={overview:'overview',members:'books',activities:'events',catalog:'cat'};
    const type=typeMap[active];
    const button=$(type+'-refresh'), box=type+'-notice', panelNode=$(active);
    if (button) button.disabled=true;
    if (panelNode && !background) panelNode.setAttribute('aria-busy','true');
    if (!background) say(box);
    try {
      if (active==='overview') {
        const data=await api.adminOverview();
        if (ticket!==version) return;
        overviewData=data;
        drawOverview();
      } else if (active==='members') {
        const rows=await api.adminMembersOverview();
        if (ticket!==version) return;
        const selected=rows.find(r=>r.user_id===picked);
        const prior=accounts.find(r=>r.user_id===picked);
        accounts=rows;
        if (!selected) clearBook();
        roster();
        if (selected && (!background || prior?.synced_at!==selected.synced_at || prior?.last_activity_at!==selected.last_activity_at)) {
          await read(selected);
        }
      } else if (active==='activities') {
        const rows=await api.activities();
        if (ticket!==version) return;
        activityRows=rows;
        drawActivities();
      } else if (active==='catalog') {
        const rows=await api.resourceCatalog();
        if (ticket!==version) return;
        catalogRows=rows;
        for (const id of [...catalogSelected]) if (!rows.some(r=>r.id===id)) catalogSelected.delete(id);
        drawCatalog();
      }
      if (message || $(box)?.classList.contains('bad')) say(box,message);
    } catch (e) { if (ticket===version) {if (!background && active==='members') clearBook(); problem(box,e);} }
    finally {
      if (ticket===version) {
        if (button) button.disabled=false;
        if (panelNode) panelNode.removeAttribute('aria-busy');
      }
    }
  }
  $('events-refresh').onclick=$('books-refresh').onclick=()=>load();
  function updateLive() {
    if (['overview','members','catalog'].includes(active) && !document.hidden) load('',true);
  }
  addEventListener('storage',e=>{
    if (api.mode==='demo' && (e.key?.includes(':workbook:') || /:(participation|applications|activities|tasks|catalog)$/.test(e.key||''))) updateLive();
  });
  setInterval(updateLive,15000);
  function select(key) {
    version++;
    active=key;
    if (key!=='members') clearBook();
    if (key==='members') {
      accounts=[];
      $('book-search').value='';
      if ($('book-filter')) $('book-filter').value='all';
      $('books-list').replaceChildren();
      $('books-count').textContent='';
    }
    if (key==='activities') $('events-list').replaceChildren();
    if (key==='catalog') { catalogSelected.clear(); $('cat-list')?.replaceChildren(); }
    say('books-notice');say('events-notice');say('cat-notice');say('overview-notice');
    return load();
  }
  function lock() {
    select('');
    editing=null;catalogEditing=null;overviewData=null;
    if ($('event-box')?.open) $('event-box').close();
    if ($('admin-catalog-box')?.open) $('admin-catalog-box').close();
    for (const key of fields) $('event-'+key).value='';
  }
  return {select,lock,openMember,refresh(){
    if (!active) active=['overview','members','activities','catalog'].find(k=>$(k)&&!$(k).hidden)||'';
    if (!$('event-box')?.open && !$('admin-catalog-box')?.open) return load('',true);
  }};
}
