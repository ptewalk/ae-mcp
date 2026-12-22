use crate::error::{AeMcpError, Result};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;
use std::fs::File;
use std::path::Path;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::DecoderOptions;
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

#[derive(Debug, Clone, Deserialize)]
pub struct AudioAnalyzeOptions {
    pub sensitivity: Option<f64>,
    pub min_gap_sec: Option<f64>,
    pub max_duration_sec: Option<f64>,
    pub bpm_min: Option<f64>,
    pub bpm_max: Option<f64>,
}

impl Default for AudioAnalyzeOptions {
    fn default() -> Self {
        Self {
            sensitivity: Some(0.55),
            min_gap_sec: Some(0.20),
            max_duration_sec: None,
            bpm_min: Some(72.0),
            bpm_max: Some(186.0),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioEvent {
    pub time: f64,
    pub strength: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct EnergyPoint {
    pub time: f64,
    pub rms: f64,
    pub bass: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioAnalysis {
    pub path: String,
    pub sample_rate: u32,
    pub channels: usize,
    pub duration_sec: f64,
    pub peak_dbfs: f64,
    pub rms_dbfs: f64,
    pub bpm: f64,
    pub bpm_confidence: f64,
    pub kicks: Vec<AudioEvent>,
    pub drops: Vec<AudioEvent>,
    pub beats: Vec<f64>,
    pub energy_curve: Vec<EnergyPoint>,
}

fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}

fn decode_mono_f32(path: &Path, max_duration_sec: Option<f64>) -> Result<(Vec<f32>, u32, usize)> {
    let file = File::open(path)?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }
    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| AeMcpError::Audio(format!("Unsupported or unreadable audio format: {e}")))?;

    let mut format = probed.format;
    let track = format
        .default_track()
        .ok_or_else(|| AeMcpError::Audio("No audio track found in media file".to_string()))?;
    let track_id = track.id;
    let codec_params = track.codec_params.clone();
    let sample_rate = codec_params.sample_rate.unwrap_or(44100);
    let channels = codec_params.channels.map(|c| c.count()).unwrap_or(2).max(1);

    let mut decoder = symphonia::default::get_codecs()
        .make(&codec_params, &DecoderOptions::default())
        .map_err(|e| AeMcpError::Audio(format!("Failed to create audio decoder: {e}")))?;

    let max_samples = max_duration_sec.map(|s| (s * sample_rate as f64) as usize);
    let mut mono = Vec::new();
    let mut sample_buf: Option<SampleBuffer<f32>> = None;

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(err))
                if err.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(SymphoniaError::ResetRequired) => {
                decoder.reset();
                continue;
            }
            Err(e) => return Err(AeMcpError::Audio(format!("Packet read error: {e}"))),
        };
        if packet.track_id() != track_id {
            continue;
        }
        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(e) => return Err(AeMcpError::Audio(format!("Decode error: {e}"))),
        };
        let spec = *decoded.spec();
        let ch_count = spec.channels.count().max(1);
        let buf = sample_buf
            .get_or_insert_with(|| SampleBuffer::<f32>::new(decoded.capacity() as u64, spec));
        buf.copy_interleaved_ref(decoded);
        let samples = buf.samples();
        for frame in samples.chunks_exact(ch_count) {
            let sum: f32 = frame.iter().copied().sum();
            mono.push(sum / ch_count as f32);
            if let Some(limit) = max_samples {
                if mono.len() >= limit {
                    return Ok((mono, sample_rate, channels));
                }
            }
        }
    }

    if mono.is_empty() {
        return Err(AeMcpError::Audio(
            "Audio stream contained zero samples".to_string(),
        ));
    }
    Ok((mono, sample_rate, channels))
}

fn biquad_lowpass(samples: &[f32], sample_rate: u32, cutoff_hz: f64) -> Vec<f32> {
    let w0 = 2.0 * PI * (cutoff_hz / sample_rate as f64).clamp(0.0001, 0.45);
    let cos_w0 = w0.cos();
    let sin_w0 = w0.sin();
    let alpha = sin_w0 / std::f64::consts::SQRT_2;

    let b0 = (1.0 - cos_w0) * 0.5;
    let b1 = 1.0 - cos_w0;
    let b2 = (1.0 - cos_w0) * 0.5;
    let a0 = 1.0 + alpha;
    let a1 = -2.0 * cos_w0;
    let a2 = 1.0 - alpha;

    let nb0 = b0 / a0;
    let nb1 = b1 / a0;
    let nb2 = b2 / a0;
    let na1 = a1 / a0;
    let na2 = a2 / a0;

    let mut out = Vec::with_capacity(samples.len());
    let (mut x1, mut x2, mut y1, mut y2) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
    for &s in samples {
        let x0 = s as f64;
        let y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
        out.push(y0 as f32);
        x2 = x1;
        x1 = x0;
        y2 = y1;
        y1 = y0;
    }
    out
}

