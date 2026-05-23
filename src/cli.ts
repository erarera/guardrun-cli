import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadRules } from './rules.ts';
import type { Severity } from './rules.ts';
import { evaluate, parseSamples } from './evaluate.ts';
import type { Finding, Report } from './evaluate.ts';

export type Options = {
  samplesPath: string;
  rulesPath: string;
  minSeverity: Severity;
  json: boolean;
};

const ORDER: Record<Severity, number> = { low: 0, medium: 1, high: 2 };

export function usage(): string {
  return [
    'usage: guardrun <samples.jsonl> [--rules rules.ini] [--min-severity low|medium|high] [--json]',
    '',
    '  --rules         rule file to load (default rules.ini)',
    '  --min-severity  lowest severity that is reported (default low)',
    '  --json          print the report as JSON',
    '',
    'exit codes: 0 clean, 1 findings at or above the threshold, 2 usage or parse error',
    '',
  ].join('\n');
}

export function parseArgs(argv: string[]): Options {
  let samplesPath = '';
  let rulesPath = 'rules.ini';
  let minSeverity: Severity = 'low';
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--rules') {
      const value = argv[i + 1];
      if (value === undefined) {
        throw new Error('--rules needs a path');
      }
      rulesPath = value;
      i += 1;
      continue;
    }
    if (arg === '--min-severity') {
      const value = argv[i + 1];
      if (value !== 'low' && value !== 'medium' && value !== 'high') {
        throw new Error('--min-severity must be low, medium or high');
      }
      minSeverity = value;
      i += 1;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new Error(`unknown flag ${arg}`);
    }
    if (samplesPath.length > 0) {
      throw new Error('only one samples file is supported');
    }
    samplesPath = arg;
  }
  if (samplesPath.length === 0) {
    throw new Error('missing samples file');
  }
  return { samplesPath, rulesPath, minSeverity, json };
}

function render(findings: Finding[], report: Report, minSeverity: Severity): string {
  const lines = findings.map(
    (finding) => `${finding.sampleId} [${finding.severity}] ${finding.rule}: ${finding.message} (${finding.detail})`,
  );
  lines.push('');
  lines.push(`samples=${report.samples} rules=${report.rules} findings=${findings.length} min=${minSeverity}`);
  lines.push(`low=${report.bySeverity.low} medium=${report.bySeverity.medium} high=${report.bySeverity.high}`);
  return `${lines.join('\n')}\n`;
}

export function run(options: Options): number {
  const rules = loadRules(options.rulesPath);
  const samples = parseSamples(readFileSync(options.samplesPath, 'utf8'));
  const report = evaluate(rules, samples);
  const shown = report.findings.filter((finding) => ORDER[finding.severity] >= ORDER[options.minSeverity]);
  if (options.json) {
    process.stdout.write(`${JSON.stringify({ ...report, findings: shown }, null, 2)}\n`);
  } else {
    process.stdout.write(render(shown, report, options.minSeverity));
  }
  return shown.length > 0 ? 1 : 0;
}

function main(argv: string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n\n${usage()}`);
    return 2;
  }
  try {
    return run(options);
  } catch (error) {
    process.stderr.write(`guardrun: ${(error as Error).message}\n`);
    return 2;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
