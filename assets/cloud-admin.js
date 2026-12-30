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

function setupCloudAdmin(verify,applications) {
  const $=id=>document.getElementById(id), api=window.Account;
  const {el,code,brief,stamp,download}=CloudView;
  let picked=null;
  let active='', version=0, reading=0, accounts=[], snapshot=null, model=null, page=0, editing=null;
  const action=(title,fn,cls='text-action')=>{
    const b=el('button',title,cls);
    b.type='button'; b.onclick=fn; return b;
  };
  function say(id,message='',bad=false) {
    const box=$(id);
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
  function clearBook(message='选择成员查看记录。') {
    reading++;
    picked=snapshot=model=null;
    applications?.member(null);
    $('book-content').hidden=true;
    $('book-empty').hidden=false;
    $('book-empty').textContent=message;
    $('book-owner').textContent=$('book-time').textContent=$('book-note').textContent='';
    for (const id of ['book-metrics','book-records','book-pages','book-category']) $(id).replaceChildren();
    $('book-keyword').value='';
    $('book-download').disabled=false;
  }
  function roster() {
    const query=$('book-search').value.trim().toLowerCase();
    const matches=accounts.filter(row=>row.email.toLowerCase().includes(query));
    const synced=accounts.filter(r=>r.synced_at).length;
    $('books-count').textContent='共 '+accounts.length+' 人 · 已同步 '+synced+' · 未同步 '+(accounts.length-synced)+
      (query?' · 匹配 '+matches.length+' 人':'');
    const list=$('books-list');
    list.replaceChildren();
    for (const row of matches) {
      const b=action('',()=>read(row),'book-pick');
      b.append(el('b',row.email),el('small',(row.enabled?'':'已停用 · ')+(row.synced_at?'最近同步 '+stamp(row.synced_at):'尚未同步')));
      b.setAttribute('aria-pressed',String(picked===row.user_id));
      list.append(b);
    }
    if (!matches.length) list.append(el('p',accounts.length?'没有匹配账号。':'还没有成员。成员注册后会显示在这里。','center-empty'));
  }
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
    clearBook('正在读取工作簿…');
    picked=row.user_id;
    applications?.member(row);
    roster();
    if (!row.synced_at) {
      $('book-empty').textContent=row.email+' 尚未同步。成员打开工作台并提交更改后，记录会自动同步到这里。';
      return;
    }
    const ticket=reading;
    try {
      const data=await api.adminWorkbook(row.user_id);
      if (ticket!==reading) return;
      if (!data || data.user_id!==row.user_id) return clearBook('记录已变更，请刷新列表。');
      snapshot=data;
      row.synced_at=data.synced_at;
      roster();
      $('book-owner').textContent=row.email;
      $('book-time').textContent='同步于 '+stamp(snapshot.synced_at);
      $('book-content').hidden=false;
      $('book-empty').hidden=true;
      try { model=cloudRecords(data.workbook); }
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
    const query=$('book-search').value.trim().toLowerCase();
    if (picked && !accounts.some(row=>row.user_id===picked && row.email.toLowerCase().includes(query))) clearBook();
    roster();
  };
  $('book-category').onchange=$('book-keyword').oninput=()=>records();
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
    const todayBeijing=new Date(Date.now()+28800000).toISOString().slice(0,10);
    for (const key of fields) $('event-'+key).value=row?.[key]??(key==='day'?todayBeijing:'');
    syncEventHint();
    $('event-heading').textContent=row?'编辑活动':'发布活动';
    $('event-source').textContent=row?code(row)+' · 保存后成员工作簿将自动更新，已登记的名单和收支保留。':'每场活动使用固定编号。活动时间按北京时间填写，结束须在当日。';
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
      await load('已'+(editing?'更新':'发布')+'「'+row.name+'」。');
    } catch(e) { if (active==='activities') problem('event-error',e); }
    finally {btn.disabled=$('event-cancel').disabled=false;}
  };
  $('event-box').addEventListener('cancel',e=>{if ($('event-save').disabled) e.preventDefault();});
  async function remove(row,button) {
    if (!window.confirm('删除「'+row.name+'」？成员将不再看到发布项，已登记的记录保留并标注为已删除。')) return;
    button.disabled=true;
    try {
      await api.deleteActivity(row.id,row.revision);
      if (active==='activities') await load('已删除「'+row.name+'」。');
    } catch (e) {if (active==='activities') problem('events-notice',e);}
    finally {button.disabled=false;}
  }
  function events(rows) {
    const list=$('events-list');
    list.replaceChildren();
    for (const row of rows) {
      const card=el('article','','event-card'), info=el('div'), buttons=el('div','','row-actions');
      const source=el('p',code(row)+' · 第 '+row.revision+' 版 · 更新于 '+stamp(row.updated_at),'fine');
      source.title=row.id;
      info.append(el('h3',row.name),el('p',brief(row)+'（北京）','event-brief'),source);
      if (row.description) info.append(el('p',row.description,'prose'));
      const del=action('删除',()=>remove(row,del),'text-action danger');
      buttons.append(action('编辑',()=>edit(row)),del);
      card.append(info,buttons);list.append(card);
    }
    if (!rows.length) list.append(el('p','还没有活动。点击「发布活动」后，成员的工作台会自动接收。','center-empty'));
  }
  async function directory() {
    const [users,stamps]=await Promise.all([api.list(),api.adminWorkbooks()]);
    const times=new Map(stamps.map(row=>[row.user_id,row.synced_at]));
    return users.filter(u=>u.role==='member'||times.has(u.id)).map(({id,email,enabled})=>({
      user_id:id,email,enabled,synced_at:times.get(id)??null
    })).sort((a,b)=>(b.synced_at||'').localeCompare(a.synced_at||'')||a.email.localeCompare(b.email));
  }
  async function load(message='',background=false) {
    const members=active==='members';
    if (!members && active!=='activities') return;
    const ticket=++version, type=members?'books':'events';
    const button=$(type+'-refresh'), box=type+'-notice';
    button.disabled=true;
    if (!background) say(box);
    try {
      const rows=await (members?directory():api.activities());
      if (ticket!==version) return;
      if (members) {
        const selected=rows.find(r=>r.user_id===picked);
        const prior=accounts.find(r=>r.user_id===picked);
        accounts=rows;
        if (!selected) clearBook();
        roster();
        if (selected && (!background||prior?.synced_at!==selected.synced_at)) await read(selected);
      } else events(rows);
      if (message || $(box).classList.contains('bad')) say(box,message);
    } catch (e) { if (ticket===version) {if (!background) clearBook(); problem(box,e);} }
    finally { if (ticket===version) button.disabled=false; }
  }
  $('events-refresh').onclick=$('books-refresh').onclick=()=>load();
  function updateDirectory() {
    if (active==='members' && !document.hidden && !$('books-refresh').disabled) load('',true);
  }
  addEventListener('storage',e=>{
    if (api.mode==='demo' && e.key?.includes(':workbook:')) updateDirectory();
  });
  setInterval(updateDirectory,15000);
  function select(key) {
    version++;
    active=key;
    clearBook();
    accounts=[];
    $('book-search').value='';
    $('books-list').replaceChildren();
    $('events-list').replaceChildren();
    $('books-count').textContent='';
    say('books-notice');say('events-notice');
    return load();
  }
  function lock() {
    select('');
    editing=null;
    if ($('event-box').open) $('event-box').close();
    for (const key of fields) $('event-'+key).value='';
  }
  return {select,lock,refresh(){
    if (!active) active=['members','activities'].find(k=>!$(k).hidden)||'';
    if (!$('event-box').open) return load('',true);
  }};
}
