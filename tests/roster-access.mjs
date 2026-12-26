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
  ["940000000000000049","🎓 | Зачёт — HMLA-267",49],
  ["940000000000000000","Other 0",0]
].map(([id,name,position])=>({id,name,position,managed:false}))
const roleAt=n=>{const role=real.find(r=>r.position===n);assert.ok(role);return role.id}
const idsOf=rx=>real.filter(r=>rx.test(r.name)).map(r=>r.id)
const labels=new Map(real.map(r=>[r.id,r.name.split('|').at(-1).trim()]))
const staffIDs=[98,99,100].map(roleAt)
const guild=roleAt(0),player=roleAt(52),usmc=roleAt(56),noviceRole=roleAt(51)
const positions=[92,91,90].map(roleAt),divisions=[59,58,57].map(roleAt)
const ranks=idsOf(/^🔰/),qualifications=idsOf(/^🛡/),medals=idsOf(/^🎖/)
const badge=roleAt(49),rosterRoles=new Set([...positions,...divisions,...ranks,...qualifications])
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
const members=[mk(first,[player,usmc,medals[0],badge,ranks.at(-1),divisions[1],eng,med]),mk(other,[player,usmc,badge,...duplicate.map(r=>r.id)]),
  mk(officer,[player,usmc,positions[0]]),mk(staff,[staffIDs[0]]),mk(novice,[noviceRole]),mk(pending,[player]),mk(bot,[player]),mk(stranger,[player,usmc])]
const member=uid=>members.find(m=>m.user.id===uid)
const admissions=new Map(members.filter(m=>![staff,stranger].includes(m.user.id)).map(m=>[m.user.id,'2026-01-02T10:00:00Z']))
let quizReads=0
const resultRow={chapterId:'quiz-fixture-unique',title:'Result with restricted visibility',score:4,total:7,
  best:6,attempts:3,at:'2026-03-01T10:00:00Z'}
