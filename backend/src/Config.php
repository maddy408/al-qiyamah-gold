<?php
declare(strict_types=1);

namespace App;

/**
 * Lazy singleton around config/config.php.
 *
 * config/config.php is a plain script that `return`s an array; its value is only
 * meaningful on the call that actually executes the file. Several classes need
 * the config independently, and `require_once` silently returns `true` (not the
 * array) on every call after the first — so instead of requiring the file
 * directly, go through this cache, which requires it exactly once per process.
 */
final class Config
{
    private static ?array $data = null;

    public static function get(): array
    {
        if (self::$data === null) {
            self::$data = require __DIR__ . '/../config/config.php';
        }
        return self::$data;
    }
}
