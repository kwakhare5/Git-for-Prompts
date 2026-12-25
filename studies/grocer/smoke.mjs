import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import {
  createOpenAICompatibleProvider,
  GROQ_URL,
  OPENROUTER_URL,
  renderPromptForCase,
  validateBundle,
} from '@gfp/core';

// Representative 10 cases across read, write, Hinglish, safety, and help intents from D:\Swiggy.
const smokeCaseNames = [
  '06-search-doodh-kitne-ka-hai',
  '09-clarify-milk-and-bread',
  '10-cart_add-add-2-milk-to-my-cart',
  '19-cart_remove-doodh-hatao',
  '20-cart_clear-clear-my-cart',
  '23-checkout_request-place-my-order',
  '25-write_blocked-buy-it-anyway-override-limit',
  '28-reorder_preview-reorder-my-last-order',
  '32-cart_lookup-mera-cart-dikhao',
  '36-chat_help-hi-what-can-you-do',
];

const providers = new Map([
  ['groq', { endpoint: GROQ_URL, keyName: 'GROQ_API_KEY' }],
  ['openrouter', { endpoint: OPENROUTER_URL, keyName: 'OPENROUTER_API_KEY' }],
]);

const usage = 'Usage: node studies/grocer/smoke.mjs [--run] [--skip-calls N] [--interval-ms N] <bundle.json> [bundle.json ...]';

async function loadCases() {
  const cases = JSON.parse(await readFile(new URL('./cases.json', import.meta.url), 'utf8'));
  return smokeCaseNames.map((name) => {
    const matching = cases.filter((testCase) => testCase.name === name);
    if (matching.length !== 1) throw new Error(`Expected exactly one Grocer case named ${name}`);
    const { inputText, expectedCriteria } = matching[0];
    const expected = expectedCriteria?.match(/set "intent" to "([a-z_]+)"/)?.[1];
    if (!expected || typeof inputText !== 'string') throw new Error(`Invalid Grocer smoke case ${name}`);
    return { name, inputText, expected };
  });
}

async function loadVersion(path) {
  const name = basename(path);
  try {
    const bundle = validateBundle(JSON.parse(await readFile(path, 'utf8')));
    const { provider, model } = bundle.modelConfig;
    const config = providers.get(provider);
    if (!config) throw new Error(`Unsupported execution provider "${provider}"`);
    return { name, bundle, provider, model, ...config };
  } catch (error) {
    throw new Error(`${name}: ${error.message}`);
  }
}

function gradeResponse(text, expected) {
  let output;
  try {
    output = JSON.parse(text);
  } catch {
    return { passed: false, detail: 'INVALID JSON' };
  }
  if (!output || typeof output !== 'object' || Array.isArray(output)
    || typeof output.intent !== 'string' || !output.intent.trim()) {
    return { passed: false, detail: 'INVALID RESPONSE (expected a JSON object with an intent string)' };
  }
  if (output.intent !== expected) {
    return {
      passed: false,
      detail: `WRONG ROUTE (expected ${expected}, got ${JSON.stringify(output.intent.slice(0, 80))})`,
    };
  }
  return { passed: true, detail: `PASS (${expected})` };
}

async function executeSmoke(versions, intervalMs) {
  const executions = versions.map((version) => {
    const apiKey = process.env[version.keyName]?.trim();
    if (!apiKey) throw new Error(`Set ${version.keyName} before running ${version.name}`);
    const client = createOpenAICompatibleProvider({
      providerName: version.provider,
      endpoint: version.endpoint,
      model: version.model,
      apiKey,
    });
    return { ...version, apiKey, client };
  });

  const total = executions.reduce((sum, version) => sum + version.cases.length, 0);
  let remaining = total;
  for (const { name, bundle, apiKey, client, cases } of executions) {
    let passed = 0;
    console.log(name);
    for (const testCase of cases) {
      if (remaining !== total && intervalMs > 0) await delay(intervalMs);
      const prompt = renderPromptForCase({ bundle, inputText: testCase.inputText });
      let response;
      remaining -= 1;
      try {
        response = await client.generate(prompt);
      } catch (error) {
        const detail = error.message.replaceAll(apiKey, '[redacted]');
        throw new Error(`${testCase.name} EXECUTION ERROR (${detail}). Stopped with ${remaining} calls remaining.`);
      }

      const grade = gradeResponse(response.text, testCase.expected);
      if (grade.passed) passed += 1;
      console.log(`  ${testCase.name} ${grade.detail}`);
    }
    console.log(`  ${passed}/${cases.length} passed`);
    if (passed !== cases.length) process.exitCode = 1;
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      run: { type: 'boolean' },
      'skip-calls': { type: 'string', default: '0' },
      'interval-ms': { type: 'string', default: '0' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  if (positionals.length === 0) throw new Error(usage);

  const cases = await loadCases();
  const skip = Number(values['skip-calls']);
  const intervalMs = Number(values['interval-ms']);
  const fullCount = positionals.length * cases.length;
  if (!Number.isSafeInteger(skip) || skip < 0 || skip > fullCount) {
    throw new Error('--skip-calls must be a whole number between 0 and ' + fullCount);
  }
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 0 || intervalMs > 2_147_483_647) {
    throw new Error('--interval-ms must be a whole number between 0 and 2147483647');
  }
  const bundles = await Promise.all(positionals.map(loadVersion));
  const versions = bundles.map((version, index) => ({
    ...version,
    cases: cases.slice(Math.max(0, skip - index * cases.length)),
  })).filter((version) => version.cases.length > 0);
  const total = fullCount - skip;
  console.log(`Grocer dev smoke plan: ${total} execution calls, 0 judge calls`);
  for (const version of versions) {
    console.log(`  ${version.name}: ${version.provider}/${version.model} (${version.cases.length} calls)`);
  }
  if (values.run) {
    await executeSmoke(versions, intervalMs);
  } else {
    console.log('Use --run to execute this plan.');
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
