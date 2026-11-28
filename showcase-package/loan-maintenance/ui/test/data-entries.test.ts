import { describe, expect, it } from 'vitest';
import { header } from '../src/data/header';
import { START_REVIEW_ELEMENTS } from '../src/loan-maintenance';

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
