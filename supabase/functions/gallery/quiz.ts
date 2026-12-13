const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

export async function recordQuiz({sql,limit,expect}:any,user:{uid:string},input:any){
  expect(input?.operation==='submit')
  const {chapterId,answers,attemptId}=input.data??{}
  expect(typeof attemptId==='string'&&uuid.test(attemptId))
  expect(typeof chapterId==='string'&&chapterId.length>0&&Array.isArray(answers))
  await limit('quiz:'+user.uid,30,60)

  const [course]=await sql`select payload from private.course_library where id='rt'`
  const payload=course?.payload
  expect(Array.isArray(payload?.guide)&&payload?.tests,503,'service')
  const chapter=payload.guide.find((entry:any)=>entry.id===chapterId)
  expect(chapter&&Object.hasOwn(payload.tests,chapterId))
  const questions=payload.tests[chapterId]
  expect(Array.isArray(questions)&&questions.length>0&&typeof chapter.title==='string',503,'service')
  expect(answers.length===questions.length)
  let score=0
  for(let i=0;i<questions.length;i++){
    const options=questions[i]?.[1], correct=questions[i]?.[2], choice=answers[i]
    expect(Array.isArray(options)&&Number.isInteger(correct)&&correct>=0&&correct<options.length,503,'service')
    expect(Number.isInteger(choice)&&choice>=0&&choice<options.length)
    if(choice===correct)score++
  }

  const [created]=await sql`insert into private.rt_quiz_results(uid,attempt_id,chapter_id,title,score,total)
    values(${user.uid},${attemptId}::uuid,${chapterId},${chapter.title},${score},${questions.length})
    on conflict(uid,attempt_id) do nothing returning score,total`
  if(created)return {ok:true,score:created.score,total:created.total}

  // Read the original in a new statement, including a concurrent winner of the same attempt.
  const [original]=await sql`select chapter_id,score,total from private.rt_quiz_results
    where uid=${user.uid} and attempt_id=${attemptId}::uuid`
  expect(original?.chapter_id===chapterId,409,'invalid')
  return {ok:true,score:original.score,total:original.total}
}
