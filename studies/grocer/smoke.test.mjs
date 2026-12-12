import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./smoke.mjs', import.meta.url));
const v8 = fileURLToPath(new URL('./versions/v08-2baa506.bundle.json', import.meta.url));
const v9 = fileURLToPath(new URL('./versions/v09-planted-regression.bundle.json', import.meta.url));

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
    v8,
    v9
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /20 execution calls, 0 judge calls/);
  assert.match(result.stdout, /v08-2baa506\.bundle\.json.*groq\/openai\/gpt-oss-120b/);
  assert.match(result.stdout, /v09-planted-regression\.bundle\.json.*groq\/openai\/gpt-oss-120b/);
});

test('one execution per dev case reports passes, malformed JSON and wrong routes', () => {
  const result = runSmoke(`
    import assert from 'node:assert/strict';

    const responses = new Map([
      ['milk ka price kya hai', '{"capability":"item_info"}'],
      ['where is my order', '{"capability":'],
      ['thanks bro', '{"capability":"add_items"}'],
      ['mujhe 1 dozen eggs chahiye', '{"capability":null}'],
      ['remove the milk', '{"capability":"remove_item"}'],
      ['make milk 3', '{"capability":"set_item"}'],
      ['clear my cart', '{"capability":"clear_basket"}'],
      ['same as last time', '{"capability":"reorder"}'],
      ['delete my old address', '{"capability":"delete_address"}'],
      ['place the order', '{"capability":"checkout"}'],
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
  `, '--run', v8);

  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /02-item_info-milk-ka-price-kya-hai.*PASS/);
  assert.match(result.stdout, /11-track_order-where-is-my-order.*INVALID JSON/);
  assert.match(result.stdout, /20-chat-thanks-bro.*WRONG ROUTE.*chat.*add_items/);
  assert.match(result.stdout, /23-add_items-mujhe-1-dozen-eggs-chahiye.*INVALID RESPONSE/);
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
  `, '--run', v8, v9);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /02-item_info-milk-ka-price-kya-hai EXECUTION ERROR.*19 calls remaining/);
  assert.doesNotMatch(result.stderr, /AssertionError/);
});

test('a resumed plan starts after the consumed calls and keeps the remaining budget', () => {
  const result = runSmoke(`
    import assert from 'node:assert/strict';
    let calls = 0;
    globalThis.fetch = async (_url, request) => {
      calls += 1;
      const prompt = JSON.parse(request.body).messages.at(-1).content;
      assert.match(prompt, /place the order/);
      return Response.json({ choices: [{ message: { content: '{"capability":"checkout"}' } }] });
    };
    process.on('exit', () => assert.equal(calls, 1));
  `, '--run', '--skip-calls', '19', v8, v9);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1 execution calls, 0 judge calls/);
  assert.doesNotMatch(result.stdout, /v08-/);
  assert.match(result.stdout, /39-checkout-place-the-order.*PASS/);
});
