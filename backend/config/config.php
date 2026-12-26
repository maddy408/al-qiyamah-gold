<?php
declare(strict_types=1);

/**
 * Minimal .env loader (no composer dependency so it runs on plain shared hosting).
 * This file is `require`d (not `require_once`) from several places, so every
 * top-level declaration here must be guarded to tolerate being parsed again.
 */
if (!function_exists('env_load')) {
    function env_load(string $path): array
    {
        $vars = [];
        if (!is_file($path)) {
            return $vars;
        }
        foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) {
                continue;
            }
            [$key, $value] = array_pad(explode('=', $line, 2), 2, '');
            $vars[trim($key)] = trim($value);
        }
        return $vars;
    }
}

if (!function_exists('env')) {
    function env(string $key, $default = null)
    {
        $value = getenv($key);
        return $value === false ? $default : $value;
    }
}

$envPath = __DIR__ . '/../.env';
$env = env_load($envPath);
foreach ($env as $k => $v) {
    if (getenv($k) === false) {
        putenv("$k=$v");
    }
}

return [
    'db' => [
        'host' => env('DB_HOST', '127.0.0.1'),
        'port' => env('DB_PORT', '3306'),
        'name' => env('DB_NAME', 'al_qiyamah_gold'),
        'user' => env('DB_USER', 'root'),
        'pass' => env('DB_PASS', ''),
    ],
    'app' => [
        'env' => env('APP_ENV', 'local'),
        'url' => env('APP_URL', 'http://localhost'),
        'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),
    ],
    'session' => [
        'lifetime_min' => (int) env('SESSION_LIFETIME_MIN', 480),
        'login_max_attempts' => (int) env('LOGIN_MAX_ATTEMPTS', 5),
        'login_lockout_min' => (int) env('LOGIN_LOCKOUT_MIN', 15),
    ],
    'upload_dir' => __DIR__ . '/' . env('UPLOAD_DIR', '../uploads'),
    'enquiry_rate_limit_per_hour' => (int) env('ENQUIRY_RATE_LIMIT_PER_HOUR', 10),
    'whatsapp' => [
        'phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID', ''),
        'access_token' => env('WHATSAPP_ACCESS_TOKEN', ''),
        'notify_to' => env('WHATSAPP_NOTIFY_TO', ''),
    ],
    'mail' => [
        'to' => env('MAIL_TO', ''),
        'from' => env('MAIL_FROM', 'no-reply@alqiyamahgold.local'),
    ],
];
