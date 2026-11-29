const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), '5l-build-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const dir of ['scripts', 'src/config', 'blog-self-hosted-iot']) {
        fs.mkdirSync(path.join(root, dir), { recursive: true });
    }
    for (const file of ['prepare-build.js', 'generate-latest-post.js']) {
        fs.copyFileSync(path.join(__dirname, file), path.join(root, 'scripts', file));
    }
    fs.copyFileSync(path.join(__dirname, '../src/config/areas.json'), path.join(root, 'src/config/areas.json'));
    const write = (file, content) => {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), content);
    };
    const run = () => execFileSync(process.execPath, [path.join(root, 'scripts/prepare-build.js')], {
        cwd: root,
        env: { ...process.env, TZ: 'America/New_York', NODE_PATH: path.join(__dirname, '../node_modules') },
        stdio: 'pipe',
    });
    const read = file => JSON.parse(fs.readFileSync(path.join(root, 'src/generated', file), 'utf8'));
    return { root, write, run, read };
}

test('public metadata respects publication controls, dates, slugs, and excerpts', t => {
    const { write, run, read } = fixture(t);
    write('blog-self-hosted-iot/2025-01-01-published.md', '---\ntitle: Published\ndate: 2026-05-03\n---\nA **useful** [link](https://example.com).\n<!-- truncate -->\nHidden remainder');
    write('blog-self-hosted-iot/2025-02-01-draft.md', '---\ntitle: Secret draft\ndraft: true\n---\nSecret text');
    write('blog-self-hosted-iot/2025-03-01-unlisted.mdx', '---\ntitle: Unlisted\nunlisted: true\n---\nPrivate excerpt');
    write('blog-self-hosted-iot/2025-04-01-explicit.mdx', '---\ntitle: Explicit slug\nslug: /nested/post\ndescription: Custom excerpt\n---\nBody');
    write('blog-self-hosted-iot/frontmatter-only.md', '---\ntitle: Frontmatter date\ndate: "2024-12-02 23:30:00"\n---\nOlder');
    run();
    const posts = read('all-posts.json');
    assert.deepEqual(posts.map(p => p.title), ['Published', 'Explicit slug', 'Frontmatter date']);
    assert.equal(posts[0].dateLabel, '2026-05-03');
    assert.equal(posts[0].url, '/self-hosted-iot/2025/01/01/published');
    assert.equal(posts[0].excerpt, 'A useful link.');
    assert.equal(posts[1].url, '/self-hosted-iot/nested/post');
    assert.equal(posts[1].excerpt, 'Custom excerpt');
    assert.equal(posts[2].url, '/self-hosted-iot/frontmatter-only');
    assert.equal(posts[2].date, '2024-12-02T23:30:00.000Z');
    assert.deepEqual(read('latest-post.json'), {
        date: '2026-05-03T00:00:00.000Z', title: 'Published',
        content: 'A useful link.', url: '/self-hosted-iot/2025/01/01/published',
    });
});

test('fresh and warm preparation remove stale assets and handle empty content', t => {
    const { root, write, run, read } = fixture(t);
    write('embeddings/keep.embedding.json', '{"vector":[1]}');
    write('embeddings/removed.embedding.json', '{}');
    write('embeddings/.git', 'gitdir: private');
    write('embeddings/topic.git-guide.embedding.json', '{}');
    run();
    assert.deepEqual(read('all-posts.json'), []);
    assert.deepEqual(read('latest-post.json'), {});
    assert.equal(fs.existsSync(path.join(root, 'static/embeddings/.git')), false);
    assert.equal(fs.existsSync(path.join(root, 'static/embeddings/topic.git-guide.embedding.json')), true);
    fs.unlinkSync(path.join(root, 'embeddings/removed.embedding.json'));
    run();
    assert.equal(fs.existsSync(path.join(root, 'static/embeddings/removed.embedding.json')), false);
    assert.equal(fs.readFileSync(path.join(root, 'static/embeddings/keep.embedding.json'), 'utf8'), '{"vector":[1]}');
    fs.rmSync(path.join(root, 'embeddings'), { recursive: true });
    run();
    assert.equal(fs.existsSync(path.join(root, 'static/embeddings')), false);
});
