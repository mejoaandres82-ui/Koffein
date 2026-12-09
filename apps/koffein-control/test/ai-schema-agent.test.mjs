import test from 'node:test';
import assert from 'node:assert/strict';
import { requestSchemaPlan } from '../ai-schema-agent.mjs';

test('AI schema agent accepts a structured no-migration assessment',async()=>{
  let request;
  const result=await requestSchemaPlan({
    goal:'Auditar el esquema sin datos personales',
    schema:{tables:[{name:'orders',columns:[]}],diagnostics:{status:'healthy'}},
    env:{KOFFEIN_AI_ENDPOINT:'https://ai.example.test/v1/chat/completions',KOFFEIN_AI_API_KEY:'test-only',KOFFEIN_AI_MODEL:'test-model'},
    fetchImpl:async(url,options)=>{
      request={url:String(url),body:JSON.parse(options.body),authorization:options.headers.authorization};
      return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({summary:'Sin cambios requeridos',recommendations:[],operations:[]})}}]})};
    }
  });
  assert.equal(result.operations.length,0);
  assert.equal(request.authorization,'Bearer test-only');
  assert.equal(request.body.messages[1].content.includes('orders'),true);
});

test('AI schema agent rejects non-HTTPS remote endpoints',async()=>{
  await assert.rejects(()=>requestSchemaPlan({
    goal:'test',schema:{},
    env:{KOFFEIN_AI_ENDPOINT:'http://remote.example.test/v1/chat/completions',KOFFEIN_AI_API_KEY:'x',KOFFEIN_AI_MODEL:'m'},
    fetchImpl:async()=>{throw new Error('must not call provider');}
  }),{code:'AI_CONFIG_INVALID'});
});

test('AI schema agent rejects malformed provider responses',async()=>{
  await assert.rejects(()=>requestSchemaPlan({
    goal:'test',schema:{},
    env:{KOFFEIN_AI_ENDPOINT:'https://ai.example.test/v1/chat/completions',KOFFEIN_AI_API_KEY:'x',KOFFEIN_AI_MODEL:'m'},
    fetchImpl:async()=>({ok:true,json:async()=>({choices:[{message:{content:'not-json'}}]})})
  }),{code:'AI_INVALID_RESPONSE'});
});
