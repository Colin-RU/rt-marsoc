// Node 24, offline. Run with node --test tests/quiz-results.mjs
// The production scorer and both delivery paths run here. Database and Discord are in memory.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'

globalThis.fetch=()=>{throw Error('Network disabled for this test')}
const {recordQuiz,flushBadges,quizLibrary,makeRound}=await import('../supabase/functions/gallery/quiz.ts')

const guild='990000000000000001',alice='990000000000000002',bob='990000000000000003'
const keep='990000000000000004',forged='990000000000000005'
const badgeId='1581722092305645721',badgeName='🎓 | Зачёт — Лор кампании'
const base='/guilds/'+guild, memberPath=uid=>base+'/members/'+uid
const target=uid=>memberPath(uid)+'/roles/'+badgeId
const completed='2026-12-13T10:00:00Z'
const pass=[0,1,2,0,0],fail=[0,1,2,1,0]
const bank=Array.from({length:5},(_,i)=>['Q'+i,['A','B','C'],i%3,'Explanation '+i])
const lesson=id=>({id,title:'Title '+id,guideIds:[id],questions:bank})
const exams=['unit-info','lore','reports','movement','cqb','transport','acre'].map(id=>({
  ...lesson(id),parts:id==='reports'?[lesson('reports-a')]:[],
  // Neither the database's course fields nor the browser may choose a Discord role.
  roleId:forged,roleName:'Untrusted catalog value'
}))
const input=(patch={})=>({chapterId:'lore',attemptId:randomUUID(),answers:pass,
  uid:bob,roleId:forged,roleName:'Forged',passed:true,title:'Fake',score:999,total:999,...patch})
const expect=(ok,status=400,code='invalid')=>{if(!ok)throw Error(status+' '+code)}
const digest=async s=>createHash('sha256').update(s).digest('hex')

