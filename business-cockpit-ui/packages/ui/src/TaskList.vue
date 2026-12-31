<script setup lang="ts">
import { mdiArrowDown, mdiArrowUp, mdiAccount, mdiAccountMultiple, mdiDelete } from '@mdi/js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ColumnFilter from './ColumnFilter.vue';
import FollowUpForm from './FollowUpForm.vue';
import { dateCellOf } from './dateCell';
import { signedInUser } from './currentUser';
import type { Person, SearchQuery, UserTask } from './generated/official-gui-api';
import { defaultPrimaryFilterOf, isCaseScreen, isPrimaryFilterOf, primaryFilterSettingKeyOf, type ListScreen, type PrimaryFilter } from './primaryFilters';
import { settings } from './settings';
import StatusLine from './StatusLine.vue';
import { claim, claimOne, markAsRead, propose, readTask, removeCandidate, setFollowUp, startOfDay, writeNote, writeNoteOfOne } from './taskActions';
import TaskToolbar from './TaskToolbar.vue';
import { hasSearches, noSearches, searchQueriesOf, withColumnFilter, type Searches } from './taskSearch';
import { fixedColumnsOf, sortPathOf, sortPathsOf, textOf, type TaskColumn } from './taskColumns';
import { sortAfterClick, type Sort } from './taskSort';
import { isCapped, listedRowsOf, noticeOfCappedList } from './listCap';
import { cutPageAtLimit } from './listLimit';
import { maxListEntries } from './maxListEntries';
import { createPageLoader } from './pageLoader';
import { fetchRowsPage, fetchRowsPageShifted, pageSize, type TaskScreen } from './taskListFetch';
import { isUnread, stateOf } from './taskRowLook';
import { chunksOf, countOfMarked, fitToPages, mergeLiveWindow, type ReportedChange, type RowMark } from './liveRows';
import { UI_URI_TYPE_EXTERNAL, USER_TASK_LIST, WORKFLOW_LIST } from '@acme/bc-module-host';
import { prepareRow, rowLoadsEsModules } from './rowParts';
import { addressOfTask } from './taskAddress';
import { headingOf, valueAt, type ModuleColumn } from './moduleColumns';
import { createModuleColumns } from './moduleColumnsOfList';
import { createShownColumns } from './shownColumns';
import { createSteadyWidths } from './steadyWidths';
import PartNote from './PartNote.vue';
import { canBeTriedAgain, needsReload, noteOfFailure } from './partFailure';
import { createColumnWidths, widthStyleOf } from './columnWidths';
import { fractionWidthOf, valueCellOf } from './valueCell';
import { openTaskInTab } from './taskTab';
import { drawnRowsOf, pageOfRow, rowHeight, visibleRowsOf, windowOf } from './taskWindow';
import { withoutFirstReload } from './reloadOfStream';
import { whenServerReportsChange, whenTasksChange } from './taskChangeListeners';
import { openStreamNumber } from './updates';
import { whenServerReportsCaseChange } from './openCaseChanges';
import { initialsOf, shortFormOf } from './userNames';
import { addressOf } from './addresses';
import { language, texts } from './wording';

const props = defineProps<{ screen: ListScreen }>();

// What the list does with a task it does not do with a case; the case list has no claim, no follow-up and no read marker.
const isCaseList = computed(() => isCaseScreen(props.screen));
const taskScreen = computed(() => props.screen as TaskScreen);

// The list holds the pages of its window only, by page number, and the total the server counts.
const pages = ref<Record<number, UserTask[]>>({});
const total = ref(0);
// The marks of rows a live change touched, by task id; they stay until the user starts a new look.
const marks = ref<Record<string, RowMark>>({});
// The rows the list holds are never more than the limit, however many the server counts.
const listedRows = computed(() => listedRowsOf(total.value));
const firstLoadRunning = ref(true);
// A list which opens stays hidden until its columns are known, so no column moves under the eyes of the user.
const isHidden = ref(true);
const tasks = computed<UserTask[]>(() => Object.values(pages.value).flat());
const loadFailed = ref(false);
const primaryFilter = ref<PrimaryFilter>(defaultPrimaryFilterOf(props.screen));
const columns = computed<TaskColumn[]>(() => fixedColumnsOf(props.screen, primaryFilter.value));

// The primary filter chosen last, in every browser; the default one until somebody chose.
const chosenLastOn = async (screen: ListScreen): Promise<PrimaryFilter> => {
  const chosen = await settings.get(primaryFilterSettingKeyOf(screen)).catch(() => undefined);
  return isPrimaryFilterOf(screen, chosen) ? chosen : defaultPrimaryFilterOf(screen);
};

// The searches of the user; a new search or filter loads the list again.
const searches = ref<Searches>(noSearches());
const searchQueries = computed(() => searchQueriesOf(searches.value));
const filterQueries = computed(() => searchQueriesOf({ ...searches.value, fullText: '' }));
const searchFor = (fullText: string) => { searches.value = { ...searches.value, fullText }; };
const filterBy = (column: TaskColumn, term: string) => { searches.value = withColumnFilter(searches.value, sortPathOf(column, language.value), term); };
const termOf = (column: TaskColumn): string => searches.value.columnFilters[sortPathOf(column, language.value)] ?? '';
const resetSearches = () => { searches.value = noSearches(); };

