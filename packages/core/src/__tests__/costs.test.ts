import { expect, it } from 'vitest';
import { formatCostDuration, summarizeAttemptCosts } from '../eval';

it('marks a known input subtotal as partial when the judge omits input usage', () => {
  const costs = summarizeAttemptCosts([{
    execTokensIn: 10,
    execTokensOut: null,
    judgeTokensIn: null,
    judgeTokensOut: null,
    execDurationMs: 10,
    judgeDurationMs: 10,
  }]);

  expect(formatCostDuration(costs)).toContain('10 (partial) in / unknown out');
});

it('does not count an uncalled judge as missing usage', () => {
  const costs = summarizeAttemptCosts([{
    execTokensIn: 10,
    execTokensOut: 2,
    judgeTokensIn: null,
    judgeTokensOut: null,
    execDurationMs: 10,
    judgeDurationMs: null,
  }]);

  expect(formatCostDuration(costs)).toContain('10 in / 2 out');
});
