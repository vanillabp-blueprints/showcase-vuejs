import { describe, expect, it } from 'vitest';
import { header } from '../src/data/header';
import { userTaskForm } from '../src/data/user-task-form';
import { userTaskListColumns } from '../src/data/user-task-list';
import { ASSESS_LOAN_AT_RISK_ELEMENT, START_REVIEW_ELEMENTS } from '../src/loan-maintenance';

const userOf = (...groups: string[]) => ({ id: 'someone', groups: groups.map((id) => ({ id })) });

describe('the data entry Header', () => {
  it('AC-43 names the button "Start portfolio review" for a risk manager', () => {
    expect(header(userOf('RISK_MANAGERS'))).toEqual([{ entry: 'StartReview', element: START_REVIEW_ELEMENTS.button }]);
  });

  it('AC-43 names the button also for a user who is a risk manager among others', () => {
    expect(header(userOf('RISK_TEAM', 'RISK_MANAGERS'))).toHaveLength(1);
  });

  it.each([['RISK_TEAM'], ['ADVISORS'], ['TEAM_LEADS', 'APPROVERS'], []])('names nothing for the groups %s', (...groups) => {
    expect(header(userOf(...groups))).toBeUndefined();
  });

  it('names nothing when nobody is logged in', () => {
    expect(header(undefined)).toBeUndefined();
    expect(header({ groups: [{ id: 'RISK_MANAGERS' }] })).toBeUndefined();
  });
});

describe('the names of the web components', () => {
  it('carry the module id and are different for the button and the dialog', () => {
    expect(START_REVIEW_ELEMENTS.button).toMatch(/^loan-maintenance-/);
    expect(START_REVIEW_ELEMENTS.form).toMatch(/^loan-maintenance-/);
    expect(START_REVIEW_ELEMENTS.button).not.toBe(START_REVIEW_ELEMENTS.form);
  });
});

const taskOf = (bpmnProcessId: string, taskDefinition: string) =>
  ({ id: 'task-1', businessId: 'PR-2026-000007', bpmnProcessId, taskDefinition }) as Parameters<typeof userTaskForm>[0];

describe('the data entry UserTaskForm', () => {
  it('names the form of "Assess loan at risk"', () => {
    expect(userTaskForm(taskOf('portfolio_review', 'assessLoanAtRisk'))).toEqual({
      entry: 'AssessLoanAtRiskForm',
      element: ASSESS_LOAN_AT_RISK_ELEMENT,
    });
  });

  it.each([['portfolio_review', 'somethingElse'], ['portfolio_review', 'toString'], ['loan_approval', 'assessLoanAtRisk']])(
    'names nothing for the process %s and the task %s',
    (process, task) => {
      expect(userTaskForm(taskOf(process, task))).toBeUndefined();
    },
  );
});

describe('the data entry UserTaskList', () => {
  it('11.2 names customer, loan account number, old score and new score of a task of the portfolio review', () => {
    const columns = userTaskListColumns(taskOf('portfolio_review', 'assessLoanAtRisk'));
    expect(columns?.map((column) => column.path)).toEqual(['details.customer', 'details.loanAccountNumber', 'details.oldScore', 'details.newScore']);
  });

  it('names nothing for a task of another process', () => {
    expect(userTaskListColumns(taskOf('loan_approval', 'assessRisk'))).toBeUndefined();
  });
});
