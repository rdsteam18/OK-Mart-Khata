// Netlify runs this on every deploy. A changed app asset changes the worker
// import and cache key even if nobody remembers to manually bump a version.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
function listFiles(directory, relative = '') {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const path = join(relative, entry.name);
        return entry.isDirectory() ? listFiles(join(directory, entry.name), path) : [path];
    });
}
const files = [
    ...readdirSync(root).filter(name => name.endsWith('.html')),
    'manifest.json', 'service-worker.js', 'app-update.js', 'app-update.css',
    ...['js', 'css', 'assets'].flatMap(dir => listFiles(join(root, dir), dir))
].sort();
const hash = createHash('sha256');
for (const file of files) {
    hash.update(file + '\0').update(readFileSync(join(root, file))).update('\0');
}
const version = hash.digest('hex').slice(0, 20);
writeFileSync(join(root, 'app-release.js'), 'self.OK_MART_RELEASE = ' + JSON.stringify(version) + ';\n');
console.log('OK Mart app release: ' + version);
