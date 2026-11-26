package com.acme.cockpit.users;

import io.vanillabp.cockpit.support.security.usercontext.UserDetails;
import io.vanillabp.cockpit.support.security.usercontext.UserDirectoryService;
import io.vanillabp.cockpit.users.model.Group;
import io.vanillabp.cockpit.users.model.Person;
import io.vanillabp.cockpit.users.model.PersonAndGroupMapper;

/**
 * Turns the ids a workflow module reports into the persons and groups the cockpit stores. A stored
 * person carries the name for the full-text search and a sort value. An id the directory does not
 * know is stored as it is, without a name.
 */
class PersonAndGroupsOfTheStore implements PersonAndGroupMapper {

    // Sorts by the first word of a name before the rest, and keeps names like "Al Smith" and
    // "Alan Jones" apart: the padding puts the end of the first word before any other letter.
    private static final String PADDING_AFTER_THE_FIRST_WORD = " ".repeat(80);

    private final UserDirectoryService people;

    PersonAndGroupsOfTheStore(final UserDirectoryService people) {
        this.people = people;
    }

    @Override
    public Person toModelPerson(final String personId) {
        return people.getUser(personId)
            .map(this::toModelPerson)
            .orElseGet(() -> personWithoutName(personId));
    }

    @Override
    public Person toModelPerson(final UserDetails user) {
        final var person = new Person();
        person.setId(user.getId());
        person.setFulltext(user.getDisplay());
        person.setSort(sortValueOf(user.getDisplay()));
        return person;
    }

    @Override
    public Group toModelGroup(final String groupId) {
        final var group = new Group();
        group.setId(groupId);
        group.setFulltext(groupId);
        group.setSort(groupId);
        return group;
    }

    private static Person personWithoutName(final String personId) {
        final var person = new Person();
        person.setId(personId);
        return person;
    }

    private static String sortValueOf(final String name) {
        if (name == null) {
            return null;
        }
        final var endOfFirstWord = name.indexOf(' ');
        if (endOfFirstWord == -1) {
            return name;
        }
        return name.substring(0, endOfFirstWord) + PADDING_AFTER_THE_FIRST_WORD
            + name.substring(endOfFirstWord + 1);
    }

}