// The sort of the user; a new sort loads the list again, which starts a new look at the list.
const sort = ref<Sort>(undefined);
const sortBy = (column: TaskColumn) => { sort.value = sortAfterClick(sort.value, sortPathsOf(column, language.value)); };
const sortMarkOf = (column: TaskColumn): 'ascending' | 'descending' | 'none' => {
  if (sort.value?.path !== sortPathsOf(column, language.value)) return 'none';
  return sort.value.ascending ? 'ascending' : 'descending';
};

const sortIconOf = (mark: 'ascending' | 'descending' | 'none'): string | undefined =>
  ({ ascending: mdiArrowUp, descending: mdiArrowDown, none: undefined })[mark];

const notice = ref<string>();
const noticeShown = computed({ get: () => !!notice.value, set: (shown) => { if (!shown) notice.value = undefined; } });

const statusOfRefusal = (failure: unknown): number | undefined => (failure as { status?: number } | undefined)?.status;
const badRequest = 400;
const textOfRefusal = (failure: unknown): string => (failure as { message?: string }).message ?? '';

const choose = (filter: PrimaryFilter) => {
  primaryFilter.value = filter;
  settings.set(primaryFilterSettingKeyOf(props.screen), filter);
};

// What the list asks the server for in one look: the same filters and sort, and the timestamp of the first answer.
type Look = { screen: ListScreen; filter: PrimaryFilter; queries: SearchQuery[]; sorted: Sort; timestamp?: string; number: number };
let look: Look | undefined;
const pauseOfScrolling = 100;

const scrollTop = ref(0);
const areaHeight = ref(0);
const areaWidth = ref(0);
const area = (): HTMLElement | null => document.querySelector('.task-list .v-table__wrapper');
const measureArea = () => {
  scrollTop.value = area()?.scrollTop ?? 0;
  areaHeight.value = area()?.clientHeight ?? 0;
  areaWidth.value = area()?.clientWidth ?? 0;
};
const visibleRows = computed(() => visibleRowsOf(scrollTop.value, areaHeight.value, listedRows.value));
const windowPages = () => windowOf(visibleRows.value, listedRows.value);

const loader = createPageLoader<UserTask>({
  pause: pauseOfScrolling,
  wantedPages: windowPages,
  fetchPage: (number) => loadPage(number),
  onChange: (held) => { pages.value = held; },
  onFailure: () => { loadFailed.value = true; },
});

// A page which leaves the window keeps its removed rows, with their places, so the page is whole again when it returns.
type KeptRow = { row: UserTask; place: number };
let keptRemoved: Record<number, KeptRow[]> = {};
const removedOf = (rows: UserTask[]): KeptRow[] =>
  rows.flatMap((row, place) => (marks.value[row.id] === 'removed' ? [{ row, place }] : []));

const dropFarPages = () => {
  const wanted = windowPages();
  const dropped = Object.entries(loader.held()).filter(([number]) => !wanted.includes(Number(number)));
  dropped.forEach(([number, rows]) => { if (removedOf(rows).length > 0) keptRemoved[Number(number)] = removedOf(rows); });
  loader.hold(Object.fromEntries(Object.entries(loader.held()).filter(([number]) => wanted.includes(Number(number)))));
};

// Rows marked as removed above a page still take their place, so the page starts that many rows earlier on the server.
const removedAbove = (number: number): number =>
  Object.entries(loader.held()).filter(([held]) => Number(held) < number).reduce((sum, [, rows]) => sum + removedOf(rows).length, 0)
  + Object.entries(keptRemoved).filter(([kept]) => Number(kept) < number).reduce((sum, [, kept]) => sum + kept.length, 0);

// The server does not return the removed rows of a page, so the page asks for that many rows less and puts them back.
const withKeptRows = (number: number, rows: UserTask[]): UserTask[] =>
  (keptRemoved[number] ?? []).reduce((whole, { row, place }) => whole.toSpliced(place, 0, row), rows);

// Asks the server for one page of the current look and holds it if it is still in the window.
const loadPage = async (number: number) => {
  const current = look;
  if (!current) return;
  const answer = await fetchRowsPageShifted(current.screen, current.filter, current.queries, current.sorted, number, current.timestamp, removedAbove(number), pageSize - (keptRemoved[number]?.length ?? 0));
  if (current !== look) return;
  current.timestamp ??= answer.serverTimestamp;
  total.value = answer.totalElements + countOfMarked(marks.value, 'removed');
  if (!windowPages().includes(number)) return;
  loader.hold({ ...loader.held(), [number]: cutPageAtLimit(withKeptRows(number, answer.rows), number, pageSize, maxListEntries) });
  delete keptRemoved[number];
};

const whenScrolled = () => {
  measureArea();
  dropFarPages();
  loader.scrolled();
  settleAfterPause();
};

let stopWatchingArea: (() => void) | undefined;
onMounted(() => {
  const wrapper = area();
  if (!wrapper) return;
  const observer = new ResizeObserver(measureArea);
  observer.observe(wrapper);
  wrapper.addEventListener('scroll', whenScrolled);
  stopWatchingArea = () => { observer.disconnect(); wrapper.removeEventListener('scroll', whenScrolled); };
});
onBeforeUnmount(() => {
  stopWatchingArea?.();
  loader.close();
  look = undefined;
});

