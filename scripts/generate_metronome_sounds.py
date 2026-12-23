"""
Generate 6 realistic metronome sound preset pairs (accent.wav, normal.wav)
using physical-modeling DSP (resonant modal synthesis, shaped noise transients,
bandpass/highpass filtering) and save as 44.1kHz 16-bit mono PCM WAV files
under public/sounds/metronome/<preset>/.
"""

import math
import os
import random
import struct
import wave

SAMPLE_RATE = 44100
OUT_ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "sounds", "metronome")


def save_wav(path: str, samples: list[float]) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    peak = max((abs(s) for s in samples), default=1.0)
    scale = 0.92 / peak if peak > 1e-6 else 1.0
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s * scale))
            frames.extend(struct.pack("<h", int(v * 32767)))
        wf.writeframes(bytes(frames))


def biquad_bandpass(samples: list[float], freq: float, q: float) -> list[float]:
    w0 = 2.0 * math.pi * freq / SAMPLE_RATE
    alpha = math.sin(w0) / (2.0 * q)
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * math.cos(w0)
    a2 = 1.0 - alpha

    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0

    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def biquad_highpass(samples: list[float], freq: float, q: float = 0.707) -> list[float]:
    w0 = 2.0 * math.pi * freq / SAMPLE_RATE
    cos_w0 = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * q)
    b0 = (1.0 + cos_w0) / 2.0
    b1 = -(1.0 + cos_w0)
    b2 = (1.0 + cos_w0) / 2.0
    a0 = 1.0 + alpha
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha

    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0

    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def white_noise(length: int, seed: int) -> list[float]:
    rng = random.Random(seed)
    return [rng.uniform(-1.0, 1.0) for _ in range(length)]


def synth_classic(accent: bool) -> list[float]:
    # Crisp DAW digital click with slight harmonic edge and clean fast decay
    dur = 0.055
    n = int(SAMPLE_RATE * dur)
    f0 = 1560.0 if accent else 1040.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = min(1.0, t / 0.0012)
        env = attack * math.exp(-t * (85.0 if accent else 105.0))
        sig = (
            0.80 * math.sin(2.0 * math.pi * f0 * t)
            + 0.22 * math.sin(2.0 * math.pi * (f0 * 2.0) * t) * math.exp(-t * 160.0)
            + 0.12 * math.sin(2.0 * math.pi * (f0 * 3.0) * t) * math.exp(-t * 240.0)
        )
        out.append(sig * env)
    return out


def synth_mechanical(accent: bool) -> list[float]:
    # Traditional wooden pendulum metronome: sharp wooden impulse + hollow body resonance
    dur = 0.075
    n = int(SAMPLE_RATE * dur)
    noise = white_noise(n, 101 if accent else 102)
    click_band = biquad_bandpass(noise, 3400.0 if accent else 2500.0, 2.2)
    body_band = biquad_bandpass(noise, 1150.0 if accent else 860.0, 4.5)

    f_body = 1180.0 if accent else 840.0
    f_over = 2650.0 if accent else 1920.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = min(1.0, t / 0.0006)
        env_click = attack * math.exp(-t * 280.0)
        env_body = attack * math.exp(-t * 95.0)
        env_bell = attack * math.exp(-t * 48.0) if accent else 0.0

        sig = (
            1.4 * click_band[i] * env_click
            + 0.8 * body_band[i] * env_body
            + 0.45 * math.sin(2.0 * math.pi * f_body * t) * env_body
            + 0.25 * math.sin(2.0 * math.pi * f_over * t) * env_click
        )
        if accent:
            # Subtle classic mechanical bell ping on beat 1
            sig += 0.28 * math.sin(2.0 * math.pi * 2480.0 * t) * env_bell
        out.append(sig)
    return out


def synth_woodblock(accent: bool) -> list[float]:
    # Warm resonant hardwood block: 3 inharmonic wood modes + mallet transient
    dur = 0.095
    n = int(SAMPLE_RATE * dur)
    noise = white_noise(n, 201 if accent else 202)
    mallet = biquad_bandpass(noise, 2800.0 if accent else 2100.0, 2.0)

    f1 = 980.0 if accent else 740.0
    f2 = f1 * 2.58
    f3 = f1 * 4.15
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = min(1.0, t / 0.0008)
        e1 = attack * math.exp(-t * 58.0)
        e2 = attack * math.exp(-t * 115.0)
        e3 = attack * math.exp(-t * 210.0)
        em = attack * math.exp(-t * 320.0)
        sig = (
            0.78 * math.sin(2.0 * math.pi * f1 * t) * e1
            + 0.34 * math.sin(2.0 * math.pi * f2 * t) * e2
            + 0.16 * math.sin(2.0 * math.pi * f3 * t) * e3
            + 0.55 * mallet[i] * em
        )
        out.append(sig)
    return out


