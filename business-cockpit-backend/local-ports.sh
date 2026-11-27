# Source this file before starting the local stack: `. ./local-ports.sh`
# In a dev container the browser outside reaches a service at its port plus HOST_PORTOFFSET.
# The login redirects the browser to Keycloak, so these ports must be the same for the
# browser and for the backend; the services below take them from here.
offset=${HOST_PORTOFFSET:-0}
export KEYCLOAK_PORT=$((8180 + offset))
export COCKPIT_PORT=$((8080 + offset))
export UI_DEV_SERVER_PORT=$((5173 + offset))
