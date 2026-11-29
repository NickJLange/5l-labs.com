const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');

// Single source of truth for area labels — shared with src/config/homepage.js
// blog-misc is intentionally excluded: no registered routeBasePath in docusaurus.config.js.
const AREA_LABELS = require('../src/config/areas.json');
const BLOG_DIRS = Object.keys(AREA_LABELS);

const LATEST_OUTPUT = path.join(__dirname, '../src/generated/latest-post.json');
const ALL_OUTPUT    = path.join(__dirname, '../src/generated/all-posts.json');

// Strings ending in Z or a ±HH:MM/±HHMM offset already carry a timezone.
const HAS_TIMEZONE_RE = /(?:Z|[+-]\d{2}:?\d{2})$/;
// Docusaurus converts quoted "true"/"false" front-matter strings to booleans;
// mirror that so draft: "false" stays public.
const isFlagged = value => value === true || value === 'true';

// Supports both <!-- truncate --> (.md) and {/* truncate */} (.mdx)
const TRUNCATE_RE    = /(?:<!-- truncate -->|\{\/\* truncate \*\/\})[\s\S]*$/;
// ⚡ Bolt Perf: Combine independent regex replacements to reduce string passes. Line-start dependent regexes are kept separate to prevent nesting regressions.
const COMBINED_REMOVE_RE = new RegExp([
    '<[^>]*>',
    '!\\[(.*?)\\]\\(.*?\\)',
    '```[\\s\\S]*?```'
].join('|'), 'g');
const LINKS_RE       = /\[(.*?)\]\(.*?\)/g;
const HEADINGS_RE    = /^#+\s+/gm;
const BLOCKQUOTES_RE = /^>\s+/gm;
const INLINE_CODE_RE = /`([^`]+)`/g;
const LIST_ITEMS_RE  = /^[\*\-\+]\s+/gm;   // must run before BOLD_ITALIC_RE
const BOLD_ITALIC_RE = /[*_]{1,3}(.*?)[*_]{1,3}/g;
const HR_RE          = /^-{3,}$/gm;
const NEWLINES_RE    = /\n+/g;

function stripMarkdown(markdown) {
    if (!markdown) return '';
    return markdown
        .replace(TRUNCATE_RE, '')
        .replace(COMBINED_REMOVE_RE, '')
        .replace(LINKS_RE, '$1')
        .replace(HEADINGS_RE, '')
        .replace(BLOCKQUOTES_RE, '')
        .replace(INLINE_CODE_RE, '$1')
        .replace(LIST_ITEMS_RE, '')
        .replace(BOLD_ITALIC_RE, '$1')
        .replace(HR_RE, '')
        .replace(NEWLINES_RE, ' ')
        .trim();
}

function getAllPosts() {
    const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})/;
    const posts = [];

    BLOG_DIRS.forEach(dir => {
        const dirPath = path.join(__dirname, '..', dir);
        if (!fs.existsSync(dirPath)) return;

        const routeBase = dir.replace('blog-', '');
        const area = AREA_LABELS[dir];

        fs.readdirSync(dirPath).forEach(file => {
            if (!file.endsWith('.md') && !file.endsWith('.mdx')) return;

            const match = file.match(DATE_REGEX);
            const raw = fs.readFileSync(path.join(dirPath, file), 'utf-8');
            const { data, content: markdownContent } = matter(raw);

            // Homepage/archive are public discovery surfaces, including in previews.
            if (isFlagged(data.draft) || isFlagged(data.unlisted)) return;
            if (!match && !data.date) return;
            // Docusaurus treats timezone-less publication dates as UTC, independent of host TZ.
            const date = new Date(
                typeof data.date === 'string'
                    ? (HAS_TIMEZONE_RE.test(data.date) ? data.date : `${data.date}Z`)
                    : data.date ?? `${match[0]}Z`,
            );
            if (Number.isNaN(date.getTime())) {
                throw new Error(`Invalid publication date in ${dir}/${file}`);
            }
            const dateLabel = date.toISOString().slice(0, 10);

            const slug = data.slug ||
                file.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.(md|mdx)$/, '');

            // Docusaurus derives the default route from the filename, not front-matter date.
            const defaultSlug = match ? `${match[0].replace(/-/g, '/')}/${slug}` : slug;
            const url = data.slug
                ? `/${routeBase}/${String(data.slug).replace(/^\/+/, '')}`
                : `/${routeBase}/${defaultSlug}`;

            let excerpt = data.description || stripMarkdown(markdownContent);
            if (excerpt.length > 550) excerpt = excerpt.substring(0, 550) + '...';

            posts.push({
                date:      date.toISOString(),
                dateLabel,
                title:     data.title || slug,
                area,
                type:      data.type || 'writing',
                url,
                excerpt,
            });
        });
    });

    return posts.sort((a, b) => new Date(b.date) - new Date(a.date));
}

const allPosts = getAllPosts();

fs.mkdirSync(path.dirname(ALL_OUTPUT), { recursive: true });
fs.writeFileSync(ALL_OUTPUT, JSON.stringify(allPosts, null, 2));
console.log(`All posts generated: ${allPosts.length} entries`);

if (allPosts.length) {
    const latest = allPosts[0];
    fs.writeFileSync(LATEST_OUTPUT, JSON.stringify({
        date:    latest.date,
        title:   latest.title,
        content: latest.excerpt,
        url:     latest.url,
    }, null, 2));
    console.log(`Latest post generated: ${latest.title}`);
} else {
    fs.writeFileSync(LATEST_OUTPUT, JSON.stringify({}, null, 2));
}
