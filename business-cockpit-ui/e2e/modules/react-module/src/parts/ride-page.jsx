import { defineReactElement } from '../react-element.jsx';
import { names, PROCESS } from '../names.js';
import { RidePage } from '../components.jsx';

defineReactElement(names.workflow(PROCESS, 'page'), RidePage);
