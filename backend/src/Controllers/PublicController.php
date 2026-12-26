<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Config;
use App\Database;
use App\Helpers\Response;
use App\Helpers\Security;
use App\Middleware\Auth;

/**
 * Public company-website endpoints: no auth required, rate-limited.
 * The rate shown here is for enquiry purposes only — it is never prefilled
 * into an actual purchase bill (branch staff always type the buying rate fresh).
 */
final class PublicController
{
    public static function branches(): void
    {
        $pdo = Database::connection();
        $rows = $pdo->query('SELECT code, name, name_ta, address, phone, is_main FROM branches WHERE is_active=1 ORDER BY is_main DESC, name')->fetchAll();
        Response::ok(['branches' => $rows]);
    }

    public static function companyInfo(): void
    {
        $pdo = Database::connection();
        $stmt = $pdo->query("SELECT setting_key, setting_value FROM settings WHERE branch_id IS NULL AND setting_key IN
            ('company_name','company_name_ta','company_tagline','company_cin','company_phones','head_office_address')");
        $info = [];
        foreach ($stmt->fetchAll() as $r) {
            $info[$r['setting_key']] = $r['setting_value'];
        }
        Response::ok(['info' => $info]);
    }

    public static function todayRate(): void
    {
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT purity, rate_per_gram, updated_at FROM gold_rates WHERE rate_date = CURDATE()');
        $stmt->execute();
        $rows = $stmt->fetchAll();
        if (!$rows) {
            // fall back to the most recent rate on file
            $stmt = $pdo->query('SELECT purity, rate_per_gram, updated_at FROM gold_rates WHERE rate_date = (SELECT MAX(rate_date) FROM gold_rates)');
            $rows = $stmt->fetchAll();
        }
        Response::ok(['rates' => $rows]);
    }

    public static function updateRate(array $input): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $purity = $input['purity'] ?? '';
        $rate = round((float) ($input['rate_per_gram'] ?? 0), 2);
        if (!in_array($purity, ['24K', '22K', '20K', '18K'], true) || $rate <= 0) {
            Response::error('Valid purity and a positive rate_per_gram are required', 422);
        }
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO gold_rates (rate_date, purity, rate_per_gram, updated_by) VALUES (CURDATE(), ?, ?, ?)
             ON DUPLICATE KEY UPDATE rate_per_gram = VALUES(rate_per_gram), updated_by = VALUES(updated_by)'
        );
        $stmt->execute([$purity, $rate, $user['id']]);
        Response::ok();
    }

    private static function rateLimited(string $ip): bool
    {
        $config = Config::get();
        $limit = $config['enquiry_rate_limit_per_hour'];
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT attempts, window_started_at FROM enquiry_rate_limit WHERE ip_address = ?');
        $stmt->execute([$ip]);
        $row = $stmt->fetch();
        if (!$row) {
            $pdo->prepare('INSERT INTO enquiry_rate_limit (ip_address, attempts, window_started_at) VALUES (?, 1, NOW())')->execute([$ip]);
            return false;
        }
        if (strtotime($row['window_started_at']) < time() - 3600) {
            $pdo->prepare('UPDATE enquiry_rate_limit SET attempts = 1, window_started_at = NOW() WHERE ip_address = ?')->execute([$ip]);
            return false;
        }
        if ((int) $row['attempts'] >= $limit) {
            return true;
        }
        $pdo->prepare('UPDATE enquiry_rate_limit SET attempts = attempts + 1 WHERE ip_address = ?')->execute([$ip]);
        return false;
    }

    public static function submitEnquiry(array $input): void
    {
        $ip = Security::clientIp();
        if (self::rateLimited($ip)) {
            Response::error('Too many enquiries from this network. Please try again later.', 429);
        }

        $mobile = Security::sanitizeString($input['mobile'] ?? '');
        $purity = $input['purity'] ?? '';
        $grams = round((float) ($input['grams'] ?? 0), 3);

        if (!preg_match('/^[0-9]{10}$/', (string) $mobile)) {
            Response::error('Mobile number must be 10 digits', 422);
        }
        if (!in_array($purity, ['24K', '22K', '20K', '18K'], true)) {
            Response::error('Invalid purity', 422);
        }
        if ($grams <= 0) {
            Response::error('Grams must be greater than 0', 422);
        }

        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT rate_per_gram FROM gold_rates WHERE rate_date = CURDATE() AND purity = ?');
        $stmt->execute([$purity]);
        $rate = (float) $stmt->fetchColumn();
        if ($rate <= 0) {
            Response::error("Today's rate for $purity has not been published yet", 422);
        }
        $estimate = round($grams * $rate, 2);

        $pdo->prepare('INSERT INTO enquiries (mobile, purity, grams, rate_per_gram, estimated_amount, ip_address) VALUES (?,?,?,?,?,?)')
            ->execute([$mobile, $purity, $grams, $rate, $estimate, $ip]);
        $enquiryId = (int) $pdo->lastInsertId();

        self::notify($mobile, $purity, $grams, $rate, $estimate);

        Response::ok(['id' => $enquiryId, 'estimated_amount' => $estimate]);
    }

    private static function notify(string $mobile, string $purity, float $grams, float $rate, float $estimate): void
    {
        $config = Config::get();
        $message = "New gold rate enquiry: $mobile, $purity, {$grams}g @ ₹$rate/g ≈ ₹$estimate";

        if (!empty($config['mail']['to'])) {
            @mail($config['mail']['to'], 'Al Qiyamah Gold — New Enquiry', $message,
                "From: {$config['mail']['from']}\r\nContent-Type: text/plain; charset=UTF-8");
        }

        $wa = $config['whatsapp'];
        if (!empty($wa['phone_number_id']) && !empty($wa['access_token']) && !empty($wa['notify_to'])) {
            $ch = curl_init("https://graph.facebook.com/v18.0/{$wa['phone_number_id']}/messages");
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $wa['access_token'], 'Content-Type: application/json'],
                CURLOPT_POSTFIELDS => json_encode([
                    'messaging_product' => 'whatsapp',
                    'to' => $wa['notify_to'],
                    'type' => 'text',
                    'text' => ['body' => $message],
                ]),
                CURLOPT_TIMEOUT => 5,
            ]);
            @curl_exec($ch);
            curl_close($ch);
        }
    }

    public static function enquiries(): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $pdo = Database::connection();
        $rows = $pdo->query('SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 500')->fetchAll();
        Response::ok(['enquiries' => $rows]);
    }
}
