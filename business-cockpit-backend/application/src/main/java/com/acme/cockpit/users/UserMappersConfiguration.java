package com.acme.cockpit.users;

import io.vanillabp.cockpit.support.security.usercontext.UserDirectoryService;
import io.vanillabp.cockpit.users.model.PersonAndGroupApiMapper;
import io.vanillabp.cockpit.users.model.PersonAndGroupMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The two mappers the library asks for. Both take their people from the user directory of the
 * library, which reads the users and groups of the Keycloak realm. So the login and the directory
 * always name a user with the same id.
 */
@Configuration
public class UserMappersConfiguration {

    @Bean
    public PersonAndGroupApiMapper personAndGroupApiMapper(final UserDirectoryService people) {
        return new PersonAndGroupsOfTheApi(people);
    }

    @Bean
    public PersonAndGroupMapper personAndGroupMapper(final UserDirectoryService people) {
        return new PersonAndGroupsOfTheStore(people);
    }

}