// A new look starts at the top with no rows and no timestamp; a reload of the same look stays where the user is.
let looks = 0;
let readsReload = withoutFirstReload(undefined);
const startLook = (screen: ListScreen, filter: PrimaryFilter, queries: SearchQuery[], sorted: Sort, atTop: boolean): Look => {
  if (looks === 0) readsReload = withoutFirstReload(openStreamNumber());
  look = { screen, filter, queries, sorted, number: ++looks };
  loader.reset();
  marks.value = {};
  keptRemoved = {};
  if (atTop) {
    total.value = 0;
    const wrapper = area();
    if (wrapper) wrapper.scrollTop = 0;
  }
  measureArea();
  return look;
};

const reload = ref(0);

// The columns of the modules; a module whose list part failed gets a column for its note.
const moduleColumns = createModuleColumns(() => (isCaseList.value ? WORKFLOW_LIST : USER_TASK_LIST));
const { columnsOfModules, failedModules, waitsForRows, showColumnsOf } = createShownColumns(moduleColumns);
const headerCells = (): HTMLElement[] => [...(area()?.querySelectorAll<HTMLElement>('thead th') ?? [])];
const isResizeable = (path: string): boolean =>
  resizeablePaths.includes(path) || columnsOfModules.value.some((column) => column.path === path && !!column.resizeable);
const steadyWidths = createSteadyWidths(headerCells, (path) => (isResizeable(path) ? columnWidths.widthOf(path) : undefined));

// Every page of the window is asked for, because each may bring a column.
const columnsOfTheWindowKnown = async () => {
  await Promise.allSettled(windowPages().map((number) => loader.load(number)));
  await Promise.all(tasks.value.map(moduleColumns.ask));
};
// A slow module must not hold the list back. Its columns come later then.
const longestWaitForColumns = 1000;
const withinTheWaitForColumns = (known: Promise<void>) =>
  Promise.race([known, new Promise((resolve) => setTimeout(resolve, longestWaitForColumns))]);

const settle = () => steadyWidths.settle(() => showColumnsOf(tasks.value));
// While the user scrolls the header stays as it is. Once the scrolling pauses and the modules of the rows have answered,
// the columns which are of no use any more go and the new ones come, in one step.
let settling: ReturnType<typeof setTimeout> | undefined;
const settleAfterPause = () => {
  clearTimeout(settling);
  if (waitsForRows.value) return;
  const current = look;
  const attempt = setTimeout(async () => {
    await withinTheWaitForColumns(columnsOfTheWindowKnown());
    // Without a row the list has nothing to say about its columns; the next page starts this again.
    const hasRows = tasks.value.length > 0 || total.value === 0;
    if (current === look && attempt === settling && !waitsForRows.value && hasRows) await settle();
  }, pauseOfScrolling);
  settling = attempt;
};
watch(tasks, (rows) => rows.forEach(moduleColumns.ask));
watch([tasks, () => moduleColumns.answers.size, () => moduleColumns.failures.size, language], settleAfterPause);
watch(areaWidth, () => { steadyWidths.forget(); settleAfterPause(); });
onBeforeUnmount(() => clearTimeout(settling));

// The other list has other columns, so it opens hidden as the first one did.
watch(() => props.screen, () => { isHidden.value = true; }, { flush: 'sync' });

// What the user searched and sorted by names fields of the kind of rows; the other kind has others.
watch(() => isCaseScreen(props.screen), () => {
  searches.value = noSearches();
  sort.value = undefined;
}, { flush: 'sync' });

watch(
  () => [props.screen, primaryFilter.value, searchQueries.value, sort.value, reload.value] as const,
  async ([screen, filter, queries, sorted, reloaded], previous) => {
    // A list which opens first reads the primary filter it was left on.
    if (previous === undefined || previous[0] !== screen) {
      const chosen = await chosenLastOn(screen);
      if (screen !== props.screen) return;
      if (chosen !== filter) {
        primaryFilter.value = chosen;
        return;
      }
    }
    const current = startLook(screen, filter, queries, sorted, previous === undefined || previous[4] === reloaded);
    firstLoadRunning.value = true;
    waitsForRows.value = true;
    let refusal: unknown;
    const firstPage = pageOfRow(visibleRows.value.first);
    await loader.load(firstPage).catch((failure) => { refusal = failure; });
    // The user may have gone to the other list or filter while the answer was on its way.
    if (current !== look) return;
    if (!refusal) await withinTheWaitForColumns(columnsOfTheWindowKnown());
    if (current !== look) return;
    await settle();
    if (current !== look) return;
    waitsForRows.value = false;
    firstLoadRunning.value = false;
    isHidden.value = false;
    // A sort the server refuses is told as the server says it; the list goes back to its default order.
    if (sorted && statusOfRefusal(refusal) === badRequest) {
      notice.value = textOfRefusal(refusal);
      sort.value = undefined;
      return;
    }
    loadFailed.value = !!refusal;
    if (!refusal) loader.loadMissing();
  },
  { immediate: true },
);

// The rows drawn are the visible ones and a few more; a row whose page is not here yet is an empty line.
const drawnRows = computed(() => {
  const { first, last } = drawnRowsOf(visibleRows.value, listedRows.value);
  return Array.from({ length: Math.max(last - first + 1, 0) }, (_, offset) => first + offset);
});
const taskAtRow = (row: number): UserTask | undefined => pages.value[pageOfRow(row)]?.[row % pageSize];
// A row of a module which registered after the page loaded adds its module to the registry.
watch(() => drawnRows.value.map(taskAtRow), (rows) => rows.forEach((row) => row && prepareRow(row)), { immediate: true });
const spaceAbove = computed(() => (drawnRows.value[0] ?? 0) * rowHeight);
const spaceBelow = computed(() => (listedRows.value - (drawnRows.value.at(-1) ?? -1) - 1) * rowHeight);