function scenario(t){
  const results=new Map(),badges=new Map(),requests=[],writes=[],access=[],faults=[]
  const warn=t.mock.method(console,'warn',()=>{})
  const account=id=>({user:{id,bot:false},pending:false,roles:[keep],joined_at:'2026-12-10T00:00:00Z'})
  const members={[alice]:account(alice),[bob]:account(bob)}
  const mark={id:badgeId,name:badgeName,permissions:'0',managed:false,hoist:false,mentionable:false}
  const cfg={roles:[{...mark,id:forged},mark],deny:false,fail:null,rollback:false}
  const guard=fn=>async(...args)=>{
    try{return await fn(...args)}catch(e){if(e instanceof assert.AssertionError)faults.push(e.message);throw e}
  }
  // The worker deliberately catches delivery errors; don't swallow failed assertions in doubles.
  t.after(()=>assert.deepEqual(faults,[]))
  const key=(uid,id)=>uid+'/'+id
  const due=b=>!b.granted_at&&b.due
  const advance=()=>{for(const b of badges.values())b.due=true}
  const sqlFor=transaction=>guard(async (parts,...values)=>{
    const q=parts.join('?').trim().replace(/\s+/g,' ')
    const [uid,id,roleId]=values
    if(q.includes('extensions.hmac'))return [{k:uid}]
    if(q.includes('pg_advisory_xact_lock')){assert.ok(transaction);return []}
    if(q==="select catalog from private.rt_exam_catalog where id='rt'")return [{catalog:structuredClone(exams)}]
    if(q.startsWith('select distinct on (q.chapter_id)')){
      assert.match(q,/where q.uid=\? and q.exam_version=2/)
      const best=new Map()
      for(const row of results.values()){
        if(row.uid!==uid||row.exam_version!==2)continue
        const old=best.get(row.chapter_id)
        if(old&&old.score/old.total>row.score/row.total)continue
        const b=badges.get(key(uid,row.chapter_id))
        best.set(row.chapter_id,{...row,role_status:b?.granted_at?'issued':b?'pending':'none'})
      }
      return [...best.values()].map(row=>{
       const list=[...results.values()].filter(r=>r.uid===uid&&r.chapter_id===row.chapter_id)
       const last=list.at(-1)
       return {...row,round:list.length,retry:last.score<4&&!cfg.elapsed?new Date(Date.now()+1800000):null}
      })
    }
    if(q.startsWith('insert into private.rt_quiz_results')){
      assert.ok(transaction)
      assert.match(q,/clock_timestamp/)
      const [,attempt_id,chapter_id,title,score,total,submission_hash]=values
      if(results.has(key(uid,attempt_id)))return []
      results.set(key(uid,attempt_id),{uid,attempt_id,chapter_id,title,score,total,submission_hash,exam_version:2,completed_at:completed})
      return [{score,total}]
    }
    if(q.startsWith('select chapter_id,score,total,submission_hash')){
      assert.ok(transaction)
      assert.match(q,/where uid=\? and attempt_id=\?::uuid and exam_version=2/)
      const row=results.get(key(uid,id))
      return row?.exam_version===2?[{...row}]:[]
    }
    if(q.startsWith('insert into private.rt_quiz_badges')){
      assert.ok(transaction)
      assert.match(q,/on conflict\(uid,chapter_id\) do nothing/)
      if(cfg.rollback)throw Error('Simulated badge insertion error')
      const [,chapter_id,attempt_id,role_id]=values
      if(!badges.has(key(uid,chapter_id)))badges.set(key(uid,chapter_id),
        {uid,chapter_id,attempt_id,role_id,granted_at:null,due:true,attempts:0})
      return []
    }
    if(q.startsWith('select uid,chapter_id from private.rt_quiz_badges')){
      assert.match(q,/where granted_at is null and retry_at<=now\(\)/)
      return [...badges.values()].filter(due).slice(0,5).map(({uid,chapter_id})=>({uid,chapter_id}))
    }
    if(q.startsWith('update private.rt_quiz_badges b ')){
      assert.ok(!transaction)
      for(const clause of ['b.uid=?','b.chapter_id=?','b.role_id=?','b.granted_at is null','b.retry_at<=now()',
        'q.uid=b.uid','q.chapter_id=b.chapter_id','q.attempt_id=b.attempt_id','q.exam_version=2','q.score*5>=q.total*4'])
        assert.ok(q.includes(clause),'Missing job claim condition: '+clause)
      const b=badges.get(key(uid,id))
      if(!b||!due(b)||b.role_id!==roleId)return []
      const row=results.get(key(uid,b.attempt_id))
      if(!row||row.chapter_id!==id||row.exam_version!==2||row.score*5<row.total*4)return []
      b.due=false;b.attempts++
      return [{completed_at:row.completed_at}]
    }
    if(q.startsWith('update private.rt_quiz_badges set granted_at=now()')){
      assert.ok(!transaction)
      assert.match(q,/where uid=\? and chapter_id=\? and role_id=\? and granted_at is null/)
      const b=badges.get(key(uid,id))
      assert.equal(b.role_id,roleId)
      assert.ok(members[uid].roles.includes(roleId),'Marked issued before Discord confirmed the role')
      b.granted_at=completed
      return []
    }
    assert.fail('Unexpected SQL: '+q)
  })
  const sql=sqlFor(false)
  let tail=Promise.resolve()
  sql.begin=fn=>{
    const run=tail.then(async()=>{
      const snapshot=[structuredClone(results),structuredClone(badges)]
      try{return await fn(sqlFor(true))}
      catch(e){
        // A read-only stale submission must not roll back an independent Discord delivery.
        if(results.size!==snapshot[0].size) for(const [map,copy] of [[results,snapshot[0]],[badges,snapshot[1]]]){
          map.clear();for(const [k,v] of copy)map.set(k,v)
        }
        throw e
      }
    })
    tail=run.catch(()=>{})
    return run
  }
  const api=guard(async(path,method='GET',body)=>{
    requests.push([method,path])
    if(method==='GET'&&path===base+'/roles')return structuredClone(cfg.roles)
    for(const [uid,m] of Object.entries(members)){
      if(method==='GET'&&path===memberPath(uid))return structuredClone(m)
      if(method==='PUT'&&path===target(uid)){
        assert.equal(body,undefined)
        assert.ok(access.includes(uid),'No access check before PUT')
        writes.push(path)
        if(cfg.fail==='denied')throw Object.assign(Error('Missing permissions'),{status:403})
        if(!m.roles.includes(badgeId))m.roles.push(badgeId)
        if(cfg.fail==='lost')throw Error('Lost Discord response')
        return
      }
    }
    assert.fail('Unexpected Discord action: '+method+' '+path)
  })
  const deps={guild,sql,expect,digest,discordClient:async()=>api,
    unit:{access:async m=>{access.push(m.user.id);if(cfg.deny)throw Error('Access revoked')}},
    limit:guard(async(k,n,sec)=>{assert.ok(['quiz:'+alice,'quiz:'+bob].includes(k));assert.equal(n,30);assert.equal(sec,60)})}
  const submit=async(data=input(),uid=alice,operation='submit')=>{
    const rounds=[...results.values()].filter(r=>r.uid===uid&&r.chapter_id===data.chapterId)
    const n=rounds.findIndex(r=>r.attempt_id===data.attemptId)
    const deck=await makeRound(lesson(data.chapterId),uid,n<0?rounds.length:n)
    const answers=Array.isArray(data.answers)&&data.answers.length===5 ?
      deck.questions.map(([prompt,opts])=>{
        const i=Number(prompt[1]),a=data.answers[i]
        return typeof a==='number'?opts.indexOf(bank[i][1][a]):a
      }):data.answers
    return recordQuiz(deps,{uid},{operation,data:{...data,answers,roundToken:data.roundToken??deck.token}})
  }
  const flush=()=>flushBadges(deps)
  const library=(uid=alice)=>quizLibrary(sql,uid)
  return {cfg,mark,results,badges,requests,writes,members,access,submit,flush,library,advance,warn}
}

