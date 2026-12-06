export type TestResultStatus = 'pass' | 'fail' | 'ai-error';

export function toTestResultStatus(result: {
  passed: boolean;
  persisted: boolean;
}): TestResultStatus {
  if (result.passed) return 'pass';
  return result.persisted ? 'fail' : 'ai-error';
}
