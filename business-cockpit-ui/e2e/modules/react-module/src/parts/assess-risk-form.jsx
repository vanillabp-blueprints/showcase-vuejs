import { defineReactElement } from '../react-element.jsx';
import { names, PROCESS, TASK } from '../names.js';

const Body = ({ userTask }) => (
  <form aria-label="Risk">
    <label>
      Pick-up <input defaultValue={userTask?.details?.pickUp ?? ''} />
    </label>
  </form>
);
const Information = ({ userTask }) => <p>Risk: {userTask?.details?.risk ?? 'unknown'}</p>;
const Actions = ({ showNotification }) => (
  <button type="button" onClick={() => showNotification({ level: 'success', text: 'Risk assessed' })}>
    Assess
  </button>
);

defineReactElement(names.userTask(PROCESS, TASK, 'form'), Body);
defineReactElement(names.userTask(PROCESS, TASK, 'information'), Information);
defineReactElement(names.userTask(PROCESS, TASK, 'actions'), Actions);
defineReactElement(names.userTask(PROCESS, TASK, 'page'), (props) => (
  <section>
    <Body {...props} />
    <Information {...props} />
    <Actions {...props} />
  </section>
));
