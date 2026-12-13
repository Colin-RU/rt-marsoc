// node tests/roster-access.mjs (Node 24)
// Unit role IDs mirror the Discord catalog. All people, operations and notifications are simulated.
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
globalThis.fetch=()=>{throw Error('Network calls forbidden')}
const {createUnitService}=await import('../supabase/functions/gallery/unit.ts')
const real=[
  ["1581379834574143561","⚜️ | Ротный",92],
  ["1581379838835433493","⭐️ | Взводный",91],
  ["1581379841113198592","🌠| Командир отделения",90],
  ["1581379849518317610","🛡️ | ENG — Сапер",89],
  ["1581379862810075338","🛡️ | MED — Медик",88],
  ["1581379859165221015","🛡️ | MCH — Мехвод",87],
  ["1581379854065209375","🛡️ | PIL — Пилот",86],
  ["1581379844971823275","🛡️ | SUP —  Боец поддержки",85],
  ["1581379842757238786","🛡️ | HWT —  Боец с тяжелым вооружением",84],
  ["1581379864852832408","🛡️ | SWT — Боец с специальным вооружением",83],
  ["1581379857005289582","🛡️ | RIF — Стрелок",82],
  ["1581379869177151490","🔰 | Maj — Майор · O-4",79],
  ["1581379871274307667","🔰 | Capt — Капитан · O-3",78],
  ["1581379873228722387","🔰 | 1stLt — Первый лейтенант · O-2",77],
  ["1581386056534720643","🔰 | 2ndLt — Второй лейтенант · O-1",76],
  ["1581386058287947837","🔰 | CWO5 — Старший уорент-офицер 5-го класса · W-5",75],
  ["1581386060250877954","🔰 | CWO4 — Старший уорент-офицер 4-го класса · W-4",74],
  ["1581386062272528466","🔰 | CWO3 — Старший уорент-офицер 3-го класса · W-3",73],
  ["1581386064705093774","🔰 | CWO2 — Старший уорент-офицер 2-го класса · W-2",72],
  ["1581386066659639366","🔰 | WO — Уорент-офицер · W-1",71],
  ["1581386069981532220","🔰 | MGySgt — Мастер-комендор-сержант · E-9",69],
  ["1581386071940403432","🔰 | 1stSgt — Первый сержант · E-8",68],
  ["1581386073802543134","🔰 | MSgt — Мастер-сержант · E-8",67],
  ["1581386075572543619","🔰 | GySgt — Комендор-сержант · E-7",66],
  ["1581386077489594508","🔰 | SSgt — Штаб-сержант · E-6",65],
  ["1581379875002916984","🔰 | Sgt — Сержант · E-5",64],
  ["1581379876533964986","🔰 | Cpl — Капрал · E-4",63],
  ["1581379878811607151","🔰 | LCpl — Младший капрал · E-3",62],
  ["1581379882838007848","🔰 | PFC — Рядовой первого класса · E-2",61],
  ["1581379881114144889","🔰 | Pvt — Рядовой · E-1",60],
  ["1581574326144991252","⚓ | MARSOC",59],
  ["1581704339825631414","🐊 | 4th AABn",58],
  ["1581573919385854084","🚁 | HMLA-267",57],
  ["1300239324310143088","🎆 | Игрок RT",52],
  ["940000000000000100","Other 100",100],
  ["940000000000000099","Other 99",99],
  ["940000000000000098","Other 98",98],
  ["940000000000000056","USMC",56],
  ["940000000000000051","Other 51",51],
  ["940000000000000050","🎖 | Award",50],
  ["940000000000000000","Other 0",0]
].map(([id,name,position])=>({id,name,position,managed:false}))
const roleAt=n=>{const role=real.find(r=>r.position===n);assert.ok(role);return role.id}
const idsOf=rx=>real.filter(r=>rx.test(r.name)).map(r=>r.id)
const labels=new Map(real.map(r=>[r.id,r.name.split('|').at(-1).trim()]))
const staffIDs=[98,99,100].map(roleAt)
const guild=roleAt(0),player=roleAt(52),usmc=roleAt(56),noviceRole=roleAt(51)
const positions=[92,91,90].map(roleAt),divisions=[59,58,57].map(roleAt)
const ranks=idsOf(/^🔰/),qualifications=idsOf(/^🛡/),medals=idsOf(/^🎖/)
assert.deepEqual(divisions.map(r=>labels.get(r)),['MARSOC','4th AABn','HMLA-267'])
assert.deepEqual(positions.map(r=>labels.get(r)),['Ротный','Взводный','Командир отделения'])
assert.deepEqual(qualifications.map(r=>labels.get(r).split(' ')[0]),['ENG','MED','MCH','PIL','SUP','HWT','SWT','RIF'])
assert.equal(ranks.length,19)
const [eng,med,mch,pil,sup,hwt,swt,rif]=qualifications
const duplicate=[...staffIDs,...positions,...divisions,ranks[0],...qualifications].map((id,i)=>({
  id:String(974000000000000000n+BigInt(i)),position:130+i,name:real.find(r=>r.id===id).name,managed:false
}))
const roles=[...real,...duplicate,{id:'974000000000000777',name:'🛡️ | MED — Медик',position:170,managed:true}].reverse()
const first='970000000000000001',other='970000000000000002',officer='970000000000000003',staff='970000000000000004'
const novice='970000000000000005',pending='970000000000000006',bot='970000000000000007',stranger='970000000000000008'
const mk=(id,roles)=>({user:{id,username:'Fake'+id.slice(-2),bot:id===bot},nick:'Mock player '+id.slice(-2),roles,
  joined_at:'2026-01-01T10:00:00Z',pending:id===pending})
