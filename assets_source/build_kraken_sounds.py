import math
import random
import subprocess
import tempfile
import wave
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOUNDS = ROOT / 'public' / 'assets' / 'sounds'
SR = 44100
ONE_SHOT_PEAK = -1.5
LOOP_PEAK = -3


def count(seconds):
    return int(round(seconds * SR))


def silence(seconds):
    return array('d', [0.0]) * count(seconds)


def mix(target, source, start=0.0, gain=1.0):
    offset = count(start)
    end = min(len(target), offset + len(source))
    for index in range(max(0, offset), end):
        target[index] += source[index - offset] * gain


def mix_around(target, source, start, gain=1.0):
    offset = count(start)
    size = len(target)
    for index, value in enumerate(source):
        target[(offset + index) % size] += value * gain


def white(seconds, rng):
    return array('d', (rng.uniform(-1, 1) for _ in range(count(seconds))))


def brown(seconds, rng):
    out = silence(seconds)
    value = 0.0
    for index in range(len(out)):
        value = (value + 0.04 * rng.uniform(-1, 1)) * 0.995
        out[index] = value
    return normalized(out, 0)


def shaped(source, gain_at):
    return array('d', (value * gain_at(index / SR) for index, value in enumerate(source)))


def coefficients(kind, frequency, q):
    frequency = min(max(frequency, 0.1), SR * 0.45)
    omega = 2 * math.pi * frequency / SR
    cosine = math.cos(omega)
    alpha = math.sin(omega) / (2 * q)
    if kind == 'lowpass':
        b0, b1, b2 = (1 - cosine) / 2, 1 - cosine, (1 - cosine) / 2
    elif kind == 'highpass':
        b0, b1, b2 = (1 + cosine) / 2, -(1 + cosine), (1 + cosine) / 2
    else:
        b0, b1, b2 = alpha, 0.0, -alpha
    a0 = 1 + alpha
    return b0 / a0, b1 / a0, b2 / a0, -2 * cosine / a0, (1 - alpha) / a0


def biquad(source, kind, frequency, q=0.707, block=32):
    out = array('d', [0.0]) * len(source)
    x1 = x2 = y1 = y2 = 0.0
    b0, b1, b2, a1, a2 = coefficients(kind, frequency if not callable(frequency) else frequency(0), q)
    for start in range(0, len(source), block):
        if callable(frequency):
            b0, b1, b2, a1, a2 = coefficients(kind, frequency(start / SR), q)
        for index in range(start, min(start + block, len(source))):
            x0 = source[index]
            y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
            x2, x1, y2, y1 = x1, x0, y1, y0
            out[index] = y0
    return out


def lowpass(source, frequency, q=0.707):
    return biquad(source, 'lowpass', frequency, q)


def highpass(source, frequency, q=0.707):
    return biquad(source, 'highpass', frequency, q)


def bandpass(source, frequency, q=1.0):
    return biquad(source, 'bandpass', frequency, q)


def glide(start, end, duration):
    return lambda time: start * (end / start) ** min(time / duration, 1)


def tone(seconds, frequency_at, amplitude_at=lambda time: 1.0):
    out = silence(seconds)
    phase = 0.0
    for index in range(len(out)):
        time = index / SR
        phase += frequency_at(time) / SR
        phase -= math.floor(phase)
        out[index] = math.sin(2 * math.pi * phase) * amplitude_at(time)
    return out


def decay(tau, attack=0.004):
    return lambda time: min(time / attack, 1) * math.exp(-time / tau)


def swell(attack, hold, release):
    def gain_at(time):
        if time < attack:
            return math.sin(0.5 * math.pi * time / attack)
        if time < attack + hold:
            return 1.0
        ratio = (time - attack - hold) / release
        return 0.5 + 0.5 * math.cos(math.pi * ratio) if ratio < 1 else 0.0

    return gain_at


def turbulence(seconds, rng, rate, depth):
    wobble = normalized(lowpass(white(seconds, rng), rate), 0)
    return lambda time: 1 - depth + depth * abs(wobble[min(count(time), len(wobble) - 1)])


def droplet(frequency, gain):
    duration = 10 / frequency
    out = silence(duration * 1.5)
    phase = 0.0
    for index in range(len(out)):
        time = index / SR
        phase += frequency * (1 + 0.1 * time / duration) / SR
        attack = min(time * SR / 8, 1)
        out[index] = math.sin(2 * math.pi * phase) * math.exp(-3 * time / duration) * attack * gain
    return out


