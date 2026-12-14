// Discord marks are purely cosmetic. Only these server-owned IDs can be assigned.
const badges:Record<string,{roleId:string,roleName:string}>={
  "unit-info": {
    "roleId": "1581722086672564278",
    "roleName": "🎓 | Зачёт — Подразделение MARSOC"
  },
  "lore": {
    "roleId": "1581722092305645721",
    "roleName": "🎓 | Зачёт — Лор кампании"
  },
  "reports": {
    "roleId": "1581722095090405566",
    "roleName": "🎓 | Зачёт — Доклады"
  },
  "movement": {
    "roleId": "1581722097456255038",
    "roleName": "🎓 | Зачёт — Передвижение"
  },
  "cqb": {
    "roleId": "1581722099280777389",
    "roleName": "🎓 | Зачёт — CQB"
  },
  "transport": {
    "roleId": "1581722101285523636",
    "roleName": "🎓 | Зачёт — Десантно-штурмовые операции"
  },
  "acre": {
    "roleId": "1581722102942138552",
    "roleName": "🎓 | Зачёт — ACRE2"
  },
  "aabn": {
    "roleName": "🎓 | Зачёт — 4th AABn",
    "roleId": "1581959028903510127"
  },
  "aviation": {
    "roleName": "🎓 | Зачёт — HMLA-267",
    "roleId": "1581959044367786117"
  },
  "jtac": {
    "roleName": "🎓 | Зачёт — JTAC",
    "roleId": "1581959058561302592"
  }
}
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
type Question=[string,string[],number,string]
type Lesson={id:string,title:string,intro:string,guideIds:string[],questions:Question[],alternates?:Question[]}
type Topic=Lesson & {roleName:string,roleId:string,parts:Lesson[]}
type History={chapter_id:string,score:number,total:number,role_status:'issued'|'pending'|'none'}
type Progress=Record<string,{score:number,total:number,passed:boolean,role:History['role_status']}>
const passed=(score:number,total:number)=>total>0 && score*5>=total*4
function bestResults(catalog:Topic[],results:History[]){
  const best:Progress={}
  for(const group of catalog)for(const test of [group,...group.parts]){
    for(const row of results){
      if(row.chapter_id!==test.id||row.total!==test.questions.length)continue
      const old=best[test.id]
      if(old&&old.score>=row.score)continue
      const pass=passed(row.score,row.total)
      best[test.id]={score:row.score,total:row.total,passed:pass,role:pass&&test===group ? row.role_status : 'none'}
    }
  }
  return best
}
const unlocked=(group:Topic,progress:Progress)=>group.parts.every(part=>progress[part.id]?.passed)
const summary=(t:Lesson)=>({id:t.id,title:t.title,guideIds:t.guideIds,intro:t.intro,total:t.questions.length})
export function examLibrary(catalog:Topic[],results:History[]){
  const progress=bestResults(catalog,results)
  const tests:Record<string,[string,string[]][] >={}
  const examGroups=catalog.map(group=>{
    for(const test of [group,...group.parts]){
      tests[test.id]=test!==group||unlocked(group,progress)
        ?test.questions.map(([prompt,options])=>[prompt,options]):[]
    }
    return {...summary(group),roleName:group.roleName,parts:group.parts.map(summary)}
  })
  return {progress,tests,examGroups}
}

export function gradeExam(catalog:Topic[],results:History[],chapterId:string,answers:number[],expect:any){
  const group=catalog.find(g=>g.id===chapterId||g.parts.some(p=>p.id===chapterId))
  if(!group)throw expect(false)
  const main=group.id===chapterId
  if(main)expect(unlocked(group,bestResults(catalog,results)),409,'locked')
  const exam=main?group:group.parts.find(p=>p.id===chapterId)!
  const total=exam.questions.length
  expect(total>0&&Array.isArray(answers)&&answers.length===total)
  let score=0
  exam.questions.forEach(([,options,correct],i)=>{
    expect(Array.isArray(options)&&Number.isInteger(correct)&&correct>=0&&correct<options.length,503,'service')
    const choice=answers[i]
    expect(Number.isInteger(choice)&&choice>=0&&choice<options.length)
    if(choice===correct)score++
  })
  const pass=passed(score,total)
  return {score,total,passed:pass,title:exam.title,roleId:main&&pass?group.roleId:null}
}