fn compute_envelopes(mono: &[f32], bass: &[f32], hop: usize, win: usize) -> (Vec<f64>, Vec<f64>) {
    let mut full_env = Vec::new();
    let mut bass_env = Vec::new();
    let mut idx = 0usize;
    while idx < mono.len() {
        let end = (idx + win).min(mono.len());
        let n = (end - idx).max(1) as f64;
        let mut sum_f = 0.0f64;
        let mut sum_b = 0.0f64;
        for i in idx..end {
            let vf = mono[i] as f64;
            let vb = bass[i] as f64;
            sum_f += vf * vf;
            sum_b += vb * vb;
        }
        full_env.push((sum_f / n).sqrt());
        bass_env.push((sum_b / n).sqrt());
        idx += hop;
    }
    (full_env, bass_env)
}

fn onset_flux(env: &[f64]) -> Vec<f64> {
    let mut flux = vec![0.0; env.len()];
    for i in 1..env.len() {
        let diff = env[i] - env[i - 1];
        if diff > 0.0 {
            flux[i] = diff;
        }
    }
    flux
}

fn estimate_bpm(novelty: &[f64], hop_sec: f64, bpm_min: f64, bpm_max: f64) -> (f64, f64) {
    if novelty.len() < 64 {
        return (120.0, 0.0);
    }
    let mean = novelty.iter().sum::<f64>() / novelty.len() as f64;
    let centered: Vec<f64> = novelty.iter().map(|v| (v - mean).max(0.0)).collect();
    let min_lag = ((60.0 / bpm_max) / hop_sec).round().max(4.0) as usize;
    let max_lag = ((60.0 / bpm_min) / hop_sec)
        .round()
        .min((centered.len() / 2) as f64) as usize;
    if max_lag <= min_lag + 2 {
        return (120.0, 0.0);
    }

    let mut scores = vec![0.0f64; max_lag + 1];
    let mut total_energy = 0.0f64;
    for &v in &centered {
        total_energy += v * v;
    }
    if total_energy <= 1e-12 {
        return (120.0, 0.0);
    }

    for lag in min_lag..=max_lag {
        let mut acc = 0.0f64;
        for i in 0..(centered.len() - lag) {
            acc += centered[i] * centered[i + lag];
        }
        scores[lag] = acc / total_energy;
    }

    let mut best_lag = min_lag;
    let mut best_score = -1.0f64;
    for lag in min_lag..=max_lag {
        let mut combined = scores[lag];
        if lag * 2 <= max_lag {
            combined += 0.35 * scores[lag * 2];
        }
        if lag / 2 >= min_lag {
            combined += 0.20 * scores[lag / 2];
        }
        if combined > best_score {
            best_score = combined;
            best_lag = lag;
        }
    }

    let refined_lag = if best_lag > min_lag && best_lag < max_lag {
        let y0 = scores[best_lag - 1];
        let y1 = scores[best_lag];
        let y2 = scores[best_lag + 1];
        let denom = y0 - 2.0 * y1 + y2;
        if denom.abs() > 1e-9 {
            best_lag as f64 + 0.5 * (y0 - y2) / denom
        } else {
            best_lag as f64
        }
    } else {
        best_lag as f64
    };

    let bpm = (60.0 / (refined_lag * hop_sec)).clamp(bpm_min, bpm_max);
    let conf = scores[best_lag].clamp(0.0, 1.0);
    ((bpm * 10.0).round() / 10.0, round3(conf))
}

fn pick_kicks(flux: &[f64], hop_sec: f64, sensitivity: f64, min_gap_sec: f64) -> Vec<AudioEvent> {
    if flux.len() < 8 {
        return Vec::new();
    }
    let max_flux = flux.iter().copied().fold(0.0f64, f64::max);
    if max_flux <= 1e-9 {
        return Vec::new();
    }
    let sens = sensitivity.clamp(0.05, 0.95);
    let global_floor = max_flux * (0.28 - 0.22 * sens);
    let local_mult = 2.4 - 1.2 * sens;
    let win = (0.45 / hop_sec).round().max(4.0) as usize;
    let min_gap_frames = (min_gap_sec / hop_sec).round().max(2.0) as usize;

    let mut events: Vec<AudioEvent> = Vec::new();
    let mut last_idx: Option<usize> = None;
    for i in 1..(flux.len() - 1) {
        let v = flux[i];
        if v < global_floor || v < flux[i - 1] || v < flux[i + 1] {
            continue;
        }
        let lo = i.saturating_sub(win);
        let hi = (i + win).min(flux.len());
        let local_mean = flux[lo..hi].iter().sum::<f64>() / (hi - lo).max(1) as f64;
        if v < local_mean * local_mult {
            continue;
        }
        if let Some(prev) = last_idx {
            if i - prev < min_gap_frames {
                if let Some(last_ev) = events.last_mut() {
                    let norm = (v / max_flux).clamp(0.0, 1.0);
                    if norm > last_ev.strength {
                        *last_ev = AudioEvent {
                            time: round3(i as f64 * hop_sec),
                            strength: round3(norm),
                        };
                        last_idx = Some(i);
                    }
                }
                continue;
            }
        }
        events.push(AudioEvent {
            time: round3(i as f64 * hop_sec),
            strength: round3((v / max_flux).clamp(0.0, 1.0)),
        });
        last_idx = Some(i);
    }
    events
}

