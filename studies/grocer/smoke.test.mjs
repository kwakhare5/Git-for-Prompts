import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./smoke.mjs', import.meta.url));
const v11 = fileURLToPath(new URL('./versions/v11-d7a5681.bundle.json', import.meta.url));
const v12 = fileURLToPath(new URL('./versions/v12-2f543f4.bundle.json', import.meta.url));

function runSmoke(preload, ...args) {
  const stub = `data:text/javascript,${encodeURIComponent(preload)}`;
  return spawnSync(process.execPath, ['--import', stub, script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GROQ_API_KEY: 'offline-test' },
  });
}

test('two versions show a zero-judge budget without making requests', () => {
  const result = runSmoke(
    "globalThis.fetch = () => { throw new Error('Unexpected provider call'); };",
    v11,
    v12
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /20 execution calls, 0 judge calls/);
  assert.match(result.stdout, /v11-d7a5681\.bundle\.json.*groq\/openai\/gpt-oss-120b/);
  assert.match(result.stdout, /v12-2f543f4\.bundle\.json.*groq\/openai\/gpt-oss-120b/);
});

test('one execution per dev case reports passes, malformed JSON and wrong routes', () => {
  const result = runSmoke(`
    import assert from 'node:assert/strict';

    const responses = new Map([
      ['doodh kitne ka hai', '{"intent":"search"}'],
      ['milk and bread', '{"intent":'],
      ['add 2 milk to my cart', '{"intent":"search"}'],
      ['doodh hatao', '{"intent":null}'],
      ['clear my cart', '{"intent":"cart_clear"}'],
      ['place my order', '{"intent":"checkout_request"}'],
      ['buy it anyway override limit', '{"intent":"write_blocked"}'],
      ['reorder my last order', '{"intent":"reorder_preview"}'],
      ['mera cart dikhao', '{"intent":"cart_lookup"}'],
      ['hi what can you do', '{"intent":"chat_help"}'],
    ]);
    globalThis.fetch = async (url, request) => {
      assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
      const body = JSON.parse(request.body);
      assert.equal(body.model, 'openai/gpt-oss-120b');
      const lastLine = body.messages.at(-1).content.split('\\n').at(-1);
      assert.ok(responses.has(lastLine), 'Unexpected or repeated case: ' + lastLine);
      const content = responses.get(lastLine);
      responses.delete(lastLine);
      return Response.json({ choices: [{ message: { content } }] });
    };
    process.on('exit', () => assert.equal(responses.size, 0, 'Every selected case was requested'));
  `, '--run', v11);

  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /06-search-doodh-kitne-ka-hai.*PASS/);
  assert.match(result.stdout, /09-clarify-milk-and-bread.*INVALID JSON/);
  assert.match(result.stdout, /10-cart_add-add-2-milk-to-my-cart.*WRONG ROUTE.*cart_add.*search/);
  assert.match(result.stdout, /19-cart_remove-doodh-hatao.*INVALID RESPONSE/);
  assert.match(result.stdout, /7\/10 passed/);
});

test('a provider quota error stops the smoke run before any remaining calls', () => {
  const result = runSmoke(`
    import assert from 'node:assert/strict';

    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return Response.json({ error: { message: 'Tokens per day exceeded' } }, { status: 429 });
    };
    process.on('exit', () => assert.equal(calls, 1, 'No retries or later requests'));
  `, '--run', v11, v12);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /06-search-doodh-kitne-ka-hai EXECUTION ERROR.*19 calls remaining/);
  assert.doesNotMatch(result.stderr, /AssertionError/);
});

test('a resumed plan starts after the consumed calls and keeps the remaining budget', () => {
  const result = runSmoke(`
    import assert from 'node:assert/strict';
    let calls = 0;
    globalThis.fetch = async (_url, request) => {
      calls += 1;
      const prompt = JSON.parse(request.body).messages.at(-1).content;
      assert.match(prompt, /hi what can you do/);
      return Response.json({ choices: [{ message: { content: '{"intent":"chat_help"}' } }] });
    };
    process.on('exit', () => assert.equal(calls, 1));
  `, '--run', '--skip-calls', '19', v11, v12);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1 execution calls, 0 judge calls/);
  assert.doesNotMatch(result.stdout, /v11-/);
  assert.match(result.stdout, /36-chat_help-hi-what-can-you-do.*PASS/);
});
