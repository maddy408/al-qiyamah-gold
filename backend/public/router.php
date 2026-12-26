<?php
// Dev-only router for `php -S` (mirrors the .htaccess rewrite used on Apache/cPanel).
// Note: PHP's built-in server sets SCRIPT_NAME to the *request path* when using a
// router script, not to this file's own path — unlike Apache, which sets it to the
// front controller (index.php) after internal rewriting. index.php derives its
// routing base path from dirname(SCRIPT_NAME), so we normalize it here to match
// what Apache would actually send in production.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$file = __DIR__ . $path;
if ($path !== '/' && is_file($file)) {
    return false;
}
$_SERVER['SCRIPT_NAME'] = '/index.php';
require __DIR__ . '/index.php';
