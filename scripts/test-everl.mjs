// everl motoru için hızlı doğrulama testleri.
// Kullanım: node scripts/test-everl.mjs
import { parse, stringify } from '../everl/core/sexp.js'

let pass = 0
let fail = 0

function ok(name, cond, extra) {
  if (cond) {
    pass++
    console.log('  ✓', name)
  } else {
    fail++
    console.log('  ✗', name, extra ?? '')
  }
}

function eq(name, a, b) {
  ok(name, JSON.stringify(a) === JSON.stringify(b), `\n    beklenen: ${JSON.stringify(b)}\n    gelen   : ${JSON.stringify(a)}`)
}

console.log('\n[sexp]')

eq('basit liste', parse('(a b 3)'), ['a', 'b', 3])
eq('dizgi', parse('(a "x y")'), ['a', 'x y'])
eq('kaçışlı dizgi', parse('(a "x\\"y")'), ['a', 'x"y'])
eq('yeni satır kaçışı', parse('(a "x\\ny")'), ['a', 'x\ny'])
eq('boolean', parse('(#t #f nil)'), [true, false, null])
eq('anahtar', parse('(:a 1)'), [{ kw: 'a' }, 1])
eq('sayı biçimleri', parse('(-2 3.5 1e3)'), [-2, 3.5, 1000])
eq('iç içe', parse('(a (b (c 1)))'), ['a', ['b', ['c', 1]]])

const samples = [
  ['everl', ['version', 1]],
  ['a', ['b', 1, 2], ['c', 'x y']],
  ['everl', ['facts', ['fact', 'k.adi', 'Meric', 0.95, 123]], ['app', ['key', 'duyus_x', '[1,2]']]]
]

for (const s of samples) {
  const text = stringify(s, { indent: 2 })
  eq('roundtrip: ' + JSON.stringify(s).slice(0, 40), parse(text), s)
}

const pretty = stringify(samples[2], { indent: 2 })
ok('girinti başlığı parantezle aynı satırda', pretty.startsWith('(everl\n  (facts\n'), '\n' + pretty)
ok('kapanış parantezi kök seviyede', pretty.endsWith('\n)'), '\n' + pretty)

console.log('\n[sexp] görsel örnek:')
console.log(pretty)

console.log(`\nSONUÇ: ${pass} geçti, ${fail} başarısız`)
if (fail > 0) process.exitCode = 1