const members=[mk(first,[player,usmc,medals[0],ranks.at(-1),divisions[1],eng,med]),mk(other,[player,usmc,...duplicate.map(r=>r.id)]),
  mk(officer,[player,usmc,positions[0]]),mk(staff,[staffIDs[0]]),mk(novice,[noviceRole]),mk(pending,[player]),mk(bot,[player]),mk(stranger,[player,usmc])]
const member=uid=>members.find(m=>m.user.id===uid)
const admissions=new Map(members.filter(m=>![staff,stranger].includes(m.user.id)).map(m=>[m.user.id,'2026-01-02T10:00:00Z']))
let quizReads=0
const resultRow={chapterId:'quiz-fixture-unique',title:'Result with restricted visibility',score:4,total:7,
  best:6,attempts:3,at:'2026-03-01T10:00:00Z'}
const digest=async s=>createHash('sha256').update(s).digest('hex')
const expect=(ok,status=400,code='invalid')=>{if(!ok) throw Object.assign(Error(code),{status,code})}
const clone=structuredClone
const entries=new Map(),events=new Map(),attempts=[],delivered=[],unexpected=[]
let down=false,failEvent=false
function unknown(msg) { unexpected.push(msg); throw Error(msg) }
async function discordClient(){
  return async (path,method='GET',body)=>{
    if(method==='POST' && path==='/channels/1557091577430810624/messages'){
      attempts.push(clone(body))
      if(down) throw Object.assign(Error('Discord is unavailable'),{status:503})
      const message={...clone(body),channel_id:'1557091577430810624',id:String(970000000000010000n+BigInt(delivered.length))}
      delivered.push(message)
      return clone(message)
    }
    if(method==='GET' && path==='/guilds/'+guild+'/roles')return clone(roles)
    if(method==='GET' && path.split('?')[0]==='/guilds/'+guild+'/members'){
      const after=new URLSearchParams(path.split('?')[1]).get('after')||'0'
      return clone(members.filter(m=>BigInt(m.user.id)>BigInt(after)))
    }
    if(method==='GET' && path.startsWith('/guilds/'+guild+'/members/')){
      const m=members.find(m=>m.user.id===path.split('/').at(-1))
      expect(m,404,'membership')
      return clone(m)
    }
    unknown('Unexpected Discord action '+method+' '+path)
  }
}
async function sql(parts,...a){
  const q=parts.join('?').trim().replace(/\s+/g,' ').toLowerCase()
  const active=row=>!row.removed_at
  const due=ev=>!ev.message_id && ev.retry_at<=Date.now()
  const out=row=>row?[clone(row)]:[]
  if(q.startsWith('select ')&&q.includes('from private.rt_quiz_results')){quizReads++;return [{uid:first,...clone(resultRow)}]}
  if(q==='select approved_at from private.rt_admissions where uid=?'){
    return admissions.has(a[0])?[{approved_at:admissions.get(a[0])}]:[]
  }
  if(q==='select uid,approved_at from private.rt_admissions'){
    return [...admissions].map(([uid,approved_at])=>({uid,approved_at}))
  }
  if(q==="select * from private.unit_entries where section='roster' and subject=? and removed_at is null for update"){
    return out([...entries.values()].find(x=>active(x)&&x.section==='roster'&&x.subject===a[0]))
  }
  if(q==='select * from private.unit_entries where id=? and section=? and removed_at is null for update'){
    return out([...entries.values()].find(x=>active(x)&&x.id===a[0]&&x.section===a[1]))
  }
  if(q==='select * from private.unit_entries where section=? and removed_at is null order by updated_at desc'){
    return clone([...entries.values()].filter(x=>active(x)&&x.section===a[0]).sort((a,b)=>b.updated_at-a.updated_at))
  }
  if(q.startsWith('insert into private.unit_entries(section,subject,content)')){
    const [section,subject,content]=a
    if(section==='roster'&&[...entries.values()].some(e=>active(e)&&e.section===section&&e.subject===subject))return []
    const id=randomUUID()
    entries.set(id,{id,section,subject,content,version:1,created_at:new Date(),updated_at:new Date(),removed_at:null})
    return [{id,version:1}]
  }
  if(q.startsWith('update private.unit_entries set subject=?,content=?,version=version+1,')){
    const [subject,content,removing,id]=a,row=entries.get(id)
    if(!row)return []
    Object.assign(row,{subject,content,version:row.version+1,updated_at:new Date(),removed_at:removing?new Date():null})
    return [{id,version:row.version}]
  }
  if(q.startsWith('insert into private.unit_events(id,entry_id,version,actor,operation,notice)')){
    if(failEvent)throw Error('event-write-failed')
    const [id,entry_id,version,actor,operation,notice]=a
    assert.ok(!events.has(id))
    assert.equal(entries.get(entry_id)?.version,version)
    events.set(id,{id,entry_id,version,actor,operation,notice,attempt:0,retry_at:new Date(),message_id:null})
    return []
  }
  if(q==='select * from private.unit_events where id=? and message_id is null and retry_at<=now() for update skip locked'){
    return out([...events.values()].find(ev=>ev.id===a[0]&&due(ev)))
  }
  if(q.startsWith('update private.unit_events set message_id=?,attempt=attempt+1 where id=?')){
    const row=events.get(a[1]);row.attempt++;row.message_id=a[0];return []
  }
  if(q.startsWith('update private.unit_events set attempt=attempt+1,retry_at=now()+least(')){
    const row=events.get(a[0]);row.retry_at=new Date(Date.now()+60000);row.attempt++;return []
  }
  if(q.startsWith('select id from private.unit_events where message_id is null and retry_at<=now()')){
    return [...events.values()].filter(due).sort((a,b)=>a.retry_at-b.retry_at).slice(0,8).map(e=>({id:e.id}))
  }
  unknown('Unexpected query '+q)
}
sql.begin=async fn=>{
  const snapshot=clone([entries,events])
  try{return await fn(sql)}
  catch(e){
    for(const [i,table] of [entries,events].entries()){
      table.clear()
      for(const row of snapshot[i])table.set(...row)
    }
    throw e
  }
}
sql.json=clone
const service=createUnitService({sql,discordClient,limit:async()=>{},digest,expect,guild,staffIDs})
async function request(uid,section,operation='list',data={}){
  const user=await service.access(members.find(m=>m.user.id===uid))
  const result=await service.handle(user,{action:'unit',section,operation,data})
  if(!(result instanceof Response))return result
  const body=await result.json()
  expect(result.ok,result.status,body.error)
  return body
}
async function denied(code,uid,section,operation,data){
  const before=clone([entries,events,attempts,members])
  await assert.rejects(request(uid,section,operation,data),e=>code===null ? [400,403,409,422].includes(e.status) : e.message===code || e.code===code)
  assert.deepEqual([entries,events,attempts,members],before,'Denied action changed stored data or sent a notification')
}
function sent(target,section){
  const msg=delivered.at(-1)
  assert.ok(msg)
  assert.deepEqual(msg.allowed_mentions.users,[target])
  assert.deepEqual(msg.allowed_mentions.parse,[])
  assert.deepEqual(msg.content.match(/<@\d+>/g),['<@'+target+'>'])
  assert.ok(msg.embeds[0].url.endsWith('#'+section))
  assert.equal(msg.enforce_nonce,true)
}


