'use strict';
// 已登录工作台使用的接入层。只替换版本固定的源码片段，账号、活动、工作簿内容均不插入源码。
window.LiveDesk=(()=>{
  function swap(source,from,to) {
    const first=source.indexOf(from);
    if (first<0 || first!==source.lastIndexOf(from)) throw Error('工作台版本不匹配，请重新加载。'+from.slice(0,32));
    return source.replace(from,()=>to);
  }
  const hooks=[
    ["const {catalog,pages}=bundle;", "const {catalog,pages}=bundle;\nparent.LiveDesk.describe(catalog);"],
    ["frame.srcdoc=pages[id];", "frame.srcdoc=parent.LiveDesk.page(id,pages[id],book);"],
    ["revision++;dirty=true;showBookStatus();recovery.changed();",
     "revision++;dirty=true;showBookStatus();recovery.changed();book.onCommit?.();"],
    ["const recovery=createRecovery();", "const recovery=createRecovery();\n"+
     "book.acknowledge=label=>{dirty=false;opened=label;showBookStatus();};"],
    ["dirty?'有更改 · 关页前另存':opened","dirty?'已更改':opened"],
    ["const plan=()=>semesterPlan(get('term'),catalog.plan);",
     "const plan=()=>get('term')||get('calendar')?semesterPlan(get('term'),catalog.plan):"+
     "({weeks:[],slots:{},orgInfo:{},label:'尚无活动'});"],
    ["const titles=new Set(own.map(item=>norm(item.question)));\n    const samples=catalog.faq.filter(q=>!titles.has(norm(q.question)));\n    return [...own,...samples.map(q=>({...q,answer:'【示例，非正式规定】'+q.answer}))];","return own;"],
    ["const term=labelOf(book.get('term'));","const active=book.get('term'),term=active?.cloudId&&!active.deleted?active.slots[0].name:book.plan().label;"],
    ["const label=el('span',labelOf(book.get('term')),'termTag');",
     "const label=el('span',book.plan().label,'termTag');"],
    ["'当前为「'+labelOf(active)", "'当前为「'+(active||cal?labelOf(active):'未设置学期')"],
    ["const cal=book.get('calendar'),labels=past.map(p=>labelOf(p.term));",
     "const cal=book.get('calendar'),labels=past.map(p=>p.term||p.calendar?labelOf(p.term):'未设置学期');"],
    ["...changes,past:[currentTermData(),...past]", "...changes,past:Object.values(currentTermData()).some(x=>x!==null)?[currentTermData(),...past]:past"],
    ["当前为示例场地","请先配置场地"],
    ["内置示例保留，助手优先使用同题的自录答案。","保存后，问答助手即可使用这条答案。"],
    ["关闭前请将工作簿另存到 D 盘","重要数据请另存备份"],
    ["默认只在当前页暂存，可在「恢复」开启刷新保护。","后台活动自动更新，云同步状态请看顶栏。"],
    ["离开前点「另存工作簿」，在授权的 D 盘任务目录选一个新文件名。再次双击本页，用「打开工作簿」继续。勿用多个窗口并行登记。",
     "提交后自动保存，顶栏可查云同步进度。出现版本冲突时可下载保留的副本。请勿在多个窗口同时登记。"],
    ["内置排期为参考方案，示例问答、场地和单价均须核实。","管理员可查看已同步的完整工作簿。"],
    ["参考排期不是正式活动。","已发布的后台活动自动加入工作簿。"],
    ["document.addEventListener('DOMContentLoaded',()=>show(true));",
     "/* 由账号快照恢复。原标签页暂存仍可从恢复菜单打开。 */"],
    ["const schedule=v.schedule.split(","const schedule=v.schedule ? v.schedule.split("],
    ["return {time,title,detail:rest.join('|')};\n    });","return {time,title,detail:rest.join('|')};\n    }) : [{time:v.start.slice(11),title:v.name,detail:v.location}];"],
    ["notes:v.notes.split(", "notes:!v.notes?['请以活动通知为准。']:v.notes.split("],
    ["议程，每行填时间 | 标题 | 详情","议程（选填），每行填时间 | 标题 | 详情"],
    ["注意事项，每行一条","注意事项（选填），每行一条"],
    ["if([...edited].some(d=>d.open))return true;",
     "if([...edited].some(d=>d.open))return true;\n"+
     "    if(current==='training' && frame.cloudDefaults && doc.getElementById('topic')?.value) return ['topic','date','instructor','participants','feedback'].some(id=>doc.getElementById(id)?.value!==(frame.cloudDefaults[id]||''));"],
    ["const e=child.readEvent();\n    add(", "const e=child.readEvent();\n    if(!e.name)throw Error('请先编辑并保存活动。');\n    add("],
    ["当前使用示例场地。","请先配置场地。"],
    ["const data=book.get(key),active=data.events.find","if(!book.get(key))throw Error('请先新建预算活动。');\n    const data=book.get(key),active=data.events.find"],
    ["const q=child.readQuote(),s=book.get('estimate');","const q=child.readQuote(),s=book.get('estimate'); if(!s)throw Error('请先添加费用项目。');"],
    ["初始单价与用量为示例，需逐项核实。","单价与用量需逐项核实。"],
    ["保存到授权的 D 盘任务目录","保存到安全位置"]
  ];
  function prepare(source) {
    // 嵌入的 19 份原始页面和校验器始终与基线相同。
    const start=source.indexOf('<script type="application/json" id="bundle">');
    const end=source.indexOf('</script>',start);
    if (start<0 || end<0) throw Error('工具目录不完整。');
    let outer=source.slice(0,start)+'<!--LIVE_BUNDLE-->'+source.slice(end);
    for (const [from,to] of hooks) outer=swap(outer,from,to);
    return outer.replace('<!--LIVE_BUNDLE-->',()=>source.slice(start,end));
  }
  function describe(catalog) {
    const hints={
      calendar:'后台活动会自动显示。自办活动请先打开「学期与场次」，再登记报名或签到。',
      event:'查看后台通知，或点「编辑活动」制作本地活动页，核对后导出或打印。',
      room:'点「配置场地」登记房间和容量，按日期选择空档预约。',
      estimate:'按实际人数、单价和数量添加费用项目，核实后可转为预算。',
      ledger:'在正式账本登记借还。申请获批的设备借单可办理归还，领用明细单独列出。'
    };
    for (const t of catalog) if (hints[t.id]) t.how=hints[t.id];
  }
  // 只有在缺少必要配置时才使用空白页。按钮复用原有建期、切换和配置表单。
  function empty(title,tip,action) {
    return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<style>:root{color-scheme:light dark}body{margin:0;background:#f6f8fc;color:#152941;font:16px/1.7 system-ui,sans-serif}'+
      'main{margin:clamp(24px,10vh,112px) auto;padding:24px;max-width:30em;text-align:center}h1{font-size:23px;margin:14px 0 0}'+
      'p{margin:8px 0 22px;color:#495d78}button{background:#0759c6;color:white;font:inherit;font-weight:600;border:none;border-radius:12px;padding:10px 24px;cursor:pointer}'+
      'svg{color:#1463c9;width:48px;height:48px}@media(prefers-color-scheme:dark){body{background:#101926;color:white}p,svg{color:#bccee5}}</style>'+
      '<body><main><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><rect x="6" y="9" width="36" height="33" rx="7"/><path d="M6 19h36M16 5v8M32 5v8M24 25v11M19 30h10"/></svg>'+
      '<h1 id="title">'+title+'</h1><p>'+tip+'</p><button id="begin">'+action+'</button></main>'+
      '<script>document.getElementById("begin").onclick=()=>Array.from(parent.document.getElementById("actions").querySelectorAll("button")).find(b=>b.textContent==="'+action+'").click();<\/script></body></html>';
  }
  function page(key,html,book) {
    if ((key==='calendar'||key==='dashboard')&&!book.get('calendar'))
      return empty(key==='calendar'?'还没有活动':'暂无报名与签到数据',
        '后台发布后，活动会自动出现在这里。也可以新建学期和首场活动，或切换到已有的学期。','学期与场次');
    if (key==='room'&&!book.get('rooms')&&!book.get('room')?.length)
      return empty('先添加可预约的场地','填写场地编号、名称和容量，保存后就能选择日期和时段。','配置场地');
    const change=(from,to)=>{html=swap(html,from,to);};
    if (key==='event') {
      change('else loadJSON(byId("event-data").textContent);',`else if (!window.desk) loadJSON(byId("event-data").textContent);
else {
  current={sample:false,name:'',category:'',description:'',start:'',end:'',location:'',capacity:'',registration:'',schedule:[],notes:[]};
  put('name','还没有活动');
  put('description','点击上方「编辑活动」填写时间和地点，或打开已有的活动 JSON。');
  byId('print').disabled=true;
  document.body.classList.add('awaiting-event');
}`);
      change('  const {start, end} = validate(event);',
        "  const {start, end} = validate(event);\n  document.body.classList.remove('awaiting-event'); byId('print').disabled=false;");
      change('</head>','<style>.awaiting-event .timer,.awaiting-event .details,.awaiting-event .facts,.awaiting-event #eyebrow,.awaiting-event #save,.awaiting-event .overview>div:not(.hero){display:none!important}</style></head>');
    }
    if (key==='budget') {
      change("if (previous === null && !blocked) save();\n  else storageStatus(blocked);","storageStatus(blocked);");
      change("    $('eventName').textContent = e.name;",`    const initial=previous===null;
    $('eventName').textContent=initial?'尚未创建活动':e.name;
    $('editEvent').hidden=initial||!!e.cloudId;
    $('switchEvent').disabled=initial;
    $('addItem').disabled=initial;
    $('printBtn').disabled=initial;`);
      change("$('eventDate').textContent = dateLabel(e.date);","$('eventDate').textContent = initial?'点击「新建活动」开始登记收支':dateLabel(e.date);");
      change("    $('scope').textContent = narrowed ?",`    if (previous===null) {
      $('emptyText').textContent='请先创建预算活动';
      $('emptyAction').textContent='新建活动';
    }
    $('scope').textContent = narrowed ?`);
      change("() => active().items.length ? clearAndDraw() : openItem()", "() => previous===null ? openEvent(false) : active().items.length ? clearAndDraw() : openItem()");
      change("      data.events.unshift({id,name,date,sample:false,items:[]});","      if(previous===null)data.events=[];\n      data.events.unshift({id,name,date,sample:false,items:[]});");
      change("if (data.events.length>1) row.append","if (data.events.length>1 && (!e.cloudId||e.deleted)) row.append");
    }
    if (key==='estimate') {
      change('value="30"','value="1"');
      change("恢复当前活动类型的默认项目、单价和数量","载入示例数据（替换当前类型的明细）");
      change('let persons = 30;', 'let persons = 1;');
      change('drafts.set(kind, categories.slice','if (!reset) drafts.set(kind, []);\n      else drafts.set(kind, categories.slice');
      change("      desk.set('estimate',","      if (savedQuote || items.length || persons!==1 || desk.get('estimate')) desk.set('estimate',");
      html=html.replaceAll('重置明细','载入示例数据').replace('默认人数、用量和单价均为示例。请按实际询价核对。','请填写实际人数和询价结果。示例单价不能作为报销依据。');
    }
    if (key==='faq') {
      change('内置问答标为示例，实际安排以正式通知为准。','点「维护问答」录入核实过的问题和答案。');
      change('内置示例不代表实际规则。自录问答请由负责人核实。','自录问答请由负责人核实。');
      change('"没有找到相关问题"','faqs.length?"没有找到相关问题":"还没有问答，点击上方「维护问答」添加"');
    }
    if (key==='bot') {
      change('输入关键词查找问题库。内置示例不代表正式规定。','输入关键词查找工作簿中的问答。无匹配时会记入待核，点「答复待核」补充答案。');
      change('仅在本机匹配问题库和自录问答，不联网。内置条目均为示例，正式规则请核对通知。','仅检索工作簿中的问答。请联系负责人核实规则。');
      change("  $('menu').onclick=", "  $('menu').disabled=!bank.length;\n  $('menu').onclick=");
    }
    if (key==='maintenance') change('\npersist();\nrender();',"\nif (canWrite) $('saveStatus').textContent=devices.length?'已载入':'请先添加设备';\nrender();");
    if (key==='inventory') change('      items = [];\n      persist();','      items = [];\n      storageStatus();');
    if (key==='layout') {
      change('function blank(name="工创展厅")','function blank(name="未命名场地")');
      change("    desk.storage.setItem('desk.layout',Layout.toJSON(plan));","    if (desk.get('layout') || Layout.toJSON(plan)!==Layout.toJSON(Layout.blank())) desk.storage.setItem('desk.layout',Layout.toJSON(plan));");
      html=html.replaceAll('恢复示例','载入示例数据');
    }
    if (key==='ledger') {
      change('</main>', '<section id="issue-log" hidden><h2>物资领用</h2></section></main>');
      change("const books = {demo:", `const issueLog=document.getElementById('issue-log');
for (const row of desk.get('ledger')?.issues||[]) {
  const line=document.createElement('p');
  line.textContent=row.on+' · '+row.name+' × '+row.qty+' · '+row.purpose;
  issueLog.append(line);
  issueLog.hidden=false;
}
const books = {demo:`);
      change('</head>', '<style>#issue-log{background:var(--gc-paper);border-radius:18px;margin:18px 0;padding:20px;overflow-wrap:anywhere}#issue-log h2{font-size:18px}#issue-log p{padding:12px 0;border-top:1px solid var(--gc-well)}</style></head>');
      change("      raw=JSON.stringify(next);\n      desk.storage.setItem(prefix+name,raw);","      if(name==='demo'){raw=JSON.stringify(next);desk.storage.setItem(prefix+name,raw);}");
      change("    desk.storage.setItem(prefix+'active',name);","    if(name==='demo'||desk.storage.getItem(prefix+'active')) desk.storage.setItem(prefix+'active',name);");
      change('含演示记录，可试用借出与归还','载入示例数据，试用借出与归还');
    }
    if (key==='signin') html=html.replaceAll('填入示例','载入示例数据');
    if (key==='lost') html=html.replaceAll('查看示例台账','载入示例数据');
    if (key==='cert') {
      change("  desk.set('cert',{rows,index,current,fields:", "  if (rows.length || savedCert || desk.get('cert') || certReady) desk.set('cert',{rows,index,current,fields:");
      change("const savedCert=desk.get('cert');","let certReady=false; const savedCert=desk.get('cert');");
      change("list(); select(index);\n})();", "list(); select(index); certReady=true;\n})();");
    }
    if (key==='schedule') {
      change("\nsave();\nrender();", "\nif (desk.get('schedule') || blockedStorage) save(); else $('saveState').textContent='请先建组';\nrender();");
      // 保留课包时长和旧占用编号，只在主动查看参考安排时显示建议。
      change("const [name,len,goal]=lessons[k-1];","const [,len]=lessons[k-1],name='第 '+k+' 周带练',goal='请核对日期，添加小组后登记成员代号。';");
      change('<details open><summary>第 ', '<details><summary>查看课包参考安排 · 第 ');
      html=html.replace(/原日历 [^<]+ 分钟<\/span>/,'请登记实际占用时段</span>');
    }
    return html;
  }
  function member(source) {
    // 首页由成员模式接管。工具栏只保留个人绘图、估算与工作簿操作。
    let s=swap(source,"    add('转为预算',makeBudget);","");
    s=swap(s,"function actions(k){","function actions(k){ if(!catalog.some(t=>t.id===k)) return parent.MemberDesk.denied();");
    s=swap(s,"  const t=catalog.find(t=>t.id===id);",`  if(id&&!catalog.some(t=>t.id===id)){
      parent.MemberDesk.denied();
      return;
    }
    const t=catalog.find(t=>t.id===id);`);
    s=swap(s,"parent.LiveDesk.describe(catalog);","parent.LiveDesk.describe(catalog); catalog.find(t=>t.id==='estimate').how='按实际人数与询价试算。';");
    s=swap(s,">全部工具</button>",">返回主页</button>");
    s=swap(s,'</head>','<style>#home,#help{display:none!important}</style></head>');
    return s;
  }
  return Object.freeze({prepare,page,describe,member});
})();
