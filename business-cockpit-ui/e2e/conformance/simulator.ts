// The simulator of the conformance test: it serves the three conformance modules of the VanillaBP kit, built by build.mjs,
// in place of the three test modules, and keeps what the test sets up through its BPMS API.
import { join } from 'node:path';
import { createSimulator } from '../simulator/src/simulator.ts';

const simulator = createSimulator(undefined, { modulesFolder: join(import.meta.dirname, 'dist', 'wm') });

console.log('The simulator of the conformance test listens on http://127.0.0.1:' + (await simulator.listen(8085)));
