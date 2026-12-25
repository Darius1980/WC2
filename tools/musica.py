#!/usr/bin/env python3
"""Compone y monta la música de fondo original: dos piezas por bando, una para los ratos tranquilos y otra de guerra.
Uso: python3 tools/musica.py [carpeta para las pistas sin comprimir]   (hacen falta fluidsynth, ffmpeg, mido, numpy y el banco FluidR3_GM, de licencia MIT)
Escribe assets/musica-<bando>-<calma|guerra>.mp3. El juego pasa de una a otra cuando hay combate."""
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
    def __init__(s, bpm, seed, bars=BARS): s.bars = bars; s.bpm, s.ev, s.r, s.used = bpm, [], random.Random(seed), {}
    def ch(s, name, prog, vol, pan):
        c = len(s.used); c += c >= 9; s.used[name] = c
        s.ev += [(0, 0, mido.Message('program_change', channel=c, program=prog)), (0, 0, mido.Message('control_change', channel=c, control=7, value=vol)), (0, 0, mido.Message('control_change', channel=c, control=10, value=pan)), (0, 0, mido.Message('control_change', channel=c, control=91, value=70))]
        return c
    def n(s, c, beat, p, dur, vel, loose=0.018):
        for rep in (0, 1):                                 # dos vueltas: se guarda la segunda, que ya trae la cola de la primera
            t = max(0, beat + rep * s.bars * 4 + s.r.uniform(-loose, loose))
            v = max(1, min(127, round(vel * s.r.uniform(0.92, 1.06))))
            s.ev += [(t, 2, mido.Message('note_on', channel=c, note=p, velocity=v)), (t + dur, 1, mido.Message('note_off', channel=c, note=p))]
    def swell(s, c, beat, dur, a, b):                      # crece y mengua con el fuelle del instrumento
        for rep in (0, 1):
            for i in range(9): s.ev.append((beat + rep * s.bars * 4 + dur * i / 8, 0, mido.Message('control_change', channel=c, control=11, value=round(a + (b - a) * np.sin(np.pi * i / 8)))))
    def tune(s, c, bar, text, vel, up=0):
        for k, line in enumerate(text.split('|')):
            x, t = line.split(), (bar + k) * 4
            for p, d in zip(x[::2], x[1::2]): s.n(c, t, note(p) + up, float(d) * 0.97, vel + (4 if t % 4 == 0 else 0)); t += float(d)
    def wav(s, path):
        m, tr, last = mido.MidiFile(ticks_per_beat=TPB), mido.MidiTrack(), 0
        m.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(s.bpm)))
        for t, _, e in sorted(s.ev, key=lambda q: (q[0], q[1])): k = round(t * TPB); tr.append(e.copy(time=k - last)); last = k
        m.save(path + '.mid')
        subprocess.run(['fluidsynth', '-ni', '-g', '0.4', '-r', str(SR), '-o', 'synth.reverb.room-size=0.75', '-o', 'synth.reverb.level=0.6', '-o', 'synth.reverb.damp=0.35', '-o', 'synth.chorus.active=0', '-o', 'synth.polyphony=512', '-F', path, SF, path + '.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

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
# ---------- guerra: otra pieza por bando, rápida, con tambores, metales y coro ----------
WH = dict(bpm=140, bars=48, chords=('Dm Dm Bb C Dm Dm Bb A Dm F C Gm Bb C Dm A ' 'Bb C Dm Dm Bb C F A Gm Dm Bb F Gm Bb A A ' 'Dm Dm Bb C Dm Dm Bb A Dm F C Gm Bb C Dm A').split(),
    a='D4 1.5 D4 0.5 A4 2|G4 0.5 F4 0.5 E4 1 D4 2|F4 1.5 G4 0.5 F4 2|E4 3 C4 1|D4 1.5 D4 0.5 A4 2|C5 1 A4 1 F4 2|D5 2 C5 1 Bb4 1|A4 4|D5 1.5 D5 0.5 C5 1 A4 1|C5 2 A4 2|G4 1.5 A4 0.5 G4 1 E4 1|Bb4 2 A4 1 G4 1|F4 1 G4 1 A4 1 Bb4 1|C5 2 E5 2|D5 4|C#5 2 A4 2',
    b='D5 3 F5 1|E5 2 C5 2|D5 1 E5 1 F5 2|D5 4|F5 2 D5 2|E5 1 D5 1 C5 2|C5 2 F5 2|E5 3 C#5 1|D5 2 Bb4 2|A4 2 D5 2|F5 1 D5 1 Bb4 2|C5 2 A4 2|Bb4 1 C5 1 D5 2|F5 2 D5 2|E5 2 C#5 2|A4 4')
WO = dict(bpm=128, bars=48, chords=('Em Em F_ Em Em Em F_ G Am F_ Em Em F_ G Em E5 ' 'Am Am F_ F_ C_ G Am Em F_ F_ G G F_ G E5 E5 ' 'Em Em F_ Em Em Em F_ G Am F_ Em Em F_ G Em E5').split(),
    a='E4 1 E4 0.5 F4 0.5 G4 1 F4 1|E4 2 B3 2|A4 1.5 G4 0.5 F4 1 A4 1|G4 1 F4 1 E4 2|E4 1 E4 0.5 F4 0.5 G4 1 B4 1|B4 2 G4 2|C5 1.5 B4 0.5 A4 2|B4 2 G4 2|C5 1 B4 1 A4 2|A4 1 G4 1 F4 2|E4 1 F4 0.5 G4 0.5 B4 2|G4 2 E4 2|F4 1.5 G4 0.5 A4 2|B4 2 D5 2|E5 3 B4 1|E4 4',
    b='A4 2 C5 2|E5 3 C5 1|F5 2 C5 2|A4 4|G4 2 C5 2|B4 1 C5 1 D5 2|C5 2 A4 2|B4 4|A4 1 C5 1 F5 2|C5 4|D5 2 B4 2|G4 4|A4 2 C5 2|B4 2 D5 2|E5 4|B4 4')
def low(b, floor=33): return b + 12 if b < floor else b

def humanos_guerra():
    H = WH; s, ch = Song(H['bpm'], 12, H['bars']), H['chords']
    vl, vc, cb, tr, ho, tb, co, ta, ti = (s.ch(*q) for q in (('violines', 48, 88, 44), ('celos', 48, 96, 82), ('bajos', 43, 86, 74), ('trompetas', 56, 72, 76), ('trompas', 60, 104, 50), ('trombones', 57, 84, 86), ('coro', 52, 82, 64), ('taiko', 116, 112, 58), ('timbal', 47, 104, 70)))
    for i, k in enumerate(ch):
        b, v = CH[k]; t = i * 4; lo = low(b, 36); mid = 16 <= i < 32
        for j in range(16): s.n(vc, t + j / 4, lo + (12 if j in (3, 6, 11, 14) else 0), 0.16, 104 if j in (0, 3, 6, 8, 11, 14) else 72, 0.006)
        for j in range(8): s.n(cb, t + j / 2, low(b), 0.3, 92 if j % 2 == 0 else 70, 0.006)
        if not mid:
            for j in range(16): s.n(vl, t + j / 4, [v[0], v[2], v[1], v[2]][j % 4] + 12, 0.14, 84 if j % 4 == 0 else 60, 0.006)
        for x, q in ((0, 118), (0.75, 78), (1.5, 98), (2, 112), (2.75, 80), (3.5, 96)): s.n(ta, t + x, 36, 0.8, q, 0.005)
        for x in (0.5, 1, 1.25, 2.5, 3, 3.25): s.n(ta, t + x, 43, 0.5, 60, 0.005)
        for x, q in ((0, 108), (2, 92), (3.5, 80)): s.n(ti, t + x, lo if lo < 50 else lo - 12, 0.9, q, 0.005)
        for x in (0, 0.5, 0.75, 1, 1.5, 2, 2.5, 2.75, 3, 3.25, 3.5, 3.75): s.n(9, t + x, 38, 0.2, 62 if x in (1, 3) else 36, 0.005)
        if i % 8 == 0: s.n(9, t, 49, 3, 82)
        if i % 8 == 7:
            for j in range(8): s.n(ta, t + 2 + j / 4, 40 - j % 2, 0.5, 70 + j * 6, 0.005); s.n(ti, t + 2 + j / 4, lo, 0.3, 58 + j * 6, 0.005)
        for x, d, q in (((0, 0.45, 96), (0.75, 0.3, 80), (1.5, 0.45, 92), (3, 0.8, 88)) if i % 2 == 0 else ((0, 1.6, 94), (2.5, 0.4, 84), (3, 0.4, 88), (3.5, 0.4, 94))):
            for p in (lo + 12, v[0], v[1]): s.n(tb, t + x, p, d, q, 0.006)
        if i >= 16:
            for p in v: s.n(co, t, p + 12, 3.9, 86)
    s.tune(ho, 0, H['a'], 104); s.tune(tr, 0, H['a'], 78); s.tune(vl, 16, H['b'], 104, 12); s.tune(ho, 16, H['b'], 92, -12); s.tune(tr, 32, H['a'], 96); s.tune(ho, 32, H['a'], 108); s.tune(co, 32, H['a'], 78)
    return s
def orcos_guerra():
    H = WO; s, ch = Song(H['bpm'], 14, H['bars']), H['chords']
    vc, cb, ho, tb, tu, co, ta, to, ti = (s.ch(*q) for q in (('celos', 48, 98, 78), ('bajos', 43, 96, 70), ('trompas', 60, 104, 48), ('trombones', 57, 104, 82), ('tuba', 58, 96, 64), ('coro', 52, 88, 64), ('taiko', 116, 120, 54), ('tom', 117, 96, 78), ('timbal', 47, 104, 64)))
    for i, k in enumerate(ch):
        b, v = CH[k]; t = i * 4; lo = low(b, 36)
        for j in range(16):
            if j not in (2, 10): s.n(vc, t + j / 4, lo + (1 if j == 13 and k[0] == 'E' else 12 if j in (6, 14) else 0), 0.17, 110 if j in (0, 3, 6, 8, 11, 14) else 76, 0.006)
        for x in (0, 0.75, 1.5, 2, 2.75, 3.5): s.n(cb, t + x, low(b), 0.4, 98, 0.006); s.n(tu, t + x, lo, 0.35, 88, 0.006)
        for x, q in ((0, 124), (0.75, 88), (1.5, 108), (2, 118), (2.75, 92), (3.5, 104)): s.n(ta, t + x, 34, 0.9, q, 0.005)
        for x in (0.25, 0.5, 1, 1.25, 2.25, 2.5, 3, 3.25, 3.75): s.n(to, t + x, lo + 7 if x % 1 else lo + 12, 0.4, 74 if x in (1, 3) else 54, 0.005)
        for x, q in ((0, 112), (1.5, 88), (2, 96)): s.n(ti, t + x, lo if lo < 50 else lo - 12, 0.8, q, 0.005)
        for x in (1, 3): s.n(9, t + x, 41, 0.3, 84, 0.005); s.n(9, t + x, 76, 0.2, 58, 0.005)
        if i % 8 == 0: s.n(9, t, 57, 3, 86)
        if i % 4 == 3:
            for j in range(8): s.n(ta, t + 2 + j / 4, 38 + j % 2 * 3, 0.5, 66 + j * 7, 0.005)
        root = lo + 12
        for x, d in ((0, 0.4), (1.5, 0.4), (3, 0.7)):           # el clan ruge a golpes
            for p in (root, root + 7, root + 12): s.n(co, t + x, p, d, 100, 0.006)
        if 16 <= i < 32:
            for p in v: s.n(ho, t, p, 3.8, 74)
    s.tune(tb, 0, H['a'], 104); s.tune(ho, 0, H['a'], 100); s.tune(tb, 16, H['b'], 104, -12); s.tune(co, 16, H['b'], 88); s.tune(tb, 32, H['a'], 110); s.tune(ho, 32, H['a'], 106); s.tune(co, 32, H['a'], 84, 12)
    return s

def loudness(x):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype('<f4').tobytes(), capture_output=True).stderr.decode()
    return float(r.rsplit('I:', 1)[1].split()[0])

for name, make, goal in (('humanos-calma', humanos_calma, -20), ('humanos-guerra', humanos_guerra, -16), ('orcos-calma', orcos_calma, -20), ('orcos-guerra', orcos_guerra, -16)):
    with tempfile.TemporaryDirectory() as d:
        s = make(); s.wav(d + '/x.wav')
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', d + '/x.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2)
    T, e = round(s.bars * 4 * 60 / s.bpm * SR), round(EDGE * SR)
    loop = x[T:2 * T].copy(); assert len(loop) == T
    k = round(0.06 * SR); w = np.linspace(0, 1, k)[:, None]   # el final se funde con lo que sonaba antes del principio: unión sin chasquido
    loop[-k:] = loop[-k:] * (1 - w) + x[T - k:T] * w
    for _ in range(2): loop = np.tanh(loop * 10 ** ((goal - loudness(loop)) / 20) * 1.05) / 1.05                      # iguala el volumen y redondea los picos de los tambores
    out = np.concatenate([loop[-e:], loop, loop[:e]])      # bordes repetidos: el corte exacto del mp3 da igual al repetir
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '32000', '-b:a', '80k', f'{ROOT}/assets/musica-{name}.mp3'], input=out.astype('<f4').tobytes(), check=True)
    if len(sys.argv) > 1: loop.astype('<f4').tofile(f'{sys.argv[1]}/{name}.f32')
    print(name, f'{T / SR:.4f} s', f'{loudness(loop):.1f} LUFS', f'pico {abs(loop).max():.2f}', 'salto en la unión', f'{abs(loop[0] - loop[-1]).max():.4f}')
