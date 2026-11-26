FROM nginx:1.27.3-alpine
COPY packages/ui/dist /usr/share/nginx/html
COPY docker/nginx/default.conf.template /etc/nginx/templates/default.conf.template
