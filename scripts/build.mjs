import { build } from 'vite';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');

async function buildExtension() {
  console.log('[LeetForces] Building extension pages (workspace, popup, folder-picker)...');
  await build({
    root,
    configFile: resolve(root, 'vite.config.ts'),
  });

  const scripts = [
    { name: 'background', entry: 'src/background/background.ts', out: 'background.js', format: 'es' },
    { name: 'earlyCloak', entry: 'src/content/earlyCloak.ts', out: 'early-cloak.js', format: 'iife' },
    { name: 'content', entry: 'src/content/content.ts', out: 'content.js', format: 'iife' },
    { name: 'problemsetContent', entry: 'src/content/problemsetContent.ts', out: 'problemset-content.js', format: 'iife' },
    { name: 'contestsContent', entry: 'src/content/contestsContent.ts', out: 'contests-content.js', format: 'iife' },
    { name: 'profileContent', entry: 'src/content/profileContent.ts', out: 'profile-content.js', format: 'iife' },
    { name: 'portalContent', entry: 'src/content/portalContent.ts', out: 'portal-content.js', format: 'iife' },
    { name: 'cfGlobalTheme', entry: 'src/content/cfGlobalTheme.ts', out: 'cf-global-theme.js', format: 'iife' },
    { name: 'submissionContent', entry: 'src/content/submissionContent.ts', out: 'submission-content.js', format: 'iife' },
    { name: 'pageBridge', entry: 'src/content/pageBridge.ts', out: 'page-bridge.js', format: 'iife' },
  ];

  for (const s of scripts) {
    console.log(`[LeetForces] Building ${s.name} -> dist/${s.out}...`);
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      build: {
        outDir: dist,
        emptyOutDir: false,
        target: 'es2022',
        minify: true,
        lib: {
          entry: resolve(root, s.entry),
          name: `LeetForces_${s.name}`,
          formats: [s.format],
          fileName: () => s.out,
        },
        rollupOptions: {
          output: {
            inlineDynamicImports: true,
          },
        },
      },
    });
  }

  console.log('[LeetForces] Copying manifest, global CSS, and icons...');
  cpSync(resolve(root, 'public/manifest.json'), resolve(dist, 'manifest.json'));
  cpSync(resolve(root, 'src/styles/cf-global.css'), resolve(dist, 'cf-global.css'));
  const iconsSrc = resolve(root, 'public/icons');
  if (existsSync(iconsSrc)) {
    mkdirSync(resolve(dist, 'icons'), { recursive: true });
    cpSync(iconsSrc, resolve(dist, 'icons'), { recursive: true });
  }

  console.log('[LeetForces] Build complete -> dist/');
}

buildExtension().catch((err) => {
  console.error('[LeetForces] Build failed:', err);
  process.exit(1);
});
