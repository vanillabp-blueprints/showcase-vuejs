package com.acme.cockpit.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

/** A browser that went away, for example a closed tab with an open update stream, is no error. */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ClientWentAway {

    private static final Logger log = LoggerFactory.getLogger(ClientWentAway.class);

    @ExceptionHandler(AsyncRequestNotUsableException.class)
    void ignore(final AsyncRequestNotUsableException clientIsGone) {
        log.debug("The client went away: {}", clientIsGone.getMessage());
    }

}