const checkMasked=result=>{
  const data=JSON.stringify(result)
  for(const field of ['"results":',resultRow.title,resultRow.chapterId,first,other,'"attempts":','"best":','"score":'])assert.ok(!data.includes(field),'leaked result or uid ('+field+')')
}
const checkResults=(result,ownerId,ownerList)=>{
  assert.deepEqual(result[ownerList].find(person=>person.id===ownerId)?.results,[resultRow])
  const people=[...result.candidates,...result.members]
  assert.equal(people.filter(p=>p.id===ownerId).length,1)
  for(const p of people)if(p.id!==ownerId)assert.deepEqual(p.results,[])
  assert.ok(!JSON.stringify(result).includes(first))
  checkMasked(result.assignments)
}
const list=uid=>request(uid,'roster')
const save=(uid,data)=>request(uid,'roster','save',data)
const reject=(uid,data,code=null)=>denied(code,uid,'roster','save',data)
const sameIDs=(actual,expected)=>assert.deepEqual([...actual].sort(),[...expected].sort())
const sameEntry=(actual,expected)=>{
  for (const k of ['id','version','divisionId','positionId','rankId','platoon','squad'])assert.equal(actual[k],expected[k],k)
  sameIDs(actual.qualificationIds,expected.qualificationIds)
}
const candidatesFor=(result,id)=>result.candidates.find(c=>c.id===id)
const empty=await list(first)
assert.deepEqual(empty.assignments,[]);assert.deepEqual(empty.members,[])
assert.equal(empty.me.manage,false);assert.equal(empty.me.staff,false)
assert.ok(!('candidates' in empty));assert.equal(quizReads,0)
for(const who of [novice,pending,bot,stranger])await denied('approval',who,'roster','list')
const fakeAdmin=await list(other)
assert.equal(fakeAdmin.me.manage,false);assert.equal(fakeAdmin.me.staff,false)
assert.ok(!('candidates' in fakeAdmin))
const idA=empty.me.id,idB=fakeAdmin.me.id
const manager=await list(staff)
for(const k of Object.keys({divisions,positions,qualifications,ranks})){
  const expected={divisions,positions,qualifications,ranks}[k]
  assert.ok(Array.isArray(manager[k]),'missing '+k)
  sameIDs(manager[k].map(r=>r.id),expected)
  for(const item of manager[k]){
    assert.deepEqual(Object.keys(item).sort(),['id','name'])
    assert.ok(typeof item.name==='string' && item.name.length>0)
    assert.ok(!item.name.includes('|'))
    assert.equal(item.name.split(' ')[0],labels.get(item.id).split(' ')[0])
  }
}
assert.equal(manager.candidates.length,4)
checkResults(manager,idA,'candidates')
checkResults(await list(officer),idA,'candidates')
checkMasked(empty);checkMasked(fakeAdmin)
const aggregateCount=quizReads
for(const section of ['awards','reports'])for(const uid of [first,officer,staff])checkMasked(await request(uid,section))
assert.equal(quizReads,aggregateCount,'unrelated sections should not read results')
console.log('PASS candidate quiz scores and attempts are visible only to roster managers, not awards or reports')
assert.ok(!JSON.stringify(manager).includes(first))
assert.ok(!JSON.stringify(manager).includes(other))
const A=candidatesFor(manager,idA),B=candidatesFor(manager,idB)
assert.equal(A.rankId,ranks.at(-1));assert.equal(A.divisionId,divisions[1])
assert.equal(A.positionId,'');sameIDs(A.qualificationIds,[eng,med])
assert.equal(B.rankId,'');assert.equal(B.divisionId,'');assert.equal(B.positionId,'');sameIDs(B.qualificationIds,[])
for(const id of [novice,pending,bot,stranger])assert.ok(!JSON.stringify(manager).includes(member(id).nick))
assert.equal(attempts.length,0)
console.log('PASS all public role IDs, unapproved members, duplicates and role lookalikes')
const originalOther=member(other).roles
for(const role of roles){
  member(other).roles=[player,usmc,role.id]
  const access=await service.access(member(other))
  assert.equal(access.staff,staffIDs.includes(role.id),role.name)
  assert.equal(access.manage,staffIDs.includes(role.id)||positions.includes(role.id),role.name)
  const c=candidatesFor(await list(staff),idB)
  assert.equal(c.positionId,positions.includes(role.id)?role.id:'',role.name)
  assert.equal(c.rankId,ranks.includes(role.id)?role.id:'',role.name)
  assert.equal(c.divisionId,divisions.includes(role.id)?role.id:'',role.name)
  sameIDs(c.qualificationIds,qualifications.includes(role.id)?[role.id]:[])
}
member(other).roles=originalOther
assert.equal(entries.size,0);assert.equal(events.size,0);assert.equal(attempts.length,0)
console.log('PASS all '+real.length+' catalog roles and '+(roles.length-real.length)+' unrelated duplicates checked individually')
const base={id:idA,version:0,divisionId:divisions[0],positionId:'',rankId:ranks.at(-1),
  qualificationIds:[rif,med],platoon:'1-й взвод',squad:'Альфа',confirmed:true}
