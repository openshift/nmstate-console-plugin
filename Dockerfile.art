# Builder container
FROM registry.ci.openshift.org/ocp/builder:rhel-8-openshift-nodejs16-base-4.13.art AS build

# Copy app source
COPY . /opt/app-root/src/app
WORKDIR /opt/app-root/src/app

USER 0
ENV NODE_ENV=production
ENV CYPRESS_INSTALL_BINARY=0
RUN npm clean-install --ignore-scripts --no-audit && npm run build

# Web server container
FROM registry.ci.openshift.org/ocp/4.13:base

ENV NGINX_VERSION=1.20
RUN yum -y module enable nginx:$NGINX_VERSION && \
    INSTALL_PKGS="nginx" && \
    yum install -y --setopt=tsflags=nodocs $INSTALL_PKGS && \
    rpm -V $INSTALL_PKGS && \
    yum -y clean all --enablerepo='*' && \
    chown -R 1001:0 /var/lib/nginx /var/log/nginx /run && \
    chmod -R ug+rwX /var/lib/nginx /var/log/nginx /run

# Use none-root user
USER 1001

COPY --from=build /opt/app-root/src/app/dist /opt/app-root/src

# Run the server
CMD nginx -g "daemon off;"