def spray(seconds, rng, rate_at, gain, low=1200, high=5000):
    out = silence(seconds)
    time = 0.0
    while time < seconds:
        rate = rate_at(time)
        if rate <= 0:
            time += 0.01
            continue
        frequency = low * (high / low) ** rng.random()
        mix(out, droplet(frequency, gain * rng.uniform(0.3, 1)), time)
        time += rng.expovariate(rate)
    return out


def mud(seconds, rng, amount, spread):
    out = silence(seconds)
    for _ in range(amount):
        length = rng.uniform(0.015, 0.05)
        grain = shaped(lowpass(white(length, rng), rng.uniform(500, 1800)), decay(length / 3, 0.002))
        mix(out, grain, spread * rng.random() ** 1.6, rng.uniform(0.3, 1))
    return out


def saturated(source, drive):
    scale = math.tanh(drive)
    return array('d', (math.tanh(value * drive) / scale for value in source))


def peak(source):
    return max(abs(value) for value in source) or 1.0


def normalized(source, decibels):
    gain = 10 ** (decibels / 20) / peak(source)
    return array('d', (value * gain for value in source))


def rms(source):
    return math.sqrt(sum(value * value for value in source) / len(source)) or 1.0


def faded(source, fade_in=0.003, fade_out=0.05):
    size = len(source)
    fade_in_count = max(count(fade_in), 1)
    fade_out_count = max(count(fade_out), 1)
    return array(
        'd',
        (
            value * min(index / fade_in_count, 1) * min((size - 1 - index) / fade_out_count, 1)
            for index, value in enumerate(source)
        ),
    )


def seamless(source, loop_seconds):
    size = count(loop_seconds)
    fade = len(source) - size
    out = array('d', source[:size])
    for index in range(fade):
        ratio = index / fade
        out[index] = source[index] * math.sin(0.5 * math.pi * ratio) + source[size + index] * math.cos(
            0.5 * math.pi * ratio
        )
    return out


def write_wav(path, source):
    frames = array('h', (max(-32767, min(32767, int(round(value * 32767)))) for value in source))
    with wave.open(str(path), 'wb') as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(SR)
        file.writeframes(frames.tobytes())


def read_raw(command):
    data = subprocess.run(command, check=True, capture_output=True).stdout
    out = array('d')
    out.frombytes(data)
    return out


def bank(name, rate=1.0, start=0.0):
    return read_raw(
        [
            'ffmpeg', '-v', 'error', '-ss', str(start), '-i', str(SOUNDS / name), '-ac', '1',
            '-af', f'aresample={SR},asetrate={int(SR * rate)},aresample={SR}',
            '-f', 'f64le', '-',
        ]
    )


def reverb(source, seconds, brightness, wet, rng):
    impulse = shaped(white(seconds, rng), lambda time: math.exp(-6.9 * time / seconds))
    impulse = lowpass(impulse, brightness)
    dry = array('d', source) + silence(seconds)
    with tempfile.TemporaryDirectory() as folder:
        dry_path = Path(folder) / 'dry.wav'
        impulse_path = Path(folder) / 'impulse.wav'
        write_wav(dry_path, normalized(dry, -1))
        write_wav(impulse_path, normalized(impulse, -1))
        tail = read_raw(
            [
                'ffmpeg', '-v', 'error', '-i', str(dry_path), '-i', str(impulse_path),
                '-filter_complex', '[0:a][1:a]afir=gtype=none:irnorm=-1', '-f', 'f64le', '-',
            ]
        )
    tail = tail[: len(dry)]
    gain = wet * rms(source) / rms(tail)
    mix(dry, tail, 0, gain)
    return dry


def export_loop(name, source):
    write_wav(SOUNDS / name, normalized(source, LOOP_PEAK))


def export_one_shot(name, source):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'one_shot.wav'
        write_wav(path, faded(normalized(source, ONE_SHOT_PEAK)))
        subprocess.run(
            ['ffmpeg', '-v', 'error', '-y', '-i', str(path), '-c:a', 'libmp3lame', '-q:a', '3', str(SOUNDS / name)],
            check=True,
        )


def rumble(name, rate, cutoff, start=1.0):
    return normalized(lowpass(bank(name, rate, start), cutoff), 0)


def moan(name, rate, cutoff, start, drive=1.6):
    return saturated(normalized(lowpass(bank(name, rate, start), cutoff), 0), drive)


