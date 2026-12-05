import { useState } from 'react';

export interface ChooserEntry {
  id: string;
  title: string;
}

interface Props {
  label: string;
  entries: ChooserEntry[];
  chosenId?: string;
  hasMore: boolean;
  onChoose: (id: string) => void;
  onMore: () => void;
  /** Called when the developer types: the entries not yet loaded have to be loaded for the search. */
  onSearch: (searched: string) => void;
}

/** The drop-down of user tasks or cases: a searchable combobox whose list ends with a button for the next block. */
export const EntryChooser = ({ label, entries, chosenId, hasMore, onChoose, onMore, onSearch }: Props) => {
  const [open, setOpen] = useState(false);
  const [searched, setSearched] = useState('');
  const chosen = entries.find((entry) => entry.id === chosenId);
  const shown = entries.filter((entry) => entry.title.toLowerCase().includes(searched.toLowerCase()));

  return (
    <div className="dev-shell-entry">
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls="dev-shell-entries"
        placeholder={label}
        value={open ? searched : (chosen?.title ?? '')}
        onClick={() => setOpen(true)}
        onChange={(event) => { setOpen(true); setSearched(event.target.value); onSearch(event.target.value); }}
      />
      {open ? (
        <ul id="dev-shell-entries" role="listbox" aria-label={label}>
          {shown.map((entry) => (
            <li key={entry.id} role="option" aria-selected={entry.id === chosenId} onClick={() => { setOpen(false); setSearched(''); onChoose(entry.id); }}>
              {entry.title}
            </li>
          ))}
          {hasMore ? <li role="presentation"><button type="button" onClick={onMore}>More</button></li> : null}
        </ul>
      ) : null}
    </div>
  );
};
