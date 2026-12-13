// Discord marks are purely cosmetic. Only these seven server-owned IDs can be assigned.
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
  }
}
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
type Question=[string,string[],number,string]
type Lesson={id:string,title:string,intro:string,guideIds:string[],questions:Question[]}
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
  const review=exam.questions.map(([,options,correct,why],i)=>{
    expect(Array.isArray(options)&&Number.isInteger(correct)&&correct>=0&&correct<options.length,503,'service')
    const choice=answers[i]
    expect(Number.isInteger(choice)&&choice>=0&&choice<options.length)
    if(choice===correct)score++
    return [correct,why]
  })
  const pass=passed(score,total)
  return {score,total,passed:pass,review,title:exam.title,roleId:main&&pass?group.roleId:null}
}

async function catalogFor(sql:any){
  const [row]=await sql`select catalog from private.rt_exam_catalog where id='rt'`
  if(!Array.isArray(row?.catalog)||row.catalog.length!==Object.keys(badges).length)throw Error('Exam catalog unavailable')
  return row.catalog.map((g:Topic)=>{
    if(!Object.hasOwn(badges,g.id))throw Error('Unknown topic')
    return {...g,...badges[g.id]}
  }) as Topic[]
}

async function history(sql:any,uid:string){
  return await sql`select distinct on (q.chapter_id) q.chapter_id,q.score,q.total,
    case when b.granted_at is not null then 'issued' when b.uid is not null then 'pending' else 'none' end role_status
    from private.rt_quiz_results q left join private.rt_quiz_badges b using(uid,chapter_id)
    where q.uid=${uid} and q.exam_version=2
    order by q.chapter_id, q.score::numeric/q.total desc, q.completed_at desc`
}
export async function quizLibrary(sql:any,uid:string){
  return examLibrary(await catalogFor(sql),await history(sql,uid))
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
  const {chapterId,answers,attemptId}=input.data??{}
  expect(typeof attemptId==='string'&&uuid.test(attemptId))
  expect(typeof chapterId==='string'&&chapterId.length>0&&Array.isArray(answers))
  const uid=user.uid
  await limit('quiz:'+uid,30,60)
  const catalog=await catalogFor(sql)
  const {score,total,title,passed,roleId,review}=gradeExam(catalog,await history(sql,uid),chapterId,answers,expect)
  const hash=await digest(JSON.stringify([chapterId,answers]))
  await sql.begin(async(tx:any)=>{
    const [saved]=await tx`insert into private.rt_quiz_results(uid,attempt_id,chapter_id,title,score,total,exam_version,submission_hash)
      values(${uid},${attemptId}::uuid,${chapterId},${title},${score},${total},2,${hash})
      on conflict(uid,attempt_id) do nothing returning score,total`
    if(!saved){
      const [old]=await tx`select chapter_id,score,total,submission_hash from private.rt_quiz_results
        where uid=${uid} and attempt_id=${attemptId}::uuid and exam_version=2`
      expect(old?.chapter_id===chapterId&&old.submission_hash===hash&&old.score===score&&old.total===total,409,'invalid')
      return
    }
    if(roleId)await tx`insert into private.rt_quiz_badges(uid,chapter_id,attempt_id,role_id)
      values(${uid},${chapterId},${attemptId}::uuid,${roleId})
      on conflict(uid,chapter_id) do nothing`
  })
  if(roleId){
    try{await deliverBadge(deps,uid,chapterId)}catch{console.warn('Exam mark queued for retry')}
  }
  const {progress,tests}=examLibrary(catalog,await history(sql,uid))
  return {ok:true,score,total,passed,review,role:roleId?progress[chapterId].role:'none',progress,tests}
}
