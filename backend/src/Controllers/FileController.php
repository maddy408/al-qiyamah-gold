<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Config;
use App\Helpers\Response;
use App\Middleware\Auth;

/**
 * Serves uploaded photos/proofs that live outside the public webroot.
 * Requires a valid session; access is not restricted further by branch because
 * a path is only ever learned by a user who could already see the owning
 * customer/bill record through the normal API.
 */
final class FileController
{
    public static function serve(string $relPath): void
    {
        Auth::user();

        $relPath = str_replace('\\', '/', $relPath);
        if (str_contains($relPath, '..')) {
            Response::error('Invalid path', 400);
        }

        $config = Config::get();
        $fullPath = rtrim($config['upload_dir'], '/') . '/' . ltrim($relPath, '/');
        if (!is_file($fullPath)) {
            Response::error('File not found', 404);
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $fullPath);
        finfo_close($finfo);

        header('Content-Type: ' . $mime);
        header('Content-Length: ' . filesize($fullPath));
        header('Cache-Control: private, max-age=3600');
        readfile($fullPath);
        exit;
    }
}