def slap(seconds, rng, gain=1.0):
    out = silence(seconds)
    mix(out, shaped(bandpass(white(0.25, rng), 1700, 1.2), decay(0.035, 0.001)), 0, gain)
    mix(out, shaped(bandpass(white(0.4, rng), 420, 2), decay(0.08, 0.002)), 0, 0.8 * gain)
    return out


def whoosh(seconds, rng):
    air = lowpass(white(seconds, rng), glide(250, 1400, seconds), 0.5)
    out = shaped(air, lambda time: (time / seconds) ** 2.5)
    mix(out, shaped(lowpass(white(seconds, rng), 140), lambda time: 0.8 * (time / seconds) ** 2))
    return out


def presence(rng):
    loop = 8.0
    breath = lambda time: 0.55 + 0.45 * math.sin(2 * math.pi * time / 4 - 0.5 * math.pi)
    out = tone(loop, lambda time: 32.625, breath)
    mix(out, tone(loop, lambda time: 49.0, lambda time: 0.5 * breath(time)))
    mix(out, tone(loop, lambda time: 65.25, lambda time: 0.25 * breath(time)))
    mix(out, tone(loop, lambda time: 98.0, lambda time: 0.12 * breath(time)))
    deep = seamless(lowpass(brown(loop + 1, rng), 110), loop)
    mix(out, shaped(deep, lambda time: 0.7 * breath(time)))
    groan_swell = normalized(seamless(lowpass(white(loop + 1, rng), 0.6), loop), 0)
    groan = seamless(lowpass(white(loop + 1, rng), 200, 0.6), loop)
    mix(out, array('d', (value * (0.5 + 0.5 * level) for value, level in zip(groan, groan_swell))), 0, 0.5)
    return saturated(normalized(out, 0), 1.6)


def wake(rng):
    duration = 7.0
    out = silence(duration)
    mix(out, moan('amb_baleine_01.mp3', 0.45, 900, 0.4), 0, 0.8)
    mix(out, rumble('amb_tonnerre_03.mp3', 0.5, 300), 0, 0.6)
    out = shaped(out, swell(1.2, 2.8, 3.0))
    mix(out, tone(duration, glide(40, 30, duration), swell(1.2, 2.5, 3.0)), 0, 0.5)
    return reverb(normalized(out, 0), 3.0, 1400, 0.4, rng)


def emerge(rng):
    duration = 1.9
    surge = lowpass(white(duration, rng), glide(300, 2200, 0.3), 0.6)
    out = shaped(surge, lambda time: min(time / 0.15, 1) ** 2 * math.exp(-max(time - 0.15, 0) / 0.4))
    mix(out, shaped(lowpass(white(duration, rng), 180), swell(0.25, 0.1, 0.9)), 0, 0.9)
    mix(out, tone(0.6, glide(55, 38, 0.3), decay(0.15, 0.02)), 0.05, 0.6)
    mix(out, spray(duration, rng, lambda time: 250 * max(0, 1 - abs(time - 0.45) / 1.1), 0.12))
    hiss = shaped(highpass(white(duration, rng), 2500), lambda time: min(time / 0.25, 1) * math.exp(-max(time - 0.25, 0) / 0.5))
    mix(out, hiss, 0, 0.25)
    return saturated(normalized(out, 0), 1.3)


def stream(rng):
    loop = 4.0
    flutter = normalized(lowpass(white(loop + 0.5, rng), 12), 0)
    water = bandpass(white(loop + 0.5, rng), 1200, 0.7)
    mix(water, bandpass(white(loop + 0.5, rng), 2800, 1), 0, 0.6)
    water = array('d', (value * (0.55 + 0.45 * abs(gain)) for value, gain in zip(water, flutter)))
    out = seamless(water, loop)
    slosh = seamless(lowpass(white(loop + 0.5, rng), 300), loop)
    mix(out, shaped(slosh, lambda time: 0.5 + 0.5 * math.sin(2 * math.pi * time / 2)), 0, 0.4)
    mix_around(out, spray(loop, rng, lambda time: 25, 0.3, 800, 3000), 0)
    return normalized(out, 0)


def rear(rng):
    duration = 1.85
    lift = lambda time: min(time / 1.5, 1) * min(1, (duration - time) / 0.25)
    churn = turbulence(duration, rng, 14, 0.7)
    cascade = lowpass(white(duration, rng), 2500, 0.6)
    out = shaped(cascade, lambda time: 0.6 * (0.3 + 0.7 * lift(time)) * churn(time))
    mix(out, shaped(rumble('amb_tonnerre_02.mp3', 0.5, 250), lift), 0, 0.8)
    air = lowpass(white(duration, rng), glide(300, 900, 1.6), 0.5)
    mix(out, shaped(air, lambda time: 0.4 * lift(time) ** 2))
    mix(out, spray(duration, rng, lambda time: 80, 0.1))
    return out


