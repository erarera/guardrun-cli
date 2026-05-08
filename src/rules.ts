import { readFileSync } from 'node:fs';

export type RuleType = 'regex' | 'length';
export type Severity = 'low' | 'medium' | 'high';

export type Rule = {
  name: string;
  type: RuleType;
  pattern: string | null;
  min: number | null;
  max: number | null;
  severity: Severity;
  message: string;
};

export class RuleParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleParseError';
  }
}

const TYPES: readonly RuleType[] = ['regex', 'length'];
const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high'];

function toInt(raw: string, field: string, ruleName: string): number {
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value)) {
    throw new RuleParseError(`rule '${ruleName}': ${field} must be an integer`);
  }
  return value;
}

export function parseRules(text: string): Rule[] {
  const rules: Rule[] = [];
  let name: string | null = null;
  let fields = new Map<string, string>();

  const flush = (): void => {
    if (name === null) {
      return;
    }
    const ruleName = name;
    const type = fields.get('type');
    if (type === undefined || !TYPES.includes(type as RuleType)) {
      throw new RuleParseError(`rule '${ruleName}': type must be one of ${TYPES.join(', ')}`);
    }
    const severity = (fields.get('severity') ?? 'medium') as Severity;
    if (!SEVERITIES.includes(severity)) {
      throw new RuleParseError(`rule '${ruleName}': severity must be one of ${SEVERITIES.join(', ')}`);
    }
    const message = fields.get('message') ?? `guardrail '${ruleName}' triggered`;
    if (type === 'regex') {
      const pattern = fields.get('pattern');
      if (pattern === undefined || pattern.length === 0) {
        throw new RuleParseError(`rule '${ruleName}': regex rules need a pattern`);
      }
      try {
        new RegExp(pattern);
      } catch {
        throw new RuleParseError(`rule '${ruleName}': pattern is not a valid regex`);
      }
      rules.push({ name: ruleName, type: 'regex', pattern, min: null, max: null, severity, message });
      return;
    }
    const minRaw = fields.get('min');
    const maxRaw = fields.get('max');
    const min = minRaw === undefined ? null : toInt(minRaw, 'min', ruleName);
    const max = maxRaw === undefined ? null : toInt(maxRaw, 'max', ruleName);
    if (min === null && max === null) {
      throw new RuleParseError(`rule '${ruleName}': length rules need min or max`);
    }
    if (min !== null && max !== null && min > max) {
      throw new RuleParseError(`rule '${ruleName}': min cannot exceed max`);
    }
    rules.push({ name: ruleName, type: 'length', pattern: null, min, max, severity, message });
  };

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line.length === 0 || line.startsWith('#') || line.startsWith(';')) {
      continue;
    }
    if (line.startsWith('[') && line.endsWith(']')) {
      flush();
      name = line.slice(1, -1).trim();
      fields = new Map<string, string>();
      if (name.length === 0) {
        throw new RuleParseError(`line ${i + 1}: empty rule name`);
      }
      continue;
    }
    const eq = line.indexOf('=');
    if (eq <= 0) {
      throw new RuleParseError(`line ${i + 1}: expected key = value`);
    }
    if (name === null) {
      throw new RuleParseError(`line ${i + 1}: field outside of a rule block`);
    }
    fields.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  flush();
  return rules;
}

export function loadRules(path: string): Rule[] {
  return parseRules(readFileSync(path, 'utf8'));
}
