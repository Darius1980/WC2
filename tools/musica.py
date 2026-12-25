#!/usr/bin/env python3
"""Compone y monta la música de fondo original: por bando, una capa tranquila y otra de batalla que encajan compás a compás.
Uso: python3 tools/musica.py   (hacen falta fluidsynth, ffmpeg, mido, numpy y el banco FluidR3_GM, de licencia MIT)
Escribe assets/musica-<bando>-<calma|batalla>.mp3. El juego sube la capa de batalla cuando hay combate."""
import os, random, subprocess, sys, tempfile
import mido, numpy as np

ROOT, SF = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '/usr/share/sounds/sf2/FluidR3_GM.sf2'
SR, TPB, BARS, EDGE = 44100, 480, 32, 0.5
N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def note(s): return 12 * (int(s[-1]) + 1) + N[s[0]] + (s[1] == '#') - (s[1] == 'b')
# acorde: (bajo, voces centrales)
CH = {k: (note(b), [note(x) for x in v.split()]) for k, b, v in [
    ('Dm', 'D2', 'A3 D4 F4'), ('Bb', 'Bb1', 'Bb3 D4 F4'), ('F', 'F2', 'A3 C4 F4'), ('C', 'C2', 'G3 C4 E4'), ('Gm', 'G1', 'Bb3 D4 G4'), ('A', 'A1', 'A3 C#4 E4'), ('As', 'A1', 'A3 D4 E4'),
    ('Em', 'E2', 'G3 B3 E4'), ('E5', 'E2', 'B3 E4'), ('F_', 'F2', 'A3 C4 F4'), ('C_', 'C2', 'G3 C4 E4'), ('Dn', 'D2', 'A3 D4 F4'), ('Am', 'A1', 'A3 C4 E4'), ('G', 'G1', 'G3 B3 D4')]}

HUM = dict(bpm=88, chords=('Dm Bb F C Dm Bb Gm As ' 'Dm Bb F C Dm Bb Gm A ' 'F C Gm Dm Bb F C A ' 'Dm Bb F C Dm Bb Gm A').split(),
    a='A3 1 D4 2 E4 1|F4 3 D4 1|A4 2 G4 1 F4 1|G4 3 E4 1|F4 1 A4 2 G4 1|F4 2 D4 2|Bb4 2 A4 1 G4 1|E4 3 C#4 1',
    b='C5 2 A4 1 C5 1|C5 1 G4 2 E4 1|Bb4 2 D5 1 C5 1|A4 3 F4 1|D5 2 C5 1 Bb4 1|A4 2 C5 2|G4 2 Bb4 1 G4 1|A4 2 C#5 2')
ORC = dict(bpm=84, chords=('E5 E5 F_ E5 C_ Dn F_ E5 ' 'Em Em F_ Em C_ Dn F_ Em ' 'Am Em F_ G Am C_ F_ E5 ' 'Em Em F_ Em C_ Dn F_ E5').split(),
    a='E4 2 G4 1 F4 1|E4 3 B3 1|A4 1.5 G4 0.5 F4 2|E4 4|G4 2 A4 1 C5 1|A4 2 F4 2|A4 1 G4 1 F4 2|E4 4',
    b='C5 2 B4 1 A4 1|B4 3 G4 1|A4 2 C5 2|B4 2 D5 1 B4 1|C5 1 B4 1 A4 2|G4 2 E4 2|F4 2 A4 2|B3 4')

