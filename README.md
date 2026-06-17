# guardrun-cli

Guardrail rule runner. Reads regex and length rules from an INI file, applies them to every line of a JSONL sample file, and reports findings with a severity level.

```sh
node --experimental-strip-types src/cli.ts samples.jsonl --rules rules.ini --min-severity medium
```

Rules are evaluated in file order. Exit code 0 means clean, 1 means findings at or above the threshold, 2 means a usage or parse error. Tests: `node --test --experimental-strip-types tests/`.