def synth_rimshot(accent: bool) -> list[float]:
    # Crisp drumstick cross-stick / rim click for band & drum practice
    dur = 0.08
    n = int(SAMPLE_RATE * dur)
    noise = white_noise(n, 301 if accent else 302)
    snap = biquad_bandpass(noise, 4200.0 if accent else 3200.0, 1.8)
    wood = biquad_bandpass(noise, 1750.0 if accent else 1350.0, 3.5)

    f_rim = 1680.0 if accent else 1280.0
    f_ring = 480.0 if accent else 410.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = min(1.0, t / 0.0004)
        e_snap = attack * math.exp(-t * 220.0)
        e_wood = attack * math.exp(-t * 95.0)
        e_ring = attack * math.exp(-t * 65.0)
        sig = (
            1.6 * snap[i] * e_snap
            + 1.0 * wood[i] * e_wood
            + 0.45 * math.sin(2.0 * math.pi * f_rim * t) * e_wood
            + 0.32 * math.sin(2.0 * math.pi * f_ring * t) * e_ring
        )
        out.append(sig)
    return out


def synth_hihat(accent: bool) -> list[float]:
    # Metallic inharmonic partials + high-passed sizzle noise (semi-open vs tight closed)
    dur = 0.13 if accent else 0.06
    n = int(SAMPLE_RATE * dur)
    noise = white_noise(n, 401 if accent else 402)
    sizzle = biquad_highpass(noise, 7200.0 if accent else 8200.0, 0.9)
    shimmer = biquad_bandpass(noise, 10200.0, 1.5)

    # Classic metallic cymbal ratios
    partials = [317.0, 469.0, 623.0, 811.0, 1049.0, 1327.0]
    metal = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        s = 0.0
        for p in partials:
            # Square-like metallic buzz
            s += 1.0 if math.sin(2.0 * math.pi * p * 6.0 * t) >= 0 else -1.0
        metal[i] = s / len(partials)
    metal_hp = biquad_highpass(metal, 6800.0, 0.8)

    decay = 28.0 if accent else 85.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = min(1.0, t / 0.0005)
        env = attack * math.exp(-t * decay)
        sig = (0.75 * sizzle[i] + 0.45 * shimmer[i] + 0.40 * metal_hp[i]) * env
        out.append(sig)
    return out


def synth_snare(accent: bool) -> list[float]:
    # Acoustic snare drum: pitch-dropping shell body + crisp snare wire rattle
    dur = 0.17 if accent else 0.11
    n = int(SAMPLE_RATE * dur)
    noise = white_noise(n, 501 if accent else 502)
    wires_hi = biquad_bandpass(noise, 3800.0 if accent else 3400.0, 1.1)
    wires_air = biquad_highpass(noise, 5500.0, 0.8)
    crack = biquad_bandpass(noise, 1900.0, 1.6)

    phase = 0.0
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = min(1.0, t / 0.0006)
        # Pitch drop from punchy transient to shell fundamental
        f_shell = (210.0 if accent else 195.0) + (160.0 if accent else 110.0) * math.exp(-t * 140.0)
        phase += 2.0 * math.pi * f_shell / SAMPLE_RATE

        e_body = attack * math.exp(-t * (26.0 if accent else 38.0))
        e_wire = attack * math.exp(-t * (20.0 if accent else 36.0))
        e_crack = attack * math.exp(-t * 180.0)

        body = math.sin(phase) * e_body
        wires = (0.85 * wires_hi[i] + 0.45 * wires_air[i]) * e_wire
        hit = 0.9 * crack[i] * e_crack

        if accent:
            sig = 0.65 * body + 0.95 * wires + 0.70 * hit
        else:
            # Lighter ghost/normal snare hit
            sig = 0.50 * body + 0.62 * wires + 0.35 * hit
        out.append(sig)
    return out


PRESETS = {
    "classic": synth_classic,
    "mechanical": synth_mechanical,
    "woodblock": synth_woodblock,
    "rimshot": synth_rimshot,
    "hihat": synth_hihat,
    "snare": synth_snare,
}


def main() -> None:
    for name, fn in PRESETS.items():
        preset_dir = os.path.join(OUT_ROOT, name)
        save_wav(os.path.join(preset_dir, "accent.wav"), fn(True))
        save_wav(os.path.join(preset_dir, "normal.wav"), fn(False))
        print(f"Generated {name}/accent.wav and {name}/normal.wav")


if __name__ == "__main__":
    main()