def whip(rng):
    return whoosh(0.45, rng) + silence(0.02)


def slam(rng):
    duration = 2.6
    out = slap(duration, rng)
    mix(out, saturated(tone(1.2, glide(75, 32, 0.5), decay(0.35, 0.003)), 2), 0, 1.0)
    mix(out, shaped(lowpass(white(duration, rng), glide(4000, 800, 0.8)), decay(0.3, 0.008)), 0, 0.7)
    mix(out, shaped(lowpass(white(duration, rng), 1200, 0.6), decay(0.25, 0.01)), 0, 0.5)
    mix(out, spray(duration, rng, lambda time: 400 * math.exp(-time / 0.6), 0.12, 1500, 6000), 0.03)
    mix(out, shaped(highpass(white(duration, rng), 3000), decay(0.7, 0.05)), 0.05, 0.2)
    mix(out, shaped(lowpass(white(1.2, rng), 2500), decay(0.3, 0.05)), rng.uniform(0.5, 0.8), 0.3)
    out = saturated(normalized(out, 0), 1.3)
    return reverb(out, 0.8, 2500, 0.15, rng)


def submerge(rng):
    duration = 1.6
    suction = lowpass(white(duration, rng), glide(1800, 220, 1.2), 0.6)
    out = shaped(suction, lambda time: 0.7 * min(time / 0.15, 1) * (math.exp(-(time - 0.5) / 0.4) if time > 0.5 else 1))
    lumps = turbulence(duration, rng, 9, 1)
    envelope = swell(0.15, 0.6, 0.7)
    mix(out, shaped(lowpass(white(duration, rng), 500, 0.6), lambda time: lumps(time) ** 2 * envelope(time)), 0, 0.9)
    mix(out, shaped(highpass(white(0.5, rng), 1500), decay(0.1, 0.005)), 0, 0.3)
    mix(out, spray(duration, rng, lambda time: 70 * math.exp(-time / 0.6), 0.08))
    return out


def beat(rng):
    duration = 1.0
    out = saturated(tone(0.5, glide(68, 38, 0.12), decay(0.16, 0.004)), 2.5)
    mix(out, shaped(lowpass(white(0.05, rng), 900), decay(0.01, 0.001)), 0, 0.3)
    dub = saturated(tone(0.55, glide(58, 34, 0.12), decay(0.2, 0.004)), 2.5)
    out = out + silence(duration - 0.5)
    mix(out, dub, 0.24, 0.7)
    mix(out, shaped(lowpass(white(0.05, rng), 900), decay(0.01, 0.001)), 0.24, 0.2)
    mix(out, shaped(lowpass(brown(duration, rng), 120), swell(0.05, 0.1, 0.5)), 0, 0.3)
    mix(out, shaped(lowpass(white(duration, rng), 160, 0.6), decay(0.3, 0.01)), 0, 0.3)
    return lowpass(out, 1500)


def eye_open(rng):
    duration = 3.2
    out = mud(duration, rng, 30, 0.7)
    mix(out, shaped(moan('amb_baleine_02.mp3', 0.42, 1000, 0.9), swell(0.3, 1.4, 1.4)), 0.1, 0.9)
    mix(out, shaped(rumble('amb_tonnerre_05.mp3', 0.55, 350), swell(0.4, 1.0, 1.5)), 0, 0.5)
    roughness = turbulence(duration, rng, 25, 0.5)
    envelope = swell(0.3, 1.0, 1.5)
    mix(out, shaped(lowpass(white(duration, rng), 700, 0.6), lambda time: roughness(time) * envelope(time)), 0, 0.25)
    mix(out, tone(duration, lambda time: 33, swell(0.5, 0.5, 2.0)), 0, 0.5)
    return reverb(normalized(out, 0), 1.8, 1600, 0.25, rng)


