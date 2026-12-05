import { createElementNames } from '@acme/bc-module-kit';
import { BUILD_ID } from './build-id.js';

export const MODULE_ID = 'react-module';
export const PROCESS = 'TaxiRide';
export const TASK = 'assessRisk';
export const names = createElementNames(MODULE_ID, BUILD_ID);
