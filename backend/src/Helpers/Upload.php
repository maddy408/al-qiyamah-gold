<?php
declare(strict_types=1);

namespace App\Helpers;

use App\Config;

final class Upload
{
    private const ALLOWED = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'application/pdf' => 'pdf',
    ];
    private const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

    /** @return string relative path stored in DB (e.g. "photos/2026/02/uuid.jpg") */
    public static function store(array $file, string $subdir): string
    {
        if (!isset($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
            Response::error('Upload failed', 422);
        }
        if ($file['size'] > self::MAX_BYTES) {
            Response::error('File too large (max 5MB)', 422);
        }
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $file['tmp_name']);
        finfo_close($finfo);
        if (!isset(self::ALLOWED[$mime])) {
            Response::error('Unsupported file type', 422);
        }
        $ext = self::ALLOWED[$mime];
        $config = Config::get();
        $baseDir = rtrim($config['upload_dir'], '/');
        $relDir = $subdir . '/' . date('Y/m');
        $fullDir = $baseDir . '/' . $relDir;
        if (!is_dir($fullDir)) {
            mkdir($fullDir, 0755, true);
        }
        $filename = bin2hex(random_bytes(16)) . '.' . $ext;
        $relPath = $relDir . '/' . $filename;
        if (!move_uploaded_file($file['tmp_name'], $fullDir . '/' . $filename)) {
            Response::error('Could not save file', 500);
        }
        return $relPath;
    }

    /**
     * Save a base64 data URL (used by offline-synced bills) after validating MIME and size.
     * @return string relative path stored in DB
     */
    public static function storeDataUrl(string $dataUrl, string $subdir): string
    {
        if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,(.+)$#s', $dataUrl, $m)) {
            Response::error('Unsupported image data format', 422);
        }
        $mime = $m[1];
        $raw = base64_decode($m[2], true);
        if ($raw === false || strlen($raw) === 0) {
            Response::error('Invalid image data', 422);
        }
        if (strlen($raw) > self::MAX_BYTES) {
            Response::error('File too large (max 5MB)', 422);
        }
        $ext = self::ALLOWED[$mime];
        $config = Config::get();
        $baseDir = rtrim($config['upload_dir'], '/');
        $relDir = $subdir . '/' . date('Y/m');
        $fullDir = $baseDir . '/' . $relDir;
        if (!is_dir($fullDir)) {
            mkdir($fullDir, 0755, true);
        }
        $filename = bin2hex(random_bytes(16)) . '.' . $ext;
        $relPath = $relDir . '/' . $filename;
        if (file_put_contents($fullDir . '/' . $filename, $raw) === false) {
            Response::error('Could not save file', 500);
        }
        return $relPath;
    }
}
