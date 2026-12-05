// The components of the module's parts. Nothing here defines a web component, so the dev shell can import them.

export const AssessRiskBody = ({ userTask }) => (
  <form aria-label="Risk">
    <label>
      Pick-up <input defaultValue={userTask?.details?.pickUp ?? ''} />
    </label>
  </form>
);

export const AssessRiskInformation = ({ userTask }) => <p>Risk: {userTask?.details?.risk ?? 'unknown'}</p>;

export const AssessRiskActions = ({ showNotification }) => (
  <button type="button" onClick={() => showNotification({ level: 'success', text: 'Risk assessed' })}>
    Assess
  </button>
);

export const AssessRiskPage = (props) => (
  <section>
    <AssessRiskBody {...props} />
    <AssessRiskInformation {...props} />
    <AssessRiskActions {...props} />
  </section>
);

export const RidePage = ({ workflow }) => <p>Ride of {workflow?.details?.passenger ?? 'nobody'}</p>;

export const StartRideButton = ({ openDialog, element }) => (
  <button type="button" onClick={() => openDialog({ entry: 'HeaderElements', element })}>
    Start ride
  </button>
);
