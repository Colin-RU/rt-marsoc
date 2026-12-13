// Node 24, offline. Run with node tests/quiz-results.mjs
import assert from 'node:assert/strict'
import {recordQuiz} from '../supabase/functions/gallery/quiz.ts'

globalThis.fetch=()=>{throw Error('Network disabled for this test')}
const guide=[{id:'one',title:'One'},{id:'two',title:'Two'}]
const bank=[['A?',['1','2'],1,'A'],['B?',['1','2','3'],0,'B']]
const tests={one:bank,two:bank}, rows=new Map()
const expect=(ok,status=400)=>{if(!ok)throw Error('failure '+status)}
const limit=async(key,n,t)=>{assert.match(key,/^quiz:(alice|bob)$/);assert.equal(n,30);assert.equal(t,60)}
async function sql(parts,...values){
  const query=parts.join('?').replace(/\s+/g,' ')
  if(query==="select payload from private.course_library where id='rt'")return [{payload:{guide,tests}}]
  const [uid,attempt_id,chapter_id,title,score,total]=values
  const key=uid+'/'+attempt_id
  if(query.startsWith('insert into private.rt_quiz_results')){
    assert.match(query,/\(uid,attempt_id,chapter_id,title,score,total\).*on conflict\(uid,attempt_id\) do nothing returning score,total/)
    assert.equal(values.length,6)
    if(rows.has(key))return []
    rows.set(key,{uid,attempt_id,chapter_id,title,score,total})
    return [{score,total}]
  }
  assert.match(query,/select chapter_id,score,total from private.rt_quiz_results where uid=\? and attempt_id=\?::uuid/)
  return [rows.get(key)]
}
const submit=(data,uid='alice',operation='submit')=>recordQuiz({sql,expect,limit},{uid},{operation,data})
const data={attemptId:crypto.randomUUID(),chapterId:'one',answers:[1,2],uid:'bob',score:9000,total:9000,title:'forged'}
for(const patch of [{attemptId:'abc'},{chapterId:'__proto__'},{chapterId:'none'},{answers:[]},{answers:[0,1,2]},
  {answers:[0,3]},{answers:[0,-1]},{answers:[true,0]},{answers:['1',0]},{answers:[0,1.1]},{answers:null}]){
  await assert.rejects(submit({...data,...patch}),/failure 400/)
}
await assert.rejects(submit(data,'alice','list'),/failure 400/)
assert.equal(rows.size,0)
const correct={ok:true,score:1,total:2}
const [a,b]=await Promise.all([submit(data),submit({...data,answers:[1,0]})])
assert.deepEqual(a,correct)
assert.deepEqual(b,correct)
assert.deepEqual([...rows.values()],[{uid:'alice',attempt_id:data.attemptId,chapter_id:'one',title:'One',score:1,total:2}])
await assert.rejects(submit({...data,chapterId:'two'}),/failure 409/)
assert.deepEqual(await submit({...data,answers:[0,2]},'bob'),{ok:true,score:0,total:2})
assert.equal(rows.size,2)

console.log('PASS quiz scoring, validation, user isolation and idempotent retry')
