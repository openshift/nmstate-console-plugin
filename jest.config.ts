import { pathsToModuleNameMapper } from 'ts-jest';
import { readConfigFile, sys } from 'typescript';

import type { Config } from '@jest/types';

const { config: tsconfig } = readConfigFile('./tsconfig.json', sys.readFile);
const { compilerOptions } = tsconfig;

const pathMapper = pathsToModuleNameMapper(compilerOptions.paths, {
  prefix: '<rootDir>/',
});

const styleMapper = {
  '\\.(css|less|scss)$': '<rootDir>/src/__mocks__/styleMock.cjs',
};

const cjsTransform: Config.InitialOptions['transform'] = {
  '^.+\\.[t|j]sx?$': [
    'ts-jest',
    { tsconfig: { ...compilerOptions, module: 'commonjs', moduleResolution: 'node' } },
  ],
};

const shared: Config.InitialOptions = {
  testEnvironment: 'jest-environment-jsdom',
  modulePaths: ['<rootDir>'],
  moduleFileExtensions: ['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'],
};

// Sync object
const config: Config.InitialOptions = {
  // Whole-source coverage: include every production file even if a suite never imports it.
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.{test,spec}.{ts,tsx}',
    '!src/**/__mocks__/**',
    '!src/**/*.d.ts',
    '!src/nmstate-types/**',
    '!src/webpack/**',
  ],
  projects: [
    {
      ...shared,
      displayName: 'unit',
      preset: 'ts-jest',
      testMatch: [
        '<rootDir>/src/**/*.{test,spec}.{js,jsx,ts,tsx}',
        '!**/*.integration.test.{js,jsx,ts,tsx}',
      ],
      moduleNameMapper: {
        '\\.svg$': '<rootDir>/src/__mocks__/dummy.ts',
        '@console/*': '<rootDir>/src/__mocks__/dummy.ts',
        '@openshift-console/*': '<rootDir>/src/__mocks__/dummy.ts',
        ...styleMapper,
        ...pathMapper,
      },
      // Real translations: `t` interpolates and pluralizes like the console does.
      setupFiles: ['<rootDir>/src/__mocks__/i18n.ts'],
      transform: cjsTransform,
      transformIgnorePatterns: [
        // Packages that ship untranspiled sources must be transpiled to CJS for this project.
        '<rootDir>/node_modules/(?!(@patternfly|@openshift-console\\S*?|@kubevirt-ui)/.*)',
      ],
    },
    {
      ...shared,
      displayName: 'integration',
      // jsdom drops the Node globals MSW needs (fetch, Response, TextEncoder, MessagePort).
      testEnvironment: 'jest-fixed-jsdom',
      testMatch: ['<rootDir>/src/**/*.integration.test.{js,jsx,ts,tsx}'],
      setupFilesAfterEnv: ['<rootDir>/src/__mocks__/integration/setup.ts'],
      // msw 3 and its dependencies are ESM-only; the project runs under Jest's ESM runtime.
      extensionsToTreatAsEsm: ['.ts', '.tsx'],
      transform: {
        '^.+\\.[t|j]sx?$': [
          'ts-jest',
          {
            useESM: true,
            tsconfig: {
              ...compilerOptions,
              module: 'esnext',
              // package.json "exports" (e.g. msw/node) need a modern resolver.
              moduleResolution: 'node16',
            },
          },
        ],
      },
      transformIgnorePatterns: [
        '<rootDir>/node_modules/(?!(@patternfly|@openshift-console\\S*?|@kubevirt-ui)/.*)',
      ],
      // jsdom supplies neither `setImmediate` nor a JSON import attribute on its own.
      setupFiles: [
        '<rootDir>/src/__mocks__/integration/nodeGlobals.ts',
        '<rootDir>/src/__mocks__/integration/i18n.ts',
      ],
      moduleNameMapper: {
        // Images import as URL strings (`<img src={illustration} />`), as webpack does.
        '\\.svg$': '<rootDir>/src/__mocks__/integration/svg.ts',
        // Specific SDK doubles must precede the `@openshift-console/*` catch-all.
        '^@openshift-console/dynamic-plugin-sdk-internal$':
          '<rootDir>/src/__mocks__/integration/dynamic-plugin-sdk-internal.ts',
        // Components talk to the network through the SDK; the double issues real
        // console-proxy requests so MSW can answer them.
        '^@openshift-console/dynamic-plugin-sdk$':
          '<rootDir>/src/__mocks__/integration/dynamic-plugin-sdk.tsx',
        // release-4.16 still imports history helpers from react-router-dom; newer
        // branches use react-router / v5-compat. Map all three to the same double.
        '^react-router-dom-v5-compat$': '<rootDir>/src/__mocks__/integration/react-router.tsx',
        '^react-router-dom$': '<rootDir>/src/__mocks__/integration/react-router.tsx',
        '^react-router$': '<rootDir>/src/__mocks__/integration/react-router.tsx',
        // PF4 Modal's focus-trap needs real tabbable layout; jsdom cannot satisfy it.
        '^focus-trap$': '<rootDir>/src/__mocks__/integration/focus-trap.ts',
        '@console/*': '<rootDir>/src/__mocks__/dummy.ts',
        '@openshift-console/*': '<rootDir>/src/__mocks__/dummy.ts',
        // styleMapper's CJS stub must win over any ESM mock: PatternFly require()s
        // stylesheets and a require(esm) cycle is rejected under the ESM Jest runtime.
        ...styleMapper,
        ...pathMapper,
      },
    },
  ],
};
export default config;
