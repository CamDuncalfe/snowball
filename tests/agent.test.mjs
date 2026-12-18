import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import http from 'node:http'
import {randomUUID,createHmac} from 'node:crypto'
const dir=process.env.SNOWBALL_FOLDER=fs.mkdtempSync(os.tmpdir()+'/snow-')
const {rpc,deliver}=await import('../agent/snowball.mjs')
const id=randomUUID(),revision=randomUUID(),key=randomUUID()
fs.mkdirSync(dir+'/'+id)
fs.writeFileSync(dir+'/'+id+'/meeting.json',JSON.stringify({id,revision,title:'Orchid',frames:[{key,text:'Budget'}]}))
fs.writeFileSync(dir+'/'+id+'/'+key+'.jpg','img')
const run=(name,args)=>rpc({id:1,method:'tools/call',params:{name,arguments:args}}).result
test('MCP discovers only released notes and images',()=>{
 assert.equal(rpc({id:1,method:'tools/list'}).result.tools.length,4)
 assert.equal(JSON.parse(run('search_meetings',{query:'budget'}).content[0].text)[0].id,id)
 assert.equal(run('get_highlight',{id,key}).content[0].type,'image')
 for(const args of [{id:'..'},{id,key:'../private'},{id,key:randomUUID()}])assert.ok(run('get_highlight',args).isError)
 assert.ok(run('get_meeting',{id:randomUUID()}).isError)
 assert.ok(run('report_progress',{id,revision:'old',status:'Complete'}).isError)
 assert.ok(!run('report_progress',{id,revision,status:'Working',result:'Reading'}).isError)
})
test('signed loopback delivery retries, status returns once, plaintext remote rejected',async()=>{
 const secret=randomUUID()
 let n=0
 const server=http.createServer(async(req,res)=>{
  let body='';for await(const part of req)body+=part
  assert.equal(req.headers['x-snowball-signature'],createHmac('sha256',secret).update(req.headers['x-snowball-time']+'.'+body).digest('hex'))
  assert.equal(req.headers['idempotency-key'],revision)
  res.writeHead(++n===1?503:200);res.end(JSON.stringify({status:'Needs approval',result:'Draft ready'}))
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 try{
  await assert.rejects(deliver('http://example.org',secret))
  for(let i=0;i<3;i++)await deliver('http://127.0.0.1:'+server.address().port,secret)
  assert.equal(n,2);assert.equal(JSON.parse(fs.readFileSync(dir+'/'+id+'/status.json')).result,'Draft ready')
 }finally{server.close();fs.rmSync(dir,{recursive:true})}
})
