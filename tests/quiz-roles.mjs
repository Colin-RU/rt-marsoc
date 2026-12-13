// Node 24, offline. Run with node --test tests/quiz-roles.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'

globalThis.fetch=()=>{throw Error('Network disabled for this test')}
const {examLibrary,gradeExam}=await import('../supabase/functions/gallery/quiz.ts')

// Each question has three options. The correct position varies, so neither
// always choosing the first option nor treating a zero as missing can pass.
const lesson=(id,total)=>({
  id,title:'Test '+id,guideIds:['guide-'+id],
  questions:Array.from({length:total},(_,i)=>[
    id+' question '+i,['option A','option B','option C'],i%3,'private explanation '+id+' '+i
  ])
})
const partA=lesson('intro-a',5),partB=lesson('intro-b',5)
const basic={...lesson('basic',5),roleName:'Basic badge',roleId:'970000000000000001',parts:[]}
const main={...lesson('intro',10),roleName:'Intro badge',roleId:'970000000000000002',parts:[partA,partB]}
const extra={...lesson('extended',15),roleName:'Extended badge',roleId:'970000000000000003',parts:[]}
const catalog=[basic,main,extra]
const result=(exam,score,role_status='none')=>({chapter_id:exam.id,score,total:exam.questions.length,role_status})
const prerequisites=[result(partA,4),result(partB,4)]
const answers=(exam,score)=>exam.questions.map((q,i)=>i<score?q[2]:(q[2]+1)%q[1].length)
class InvalidSubmission extends Error {}
const expect=(valid,status=400,code='invalid')=>{if(!valid)throw new InvalidSubmission(status+' '+code)}
const grade=(exam,score,history=[])=>gradeExam(catalog,history,exam.id,answers(exam,score),expect)

for(const [exam,history,min] of [[basic,[],4],[main,prerequisites,8],[extra,[],12]]){
  test(exam.id+' grants only its own role at '+min+'/'+exam.questions.length+' and above',()=>{
    for(const n of [0,min-1,min,exam.questions.length]){
      const r=grade(exam,n,history)
      assert.equal(r.score,n)
      assert.equal(r.total,exam.questions.length)
      assert.equal(r.title,exam.title)
      assert.equal(r.passed,n>=min)
      assert.equal(r.roleId,n>=min?exam.roleId:null)
      assert.ok(Array.isArray(r.review))
    }
  })
}

test('Passing a part unlocks progress but never grants the main role',()=>{
  for(const part of main.parts)for(const n of [3,4,5]){
    const r=grade(part,n)
    assert.equal(r.passed,n>=4)
    assert.equal(r.roleId,null)
  }
})

test('Main test is hidden and cannot be graded until every part passes independently',()=>{
  for(const history of [
    [],[result(partA,5)],[result(partB,5)],
    [result(partA,5),result(partA,5),result(basic,5,'issued')],
    [result(partA,5),result(partB,3)], // combined 80%, but part B failed
    [result(partA,3),result(partB,5)]
  ]){
    const {tests}=examLibrary(catalog,history)
    assert.deepEqual(tests[main.id],[])
    assert.equal(tests[basic.id].length,5)
    for(const part of main.parts)assert.equal(tests[part.id].length,5)
    assert.throws(()=>grade(main,10,history),InvalidSubmission)
  }
})

test('Worse retakes never relock the main test, regardless of row order',()=>{
  const history=[...prerequisites,result(partA,1),result(partB,2)]
  for(const rows of [history,[...history].reverse()]){
    assert.equal(examLibrary(catalog,rows).tests[main.id].length,10)
    assert.equal(grade(main,8,rows).roleId,main.roleId)
  }
})

test('Only a passing main result can show a pending or issued badge',()=>{
  const {progress}=examLibrary(catalog,[
    result(basic,3,'issued'),result(partA,5,'issued'),result(partB,4,'pending'),
    result(main,8,'pending'),result(extra,12,'issued'),result(extra,9)
  ])
  for(const item of [basic,partA,partB])assert.equal(progress[item.id].role,'none')
  assert.equal(progress[main.id].role,'pending')
  assert.deepEqual(progress[extra.id],{score:12,total:15,passed:true,role:'issued'})
})

test('A previous question count does not unlock a revised part',()=>{
  const old=[result(partA,5),{...result(partB,4),total:4}]
  assert.deepEqual(examLibrary(catalog,old).tests[main.id],[])
  assert.throws(()=>grade(main,10,old),InvalidSubmission)
})

test('Library exposes questions and choices only, never grading keys, explanations or Discord IDs',()=>{
  const alternate=structuredClone(catalog)
  for(const group of alternate){
    group.roleId='980000000000000009'
    for(const item of [group,...group.parts])for(const q of item.questions){
      q[2]=(q[2]+1)%q[1].length
      q[3]='different secret'
    }
  }
  for(const history of [[],[...prerequisites,result(main,8,'pending'),result(extra,15,'issued')]]){
    const library=examLibrary(catalog,history)
    const payload=JSON.stringify(library)
    assert.ok(library.progress&&Array.isArray(library.examGroups))
    assert.doesNotMatch(payload,/private explanation|"roleId"|"correct"|"correctIndex"|"explanation"/iu)
    for(const g of catalog)assert.ok(!payload.includes(g.roleId))
    assert.deepEqual(library,examLibrary(alternate,history))
    for(const exam of [basic,extra,partA,partB,...(history.length?[main]:[])]){
      assert.deepEqual(library.tests[exam.id],exam.questions.map(q=>q.slice(0,2)))
    }
  }
})

test('Unknown IDs, malformed submissions and out-of-range options fail closed',()=>{
  const valid=answers(basic,5)
  for(const id of ['','not-a-test','__proto__','constructor',basic.roleId,undefined,null,12]){
    assert.throws(()=>gradeExam(catalog,[],id,valid,expect),InvalidSubmission)
  }
  for(const data of [
    null,undefined,{},'01201',[],valid.slice(1),[...valid,1],Array(5),
    ...[-1,3,0.5,NaN,true,'0',null,{},[]].map(bad=>[bad,...valid.slice(1)])
  ]){
    assert.throws(()=>gradeExam(catalog,[],basic.id,data,expect),InvalidSubmission)
  }
})