test('Invalid and locked submissions have no side effects',async t=>{
  const s=scenario(t)
  for(const patch of [{attemptId:'abc'},{chapterId:'__proto__'},{chapterId:'unknown'},{answers:[]},
    {answers:[0,1,2,0,3]},{answers:[0,1,2,0,'1']},{answers:null}]){
    await assert.rejects(s.submit(input(patch)),/400 invalid/)
  }
  await assert.rejects(s.submit(input(),alice,'list'),/400 invalid/)
  await assert.rejects(s.submit(input({chapterId:'reports'})),/409 locked/)
  assert.equal(s.results.size,0);assert.equal(s.badges.size,0);assert.deepEqual(s.requests,[])
})

test('Failed result and successful part cannot request a role, including forged fields and changed retries',async t=>{
  const s=scenario(t),a=input({answers:fail})
  const failed=await s.submit(a)
  assert.equal(failed.score,3);assert.equal(failed.passed,false);assert.equal(failed.role,'none')
  await assert.rejects(s.submit({...a,answers:pass}),/409 stale/)
  await assert.rejects(s.submit({...a,chapterId:'unit-info'}),/409 stale/)
  const part=await s.submit(input({chapterId:'reports-a'}))
  assert.equal(part.passed,true);assert.equal(part.role,'none')
  assert.equal((await s.library()).tests.reports.length,5)
  assert.deepEqual((await s.library(bob)).tests.reports,[])
  assert.equal(s.results.size,2);assert.equal(s.badges.size,0)
  assert.equal(await s.flush(),0);assert.deepEqual(s.requests,[])
})

