import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const siteUrl = 'https://campusflowlms.xyz';
const apiUrl = (process.env.VITE_API_URL || 'https://api.campusflowlms.xyz').replace(/\/$/, '');
const today = new Date().toISOString().slice(0, 10);
const distDir = new URL('./dist/', import.meta.url);

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const absoluteMediaUrl = (value) => {
  if (!value) return `${siteUrl}/campusflow-logo.jpg`;
  if (/^https?:\/\//i.test(value)) return value;
  return `${apiUrl}${value.startsWith('/') ? value : `/${value}`}`;
};

async function loadCourses() {
  try {
    const response = await fetch(`${apiUrl}/storefront/courses`, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Course API returned ${response.status}`);
    const payload = await response.json();
    const courses = payload?.data ?? payload;
    return Array.isArray(courses) ? courses.filter((course) => course?.id && course?.courseName) : [];
  } catch (error) {
    console.warn(`[seo] Could not load public courses: ${error.message}`);
    return [];
  }
}

async function loadExistingCourseIds() {
  try {
    const response = await fetch(`${siteUrl}/sitemap.xml`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Existing sitemap returned ${response.status}`);
    const xml = await response.text();
    const ids = [...xml.matchAll(new RegExp(`${siteUrl.replace('.', '\\.')}/courses/([^<]+)`, 'g'))]
      .map((match) => decodeURIComponent(match[1]))
      .filter((id) => id && !id.includes('/'));
    return [...new Set(ids)];
  } catch (error) {
    console.warn(`[seo] Could not preserve existing course URLs: ${error.message}`);
    return [];
  }
}

function sitemapEntry(path, changefreq, priority) {
  return `  <url>\n    <loc>${siteUrl}${path}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
}

function courseSchema(course) {
  const url = `${siteUrl}/courses/${encodeURIComponent(course.id)}`;
  const description = course.description || `Learn ${course.courseName} with CampusFlow LMS in Cambodia.`;
  const price = Number(course.salePrice ?? course.price ?? 0);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Course',
        name: course.courseName,
        description,
        url,
        image: absoluteMediaUrl(course.imageUrl),
        provider: { '@type': 'Organization', name: 'CampusFlow LMS', url: siteUrl },
        inLanguage: ['en', 'km'],
        offers: {
          '@type': 'Offer',
          price: Number.isFinite(price) ? price.toFixed(2) : '0.00',
          priceCurrency: course.currency || 'USD',
          availability: 'https://schema.org/InStock',
          url,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CampusFlow LMS', item: siteUrl },
          { '@type': 'ListItem', position: 2, name: 'Courses', item: `${siteUrl}/courses` },
          { '@type': 'ListItem', position: 3, name: course.courseName, item: url },
        ],
      },
    ],
  };
}

function coursePage(template, course) {
  const title = `${course.courseName} | CampusFlow LMS`;
  const description = course.description || `Learn ${course.courseName} with practical online courses and local teacher support in Cambodia.`;
  const url = `${siteUrl}/courses/${encodeURIComponent(course.id)}`;
  const image = absoluteMediaUrl(course.imageUrl);
  const schema = JSON.stringify(courseSchema(course)).replace(/</g, '\\u003c');
  const fallback = `<main aria-label="${escapeHtml(course.courseName)}"><p>CampusFlow LMS course</p><h1>${escapeHtml(course.courseName)}</h1><p>${escapeHtml(description)}</p><p>Practical online learning in Cambodia with guided lessons, teacher support, assignments, exams, and KHQR payment.</p><nav aria-label="Course links"><a href="/courses">Browse all courses</a><a href="/register">Create a student account</a></nav></main>`;
  return template
    .replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/i, `<meta name="description" content="${escapeHtml(description)}" />`)
    .replace(/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtml(title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeHtml(description)}" />`)
    .replace(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${url}" />`)
    .replace(/<meta property="og:image"[^>]*>/i, `<meta property="og:image" content="${escapeHtml(image)}" />`)
    .replace(/<meta property="og:image:secure_url"[^>]*>/i, `<meta property="og:image:secure_url" content="${escapeHtml(image)}" />`)
    .replace(/<meta property="og:image:type"[^>]*>/i, `<meta property="og:image:type" content="image/jpeg" />`)
    .replace(/<meta property="og:image:width"[^>]*>/i, '<meta property="og:image:width" content="1200" />')
    .replace(/<meta property="og:image:height"[^>]*>/i, '<meta property="og:image:height" content="630" />')
    .replace(/<meta property="og:image:alt"[^>]*>/i, `<meta property="og:image:alt" content="${escapeHtml(title)}" />`)
    .replace(/<meta name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeHtml(title)}" />`)
    .replace(/<meta name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${escapeHtml(description)}" />`)
    .replace(/<meta name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${escapeHtml(image)}" />`)
    .replace(/<meta name="twitter:image:alt"[^>]*>/i, `<meta name="twitter:image:alt" content="${escapeHtml(title)}" />`)
    .replace(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${url}" />`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script type="application/ld+json">${schema}</script>`)
    .replace(/<div id="root">[\s\S]*?<\/div>/i, `<div id="root">${fallback}</div>`);
}

function replaceBrandImage(template, image = `${siteUrl}/campusflow-logo-square.png`) {
  return template
    .replace(/<meta property="og:image"[^>]*>/i, `<meta property="og:image" content="${escapeHtml(image)}" />`)
    .replace(/<meta property="og:image:secure_url"[^>]*>/i, `<meta property="og:image:secure_url" content="${escapeHtml(image)}" />`)
    .replace(/<meta property="og:image:type"[^>]*>/i, '<meta property="og:image:type" content="image/png" />')
    .replace(/<meta property="og:image:width"[^>]*>/i, '<meta property="og:image:width" content="512" />')
    .replace(/<meta property="og:image:height"[^>]*>/i, '<meta property="og:image:height" content="512" />')
    .replace(/<meta property="og:image:alt"[^>]*>/i, '<meta property="og:image:alt" content="CampusFlow LMS logo" />')
    .replace(/<meta name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${escapeHtml(image)}" />`);
}

function courseListingPage(template, courses) {
  const items = courses.map((course) => {
    const url = `/courses/${encodeURIComponent(course.id)}`;
    const description = course.description || `Learn ${course.courseName} with CampusFlow LMS in Cambodia.`;
    return `<li><a href="${url}"><strong>${escapeHtml(course.courseName)}</strong></a><p>${escapeHtml(description)}</p></li>`;
  }).join('');
  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Practical Online Courses in Cambodia',
    description: 'Browse practical online courses with local teachers, assignments, exams, and KHQR payment.',
    url: `${siteUrl}/courses`,
    isPartOf: { '@type': 'WebSite', name: 'CampusFlow LMS', url: siteUrl },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: courses.map((course, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: course.courseName,
        url: `${siteUrl}/courses/${encodeURIComponent(course.id)}`,
      })),
    },
  }).replace(/</g, '\\u003c');
  const fallback = `<main aria-label="CampusFlow courses"><p>CampusFlow LMS</p><h1>Practical Online Courses in Cambodia</h1><p>Browse guided courses with local teachers, assignments, exams, teacher support, and KHQR payment.</p><section><h2>Available courses</h2><ul>${items || '<li><p>New courses are being prepared. Check back soon.</p></li>'}</ul></section><nav aria-label="Course links"><a href="/community">Join the learning community</a><a href="/register">Create a student account</a></nav></main>`;
  return replaceBrandImage(template)
    .replace(/<title>[^<]*<\/title>/i, '<title>Browse Courses | CampusFlow LMS</title>')
    .replace(/<meta name="description"[^>]*>/i, '<meta name="description" content="Browse practical online courses in Cambodia with local teachers, assignments, exams, and KHQR payment." />')
    .replace(/<meta property="og:title"[^>]*>/i, '<meta property="og:title" content="Browse Courses | CampusFlow LMS" />')
    .replace(/<meta property="og:description"[^>]*>/i, '<meta property="og:description" content="Browse practical online courses in Cambodia with local teachers and guided learning support." />')
    .replace(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${siteUrl}/courses" />`)
    .replace(/<meta name="twitter:title"[^>]*>/i, '<meta name="twitter:title" content="Browse Courses | CampusFlow LMS" />')
    .replace(/<meta name="twitter:description"[^>]*>/i, '<meta name="twitter:description" content="Browse practical online courses in Cambodia with local teachers and guided learning support." />')
    .replace(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${siteUrl}/courses" />`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script type="application/ld+json">${schema}</script>`)
    .replace(/<div id="root">[\s\S]*?<\/div>/i, `<div id="root">${fallback}</div>`);
}

function communityPage(template) {
  const title = 'CampusFlow Community | Learn Together';
  const description = 'Join the CampusFlow learning community to discover practical skills, meet learners in Cambodia, and share progress.';
  const url = `${siteUrl}/community`;
  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: title,
        description,
        url,
        isPartOf: { '@type': 'WebSite', name: 'CampusFlow LMS', url: siteUrl },
        about: { '@type': 'EducationalOrganization', name: 'CampusFlow LMS', url: siteUrl },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CampusFlow LMS', item: siteUrl },
          { '@type': 'ListItem', position: 2, name: 'Community', item: url },
        ],
      },
    ],
  }).replace(/</g, '\\u003c');
  const fallback = `<main aria-label="CampusFlow community"><p>CampusFlow LMS learning community</p><h1>Learn together. Go further.</h1><p>${escapeHtml(description)}</p><nav aria-label="Community links"><a href="/courses">Explore practical courses</a><a href="/register">Create a student account</a><a href="/login/student">Sign in to join</a></nav><section><h2>Learn, connect, and grow</h2><p>CampusFlow brings students, teachers, and learners together with practical courses, guided support, assignments, and exams.</p></section></main>`;
  return replaceBrandImage(template)
    .replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/i, `<meta name="description" content="${escapeHtml(description)}" />`)
    .replace(/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtml(title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeHtml(description)}" />`)
    .replace(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${url}" />`)
    .replace(/<meta name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeHtml(title)}" />`)
    .replace(/<meta name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${escapeHtml(description)}" />`)
    .replace(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${url}" />`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, `<script type="application/ld+json">${schema}</script>`)
    .replace(/<div id="root">[\s\S]*?<\/div>/i, `<div id="root">${fallback}</div>`);
}

const courses = await loadCourses();
const fallbackCourseIds = courses.length ? [] : await loadExistingCourseIds();
const fallbackCourses = fallbackCourseIds.map((id) => ({
  id,
  courseName: 'CampusFlow Course',
  description: 'Practical online learning with CampusFlow LMS in Cambodia.',
  imageUrl: null,
}));
const publicCourses = courses.length ? courses : fallbackCourses;
const staticEntries = [
  sitemapEntry('/', 'weekly', '1.0'),
  sitemapEntry('/courses', 'daily', '0.9'),
  sitemapEntry('/community', 'daily', '0.8'),
  sitemapEntry('/about', 'monthly', '0.5'),
  sitemapEntry('/contact', 'monthly', '0.4'),
  sitemapEntry('/lab', 'weekly', '0.7'),
  sitemapEntry('/lab/library', 'weekly', '0.7'),
  sitemapEntry('/templates', 'weekly', '0.6'),
  sitemapEntry('/language-videos', 'weekly', '0.6'),
  sitemapEntry('/plans', 'monthly', '0.5'),
];
const courseEntries = [
  ...courses.map((course) => sitemapEntry(`/courses/${encodeURIComponent(course.id)}`, 'weekly', '0.8')),
  ...fallbackCourseIds.map((id) => sitemapEntry(`/courses/${encodeURIComponent(id)}`, 'weekly', '0.8')),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticEntries, ...courseEntries].join('\n')}\n</urlset>\n`;

await writeFile(new URL('sitemap.xml', distDir), sitemap, 'utf8');

const template = await readFile(new URL('index.html', distDir), 'utf8');
const courseDirectory = new URL('courses/', distDir);
await mkdir(courseDirectory, { recursive: true });
await writeFile(new URL('index.html', courseDirectory), courseListingPage(template, courses), 'utf8');
const communityDirectory = new URL('community/', distDir);
await mkdir(communityDirectory, { recursive: true });
await writeFile(new URL('index.html', communityDirectory), communityPage(template), 'utf8');

if (publicCourses.length) {
  await Promise.all(publicCourses.map(async (course) => {
    const directory = new URL(`courses/${encodeURIComponent(course.id)}/`, distDir);
    await mkdir(directory, { recursive: true });
    await writeFile(new URL('index.html', directory), coursePage(template, course), 'utf8');
  }));
}

console.log(`[seo] Generated ${publicCourses.length} public course pages and ${staticEntries.length + courseEntries.length} sitemap URLs.`);
