package com.acme.cockpit.security;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

/** Proves BE-034: a client which went away writes no error and no warning, only a line at DEBUG. */
class ClientWentAwayTest {

    private final Logger logOfTheAdvice = (Logger) LoggerFactory.getLogger(ClientWentAway.class);
    private final ListAppender<ILoggingEvent> lines = new ListAppender<>();
    private Level levelBefore;

    @BeforeEach
    void listenToTheLog() {
        levelBefore = logOfTheAdvice.getLevel();
        logOfTheAdvice.setLevel(Level.DEBUG);
        lines.start();
        logOfTheAdvice.addAppender(lines);
    }

    @AfterEach
    void stopListening() {
        logOfTheAdvice.detachAppender(lines);
        logOfTheAdvice.setLevel(levelBefore);
    }

    @Test
    void aClientWhichWentAwayIsLoggedAtDebugOnly() {
        new ClientWentAway().ignore(new AsyncRequestNotUsableException("Broken pipe"));

        assertThat(lines.list)
            .singleElement()
            .satisfies(line -> {
                assertThat(line.getLevel()).isEqualTo(Level.DEBUG);
                assertThat(line.getFormattedMessage()).contains("Broken pipe");
            });
    }

}