test('Server chooses its badge and authenticated member, adds exactly one role and preserves every other role',async t=>{
  const s=scenario(t),a=input()
  s.members[alice].roles.push(forged)
  const r=await s.submit(a)
  assert.equal(r.score,4);assert.equal(r.total,5);assert.equal(r.passed,true);assert.equal(r.role,'issued')
  assert.equal(r.progress.lore.role,'issued')
  assert.ok(!JSON.stringify(r).includes(badgeId))
  const [row]=s.results.values(),[job]=s.badges.values()
  assert.equal(row.uid,alice);assert.equal(row.title,'Title lore');assert.equal(row.score,4)
  const deck=await makeRound(lesson('lore'),alice,0)
  assert.equal(row.submission_hash,await digest(JSON.stringify(['lore',deck.questions.map(([p,opts])=>opts.indexOf(bank[+p[1]][1][pass[+p[1]]])),deck.token])))
  assert.equal(job.uid,alice);assert.equal(job.role_id,badgeId);assert.equal(job.attempt_id,a.attemptId)
  assert.ok(job.granted_at);assert.deepEqual(s.access,[alice])
  assert.deepEqual(s.requests,[['GET',memberPath(alice)],['GET',base+'/roles'],['PUT',target(alice)]])
  assert.deepEqual(s.members[alice].roles,[keep,forged,badgeId])
  assert.deepEqual(s.members[bob].roles,[keep])
  assert.equal((await s.submit(a)).role,'issued')
  await assert.rejects(s.submit({...a,answers:[0,1,2,1,1]}),/409 stale/) // same score, other answers
  assert.equal((await s.submit(input())).role,'issued')
  const worse=await s.submit(input({answers:fail}))
  assert.equal(worse.progress.lore.role,'issued')
  s.advance();assert.equal(await s.flush(),0)
  assert.equal(s.results.size,3);assert.equal(s.badges.size,1);assert.deepEqual(s.writes,[target(alice)])
  assert.equal((await s.submit(a,bob)).role,'issued')
  assert.deepEqual(s.writes,[target(alice),target(bob)])
  assert.equal(s.badges.size,2)
})

test('Concurrent identical submissions share one badge claim and a reused round cannot be resubmitted',async t=>{
  const s=scenario(t),a=input()
  const batch=await Promise.allSettled([s.submit(a),s.submit(a),s.submit(input())])
  assert.equal(batch.filter(r=>r.status==='rejected').length,1)
  assert.equal(s.results.size,1);assert.equal(s.badges.size,1)
  assert.deepEqual(s.writes,[target(alice)])
  assert.equal((await s.library()).progress.lore.role,'issued')
})

test('A pre-existing badge requires no role changes',async t=>{
  const s=scenario(t)
  s.members[alice].roles.push(badgeId)
  assert.equal((await s.submit()).role,'issued')
  assert.deepEqual(s.requests,[['GET',memberPath(alice)]])
  assert.deepEqual(s.writes,[])
})

for(const [what,patch] of [
  ['missing',null],['different name',{name:'Old badge'}],['privileged',{permissions:'8'}],
  ['managed',{managed:true}],['hoisted',{hoist:true}],['mentionable',{mentionable:true}]
])test('Role check blocks a '+what+' badge even when a lookalike is available',async t=>{
  const s=scenario(t)
  if(patch)Object.assign(s.mark,patch)
  else s.cfg.roles.pop()
  const r=await s.submit()
  assert.equal(r.passed,true);assert.equal(r.role,'pending')
  assert.equal(s.warn.mock.callCount(),1)
  assert.deepEqual(s.writes,[]);assert.deepEqual(s.members[alice].roles,[keep])
  assert.equal(await s.flush(),0) // claim not yet due
  s.advance();assert.equal(await s.flush(),1)
  assert.deepEqual(s.writes,[])
  assert.equal((await s.library()).progress.lore.role,'pending')
})

