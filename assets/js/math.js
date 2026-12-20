// Math rendering via KaTeX, loaded only once a page with math is shown.

const KATEX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.4/';
const KATEX_STYLESHEET = {
  path: 'katex.min.css',
  integrity:
      'sha512-mQwom8Ns4op+H29oDkD/LXO/OsXPvCFfkgZkFAVrhhePzRLU8NUI3Nkm43NhWUSmj3p5Cca2HTEkMQmXQRwDQQ==',
};
// Listed in dependency order.
const KATEX_SCRIPTS = [
  {
    path: 'katex.min.js',
    integrity:
        'sha512-sHSNLECRJSK+BFs7E8DiFc6pf6n90bLI85Emiw1jhreduZhK3VXgq9l4kAt9eTIHYAcuQBKHL01QKs4/3Xgl8g==',
  },
  {
    path: 'contrib/auto-render.min.js',
    integrity:
        'sha512-iWiuBS5nt6r60fCz26Nd0Zqe0nbk1ZTIQbl3Kv7kYsX+yKMUFHzjaH2+AnM6vp2Xs+gNmaBAVWJjSmuPw76Efg==',
  },
];
const DELIMITERS = [
  {left: '$$', right: '$$', display: true},
  {left: '\\[', right: '\\]', display: true},
  {left: '$', right: '$', display: false},
  {left: '\\(', right: '\\)', display: false},
];

let katexLoad = null;

// Adds a stylesheet or script to the page, resolving once it has loaded.
function loadAsset(element, urlAttribute, asset) {
  element[urlAttribute] = KATEX_URL + asset.path;
  element.integrity = asset.integrity;
  element.crossOrigin = 'anonymous';
  element.referrerPolicy = 'no-referrer';
  return new Promise((resolve, reject) => {
    element.addEventListener('load', resolve);
    element.addEventListener('error', reject);
    document.head.appendChild(element);
  });
}

// Fetches KaTeX the first time it is needed, so that visitors who never open a
// page with math don't download it.
function loadKatex() {
  if (!katexLoad) {
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    const loads = [loadAsset(stylesheet, 'href', KATEX_STYLESHEET)];
    for (const asset of KATEX_SCRIPTS) {
      const script = document.createElement('script');
      // Injected scripts run in whatever order they arrive unless told
      // otherwise, and auto-render depends on the core library.
      script.async = false;
      loads.push(loadAsset(script, 'src', asset));
    }
    katexLoad = Promise.all(loads);
  }
  return katexLoad;
}

// Renders math on pages that opt in. Must be called on load and after every
// smoothState navigation.
export function maybeInitMath() {
  const mathRoot = document.querySelector('[data-math]');
  if (!mathRoot) {
    return;
  }
  loadKatex()
      .then(() => renderMathInElement(mathRoot, {delimiters: DELIMITERS}))
      .catch((ex) => console.warn('Failed to render math', ex));
}
