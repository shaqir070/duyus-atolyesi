/**
 * everl/core/sexp.js
 * S-expression okuma/yazma.
 *
 * Hem insan tarafından okunabilir bir yedek biçimi hem de
 * araçların (LLM, betik, CLI) makinece çözebileceği bir
 * dosya formatı sağlar.
 *
 *   (everl (version 1) (fact "user.name" "Meric" :conf 0.9))
 *
 * Atomlar: sayı, #t/#f, nil, :anahtar, "dizgi", çıplak sözcük.
 */

const WS = /\s/;
const ATOM_STOP = /[\s()]/;

export function parse(src) {
  let i = 0;
  const n = src.length;

  const skipWs = () => {
    while (i < n && WS.test(src[i])) i++;
  };

  const readString = () => {
    const quote = src[i++];
    let out = '';
    while (i < n && src[i] !== quote) {
      if (src[i] === '\\') {
        const esc = src[i + 1];
        out +=
          esc === 'n' ? '\n' :
          esc === 't' ? '\t' :
          esc === 'r' ? '\r' :
          esc === '\\' ? '\\' :
          esc === '"' ? '"' :
          esc;
        i += 2;
      } else {
        out += src[i++];
      }
    }
    i++; // kapanış tırnağı
    return out;
  };

  const readAtom = () => {
    let out = '';
    while (i < n && !ATOM_STOP.test(src[i])) {
      if (src[i] === '"') {
        out += readString();
      } else {
        out += src[i++];
      }
    }
    return out;
  };

  const read = () => {
    skipWs();
    if (i >= n) throw new SyntaxError('sexp: beklenmeyen dosya sonu');

    if (src[i] === '(') {
      i++;
      const list = [];
      for (;;) {
        skipWs();
        if (i >= n) throw new SyntaxError('sexp: kapanmamış liste');
        if (src[i] === ')') {
          i++;
          return list;
        }
        list.push(read());
      }
    }

    if (src[i] === '"') return readString();

    const atom = readAtom();
    if (atom === '') throw new SyntaxError('sexp: boş atom');
    if (atom === '#t') return true;
    if (atom === '#f') return false;
    if (atom === 'nil') return null;
    if (/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(atom)) return Number(atom);
    if (atom.startsWith(':')) return { kw: atom.slice(1) };
    return atom;
  };

  const value = read();
  skipWs();
  return value;
}

const NEEDS_QUOTE = /[\s()"'\\]|^$/;

function quote(str) {
  return (
    '"' +
    String(str)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t')
      .replace(/\r/g, '\\r') +
    '"'
  );
}

function atom(value) {
  if (value === true) return '#t';
  if (value === false) return '#f';
  if (value === null || value === undefined) return 'nil';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'nil';
  }
  const str = String(value);
  return NEEDS_QUOTE.test(str) ? quote(str) : str;
}

/**
 * @param {*} value
 * @param {{ indent?: number, level?: number }} [opts]
 */
export function stringify(value, opts = {}) {
  const indent = opts.indent ?? 0;
  const level = opts.level ?? 0;

  const isBranch = (v) => Array.isArray(v) && v.some((child) => Array.isArray(child));

  if (Array.isArray(value)) {
    if (value.length === 0) return '()';

    // Yalnızca atom içeren listeler tek satırda kalsın: (version 1)
    if (indent <= 0 || !isBranch(value)) {
      return '(' + value.map((v) => stringify(v, { indent: 0, level: level + 1 })).join(' ') + ')';
    }

    // Başlık sembolü açılış paranteziyle aynı satırda kalır: (facts
    const inner = ' '.repeat(indent * (level + 1));
    const outer = ' '.repeat(indent * level);
    const [head, ...rest] = value;
    const headText = stringify(head, { indent, level: level + 1 });

    if (!rest.length) return '(' + headText + ')';

    const body = rest
      .map((v) => '\n' + inner + stringify(v, { indent, level: level + 1 }))
      .join('');

    return '(' + headText + body + '\n' + outer + ')';
  }

  if (value && typeof value === 'object') {
    if ('kw' in value) return ':' + value.kw;
    const entries = Object.entries(value).map(
      ([k, v]) => stringify(k) + ' ' + stringify(v, { indent: 0, level: level + 1 })
    );
    return '(' + entries.join(' ') + ')';
  }

  return atom(value);
}

/** :kw nesnelerini düz anahtara çevirir. */
export function keywordName(value) {
  return value && typeof value === 'object' && 'kw' in value ? value.kw : null;
}

/** Bir plist'i ({:a 1 :b 2}) düz nesneye çevirir. */
export function plistToObject(list) {
  const out = {};
  for (let i = 0; i < list.length; i += 2) {
    const key = keywordName(list[i]) ?? String(list[i]);
    out[key] = list[i + 1];
  }
  return out;
}

export const sep = { parse, stringify, keywordName, plistToObject };
export default sep;