async function catalogFor(sql:any){
  const [row]=await sql`select catalog from private.rt_exam_catalog where id='rt'`
  if(!Array.isArray(row?.catalog)||![7,Object.keys(badges).length].includes(row.catalog.length))throw Error('Exam catalog unavailable')
  return row.catalog.map((g:Topic)=>{
    if(!Object.hasOwn(badges,g.id))throw Error('Unknown topic')
    return {...g,...badges[g.id]}
  }) as Topic[]
}

type State=History & {round:number, retry:Date|null}
async function history(sql:any,uid:string):Promise<State[]>{
  return await sql`select distinct on (q.chapter_id) q.chapter_id,q.score,q.total,
    (count(*) over(partition by q.chapter_id))::int as round,
    first_value(case when q.score*5<q.total*4 and q.completed_at+interval '30 minutes'>clock_timestamp()
      then q.completed_at+interval '30 minutes' end)
      over(partition by q.chapter_id order by q.completed_at desc,q.attempt_id desc) retry,
    case when b.granted_at is not null then 'issued' when b.uid is not null then 'pending' else 'none' end role_status
    from private.rt_quiz_results q left join private.rt_quiz_badges b using(uid,chapter_id)
    where q.uid=${uid} and q.exam_version=2
    order by q.chapter_id, q.score::numeric/q.total desc, q.completed_at desc`
}
// A different seed for every purpose. Neither the permutation nor the key leaves this function.
async function seed(value:string){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function makeRound(t:Lesson,key:string,n:number){
  const base=key+'|'+t.id+'|'+await seed(JSON.stringify([t.questions,t.alternates]))
  const [mix,order,token]=await Promise.all([seed(base+'|mix'),seed(base+'|order|'+n),seed(base+'|token|'+n)])
  let x=parseInt(order.slice(0,8),16)||1
  function shuffle<T>(a:T[]){
    for(let i=a.length-1;i>0;i--){
      x^=x<<13;x^=x>>>17;x^=x<<5
      const j=Math.floor((x>>>0)/4294967296*(i+1))
      const tmp=a[i];a[i]=a[j];a[j]=tmp
    }
    return a
  }
  const questions=shuffle(t.questions.map((first,i):Question=>{
    const alt=t.alternates?.[i]
    const [prompt,options,correct]=alt && ((parseInt(mix[i%64],16)+n)%2) ? alt : first
    const indices=shuffle(options.map((_,j)=>j))
    return [prompt,indices.map(j=>options[j]),indices.indexOf(correct),'']
  }))
  return {questions,token}
}
export async function issue(catalog:Topic[],rows:State[],key:string){
  const rounds:Record<string,{token:string,retryAt:string|null}>={}
  async function prepare(t:Lesson){
    const row=rows.find(r=>r.chapter_id===t.id)
    const v=await makeRound(t,key,row?.round??0)
    rounds[t.id]={token:v.token,retryAt:row?.retry?new Date(row.retry).toISOString():null}
    return {...t,questions:v.questions}
  }
  const deck=await Promise.all(catalog.map(async g=>({...g,...await prepare(g),parts:await Promise.all(g.parts.map(prepare))})))
  const library=examLibrary(deck,rows)
  for(const [id,r] of Object.entries(rounds)){
    if(r.retryAt||!library.tests[id].length){library.tests[id]=[];r.token=''}
  }
  return {deck,view:{...library,rounds}}
}
async function playerKey(sql:any,uid:string){
  const [r]=await sql`select encode(extensions.hmac('rt-round-v1:'||${uid}::text,decrypted_secret,'sha256'),'hex') as k
    from vault.decrypted_secrets where name='recruit-pepper' limit 1`
  if(!r?.k)throw Error('Missing quiz key')
  return r.k as string
}
export async function quizLibrary(sql:any,uid:string){
  return (await issue(await catalogFor(sql),await history(sql,uid),await playerKey(sql,uid))).view
}

// Claim briefly, outside the submission transaction. A lost Discord response can
// be retried safely: the same member/role PUT is idempotent and roles are additive.
async function deliverBadge({sql,discordClient,unit,guild}:any,uid:string,chapter:string){
  const badge=badges[chapter]
  if(!badge||!/^\d{17,20}$/.test(uid))return
  const [job]=await sql`update private.rt_quiz_badges b
    set attempts=b.attempts+1,retry_at=now()+least(60, power(2,least(b.attempts,6))) * interval '1 minute'
    from private.rt_quiz_results q
    where b.uid=${uid} and b.chapter_id=${chapter} and b.role_id=${badge.roleId}
    and b.granted_at is null and b.retry_at<=now() and q.uid=b.uid and q.chapter_id=b.chapter_id
    and q.attempt_id=b.attempt_id and q.exam_version=2 and q.score*5>=q.total*4
    returning q.completed_at`
  if(!job)return
  const api=await discordClient(),base='/guilds/'+guild
  const member=await api(base+'/members/'+uid)
  if(member?.user?.id!==uid||member.user.bot||member.pending||
    !(Date.parse(member.joined_at)<=new Date(job.completed_at).getTime()))throw Error('Membership changed')
  await unit.access(member)
  if(!member.roles.includes(badge.roleId)){
    const role=(await api(base+'/roles')).find((r:any)=>r.id===badge.roleId)
    if(!role||role.name!==badge.roleName||role.permissions!=='0'||role.managed||role.hoist||role.mentionable)
      throw Error('Discord mark changed')
    await api(base+'/members/'+uid+'/roles/'+badge.roleId,'PUT')
  }
  await sql`update private.rt_quiz_badges set granted_at=now() where uid=${uid} and chapter_id=${chapter}
    and role_id=${badge.roleId} and granted_at is null`
}

export async function flushBadges(deps:any){
  const rows=await deps.sql`select uid,chapter_id from private.rt_quiz_badges
    where granted_at is null and retry_at<=now() order by retry_at limit 5`
  let errors=0
  for(const row of rows){
    try{await deliverBadge(deps,row.uid,row.chapter_id)}catch{errors++}
  }
  return errors
}

export async function recordQuiz(deps:any,user:{uid:string},input:any){
  const {sql,limit,expect,digest}=deps
  expect(input?.operation==='submit')
  const {chapterId,answers,attemptId,roundToken}=input.data??{}
  expect(typeof attemptId==='string'&&uuid.test(attemptId))
  expect(typeof chapterId==='string'&&Array.isArray(answers))
  expect(typeof roundToken==='string'&&roundToken.length===64,409,'stale')
  const uid=user.uid
  await limit('quiz:'+uid,30,60)
  const hash=await digest(JSON.stringify([chapterId,answers,roundToken]))
  const key=await playerKey(sql,uid)
  const result=await sql.begin(async(tx:any)=>{
    await tx`select pg_advisory_xact_lock(hashtextextended('rt-quiz:'||${uid}::text,0))`
    const [old]=await tx`select chapter_id,score,total,submission_hash from private.rt_quiz_results
      where uid=${uid} and attempt_id=${attemptId}::uuid and exam_version=2`
    if(old){
      expect(old.chapter_id===chapterId&&old.submission_hash===hash,409,'stale')
      return {score:old.score,total:old.total,passed:passed(old.score,old.total)}
    }
    const rows=await history(tx,uid)
    const {deck,view}=await issue(await catalogFor(tx),rows,key)
    const round=view.rounds[chapterId]
    expect(Object.hasOwn(view.rounds,chapterId))
    expect(!round.retryAt,409,'cooldown')
    expect(round.token,409,'locked')
    expect(round.token===roundToken,409,'stale')
    const {title,score,total,passed:pass,roleId}=gradeExam(deck,rows,chapterId,answers,expect)
    await tx`insert into private.rt_quiz_results(uid,attempt_id,chapter_id,title,score,total,exam_version,submission_hash,completed_at)
      values(${uid},${attemptId}::uuid,${chapterId},${title},${score},${total},2,${hash},clock_timestamp())`
    if(roleId)await tx`insert into private.rt_quiz_badges(uid,chapter_id,attempt_id,role_id)
      values(${uid},${chapterId},${attemptId}::uuid,${roleId})
      on conflict(uid,chapter_id) do nothing`
    return {score,total,passed:pass}
  })
  if(result.passed&&Object.hasOwn(badges,chapterId)){
    try{await deliverBadge(deps,uid,chapterId)}catch{console.warn('Exam mark queued for retry')}
  }
  const {progress,tests,rounds}=await quizLibrary(sql,uid)
  return {ok:true,...result,role:progress[chapterId]?.role||'none',progress,tests,rounds}
}
