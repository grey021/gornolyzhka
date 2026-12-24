# Проставляет ?v=<хеш> во все пути модулей игры, чтобы браузер не смешивал старые и новые файлы из кэша.
# Запуск из корня репозитория после правок в survival/js: python3 survival/gen/version.py
import hashlib, os, re
D = os.path.dirname(os.path.abspath(__file__)) + '/..'
JS = sorted(f for f in os.listdir(D + '/js') if f.endswith('.js'))
pat = re.compile(r"(\./[\w-]+\.js)(\?v=\w+)?(?=['\"])")
strip = lambda s: pat.sub(lambda m: m.group(1), s)
h = hashlib.sha1()
for f in JS: h.update(strip(open(f'{D}/js/{f}', encoding='utf8').read()).encode())
v = h.hexdigest()[:8]
for f in JS:
    p = f'{D}/js/{f}'; s = open(p, encoding='utf8').read(); n = pat.sub(lambda m: f'{m.group(1)}?v={v}', s)
    if n != s: open(p, 'w', encoding='utf8').write(n)
p = f'{D}/index.html'; s = open(p, encoding='utf8').read()
open(p, 'w', encoding='utf8').write(re.sub(r'src="js/main\.js(\?v=\w+)?"', f'src="js/main.js?v={v}"', s))
print('версия', v)
