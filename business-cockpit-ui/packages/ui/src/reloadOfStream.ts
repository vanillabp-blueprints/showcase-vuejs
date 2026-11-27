import type { UserTaskEvent } from './generated/cockpit-gui-api';

// The server sends RELOAD right after a stream opened, because the browser may show lists the stream does not know.
// A list whose first request went out while the stream was open knows the stream already and skips that first RELOAD;
// the RELOAD of a stream which connected again is for every list.
export const withoutFirstReload = (openStreamAtFirstRequest: number | undefined) => {
  let skippable = openStreamAtFirstRequest;
  return (events: UserTaskEvent[], stream: number): UserTaskEvent[] => {
    if (skippable !== stream || !events.some(({ type }) => type === 'RELOAD')) return events;
    skippable = undefined;
    return events.filter(({ type }) => type !== 'RELOAD');
  };
};
