<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Config;
use App\Database;
use App\Helpers\Audit;
use App\Helpers\Response;
use App\Helpers\Security;
use App\Middleware\Auth;

final class AuthController
{
    public static function login(array $input): void
    {
        $config = Config::get();
        $username = Security::sanitizeString($input['username'] ?? '');
        $password = (string) ($input['password'] ?? '');
        $ip = Security::clientIp();

        if ($username === '' || $password === '') {
            Response::error('Username and password are required', 422);
        }

        $pdo = Database::connection();

        // Throttle by username+IP over the lockout window
        $maxAttempts = $config['session']['login_max_attempts'];
        $lockoutMin = $config['session']['login_lockout_min'];
        $stmt = $pdo->prepare(
            'SELECT COUNT(*) FROM login_attempts
             WHERE username = ? AND ip_address = ? AND success = 0
               AND attempted_at > (NOW() - INTERVAL ? MINUTE)'
        );
        $stmt->execute([$username, $ip, $lockoutMin]);
        if ((int) $stmt->fetchColumn() >= $maxAttempts) {
            Response::error("Too many failed attempts. Try again in $lockoutMin minutes.", 429);
        }

        $stmt = $pdo->prepare('SELECT * FROM users WHERE username = ? LIMIT 1');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        $valid = $user && $user['is_active'] && password_verify($password, $user['password_hash']);

        $pdo->prepare('INSERT INTO login_attempts (username, ip_address, success) VALUES (?,?,?)')
            ->execute([$username, $ip, $valid ? 1 : 0]);

        if (!$valid) {
            Response::error('Invalid username or password', 401);
        }

        $token = Security::randomToken();
        $hash = Security::hashToken($token);
        $pdo->prepare(
            'INSERT INTO sessions (id, user_id, csrf_token, ip_address, user_agent, last_activity, created_at)
             VALUES (?,?,?,?,?,NOW(),NOW())'
        )->execute([$hash, $user['id'], Security::randomToken(16), $ip, substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255)]);

        $pdo->prepare('UPDATE users SET last_login_at = NOW() WHERE id = ?')->execute([$user['id']]);

        Audit::log((int) $user['id'], 'login', 'user', $user['id']);

        Response::ok([
            'token' => $token,
            'session_lifetime_min' => (int) $config['session']['lifetime_min'],
            'user' => [
                'id' => (int) $user['id'],
                'name' => $user['name'],
                'username' => $user['username'],
                'role' => $user['role'],
                'branch_id' => $user['branch_id'] !== null ? (int) $user['branch_id'] : null,
            ],
        ]);
    }

    public static function logout(): void
    {
        $user = Auth::user();
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        preg_match('/^Bearer\s+(.+)$/i', $header, $m);
        $hash = Security::hashToken(trim($m[1] ?? ''));
        Database::connection()->prepare('DELETE FROM sessions WHERE id = ?')->execute([$hash]);
        Audit::log($user['id'], 'logout', 'user', $user['id']);
        Response::ok();
    }

    public static function me(): void
    {
        $config = Config::get();
        Response::ok([
            'user' => Auth::user(),
            'session_lifetime_min' => (int) $config['session']['lifetime_min'],
        ]);
    }

    public static function changePassword(array $input): void
    {
        $user = Auth::user();
        $current = (string) ($input['current_password'] ?? '');
        $new = (string) ($input['new_password'] ?? '');
        if (strlen($new) < 8) {
            Response::error('New password must be at least 8 characters', 422);
        }
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = ?');
        $stmt->execute([$user['id']]);
        $row = $stmt->fetch();
        if (!$row || !password_verify($current, $row['password_hash'])) {
            Response::error('Current password is incorrect', 401);
        }
        $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
            ->execute([password_hash($new, PASSWORD_BCRYPT), $user['id']]);
        Audit::log($user['id'], 'change_password', 'user', $user['id']);
        Response::ok();
    }
}