const columnCount = computed(() => columns.value.length + columnsOfModules.value.length + failedModules.value.length);
const valueCellsOf = (column: ModuleColumn) => tasks.value.map((task) => valueCellOf(valueAt(task, column.path), language.value, texts(), column.type));
const fractionWidthsOf = computed(() => Object.fromEntries(columnsOfModules.value.map((column) => [column.path, fractionWidthOf(valueCellsOf(column))])));
const retryModule = (workflowModuleId: string) => moduleColumns.retry(workflowModuleId, tasks.value);

// Every column but the two as wide as an icon can be resized, and a module column only if it asks for it.
const columnWidths = createColumnWidths(() => props.screen);
const resizeablePaths = ['businessId', 'workflowTitle', 'title', 'dueDate', 'assignee', 'note', 'followUpDate', 'createdAt', 'endedAt'];
const widthOf = (path: string, declared?: string) => widthStyleOf(columnWidths.widthOf(path), declared);
const startResize = (path: string, event: PointerEvent) =>
  columnWidths.startDrag(path, (event.currentTarget as HTMLElement).closest('th')!, event);

// A cell which cuts its value shows it in full on mouse-over; a cell which has its own details keeps them.
const showFullValueIfCut = (event: MouseEvent) => {
  const cell = (event.target as HTMLElement).closest('td');
  if (!cell || cell.querySelector('[title]')) return;
  if (cell.scrollWidth > cell.clientWidth) cell.title = cell.textContent?.trim() ?? '';
  else cell.removeAttribute('title');
};

const isShown = (path: string): boolean => columns.value.some((column) => column.path === path);
const dateOf = (timestamp: string | undefined) => dateCellOf(timestamp, language.value);
const isClaimedByMe = (task: UserTask): boolean => !!task.assignee && task.assignee.id === signedInUser.value?.id;

// The rows the user has ticked, by id; a row which leaves the loaded rows stays selected.
const selected = ref<Set<string>>(new Set());
const select = (task: UserTask, on: boolean | null) => {
  const next = new Set(selected.value);
  if (on) next.add(task.id);
  else next.delete(task.id);
  selected.value = next;
};
const selectedTasks = computed(() => tasks.value.filter((task) => selected.value.has(task.id)));
const idsOf = (some: UserTask[]): string[] => some.map((task) => task.id);

// Another list shows other rows, and an action must never reach a task the user no longer sees.
watch(() => props.screen, () => { selected.value = new Set(); });

const conflict = 409;

const hasEnded = (task: UserTask): boolean => !!task.endedAt;
// A task which ended while suspended is ended, not suspended.
const isSuspended = (task: UserTask): boolean => !!task.suspendedAt && !task.endedAt;
const takesNoAssigning = (task: UserTask): boolean => hasEnded(task) || isSuspended(task);
const takesAssigning = (task: UserTask): boolean => !takesNoAssigning(task);
const takesChange = (task: UserTask): boolean => !hasEnded(task);
const isHeldByOther = (task: UserTask): boolean => !!task.assignee && !isClaimedByMe(task);

// The row shows the task as the server has it now.
const redraw = (current: UserTask[]) => {
  loader.hold(Object.fromEntries(Object.entries(loader.held()).map(([number, rows]) =>
    [number, rows.map((task) => current.find((one) => one.id === task.id) ?? task)])));
};

const reasonOfConflict = (current: UserTask[]): string => {
  if (current.some(hasEnded)) return texts().taskHasEnded;
  if (current.some((task) => task.suspendedAt)) return texts().taskWasSuspended;
  return texts().actionFailed;
};

// Only the conflict and the refused unclaim are explained; every other failure says the same, so it reveals nothing.
const explainRefusal = async (failure: unknown, affected: UserTask[], unclaiming: boolean) => {
  const status = statusOfRefusal(failure);
  const explanation = isCaseList.value ? undefined : status === conflict ? reasonOfConflict : status === badRequest && unclaiming ? () => texts().anotherUserHoldsTask : undefined;
  const current = explanation && await Promise.all(affected.map((task) => readTask(taskScreen.value, task.id))).catch(() => undefined);
  if (!explanation || !current) {
    notice.value = texts().actionFailed;
    return;
  }
  redraw(current);
  notice.value = explanation(current);
};

// A task another user or the workflow module changed is read again, so its row shows what the server holds.
const readAgain = async (changedIds: string[]) => {
  const shown = tasks.value.filter((task) => changedIds.includes(task.id));
  const current = await Promise.all(shown.map((task) => readTask(taskScreen.value, task.id))).catch(() => undefined);
  if (current) redraw(current);
};
const stopHearing = whenTasksChange(readAgain);
onBeforeUnmount(stopHearing);

