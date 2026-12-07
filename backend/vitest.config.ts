import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/main.ts',
        'src/**/*.module.ts',
        'src/**/ticket.types.ts',
        'src/**/users.types.ts',
        'src/**/macros.types.ts',
        'src/**/routing.types.ts',
        'src/**/notifications.types.ts',
        'src/**/analytics.types.ts',
        // NestJS GraphQL decorators: class bodies are metadata declarations
        // executed by the Nest factory, not by unit tests.
        'src/auth/auth.resolver.ts',
        'src/tickets/tickets.resolver.ts',
        'src/permissions/permissions.resolver.ts',
        'src/users/users.resolver.ts',
        'src/macros/macros.resolver.ts',
        'src/routing/routing.resolver.ts',
        'src/notifications/notifications.resolver.ts',
        'src/analytics/analytics.resolver.ts',
      ],
      thresholds: {
        lines: 90,
        functions: 90,
        statements: 90,
        branches: 80,
      },
    },
  },
});