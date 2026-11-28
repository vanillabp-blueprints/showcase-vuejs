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

const startReviewTexts = {
  en: {
    startReview: 'Start portfolio review',
    title: 'Start portfolio review',
    intro: 'A requested review takes every loan of the register which no other running review holds.',
    reason: 'Reason',
    reasonHint: 'Why do you start the review? At most 200 characters.',
    start: 'Start',
    cancel: 'Cancel',
    sending: 'Starting…',
    started: 'The portfolio review was started. Its number is',
    running: 'A requested portfolio review is still running.',
    refusedByModule: 'The portfolio review was not started. Please check the marked field.',
    failed: 'The loan service did not answer. Please try again.',
    problems: {
      MISSING: 'This field is required.',
      TOO_LONG: 'The reason has at most 200 characters.',
    },
  },
  de: {
    startReview: 'Portfolioprüfung starten',
    title: 'Portfolioprüfung starten',
    intro: 'Eine angeforderte Prüfung nimmt jeden Kredit des Registers, den keine andere laufende Prüfung hält.',
    reason: 'Grund',
    reasonHint: 'Warum starten Sie die Prüfung? Höchstens 200 Zeichen.',
    start: 'Starten',
    cancel: 'Abbrechen',
    sending: 'Wird gestartet…',
    started: 'Die Portfolioprüfung wurde gestartet. Ihre Nummer ist',
    running: 'Eine angeforderte Portfolioprüfung läuft noch.',
    refusedByModule: 'Die Portfolioprüfung wurde nicht gestartet. Bitte prüfen Sie das markierte Feld.',
    failed: 'Der Kreditservice hat nicht geantwortet. Bitte versuchen Sie es noch einmal.',
    problems: {
      MISSING: 'Dieses Feld ist erforderlich.',
      TOO_LONG: 'Der Grund hat höchstens 200 Zeichen.',
    },
  },
} as const;

export type StartReviewTexts = (typeof startReviewTexts)['en'];

/**
 * The texts of the button and the dialog "Start portfolio review" for a language. An unknown
 * language gets English.
 *
 * @param language The language code the cockpit set on the part.
 */
export const startReviewTextsOf = (language: string | undefined): StartReviewTexts =>
  (startReviewTexts[language as Language] ?? startReviewTexts.en) as StartReviewTexts;
