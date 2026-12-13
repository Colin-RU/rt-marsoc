/**
 * Run with Node 24+: node tests/request-flow.mjs
 * No network, project keys, writes or real accounts. Both live source files are re-read.
 * Simulates the DB driver and the Discord REST transport only; SQL and platform policies
 * themselves still require separate testing.
 */
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {webcrypto} from 'node:crypto';
import assert from 'node:assert/strict';

const read = file => readFileSync(new URL('../' + file,import.meta.url),'utf8').replace(/^\uFEFF/,'');
const transpile = src => stripTypeScriptTypes(src,{mode:'transform'});
const queueSource = transpile(read('supabase/functions/recruit/review.ts').replace(/\bexport\s+async\s+function\s+processQueue\b/,'async function processQueue'));
const apiSource = transpile(read('supabase/functions/recruit/index.ts')
  .replace(/^\s*import\s+postgres\s+from\s+['"]npm:postgres@[^'"]+['"];?/m,'')
  .replace(/^\s*import\s*\{\s*processQueue\s*\}\s*from\s*['"]\.\/review\.ts['"];?/m,''));
const program = new vm.Script(
  'const processQueue=(()=>{\n'+queueSource+'\nreturn processQueue})();\n'+apiSource,
  {filename:'rt-mock-api.js'});

const GUILD='1247656799423824016', PUBLIC='1284348924823339008';
const TEAM='1247656799436537892', SENIOR='1302072054706606214', TOP='1247656799436537893';
const PLAYER='1300239324310143088', USMC='1581379884482306079', NOVICE='1247656799423824023', KEEP='960000000000000010';
const CANDIDATE='960000000000000001', STAFF='960000000000000002', OUTSIDER='960000000000000003', BOT='960000000000000004';
const AUTH='x'.repeat(96), TOKEN='mock-only', PEPPER='mock pepper';
const JOINED='2026-12-10T12:00:00.000000+00:00';
const origin='https://colin-ru.github.io';
const fields={nick:'Alex Reed',uid:CANDIDATE,experience:'Впервые в игре',about:'Тест без персональных данных',schedule:'Выходные',consent:true,website:''};
const dmId=uid=>String(BigInt(uid)+100n);
const json=(data,status=200)=>status===204?new Response(null,{status}):Response.json(data,{status});
const fakeFailure=(message)=>{throw Error(message)};
function scenario(){
  const actors={
    [CANDIDATE]:{roles:[NOVICE,KEEP],nick:'Old Name'},
    [STAFF]:{roles:[TEAM]},
    [OUTSIDER]:{roles:['1247656799436537890']},
    [BOT]:{roles:[],bot:true}
  };
  const secrets={'recruit-discord':TOKEN,'recruit-pepper':PEPPER,'recruit-cron':AUTH};
  const challenges=new Map(), cooldown=new Map(), notes=[], posts=[], roleEvents=[], failures=[], calls=[];
  const admissions=new Map(), nickEvents=[];
  const flags={closedDM:false,failOnce:false,blockRoom:false};
  let row, handler, clock=0;
  let bg=[];
  const idResult=()=>[{id:row.id}];
  const pending=()=>row && !row.review_token && (['pending','approving'].includes(row.status)||row.review_state.closed===false);
  async function sql(parts,...a){
    const q=parts.join('?').trim().replace(/\s+/g,' ').toLowerCase();
    if(q.includes('from private.rt_login_code')){assert.equal(row.status,'approved');assert.equal(a[0],CANDIDATE);return [{pin:'031492',ref:webcrypto.randomUUID(),valid_to:new Date(Date.now()+86400000)}]}
    if(q.includes('from vault.decrypted_secrets')){
      assert.ok(secrets[a[0]],'Unrecognized mock secret name');
      return [{v:secrets[a[0]]}];
    }
    if(q.startsWith('insert into private.throttle')){
      const [k,seconds,max]=a, rec=cooldown.get(k);
      const n=rec && rec.until>clock ? rec.n+1:1;
      if(n>max)return [];
      cooldown.set(k,{n,until:n===1?clock+seconds:rec.until});return [{n}];
    }
    if(q.startsWith('select 1 from private.rt_admissions')){
      assert.equal(q,'select 1 from private.rt_admissions where uid=? and approved_at>=?::timestamptz limit 1');
      const [uid,joined]=a;
      assert.equal(joined,actors[uid].joined_at??JOINED);
      return Date.parse(admissions.get(uid))>=Date.parse(joined)?[{one:1}]:[];
    }
    if(q.startsWith('insert into private.challenges')){
      const [sid,uid,digest]=a;
      challenges.set(uid,{sid,uid,digest,attempts:0,expires:clock+600});return [];
    }
    if(q.startsWith('update private.challenges')){
      const [uid,sid,digest]=a,c=challenges.get(uid);
      if(!c||sid!==c.sid||c.attempts>=5||c.expires<=clock)return [];
      c.attempts++;return [{ok:c.digest===digest}];
    }
    if(q.startsWith('delete from private.challenges')){
      for(const [uid,c] of challenges)if(c.sid===a[0]&&(!a[1]||uid===a[1]))challenges.delete(uid);
      return [];
    }
    if(q.startsWith('select 1 from private.forms'))return row&&row.uid===a[0]?[{one:1}]:[];
    if(q.startsWith('with validated as')){
      const [sid,uid,digest,nick,experience,about,schedule]=a;
      const c=challenges.get(uid);
      if(!c||c.sid!==sid||c.digest!==digest||c.expires<=clock||row)return [];
      challenges.delete(uid);
      row={id:webcrypto.randomUUID(),uid,nick,experience,about,schedule,status:'pending',review_state:{},review_token:null,message_id:null};
      return idResult();
    }
    if(q.startsWith('select id from private.forms'))return pending()?idResult():[];
    if(q.includes('set review_token = gen_random_uuid()')){
      if(!pending()||a[0]!==row.id)return [];
      row.review_token=webcrypto.randomUUID();return [structuredClone(row)];
    }
    if(q.startsWith('update private.forms')){
      assert.equal(a.at(-2),row.id);
      assert.equal(a.at(-1),row.review_token);
      if(q.includes('set review_token=null')){row.review_token=null;return []}
      if(q.includes('set review_state=?')){
        row.review_state=JSON.parse(a[0]); row.message_id=a[1];return idResult();
      }
      if(q.includes('set status=?')){
        if(row.status!=='pending'||!row.message_id)return [];
        [row.status,row.reviewer]=a;row.review_state.closed=false;return idResult();
      }
      if(q.includes("set status='approved'")){
        assert.equal(row.status,'approving');row.status='approved';return idResult();
      }
      if(q.includes("set status='pending'")){
        row.status='pending';row.reviewer=null;return [];
      }
    }
    fakeFailure('Unrecognized query in SQL stub: '+q.slice(0,100));
  }
  async function transport(input,init){
    // No network delegation exists: all URLs are parsed and handled in memory.
    const dest=new URL(input);
    assert.equal(dest.origin,'https://discord.com');assert.ok(dest.pathname.startsWith('/api/v10/'));
    assert.equal(init.headers.Authorization,'Bot '+TOKEN);
    const path=decodeURIComponent(dest.pathname.slice(8)),p=path.split('/'),method=init.method;
    calls.push([method,path]);
    const body=init.body===undefined?null:JSON.parse(init.body);
    if(p[1]==='guilds'&&p[2]===GUILD&&p[3]==='members'){
      const id=p[4],m=actors[id];
      if(!m)return json({code:10007},404);
      const member=()=>json({user:{id,bot:!!m.bot},nick:m.nick??null,roles:m.roles,pending:!!m.pending,joined_at:m.joined_at??JOINED});
      if(method==='GET')return member();
      if(method==='PATCH'){
        assert.equal(path,'/guilds/'+GUILD+'/members/'+CANDIDATE);
        assert.equal(row?.status,'approved','Nickname changed before persisted approval');
        assert.equal(row.reviewer,STAFF);
        assert.deepEqual(body,{nick:row.nick},'Only change the guild nickname from the submitted form');
        nickEvents.push(body.nick);
        m.nick=body.nick;
        return member();
      }
      assert.equal(id,CANDIDATE);assert.equal(p[5],'roles');
      const role=p[6];
      if(flags.failOnce&&role===USMC){flags.failOnce=false;return json({code:50013},403)}
      assert.ok(method==='PUT'?[PLAYER,USMC].includes(role):method==='DELETE'&&role===NOVICE);
      roleEvents.push([method,role]);
      if(method==='PUT')m.roles=[...new Set([...m.roles,role])];
      else m.roles=m.roles.filter(v=>v!==role);
      return json(null,204);
    }
    if(path==='/users/@me/channels'&&method==='POST'){
      const uid=body.recipient_id;
      assert.ok(actors[uid]);
      if(flags.blockRoom&&uid===CANDIDATE)return json({code:50007},403);
      return json({type:1,id:dmId(uid),recipients:[{id:uid}]});
    }
    if(p[1]==='channels'&&p[3]==='messages'){
      const room=p[2];
      if(method==='POST'||method==='PATCH'){
        assert.deepEqual(body.allowed_mentions,{parse:[]});
        if(flags.closedDM&&room===dmId(CANDIDATE))return json({code:50007},403);
        if(room===PUBLIC){
          if(flags.failPost&&method==='POST')return json({code:50013},403);
          const serialized=JSON.stringify(body);
          for(const privateText of [fields.nick,fields.uid,fields.about,fields.schedule,fields.experience,row?.id].filter(Boolean))
            assert.ok(!serialized.includes(privateText),'Personal details in public message');
        }
        let post;
        if(method==='PATCH'){
          post=posts.find(m=>m.id===p[4]&&m.channel_id===room);
          if(!post)return json({code:10008},404);
          Object.assign(post,body);
        } else {
          post={...body,id:String(980000000000000000n+BigInt(posts.length)),channel_id:room,reactions:{}};
          posts.push(post);
        }
        return json(post);
      }
      if(p[5]==='reactions'){
        if(flags.failMark&&room===PUBLIC&&method==='PUT')return json({code:50013},403);
        const post=posts.find(m=>m.id===p[4]&&m.channel_id===room);
        if(!post)return json({code:10008},404);
        const arr=post.reactions[p[6]] ||= [];
        if(method==='PUT'){if(!arr.includes(BOT))arr.push(BOT);return json(null,204)}
        if(method==='GET')return json(arr.map(id=>({id,bot:id===BOT})));
      }
    }
    fakeFailure('Unexpected endpoint in Discord mock: '+method+' '+path);
  }
  const guard=fn=>async(...args)=>{try{return await fn(...args)}catch(e){failures.push(e);throw e}};
  const context=vm.createContext({
    crypto:webcrypto, TextEncoder, TextDecoder, URL, Request, Response, Headers, AbortSignal,
    structuredClone, setTimeout, clearTimeout, fetch:guard(transport),
    console:{warn:(...args)=>notes.push(args),log:()=>{},error:()=>{}},
    Deno:{env:{get:key=>key==='SUPABASE_DB_URL'?'mock://database.invalid':undefined},serve:cb=>{handler=cb}},
    EdgeRuntime:{waitUntil:promise=>bg.push(promise)},
    postgres:url=>{assert.equal(url,'mock://database.invalid');return guard(sql)}
  },{codeGeneration:{strings:false,wasm:false}});
  program.runInContext(context,{timeout:2000});
  assert.equal(typeof handler,'function');
  async function invoke(data,route='',headers={}){
    const body=JSON.stringify(data);
    const req=new Request('https://mock.invalid/recruit'+route,{
      method:'POST',headers:{origin,'content-type':'application/json','content-length':String(Buffer.byteLength(body)),'cf-connecting-ip':'192.0.2.2',...headers},body
    });
    const res=await handler(req);
    if(data?.action==='submit'&&res.ok){
      const recorded=await res.clone().json();
      assert.equal(typeof recorded.notified,'boolean');
      if(recorded.notified){
        assert.ok(row?.message_id && row?.review_state.alerted);
        assert.equal(row.message_id,alerts()[0]?.id);
        assert.ok(alerts()[0]?.reactions['🔎']?.includes(BOT));
      }
    }
    await Promise.all(bg);bg=[];
    if(failures.length)throw failures[0];
    assert.equal(res.headers.get('access-control-allow-origin'),origin);
    assert.equal(res.headers.get('cache-control'),'no-store');
    return [res.status,await res.json()];
  }
  const code=(uid=CANDIDATE)=>invoke({action:'code',uid,website:''});
  const queue=async (errorOK=false)=>{
    const [status,data]=await invoke({},'/queue',{'x-rt-cron':AUTH});
    assert.equal(status,200);assert.equal(data.ok,true);
    if(!errorOK)assert.equal(data.work.errors,0);return data.work;
  };
  const dm=uid=>posts.filter(p=>p.channel_id===dmId(uid));
  const alerts=()=>posts.filter(p=>p.channel_id===PUBLIC);
  async function prepare(){
    const [status,data]=await code();
    assert.equal(status,200);assert.ok(data.ok&&data.session);
    assert.equal(dm(CANDIDATE).length,1);
    const secret=dm(CANDIDATE)[0].embeds[0].description.match(/\b\d{6}\b/)?.[0];
    assert.ok(secret);assert.ok(!JSON.stringify(data).includes('"'+secret+'"'));
    assert.notEqual(challenges.get(CANDIDATE)?.digest,secret);
    assert.equal(alerts().length,0);
    return {...fields,action:'submit',session:data.session,code:secret};
  }
  async function intake(){
    const form=await prepare();
    const [status,data]=await invoke(form);
    assert.equal(status,200);assert.ok(data.ok);assert.match(data.ref,/^[0-9A-F]{8}$/);
    assert.equal(data.notified,true);
    assert.ok(alerts()[0].embeds[0].title.includes(data.ref));
    assert.equal(row.status,'pending');assert.equal(challenges.size,0);
    assert.equal(alerts().length,1);assert.deepEqual(alerts()[0].reactions['🔎'],[BOT]);
    assert.deepEqual(roleEvents,[]);assert.deepEqual(nickEvents,[]);return form;
  }
  const react=(post,emoji,id)=>{post.reactions[emoji]=[...new Set([...(post.reactions[emoji]||[]),id])]};
  async function open(){
    react(alerts()[0],'🔎',STAFF);await queue();
    const card=dm(STAFF)[0];assert.ok(card);
    for(const text of [fields.uid,fields.nick,fields.about,fields.schedule,fields.experience])assert.ok(JSON.stringify(card).includes(text));
    assert.deepEqual(Object.keys(card.reactions).sort(),['✅','❌'].sort());
    return card;
  }
  return {actors,admissions,flags,posts,roleEvents,nickEvents,notes,challenges,calls,invoke,code,queue,dm,alerts,prepare,intake,react,open,
    get row(){return row},advance:n=>{clock+=n}};
}

let tests=0;
async function test(name,run){
  const s=scenario();
  try{
    const comment=await run(s);
    if(s.row?.status!=='approved')assert.deepEqual(s.nickEvents,[],'No nickname change without approval');
    const expectedWarnings=name.startsWith('Failure of ')||name.startsWith('Partial Discord role grant') ? 1:0;
    assert.equal(s.notes.length,expectedWarnings,'unexpected warning count');
    for(const entry of s.notes){
      assert.equal(entry[0],'RT review deferred');
      assert.match(entry[1],/^[A-F0-9]{8}$/);
      assert.equal(entry[2],403);
      assert.equal(entry[3],50013);
      assert.ok(!JSON.stringify(entry).includes(fields.uid));
    }
    console.log('PASS',name,comment||'');tests++;
  }catch(error){console.error('FAIL',name);throw error}
}
await test('New member / confirmed form, public alert, private review, approval and retry',async s=>{
  const submitted=await s.intake();
  assert.equal((await s.invoke(submitted))[1].error,'code');
  s.react(s.alerts()[0],'🔎',OUTSIDER);s.react(s.alerts()[0],'🔎',CANDIDATE);
  await s.queue();assert.equal(s.dm(OUTSIDER).length,0);assert.equal(s.dm(CANDIDATE).length,1);
  const card=await s.open();
  s.react(card,'✅',OUTSIDER);await s.queue();assert.deepEqual(s.roleEvents,[]);
  assert.deepEqual(s.nickEvents,[]);assert.equal(s.actors[CANDIDATE].nick,'Old Name');
  s.react(card,'✅',STAFF);await s.queue();await s.queue();
  assert.equal(s.row.status,'approved');assert.equal(s.row.review_state.closed,true);
  assert.deepEqual(s.nickEvents,[submitted.nick]);assert.equal(s.actors[CANDIDATE].nick,submitted.nick);
  assert.deepEqual(s.roleEvents,[['PUT',PLAYER],['PUT',USMC],['DELETE',NOVICE]]);
  assert.deepEqual(s.actors[CANDIDATE].roles,[KEEP,PLAYER,USMC]);
  assert.equal(s.dm(CANDIDATE).length,2);assert.equal(s.alerts().length,1);
  const grant=s.dm(CANDIDATE)[1].embeds[0].description;
  assert.ok(grant.includes('031492')&&grant.includes('#activate/')&&grant.includes('24 часа'));
  assert.ok(!JSON.stringify([...s.dm(STAFF),...s.alerts(),...s.notes,s.row]).includes('031492'));
  assert.equal(s.dm(STAFF).length,1);assert.ok(!JSON.stringify(card).includes(fields.nick));
});
await test('Discord nickname limit rejects 33 characters and accepts exactly 32',async s=>{
  const form=await s.prepare(),nick='A'.repeat(32);
  assert.deepEqual(await s.invoke({...form,nick:nick+'x'}),[400,{error:'invalid'}]);
  assert.ok(!s.row);assert.equal(s.alerts().length,0);
  assert.equal((await s.invoke({...form,nick}))[0],200);
  assert.equal(s.row.nick,nick);
  s.react(s.alerts()[0],'🔎',STAFF);await s.queue();
  s.react(s.dm(STAFF)[0],'✅',STAFF);await s.queue();
  assert.deepEqual(s.nickEvents,[nick]);assert.equal(s.actors[CANDIDATE].nick,nick);
});
await test('Already matching guild nickname needs no update',async s=>{
  s.actors[CANDIDATE].nick=fields.nick;
  await s.intake();const card=await s.open();
  s.react(card,'✅',STAFF);await s.queue();await s.queue();
  assert.equal(s.row.status,'approved');assert.equal(s.row.review_state.closed,true);
  assert.deepEqual(s.nickEvents,[]);
});
for(const [label,role] of [['RT Team',TEAM],['Senior Admin',SENIOR],['Supreme Administrator',TOP]]){
  await test(label+' / denied as applicant', async s=>{
    s.actors[CANDIDATE].roles=[role];
    const [status,data]=await s.code();
    assert.ok([400,403,409].includes(status));assert.ok(data.error);
    assert.equal(s.challenges.size,0);assert.equal(s.posts.length,0);assert.deepEqual(s.roleEvents,[]);assert.ok(!s.row);
    return status+' '+data.error;
  })
}
await test('Bot / no challenge or application',async s=>{
  assert.deepEqual(await s.code(BOT),[400,{error:'membership'}]);
  assert.equal(s.challenges.size,0);assert.equal(s.posts.length,0);assert.deepEqual(s.roleEvents,[]);
});
for(const [label,roles] of [['Player RT',[PLAYER]],['USMC',[USMC]],['Player RT + USMC',[PLAYER,USMC]]]){
  await test(label+' / legacy roles without approval allow application only',async s=>{
    const original=[...roles,KEEP];
    s.actors[CANDIDATE].roles=[...original];
    s.admissions.set(OUTSIDER,JOINED);
    await s.intake();await s.open();
    assert.equal(s.row.status,'pending');assert.deepEqual(s.roleEvents,[]);
    assert.deepEqual(s.actors[CANDIDATE].roles,original);
    assert.equal(s.admissions.has(CANDIDATE),false);
  });
  await test(label+' / approved since latest join is already a member',async s=>{
    s.actors[CANDIDATE].roles=roles;
    s.admissions.set(CANDIDATE,JOINED);
    assert.deepEqual(await s.code(),[409,{error:'member'}]);
    assert.equal(s.challenges.size,0);assert.equal(s.posts.length,0);assert.deepEqual(s.roleEvents,[]);
  });
}
await test('Rejoining after approval allows a fresh application',async s=>{
  s.actors[CANDIDATE].roles=[PLAYER,USMC];
  s.admissions.set(CANDIDATE,JOINED);
  s.actors[CANDIDATE].joined_at='2026-12-10T15:00:01.000000+03:00';
  await s.intake();assert.deepEqual(s.actors[CANDIDATE].roles,[PLAYER,USMC]);
});
await test('Approval after code delivery blocks a duplicate submission',async s=>{
  const form=await s.prepare();s.admissions.set(CANDIDATE,'2026-12-11T00:00:00Z');
  assert.deepEqual(await s.invoke(form),[409,{error:'member'}]);
  assert.ok(!s.row);assert.deepEqual(s.roleEvents,[]);assert.equal(s.alerts().length,0);
});
await test('Missing or invalid join time fails closed',async s=>{
  s.actors[CANDIDATE].joined_at='not a date';
  assert.deepEqual(await s.code(),[503,{error:'discord'}]);
  assert.equal(s.posts.length,0);assert.deepEqual(s.roleEvents,[]);
});
for (const flag of ['closedDM','blockRoom']) {
  await test('Private messages unavailable during '+flag,async s=>{
    s.flags[flag]=true;
    const [status,data]=await s.code();
    assert.ok([400,403].includes(status));assert.ok(data.error);
    assert.equal(s.challenges.size,0);assert.equal(s.posts.length,0);assert.ok(!s.row);assert.deepEqual(s.roleEvents,[]);
    return status+' '+data.error;
  });
}
await test('Decline / preserve original roles',async s=>{
  await s.intake();const card=await s.open();s.react(card,'❌',STAFF);await s.queue();
  assert.equal(s.row.status,'rejected');assert.ok(!s.dm(CANDIDATE).at(-1).embeds[0].description.includes('#activate/'));assert.deepEqual(s.roleEvents,[]);assert.equal(s.dm(CANDIDATE).length,2);
});
await test('Bad OTP, no consent and expiry do not create an application',async s=>{
  const form=await s.prepare();
  assert.equal((await s.invoke({...form,consent:false}))[0],400);
  const bad={...form,code:form.code==='000000'?'000001':'000000'};
  assert.equal((await s.invoke(bad))[1].error,'code');
  s.advance(601);assert.equal((await s.invoke(form))[1].error,'code');
  assert.equal(s.alerts().length,0);assert.ok(!s.row);assert.deepEqual(s.roleEvents,[]);
});
await test('Newcomer became staff before OTP submission',async s=>{
  const form=await s.prepare();s.actors[CANDIDATE].roles.push(TEAM);
  const [status,data]=await s.invoke(form);assert.ok([400,403,409].includes(status));
  assert.equal(s.alerts().length,0);assert.deepEqual(s.roleEvents,[]);assert.ok(!s.row);
  return status+' '+data.error;
});
await test('Reviewer loses staff role before decision',async s=>{
  await s.intake();const card=await s.open();s.actors[STAFF].roles=[];s.react(card,'✅',STAFF);await s.queue();
  assert.equal(s.row.status,'pending');assert.deepEqual(s.roleEvents,[]);assert.ok(!JSON.stringify(card).includes(fields.nick));
});
await test('Partial Discord role grant / retry without losing the newcomer role',async s=>{
  await s.intake();const card=await s.open();s.flags.failOnce=true;s.react(card,'✅',STAFF);
  const first=await s.queue(true);assert.equal(first.errors,1);assert.equal(s.row.status,'approving');
  assert.deepEqual(s.nickEvents,[]);
  assert.deepEqual(s.actors[CANDIDATE].roles,[NOVICE,KEEP,PLAYER]);
  await s.queue();assert.equal(s.row.status,'approved');assert.deepEqual(s.roleEvents,[['PUT',PLAYER],['PUT',USMC],['DELETE',NOVICE]]);
  assert.deepEqual(s.nickEvents,[fields.nick]);
});
await test('Origin and queue authorization',async s=>{
  assert.equal((await s.invoke({action:'code',uid:CANDIDATE},'',{origin:'https://other.invalid'}))[0],403);
  assert.equal((await s.invoke({},'/queue'))[0],403);assert.equal(s.calls.length,0);
});
await test('Legacy apply cannot enqueue a request, send a DM or assign roles',async s=>{
  const [status,data]=await s.invoke({...fields,action:'apply'});
  assert.ok([400,409,410,422,426].includes(status),String(status));
  assert.ok(data.error);
  assert.equal(s.posts.length,0);assert.equal(s.calls.length,0);
  assert.ok(!s.row);assert.deepEqual(s.roleEvents,[]);
});
for(const flag of ['failPost','failMark']){
  await test('Failure of '+flag+' reports delivery pending, queue restores a single notification',async s=>{
    const form=await s.prepare();s.flags[flag]=true;
    const [status,data]=await s.invoke(form);
    assert.equal(status,200);assert.equal(data.notified,false);assert.equal(data.ok,true);
    assert.match(data.ref,/^[0-9A-F]{8}$/);assert.equal(s.row.status,'pending');
    assert.equal(s.alerts().length,flag==='failPost'?0:1);
    assert.equal(s.dm(CANDIDATE).length,1);assert.equal(s.dm(STAFF).length,0);
    assert.deepEqual(s.roleEvents,[]);assert.ok(!s.row.reviewer);
    s.flags[flag]=false;
    await s.queue();await s.queue();
    assert.equal(s.alerts().length,1);assert.equal(s.row.message_id,s.alerts()[0].id);
    assert.ok(s.alerts()[0].embeds[0].title.includes(data.ref));
    assert.deepEqual(s.alerts()[0].reactions['🔎'],[BOT]);
    assert.deepEqual(s.roleEvents,[]);assert.equal(s.dm(CANDIDATE).length,1);
    const card=await s.open();
    s.react(card,'❌',STAFF);await s.queue();
    assert.equal(s.row.status,'rejected');assert.equal(s.row.reviewer,STAFF);
    assert.equal(s.alerts().length,1);assert.deepEqual(s.roleEvents,[]);
  });
}
await test('Applicant cannot approve by reacting to identity DM or public announcement',async s=>{
  await s.intake();const dm=s.dm(CANDIDATE)[0];
  assert.deepEqual(Object.keys(dm.reactions),[]);
  for(const p of [dm,s.alerts()[0]])for(const id of [CANDIDATE,OUTSIDER]){
    for(const icon of ['✅','❌','🔎'])s.react(p,icon,id);
  }
  await s.queue();await s.queue();
  assert.equal(s.row.status,'pending');assert.ok(!s.row.reviewer);
  assert.equal(s.dm(CANDIDATE).length,1);assert.equal(s.dm(OUTSIDER).length,0);
  assert.deepEqual(s.roleEvents,[]);
});
await test('Only a private staff vote can grant access, even if applicant becomes staff after submission',async s=>{
  await s.intake();s.actors[CANDIDATE].roles.push(TOP);
  s.react(s.alerts()[0],'🔎',CANDIDATE);s.react(s.alerts()[0],'✅',CANDIDATE);s.react(s.alerts()[0],'✅',STAFF);
  await s.queue();
  assert.equal(s.dm(CANDIDATE).length,1);assert.equal(s.row.status,'pending');assert.deepEqual(s.roleEvents,[]);
  const card=await s.open();s.react(card,'✅',CANDIDATE);await s.queue();
  assert.equal(s.row.status,'pending');assert.deepEqual(s.roleEvents,[]);
  s.react(card,'✅',STAFF);await s.queue();
  assert.equal(s.row.reviewer,STAFF);assert.equal(s.row.status,'approved');
});
console.log(tests+' isolated tests passed. No live network, database or Discord actions.');
