#!/usr/bin/env python3
"""Corta las seis grabaciones en frases y monta una pista de voz por bando. Prepara también los golpes de pico (pico-en-piedra).
Uso: python3 tools/voces.py <carpeta con los mp3>
Escribe assets/voces-<bando>.mp3 y src/voices-data.js (en qué segundo empieza y cuánto dura cada frase)."""
import glob, json, os, re, subprocess, sys
import numpy as np

SR, ROOT = 44100, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AVISOS = ['hecho:0', 'lista:0', 'ataque:0', 'falta_amber:0', 'falta_wood:0', 'falta_food:0', 'falta_steel:0', 'sitio:0', 'mejora:0', 'veta:0', 'victoria:0', 'derrota:0']
habla = lambda q: [f'{q}_{k}:{i}' for k in ('elige', 'va', 'ataca') for i in range(1 if (q, k) == ('obrero', 'ataca') else 3)]
# grabación: (bando, frases en orden, tono, velocidad). Los orcos bajan de tono con todo el timbre, como un cuerpo más grande.
PISTAS = {
    'humano-aldeano': ('humanos', habla('obrero'), 1, 1.0), 'humano-soldado': ('humanos', habla('soldado'), 1, 1.0), 'humano-avisos-masculino': ('humanos', AVISOS, 1, 1.0),
    'orco-obrero': ('orcos', habla('obrero'), 0.88, 0.97), 'orco-guerrero': ('orcos', habla('soldado'), 0.82, 0.95), 'orco-avisos': ('orcos', AVISOS, 0.84, 0.97),
}

def ff(args, data=None):
    return subprocess.run(['ffmpeg', '-v', 'error', *args], input=data, capture_output=True, check=True).stdout

def frases(d, n):
    """Tramos con voz: se cierran los huecos más cortos primero hasta que quedan n frases."""
    h = SR // 100
    e = 20 * np.log10(np.sqrt((d[:len(d) // h * h].reshape(-1, h) ** 2).mean(1)) + 1e-6) > -45
    s = np.flatnonzero(np.diff(np.r_[0, e.astype(int), 0]))
    t = [[a, b] for a, b in zip(s[::2], s[1::2]) if b - a >= 4]
    while len(t) > n:
        i = min(range(len(t) - 1), key=lambda i: t[i + 1][0] - t[i][1])
        t[i][1] = t.pop(i + 1)[1]
    assert len(t) == n, f'{len(t)} tramos y hacen falta {n}'
    gap = min(b[0] - a[1] for a, b in zip(t, t[1:])) / 100
    return [(max(0, a * h - SR // 40), min(len(d), b * h + SR // 12)) for a, b in t], gap

def main(src):
    out = {'humanos': [], 'orcos': []}; mapa = {'humanos': {}, 'orcos': {}}; pos = {'humanos': 0.3, 'orcos': 0.3}
    for nombre, (f, claves, tono, vel) in PISTAS.items():
        file = [x for x in glob.glob(os.path.join(src, '*.mp3')) if re.search(rf'{nombre}(?![a-z])', os.path.basename(x))]
        assert len(file) == 1, f'{nombre}: {file}'
        d = np.frombuffer(ff(['-i', file[0], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']), np.float32)
        tr, gap = frases(d, len(claves)); print(f'{nombre}: {len(tr)} frases, pausa más corta entre ellas {gap:.2f} s')
        for k, (a, b) in zip(claves, tr):
            fx = 'highpass=f=70'
            if tono != 1: fx += f',asetrate={SR * tono:.0f},aresample={SR},atempo={vel / tono:.4f},bass=g=4:f=130'
            fx += ',acompressor=threshold=-20dB:ratio=3:attack=4:release=90'
            c = np.frombuffer(ff(['-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', fx, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], d[a:b].tobytes()), np.float32).copy()
            v = c[np.abs(c) > 0.02]; c *= 0.17 / np.sqrt((v ** 2).mean())            # misma fuerza en todas
            c = np.where(np.abs(c) > 0.7, np.sign(c) * (0.7 + 0.25 * np.tanh((np.abs(c) - 0.7) / 0.25)), c).astype(np.float32)
            m, z = SR // 125, SR // 25; c[:m] *= np.linspace(0, 1, m); c[-z:] *= np.linspace(1, 0, z)
            q, i = k.split(':'); mapa[f].setdefault(q, []).append([round(pos[f], 3), round(len(c) / SR, 3)])
            hueco = np.zeros(int(SR * 0.3), np.float32); out[f] += [c, hueco]; pos[f] += (len(c) + len(hueco)) / SR
    os.makedirs(f'{ROOT}/assets', exist_ok=True)
    for f, l in out.items():
        pcm = np.concatenate([np.zeros(int(SR * 0.3), np.float32), *l])
        ff(['-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', f'{ROOT}/assets/voces-{f}.mp3'], pcm.tobytes())
    with open(f'{ROOT}/src/voices-data.js', 'w') as o:
        o.write('// Generado por tools/voces.py: [segundo de inicio, duración] de cada frase en assets/voces-<bando>.mp3\nexport const CLIPS = {\n')
        for f in mapa: o.write(f'  {f}: {{\n' + ''.join(f'    {k}: {json.dumps(v)},\n' for k, v in mapa[f].items()) + '  },\n')
        o.write('};\n')

def pico(src):
    """Cuatro golpes, uno cada 0,7 s; el juego busca el arranque exacto de cada uno."""
    d = np.frombuffer(ff(['-i', glob.glob(os.path.join(src, '*pico-en-piedra*.mp3'))[0], '-ac', '1', '-ar', str(SR), '-af', 'highpass=f=60', '-f', 'f32le', '-']), np.float32)
    out = np.zeros(int(SR * 3), np.float32); i = n = 0; w = int(SR * 0.55)
    while n < 4:
        on = np.flatnonzero(np.abs(d[i:]) > 0.12)
        if not len(on): break
        a = max(0, i + on[0] - SR // 250); c = d[a:a + w].copy(); c *= 0.9 / np.abs(c).max(); c[-SR // 10:] *= np.linspace(1, 0, SR // 10)
        z = int(SR * (0.2 + 0.7 * n)); out[z:z + len(c)] = c; i = a + SR; n += 1
    assert n == 4, f'{n} golpes'
    ff(['-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', f'{ROOT}/assets/pico.mp3'], out.tobytes())
    print('pico: 4 golpes')

main(sys.argv[1]); pico(sys.argv[1])
