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
  const eventKey = prefix + ':logout';
  // 同一来源的不同 Pages 子目录，或演示切换为正式项目，也不能复用上一个账号的暂存。
  const ownerKey = 'gc.center.v1:book-owner';
  const recoveryKey = 'gc.desk.tab.v1:srcdoc';
  const adminId = 'demo-admin';
  const clean = v => String(v).trim().toLowerCase();
  const now = () => new Date().toISOString();
  class AccountError extends Error {
    constructor(message,code='input') { super(message); this.code = code; }
  }
  function fail(message,code) { throw new AccountError(message,code); }
  function message(error) {
    return error instanceof AccountError ? error.message : '操作未完成。请检查站点存储权限和网络后重试。';
  }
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
  function visible(row) {
    const {id,email,role,created_at,enabled,opens,last_opened,summary,shared_at} = row;
    return {id,email,role,created_at,enabled,opens,last_opened,summary,shared_at};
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
  function localTarget(users,id) {
    const actor=localActor(users,true);
    const row=users.find(r=>r.id===id);
    if (!row || row.role==='admin' || actor.id===id) fail('只能管理其他普通账号。');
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
      const saved=records().find(r=>r.email===email && r.role==='member');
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
      if (e.key===eventKey && e.newValue && JSON.parse(e.newValue).id===readSession()?.id) {
        reset();
        callback();
      } else if (demo && (e.key===usersKey || e.key===null)) callback();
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
  async function remove(id) {
    checkConfig();
    if (!demo) return rpc('gc_delete_user',{p_user:id});
    const users=records();
    localTarget(users,id);
    write(users.filter(u=>u.id!==id));
  }
  async function opened() {
    checkConfig();
    if (!demo) return rpc('gc_open');
    const users=records(),row=localActor(users);
    row.opens++;
    row.last_opened=now();
    write(users);
  }
  async function share(values) {
    checkConfig();
    const {registrations,attendance,trainings,equipment}=values;
    const summary={registrations,attendance,trainings,equipment};
    if (!Object.values(summary).every(n=>Number.isInteger(n) && n>=0 && n<=2147483647) || attendance>registrations)
      fail('概览数字有误，请核对工作簿。');
    if (!demo) return rpc('gc_share',{p_registrations:registrations,p_attendance:attendance,p_trainings:trainings,p_equipment:equipment});
    const users=records(),row=localActor(users);
    row.summary=summary;row.shared_at=now();
    write(users);
  }
  return Object.freeze({mode,message,register,login,demoAdmin,me,logout,observe,list,setEnabled,remove,opened,share});
})();
