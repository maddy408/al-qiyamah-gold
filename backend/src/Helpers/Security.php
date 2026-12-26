<?php
declare(strict_types=1);

namespace App\Helpers;

final class Security
{
    public static function randomToken(int $bytes = 32): string
    {
        return bin2hex(random_bytes($bytes));
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    public static function clientIp(): string
    {
        return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    }

    /** Mask an ID/address-proof number for list views, e.g. "123456789012" -> "XXXXXXXX9012" */
    public static function maskId(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return $value;
        }
        $len = strlen($value);
        if ($len <= 4) {
            return str_repeat('X', $len);
        }
        return str_repeat('X', $len - 4) . substr($value, -4);
    }

    public static function sanitizeString(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }
        return trim(strip_tags($value));
    }
}
