// Small functions that several files use. This file is loaded first.

// ---------- answers ----------
// Macaulay2 and our own code return answers as objects { t: type, … }. answer() in macaulay2.js draws them.
const texAnswer = v => ({ t: 'tex', v: String(v) });
const boolAnswer = v => ({ t: 'bool', v });
// an answer that can become an object of the page: make() gives its definition
const objectAnswer = (kind, tex, make) => ({ t: 'obj', kind, tex, make });
// the name of an object in LaTeX
const nameOf = o => nameTex(o.name);

// ---------- numbers and lists ----------
const range = n => Array.from({ length: n }, (_, i) => i); // 0, 1, …, n - 1
const bigAbs = x => (x < 0n ? -x : x);
const bigGcd = (a, b) => {
  a = bigAbs(a);
  b = bigAbs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
const binomial = (n, k) => {
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
};

// ---------- exponents of monomials ----------
const exponentLcm = (a, b) => a.map((x, i) => Math.max(x, b[i]));
const exponentDivides = (a, b) => a.every((x, i) => x <= b[i]);

// ---------- vectors in space ----------
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const multiply3 = (A, B) => A.map(r => range(3).map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));

// ---------- drawing ----------
// an SVG element with attributes and children
const svgNode = (tag, attributes = {}, ...children) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const name in attributes) e.setAttribute(name, attributes[name]);
  e.append(...children);
  return e;
};
