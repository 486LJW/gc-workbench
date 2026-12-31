'use strict';
/* 仅公开账号操作。演示记录与 Supabase 会话使用不同的存储命名空间。 */
window.Account = (() => {
  const cfg = window.GC_CONFIG;
  const url = String(cfg?.url || '').trim().replace(/\/+$/, '');
  const key = String(cfg?.anonKey || '').trim();
  function publicKey() {
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
    try {
      const parts = key.split('.');
      return parts.length === 3 && JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon';
    } catch { return false; }
  }
  const demo = cfg?.url === '' && cfg?.anonKey === '';
  const live = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && publicKey();
  const mode = demo ? 'demo' : live ? 'live' : 'error';
  const prefix = 'gc.center.v1:' + location.pathname.replace(/[^/]*$/, '') + ':' + (demo ? 'demo' : url);
  const sessionKey = prefix + ':session';
  const usersKey = prefix + ':users';
  const tasksKey = prefix + ':tasks';
  const activitiesKey = prefix + ':activities';
  const catalogKey = prefix + ':catalog';
  const adminWorkbenchKey = prefix + ':admin-workbench';
  const bookKey = id => prefix + ':workbook:' + id;
  const eventKey = prefix + ':logout';
  // 同一来源的不同 Pages 子目录，或演示切换为正式项目，也不能复用上一个账号的暂存。
  const ownerKey = 'gc.center.v1:book-owner';
  const recoveryKey = 'gc.desk.tab.v1:srcdoc';
  const adminId = 'demo-admin';
  const schoolId = 'demo-school';
  const clean = v => String(v).trim().toLowerCase();
  const normMap = {'\u3000':' ','\uFF0D':'-','\u2014':'-','\u2013':'-','\u2010':'-','\u2011':'-','\u2012':'-','\u2015':'-','\uFF3F':'_','\uFF0E':'.','\u00B7':'.'};
  const normKey = v => String(v ?? '').normalize('NFKC').replace(/[\u3000\uFF0D\u2014\u2013\u2010\u2011\u2012\u2015\uFF3F\uFF0E\u00B7]/g, ch => normMap[ch] || ch).replace(/\s+/g, '').toLowerCase();
  const normAsset = v => normKey(v).toUpperCase();
  const hasInvisible = v => /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/.test(String(v ?? ''));
  const now = () => new Date().toISOString();
  const bjMs = s => Date.parse(s + ':00+08:00');
  class AccountError extends Error {
    constructor(message,code='input') { super(message); this.code = code; }
  }
  function fail(message,code) { throw new AccountError(message,code); }
  function message(error) {
    return error instanceof AccountError ? error.message : '操作未完成。请检查站点存储权限和网络后重试。';
  }
  const taskErrors = new Map([
    ['GC_WORKBENCH_MISSING','管理员完整工作台载荷尚未配置，请确认数据库已导入载荷。'],
    ['GC_WORKBENCH_INPUT','工作台载荷格式或校验值无效。'],
    ['GC_ENROLL_STATE','名额或报名状态已变化。仅活动开始前 30 分钟至结束前的正式席位可以签到。'],
    ['GC_ENROLL_ENDED','活动已结束，无法报名。'],
    ['GC_ENROLL_REMOVED','你已被管理员移出该场活动，无法自行重新报名。'],
    ['GC_ENROLL_CANCEL_LOCKED','活动已开始或已结束，不能取消报名。'],
    ['GC_ENROLL_CHECK_WINDOW','仅活动开始前 30 分钟至活动结束前开放签到。'],
    ['GC_RESOURCE_INPUT','请核对资产编号和名称，结束须晚于开始与当前时间。'],
    ['GC_RESOURCE_WINDOW','起始时间超出允许范围（预约限提前 30 天内，借用限 24 小时内，且不可早于当前 15 分钟）。'],
    ['GC_RESOURCE_DURATION','单次时长超出上限（设备预约最长 8 小时，仪器借用最长 7 天）。'],
    ['GC_RESOURCE_QUOTA','已达到同时占用配额上限（预约最多 3 项，借用最多 2 项），请先办结已有记录。'],
    ['GC_RESOURCE_LOAN','当前存在逾期未还仪器，请先归还后再登记新的借用。'],
    ['GC_RESOURCE_BUSY','此编号在所选时段已被占用或已达可借数量上限（含逾期未还），请换时段或联系负责人。'],
    ['GC_RESOURCE_UNPUBLISHED','该设备或仪器未在管理员发布清单中（或已停用/删除），只能从已发布清单中选择。'],
    ['GC_RESOURCE_RULE','所选时段不符合管理员设置的可预约时段规则，请调整时间后重试。'],
    ['GC_RESOURCE_STATE','没有可操作的记录，请刷新后核对。'],
    ['GC_CATALOG_INPUT','请核对资产编号、名称、时段、时长上限、数量与规则说明。'],
    ['GC_CATALOG_DUPLICATE','该资产编号已存在于发布清单中，请勿重复发布或直接编辑原条目。'],
    ['GC_CATALOG_CONFLICT','该发布条目已被修改或删除，请刷新后重新核对。'],
    ['GC_NOTICE_STATE','请检查公告内容或刷新后重试。'],
    ['GC_APPLY_INPUT','请检查必填项、日期和时段。数量须为正整数，金额须大于零且至多两位小数。'],
    ['GC_APPLY_CONFLICT','记录已更新或无权操作，本次未更改。请重新核对状态。'],
    ['GC_APPLY_QUOTA','已达到个人申请配额上限（草稿与待审批各最多 20 项），请清理或等待审批后再试。'],
    ['GC_RATE_LIMIT','操作过于频繁，已触发账号频率限制，请稍后再试。'],
    ['GC_ROOM_CONFLICT','该场地同时段已有获批预约，本次未更改。请核对地点和时间。'],
    ['GC_BOOK_INPUT','请同步有效的工作簿，原始 JSON 不能超过 4 MiB。'],
    ['GC_BOOK_CONFLICT','云端已更新，将自动重新核对版本。'],
    ['GC_ACTIVITY_INPUT','请核对活动名称、日期、场地、名额及北京时间。结束时间须晚于开始时间。'],
    ['GC_ACTIVITY_DUPLICATE','同日期同场地存在时段重叠的活动，请核对地点或时间。'],
    ['GC_ACTIVITY_CONFLICT','此活动已被修改或删除。请刷新并重新核对。'],
    ['GC_TASK_INPUT','请填写标题（最多 80 字）、说明（最多 2000 字）和有效截止时间。'],
    ['GC_TASK_DUE','截止时间须晚于当前时间。'],
    ['GC_TASK_TARGETS','请至少选择一名已启用的普通成员。若名单已变化，请重新打开发布窗口。'],
    ['GC_TASK_CLOSED','任务已撤回、已结束或不在你的任务列表中。'],
    ['GC_TASK_DONE','已经提交过此任务，不能重复提交。'],
    ['GC_TASK_NOTE','完成说明最多 1000 字。'],
    ['GC_TASK_CONFLICT','发布内容已变化，请刷新列表核对后再发布。'],
    ['GC_ROLE_INPUT','只能将非管理员账号设置为普通成员或学校审批人。']
  ]);
  function taskError(code) { fail(taskErrors.get(code),code); }
  function checkConfig() {
    if (mode === 'error') fail('后端配置缺失或无效。请核对项目地址和公开密钥。','config');
  }
  function readSession() {
    checkConfig();
    try { return JSON.parse(sessionStorage.getItem(sessionKey)); }
    catch { fail('无法读取会话，请允许此站点使用标签页存储。','storage'); }
  }
  function reset() {
    sessionStorage.removeItem(sessionKey);
    // srcdoc 的 pathname 为 srcdoc。防止共用设备上后一个账号恢复前一个账号的工作簿。
    if (sessionStorage.getItem(ownerKey)?.startsWith(prefix + ':')) {
      sessionStorage.removeItem(recoveryKey);
      sessionStorage.removeItem(ownerKey);
    }
  }
  function saveSession(value) {
    const owner = sessionStorage.getItem(ownerKey);
    const identity = prefix + ':' + value.id;
    if (owner !== identity) sessionStorage.removeItem(recoveryKey);
    sessionStorage.setItem(ownerKey,identity);
    sessionStorage.setItem(sessionKey,JSON.stringify(value));
  }
  function credentials(email,password,registering=false) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254) fail('请填写有效的邮箱地址。');
    if (!password || password.length>128 || (registering && password.length<8)) fail('注册密码请使用 8 至 128 个字符。');
  }
  // 演示没有可信服务器。只用于同一浏览器验证界面，无真实权限保证。
  function records() {
    const raw = localStorage.getItem(usersKey);
    if (raw) return JSON.parse(raw);
    const users = [newUser(adminId,'admin@example.invalid','admin')];
    write(users);
    return users;
  }
  function newUser(id,email,role) {
    return {id,email,role,created_at:now(),enabled:true,version:1,opens:0,last_opened:null,summary:null,shared_at:null};
  }
  function write(users) { localStorage.setItem(usersKey,JSON.stringify(users)); }
  function realSummary(userId) {
    const data = service();
    const apps = applications();
    const acts = new Map(localActivities().map(a => [a.id, a]));
    let registrations = 0, attendance = 0, trainings = 0;
    for (const e of data.events) {
      if (e.user_id !== userId || e.cancelled_at) continue;
      registrations++;
      if (e.checked_at) {
        attendance++;
        const name = acts.get(e.activity_id)?.name || e.snapshot?.name || '';
        if (/培训|带练/.test(name)) trainings++;
      }
    }
    let equipment = data.resources.filter(r => r.user_id === userId).length;
    for (const a of apps) {
      if (a.user_id !== userId || a.status !== 'approved') continue;
      if (a.kind === 'training') trainings++;
      if (a.kind === 'equipment') equipment++;
    }
    return {registrations, attendance, trainings, equipment};
  }
  function visible(row) {
    const {id,email,role,created_at,enabled,opens,last_opened,shared_at} = row;
    return {id,email,role,created_at,enabled,opens,last_opened,summary:realSummary(id),shared_at:shared_at||last_opened};
  }
  async function verifier(password,salt) {
    if (!globalThis.crypto?.subtle) fail('演示密码校验需要 HTTPS 或本地安全环境。');
    const bytes = new TextEncoder();
    const material = await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits']);
    const result = await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes.encode(salt),iterations:600000,hash:'SHA-256'}, material,256);
    return Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
  }
  function localActor(users,admin=false) {
    const s = readSession();
    const row = users.find(r=>r.id===s?.id);
    if (!row || !row.enabled || row.version!==s.version) {
      reset();
      fail(row && !row.enabled ? '账号已停用，请联系管理员。' : '请先登录。',row && !row.enabled?'disabled':'login');
    }
    if (admin && row.role!=='admin') fail('此账号没有管理权限。','forbidden');
    return row;
  }
  function localNonSchool(users) {
    const row = localActor(users);
    if (row.role==='school') fail('此操作不对学校审批角色开放。','forbidden');
    return row;
  }
  function localSchool(users) {
    const row = localActor(users);
    if (row.role!=='school') fail('此操作仅限学校审批角色。','forbidden');
    return row;
  }
  function localReviewer(users) {
    const row = localActor(users);
    if (row.role!=='admin' && row.role!=='school') fail('此账号没有审批权限。','forbidden');
    return row;
  }
  function localTarget(users,id) {
    const actor=localActor(users,true);
    const row=users.find(r=>r.id===id);
    if (!row || row.role==='admin' || actor.id===id) fail('只能管理其他普通账号或学校审批账号。');
    return row;
  }

  // Supabase Auth 与 PostgREST。没有外部 SDK、动态脚本或客户端管理员凭据。
  async function request(path,body,token) {
    checkConfig();
    if (!live) fail('未连接后端。');
    const headers = {apikey:key,'Content-Type':'application/json'};
    if (token) headers.Authorization = 'Bearer '+token;
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),15000);
    let response, result;
    try {
      response = await fetch(url+path,{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal,
        cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
      const text = await response.text();
      result = text ? JSON.parse(text) : null;
    } catch { fail('无法连接 Supabase。请检查网络与后端配置后重试。','network'); }
    finally { clearTimeout(timer); }
    if (response.ok) return result;
    const code = result?.error_code || result?.code;
    if (taskErrors.has(result?.message)) taskError(result.message);
    if (code==='user_banned' || result?.message==='GC_DISABLED') fail('账号已停用，请联系管理员。','disabled');
    if (code==='email_not_confirmed') fail('请先在邮箱确认注册，再回来登录。');
    if (code==='user_already_exists' || code==='email_exists') fail('邮箱已注册，请直接登录。');
    if (code==='weak_password') fail('密码不符合项目要求，请使用更强的密码。');
    if (response.status===429) fail('尝试次数过多，请稍后再试。');
    if (result?.message==='GC_FORBIDDEN') fail('此账号没有管理权限。','forbidden');
    if (result?.message==='GC_TARGET') fail('账号已变化或受保护，请刷新后再操作。');
    if (path.includes('grant_type=password') && response.status===400) fail('邮箱或密码不正确。');
    if (path.includes('grant_type=refresh_token') || (token && response.status===401)) fail('登录已过期，请重新登录。','login');
    if (path.startsWith('/auth/v1/signup')) fail('注册未完成，请检查邮箱、密码和项目的注册设置。');
    fail('后端请求未完成，请检查项目配置、表结构和权限。','backend');
  }
  function tokens(result,id) {
    const uid=result?.user?.id || id;
    if (!uid || (id && uid!==id) || !result?.access_token || !result.refresh_token) fail('未能确认登录状态。','login');
    return {id:uid,access:result.access_token,refresh:result.refresh_token,
      expires:Number(result.expires_at || Date.now()/1000+Number(result.expires_in || 3600))};
  }
  let refreshing;
  async function currentToken() {
    const s=readSession();
    if (!s) fail('请先登录。','login');
    if (s.expires>Date.now()/1000+60) return s.access;
    if (!refreshing) {
      refreshing=request('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh}).then(result=>{
        if (readSession()?.refresh!==s.refresh) fail('登录状态已变化。','login');
        const next=tokens(result,s.id);
        saveSession(next);
        return next.access;
      }).finally(()=>{refreshing=null;});
    }
    return refreshing;
  }
  async function rpc(name,body={}) {
    try { return await request('/rest/v1/rpc/'+name,body,await currentToken()); }
    catch (e) {
      if (['login','disabled'].includes(e.code)) reset();
      throw e;
    }
  }
  async function register(email,password) {
    checkConfig();
    email=clean(email);
    credentials(email,password,true);
    if (demo) {
      if (!globalThis.crypto?.randomUUID) fail('请从 HTTPS 或本机 localhost 站点打开演示。');
      const row = newUser(crypto.randomUUID(),email,'member');
      row.salt=crypto.randomUUID();
      row.verifier=await verifier(password,row.salt);
      const users=records();
      if (users.some(r=>r.email===email)) fail('该邮箱已注册，请直接登录。');
      write([...users,row]);
      return 'registered';
    }
    const back=new URL('login.html',location.href);
    const result=await request('/auth/v1/signup?redirect_to='+encodeURIComponent(back.href),{email,password});
    if (result?.access_token) {
      await request('/auth/v1/logout?scope=local',{},result.access_token);
      return 'registered';
    }
    return 'confirm';
  }
  async function login(email,password) {
    checkConfig();
    email=clean(email);
    credentials(email,password);
    if (demo) {
      const saved=records().find(r=>r.email===email && (r.role==='member' || r.role==='school'));
      if (!saved || await verifier(password,saved.salt)!==saved.verifier) fail('邮箱或密码不正确。');
      const row=records().find(r=>r.id===saved.id);
      if (!row?.enabled) fail('账号已停用，请联系管理员。','disabled');
      saveSession({id:row.id,version:row.version});
      return visible(row);
    }
    const s=tokens(await request('/auth/v1/token?grant_type=password',{email,password}));
    const row=await request('/rest/v1/rpc/gc_me',{},s.access);
    if (!row || row.id!==s.id || !row.enabled) fail('账号不可用，请联系管理员。','disabled');
    saveSession(s);
    return row;
  }
  function demoAdmin() {
    if (!demo) fail('演示入口未启用。','forbidden');
    if (readSession()) fail('请先退出当前账号。','forbidden');
    const row=records().find(r=>r.id===adminId && r.role==='admin' && r.enabled);
    if (!row) fail('演示管理员不可用。');
    saveSession({id:row.id,version:row.version});
    return visible(row);
  }
  function demoSchool() {
    if (!demo) fail('演示入口未启用。','forbidden');
    if (readSession()) fail('请先退出当前账号。','forbidden');
    const users=records();
    let row=users.find(r=>r.id===schoolId);
    if (!row) {
      row=newUser(schoolId,'school@example.invalid','school');
      write([...users,row]);
    }
    if (!row.enabled || row.role!=='school') fail('演示学校审批账号不可用。');
    saveSession({id:row.id,version:row.version});
    return visible(row);
  }
  async function me() {
    const s=readSession();
    if (!s) return null;
    if (demo) return visible(localActor(records()));
    const row=await rpc('gc_me');
    if (!row || row.id!==s.id || !row.enabled) {
      reset();
      fail('账号已停用或不存在，请联系管理员。','disabled');
    }
    return row;
  }
  async function logout() {
    const s=readSession();
    reset();
    try { if (s) localStorage.setItem(eventKey,JSON.stringify({id:s.id,at:Date.now()})); } catch { /* 标签页已退出 */ }
    if (live && s) await request('/auth/v1/logout?scope=local',{},s.access);
  }
  function observe(callback) {
    addEventListener('storage',e=>{
      if (e.key===eventKey && e.newValue) {
        try {
          if (JSON.parse(e.newValue).id===readSession()?.id) {
            reset();
            callback();
          }
        } catch { /* 忽略损坏的跨页事件 */ }
      } else if (demo && (e.key===usersKey || e.key===tasksKey || e.key===activitiesKey || e.key===catalogKey || e.key===applicationKey || e.key===serviceKey || e.key?.includes(':workbook:') || e.key===null)) callback();
    });
    addEventListener('pageshow',e=>{ if (e.persisted) callback(); });
    document.addEventListener('visibilitychange',()=>{ if (!document.hidden) callback(); });
    setInterval(()=>{ if (!document.hidden) callback(); },45000);
  }
  async function list() {
    checkConfig();
    if (demo) {
      const users=records();
      localActor(users,true);
      return users.map(visible).reverse();
    }
    const all=[];
    for (;;) {
      const rows=await rpc('gc_accounts',{p_offset:all.length});
      if (!Array.isArray(rows)) fail('未能读取账号列表。');
      all.push(...rows);
      if (rows.length<100) return all;
    }
  }
  async function setEnabled(id,enabled) {
    checkConfig();
    if (typeof enabled!=='boolean') fail('请选择账号状态。');
    if (!demo) return rpc('gc_set_enabled',{p_user:id,p_enabled:enabled});
    const users=records(),row=localTarget(users,id);
    row.enabled=enabled;
    row.version++;
    write(users);
  }
  async function setRole(id,role) {
    checkConfig();
    role=String(role??'').trim().toLowerCase();
    if (!['member','school'].includes(role)) taskError('GC_ROLE_INPUT');
    if (!demo) return rpc('gc_set_role',{p_user:id,p_role:role});
    const users=records(),row=localTarget(users,id);
    row.role=role;
    row.version++;
    write(users);
    return {id:row.id,email:row.email,role:row.role,enabled:row.enabled};
  }
  async function remove(id) {
    checkConfig();
    if (!demo) return rpc('gc_delete_user',{p_user:id});
    return localChange(()=>{
      const users=records();
      localTarget(users,id);
      const tasks=localTasks();
      for (const t of tasks) {
        t.targets=t.targets.filter(uid=>uid!==id);
        t.submissions=t.submissions.filter(s=>s.user_id!==id);
      }
      saveTasks(tasks);
      localStorage.removeItem(bookKey(id));
      if (localStorage.getItem(serviceKey)) {
        const data=service();
        for (const k of ['events','resources']) data[k]=data[k].filter(r=>r.user_id!==id);
        localStorage.setItem(serviceKey,JSON.stringify(data));
      }
      const remaining=applications().filter(a=>a.user_id!==id);
      if (localStorage.getItem(applicationKey)) saveApplications(remaining);
      for (const suffix of ['',':auto',':versions']) localStorage.removeItem(deviceKey(id)+suffix);
      write(users.filter(u=>u.id!==id));
    });
  }
  async function opened() {
    checkConfig();
    if (!demo) return rpc('gc_open');
    const users=records(),row=localNonSchool(users),ts=Date.now();
    // 5 分钟冷却频控，防止脚本刷爆打开次数。
    if (!row.last_opened || ts-Date.parse(row.last_opened)>=300000) {
      row.opens++;
      row.last_opened=new Date(ts).toISOString();
      write(users);
    }
  }
  async function share() {
    checkConfig();
    // 不信任客户端数字：由服务端从真实报名/签到/借用/申请聚合。
    if (!demo) return rpc('gc_share',{p_registrations:0,p_attendance:0,p_trainings:0,p_equipment:0});
    const users=records(),row=localNonSchool(users);
    row.summary=realSummary(row.id);row.shared_at=now();
    write(users);
  }
  async function adminWorkbench() {
    checkConfig();
    if (!demo) {
      const res=await rpc('gc_admin_workbench');
      if (!res?.payload || !String(res.payload).includes('id="bundle"')) taskError('GC_WORKBENCH_MISSING');
      return res.payload;
    }
    localActor(records(),true);
    const payload=localStorage.getItem(adminWorkbenchKey) || globalThis.GC_DEMO_ADMIN_WORKBENCH || '';
    if (!payload || !payload.includes('id="bundle"')) taskError('GC_WORKBENCH_MISSING');
    return payload;
  }
  async function setAdminWorkbench(payload,sha256) {
    checkConfig();
    const digest=String(sha256??'').trim().toLowerCase();
    if (typeof payload!=='string' || !payload.includes('id="bundle"') || !/^[0-9a-f]{64}$/.test(digest))
      taskError('GC_WORKBENCH_INPUT');
    if (!demo) return rpc('gc_set_admin_workbench',{p_payload:payload,p_sha256:digest});
    localActor(records(),true);
    localStorage.setItem(adminWorkbenchKey,payload);
    return {key:'workbench_full',sha256:digest,updated_at:now()};
  }
  // 本地模式存放发布时的名单。支持 Web Locks 的浏览器中，同源各标签页按顺序修改任务。
  function localChange(change) {
    return navigator.locks?.request ? navigator.locks.request(tasksKey,change) : change();
  }
  const localTasks=()=>JSON.parse(localStorage.getItem(tasksKey)||'[]');
  const saveTasks=tasks=>localStorage.setItem(tasksKey,JSON.stringify(tasks));
  const state=(task,at)=>task.withdrawn_at?'withdrawn':task.due_at<=at?'ended':'active';
  const counts=(tasks,at)=>tasks.map(t=>({
    id:t.id,title:t.title,scope:t.scope,created_at:t.created_at,due_at:t.due_at,withdrawn_at:t.withdrawn_at,
    status:state(t,at),total:t.targets.length,done:t.submissions.length
  }));
  function findTask(tasks,id) {
    const item=tasks.find(t=>t.id===id);
    if (!item) taskError('GC_TASK_CLOSED');
    return item;
  }
  async function publishTask({id,title,description,due_at,scope,users=[]}) {
    checkConfig();
    const data=demo?records():null;
    const actor=demo?localActor(data,true):null;
    title=String(title??'').trim();
    description=String(description??'').trim();
    if (!title || !description || title.length>80 || description.length>2000 || hasInvisible(title+description) ||
        !due_at || !Number.isFinite(Date.parse(due_at))) taskError('GC_TASK_INPUT');
    if (!Array.isArray(users) || !['all','selected'].includes(scope) ||
        (scope==='all')!==!users.length || new Set(users).size!==users.length) taskError('GC_TASK_TARGETS');
    due_at=new Date(due_at).toISOString();
    id=id||crypto.randomUUID();
    if (!demo) return rpc('gc_publish_task',{p_id:id,p_title:title,p_description:description,
      p_due_at:due_at,p_scope:scope,p_users:users});
    return localChange(()=>{
      const rows=records();
      if (localActor(rows,true).id!==actor.id) fail('登录状态已变化。','login');
      const tasks=localTasks(), prior=tasks.find(t=>t.id===id);
      if (prior) {
        if (prior.created_by===actor.id && prior.title===title && prior.description===description &&
            prior.due_at===due_at && prior.scope===scope &&
            (scope==='all' || (prior.targets.length===users.length && users.every(uid=>prior.targets.includes(uid))))) return id;
        taskError('GC_TASK_CONFLICT');
      }
      const selected=new Set(users);
      const targets=rows.filter(u=>u.role==='member' && u.enabled &&
        (scope==='all'||selected.has(u.id))).map(u=>u.id);
      if (!targets.length || (scope==='selected' && targets.length!==users.length)) taskError('GC_TASK_TARGETS');
      const created_at=now();
      if (due_at<=created_at) taskError('GC_TASK_DUE');
      tasks.unshift({id,title,description,due_at,scope,targets,created_by:actor.id,created_at,
        withdrawn_at:null,withdrawn_by:null,submissions:[]});
      saveTasks(tasks);
      return id;
    });
  }
  async function withdrawTask(id) {
    checkConfig();
    if (!demo) return rpc('gc_withdraw_task',{p_task:id});
    return localChange(()=>{
      const actor=localActor(records(),true);
      const tasks=localTasks(), t=findTask(tasks,id), stamp=now();
      if (state(t,stamp)!=='active') taskError('GC_TASK_CLOSED');
      t.withdrawn_at=stamp;
      t.withdrawn_by=actor.id;
      saveTasks(tasks);
    });
  }
  async function myTasks() {
    checkConfig();
    if (!demo) return rpc('gc_my_tasks');
    const actor=localNonSchool(records()), at=now();
    return localTasks().filter(t=>t.targets.includes(actor.id) && state(t,at)==='active').map(t=>{
      const {id,title,description,created_at,due_at}=t;
      const s=t.submissions.find(x=>x.user_id===actor.id);
      return {id,title,description,created_at,due_at,submitted_at:s?.submitted_at??null,note:s?.note??null};
    }).sort((a,b)=>Number(!!a.submitted_at)-Number(!!b.submitted_at)||a.due_at.localeCompare(b.due_at));
  }
  async function submitTask(id,note='') {
    checkConfig();
    note=String(note??'').trim();
    if (note.length>1000 || hasInvisible(note)) taskError('GC_TASK_NOTE');
    if (!demo) return rpc('gc_submit_task',{p_task:id,p_note:note});
    return localChange(()=>{
      const actor=localNonSchool(records()), tasks=localTasks(), t=findTask(tasks,id), stamp=now();
      if (state(t,stamp)!=='active' || !t.targets.includes(actor.id)) taskError('GC_TASK_CLOSED');
      if (t.submissions.some(s=>s.user_id===actor.id)) taskError('GC_TASK_DONE');
      t.submissions.push({user_id:actor.id,submitted_at:stamp,note});
      saveTasks(tasks);
    });
  }
  async function taskList() {
    checkConfig();
    if (!demo) return rpc('gc_admin_tasks');
    localActor(records(),true);
    return counts(localTasks(),now());
  }
  async function taskProgress(id) {
    checkConfig();
    if (!demo) return rpc('gc_task_progress',{p_task:id});
    const users=records();
    localActor(users,true);
    const {targets,submissions,...t}=findTask(localTasks(),id);
    const byId=new Map(users.map(u=>[u.id,u]));
    const byUser=new Map(submissions.map(s=>[s.user_id,s]));
    const people=targets.map(uid=>{
      const u=byId.get(uid),s=byUser.get(uid);
      return {id:uid,email:u.email,enabled:u.enabled,submitted_at:s?.submitted_at??null,note:s?.note??null};
    }).sort((a,b)=>(b.submitted_at||'').localeCompare(a.submitted_at||'')||a.email.localeCompare(b.email));
    return {...t,status:state(t,now()),people};
  }
  async function adminStats() {
    checkConfig();
    if (!demo) return rpc('gc_admin_stats');
    const rows=records();
    localActor(rows,true);
    const stamp=now(), tasks=localTasks(), items=counts(tasks,stamp);
    const users=rows.map(u=>({...visible(u),assigned:0,done:0,pending:0})).reverse();
    const byId=new Map(users.map(u=>[u.id,u]));
    for (const t of tasks) {
      if (t.withdrawn_at) continue;
      const done=new Set(t.submissions.map(s=>s.user_id));
      for (const uid of t.targets) {
        const u=byId.get(uid);
        if (!u) continue;
        u.assigned++;
        if (done.has(uid)) u.done++;
        else if (t.due_at>stamp) u.pending++;
      }
    }
    // 采用上海自然日，以最近打开时间按账号去重。与 SQL 的今日及前六日口径相同。
    const day=86400000, zone=8*3600000;
    const midnight=Math.floor((Date.parse(stamp)+zone)/day)*day-zone;
    const active=from=>users.filter(u=>u.last_opened && Date.parse(u.last_opened)>=from && u.last_opened<=stamp).length;
    const result={as_of:stamp,registered:users.length,enabled:users.filter(u=>u.enabled).length,
      today:active(midnight),week:active(midnight-6*day),opens:0,shared:0,
      registrations:0,attendance:0,trainings:0,equipment:0,
      published:items.length,withdrawn:items.filter(t=>t.withdrawn_at).length,tasks:items,users};
    for (const u of users) {
      result.opens+=u.opens;
      if (!u.summary) continue;
      if (u.summary.registrations||u.summary.attendance||u.summary.trainings||u.summary.equipment) result.shared++;
      for (const k of ['registrations','attendance','trainings','equipment']) result[k]+=u.summary[k];
    }
    return result;
  }
  // 演示快照按账号单独存放，账号列表、任务和概要中均不携带原文。
  const localBook = id => JSON.parse(localStorage.getItem(bookKey(id)) || 'null');
  async function syncWorkbook(workbook,expected=null) {
    checkConfig();
    if (typeof workbook!=='string' || new TextEncoder().encode(workbook).length>4194304)
      taskError('GC_BOOK_INPUT');
    let doc;
    try {doc=JSON.parse(workbook);} catch {taskError('GC_BOOK_INPUT');}
    if (doc?.format!=='gongchuang-desk/1' || !doc.data || typeof doc.data!=='object' ||
        Array.isArray(doc.data) || !Number.isInteger(doc.check) || doc.check<0 ||
        !Object.values(doc.data).every(v=>typeof v==='string')) taskError('GC_BOOK_INPUT');
    if (!demo) return rpc('gc_sync_workbook',{p_workbook:workbook,p_expected:expected});
    const owner=localNonSchool(records()).id;
    return localChange(()=>{
      const id=localNonSchool(records()).id;
      if (id!==owner) fail('登录状态已变化。','login');
      const prior=localBook(id)?.synced_at ?? null;
      if (prior!==expected) taskError('GC_BOOK_CONFLICT');
      const synced_at=new Date(Math.max(Date.now(),prior?Date.parse(prior)+1:0)).toISOString();
      localStorage.setItem(bookKey(id),JSON.stringify({user_id:id,workbook,synced_at}));
      return {synced_at};
    });
  }
  async function myWorkbook() {
    checkConfig();
    if (!demo) return rpc('gc_my_workbook');
    return localBook(localNonSchool(records()).id);
  }
  async function adminWorkbooks() {
    checkConfig();
    if (!demo) return rpc('gc_admin_workbooks');
    const users=records();
    localActor(users,true);
    return users.flatMap(({id,email,enabled})=>{
      const item=localBook(id);
      return item ? [{user_id:id,email,enabled,synced_at:item.synced_at}] : [];
    }).sort((a,b)=>b.synced_at.localeCompare(a.synced_at));
  }
  async function adminWorkbook(id) {
    checkConfig();
    if (!demo) return rpc('gc_admin_workbook',{p_user:id});
    localActor(records(),true);
    return localBook(id);
  }
  const localActivities=()=>JSON.parse(localStorage.getItem(activitiesKey)||'[]');
  async function activities() {
    checkConfig();
    if (!demo) return rpc('gc_activities_list');
    localNonSchool(records());
    return localActivities().sort((a,b)=>(a.day+a.starts+a.id).localeCompare(b.day+b.starts+b.id));
  }
  async function saveActivity({id=null,revision=0,name,day,starts,ends,place,capacity,description=''}) {
    checkConfig();
    if (demo) localActor(records(),true);
    name=String(name??'').trim();
    place=String(place??'').trim();
    description=String(description).trim();
    const validTime=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
    if (!name || name.length>40 || !place || place.length>60 || /[\x00-\x1f\x7f]/.test(name+place) || hasInvisible(name+place+description)
        || description.length>2000 || !/^[1-9]\d{3}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))
        || new Date(day).toISOString().slice(0,10)!==day || !validTime(starts) || !validTime(ends) || starts>=ends
        || !Number.isInteger(capacity) || capacity<1 || capacity>99999) taskError('GC_ACTIVITY_INPUT');
    if (!demo) return rpc('gc_save_activity',{p_id:id,p_revision:revision,p_name:name,p_day:day,
      p_starts:starts,p_ends:ends,p_place:place,p_capacity:capacity,p_description:description});
    return localChange(()=>{
      localActor(records(),true);
      const rows=localActivities(),index=rows.findIndex(a=>a.id===id);
      if (id ? rows[index]?.revision!==revision : revision!==0) taskError('GC_ACTIVITY_CONFLICT');
      const placeKey=normKey(place);
      if (rows.some(a=>a.day===day && normKey(a.place)===placeKey && a.starts<ends && starts<a.ends && a.id!==id))
        taskError('GC_ACTIVITY_DUPLICATE');
      const item={id:id||crypto.randomUUID(),revision:revision+1,name,day,starts,ends,place,capacity,description,updated_at:now()};
      if (id) rows[index]=item;
      else rows.push(item);
      localStorage.setItem(activitiesKey,JSON.stringify(rows));
      return item;
    });
  }
  async function deleteActivity(id,revision) {
    checkConfig();
    if (!demo) return rpc('gc_delete_activity',{p_id:id,p_revision:revision});
    return localChange(()=>{
      localActor(records(),true);
      const rows=localActivities();
      if (!rows.some(a=>a.id===id && a.revision===revision)) taskError('GC_ACTIVITY_CONFLICT');
      localStorage.setItem(activitiesKey,JSON.stringify(rows.filter(a=>a.id!==id)));
    });
  }
  const applicationKey=prefix+':applications';
  const types={
    equipment:['name','qty','day','starts','until'],
    material:['name','qty','day'],
    room:['place','day','starts','ends','qty'],
    event:['name','place','day','starts','ends','qty'],
    budget:['name','amount','day'],
    training:['name','place','day','starts','ends','qty'],
    other:['name']
  };
  const limits={name:40,place:32,purpose:140,note:1000,day:10,starts:5,ends:5,until:16,amount:11,qty:5};
  const validDay=s=>/^[1-9]\d{3}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const validTime=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
  function applicationFields(kind,values,submit) {
    const invalid=()=>taskError('GC_APPLY_INPUT');
    if (!Object.hasOwn(types,kind)||!values||typeof values!=='object'||Array.isArray(values)||typeof submit!=='boolean') invalid();
    const keys=[...types[kind],'purpose','note'], data={};
    if (Object.keys(values).some(k=>!keys.includes(k))) invalid();
    for (const k of keys) {
      const value=values[k]??'';
      if (typeof value!=='string'&&typeof value!=='number') invalid();
      const v=String(value).trim();
      if (v.length>limits[k] || (k!=='note'&&/[\u0000-\u001f\u007f]/.test(v)) || hasInvisible(v)) invalid();
      if (!v&&submit&&k!=='note') invalid();
      if (v) data[k]=v;
    }
    const {qty,day,starts,ends,until,amount}=data;
    if (qty&&!/^[1-9]\d{0,4}$/.test(qty) || day&&!validDay(day) || starts&&!validTime(starts) ||
        ends&&!validTime(ends) || until&&(!validDay(until.slice(0,10))||until[10]!=='T'||!validTime(until.slice(11))) ||
        amount&&(!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0)) invalid();
    if (submit && (ends&&starts>=ends || until&&day+'T'+starts>=until)) fail('结束或归还时间须晚于开始时间。');
    if (kind==='room'&&[starts,ends].some(t=>t&&(!t.endsWith(':00')||t<'08:00'||t>'20:00')))
      fail('场地开放时间为 08:00 至 20:00，请选择整点。');
    if (!Object.keys(data).length) fail('至少填写一项内容再保存草稿。');
    return data;
  }
  const applications=()=>JSON.parse(localStorage.getItem(applicationKey)||'[]');
  const saveApplications=rows=>localStorage.setItem(applicationKey,JSON.stringify(rows));
  function memberActor() {
    const user=localActor(records());
    if (user.role!=='member') fail('请使用成员账号。','forbidden');
    return user;
  }
  function applyChange(admin,change) {
    const actor=()=>admin?localActor(records(),true):memberActor();
    const owner=actor().id;
    return localChange(()=>{
      const current=actor();
      if (current.id!==owner) fail('登录状态已变化。','login');
      const rows=applications(), value=change(rows,current,now());
      saveApplications(rows);
      return value;
    });
  }
  async function saveApplication({id=crypto.randomUUID(),revision=0,kind,fields},submit=false) {
    checkConfig();
    fields=applicationFields(kind,fields,submit);
    if (!demo) return rpc('gc_save_application',{p_id:id,p_revision:revision,p_kind:kind,p_fields:fields,p_submit:submit});
    return applyChange(false,(rows,u,at)=>{
      let item=rows.find(r=>r.id===id);
      if (item && item.user_id===u.id && item.revision===revision+1 && item.kind===kind &&
          item.status===(submit?'pending':'draft') && JSON.stringify(item.fields)===JSON.stringify(fields)) return item;
      if (item ? item.user_id!==u.id || item.revision!==revision || item.status!=='draft' : revision!==0)
        taskError('GC_APPLY_CONFLICT');
      const nowMs=Date.parse(at);
      if (!item) {
        if (rows.filter(r=>r.user_id===u.id && Date.parse(r.created_at)>=nowMs-3600000).length>=25)
          taskError('GC_RATE_LIMIT');
        if (!submit && rows.filter(r=>r.user_id===u.id && r.status==='draft').length>=20)
          taskError('GC_APPLY_QUOTA');
        if (submit && rows.filter(r=>r.user_id===u.id && r.status==='pending').length>=20)
          taskError('GC_APPLY_QUOTA');
        item={id,user_id:u.id,created_at:at,reviewed_at:null,withdrawn_at:null,reviewer_id:null,reviewer_email:null,opinion:'',
          school_status:null,school_submitted_at:null,school_submitted_by:null,school_submit_note:'',
          school_reviewed_at:null,school_reviewer_id:null,school_reviewer_email:null,school_opinion:'',
          approval_stage:'club',approval_logs:[]};
        rows.unshift(item);
      } else if (submit && rows.filter(r=>r.user_id===u.id && r.status==='pending').length>=20) {
        taskError('GC_APPLY_QUOTA');
      }
      return Object.assign(item,{kind,fields,revision:revision+1,updated_at:at,
        status:submit?'pending':'draft',submitted_at:submit?at:null});
    });
  }
  async function withdrawApplication(id,revision) {
    checkConfig();
    if (!demo) return rpc('gc_withdraw_application',{p_id:id,p_revision:revision});
    return applyChange(false,(rows,u,at)=>{
      const item=rows.find(r=>r.id===id&&r.user_id===u.id&&r.revision===revision&&r.status==='pending');
      if (!item) taskError('GC_APPLY_CONFLICT');
      return Object.assign(item,{status:'withdrawn',revision:revision+1,updated_at:at,withdrawn_at:at});
    });
  }
  async function myApplications() {
    checkConfig();
    if (!demo) return rpc('gc_my_applications');
    const actor=memberActor();
    return applications().filter(r=>r.user_id===actor.id).sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
  }
  function adminRows() {
    const users=records();
    const actor=localReviewer(users);
    const isSchool=actor.role==='school';
    const emails=new Map(users.map(u=>[u.id,u.email]));
    return applications().filter(r=>r.status!=='draft'&&emails.has(r.user_id)&&(!isSchool||r.school_status!=null))
      .map(r=>({
        school_status:null,school_submitted_at:null,school_submitted_by:null,school_submit_note:'',
        school_reviewed_at:null,school_reviewer_id:null,school_reviewer_email:null,school_opinion:'',
        approval_stage:'club',approval_logs:[],...r,email:emails.get(r.user_id)
      }))
      .sort((a,b)=>(b.school_submitted_at||b.submitted_at).localeCompare(a.school_submitted_at||a.submitted_at));
  }
  const kindLabels={equipment:'设备借用',material:'物资领用',room:'场地使用',event:'活动立项',budget:'经费预算',training:'培训带练',other:'其他'};
  function filterAdminRows(all,opts={}) {
    const q=String(opts.query??'').trim().toLowerCase();
    const sch=opts.school_status||null;
    return all.filter(r=>{
      const day=new Date(Date.parse(r.submitted_at)+28800000).toISOString().slice(0,10);
      const schMatch=!sch||(sch==='none'?r.school_status==null:sch==='any'?r.school_status!=null:r.school_status===sch);
      return (!opts.status||r.status===opts.status)&&schMatch&&(!opts.kind||r.kind===opts.kind)&&
        (!opts.user||r.user_id===opts.user)&&(!opts.from||day>=opts.from)&&(!opts.to||day<=opts.to)&&
        (!q||[r.email,r.kind,kindLabels[r.kind]||'',r.id,r.id.replaceAll('-','').slice(0,12),...Object.values(r.fields||{}),
          r.reviewer_email,r.opinion,r.school_reviewer_email,r.school_opinion,r.school_submit_note].join(' ').toLowerCase().includes(q));
    });
  }
  async function adminApplications(opts={}) {
    checkConfig();
    const paged=!!opts.paged;
    const hasFilter=['status','school_status','kind','user','from','to','query','limit','offset'].some(k=>opts[k]!==undefined&&opts[k]!==''&&opts[k]!==null);
    const limit=Math.min(200,Math.max(1,Number(opts.limit)||50));
    const offset=Math.max(0,Number(opts.offset)||0);
    if (!demo) {
      const payload=hasFilter?{p_status:opts.status||null,p_kind:opts.kind||null,p_user:opts.user||null,
        p_from:opts.from||null,p_to:opts.to||null,p_query:opts.query||null,p_limit:limit,p_offset:offset,
        ...(opts.school_status?{p_school_status:opts.school_status}:{})}:{};
      const res=await rpc('gc_admin_applications',payload);
      if (Array.isArray(res)) return paged?{items:res,total:res.length,limit,offset,has_more:false}:res;
      return paged?res:(res?.items||[]);
    }
    const matched=filterAdminRows(adminRows(),opts);
    const items=matched.slice(offset,offset+limit);
    const result={items,total:matched.length,limit,offset,has_more:matched.length>offset+limit};
    return paged?result:items;
  }
  async function applicationDetail(id) {
    checkConfig();
    if (!demo) return rpc('gc_admin_application',{p_id:id});
    return adminRows().find(r=>r.id===id)||null;
  }
  async function exportApplications(opts={}) {
    checkConfig();
    const hasFilter=['status','school_status','kind','user','from','to','query','limit','offset'].some(k=>opts[k]!==undefined&&opts[k]!==''&&opts[k]!==null);
    const limit=Math.min(1000,Math.max(1,Number(opts.limit)||500));
    const offset=Math.max(0,Number(opts.offset)||0);
    if (!demo) {
      const payload=hasFilter?{p_status:opts.status||null,p_kind:opts.kind||null,p_user:opts.user||null,
        p_from:opts.from||null,p_to:opts.to||null,p_query:opts.query||null,p_limit:limit,p_offset:offset,
        ...(opts.school_status?{p_school_status:opts.school_status}:{})}:{};
      return rpc('gc_admin_application_export',payload);
    }
    return filterAdminRows(adminRows(),opts).slice(offset,offset+limit);
  }
  async function applicationStats(opts={}) {
    checkConfig();
    const hasFilter=['kind','user','from','to'].some(k=>opts[k]!==undefined&&opts[k]!==''&&opts[k]!==null);
    if (!demo) {
      const payload=hasFilter?{p_kind:opts.kind||null,p_user:opts.user||null,p_from:opts.from||null,p_to:opts.to||null}:{};
      return rpc('gc_admin_application_stats',payload);
    }
    const rows=filterAdminRows(adminRows(),opts);
    const out={total:rows.length,pending:0,approved:0,rejected:0,withdrawn:0,school_pending:0,school_approved:0,school_rejected:0};
    for (const r of rows) {
      out[r.status]++;
      if (r.school_status==='pending') out.school_pending++;
      else if (r.school_status==='approved') out.school_approved++;
      else if (r.school_status==='rejected') out.school_rejected++;
    }
    return out;
  }
  async function reviewApplications(ids,status,opinion='') {
    checkConfig();
    opinion=String(opinion).trim();
    if (!Array.isArray(ids)||!ids.length||ids.length>100||new Set(ids).size!==ids.length||
        !['approved','rejected'].includes(status)||opinion.length>1000||hasInvisible(opinion)) taskError('GC_APPLY_INPUT');
    if (!demo) return rpc('gc_review_applications',{p_ids:ids,p_status:status,p_opinion:opinion});
    return applyChange(true,(rows,actor,at)=>{
      const items=ids.map(id=>rows.find(r=>r.id===id));
      if (items.some(r=>r?.status!=='pending')) taskError('GC_APPLY_CONFLICT');
      for (const r of items) {
        const f=r.fields;
        if (status==='approved' && r.kind==='room' && rows.some(x=>x.status==='approved'&&x.kind==='room'&&
            x.fields.day===f.day&&normKey(x.fields.place)===normKey(f.place)&&
            x.fields.starts<f.ends&&f.starts<x.fields.ends)) taskError('GC_ROOM_CONFLICT');
        r.approval_logs=Array.isArray(r.approval_logs)?r.approval_logs:[];
        r.approval_logs.push({id:crypto.randomUUID(),application_id:r.id,stage:'club',action:status,
          actor_id:actor.id,actor_email:actor.email,actor_role:'admin',opinion,created_at:at});
        Object.assign(r,{status,opinion,reviewed_at:at,reviewer_id:actor.id,reviewer_email:actor.email,
          approval_stage:status==='rejected'?'completed':'club',updated_at:at,revision:r.revision+1});
      }
      return items.length;
    });
  }
  async function escalateApplications(ids,note='') {
    checkConfig();
    note=String(note??'').trim();
    if (!Array.isArray(ids)||!ids.length||ids.length>100||new Set(ids).size!==ids.length||
        note.length>500||hasInvisible(note)) taskError('GC_APPLY_INPUT');
    if (!demo) return rpc('gc_escalate_applications',{p_ids:ids,p_note:note});
    return applyChange(true,(rows,actor,at)=>{
      const items=ids.map(id=>rows.find(r=>r.id===id));
      if (items.some(r=>r?.status!=='approved'||r.school_status!=null)) taskError('GC_APPLY_CONFLICT');
      for (const r of items) {
        r.approval_logs=Array.isArray(r.approval_logs)?r.approval_logs:[];
        r.approval_logs.push({id:crypto.randomUUID(),application_id:r.id,stage:'escalate_school',action:'escalated',
          actor_id:actor.id,actor_email:actor.email,actor_role:'admin',opinion:note,created_at:at});
        Object.assign(r,{school_status:'pending',school_submitted_at:at,school_submitted_by:actor.id,
          school_submit_note:note,approval_stage:'school',updated_at:at,revision:r.revision+1});
      }
      return items.length;
    });
  }
  async function schoolReviewApplications(ids,status,opinion='') {
    checkConfig();
    opinion=String(opinion??'').trim();
    if (!Array.isArray(ids)||!ids.length||ids.length>100||new Set(ids).size!==ids.length||
        !['approved','rejected'].includes(status)||opinion.length>1000||hasInvisible(opinion)) taskError('GC_APPLY_INPUT');
    if (!demo) return rpc('gc_school_review_applications',{p_ids:ids,p_status:status,p_opinion:opinion});
    const owner=localSchool(records()).id;
    return localChange(()=>{
      const actor=localSchool(records());
      if (actor.id!==owner) fail('登录状态已变化。','login');
      const rows=applications(), at=now();
      const items=ids.map(id=>rows.find(r=>r.id===id));
      if (items.some(r=>r?.status!=='approved'||r.school_status!=='pending')) taskError('GC_APPLY_CONFLICT');
      for (const r of items) {
        r.approval_logs=Array.isArray(r.approval_logs)?r.approval_logs:[];
        r.approval_logs.push({id:crypto.randomUUID(),application_id:r.id,stage:'school',action:status,
          actor_id:actor.id,actor_email:actor.email,actor_role:'school',opinion,created_at:at});
        Object.assign(r,{school_status:status,school_reviewed_at:at,school_reviewer_id:actor.id,
          school_reviewer_email:actor.email,school_opinion:opinion,approval_stage:'completed',
          updated_at:at,revision:r.revision+1});
      }
      saveApplications(rows);
      return items.length;
    });
  }
  async function memberSubmissions(id,opts={}) {
    checkConfig();
    const hasPage=opts.limit!==undefined||opts.offset!==undefined;
    const limit=Math.min(200,Math.max(1,Number(opts.limit)||50));
    const offset=Math.max(0,Number(opts.offset)||0);
    if (!demo) return rpc('gc_admin_member_submissions',hasPage?{p_user:id,p_limit:limit,p_offset:offset}:{p_user:id});
    localActor(records(),true);
    return localTasks().flatMap(t=>t.submissions.filter(s=>s.user_id===id)
      .map(s=>({...s,title:t.title,task_id:t.id,withdrawn_at:t.withdrawn_at})))
      .sort((a,b)=>b.submitted_at.localeCompare(a.submitted_at)).slice(offset,offset+limit);
  }
  // 本机草稿与服务端快照分开存放。仅由登录外层按已核验的账号取用。
  const deviceKey=id=>prefix+':device:'+id;
  // 演示服务按账号返回报名、预约与借用。排序在过滤前计算，名额变更不写其他人的行。
  const serviceKey=prefix+':participation';
  const service=()=>JSON.parse(localStorage.getItem(serviceKey)||'{"events":[],"resources":[],"notices":[]}');
  const beijing=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
  function serviceChange(admin,fn) {
    const owner=(admin?localActor(records(),true):localNonSchool(records())).id;
    return localChange(()=>{
      const id=(admin?localActor(records(),true):localNonSchool(records())).id;
      if (id!==owner) fail('登录状态已变化。','login');
      const data=service();
      fn(data,id);
      localStorage.setItem(serviceKey,JSON.stringify(data));
    });
  }
  function participation(data,owner) {
    const catalog=new Map(localActivities().map(a=>[a.id,a]));
    // 个人查询只计算本人相关活动的排位，不扫描全库无关活动。
    const targetEvents=owner?data.events.filter(r=>r.user_id===owner).sort((a,b)=>b.joined_at.localeCompare(a.joined_at)).slice(0,200):data.events;
    const neededActivities=owner?new Set(targetEvents.map(r=>r.activity_id)):null;
    const activeByActivity=new Map();
    for (const r of data.events) {
      if (r.cancelled_at) continue;
      if (neededActivities&&!neededActivities.has(r.activity_id)) continue;
      const bucket=activeByActivity.get(r.activity_id)||[];
      bucket.push(r);
      activeByActivity.set(r.activity_id,bucket);
    }
    const rankOf=new Map();
    for (const [actId,bucket] of activeByActivity) {
      bucket.sort((a,b)=>Number(!a.checked_at)-Number(!b.checked_at)||a.joined_at.localeCompare(b.joined_at)||a.user_id.localeCompare(b.user_id));
      bucket.forEach((r,idx)=>rankOf.set(actId+':'+r.user_id,idx+1));
    }
    const events=targetEvents.map(r=>{
      const activity=catalog.get(r.activity_id), pos=rankOf.get(r.activity_id+':'+r.user_id)||0;
      const status=r.removed_at?'kicked':r.cancelled_at?'cancelled':!activity?'removed':r.checked_at?'checked':pos>activity.capacity?'waiting':'joined';
      const {snapshot,...row}=r;
      return {...row,status,activity:activity||snapshot};
    }).sort((a,b)=>b.joined_at.localeCompare(a.joined_at));
    const resources=(owner?data.resources.filter(r=>r.user_id===owner).slice(0,200):data.resources);
    return {events,resources,notices:data.notices.filter(n=>!n.withdrawn_at).slice(0,50)};
  }
  async function myParticipation() {
    checkConfig();
    if (!demo) return rpc('gc_my_participation');
    const actor=localNonSchool(records());
    return participation(service(),actor.id);
  }
  async function adminParticipation(opts={}) {
    checkConfig();
    const hasFilter=['kind','user','query','limit','offset'].some(k=>opts[k]!==undefined&&opts[k]!==''&&opts[k]!==null);
    const kind=String(opts.kind||'all').trim().toLowerCase();
    const query=String(opts.query||'').trim().toLowerCase();
    const limit=Math.min(200,Math.max(1,Number(opts.limit)||50));
    const offset=Math.max(0,Number(opts.offset)||0);
    if (!['all','event','booking','loan','overdue'].includes(kind)) taskError('GC_RESOURCE_INPUT');
    if (!demo) {
      const payload=hasFilter?{p_kind:kind,p_user:opts.user||null,p_query:query||null,p_limit:limit,p_offset:offset}:{};
      return rpc('gc_admin_participation',payload);
    }
    const users=records();
    localActor(users,true);
    const userMap=new Map(users.map(u=>[u.id,u]));
    const full=participation(service());
    const localNow=beijing();
    const evBase=full.events.filter(r=>!opts.user||r.user_id===opts.user).map(r=>{
      const u=userMap.get(r.user_id);
      return {...r,email:u?.email||'',user_enabled:u?.enabled??false};
    });
    const resBase=full.resources.filter(r=>!opts.user||r.user_id===opts.user).map(r=>{
      const u=userMap.get(r.user_id);
      const is_overdue=r.kind==='loan'&&!r.closed_at&&r.ends<=localNow;
      return {...r,email:u?.email||'',user_enabled:u?.enabled??false,is_overdue};
    });
    const evFiltered=(kind==='all'||kind==='event')?evBase.filter(r=>!query||(r.email+' '+(r.activity?.name||'')+' '+r.status).toLowerCase().includes(query)):[];
    const resFiltered=resBase.filter(r=>{
      const ok=kind==='all'||(kind==='booking'&&r.kind==='booking')||(kind==='loan'&&r.kind==='loan')||(kind==='overdue'&&r.is_overdue);
      return ok&&(!query||(r.email+' '+r.name+' '+r.asset).toLowerCase().includes(query));
    });
    return {
      events:evFiltered.slice(offset,offset+limit),
      resources:resFiltered.slice(offset,offset+limit),
      notices:full.notices,
      totals:{
        events:evBase.length,
        bookings:resBase.filter(r=>r.kind==='booking').length,
        loans:resBase.filter(r=>r.kind==='loan').length,
        overdue:resBase.filter(r=>r.is_overdue).length,
        filtered_events:evFiltered.length,
        filtered_resources:resFiltered.length,
        notices:full.notices.length
      },
      limit,offset,
      has_more:evFiltered.length>offset+limit||resFiltered.length>offset+limit
    };
  }
  async function enroll(activity,action) {
    checkConfig();
    if (!demo) return rpc('gc_enroll',{p_activity:activity,p_action:action});
    return serviceChange(false,(data,id)=>{
      const a=localActivities().find(r=>r.id===activity);
      if (!a) taskError('GC_ACTIVITY_CONFLICT');
      const row=data.events.find(r=>r.activity_id===activity&&r.user_id===id);
      const nowMs=Date.now(), startMs=bjMs(a.day+'T'+a.starts), endMs=bjMs(a.day+'T'+a.ends);
      if (action==='join') {
        if (nowMs>=endMs) taskError('GC_ENROLL_ENDED');
        if (row?.removed_at) taskError('GC_ENROLL_REMOVED');
        if (!row||row.cancelled_at) {
          const item={user_id:id,activity_id:activity,snapshot:a,joined_at:now(),cancelled_at:null,checked_at:null,removed_at:null,remove_reason:''};
          if (row) Object.assign(row,item);
          else data.events.push(item);
          return;
        }
      } else if (action==='cancel') {
        if (nowMs>=startMs) taskError('GC_ENROLL_CANCEL_LOCKED');
        if (row&&!row.cancelled_at&&!row.checked_at) { row.cancelled_at=now(); return; }
      } else if (action==='check') {
        if (nowMs<startMs-1800000||nowMs>endMs) taskError('GC_ENROLL_CHECK_WINDOW');
        if (participation(data,id).events.some(r=>r.activity_id===activity&&r.status==='joined')) {
          row.checked_at=now();row.snapshot=a; return;
        }
      }
      taskError('GC_ENROLL_STATE');
    });
  }
  async function adminRemoveEnrollment(activity,userId,reason='') {
    checkConfig();
    reason=String(reason??'').trim();
    if (!activity||!userId||reason.length>200||hasInvisible(reason)) taskError('GC_ENROLL_STATE');
    if (!demo) return rpc('gc_admin_remove_enrollment',{p_activity:activity,p_user:userId,p_reason:reason});
    return serviceChange(true,(data,actorId)=>{
      const row=data.events.find(r=>r.activity_id===activity&&r.user_id===userId&&!r.cancelled_at);
      if (!row) taskError('GC_ENROLL_STATE');
      const ts=now();
      row.cancelled_at=ts;row.checked_at=null;row.removed_at=ts;row.removed_by=actorId;row.remove_reason=reason;
    });
  }
  const localCatalog=()=>JSON.parse(localStorage.getItem(catalogKey)||'[]');
  async function resourceCatalog(kind=null) {
    checkConfig();
    const vKind=kind==null||kind===''?null:String(kind).trim().toLowerCase();
    if (vKind!==null&&!['booking','loan'].includes(vKind)) taskError('GC_CATALOG_INPUT');
    if (!demo) return rpc('gc_resource_catalog_list',vKind?{p_kind:vKind}:{});
    const actor=localNonSchool(records()), isMgr=actor.role==='admin', localNow=beijing(), uses=service().resources;
    return localCatalog()
      .filter(c=>(!vKind||c.kind===vKind)&&(isMgr||c.enabled))
      .map(c=>({...c,active_count:uses.filter(r=>normKey(r.asset)===normKey(c.asset)&&!r.closed_at&&(r.kind==='loan'||r.ends>localNow)).length}))
      .sort((a,b)=>a.kind.localeCompare(b.kind)||Number(b.enabled)-Number(a.enabled)||a.asset.localeCompare(b.asset)||a.id.localeCompare(b.id));
  }
  async function saveResourceCatalog({id=null,revision=0,kind,asset,name,available_start='00:00',available_end='23:59',max_hours=8,max_days=7,quantity=1,rules='',enabled=true}) {
    checkConfig();
    if (demo) localActor(records(),true);
    kind=String(kind??'').trim().toLowerCase();
    asset=normAsset(asset);
    name=String(name??'').trim();
    available_start=String(available_start||'00:00').trim();
    available_end=String(available_end||'23:59').trim();
    max_hours=Number(max_hours??8);
    max_days=Number(max_days??7);
    quantity=kind==='booking'?1:Number(quantity??1);
    rules=String(rules??'').trim();
    enabled=Boolean(enabled);
    if (!['booking','loan'].includes(kind)||!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(asset)
        ||!name||name.length>60||/[\x00-\x1f\x7f]/.test(name)||hasInvisible(name)||hasInvisible(rules)
        ||rules.length>500||!validTime(available_start)||!validTime(available_end)||available_end<=available_start
        ||!Number.isInteger(max_hours)||max_hours<1||max_hours>8
        ||!Number.isInteger(max_days)||max_days<1||max_days>7
        ||!Number.isInteger(quantity)||quantity<1||quantity>999||(kind==='booking'&&quantity!==1))
      taskError('GC_CATALOG_INPUT');
    if (!demo) return rpc('gc_save_resource_catalog',{
      p_id:id,p_revision:revision,p_kind:kind,p_asset:asset,p_name:name,
      p_available_start:available_start,p_available_end:available_end,
      p_max_hours:max_hours,p_max_days:max_days,p_quantity:quantity,p_rules:rules,p_enabled:enabled
    });
    return localChange(()=>{
      localActor(records(),true);
      const rows=localCatalog(), idx=rows.findIndex(c=>c.id===id);
      if (id?(rows[idx]?.revision!==revision||rows[idx]?.kind!==kind):revision!==0) taskError('GC_CATALOG_CONFLICT');
      const assetKey=normKey(asset);
      if (rows.some(c=>normKey(c.asset)===assetKey&&c.id!==id)) taskError('GC_CATALOG_DUPLICATE');
      const item={id:id||crypto.randomUUID(),kind,asset,name,available_start,available_end,max_hours,max_days,quantity,rules,enabled,revision:revision+1,updated_at:now()};
      if (id) rows[idx]=item; else rows.push(item);
      localStorage.setItem(catalogKey,JSON.stringify(rows));
      return item;
    });
  }
  async function setResourceCatalogEnabled(id,revision,enabled) {
    checkConfig();
    if (!id||!Number.isInteger(revision)||revision<1||typeof enabled!=='boolean') taskError('GC_CATALOG_INPUT');
    if (!demo) return rpc('gc_set_resource_catalog_enabled',{p_id:id,p_revision:revision,p_enabled:enabled});
    return localChange(()=>{
      localActor(records(),true);
      const rows=localCatalog(), item=rows.find(c=>c.id===id&&c.revision===revision);
      if (!item) taskError('GC_CATALOG_CONFLICT');
      Object.assign(item,{enabled,revision:revision+1,updated_at:now()});
      localStorage.setItem(catalogKey,JSON.stringify(rows));
      return {...item};
    });
  }
  async function deleteResourceCatalog(id,revision) {
    checkConfig();
    if (!id||!Number.isInteger(revision)||revision<1) taskError('GC_CATALOG_INPUT');
    if (!demo) return rpc('gc_delete_resource_catalog',{p_id:id,p_revision:revision});
    return localChange(()=>{
      localActor(records(),true);
      const rows=localCatalog();
      if (!rows.some(c=>c.id===id&&c.revision===revision)) taskError('GC_CATALOG_CONFLICT');
      localStorage.setItem(catalogKey,JSON.stringify(rows.filter(c=>c.id!==id)));
    });
  }
  async function useResource({kind,asset,name,starts,ends}) {
    checkConfig();
    asset=normAsset(asset);
    name=String(name??'').trim();
    const valid=s=>typeof s==='string'&&s.length===16&&s[10]==='T'&&validDay(s.slice(0,10))&&validTime(s.slice(11));
    if (!['booking','loan'].includes(kind)||!name||name.length>60||hasInvisible(name)||
        !/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(asset)||!valid(starts)||!valid(ends)||starts>=ends) taskError('GC_RESOURCE_INPUT');
    if (!demo) return rpc('gc_use_resource',{p_kind:kind,p_asset:asset,p_name:name,p_starts:starts,p_ends:ends});
    return serviceChange(false,(data,id)=>{
      const localNow=beijing(), nowMs=Date.now(), startMs=bjMs(starts), endMs=bjMs(ends);
      if (ends<=localNow) taskError('GC_RESOURCE_INPUT');
      if (startMs<nowMs-15*60000 || (kind==='booking'&&startMs>nowMs+30*86400000) || (kind==='loan'&&startMs>nowMs+86400000))
        taskError('GC_RESOURCE_WINDOW');
      if ((kind==='booking'&&endMs-startMs>8*3600000) || (kind==='loan'&&endMs-startMs>7*86400000))
        taskError('GC_RESOURCE_DURATION');
      const cat=localCatalog().find(c=>c.kind===kind&&normKey(c.asset)===normKey(asset)&&c.enabled);
      if (!cat) taskError('GC_RESOURCE_UNPUBLISHED');
      if (kind==='booking') {
        if (endMs-startMs>Math.min(8,cat.max_hours)*3600000) taskError('GC_RESOURCE_DURATION');
        if ((cat.available_start!=='00:00'||cat.available_end!=='23:59')&&(
          starts.slice(0,10)!==ends.slice(0,10)||starts.slice(11)<cat.available_start||ends.slice(11)>cat.available_end))
          taskError('GC_RESOURCE_RULE');
      } else if (endMs-startMs>Math.min(7,cat.max_days)*86400000) {
        taskError('GC_RESOURCE_DURATION');
      }
      if (kind==='loan' && data.resources.some(r=>r.user_id===id&&r.kind==='loan'&&!r.closed_at&&r.ends<=localNow))
        taskError('GC_RESOURCE_LOAN');
      if (kind==='booking' && data.resources.filter(r=>r.user_id===id&&r.kind==='booking'&&!r.closed_at&&r.ends>localNow).length>=3)
        taskError('GC_RESOURCE_QUOTA');
      if (kind==='loan' && data.resources.filter(r=>r.user_id===id&&r.kind==='loan'&&!r.closed_at).length>=2)
        taskError('GC_RESOURCE_QUOTA');
      if (data.resources.filter(r=>r.user_id===id&&Date.parse(r.created_at)>=nowMs-3600000).length>=10)
        taskError('GC_RATE_LIMIT');
      const busyCount=data.resources.filter(r=>normKey(r.asset)===normKey(cat.asset)&&!r.closed_at&&r.starts<ends&&
        (starts<r.ends||(r.kind==='loan'&&r.ends<=localNow))).length;
      if (busyCount>=(kind==='loan'?cat.quantity:1)) taskError('GC_RESOURCE_BUSY');
      data.resources.unshift({id:crypto.randomUUID(),user_id:id,kind,asset:cat.asset,name:cat.name,starts,ends,created_at:now(),closed_at:null,closed_by:null,close_reason:''});
    });
  }
  async function closeResource(id) {
    checkConfig();
    if (!demo) return rpc('gc_close_resource',{p_id:id});
    return serviceChange(false,(data,user)=>{
      const row=data.resources.find(r=>r.id===id&&r.user_id===user&&!r.closed_at);
      if (!row) taskError('GC_RESOURCE_STATE');
      row.closed_at=now();
    });
  }
  async function adminCloseResource(id,reason='') {
    checkConfig();
    reason=String(reason??'').trim();
    if (!id||reason.length>200||hasInvisible(reason)) taskError('GC_RESOURCE_STATE');
    if (!demo) return rpc('gc_admin_close_resource',{p_id:id,p_reason:reason});
    return serviceChange(true,(data,actorId)=>{
      const row=data.resources.find(r=>r.id===id&&!r.closed_at);
      if (!row) taskError('GC_RESOURCE_STATE');
      row.closed_at=now();row.closed_by=actorId;row.close_reason=reason;
    });
  }
  async function setNotice(id,body='') {
    checkConfig();
    body=String(body).trim();
    if (!demo) return rpc('gc_notice',{p_id:id,p_body:body});
    return serviceChange(true,data=>{
      if (id===null&&body&&body.length<=1000&&!hasInvisible(body)) {
        data.notices.unshift({id:crypto.randomUUID(),body,posted_at:now(),withdrawn_at:null});
      } else {
        const item=data.notices.find(n=>n.id===id&&!n.withdrawn_at);
        if (!item) taskError('GC_NOTICE_STATE');
        item.withdrawn_at=now();
      }
    });
  }
  async function adminOverview() {
    checkConfig();
    if (!demo) return rpc('gc_admin_overview');
    const users=records();
    localActor(users,true);
    const userMap=new Map(users.map(u=>[u.id,u]));
    const stamp=now(), localNow=beijing();
    const dayMs=86400000, zone=8*3600000;
    const midnight=Math.floor((Date.parse(stamp)+zone)/dayMs)*dayMs-zone;
    const full=participation(service());
    const apps=applications().filter(a=>a.status!=='draft');
    const tasks=localTasks();
    const acts=localActivities();
    const cat=localCatalog();
    const books=users.map(u=>{const b=localBook(u.id);return b?{user_id:u.id,email:u.email,enabled:u.enabled,synced_at:b.synced_at}:null;}).filter(Boolean);
    const feed=[];
    for (const e of full.events) {
      const u=userMap.get(e.user_id); if (!u) continue;
      feed.push({type:'enrollment',user_id:e.user_id,email:u.email,title:e.activity?.name||'活动报名',
        detail:e.removed_at?'已清退':e.cancelled_at?'已取消报名':e.checked_at?'已完成签到':'报名了活动',
        status:e.removed_at?'kicked':e.cancelled_at?'cancelled':e.checked_at?'checked':'joined',
        at:e.checked_at||e.removed_at||e.cancelled_at||e.joined_at});
    }
    for (const r of full.resources) {
      const u=userMap.get(r.user_id); if (!u) continue;
      const isOver=r.kind==='loan'&&!r.closed_at&&r.ends<=localNow;
      feed.push({type:r.kind,user_id:r.user_id,email:u.email,title:r.asset+' · '+r.name,
        detail:(r.kind==='loan'?'仪器借用 ':'设备预约 ')+r.starts.slice(5).replace('T',' ')+'–'+r.ends.slice(5).replace('T',' '),
        status:r.closed_at?(r.kind==='loan'?'returned':'cancelled'):isOver?'overdue':r.kind,
        at:r.closed_at||r.created_at});
    }
    for (const a of apps) {
      const u=userMap.get(a.user_id); if (!u) continue;
      feed.push({type:'application',user_id:a.user_id,email:u.email,title:a.fields?.name||a.fields?.place||kindLabels[a.kind]||a.kind,
        detail:a.school_status==='pending'?'已上报学校待审':a.school_status==='approved'?'学校审批已通过':a.school_status==='rejected'?'学校审批已驳回':
          a.status==='pending'?'提交了新申请':a.status==='approved'?'社团审批已通过':a.status==='rejected'?'社团审批已驳回':'撤回了申请',
        status:a.school_status||a.status,
        at:a.school_reviewed_at||a.school_submitted_at||a.reviewed_at||a.submitted_at||a.updated_at});
    }
    for (const t of tasks) {
      for (const s of t.submissions) {
        const u=userMap.get(s.user_id); if (!u) continue;
        feed.push({type:'task',user_id:s.user_id,email:u.email,title:t.title,
          detail:s.note?'提交任务：'+s.note.slice(0,60):'标记完成了任务',status:'submitted',at:s.submitted_at});
      }
    }
    for (const b of books) {
      feed.push({type:'workbook',user_id:b.user_id,email:b.email,title:'工作簿同步',
        detail:'已自动同步账号工作簿快照',status:'synced',at:b.synced_at});
    }
    feed.sort((a,b)=>(b.at||'').localeCompare(a.at||''));
    const activeTasks=tasks.filter(t=>!t.withdrawn_at&&t.due_at>stamp);
    let pendingTaskSubs=0;
    for (const t of activeTasks) {
      const doneSet=new Set(t.submissions.map(s=>s.user_id));
      for (const uid of t.targets) if (!doneSet.has(uid)) pendingTaskSubs++;
    }
    const recentActivities=acts.map(a=>({
      ...a,
      enrolled_count:full.events.filter(e=>e.activity_id===a.id&&!e.cancelled_at).length,
      checked_count:full.events.filter(e=>e.activity_id===a.id&&!e.cancelled_at&&e.checked_at).length
    })).sort((a,b)=>(b.day+b.starts).localeCompare(a.day+a.starts)).slice(0,6);
    const recentSyncs=[...books].sort((a,b)=>b.synced_at.localeCompare(a.synced_at)).slice(0,6);
    return {
      as_of:stamp,
      members_total:users.filter(u=>u.role==='member').length,
      members_enabled:users.filter(u=>u.role==='member'&&u.enabled).length,
      school_reviewers:users.filter(u=>u.role==='school'&&u.enabled).length,
      accounts_total:users.length,
      synced_workbooks:books.length,
      active_today:users.filter(u=>u.last_opened&&Date.parse(u.last_opened)>=midnight).length,
      active_week:users.filter(u=>u.last_opened&&Date.parse(u.last_opened)>=midnight-6*dayMs).length,
      pending_approvals:apps.filter(a=>a.status==='pending').length,
      school_pending_approvals:apps.filter(a=>a.school_status==='pending').length,
      active_tasks:activeTasks.length,
      pending_task_submissions:pendingTaskSubs,
      overdue_loans:full.resources.filter(r=>r.kind==='loan'&&!r.closed_at&&r.ends<=localNow).length,
      active_bookings:full.resources.filter(r=>r.kind==='booking'&&!r.closed_at&&r.ends>localNow).length,
      active_loans:full.resources.filter(r=>r.kind==='loan'&&!r.closed_at).length,
      catalog_enabled:cat.filter(c=>c.enabled).length,
      catalog_total:cat.length,
      activities_total:acts.length,
      notices_active:full.notices.length,
      recent_activities:recentActivities,
      recent_syncs:recentSyncs,
      recent_feed:feed.slice(0,20)
    };
  }
  async function adminMembersOverview() {
    checkConfig();
    if (!demo) return rpc('gc_admin_members_overview');
    const users=records();
    localActor(users,true);
    const stamp=now(), localNow=beijing();
    const full=participation(service());
    const apps=applications().filter(a=>a.status!=='draft');
    const tasks=localTasks();
    const rows=[];
    for (const u of users) {
      const book=localBook(u.id);
      const evs=full.events.filter(e=>e.user_id===u.id);
      const res=full.resources.filter(r=>r.user_id===u.id);
      const uApps=apps.filter(a=>a.user_id===u.id);
      const subs=tasks.flatMap(t=>t.submissions.filter(s=>s.user_id===u.id));
      if (u.role!=='member'&&!book&&!evs.length&&!res.length&&!uApps.length&&!subs.length) continue;
      let pendingTasks=0;
      for (const t of tasks) {
        if (!t.withdrawn_at&&t.due_at>stamp&&t.targets.includes(u.id)&&!t.submissions.some(s=>s.user_id===u.id)) pendingTasks++;
      }
      const dates=[
        ...evs.map(e=>e.checked_at||e.joined_at),
        ...res.map(r=>r.closed_at||r.created_at),
        ...uApps.map(a=>a.school_reviewed_at||a.reviewed_at||a.submitted_at||a.updated_at),
        ...subs.map(s=>s.submitted_at),
        book?.synced_at
      ].filter(Boolean).sort();
      rows.push({
        user_id:u.id,email:u.email,enabled:u.enabled,created_at:u.created_at,role:u.role,
        opens:u.opens,last_opened:u.last_opened,synced_at:book?.synced_at??null,
        enrollments:evs.filter(e=>!e.cancelled_at).length,
        checked:evs.filter(e=>!e.cancelled_at&&e.checked_at).length,
        bookings:res.filter(r=>r.kind==='booking').length,
        loans:res.filter(r=>r.kind==='loan').length,
        overdue:res.filter(r=>r.kind==='loan'&&!r.closed_at&&r.ends<=localNow).length,
        applications:uApps.length,
        pending_apps:uApps.filter(a=>a.status==='pending').length,
        approved_apps:uApps.filter(a=>a.status==='approved').length,
        submissions:subs.length,
        tasks_pending:pendingTasks,
        last_activity_at:dates.length?dates[dates.length-1]:null
      });
    }
    return rows.sort((a,b)=>(b.last_activity_at||b.synced_at||b.created_at||'').localeCompare(a.last_activity_at||a.synced_at||a.created_at||'')||a.email.localeCompare(b.email));
  }
  async function adminMemberData(userId) {
    checkConfig();
    if (!userId) fail('请选择成员。');
    if (!demo) return rpc('gc_admin_member_data',{p_user:userId});
    const users=records();
    localActor(users,true);
    const u=users.find(r=>r.id===userId);
    if (!u) return {profile:null,summary:{},enrollments:[],resources:[],applications:[],submissions:[],notices:[]};
    const stamp=now(), localNow=beijing();
    const book=localBook(u.id);
    const full=participation(service(),u.id);
    const res=full.resources.map(r=>({...r,is_overdue:r.kind==='loan'&&!r.closed_at&&r.ends<=localNow}));
    const apps=applications().filter(a=>a.user_id===u.id&&a.status!=='draft')
      .map(a=>({school_status:null,school_submitted_at:null,school_submit_note:'',school_reviewed_at:null,school_reviewer_email:null,school_opinion:'',approval_stage:'club',...a}))
      .sort((a,b)=>(b.submitted_at||'').localeCompare(a.submitted_at||''));
    const tasks=localTasks();
    const subs=tasks.flatMap(t=>t.submissions.filter(s=>s.user_id===u.id)
      .map(s=>({...s,task_id:t.id,title:t.title,due_at:t.due_at,withdrawn_at:t.withdrawn_at})))
      .sort((a,b)=>b.submitted_at.localeCompare(a.submitted_at));
    let assigned=0, pending=0;
    for (const t of tasks) {
      if (t.withdrawn_at||!t.targets.includes(u.id)) continue;
      assigned++;
      if (t.due_at>stamp&&!t.submissions.some(s=>s.user_id===u.id)) pending++;
    }
    return {
      profile:{id:u.id,email:u.email,enabled:u.enabled,created_at:u.created_at,role:u.role,
        opens:u.opens,last_opened:u.last_opened,workbook_synced_at:book?.synced_at??null},
      summary:{
        enrollments:full.events.filter(e=>['joined','waiting','checked','removed'].includes(e.status)).length,
        checked:full.events.filter(e=>e.status==='checked').length,
        waiting:full.events.filter(e=>e.status==='waiting').length,
        bookings:res.filter(r=>r.kind==='booking').length,
        loans:res.filter(r=>r.kind==='loan').length,
        overdue_loans:res.filter(r=>r.is_overdue).length,
        applications:apps.length,
        pending_apps:apps.filter(a=>a.status==='pending').length,
        approved_apps:apps.filter(a=>a.status==='approved').length,
        school_pending_apps:apps.filter(a=>a.school_status==='pending').length,
        submissions:subs.length,
        tasks_assigned:assigned,
        tasks_pending:pending
      },
      enrollments:full.events,
      resources:res,
      applications:apps,
      submissions:subs,
      notices:full.notices
    };
  }
  return Object.freeze({myParticipation,adminParticipation,enroll,adminRemoveEnrollment,useResource,closeResource,adminCloseResource,setNotice,
    resourceCatalog,saveResourceCatalog,setResourceCatalogEnabled,deleteResourceCatalog,
    adminWorkbench,setAdminWorkbench,normKey,normAsset,
    adminOverview,adminMembersOverview,adminMemberData,
    saveApplication,withdrawApplication,myApplications,adminApplications,reviewApplications,
    escalateApplications,schoolReviewApplications,
    applicationStats,exportApplications,applicationDetail,memberSubmissions,deviceKey,syncWorkbook,myWorkbook,adminWorkbooks,adminWorkbook,activities,saveActivity,deleteActivity,
    mode,message,register,login,demoAdmin,demoSchool,me,logout,observe,list,setEnabled,setRole,remove,opened,share,
    publishTask,withdrawTask,myTasks,submitTask,taskList,taskProgress,adminStats});
})();
