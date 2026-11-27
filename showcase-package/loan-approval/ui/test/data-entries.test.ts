import { describe, expect, it } from 'vitest';
import { header } from '../src/data/header';
import { workflowListColumns } from '../src/data/workflow-list';
import { START_FORM_ELEMENTS } from '../src/loan-approval';

const userOf = (...groups: string[]) => ({ id: 'someone', groups: groups.map((id) => ({ id })) });

describe('the data entry Header', () => {
  it('names the button for an advisor', () => {
    expect(header(userOf('ADVISORS'))).toEqual([{ entry: 'StartForm', element: START_FORM_ELEMENTS.button }]);
  });

  it.each([['TEAM_LEADS'], ['BACK_OFFICE', 'RISK_TEAM'], []])('names nothing for the groups %s', (...groups) => {
    expect(header(userOf(...groups))).toBeUndefined();
  });

  it('names nothing when nobody is logged in', () => {
    expect(header(undefined)).toBeUndefined();
    expect(header({ groups: [{ id: 'ADVISORS' }] })).toBeUndefined();
  });
});

describe('the data entry WorkflowList', () => {
  it('adds customer, amount, status and advisor to the case list of a loan request', () => {
    const columns = workflowListColumns({ bpmnProcessId: 'loan_approval' });

    expect(columns?.map((column) => column.path)).toEqual(['details.customer', 'details.amount', 'details.status', 'details.advisor']);
    expect(columns?.filter((column) => column.type === 'i18n').map((column) => column.path)).toEqual(['details.amount', 'details.status']);
  });

  it('adds nothing to the cases of other processes', () => {
    expect(workflowListColumns({ bpmnProcessId: 'credit_check' })).toBeUndefined();
  });
});