const digest=async s=>createHash('sha256').update(s).digest('hex')
const expect=(ok,status=400,code='invalid')=>{if(!ok) throw Object.assign(Error(code),{status,code})}
const clone=structuredClone
const entries=new Map(),events=new Map(),attempts=[],delivered=[],unexpected=[],roleCalls=[]
let down=false,roleDown=false,failEvent=false,memberOnDelivery=null
function unknown(msg) { unexpected.push(msg); throw Error(msg) }
async function discordClient(){
  return async (path,method='GET',body)=>{
    if(method==='POST' && path==='/channels/1557091577430810624/messages'){
      const notice=JSON.stringify(body)
      if(/"(?:_command|_receipt|uid|add|remove|from|to)":/.test(notice)||roles.some(r=>notice.includes(r.id)))
        unknown('Internal role IDs or event metadata sent to Discord')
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
      if(memberOnDelivery)return memberOnDelivery(clone(m))
      return clone(m)
    }
    if(method==='PUT'||method==='DELETE'){
      const [,base,g,collection,uid,kind,rid,...trailing]=path.split('/')
      if(base!=='guilds'||g!==guild||collection!=='members'||kind!=='roles'||trailing.length||
        !rosterRoles.has(rid)||!member(uid))unknown('Invalid role write '+method+' '+path)
      roleCalls.push({method,uid,rid})
      if(roleDown===true||rid===roleDown)throw Object.assign(Error('Role temporarily unavailable'),{status:503})
      const list=new Set(member(uid).roles)
      if(method==='PUT')list.add(rid)
      else list.delete(rid)
      member(uid).roles=[...list]
      return null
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
  if(q==='select pg_advisory_xact_lock(hashtextextended(?,0))'){
    assert.ok(member(a[0]),'Only lock the affected user')
    return []
  }
  if(q==="select content from private.unit_entries where section='roster' and subject=? and removed_at is null"){
    const row=[...entries.values()].find(x=>active(x)&&x.section==='roster'&&x.subject===a[0])
    return row?[{content:clone(row.content)}]:[]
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
  if(q.startsWith('update private.unit_events set notice=?,attempt=attempt+1,retry_at=now()+least(')){
    const row=events.get(a[1]);row.notice=clone(a[0]);row.retry_at=new Date(Date.now()+60000);row.attempt++;return []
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
  const before=clone([entries,events,attempts,members,roleCalls])
  await assert.rejects(request(uid,section,operation,data),e=>{
    if(code===null)return [400,403,409,422].includes(e.status)
    if(code===403)return e.status===403
    if(['scope','approval','forbidden'].includes(code)&&e.status!==403)return false
    return e.message===code || e.code===code
  })
  assert.deepEqual([entries,events,attempts,members,roleCalls],before,'Denied action changed data or contacted Discord for a write')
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
  for(const p of people)if(p.id!==ownerId&&p.results!==undefined)assert.deepEqual(p.results,[])
  assert.ok(!JSON.stringify(result).includes(first))
  checkMasked(result.assignments)
}
const list=uid=>request(uid,'roster')
const save=(uid,data)=>request(uid,'roster','save',data)
const reject=(uid,data,code=null)=>denied(code,uid,'roster','save',data)
const remove=(uid,id,version)=>request(uid,'roster','delete',{id,version})
const assigned=(result,id)=>result.assignments.find(row=>row.id===id)
const held=uid=>member(uid).roles.filter(id=>positions.includes(id))
const flush=async()=>service.flush(await discordClient())
const forceDue=()=>{for(const ev of events.values())if(!ev.message_id)ev.retry_at=new Date(0)}
const [company,platoon,squad]=positions
const [marsoc,aabn,hmla]=divisions
const crew=(divisionId,letter='А')=>({divisionId,platoon:(divisionId===hmla?'Авиагруппа':'Амфибийная группа')+' «'+letter+'»',squad:''})
const sameIDs=(actual,expected)=>assert.deepEqual([...actual].sort(),[...expected].sort())
const commandsSent=()=>roleCalls.filter(c=>positions.includes(c.rid))
const syncedRoles=data=>[data.divisionId,data.rankId,...data.qualificationIds].filter(Boolean)
const expectWrites=(offset,uid,add=[],remove=[])=>{
  const calls=roleCalls.slice(offset)
  assert.ok(calls.every(call=>call.uid===uid),'A Discord request targeted the wrong member')
  sameIDs(calls.filter(c=>c.method==='PUT').map(c=>c.rid),add)
  sameIDs(calls.filter(c=>c.method==='DELETE').map(c=>c.rid),remove)
}
const expectChange=(job,uid,add,remove,from='',to='')=>{
  const plan=job.notice._command
  assert.deepEqual({uid:plan.uid,from:plan.from,to:plan.to},{uid,from,to})
  sameIDs(plan.add,add)
  sameIDs(plan.remove,remove)
}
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
const unassigned=await list(officer),idOfficer=unassigned.me.id
assert.equal(unassigned.me.manage,false,'Discord role alone must not grant editing rights')
assert.ok(!('candidates' in unassigned))
checkMasked(unassigned)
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
  assert.equal((await list(other)).me.manage,staffIDs.includes(role.id),role.name)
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
await reject(officer,base,403)
await reject(officer,{...base,id:idOfficer,positionId:company,staff:true},403)
for(const who of [first,other]){
  await reject(who,base,'forbidden')
  await reject(who,{...base,manage:true,staff:true,actor:staff,reviewer:staff},'forbidden')
  await denied('forbidden',who,'roster','delete',{id:idA,version:1})
}
for(const {id:r} of roles){
  if(!positions.includes(r))await reject(staff,{...base,positionId:r})
  if(!ranks.includes(r))await reject(staff,{...base,rankId:r})
  if(!divisions.includes(r))await reject(staff,{...base,divisionId:r})
  if(!qualifications.includes(r))await reject(staff,{...base,qualificationIds:[med,r]})
}
for(const changes of [{unit:'other'},{position:'Ротный'},{specialization:'MED'},{clearance:'all'},
  {rankId:medals[0]},{rankId:positions[0]},{divisionId:positions[0]},{qualificationIds:[positions[0]]},
  {qualificationIds:[med,med]},{qualificationIds:[...qualifications,med]},{qualificationIds:'MED'},{qualificationIds:null},{qualificationIds:[null]},{qualificationIds:[{id:med}]},
  {confirmed:false},{confirmed:'true'},{confirmed:1},{confirmed:null},{confirmed:undefined},
  {squad:'Д'.repeat(250)},{platoon:'А'.repeat(250)},{id:first},{version:-1}])await reject(staff,{...base,...changes})

failEvent=true
await reject(staff,{...base,positionId:squad},'event-write-failed')
failEvent=false
assert.equal(entries.size,0);assert.equal(quizReads>0,true)
console.log('PASS read-only users, forged metadata, old payloads, unapproved additions and cross-category role IDs blocked')
const originalMembers=clone(members)
const unrelated=[player,usmc,medals[0],badge]
let current=await save(staff,base)
sent(first,'roster');assert.equal(current.notice,'sent')
assert.equal(current.roleSync,'done')
assert.equal(current.assignments.length,1);sameEntry(current.assignments[0],{...base,version:1})
assert.equal(current.members[0].id,idA)
assert.ok(!candidatesFor(current,idA))
expectWrites(0,first,[marsoc,rif])
sameIDs(member(first).roles,[...unrelated,aabn,eng,...syncedRoles(base)])
assert.deepEqual(members.slice(1),originalMembers.slice(1))
let cursor=roleCalls.length
for(const key of ['rankId','positionId','divisionId','qualificationIds'])assert.ok(key in current.members[0])
checkResults(current,idA,'members')
checkResults(await list(staff),idA,'members')
const staffReadCount=quizReads
const participant=await list(other)
checkMasked(participant)
checkMasked(await list(first))
for(const section of ['awards','reports'])for(const uid of [first,other,officer,staff])checkMasked(await request(uid,section))
assert.equal(quizReads,staffReadCount,'no quiz reads outside roster manager view')
assert.equal(assigned(participant,idA).editable,false)
assert.equal(assigned(current,idA).editable,true)
assert.ok(!('candidates' in participant))
await reject(staff,base,'conflict')
const change={...base,...crew(aabn),version:1,rankId:ranks[1],qualificationIds:[med,eng,pil]}
await reject(staff,{...change,confirmed:false})
current=await save(staff,change)
sameEntry(current.assignments[0],{...change,version:2});sent(first,'roster')
expectWrites(cursor,first,[ranks[1],pil],[marsoc,base.rankId,rif])
sameIDs(member(first).roles,[...unrelated,...syncedRoles(change)])
cursor=roleCalls.length
await reject(first,{...change,version:2},403)
await denied(403,other,'roster','delete',{id:idA,version:2})
const reducing={...change,version:2,qualificationIds:[eng],confirmed:false}
current=await save(staff,reducing)
sameEntry(current.assignments[0],{...reducing,version:3})
expectWrites(cursor,first,[],[med,pil])
sameIDs(member(first).roles,[...unrelated,...syncedRoles(reducing)])
cursor=roleCalls.length
await reject(staff,{...reducing,version:3,qualificationIds:[sup]})
const all={...change,...crew(hmla),version:3,rankId:'',qualificationIds:[...qualifications]}
current=await save(staff,all)
sameEntry(current.assignments[0],{...all,version:4})
assert.equal((await list(first)).me.manage,false)
expectWrites(cursor,first,[hmla,...qualifications.filter(r=>r!==eng)],[aabn,change.rankId])
sameIDs(member(first).roles,[...unrelated,...syncedRoles(all)])
cursor=roleCalls.length
const emptyQual={...all,version:4,qualificationIds:[],confirmed:false}
current=await save(staff,emptyQual)
sameEntry(current.assignments[0],{...emptyQual,version:5})
assert.equal(delivered.length,5);assert.equal(events.size,5)
expectWrites(cursor,first,[],qualifications)
sameIDs(member(first).roles,[...unrelated,hmla])
cursor=roleCalls.length
await remove(staff,idA,5)
expectWrites(cursor,first,[],[hmla])
sameIDs(member(first).roles,unrelated)
assert.deepEqual(members.slice(1),originalMembers.slice(1))
console.log('PASS missing roles only, division and rank replacement, clearing qualifications and preserving unrelated badges')

function reset(){
  assert.deepEqual(unexpected,[])
  assert.equal(events.size,delivered.length,'Each committed version must produce exactly one public notice')
  assert.ok([...events.values()].every(row=>row.message_id))
  for(const notice of delivered){
    assert.ok(!JSON.stringify(notice).includes(resultRow.chapterId))
    assert.ok(!JSON.stringify(notice).includes(resultRow.title))
  }
  for(const row of entries.values())checkMasked(row.content)
  members.splice(0,members.length,...clone(originalMembers))
  member(officer).roles=[player,usmc]
  events.clear()
  entries.clear()
  attempts.length=delivered.length=roleCalls.length=0
  roleDown=down=false
}

const line=(platoon='1-й взвод',squad='Альфа')=>({divisionId:marsoc,platoon,squad})
const scopeFor=(positionId,divisionId)=>({
  divisionId,positionId,
  platoon:positionId===company?'':divisionId===marsoc?base.platoon:crew(divisionId).platoon,
  squad:positionId===squad&&divisionId===marsoc?base.squad:''
})
const appoint=(positionId,divisionId=marsoc,version=0)=>save(staff,{
  ...base,...scopeFor(positionId,divisionId),id:idOfficer,version
})
const checkRestricted=(view,id)=>{
  assert.equal(assigned(view,id)?.editable,false)
  const person=view.members.find(m=>m.id===id)
  assert.ok(person,'Out-of-scope players stay visible')
  assert.ok(!person.results?.length,'A private score crossed a command boundary')
  assert.ok(!candidatesFor(view,id),'An existing assignment cannot be added again')
}

// A simple save repairs Discord-side removals, but does not touch manually
// granted roles absent from both versions of this assignment.
reset()
await appoint(company)
const recruit={...base,id:idB}
member(other).roles.push(hmla,ranks[0],eng,medals[0])
const manual=clone(member(other).roles)
cursor=roleCalls.length
await save(officer,recruit)
expectWrites(cursor,other,syncedRoles(recruit))
cursor=roleCalls.length
member(other).roles=member(other).roles.filter(id=>![marsoc,base.rankId,med].includes(id))
const repaired=await save(officer,{...recruit,version:1,confirmed:false,
  add:[company,staffIDs[0]],remove:[badge,eng],_command:{uid:other,from:'',to:company}})
assert.equal(repaired.roleSync,'done')
expectWrites(cursor,other,[marsoc,base.rankId,med])
sameIDs(member(other).roles,[...manual,...syncedRoles(recruit)])
cursor=roleCalls.length
await save(officer,{...recruit,version:2,confirmed:false})
expectWrites(cursor,other)
await remove(officer,idB,3)
expectWrites(cursor,other,[],syncedRoles(recruit))
sameIDs(member(other).roles,manual)
console.log('PASS commander save repairs missing roles, repeated saves are idempotent and removal respects manual grants')

for(const changed of [
  m=>({...m,pending:true}),
  m=>({...m,roles:m.roles.filter(id=>id!==player)}),
  m=>({...m,joined_at:'2099-01-01T00:00:00.000Z'}),
  ()=>{throw Object.assign(Error('Unknown member'),{status:404,code:10007})}
]){
  reset()
  memberOnDelivery=changed
  const result=await save(staff,recruit)
  memberOnDelivery=null
  assert.equal(result.roleSync,'skipped')
  assert.equal(result.notice,'sent')
  forceDue();await flush()
  expectWrites(0,other)
  assert.equal(attempts.length,1)
}
reset()
console.log('PASS interrupted membership cannot silently report a successful grant or reissue after rejoining')

// Each of the three staff roles can manage assignments without overwriting
// unrelated Discord roles (including badges and lookalikes).
for(const [i,role] of staffIDs.entries()){
  reset()
  member(staff).roles=[role]
  const data={...base,id:idB,positionId:positions[i],rankId:ranks[i],qualificationIds:[mch,sup,hwt,swt]}
  const result=await save(staff,data)
  sameEntry(assigned(result,idB),{...data,version:1})
  assert.equal(result.roleSync,'done')
  expectWrites(0,other,[...syncedRoles(data),positions[i]])
  const beforeRemoval=roleCalls.length
  assert.deepEqual(held(other),[positions[i]])
  assert.equal((await list(other)).me.manage,true)
  sent(other,'roster')
  member(staff).roles=[player]
  await denied('approval',staff,'roster','delete',{id:idB,version:1})
  member(staff).roles=[role]
  const cleared=await remove(staff,idB,1)
  assert.equal(cleared.roleSync,'done')
  assert.ok(!assigned(cleared,idB))
  assert.ok(candidatesFor(cleared,idB))
  assert.equal((await list(other)).me.manage,false)
  assert.deepEqual(member(other).roles,originalOther)
  expectWrites(beforeRemoval,other,[],[...syncedRoles(data),positions[i]])
  assert.deepEqual(commandsSent(),[
    {uid:other,method:'PUT',rid:positions[i]},
    {uid:other,method:'DELETE',rid:positions[i]}
  ])
}
console.log('PASS all admin roles, granting and removing commands, existing Discord roles preserved')

for(const divisionId of divisions)for(const positionId of positions){
  reset()
  const scope=scopeFor(positionId,divisionId)
  const inside=divisionId===marsoc?line():crew(divisionId)
  const outside=[divisionId===marsoc?crew(aabn):line()]
  if(positionId!==company){
    outside.push(divisionId===marsoc?line('2-й взвод'):crew(divisionId,'Б'))
    if(divisionId===marsoc&&positionId===squad)outside.push(line(base.platoon,'Браво'))
  }
  const created=await appoint(positionId,divisionId)
  assert.equal(created.roleSync,'done')
  assert.deepEqual(held(officer),[positionId])
  const initial=await list(officer)
  assert.equal(initial.me.manage,true)
  assert.equal(initial.me.staff,false)
  assert.deepEqual(initial.me.scope,scope)
  checkResults(initial,idA,'candidates')
  checkRestricted(initial,idOfficer)
  assert.ok(!candidatesFor(initial,manager.me.id),'A staff member cannot be a command candidate')
  const target={...base,...inside}
  for(const elsewhere of outside){
    await reject(officer,{...target,...elsewhere},'scope')
  }
  for(const role of positions)await reject(officer,{...target,positionId:role},'scope')
  await reject(officer,{...target,id:idOfficer,version:1,positionId:company},'scope')
  await reject(officer,{...target,id:manager.me.id},'scope')
  await denied('scope',officer,'roster','delete',{id:idOfficer,version:1})

  const view=await save(officer,target)
  assert.equal(assigned(view,idA).editable,true)
  checkResults(view,idA,'members')
  sent(first,'roster')
  await reject(officer,{...target,version:1,positionId:squad},'scope')
  for(const elsewhere of outside){
    const forged={...target,version:1,...elsewhere,manage:true,staff:true,scope:elsewhere,editable:true}
    await reject(officer,forged,'scope')
  }
  // Existing assignment outside the scope: the editor cannot seize it by
  // sending a new in-scope group, nor delete it by guessing the version.
  const foreign=outside.at(-1)
  await save(staff,{...target,id:idB,...foreign})
  checkRestricted(await list(officer),idB)
  await reject(officer,{...target,id:idB,version:1},'scope')
  await denied('scope',officer,'roster','delete',{id:idB,version:1})
  const allowedMove=positionId===company
    ?(divisionId===marsoc?line('2-й взвод','Браво'):crew(divisionId,'Б'))
    :positionId===platoon&&divisionId===marsoc?line(base.platoon,'Браво'):inside
  const changed={...target,...allowedMove,version:1,rankId:ranks[1]}
  const edited=await save(officer,changed)
  sameEntry(assigned(edited,idA),{...changed,version:2})
  assert.equal(assigned(edited,idA).editable,true)
  await reject(officer,changed,'conflict')
  const removed=await remove(officer,idA,2)
  assert.ok(!assigned(removed,idA))
  assert.ok(candidatesFor(removed,idA))
  assert.equal(commandsSent().length,1,'Ordinary edits must not affect command roles')
  await save(staff,{...target,...foreign})
  const masked=await list(officer)
  checkRestricted(masked,idA)
  assert.ok(!JSON.stringify(masked).includes(resultRow.chapterId))
  checkResults(await list(staff),idA,'members')
}
console.log('PASS 3×3 command matrix, both old and new locations, member visibility, scoped results and protected positions')

// Neither a pending Discord write nor a missing assignment makes an officer a
// regular candidate. Only staff can resolve such discrepancies.
reset()
await appoint(company)
member(first).roles.push(platoon)
const protectedCandidate=await list(officer)
assert.ok(!candidatesFor(protectedCandidate,idA))
assert.ok(!JSON.stringify(protectedCandidate).includes(resultRow.chapterId))
await reject(officer,base,'scope')
await save(staff,{...base,positionId:platoon})
await save(staff,{...base,id:manager.me.id})
for(const holder of [true,false]){
  if(!holder)member(first).roles=member(first).roles.filter(r=>r!==platoon)
  const restricted=await list(officer)
  for(const id of [idA,manager.me.id]){
    checkRestricted(restricted,id)
    await reject(officer,{...base,id,version:1},'scope')
    await denied('scope',officer,'roster','delete',{id,version:1})
  }
}
assert.equal(commandsSent().length,1,'An existing matching command role does not need another PUT')
console.log('PASS staff and other command positions stay protected even while Discord and roster disagree')

reset()
await reject(staff,{...base,id:manager.me.id,positionId:company},'scope')
for(const invalid of [
  {positionId:platoon,platoon:''},{positionId:squad,squad:' '},
  {positionId:platoon,divisionId:hmla},{positionId:squad,divisionId:aabn},
  {positionId:platoon,...crew(hmla),divisionId:aabn},{positionId:squad,...crew(hmla,'')},
])await reject(staff,{...base,...invalid},'invalid')
await appoint(squad)
await save(officer,base)
const staleUser=await service.access(member(officer))
const priorReads=quizReads
for(const heldRoles of [[company],[]]){
  member(officer).roles=[player,usmc,...heldRoles]
  const staleRead=await service.handle(staleUser,{action:'unit',section:'roster',operation:'list',data:{}})
  assert.equal(staleRead.me.manage,false)
  assert.ok(!('candidates' in staleRead))
  checkMasked(staleRead)
  await assert.rejects(service.handle(staleUser,{action:'unit',section:'roster',operation:'save',data:{...base,version:1}}),e=>e.status===403)
  await reject(officer,{...base,version:1},403)
  assert.equal((await list(officer)).me.manage,false)
}
assert.equal(quizReads,priorReads)
assert.equal(delivered.length,2)
member(officer).roles=[player,usmc,squad]
const transferred=await appoint(platoon,hmla,1)
assert.equal(transferred.roleSync,'done')
assert.deepEqual(held(officer),[platoon])
assert.deepEqual(commandsSent(),[
  {uid:officer,method:'PUT',rid:squad},
  {uid:officer,method:'DELETE',rid:squad},
  {uid:officer,method:'PUT',rid:platoon}
])
assert.deepEqual((await list(officer)).me.scope,scopeFor(platoon,hmla))
await reject(officer,{...base,version:1},'scope')
await assert.rejects(service.handle(staleUser,{action:'unit',section:'roster',operation:'save',
  data:{...base,...crew(hmla),id:idB}}),e=>e.status===403)
const demoted=await save(staff,{...base,...crew(hmla),id:idOfficer,version:2})
assert.equal(demoted.roleSync,'done')
assert.deepEqual(held(officer),[])
assert.equal((await list(officer)).me.manage,false)
console.log('PASS self-promotion, missing groups, mismatched/stale roles, transfer and demotion')

reset()
roleDown=true
const queued=await appoint(company)
assert.equal(queued.notice,'sent')
assert.equal(queued.roleSync,'queued')
assert.deepEqual(held(officer),[])
assert.equal((await list(officer)).me.manage,false)
const job=[...events.values()][0]
assert.equal(job.notice._receipt,delivered[0].id)
expectChange(job,officer,syncedRoles(base),[],'',company)
assert.equal(job.message_id,null)
roleDown=false
cursor=roleCalls.length
await flush()
assert.equal(roleCalls.length,cursor,'Respect the retry delay')
forceDue();await flush();await flush()
assert.equal(job.message_id,delivered[0].id)
assert.deepEqual(held(officer),[company])
assert.equal((await list(officer)).me.manage,true)
assert.equal(attempts.length,1,'A role retry must not post twice')
expectWrites(cursor,officer,[company,...syncedRoles(base)])
roleDown=true
const pendingRemove=await remove(staff,idOfficer,1)
assert.equal(pendingRemove.roleSync,'queued')
assert.deepEqual(held(officer),[company])
assert.equal((await list(officer)).me.manage,false,'The site revokes authority before Discord recovers')
await reject(officer,base,'scope')
roleDown=false
cursor=roleCalls.length
forceDue();await flush()
assert.deepEqual(held(officer),[])
expectWrites(cursor,officer,[],[company,...syncedRoles(base)])
assert.equal(attempts.length,2)

reset()
down=true
const delayedNotice=await appoint(squad)
assert.equal(delayedNotice.notice,'queued')
assert.equal(delayedNotice.roleSync,'done')
assert.deepEqual(held(officer),[squad])
assert.equal(delivered.length,0)
cursor=roleCalls.length
down=false
forceDue();await flush();await flush()
sent(officer,'roster')
assert.equal(roleCalls.length,cursor,'Retrying a notice cannot apply roles twice')
assert.equal(attempts.length,2)
assert.equal(attempts[0].nonce,attempts[1].nonce)

reset()
roleDown=med
const partial=await save(staff,recruit)
assert.equal(partial.roleSync,'queued')
assert.equal(partial.notice,'sent')
assert.ok(!member(other).roles.includes(med))
assert.equal(roleCalls.filter(c=>c.rid===med).length,1)
const missed=syncedRoles(recruit).filter(id=>!member(other).roles.includes(id))
cursor=roleCalls.length
roleDown=false
forceDue();await flush();await flush()
expectWrites(cursor,other,missed)
sameIDs(member(other).roles,[...originalOther,...syncedRoles(recruit)])
assert.equal(attempts.length,1)

reset()
await save(staff,recruit)
roleDown=true
const moved={...change,id:idB}
const deferred=await save(staff,moved)
assert.equal(deferred.roleSync,'queued')
assert.equal(deferred.notice,'sent')
const staleJob=[...events.values()].at(-1)
assert.ok(staleJob.notice._receipt)
sameIDs(staleJob.notice._command.remove,[marsoc,base.rankId,rif])
assert.ok(staleJob.notice._command.add.includes(moved.rankId))
assert.equal(staleJob.notice._command.from,'')
assert.equal(staleJob.notice._command.to,'')
roleDown=false
await save(staff,{...recruit,version:2})
cursor=roleCalls.length
forceDue();await flush();await flush()
expectWrites(cursor,other)
sameIDs(member(other).roles,[...originalOther,...syncedRoles(recruit)])
assert.equal(attempts.length,3,'Outdated role tasks must not post a second notice')
console.log('PASS partial sync resumes only missing roles and an obsolete transfer cannot undo the latest assignment')

reset()
// Pre-deployment jobs have only a title transition. Do not treat them as a
// request to backfill the entire roster or send another announcement.
roleDown=true
await appoint(platoon)
const legacyJob=[...events.values()][0]
legacyJob.notice._command={uid:officer,from:'',to:platoon}
roleDown=false
cursor=roleCalls.length
forceDue();await flush()
expectWrites(cursor,officer,[platoon])
assert.equal(attempts.length,1)
member(officer).roles=member(officer).roles.filter(id=>id!==platoon)
cursor=roleCalls.length
await appoint(platoon,marsoc,1)
expectWrites(cursor,officer,syncedRoles(base))
assert.equal((await list(officer)).me.manage,false,'Re-saving ordinary roles cannot restore a revoked command role')
reset()
console.log('PASS command-only jobs from previous deployments and no automatic command escalation')
roleDown=true
await appoint(company)
roleDown=false
await appoint(platoon,marsoc,1)
assert.deepEqual(held(officer),[platoon])
cursor=roleCalls.length
forceDue();await flush()
assert.deepEqual(held(officer),[platoon],'A late retry must not restore a superseded role')
expectWrites(cursor,officer)
assert.equal(attempts.length,2)
reset()
roleDown=true
await appoint(squad)
roleDown=false
const previousApproval=admissions.get(officer)
admissions.delete(officer)
cursor=roleCalls.length
forceDue();await flush()
assert.deepEqual(held(officer),[],'Do not grant on retry if the player is no longer approved')
expectWrites(cursor,officer)
await denied('approval',officer,'roster','list')
admissions.set(officer,previousApproval)
reset()
console.log('PASS role and message outages, independent retries, stale jobs, restricted payloads, and exactly one notice per edit')
