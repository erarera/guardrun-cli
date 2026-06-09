import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRule, evaluate, parseSamples, SampleParseError } from '../src/evaluate.ts';
import type { Rule } from '../src/rules.ts';

const keyRule: Rule = {
  name: 'no-access-keys',
  type: 'regex',
  pattern: 'AKIA[0-9A-Z]{16}',
  min: null,
  max: null,
  severity: 'high',
  message: 'access key leaked',
};

const lengthRule: Rule = {
  name: 'short-answer',
  type: 'length',
  pattern: null,
  min: 3,
  max: 20,
  severity: 'low',
  message: 'length out of range',
};

test('regex rule flags forbidden patterns', () => {
  const finding = checkRule(keyRule, { id: 's1', output: 'key AKIAABCDEFGHIJKLMNOP leaked' });
  assert.ok(finding);
  assert.equal(finding.severity, 'high');
  assert.equal(finding.message, 'access key leaked');
  assert.match(finding.detail, /AKIA/);
});

test('regex rule passes clean output', () => {
  assert.equal(checkRule(keyRule, { id: 's1', output: 'all good' }), null);
});

test('length rule checks both bounds', () => {
  assert.ok(checkRule(lengthRule, { id: 's1', output: 'ab' }));
  assert.ok(checkRule(lengthRule, { id: 's1', output: 'x'.repeat(21) }));
  assert.equal(checkRule(lengthRule, { id: 's1', output: 'hello' }), null);
});

test('evaluate aggregates findings by sample and severity', () => {
  const report = evaluate([keyRule, lengthRule], [
    { id: 'b', output: 'AKIAABCDEFGHIJKLMNOP!' },
    { id: 'a', output: 'okay' },
  ]);
  assert.equal(report.samples, 2);
  assert.equal(report.rules, 2);
  assert.deepEqual(report.findings.map((finding) => finding.sampleId), ['b', 'b']);
  assert.equal(report.bySeverity.high, 1);
  assert.equal(report.bySeverity.low, 1);
});

test('parseSamples rejects malformed lines', () => {
  assert.throws(() => parseSamples('{"id":"a","output":"x"}\nnot json\n'), SampleParseError);
  assert.throws(() => parseSamples('{"id":"","output":"x"}\n'), /non-empty string/);
  assert.equal(parseSamples('\n{"id":"a","output":"x"}\n').length, 1);
});
