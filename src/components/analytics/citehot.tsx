// CiteHot visit counter (citehot.com): which AI assistants send people here,
// and to which pages. It sends the page's path, its utm_/ref tags and the
// site the visitor came from; no cookies, and nothing else from the URL.
// The key is public and only counts pages on curvg.com. Rendered as a native
// <script> so it is in the served HTML, where CiteHot checks for it.
const SITE_KEY = '262e9956-a791-4320-abaf-189eaa19204e';

export function CiteHot() {
  if (!import.meta.env.PROD) return null;
  return (
    <script
      src="https://citehot.com/t.js"
      data-t={SITE_KEY}
      data-exclude="*/admin*, */settings*"
      async
    />
  );
}