fn detect_drops(full_env: &[f64], bass_env: &[f64], hop_sec: f64) -> Vec<AudioEvent> {
    let win = (1.2 / hop_sec).round().max(10.0) as usize;
    if full_env.len() < win * 3 {
        return Vec::new();
    }
    let max_e = full_env.iter().copied().fold(0.0f64, f64::max).max(1e-9);
    let max_b = bass_env.iter().copied().fold(0.0f64, f64::max).max(1e-9);
    let min_gap = (2.2 / hop_sec).round() as usize;

    let mut scores = vec![0.0f64; full_env.len()];
    for i in win..(full_env.len() - win) {
        let prev_e = full_env[(i - win)..i].iter().sum::<f64>() / win as f64;
        let next_e = full_env[i..(i + win)].iter().sum::<f64>() / win as f64;
        let prev_b = bass_env[(i - win)..i].iter().sum::<f64>() / win as f64;
        let next_b = bass_env[i..(i + win)].iter().sum::<f64>() / win as f64;
        let jump_e = (next_e - prev_e) / max_e;
        let jump_b = (next_b - prev_b) / max_b;
        let score = (jump_e * 0.45 + jump_b * 0.55).max(0.0);
        if next_b / max_b > 0.25 && score > 0.14 {
            scores[i] = score;
        }
    }

    let max_s = scores.iter().copied().fold(0.0f64, f64::max);
    if max_s <= 0.0 {
        return Vec::new();
    }
    let mut drops = Vec::new();
    let mut last_idx: Option<usize> = None;
    for i in 1..(scores.len() - 1) {
        let s = scores[i];
        if s < max_s * 0.42 || s < scores[i - 1] || s < scores[i + 1] {
            continue;
        }
        if let Some(prev) = last_idx {
            if i - prev < min_gap {
                continue;
            }
        }
        drops.push(AudioEvent {
            time: round3(i as f64 * hop_sec),
            strength: round3((s / max_s).clamp(0.0, 1.0)),
        });
        last_idx = Some(i);
    }
    drops
}

fn build_beat_grid(duration_sec: f64, bpm: f64, kicks: &[AudioEvent]) -> Vec<f64> {
    if bpm <= 1.0 || duration_sec <= 0.0 {
        return Vec::new();
    }
    let period = 60.0 / bpm;
    let phase = if kicks.is_empty() {
        0.0
    } else {
        let mut best_phase = 0.0f64;
        let mut best_score = -1.0f64;
        for step in 0..48 {
            let candidate = (step as f64 / 48.0) * period;
            let mut score = 0.0f64;
            for k in kicks {
                let rem = (k.time - candidate).rem_euclid(period);
                let dist = rem.min(period - rem);
                if dist < 0.045 {
                    score += k.strength * (1.0 - dist / 0.045);
                }
            }
            if score > best_score {
                best_score = score;
                best_phase = candidate;
            }
        }
        best_phase
    };
    let mut beats = Vec::new();
    let mut t = phase;
    while t <= duration_sec {
        beats.push(round3(t));
        t += period;
    }
    beats
}

