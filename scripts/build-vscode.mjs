import * as esbuild from 'esbuild';

await esbuild.build({
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode'],
  entryPoints: ['vscode/src/extension.ts'],
  outfile: 'vscode/dist/extension.js',
});
console.log('✅  Build complete: vscode/dist/extension.js');
