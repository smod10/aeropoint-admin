import DOMPurify from 'dompurify';

const unsafeCharacters = (value: string) => Array.from(value).some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127 || char === '\\');
function safeUrl(value: string, image: boolean): boolean {
  if (!value || unsafeCharacters(value)) return false;
  if (image && /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(value)) return true;
  if (/^\/(?!\/)/.test(value)) return true;
  if (!image && value.startsWith('#')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' || (!image && url.protocol === 'mailto:');
  } catch {
    return false;
  }
}
export const safeBlogImageUrl = (value: string) => safeUrl(value, true) ? value : '';

DOMPurify.addHook('afterSanitizeAttributes', node => {
  if (!(node instanceof Element)) return;
  if (node.hasAttribute('href') && (node.tagName !== 'A' || !safeUrl(node.getAttribute('href') ?? '', false))) node.removeAttribute('href');
  if (node.hasAttribute('src') && (node.tagName !== 'IMG' || !safeUrl(node.getAttribute('src') ?? '', true))) node.removeAttribute('src');
});

export function sanitizeBlogBody(body: string): string {
  return DOMPurify.sanitize(body, {
    ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'a', 'strong', 'b', 'em', 'i', 'img', 'blockquote'],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}
