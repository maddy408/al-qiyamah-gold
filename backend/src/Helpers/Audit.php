<?php
declare(strict_types=1);

namespace App\Helpers;

use App\Database;

final class Audit
{
    public static function log(?int $userId, string $action, string $entityType, $entityId = null, array $details = []): void
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO audit_log (user_id, action, entity_type, entity_id, details, ip_address) VALUES (?,?,?,?,?,?)'
        );
        $stmt->execute([
            $userId,
            $action,
            $entityType,
            $entityId !== null ? (string) $entityId : null,
            $details ? json_encode($details, JSON_UNESCAPED_UNICODE) : null,
            Security::clientIp(),
        ]);
    }
}
