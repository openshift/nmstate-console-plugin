/* eslint-disable @typescript-eslint/no-namespace */
/// <reference types="cypress" />

import { KUBEADMIN_IDP, KUBEADMIN_USERNAME } from './constants';

declare global {
  namespace Cypress {
    interface Chainable {
      login(provider?: string, username?: string, password?: string): Chainable<void>;
      logout(): Chainable<void>;
      visitPolicyList(): Chainable<void>;
      byTestID(
        selector: string,
        options?: Partial<Cypress.Loggable & Cypress.Timeoutable>,
      ): Chainable;
      byLegacyTestID(selector: string): Chainable;
    }
  }
}

const submitButton = 'button[type=submit]';
const shellReadyTimeout = 2 * 60 * 1000;

const openNetworkingNav = () => {
  cy.contains('li[data-test="nav"]', 'Networking').click();
};

Cypress.Commands.add('login', (provider?: string, username?: string, password?: string) => {
  // Check if auth is disabled (for a local development environment).

  cy.visit(''); // visits baseUrl which is set in plugins.js
  cy.window().then((win: any) => {
    if (win.SERVER_FLAGS?.authDisabled) {
      cy.task('log', '  skipping login, console is running with auth disabled');
      return;
    }

    cy.clearCookie('openshift-session-token');

    const idp = provider || KUBEADMIN_IDP;

    cy.get('.pf-c-login__main-body').should('be.visible');

    cy.get('body').then(($body) => {
      if ($body.text().includes(idp)) {
        cy.contains(idp).should('be.visible').click();
      }
    });

    cy.get('#inputUsername').type(username || KUBEADMIN_USERNAME);
    cy.get('#inputPassword').type(password || Cypress.env('KUBEADMIN_PASSWORD'), { log: false });
    cy.get(submitButton).click();

    cy.url({ timeout: shellReadyTimeout }).should('include', 'console-openshift-console');
    cy.byTestID('user-dropdown', { timeout: shellReadyTimeout }).should('be.visible');
  });
});

Cypress.Commands.add('logout', () => {
  // Check if auth is disabled (for a local development environment).
  cy.window().then((win: any) => {
    if (win.SERVER_FLAGS?.authDisabled) {
      cy.task('log', '  skipping logout, console is running with auth disabled');
      return;
    }
    cy.task('log', '  Logging out');
    cy.byTestID('user-dropdown').click();
    cy.byTestID('log-out').should('be.visible');
    cy.byTestID('log-out').click({ force: true });
    cy.byLegacyTestID('login').should('be.visible');
  });
});

Cypress.Commands.add('visitPolicyList', () => {
  openNetworkingNav();
  cy.get('[data-test-id="policy-nav-list"]').click();
  cy.contains('h1', 'NodeNetworkConfigurationPolicy').should('be.visible');
});

Cypress.Commands.add('byTestID', (selector, options) =>
  cy.get(`[data-test="${selector}"]`, options),
);

Cypress.Commands.add('byLegacyTestID', (selector) => cy.get(`[data-test-id="${selector}"]`));
