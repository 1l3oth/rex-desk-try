# the same test with a reply that takes 400 ms, before and after the repair
import sys
src=open(sys.argv[1],encoding='utf-8').read()
a=src.index("test('Needs you: words typed on an approval with fields never say yes"); b=src.index("\n});",a)+4
one=src[a:b].replace("hash: '/inbox' }","hash: '/inbox', routes: { 'POST /interactions/z1/answer': async route => { await new Promise(done => { setTimeout(done, 400); }); await route.fulfill({ json: {} }).catch(() => {}); } } }")
head=[l for l in src.split('\n') if l.startswith('import ')]
w="const line = '  await page.waitForFunction';"
open('test/slow-new.test.js','w',encoding='utf-8').write('\n'.join(head)+'\n'+one+'\n')
open('test/slow-old.test.js','w',encoding='utf-8').write('\n'.join(head)+'\n'+'\n'.join(l for l in one.split('\n') if 'waitForFunction' not in l)+'\n')