def gaze(rng):
    loop = 8.0
    pulse = lambda time: 0.8 + 0.2 * math.sin(2 * math.pi * time / 2)
    out = tone(loop, lambda time: 55.0, lambda time: 0.5 * pulse(time))
    mix(out, tone(loop, lambda time: 58.25, lambda time: 0.4 * pulse(time)))
    mix(out, tone(loop, lambda time: 82.375, lambda time: 0.25))
    mix(out, tone(loop, lambda time: 110.0, lambda time: 0.15))
    out = saturated(normalized(out, 0), 1.8)
    mix(out, tone(loop, lambda time: 1760.0, lambda time: 0.03))
    mix(out, tone(loop, lambda time: 1767.0, lambda time: 0.03))
    mix(out, tone(loop, lambda time: 2637.0, lambda time: 0.012))
    bowed = seamless(bandpass(white(loop + 1, rng), 180, 3), loop)
    mix(out, shaped(normalized(bowed, 0), lambda time: 0.25 * (0.6 + 0.4 * math.sin(2 * math.pi * time / 4))))
    return out


def eye_close(rng):
    duration = 2.4
    out = mud(duration, rng, 14, 0.4)
    exhale = lowpass(white(duration, rng), glide(800, 160, 2.0), 0.6)
    mix(out, shaped(exhale, swell(0.3, 0.2, 1.7)), 0, 0.8)
    mix(out, spray(duration, rng, lambda time: 60 * max(0, 1 - time / 1.8), 0.08), 0.2)
    mix(out, tone(duration, glide(40, 32, 1.8), swell(0.3, 0.3, 1.5)), 0, 0.4)
    return out


def roar(rng):
    duration = 5.0
    out = silence(duration)
    mix(out, moan('amb_baleine_04.mp3', 0.38, 1100, 0.9, 2), 0, 0.8)
    mix(out, moan('amb_baleine_02.mp3', 0.33, 900, 0.9, 2), 0.15, 0.5)
    mix(out, rumble('amb_tonnerre_01.mp3', 0.6, 450, 0.4), 0, 0.6)
    roughness = turbulence(duration, rng, 30, 0.5)
    envelope = swell(0.25, 2.0, 2.4)
    breath = normalized(lowpass(white(duration, rng), 900, 0.6), 0)
    mix(out, shaped(breath, lambda time: roughness(time) * envelope(time)), 0, 0.35)
    out = shaped(out, swell(0.2, 2.4, 2.3))
    mix(out, tone(1.5, glide(60, 30, 0.8), decay(0.6, 0.01)), 0, 0.8)
    return reverb(normalized(out, 0), 2.5, 1800, 0.3, rng)


def wrap(rng):
    duration = 1.8
    impact = 0.35
    out = whoosh(impact, rng) + silence(duration - impact)
    mix(out, slap(1.0, rng, 0.9), impact)
    mix(out, normalized(bank('bat_impact_rocher.mp3', 0.75), 0), impact - 0.02, 0.8)
    mix(out, normalized(bank('bat_coque_craquement_05.mp3', 0.6), 0), impact + 0.1, 0.7)
    mix(out, normalized(bank('bat_coque_craquement_02.mp3', 0.55), 0), impact + 0.45, 0.5)
    mix(out, tone(0.6, glide(70, 40, 0.2), decay(0.2, 0.003)), impact, 0.7)
    mix(out, shaped(lowpass(white(1.0, rng), 3000), decay(0.25, 0.005)), impact, 0.4)
    mix(out, spray(1.2, rng, lambda time: 150 * math.exp(-time / 0.4), 0.1), impact)
    return out


def main():
    export_loop('kraken_presence_boucle.wav', presence(random.Random(1)))
    export_loop('kraken_ruissellement_boucle.wav', stream(random.Random(2)))
    export_loop('kraken_oeil_regard_boucle.wav', gaze(random.Random(3)))
    export_one_shot('kraken_grondement.mp3', wake(random.Random(4)))
    for variant in range(1, 4):
        export_one_shot(f'kraken_emergence_0{variant}.mp3', emerge(random.Random(10 + variant)))
        export_one_shot(f'kraken_frappe_0{variant}.mp3', slam(random.Random(20 + variant)))
    for variant in range(1, 3):
        export_one_shot(f'kraken_plongee_0{variant}.mp3', submerge(random.Random(30 + variant)))
    export_one_shot('kraken_armement.mp3', rear(random.Random(5)))
    export_one_shot('kraken_fouet.mp3', whip(random.Random(6)))
    export_one_shot('kraken_oeil_battement.mp3', beat(random.Random(7)))
    export_one_shot('kraken_oeil_ouverture.mp3', eye_open(random.Random(8)))
    export_one_shot('kraken_oeil_fermeture.mp3', eye_close(random.Random(9)))
    export_one_shot('kraken_rugissement.mp3', roar(random.Random(40)))
    export_one_shot('kraken_etreinte.mp3', wrap(random.Random(41)))


main()
