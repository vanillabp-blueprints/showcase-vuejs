import { defineReactElement } from '../react-element.jsx';
import { names } from '../names.js';
import { StartRideButton } from '../components.jsx';

const startRide = names.custom('start-ride');

defineReactElement(startRide, (props) => <StartRideButton {...props} element={startRide} />);
