FROM nginx:1.28-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=issuer-dist:build /dist/ /usr/share/nginx/html/issuer/
COPY --from=broker-dist:build /dist/ /usr/share/nginx/html/broker/
COPY --from=mts-dist:build /dist/ /usr/share/nginx/html/mts/