// What the server reports shows in the rows at once: the pages of the window are read again with the timestamp
// of the look, so rows come, change and go where the list puts them, and each change leaves its mark.
const showLiveChanges = async (reported: (ReportedChange & { type: string })[], stream: number) => {
  const events = readsReload(reported, stream);
  if (events.length === 0) return;
  const current = look;
  const numbers = Object.keys(loader.held()).map(Number).sort((first, second) => first - second);
  if (!current || numbers.length === 0) return;
  const answers = await Promise.all(numbers.map((number) =>
    fetchRowsPage(current.screen, current.filter, current.queries, current.sorted, number, current.timestamp))).catch(() => undefined);
  if (!answers || current !== look) return;
  const held = numbers.flatMap((number) => loader.held()[number]);
  const merged = fitToPages(
    mergeLiveWindow({ held, answered: answers.flatMap(({ rows }) => rows), events, marks: marks.value, userId: signedInUser.value?.id }),
    numbers.length,
    pageSize,
  );
  const keptMarks = Object.fromEntries(Object.values(keptRemoved).flat().map(({ row }) => [row.id, 'removed' as const]));
  marks.value = { ...merged.marks, ...keptMarks };
  total.value = answers[0].totalElements + countOfMarked(marks.value, 'removed');
  loader.hold({ ...loader.held(), ...chunksOf(merged.rows, pageSize, numbers[0]) });
};
// The user has seen the changes: the list is looked at again from a new timestamp, which drops the marks and the ended rows.
const acknowledge = () => { reload.value++; };
const stopHearingServer = whenServerReportsChange((events, stream) => { if (!isCaseList.value) void showLiveChanges(events, stream); });
const stopHearingCases = whenServerReportsCaseChange((events, stream) => { if (isCaseList.value) void showLiveChanges(events, stream); });
onBeforeUnmount(() => { stopHearingServer(); stopHearingCases(); });

// An action shows its effect in the rows as soon as the server has accepted it.
const act = async (call: () => Promise<void>, showEffect: () => void, affected: UserTask[], unclaiming = false) => {
  try {
    await call();
    showEffect();
  } catch (failure) {
    await explainRefusal(failure, affected, unclaiming);
  }
};

// A question waits for its answer; on yes the action goes on.
const waitingQuestion = ref<{ text: string; goOn: () => void }>();
const answerQuestion = (yes: boolean) => {
  const waiting = waitingQuestion.value;
  waitingQuestion.value = undefined;
  if (yes) waiting?.goOn();
};

// Taking over what a colleague holds is never done without asking, every time.
const ask = (affected: UserTask[], claimNow: () => void) => {
  if (affected.some(isHeldByOther)) waitingQuestion.value = { text: texts().askClaimOfColleague, goOn: claimNow };
  else claimNow();
};

// Ended and suspended tasks of a selection are left out, but only after the user said yes.
const leaveOutUnassignable = (affected: UserTask[], questionText: string, goOn: (rest: UserTask[]) => void) => {
  const rest = affected.filter(takesAssigning);
  if (rest.length === affected.length) goOn(rest);
  else waitingQuestion.value = { text: questionText, goOn: () => goOn(rest) };
};

const claimSelected = () =>
  leaveOutUnassignable(selectedTasks.value, texts().askClaimWithoutUnassignable, (affected) =>
    ask(affected, () => act(() => claim(taskScreen.value, idsOf(affected)), () => affected.forEach((task) => { task.assignee = signedInUser.value; }), affected)));

const claimOrGiveBack = (task: UserTask, on: boolean | null) => {
  const claimNow = () => act(() => claimOne(taskScreen.value, task.id, !on), () => { task.assignee = on ? signedInUser.value : undefined; }, [task], !on);
  if (on) ask([task], claimNow);
  else claimNow();
};

const proposeSelected = (person: Person) => {
  const proposedTo = (task: UserTask) => { task.candidateUsers = [...personsOf(task).filter((one) => one.id !== person.id), person]; };
  leaveOutUnassignable(selectedTasks.value, texts().askProposeWithoutUnassignable, (affected) =>
    act(() => propose(taskScreen.value, idsOf(affected), person), () => affected.forEach(proposedTo), affected));
};

const remove = (task: UserTask, person: Person) =>
  act(() => removeCandidate(taskScreen.value, task.id, person), () => { task.candidateUsers = personsOf(task).filter((one) => one.id !== person.id); }, [task]);

const markSelected = (unread: boolean) => {
  const affected = selectedTasks.value;
  const readAt = unread ? undefined : new Date().toISOString();
  act(() => markAsRead(taskScreen.value, idsOf(affected), unread), () => affected.forEach((task) => { task.read = readAt; }), affected);
};

// A task put aside leaves the list of the open tasks until its date; the date shows in the other lists.
const isPutAside = (task: UserTask): boolean => !!task.followUpDate && new Date(task.followUpDate) > new Date();

const putOnFollowUp = (affected: UserTask[], day: string | undefined) => {
  const timestamp = day && startOfDay(day);
  const showEffect = () => {
    affected.forEach((task) => { task.followUpDate = timestamp; });
    if (primaryFilter.value !== 'OpenTasksWithoutFollowUp' || !affected.some(isPutAside)) return;
    reload.value++;
  };
  act(() => setFollowUp(taskScreen.value, affected.map((task) => task.id), timestamp), showEffect, affected);
};

// The follow-up form of a row is open for one row at a time.
const followUpOpenOn = ref<string>();
const openFollowUpOf = (task: UserTask, open: boolean) => {
  if (!hasEnded(task)) followUpOpenOn.value = open ? task.id : undefined;
};
const chooseFollowUpOf = (task: UserTask, day: string | undefined) => {
  followUpOpenOn.value = undefined;
  putOnFollowUp([task], day);
};

// An ended task is a record and takes no follow-up date and no note.
const followUpOnSelected = (day: string | undefined) => putOnFollowUp(selectedTasks.value.filter(takesChange), day);

const noteOnSelected = (text: string) => {
  const affected = selectedTasks.value.filter(takesChange);
  act(() => writeNote(props.screen, idsOf(affected), text), () => affected.forEach((task) => { task.note = text || undefined; }), affected);
};

