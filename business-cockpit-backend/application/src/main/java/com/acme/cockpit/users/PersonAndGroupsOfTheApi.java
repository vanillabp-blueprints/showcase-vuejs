package com.acme.cockpit.users;

import io.vanillabp.cockpit.gui.api.v1.Group;
import io.vanillabp.cockpit.gui.api.v1.Person;
import io.vanillabp.cockpit.support.security.usercontext.UserDetails;
import io.vanillabp.cockpit.support.security.usercontext.UserDirectoryService;
import io.vanillabp.cockpit.users.model.PersonAndGroupApiMapper;

/**
 * Shows persons and groups the way the GUI API names them. A person has the name and the e-mail
 * address the user directory holds. A group is shown by its id, because the directory gives the
 * ids of a user's groups and nothing else.
 */
class PersonAndGroupsOfTheApi implements PersonAndGroupApiMapper {

    private final UserDirectoryService people;

    PersonAndGroupsOfTheApi(final UserDirectoryService people) {
        this.people = people;
    }

    @Override
    public Person userToApiPerson(final UserDetails user) {
        if (user == null) {
            return null;
        }
        return new Person()
            .id(user.getId())
            .email(user.getEmail())
            .display(user.getDisplay())
            .displayShort(user.getDisplayShort());
    }

    @Override
    public Person personToApiPerson(final io.vanillabp.cockpit.users.model.Person person) {
        if (person == null) {
            return null;
        }
        return toApiPerson(person.getId());
    }

    @Override
    public Person toApiPerson(final String personId) {
        return people.getUser(personId)
            .map(this::userToApiPerson)
            .orElse(null);
    }

    @Override
    public Group groupToApiGroup(final io.vanillabp.cockpit.users.model.Group group) {
        return authorityToApiGroup(group.getId());
    }

    @Override
    public Group authorityToApiGroup(final String authority) {
        return new Group()
            .id(authority)
            .display(authority);
    }

}
