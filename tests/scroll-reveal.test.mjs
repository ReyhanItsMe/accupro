import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')

test('every page change starts at the top, and hash links go to their section', () => {
  const shell = read('src/components/layout/AppShell.jsx')
  assert.match(shell, /useLayoutEffect\(\(\) => \{[\s\S]*window\.scrollTo\(\{ top: 0, left: 0, behavior: 'instant' \}\)[\s\S]*\}, \[pathname, hash\]\)/)
  assert.match(shell, /document\.getElementById\(hash\.slice\(1\)\)\?\.scrollIntoView/)
})

test('edit forms scroll into view only when they are hidden, and respect reduced motion', () => {
  const hook = read('src/hooks/useRevealOnOpen.js')
  assert.match(hook, /getBoundingClientRect\(\)/)
  assert.match(hook, /const hidden = top < REVEAL_TOP_GAP \|\| bottom > window\.innerHeight - REVEAL_BOTTOM_GAP/)
  assert.match(hook, /prefers-reduced-motion: reduce/)
  assert.match(hook, /behavior: reduce \? 'auto' : 'smooth'/)
})

test('Edit and Ubah forms use the reveal hook on the form element', () => {
  assert.match(read('src/pages/journal/AccountsPage.jsx'), /useRevealOnOpen\(Boolean\(edit\),edit\?\.id\)[\s\S]*<form ref=\{editRef\}/)
  assert.match(read('src/pages/shop/ProductsTab.jsx'), /useRevealOnOpen\(Boolean\(form\.id\), form\.id\)[\s\S]*<form ref=\{formRef\}/)
  assert.match(read('src/pages/shop/CustomersTab.jsx'), /useRevealOnOpen\(Boolean\(form\.id\), form\.id\)[\s\S]*<form ref=\{formRef\}/)
})

test('the form help panel takes a full row below its heading', () => {
  assert.match(read('src/components/molecules/FormHelp.jsx'), /className=\{`mt-1 basis-full w-full \$\{className\}`\}/)
})

test('heading rows that hold a form help button can wrap', () => {
  assert.match(read('src/pages/settings/StoragePage.jsx'), /flex flex-wrap items-center gap-2"><FiDownload/)
  assert.match(read('src/pages/settings/SecurityPage.jsx'), /flex flex-wrap items-center gap-2 font-bold"><FiLock/)
})