for(const who of [first,other]){
  await reject(who,base,'forbidden')
  await reject(who,{...base,manage:true,staff:true,actor:staff,reviewer:staff},'forbidden')
  await denied('forbidden',who,'roster','delete',{id:idA,version:1})
}
for(const {id:r} of roles){
  if(!positions.includes(r))await reject(officer,{...base,positionId:r})
  if(!ranks.includes(r))await reject(officer,{...base,rankId:r})
  if(!divisions.includes(r))await reject(officer,{...base,divisionId:r})
  if(!qualifications.includes(r))await reject(officer,{...base,qualificationIds:[med,r]})
}
for(const changes of [{unit:'other'},{position:'Ротный'},{specialization:'MED'},{clearance:'all'},
  {rankId:medals[0]},{rankId:positions[0]},{divisionId:positions[0]},{qualificationIds:[positions[0]]},
  {qualificationIds:[med,med]},{qualificationIds:[...qualifications,med]},{qualificationIds:'MED'},{qualificationIds:null},{qualificationIds:[null]},{qualificationIds:[{id:med}]},
  {confirmed:false},{confirmed:'true'},{confirmed:1},{confirmed:null},{confirmed:undefined},
  {squad:'Д'.repeat(250)},{platoon:'А'.repeat(250)},{id:first},{version:-1}])await reject(officer,{...base,...changes})

