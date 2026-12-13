import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRules, RuleParseError } from '../src/rules.ts';

const SAMPLE = [
  '# guardrails for model output',
  '[no-access-keys]',
  'type = regex',
  'pattern = AKIA[0-9A-Z]{16}',
  'severity = high',
  'message = output mentions an access key',
  '',
  '[short-answer]',
  'type = length',
  'min = 3',
  'max = 120',
].join('\n');

test('parses regex and length rules', () => {
  const rules = parseRules(SAMPLE);
  assert.equal(rules.length, 2);
  assert.deepEqual(rules[0], {
    name: 'no-access-keys',
    type: 'regex',
    pattern: 'AKIA[0-9A-Z]{16}',
    min: null,
    max: null,
    severity: 'high',
    message: 'output mentions an access key',
  });
  assert.equal(rules[1].type, 'length');
  assert.equal(rules[1].min, 3);
  assert.equal(rules[1].max, 120);
  assert.equal(rules[1].severity, 'medium');
});

test('skips comments and blank lines, fills default message', () => {
  const rules = parseRules('; note\n\n[x]\ntype = regex\npattern = secret\n');
  assert.equal(rules.length, 1);
  assert.equal(rules[0].message, "guardrail 'x' triggered");
});

test('rejects unknown rule types', () => {
  assert.throws(() => parseRules('[x]\ntype = fuzzy\n'), RuleParseError);
});

test('rejects length rules without bounds', () => {
  assert.throws(() => parseRules('[x]\ntype = length\n'), /min or max/);
});

test('rejects inverted bounds', () => {
  assert.throws(() => parseRules('[x]\ntype = length\nmin = 10\nmax = 2\n'), /min cannot exceed max/);
});

test('rejects fields outside a block', () => {
  assert.throws(() => parseRules('pattern = abc\n'), /outside of a rule block/);
});
