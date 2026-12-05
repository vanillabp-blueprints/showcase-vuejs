import { createSimulator } from './simulator.ts';

const simulatorPort = Number(process.env.SIMULATOR_PORT ?? 8081);

const listeningPort = await createSimulator().listen(simulatorPort);
console.log('The simulator of the cockpit backend listens on http://127.0.0.1:' + listeningPort);
