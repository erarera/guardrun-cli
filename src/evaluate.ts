import type { Rule, Severity } from './rules.ts';

export type Sample = {
  id: string;
  output: string;
};

export type Finding = {
  sampleId: string;
  rule: string;
  severity: Severity;
  message: string;
  detail: string;
};

export type Report = {
  samples: number;
  rules: number;
  findings: Finding[];
  bySeverity: Record<Severity, number>;
};

export class SampleParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SampleParseError';
  }
}

export function parseSamples(text: string): Sample[] {
  const samples: Sample[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line.length === 0) {
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new SampleParseError(`line ${i + 1}: invalid JSON`);
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new SampleParseError(`line ${i + 1}: expected a JSON object`);
    }
    const record = parsed as Record<string, unknown>;
    if (typeof record.id !== 'string' || record.id.length === 0) {
      throw new SampleParseError(`line ${i + 1}: id must be a non-empty string`);
    }
    if (typeof record.output !== 'string') {
      throw new SampleParseError(`line ${i + 1}: output must be a string`);
    }
    samples.push({ id: record.id, output: record.output });
  }
  return samples;
}

export function checkRule(rule: Rule, sample: Sample): Finding | null {
  if (rule.type === 'regex') {
    const match = new RegExp(rule.pattern ?? '').exec(sample.output);
    if (match === null) {
      return null;
    }
    return {
      sampleId: sample.id,
      rule: rule.name,
      severity: rule.severity,
      message: rule.message,
      detail: `matched '${match[0].slice(0, 40)}'`,
    };
  }
  const length = sample.output.length;
  if (rule.min !== null && length < rule.min) {
    return {
      sampleId: sample.id,
      rule: rule.name,
      severity: rule.severity,
      message: rule.message,
      detail: `length ${length} is below minimum ${rule.min}`,
    };
  }
  if (rule.max !== null && length > rule.max) {
    return {
      sampleId: sample.id,
      rule: rule.name,
      severity: rule.severity,
      message: rule.message,
      detail: `length ${length} is above maximum ${rule.max}`,
    };
  }
  return null;
}

export function evaluate(rules: Rule[], samples: Sample[]): Report {
  const findings: Finding[] = [];
  const bySeverity: Record<Severity, number> = { low: 0, medium: 0, high: 0 };
  for (const sample of samples) {
    for (const rule of rules) {
      const finding = checkRule(rule, sample);
      if (finding !== null) {
        findings.push(finding);
        bySeverity[finding.severity] += 1;
      }
    }
  }
  findings.sort((a, b) => a.sampleId.localeCompare(b.sampleId) || a.rule.localeCompare(b.rule));
  return { samples: samples.length, rules: rules.length, findings, bySeverity };
}
