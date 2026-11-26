import { defineReactElement } from '../react-element.jsx';
import { names } from '../names.js';

defineReactElement(names.custom('start-ride'), ({ openDialog }) => (
  <button type="button" onClick={() => openDialog({ entry: 'HeaderElements', element: names.custom('start-ride') })}>
    Start ride
  </button>
));
