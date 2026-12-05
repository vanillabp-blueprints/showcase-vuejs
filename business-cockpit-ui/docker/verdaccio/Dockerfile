# Verdaccio with the plugin of the user's config (auth-memory). The plain image does not ship it.
FROM verdaccio/verdaccio:7.1.0
USER root
RUN npm install --global --prefix /verdaccio/plugins-install verdaccio-auth-memory@13.1.7 \
 && mkdir -p /verdaccio/plugins \
 && ln -s /verdaccio/plugins-install/lib/node_modules/verdaccio-auth-memory /verdaccio/plugins/verdaccio-auth-memory \
 && chown -R 10001:65533 /verdaccio/plugins-install /verdaccio/plugins
USER 10001
