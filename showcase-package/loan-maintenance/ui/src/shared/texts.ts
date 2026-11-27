/** The texts of the parts, per language of the cockpit. */
export type Language = 'en' | 'de';

const texts = {
  en: {
    title: 'Process driver',
    intro: 'Brings a new case of loan-maintenance to a state of its process. Nothing is mocked: the driver plays the users through the API of the module.',
    state: 'State',
    advance: 'Bring a case to this state',
    reached: 'Reached',
    caseId: 'Case',
    userTask: 'Open user task',
    noUserTask: 'nobody has a task to do in this state',
    failed: 'The state was not reached',
    off: 'The process driver is switched off. Start the application with the Maven profile test-driver and the property process-driver.enabled=true.',
  },
  de: {
    title: 'Prozesstreiber',
    intro: 'Bringt einen neuen Fall von loan-maintenance in einen Zustand seines Prozesses. Nichts ist simuliert: Der Treiber spielt die Benutzer über die API des Moduls.',
    state: 'Zustand',
    advance: 'Einen Fall in diesen Zustand bringen',
    reached: 'Erreicht',
    caseId: 'Fall',
    userTask: 'Offene Benutzeraufgabe',
    noUserTask: 'in diesem Zustand hat niemand etwas zu tun',
    failed: 'Der Zustand wurde nicht erreicht',
    off: 'Der Prozesstreiber ist ausgeschaltet. Die Anwendung mit dem Maven-Profil test-driver und der Eigenschaft process-driver.enabled=true starten.',
  },
} as const;

/**
 * The texts for a language. An unknown language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const textsOf = (language: string) => texts[language as Language] ?? texts.en;