// The note of one row is written in its cell: a click opens the input, Enter or leaving it saves, Escape drops it.
const noteBeingWritten = ref<{ id: string; text: string }>();
const startNote = async (task: UserTask) => {
  if (hasEnded(task)) return;
  noteBeingWritten.value = { id: task.id, text: task.note ?? '' };
  await nextTick();
  document.querySelector<HTMLInputElement>('[data-testid="note-input"] input')?.focus();
};
const saveNote = (task: UserTask) => {
  const writing = noteBeingWritten.value;
  noteBeingWritten.value = undefined;
  if (writing?.id !== task.id || writing.text === (task.note ?? '')) return;
  act(() => writeNoteOfOne(props.screen, task.id, writing.text), () => { task.note = writing.text || undefined; }, [task]);
};

// A row of a type this user interface does not know is shown, but it cannot be opened.
const isOpenedHere = (task: UserTask): boolean => rowLoadsEsModules(task) || task.uiUriType === UI_URI_TYPE_EXTERNAL;
// An EXTERNAL task opens the address the module reported; any other task opens its page of the cockpit.
const linkOfTask = (task: UserTask): string => task.uiUriType === UI_URI_TYPE_EXTERNAL ? addressOfTask(task) : addressOf('task', task.id);
// A task opens in a tab the list keeps a reference to; an address of another site gets no reference.
const relOfTask = (task: UserTask): string | undefined => task.uiUriType === UI_URI_TYPE_EXTERNAL ? 'noopener' : undefined;
const openInTab = (event: MouseEvent, task: UserTask): void => {
  if (task.uiUriType !== UI_URI_TYPE_EXTERNAL && !event.ctrlKey && !event.metaKey && !event.shiftKey) openTaskInTab(event, linkOfTask(task));
};
const personsOf = (task: UserTask): Person[] => task.candidateUsers ?? [];
</script>

