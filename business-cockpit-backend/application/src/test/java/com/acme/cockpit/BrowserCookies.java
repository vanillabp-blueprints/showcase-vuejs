package com.acme.cockpit;

import java.io.IOException;
import java.net.CookieManager;
import java.net.URI;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Keeps cookies like a browser does. A browser sends a cookie marked {@code Secure} to
 * {@code http://localhost} as well. The {@link CookieManager} of Java sends it to {@code https} only.
 * Keycloak marks its cookies this way when it is asked at {@code localhost}, which is where
 * Testcontainers offers it on most machines. The login would then end with "cookie not found".
 */
public class BrowserCookies extends CookieManager {

    @Override
    public void put(final URI uri, final Map<String, List<String>> headers) throws IOException {
        final var withoutSecure = new HashMap<String, List<String>>();
        headers.forEach((name, values) -> withoutSecure.put(name, "set-cookie".equalsIgnoreCase(name)
            ? values.stream().map(cookie -> cookie.replaceAll("(?i);\\s*secure(?=;|$)", "")).toList()
            : values));
        super.put(uri, withoutSecure);
    }

}
