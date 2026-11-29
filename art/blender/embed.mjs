// Puts the rendered pictures into src/renderart.js, so that the game stays one file.
// Usage: node art/blender/embed.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const names = ['boiler-body', 'boiler-flames', 'boiler-grate', 'boiler-needle'];
const rows = names.map((n) => `  '${n}': 'data:image/webp;base64,${fs.readFileSync(path.join(here, `${n}.webp`)).toString('base64')}',`);
fs.writeFileSync(path.join(here, '../../src/renderart.js'), `// Made by art/blender/embed.mjs from the Blender renders. Do not edit by hand.\nexport const RENDERS = {\n${rows.join('\n')}\n};\n`);
console.log(`src/renderart.js ${(fs.statSync(path.join(here, '../../src/renderart.js')).size / 1024).toFixed(0)} KB`);
