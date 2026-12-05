import type { Page, Route } from '@playwright/test';
import { answerTheCockpit, task } from './cockpitAnswers';

export const rowHeight = 48;
export const pageSize = 20;
export const modules = ['orders', 'billing', 'shipping'];

export type Listed = { pageNumber: number; pageSize: number; mode: string; initialTimestamp: string | null; serverTimestamp: string };

const taskAt = (index: number) => task(`t${index}`, { workflowModuleId: modules[index % modules.length] });

// The cockpit answers the pages of a list of `total` tasks; what the list asks for is recorded.
export const answerPagesOf = async (page: Page, total: number, delayOfAnswer = 0) => {
  await answerTheCockpit(page, []);
  const listed: Listed[] = [];
  let looks = 0;
  const answerRows = (rowsKey: 'userTasks' | 'workflows') => async (route: Route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const asked = route.request().postDataJSON() as { pageNumber: number; pageSize: number; mode: string };
    const { searchParams } = new URL(route.request().url());
    const initialTimestamp = searchParams.get('initialTimestamp');
    const serverTimestamp = initialTimestamp ?? `2026-01-01T00:00:0${looks++}Z`;
    listed.push({ ...asked, initialTimestamp, serverTimestamp });
    const first = asked.pageNumber * asked.pageSize;
    const rows = Array.from({ length: Math.max(0, Math.min(asked.pageSize, total - first)) }, (_, index) => taskAt(first + index));
    await new Promise((later) => setTimeout(later, delayOfAnswer));
    return route.fulfill({ json: { serverTimestamp, page: { number: asked.pageNumber, size: asked.pageSize, totalElements: total, totalPages: Math.ceil(total / asked.pageSize) }, [rowsKey]: rows } });
  };
  await page.route(/\/gui\/api\/v1\/(current-user\/)?usertask(\?.*)?$/, answerRows('userTasks'));
  // The cases of the case list come from the same rows.
  await page.route(/\/gui\/api\/v1\/workflow(\?.*)?$/, answerRows('workflows'));
  return listed;
};

export const scrollToRow = (page: Page, index: number) =>
  page.locator('.v-table__wrapper').evaluate((wrapper, top) => { wrapper.scrollTop = top; }, index * rowHeight);

export const pagesAsked = (listed: Listed[]) => [...new Set(listed.map((one) => one.pageNumber))].sort((a, b) => a - b);

