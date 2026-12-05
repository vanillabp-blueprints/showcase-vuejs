import { createElementNames } from '@acme/bc-module-kit';
import { BUILD_ID } from './build-id.js';

export const MODULE_ID = 'vue-module';
export const PROCESS = 'LoanApproval';
export const TASK = 'approveLoan';
export const REVIEW_TASK = 'review';
export const names = createElementNames(MODULE_ID, BUILD_ID);
