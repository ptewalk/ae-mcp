use crate::error::{AeMcpError, Result};
use image::codecs::jpeg::JpegEncoder;
use image::imageops::{self, FilterType};
use image::{Rgb, RgbImage};
use std::fs::File;
use std::io::BufWriter;
use std::path::Path;

pub fn convert_png_to_jpeg(png_path: &Path, jpg_path: &Path, quality: u8) -> Result<()> {
    let img = image::open(png_path)
        .map_err(|e| AeMcpError::Image(format!("Failed to read PNG: {e}")))?
        .to_rgb8();
    if let Some(parent) = jpg_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let file = File::create(jpg_path)?;
    let writer = BufWriter::new(file);
    let mut enc = JpegEncoder::new_with_quality(writer, quality);
    enc.encode_image(&img)
        .map_err(|e| AeMcpError::Image(format!("Failed to encode JPEG: {e}")))?;
    Ok(())
}

pub fn stitch_contact_sheet(
    frame_paths: &[impl AsRef<Path>],
    out_path: &Path,
    cols: u32,
    tile_width: u32,
    quality: u8,
) -> Result<(u32, u32)> {
    if frame_paths.is_empty() {
        return Err(AeMcpError::InvalidParams(
            "At least one frame path is required for contact sheet".to_string(),
        ));
    }
    let cols = cols.max(1).min(frame_paths.len() as u32);
    let rows = (frame_paths.len() as u32).div_ceil(cols);
    let first = image::open(frame_paths[0].as_ref())
        .map_err(|e| AeMcpError::Image(format!("Failed to open frame 0: {e}")))?;
    let aspect = first.height() as f64 / first.width().max(1) as f64;
    let tile_w = tile_width.max(64);
    let tile_h = ((tile_w as f64) * aspect).round().max(64.0) as u32;
    let pad = 4u32;

    let total_w = cols * tile_w + (cols + 1) * pad;
    let total_h = rows * tile_h + (rows + 1) * pad;
    let mut canvas = RgbImage::from_pixel(total_w, total_h, Rgb([12, 13, 17]));

    for (idx, path) in frame_paths.iter().enumerate() {
        let img = image::open(path.as_ref())
            .map_err(|e| AeMcpError::Image(format!("Failed to open frame {idx}: {e}")))?
            .to_rgb8();
        let resized = imageops::resize(&img, tile_w, tile_h, FilterType::Triangle);
        let col = (idx as u32) % cols;
        let row = (idx as u32) / cols;
        let x = pad + col * (tile_w + pad);
        let y = pad + row * (tile_h + pad);
        imageops::overlay(&mut canvas, &resized, x as i64, y as i64);
    }

    if let Some(parent) = out_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let ext = out_path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("jpg")
        .to_ascii_lowercase();
    if ext == "png" {
        canvas
            .save(out_path)
            .map_err(|e| AeMcpError::Image(format!("Failed to save PNG sheet: {e}")))?;
    } else {
        let file = File::create(out_path)?;
        let writer = BufWriter::new(file);
        let mut enc = JpegEncoder::new_with_quality(writer, quality);
        enc.encode_image(&canvas)
            .map_err(|e| AeMcpError::Image(format!("Failed to save JPEG sheet: {e}")))?;
    }
    Ok((total_w, total_h))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stitches_synthetic_frames() {
        let dir = std::env::temp_dir().join("ae-mcp-img-test");
        let _ = std::fs::create_dir_all(&dir);
        let f1 = dir.join("f1.png");
        let f2 = dir.join("f2.png");
        let out = dir.join("sheet.jpg");
        RgbImage::from_pixel(320, 180, Rgb([255, 120, 20]))
            .save(&f1)
            .unwrap();
        RgbImage::from_pixel(320, 180, Rgb([20, 180, 255]))
            .save(&f2)
            .unwrap();
        let (w, h) = stitch_contact_sheet(&[&f1, &f2], &out, 2, 160, 88).unwrap();
        assert!(out.is_file());
        assert_eq!(w, 2 * 160 + 3 * 4);
        assert_eq!(h, 90 + 2 * 4);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
