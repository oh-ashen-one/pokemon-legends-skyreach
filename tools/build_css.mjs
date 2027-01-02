// Converts design units (1u = 1px at 1280x720) in src/ui.src.css to scaled CSS in src/ui.css.
import fs from 'node:fs';
const src = fs.readFileSync('src/ui.src.css', 'utf8') + '\n' + fs.readFileSync('src/gfx6.src.css', 'utf8');
const out = src.replace(/(?<![\w#.])(-?(?:\d+\.?\d*|\.\d+))u\b/g, (_, n) => `calc(var(--u)*${n})`);
fs.writeFileSync('src/ui.css', '/* Generated from src/ui.src.css by `node tools/build_css.mjs`. 1 unit (--u) = 1px at 1280x720. */\n' + out);