class Song:
    def __init__(s, bpm, seed): s.bpm, s.ev, s.r, s.used = bpm, [], random.Random(seed), {}
    def ch(s, name, prog, vol, pan):
        c = len(s.used); c += c >= 9; s.used[name] = c
        s.ev += [(0, 0, mido.Message('program_change', channel=c, program=prog)), (0, 0, mido.Message('control_change', channel=c, control=7, value=vol)), (0, 0, mido.Message('control_change', channel=c, control=10, value=pan)), (0, 0, mido.Message('control_change', channel=c, control=91, value=70))]
        return c
    def n(s, c, beat, p, dur, vel, loose=0.018):
        for rep in (0, 1):                                 # dos vueltas: se guarda la segunda, que ya trae la cola de la primera
            t = max(0, beat + rep * BARS * 4 + s.r.uniform(-loose, loose))
            v = max(1, min(127, round(vel * s.r.uniform(0.92, 1.06))))
            s.ev += [(t, 2, mido.Message('note_on', channel=c, note=p, velocity=v)), (t + dur, 1, mido.Message('note_off', channel=c, note=p))]
    def swell(s, c, beat, dur, a, b):                      # crece y mengua con el fuelle del instrumento
        for rep in (0, 1):
            for i in range(9): s.ev.append((beat + rep * BARS * 4 + dur * i / 8, 0, mido.Message('control_change', channel=c, control=11, value=round(a + (b - a) * np.sin(np.pi * i / 8)))))
    def tune(s, c, bar, text, vel, up=0):
        for k, line in enumerate(text.split('|')):
            x, t = line.split(), (bar + k) * 4
            for p, d in zip(x[::2], x[1::2]): s.n(c, t, note(p) + up, float(d) * 0.97, vel + (4 if t % 4 == 0 else 0)); t += float(d)
    def wav(s, path):
        m, tr, last = mido.MidiFile(ticks_per_beat=TPB), mido.MidiTrack(), 0
        m.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(s.bpm)))
        for t, _, e in sorted(s.ev, key=lambda q: (q[0], q[1])): k = round(t * TPB); tr.append(e.copy(time=k - last)); last = k
        m.save(path + '.mid')
        subprocess.run(['fluidsynth', '-ni', '-g', '0.5', '-r', str(SR), '-o', 'synth.reverb.room-size=0.75', '-o', 'synth.reverb.level=0.6', '-o', 'synth.reverb.damp=0.35', '-o', 'synth.chorus.active=0', '-o', 'synth.polyphony=512', '-F', path, SF, path + '.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def pads(s, c, ch, vel, lo=0):
    i = 0
    while i < BARS:                                        # las voces que se repiten de un acorde a otro se ligan
        for p in CH[ch[i]][1]:
            if i and p in CH[ch[i - 1]][1] and i % 8: continue
            j = i + 1
            while j < BARS and j % 8 and p in CH[ch[j]][1]: j += 1
            s.n(c, i * 4, p + lo, (j - i) * 4 + 0.15, vel)
        i += 1
    for k in range(0, BARS, 4): s.swell(c, k * 4, 16, 74, 104)

def humanos_calma():
    s, H = Song(HUM['bpm'], 1), HUM; ch = H['chords']
    st, ba, ha, ho, ob, co, dr = s.ch('cuerdas', 49, 78, 54), s.ch('bajo', 43, 74, 74), s.ch('arpa', 46, 78, 38), s.ch('trompa', 60, 82, 80), s.ch('oboe', 68, 66, 52), s.ch('coro', 52, 50, 64), s.ch('tambor', 116, 62, 64)
    pads(s, st, ch, 62)
    for i, k in enumerate(ch):
        b, v = CH[k]; t = i * 4
        s.n(ba, t, b + 12 if b < 33 else b, 3.9, 60)
        arp = [b + 12, v[0], v[1], v[2], v[1] + 12, v[2], v[1], v[0]]
        for j, p in enumerate(arp): s.n(ha, t + j / 2, p, 1.6, (54 if j % 4 == 0 else 42) - (8 if i < 4 else 0))
        s.n(dr, t, 38, 1, 44, 0.008)
        if i % 2: s.n(dr, t + 2.5, 41, 1, 28, 0.008); s.n(dr, t + 3, 38, 1, 34, 0.008)
        if i >= 24:
            for p in v[1:]: s.n(co, t, p + 12, 3.95, 50)
    s.tune(ho, 8, H['a'], 62); s.tune(ob, 16, H['b'], 62); s.tune(ho, 24, H['a'], 68); s.tune(ob, 24, H['a'], 48, 12)
    return s
def humanos_batalla():
    s, ch = Song(HUM['bpm'], 2), HUM['chords']
    vl, vc, ti, ta, br, sn, cy = s.ch('spiccato', 48, 74, 44), s.ch('celos', 48, 80, 80), s.ch('timbal', 47, 88, 64), s.ch('taiko', 116, 88, 60), s.ch('metal', 61, 58, 74), s.used.setdefault('caja', 9), s.ch('plato', 119, 40, 64)
    for i, k in enumerate(ch):
        b, v = CH[k]; t = i * 4; lo = b + 12
        for j in range(8): s.n(vc, t + j / 2, lo + (12 if j in (3, 6) else 0), 0.24, 84 if j in (0, 3, 6) else 62, 0.01)
        for j in range(16): s.n(vl, t + j / 4, [v[0], v[1], v[2], v[1]][j % 4] + 12, 0.14, 66 if j % 4 == 0 else 46, 0.008)
        for x, q in ((0, 88), (1.5, 62), (3, 74)): s.n(ta, t + x, 36, 1, q, 0.006)
        s.n(ti, t, lo if lo < 53 else lo - 12, 1.8, 80)
        if i % 4 == 3:
            for j in range(8): s.n(ta, t + 2 + j / 4, 43 if j % 2 else 38, 0.5, 48 + j * 5, 0.006)
        for x in (0, 1, 1.5, 2, 3, 3.5, 3.75): s.n(9, t + x, 38, 0.2, 34 if x % 1 == 0 else 24, 0.006)
        if i % 2 == 0:
            for p in v: s.n(br, t, p, 1.4, 66)
        else:
            for p in v: s.n(br, t + 3, p, 0.7, 58)
    return s
def orcos_calma():
    s, H = Song(ORC['bpm'], 3), ORC; ch = H['chords']
    st, ba, co, fl, ka, ta = s.ch('cuerdas', 49, 72, 50), s.ch('bajo', 43, 84, 70), s.ch('voces', 53, 64, 64), s.ch('flauta', 77, 66, 78), s.ch('calimba', 108, 54, 36), s.ch('taiko', 116, 80, 62)
    s.used['madera'] = 9
    pads(s, st, ch, 58); pads(s, co, ch, 50)
    for i, k in enumerate(ch):
        b, v = CH[k]; t = i * 4
        s.n(ba, t, b if b > 32 else b + 12, 3.9, 66)
        for x, p, q in ((0, 36, 62), (1.5, 38, 36), (2.5, 36, 46), (3.5, 41, 30)): s.n(ta, t + x, p, 1, q, 0.008)
        for x in (1, 2.5, 3): s.n(9, t + x, 77, 0.2, 26, 0.01)
        if i >= 8:
            for x, j in ((0.5, 0), (1, 1), (2, -1), (3, 1)): s.n(ka, t + x, v[j] + 12, 0.8, 40)
    s.tune(fl, 8, H['a'], 58, 12); s.tune(fl, 16, H['b'], 58, 0); s.tune(fl, 24, H['a'], 62, 12)
    return s
def orcos_batalla():
    s, ch = Song(ORC['bpm'], 4), ORC['chords']
    vc, ta, tb, ti, br = s.ch('celos', 48, 84, 74), s.ch('taiko', 116, 92, 54), s.ch('tom', 117, 78, 78), s.ch('timbal', 47, 80, 64), s.ch('metal', 57, 60, 64)
    s.used['madera'] = 9
    for i, k in enumerate(ch):
        b, v = CH[k]; t = i * 4; lo = b if b > 32 else b + 12
        for j in range(16):
            if j not in (5, 13): s.n(vc, t + j / 4, lo + (12 if j in (6, 14) else 0), 0.15, 88 if j in (0, 3, 6, 10, 12) else 58, 0.008)
        for x, q in ((0, 96), (0.75, 66), (1.5, 82), (2.5, 88), (3, 70)): s.n(ta, t + x, 36, 1, q, 0.006)
        for x in (0.5, 1, 2, 2.25, 3.5, 3.75): s.n(tb, t + x, lo + 7 if x % 1 else lo, 0.4, 56, 0.006)
        s.n(ti, t, lo + 12 if lo < 41 else lo, 1.6, 74)
        for x in (0, 1, 2, 3): s.n(9, t + x + 0.5, 76, 0.2, 38, 0.006)
        if i % 4 in (0, 2):
            for p in (lo + 12, lo + 19): s.n(br, t, p, 2.2, 74)
        if i % 4 == 3:
            for j in range(6): s.n(ta, t + 2.5 + j / 4, 41, 0.5, 52 + j * 6, 0.006)
    return s

def loudness(x):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype('<f4').tobytes(), capture_output=True).stderr.decode()
    return float(r.rsplit('I:', 1)[1].split()[0])

for name, make, goal in (('humanos-calma', humanos_calma, -20), ('humanos-batalla', humanos_batalla, -19), ('orcos-calma', orcos_calma, -20), ('orcos-batalla', orcos_batalla, -19)):
    with tempfile.TemporaryDirectory() as d:
        s = make(); s.wav(d + '/x.wav')
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', d + '/x.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2)
    T, e = round(BARS * 4 * 60 / s.bpm * SR), round(EDGE * SR)
    loop = x[T:2 * T].copy(); assert len(loop) == T
    k = round(0.06 * SR); w = np.linspace(0, 1, k)[:, None]   # el final se funde con lo que sonaba antes del principio: unión sin chasquido
    loop[-k:] = loop[-k:] * (1 - w) + x[T - k:T] * w
    loop = loop * 10 ** ((goal - loudness(loop)) / 20)
    loop = np.tanh(loop * 1.05) / 1.05                      # redondea los picos de los tambores
    out = np.concatenate([loop[-e:], loop, loop[:e]])      # bordes repetidos: el corte exacto del mp3 da igual al repetir
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '32000', '-b:a', '80k', f'{ROOT}/assets/musica-{name}.mp3'], input=out.astype('<f4').tobytes(), check=True)
    if len(sys.argv) > 1: loop.astype('<f4').tofile(f'{sys.argv[1]}/{name}.f32')
    print(name, f'{T / SR:.4f} s', f'{loudness(loop):.1f} LUFS', f'pico {abs(loop).max():.2f}', 'salto en la unión', f'{abs(loop[0] - loop[-1]).max():.4f}')
