import { defineReactElement } from '../react-element.jsx';
import { names, PROCESS } from '../names.js';

defineReactElement(names.workflow(PROCESS, 'page'), ({ workflow }) => <p>Ride of {workflow?.details?.passenger ?? 'nobody'}</p>);