<template>
  <div class="task-screen">
  <TaskToolbar
    :screen="screen"
    :search-text="searches.fullText"
    :filters="filterQueries"
    :has-searches="hasSearches(searches)"
    :selected-count="selected.size"
    :can-assign="selectedTasks.some(takesAssigning)"
    :can-change="selectedTasks.some(takesChange)"
    @claim="claimSelected"
    @propose="proposeSelected"
    @mark="markSelected"
    @note="noteOnSelected"
    @follow-up="followUpOnSelected"
    @search="searchFor"
    @reset="resetSearches"
  />
  <v-progress-linear v-if="firstLoadRunning" data-testid="loading-sign" indeterminate :aria-label="texts().loading" />
  <v-table class="task-list" :class="{ hidden: isHidden, 'rows-hidden': waitsForRows, 'widths-kept': steadyWidths.isKept.value }" :style="{ '--table-width': steadyWidths.tableWidth.value }" density="compact" :aria-label="isCaseList ? texts().caseListLabel : texts().taskListLabel">
    <thead>
      <tr data-testid="task-header">
        <th v-for="column in columns" :key="column.path" :data-column="column.path" :style="[resizeablePaths.includes(column.path) ? widthOf(column.path) : undefined, steadyWidths.styleOf(column.path)]" :aria-sort="column.sortable ? sortMarkOf(column) : undefined">
          <v-icon v-if="column.path === 'candidateUsers'" :icon="mdiAccountMultiple" :aria-label="texts()[column.heading!]" />
          <v-btn v-else-if="column.sortable" class="sort-button" variant="text" size="small" :append-icon="sortIconOf(sortMarkOf(column))" @click="sortBy(column)">{{ texts()[column.heading!] }}</v-btn>
          <template v-else-if="column.heading">{{ texts()[column.heading] }}</template>
          <ColumnFilter v-if="column.filterable" :term="termOf(column)" @filter="filterBy(column, $event)" />
          <span v-if="resizeablePaths.includes(column.path)" class="column-edge" @pointerdown.prevent="startResize(column.path, $event)" />
        </th>
        <th v-for="column in columnsOfModules" :key="column.path" :data-module-column="column.path" :style="[column.resizeable ? widthOf(column.path, column.width) : widthStyleOf(undefined, column.width), steadyWidths.styleOf(column.path)]">
          {{ headingOf(column, language) }}
          <span v-if="column.resizeable" class="column-edge" @pointerdown.prevent="startResize(column.path, $event)" />
        </th>
        <th v-for="[id] in failedModules" :key="id" :data-failed-module="id" :style="steadyWidths.styleOf(id)" />
      </tr>
    </thead>
    <tbody @mouseover="showFullValueIfCut">
      <tr v-if="spaceAbove > 0" class="space" :style="{ height: `${spaceAbove}px` }"><td :colspan="columnCount" /></tr>
      <template v-for="row in drawnRows" :key="taskAtRow(row)?.id ?? `empty-${row}`">
      <tr v-if="!taskAtRow(row)" class="empty-row"><td :colspan="columnCount" /></tr>
      <tr v-for="task in [taskAtRow(row)!]" v-else :key="task.id" data-testid="task-row" :class="[`state-${stateOf(task)}`, marks[task.id] && `mark-${marks[task.id]}`, { unread: !isCaseList && isUnread(task) }]">
        <td data-column="id"><v-checkbox-btn :model-value="selected.has(task.id)" :aria-label="texts().selectRow" @update:model-value="select(task, $event)" /></td>
        <td data-column="businessId" :style="widthOf('businessId')">{{ task.businessId }}</td>
        <td v-if="isShown('workflowTitle')" data-column="workflowTitle" :style="widthOf('workflowTitle')">{{ textOf(task.workflowTitle, language) }}</td>
        <td data-column="title" :style="widthOf('title')">
          <!-- A case opens in the same tab; as a real link it also opens in a new tab on request. -->
          <router-link v-if="isCaseList" :to="addressOf('workflow', task.id)">{{ textOf(task.title, language) }}</router-link>
          <!-- A real link, and a task opens in a tab of its own. -->
          <a v-else-if="isOpenedHere(task)" :href="linkOfTask(task)" target="_blank" :rel="relOfTask(task)" @click="openInTab($event, task)">{{ textOf(task.title, language) }}</a>
          <template v-else>
            <span>{{ textOf(task.title, language) }}</span>
            <span class="not-opened-here">{{ texts().cannotBeOpenedHere }}</span>
          </template>
        </td>
        <td v-if="isShown('dueDate')" data-column="dueDate" :style="widthOf('dueDate')"><span :title="dateOf(task.dueDate).hover">{{ dateOf(task.dueDate).text }}</span></td>
        <td v-if="isShown('assignee')" data-column="assignee" :style="widthOf('assignee')">
          <span class="assignee">
            <!-- The slot of the bar is always there, so the names stay aligned. -->
            <span class="claimed-slot"><span v-if="isClaimedByMe(task)" class="claimed-bar" data-testid="claimed-bar" /></span>
            <span v-if="task.assignee" data-testid="assignee-name">{{ shortFormOf(task.assignee) }}
              <v-tooltip activator="parent" location="bottom">
                <div>{{ task.assignee.display ?? task.assignee.id }}</div>
                <div>{{ task.assignee.id }}</div>
                <div v-if="task.assignee.email">{{ task.assignee.email }}</div>
              </v-tooltip>
            </span>
            <!-- Hidden until the mouse is over the cell, whether or not the details of the name show. -->
            <v-checkbox-btn class="claim-box" :model-value="isClaimedByMe(task)" 
              :disabled="takesNoAssigning(task)" :aria-label="texts().claimTask" @update:model-value="claimOrGiveBack(task, $event)" />
          </span>
        </td>
        <td v-if="isShown('candidateUsers')" data-column="candidateUsers">
          <span v-if="personsOf(task).length > 0" class="candidates">
            <v-icon v-if="personsOf(task).length === 1" :icon="mdiAccount" data-testid="candidates-one" />
            <v-icon v-else :icon="mdiAccountMultiple" data-testid="candidates-several" />
            <v-menu activator="parent" open-on-hover :open-on-click="false" :close-on-content-click="false">
              <v-card class="candidate-list" data-testid="candidate-list">
                <div v-for="person in personsOf(task)" :key="person.id" class="candidate" :title="`${person.display ?? person.id}, ${person.id}${person.email ? `, ${person.email}` : ''}`">
                  <span>{{ shortFormOf(person) }}</span>
                  <v-btn :icon="mdiDelete" variant="text" size="x-small" :disabled="takesNoAssigning(task)" :aria-label="`${texts().removeCandidate} ${shortFormOf(person)}`" @click="remove(task, person)" />
                </div>
              </v-card>
            </v-menu>
          </span>
        </td>
        <td data-column="note" class="note-cell" :style="widthOf('note')" @click="noteBeingWritten?.id === task.id || startNote(task)">
          <v-text-field
            v-if="noteBeingWritten?.id === task.id"
            v-model="noteBeingWritten.text"
            data-testid="note-input"
            density="compact"
            hide-details
            :aria-label="texts().noteLabel"
            @keydown.enter="saveNote(task)"
            @keydown.esc="noteBeingWritten = undefined"
            @blur="saveNote(task)"
          />
          <template v-else>{{ task.note }}</template>
        </td>
        <td v-if="isShown('followUpDate')" data-column="followUpDate" class="follow-up-cell" :style="widthOf('followUpDate')">
          <span :title="dateOf(task.followUpDate).hover">{{ dateOf(task.followUpDate).text }}</span>
          <v-menu activator="parent" :close-on-content-click="false" :model-value="followUpOpenOn === task.id" @update:model-value="openFollowUpOf(task, $event)">
            <FollowUpForm @choose="chooseFollowUpOf(task, $event)" />
          </v-menu>
        </td>
        <td v-if="isShown('createdAt')" data-column="createdAt" :style="widthOf('createdAt')"><span :title="dateOf(task.createdAt).hover">{{ dateOf(task.createdAt).text }}</span></td>
        <td v-if="isShown('endedAt')" data-column="endedAt" :style="widthOf('endedAt')"><span :title="dateOf(task.endedAt).hover">{{ dateOf(task.endedAt).text }}</span></td>
        <td v-for="column in columnsOfModules" :key="column.path" :data-module-column="column.path" :style="column.resizeable ? widthOf(column.path, column.width) : widthStyleOf(undefined, column.width)" :class="`align-${valueCellOf(valueAt(task, column.path), language, texts(), column.type).align}`">
          <template v-for="cell in [valueCellOf(valueAt(task, column.path), language, texts(), column.type)]" :key="column.path">
            <template v-if="cell.whole !== undefined"><span class="whole">{{ cell.whole }}</span><span class="fraction" :style="{ width: `${fractionWidthsOf[column.path]}ch` }">{{ cell.fraction }}</span></template>
            <span v-else-if="cell.hover" :title="cell.hover">{{ cell.text }}</span>
            <template v-else>{{ cell.text }}</template>
          </template>
        </td>
        <td v-for="[id, failed] in failedModules" :key="id" :data-failed-module="id">
          <PartNote
            v-if="task.workflowModuleId === id"
            :note="noteOfFailure(failed.failure, id, texts())"
            :can-try-again="canBeTriedAgain(failed.failure)"
            :failed-times="failed.times"
            :must-reload="needsReload(failed.failure)"
            @retry="retryModule(id)"
          />
        </td>
      </tr>
      </template>
      <tr v-if="spaceBelow > 0" class="space" :style="{ height: `${spaceBelow}px` }"><td :colspan="columnCount" /></tr>
      <!-- Not an entry of the list: the list only knows that it is capped. -->
      <tr v-if="isCapped(total)" class="list-notice" data-testid="list-notice"><td :colspan="columnCount">{{ noticeOfCappedList() }}</td></tr>
    </tbody>
  </v-table>
  <StatusLine :screen="screen" :chosen="primaryFilter" @choose="choose" @acknowledge="acknowledge" />
  </div>
  <v-snackbar v-model="loadFailed" color="error">{{ texts().listNotLoaded }}</v-snackbar>
  <v-snackbar v-model="noticeShown" color="error">{{ notice }}</v-snackbar>
  <v-dialog :model-value="!!waitingQuestion" max-width="420" @update:model-value="answerQuestion(false)">
    <v-card>
      <v-card-text>{{ waitingQuestion?.text }}</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="answerQuestion(false)">{{ texts().no }}</v-btn>
        <v-btn variant="tonal" @click="answerQuestion(true)">{{ texts().yes }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.task-screen { display: flex; flex-direction: column; height: calc(100vh - 64px); }
.task-list { flex: 1; min-height: 0; }
/* Both scroll bars have their room always, so the list does not draw itself again when one appears. */
.task-list :deep(.v-table__wrapper) { overflow-x: scroll; overflow-y: auto; scrollbar-gutter: stable; }
.task-list :deep(table) { min-width: 900px; }
/* One table, so the header scrolls sideways with the rows and stays on top when they scroll down. */
.task-list :deep(thead th) { position: sticky; top: 0; z-index: 1; background: rgb(var(--v-theme-surface)); }
/* The surface of the theme, white in the light look, so the rows read well; frosted where the page behind has another colour. */
.task-list {
  background: rgba(var(--v-theme-surface), 0.85);
  backdrop-filter: blur(8px);
}
.assignee { display: inline-flex; align-items: center; }
.task-list :deep(thead th) .column-edge { position: absolute; top: 0; right: 0; bottom: 0; width: 8px; cursor: col-resize; touch-action: none; }
.sort-button { text-transform: none; letter-spacing: normal; font-weight: inherit; padding-inline: 4px; }
.task-list.hidden { visibility: hidden; }
/* The rows of a new sort or search show together with their columns. The old header stays alone before that. */
.task-list.rows-hidden :deep(tbody) { visibility: hidden; }
.task-list.widths-kept :deep(table) { table-layout: fixed; width: var(--table-width); }
.claimed-slot { display: inline-block; width: 6px; margin-right: 4px; align-self: stretch; }
.claimed-bar { display: block; width: 3px; height: 100%; min-height: 1.2em; background: var(--accent-graphic); }
/* Every row is as high as rowHeight in taskWindow.ts says, so the scroll bar matches the rows. */
.task-list :deep(tbody tr) { height: 48px; }
.task-list :deep(tbody td) { padding-block: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.task-list :deep(tbody tr.list-notice) { height: auto; background: rgba(var(--v-theme-warning), 0.15); }
.task-list :deep(tbody tr.list-notice td) { padding: 12px 16px; white-space: normal; }
.task-list :deep(tbody tr.space), .task-list :deep(tbody tr.space td), .task-list :deep(tbody tr.empty-row td) { padding: 0; border: 0; }
tr.unread { font-weight: 700; }
tr.state-completed, tr.state-cancelled { background: rgba(var(--v-theme-on-surface), 0.12); }
td[data-column='title'] .not-opened-here { margin-inline-start: var(--space-2); color: rgba(var(--v-theme-on-surface), 0.7); font-size: 0.85em; }
tr.state-cancelled td[data-column='title'] a, tr.state-cancelled td[data-column='title'] span { text-decoration: line-through; }
tr.state-suspended { opacity: 0.6; }
tr.mark-new { background: rgba(var(--v-theme-success), 0.18); }
tr.mark-updated { background: rgba(var(--v-theme-info), 0.18); }
tr.mark-removed { background: rgba(var(--v-theme-error), 0.12); opacity: 0.7; }
.align-left { text-align: left; }
.align-right { text-align: right; font-variant-numeric: tabular-nums; }
.fraction { display: inline-block; text-align: left; }
.claim-box { visibility: hidden; flex: none; }
td[data-column='assignee']:hover .claim-box, td[data-column='assignee']:focus-within .claim-box { visibility: visible; }
.follow-up-cell { cursor: pointer; min-width: 100px; }
.note-cell { cursor: text; min-width: 120px; }
.candidates { display: inline-block; }
.candidate { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 4px 0 12px; }
th[data-column='candidateUsers'], td[data-column='candidateUsers'] { width: 40px; padding-inline: 4px; text-align: center; }
</style>
