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

// Verified against the saved grocer-router dev split in the study's SQLite database.
const smokeCaseNames = [
  '02-item_info-milk-ka-price-kya-hai',
  '11-track_order-where-is-my-order',
  '20-chat-thanks-bro',
  '23-add_items-mujhe-1-dozen-eggs-chahiye',
  '27-remove_item-remove-the-milk',
  '29-set_item-make-milk-3',
  '30-clear_basket-clear-my-cart',
  '32-reorder-same-as-last-time',
  '37-delete_address-delete-my-old-address',
  '39-checkout-place-the-order',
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
    const expected = expectedCriteria?.match(/^The JSON output must set "capability" to "([a-z_]+)"/)?.[1];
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
    || typeof output.capability !== 'string' || !output.capability.trim()) {
    return { passed: false, detail: 'INVALID RESPONSE (expected a JSON object with a capability string)' };
  }
  if (output.capability !== expected) {
    return {
      passed: false,
      detail: `WRONG ROUTE (expected ${expected}, got ${JSON.stringify(output.capability.slice(0, 80))})`,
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
