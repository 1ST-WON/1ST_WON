FROM nginx:1.28-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=issuer-dist /dist/ /usr/share/nginx/html/issuer/
COPY --from=broker-dist /dist/ /usr/share/nginx/html/broker/
COPY --from=mts-dist /dist/ /usr/share/nginx/html/mts/
