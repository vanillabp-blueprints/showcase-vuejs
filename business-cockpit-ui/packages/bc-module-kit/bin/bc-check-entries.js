#!/usr/bin/env node
// bc-check-entries: run it after the build of a workflow module to verify the entries listed in
// its bc-manifest.json. `bc-check-entries --help` prints the options.

import { parseArgs } from 'node:util';
import { checkEntries, DEFAULT_LIMIT_BYTES } from '../src/check.js';

const helpText = `Usage: bc-check-entries <path to bc-manifest.json> [options]

Reports an error for every entry whose file is missing. A data entry is also
reported when it, counted with all files it imports, exceeds the size limit,
imports something by a bare name or contains framework code. Data entries are
the four known to the kit (UserTaskList, WorkflowList, UserTaskForm,
WorkflowPage) plus any named with --data-entry.

Options:
  --limit <size>        size limit of a data entry, e.g. 32kb (default ${DEFAULT_LIMIT_BYTES / 1024}kb)
  --data-entry <name>   treat one more entry as data entry, e.g. Header; repeatable
  --metafile <path>     metafile of esbuild, lets the check recognise framework packages by input
  --help                print this text
`;

const fail = (text, code) => {
  process.stderr.write(text);
  process.exit(code);
};

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      limit: { type: 'string' },
      'data-entry': { type: 'string', multiple: true },
      metafile: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
} catch (error) {
  fail(`${error.message}\n\n${helpText}`, 2);
}

if (args.values.help) {
  process.stdout.write(helpText);
  process.exit(0);
}
if (args.positionals.length !== 1) fail(helpText, 2);

let outcome;
try {
  outcome = checkEntries(args.positionals[0], {
    limit: args.values.limit,
    dataEntries: args.values['data-entry'],
    metafile: args.values.metafile,
  });
} catch (error) {
  fail(`bc-check-entries: ${error.message}\n`, 2);
}

outcome.dataEntries.forEach(({ entry, files, bytes }) => process.stdout.write(`${entry}: ${bytes} bytes in ${files.length} file(s)\n`));

if (outcome.problems.length) {
  const lines = outcome.problems.map((problem) => `- ${problem}\n`).join('');
  fail(`bc-check-entries found ${outcome.problems.length} problem(s):\n${lines}`, 1);
}
process.stdout.write('bc-check-entries: every entry is fine\n');
