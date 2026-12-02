# Builder container
FROM registry.ci.openshift.org/ocp/builder:rhel-8-openshift-nodejs16-base-4.13.art AS build

# Copy app source
COPY . /opt/app-root/src/app
WORKDIR /opt/app-root/src/app

# Run install as supper tux
USER 0
ENV NODE_ENV=production
RUN npm ci && npm run build

# Web server container
FROM registry.access.redhat.com/ubi9/nginx-120

# Use none-root user
USER 1001

COPY --from=build /opt/app-root/src/app/dist /opt/app-root/src

# Run the server
CMD nginx -g "daemon off;"
