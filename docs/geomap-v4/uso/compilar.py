"""Genera un único documento del estudio sin servicios externos ni datos de sesión."""

from pathlib import Path
import sys

BASE = Path(__file__).resolve().parent
REPO = BASE.parents[2]
sys.path.insert(0, str(BASE.parent / 'evidencia'))
from generar import fonts, link


def build():
    template = (BASE / 'index.html').read_text(encoding='utf-8')
    css, credits = fonts()
    script = (BASE / 'estudio.js').read_text(encoding='utf-8')
    if '</script' in script.lower():
        raise ValueError('Revisar el código del estudio antes de insertarlo.')
    styles = css + '\n' + (BASE / 'estudio.css').read_text(encoding='utf-8')
    replacements = [
        ("script-src 'self'; style-src 'self'; img-src 'self' data:", "script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"),
        ('../../../apps/atlas/public/marca.webp', link(REPO / 'apps/atlas/public/marca.webp', 'image/webp')),
        ('<link rel="stylesheet" href="estudio.css">', '<style>\n' + styles + '\n</style>'),
        ('<script src="estudio.js"></script>', '<script>\n' + script + '\n</script>'),
        ('<pre>GeoMap · Inter, Source Serif 4 e IBM Plex Mono.</pre>', '<pre>' + credits + '</pre>'),
    ]
    for key, value in replacements:
        if key not in template:
            raise ValueError('Falta el ancla ' + key)
        template = template.replace(key, value)
    return template.encode('utf-8')


if __name__ == '__main__':
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('GeoMap-prueba-de-uso.html')
    target.write_bytes(build())
    print(target.name, target.stat().st_size, 'bytes')