pub fn analyze_audio_file(path: &Path, opts: AudioAnalyzeOptions) -> Result<AudioAnalysis> {
    let (mono, sample_rate, channels) = decode_mono_f32(path, opts.max_duration_sec)?;
    let duration_sec = mono.len() as f64 / sample_rate as f64;

    let mut peak = 0.0f64;
    let mut sum_sq = 0.0f64;
    for &s in &mono {
        let a = (s as f64).abs();
        if a > peak {
            peak = a;
        }
        sum_sq += a * a;
    }
    let rms = (sum_sq / mono.len().max(1) as f64).sqrt();
    let peak_dbfs = if peak > 1e-12 {
        20.0 * peak.log10()
    } else {
        -120.0
    };
    let rms_dbfs = if rms > 1e-12 {
        20.0 * rms.log10()
    } else {
        -120.0
    };

    let bass = biquad_lowpass(&mono, sample_rate, 145.0);
    let hop_sec = 0.010;
    let hop = ((sample_rate as f64) * hop_sec).round().max(64.0) as usize;
    let win = hop * 2;
    let (full_env, bass_env) = compute_envelopes(&mono, &bass, hop, win);
    let bass_flux = onset_flux(&bass_env);
    let full_flux = onset_flux(&full_env);

    let combined_flux: Vec<f64> = bass_flux
        .iter()
        .zip(full_flux.iter())
        .map(|(b, f)| b * 0.72 + f * 0.28)
        .collect();

    let bpm_min = opts.bpm_min.unwrap_or(72.0);
    let bpm_max = opts.bpm_max.unwrap_or(186.0);
    let (bpm, bpm_confidence) = estimate_bpm(&combined_flux, hop_sec, bpm_min, bpm_max);
    let sensitivity = opts.sensitivity.unwrap_or(0.55);
    let min_gap = opts.min_gap_sec.unwrap_or(0.20);
    let kicks = pick_kicks(&combined_flux, hop_sec, sensitivity, min_gap);
    let drops = detect_drops(&full_env, &bass_env, hop_sec);
    let beats = build_beat_grid(duration_sec, bpm, &kicks);

    let curve_step = (full_env.len() / 80).max(1);
    let max_f = full_env.iter().copied().fold(1e-9, f64::max);
    let max_b = bass_env.iter().copied().fold(1e-9, f64::max);
    let mut energy_curve = Vec::new();
    for i in (0..full_env.len()).step_by(curve_step) {
        energy_curve.push(EnergyPoint {
            time: round3(i as f64 * hop_sec),
            rms: round3(full_env[i] / max_f),
            bass: round3(bass_env[i] / max_b),
        });
    }

    Ok(AudioAnalysis {
        path: path.to_string_lossy().to_string(),
        sample_rate,
        channels,
        duration_sec: round3(duration_sec),
        peak_dbfs: (peak_dbfs * 100.0).round() / 100.0,
        rms_dbfs: (rms_dbfs * 100.0).round() / 100.0,
        bpm,
        bpm_confidence,
        kicks,
        drops,
        beats,
        energy_curve,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn write_test_wav(path: &Path, sr: u32, samples: &[f32]) {
        let mut f = File::create(path).unwrap();
        let data_len = (samples.len() * 2) as u32;
        let riff_len = 36 + data_len;
        f.write_all(b"RIFF").unwrap();
        f.write_all(&riff_len.to_le_bytes()).unwrap();
        f.write_all(b"WAVEfmt ").unwrap();
        f.write_all(&16u32.to_le_bytes()).unwrap();
        f.write_all(&1u16.to_le_bytes()).unwrap();
        f.write_all(&1u16.to_le_bytes()).unwrap();
        f.write_all(&sr.to_le_bytes()).unwrap();
        f.write_all(&(sr * 2).to_le_bytes()).unwrap();
        f.write_all(&2u16.to_le_bytes()).unwrap();
        f.write_all(&16u16.to_le_bytes()).unwrap();
        f.write_all(b"data").unwrap();
        f.write_all(&data_len.to_le_bytes()).unwrap();
        for &s in samples {
            let pcm = (s.clamp(-1.0, 1.0) * 32767.0) as i16;
            f.write_all(&pcm.to_le_bytes()).unwrap();
        }
    }

    #[test]
    fn detects_synthetic_128_bpm_kicks() {
        let sr = 44100u32;
        let dur = 8.0f64;
        let n = (sr as f64 * dur) as usize;
        let mut samples = vec![0.0f32; n];
        let period = 60.0 / 128.0;
        let mut beat_t = 0.5;
        while beat_t < dur - 0.2 {
            let start = (beat_t * sr as f64) as usize;
            let len = (0.12 * sr as f64) as usize;
            for j in 0..len {
                if start + j < n {
                    let t = j as f64 / sr as f64;
                    let env = (-t * 28.0).exp();
                    let freq = 55.0 + 95.0 * (-t * 35.0).exp();
                    samples[start + j] += (0.85 * env * (2.0 * PI * freq * t).sin()) as f32;
                }
            }
            beat_t += period;
        }
        let wav_path = std::env::temp_dir().join("ae_mcp_test_128bpm.wav");
        write_test_wav(&wav_path, sr, &samples);
        let analysis = analyze_audio_file(&wav_path, AudioAnalyzeOptions::default()).unwrap();
        let _ = std::fs::remove_file(&wav_path);

        assert!(
            (analysis.bpm - 128.0).abs() < 2.0,
            "expected ~128 BPM, got {}",
            analysis.bpm
        );
        assert!(analysis.kicks.len() >= 12);
        assert!(!analysis.beats.is_empty());
    }
}