failEvent=true
await reject(officer,base,'event-write-failed')
failEvent=false
assert.equal(entries.size,0);assert.equal(quizReads>0,true)
console.log('PASS read-only users, forged metadata, old payloads, unapproved additions and cross-category role IDs blocked')
const originalMembers=clone(members)
let current=await save(officer,base)
sent(first,'roster');assert.equal(current.notice,'sent')
assert.equal(current.assignments.length,1);sameEntry(current.assignments[0],{...base,version:1})
assert.equal(current.members[0].id,idA)
assert.equal(current.members[0].divisionId,A.divisionId)
sameIDs(current.members[0].qualificationIds,A.qualificationIds)
assert.ok(!candidatesFor(current,idA))
assert.deepEqual(members,originalMembers)
for(const key of ['rankId','positionId','divisionId','qualificationIds'])assert.ok(key in current.members[0])
checkResults(current,idA,'members')
checkResults(await list(staff),idA,'members')
const staffReadCount=quizReads
const participant=await list(other)
checkMasked(participant)
checkMasked(await list(first))
for(const section of ['awards','reports'])for(const uid of [first,other,officer,staff])checkMasked(await request(uid,section))
assert.equal(quizReads,staffReadCount,'no quiz reads outside roster manager view')
const staleUser=await service.access(member(officer))
member(officer).roles=[player,usmc]
const staleRead=await service.handle(staleUser,{action:'unit',section:'roster',operation:'list',data:{}})
assert.equal(staleRead.me.manage,false)
assert.ok(!('candidates' in staleRead))
checkMasked(staleRead)
await assert.rejects(service.handle(staleUser,{action:'unit',section:'roster',operation:'save',data:{...base,version:1}}),e=>e.status===403)
assert.equal(quizReads,staffReadCount)
assert.equal(delivered.length,1)
member(officer).roles=[player,usmc,positions[0]]
console.log('PASS quiz results isolated for assigned members, role loss between session and directory blocks reading and editing')
assert.deepEqual(participant.assignments,current.assignments)
assert.ok(!('candidates' in participant))
await reject(officer,base,'conflict')
const change={...base,version:1,divisionId:divisions[1],positionId:positions[2],rankId:ranks[1],qualificationIds:[med,eng,pil],platoon:'Браво',squad:'1-е'}
await reject(officer,{...change,confirmed:false})
current=await save(officer,change)
sameEntry(current.assignments[0],{...change,version:2});sent(first,'roster')
await reject(first,{...change,version:2},'forbidden')
await denied('forbidden',other,'roster','delete',{id:idA,version:2})
const reducing={...change,version:2,qualificationIds:[eng],confirmed:false}
current=await save(staff,reducing)
sameEntry(current.assignments[0],{...reducing,version:3})
await reject(staff,{...reducing,version:3,qualificationIds:[sup]})
const all={...change,version:3,divisionId:divisions[2],positionId:'',rankId:'',qualificationIds:[...qualifications]}
current=await save(officer,all)
sameEntry(current.assignments[0],{...all,version:4})
assert.equal((await list(first)).me.manage,false,'a website assignment must not grant Discord authority')
assert.deepEqual(members,originalMembers)
const emptyQual={...all,version:4,qualificationIds:[],confirmed:false}
current=await save(staff,emptyQual)
sameEntry(current.assignments[0],{...emptyQual,version:5})
assert.equal(delivered.length,5);assert.equal(events.size,5)
console.log('PASS multiple qualifications, swapping, clearing, three divisions, group names, member isolation and notification target')
for(const [i,role] of [...staffIDs,...positions].entries()){
  const elevated=staffIDs.includes(role),who=elevated?staff:officer
  const snapshot=member(who).roles
  member(who).roles=elevated?[role]:[player,role]
  const data={...base,id:idB,divisionId:divisions[i%3],positionId:positions[i%3],rankId:ranks[i],qualificationIds:[mch,sup,hwt,swt]}
  const result=await save(who,data)
  checkResults(result,idA,'members')
  sameEntry(result.assignments.find(item=>item.id===idB),{...data,version:1})
  assert.equal((await list(other)).me.manage,false)
  sent(other,'roster')
  member(who).roles=[player]
  await denied(elevated?'approval':'forbidden',who,'roster','delete',{id:idB,version:1})
  member(who).roles=elevated?[role]:[player,role]
  const cleared=await request(who,'roster','delete',{id:idB,version:1})
  assert.ok(!cleared.assignments.some(x=>x.id===idB))
  assert.ok(candidatesFor(cleared,idB))
  member(who).roles=snapshot
}
assert.deepEqual(members,originalMembers)
assert.deepEqual(unexpected,[])
assert.equal(entries.size,7)
assert.equal(delivered.length,17)
for(const notice of delivered){
  assert.ok(!JSON.stringify(notice).includes(resultRow.chapterId))
  assert.ok(!JSON.stringify(notice).includes(resultRow.title))
}
for(const row of entries.values())checkMasked(row.content)
console.log('PASS no quiz fields in Discord notices or stored assignments')
console.log('PASS all six authorized staff/command roles can edit and remove; losing authority ends write access immediately')
