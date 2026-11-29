import { defineConfig, devices } from '@playwright/test';

const gl = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };

export default defineConfig({
  testDir: 'e2e',
  timeout: 240_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'pc', use: { viewport: { width: 1600, height: 900 }, launchOptions: gl } },
    {
      name: 'movil',
      use: {
        ...devices['Pixel 7 landscape'],
        viewport: { width: 844, height: 390 },
        hasTouch: true,
        isMobile: true,
        launchOptions: gl,
      },
    },
    {
      name: 'iphone',
      testMatch: /(movil-safari|impacto|pantallas|mitades|memoria|game|respaldo|salto|escudo|obstaculos|joystick|burlas).spec.ts/,
      use: { ...devices['iPhone 14 landscape'] },
    },
    {
      // Android de gama baja: pantalla chica y, en las pruebas que lo piden, CPU limitada con CDP
      name: 'android-baja',
      testMatch: /(memoria|game).spec.ts/,
      use: { ...devices['Moto G4 landscape'], hasTouch: true, isMobile: true, launchOptions: gl },
    },
    {
      name: 'android-2',
      testMatch: /(memoria|game).spec.ts/,
      use: { ...devices['Galaxy S9+ landscape'], hasTouch: true, isMobile: true, launchOptions: gl },
    },
    {
      name: 'ipad',
      testMatch: /(movil-safari|impacto|pantallas).spec.ts/,
      use: { ...devices['iPad (gen 7) landscape'] },
    },
  ],
});
