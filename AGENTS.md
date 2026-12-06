# showcase-vuejs

A complete VanillaBP application: a loan service with two workflow modules, `loan-approval` and
`loan-maintenance`, on Spring Boot, and the Business Cockpit it reports to, with a user interface
in Vue. It is a reference, not a starting point. To start a new application, use the blueprint
`module-single` and the blueprints for the BPMN elements of your model.

Read
[the organisation-wide AGENTS.md](https://raw.githubusercontent.com/vanillabp-blueprints/.github/main/AGENTS.md)
first. It has the procedure, the reference structure and the list of things never to do.

## When to read this repository

Read it when a single blueprint cannot answer how a whole application is put together. The
section
[The practices it shows](showcase-package/README.md#the-practices-it-shows)
lists each practice with the classes which show it: how the code around a process is cut, where
transactions begin, how a shared step becomes a case of its own, how two workflow modules talk,
and how the systems around the service are reached through ports and adapters.

## What not to copy

- The names of the bank, its systems and its business rules. They belong to this example.
- The profile `demo`. It turns days into seconds for a demonstration.
- The simulator as a production system. It stands in for the real systems in development and in
  the integration tests.
- The generated cockpit as a product. Generate your own with the skill `business-cockpit-creator`
  from [vanillabp/skills](https://github.com/vanillabp/skills).

## Where to find what

| You need | Read |
|---|---|
| the parts of the repository | [`README.md`](README.md) |
| the practices, with anchors | [`showcase-package/README.md`](showcase-package/README.md#the-practices-it-shows) |
| the business rules | [`showcase-package/requirements/BUSINESS-REQUIREMENTS.md`](showcase-package/requirements/BUSINESS-REQUIREMENTS.md) |
| the cockpit application and its user interface | [`business-cockpit-backend/README.md`](business-cockpit-backend/README.md), [`business-cockpit-ui/README.md`](business-cockpit-ui/README.md) |
| how the code was generated | `PROMPT-business-cockpit.md`, `PROMPT-showcase.md` and `PRESETS.md` |