for(const [what,mutate] of [
  ['wrong user',m=>{m.user.id=bob}],['bot',m=>{m.user.bot=true}],['pending',m=>{m.pending=true}],
  ['later join',m=>{m.joined_at='2026-12-13T10:00:01Z'}],['missing join date',m=>{delete m.joined_at}],
  ['access revoked',(_m,cfg)=>{cfg.deny=true}]
])test('Member check blocks delivery on '+what,async t=>{
  const s=scenario(t)
  mutate(s.members[alice],s.cfg)
  assert.equal((await s.submit()).role,'pending')
  s.advance();assert.equal(await s.flush(),1)
  assert.deepEqual(s.writes,[])
  assert.ok(s.requests.every(([method,path])=>method==='GET'&&path===memberPath(alice)))
})

test('Discord refuses the first PUT: retry after backoff only, with the original saved attempt',async t=>{
  const s=scenario(t),a=input()
  s.cfg.fail='denied'
  const r=await s.submit(a)
  assert.equal(r.passed,true);assert.equal(r.role,'pending')
  assert.deepEqual(s.members[alice].roles,[keep])
  assert.equal((await s.submit(a)).role,'pending')
  assert.equal(await s.flush(),0)
  assert.deepEqual(s.writes,[target(alice)])
  s.cfg.fail=null;s.advance()
  assert.deepEqual(await Promise.all([s.flush(),s.flush()]),[0,0])
  assert.equal((await s.library()).progress.lore.role,'issued')
  assert.deepEqual(s.members[alice].roles,[keep,badgeId])
  s.advance();assert.equal(await s.flush(),0)
  assert.deepEqual(s.writes,[target(alice),target(alice)])
  assert.equal(s.results.size,1);assert.equal(s.badges.size,1)
})

test('Lost Discord response: next worker confirms the existing role without another PUT',async t=>{
  const s=scenario(t)
  s.cfg.fail='lost'
  assert.equal((await s.submit()).role,'pending')
  s.cfg.fail=null;s.advance()
  assert.equal(await s.flush(),0)
  assert.equal((await s.library()).progress.lore.role,'issued')
  assert.deepEqual(s.writes,[target(alice)])
})

test('A failed badge enqueue rolls back the score, permitting a clean retry',async t=>{
  const s=scenario(t),a=input()
  s.cfg.rollback=true
  await assert.rejects(s.submit(a),/Simulated badge insertion error/)
  assert.equal(s.results.size,0);assert.equal(s.badges.size,0);assert.deepEqual(s.requests,[])
  s.cfg.rollback=false
  assert.equal((await s.submit(a)).role,'issued')
  assert.deepEqual(s.writes,[target(alice)])
})

test('Queued grants recheck badge ID, matching passing result, exam version, and current access',async t=>{
  const s=scenario(t)
  s.cfg.deny=true;assert.equal((await s.submit()).role,'pending')
  s.cfg.deny=false
  const [job]=s.badges.values(),[result]=s.results.values()
  const before=s.requests.length
  for(const [obj,field,value] of [[job,'role_id',forged],[job,'attempt_id',randomUUID()],[result,'score',3],
    [result,'exam_version',1],[result,'chapter_id','reports-a']]){
    const previous=obj[field]
    obj[field]=value;s.advance();assert.equal(await s.flush(),0)
    assert.equal(s.requests.length,before)
    obj[field]=previous
  }
  s.members[alice].joined_at='2026-12-14T00:00:00Z'
  s.advance();assert.equal(await s.flush(),1)
  assert.deepEqual(s.writes,[])
})

test('Cooldown is per user and test. Duplicate submissions cannot advance the round.',async t=>{
  const s=scenario(t),first=(await s.library()).rounds.lore.token
  const a=input({answers:fail})
  const r=await s.submit(a)
  assert.equal(r.review,undefined)
  assert.equal(r.tests.lore.length,0)
  assert.ok(r.rounds.lore.retryAt)
  assert.equal((await s.submit(a)).score,3)
  await assert.rejects(s.submit(),/409 cooldown/)
  assert.equal((await s.library(bob)).tests.lore.length,5)
  assert.equal(r.tests.acre.length,5)
  s.cfg.elapsed=true
  await assert.rejects(s.submit(input({roundToken:first})),/409 stale/)
  assert.equal((await s.submit()).passed,true)
})
