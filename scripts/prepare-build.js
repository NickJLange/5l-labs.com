const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

console.log('Preparing post metadata and optional embedding assets...');
execFileSync(process.execPath, [path.join(__dirname, 'generate-latest-post.js')], {
    stdio: 'inherit',
});

const sourceDir = path.resolve(__dirname, '../embeddings');
const destDir = path.resolve(__dirname, '../static/embeddings');

// This directory is generated, never an input. Warm and fresh builds must agree.
fs.rmSync(destDir, { recursive: true, force: true });
if (fs.existsSync(sourceDir) && fs.readdirSync(sourceDir).length > 0) {
    // Resolve a symlinked checkout so the copy lands as real files and the
    // .git filter still applies to its contents.
    fs.cpSync(fs.realpathSync(sourceDir), destDir, {
        recursive: true,
        filter: src => !path.basename(src).startsWith('.git'),
    });
    console.log('Optional embedding assets copied.');
} else {
    console.log('No embedding checkout; building the website without embedding assets.');
}
